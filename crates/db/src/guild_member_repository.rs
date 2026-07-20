use frend_domain::entities::GuildMember;
use frend_domain::errors::GuildError;
use frend_domain::ports::GuildMemberRepository;
use sqlx::PgPool;
use uuid::Uuid;

use crate::map_guild_sqlx_error;

#[derive(Clone)]
pub struct PgGuildMemberRepository {
    pool: PgPool,
}

impl PgGuildMemberRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl GuildMemberRepository for PgGuildMemberRepository {
    async fn add(
        &self,
        guild_id: Uuid,
        user_id: Uuid,
        role: &str,
    ) -> Result<GuildMember, GuildError> {
        sqlx::query_as!(
            GuildMember,
            r#"
            insert into guild_members (guild_id, user_id, role)
            values ($1, $2, $3)
            returning guild_id, user_id, role, joined_at
            "#,
            guild_id,
            user_id,
            role,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::AlreadyMember))
    }

    async fn find(&self, guild_id: Uuid, user_id: Uuid) -> Result<Option<GuildMember>, GuildError> {
        sqlx::query_as!(
            GuildMember,
            r#"
            select guild_id, user_id, role, joined_at
            from guild_members
            where guild_id = $1 and user_id = $2
            "#,
            guild_id,
            user_id,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::AlreadyMember))
    }

    async fn list_for_guild(&self, guild_id: Uuid) -> Result<Vec<GuildMember>, GuildError> {
        sqlx::query_as!(
            GuildMember,
            r#"
            select guild_id, user_id, role, joined_at
            from guild_members
            where guild_id = $1
            order by joined_at
            "#,
            guild_id,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::AlreadyMember))
    }

    async fn remove(&self, guild_id: Uuid, user_id: Uuid) -> Result<(), GuildError> {
        sqlx::query!(
            "delete from guild_members where guild_id = $1 and user_id = $2",
            guild_id,
            user_id,
        )
        .execute(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::AlreadyMember))?;
        Ok(())
    }
}
