use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use chrono::{Duration, Utc};
use frend_domain::dto::{
    AuthTokens, LoginRequest, LogoutRequest, RefreshRequest, RegisterRequest, UserProfile,
};
use frend_domain::errors::AuthError;
use frend_domain::ports::{RefreshTokenRepository, UserRepository};
use uuid::Uuid;

use crate::error::ApiError;
use crate::extractors::AuthUser;
use crate::state::AppState;
use crate::{password, refresh_token};

async fn issue_token_pair(state: &AppState, user_id: Uuid) -> Result<AuthTokens, AuthError> {
    let access_token =
        frend_auth::issue_access_token(user_id, &state.jwt.secret, state.jwt.access_ttl_seconds)?;

    let raw_refresh = refresh_token::generate_raw();
    let hashed = refresh_token::hash(&raw_refresh);
    let expires_at = Utc::now() + Duration::seconds(state.jwt.refresh_ttl_seconds);
    state
        .refresh_repo
        .store(user_id, &hashed, expires_at)
        .await?;

    Ok(AuthTokens {
        access_token,
        refresh_token: raw_refresh,
        expires_in: state.jwt.access_ttl_seconds,
    })
}

#[utoipa::path(
    post,
    path = "/auth/register",
    request_body = RegisterRequest,
    responses(
        (status = 201, description = "User created", body = AuthTokens),
        (status = 400, description = "Invalid username, email, or password"),
        (status = 409, description = "A user with that username or email already exists"),
    ),
    tag = "auth"
)]
pub async fn register(
    State(state): State<AppState>,
    Json(payload): Json<RegisterRequest>,
) -> Result<(StatusCode, Json<AuthTokens>), ApiError> {
    payload.validate()?;

    let password_hash = password::hash(&payload.password)?;
    let user = state
        .user_repo
        .create(&payload.username, &payload.email, &password_hash)
        .await?;

    let tokens = issue_token_pair(&state, user.id).await?;

    Ok((StatusCode::CREATED, Json(tokens)))
}

#[utoipa::path(
    post,
    path = "/auth/login",
    request_body = LoginRequest,
    responses(
        (status = 200, description = "Login succeeded", body = AuthTokens),
        (status = 401, description = "Invalid credentials"),
    ),
    tag = "auth"
)]
pub async fn login(
    State(state): State<AppState>,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<AuthTokens>, ApiError> {
    let user = state
        .user_repo
        .find_by_email(&payload.email)
        .await?
        .ok_or(AuthError::InvalidCredentials)?;

    if !password::verify(&payload.password, &user.password_hash) {
        return Err(AuthError::InvalidCredentials.into());
    }

    let tokens = issue_token_pair(&state, user.id).await?;
    Ok(Json(tokens))
}

#[utoipa::path(
    post,
    path = "/auth/refresh",
    request_body = RefreshRequest,
    responses(
        (status = 200, description = "Rotated token pair", body = AuthTokens),
        (status = 401, description = "Unknown, expired, or revoked refresh token"),
    ),
    tag = "auth"
)]
pub async fn refresh(
    State(state): State<AppState>,
    Json(payload): Json<RefreshRequest>,
) -> Result<Json<AuthTokens>, ApiError> {
    let hashed = refresh_token::hash(&payload.refresh_token);
    let existing = state
        .refresh_repo
        .find_by_hash(&hashed)
        .await?
        .ok_or(AuthError::InvalidToken)?;

    let now = Utc::now();
    if existing.revoked_at.is_some() {
        // A revoked token being presented again is a reuse signal — kill the
        // whole chain rather than just rejecting this one request.
        state.refresh_repo.revoke_chain(existing.id).await?;
        return Err(AuthError::TokenRevoked.into());
    }
    if existing.expires_at <= now {
        return Err(AuthError::TokenExpired.into());
    }

    let raw_refresh = refresh_token::generate_raw();
    let new_hash = refresh_token::hash(&raw_refresh);
    let new_expires_at = now + Duration::seconds(state.jwt.refresh_ttl_seconds);
    let new_token = state
        .refresh_repo
        .store(existing.user_id, &new_hash, new_expires_at)
        .await?;
    state
        .refresh_repo
        .revoke(existing.id, Some(new_token.id))
        .await?;

    let access_token = frend_auth::issue_access_token(
        existing.user_id,
        &state.jwt.secret,
        state.jwt.access_ttl_seconds,
    )?;

    Ok(Json(AuthTokens {
        access_token,
        refresh_token: raw_refresh,
        expires_in: state.jwt.access_ttl_seconds,
    }))
}

#[utoipa::path(
    post,
    path = "/auth/logout",
    request_body = LogoutRequest,
    responses(
        (status = 204, description = "Refresh token revoked (idempotent)"),
    ),
    tag = "auth"
)]
pub async fn logout(
    State(state): State<AppState>,
    Json(payload): Json<LogoutRequest>,
) -> Result<StatusCode, ApiError> {
    let hashed = refresh_token::hash(&payload.refresh_token);
    if let Some(existing) = state.refresh_repo.find_by_hash(&hashed).await? {
        state.refresh_repo.revoke(existing.id, None).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    get,
    path = "/me",
    responses(
        (status = 200, description = "Current user profile", body = UserProfile),
        (status = 401, description = "Missing or invalid access token"),
    ),
    security(("bearer_auth" = [])),
    tag = "auth"
)]
pub async fn me(
    State(state): State<AppState>,
    auth_user: AuthUser,
) -> Result<Json<UserProfile>, ApiError> {
    let user = state
        .user_repo
        .find_by_id(auth_user.user_id)
        .await?
        .ok_or(AuthError::NotFound)?;

    Ok(Json(UserProfile::from(&user)))
}
