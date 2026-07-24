# docker/

Dockerfiles and init scripts. Local dependencies (Postgres) are managed via the root
`compose.yaml` (`just up`).

Service images (api, web, media) will be added here in the relevant phases.

## media/

`frend-media` (the voice SFU, Phase 6). Deliberately **not** part of the
root `compose.yaml` — it's designed to run on a different host from
`services/api` entirely (see `docs/adr/0007-media-service-topology.md`),
so it isn't a "local dependency" the way Postgres is. Build and run it
standalone:

```sh
docker build -f docker/media/Dockerfile -t frend-media .
docker run --rm \
  -p 7880:7880/udp -p 7880:7880/tcp \
  -e MEDIA_HOST=0.0.0.0 \
  -e MEDIA_PORT=7880 \
  -e MEDIA_PUBLIC_IP=<this host's real public IP> \
  -e JWT_SECRET=<same secret as services/api> \
  -e API_INTERNAL_URL=<services/api's address> \
  -e MEDIA_INTERNAL_SECRET=<same secret as services/api's MEDIA_INTERNAL_SECRET> \
  frend-media
```

`MEDIA_PUBLIC_IP` matters most: it's the address ICE candidates are
announced with, and it must be reachable by clients — never the
container's own view of its address.
