use chrono::{DateTime, Utc};
use frend_domain::entities::RefreshToken;
use frend_domain::errors::AuthError;
use frend_domain::ports::RefreshTokenRepository;
use sqlx::PgPool;
use uuid::Uuid;

use crate::map_sqlx_error;

#[derive(Clone)]
pub struct PgRefreshTokenRepository {
    pool: PgPool,
}

impl PgRefreshTokenRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl RefreshTokenRepository for PgRefreshTokenRepository {
    async fn store(
        &self,
        user_id: Uuid,
        token_hash: &str,
        expires_at: DateTime<Utc>,
    ) -> Result<RefreshToken, AuthError> {
        sqlx::query_as!(
            RefreshToken,
            r#"
            insert into refresh_tokens (user_id, token_hash, expires_at)
            values ($1, $2, $3)
            returning id, user_id, token_hash, expires_at, revoked_at, replaced_by, created_at
            "#,
            user_id,
            token_hash,
            expires_at,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)
    }

    async fn find_by_hash(&self, token_hash: &str) -> Result<Option<RefreshToken>, AuthError> {
        sqlx::query_as!(
            RefreshToken,
            r#"
            select id, user_id, token_hash, expires_at, revoked_at, replaced_by, created_at
            from refresh_tokens
            where token_hash = $1
            "#,
            token_hash,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)
    }

    async fn revoke(&self, id: Uuid, replaced_by: Option<Uuid>) -> Result<(), AuthError> {
        sqlx::query!(
            r#"
            update refresh_tokens
            set revoked_at = now(), replaced_by = $2
            where id = $1
            "#,
            id,
            replaced_by,
        )
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_error)?;
        Ok(())
    }

    async fn revoke_chain(&self, id: Uuid) -> Result<(), AuthError> {
        let mut current = Some(id);
        while let Some(current_id) = current {
            let next = sqlx::query!(
                r#"select replaced_by from refresh_tokens where id = $1"#,
                current_id,
            )
            .fetch_optional(&self.pool)
            .await
            .map_err(map_sqlx_error)?
            .and_then(|row| row.replaced_by);

            sqlx::query!(
                r#"
                update refresh_tokens
                set revoked_at = now()
                where id = $1 and revoked_at is null
                "#,
                current_id,
            )
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_error)?;

            current = next;
        }
        Ok(())
    }
}
