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

- **Design system foundation:** ✅ done — tokens (`index.css`), shared primitives
  (`Button`/`Input`/`Modal`/`IconButton`), Radix UI for accessible dialogs, warm color
  palette (coral accent).
- **Identity:** ✅ done — user avatars (DiceBear `initials`) and guild icons (DiceBear
  `shapes`), generated locally from username/guild name (no image upload yet — that's a
  future backend feature).
- **Chat UX polish:**
  - ✅ done — message grouping by author/time window, day dividers with relative labels
    ("Today"/"Yesterday"), channel presence (who currently has the channel open) shown
    as a dot in the member list, toast notifications for background errors.
  - ⏸ **typing indicators — blocked on backend work.** No `TYPING_START`/`TYPING_STOP`
    event exists on the gateway (`services/api/src/gateway/mod.rs`), no in-memory typing
    state, no client wiring. Needs its own backend PR (new `ClientOp`/`ServerEvent`
    variants, per-channel typing state with a timeout) before the frontend can render
    anything — explicitly deferred out of this frontend-only track.
  - ⏸ **unread indicators** — no backend concept (`last_read_at`/read receipts) exists
    either; deferred.
- **Accessibility:** ✅ done via the Radix UI adoption above (focus traps, ESC/click-
  outside, `role="dialog"`/`aria-modal` all come from Radix `Dialog`).
- **Responsive layout** for narrow viewports: ✅ done — below Tailwind's `md` breakpoint
  the member panel hides and the guild rail/channel column collapse into a hamburger-
  toggled drawer over the message area (auto-closes on channel selection); unchanged at
  `md`+.
- **Invite UX gap:** ✅ done — guild-ID copy row in `GuildSettingsModal`.

**Direction decided so far:** design-system foundation shipped first (icons + shared
primitives + tokens + Radix dialogs), then identity, then a guild icon-rail + channel
column layout, then chat UX polish, then responsive layout. Everything on the original
2026-07-22 audit is done except typing/unread indicators (blocked on backend work,
tracked above) — next work here will come from new backend features needing frontend
surface, or a fresh audit.

---

## Phase 5 — DMs & Presence

- One-to-one (DM) channels; user search.
- Persistent/distributed presence (Redis if needed: online/offline/typing).

Scoped down to **DMs + user search only** for the initial pass — no presence/typing/
Redis work (revisit with its own ADR once the API is actually deployed as multiple
instances). `GET /users/search` ships **open**: any user can find and start a DM with
any other user, no request/approval step. That gets tightened in Phase 5.5.

---

## Phase 5.5 — Friends System

**Goal:** Replace Phase 5's open "search/DM anyone" model with a friend-request flow —
users can only discover and DM people who have accepted a friend request.

- `friend_requests`/`friendships` table: pending/accepted/blocked state between two users.
- Send / accept / decline a friend request; unfriend; list friends and pending requests.
- `GET /users/search` narrows to friends only (was global in Phase 5).
- Frontend: send/accept/decline UI, friends list, pending-request indicator.

**Tests:** Rust integration tests for the request/accept/decline/block state machine and
the tightened search scoping; Vitest/component tests for the new UI.
**Done when:** a user can only search for and start a DM with an accepted friend; friend
requests can be sent, accepted, and declined end-to-end.

---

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
