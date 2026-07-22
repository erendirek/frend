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

#[tokio::test]
async fn guild_channel_membership_flow() {
    let app = test_app().await;
    let owner_token = register(&app, "owner").await;
    let member_token = register(&app, "member").await;
    let outsider_token = register(&app, "outsider").await;

    // Owner creates a guild.
    let (status, body) = request(
        &app,
        Method::POST,
        "/guilds",
        Some(&owner_token),
        Some(json!({ "name": "My Guild" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["name"], "My Guild");
    let guild_id = body["id"].as_str().unwrap().to_string();

    // Owner can fetch it; it shows up in their list.
    let (status, body) = request(
        &app,
        Method::GET,
        &format!("/guilds/{guild_id}"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], "My Guild");

    let (status, body) = request(&app, Method::GET, "/guilds", Some(&owner_token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.as_array().unwrap().len(), 1);

    // A non-member cannot access the guild or its sub-resources.
    let (status, _) = request(
        &app,
        Method::GET,
        &format!("/guilds/{guild_id}"),
        Some(&outsider_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, _) = request(
        &app,
        Method::GET,
        &format!("/guilds/{guild_id}/channels"),
        Some(&outsider_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Owner creates a channel.
    let (status, body) = request(
        &app,
        Method::POST,
        &format!("/guilds/{guild_id}/channels"),
        Some(&owner_token),
        Some(json!({ "name": "general" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["name"], "general");
    let channel_id = body["id"].as_str().unwrap().to_string();

    let (status, body) = request(
        &app,
        Method::GET,
        &format!("/guilds/{guild_id}/channels"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.as_array().unwrap().len(), 1);

    // Member joins the guild.
    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/guilds/{guild_id}/join"),
        Some(&member_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);

    // Joining twice is rejected.
    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/guilds/{guild_id}/join"),
        Some(&member_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);

    // Member can now see the guild and list its members.
    let (status, _) = request(
        &app,
        Method::GET,
        &format!("/guilds/{guild_id}"),
        Some(&member_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (status, body) = request(
        &app,
        Method::GET,
        &format!("/guilds/{guild_id}/members"),
        Some(&member_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let members = body.as_array().unwrap();
    assert_eq!(members.len(), 2);
    for member in members {
        assert!(
            member["username"].as_str().is_some_and(|u| !u.is_empty()),
            "member is missing a non-empty username: {member}"
        );
    }

    // A non-owner member cannot rename a channel.
    let (status, _) = request(
        &app,
        Method::PATCH,
        &format!("/guilds/{guild_id}/channels/{channel_id}"),
        Some(&member_token),
        Some(json!({ "name": "renamed-by-member" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // The owner can rename it.
    let (status, body) = request(
        &app,
        Method::PATCH,
        &format!("/guilds/{guild_id}/channels/{channel_id}"),
        Some(&owner_token),
        Some(json!({ "name": "renamed-by-owner" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], "renamed-by-owner");

    // The owner can rename the guild too.
    let (status, body) = request(
        &app,
        Method::PATCH,
        &format!("/guilds/{guild_id}"),
        Some(&owner_token),
        Some(json!({ "name": "Renamed Guild" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], "Renamed Guild");

    // Member leaves.
    let (status, _) = request(
        &app,
        Method::DELETE,
        &format!("/guilds/{guild_id}/leave"),
        Some(&member_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    // The owner cannot leave their own guild.
    let (status, _) = request(
        &app,
        Method::DELETE,
        &format!("/guilds/{guild_id}/leave"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // The owner deletes the channel, then the guild.
    let (status, _) = request(
        &app,
        Method::DELETE,
        &format!("/guilds/{guild_id}/channels/{channel_id}"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = request(
        &app,
        Method::DELETE,
        &format!("/guilds/{guild_id}"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    // Deleting the guild cascades away the owner's membership row too, so a
    // post-delete lookup fails the membership check (403) before it would
    // ever reach a "guild not found" (404) — the API never distinguishes
    // "deleted" from "never existed" for a non-member.
    let (status, _) = request(
        &app,
        Method::GET,
        &format!("/guilds/{guild_id}"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn create_guild_rejects_blank_name() {
    let app = test_app().await;
    let token = register(&app, "blank-name").await;

    let (status, _) = request(
        &app,
        Method::POST,
        "/guilds",
        Some(&token),
        Some(json!({ "name": "   " })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn join_unknown_guild_is_rejected() {
    let app = test_app().await;
    let token = register(&app, "joiner").await;

    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/guilds/{}/join", Uuid::new_v4()),
        Some(&token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn guild_endpoints_require_authentication() {
    let app = test_app().await;

    let (status, _) = request(&app, Method::GET, "/guilds", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
