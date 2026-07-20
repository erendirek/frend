//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use frend_db::{PgChannelRepository, PgGuildRepository, PgMessageRepository, PgUserRepository};
use frend_domain::entities::Channel;
use frend_domain::ports::{ChannelRepository, GuildRepository, MessageRepository, UserRepository};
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

async fn create_channel(pool: &sqlx::PgPool) -> (Uuid, Channel) {
    let suffix = unique_suffix();
    let owner = PgUserRepository::new(pool.clone())
        .create(
            &format!("owner-{suffix}"),
            &format!("owner-{suffix}@example.com"),
            "hashed-password",
        )
        .await
        .expect("user creation should succeed");
    let guild = PgGuildRepository::new(pool.clone())
        .create(&format!("guild-{suffix}"), owner.id)
        .await
        .expect("guild creation should succeed");
    let channel = PgChannelRepository::new(pool.clone())
        .create(guild.id, "general")
        .await
        .expect("channel creation should succeed");
    (owner.id, channel)
}

#[tokio::test]
async fn creates_and_lists_messages_newest_first() {
    let pool = test_pool().await;
    let (user_id, channel) = create_channel(&pool).await;
    let repo = PgMessageRepository::new(pool);

    let first = repo
        .create(channel.id, user_id, "first message")
        .await
        .expect("create should succeed");
    let second = repo
        .create(channel.id, user_id, "second message")
        .await
        .expect("create should succeed");

    let listed = repo
        .list_for_channel(channel.id, 50, None)
        .await
        .expect("list should succeed");

    assert_eq!(listed.len(), 2);
    assert_eq!(listed[0].id, second.id);
    assert_eq!(listed[1].id, first.id);
}

#[tokio::test]
async fn paginates_with_before_cursor() {
    let pool = test_pool().await;
    let (user_id, channel) = create_channel(&pool).await;
    let repo = PgMessageRepository::new(pool);

    let first = repo
        .create(channel.id, user_id, "first")
        .await
        .expect("create should succeed");
    let second = repo
        .create(channel.id, user_id, "second")
        .await
        .expect("create should succeed");
    let _third = repo
        .create(channel.id, user_id, "third")
        .await
        .expect("create should succeed");

    // Paging before "third" should yield "second" then "first".
    let page = repo
        .list_for_channel(channel.id, 50, Some(_third.id))
        .await
        .expect("list should succeed");
    assert_eq!(page.len(), 2);
    assert_eq!(page[0].id, second.id);
    assert_eq!(page[1].id, first.id);
}

#[tokio::test]
async fn before_cursor_from_another_channel_yields_empty_page() {
    let pool = test_pool().await;
    let (user_id, channel_a) = create_channel(&pool).await;
    let (_, channel_b) = create_channel(&pool).await;
    let repo = PgMessageRepository::new(pool);

    repo.create(channel_a.id, user_id, "in channel a")
        .await
        .expect("create should succeed");
    let message_in_b = repo
        .create(channel_b.id, user_id, "in channel b")
        .await
        .expect("create should succeed");

    let page = repo
        .list_for_channel(channel_a.id, 50, Some(message_in_b.id))
        .await
        .expect("list should succeed");

    assert!(page.is_empty());
}

#[tokio::test]
async fn clamps_limit_to_a_sane_range() {
    let pool = test_pool().await;
    let (user_id, channel) = create_channel(&pool).await;
    let repo = PgMessageRepository::new(pool);

    for i in 0..5 {
        repo.create(channel.id, user_id, &format!("message {i}"))
            .await
            .expect("create should succeed");
    }

    let page = repo
        .list_for_channel(channel.id, 1000, None)
        .await
        .expect("list should succeed");
    assert_eq!(page.len(), 5);

    let page = repo
        .list_for_channel(channel.id, 0, None)
        .await
        .expect("list should succeed");
    assert_eq!(page.len(), 1);
}
