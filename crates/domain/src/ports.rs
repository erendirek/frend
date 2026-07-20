use std::future::Future;

use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::entities::{RefreshToken, User};
use crate::errors::AuthError;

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
