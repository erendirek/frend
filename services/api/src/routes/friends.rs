use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use frend_domain::dto::{FriendshipResponse, SendFriendRequestRequest};
use frend_domain::entities::{Friendship, User};
use frend_domain::errors::AuthError;
use frend_domain::ports::{FriendshipRepository, UserRepository};
use uuid::Uuid;

use crate::error::ApiError;
use crate::extractors::AuthUser;
use crate::gateway::ServerEvent;
use crate::state::AppState;

async fn resolve_other(state: &AppState, other_id: Uuid) -> Result<User, ApiError> {
    let user = state
        .user_repo
        .find_by_id(other_id)
        .await?
        .ok_or(AuthError::NotFound)?;
    Ok(user)
}

/// Pushes a tailored WS event to each participant of `friendship` — each
/// side sees the *other* user in the payload and `requested_by_me` computed
/// from their own perspective.
fn push_to_both<F>(
    state: &AppState,
    friendship: &Friendship,
    viewer: &User,
    other: &User,
    event_for: F,
) where
    F: Fn(FriendshipResponse) -> ServerEvent,
{
    let for_viewer = FriendshipResponse::new(friendship, viewer.id, other);
    let for_other = FriendshipResponse::new(friendship, other.id, viewer);
    state.gateway.send_to_user(viewer.id, event_for(for_viewer));
    state.gateway.send_to_user(other.id, event_for(for_other));
}

#[utoipa::path(
    post,
    path = "/friends/requests",
    request_body = SendFriendRequestRequest,
    responses(
        (status = 200, description = "Friend request sent (or auto-accepted if mutual)", body = FriendshipResponse),
        (status = 400, description = "Cannot send a friend request to yourself"),
        (status = 403, description = "The target user has blocked you"),
        (status = 409, description = "Already friends, or a request is already pending"),
    ),
    security(("bearer_auth" = [])),
    tag = "friends"
)]
pub async fn send_friend_request(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Json(payload): Json<SendFriendRequestRequest>,
) -> Result<Json<FriendshipResponse>, ApiError> {
    payload.validate(auth_user.user_id)?;
    let other_user = resolve_other(&state, payload.user_id).await?;
    let requester = resolve_other(&state, auth_user.user_id).await?;

    let friendship = state
        .friendship_repo
        .send_request(auth_user.user_id, payload.user_id)
        .await?;

    push_to_both(&state, &friendship, &requester, &other_user, |response| {
        if friendship.is_pending() {
            ServerEvent::FriendRequestCreate { request: response }
        } else {
            ServerEvent::FriendRequestAccept { friend: response }
        }
    });

    Ok(Json(FriendshipResponse::new(
        &friendship,
        auth_user.user_id,
        &other_user,
    )))
}

#[utoipa::path(
    get,
    path = "/friends/requests",
    responses(
        (status = 200, description = "Pending friend requests, both directions", body = Vec<FriendshipResponse>),
    ),
    security(("bearer_auth" = [])),
    tag = "friends"
)]
pub async fn list_pending_requests(
    State(state): State<AppState>,
    auth_user: AuthUser,
) -> Result<Json<Vec<FriendshipResponse>>, ApiError> {
    let pending = state
        .friendship_repo
        .list_pending(auth_user.user_id)
        .await?;

    let mut responses = Vec::with_capacity(pending.len());
    for friendship in &pending {
        let other_id = friendship
            .counterpart(auth_user.user_id)
            .expect("list_pending only returns friendships the caller participates in");
        let other_user = resolve_other(&state, other_id).await?;
        responses.push(FriendshipResponse::new(
            friendship,
            auth_user.user_id,
            &other_user,
        ));
    }
    Ok(Json(responses))
}

#[utoipa::path(
    post,
    path = "/friends/requests/{user_id}/accept",
    params(("user_id" = Uuid, Path, description = "The original requester's user id")),
    responses(
        (status = 200, description = "Request accepted", body = FriendshipResponse),
        (status = 403, description = "Only the recipient can accept"),
        (status = 404, description = "No pending request from that user"),
    ),
    security(("bearer_auth" = [])),
    tag = "friends"
)]
pub async fn accept_friend_request(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(other_id): Path<Uuid>,
) -> Result<Json<FriendshipResponse>, ApiError> {
    let other_user = resolve_other(&state, other_id).await?;
    let acceptor = resolve_other(&state, auth_user.user_id).await?;
    let friendship = state
        .friendship_repo
        .accept(auth_user.user_id, other_id)
        .await?;

    push_to_both(&state, &friendship, &acceptor, &other_user, |response| {
        ServerEvent::FriendRequestAccept { friend: response }
    });

    Ok(Json(FriendshipResponse::new(
        &friendship,
        auth_user.user_id,
        &other_user,
    )))
}

#[utoipa::path(
    post,
    path = "/friends/requests/{user_id}/decline",
    params(("user_id" = Uuid, Path, description = "The other party's user id")),
    responses(
        (status = 204, description = "Request declined or cancelled"),
        (status = 404, description = "No pending request between these users"),
    ),
    security(("bearer_auth" = [])),
    tag = "friends"
)]
pub async fn decline_friend_request(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(other_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    state
        .friendship_repo
        .decline(auth_user.user_id, other_id)
        .await?;

    state.gateway.send_to_user(
        auth_user.user_id,
        ServerEvent::FriendRequestDecline { user_id: other_id },
    );
    state.gateway.send_to_user(
        other_id,
        ServerEvent::FriendRequestDecline {
            user_id: auth_user.user_id,
        },
    );

    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/friends",
    responses(
        (status = 200, description = "Accepted friends", body = Vec<FriendshipResponse>),
    ),
    security(("bearer_auth" = [])),
    tag = "friends"
)]
pub async fn list_friends(
    State(state): State<AppState>,
    auth_user: AuthUser,
) -> Result<Json<Vec<FriendshipResponse>>, ApiError> {
    let friends = state
        .friendship_repo
        .list_friends(auth_user.user_id)
        .await?;

    let mut responses = Vec::with_capacity(friends.len());
    for friendship in &friends {
        let other_id = friendship
            .counterpart(auth_user.user_id)
            .expect("list_friends only returns friendships the caller participates in");
        let other_user = resolve_other(&state, other_id).await?;
        responses.push(FriendshipResponse::new(
            friendship,
            auth_user.user_id,
            &other_user,
        ));
    }
    Ok(Json(responses))
}

#[utoipa::path(
    delete,
    path = "/friends/{user_id}",
    params(("user_id" = Uuid, Path, description = "The friend to remove")),
    responses(
        (status = 204, description = "Friendship removed"),
        (status = 404, description = "Not friends with that user"),
    ),
    security(("bearer_auth" = [])),
    tag = "friends"
)]
pub async fn unfriend(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(other_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    state
        .friendship_repo
        .remove(auth_user.user_id, other_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    post,
    path = "/friends/{user_id}/block",
    params(("user_id" = Uuid, Path, description = "The user to block")),
    responses(
        (status = 200, description = "User blocked", body = FriendshipResponse),
    ),
    security(("bearer_auth" = [])),
    tag = "friends"
)]
pub async fn block_user(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Path(other_id): Path<Uuid>,
) -> Result<Json<FriendshipResponse>, ApiError> {
    let other_user = resolve_other(&state, other_id).await?;
    let friendship = state
        .friendship_repo
        .block(auth_user.user_id, other_id)
        .await?;
    Ok(Json(FriendshipResponse::new(
        &friendship,
        auth_user.user_id,
        &other_user,
    )))
}
