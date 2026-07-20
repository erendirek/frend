//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use chrono::{Duration, Utc};
use frend_db::{PgRefreshTokenRepository, PgUserRepository};
use frend_domain::ports::{RefreshTokenRepository, UserRepository};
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

async fn create_test_user(pool: &sqlx::PgPool) -> Uuid {
    let suffix = unique_suffix();
    let user = PgUserRepository::new(pool.clone())
        .create(
            &format!("user-{suffix}"),
            &format!("user-{suffix}@example.com"),
            "hash",
        )
        .await
        .expect("user creation should succeed");
    user.id
}

#[tokio::test]
async fn stores_and_finds_a_token_by_hash() {
    let pool = test_pool().await;
    let user_id = create_test_user(&pool).await;
    let repo = PgRefreshTokenRepository::new(pool);
    let hash = format!("hash-of-token-{}", unique_suffix());

    let expires_at = Utc::now() + Duration::days(30);
    let stored = repo
        .store(user_id, &hash, expires_at)
        .await
        .expect("store should succeed");

    assert_eq!(stored.user_id, user_id);
    assert!(stored.revoked_at.is_none());
    assert!(stored.is_valid(Utc::now()));

    let found = repo
        .find_by_hash(&hash)
        .await
        .expect("find should succeed")
        .expect("token should be found");
    assert_eq!(found.id, stored.id);
}

#[tokio::test]
async fn revoke_marks_token_invalid_and_records_replacement() {
    let pool = test_pool().await;
    let user_id = create_test_user(&pool).await;
    let repo = PgRefreshTokenRepository::new(pool);
    let suffix = unique_suffix();
    let old_hash = format!("old-hash-{suffix}");
    let new_hash = format!("new-hash-{suffix}");

    let old = repo
        .store(user_id, &old_hash, Utc::now() + Duration::days(30))
        .await
        .expect("store should succeed");
    let new = repo
        .store(user_id, &new_hash, Utc::now() + Duration::days(30))
        .await
        .expect("store should succeed");

    repo.revoke(old.id, Some(new.id))
        .await
        .expect("revoke should succeed");

    let reloaded = repo
        .find_by_hash(&old_hash)
        .await
        .expect("find should succeed")
        .expect("token row should still exist");

    assert!(reloaded.revoked_at.is_some());
    assert_eq!(reloaded.replaced_by, Some(new.id));
    assert!(!reloaded.is_valid(Utc::now()));
}

#[tokio::test]
async fn revoke_chain_revokes_every_descendant() {
    let pool = test_pool().await;
    let user_id = create_test_user(&pool).await;
    let repo = PgRefreshTokenRepository::new(pool);
    let suffix = unique_suffix();
    let gen1_hash = format!("gen1-hash-{suffix}");
    let gen2_hash = format!("gen2-hash-{suffix}");
    let gen3_hash = format!("gen3-hash-{suffix}");

    let gen1 = repo
        .store(user_id, &gen1_hash, Utc::now() + Duration::days(30))
        .await
        .expect("store should succeed");
    let gen2 = repo
        .store(user_id, &gen2_hash, Utc::now() + Duration::days(30))
        .await
        .expect("store should succeed");
    let gen3 = repo
        .store(user_id, &gen3_hash, Utc::now() + Duration::days(30))
        .await
        .expect("store should succeed");

    // Simulate normal rotation: gen1 -> gen2 -> gen3.
    repo.revoke(gen1.id, Some(gen2.id))
        .await
        .expect("revoke should succeed");
    repo.revoke(gen2.id, Some(gen3.id))
        .await
        .expect("revoke should succeed");

    // gen1 is presented again (reuse) — revoking its chain must also revoke
    // gen3, the still-active descendant an attacker could otherwise use.
    repo.revoke_chain(gen1.id)
        .await
        .expect("revoke_chain should succeed");

    let reloaded_gen3 = repo
        .find_by_hash(&gen3_hash)
        .await
        .expect("find should succeed")
        .expect("token row should still exist");
    assert!(reloaded_gen3.revoked_at.is_some());
}
