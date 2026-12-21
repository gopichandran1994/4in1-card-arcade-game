import { useEffect, useState } from 'react';
import {
  gameStorageGet,
  gameStorageSet,
} from './portalEnvironment';

const CHAT_ENABLED_STORAGE_KEY = 'hero_arcade_chat_enabled_v1';

/**
 * Returns whether in-game chat & floating emoji/chat popups are enabled (defaults to true,
 * unless disabled by the player or locked off by platform policy).
 */
export function getInGameChatEnabled(): boolean {
  const raw = gameStorageGet(CHAT_ENABLED_STORAGE_KEY);
  if (raw === 'false' || raw === '0') return false;
  return true;
}

/**
 * Persists the player's In-Game Chat preference and notifies all mounted components immediately.
 */
export function setInGameChatEnabled(enabled: boolean): void {
  gameStorageSet(CHAT_ENABLED_STORAGE_KEY, enabled ? 'true' : 'false');
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('arcade-chat-setting-updated', { detail: { enabled } })
      );
    } catch {
      // ignore
    }
  }
}

/**
 * React hook returning whether chat is forcibly locked off by platform policy.
 */
export function usePlatformChatLocked(): boolean {
  return false;
}

/**
 * React hook keeping any UI toggle or InGameChatBox synchronized with the global chat preference.
 */
export function useInGameChatEnabled(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(() => getInGameChatEnabled());

  useEffect(() => {
    const sync = () => setEnabled(getInGameChatEnabled());
    window.addEventListener('arcade-chat-setting-updated', sync);
    return () => {
      window.removeEventListener('arcade-chat-setting-updated', sync);
    };
  }, []);

  const update = (next: boolean) => {
    setEnabled(next);
    setInGameChatEnabled(next);
  };

  return [enabled, update];
}
