use frend_api::app;

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt::init();

    let host = std::env::var("API_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = std::env::var("API_PORT").unwrap_or_else(|_| "8080".to_string());
    let addr = format!("{host}:{port}");

    let database_url = std::env::var("DATABASE_URL").expect("DATABASE_URL must be set");
    let pool = frend_db::connect(&database_url)
        .await
        .unwrap_or_else(|e| panic!("failed to connect to Postgres: {e}"));

    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .unwrap_or_else(|e| panic!("failed to bind {addr}: {e}"));

    tracing::info!("frend-api listening on {addr}");
    axum::serve(listener, app(pool)).await.unwrap();
}
