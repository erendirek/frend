use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::entities::{Channel, Friendship, Guild, GuildMember, Message, User, CHANNEL_KIND_VOICE};
use crate::errors::{AuthError, FriendshipError, GuildError};

fn validate_name(name: &str) -> Result<(), GuildError> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed.len() > 100 {
        return Err(GuildError::InvalidName);
    }
    Ok(())
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct RegisterRequest {
    pub username: String,
    pub email: String,
    pub password: String,
}

impl RegisterRequest {
    /// Validates shape (not uniqueness — that's a storage concern).
    pub fn validate(&self) -> Result<(), AuthError> {
        if self.username.trim().len() < 3 {
            return Err(AuthError::InvalidUsername);
        }
        if !self.email.contains('@') || !self.email.contains('.') {
            return Err(AuthError::InvalidEmail);
        }
        if self.password.len() < 8 {
            return Err(AuthError::PasswordTooShort);
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct RefreshRequest {
    pub refresh_token: String,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct LogoutRequest {
    pub refresh_token: String,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct AuthTokens {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_in: i64,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct UserProfile {
    pub id: Uuid,
    pub username: String,
    pub email: String,
}

impl From<&User> for UserProfile {
    fn from(user: &User) -> Self {
        Self {
            id: user.id,
            username: user.username.clone(),
            email: user.email.clone(),
        }
    }
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateGuildRequest {
    pub name: String,
}

impl CreateGuildRequest {
    pub fn validate(&self) -> Result<(), GuildError> {
        validate_name(&self.name)
    }
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpdateGuildRequest {
    pub name: String,
}

impl UpdateGuildRequest {
    pub fn validate(&self) -> Result<(), GuildError> {
        validate_name(&self.name)
    }
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct GuildResponse {
    pub id: Uuid,
    pub name: String,
    pub owner_id: Uuid,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<&Guild> for GuildResponse {
    fn from(guild: &Guild) -> Self {
        Self {
            id: guild.id,
            name: guild.name.clone(),
            owner_id: guild.owner_id,
            created_at: guild.created_at,
            updated_at: guild.updated_at,
        }
    }
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateChannelRequest {
    pub name: String,
    /// `"guild"` (default when omitted) or `"voice"`. Not `"dm"` — DM
    /// channels are created via `POST /dms`, not this endpoint.
    pub kind: Option<String>,
}

impl CreateChannelRequest {
    pub fn validate(&self) -> Result<(), GuildError> {
        validate_name(&self.name)?;
        match self.kind.as_deref() {
            None | Some("guild") | Some("voice") => Ok(()),
            Some(_) => Err(GuildError::InvalidChannelKind),
        }
    }

    /// Whether this request asks for a voice channel — `false` (guild) is
    /// the default when `kind` is omitted.
    pub fn is_voice(&self) -> bool {
        self.kind.as_deref() == Some(CHANNEL_KIND_VOICE)
    }
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpdateChannelRequest {
    pub name: String,
}

impl UpdateChannelRequest {
    pub fn validate(&self) -> Result<(), GuildError> {
        validate_name(&self.name)
    }
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ChannelResponse {
    pub id: Uuid,
    pub guild_id: Option<Uuid>,
    pub name: Option<String>,
    pub kind: String,
    pub created_at: DateTime<Utc>,
}

impl From<&Channel> for ChannelResponse {
    fn from(channel: &Channel) -> Self {
        Self {
            id: channel.id,
            guild_id: channel.guild_id,
            name: channel.name.clone(),
            kind: channel.kind.clone(),
            created_at: channel.created_at,
        }
    }
}

/// Returned by `POST /channels/{channel_id}/voice/join`. `media_url` and
/// `ice_servers` point the client at `services/media`, which may run on a
/// completely different host (ADR 0007) — the client connects to it
/// directly for WebRTC signaling, not through this API.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct JoinVoiceResponse {
    pub voice_token: String,
    pub media_url: String,
    pub ice_servers: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct StartDmRequest {
    pub user_id: Uuid,
}

impl StartDmRequest {
    /// Shape validation only (not existence of `user_id`, a storage concern).
    /// A user cannot start a DM with themselves.
    pub fn validate(&self, requester_id: Uuid) -> Result<(), GuildError> {
        if self.user_id == requester_id {
            return Err(GuildError::InvalidDmTarget);
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct DmChannelResponse {
    pub id: Uuid,
    pub other_user: UserProfile,
    pub created_at: DateTime<Utc>,
}

impl DmChannelResponse {
    pub fn new(channel: &Channel, other_user: &User) -> Self {
        Self {
            id: channel.id,
            other_user: UserProfile::from(other_user),
            created_at: channel.created_at,
        }
    }
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct SendFriendRequestRequest {
    pub user_id: Uuid,
}

impl SendFriendRequestRequest {
    /// Shape validation only (not existence of `user_id`, a storage concern).
    /// A user cannot send a friend request to themselves.
    pub fn validate(&self, requester_id: Uuid) -> Result<(), FriendshipError> {
        if self.user_id == requester_id {
            return Err(FriendshipError::SelfRequest);
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct FriendshipResponse {
    pub user: UserProfile,
    pub status: String,
    pub requested_by_me: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl FriendshipResponse {
    /// Builds a response tailored to `viewer_id`'s perspective: `user` is the
    /// counterpart, `requested_by_me` is relative to the viewer.
    pub fn new(friendship: &Friendship, viewer_id: Uuid, other_user: &User) -> Self {
        Self {
            user: UserProfile::from(other_user),
            status: friendship.status.clone(),
            requested_by_me: friendship.requested_by_me(viewer_id),
            created_at: friendship.created_at,
            updated_at: friendship.updated_at,
        }
    }
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct GuildMemberResponse {
    pub user_id: Uuid,
    pub username: String,
    pub role: String,
    pub joined_at: DateTime<Utc>,
}

impl From<&GuildMember> for GuildMemberResponse {
    fn from(member: &GuildMember) -> Self {
        Self {
            user_id: member.user_id,
            username: member.username.clone(),
            role: member.role.clone(),
            joined_at: member.joined_at,
        }
    }
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateMessageRequest {
    pub content: String,
}

impl CreateMessageRequest {
    pub fn validate(&self) -> Result<(), GuildError> {
        let trimmed = self.content.trim();
        if trimmed.is_empty() || trimmed.chars().count() > 4000 {
            return Err(GuildError::InvalidMessageContent);
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct MessageResponse {
    pub id: Uuid,
    pub channel_id: Uuid,
    pub user_id: Uuid,
    pub username: String,
    pub content: String,
    pub created_at: DateTime<Utc>,
}

impl From<&Message> for MessageResponse {
    fn from(message: &Message) -> Self {
        Self {
            id: message.id,
            channel_id: message.channel_id,
            user_id: message.user_id,
            username: message.username.clone(),
            content: message.content.clone(),
            created_at: message.created_at,
        }
    }
}
