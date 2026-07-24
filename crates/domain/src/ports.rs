use std::future::Future;

use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::entities::{Channel, Friendship, Guild, GuildMember, Message, RefreshToken, User};
use crate::errors::{AuthError, FriendshipError, GuildError};

pub trait UserRepository {
    fn create(
        &self,
        username: &str,
        email: &str,
        password_hash: &str,
    ) -> impl Future<Output = Result<User, AuthError>> + Send;

    fn find_by_email(
        &self,
        email: &str,
    ) -> impl Future<Output = Result<Option<User>, AuthError>> + Send;

    fn find_by_username(
        &self,
        username: &str,
    ) -> impl Future<Output = Result<Option<User>, AuthError>> + Send;

    fn find_by_id(&self, id: Uuid) -> impl Future<Output = Result<Option<User>, AuthError>> + Send;

    /// Users whose username starts with `prefix` (case-insensitive),
    /// excluding `exclude_user_id`, ordered by username, capped at `limit`.
    fn search_by_username_prefix(
        &self,
        prefix: &str,
        exclude_user_id: Uuid,
        limit: i64,
    ) -> impl Future<Output = Result<Vec<User>, AuthError>> + Send;
}

pub trait RefreshTokenRepository {
    fn store(
        &self,
        user_id: Uuid,
        token_hash: &str,
        expires_at: DateTime<Utc>,
    ) -> impl Future<Output = Result<RefreshToken, AuthError>> + Send;

    /// Looks up a refresh token by the hash of its raw value, regardless of
    /// whether it's still valid — callers must check `RefreshToken::is_valid`
    /// themselves, since a revoked-but-found token is a reuse signal, not a
    /// "not found" case.
    fn find_by_hash(
        &self,
        token_hash: &str,
    ) -> impl Future<Output = Result<Option<RefreshToken>, AuthError>> + Send;

    /// Marks a token revoked, optionally recording the token that replaced it
    /// (rotation-on-use, see ADR 0005).
    fn revoke(
        &self,
        id: Uuid,
        replaced_by: Option<Uuid>,
    ) -> impl Future<Output = Result<(), AuthError>> + Send;

    /// Revokes a token and, following `replaced_by`, every token descended
    /// from it — used when a revoked token is presented again (reuse signal).
    fn revoke_chain(&self, id: Uuid) -> impl Future<Output = Result<(), AuthError>> + Send;
}

pub trait GuildRepository {
    fn create(
        &self,
        name: &str,
        owner_id: Uuid,
    ) -> impl Future<Output = Result<Guild, GuildError>> + Send;

    fn find_by_id(
        &self,
        id: Uuid,
    ) -> impl Future<Output = Result<Option<Guild>, GuildError>> + Send;

    /// Lists every guild the given user is a member of (via `guild_members`).
    fn list_for_user(
        &self,
        user_id: Uuid,
    ) -> impl Future<Output = Result<Vec<Guild>, GuildError>> + Send;

    fn update_name(
        &self,
        id: Uuid,
        name: &str,
    ) -> impl Future<Output = Result<Guild, GuildError>> + Send;

    fn delete(&self, id: Uuid) -> impl Future<Output = Result<(), GuildError>> + Send;
}

pub trait ChannelRepository {
    fn create(
        &self,
        guild_id: Uuid,
        name: &str,
    ) -> impl Future<Output = Result<Channel, GuildError>> + Send;

    /// Creates a voice-kind channel — same guild-owned shape as `create`
    /// (`guild_id` + `name`, no DM fields), distinguished only by `kind`.
    fn create_voice(
        &self,
        guild_id: Uuid,
        name: &str,
    ) -> impl Future<Output = Result<Channel, GuildError>> + Send;

    fn find_by_id(
        &self,
        id: Uuid,
    ) -> impl Future<Output = Result<Option<Channel>, GuildError>> + Send;

    fn list_for_guild(
        &self,
        guild_id: Uuid,
    ) -> impl Future<Output = Result<Vec<Channel>, GuildError>> + Send;

    fn update_name(
        &self,
        id: Uuid,
        name: &str,
    ) -> impl Future<Output = Result<Channel, GuildError>> + Send;

    fn delete(&self, id: Uuid) -> impl Future<Output = Result<(), GuildError>> + Send;

    /// Returns the existing DM channel between `user_a` and `user_b`, or
    /// creates it — idempotent and symmetric regardless of argument order.
    fn find_or_create_dm(
        &self,
        user_a: Uuid,
        user_b: Uuid,
    ) -> impl Future<Output = Result<Channel, GuildError>> + Send;

    /// Every DM channel `user_id` participates in, newest first.
    fn list_dms_for_user(
        &self,
        user_id: Uuid,
    ) -> impl Future<Output = Result<Vec<Channel>, GuildError>> + Send;
}

pub trait FriendshipRepository {
    /// Sends a friend request from `requester` to `target`. If a pending
    /// request already exists in the opposite direction, this auto-accepts
    /// it instead of erroring — both parties already expressed intent.
    fn send_request(
        &self,
        requester: Uuid,
        target: Uuid,
    ) -> impl Future<Output = Result<Friendship, FriendshipError>> + Send;

    /// The friendship row between `a` and `b`, regardless of status.
    fn find_between(
        &self,
        a: Uuid,
        b: Uuid,
    ) -> impl Future<Output = Result<Option<Friendship>, FriendshipError>> + Send;

    /// Accepts the pending request between `acceptor` and `requester`. Only
    /// the non-originating party may accept.
    fn accept(
        &self,
        acceptor: Uuid,
        requester: Uuid,
    ) -> impl Future<Output = Result<Friendship, FriendshipError>> + Send;

    /// Removes a pending request between `a` and `b` — usable by either the
    /// recipient (decline) or the original requester (cancel).
    fn decline(&self, a: Uuid, b: Uuid)
        -> impl Future<Output = Result<(), FriendshipError>> + Send;

    /// Removes an accepted (or blocked) friendship between `a` and `b`.
    fn remove(&self, a: Uuid, b: Uuid) -> impl Future<Output = Result<(), FriendshipError>> + Send;

    /// Blocks `blocked` on behalf of `blocker`, overwriting any prior state.
    fn block(
        &self,
        blocker: Uuid,
        blocked: Uuid,
    ) -> impl Future<Output = Result<Friendship, FriendshipError>> + Send;

    /// Every accepted friendship `user_id` participates in.
    fn list_friends(
        &self,
        user_id: Uuid,
    ) -> impl Future<Output = Result<Vec<Friendship>, FriendshipError>> + Send;

    /// Every pending request `user_id` participates in, either direction.
    fn list_pending(
        &self,
        user_id: Uuid,
    ) -> impl Future<Output = Result<Vec<Friendship>, FriendshipError>> + Send;

    /// Accepted friends of `user_id` whose username starts with `prefix`
    /// (case-insensitive), capped at `limit`.
    fn search_friends_by_username_prefix(
        &self,
        user_id: Uuid,
        prefix: &str,
        limit: i64,
    ) -> impl Future<Output = Result<Vec<User>, FriendshipError>> + Send;
}

pub trait GuildMemberRepository {
    fn add(
        &self,
        guild_id: Uuid,
        user_id: Uuid,
        role: &str,
    ) -> impl Future<Output = Result<GuildMember, GuildError>> + Send;

    fn find(
        &self,
        guild_id: Uuid,
        user_id: Uuid,
    ) -> impl Future<Output = Result<Option<GuildMember>, GuildError>> + Send;

    fn list_for_guild(
        &self,
        guild_id: Uuid,
    ) -> impl Future<Output = Result<Vec<GuildMember>, GuildError>> + Send;

    fn remove(
        &self,
        guild_id: Uuid,
        user_id: Uuid,
    ) -> impl Future<Output = Result<(), GuildError>> + Send;
}

pub trait MessageRepository {
    fn create(
        &self,
        channel_id: Uuid,
        user_id: Uuid,
        content: &str,
    ) -> impl Future<Output = Result<Message, GuildError>> + Send;

    /// Returns up to `limit` messages in `channel_id`, newest first. When
    /// `before` is given, only messages older than that message (scoped to
    /// the same channel) are returned — a `before` from another channel or
    /// that doesn't exist simply yields an empty page, not an error.
    fn list_for_channel(
        &self,
        channel_id: Uuid,
        limit: i64,
        before: Option<Uuid>,
    ) -> impl Future<Output = Result<Vec<Message>, GuildError>> + Send;
}
