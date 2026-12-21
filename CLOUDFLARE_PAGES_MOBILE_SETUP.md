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

Do not put Cloudflare API tokens in source files. Do not add the Pages URL to the multiplayer Worker allowlist until the Pages deployment URL is known and the Worker config has been updated.

## Important status

The Pages build hosts the current game frontend for browser testing. The existing online client still needs to be migrated to the Cloudflare room protocol before online rooms are production-ready. Local game modes remain available independently.
