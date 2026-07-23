use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use frend_domain::dto::{CreateMessageRequest, MessageResponse};
use frend_domain::entities::Channel;
use frend_domain::errors::GuildError;
use frend_domain::ports::{ChannelRepository, MessageRepository};
use serde::Deserialize;
use uuid::Uuid;

use crate::channel_authz::authorize_channel_access;
use crate::error::ApiError;
use crate::extractors::AuthUser;
use crate::gateway::ServerEvent;
use crate::state::AppState;

#[derive(Debug, Deserialize)]
pub struct ListMessagesQuery {
    pub limit: Option<i64>,
    pub before: Option<Uuid>,
}

async fn load_channel(state: &AppState, channel_id: Uuid) -> Result<Channel, GuildError> {
    state
        .channel_repo
        .find_by_id(channel_id)
        .await?
        .ok_or(GuildError::ChannelNotFound)
}

#[utoipa::path(
    post,
    path = "/channels/{channel_id}/messages",
    request_body = CreateMessageRequest,
    responses(
        (status = 201, description = "Message created", body = MessageResponse),
        (status = 400, description = "Invalid content"),
        (status = 403, description = "Not a member of this guild"),
        (status = 404, description = "Channel not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "messages"
)]
pub async fn create_message(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(channel_id): Path<Uuid>,
    Json(payload): Json<CreateMessageRequest>,
) -> Result<(StatusCode, Json<MessageResponse>), ApiError> {
    payload.validate()?;
    let channel = load_channel(&state, channel_id).await?;
    authorize_channel_access(&state, &channel, auth_user.user_id).await?;

    let message = state
        .message_repo
        .create(channel_id, auth_user.user_id, payload.content.trim())
        .await?;
    let response = MessageResponse::from(&message);
    state.gateway.broadcast(
        channel_id,
        ServerEvent::MessageCreate {
            message: response.clone(),
        },
    );

    Ok((StatusCode::CREATED, Json(response)))
}

#[utoipa::path(
    get,
    path = "/channels/{channel_id}/messages",
    params(
        ("channel_id" = Uuid, Path, description = "Channel id"),
        ("limit" = Option<i64>, Query, description = "Max messages to return (default 50, max 100)"),
        ("before" = Option<Uuid>, Query, description = "Return messages older than this message id"),
    ),
    responses(
        (status = 200, description = "Messages in this channel, newest first", body = Vec<MessageResponse>),
        (status = 403, description = "Not a member of this guild"),
        (status = 404, description = "Channel not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "messages"
)]
pub async fn list_messages(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(channel_id): Path<Uuid>,
    Query(params): Query<ListMessagesQuery>,
) -> Result<Json<Vec<MessageResponse>>, ApiError> {
    let channel = load_channel(&state, channel_id).await?;
    authorize_channel_access(&state, &channel, auth_user.user_id).await?;

    let messages = state
        .message_repo
        .list_for_channel(channel_id, params.limit.unwrap_or(50), params.before)
        .await?;
    Ok(Json(messages.iter().map(MessageResponse::from).collect()))
}
