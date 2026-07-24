# frend-media (services/media) — the voice SFU. Built from the workspace
# root so Cargo.lock/workspace deps resolve; only this crate's binary ships
# in the final image. Deliberately deployable standalone, on a different
# host from the api/web images (ADR 0007) — this Dockerfile has no
# knowledge of Postgres or any other frend service.
#
# Build from the repo root:
#   docker build -f docker/media/Dockerfile -t frend-media .

FROM rust:1.93-slim-bookworm AS builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    cmake \
    clang \
    pkg-config \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY . .
RUN cargo build --release -p frend-media

FROM debian:bookworm-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/frend-media /usr/local/bin/frend-media

# UDP media (single port, ADR 0007) + the signaling WS, same port number.
EXPOSE 7880/udp
EXPOSE 7880/tcp

ENTRYPOINT ["/usr/local/bin/frend-media"]
