use std::sync::Arc;

use frend_db::{
    PgChannelRepository, PgFriendshipRepository, PgGuildMemberRepository, PgGuildRepository,
    PgMessageRepository, PgRefreshTokenRepository, PgUserRepository,
};
use sqlx::PgPool;

use crate::gateway::GatewayState;

#[derive(Clone)]
pub struct JwtConfig {
    pub secret: String,
    pub access_ttl_seconds: i64,
    pub refresh_ttl_seconds: i64,
}

impl JwtConfig {
    pub fn from_env() -> Self {
        Self {
            secret: std::env::var("JWT_SECRET")
                .unwrap_or_else(|_| "dev-only-change-me".to_string()),
            access_ttl_seconds: parse_env_i64("JWT_ACCESS_TTL_SECONDS", 900),
            refresh_ttl_seconds: parse_env_i64("JWT_REFRESH_TTL_SECONDS", 2_592_000),
        }
    }
}

fn parse_env_i64(key: &str, default: i64) -> i64 {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

#[derive(Clone)]
pub struct AppState {
    pub user_repo: PgUserRepository,
    pub refresh_repo: PgRefreshTokenRepository,
    pub guild_repo: PgGuildRepository,
    pub channel_repo: PgChannelRepository,
    pub guild_member_repo: PgGuildMemberRepository,
    pub message_repo: PgMessageRepository,
    pub friendship_repo: PgFriendshipRepository,
    pub gateway: Arc<GatewayState>,
    pub jwt: JwtConfig,
}

impl AppState {
    pub fn new(pool: PgPool) -> Self {
        Self {
            user_repo: PgUserRepository::new(pool.clone()),
            refresh_repo: PgRefreshTokenRepository::new(pool.clone()),
            guild_repo: PgGuildRepository::new(pool.clone()),
            channel_repo: PgChannelRepository::new(pool.clone()),
            guild_member_repo: PgGuildMemberRepository::new(pool.clone()),
            message_repo: PgMessageRepository::new(pool.clone()),
            friendship_repo: PgFriendshipRepository::new(pool),
            gateway: Arc::new(GatewayState::new()),
            jwt: JwtConfig::from_env(),
        }
    }
}
