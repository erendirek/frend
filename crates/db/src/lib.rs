//! sqlx (PostgreSQL) adapters implementing `frend-domain` ports, plus the
//! migration mechanism.

use frend_domain::errors::{AuthError, FriendshipError, GuildError};
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;

mod channel_repository;
mod friendship_repository;
mod guild_member_repository;
mod guild_repository;
mod message_repository;
mod refresh_token_repository;
mod user_repository;

pub use channel_repository::PgChannelRepository;
pub use friendship_repository::PgFriendshipRepository;
pub use guild_member_repository::PgGuildMemberRepository;
pub use guild_repository::PgGuildRepository;
pub use message_repository::PgMessageRepository;
pub use refresh_token_repository::PgRefreshTokenRepository;
pub use user_repository::PgUserRepository;

/// Embedded migrator reading `crates/db/migrations`.
pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("./migrations");

/// Build a connection pool for `database_url`.
pub async fn connect(database_url: &str) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(5)
        .connect(database_url)
        .await
}

/// Maps a raw `sqlx::Error` to a domain `AuthError`, translating unique-
/// constraint violations (Postgres code `23505`) to `UserAlreadyExists`.
fn map_sqlx_error(err: sqlx::Error) -> AuthError {
    if let Some(db_err) = err.as_database_error() {
        if db_err.code().as_deref() == Some("23505") {
            return AuthError::UserAlreadyExists;
        }
    }
    AuthError::Storage(err.to_string())
}

/// Maps a raw `sqlx::Error` to a domain `GuildError`, translating unique-
/// constraint violations (Postgres code `23505`) to the given `duplicate`
/// variant (e.g. `AlreadyMember` for a repeat guild join).
fn map_guild_sqlx_error(err: sqlx::Error, duplicate: GuildError) -> GuildError {
    if let Some(db_err) = err.as_database_error() {
        if db_err.code().as_deref() == Some("23505") {
            return duplicate;
        }
    }
    GuildError::Storage(err.to_string())
}

/// Maps a raw `sqlx::Error` to a domain `FriendshipError`. Unique-constraint
/// violations shouldn't normally surface here (callers pre-check via
/// `find_between`/`ON CONFLICT`), but are mapped defensively to `Storage`.
fn map_friendship_sqlx_error(err: sqlx::Error) -> FriendshipError {
    FriendshipError::Storage(err.to_string())
}
