//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use frend_db::{PgChannelRepository, PgGuildRepository, PgUserRepository};
use frend_domain::entities::Guild;
use frend_domain::errors::GuildError;
use frend_domain::ports::{ChannelRepository, GuildRepository, UserRepository};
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

async fn create_guild(pool: &sqlx::PgPool) -> Guild {
    let suffix = unique_suffix();
    let owner = PgUserRepository::new(pool.clone())
        .create(
            &format!("owner-{suffix}"),
            &format!("owner-{suffix}@example.com"),
            "hashed-password",
        )
        .await
        .expect("user creation should succeed");
    PgGuildRepository::new(pool.clone())
        .create(&format!("guild-{suffix}"), owner.id)
        .await
        .expect("guild creation should succeed")
}

#[tokio::test]
async fn creates_and_lists_channels_for_a_guild() {
    let pool = test_pool().await;
    let guild = create_guild(&pool).await;
    let repo = PgChannelRepository::new(pool);

    let created = repo
        .create(guild.id, "general")
        .await
        .expect("create should succeed");
    assert_eq!(created.name.as_deref(), Some("general"));
    assert_eq!(created.guild_id, Some(guild.id));

    let found = repo
        .find_by_id(created.id)
        .await
        .expect("find_by_id should succeed")
        .expect("channel should be found");
    assert_eq!(found.id, created.id);

    let listed = repo
        .list_for_guild(guild.id)
        .await
        .expect("list should succeed");
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].id, created.id);
}

#[tokio::test]
async fn creates_a_voice_channel() {
    let pool = test_pool().await;
    let guild = create_guild(&pool).await;
    let repo = PgChannelRepository::new(pool);

    let created = repo
        .create_voice(guild.id, "general-voice")
        .await
        .expect("create_voice should succeed");
    assert_eq!(created.name.as_deref(), Some("general-voice"));
    assert_eq!(created.guild_id, Some(guild.id));
    assert!(created.is_voice());

    let listed = repo
        .list_for_guild(guild.id)
        .await
        .expect("list should succeed");
    assert_eq!(listed.len(), 1);
    assert!(listed[0].is_voice());
}

#[tokio::test]
async fn voice_channel_cannot_carry_dm_fields() {
    let pool = test_pool().await;
    let guild = create_guild(&pool).await;
    let user_a = create_user(&pool, "voice-shape-a").await;
    let user_b = create_user(&pool, "voice-shape-b").await;

    // Bypasses the repository (which never lets this combination happen)
    // to confirm the `channels_kind_shape` constraint itself rejects a
    // voice-kind row carrying DM participant fields.
    let result = sqlx::query!(
        r#"
        insert into channels (guild_id, name, kind, dm_user_a, dm_user_b)
        values ($1, 'bad-voice', 'voice', $2, $3)
        "#,
        guild.id,
        user_a,
        user_b,
    )
    .execute(&pool)
    .await;

    assert!(result.is_err());
}

#[tokio::test]
async fn updates_channel_name() {
    let pool = test_pool().await;
    let guild = create_guild(&pool).await;
    let repo = PgChannelRepository::new(pool);

    let created = repo
        .create(guild.id, "old-name")
        .await
        .expect("create should succeed");

    let updated = repo
        .update_name(created.id, "new-name")
        .await
        .expect("update should succeed");
    assert_eq!(updated.name.as_deref(), Some("new-name"));
}

#[tokio::test]
async fn update_name_on_missing_channel_returns_not_found() {
    let pool = test_pool().await;
    let repo = PgChannelRepository::new(pool);

    let result = repo.update_name(Uuid::new_v4(), "new-name").await;

    assert_eq!(result.unwrap_err(), GuildError::ChannelNotFound);
}

#[tokio::test]
async fn deletes_a_channel() {
    let pool = test_pool().await;
    let guild = create_guild(&pool).await;
    let repo = PgChannelRepository::new(pool);

    let created = repo
        .create(guild.id, "to-delete")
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

async fn create_user(pool: &sqlx::PgPool, label: &str) -> Uuid {
    let suffix = unique_suffix();
    PgUserRepository::new(pool.clone())
        .create(
            &format!("{label}-{suffix}"),
            &format!("{label}-{suffix}@example.com"),
            "hashed-password",
        )
        .await
        .expect("user creation should succeed")
        .id
}

#[tokio::test]
async fn find_or_create_dm_is_idempotent_regardless_of_argument_order() {
    let pool = test_pool().await;
    let user_a = create_user(&pool, "dm-a").await;
    let user_b = create_user(&pool, "dm-b").await;
    let repo = PgChannelRepository::new(pool);

    let first = repo
        .find_or_create_dm(user_a, user_b)
        .await
        .expect("first find_or_create_dm should succeed");
    assert!(first.is_dm());
    assert_eq!(first.dm_counterpart(user_a), Some(user_b));
    assert_eq!(first.dm_counterpart(user_b), Some(user_a));

    let second = repo
        .find_or_create_dm(user_b, user_a)
        .await
        .expect("second find_or_create_dm (reversed order) should succeed");
    assert_eq!(second.id, first.id);
}

#[tokio::test]
async fn lists_dm_channels_scoped_to_participant() {
    let pool = test_pool().await;
    let user_a = create_user(&pool, "dm-list-a").await;
    let user_b = create_user(&pool, "dm-list-b").await;
    let user_c = create_user(&pool, "dm-list-c").await;
    let repo = PgChannelRepository::new(pool);

    let ab = repo
        .find_or_create_dm(user_a, user_b)
        .await
        .expect("create dm a-b should succeed");
    repo.find_or_create_dm(user_b, user_c)
        .await
        .expect("create dm b-c should succeed");

    let dms_for_a = repo
        .list_dms_for_user(user_a)
        .await
        .expect("list should succeed");
    assert_eq!(dms_for_a.len(), 1);
    assert_eq!(dms_for_a[0].id, ab.id);

    let dms_for_b = repo
        .list_dms_for_user(user_b)
        .await
        .expect("list should succeed");
    assert_eq!(dms_for_b.len(), 2);
}
