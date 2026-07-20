//! Integration test against a real Postgres (see `services.postgres` in CI / `just up` locally).

#[tokio::test]
async fn connects_and_runs_migrations() {
    let database_url = std::env::var("DATABASE_URL")
        .expect("DATABASE_URL must be set (see .env.example / just up)");

    let pool = frend_db::connect(&database_url)
        .await
        .expect("failed to connect to Postgres");

    frend_db::MIGRATOR
        .run(&pool)
        .await
        .expect("failed to run migrations");
}
