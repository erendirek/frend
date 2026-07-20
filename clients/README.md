# clients/

User-facing clients. Each client consumes `services/api`.

- `web/` — React + TS + Vite web client (`@frend/web`). **Starts in Phase 0.**
- `desktop/` — Tauri desktop client; wraps the web client. **Added in Phase 8.**

Note: "clients" instead of "frontend" — because the web and desktop apps are both clients of
the same backend (see `docs/adr/0003-monorepo-layout.md`).
