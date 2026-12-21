import { soundFx } from './audio';
import { gameStorageGet, gameStorageSet } from './portalEnvironment';

declare global { interface Window { y8?: { sdk: () => Y8Sdk; emitReadyEvent?: () => void }; } }
interface Y8AdInfo { breakStatus?: string }
interface Y8Sdk {
  init: (app: Record<string, unknown>, ads: Record<string, unknown>) => void;
  showAd: (options: Record<string, unknown>) => Promise<Y8AdInfo>;
  onAuth?: (callback: (user: unknown, error?: unknown) => void) => void;
  login?: () => void;
  saveData?: (options: { key: string; value: string; retries?: boolean }) => Promise<unknown>;
  loadData?: (options: { key: string }) => Promise<string | null>;
}


let sdk: Y8Sdk | null = null;
let ready = false;
let initStarted = false;
let cloudSaveAuthenticated = false;
let cloudSaveTimer: ReturnType<typeof setTimeout> | null = null;
let latestCloudSaveValue: string | null = null;
const CLOUD_SAVE_KEY = 'hero-card-arcade-progress-v1';
const LOCAL_PROGRESS_KEY = 'hero_arcade_progression_v1';
const CLOUD_SAVE_MAX_BYTES = 29 * 1024;
const isY8Build = import.meta.env.VITE_GAME_PLATFORM === 'y8';

export function initY8Ads(): void {
  if (!isY8Build || typeof window === 'undefined' || initStarted) return;
  initStarted = true;
  const initialize = () => {
    if (!window.y8 || sdk) return;
    try {
      sdk = window.y8.sdk();
      sdk.init({ appId: '6b28ee8b06530228501d5c79', autoLogin: true }, {
        gameId: '305345', preloadAdBreaks: 'on', sound: 'on', onReady: () => { ready = true; },
      });
      sdk.onAuth?.((user, error) => {
        if (error) {
          console.warn('[Y8] Authentication unavailable; local progress remains available', error);
          cloudSaveAuthenticated = false;
          window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'guest' } }));
          return;
        }
        cloudSaveAuthenticated = Boolean(user);
        if (cloudSaveAuthenticated) void restoreY8CloudProgress();
        else window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'guest' } }));
      });
    } catch (error) { console.warn('[Y8] SDK initialization failed', error); }
  };
  window.addEventListener('y8sdk.ready', initialize, { once: true });
  if (window.y8) {
    // SDK script may already be present; re-emit readiness instead of racing init.
    window.y8.emitReadyEvent?.();
    return;
  }
  const script = document.createElement('script');
  script.src = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js';
  script.async = true;
  script.onerror = () => console.warn('[Y8] SDK script failed to load');
  document.head.appendChild(script);
  // The async CDN script may have fired its ready event before our listener.
  if (window.y8?.emitReadyEvent) window.y8.emitReadyEvent();
}

/** Restore Y8 cloud progress after the player is authenticated. Guest/local play remains available. */
async function restoreY8CloudProgress(): Promise<void> {
  if (!sdk?.loadData || !sdk.saveData || !cloudSaveAuthenticated) return;
  window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'syncing' } }));
  try {
    const cloudValue = await sdk.loadData({ key: CLOUD_SAVE_KEY });
    if (typeof cloudValue === 'string' && cloudValue.length > 0) {
      const parsed = JSON.parse(cloudValue);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.coins !== 'number' || typeof parsed.xp !== 'number') {
        throw new Error('Cloud save data has an invalid format');
      }
      // Cloud data is authoritative for an authenticated Y8 profile.
      gameStorageSet(LOCAL_PROGRESS_KEY, JSON.stringify(parsed));
      window.dispatchEvent(new CustomEvent('arcade-progression-updated'));
      window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'saved' } }));
      return;
    }
    // First authenticated session: upload the player's existing local progress.
    const localValue = gameStorageGet(LOCAL_PROGRESS_KEY);
    if (localValue) {
      await sdk.saveData({ key: CLOUD_SAVE_KEY, value: localValue, retries: true });
    }
    window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'saved' } }));
  } catch (error) {
    console.warn('[Y8] Cloud restore failed; continuing with local progress', error);
    window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'error' } }));
  }
}

/** Debounced cloud save. Y8 requires authentication and limits each value to 30 KB. */
export function saveY8CloudProgress(data: unknown): void {
  if (!isY8Build || !cloudSaveAuthenticated || !sdk?.saveData) return;
  try {
    const value = JSON.stringify(data);
    if (!value || new TextEncoder().encode(value).byteLength > CLOUD_SAVE_MAX_BYTES) {
      console.warn('[Y8] Cloud save skipped: payload exceeds the 30 KB limit');
      window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'error' } }));
      return;
    }
    latestCloudSaveValue = value;
    if (cloudSaveTimer) clearTimeout(cloudSaveTimer);
    cloudSaveTimer = setTimeout(async () => {
      const payload = latestCloudSaveValue;
      if (!payload || !sdk?.saveData || !cloudSaveAuthenticated) return;
      window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'syncing' } }));
      try {
        await sdk.saveData({ key: CLOUD_SAVE_KEY, value: payload, retries: true });
        window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'saved' } }));
      } catch (error) {
        console.warn('[Y8] Cloud save failed; local progress is preserved', error);
        window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status: 'error' } }));
      }
    }, 6500);
  } catch (error) {
    console.warn('[Y8] Could not prepare cloud save', error);
  }
}

export function isY8CloudSaveAvailable(): boolean {
  return isY8Build && ready && cloudSaveAuthenticated && Boolean(sdk?.saveData && sdk?.loadData);
}

export function promptY8Login(): void {
  if (isY8Build && sdk?.login) sdk.login();
}

function adLifecycle() {
  return { beforeAd: () => soundFx.setExternalMute(true), afterAd: () => soundFx.setExternalMute(false) };
}

export async function requestY8Interstitial(name: string, type: 'start' | 'next' | 'browse' = 'start'): Promise<void> {
  if (!isY8Build || !sdk || !ready) return;
  try { await sdk.showAd({ type, name, ...adLifecycle(), adBreakDone: (info: Y8AdInfo) => console.info('[Y8] Ad break:', info?.breakStatus) }); }
  catch (error) { soundFx.setExternalMute(false); console.warn('[Y8] Interstitial unavailable', error); }
}

export async function requestY8RewardedCoins(onResult: (result: 'rewarded' | 'unavailable' | 'dismissed') => void): Promise<void> {
  if (!isY8Build || !sdk || !ready) { onResult('unavailable'); return; }
  let completed = false;
  let reported = false;
  const report = (result: 'rewarded' | 'unavailable' | 'dismissed') => { if (reported) return; reported = true; onResult(result); };
  try {
    await sdk.showAd({
      type: 'reward', name: 'arcade-bonus-coins', ...adLifecycle(),
      beforeReward: (showAd: () => void) => showAd(),
      adViewed: () => {
        if (completed) return; completed = true;
        const key = 'hero_arcade_progression_v1';
        try {
          const raw = gameStorageGet(key);
          const data = raw ? JSON.parse(raw) : null;
          if (!data || typeof data.coins !== 'number') throw new Error('Progression data unavailable');
          data.coins += 250;
          gameStorageSet(key, JSON.stringify(data));
          saveY8CloudProgress(data);
          window.dispatchEvent(new CustomEvent('arcade-progression-updated'));
          report('rewarded');
        } catch (error) { console.warn('[Y8] Reward could not be saved', error); report('unavailable'); }
      },
      adDismissed: () => { if (!completed) report('dismissed'); },
      adBreakDone: (info: Y8AdInfo) => { if (!completed && info?.breakStatus !== 'viewed') report('unavailable'); },
    });
  } catch (error) { console.warn('[Y8] Rewarded ad unavailable', error); report('unavailable'); }
}
