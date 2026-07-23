use axum::extract::{Query, State};
use axum::Json;
use frend_domain::dto::UserProfile;
use frend_domain::errors::AuthError;
use frend_domain::ports::{FriendshipRepository, UserRepository};
use serde::Deserialize;

use crate::error::ApiError;
use crate::extractors::AuthUser;
use crate::state::AppState;

#[derive(Debug, Deserialize)]
pub struct SearchUsersQuery {
    pub q: String,
}

#[utoipa::path(
    get,
    path = "/users/search",
    params(
        ("q" = String, Query, description = "Username prefix to search for"),
    ),
    responses(
        (status = 200, description = "Accepted friends whose username starts with q, excluding the caller", body = Vec<UserProfile>),
    ),
    security(("bearer_auth" = [])),
    tag = "users"
)]
pub async fn search_users(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Query(params): Query<SearchUsersQuery>,
) -> Result<Json<Vec<UserProfile>>, ApiError> {
    let query = params.q.trim();
    if query.is_empty() {
        return Ok(Json(Vec::new()));
    }

    let users = state
        .friendship_repo
        .search_friends_by_username_prefix(auth_user.user_id, query, 20)
        .await?;
    Ok(Json(users.iter().map(UserProfile::from).collect()))
}

#[derive(Debug, Deserialize)]
pub struct LookupUserQuery {
    pub username: String,
}

#[utoipa::path(
    get,
    path = "/users/lookup",
    params(
        ("username" = String, Query, description = "Exact username to look up"),
    ),
    responses(
        (status = 200, description = "The matching user", body = UserProfile),
        (status = 404, description = "No such user (or it's the caller themselves)"),
    ),
    security(("bearer_auth" = [])),
    tag = "users"
)]
pub async fn lookup_user(
    State(state): State<AppState>,
    auth_user: AuthUser,
    Query(params): Query<LookupUserQuery>,
) -> Result<Json<UserProfile>, ApiError> {
    let user = state
        .user_repo
        .find_by_username(&params.username)
        .await?
        .filter(|user| user.id != auth_user.user_id)
        .ok_or(AuthError::NotFound)?;
    Ok(Json(UserProfile::from(&user)))
}
