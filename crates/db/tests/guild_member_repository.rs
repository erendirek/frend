//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use frend_db::{PgGuildMemberRepository, PgGuildRepository, PgUserRepository};
use frend_domain::entities::{Guild, User, ROLE_MEMBER, ROLE_OWNER};
use frend_domain::errors::GuildError;
use frend_domain::ports::{GuildMemberRepository, GuildRepository, UserRepository};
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

async fn create_guild(pool: &sqlx::PgPool, owner_id: Uuid) -> Guild {
    PgGuildRepository::new(pool.clone())
        .create(&format!("guild-{}", unique_suffix()), owner_id)
        .await
        .expect("guild creation should succeed")
}

#[tokio::test]
async fn adds_and_finds_a_member() {
    let pool = test_pool().await;
    let owner = create_user(&pool).await;
    let guild = create_guild(&pool, owner.id).await;
    let repo = PgGuildMemberRepository::new(pool);

    let added = repo
        .add(guild.id, owner.id, ROLE_OWNER)
        .await
        .expect("add should succeed");
    assert_eq!(added.role, ROLE_OWNER);

    let found = repo
        .find(guild.id, owner.id)
        .await
        .expect("find should succeed")
        .expect("member should be found");
    assert_eq!(found.user_id, owner.id);
}

#[tokio::test]
async fn find_returns_none_for_non_member() {
    let pool = test_pool().await;
    let owner = create_user(&pool).await;
    let guild = create_guild(&pool, owner.id).await;
    let repo = PgGuildMemberRepository::new(pool);

    let result = repo
        .find(guild.id, Uuid::new_v4())
        .await
        .expect("query should succeed");

    assert!(result.is_none());
}

#[tokio::test]
async fn joining_twice_is_rejected() {
    let pool = test_pool().await;
    let owner = create_user(&pool).await;
    let member = create_user(&pool).await;
    let guild = create_guild(&pool, owner.id).await;
    let repo = PgGuildMemberRepository::new(pool);

    repo.add(guild.id, member.id, ROLE_MEMBER)
        .await
        .expect("first join should succeed");

    let result = repo.add(guild.id, member.id, ROLE_MEMBER).await;

    assert_eq!(result.unwrap_err(), GuildError::AlreadyMember);
}

#[tokio::test]
async fn lists_all_members_of_a_guild() {
    let pool = test_pool().await;
    let owner = create_user(&pool).await;
    let member = create_user(&pool).await;
    let guild = create_guild(&pool, owner.id).await;
    let repo = PgGuildMemberRepository::new(pool);

    repo.add(guild.id, owner.id, ROLE_OWNER)
        .await
        .expect("owner join should succeed");
    repo.add(guild.id, member.id, ROLE_MEMBER)
        .await
        .expect("member join should succeed");

    let members = repo
        .list_for_guild(guild.id)
        .await
        .expect("list should succeed");

    assert_eq!(members.len(), 2);
}

#[tokio::test]
async fn removes_a_member() {
    let pool = test_pool().await;
    let owner = create_user(&pool).await;
    let member = create_user(&pool).await;
    let guild = create_guild(&pool, owner.id).await;
    let repo = PgGuildMemberRepository::new(pool);

    repo.add(guild.id, member.id, ROLE_MEMBER)
        .await
        .expect("join should succeed");

    repo.remove(guild.id, member.id)
        .await
        .expect("remove should succeed");

    let found = repo
        .find(guild.id, member.id)
        .await
        .expect("query should succeed");
    assert!(found.is_none());
}
