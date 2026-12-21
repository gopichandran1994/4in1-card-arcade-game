import { soundFx } from './audio';
import { gameStorageGet, gameStorageSet, getGamePlatform } from './portalEnvironment';

interface GamePixAdResult {
  success?: boolean;
  message?: string;
}

interface GamePixSdk {
  events?: {
    on?: (event: string, handler: () => void) => (() => void) | void;
    off?: (event: string, handler: () => void) => void;
  };
  lifecycle?: {
    loading?: (percentage: number) => void;
    loaded?: () => Promise<void> | void;
    gameStart?: () => void;
  };
  ads?: {
    interstitial?: () => Promise<GamePixAdResult | void>;
    reward?: () => Promise<GamePixAdResult>;
  };
}

declare global {
  interface Window {
    GamePixConfig?: { lifecycle?: 'manual' | 'auto' };
    GamePix?: GamePixSdk;
  }
}

const LOCAL_PROGRESS_KEY = 'hero_arcade_progression_v1';
const INTERSTITIAL_COOLDOWN_MS = 45_000;
const GAMEPIX_SDK_URL = 'https://integration.gamepix.com/sdk/v3/gamepix.sdk.js';

let initStarted = false;
let loadedReady = false;
let loadPromise: Promise<void> | null = null;
let gameStartReported = false;
let lastInterstitialAt = 0;
let adInFlight = false;

/** True for dedicated GamePix builds (VITE_GAME_PLATFORM=gamepix) OR when embedded on gamepix.com. */
export function isGamePixPlatform(): boolean {
  return import.meta.env.VITE_GAME_PLATFORM === 'gamepix' || getGamePlatform() === 'gamepix';
}

function attachLifecycleAndEvents(gp: GamePixSdk): void {
  try {
    gp.events?.on?.('pause', () => {
      soundFx.setExternalMute(true);
    });
    gp.events?.on?.('resume', () => {
      if (!document.hidden) {
        soundFx.setExternalMute(false);
      }
    });
  } catch (error) {
    console.warn('[GamePix] Could not register pause/resume listeners', error);
  }

  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        gp.lifecycle?.loading?.(100);
        await gp.lifecycle?.loaded?.();
        loadedReady = true;
      } catch (error) {
        console.warn('[GamePix] lifecycle.loaded() failed', error);
      }
    })();
  }
}

/** Initialize the GamePix HTML5 SDK v3 (manual lifecycle, pause/resume audio, and ads). */
export function initGamePixAds(): void {
  if (!isGamePixPlatform() || typeof window === 'undefined' || initStarted) return;
  initStarted = true;

  if (window.GamePix) {
    attachLifecycleAndEvents(window.GamePix);
    return;
  }

  // Fallback for runtime detection on a non-gamepix build where Vite didn't inject the head tag.
  window.GamePixConfig = { ...(window.GamePixConfig || {}), lifecycle: 'manual' };
  const existingScript = document.querySelector<HTMLScriptElement>(
    'script[src*="integration.gamepix.com/sdk/v3/gamepix.sdk.js"]'
  );
  if (existingScript) {
    existingScript.addEventListener(
      'load',
      () => {
        if (window.GamePix) attachLifecycleAndEvents(window.GamePix);
      },
      { once: true }
    );
    return;
  }

  const script = document.createElement('script');
  script.src = GAMEPIX_SDK_URL;
  script.async = true;
  script.onload = () => {
    if (window.GamePix) attachLifecycleAndEvents(window.GamePix);
  };
  script.onerror = () => {
    console.warn('[GamePix] SDK script failed to load; continuing without ads');
  };
  document.head.appendChild(script);
}

/** Notify GamePix once when the player begins active gameplay. */
export function notifyGamePixGameStart(): void {
  if (!isGamePixPlatform() || gameStartReported || typeof window === 'undefined') return;
  const gp = window.GamePix;
  if (!gp?.lifecycle?.gameStart || !loadedReady) return;
  gameStartReported = true;
  try {
    gp.lifecycle.gameStart();
  } catch (error) {
    console.warn('[GamePix] gameStart() failed', error);
  }
}

async function waitForLoaded(): Promise<boolean> {
  if (!isGamePixPlatform() || typeof window === 'undefined') return false;
  if (loadedReady && window.GamePix) return true;
  if (loadPromise) {
    await loadPromise;
  }
  return loadedReady && Boolean(window.GamePix);
}

/** Show a GamePix interstitial ad at natural gameplay breaks (cooldown-protected). */
export async function requestGamePixInterstitial(): Promise<void> {
  if (!isGamePixPlatform() || adInFlight) return;
  const now = Date.now();
  if (lastInterstitialAt > 0 && now - lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) return;

  const ready = await waitForLoaded();
  const interstitial = window.GamePix?.ads?.interstitial;
  if (!ready || !interstitial) return;

  adInFlight = true;
  lastInterstitialAt = now;
  soundFx.setExternalMute(true);
  try {
    await interstitial();
  } catch (error) {
    console.warn('[GamePix] Interstitial unavailable', error);
  } finally {
    adInFlight = false;
    if (!document.hidden) {
      soundFx.setExternalMute(false);
    }
  }
}

/** Show a GamePix rewarded video ad and grant +250 Arcade Coins only when result.success is true. */
export async function requestGamePixRewardedCoins(
  onResult: (result: 'rewarded' | 'unavailable' | 'dismissed') => void
): Promise<void> {
  if (!isGamePixPlatform() || adInFlight) {
    onResult('unavailable');
    return;
  }

  const ready = await waitForLoaded();
  const reward = window.GamePix?.ads?.reward;
  if (!ready || !reward) {
    onResult('unavailable');
    return;
  }

  adInFlight = true;
  soundFx.setExternalMute(true);
  try {
    const res = await reward();
    if (res?.success === true) {
      try {
        const raw = gameStorageGet(LOCAL_PROGRESS_KEY);
        const data = raw ? JSON.parse(raw) : null;
        if (!data || typeof data.coins !== 'number') {
          throw new Error('Progression data unavailable');
        }
        data.coins += 250;
        gameStorageSet(LOCAL_PROGRESS_KEY, JSON.stringify(data));
        window.dispatchEvent(new CustomEvent('arcade-progression-updated'));
        onResult('rewarded');
      } catch (error) {
        console.warn('[GamePix] Reward could not be saved', error);
        onResult('unavailable');
      }
    } else {
      onResult(res?.message ? 'dismissed' : 'unavailable');
    }
  } catch (error) {
    console.warn('[GamePix] Rewarded ad unavailable', error);
    onResult('unavailable');
  } finally {
    adInFlight = false;
    if (!document.hidden) {
      soundFx.setExternalMute(false);
    }
  }
}
