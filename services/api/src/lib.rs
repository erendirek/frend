//! Axum-based main backend: REST endpoints, WS gateway, JWT auth, OpenAPI schema.
//! Wires `frend-domain` ports to `frend-db` adapters. Starts in Phase 0 with `GET /health`.

use axum::{routing::get, Json, Router};
use serde_json::{json, Value};

/// Build the application router. Split out from `main` so integration tests can
/// exercise it without binding a real socket.
pub fn app() -> Router {
    Router::new().route("/health", get(health))
}

async fn health() -> Json<Value> {
    Json(json!({ "status": "ok" }))
}
