//! WebSocket gateway: auth handshake, channel subscriptions, message
//! fan-out, and simple in-memory presence. Sending a message stays REST-only
//! (`POST /channels/:id/messages`, see `routes::messages`) — the gateway only
//! pushes `MESSAGE_CREATE`/`PRESENCE_UPDATE` events to subscribed clients.
//!
//! JSON protocol, modeled on Discord's op/data envelope:
//!   client -> server: IDENTIFY{token}, SUBSCRIBE{channel_id}, UNSUBSCRIBE{channel_id}
//!   server -> client: READY{user_id}, MESSAGE_CREATE{message}, PRESENCE_UPDATE{channel_id,user_ids}, ERROR{message}
//! Not part of the REST/OpenAPI contract — WebSocket isn't representable there.

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, RwLock};
use std::time::Duration;

use axum::extract::ws::{Message as WsMessage, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::response::Response;
use frend_domain::dto::{FriendshipResponse, MessageResponse};
use frend_domain::ports::ChannelRepository;
use serde::{Deserialize, Serialize};
use tokio::sync::mpsc;
use tokio::time::timeout;
use uuid::Uuid;

use crate::channel_authz::authorize_channel_access;
use crate::state::AppState;

#[derive(Debug, Deserialize)]
#[serde(tag = "op", content = "d", rename_all = "SCREAMING_SNAKE_CASE")]
enum ClientOp {
    Identify { token: String },
    Subscribe { channel_id: Uuid },
    Unsubscribe { channel_id: Uuid },
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "op", content = "d", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ServerEvent {
    Ready {
        user_id: Uuid,
    },
    MessageCreate {
        message: MessageResponse,
    },
    PresenceUpdate {
        channel_id: Uuid,
        user_ids: Vec<Uuid>,
    },
    FriendRequestCreate {
        request: FriendshipResponse,
    },
    FriendRequestAccept {
        friend: FriendshipResponse,
    },
    FriendRequestDecline {
        user_id: Uuid,
    },
    /// Pushed when `services/media`'s internal webhook reports a
    /// participant joining/leaving a voice channel (ADR 0007) — presence is
    /// authoritative from the media service's own ICE connection state,
    /// never persisted, and reuses this same channel-subscriber broadcast
    /// as `MESSAGE_CREATE`/`PRESENCE_UPDATE`.
    VoiceStateUpdate {
        channel_id: Uuid,
        user_ids: Vec<Uuid>,
    },
    Error {
        message: String,
    },
}

type Subscriber = (Uuid, mpsc::UnboundedSender<ServerEvent>);

/// In-memory subscription registry: which connections are listening on which
/// channels, and which user each connection belongs to (for presence).
///
/// A plain `std::sync::RwLock` rather than tokio's: `UnboundedSender::send`
/// is synchronous, so the whole mutate-then-fan-out critical section never
/// awaits — using std's lock keeps that section trivially non-async and lets
/// connection cleanup live in a `Drop` impl, which can't `.await`.
#[derive(Default)]
pub struct GatewayState {
    channels: RwLock<HashMap<Uuid, HashMap<Uuid, Subscriber>>>,
    /// Per-user connection registry, independent of channel subscription —
    /// lets an event reach a user (e.g. a friend request) regardless of
    /// whether they're subscribed to any channel. Keyed by user_id, then by
    /// conn_id to support multiple simultaneous connections (multi-tab).
    users: RwLock<HashMap<Uuid, HashMap<Uuid, mpsc::UnboundedSender<ServerEvent>>>>,
    /// Who's currently in each voice channel, per `services/media`'s
    /// presence webhook (ADR 0007) — not connections (voice participants
    /// aren't connected to this gateway at all), just user ids for
    /// broadcasting `VoiceStateUpdate` to the channel's text subscribers.
    voice_channels: RwLock<HashMap<Uuid, HashSet<Uuid>>>,
}

impl GatewayState {
    pub fn new() -> Self {
        Self::default()
    }

    /// Registers `conn_id` (owned by `user_id`) as subscribed to `channel_id`
    /// and broadcasts the resulting presence list — mutation and fan-out
    /// happen under one lock acquisition so presence updates can't reorder
    /// relative to the subscribe that produced them.
    pub fn subscribe(
        &self,
        channel_id: Uuid,
        conn_id: Uuid,
        user_id: Uuid,
        tx: mpsc::UnboundedSender<ServerEvent>,
    ) {
        let mut guard = self.channels.write().unwrap_or_else(|e| e.into_inner());
        let channel = guard.entry(channel_id).or_default();
        channel.insert(conn_id, (user_id, tx));
        let event = ServerEvent::PresenceUpdate {
            channel_id,
            user_ids: online_user_ids(channel),
        };
        broadcast_locked(channel, &event);
    }

    /// Removes `conn_id` from `channel_id` and broadcasts updated presence to
    /// whoever remains; drops the channel entry entirely once empty.
    pub fn unsubscribe(&self, channel_id: Uuid, conn_id: Uuid) {
        let mut guard = self.channels.write().unwrap_or_else(|e| e.into_inner());
        let mut now_empty = false;
        if let Some(channel) = guard.get_mut(&channel_id) {
            channel.remove(&conn_id);
            if channel.is_empty() {
                now_empty = true;
            } else {
                let event = ServerEvent::PresenceUpdate {
                    channel_id,
                    user_ids: online_user_ids(channel),
                };
                broadcast_locked(channel, &event);
            }
        }
        if now_empty {
            guard.remove(&channel_id);
        }
    }

    /// Fans `event` out to every connection currently subscribed to `channel_id`.
    pub fn broadcast(&self, channel_id: Uuid, event: ServerEvent) {
        let guard = self.channels.read().unwrap_or_else(|e| e.into_inner());
        if let Some(channel) = guard.get(&channel_id) {
            broadcast_locked(channel, &event);
        }
    }

    /// Registers `conn_id` (owned by `user_id`) in the per-user registry, so
    /// `send_to_user` can reach it regardless of channel subscription.
    pub fn register_connection(
        &self,
        user_id: Uuid,
        conn_id: Uuid,
        tx: mpsc::UnboundedSender<ServerEvent>,
    ) {
        let mut guard = self.users.write().unwrap_or_else(|e| e.into_inner());
        guard.entry(user_id).or_default().insert(conn_id, tx);
    }

    /// Removes `conn_id` from `user_id`'s registry entry, dropping the entry
    /// entirely once the user has no connections left.
    pub fn deregister_connection(&self, user_id: Uuid, conn_id: Uuid) {
        let mut guard = self.users.write().unwrap_or_else(|e| e.into_inner());
        if let Some(connections) = guard.get_mut(&user_id) {
            connections.remove(&conn_id);
            if connections.is_empty() {
                guard.remove(&user_id);
            }
        }
    }

    /// Fans `event` out to every connection `user_id` currently has open, if
    /// any — a no-op if the user isn't connected.
    pub fn send_to_user(&self, user_id: Uuid, event: ServerEvent) {
        let guard = self.users.read().unwrap_or_else(|e| e.into_inner());
        if let Some(connections) = guard.get(&user_id) {
            for tx in connections.values() {
                let _ = tx.send(event.clone());
            }
        }
    }

    /// Records `user_id` as present in `channel_id`'s voice session and
    /// broadcasts the updated participant list to the channel's text
    /// subscribers.
    pub fn voice_join(&self, channel_id: Uuid, user_id: Uuid) {
        let user_ids = {
            let mut guard = self
                .voice_channels
                .write()
                .unwrap_or_else(|e| e.into_inner());
            let members = guard.entry(channel_id).or_default();
            members.insert(user_id);
            members.iter().copied().collect()
        };
        self.broadcast(
            channel_id,
            ServerEvent::VoiceStateUpdate {
                channel_id,
                user_ids,
            },
        );
    }

    /// Removes `user_id` from `channel_id`'s voice session and broadcasts
    /// the updated participant list.
    pub fn voice_leave(&self, channel_id: Uuid, user_id: Uuid) {
        let user_ids = {
            let mut guard = self
                .voice_channels
                .write()
                .unwrap_or_else(|e| e.into_inner());
            let Some(members) = guard.get_mut(&channel_id) else {
                return;
            };
            members.remove(&user_id);
            let remaining = members.iter().copied().collect();
            if members.is_empty() {
                guard.remove(&channel_id);
            }
            remaining
        };
        self.broadcast(
            channel_id,
            ServerEvent::VoiceStateUpdate {
                channel_id,
                user_ids,
            },
        );
    }
}

fn online_user_ids(channel: &HashMap<Uuid, Subscriber>) -> Vec<Uuid> {
    channel
        .values()
        .map(|(user_id, _)| *user_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect()
}

fn broadcast_locked(channel: &HashMap<Uuid, Subscriber>, event: &ServerEvent) {
    for (_, tx) in channel.values() {
        let _ = tx.send(event.clone());
    }
}

/// Unsubscribes a connection from every channel it joined and from the
/// per-user registry, on drop — runs on clean disconnect, error, or panic
/// alike, so cleanup can never be skipped.
struct ConnGuard {
    conn_id: Uuid,
    user_id: Uuid,
    gateway: Arc<GatewayState>,
    subscribed: HashSet<Uuid>,
}

impl Drop for ConnGuard {
    fn drop(&mut self) {
        for channel_id in self.subscribed.drain() {
            self.gateway.unsubscribe(channel_id, self.conn_id);
        }
        self.gateway
            .deregister_connection(self.user_id, self.conn_id);
    }
}

pub async fn ws_handler(ws: WebSocketUpgrade, State(state): State<AppState>) -> Response {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(mut socket: WebSocket, state: AppState) {
    let Some(user_id) = identify(&mut socket, &state).await else {
        return;
    };
    if send_event(&mut socket, &ServerEvent::Ready { user_id })
        .await
        .is_err()
    {
        return;
    }

    let conn_id = Uuid::new_v4();
    let (tx, mut rx) = mpsc::unbounded_channel::<ServerEvent>();
    state
        .gateway
        .register_connection(user_id, conn_id, tx.clone());
    let mut guard = ConnGuard {
        conn_id,
        user_id,
        gateway: state.gateway.clone(),
        subscribed: HashSet::new(),
    };

    loop {
        tokio::select! {
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(WsMessage::Text(text))) => {
                        handle_client_op(&text, &state, user_id, conn_id, &tx, &mut guard.subscribed).await;
                    }
                    Some(Ok(WsMessage::Close(_))) | None => break,
                    Some(Ok(_)) => {}
                    Some(Err(_)) => break,
                }
            }
            Some(event) = rx.recv() => {
                if send_event(&mut socket, &event).await.is_err() {
                    break;
                }
            }
        }
    }
}

/// Waits for the connection's first message to be a valid `IDENTIFY` within
/// a 5s window; anything else (timeout, wrong op, bad/expired token) ends the
/// connection before anything is registered in `GatewayState`.
async fn identify(socket: &mut WebSocket, state: &AppState) -> Option<Uuid> {
    let Ok(Some(Ok(WsMessage::Text(text)))) = timeout(Duration::from_secs(5), socket.recv()).await
    else {
        return None;
    };
    let Ok(ClientOp::Identify { token }) = serde_json::from_str::<ClientOp>(&text) else {
        let _ = send_event(
            socket,
            &ServerEvent::Error {
                message: "expected IDENTIFY as the first message".to_string(),
            },
        )
        .await;
        return None;
    };
    match frend_auth::verify_access_token(&token, &state.jwt.secret) {
        Ok(claims) => Some(claims.sub),
        Err(_) => {
            let _ = send_event(
                socket,
                &ServerEvent::Error {
                    message: "invalid or expired token".to_string(),
                },
            )
            .await;
            None
        }
    }
}

async fn handle_client_op(
    text: &str,
    state: &AppState,
    user_id: Uuid,
    conn_id: Uuid,
    tx: &mpsc::UnboundedSender<ServerEvent>,
    subscribed: &mut HashSet<Uuid>,
) {
    let op = match serde_json::from_str::<ClientOp>(text) {
        Ok(op) => op,
        Err(_) => {
            let _ = tx.send(ServerEvent::Error {
                message: "unrecognized operation".to_string(),
            });
            return;
        }
    };

    match op {
        ClientOp::Identify { .. } => {
            let _ = tx.send(ServerEvent::Error {
                message: "already identified".to_string(),
            });
        }
        ClientOp::Subscribe { channel_id } => {
            match authorize_channel_member(state, channel_id, user_id).await {
                Ok(()) => {
                    state
                        .gateway
                        .subscribe(channel_id, conn_id, user_id, tx.clone());
                    subscribed.insert(channel_id);
                }
                Err(message) => {
                    let _ = tx.send(ServerEvent::Error { message });
                }
            }
        }
        ClientOp::Unsubscribe { channel_id } => {
            state.gateway.unsubscribe(channel_id, conn_id);
            subscribed.remove(&channel_id);
        }
    }
}

async fn authorize_channel_member(
    state: &AppState,
    channel_id: Uuid,
    user_id: Uuid,
) -> Result<(), String> {
    let channel = state
        .channel_repo
        .find_by_id(channel_id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "channel not found".to_string())?;
    authorize_channel_access(state, &channel, user_id)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

async fn send_event(socket: &mut WebSocket, event: &ServerEvent) -> Result<(), axum::Error> {
    let text = serde_json::to_string(event).expect("ServerEvent always serializes");
    socket.send(WsMessage::Text(text)).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn send_to_user_fans_out_to_every_registered_connection() {
        let gateway = GatewayState::new();
        let user_id = Uuid::new_v4();
        let (tx1, mut rx1) = mpsc::unbounded_channel();
        let (tx2, mut rx2) = mpsc::unbounded_channel();
        gateway.register_connection(user_id, Uuid::new_v4(), tx1);
        gateway.register_connection(user_id, Uuid::new_v4(), tx2);

        gateway.send_to_user(user_id, ServerEvent::FriendRequestDecline { user_id });

        assert!(rx1.try_recv().is_ok());
        assert!(rx2.try_recv().is_ok());
    }

    #[test]
    fn send_to_user_is_a_no_op_for_an_unregistered_user() {
        let gateway = GatewayState::new();
        // No panic, no error — just nothing to send to.
        gateway.send_to_user(
            Uuid::new_v4(),
            ServerEvent::FriendRequestDecline {
                user_id: Uuid::new_v4(),
            },
        );
    }

    #[test]
    fn deregister_connection_stops_further_delivery() {
        let gateway = GatewayState::new();
        let user_id = Uuid::new_v4();
        let conn_id = Uuid::new_v4();
        let (tx, mut rx) = mpsc::unbounded_channel();
        gateway.register_connection(user_id, conn_id, tx);
        gateway.deregister_connection(user_id, conn_id);

        gateway.send_to_user(user_id, ServerEvent::FriendRequestDecline { user_id });

        assert!(rx.try_recv().is_err());
    }
}
