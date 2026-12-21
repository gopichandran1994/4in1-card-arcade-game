# Cloudflare Pages deployment (Android-friendly)

This repository is the standalone 4-in-1 Card Arcade frontend. It preserves the four game implementations and existing local gameplay. It does not yet switch online multiplayer to the new Cloudflare Durable Objects backend; that requires a separate client migration and integration test.

## Cloudflare Pages settings

- Framework preset: Vite (or None)
- Production branch: `main`
- Root directory: `/`
- Build command: `npm run build:pages`
- Build output directory: `dist`
- Node.js: 22 (see `.nvmrc`)

`public/_redirects` provides SPA fallback routing.

## Deploy from Android

1. Upload this project to a GitHub repository (private is recommended).
2. Cloudflare Dashboard → Workers & Pages → Create application → Pages → Connect to Git.
3. Select the game repository.
4. Enter the settings above and deploy.
5. Cloudflare will assign a `*.pages.dev` address.

## Integrated Cloudflare Worker relay

The `cloudflare/` folder includes:
- `cloudflare/worker.ts` (Hibernatable Durable Objects WebSocket relay with exact-origin allowlisting and platform namespace isolation)
- `cloudflare/wrangler-y8.toml`
- `cloudflare/wrangler-gamepix.toml`
- `cloudflare/wrangler-website.toml`

Set `ALLOWED_ORIGINS` in the matching Wrangler config, deploy it with `npx wrangler deploy --config cloudflare/wrangler-website.toml`, and set `VITE_CLOUDFLARE_WS_URL=wss://<worker-host>` in your Cloudflare Pages (or `.env.y8`) environment variables. When `VITE_CLOUDFLARE_WS_URL` is configured, the client automatically routes online rooms through your Cloudflare Durable Objects relay instead of public MQTT brokers.

Do not put Cloudflare API tokens in source files.

