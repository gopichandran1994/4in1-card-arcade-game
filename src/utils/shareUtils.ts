/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Returns the public, unauthenticated URL suitable for sharing with friends,
 * testing on external mobile devices, and using with external crawlers like PWABuilder.
 * 
 * In Google AI Studio:
 * - `ais-dev-...` is the private developer sandbox, protected by Google Auth (only the creator can open it).
 * - `ais-pre-...` is the public Shared App URL, accessible to anyone worldwide without authentication.
 */
export const DEFAULT_CLOUD_SERVER_URL =
  'https://ais-pre-zwn4hzvfzuji7lqdye5ivy-277231328882.asia-northeast1.run.app';

const CUSTOM_WIFI_SERVER_STORAGE_KEY = 'custom_wifi_server_url';

/**
 * Detects whether the app is running inside a standalone Capacitor/Cordova Android APK
 * or local file WebView where window.location.origin is `https://localhost` (no port) or `file://`.
 */
export function isStandaloneApkOrFile(): boolean {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname, port } = window.location;
  if (protocol === 'capacitor:' || protocol === 'file:' || protocol === 'app:') {
    return true;
  }
  // Capacitor Android serves bundled assets from https://localhost or http://localhost with port === ''
  if ((hostname === 'localhost' || hostname === '127.0.0.1') && !port) {
    return true;
  }
  return false;
}

export function getCustomWifiServerUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (localStorage.getItem(CUSTOM_WIFI_SERVER_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setCustomWifiServerUrl(rawUrl: string): string {
  if (typeof window === 'undefined') return '';
  let cleaned = (rawUrl || '').trim().replace(/\/+$/, '');
  if (cleaned && !/^https?:\/\//i.test(cleaned)) {
    cleaned = `http://${cleaned}`;
  }
  try {
    if (cleaned) {
      localStorage.setItem(CUSTOM_WIFI_SERVER_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(CUSTOM_WIFI_SERVER_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('wifi-server-url-changed', { detail: cleaned }));
  return cleaned;
}

/**
 * Returns the backend server base URL for Socket.IO and REST calls.
 * - If the user configured a custom Local Wi-Fi LAN IP (e.g. http://192.168.1.5:3000), uses that.
 * - If running inside a standalone Android APK (Option C / Capacitor), automatically uses DEFAULT_CLOUD_SERVER_URL
 *   so Local Wi-Fi Multiplayer and Online Rooms work inside the APK!
 * - Otherwise returns undefined so standard web browsers use same-origin.
 */
export function getSocketServerUrl(): string | undefined {
  const custom = getCustomWifiServerUrl();
  if (custom) return custom;
  const envUrl = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_MULTIPLAYER_SERVER_URL || ''
  ).trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  return undefined;
}

export function getApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const serverBase = getSocketServerUrl();
  return serverBase ? `${serverBase}${cleanPath}` : cleanPath;
}

export function getPublicAppUrl(suffix: string = ''): string {
  if (typeof window === 'undefined') return '';

  const custom = getCustomWifiServerUrl();
  let origin = custom || (isStandaloneApkOrFile() ? DEFAULT_CLOUD_SERVER_URL : window.location.origin);

  // Automatically convert private dev sandbox origin to public shared preview origin
  if (origin.includes('ais-dev-')) {
    origin = origin.replace('ais-dev-', 'ais-pre-');
  }

  // Ensure clean suffix concatenation
  const cleanSuffix = suffix.startsWith('/') || suffix.startsWith('?') ? suffix : `/${suffix}`;
  return `${origin}${cleanSuffix === '/' ? '' : cleanSuffix}`;
}

export function isDevSandboxUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.origin.includes('ais-dev-');
}

