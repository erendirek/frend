use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum AuthError {
    #[error("username must be at least 3 characters")]
    InvalidUsername,
    #[error("email is not valid")]
    InvalidEmail,
    #[error("password must be at least 8 characters")]
    PasswordTooShort,
    #[error("invalid credentials")]
    InvalidCredentials,
    #[error("a user with that username or email already exists")]
    UserAlreadyExists,
    #[error("refresh token expired")]
    TokenExpired,
    #[error("refresh token revoked")]
    TokenRevoked,
    #[error("invalid token")]
    InvalidToken,
    #[error("not found")]
    NotFound,
    #[error("storage error: {0}")]
    Storage(String),
}
