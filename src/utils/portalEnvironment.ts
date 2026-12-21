/** Portal/environment helpers and resilient browser-local storage. */

const WEB_PORTAL_HOST_PATTERNS = [
  '1001juegos.', 'speelspelletjes.', 'poki.', 'gamedistribution.',
  'gamepix.', 'itch.io', 'itch.zone', 'newgrounds.', 'kongregate.',
  'y8.com', 'lagged.com', 'msn.com',
];

/** Read an invite or launch parameter passed in the page URL. */
export function getInviteQueryParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = new URLSearchParams(window.location.search).get(key);
    return value?.trim() || null;
  } catch {
    return null;
  }
}

export type GamePlatform = 'website' | 'y8' | 'gamepix' | 'other-portal';

/** Detect the publishing environment from the current host or embedding portal. */
export function getGamePlatform(): GamePlatform {
  // Dedicated portal builds can pin their platform at compile time. This is
  // more reliable than iframe referrer detection, which portals may suppress.
  const configuredPlatform = (import.meta.env.VITE_GAME_PLATFORM || '').toLowerCase();
  if (configuredPlatform === 'y8' || configuredPlatform === 'gamepix' || configuredPlatform === 'website') {
    return configuredPlatform as GamePlatform;
  }
  if (typeof window === 'undefined') return 'website';
  const host = (window.location.hostname || '').toLowerCase();
  let referrerHost = '';
  try { referrerHost = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''; } catch { /* ignore malformed referrer */ }
  const hosts = [host, referrerHost];
  const matchesDomain = (candidate: string, domain: string) => candidate === domain || candidate.endsWith(`.${domain}`);
  if (hosts.some(candidate => matchesDomain(candidate, 'y8.com') || matchesDomain(candidate, 'y8games.com'))) return 'y8';
  if (hosts.some(candidate => matchesDomain(candidate, 'gamepix.com'))) return 'gamepix';
  if (WEB_PORTAL_HOST_PATTERNS.some(pattern => hosts.some(candidate => candidate.includes(pattern)))) return 'other-portal';
  return 'website';
}

/** True when embedded on a supported web-game portal. */
export function isWebGamePortalHost(): boolean {
  return getGamePlatform() !== 'website';
}

/** Local-network discovery is reserved for the standalone website / app experience. */
export function isLocalWifiModeAvailable(): boolean {
  return getGamePlatform() === 'website';
}

/** Hide native-app sharing/install controls in browser game builds. */
export function shouldHideApkShareUi(): boolean {
  return true;
}

/** Browser-local persistence; portal-specific cloud saves are integrated separately per platform. */
export function gameStorageGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage.getItem(key); } catch { return null; }
}

export function gameStorageSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(key, value); } catch { /* storage may be unavailable */ }
}

export function gameStorageRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.removeItem(key); } catch { /* storage may be unavailable */ }
}
