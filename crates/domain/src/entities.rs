use chrono::{DateTime, Utc};
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub email: String,
    pub password_hash: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RefreshToken {
    pub id: Uuid,
    pub user_id: Uuid,
    pub token_hash: String,
    pub expires_at: DateTime<Utc>,
    pub revoked_at: Option<DateTime<Utc>>,
    pub replaced_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

impl RefreshToken {
    pub fn is_valid(&self, now: DateTime<Utc>) -> bool {
        self.revoked_at.is_none() && self.expires_at > now
    }
}

pub const ROLE_OWNER: &str = "owner";
pub const ROLE_MEMBER: &str = "member";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Guild {
    pub id: Uuid,
    pub name: String,
    pub owner_id: Uuid,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub const CHANNEL_KIND_GUILD: &str = "guild";
pub const CHANNEL_KIND_DM: &str = "dm";
pub const CHANNEL_KIND_VOICE: &str = "voice";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Channel {
    pub id: Uuid,
    /// `None` for DM channels — guild channels always have one.
    pub guild_id: Option<Uuid>,
    /// `None` for DM channels — guild channels always have one.
    pub name: Option<String>,
    pub kind: String,
    pub dm_user_a: Option<Uuid>,
    pub dm_user_b: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

impl Channel {
    pub fn is_dm(&self) -> bool {
        self.kind == CHANNEL_KIND_DM
    }

    pub fn is_voice(&self) -> bool {
        self.kind == CHANNEL_KIND_VOICE
    }

    /// The other participant's id, if `user_id` is one of the two DM
    /// participants. `None` for guild channels or non-participants.
    pub fn dm_counterpart(&self, user_id: Uuid) -> Option<Uuid> {
        match (self.dm_user_a, self.dm_user_b) {
            (Some(a), Some(b)) if a == user_id => Some(b),
            (Some(a), Some(b)) if b == user_id => Some(a),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GuildMember {
    pub guild_id: Uuid,
    pub user_id: Uuid,
    pub username: String,
    pub role: String,
    pub joined_at: DateTime<Utc>,
}

impl GuildMember {
    pub fn is_owner(&self) -> bool {
        self.role == ROLE_OWNER
    }
}

pub const FRIENDSHIP_STATUS_PENDING: &str = "pending";
pub const FRIENDSHIP_STATUS_ACCEPTED: &str = "accepted";
pub const FRIENDSHIP_STATUS_BLOCKED: &str = "blocked";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Friendship {
    pub id: Uuid,
    pub user_lo: Uuid,
    pub user_hi: Uuid,
    pub status: String,
    pub requested_by: Uuid,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl Friendship {
    pub fn is_pending(&self) -> bool {
        self.status == FRIENDSHIP_STATUS_PENDING
    }

    pub fn is_accepted(&self) -> bool {
        self.status == FRIENDSHIP_STATUS_ACCEPTED
    }

    pub fn is_blocked(&self) -> bool {
        self.status == FRIENDSHIP_STATUS_BLOCKED
    }

    /// The other participant's id, if `user_id` is one of the two.
    /// `None` for a non-participant.
    pub fn counterpart(&self, user_id: Uuid) -> Option<Uuid> {
        if self.user_lo == user_id {
            Some(self.user_hi)
        } else if self.user_hi == user_id {
            Some(self.user_lo)
        } else {
            None
        }
    }

    /// Whether `user_id` was the one who originated this request.
    pub fn requested_by_me(&self, user_id: Uuid) -> bool {
        self.requested_by == user_id
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Message {
    pub id: Uuid,
    pub channel_id: Uuid,
    pub user_id: Uuid,
    pub username: String,
    pub content: String,
    pub created_at: DateTime<Utc>,
}
