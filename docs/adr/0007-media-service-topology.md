# 7. Media service topology, signaling, and NAT traversal

Date: 2026-07-24

## Status

Accepted.

## Context

Phase 6 introduces `services/media` (crate `frend-media`): a str0m/webrtc-rs
based SFU for voice channels (ADR 0002). Unlike every prior phase, this
service has a deployment requirement none of the others do: it must be able
to run on a completely different host from `services/api` — not just a
separate process on the same box, but potentially a different machine
anywhere. That constraint has first-class effects on signaling, auth, and
networking, so it's worth settling via ADR before writing code, rather than
discovering the coupling after the fact.

## Decision

- **Deployment topology: single media node, host-independent from
  `services/api`.** Phase 6 ships exactly one `frend-media` instance, but it
  is never co-located with or assumed adjacent to the API process — it gets
  its own address, its own scaling, its own lifecycle.
- **No `media_nodes` DB table or registry in this phase.** With exactly one
  node, and no placement/routing logic to feed, a database-backed registry
  would be speculative infrastructure for a problem that doesn't exist yet
  (YAGNI). `services/api` holds the node's address as a single config value
  (`MEDIA_SERVICE_URL`, read from env) and returns it verbatim on every
  voice-join request. Introducing a real registry (node identity, health,
  heartbeats) is explicit follow-up work for whenever a second node is
  actually built, not something to speculatively half-build now.
- **Signaling goes directly to the media service, not through the API
  gateway.** When a user joins a voice channel, `services/api` mints a
  short-lived, narrowly-scoped voice session token (claims: `user_id`,
  `channel_id`, short TTL) and hands the client the media service's address.
  The client then connects straight to `frend-media` for WebRTC signaling
  (SDP offer/answer, ICE candidates) over its own endpoint — this does
  *not* reuse the existing text/presence WS gateway in `services/api`.
  Rejected alternative: proxying signaling through the API gateway (what the
  original roadmap wording implied). Media (RTP/SRTP) already flows directly
  client↔media-service regardless of which signaling path is chosen, so
  routing signaling through the API would make it a synchronous relay for a
  service it otherwise has no part in — adding a hop and a coupling that
  directly undermines the independent-deployment goal above.
- **JWT/voice-token verification moves to a new shared crate,
  `crates/auth` (`frend-auth`).** The `Claims` struct and issue/verify
  functions currently living in `services/api/src/jwt.rs` move there; both
  `services/api` and `services/media` depend on it. `frend-media` must be
  able to validate a voice session token standalone, with no synchronous
  callback to the API on every signaling message — duplicating the
  verification code in both services was rejected as a security smell (two
  copies of secret-handling/token-format logic can silently drift), and
  folding it into `crates/domain` was rejected to keep that crate free of a
  technology-specific dependency (`jsonwebtoken`) — `frend-domain` stays
  pure business rules, no I/O, no crypto libraries.
- **Voice channels reuse the existing `channels` table**, adding a third
  `kind` value (`CHANNEL_KIND_VOICE`) alongside `guild`/`dm` rather than a
  separate `voice_channels` entity. A voice channel is still a row owned by
  a guild — `ChannelRepository` CRUD, `channel_authz.rs`, and guild-scoped
  listing/ordering apply unchanged. The only behavioral branch is that a
  voice-kind channel carries no message history and instead hosts a live
  audio session.
- **Voice presence is pushed from `frend-media` to `services/api` over an
  internal webhook, not persisted in Postgres.** `frend-media` is the only
  source of truth for who is actually connected (ICE connection state);
  when a participant's connection is established or torn down, it calls a
  small internal-only endpoint on `services/api`, which updates an
  in-memory registry (same shape as `GatewayState`'s existing per-channel
  subscription map — no new DB table, no message-style durability) and
  broadcasts `VOICE_STATE_UPDATE` over the existing WS gateway, exactly like
  `PRESENCE_UPDATE` today. Client-side self-reporting (the alternative) was
  rejected: a client that crashes or loses network mid-call would never
  send a "left" call, leaving stale participants with no correction
  mechanism; the media service, by contrast, observes the ICE state
  transition directly and can report it reliably.
- **The internal webhook is authenticated with a shared static secret**
  (`MEDIA_INTERNAL_SECRET`, configured identically on both services), sent
  as a header and checked with a constant-time comparison. Sufficient as
  long as the call happens over TLS; a `frend-auth`-minted long-lived
  "service token" would be cryptographically equivalent to a static secret
  here (media has no way to rotate its own signing material without
  circularity), so the extra machinery wasn't worth it over a plain shared
  secret.
- **Voice signaling is WebSocket, not one-shot HTTP** — not a stylistic
  choice but a technical requirement. Each client holds a single
  `RTCPeerConnection` to `frend-media` carrying every other participant's
  audio track. When a new participant joins, the SFU must add a track to
  every already-connected client's `PeerConnection`, which requires the
  *server* to initiate a renegotiation offer at an arbitrary time — a
  one-shot request/response transport can't carry that. Envelope mirrors
  the existing gateway's op/data JSON shape for consistency:
  client→media: `IDENTIFY{voice_token}`, `OFFER{sdp}`,
  `ICE_CANDIDATE{candidate}`, `LEAVE`; media→client: `READY`,
  `ANSWER{sdp}`, `ICE_CANDIDATE{candidate}`,
  `RENEGOTIATE_OFFER{sdp}` (server-initiated, sent on membership change),
  `ERROR{message}`. Matches the roadmap's stated Phase 6 scope ("join/leave,
  audio routing") — every participant automatically receives every other
  participant's audio; there is no selective per-peer subscribe/unsubscribe
  (that's a scaling concern for large channels or video, not this phase).
- **NAT traversal: STUN only, no TURN, in this phase.** Clients are
  typically behind NAT; ICE needs to discover each client's public-facing
  ("server-reflexive") address before a direct client↔media-service UDP path
  can be established. A public STUN server is sufficient for common
  ("cone") NAT types — the majority case — at zero hosting cost, since STUN
  only ever returns an address, it never carries media traffic. TURN (a
  relay that actually forwards encrypted media for peers that can't connect
  directly — symmetric NAT, restrictive corporate firewalls) is deliberately
  **out of scope** for Phase 6.
- **All media multiplexed onto a single UDP port.** str0m supports demuxing
  many concurrent `PeerConnection`s off one local UDP socket (by ICE
  ufrag/5-tuple), instead of the classic per-connection port-range approach
  older WebRTC media servers use. One UDP port to open on the media host's
  firewall/security group, plain Docker port mapping for the production
  image (no `--network host` needed) — directly serves the
  independent-deployment goal instead of fighting it with a wide port range
  to keep open on an arbitrary remote machine.
- **`frend-media` is configured with its own announced public IP**
  (`MEDIA_PUBLIC_IP`), not self-discovered. This is a server-side concern,
  distinct from the client-side STUN discovery above: since the process
  typically runs in a container, its own view of its address is an internal
  bridge IP, not the host's real public one — ICE candidates it presents to
  clients must be built from the configured address or they're unreachable.
- **Local dev stays native, unchanged in shape.** `just dev` already runs
  `services/api` and `clients/web` as plain local processes (Docker is
  Postgres-only); `frend-media` joins that recipe as a third native
  `cargo run` process (`MEDIA_PUBLIC_IP=127.0.0.1` locally) — no compose
  changes for dev. Production packaging (a `docker/media` Dockerfile,
  deployed standalone to whatever remote host) is separate and doesn't
  touch the root `compose.yaml`, which stays scoped to local dependencies
  only (Postgres today, Redis whenever that lands).

## Consequences

- **Known limitation / technical debt: no TURN relay.** Users behind
  symmetric NAT or restrictive firewalls will fail to establish a voice
  connection at all in Phase 6 — ICE has no relay fallback to try. This is
  accepted as a deliberate gap, not an oversight. The probability of hitting
  it rises as the user base gets more geographically/network diverse.
  Revisit once real usage data (ICE connection-failure rate) justifies
  standing up a `coturn` instance plus a TURN credential-minting endpoint
  (same short-lived-token shape as the voice session token above). Update
  this ADR when TURN is added rather than opening a silent side-channel
  decision.
- During a voice call, the client holds two live realtime connections at
  once: the existing text/presence WS gateway (`services/api`) and a
  separate voice-signaling connection to `frend-media`. These are
  independent and not multiplexed.
- `services/api/src/jwt.rs` is reduced to a thin wrapper (or removed
  entirely) once its contents move to `crates/auth`; call sites in
  `services/api` (gateway `identify()`, `extractors::AuthUser`, refresh
  flow) switch to the new crate. This is a refactor of existing,
  already-shipped auth code, not just new code for Phase 6 — worth its own
  reviewed commit rather than folding invisibly into a larger Phase 6 PR.
