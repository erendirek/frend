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

async fn register(app: &axum::Router, label: &str) -> (String, String, String) {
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
    let token = body["access_token"].as_str().unwrap().to_string();
    let (status, me) = request(app, Method::GET, "/me", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    let user_id = me["id"].as_str().unwrap().to_string();
    (token, user_id, username)
}

async fn befriend(app: &axum::Router, token_a: &str, id_a: &str, token_b: &str, id_b: &str) {
    let (status, _) = request(
        app,
        Method::POST,
        "/friends/requests",
        Some(token_a),
        Some(json!({ "user_id": id_b })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = request(
        app,
        Method::POST,
        &format!("/friends/requests/{id_a}/accept"),
        Some(token_b),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn start_dm_creates_and_reuses_the_same_channel() {
    let app = test_app().await;
    let (token_a, id_a, _username_a) = register(&app, "dm-a").await;
    let (token_b, id_b, username_b) = register(&app, "dm-b").await;
    befriend(&app, &token_a, &id_a, &token_b, &id_b).await;

    let (status, first) = request(
        &app,
        Method::POST,
        "/dms",
        Some(&token_a),
        Some(json!({ "user_id": id_b })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(first["other_user"]["username"], username_b);
    let channel_id = first["id"].as_str().unwrap().to_string();

    let (status, second) = request(
        &app,
        Method::POST,
        "/dms",
        Some(&token_a),
        Some(json!({ "user_id": id_b })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(second["id"], channel_id);
}

#[tokio::test]
async fn starting_a_dm_with_yourself_is_rejected() {
    let app = test_app().await;
    let (token_a, id_a, _username_a) = register(&app, "dm-self").await;

    let (status, _) = request(
        &app,
        Method::POST,
        "/dms",
        Some(&token_a),
        Some(json!({ "user_id": id_a })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn starting_a_dm_with_a_non_friend_is_forbidden() {
    let app = test_app().await;
    let (token_a, _id_a, _) = register(&app, "dm-nonfriend-a").await;
    let (_token_b, id_b, _) = register(&app, "dm-nonfriend-b").await;

    let (status, _) = request(
        &app,
        Method::POST,
        "/dms",
        Some(&token_a),
        Some(json!({ "user_id": id_b })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn starting_a_dm_with_an_unknown_user_returns_not_found() {
    let app = test_app().await;
    let (token_a, _id_a, _username_a) = register(&app, "dm-unknown").await;

    let (status, _) = request(
        &app,
        Method::POST,
        "/dms",
        Some(&token_a),
        Some(json!({ "user_id": Uuid::new_v4() })),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn lists_dm_channels_scoped_to_the_current_user() {
    let app = test_app().await;
    let (token_a, id_a, _) = register(&app, "dm-list-a").await;
    let (token_b, id_b, _) = register(&app, "dm-list-b").await;
    let (token_c, id_c, _) = register(&app, "dm-list-c").await;
    befriend(&app, &token_a, &id_a, &token_b, &id_b).await;
    befriend(&app, &token_a, &id_a, &token_c, &id_c).await;

    request(
        &app,
        Method::POST,
        "/dms",
        Some(&token_a),
        Some(json!({ "user_id": id_b })),
    )
    .await;
    request(
        &app,
        Method::POST,
        "/dms",
        Some(&token_a),
        Some(json!({ "user_id": id_c })),
    )
    .await;

    let (status, body) = request(&app, Method::GET, "/dms", Some(&token_a), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.as_array().unwrap().len(), 2);

    let (status, body) = request(&app, Method::GET, "/dms", Some(&token_b), None).await;
    assert_eq!(status, StatusCode::OK);
    let dms_for_b = body.as_array().unwrap();
    assert_eq!(dms_for_b.len(), 1);
    assert_eq!(dms_for_b[0]["other_user"]["id"], id_a);
}

#[tokio::test]
async fn dm_messages_are_readable_by_participants_only() {
    let app = test_app().await;
    let (token_a, id_a, username_a) = register(&app, "dm-msg-a").await;
    let (token_b, id_b, _) = register(&app, "dm-msg-b").await;
    let (token_c, _id_c, _) = register(&app, "dm-msg-c").await;
    befriend(&app, &token_a, &id_a, &token_b, &id_b).await;

    let (status, dm) = request(
        &app,
        Method::POST,
        "/dms",
        Some(&token_a),
        Some(json!({ "user_id": id_b })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let channel_id = dm["id"].as_str().unwrap().to_string();

    let (status, message) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/messages"),
        Some(&token_a),
        Some(json!({ "content": "hey there" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(message["username"], username_a);

    // The other participant can read it.
    let (status, body) = request(
        &app,
        Method::GET,
        &format!("/channels/{channel_id}/messages"),
        Some(&token_b),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.as_array().unwrap().len(), 1);

    // An uninvolved user cannot.
    let (status, _) = request(
        &app,
        Method::GET,
        &format!("/channels/{channel_id}/messages"),
        Some(&token_c),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/messages"),
        Some(&token_c),
        Some(json!({ "content": "sneaky" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}
