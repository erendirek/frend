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

async fn send_request(app: &axum::Router, token: &str, target_id: &str) -> (StatusCode, Value) {
    request(
        app,
        Method::POST,
        "/friends/requests",
        Some(token),
        Some(json!({ "user_id": target_id })),
    )
    .await
}

async fn accept(app: &axum::Router, token: &str, other_id: &str) -> (StatusCode, Value) {
    request(
        app,
        Method::POST,
        &format!("/friends/requests/{other_id}/accept"),
        Some(token),
        None,
    )
    .await
}

#[tokio::test]
async fn sends_a_friend_request_and_it_appears_as_incoming_for_the_target() {
    let app = test_app().await;
    let (token_a, id_a, username_a) = register(&app, "friend-send-a").await;
    let (token_b, id_b, _) = register(&app, "friend-send-b").await;

    let (status, sent) = send_request(&app, &token_a, &id_b).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(sent["status"], "pending");
    assert_eq!(sent["requested_by_me"], true);
    assert_eq!(sent["user"]["id"], id_b);

    let (status, pending) =
        request(&app, Method::GET, "/friends/requests", Some(&token_b), None).await;
    assert_eq!(status, StatusCode::OK);
    let pending = pending.as_array().unwrap();
    assert_eq!(pending.len(), 1);
    assert_eq!(pending[0]["user"]["username"], username_a);
    assert_eq!(pending[0]["requested_by_me"], false);
    let _ = id_a;
}

#[tokio::test]
async fn mutual_requests_auto_accept() {
    let app = test_app().await;
    let (token_a, id_a, _) = register(&app, "friend-mutual-a").await;
    let (token_b, id_b, _) = register(&app, "friend-mutual-b").await;

    let (status, _) = send_request(&app, &token_a, &id_b).await;
    assert_eq!(status, StatusCode::OK);

    let (status, second) = send_request(&app, &token_b, &id_a).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(second["status"], "accepted");
}

#[tokio::test]
async fn duplicate_request_in_same_direction_is_rejected() {
    let app = test_app().await;
    let (token_a, _id_a, _) = register(&app, "friend-dup-a").await;
    let (_token_b, id_b, _) = register(&app, "friend-dup-b").await;

    let (status, _) = send_request(&app, &token_a, &id_b).await;
    assert_eq!(status, StatusCode::OK);

    let (status, _) = send_request(&app, &token_a, &id_b).await;
    assert_eq!(status, StatusCode::CONFLICT);
}

#[tokio::test]
async fn accepts_a_pending_request_and_both_users_see_it_in_their_friends_list() {
    let app = test_app().await;
    let (token_a, id_a, _) = register(&app, "friend-accept-a").await;
    let (token_b, id_b, _) = register(&app, "friend-accept-b").await;

    send_request(&app, &token_a, &id_b).await;
    let (status, accepted) = accept(&app, &token_b, &id_a).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(accepted["status"], "accepted");

    let (status, friends_a) = request(&app, Method::GET, "/friends", Some(&token_a), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(friends_a.as_array().unwrap().len(), 1);

    let (status, friends_b) = request(&app, Method::GET, "/friends", Some(&token_b), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(friends_b.as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn only_the_recipient_can_accept_not_the_requester() {
    let app = test_app().await;
    let (token_a, _id_a, _) = register(&app, "friend-onlyrecipient-a").await;
    let (_token_b, id_b, _) = register(&app, "friend-onlyrecipient-b").await;

    send_request(&app, &token_a, &id_b).await;
    let (status, _) = accept(&app, &token_a, &id_b).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn declines_a_pending_request_and_a_new_request_can_be_sent_afterward() {
    let app = test_app().await;
    let (token_a, id_a, _) = register(&app, "friend-decline-a").await;
    let (token_b, id_b, _) = register(&app, "friend-decline-b").await;

    send_request(&app, &token_a, &id_b).await;
    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/friends/requests/{id_a}/decline"),
        Some(&token_b),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = send_request(&app, &token_a, &id_b).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn unfriending_removes_from_both_friends_lists_and_allows_re_request() {
    let app = test_app().await;
    let (token_a, id_a, _) = register(&app, "friend-unfriend-a").await;
    let (token_b, id_b, _) = register(&app, "friend-unfriend-b").await;

    send_request(&app, &token_a, &id_b).await;
    accept(&app, &token_b, &id_a).await;

    let (status, _) = request(
        &app,
        Method::DELETE,
        &format!("/friends/{id_b}"),
        Some(&token_a),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, friends_a) = request(&app, Method::GET, "/friends", Some(&token_a), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(friends_a.as_array().unwrap().len(), 0);

    let (status, _) = send_request(&app, &token_a, &id_b).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn blocking_prevents_the_blocked_user_from_sending_a_new_request() {
    let app = test_app().await;
    let (token_a, id_a, _) = register(&app, "friend-block-a").await;
    let (token_b, id_b, _) = register(&app, "friend-block-b").await;

    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/friends/{id_a}/block"),
        Some(&token_b),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (status, _) = send_request(&app, &token_a, &id_b).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn friend_endpoints_require_authentication() {
    let app = test_app().await;

    let (status, _) = request(&app, Method::GET, "/friends", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, _) = request(&app, Method::GET, "/friends/requests", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, _) = request(
        &app,
        Method::POST,
        "/friends/requests",
        None,
        Some(json!({ "user_id": Uuid::new_v4() })),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
