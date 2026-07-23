use axum::extract::{Query, State};
use axum::Json;
use frend_domain::dto::UserProfile;
use frend_domain::ports::UserRepository;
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
        (status = 200, description = "Users whose username starts with q, excluding the caller", body = Vec<UserProfile>),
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
        .user_repo
        .search_by_username_prefix(query, auth_user.user_id, 20)
        .await?;
    Ok(Json(users.iter().map(UserProfile::from).collect()))
}
