//! Integration tests against a real Postgres (see `services.postgres` in CI / `just up` locally).

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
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

/// Parses the body as JSON, falling back to a plain string — the `AuthUser`
/// extractor's rejection is `(StatusCode, &'static str)`, which axum renders
/// as plain text rather than a JSON error body.
async fn body_json(response: axum::response::Response) -> Value {
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes)
            .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(&bytes).into_owned()))
    }
}

async fn post_json(app: &axum::Router, uri: &str, payload: Value) -> (StatusCode, Value) {
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(uri)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(payload.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    (status, body_json(response).await)
}

async fn get_with_token(app: &axum::Router, uri: &str, token: Option<&str>) -> (StatusCode, Value) {
    let mut builder = Request::builder().method("GET").uri(uri);
    if let Some(token) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    let response = app
        .clone()
        .oneshot(builder.body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    (status, body_json(response).await)
}

fn unique_suffix() -> String {
    Uuid::new_v4().simple().to_string()
}

#[tokio::test]
async fn register_login_me_refresh_logout_flow() {
    let app = test_app().await;
    let suffix = unique_suffix();
    let email = format!("flow-{suffix}@example.com");
    let username = format!("flow-{suffix}");
    let password = "hunter22properpassword";

    let (status, body) = post_json(
        &app,
        "/auth/register",
        json!({ "username": username, "email": email, "password": password }),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let access_token = body["access_token"].as_str().unwrap().to_string();
    let register_refresh_token = body["refresh_token"].as_str().unwrap().to_string();

    // Duplicate registration (same email) is rejected.
    let (status, _) = post_json(
        &app,
        "/auth/register",
        json!({ "username": format!("other-{suffix}"), "email": email, "password": password }),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);

    // /me works with a valid access token.
    let (status, body) = get_with_token(&app, "/me", Some(&access_token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["email"], email);

    // /me rejects a missing token.
    let (status, _) = get_with_token(&app, "/me", None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    // Login with the wrong password is rejected.
    let (status, _) = post_json(
        &app,
        "/auth/login",
        json!({ "email": email, "password": "wrong-password" }),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    // Login with the right password succeeds and issues a fresh token pair.
    let (status, body) = post_json(
        &app,
        "/auth/login",
        json!({ "email": email, "password": password }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let login_refresh_token = body["refresh_token"].as_str().unwrap().to_string();

    // Refreshing rotates the token: the response carries a new refresh token.
    let (status, body) = post_json(
        &app,
        "/auth/refresh",
        json!({ "refresh_token": register_refresh_token }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let rotated_refresh_token = body["refresh_token"].as_str().unwrap().to_string();
    assert_ne!(rotated_refresh_token, register_refresh_token);

    // Reusing the now-revoked (rotated-away) refresh token is rejected.
    let (status, _) = post_json(
        &app,
        "/auth/refresh",
        json!({ "refresh_token": register_refresh_token }),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    // That reuse must also have revoked the still-active descendant it rotated into.
    let (status, _) = post_json(
        &app,
        "/auth/refresh",
        json!({ "refresh_token": rotated_refresh_token }),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    // Logout revokes the (still separately valid) login-issued refresh token.
    let (status, _) = post_json(
        &app,
        "/auth/logout",
        json!({ "refresh_token": login_refresh_token }),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = post_json(
        &app,
        "/auth/refresh",
        json!({ "refresh_token": login_refresh_token }),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn register_rejects_weak_password() {
    let app = test_app().await;
    let suffix = unique_suffix();

    let (status, _) = post_json(
        &app,
        "/auth/register",
        json!({ "username": format!("weak-{suffix}"), "email": format!("weak-{suffix}@example.com"), "password": "short" }),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn login_rejects_unknown_email() {
    let app = test_app().await;
    let suffix = unique_suffix();

    let (status, _) = post_json(
        &app,
        "/auth/login",
        json!({ "email": format!("nobody-{suffix}@example.com"), "password": "whatever-password" }),
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn refresh_rejects_unknown_token() {
    let app = test_app().await;

    let (status, _) = post_json(
        &app,
        "/auth/refresh",
        json!({ "refresh_token": format!("not-a-real-token-{}", unique_suffix()) }),
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
