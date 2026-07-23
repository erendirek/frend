//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use frend_db::{PgFriendshipRepository, PgUserRepository};
use frend_domain::errors::FriendshipError;
use frend_domain::ports::{FriendshipRepository, UserRepository};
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
async fn sends_and_finds_a_pending_request() {
    let pool = test_pool().await;
    let a = create_user(&pool, "send-a").await;
    let b = create_user(&pool, "send-b").await;
    let repo = PgFriendshipRepository::new(pool);

    let sent = repo
        .send_request(a, b)
        .await
        .expect("send_request should succeed");
    assert!(sent.is_pending());
    assert!(sent.requested_by_me(a));

    let found = repo
        .find_between(a, b)
        .await
        .expect("find_between should succeed")
        .expect("friendship should be found");
    assert_eq!(found.id, sent.id);
}

#[tokio::test]
async fn sending_a_request_when_the_other_side_already_requested_auto_accepts() {
    let pool = test_pool().await;
    let a = create_user(&pool, "mutual-a").await;
    let b = create_user(&pool, "mutual-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b)
        .await
        .expect("first request should succeed");
    let second = repo
        .send_request(b, a)
        .await
        .expect("reciprocal request should auto-accept");

    assert!(second.is_accepted());
}

#[tokio::test]
async fn sending_a_duplicate_request_in_the_same_direction_errors() {
    let pool = test_pool().await;
    let a = create_user(&pool, "dup-a").await;
    let b = create_user(&pool, "dup-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b)
        .await
        .expect("first request should succeed");
    let result = repo.send_request(a, b).await;

    assert_eq!(result.unwrap_err(), FriendshipError::RequestAlreadyPending);
}

#[tokio::test]
async fn sending_a_request_to_an_already_accepted_friend_errors() {
    let pool = test_pool().await;
    let a = create_user(&pool, "already-a").await;
    let b = create_user(&pool, "already-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b).await.expect("request should send");
    repo.accept(b, a).await.expect("accept should succeed");
    let result = repo.send_request(a, b).await;

    assert_eq!(result.unwrap_err(), FriendshipError::AlreadyFriends);
}

#[tokio::test]
async fn sending_a_request_to_a_blocker_errors_blocked() {
    let pool = test_pool().await;
    let a = create_user(&pool, "blocked-a").await;
    let b = create_user(&pool, "blocked-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.block(b, a).await.expect("block should succeed");
    let result = repo.send_request(a, b).await;

    assert_eq!(result.unwrap_err(), FriendshipError::Blocked);
}

#[tokio::test]
async fn accepts_a_pending_request() {
    let pool = test_pool().await;
    let a = create_user(&pool, "accept-a").await;
    let b = create_user(&pool, "accept-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b).await.expect("request should send");
    let accepted = repo.accept(b, a).await.expect("accept should succeed");

    assert!(accepted.is_accepted());
}

#[tokio::test]
async fn accepting_your_own_outgoing_request_errors() {
    let pool = test_pool().await;
    let a = create_user(&pool, "own-a").await;
    let b = create_user(&pool, "own-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b).await.expect("request should send");
    let result = repo.accept(a, b).await;

    assert_eq!(result.unwrap_err(), FriendshipError::CannotAcceptOwnRequest);
}

#[tokio::test]
async fn accepting_a_nonexistent_request_returns_not_found() {
    let pool = test_pool().await;
    let a = create_user(&pool, "none-a").await;
    let b = create_user(&pool, "none-b").await;
    let repo = PgFriendshipRepository::new(pool);

    let result = repo.accept(a, b).await;

    assert_eq!(result.unwrap_err(), FriendshipError::NotFound);
}

#[tokio::test]
async fn declines_a_pending_request_allowing_re_request() {
    let pool = test_pool().await;
    let a = create_user(&pool, "decline-a").await;
    let b = create_user(&pool, "decline-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b).await.expect("request should send");
    repo.decline(b, a).await.expect("decline should succeed");

    assert!(repo
        .find_between(a, b)
        .await
        .expect("find_between should succeed")
        .is_none());

    let resent = repo
        .send_request(a, b)
        .await
        .expect("re-request should succeed");
    assert!(resent.is_pending());
}

#[tokio::test]
async fn removes_an_accepted_friendship_allowing_re_request() {
    let pool = test_pool().await;
    let a = create_user(&pool, "remove-a").await;
    let b = create_user(&pool, "remove-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b).await.expect("request should send");
    repo.accept(b, a).await.expect("accept should succeed");
    repo.remove(a, b).await.expect("remove should succeed");

    assert!(repo
        .find_between(a, b)
        .await
        .expect("find_between should succeed")
        .is_none());

    let resent = repo
        .send_request(a, b)
        .await
        .expect("re-request should succeed");
    assert!(resent.is_pending());
}

#[tokio::test]
async fn blocking_overwrites_any_prior_state() {
    let pool = test_pool().await;
    let a = create_user(&pool, "overwrite-a").await;
    let b = create_user(&pool, "overwrite-b").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b).await.expect("request should send");
    repo.accept(b, a).await.expect("accept should succeed");
    let blocked = repo.block(b, a).await.expect("block should succeed");

    assert!(blocked.is_blocked());
}

#[tokio::test]
async fn lists_accepted_friends_scoped_to_participant() {
    let pool = test_pool().await;
    let a = create_user(&pool, "list-friends-a").await;
    let b = create_user(&pool, "list-friends-b").await;
    let c = create_user(&pool, "list-friends-c").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b)
        .await
        .expect("a-b request should send");
    repo.accept(b, a).await.expect("a-b accept should succeed");
    repo.send_request(a, c)
        .await
        .expect("a-c request should send");

    let friends_of_a = repo
        .list_friends(a)
        .await
        .expect("list_friends should succeed");
    assert_eq!(friends_of_a.len(), 1);
    assert!(friends_of_a[0].is_accepted());
}

#[tokio::test]
async fn lists_pending_requests_both_directions() {
    let pool = test_pool().await;
    let a = create_user(&pool, "list-pending-a").await;
    let b = create_user(&pool, "list-pending-b").await;
    let c = create_user(&pool, "list-pending-c").await;
    let repo = PgFriendshipRepository::new(pool);

    repo.send_request(a, b)
        .await
        .expect("a->b request should send");
    repo.send_request(c, a)
        .await
        .expect("c->a request should send");

    let pending_for_a = repo
        .list_pending(a)
        .await
        .expect("list_pending should succeed");
    assert_eq!(pending_for_a.len(), 2);
}

#[tokio::test]
async fn search_friends_by_username_prefix_excludes_non_friends_and_self() {
    let pool = test_pool().await;
    let suffix = unique_suffix();
    let a = create_user(&pool, "search-a").await;
    let repo = PgFriendshipRepository::new(pool.clone());

    let friend_username = format!("zzsearch-friend-{suffix}");
    let friend = PgUserRepository::new(pool.clone())
        .create(
            &friend_username,
            &format!("zzsearch-friend-{suffix}@example.com"),
            "hashed-password",
        )
        .await
        .expect("friend user creation should succeed")
        .id;
    let stranger_username = format!("zzsearch-stranger-{suffix}");
    PgUserRepository::new(pool.clone())
        .create(
            &stranger_username,
            &format!("zzsearch-stranger-{suffix}@example.com"),
            "hashed-password",
        )
        .await
        .expect("stranger user creation should succeed");

    let prefix = "zzsearch-";
    let before = repo
        .search_friends_by_username_prefix(a, prefix, 20)
        .await
        .expect("search should succeed");
    assert!(before.is_empty());

    repo.send_request(a, friend)
        .await
        .expect("request should send");
    repo.accept(friend, a).await.expect("accept should succeed");

    let after = repo
        .search_friends_by_username_prefix(a, prefix, 20)
        .await
        .expect("search should succeed");
    assert_eq!(after.len(), 1);
    assert_eq!(after[0].id, friend);
}
