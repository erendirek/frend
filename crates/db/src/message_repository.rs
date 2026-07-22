use frend_domain::entities::Message;
use frend_domain::errors::GuildError;
use frend_domain::ports::MessageRepository;
use sqlx::PgPool;
use uuid::Uuid;

use crate::map_guild_sqlx_error;

#[derive(Clone)]
pub struct PgMessageRepository {
    pool: PgPool,
}

impl PgMessageRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl MessageRepository for PgMessageRepository {
    async fn create(
        &self,
        channel_id: Uuid,
        user_id: Uuid,
        content: &str,
    ) -> Result<Message, GuildError> {
        sqlx::query_as!(
            Message,
            r#"
            insert into messages (channel_id, user_id, content)
            values ($1, $2, $3)
            returning
                id,
                channel_id,
                user_id,
                (select username from users where id = user_id) as "username!",
                content,
                created_at
            "#,
            channel_id,
            user_id,
            content,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidMessageContent))
    }

    async fn list_for_channel(
        &self,
        channel_id: Uuid,
        limit: i64,
        before: Option<Uuid>,
    ) -> Result<Vec<Message>, GuildError> {
        let limit = limit.clamp(1, 100);
        sqlx::query_as!(
            Message,
            r#"
            select m.id, m.channel_id, m.user_id, u.username, m.content, m.created_at
            from messages m
            join users u on u.id = m.user_id
            where m.channel_id = $1
              and (
                  $2::uuid is null
                  or m.created_at < (
                      select created_at from messages where id = $2 and channel_id = $1
                  )
              )
            order by m.created_at desc
            limit $3
            "#,
            channel_id,
            before,
            limit,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| map_guild_sqlx_error(e, GuildError::InvalidMessageContent))
    }
}
