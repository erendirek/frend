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

#[derive(Debug, Error, PartialEq, Eq)]
pub enum FriendshipError {
    #[error("you cannot send a friend request to yourself")]
    SelfRequest,
    #[error("you are already friends with this user")]
    AlreadyFriends,
    #[error("a friend request is already pending")]
    RequestAlreadyPending,
    #[error("you cannot send a friend request to this user")]
    Blocked,
    #[error("friend request not found")]
    NotFound,
    #[error("you are not friends with this user")]
    NotFriends,
    #[error("you cannot accept your own friend request")]
    CannotAcceptOwnRequest,
    #[error("storage error: {0}")]
    Storage(String),
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum GuildError {
    #[error("name must be between 1 and 100 characters")]
    InvalidName,
    #[error("channel kind must be \"guild\" or \"voice\"")]
    InvalidChannelKind,
    #[error("guild not found")]
    NotFound,
    #[error("channel not found")]
    ChannelNotFound,
    #[error("this channel is not a voice channel")]
    NotAVoiceChannel,
    #[error("you are not a member of this guild")]
    NotAMember,
    #[error("only the guild owner can do this")]
    NotOwner,
    #[error("already a member of this guild")]
    AlreadyMember,
    #[error("the owner cannot leave their own guild")]
    OwnerCannotLeave,
    #[error("message content must be between 1 and 4000 characters")]
    InvalidMessageContent,
    #[error("you cannot start a DM with yourself")]
    InvalidDmTarget,
    #[error("storage error: {0}")]
    Storage(String),
}
