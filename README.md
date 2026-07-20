# frend

A Discord-like real-time chat application. It starts with servers (guilds), channels, and
real-time text messaging; later phases add DMs, presence, voice/video channels, and a
desktop (Tauri) client.

## Stack

- **Backend:** Rust + Axum, PostgreSQL, sqlx, JWT auth, WebSocket gateway
- **Web client:** React + TypeScript + Vite (TanStack Query + Zustand for state)
- **Contract:** REST + OpenAPI → TypeScript client codegen
- **Voice/Video (future):** custom Rust SFU (str0m)
- **Desktop (future):** Tauri
- **Monorepo:** Cargo workspace + pnpm workspace + `just`

## Repository Layout

```
clients/    web/ (React), desktop/ (Tauri, future)   — backend clients
services/   api/ (Axum), media/ (Rust SFU, future)   — server services
crates/     domain/, db/                              — shared Rust libraries
packages/   api-client/                               — shared TS packages
contracts/  openapi.json                              — API contract
docs/       ROADMAP.md, adr/                           — plan & decisions
```

Detailed guide: [`CLAUDE.md`](CLAUDE.md) · Roadmap: [`docs/ROADMAP.md`](docs/ROADMAP.md)

## Getting Started

Requirements: Rust (stable), Node ≥ 20 + pnpm, Docker, [`just`](https://github.com/casey/just).

```bash
cp .env.example .env      # environment variables
just up                   # start Postgres (Docker Compose)
# From Phase 0 onward:
# just migrate            # DB schema
# just dev                # backend + web
```

## Development

- Every feature/fix on its own branch (`feat/...`, `fix/...`), merged to `main` via PR; no merge without green CI.
- Test-driven (TDD): red → green → refactor. No PR without tests.
- `just check` — fmt + lint + test before committing.

Contribution guidelines: [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Status

🚧 Before Phase 0 (Foundation/Scaffold) — planning layer is ready, MVP starting.
