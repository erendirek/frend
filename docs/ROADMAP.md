# frend — Roadmap

Vision: a Discord-like real-time chat application. It starts with a text core and grows
toward voice/video and desktop. Every phase ships with **tests** and via **PR + green CI**.

**MVP = Phases 0–4.** Phases proceed in order; each phase ends with a working, tested slice.

---

## Phase 0 — Foundation / Scaffold

**Goal:** An empty but working, CI-green skeleton. Establishes the TDD and architectural base.

- Cargo workspace members: `crates/domain`, `crates/db`, `services/api` (minimal).
- pnpm workspace: `clients/web` (Vite + React + TS skeleton).
- `services/api`: axum server + `GET /health` endpoint.
- Docker Compose Postgres + `.env` wiring.
- sqlx setup + empty migration mechanism.
- CI: fmt, clippy, `cargo test`, web lint/test/build.

**Tests:** `/health` integration test; a smoke unit test in web.
**Done when:** `just up && just dev` works; `just check` is green; CI is green.

---

## Phase 1 — Auth (JWT access + refresh)

**Goal:** Register / login; authenticated endpoints.

- `users` table + migration; password hashing (argon2).
- `POST /auth/register`, `POST /auth/login`.
- JWT **access** (short-lived) + **refresh** (stored in DB, revocable).
- `POST /auth/refresh` (rotation), `POST /auth/logout` (revoke).
- Auth middleware/extractor; protected sample endpoint (`GET /me`).
- OpenAPI schema (utoipa) → `contracts/openapi.json` → `@frend/api-client` codegen.

**Tests:** register/login/refresh/logout integration; token validation unit tests.
**Done when:** register + login + session refresh works end-to-end from the web.

---

## Phase 2 — Guilds & Channels

**Goal:** Server (guild) and channel structure, membership.

- `guilds`, `channels`, `guild_members` tables.
- Guild CRUD; channel CRUD (under a guild).
- Membership: join / leave a guild; simple role (owner/member).
- Authorization checks (non-members can't access).

**Tests:** CRUD + authorization integration tests; domain rules unit tests.
**Done when:** a user creates a guild, opens channels, adds members.

---

## Phase 3 — Real-time Text

**Goal:** Live messaging over the WebSocket gateway.

- `messages` table; send via `POST` + persistence.
- `GET /channels/:id/messages` (paginated history).
- WS gateway (`/gateway`): auth handshake, channel subscriptions, message fan-out.
- Simple presence (who's online in a channel) — in-memory.
- JSON message protocol (event types: `MESSAGE_CREATE`, `READY`, etc.).

**Tests:** WS connect/auth/fan-out integration; message persistence unit tests.
**Done when:** two clients exchange messages in real time in the same channel.

---

## Phase 4 — Web Client Polish  ← MVP completes here

**Goal:** Wire Phases 1–3 into a usable React UI.

- Auth screens (login/register), session management (token refresh).
- Guild/channel sidebar; message list (virtualized) + composer.
- WS connection management (reconnect, optimistic send).
- Basic theme/design.

**Tests:** Vitest component tests; Playwright e2e (login → send message → see it).
**Done when:** end-to-end usable chat — **MVP done.**

---

## Phase 4.5 — Guild & Channel Management

**Goal:** Wire the backend routes Phase 4 left unused into the UI — no new backend
features, just closing the gap between what's built and what's usable.

- Guild rename/delete (owner-only), join (by guild ID, no invite-code system yet), leave.
- Member list panel (`GET /guilds/:id/members`).
- Channel rename/delete (owner-only).
- Small backend DTO addition: `username` on `GuildMemberResponse` and `MessageResponse`
  (JOIN `users`, no migration) so members/messages show real names instead of raw UUIDs.

**Tests:** Rust integration tests for the JOIN queries; Vitest for new hooks/modals.
**Done when:** a user can join a guild by ID, see real usernames in the member list and
message feed, and owners can rename/delete guilds and channels from the UI.

---

## Phase 4.6 — Frontend Design (ongoing)

**Goal:** Take the web client from "functional MVP" to a polished, cohesive product.
Unlike the other phases, this one is incremental — tackled one increment at a time and
revisited whenever new backend work also needs frontend surface. No single "done when."

Audit (2026-07-22) of what's missing, to work through over time:

- **Design system foundation:** icon set, color palette/tokens, shared UI primitives
  (`Button`, `Input`, `Modal`/`Dialog`) — today every modal duplicates the same Tailwind
  classes and icons are raw unicode characters (`→ + ⚙`).
- **Identity:** guild icons, user avatars (initials-based — no image upload yet),
  app favicon/branding.
- **Chat UX polish:** message grouping by author/day, relative timestamps,
  presence/typing indicators (data already flows over the gateway and is cached, but
  nothing renders it), unread indicators, toast notifications for background errors.
- **Accessibility:** focus traps, ESC/click-outside to close modals, proper
  `role="dialog"`/`aria-modal` (informs the Radix UI adoption below).
- **Responsive layout** for narrow viewports.
- **Invite UX gap:** no way to view/copy your own guild's ID from inside the app —
  it's only visible in the URL, which breaks the join-by-ID flow from 4.5.

**Direction decided so far:** first increment is the design-system foundation
(icons + shared primitives + tokens); modals adopt Radix UI for accessible
dialog/focus-trap behavior instead of hand-rolled overlays.

---

## Phase 5 — DMs & Presence

- One-to-one (DM) channels; user search.
- Persistent/distributed presence (Redis if needed: online/offline/typing).

## Phase 6 — Media Service (Rust SFU) — Voice

- `services/media` (crate `frend-media`): str0m/webrtc-rs based SFU.
- Voice channels: join/leave, audio routing.
- Signaling integrated with the API's gateway.

## Phase 7 — Video & Screen Share

- Video tracks to the media service; screen sharing.
- Bandwidth/quality adaptation.

## Phase 8 — Tauri Desktop Client

- `clients/desktop`: a Tauri app wrapping the web client.
- Native notifications, auto-launch, system tray.

## Later (backlog)

Notifications, full role/permission system, moderation tools, file/media attachments,
message search, emoji/reactions, threads.
