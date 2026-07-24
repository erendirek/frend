use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use frend_domain::dto::{ChannelResponse, CreateChannelRequest, UpdateChannelRequest};
use frend_domain::errors::GuildError;
use frend_domain::ports::ChannelRepository;
use uuid::Uuid;

use crate::error::ApiError;
use crate::extractors::AuthUser;
use crate::guild_authz::{require_membership, require_owner};
use crate::state::AppState;

/// Fetches the channel and confirms it actually belongs to `guild_id`,
/// so a member of one guild can't reach a channel that lives in another
/// just by guessing its id.
async fn find_channel_in_guild(
    state: &AppState,
    guild_id: Uuid,
    channel_id: Uuid,
) -> Result<frend_domain::entities::Channel, GuildError> {
    let channel = state
        .channel_repo
        .find_by_id(channel_id)
        .await?
        .ok_or(GuildError::ChannelNotFound)?;
    if channel.guild_id != Some(guild_id) {
        return Err(GuildError::ChannelNotFound);
    }
    Ok(channel)
}

#[utoipa::path(
    post,
    path = "/guilds/{guild_id}/channels",
    request_body = CreateChannelRequest,
    responses(
        (status = 201, description = "Channel created", body = ChannelResponse),
        (status = 400, description = "Invalid name"),
        (status = 403, description = "Not a member of this guild"),
    ),
    security(("bearer_auth" = [])),
    tag = "channels"
)]
pub async fn create_channel(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(guild_id): Path<Uuid>,
    Json(payload): Json<CreateChannelRequest>,
) -> Result<(StatusCode, Json<ChannelResponse>), ApiError> {
    payload.validate()?;
    require_membership(&state, guild_id, auth_user.user_id).await?;

    let channel = if payload.is_voice() {
        state
            .channel_repo
            .create_voice(guild_id, &payload.name)
            .await?
    } else {
        state.channel_repo.create(guild_id, &payload.name).await?
    };
    Ok((StatusCode::CREATED, Json(ChannelResponse::from(&channel))))
}

#[utoipa::path(
    get,
    path = "/guilds/{guild_id}/channels",
    responses(
        (status = 200, description = "Channels in this guild", body = Vec<ChannelResponse>),
        (status = 403, description = "Not a member of this guild"),
    ),
    security(("bearer_auth" = [])),
    tag = "channels"
)]
pub async fn list_channels(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(guild_id): Path<Uuid>,
) -> Result<Json<Vec<ChannelResponse>>, ApiError> {
    require_membership(&state, guild_id, auth_user.user_id).await?;
    let channels = state.channel_repo.list_for_guild(guild_id).await?;
    Ok(Json(channels.iter().map(ChannelResponse::from).collect()))
}

#[utoipa::path(
    patch,
    path = "/guilds/{guild_id}/channels/{channel_id}",
    request_body = UpdateChannelRequest,
    responses(
        (status = 200, description = "Channel renamed", body = ChannelResponse),
        (status = 400, description = "Invalid name"),
        (status = 403, description = "Only the owner can rename a channel"),
        (status = 404, description = "Channel not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "channels"
)]
pub async fn update_channel(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((guild_id, channel_id)): Path<(Uuid, Uuid)>,
    Json(payload): Json<UpdateChannelRequest>,
) -> Result<Json<ChannelResponse>, ApiError> {
    payload.validate()?;
    require_owner(&state, guild_id, auth_user.user_id).await?;
    find_channel_in_guild(&state, guild_id, channel_id).await?;

    let channel = state
        .channel_repo
        .update_name(channel_id, &payload.name)
        .await?;
    Ok(Json(ChannelResponse::from(&channel)))
}

#[utoipa::path(
    delete,
    path = "/guilds/{guild_id}/channels/{channel_id}",
    responses(
        (status = 204, description = "Channel deleted"),
        (status = 403, description = "Only the owner can delete a channel"),
        (status = 404, description = "Channel not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "channels"
)]
pub async fn delete_channel(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path((guild_id, channel_id)): Path<(Uuid, Uuid)>,
) -> Result<StatusCode, ApiError> {
    require_owner(&state, guild_id, auth_user.user_id).await?;
    find_channel_in_guild(&state, guild_id, channel_id).await?;

    state.channel_repo.delete(channel_id).await?;
    Ok(StatusCode::NO_CONTENT)
}
