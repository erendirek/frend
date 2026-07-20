use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use frend_domain::dto::{
    CreateGuildRequest, GuildMemberResponse, GuildResponse, UpdateGuildRequest,
};
use frend_domain::entities::{ROLE_MEMBER, ROLE_OWNER};
use frend_domain::errors::GuildError;
use frend_domain::ports::{GuildMemberRepository, GuildRepository};
use uuid::Uuid;

use crate::error::ApiError;
use crate::extractors::AuthUser;
use crate::guild_authz::{require_membership, require_owner};
use crate::state::AppState;

#[utoipa::path(
    post,
    path = "/guilds",
    request_body = CreateGuildRequest,
    responses(
        (status = 201, description = "Guild created", body = GuildResponse),
        (status = 400, description = "Invalid name"),
    ),
    security(("bearer_auth" = [])),
    tag = "guilds"
)]
pub async fn create_guild(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(payload): Json<CreateGuildRequest>,
) -> Result<(StatusCode, Json<GuildResponse>), ApiError> {
    payload.validate()?;

    let guild = state
        .guild_repo
        .create(&payload.name, auth_user.user_id)
        .await?;
    state
        .guild_member_repo
        .add(guild.id, auth_user.user_id, ROLE_OWNER)
        .await?;

    Ok((StatusCode::CREATED, Json(GuildResponse::from(&guild))))
}

#[utoipa::path(
    get,
    path = "/guilds",
    responses(
        (status = 200, description = "Guilds the current user is a member of", body = Vec<GuildResponse>),
    ),
    security(("bearer_auth" = [])),
    tag = "guilds"
)]
pub async fn list_guilds(
    State(state): State<AppState>,
    auth_user: AuthUser,
) -> Result<Json<Vec<GuildResponse>>, ApiError> {
    let guilds = state.guild_repo.list_for_user(auth_user.user_id).await?;
    Ok(Json(guilds.iter().map(GuildResponse::from).collect()))
}

#[utoipa::path(
    get,
    path = "/guilds/{guild_id}",
    responses(
        (status = 200, description = "Guild detail", body = GuildResponse),
        (status = 403, description = "Not a member of this guild"),
        (status = 404, description = "Guild not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "guilds"
)]
pub async fn get_guild(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(guild_id): Path<Uuid>,
) -> Result<Json<GuildResponse>, ApiError> {
    require_membership(&state, guild_id, auth_user.user_id).await?;
    let guild = state
        .guild_repo
        .find_by_id(guild_id)
        .await?
        .ok_or(GuildError::NotFound)?;
    Ok(Json(GuildResponse::from(&guild)))
}

#[utoipa::path(
    patch,
    path = "/guilds/{guild_id}",
    request_body = UpdateGuildRequest,
    responses(
        (status = 200, description = "Guild renamed", body = GuildResponse),
        (status = 400, description = "Invalid name"),
        (status = 403, description = "Only the owner can rename the guild"),
        (status = 404, description = "Guild not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "guilds"
)]
pub async fn update_guild(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(guild_id): Path<Uuid>,
    Json(payload): Json<UpdateGuildRequest>,
) -> Result<Json<GuildResponse>, ApiError> {
    payload.validate()?;
    require_owner(&state, guild_id, auth_user.user_id).await?;

    let guild = state
        .guild_repo
        .update_name(guild_id, &payload.name)
        .await?;
    Ok(Json(GuildResponse::from(&guild)))
}

#[utoipa::path(
    delete,
    path = "/guilds/{guild_id}",
    responses(
        (status = 204, description = "Guild deleted"),
        (status = 403, description = "Only the owner can delete the guild"),
        (status = 404, description = "Guild not found"),
    ),
    security(("bearer_auth" = [])),
    tag = "guilds"
)]
pub async fn delete_guild(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(guild_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    require_owner(&state, guild_id, auth_user.user_id).await?;
    state.guild_repo.delete(guild_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/guilds/{guild_id}/join",
    responses(
        (status = 201, description = "Joined the guild", body = GuildMemberResponse),
        (status = 404, description = "Guild not found"),
        (status = 409, description = "Already a member"),
    ),
    security(("bearer_auth" = [])),
    tag = "guilds"
)]
pub async fn join_guild(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(guild_id): Path<Uuid>,
) -> Result<(StatusCode, Json<GuildMemberResponse>), ApiError> {
    state
        .guild_repo
        .find_by_id(guild_id)
        .await?
        .ok_or(GuildError::NotFound)?;

    let member = state
        .guild_member_repo
        .add(guild_id, auth_user.user_id, ROLE_MEMBER)
        .await?;

    Ok((
        StatusCode::CREATED,
        Json(GuildMemberResponse::from(&member)),
    ))
}

#[utoipa::path(
    delete,
    path = "/guilds/{guild_id}/leave",
    responses(
        (status = 204, description = "Left the guild"),
        (status = 400, description = "The owner cannot leave their own guild"),
        (status = 403, description = "Not a member of this guild"),
    ),
    security(("bearer_auth" = [])),
    tag = "guilds"
)]
pub async fn leave_guild(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(guild_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let member = require_membership(&state, guild_id, auth_user.user_id).await?;
    if member.is_owner() {
        return Err(GuildError::OwnerCannotLeave.into());
    }

    state
        .guild_member_repo
        .remove(guild_id, auth_user.user_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/guilds/{guild_id}/members",
    responses(
        (status = 200, description = "Members of this guild", body = Vec<GuildMemberResponse>),
        (status = 403, description = "Not a member of this guild"),
    ),
    security(("bearer_auth" = [])),
    tag = "guilds"
)]
pub async fn list_members(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(guild_id): Path<Uuid>,
) -> Result<Json<Vec<GuildMemberResponse>>, ApiError> {
    require_membership(&state, guild_id, auth_user.user_id).await?;
    let members = state.guild_member_repo.list_for_guild(guild_id).await?;
    Ok(Json(
        members.iter().map(GuildMemberResponse::from).collect(),
    ))
}
