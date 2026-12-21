import { gameStorageGet, gameStorageRemove, gameStorageSet } from './portalEnvironment';

export type SaveableGameId = 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';

export interface SavedGameEnvelope<T = any> {
  game: SaveableGameId;
  savedAt: number;
  summary: string;
  summaryText: string;
  state: T;
}

const STORAGE_KEYS: Record<SaveableGameId, string> = {
  COLOR_CLASH: 'hero_arcade_saved_color_clash_v1',
  'STAY_ALIVE': 'hero_arcade_saved_stay_alive_v1',
  FIVE_IN_A_ROW: 'hero_arcade_saved_five_in_a_row_v1',
  DONKEY: 'hero_arcade_saved_donkey_v1',
};

export function saveSoloGameState<T>(
  game: SaveableGameId,
  state: T,
  summaryText: string
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const payload: SavedGameEnvelope<T> = {
      game,
      savedAt: Date.now(),
      summary: summaryText,
      summaryText,
      state,
    };
    gameStorageSet(STORAGE_KEYS[game], JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('saved-games-updated', { detail: { game } }));
    return true;
  } catch {
    return false;
  }
}

export function loadSoloGameState<T = any>(
  game: SaveableGameId
): SavedGameEnvelope<T> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = gameStorageGet(STORAGE_KEYS[game]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGameEnvelope<T>;
    if (!parsed || !parsed.state) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSoloGameState(game: SaveableGameId): void {
  if (typeof window === 'undefined') return;
  try {
    gameStorageRemove(STORAGE_KEYS[game]);
    window.dispatchEvent(new CustomEvent('saved-games-updated', { detail: { game } }));
  } catch {
    // ignore
  }
}

export function getAllSavedSoloGames(): Partial<Record<SaveableGameId, SavedGameEnvelope>> {
  const out: Partial<Record<SaveableGameId, SavedGameEnvelope>> = {};
  for (const game of ['COLOR_CLASH', 'STAY_ALIVE', 'FIVE_IN_A_ROW', 'DONKEY'] as SaveableGameId[]) {
    const loaded = loadSoloGameState(game);
    if (loaded) {
      out[game] = loaded;
    }
  }
  return out;
}

export function formatSavedTimeAgo(timestamp: number): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}
