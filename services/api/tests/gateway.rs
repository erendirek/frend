//! WS gateway integration tests — connect/auth/fan-out. Needs a real bound
//! TCP port since a WebSocket upgrade can't be driven through
//! `tower::ServiceExt::oneshot`, which never exposes the raw duplex stream.
//!
//! REST calls in these tests go through the *same* `Router` value that's
//! served over the socket (via `.clone()`), so they share the identical
//! `Arc<GatewayState>` — a POST through `oneshot` really does fan out to the
//! WS clients connected to the served router.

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

async fn build_shared_app() -> axum::Router {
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

/// Binds an ephemeral port, serves `router` on it in the background, and
/// returns the `ws://.../gateway` URL to connect to.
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

/// Creates a guild + channel as `owner_token`, returns `(guild_id, channel_id)`.
async fn create_guild_and_channel(app: &axum::Router, owner_token: &str) -> (String, String) {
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
    let channel_id = body["id"].as_str().unwrap().to_string();

    (guild_id, channel_id)
}

async fn join_guild(app: &axum::Router, guild_id: &str, token: &str) {
    let (status, _) = request(
        app,
        Method::POST,
        &format!("/guilds/{guild_id}/join"),
        Some(token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
}

async fn connect_and_identify(url: &str, token: &str) -> WsStream {
    let (mut ws, _) = tokio_tungstenite::connect_async(url)
        .await
        .expect("ws connect should succeed");
    ws.send(WsMessage::Text(
        json!({ "op": "IDENTIFY", "d": { "token": token } }).to_string(),
    ))
    .await
    .expect("sending IDENTIFY should succeed");

    let ready = recv_json(&mut ws).await;
    assert_eq!(ready["op"], "READY");
    ws
}

async fn send_op(ws: &mut WsStream, op: &str, data: Value) {
    ws.send(WsMessage::Text(json!({ "op": op, "d": data }).to_string()))
        .await
        .expect("sending op should succeed");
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

#[tokio::test]
async fn two_clients_exchange_messages_in_real_time() {
    let router = build_shared_app().await;
    let gateway_url = spawn_ws_server(router.clone()).await;

    let owner_token = register(&router, "gw-owner").await;
    let member_token = register(&router, "gw-member").await;
    let (guild_id, channel_id) = create_guild_and_channel(&router, &owner_token).await;
    join_guild(&router, &guild_id, &member_token).await;

    let mut ws_owner = connect_and_identify(&gateway_url, &owner_token).await;
    let mut ws_member = connect_and_identify(&gateway_url, &member_token).await;

    send_op(
        &mut ws_owner,
        "SUBSCRIBE",
        json!({ "channel_id": channel_id }),
    )
    .await;
    let presence = recv_json(&mut ws_owner).await;
    assert_eq!(presence["op"], "PRESENCE_UPDATE");

    send_op(
        &mut ws_member,
        "SUBSCRIBE",
        json!({ "channel_id": channel_id }),
    )
    .await;
    let presence = recv_json(&mut ws_member).await;
    assert_eq!(presence["op"], "PRESENCE_UPDATE");
    // The owner's connection also gets a fresh presence list now that the
    // member joined.
    let presence_after_member_joined = recv_json(&mut ws_owner).await;
    assert_eq!(presence_after_member_joined["op"], "PRESENCE_UPDATE");

    let (status, _) = request(
        &router,
        Method::POST,
        &format!("/channels/{channel_id}/messages"),
        Some(&owner_token),
        Some(json!({ "content": "hello real-time" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);

    let owner_event = recv_json(&mut ws_owner).await;
    assert_eq!(owner_event["op"], "MESSAGE_CREATE");
    assert_eq!(owner_event["d"]["message"]["content"], "hello real-time");

    let member_event = recv_json(&mut ws_member).await;
    assert_eq!(member_event["op"], "MESSAGE_CREATE");
    assert_eq!(member_event["d"]["message"]["content"], "hello real-time");
}

#[tokio::test]
async fn identify_with_a_bad_token_closes_the_connection() {
    let router = build_shared_app().await;
    let gateway_url = spawn_ws_server(router).await;

    let (mut ws, _) = tokio_tungstenite::connect_async(&gateway_url)
        .await
        .expect("ws connect should succeed");
    ws.send(WsMessage::Text(
        json!({ "op": "IDENTIFY", "d": { "token": "not-a-real-token" } }).to_string(),
    ))
    .await
    .expect("sending IDENTIFY should succeed");

    let mut saw_error = false;
    while let Some(msg) = ws.next().await {
        match msg {
            Ok(WsMessage::Text(text)) => {
                let value: Value =
                    serde_json::from_str(&text).expect("server events should be valid JSON");
                if value["op"] == "ERROR" {
                    saw_error = true;
                }
            }
            Ok(WsMessage::Close(_)) | Err(_) => break,
            _ => {}
        }
    }
    assert!(
        saw_error,
        "expected an ERROR event before the socket closed"
    );
}

#[tokio::test]
async fn subscribing_to_a_channel_you_are_not_a_member_of_is_rejected() {
    let router = build_shared_app().await;
    let gateway_url = spawn_ws_server(router.clone()).await;

    let owner_token = register(&router, "gw-owner2").await;
    let outsider_token = register(&router, "gw-outsider").await;
    let (_, channel_id) = create_guild_and_channel(&router, &owner_token).await;

    let mut ws = connect_and_identify(&gateway_url, &outsider_token).await;
    send_op(&mut ws, "SUBSCRIBE", json!({ "channel_id": channel_id })).await;

    let event = recv_json(&mut ws).await;
    assert_eq!(event["op"], "ERROR");
}

/// Sends and accepts a friend request between `token_a`/`user_id_a` and
/// `token_b`/`user_id_b` so the pair is allowed to DM each other.
async fn befriend(
    app: &axum::Router,
    token_a: &str,
    user_id_a: &str,
    token_b: &str,
    user_id_b: &str,
) {
    let (status, _) = request(
        app,
        Method::POST,
        "/friends/requests",
        Some(token_a),
        Some(json!({ "user_id": user_id_b })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = request(
        app,
        Method::POST,
        &format!("/friends/requests/{user_id_a}/accept"),
        Some(token_b),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
}

/// Starts a DM (as `token_a`, targeting `user_id_b`) via REST, returns the
/// DM channel id.
async fn start_dm(app: &axum::Router, token_a: &str, user_id_b: &str) -> String {
    let (status, body) = request(
        app,
        Method::POST,
        "/dms",
        Some(token_a),
        Some(json!({ "user_id": user_id_b })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{status:?}: {body:?}");
    body["id"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn dm_participant_can_subscribe_and_receive_messages() {
    let router = build_shared_app().await;
    let gateway_url = spawn_ws_server(router.clone()).await;

    let token_a = register(&router, "gw-dm-a").await;
    let token_b = register(&router, "gw-dm-b").await;
    let (_, id_a_body) = request(&router, Method::GET, "/me", Some(&token_a), None).await;
    let id_a = id_a_body["id"].as_str().unwrap().to_string();
    let (_, id_b_body) = request(&router, Method::GET, "/me", Some(&token_b), None).await;
    let id_b = id_b_body["id"].as_str().unwrap().to_string();
    befriend(&router, &token_a, &id_a, &token_b, &id_b).await;

    let channel_id = start_dm(&router, &token_a, &id_b).await;

    let mut ws_a = connect_and_identify(&gateway_url, &token_a).await;
    let mut ws_b = connect_and_identify(&gateway_url, &token_b).await;

    send_op(&mut ws_a, "SUBSCRIBE", json!({ "channel_id": channel_id })).await;
    let presence = recv_json(&mut ws_a).await;
    assert_eq!(presence["op"], "PRESENCE_UPDATE");

    send_op(&mut ws_b, "SUBSCRIBE", json!({ "channel_id": channel_id })).await;
    let presence = recv_json(&mut ws_b).await;
    assert_eq!(presence["op"], "PRESENCE_UPDATE");
    let presence_after_b_joined = recv_json(&mut ws_a).await;
    assert_eq!(presence_after_b_joined["op"], "PRESENCE_UPDATE");

    let (status, _) = request(
        &router,
        Method::POST,
        &format!("/channels/{channel_id}/messages"),
        Some(&token_a),
        Some(json!({ "content": "hey b" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);

    let event_a = recv_json(&mut ws_a).await;
    assert_eq!(event_a["op"], "MESSAGE_CREATE");
    let event_b = recv_json(&mut ws_b).await;
    assert_eq!(event_b["op"], "MESSAGE_CREATE");
    assert_eq!(event_b["d"]["message"]["content"], "hey b");
}

#[tokio::test]
async fn non_participant_cannot_subscribe_to_a_dm_channel() {
    let router = build_shared_app().await;
    let gateway_url = spawn_ws_server(router.clone()).await;

    let token_a = register(&router, "gw-dm-c").await;
    let token_b = register(&router, "gw-dm-d").await;
    let outsider_token = register(&router, "gw-dm-outsider").await;
    let (_, id_a_body) = request(&router, Method::GET, "/me", Some(&token_a), None).await;
    let id_a = id_a_body["id"].as_str().unwrap().to_string();
    let (_, id_b_body) = request(&router, Method::GET, "/me", Some(&token_b), None).await;
    let id_b = id_b_body["id"].as_str().unwrap().to_string();
    befriend(&router, &token_a, &id_a, &token_b, &id_b).await;

    let channel_id = start_dm(&router, &token_a, &id_b).await;

    let mut ws = connect_and_identify(&gateway_url, &outsider_token).await;
    send_op(&mut ws, "SUBSCRIBE", json!({ "channel_id": channel_id })).await;

    let event = recv_json(&mut ws).await;
    assert_eq!(event["op"], "ERROR");
}

#[tokio::test]
async fn friend_request_events_push_live_to_a_connected_recipient() {
    let router = build_shared_app().await;
    let gateway_url = spawn_ws_server(router.clone()).await;

    let token_a = register(&router, "gw-friend-a").await;
    let token_b = register(&router, "gw-friend-b").await;
    let (_, id_a_body) = request(&router, Method::GET, "/me", Some(&token_a), None).await;
    let id_a = id_a_body["id"].as_str().unwrap().to_string();
    let (_, id_b_body) = request(&router, Method::GET, "/me", Some(&token_b), None).await;
    let id_b = id_b_body["id"].as_str().unwrap().to_string();

    // B doesn't need to subscribe to any channel — the per-user registry
    // reaches them purely from being identified on the connection.
    let mut ws_b = connect_and_identify(&gateway_url, &token_b).await;

    let (status, _) = request(
        &router,
        Method::POST,
        "/friends/requests",
        Some(&token_a),
        Some(json!({ "user_id": id_b })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let event = recv_json(&mut ws_b).await;
    assert_eq!(event["op"], "FRIEND_REQUEST_CREATE");
    assert_eq!(event["d"]["request"]["user"]["id"], id_a);

    let mut ws_a = connect_and_identify(&gateway_url, &token_a).await;
    let (status, _) = request(
        &router,
        Method::POST,
        &format!("/friends/requests/{id_a}/accept"),
        Some(&token_b),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let event_a = recv_json(&mut ws_a).await;
    assert_eq!(event_a["op"], "FRIEND_REQUEST_ACCEPT");
    let event_b = recv_json(&mut ws_b).await;
    assert_eq!(event_b["op"], "FRIEND_REQUEST_ACCEPT");
}
