use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use frend_domain::errors::{AuthError, GuildError};
use serde_json::json;

pub enum ApiError {
    Auth(AuthError),
    Guild(GuildError),
}

impl From<AuthError> for ApiError {
    fn from(err: AuthError) -> Self {
        Self::Auth(err)
    }
}

impl From<GuildError> for ApiError {
    fn from(err: GuildError) -> Self {
        Self::Guild(err)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, message) = match &self {
            ApiError::Auth(err) => {
                let status = match err {
                    AuthError::InvalidUsername
                    | AuthError::InvalidEmail
                    | AuthError::PasswordTooShort => StatusCode::BAD_REQUEST,
                    AuthError::InvalidCredentials => StatusCode::UNAUTHORIZED,
                    AuthError::UserAlreadyExists => StatusCode::CONFLICT,
                    AuthError::TokenExpired | AuthError::TokenRevoked | AuthError::InvalidToken => {
                        StatusCode::UNAUTHORIZED
                    }
                    AuthError::NotFound => StatusCode::NOT_FOUND,
                    AuthError::Storage(_) => StatusCode::INTERNAL_SERVER_ERROR,
                };
                (status, err.to_string())
            }
            ApiError::Guild(err) => {
                let status = match err {
                    GuildError::InvalidName
                    | GuildError::OwnerCannotLeave
                    | GuildError::InvalidMessageContent
                    | GuildError::InvalidDmTarget => StatusCode::BAD_REQUEST,
                    GuildError::NotAMember | GuildError::NotOwner => StatusCode::FORBIDDEN,
                    GuildError::NotFound | GuildError::ChannelNotFound => StatusCode::NOT_FOUND,
                    GuildError::AlreadyMember => StatusCode::CONFLICT,
                    GuildError::Storage(_) => StatusCode::INTERNAL_SERVER_ERROR,
                };
                (status, err.to_string())
            }
        };

        (status, Json(json!({ "error": message }))).into_response()
    }
}
