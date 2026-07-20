//! Small authorization helpers shared by the guild and channel route handlers.
//! Plain async fns rather than a custom extractor, since `guild_id` only
//! becomes available once axum has already extracted the path parameters.

use frend_domain::entities::{Guild, GuildMember};
use frend_domain::errors::GuildError;
use frend_domain::ports::{GuildMemberRepository, GuildRepository};
use uuid::Uuid;

use crate::state::AppState;

pub async fn require_membership(
    state: &AppState,
    guild_id: Uuid,
    user_id: Uuid,
) -> Result<GuildMember, GuildError> {
    state
        .guild_member_repo
        .find(guild_id, user_id)
        .await?
        .ok_or(GuildError::NotAMember)
}

pub async fn require_owner(
    state: &AppState,
    guild_id: Uuid,
    user_id: Uuid,
) -> Result<Guild, GuildError> {
    let guild = state
        .guild_repo
        .find_by_id(guild_id)
        .await?
        .ok_or(GuildError::NotFound)?;
    if guild.owner_id != user_id {
        return Err(GuildError::NotOwner);
    }
    Ok(guild)
}
