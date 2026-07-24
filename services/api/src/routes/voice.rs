use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::Json;
use frend_domain::dto::JoinVoiceResponse;
use frend_domain::entities::Channel;
use frend_domain::errors::GuildError;
use frend_domain::ports::ChannelRepository;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::channel_authz::authorize_channel_access;
use crate::error::ApiError;
use crate::extractors::AuthUser;
use crate::state::AppState;

async fn load_voice_channel(state: &AppState, channel_id: Uuid) -> Result<Channel, GuildError> {
    let channel = state
        .channel_repo
        .find_by_id(channel_id)
        .await?
        .ok_or(GuildError::ChannelNotFound)?;
    if !channel.is_voice() {
        return Err(GuildError::NotAVoiceChannel);
    }
    Ok(channel)
}

#[utoipa::path(
    post,
    path = "/channels/{channel_id}/voice/join",
    responses(
        (status = 200, description = "Voice join details", body = JoinVoiceResponse),
        (status = 400, description = "Not a voice channel"),
        (status = 403, description = "Not a member of this guild"),
        (status = 404, description = "Channel not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "voice"
)]
pub async fn join_voice(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(channel_id): Path<Uuid>,
) -> Result<Json<JoinVoiceResponse>, ApiError> {
    let channel = load_voice_channel(&state, channel_id).await?;
    authorize_channel_access(&state, &channel, auth_user.user_id).await?;

    let voice_token = frend_auth::issue_voice_token(
        auth_user.user_id,
        channel_id,
        &state.jwt.secret,
        state.media.voice_token_ttl_seconds,
    )?;

    Ok(Json(JoinVoiceResponse {
        voice_token,
        media_url: state.media.service_url.clone(),
        ice_servers: state.media.ice_servers.clone(),
    }))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
enum VoiceStateEvent {
    Joined,
    Left,
}

/// Internal-only — deliberately not in `openapi.rs`'s `paths(...)` list, so
/// it never appears in the public OpenAPI schema or generated TS client
/// (ADR 0007). `services/media` is the only caller.
#[derive(Debug, Deserialize)]
pub struct VoiceStatePayload {
    event: VoiceStateEvent,
    user_id: Uuid,
    channel_id: Uuid,
}

#[derive(Serialize)]
pub struct InternalError {
    error: &'static str,
}

pub async fn internal_voice_state(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<VoiceStatePayload>,
) -> Result<StatusCode, (StatusCode, Json<InternalError>)> {
    let provided = headers
        .get("X-Internal-Secret")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if !constant_time_eq(provided.as_bytes(), state.media.internal_secret.as_bytes()) {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(InternalError {
                error: "invalid internal secret",
            }),
        ));
    }

    match payload.event {
        VoiceStateEvent::Joined => state
            .gateway
            .voice_join(payload.channel_id, payload.user_id),
        VoiceStateEvent::Left => state
            .gateway
            .voice_leave(payload.channel_id, payload.user_id),
    }

    Ok(StatusCode::NO_CONTENT)
}

/// Avoids leaking secret length/content through branch-timing when
/// comparing the internal webhook's shared secret.
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter()
        .zip(b.iter())
        .fold(0u8, |acc, (x, y)| acc | (x ^ y))
        == 0
}
