//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use frend_api::app;
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;
use uuid::Uuid;

async fn test_app() -> axum::Router {
    let database_url = std::env::var("DATABASE_URL")
        .expect("DATABASE_URL must be set (see .env.example / just up)");
    let pool = frend_db::connect(&database_url)
        .await
        .expect("failed to connect to Postgres");
    frend_db::MIGRATOR
        .run(&pool)
        .await
        .expect("failed to run migrations");
    app(pool)
}

async fn body_json(response: axum::response::Response) -> Value {
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes)
            .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(&bytes).into_owned()))
    }
}

async fn request(
    app: &axum::Router,
    method: Method,
    uri: &str,
    token: Option<&str>,
    payload: Option<Value>,
) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(token) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    let body = match payload {
        Some(payload) => {
            builder = builder.header(header::CONTENT_TYPE, "application/json");
            Body::from(payload.to_string())
        }
        None => Body::empty(),
    };
    let response = app
        .clone()
        .oneshot(builder.body(body).unwrap())
        .await
        .unwrap();
    let status = response.status();
    (status, body_json(response).await)
}

fn unique_suffix() -> String {
    Uuid::new_v4().simple().to_string()
}

async fn register(app: &axum::Router, label: &str) -> String {
    let suffix = unique_suffix();
    let (status, body) = request(
        app,
        Method::POST,
        "/auth/register",
        None,
        Some(json!({
            "username": format!("{label}-{suffix}"),
            "email": format!("{label}-{suffix}@example.com"),
            "password": "hunter22properpassword",
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    body["access_token"].as_str().unwrap().to_string()
}

async fn create_guild(app: &axum::Router, token: &str) -> String {
    let (status, body) = request(
        app,
        Method::POST,
        "/guilds",
        Some(token),
        Some(json!({ "name": "Voice Test Guild" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    body["id"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn creates_a_guild_kind_channel_when_kind_is_omitted() {
    let app = test_app().await;
    let token = register(&app, "kind-omitted").await;
    let guild_id = create_guild(&app, &token).await;

    let (status, body) = request(
        &app,
        Method::POST,
        &format!("/guilds/{guild_id}/channels"),
        Some(&token),
        Some(json!({ "name": "general" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["kind"], "guild");
}

#[tokio::test]
async fn creates_a_voice_channel_when_kind_is_voice() {
    let app = test_app().await;
    let token = register(&app, "kind-voice").await;
    let guild_id = create_guild(&app, &token).await;

    let (status, body) = request(
        &app,
        Method::POST,
        &format!("/guilds/{guild_id}/channels"),
        Some(&token),
        Some(json!({ "name": "general-voice", "kind": "voice" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["kind"], "voice");

    let (status, body) = request(
        &app,
        Method::GET,
        &format!("/guilds/{guild_id}/channels"),
        Some(&token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let channels = body.as_array().unwrap();
    assert_eq!(channels.len(), 1);
    assert_eq!(channels[0]["kind"], "voice");
}

#[tokio::test]
async fn rejects_an_unknown_channel_kind() {
    let app = test_app().await;
    let token = register(&app, "kind-invalid").await;
    let guild_id = create_guild(&app, &token).await;

    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/guilds/{guild_id}/channels"),
        Some(&token),
        Some(json!({ "name": "general", "kind": "dm" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}
