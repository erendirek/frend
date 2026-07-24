//! Voice signaling: WS endpoint clients connect to directly (ADR 0007 —
//! not proxied through `services/api`'s gateway). JSON envelope mirrors
//! that gateway's op/data shape for consistency.
//!
//! client -> media: IDENTIFY{voice_token}, OFFER{sdp}, ICE_CANDIDATE{candidate}, LEAVE
//! media -> client: READY, ANSWER{sdp}, RENEGOTIATE_OFFER{sdp}, ERROR{message}
//!
//! `ICE_CANDIDATE` is parsed but currently a no-op: candidate exchange is
//! non-trickle for this MVP (the client waits for ICE gathering to finish
//! before sending its `OFFER`, and the server's one static host candidate
//! is already embedded in every answer/offer it sends) — see ADR 0007.
//! Trickle ICE is a latency optimization, not a functional requirement;
//! revisit if connection setup time becomes a real complaint.

use std::time::Duration;

use axum::extract::State;
use axum::extract::ws::{Message as WsMessage, WebSocket, WebSocketUpgrade};
use axum::response::Response;
use serde::{Deserialize, Serialize};
use str0m::change::{SdpAnswer, SdpOffer};
use tokio::sync::mpsc;
use tokio::time::timeout;
use uuid::Uuid;

use crate::AppState;
use crate::sfu::{SfuHandle, ToClient};

#[derive(Debug, Deserialize)]
#[serde(tag = "op", content = "d", rename_all = "SCREAMING_SNAKE_CASE")]
enum ClientOp {
    Identify {
        voice_token: String,
    },
    Offer {
        sdp: SdpOffer,
    },
    Answer {
        sdp: SdpAnswer,
    },
    IceCandidate {
        // Currently unused — see module docs (non-trickle ICE for this MVP).
        // Kept as a field so we correctly parse (and discard) whatever the
        // client sends here rather than failing to deserialize the op.
        #[allow(dead_code)]
        candidate: serde_json::Value,
    },
    Leave,
}

#[derive(Debug, Serialize)]
#[serde(tag = "op", content = "d", rename_all = "SCREAMING_SNAKE_CASE")]
enum ServerEvent {
    Ready,
    Answer { sdp: SdpAnswer },
    RenegotiateOffer { sdp: SdpOffer },
    Error { message: String },
}

pub async fn ws_handler(ws: WebSocketUpgrade, State(state): State<AppState>) -> Response {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

/// Unsubscribes from the SFU on drop, regardless of how the connection
/// ended — mirrors `services/api`'s `ConnGuard` (gateway/mod.rs).
struct ConnGuard {
    conn_id: Uuid,
    sfu: SfuHandle,
    joined: bool,
}

impl Drop for ConnGuard {
    fn drop(&mut self) {
        if self.joined {
            self.sfu.leave(self.conn_id);
        }
    }
}

async fn handle_socket(mut socket: WebSocket, state: AppState) {
    let Some((user_id, channel_id)) = identify(&mut socket, &state).await else {
        return;
    };
    if send_event(&mut socket, &ServerEvent::Ready).await.is_err() {
        return;
    }

    let conn_id = Uuid::new_v4();
    let mut guard = ConnGuard {
        conn_id,
        sfu: state.sfu.clone(),
        joined: false,
    };

    let Some(offer) = wait_for_offer(&mut socket).await else {
        return;
    };

    let (to_client_tx, mut to_client_rx) = mpsc::unbounded_channel::<ToClient>();
    if let Err(message) = state
        .sfu
        .join(conn_id, user_id, channel_id, offer, to_client_tx)
        .await
    {
        let _ = send_event(&mut socket, &ServerEvent::Error { message }).await;
        return;
    }
    guard.joined = true;

    loop {
        tokio::select! {
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(WsMessage::Text(text))) => {
                        if !handle_client_op(&text, &state.sfu, conn_id, &mut socket).await {
                            break;
                        }
                    }
                    Some(Ok(WsMessage::Close(_))) | None => break,
                    Some(Ok(_)) => {}
                    Some(Err(_)) => break,
                }
            }
            Some(event) = to_client_rx.recv() => {
                let server_event = match event {
                    ToClient::Answer(sdp) => ServerEvent::Answer { sdp },
                    ToClient::RenegotiateOffer(sdp) => ServerEvent::RenegotiateOffer { sdp },
                };
                if send_event(&mut socket, &server_event).await.is_err() {
                    break;
                }
            }
        }
    }
}

/// Waits for the connection's first message to be a valid `IDENTIFY`
/// within a 5s window, verifying the voice token — mirrors
/// `services/api`'s gateway `identify()`.
async fn identify(socket: &mut WebSocket, state: &AppState) -> Option<(Uuid, Uuid)> {
    let Ok(Some(Ok(WsMessage::Text(text)))) = timeout(Duration::from_secs(5), socket.recv()).await
    else {
        return None;
    };
    let Ok(ClientOp::Identify { voice_token }) = serde_json::from_str::<ClientOp>(&text) else {
        let _ = send_event(
            socket,
            &ServerEvent::Error {
                message: "expected IDENTIFY as the first message".to_string(),
            },
        )
        .await;
        return None;
    };
    match frend_auth::verify_voice_token(&voice_token, &state.config.jwt_secret) {
        Ok(claims) => Some((claims.user_id, claims.channel_id)),
        Err(_) => {
            let _ = send_event(
                socket,
                &ServerEvent::Error {
                    message: "invalid or expired voice token".to_string(),
                },
            )
            .await;
            None
        }
    }
}

/// Waits for the client's `OFFER` within a 5s window after `READY`.
async fn wait_for_offer(socket: &mut WebSocket) -> Option<SdpOffer> {
    let Ok(Some(Ok(WsMessage::Text(text)))) = timeout(Duration::from_secs(5), socket.recv()).await
    else {
        return None;
    };
    match serde_json::from_str::<ClientOp>(&text) {
        Ok(ClientOp::Offer { sdp }) => Some(sdp),
        _ => {
            let _ = send_event(
                socket,
                &ServerEvent::Error {
                    message: "expected OFFER after READY".to_string(),
                },
            )
            .await;
            None
        }
    }
}

/// Returns `false` when the connection should end.
async fn handle_client_op(
    text: &str,
    sfu: &SfuHandle,
    conn_id: Uuid,
    socket: &mut WebSocket,
) -> bool {
    let op = match serde_json::from_str::<ClientOp>(text) {
        Ok(op) => op,
        Err(_) => {
            let _ = send_event(
                socket,
                &ServerEvent::Error {
                    message: "unrecognized operation".to_string(),
                },
            )
            .await;
            return true;
        }
    };

    match op {
        ClientOp::Answer { sdp } => {
            sfu.answer(conn_id, sdp);
            true
        }
        ClientOp::IceCandidate { .. } => true, // no-op: non-trickle ICE, see module docs
        ClientOp::Leave => false,
        ClientOp::Identify { .. } | ClientOp::Offer { .. } => {
            let _ = send_event(
                socket,
                &ServerEvent::Error {
                    message: "unexpected operation after joining".to_string(),
                },
            )
            .await;
            true
        }
    }
}

async fn send_event(socket: &mut WebSocket, event: &ServerEvent) -> Result<(), axum::Error> {
    let text = serde_json::to_string(event).expect("ServerEvent always serializes");
    socket.send(WsMessage::Text(text)).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    // `OFFER`/`ANSWER` round-trip through str0m's own `SdpOffer`/`SdpAnswer`
    // serde impls, which aren't exercised here — constructing a valid SDP by
    // hand is brittle and str0m's own types already guarantee that shape.
    // A real join/negotiate round-trip needs an actual (or scripted) WebRTC
    // peer; see the plan's Verification section for that gap.

    #[test]
    fn identify_round_trips_through_the_op_envelope() {
        let json = json!({ "op": "IDENTIFY", "d": { "voice_token": "abc" } });
        let op: ClientOp = serde_json::from_value(json).unwrap();
        assert!(matches!(op, ClientOp::Identify { voice_token } if voice_token == "abc"));
    }

    #[test]
    fn leave_round_trips_through_the_op_envelope() {
        let json = json!({ "op": "LEAVE" });
        let op: ClientOp = serde_json::from_value(json).unwrap();
        assert!(matches!(op, ClientOp::Leave));
    }

    #[test]
    fn ice_candidate_is_parsed_but_not_acted_on() {
        let json = json!({ "op": "ICE_CANDIDATE", "d": { "candidate": "irrelevant payload" } });
        let op: ClientOp = serde_json::from_value(json).unwrap();
        assert!(matches!(op, ClientOp::IceCandidate { .. }));
    }

    #[test]
    fn unrecognized_op_fails_to_deserialize() {
        let json = json!({ "op": "NOT_A_REAL_OP" });
        let result: Result<ClientOp, _> = serde_json::from_value(json);
        assert!(result.is_err());
    }

    #[test]
    fn ready_serializes_with_the_expected_tag() {
        let text = serde_json::to_string(&ServerEvent::Ready).unwrap();
        let value: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(value["op"], "READY");
    }

    #[test]
    fn error_event_serializes_message_under_d() {
        let text = serde_json::to_string(&ServerEvent::Error {
            message: "oops".to_string(),
        })
        .unwrap();
        let value: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(value["op"], "ERROR");
        assert_eq!(value["d"]["message"], "oops");
    }
}
