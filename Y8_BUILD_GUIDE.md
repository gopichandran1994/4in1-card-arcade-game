# Y8 HTML5 build

This source includes a dedicated Y8 build mode. The `.env.y8` file pins `VITE_GAME_PLATFORM=y8`, so Local Wi-Fi is hidden even when Y8 embeds the game in an iframe and suppresses the referrer.

## Build

```bash
bun install --frozen-lockfile
bun run build:y8
```

The Vite output is in `dist/`. Zip the **contents** of `dist/` (so `index.html` is at the ZIP root) for the Y8 HTML5 upload.

## GitHub Actions (mobile-friendly)

The workflow `.github/workflows/build-y8.yml` can be run from GitHub's Actions tab using **Run workflow**. Download the artifact named `4in1-card-arcade-y8-html5`; it contains the upload ZIP.

This build only sets the client-side platform UI. It does not by itself enforce server-side room isolation or integrate a Y8 SDK. Those require separate backend/platform review before launch.
