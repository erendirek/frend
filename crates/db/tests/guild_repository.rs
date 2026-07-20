//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use frend_db::{PgGuildRepository, PgUserRepository};
use frend_domain::entities::User;
use frend_domain::errors::GuildError;
use frend_domain::ports::{GuildRepository, UserRepository};
use uuid::Uuid;

async fn test_pool() -> sqlx::PgPool {
    let database_url = std::env::var("DATABASE_URL")
        .expect("DATABASE_URL must be set (see .env.example / just up)");
    let pool = frend_db::connect(&database_url)
        .await
        .expect("failed to connect to Postgres");
    frend_db::MIGRATOR
        .run(&pool)
        .await
        .expect("failed to run migrations");
    pool
}

fn unique_suffix() -> String {
    Uuid::new_v4().simple().to_string()
}

async fn create_user(pool: &sqlx::PgPool) -> User {
    let suffix = unique_suffix();
    PgUserRepository::new(pool.clone())
        .create(
            &format!("user-{suffix}"),
            &format!("user-{suffix}@example.com"),
            "hashed-password",
        )
        .await
        .expect("user creation should succeed")
}

#[tokio::test]
async fn creates_and_finds_a_guild() {
    let pool = test_pool().await;
    let owner = create_user(&pool).await;
    let repo = PgGuildRepository::new(pool);

    let created = repo
        .create("My Guild", owner.id)
        .await
        .expect("create should succeed");
    assert_eq!(created.name, "My Guild");
    assert_eq!(created.owner_id, owner.id);

    let found = repo
        .find_by_id(created.id)
        .await
        .expect("find_by_id should succeed")
        .expect("guild should be found");
    assert_eq!(found.id, created.id);
}

#[tokio::test]
async fn find_by_id_returns_none_when_missing() {
    let pool = test_pool().await;
    let repo = PgGuildRepository::new(pool);

    let result = repo
        .find_by_id(Uuid::new_v4())
        .await
        .expect("query should succeed");

    assert!(result.is_none());
}

#[tokio::test]
async fn updates_guild_name() {
    let pool = test_pool().await;
    let owner = create_user(&pool).await;
    let repo = PgGuildRepository::new(pool);

    let created = repo
        .create("Old Name", owner.id)
        .await
        .expect("create should succeed");

    let updated = repo
        .update_name(created.id, "New Name")
        .await
        .expect("update should succeed");
    assert_eq!(updated.name, "New Name");
    assert_eq!(updated.id, created.id);
}

#[tokio::test]
async fn update_name_on_missing_guild_returns_not_found() {
    let pool = test_pool().await;
    let repo = PgGuildRepository::new(pool);

    let result = repo.update_name(Uuid::new_v4(), "New Name").await;

    assert_eq!(result.unwrap_err(), GuildError::NotFound);
}

#[tokio::test]
async fn deletes_a_guild() {
    let pool = test_pool().await;
    let owner = create_user(&pool).await;
    let repo = PgGuildRepository::new(pool);

    let created = repo
        .create("To Delete", owner.id)
        .await
        .expect("create should succeed");

    repo.delete(created.id)
        .await
        .expect("delete should succeed");

    let found = repo
        .find_by_id(created.id)
        .await
        .expect("query should succeed");
    assert!(found.is_none());
}
