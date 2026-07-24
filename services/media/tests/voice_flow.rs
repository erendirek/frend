//! Real-networking integration tests for the voice SFU: WS signaling +
//! genuine str0m negotiation over loopback UDP, mirroring
//! `services/api/tests/voice.rs`'s conventions. Heavier than the inline unit
//! tests in `src/{sfu,signaling,webhook,config}.rs` — that split follows the
//! repo convention (`tests/` is for full-app/real-networking integration
//! tests; pure logic stays inline next to the code it tests).

use std::net::{IpAddr, Ipv4Addr};
use std::sync::{Arc, Mutex, Once};
use std::time::{Duration, Instant};

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::post;
use axum::{Json, Router};
use frend_media::{app, config::Config, spawn_sfu};
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use str0m::change::{SdpAnswer, SdpOffer, SdpPendingOffer};
use str0m::media::{Direction, MediaKind};
use str0m::net::{Protocol, Receive};
use str0m::{Candidate, Input, Output, Rtc};
use tokio::net::{TcpListener, UdpSocket};
use tokio_tungstenite::tungstenite::Message as WsMessage;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream};
use uuid::Uuid;

type WsStream = WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>;

fn init_crypto() {
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        str0m::crypto::from_feature_flags().install_process_default();
    });
}

fn test_config(api_internal_url: String) -> Config {
    Config {
        host: IpAddr::V4(Ipv4Addr::LOCALHOST),
        port: 0,
        public_ip: IpAddr::V4(Ipv4Addr::LOCALHOST),
        jwt_secret: "test-secret".to_string(),
        api_internal_url,
        internal_secret: "shh".to_string(),
    }
}

fn issue_voice_token(config: &Config, user_id: Uuid, channel_id: Uuid) -> String {
    frend_auth::issue_voice_token(user_id, channel_id, &config.jwt_secret, 60)
        .expect("token should be issued")
}

/// Binds a real loopback UDP socket + TCP listener, spawns the SFU and the
/// axum app, and returns the WS base URL clients connect to.
async fn spawn_media_app(config: Config) -> String {
    let udp_socket = UdpSocket::bind("127.0.0.1:0")
        .await
        .expect("failed to bind an ephemeral UDP port");
    let sfu = spawn_sfu(config.clone(), udp_socket);

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("failed to bind an ephemeral TCP port");
    let addr = listener.local_addr().expect("listener should have an addr");
    let router = app(config, sfu);
    tokio::spawn(async move {
        axum::serve(listener, router).await.unwrap();
    });
    format!("ws://{addr}/voice")
}

#[derive(Clone, Default)]
struct WebhookCalls(Arc<Mutex<Vec<Value>>>);

async fn capture_webhook(State(state): State<WebhookCalls>, Json(body): Json<Value>) -> StatusCode {
    state.0.lock().unwrap().push(body);
    StatusCode::NO_CONTENT
}

/// A mock `services/api`, just enough to capture the presence webhook calls
/// `frend-media` fires on join/leave (see `src/webhook.rs`).
async fn spawn_mock_webhook() -> (String, WebhookCalls) {
    let state = WebhookCalls::default();
    let router = Router::new()
        .route("/internal/voice/state", post(capture_webhook))
        .with_state(state.clone());
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("failed to bind an ephemeral port");
    let addr = listener.local_addr().expect("listener should have an addr");
    tokio::spawn(async move {
        axum::serve(listener, router).await.unwrap();
    });
    (format!("http://{addr}"), state)
}

/// Blocks until at least `count` webhook calls have been recorded, panicking
/// if none arrive within `timeout` — avoids flaking on the webhook's own
/// fire-and-forget async dispatch (see `sfu::propagate`/`reap_dead_clients`).
async fn wait_for_webhook_calls(calls: &WebhookCalls, count: usize, timeout: Duration) {
    let deadline = Instant::now() + timeout;
    loop {
        if calls.0.lock().unwrap().len() >= count {
            return;
        }
        assert!(
            Instant::now() < deadline,
            "expected {count} webhook call(s) within {timeout:?}"
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

async fn connect_ws(url: &str) -> WsStream {
    let (ws, _) = tokio_tungstenite::connect_async(url)
        .await
        .expect("ws connect should succeed");
    ws
}

async fn send_json(ws: &mut WsStream, value: Value) {
    ws.send(WsMessage::Text(value.to_string())).await.unwrap();
}

async fn recv_json(ws: &mut WsStream) -> Value {
    let msg = ws
        .next()
        .await
        .expect("expected a message before the stream ended")
        .expect("ws read should succeed");
    let WsMessage::Text(text) = msg else {
        panic!("expected a text frame, got {msg:?}");
    };
    serde_json::from_str(&text).expect("server events should be valid JSON")
}

/// Waits briefly for another message, returning `None` on timeout/close —
/// used to assert a socket does *not* receive anything more.
async fn try_recv_json(ws: &mut WsStream) -> Option<Value> {
    match tokio::time::timeout(Duration::from_millis(500), ws.next()).await {
        Ok(Some(Ok(WsMessage::Text(text)))) => Some(serde_json::from_str(&text).unwrap()),
        _ => None,
    }
}

fn answer_from(value: &Value) -> SdpAnswer {
    serde_json::from_value(value["d"]["sdp"].clone()).expect("expected a valid SdpAnswer")
}

fn offer_from(value: &Value) -> SdpOffer {
    serde_json::from_value(value["d"]["sdp"].clone()).expect("expected a valid SdpOffer")
}

/// A hand-rolled WebRTC peer standing in for a browser client: a real
/// `str0m::Rtc` driven over a real loopback UDP socket, just like a real
/// client would be — minus the browser. Candidate/ICE-credential exchange
/// all flows through the SDP offer/answer over the WS connection
/// (non-trickle, per ADR 0007), so no manual candidate wiring is needed
/// beyond announcing our own host candidate.
struct FakePeer {
    rtc: Rtc,
    socket: UdpSocket,
    pending: Option<SdpPendingOffer>,
}

impl FakePeer {
    async fn new() -> Self {
        init_crypto();
        let socket = UdpSocket::bind("127.0.0.1:0")
            .await
            .expect("failed to bind an ephemeral UDP port");
        let local_addr = socket.local_addr().expect("socket should have an addr");
        let mut rtc = Rtc::builder().build(Instant::now());
        let candidate = Candidate::host(local_addr, "udp").expect("valid host candidate");
        assert!(
            rtc.add_local_candidate(candidate).is_some(),
            "host candidate should be accepted"
        );
        FakePeer {
            rtc,
            socket,
            pending: None,
        }
    }

    /// Builds the initial offer. `with_audio` mirrors a real client offering
    /// its own mic as a send-only track — the direction `sfu::join` expects
    /// (see `src/sfu.rs`'s `Event::MediaAdded` handling).
    fn offer(&mut self, with_audio: bool) -> SdpOffer {
        let mut change = self.rtc.sdp_api();
        if with_audio {
            change.add_media(MediaKind::Audio, Direction::SendOnly, None, None, None);
        }
        let (offer, pending) = change.apply().expect("offer should produce an SDP change");
        self.pending = Some(pending);
        offer
    }

    fn accept_answer(&mut self, answer: SdpAnswer) {
        let pending = self
            .pending
            .take()
            .expect("no pending offer to accept an answer for");
        self.rtc
            .sdp_api()
            .accept_answer(pending, answer)
            .expect("answer should be accepted");
    }

    /// Accepts a server-initiated renegotiation offer (fan-out for another
    /// participant's track — see `sfu::negotiate_if_needed`), returning the
    /// answer to send back.
    fn accept_renegotiate_offer(&mut self, offer: SdpOffer) -> SdpAnswer {
        self.rtc
            .sdp_api()
            .accept_offer(offer)
            .expect("renegotiate offer should be accepted")
    }

    /// Pumps this peer's Rtc against its real UDP socket until `condition`
    /// holds, panicking if it doesn't within `timeout` — a hang here means
    /// the negotiation got stuck, which is a clearer failure than the test
    /// just timing out at the harness level.
    async fn drive_until(&mut self, timeout: Duration, mut condition: impl FnMut(&Rtc) -> bool) {
        let deadline = Instant::now() + timeout;
        let mut buf = vec![0u8; 2000];

        loop {
            if condition(&self.rtc) {
                return;
            }
            assert!(
                Instant::now() <= deadline,
                "FakePeer did not reach the expected state within {timeout:?}"
            );

            loop {
                match self
                    .rtc
                    .poll_output()
                    .expect("poll_output should not error")
                {
                    Output::Timeout(_) => break,
                    Output::Transmit(t) => {
                        let _ = self.socket.send_to(&t.contents, t.destination).await;
                    }
                    Output::Event(_) => {}
                }
            }

            let recv =
                tokio::time::timeout(Duration::from_millis(15), self.socket.recv_from(&mut buf))
                    .await;
            match recv {
                Ok(Ok((n, source))) => {
                    let destination = self
                        .socket
                        .local_addr()
                        .expect("socket should have an addr");
                    let input = Input::Receive(
                        Instant::now(),
                        Receive {
                            proto: Protocol::Udp,
                            source,
                            destination,
                            contents: (&buf[..n])
                                .try_into()
                                .expect("datagram should fit the receive buffer"),
                        },
                    );
                    let _ = self.rtc.handle_input(input);
                }
                _ => {
                    let _ = self.rtc.handle_input(Input::Timeout(Instant::now()));
                }
            }
        }
    }
}

/// Joins one `FakePeer` over `ws` (already IDENTIFY'd) all the way to a
/// connected ICE+DTLS session, returning it.
async fn join_and_connect(ws: &mut WsStream) -> FakePeer {
    let mut peer = FakePeer::new().await;
    let offer = peer.offer(true);
    send_json(ws, json!({ "op": "OFFER", "d": { "sdp": offer } })).await;
    let answer_msg = recv_json(ws).await;
    assert_eq!(answer_msg["op"], "ANSWER");
    peer.accept_answer(answer_from(&answer_msg));
    peer.drive_until(Duration::from_secs(5), |rtc| rtc.is_connected())
        .await;
    peer
}

async fn identify(ws: &mut WsStream, token: &str) {
    send_json(
        ws,
        json!({ "op": "IDENTIFY", "d": { "voice_token": token } }),
    )
    .await;
    assert_eq!(recv_json(ws).await["op"], "READY");
}

#[tokio::test]
async fn join_reaches_connected_and_fires_joined_webhook() {
    let (webhook_url, webhook_calls) = spawn_mock_webhook().await;
    let config = test_config(webhook_url);
    let ws_url = spawn_media_app(config.clone()).await;

    let user_id = Uuid::new_v4();
    let channel_id = Uuid::new_v4();
    let token = issue_voice_token(&config, user_id, channel_id);

    let mut ws = connect_ws(&ws_url).await;
    identify(&mut ws, &token).await;
    join_and_connect(&mut ws).await;

    wait_for_webhook_calls(&webhook_calls, 1, Duration::from_secs(2)).await;

    let calls = webhook_calls.0.lock().unwrap();
    assert_eq!(calls.len(), 1);
    assert_eq!(calls[0]["event"], "joined");
    assert_eq!(calls[0]["user_id"], user_id.to_string());
    assert_eq!(calls[0]["channel_id"], channel_id.to_string());
}

#[tokio::test]
async fn invalid_voice_token_is_rejected_before_offer() {
    let (webhook_url, webhook_calls) = spawn_mock_webhook().await;
    let config = test_config(webhook_url);
    let ws_url = spawn_media_app(config).await;

    let mut ws = connect_ws(&ws_url).await;
    send_json(
        &mut ws,
        json!({ "op": "IDENTIFY", "d": { "voice_token": "not-a-real-token" } }),
    )
    .await;

    let event = recv_json(&mut ws).await;
    assert_eq!(event["op"], "ERROR");
    assert_eq!(event["d"]["message"], "invalid or expired voice token");

    assert!(
        try_recv_json(&mut ws).await.is_none(),
        "connection should end after the error"
    );
    assert!(webhook_calls.0.lock().unwrap().is_empty());
}

#[tokio::test]
async fn offer_before_identify_is_rejected() {
    let (webhook_url, _webhook_calls) = spawn_mock_webhook().await;
    let config = test_config(webhook_url);
    let ws_url = spawn_media_app(config).await;

    let mut ws = connect_ws(&ws_url).await;
    let mut peer = FakePeer::new().await;
    // A first-ever offer needs at least one change (e.g. a media track) —
    // an empty offer has nothing to negotiate and `apply()` returns `None`.
    // Irrelevant to what this test actually checks (the ordering guard).
    let offer = peer.offer(true);

    send_json(&mut ws, json!({ "op": "OFFER", "d": { "sdp": offer } })).await;

    let event = recv_json(&mut ws).await;
    assert_eq!(event["op"], "ERROR");
    assert_eq!(
        event["d"]["message"],
        "expected IDENTIFY as the first message"
    );
}

#[tokio::test]
async fn leaving_fires_left_webhook() {
    let (webhook_url, webhook_calls) = spawn_mock_webhook().await;
    let config = test_config(webhook_url);
    let ws_url = spawn_media_app(config.clone()).await;

    let user_id = Uuid::new_v4();
    let channel_id = Uuid::new_v4();
    let token = issue_voice_token(&config, user_id, channel_id);

    let mut ws = connect_ws(&ws_url).await;
    identify(&mut ws, &token).await;
    join_and_connect(&mut ws).await;

    // Wait for the joined webhook first so the next assertion is unambiguously
    // about the "left" call, not a race with "joined".
    wait_for_webhook_calls(&webhook_calls, 1, Duration::from_secs(2)).await;

    send_json(&mut ws, json!({ "op": "LEAVE" })).await;

    wait_for_webhook_calls(&webhook_calls, 2, Duration::from_secs(2)).await;

    let calls = webhook_calls.0.lock().unwrap();
    assert_eq!(calls[1]["event"], "left");
    assert_eq!(calls[1]["user_id"], user_id.to_string());
    assert_eq!(calls[1]["channel_id"], channel_id.to_string());
}

#[tokio::test]
async fn second_peer_join_triggers_renegotiate_offer_for_first_peer() {
    let (webhook_url, _webhook_calls) = spawn_mock_webhook().await;
    let config = test_config(webhook_url);
    let ws_url = spawn_media_app(config.clone()).await;
    let channel_id = Uuid::new_v4();

    let token_a = issue_voice_token(&config, Uuid::new_v4(), channel_id);
    let mut ws_a = connect_ws(&ws_url).await;
    identify(&mut ws_a, &token_a).await;
    let mut peer_a = join_and_connect(&mut ws_a).await;

    let token_b = issue_voice_token(&config, Uuid::new_v4(), channel_id);
    let mut ws_b = connect_ws(&ws_url).await;
    identify(&mut ws_b, &token_b).await;
    join_and_connect(&mut ws_b).await;

    // The first peer should now be asked to renegotiate for peer B's track.
    let renegotiate = recv_json(&mut ws_a).await;
    assert_eq!(renegotiate["op"], "RENEGOTIATE_OFFER");
    let answer = peer_a.accept_renegotiate_offer(offer_from(&renegotiate));
    send_json(&mut ws_a, json!({ "op": "ANSWER", "d": { "sdp": answer } })).await;
}
