//! Single point deciding whether `user_id` may read/write a given channel —
//! shared by the REST message routes and the WS gateway subscribe handler, so
//! the guild-vs-DM branch only exists once.

use frend_domain::entities::Channel;
use frend_domain::errors::GuildError;
use uuid::Uuid;

use crate::guild_authz::require_membership;
use crate::state::AppState;

pub async fn authorize_channel_access(
    state: &AppState,
    channel: &Channel,
    user_id: Uuid,
) -> Result<(), GuildError> {
    if channel.is_dm() {
        channel
            .dm_counterpart(user_id)
            .map(|_| ())
            .ok_or(GuildError::NotAMember)
    } else {
        let guild_id = channel.guild_id.ok_or(GuildError::ChannelNotFound)?;
        require_membership(state, guild_id, user_id).await?;
        Ok(())
    }
}
