use frend_domain::entities::User;
use frend_domain::errors::AuthError;
use frend_domain::ports::UserRepository;
use sqlx::PgPool;
use uuid::Uuid;

use crate::map_sqlx_error;

#[derive(Clone)]
pub struct PgUserRepository {
    pool: PgPool,
}

impl PgUserRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl UserRepository for PgUserRepository {
    async fn create(
        &self,
        username: &str,
        email: &str,
        password_hash: &str,
    ) -> Result<User, AuthError> {
        sqlx::query_as!(
            User,
            r#"
            insert into users (username, email, password_hash)
            values ($1, $2, $3)
            returning id, username, email, password_hash, created_at, updated_at
            "#,
            username,
            email,
            password_hash,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)
    }

    async fn find_by_email(&self, email: &str) -> Result<Option<User>, AuthError> {
        sqlx::query_as!(
            User,
            r#"
            select id, username, email, password_hash, created_at, updated_at
            from users
            where email = $1
            "#,
            email,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)
    }

    async fn find_by_username(&self, username: &str) -> Result<Option<User>, AuthError> {
        sqlx::query_as!(
            User,
            r#"
            select id, username, email, password_hash, created_at, updated_at
            from users
            where username = $1
            "#,
            username,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)
    }

    async fn find_by_id(&self, id: Uuid) -> Result<Option<User>, AuthError> {
        sqlx::query_as!(
            User,
            r#"
            select id, username, email, password_hash, created_at, updated_at
            from users
            where id = $1
            "#,
            id,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)
    }

    async fn search_by_username_prefix(
        &self,
        prefix: &str,
        exclude_user_id: Uuid,
        limit: i64,
    ) -> Result<Vec<User>, AuthError> {
        let pattern = format!("{prefix}%");
        sqlx::query_as!(
            User,
            r#"
            select id, username, email, password_hash, created_at, updated_at
            from users
            where username ilike $1 and id != $2
            order by username
            limit $3
            "#,
            pattern,
            exclude_user_id,
            limit,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)
    }
}
