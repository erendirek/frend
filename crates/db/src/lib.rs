//! sqlx (PostgreSQL) adapters implementing `frend-domain` ports, plus the
//! migration mechanism.

use frend_domain::errors::AuthError;
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;

mod refresh_token_repository;
mod user_repository;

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
