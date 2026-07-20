//! sqlx (PostgreSQL) adapters implementing `frend-domain` ports, plus the
//! migration mechanism. Empty in Phase 0 — real adapters land in Phase 1+.

use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;

/// Embedded migrator reading `crates/db/migrations`. Empty in Phase 0; running it
/// against a fresh database is a no-op that still proves the mechanism works.
pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("./migrations");

/// Build a connection pool for `database_url`.
pub async fn connect(database_url: &str) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(5)
        .connect(database_url)
        .await
}
