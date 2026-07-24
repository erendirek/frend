# frend — task runner (https://github.com/casey/just)
# Run `just` or `just --list` to see available recipes.
#
# NOTE: openapi/gen-client/e2e are still skeletons — they land in Phase 1/4.

set dotenv-load := true

# Default: list recipes
default:
    @just --list

# --- Local environment (Docker Compose) ---

# Bring up Postgres (and future dependencies)
up:
    docker compose up -d

# Stop dependencies
down:
    docker compose down

# Tail dependency logs
logs:
    docker compose logs -f

# --- Development ---

# Develop backend + media + web together
dev: up
    #!/usr/bin/env bash
    set -euo pipefail
    trap 'kill 0' EXIT
    cargo run -p frend-api &
    cargo run -p frend-media &
    pnpm --filter @frend/web dev &
    wait

# Run the backend
api:
    cargo run -p frend-api

# Run the voice SFU (services/media) — same host as api for local dev; see
# docker/README.md for standalone/remote deployment.
media:
    cargo run -p frend-media

# Run the web client
web:
    pnpm --filter @frend/web dev

# --- Tests (TDD required) ---

# All tests
test: test-rust test-web

test-rust:
    cargo test --workspace

test-web:
    pnpm -r test

# E2E (Playwright) — critical flows
e2e:
    pnpm --filter @frend/web e2e

# --- Quality ---

fmt:
    cargo fmt --all
    pnpm -r format

lint:
    cargo clippy --workspace --all-targets -- -D warnings
    pnpm -r lint

# All checks CI runs (run locally before committing)
check: fmt lint test

# --- Database ---

# Apply migrations (requires sqlx-cli: `cargo install sqlx-cli`)
migrate:
    sqlx migrate run --source crates/db/migrations

# Create a new migration: just migrate-new create_users
migrate-new name:
    sqlx migrate add --source crates/db/migrations {{name}}

# --- Contract / codegen ---

# Generate the backend OpenAPI schema → contracts/openapi.json
openapi:
    cargo run -p frend-api --bin openapi

# Generate the TS client from contracts/openapi.json → packages/api-client
gen-client:
    pnpm --filter @frend/api-client run generate
