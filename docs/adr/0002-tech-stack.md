# 2. Technology stack

Date: 2026-07-17

## Status

Accepted.

## Context

A Discord-like real-time application; initially a web client, later a Tauri desktop app and
voice/video streaming. A choice was made for each layer during the interview.

## Decision

- **Backend:** Rust + **Axum** (async, tokio). Performance + type safety + the option to
  later write the SFU in the same language.
- **Database:** **PostgreSQL**. Relational model (guild/channel/member/message) + JSONB,
  full-text search, LISTEN/NOTIFY.
- **DB access:** **sqlx**. Compile-time checked SQL, async, built-in migrations; control
  over ORM magic.
- **Auth:** **JWT** access + refresh. Refresh tokens stored in the DB and revocable;
  portable across web and future Tauri/services.
- **Realtime:** **WebSocket + JSON** gateway. A single bidirectional connection; JSON first
  for readability, hot paths can move to binary later.
- **API contract:** **REST + OpenAPI** (utoipa). Backend is the single source of truth; the
  TS client is generated automatically, keeping types in sync.
- **Web client:** **React + TypeScript + Vite**. Largest ecosystem, ready-made libraries for
  a rich real-time UI; works smoothly with Tauri.
- **Voice/Video (future):** custom **Rust SFU** (str0m/webrtc-rs). Low-level control,
  full-Rust theme.
- **Tooling:** Cargo workspace + pnpm workspace + **just**; **Docker Compose** (Postgres);
  **GitHub Actions** CI.

## Consequences

- A consistent, mostly Rust-centric stack; frontend is TS.
- A custom SFU with str0m is the highest-effort piece; deferred to later phases.
- OpenAPI codegen adds a build step but prevents type drift.
