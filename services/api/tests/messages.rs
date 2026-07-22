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
    let (token, _username) = register_with_username(app, label).await;
    token
}

async fn register_with_username(app: &axum::Router, label: &str) -> (String, String) {
    let suffix = unique_suffix();
    let username = format!("{label}-{suffix}");
    let (status, body) = request(
        app,
        Method::POST,
        "/auth/register",
        None,
        Some(json!({
            "username": username,
            "email": format!("{label}-{suffix}@example.com"),
            "password": "hunter22properpassword",
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    (body["access_token"].as_str().unwrap().to_string(), username)
}

/// Creates a guild + channel as `owner_token`, returns the channel id.
async fn create_channel(app: &axum::Router, owner_token: &str) -> String {
    let (status, body) = request(
        app,
        Method::POST,
        "/guilds",
        Some(owner_token),
        Some(json!({ "name": "My Guild" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let guild_id = body["id"].as_str().unwrap().to_string();

    let (status, body) = request(
        app,
        Method::POST,
        &format!("/guilds/{guild_id}/channels"),
        Some(owner_token),
        Some(json!({ "name": "general" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    body["id"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn posts_and_lists_messages_newest_first() {
    let app = test_app().await;
    let (owner_token, owner_username) = register_with_username(&app, "owner").await;
    let channel_id = create_channel(&app, &owner_token).await;

    let (status, first) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/messages"),
        Some(&owner_token),
        Some(json!({ "content": "first message" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(first["content"], "first message");
    assert_eq!(first["channel_id"], channel_id);
    assert_eq!(first["username"], owner_username);

    let (status, second) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/messages"),
        Some(&owner_token),
        Some(json!({ "content": "second message" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);

    let (status, body) = request(
        &app,
        Method::GET,
        &format!("/channels/{channel_id}/messages"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let messages = body.as_array().unwrap();
    assert_eq!(messages.len(), 2);
    assert_eq!(messages[0]["id"], second["id"]);
    assert_eq!(messages[1]["id"], first["id"]);
    assert_eq!(messages[0]["username"], owner_username);
    assert_eq!(messages[1]["username"], owner_username);
}

#[tokio::test]
async fn paginates_with_before_cursor() {
    let app = test_app().await;
    let owner_token = register(&app, "pager").await;
    let channel_id = create_channel(&app, &owner_token).await;

    let mut ids = Vec::new();
    for i in 0..3 {
        let (status, body) = request(
            &app,
            Method::POST,
            &format!("/channels/{channel_id}/messages"),
            Some(&owner_token),
            Some(json!({ "content": format!("message {i}") })),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        ids.push(body["id"].as_str().unwrap().to_string());
    }
    let third_id = ids[2].clone();

    let (status, body) = request(
        &app,
        Method::GET,
        &format!("/channels/{channel_id}/messages?before={third_id}"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let messages = body.as_array().unwrap();
    assert_eq!(messages.len(), 2);
    assert_eq!(messages[0]["id"], ids[1]);
    assert_eq!(messages[1]["id"], ids[0]);
}

#[tokio::test]
async fn rejects_blank_message_content() {
    let app = test_app().await;
    let owner_token = register(&app, "blank-content").await;
    let channel_id = create_channel(&app, &owner_token).await;

    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/messages"),
        Some(&owner_token),
        Some(json!({ "content": "   " })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn non_members_cannot_post_or_list_messages() {
    let app = test_app().await;
    let owner_token = register(&app, "owner2").await;
    let outsider_token = register(&app, "outsider").await;
    let channel_id = create_channel(&app, &owner_token).await;

    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/messages"),
        Some(&outsider_token),
        Some(json!({ "content": "sneaky" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, _) = request(
        &app,
        Method::GET,
        &format!("/channels/{channel_id}/messages"),
        Some(&outsider_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn unknown_channel_returns_not_found() {
    let app = test_app().await;
    let owner_token = register(&app, "unknown-channel").await;

    let (status, _) = request(
        &app,
        Method::GET,
        &format!("/channels/{}/messages", Uuid::new_v4()),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}
