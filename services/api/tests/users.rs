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

async fn register(app: &axum::Router, username: &str) -> String {
    let suffix = unique_suffix();
    let (status, body) = request(
        app,
        Method::POST,
        "/auth/register",
        None,
        Some(json!({
            "username": username,
            "email": format!("{username}-{suffix}@example.com"),
            "password": "hunter22properpassword",
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    body["access_token"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn searches_users_by_username_prefix_excluding_self() {
    let app = test_app().await;
    let suffix = unique_suffix();
    let prefix = format!("searchme-{suffix}");

    let searcher_token = register(&app, &format!("{prefix}-searcher")).await;
    register(&app, &format!("{prefix}-match")).await;
    register(&app, &format!("unrelated-{suffix}")).await;

    let (status, body) = request(
        &app,
        Method::GET,
        &format!("/users/search?q={prefix}"),
        Some(&searcher_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let results = body.as_array().unwrap();
    assert_eq!(results.len(), 1);
    assert_eq!(results[0]["username"], format!("{prefix}-match"));
}

#[tokio::test]
async fn blank_query_returns_no_results() {
    let app = test_app().await;
    let token = register(&app, &format!("blank-query-{}", unique_suffix())).await;

    let (status, body) = request(&app, Method::GET, "/users/search?q=", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn search_requires_authentication() {
    let app = test_app().await;

    let (status, _) = request(&app, Method::GET, "/users/search?q=a", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
