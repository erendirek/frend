use frend_media::{app, config::Config, spawn_sfu};

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt::init();

    str0m::crypto::from_feature_flags().install_process_default();

    let config = Config::from_env();

    let udp_socket = tokio::net::UdpSocket::bind((config.host, config.port))
        .await
        .unwrap_or_else(|e| panic!("failed to bind UDP {}:{}: {e}", config.host, config.port));
    tracing::info!(
        "frend-media UDP listening on {}:{} (announced as {})",
        config.host,
        config.port,
        config.public_ip
    );

    let sfu = spawn_sfu(config.clone(), udp_socket);

    let listener = tokio::net::TcpListener::bind((config.host, config.port))
        .await
        .unwrap_or_else(|e| panic!("failed to bind TCP {}:{}: {e}", config.host, config.port));

    tracing::info!(
        "frend-media signaling listening on {}:{}",
        config.host,
        config.port
    );
    axum::serve(listener, app(config, sfu)).await.unwrap();
}
