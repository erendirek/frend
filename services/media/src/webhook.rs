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
