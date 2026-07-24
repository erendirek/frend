//! Axum-based main backend: REST endpoints, WS gateway, JWT auth, OpenAPI schema.
//! Wires `frend-domain` ports to `frend-db` adapters.

use axum::routing::{get, patch, post};
use axum::{Json, Router};
use serde_json::{json, Value};
use sqlx::PgPool;
use tower_http::cors::CorsLayer;

mod channel_authz;
mod error;
mod extractors;
mod friend_authz;
mod gateway;
mod guild_authz;
pub mod openapi;
mod password;
mod refresh_token;
mod routes;
mod state;

pub use state::AppState;

/// Build the application router. Split out from `main` so integration tests can
/// exercise it without binding a real socket.
pub fn app(pool: PgPool) -> Router {
    let state = AppState::new(pool);

    Router::new()
        .route("/health", get(health))
        .route("/auth/register", post(routes::auth::register))
        .route("/auth/login", post(routes::auth::login))
        .route("/auth/refresh", post(routes::auth::refresh))
        .route("/auth/logout", post(routes::auth::logout))
        .route("/me", get(routes::auth::me))
        .route(
            "/guilds",
            get(routes::guilds::list_guilds).post(routes::guilds::create_guild),
        )
        .route(
            "/guilds/:guild_id",
            get(routes::guilds::get_guild)
                .patch(routes::guilds::update_guild)
                .delete(routes::guilds::delete_guild),
        )
        .route("/guilds/:guild_id/join", post(routes::guilds::join_guild))
        .route(
            "/guilds/:guild_id/leave",
            axum::routing::delete(routes::guilds::leave_guild),
        )
        .route(
            "/guilds/:guild_id/members",
            get(routes::guilds::list_members),
        )
        .route(
            "/guilds/:guild_id/channels",
            get(routes::channels::list_channels).post(routes::channels::create_channel),
        )
        .route(
            "/guilds/:guild_id/channels/:channel_id",
            patch(routes::channels::update_channel).delete(routes::channels::delete_channel),
        )
        .route(
            "/channels/:channel_id/messages",
            get(routes::messages::list_messages).post(routes::messages::create_message),
        )
        .route(
            "/dms",
            get(routes::dms::list_dms).post(routes::dms::start_dm),
        )
        .route("/users/search", get(routes::users::search_users))
        .route("/users/lookup", get(routes::users::lookup_user))
        .route(
            "/friends/requests",
            get(routes::friends::list_pending_requests).post(routes::friends::send_friend_request),
        )
        .route(
            "/friends/requests/:user_id/accept",
            post(routes::friends::accept_friend_request),
        )
        .route(
            "/friends/requests/:user_id/decline",
            post(routes::friends::decline_friend_request),
        )
        .route("/friends", get(routes::friends::list_friends))
        .route(
            "/friends/:user_id",
            axum::routing::delete(routes::friends::unfriend),
        )
        .route("/friends/:user_id/block", post(routes::friends::block_user))
        .route(
            "/channels/:channel_id/voice/join",
            post(routes::voice::join_voice),
        )
        .route(
            "/internal/voice/state",
            post(routes::voice::internal_voice_state),
        )
        .route("/gateway", get(gateway::ws_handler))
        .layer(CorsLayer::permissive())
        .with_state(state)
}

async fn health() -> Json<Value> {
    Json(json!({ "status": "ok" }))
}
