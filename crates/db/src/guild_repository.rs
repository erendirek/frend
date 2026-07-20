use frend_domain::entities::Guild;
use frend_domain::errors::GuildError;
use frend_domain::ports::GuildRepository;
use sqlx::PgPool;
use uuid::Uuid;

use crate::map_guild_sqlx_error;

#[derive(Clone)]
pub struct PgGuildRepository {
    pool: PgPool,
}

impl PgGuildRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl GuildRepository for PgGuildRepository {
    async fn create(&self, name: &str, owner_id: Uuid) -> Result<Guild, GuildError> {
        sqlx::query_as!(
            Guild,
            r#"
            insert into guilds (name, owner_id)
            values ($1, $2)
            returning id, name, owner_id, created_at, updated_at
            "#,
            name,
            owner_id,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))
    }

    async fn find_by_id(&self, id: Uuid) -> Result<Option<Guild>, GuildError> {
        sqlx::query_as!(
            Guild,
            r#"
            select id, name, owner_id, created_at, updated_at
            from guilds
            where id = $1
            "#,
            id,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))
    }

    async fn list_for_user(&self, user_id: Uuid) -> Result<Vec<Guild>, GuildError> {
        sqlx::query_as!(
            Guild,
            r#"
            select g.id, g.name, g.owner_id, g.created_at, g.updated_at
            from guilds g
            join guild_members gm on gm.guild_id = g.id
            where gm.user_id = $1
            order by g.created_at
            "#,
            user_id,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))
    }

    async fn update_name(&self, id: Uuid, name: &str) -> Result<Guild, GuildError> {
        sqlx::query_as!(
            Guild,
            r#"
            update guilds
            set name = $2, updated_at = now()
            where id = $1
            returning id, name, owner_id, created_at, updated_at
            "#,
            id,
            name,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))?
        .ok_or(GuildError::NotFound)
    }

    async fn delete(&self, id: Uuid) -> Result<(), GuildError> {
        sqlx::query!("delete from guilds where id = $1", id)
            .execute(&self.pool)
            .await
            .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidName))?;
        Ok(())
    }
}
