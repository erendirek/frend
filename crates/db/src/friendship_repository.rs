use frend_domain::entities::{Friendship, User, FRIENDSHIP_STATUS_ACCEPTED};
use frend_domain::errors::FriendshipError;
use frend_domain::ports::FriendshipRepository;
use sqlx::PgPool;
use uuid::Uuid;

use crate::map_friendship_sqlx_error;

#[derive(Clone)]
pub struct PgFriendshipRepository {
    pool: PgPool,
}

impl PgFriendshipRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn ordered(a: Uuid, b: Uuid) -> (Uuid, Uuid) {
    if a < b {
        (a, b)
    } else {
        (b, a)
    }
}

impl FriendshipRepository for PgFriendshipRepository {
    async fn send_request(
        &self,
        requester: Uuid,
        target: Uuid,
    ) -> Result<Friendship, FriendshipError> {
        let (lo, hi) = ordered(requester, target);

        let inserted = sqlx::query_as!(
            Friendship,
            r#"
            insert into friendships (user_lo, user_hi, status, requested_by)
            values ($1, $2, 'pending', $3)
            on conflict (user_lo, user_hi) do nothing
            returning id, user_lo, user_hi, status, requested_by, created_at, updated_at
            "#,
            lo,
            hi,
            requester,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)?;

        if let Some(friendship) = inserted {
            return Ok(friendship);
        }

        let existing = self
            .find_between(requester, target)
            .await?
            .expect("insert conflicted, so a row must exist");

        if existing.is_accepted() {
            return Err(FriendshipError::AlreadyFriends);
        }
        if existing.is_blocked() {
            return Err(FriendshipError::Blocked);
        }
        if existing.requested_by == requester {
            return Err(FriendshipError::RequestAlreadyPending);
        }

        // Pending, requested by the other side — both parties now want this.
        sqlx::query_as!(
            Friendship,
            r#"
            update friendships
            set status = 'accepted', updated_at = now()
            where user_lo = $1 and user_hi = $2
            returning id, user_lo, user_hi, status, requested_by, created_at, updated_at
            "#,
            lo,
            hi,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)
    }

    async fn find_between(&self, a: Uuid, b: Uuid) -> Result<Option<Friendship>, FriendshipError> {
        let (lo, hi) = ordered(a, b);
        sqlx::query_as!(
            Friendship,
            r#"
            select id, user_lo, user_hi, status, requested_by, created_at, updated_at
            from friendships
            where user_lo = $1 and user_hi = $2
            "#,
            lo,
            hi,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)
    }

    async fn accept(&self, acceptor: Uuid, requester: Uuid) -> Result<Friendship, FriendshipError> {
        let existing = self
            .find_between(acceptor, requester)
            .await?
            .ok_or(FriendshipError::NotFound)?;
        if !existing.is_pending() {
            return Err(FriendshipError::NotFound);
        }
        if existing.requested_by == acceptor {
            return Err(FriendshipError::CannotAcceptOwnRequest);
        }

        let (lo, hi) = ordered(acceptor, requester);
        sqlx::query_as!(
            Friendship,
            r#"
            update friendships
            set status = 'accepted', updated_at = now()
            where user_lo = $1 and user_hi = $2 and status = 'pending'
            returning id, user_lo, user_hi, status, requested_by, created_at, updated_at
            "#,
            lo,
            hi,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)?
        .ok_or(FriendshipError::NotFound)
    }

    async fn decline(&self, a: Uuid, b: Uuid) -> Result<(), FriendshipError> {
        let (lo, hi) = ordered(a, b);
        let deleted = sqlx::query!(
            r#"
            delete from friendships
            where user_lo = $1 and user_hi = $2 and status = 'pending'
            returning id
            "#,
            lo,
            hi,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)?;

        deleted.map(|_| ()).ok_or(FriendshipError::NotFound)
    }

    async fn remove(&self, a: Uuid, b: Uuid) -> Result<(), FriendshipError> {
        let (lo, hi) = ordered(a, b);
        let deleted = sqlx::query!(
            r#"
            delete from friendships
            where user_lo = $1 and user_hi = $2 and status in ('accepted', 'blocked')
            returning id
            "#,
            lo,
            hi,
        )
        .fetch_optional(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)?;

        deleted.map(|_| ()).ok_or(FriendshipError::NotFound)
    }

    async fn block(&self, blocker: Uuid, blocked: Uuid) -> Result<Friendship, FriendshipError> {
        let (lo, hi) = ordered(blocker, blocked);
        sqlx::query_as!(
            Friendship,
            r#"
            insert into friendships (user_lo, user_hi, status, requested_by)
            values ($1, $2, 'blocked', $3)
            on conflict (user_lo, user_hi)
            do update set status = 'blocked', requested_by = excluded.requested_by, updated_at = now()
            returning id, user_lo, user_hi, status, requested_by, created_at, updated_at
            "#,
            lo,
            hi,
            blocker,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)
    }

    async fn list_friends(&self, user_id: Uuid) -> Result<Vec<Friendship>, FriendshipError> {
        sqlx::query_as!(
            Friendship,
            r#"
            select id, user_lo, user_hi, status, requested_by, created_at, updated_at
            from friendships
            where (user_lo = $1 or user_hi = $1) and status = $2
            order by updated_at desc
            "#,
            user_id,
            FRIENDSHIP_STATUS_ACCEPTED,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)
    }

    async fn list_pending(&self, user_id: Uuid) -> Result<Vec<Friendship>, FriendshipError> {
        sqlx::query_as!(
            Friendship,
            r#"
            select id, user_lo, user_hi, status, requested_by, created_at, updated_at
            from friendships
            where (user_lo = $1 or user_hi = $1) and status = 'pending'
            order by created_at desc
            "#,
            user_id,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)
    }

    async fn search_friends_by_username_prefix(
        &self,
        user_id: Uuid,
        prefix: &str,
        limit: i64,
    ) -> Result<Vec<User>, FriendshipError> {
        let pattern = format!("{prefix}%");
        sqlx::query_as!(
            User,
            r#"
            select u.id, u.username, u.email, u.password_hash, u.created_at, u.updated_at
            from users u
            join friendships f on (f.user_lo = u.id or f.user_hi = u.id)
            where f.status = $4
              and (f.user_lo = $1 or f.user_hi = $1)
              and u.id != $1
              and u.username ilike $2
            order by u.username
            limit $3
            "#,
            user_id,
            pattern,
            limit,
            FRIENDSHIP_STATUS_ACCEPTED,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(map_friendship_sqlx_error)
    }
}
