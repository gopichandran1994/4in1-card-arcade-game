# Y8 build review status

## Included in this source update
- Y8 is pinned through `.env.y8` (`VITE_GAME_PLATFORM=y8`).
- Local Wi-Fi entry tabs are hidden in Color Clash, Stay Alive, and Donkey Clash for the Y8 build.
- The shared OnlineLobby already hides Local Wi-Fi when the platform is not `website`.
- The GitHub Actions workflow builds `build:y8` and packages the contents of `dist` at the ZIP root.

## Required before Y8 submission
1. Create the game in the Y8 Developer Portal and copy its App ID. Add the official Y8 JavaScript SDK from `https://cdn.y8.com/minimal-sdk/2-0/y8.min.js` to `index.html`, then initialize it using the exact snippet and App ID from the portal. Do not invent credentials. Ads/Game ID are optional if the game does not show ads.
2. Implement and test a proper focus-loss pause/mute integration across all four games. The current source does not have a verified app-wide pause/resume controller; this update does not claim to solve that requirement.
3. Test multiplayer reconnect/disconnect behaviour in the actual Y8 iframe and verify the backend is reachable from Y8. Client-side platform selection is not a security boundary; isolate room namespaces on the server.
4. Test supported device sizes/orientations and browser audio behaviour in Y8's hosted environment.

## Important
This is a Y8-targeted source build, not a guaranteed Y8-approved submission. Y8 review and portal-specific SDK configuration remain necessary.
