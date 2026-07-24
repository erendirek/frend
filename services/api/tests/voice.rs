//! Voice join + internal presence webhook integration tests.

use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use frend_api::app;
use futures_util::{SinkExt, StreamExt};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tokio::net::TcpListener;
use tokio_tungstenite::tungstenite::Message as WsMessage;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream};
use tower::ServiceExt;
use uuid::Uuid;

type WsStream = WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>;

fn internal_secret() -> String {
    std::env::var("MEDIA_INTERNAL_SECRET").unwrap_or_else(|_| "dev-only-change-me".to_string())
}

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

async fn spawn_ws_server(router: axum::Router) -> String {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("failed to bind an ephemeral port");
    let addr = listener
        .local_addr()
        .expect("listener should have a local addr");
    tokio::spawn(async move {
        axum::serve(listener, router).await.unwrap();
    });
    format!("ws://{addr}/gateway")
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
    request_with_header(app, method, uri, token, payload, None).await
}

async fn request_with_header(
    app: &axum::Router,
    method: Method,
    uri: &str,
    token: Option<&str>,
    payload: Option<Value>,
    extra_header: Option<(&str, &str)>,
) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(token) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    if let Some((name, value)) = extra_header {
        builder = builder.header(name, value);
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

async fn me_id(app: &axum::Router, token: &str) -> String {
    let (status, body) = request(app, Method::GET, "/me", Some(token), None).await;
    assert_eq!(status, StatusCode::OK);
    body["id"].as_str().unwrap().to_string()
}

/// Creates a guild (as `owner_token`) with one channel of the given `kind`,
/// returns `(guild_id, channel_id)`.
async fn create_guild_and_channel(
    app: &axum::Router,
    owner_token: &str,
    kind: &str,
) -> (String, String) {
    let (status, body) = request(
        app,
        Method::POST,
        "/guilds",
        Some(owner_token),
        Some(json!({ "name": "Voice Guild" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let guild_id = body["id"].as_str().unwrap().to_string();

    let (status, body) = request(
        app,
        Method::POST,
        &format!("/guilds/{guild_id}/channels"),
        Some(owner_token),
        Some(json!({ "name": "voice-room", "kind": kind })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let channel_id = body["id"].as_str().unwrap().to_string();

    (guild_id, channel_id)
}

#[tokio::test]
async fn join_voice_returns_a_token_scoped_to_the_channel() {
    let app = test_app().await;
    let owner_token = register(&app, "voice-join-owner").await;
    let owner_id = me_id(&app, &owner_token).await;
    let (_, channel_id) = create_guild_and_channel(&app, &owner_token, "voice").await;

    let (status, body) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/voice/join"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let jwt_secret =
        std::env::var("JWT_SECRET").unwrap_or_else(|_| "dev-only-change-me".to_string());
    let voice_token = body["voice_token"].as_str().unwrap();
    let claims = frend_auth::verify_voice_token(voice_token, &jwt_secret)
        .expect("voice token should verify with the configured JWT secret");
    assert_eq!(claims.user_id.to_string(), owner_id);
    assert_eq!(claims.channel_id.to_string(), channel_id);
    assert!(body["media_url"].as_str().is_some_and(|u| !u.is_empty()));
    assert!(body["ice_servers"]
        .as_array()
        .is_some_and(|v| !v.is_empty()));
}

#[tokio::test]
async fn join_voice_rejects_a_text_channel() {
    let app = test_app().await;
    let owner_token = register(&app, "voice-join-text").await;
    let (_, channel_id) = create_guild_and_channel(&app, &owner_token, "guild").await;

    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/voice/join"),
        Some(&owner_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn join_voice_rejects_non_members() {
    let app = test_app().await;
    let owner_token = register(&app, "voice-join-owner2").await;
    let outsider_token = register(&app, "voice-join-outsider").await;
    let (_, channel_id) = create_guild_and_channel(&app, &owner_token, "voice").await;

    let (status, _) = request(
        &app,
        Method::POST,
        &format!("/channels/{channel_id}/voice/join"),
        Some(&outsider_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn internal_voice_state_rejects_a_missing_or_wrong_secret() {
    let app = test_app().await;
    let owner_token = register(&app, "voice-internal-owner").await;
    let owner_id = me_id(&app, &owner_token).await;
    let (_, channel_id) = create_guild_and_channel(&app, &owner_token, "voice").await;

    let payload = json!({ "event": "joined", "user_id": owner_id, "channel_id": channel_id });

    let (status, _) = request(
        &app,
        Method::POST,
        "/internal/voice/state",
        None,
        Some(payload.clone()),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, _) = request_with_header(
        &app,
        Method::POST,
        "/internal/voice/state",
        None,
        Some(payload),
        Some(("X-Internal-Secret", "wrong-secret")),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn internal_voice_state_broadcasts_over_the_gateway() {
    let router = test_app().await;
    let gateway_url = spawn_ws_server(router.clone()).await;

    let owner_token = register(&router, "voice-broadcast-owner").await;
    let owner_id = me_id(&router, &owner_token).await;
    let (_, channel_id) = create_guild_and_channel(&router, &owner_token, "voice").await;

    let (mut ws, _) = tokio_tungstenite::connect_async(&gateway_url)
        .await
        .expect("ws connect should succeed");
    ws.send(WsMessage::Text(
        json!({ "op": "IDENTIFY", "d": { "token": owner_token } }).to_string(),
    ))
    .await
    .unwrap();
    assert_eq!(recv_json(&mut ws).await["op"], "READY");

    ws.send(WsMessage::Text(
        json!({ "op": "SUBSCRIBE", "d": { "channel_id": channel_id } }).to_string(),
    ))
    .await
    .unwrap();
    assert_eq!(recv_json(&mut ws).await["op"], "PRESENCE_UPDATE");

    let (status, _) = request_with_header(
        &router,
        Method::POST,
        "/internal/voice/state",
        None,
        Some(json!({ "event": "joined", "user_id": owner_id, "channel_id": channel_id })),
        Some(("X-Internal-Secret", &internal_secret())),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let event = recv_json(&mut ws).await;
    assert_eq!(event["op"], "VOICE_STATE_UPDATE");
    assert_eq!(event["d"]["channel_id"], channel_id);
    assert_eq!(event["d"]["user_ids"].as_array().unwrap().len(), 1);

    let (status, _) = request_with_header(
        &router,
        Method::POST,
        "/internal/voice/state",
        None,
        Some(json!({ "event": "left", "user_id": owner_id, "channel_id": channel_id })),
        Some(("X-Internal-Secret", &internal_secret())),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let event = recv_json(&mut ws).await;
    assert_eq!(event["op"], "VOICE_STATE_UPDATE");
    assert_eq!(event["d"]["user_ids"].as_array().unwrap().len(), 0);
}

async fn recv_json(ws: &mut WsStream) -> Value {
    let msg = ws
        .next()
        .await
        .expect("expected a message before the stream ended")
        .expect("ws read should succeed");
    let WsMessage::Text(text) = msg else {
        panic!("expected a text frame, got {msg:?}");
    };
    serde_json::from_str(&text).expect("server events should be valid JSON")
}
