import { soundFx } from './audio';
import { gameStorageGet, gameStorageSet, getGamePlatform } from './portalEnvironment';

declare global {
  interface Window {
    y8?: { sdk: () => Y8Sdk; emitReadyEvent?: () => void };
  }
}

interface Y8AdInfo {
  breakStatus?: string;
}

interface Y8Sdk {
  init: (app: Record<string, unknown>, ads: Record<string, unknown>) => void;
  showAd: (options: Record<string, unknown>) => Promise<Y8AdInfo>;
  onAuth?: (callback: (user: unknown, error?: unknown) => void) => void;
  login?: () => void;
  saveData?: (options: { key: string; value: string; retries?: boolean }) => Promise<unknown>;
  loadData?: (options: { key: string }) => Promise<string | null>;
}

export type Y8CloudSaveStatus = 'idle' | 'guest' | 'syncing' | 'saved' | 'error';

const CLOUD_SAVE_KEY = 'hero-card-arcade-progress-v1';
const CLOUD_STATS_KEY = 'hero-card-arcade-stats-v1';
const LOCAL_PROGRESS_KEY = 'hero_arcade_progression_v1';
const LOCAL_STATS_KEY = 'hero_arcade_career_stats_v1';
const CLOUD_SAVE_MAX_BYTES = 29 * 1024;
const CLOUD_SAVE_DEBOUNCE_MS = 6500;

let sdk: Y8Sdk | null = null;
let ready = false;
let initStarted = false;
let cloudSaveAuthenticated = false;
let currentCloudStatus: Y8CloudSaveStatus = 'idle';
let cloudSaveTimer: ReturnType<typeof setTimeout> | null = null;
let cloudStatsTimer: ReturnType<typeof setTimeout> | null = null;
let latestCloudSaveValue: string | null = null;
let latestCloudStatsValue: string | null = null;

/** True for dedicated Y8 builds (VITE_GAME_PLATFORM=y8) OR when embedded on y8.com at runtime. */
export function isY8Platform(): boolean {
  return import.meta.env.VITE_GAME_PLATFORM === 'y8' || getGamePlatform() === 'y8';
}

function setCloudStatus(status: Y8CloudSaveStatus): void {
  currentCloudStatus = status;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('y8-cloud-save-status', { detail: { status } }));
  }
}

export function getY8CloudSaveStatus(): Y8CloudSaveStatus {
  return currentCloudStatus;
}

export function getY8AuthState(): boolean {
  return cloudSaveAuthenticated;
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function compactStatsPayload(stats: Record<string, unknown>): string {
  const cloned: Record<string, unknown> = { ...stats };
  let serialized = JSON.stringify(cloned);
  if (byteLength(serialized) <= CLOUD_SAVE_MAX_BYTES) return serialized;
  if (Array.isArray(cloned.recentMatches)) {
    cloned.recentMatches = cloned.recentMatches.slice(0, 8);
  }
  if (Array.isArray(cloned.recordedMatchKeys)) {
    cloned.recordedMatchKeys = cloned.recordedMatchKeys.slice(-20);
  }
  serialized = JSON.stringify(cloned);
  return serialized;
}

export function initY8Ads(): void {
  if (!isY8Platform() || typeof window === 'undefined' || initStarted) return;
  initStarted = true;
  setCloudStatus('guest');

  const initialize = () => {
    if (!window.y8 || sdk) return;
    try {
      sdk = window.y8.sdk();
      sdk.init(
        { appId: '6b28ee8b06530228501d5c79', autoLogin: true },
        {
          gameId: '305345',
          preloadAdBreaks: 'on',
          sound: 'on',
          onReady: () => {
            ready = true;
          },
        }
      );
      sdk.onAuth?.((user, error) => {
        if (error) {
          console.warn('[Y8] Authentication unavailable; local progress remains available', error);
          cloudSaveAuthenticated = false;
          setCloudStatus('guest');
          return;
        }
        cloudSaveAuthenticated = Boolean(user);
        if (cloudSaveAuthenticated) {
          void restoreY8CloudProgress();
        } else {
          setCloudStatus('guest');
        }
      });
    } catch (error) {
      console.warn('[Y8] SDK initialization failed', error);
      setCloudStatus('error');
    }
  };

  window.addEventListener('y8sdk.ready', initialize, { once: true });
  if (window.y8) {
    window.y8.emitReadyEvent?.();
    return;
  }

  const existingScript = document.querySelector<HTMLScriptElement>(
    'script[src*="cdn.y8.com/minimal-sdk"]'
  );
  if (existingScript) {
    return;
  }

  const script = document.createElement('script');
  script.src = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js';
  script.async = true;
  script.onerror = () => {
    console.warn('[Y8] SDK script failed to load; continuing with local save');
    setCloudStatus('guest');
  };
  document.head.appendChild(script);
}

/** Restore Y8 cloud progress and career stats after authentication. Guest/local play remains available. */
async function restoreY8CloudProgress(): Promise<void> {
  if (!sdk?.loadData || !sdk.saveData || !cloudSaveAuthenticated) return;
  setCloudStatus('syncing');

  try {
    const cloudValue = await sdk.loadData({ key: CLOUD_SAVE_KEY });
    if (typeof cloudValue === 'string' && cloudValue.length > 0) {
      const parsed = JSON.parse(cloudValue);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.coins !== 'number' ||
        typeof parsed.xp !== 'number'
      ) {
        throw new Error('Cloud save data has an invalid format');
      }
      // Cloud data is authoritative for an authenticated Y8 profile.
      gameStorageSet(LOCAL_PROGRESS_KEY, JSON.stringify(parsed));
      window.dispatchEvent(new CustomEvent('arcade-progression-updated'));
    } else {
      // First authenticated session: upload the player's existing local progress.
      const localValue = gameStorageGet(LOCAL_PROGRESS_KEY);
      if (localValue && byteLength(localValue) <= CLOUD_SAVE_MAX_BYTES) {
        await sdk.saveData({ key: CLOUD_SAVE_KEY, value: localValue, retries: true });
      }
    }

    // Also restore/seed compact career stats on a dedicated Y8 key.
    try {
      const cloudStats = await sdk.loadData({ key: CLOUD_STATS_KEY });
      if (typeof cloudStats === 'string' && cloudStats.length > 0) {
        const parsedStats = JSON.parse(cloudStats);
        if (parsedStats && typeof parsedStats === 'object') {
          gameStorageSet(LOCAL_STATS_KEY, JSON.stringify(parsedStats));
          window.dispatchEvent(new CustomEvent('career-stats-updated'));
        }
      } else {
        const localStats = gameStorageGet(LOCAL_STATS_KEY);
        if (localStats) {
          const compact = compactStatsPayload(JSON.parse(localStats));
          if (byteLength(compact) <= CLOUD_SAVE_MAX_BYTES) {
            await sdk.saveData({ key: CLOUD_STATS_KEY, value: compact, retries: true });
          }
        }
      }
    } catch (statsErr) {
      console.warn('[Y8] Career stats cloud sync skipped', statsErr);
    }

    setCloudStatus('saved');
  } catch (error) {
    console.warn('[Y8] Cloud restore failed; continuing with local progress', error);
    setCloudStatus('error');
  }
}

/** Debounced cloud save for Arcade Progression. Y8 requires authentication and limits each value to 30 KB. */
export function saveY8CloudProgress(data: unknown): void {
  if (!isY8Platform() || !cloudSaveAuthenticated || !sdk?.saveData) return;
  try {
    const value = JSON.stringify(data);
    if (!value || byteLength(value) > CLOUD_SAVE_MAX_BYTES) {
      console.warn('[Y8] Cloud save skipped: payload exceeds the 30 KB limit');
      setCloudStatus('error');
      return;
    }
    latestCloudSaveValue = value;
    if (cloudSaveTimer) clearTimeout(cloudSaveTimer);
    cloudSaveTimer = setTimeout(async () => {
      const payload = latestCloudSaveValue;
      if (!payload || !sdk?.saveData || !cloudSaveAuthenticated) return;
      setCloudStatus('syncing');
      try {
        await sdk.saveData({ key: CLOUD_SAVE_KEY, value: payload, retries: true });
        setCloudStatus('saved');
      } catch (error) {
        console.warn('[Y8] Cloud save failed; local progress is preserved', error);
        setCloudStatus('error');
      }
    }, CLOUD_SAVE_DEBOUNCE_MS);
  } catch (error) {
    console.warn('[Y8] Could not prepare cloud save', error);
  }
}

/** Debounced cloud save for Career Stats on a separate Y8 key. */
export function saveY8CloudStats(stats: Record<string, unknown>): void {
  if (!isY8Platform() || !cloudSaveAuthenticated || !sdk?.saveData) return;
  try {
    const value = compactStatsPayload(stats);
    if (!value || byteLength(value) > CLOUD_SAVE_MAX_BYTES) {
      console.warn('[Y8] Career stats cloud save skipped: payload exceeds the 30 KB limit');
      return;
    }
    latestCloudStatsValue = value;
    if (cloudStatsTimer) clearTimeout(cloudStatsTimer);
    cloudStatsTimer = setTimeout(async () => {
      const payload = latestCloudStatsValue;
      if (!payload || !sdk?.saveData || !cloudSaveAuthenticated) return;
      try {
        await sdk.saveData({ key: CLOUD_STATS_KEY, value: payload, retries: true });
      } catch (error) {
        console.warn('[Y8] Career stats cloud save failed; local stats preserved', error);
      }
    }, CLOUD_SAVE_DEBOUNCE_MS);
  } catch (error) {
    console.warn('[Y8] Could not prepare career stats cloud save', error);
  }
}

export function isY8CloudSaveAvailable(): boolean {
  return isY8Platform() && ready && cloudSaveAuthenticated && Boolean(sdk?.saveData && sdk?.loadData);
}

export function promptY8Login(): void {
  if (isY8Platform() && sdk?.login) {
    try {
      sdk.login();
    } catch (error) {
      console.warn('[Y8] Login prompt unavailable', error);
    }
  }
}

function adLifecycle() {
  return {
    beforeAd: () => soundFx.setExternalMute(true),
    afterAd: () => soundFx.setExternalMute(false),
  };
}

export async function requestY8Interstitial(
  name: string,
  type: 'start' | 'next' | 'browse' = 'start'
): Promise<void> {
  if (!isY8Platform() || !sdk || !ready) return;
  try {
    await sdk.showAd({
      type,
      name,
      ...adLifecycle(),
      adBreakDone: (info: Y8AdInfo) => console.info('[Y8] Ad break:', info?.breakStatus),
    });
  } catch (error) {
    soundFx.setExternalMute(false);
    console.warn('[Y8] Interstitial unavailable', error);
  }
}

export async function requestY8RewardedCoins(
  onResult: (result: 'rewarded' | 'unavailable' | 'dismissed') => void
): Promise<void> {
  if (!isY8Platform() || !sdk || !ready) {
    onResult('unavailable');
    return;
  }
  let completed = false;
  let reported = false;
  const report = (result: 'rewarded' | 'unavailable' | 'dismissed') => {
    if (reported) return;
    reported = true;
    onResult(result);
  };
  try {
    await sdk.showAd({
      type: 'reward',
      name: 'arcade-bonus-coins',
      ...adLifecycle(),
      beforeReward: (showAd: () => void) => showAd(),
      adViewed: () => {
        if (completed) return;
        completed = true;
        try {
          const raw = gameStorageGet(LOCAL_PROGRESS_KEY);
          const data = raw ? JSON.parse(raw) : null;
          if (!data || typeof data.coins !== 'number') {
            throw new Error('Progression data unavailable');
          }
          data.coins += 250;
          gameStorageSet(LOCAL_PROGRESS_KEY, JSON.stringify(data));
          saveY8CloudProgress(data);
          window.dispatchEvent(new CustomEvent('arcade-progression-updated'));
          report('rewarded');
        } catch (error) {
          console.warn('[Y8] Reward could not be saved', error);
          report('unavailable');
        }
      },
      adDismissed: () => {
        if (!completed) report('dismissed');
      },
      adBreakDone: (info: Y8AdInfo) => {
        if (!completed && info?.breakStatus !== 'viewed') report('unavailable');
      },
    });
  } catch (error) {
    console.warn('[Y8] Rewarded ad unavailable', error);
    report('unavailable');
  }
}
