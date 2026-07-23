//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use frend_db::PgUserRepository;
use frend_domain::errors::AuthError;
use frend_domain::ports::UserRepository;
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

#[tokio::test]
async fn creates_and_finds_a_user() {
    let pool = test_pool().await;
    let repo = PgUserRepository::new(pool);
    let suffix = unique_suffix();
    let username = format!("alice-{suffix}");
    let email = format!("alice-{suffix}@example.com");

    let created = repo
        .create(&username, &email, "hashed-password")
        .await
        .expect("create should succeed");

    assert_eq!(created.username, username);
    assert_eq!(created.email, email);

    let by_email = repo
        .find_by_email(&email)
        .await
        .expect("find_by_email should succeed")
        .expect("user should be found");
    assert_eq!(by_email.id, created.id);

    let by_username = repo
        .find_by_username(&username)
        .await
        .expect("find_by_username should succeed")
        .expect("user should be found");
    assert_eq!(by_username.id, created.id);

    let by_id = repo
        .find_by_id(created.id)
        .await
        .expect("find_by_id should succeed")
        .expect("user should be found");
    assert_eq!(by_id.id, created.id);
}

#[tokio::test]
async fn find_by_email_returns_none_when_missing() {
    let pool = test_pool().await;
    let repo = PgUserRepository::new(pool);

    let result = repo
        .find_by_email(&format!("missing-{}@example.com", unique_suffix()))
        .await
        .expect("query should succeed");

    assert!(result.is_none());
}

#[tokio::test]
async fn duplicate_email_is_rejected() {
    let pool = test_pool().await;
    let repo = PgUserRepository::new(pool);
    let suffix = unique_suffix();
    let email = format!("dup-{suffix}@example.com");

    repo.create(&format!("dup-a-{suffix}"), &email, "hash-a")
        .await
        .expect("first create should succeed");

    let result = repo
        .create(&format!("dup-b-{suffix}"), &email, "hash-b")
        .await;

    assert_eq!(result.unwrap_err(), AuthError::UserAlreadyExists);
}

#[tokio::test]
async fn duplicate_username_is_rejected() {
    let pool = test_pool().await;
    let repo = PgUserRepository::new(pool);
    let suffix = unique_suffix();
    let username = format!("dup-user-{suffix}");

    repo.create(&username, &format!("a-{suffix}@example.com"), "hash-a")
        .await
        .expect("first create should succeed");

    let result = repo
        .create(&username, &format!("b-{suffix}@example.com"), "hash-b")
        .await;

    assert_eq!(result.unwrap_err(), AuthError::UserAlreadyExists);
}

#[tokio::test]
async fn searches_users_by_username_prefix() {
    let pool = test_pool().await;
    let repo = PgUserRepository::new(pool);
    let suffix = unique_suffix();
    let prefix = format!("searchable-{suffix}");

    let matching = repo
        .create(
            &format!("{prefix}-alice"),
            &format!("alice-{suffix}@example.com"),
            "hash",
        )
        .await
        .expect("create should succeed");
    let searcher = repo
        .create(
            &format!("{prefix}-bob"),
            &format!("bob-{suffix}@example.com"),
            "hash",
        )
        .await
        .expect("create should succeed");
    repo.create(
        &format!("unrelated-{suffix}"),
        &format!("carol-{suffix}@example.com"),
        "hash",
    )
    .await
    .expect("create should succeed");

    let results = repo
        .search_by_username_prefix(&prefix, searcher.id, 20)
        .await
        .expect("search should succeed");

    assert_eq!(results.len(), 1);
    assert_eq!(results[0].id, matching.id);
}

#[tokio::test]
async fn search_by_username_prefix_respects_limit() {
    let pool = test_pool().await;
    let repo = PgUserRepository::new(pool);
    let suffix = unique_suffix();
    let prefix = format!("limited-{suffix}");

    for i in 0..3 {
        repo.create(
            &format!("{prefix}-{i}"),
            &format!("{prefix}-{i}@example.com"),
            "hash",
        )
        .await
        .expect("create should succeed");
    }

    let results = repo
        .search_by_username_prefix(&prefix, Uuid::new_v4(), 2)
        .await
        .expect("search should succeed");

    assert_eq!(results.len(), 2);
}
