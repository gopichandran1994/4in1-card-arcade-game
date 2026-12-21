# Cloudflare multiplayer foundation

This folder contains the Cloudflare Workers + Durable Objects WebSocket relay for the 4-in-1 card game's online transport.

## Isolation model

Deploy the same `worker.ts` three times using the three Wrangler configurations:

- `wrangler-y8.toml` -> independent Y8 Durable Object namespace
- `wrangler-gamepix.toml` -> independent GamePix Durable Object namespace
- `wrangler-website.toml` -> independent standalone website Durable Object namespace

The platform is fixed by each deployment's `PLATFORM_NAMESPACE` variable. It is not accepted from a client message. Consequently, identical game/room codes in two deployments resolve to different Durable Objects.

## Before deployment

1. Install Wrangler and authenticate with `npx wrangler login`.
2. Replace each `ALLOWED_ORIGINS` value with the exact origin(s) that actually host the game iframe (comma-separated if multiple, e.g. `https://html5.y8.com,https://storage.y8.com`). Do not guess portal iframe origins. The worker rejects WebSocket upgrades unless the browser `Origin` exactly matches this list.
3. Deploy each configuration separately:

   ```sh
   npx wrangler deploy --config cloudflare/wrangler-y8.toml
   npx wrangler deploy --config cloudflare/wrangler-gamepix.toml
   npx wrangler deploy --config cloudflare/wrangler-website.toml
   ```

4. Configure the matching Worker URL in each frontend build via `VITE_CLOUDFLARE_WS_URL` (for example in `.env.y8`):

   ```env
   VITE_CLOUDFLARE_WS_URL=wss://4in1-card-y8.<your-subdomain>.workers.dev
   ```

   The Worker endpoint is `wss://<worker-host>/ws/<game-slug>/<ROOMCODE>`.
   When `VITE_CLOUDFLARE_WS_URL` is set, the client (`src/utils/apkMultiplayerBridge.ts`) routes room discovery to `/ws/discovery/LOBBY` and each room's traffic to `/ws/card-arcade/<ROOMCODE>` instead of public MQTT brokers.

5. Verify deployment health:

   ```sh
   curl https://4in1-card-y8.<your-subdomain>.workers.dev/health
   ```

## Current scope and limitations

Implemented:

- Three independent platform deployments and Durable Object namespaces.
- `cloudflare/worker.ts` with per-game/per-room Durable Object routing.
- WebSocket upgrade and exact-origin allowlist checks.
- Basic message-size (64 KB) and JSON validation, heartbeat ping/pong, and room-scoped broadcast relay.
- Hibernatable WebSocket event handlers.
- Frontend transport switch in `src/utils/apkMultiplayerBridge.ts` activated via `VITE_CLOUDFLARE_WS_URL`.

Not yet implemented:

- Authoritative game rules running inside Durable Objects (host-browser relays state when using the Worker relay).
- Server-side public room directory persistence / matchmaking beyond live lobby broadcasts.
- Player authentication, signed room tickets, rate limits, and abuse controls.
- Portal-origin verification (replace empty `ALLOWED_ORIGINS` before deploying).
