# Y8 Cloud Save verification plan

## Expected behaviour
- Y8 build: SDK initializes with the registered App ID and Game ID; returning Y8 users are auto-authenticated.
- Authenticated user: `loadData` reads `hero-card-arcade-progress-v1`.
- Existing cloud record: it is validated and restored into the existing local progression key, then the UI refresh event is dispatched.
- First authenticated play: existing local progression is uploaded as the initial cloud record.
- Progression updates: local storage is written immediately; Y8 cloud writes are debounced for 6.5 seconds and use SDK retries.
- Guest / SDK unavailable / network failure: game remains playable and local progress is preserved; cloud status emits `guest` or `error`.
- Cloud payload is kept under 30 KB.

## Draft testing before selecting Online Save
1. Open the Y8 draft while signed in to a Y8 player account.
2. Earn coins and XP, claim a quest reward, and equip/unlock a cosmetic.
3. Wait at least 7 seconds; verify the console has no cloud save error.
4. Close and reopen the draft under the same Y8 account; verify all progression returns.
5. Open on a second browser/device under the same Y8 account; verify cloud progress is restored.
6. Test as guest / signed out; gameplay must continue and local progress must remain.
7. Test network interruption during save; local progress must remain and later saves should retry.

Do not mark Online Save as verified until the Y8-hosted draft passes these tests. Cloud storage requires Y8 authentication and each value must remain below 30 KB.
