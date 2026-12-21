import { processMatchProgression } from './arcadeProgressionManager';
import { saveY8CloudStats } from './y8Ads';
import {
  gameStorageGet,
  gameStorageSet,
} from './portalEnvironment';

export type CareerGameId = 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';
export type CareerModeId = 'SOLO' | 'TEAM_2V2' | 'WIFI_LOCAL' | 'ONLINE';

export interface GameStatEntry {
  gamesPlayed: number;
  wins: number;
  losses: number;
  currentWinStreak: number;
  bestWinStreak: number;
  lastPlayedAt: number | null;
}

export interface ModeStatEntry {
  gamesPlayed: number;
  wins: number;
}

export interface CareerMatchHistoryItem {
  id: string;
  game: CareerGameId;
  mode: CareerModeId;
  modeLabel: string;
  won: boolean;
  detail: string;
  timestamp: number;
}

export interface CareerStatsData {
  totalGamesPlayed: number;
  totalWins: number;
  totalLosses: number;
  currentWinStreak: number;
  bestWinStreak: number;
  lastPlayedAt: number | null;
  byGame: Record<CareerGameId, GameStatEntry>;
  byMode: Record<CareerModeId, ModeStatEntry>;
  recentMatches: CareerMatchHistoryItem[];
  recordedMatchKeys: string[];
}

const STORAGE_KEY = 'hero_arcade_career_stats_v1';

export const GAME_LABELS: Record<CareerGameId, string> = {
  COLOR_CLASH: 'Color Clash',
  'STAY_ALIVE': 'Stay Alive',
  FIVE_IN_A_ROW: '5-in-a-Row',
  DONKEY: 'Donkey Clash',
};

export const MODE_LABELS: Record<CareerModeId, string> = {
  SOLO: 'Solo vs. AI Bots',
  TEAM_2V2: '2 vs. 2 Team Clash',
  WIFI_LOCAL: 'Local Wi-Fi Multiplayer',
  ONLINE: 'Online Multiplayer Rooms',
};

function createEmptyGameStat(): GameStatEntry {
  return {
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    currentWinStreak: 0,
    bestWinStreak: 0,
    lastPlayedAt: null,
  };
}

export function createDefaultCareerStats(): CareerStatsData {
  return {
    totalGamesPlayed: 0,
    totalWins: 0,
    totalLosses: 0,
    currentWinStreak: 0,
    bestWinStreak: 0,
    lastPlayedAt: null,
    byGame: {
      COLOR_CLASH: createEmptyGameStat(),
      'STAY_ALIVE': createEmptyGameStat(),
      FIVE_IN_A_ROW: createEmptyGameStat(),
      DONKEY: createEmptyGameStat(),
    },
    byMode: {
      SOLO: { gamesPlayed: 0, wins: 0 },
      TEAM_2V2: { gamesPlayed: 0, wins: 0 },
      WIFI_LOCAL: { gamesPlayed: 0, wins: 0 },
      ONLINE: { gamesPlayed: 0, wins: 0 },
    },
    recentMatches: [],
    recordedMatchKeys: [],
  };
}

export function loadCareerStats(): CareerStatsData {
  if (typeof window === 'undefined') return createDefaultCareerStats();
  try {
    const raw = gameStorageGet(STORAGE_KEY);
    if (!raw) return createDefaultCareerStats();
    const parsed = JSON.parse(raw) as Partial<CareerStatsData>;
    const defaults = createDefaultCareerStats();
    return {
      totalGamesPlayed: parsed.totalGamesPlayed ?? 0,
      totalWins: parsed.totalWins ?? 0,
      totalLosses: parsed.totalLosses ?? 0,
      currentWinStreak: parsed.currentWinStreak ?? 0,
      bestWinStreak: parsed.bestWinStreak ?? 0,
      lastPlayedAt: parsed.lastPlayedAt ?? null,
      byGame: {
        COLOR_CLASH: { ...defaults.byGame.COLOR_CLASH, ...(parsed.byGame?.COLOR_CLASH || {}) },
        'STAY_ALIVE': { ...defaults.byGame['STAY_ALIVE'], ...(parsed.byGame?.['STAY_ALIVE'] || {}) },
        FIVE_IN_A_ROW: { ...defaults.byGame.FIVE_IN_A_ROW, ...(parsed.byGame?.FIVE_IN_A_ROW || {}) },
        DONKEY: { ...defaults.byGame.DONKEY, ...(parsed.byGame?.DONKEY || {}) },
      },
      byMode: {
        SOLO: { ...defaults.byMode.SOLO, ...(parsed.byMode?.SOLO || {}) },
        TEAM_2V2: { ...defaults.byMode.TEAM_2V2, ...(parsed.byMode?.TEAM_2V2 || {}) },
        WIFI_LOCAL: { ...defaults.byMode.WIFI_LOCAL, ...(parsed.byMode?.WIFI_LOCAL || {}) },
        ONLINE: { ...defaults.byMode.ONLINE, ...(parsed.byMode?.ONLINE || {}) },
      },
      recentMatches: Array.isArray(parsed.recentMatches) ? parsed.recentMatches.slice(0, 15) : [],
      recordedMatchKeys: Array.isArray(parsed.recordedMatchKeys)
        ? parsed.recordedMatchKeys.slice(-40)
        : [],
    };
  } catch {
    return createDefaultCareerStats();
  }
}

function saveCareerStats(stats: CareerStatsData): void {
  if (typeof window === 'undefined') return;
  try {
    gameStorageSet(STORAGE_KEY, JSON.stringify(stats));
    saveY8CloudStats(stats as unknown as Record<string, unknown>);
    window.dispatchEvent(new CustomEvent('career-stats-updated'));
  } catch {
    // ignore storage quota errors
  }
}

export interface RecordCareerMatchInput {
  matchKey: string;
  game: CareerGameId;
  mode: CareerModeId;
  modeLabel?: string;
  won: boolean;
  detail: string;
}

export function recordCareerMatchResult(input: RecordCareerMatchInput): CareerStatsData {
  const stats = loadCareerStats();

  // Deduplicate so repeated renders or socket state updates never record the same finished match twice
  if (input.matchKey && stats.recordedMatchKeys.includes(input.matchKey)) {
    return stats;
  }

  const now = Date.now();
  stats.totalGamesPlayed += 1;
  stats.lastPlayedAt = now;

  if (input.won) {
    stats.totalWins += 1;
    stats.currentWinStreak += 1;
    if (stats.currentWinStreak > stats.bestWinStreak) {
      stats.bestWinStreak = stats.currentWinStreak;
    }
  } else {
    stats.totalLosses += 1;
    stats.currentWinStreak = 0;
  }

  const gameEntry = stats.byGame[input.game] || createEmptyGameStat();
  gameEntry.gamesPlayed += 1;
  gameEntry.lastPlayedAt = now;
  if (input.won) {
    gameEntry.wins += 1;
    gameEntry.currentWinStreak += 1;
    if (gameEntry.currentWinStreak > gameEntry.bestWinStreak) {
      gameEntry.bestWinStreak = gameEntry.currentWinStreak;
    }
  } else {
    gameEntry.losses += 1;
    gameEntry.currentWinStreak = 0;
  }
  stats.byGame[input.game] = gameEntry;

  const modeEntry = stats.byMode[input.mode] || { gamesPlayed: 0, wins: 0 };
  modeEntry.gamesPlayed += 1;
  if (input.won) {
    modeEntry.wins += 1;
  }
  stats.byMode[input.mode] = modeEntry;

  const historyItem: CareerMatchHistoryItem = {
    id: `match_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: input.game,
    mode: input.mode,
    modeLabel: input.modeLabel || MODE_LABELS[input.mode],
    won: input.won,
    detail: input.detail,
    timestamp: now,
  };

  stats.recentMatches = [historyItem, ...stats.recentMatches].slice(0, 15);
  if (input.matchKey) {
    stats.recordedMatchKeys = [...stats.recordedMatchKeys.slice(-39), input.matchKey];
  }

  saveCareerStats(stats);

  // Award Arcade Coins, XP, Daily Quests, Boss Ladder victory, and Confetti FX
  try {
    processMatchProgression({
      game: input.game,
      mode: input.mode,
      won: input.won,
    });
  } catch {
    // non-fatal
  }

  return stats;
}

export function resetCareerStats(): CareerStatsData {
  const empty = createDefaultCareerStats();
  saveCareerStats(empty);
  return empty;
}

export function getFavoriteGame(stats: CareerStatsData): {
  game: CareerGameId | null;
  label: string;
  gamesPlayed: number;
  winRate: number;
} {
  const entries = (Object.keys(stats.byGame) as CareerGameId[])
    .map(g => ({
      game: g,
      ...stats.byGame[g],
    }))
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed || b.wins - a.wins);

  const top = entries[0];
  if (!top || top.gamesPlayed === 0) {
    return {
      game: null,
      label: 'No games completed yet',
      gamesPlayed: 0,
      winRate: 0,
    };
  }
  return {
    game: top.game,
    label: GAME_LABELS[top.game],
    gamesPlayed: top.gamesPlayed,
    winRate: Math.round((top.wins / top.gamesPlayed) * 100),
  };
}

export function getFavoriteGameMode(stats: CareerStatsData): {
  mode: CareerModeId | null;
  label: string;
  gamesPlayed: number;
  winRate: number;
} {
  const entries = (Object.keys(stats.byMode) as CareerModeId[])
    .map(m => ({
      mode: m,
      ...stats.byMode[m],
    }))
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed || b.wins - a.wins);

  const top = entries[0];
  if (!top || top.gamesPlayed === 0) {
    return {
      mode: null,
      label: 'No mode played yet',
      gamesPlayed: 0,
      winRate: 0,
    };
  }
  return {
    mode: top.mode,
    label: MODE_LABELS[top.mode],
    gamesPlayed: top.gamesPlayed,
    winRate: Math.round((top.wins / top.gamesPlayed) * 100),
  };
}
