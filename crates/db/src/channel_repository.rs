use frend_domain::entities::Channel;
use frend_domain::errors::GuildError;
use frend_domain::ports::ChannelRepository;
use sqlx::PgPool;
use uuid::Uuid;

use crate::map_guild_sqlx_error;

#[derive(Clone)]
pub struct PgChannelRepository {
    pool: PgPool,
}

impl PgChannelRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl ChannelRepository for PgChannelRepository {
    async fn create(&self, guild_id: Uuid, name: &str) -> Result<Channel, GuildError> {
        sqlx::query_as!(
            Channel,
            r#"
            insert into channels (guild_id, name)
            values ($1, $2)
            returning id, guild_id, name, created_at
            "#,
            guild_id,
            name,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))
    }

    async fn find_by_id(&self, id: Uuid) -> Result<Option<Channel>, GuildError> {
        sqlx::query_as!(
            Channel,
            r#"
            select id, guild_id, name, created_at
            from channels
            where id = $1
            "#,
            id,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))
    }

    async fn list_for_guild(&self, guild_id: Uuid) -> Result<Vec<Channel>, GuildError> {
        sqlx::query_as!(
            Channel,
            r#"
            select id, guild_id, name, created_at
            from channels
            where guild_id = $1
            order by created_at
            "#,
            guild_id,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))
    }

    async fn update_name(&self, id: Uuid, name: &str) -> Result<Channel, GuildError> {
        sqlx::query_as!(
            Channel,
            r#"
            update channels
            set name = $2
            where id = $1
            returning id, guild_id, name, created_at
            "#,
            id,
            name,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))?
        .ok_or(GuildError::ChannelNotFound)
    }

    async fn delete(&self, id: Uuid) -> Result<(), GuildError> {
        sqlx::query!("delete from channels where id = $1", id)
            .execute(&self.pool)
            .await
            .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))?;
        Ok(())
    }
}
