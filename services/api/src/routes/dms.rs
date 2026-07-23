use axum::extract::State;
use axum::Json;
use frend_domain::dto::{DmChannelResponse, StartDmRequest};
use frend_domain::entities::{Channel, User};
use frend_domain::errors::AuthError;
use frend_domain::ports::{ChannelRepository, UserRepository};
use uuid::Uuid;

use crate::error::ApiError;
use crate::extractors::AuthUser;
use crate::friend_authz::require_friendship;
use crate::state::AppState;

/// Resolves the other participant of a DM channel already known to belong to
/// `user_id` (i.e. one returned by `list_dms_for_user`) — `dm_user_a`/
/// `dm_user_b` reference `users` with `ON DELETE CASCADE`, so the row can't
/// outlive its participants.
async fn resolve_counterpart(
    state: &AppState,
    channel: &Channel,
    user_id: Uuid,
) -> Result<User, ApiError> {
    let other_id = channel
        .dm_counterpart(user_id)
        .expect("list_dms_for_user only returns channels the caller participates in");
    let user = state
        .user_repo
        .find_by_id(other_id)
        .await?
        .expect("dm_user_a/b references users with ON DELETE CASCADE");
    Ok(user)
}

#[utoipa::path(
    post,
    path = "/dms",
    request_body = StartDmRequest,
    responses(
        (status = 200, description = "Existing or newly created DM channel", body = DmChannelResponse),
        (status = 400, description = "Cannot start a DM with yourself"),
        (status = 403, description = "You are not friends with this user"),
        (status = 404, description = "Target user not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "dms"
)]
pub async fn start_dm(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(payload): Json<StartDmRequest>,
) -> Result<Json<DmChannelResponse>, ApiError> {
    payload.validate(auth_user.user_id)?;
    let other_user = state
        .user_repo
        .find_by_id(payload.user_id)
        .await?
        .ok_or(AuthError::NotFound)?;
    require_friendship(&state, auth_user.user_id, payload.user_id).await?;

    let channel = state
        .channel_repo
        .find_or_create_dm(auth_user.user_id, payload.user_id)
        .await?;
    Ok(Json(DmChannelResponse::new(&channel, &other_user)))
}

#[utoipa::path(
    get,
    path = "/dms",
    responses(
        (status = 200, description = "DM channels for the current user, newest first", body = Vec<DmChannelResponse>),
    ),
    security(("bearer_auth" = [])),
    tag = "dms"
)]
pub async fn list_dms(
    State(state): State<AppState>,
    auth_user: AuthUser,
) -> Result<Json<Vec<DmChannelResponse>>, ApiError> {
    let channels = state
        .channel_repo
        .list_dms_for_user(auth_user.user_id)
        .await?;

    let mut responses = Vec::with_capacity(channels.len());
    for channel in &channels {
        let other_user = resolve_counterpart(&state, channel, auth_user.user_id).await?;
        responses.push(DmChannelResponse::new(channel, &other_user));
    }
    Ok(Json(responses))
}
