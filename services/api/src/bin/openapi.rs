//! `just openapi` — exports the utoipa-generated schema to `contracts/openapi.json`.

use utoipa::OpenApi;

fn main() {
    let doc = frend_api::openapi::ApiDoc::openapi();
    let json = serde_json::to_string_pretty(&doc).expect("failed to serialize OpenAPI schema");
    std::fs::write("contracts/openapi.json", json + "\n")
        .expect("failed to write contracts/openapi.json — run from the repo root");
    println!("wrote contracts/openapi.json");
}
