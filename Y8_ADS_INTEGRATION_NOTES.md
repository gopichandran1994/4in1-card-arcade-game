# Y8 advertising integration

- Y8 SDK is loaded from the official CDN in `index.html`.
- SDK initialization uses the supplied App ID `6b28ee8b06530228501d5c79` and Game ID `305345`.
- A user-clicked game launch requests a Y8 `start` interstitial. The SDK controls frequency capping and may skip the break.
- The Arcade Pass modal offers an optional rewarded ad for +250 Arcade Coins. Coins are granted only in `adViewed`; dismissals/no-fill grant nothing.
- Audio is externally muted during the SDK's `beforeAd`/`afterAd` callbacks.

Important release checks: verify SDK callbacks and ad serving in Y8 draft/review; verify focus-loss pause/resume across all game modes. The current integration mutes audio during ad callbacks, but this source still needs a complete gameplay pause/resume audit for all four game engines before it can be certified Y8-compliant. Also validate the app's actual progression storage adapter in Y8's embedded runtime and test no-fill/frequency-cap paths.


# Y8 Cloud Save integration

- Uses the official Y8 Cloud Storage `saveData` and `loadData` methods with a stable key (`hero-card-arcade-progress-v1`).
- Requires an authenticated Y8 player; guest play continues with local browser storage.
- On authentication, cloud progress is restored to local storage; if no cloud record exists, the current local progression is uploaded as the first save.
- Progression writes are debounced by 6.5 seconds to respect Y8's per-key write limit; SDK retry behavior remains enabled.
- Values are checked against a conservative 29 KiB threshold (Y8 maximum is 30 KB).
- Cloud failures preserve local progress and emit a `y8-cloud-save-status` event (`guest`, `syncing`, `saved`, or `error`).
- Cloud saves include the existing Arcade Progression data: coins, XP, streaks, quests, boss progress, owned cosmetics, unlocked avatars and equipped selections.
- Cloud save restore and write paths must still be verified in a Y8-hosted draft with an authenticated test account.
