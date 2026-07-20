# 4. Web client state management

Date: 2026-07-18

## Status

Accepted.

## Context

The web client (React + TS + Vite) is a heavily real-time application. There are three kinds
of state: server/async data (guild/channel/message history from REST), client/UI state
(selected channel, modals, drafts, auth), and live events from the WebSocket. Forcing these
into a single library strains either caching/pagination or UI reactivity; a clear separation
is needed.

## Decision

- **Server/async state: TanStack Query.** Cache, infinite pagination (message history),
  loading/error, refetch. Fed by `@frend/api-client` generated from OpenAPI.
- **Client/UI state: Zustand.** Selected guild/channel, modals, message drafts, auth
  session. Normalized store + selectors; minimal boilerplate.
- **Realtime flow: written into the Query cache.** WS events update the TanStack Query cache
  via `queryClient.setQueryData`. REST and realtime share a single source of truth; Zustand
  never holds server data.

## Consequences

- Single source of truth: server data lives only in the Query cache; low risk of inconsistency.
- Zustand stays lightweight (UI state only).
- The WS integration pattern (updating the cache via setQueryData) lands in Phase 3 with the
  WS gateway; the library choice is settled now.
- Optimistic send is done with TanStack Query's mutation API.
