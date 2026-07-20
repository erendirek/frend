# CLAUDE.md — frend project guide

Operating guide for everyone (and Claude Code) working in this repo. Read it before
writing code. Rationale for decisions lives in `docs/adr/`.

## Project

`frend` — a Discord-like real-time chat application. It starts with servers (guilds),
channels, and real-time text messaging; later phases add DMs, presence, voice/video
channels, and a desktop (Tauri) client.

Roadmap: [`docs/ROADMAP.md`](docs/ROADMAP.md). **MVP = Phases 0–4.**

## Stack

| Layer | Technology |
|---|---|
| Backend API | Rust + **Axum**, async (**tokio**) |
| Database | **PostgreSQL** |
| DB access | **sqlx** (compile-time checked SQL + migrations) |
| Auth | **JWT** access + refresh (refresh stored in DB, revocable) |
| Realtime | **WebSocket + JSON** gateway |
| API contract | **REST + OpenAPI** (utoipa) → TS client codegen |
| Web client | **React + TypeScript + Vite** |
| Web state | **TanStack Query** (server state) + **Zustand** (client/UI state) |
| Voice/Video (future) | Custom **Rust SFU** (str0m/webrtc-rs) — `services/media` |
| Desktop (future) | **Tauri** (wraps the web client) — `clients/desktop` |
| Monorepo | Cargo workspace + pnpm workspace + **just** |
| Local env | **Docker Compose** (Postgres) |
| CI | **GitHub Actions** |

## Repo Map

```
clients/          # user-facing clients (consumers of the backend)
  web/            # React+TS+Vite web client → @frend/web
  desktop/        # (Phase 8) Tauri desktop — wraps the web client
services/         # running server services
  api/            # Axum REST + WS gateway → crate frend-api  (main backend)
  media/          # (Phase 6) Rust SFU, voice/video → crate frend-media
crates/           # shared Rust libraries
  domain/         # frend-domain: entities/DTOs/errors/ports — pure business rules, no I/O
  db/             # frend-db: sqlx adapters + migrations
packages/         # shared TS packages
  api-client/     # @frend/api-client: types + client generated from OpenAPI
contracts/        # OpenAPI schema (openapi.json) — single source of truth
docs/             # ROADMAP.md, adr/ (architecture decision records)
docker/           # Dockerfiles / init scripts
.github/workflows # CI
```

The `clients` vs `services` split is intentional: the web and (future) Tauri apps are both
**clients** of the same backend; we avoid a vague name like "frontend". Voice/video is a
separate **service**, not an "agent".

## Architecture

Lightweight **hexagonal**:
- `crates/domain` — entities, DTOs, errors, and **port** (trait) definitions. Pure; knows nothing about DB/HTTP.
- `crates/db` — **sqlx adapter** implementations of the ports + migrations.
- `services/api` — wires everything together: axum handlers, WS gateway, JWT auth, utoipa/OpenAPI.

This separation isolates domain logic from I/O and makes unit testing easy (TDD).

### Web client state architecture

Two kinds of state are kept strictly separate:

- **Server/async state → TanStack Query.** REST data (guild/channel/message history),
  cache, infinite pagination, loading/error. Fed by `@frend/api-client` (OpenAPI codegen).
- **Client/UI state → Zustand.** Selected guild/channel, open modals, message drafts,
  auth session — **pure UI** state. Normalized store + selectors.
- **Realtime → written into the Query cache.** WebSocket events (`MESSAGE_CREATE`, presence)
  update the TanStack Query cache via `queryClient.setQueryData`. REST and realtime share a
  **single source of truth**; Zustand never holds server data.

Rule: never copy server data into Zustand. Everything server-derived lives in the Query cache.

## Naming Conventions

- Rust crates: `frend-*` (e.g. `frend-api`, `frend-domain`, `frend-db`).
- TS packages: `@frend/*` (e.g. `@frend/web`, `@frend/api-client`).
- Docker image/service, DB name: `frend` / `frend-*`.
- Keep folder names semantic and explicit; avoid generic/vague names (frontend, agent, utils).

## Git Workflow (required)

- `main` is **protected**: no direct pushes. Every change comes via a PR and cannot be merged without **green CI**.
- Every feature/fix lives on its **own branch**:
  - `feat/<scope>-<summary>`  e.g. `feat/auth-jwt-refresh`
  - `fix/<scope>-<summary>`, `chore/...`, `docs/...`, `test/...`
- **Conventional Commits**: `feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`.
- Small, focused commits; each PR completes one unit of work and ships with its tests.

## TDD (required)

We work test-driven throughout: **red → green → refactor**.
- Write the failing test first, then make it pass, then refactor.
- Every feature ships with its tests; no PR merges without tests.
- Test pyramid:
  - Rust **unit** tests: `#[cfg(test)]` inside crates.
  - Rust **integration** tests: under `tests/`, against a real Postgres (sqlx).
  - Web **unit**: Vitest. **E2E**: Playwright (critical flows).

## Commands (`just`)

```
just              # list recipes
just up / down    # Docker Compose dependencies (Postgres)
just dev          # develop backend + web together
just test         # all tests (rust + web)
just check        # fmt + lint + test (what CI runs; run before committing)
just migrate      # apply DB migrations
just openapi      # generate the OpenAPI schema from the backend
just gen-client   # generate the TS client from OpenAPI (@frend/api-client)
```

## Local Setup

1. `cp .env.example .env` and review the values.
2. `just up` — start Postgres.
3. (From Phase 0 onward) `just migrate`, then `just dev`.

## Notes

- `Cargo.toml` workspace members are uncommented as each crate is created (an empty member breaks the workspace).
- OpenAPI is the **single source of truth**: types are generated from the backend, never hand-write TS types.
- For decision rationale see `docs/adr/`. A new significant decision = a new ADR.
