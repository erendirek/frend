# 5. Auth token design

Date: 2026-07-20

## Status

Accepted.

## Context

ADR 0002 decided on JWT access + refresh, with refresh tokens stored in the DB and
revocable, but left the concrete token format, rotation policy, and password hashing
algorithm open. Phase 1 implements registration/login/refresh/logout, so those choices
need to be settled.

## Decision

- **Access token:** JWT, HS256, signed with `JWT_SECRET`. Claims: `sub` (user id), `iat`,
  `exp`. TTL from `JWT_ACCESS_TTL_SECONDS`. Stateless — never touches the DB to verify.
- **Refresh token:** **opaque** random token, not a JWT. The client holds the raw token;
  the DB stores only its SHA-256 hash, so a DB leak alone doesn't yield usable tokens.
  Row: `id, user_id, token_hash, expires_at, revoked_at, replaced_by, created_at`. TTL
  from `JWT_REFRESH_TTL_SECONDS`.
- **Rotation:** every `/auth/refresh` call revokes the presented refresh token and issues
  a new one, chaining `replaced_by` to the new row's id. Standard rotation-on-use;
  presenting an already-revoked token is treated as a reuse signal (revokes the rest of
  that chain) rather than silently failing.
- **Password hashing:** `argon2` (argon2id, library defaults) — the current
  recommended default for password storage, no bespoke parameter tuning needed at this
  scale.

## Consequences

- Access tokens are stateless and cheap to verify (no DB round-trip on every request),
  at the cost of not being instantly revocable — mitigated by a short
  `JWT_ACCESS_TTL_SECONDS`.
- Refresh tokens are stateful and revocable, matching ADR 0002's requirement, at the cost
  of a DB lookup on `/auth/refresh` and `/auth/logout`.
- Rotation means each refresh token is single-use; a stolen-then-reused token is
  detectable and the whole chain can be invalidated.
