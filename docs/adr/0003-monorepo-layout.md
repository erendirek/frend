# 3. Monorepo layout and naming

Date: 2026-07-17

## Status

Accepted.

## Context

The whole project (backend, web, later desktop and media service, shared libraries) lives in
a single repo. Naming was required to be semantic and future-proof: a vague name like
"frontend" is problematic because the Tauri desktop app is also a frontend; and "agent" isn't
clear enough for the voice/video service.

## Decision

The top-level layout is based on a **client vs service** split:

```
clients/    web/ (React), desktop/ (Tauri, future)   — clients of the backend
services/   api/ (Axum), media/ (Rust SFU, future)   — server services
crates/     domain/, db/                              — shared Rust libraries
packages/   api-client/                               — shared TS packages
contracts/  openapi.json                              — API contract
docs/       ROADMAP.md, adr/
```

Naming:
- Rust crates `frend-*`, TS packages `@frend/*`.
- Folder names are semantic; no generic/vague names (frontend, agent, utils).

Architecture: lightweight **hexagonal** — `domain` ports/models, `db` sqlx adapter, `api` wiring.

Tooling: Cargo workspace (Rust) + pnpm workspace (TS) + a `just` task runner. Cargo workspace
members are added as the respective crate is created (an empty member breaks the workspace).

## Consequences

- Web and desktop are clearly positioned as clients of the same backend.
- Voice/video lives as a "service" in `services/media`, with a clear name.
- Two package managers (Cargo + pnpm) are coordinated through a single interface via `just`.
