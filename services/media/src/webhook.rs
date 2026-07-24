//! Internal presence webhook: `frend-media` is the only source of truth for
//! who is actually connected (ICE connection state), so it pushes
//! join/leave notifications to `services/api`, which relays them over its
//! WS gateway. See ADR 0007 — deliberately not persisted anywhere, and
//! deliberately not client-reported (a client can crash mid-call and never
//! report "left").

use serde::Serialize;
use uuid::Uuid;

use crate::config::Config;

#[derive(Serialize)]
#[serde(rename_all = "snake_case")]
pub enum VoiceStateEvent {
    Joined,
    Left,
}

#[derive(Serialize)]
struct VoiceStatePayload {
    event: VoiceStateEvent,
    user_id: Uuid,
    channel_id: Uuid,
}

/// Fire-and-forget: never called from a path that should block the SFU's
/// single run loop on network I/O, so callers spawn this rather than
/// awaiting it inline.
pub async fn notify_state_change(
    config: &Config,
    event: VoiceStateEvent,
    user_id: Uuid,
    channel_id: Uuid,
) {
    let client = reqwest::Client::new();
    let url = format!("{}/internal/voice/state", config.api_internal_url);
    let result = client
        .post(&url)
        .header("X-Internal-Secret", &config.internal_secret)
        .json(&VoiceStatePayload {
            event,
            user_id,
            channel_id,
        })
        .send()
        .await;

    if let Err(err) = result {
        tracing::warn!("voice presence webhook to {url} failed: {err}");
    }
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use axum::extract::State;
    use axum::http::{HeaderMap, StatusCode};
    use axum::routing::post;
    use axum::{Json, Router};
    use serde_json::Value;
    use tokio::net::TcpListener;

    use super::*;

    #[derive(Clone, Default)]
    struct Captured(Arc<Mutex<Vec<(HeaderMap, Value)>>>);

    async fn capture(
        State(state): State<Captured>,
        headers: HeaderMap,
        Json(body): Json<Value>,
    ) -> StatusCode {
        state.0.lock().unwrap().push((headers, body));
        StatusCode::NO_CONTENT
    }

    async fn spawn_capture_server() -> (String, Captured) {
        let state = Captured::default();
        let app = Router::new()
            .route("/internal/voice/state", post(capture))
            .with_state(state.clone());
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("failed to bind an ephemeral port");
        let addr = listener.local_addr().expect("listener should have an addr");
        tokio::spawn(async move {
            axum::serve(listener, app).await.unwrap();
        });
        (format!("http://{addr}"), state)
    }

    fn test_config(api_internal_url: String) -> Config {
        Config {
            host: "127.0.0.1".parse().unwrap(),
            port: 0,
            public_ip: "127.0.0.1".parse().unwrap(),
            jwt_secret: "test-secret".to_string(),
            api_internal_url,
            internal_secret: "shh".to_string(),
        }
    }

    #[tokio::test]
    async fn notify_state_change_posts_joined_with_expected_body_and_header() {
        let (base_url, captured) = spawn_capture_server().await;
        let config = test_config(base_url);
        let user_id = Uuid::new_v4();
        let channel_id = Uuid::new_v4();

        notify_state_change(&config, VoiceStateEvent::Joined, user_id, channel_id).await;

        let calls = captured.0.lock().unwrap();
        assert_eq!(calls.len(), 1);
        let (headers, body) = &calls[0];
        assert_eq!(headers.get("x-internal-secret").unwrap(), "shh");
        assert_eq!(body["event"], "joined");
        assert_eq!(body["user_id"], user_id.to_string());
        assert_eq!(body["channel_id"], channel_id.to_string());
    }

    #[tokio::test]
    async fn notify_state_change_posts_left() {
        let (base_url, captured) = spawn_capture_server().await;
        let config = test_config(base_url);
        let user_id = Uuid::new_v4();
        let channel_id = Uuid::new_v4();

        notify_state_change(&config, VoiceStateEvent::Left, user_id, channel_id).await;

        let calls = captured.0.lock().unwrap();
        assert_eq!(calls.len(), 1);
        assert_eq!(calls[0].1["event"], "left");
    }

    #[tokio::test]
    async fn notify_state_change_does_not_panic_when_target_is_unreachable() {
        // Bind then drop immediately to get a port nothing is listening on.
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("failed to bind an ephemeral port");
        let addr = listener.local_addr().expect("listener should have an addr");
        drop(listener);

        let config = test_config(format!("http://{addr}"));
        notify_state_change(
            &config,
            VoiceStateEvent::Joined,
            Uuid::new_v4(),
            Uuid::new_v4(),
        )
        .await;
        // Reaching here without panicking/hanging is the assertion.
    }
}
