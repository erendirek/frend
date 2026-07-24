//! Voice SFU service: WebRTC signaling + str0m-driven media routing.
//! Split from `main` so a future integration test can exercise the router
//! without binding a real socket (mirrors `services/api`).

use axum::routing::get;
use axum::{Json, Router};
use serde_json::{Value, json};

pub mod config;
mod sfu;
mod signaling;
mod webhook;

pub use config::Config;
pub use sfu::{SfuHandle, spawn as spawn_sfu};

#[derive(Clone)]
pub struct AppState {
    pub config: Config,
    pub sfu: SfuHandle,
}

pub fn app(config: Config, sfu: SfuHandle) -> Router {
    let state = AppState { config, sfu };

    Router::new()
        .route("/healthz", get(healthz))
        .route("/voice", get(signaling::ws_handler))
        .with_state(state)
}

async fn healthz() -> Json<Value> {
    Json(json!({ "status": "ok" }))
}
