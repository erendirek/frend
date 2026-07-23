# 6. Friends system

Date: 2026-07-23

## Status

Accepted.

## Context

Phase 5 shipped DMs and user search with `GET /users/search` deliberately
**open**: any user can find and start a DM with any other user, no request or
approval step (see `docs/ROADMAP.md`, Phase 5 — "That gets tightened in
Phase 5.5"). That was an explicit stopgap to ship DMs quickly; it isn't a
model we want in front of real users, since it lets anyone message or be
found by anyone. Phase 5.5 replaces it with a gated friend-request flow, and
this ADR settles the concrete shape of that flow before implementation.

## Decision

- **Schema:** a single `friendships` table, not separate `friend_requests`
  and `friendships` tables. One row per unordered pair (`user_lo < user_hi`,
  mirroring `channels.dm_user_a < dm_user_b`), a `status` column
  (`pending`/`accepted`/`blocked`), and a `requested_by` column recording who
  initiated. Avoids moving rows between tables on accept/unfriend.
- **Mutual-request race → auto-accept.** If A sends a request while a pending
  row already exists with `requested_by = B`, the row flips straight to
  `accepted` instead of erroring or duplicating — both parties already
  expressed intent, so requiring a redundant "accept" click adds no value.
- **Decline and unfriend hard-delete the row**, allowing a future re-request.
  The only soft-state precedent in the schema (`refresh_tokens.revoked_at` /
  `replaced_by`) exists for rotation/reuse-detection auditing, a security
  concern that doesn't apply here; `GuildMemberRepository::remove` (hard
  delete on leave) is the closer precedent.
- **Search narrowing lives in the DB layer.** `GET /users/search` is
  rewired to a new `FriendshipRepository::search_friends_by_username_prefix`
  query (join `users` to accepted `friendships`), rather than filtering
  results after the fact in `services/api` (would break `limit` and
  duplicate the join outside SQL) or rewriting the existing
  `UserRepository::search_by_username_prefix` (left untouched — it still
  legitimately models "any user" search as a domain concept, just no longer
  used by this route).
- **DM-start gating is an API-layer authz check**, not inside
  `find_or_create_dm`. A new `friend_authz::require_friendship` mirrors
  `channel_authz.rs`'s existing pattern of keeping authorization decisions in
  `services/api` rather than teaching `ChannelRepository` about friendships.
  Scope: this gates *starting* a DM and search/lookup visibility only — it
  does not retroactively lock messaging in a DM channel that already exists
  if the two users later unfriend (see Consequences).
- **New `GET /users/lookup?username=`** (exact match). Once `/users/search`
  is friends-only, there is otherwise no way to find a stranger to send a
  request to. Exact-username lookup is the standard non-enumerable pattern
  for that — it can't be used to fuzzy-harvest usernames the way a prefix
  search could.
- **Realtime:** friend-request events (new / accepted / declined) push over
  the WS gateway into the TanStack Query cache, the same as `MESSAGE_CREATE`.
  This requires a genuine per-user connection registry in `GatewayState`
  (today it only tracks connections by channel subscription, with no way to
  reach a user who isn't subscribed to a channel).

## Consequences

- Unfriending does not revoke access to a DM channel created while the two
  users were friends; `channel_authz.rs`'s DM-access branch is untouched.
  Revisiting that (retroactively locking or archiving the channel) is
  explicit follow-up work, not part of this phase.
- Blocking is implemented in the backend (prevents new requests, overwrites
  any prior pending/accepted state) but ships with no frontend UI this
  phase — the roadmap's stated frontend scope is send/accept/decline, a
  friends list, and a pending-request indicator.
- WS push covers request-created, accepted, and declined only; `unfriend`
  and `block` do not push a live event, since neither was part of the
  confirmed realtime scope.
