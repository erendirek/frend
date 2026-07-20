# frend-api

Axum-based main backend: REST endpoints, WebSocket gateway (`/gateway`), JWT auth, and
utoipa/OpenAPI schema generation.

The wiring layer (hexagonal): connects `frend-domain` ports to `frend-db` adapters.

It **starts in Phase 0** with `GET /health`. Not created yet; will be added as a Cargo
workspace member in Phase 0.
