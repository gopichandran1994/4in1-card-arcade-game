import confetti from 'canvas-confetti';
import { CareerGameId, CareerModeId } from './careerStatsManager';
import { gameStorageGet, gameStorageSet } from './portalEnvironment';
import { saveY8CloudProgress } from './y8Ads';

export interface DailyQuestItem {
  id: string;
  game: CareerGameId;
  title: string;
  description: string;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardXp: number;
  claimed: boolean;
}

export interface BossStageConfig {
  stage: number;
  id: string;
  name: string;
  title: string;
  avatarEmoji: string;
  game: CareerGameId;
  difficultyLabel: string;
  taunt: string;
  rewardCoins: number;
  rewardXp: number;
  unlockTitle: string;
}

export interface ShopCosmeticItem {
  id: string;
  category: 'frame' | 'table' | 'confetti' | 'title';
  name: string;
  description: string;
  icon: string;
  priceCoins: number;
  previewBadge: string;
}

export interface MatchRewardNotification {
  id: string;
  coinsEarned: number;
  xpEarned: number;
  leveledUp: boolean;
  newLevel: number;
  bossDefeatedName: string | null;
  questsCompletedCount: number;
}

export interface LevelUpEventPayload {
  id: string;
  previousLevel: number;
  newLevel: number;
  previousRankName: string;
  newRankName: string;
  newRankBadge: string;
  rankPromoted: boolean;
  xpEarned: number;
  bonusCoins: number;
  previousProgressPercent: number;
  newProgressPercent: number;
  currentLevelXp: number;
  nextLevelXp: number;
  totalXp: number;
  sourceLabel: string;
  delayMs?: number;
  isPreview?: boolean;
}

export interface ArcadeProgressionData {
  coins: number;
  xp: number;
  // 7-day login streak
  loginStreak: number;
  lastLoginClaimDate: string | null;
  // Daily Lucky Card Flip
  lastLuckyFlipDate: string | null;
  lastLuckyFlipReward: string | null;
  // Daily Quests (reset every calendar day YYYY-MM-DD)
  questDate: string;
  dailyQuests: DailyQuestItem[];
  grandSlamChestClaimed: boolean;
  // 10-Stage Boss Ladder
  highestBossDefeated: number;
  activeBossStage: number;
  claimedBossStages: number[];
  // Cosmetics & Titles
  ownedItemIds: string[];
  unlockedAvatarIds: string[];
  equippedProfileAvatarId: string;
  equippedFrameId: string;
  equippedTableId: string;
  equippedConfettiId: string;
  equippedTitle: string;
  unlockedTitles: string[];
}

export const FREE_STARTER_AVATAR_IDS = ['alex', 'mia', 'ryan', 'evelyn', 'comic_ace_sparks'];

const STORAGE_KEY = 'hero_arcade_progression_v1';

export const LOGIN_STREAK_REWARDS: Array<{
  day: number;
  coins: number;
  xp: number;
  label: string;
  icon: string;
}> = [
  { day: 1, coins: 100, xp: 50, label: 'Starter Pouch', icon: '🪙' },
  { day: 2, coins: 150, xp: 75, label: 'Dealer Bonus', icon: '🃏' },
  { day: 3, coins: 225, xp: 100, label: 'Triple Stack', icon: '🔥' },
  { day: 4, coins: 300, xp: 125, label: 'Royal Vault', icon: '💎' },
  { day: 5, coins: 400, xp: 175, label: 'High Roller', icon: '👑' },
  { day: 6, coins: 500, xp: 225, label: 'Champion Chest', icon: '⚡' },
  { day: 7, coins: 800, xp: 400, label: 'Grand Jackpot', icon: '🏆' },
];

export const BOSS_LADDER_STAGES: BossStageConfig[] = [
  {
    stage: 1,
    id: 'boss_1_gus',
    name: 'Rookie Gus',
    title: 'Street Card Hustler',
    avatarEmoji: '🧢',
    game: 'COLOR_CLASH',
    difficultyLabel: 'Color Clash · Stage 1',
    taunt: '"Think you can call Last Call faster than me? Bring it on!"',
    rewardCoins: 200,
    rewardXp: 120,
    unlockTitle: 'Color Outlaw',
  },
  {
    stage: 2,
    id: 'boss_2_vee',
    name: 'Sparky Vee',
    title: 'Count-to-21 Trickster',
    avatarEmoji: '⚡',
    game: 'STAY_ALIVE',
    difficultyLabel: 'Stay Alive · Stage 2',
    taunt: '"One Bomb card and your A-L-I-V-E letters are history!"',
    rewardCoins: 250,
    rewardXp: 150,
    unlockTitle: '21 Survivor',
  },
  {
    stage: 3,
    id: 'boss_3_zap',
    name: 'Captain Zap',
    title: 'Board Grid Commander',
    avatarEmoji: '🦸‍♂️',
    game: 'FIVE_IN_A_ROW',
    difficultyLabel: '5-in-a-Row · Stage 3',
    taunt: '"My Two-Eyed Jacks control every corner of this 10x10 board!"',
    rewardCoins: 300,
    rewardXp: 180,
    unlockTitle: 'Jack Sniper',
  },
  {
    stage: 4,
    id: 'boss_4_mavis',
    name: 'Mavis the Swift',
    title: 'Suit-Shedding Phantom',
    avatarEmoji: '🦇',
    game: 'DONKEY',
    difficultyLabel: 'Donkey Clash · Stage 4',
    taunt: '"Watch out for my cutting cards—I never finish last!"',
    rewardCoins: 350,
    rewardXp: 200,
    unlockTitle: 'Donkey Dodger',
  },
  {
    stage: 5,
    id: 'boss_5_viper',
    name: 'Blaze Viper',
    title: 'Wild Draw Four Menace',
    avatarEmoji: '🐍',
    game: 'COLOR_CLASH',
    difficultyLabel: 'Color Clash · Stage 5',
    taunt: '"I always keep a +4 up my sleeve for the final turn!"',
    rewardCoins: 400,
    rewardXp: 230,
    unlockTitle: 'Wild Enforcer',
  },
  {
    stage: 6,
    id: 'boss_6_rex',
    name: 'Bombastic Rex',
    title: 'Demolition Dealer',
    avatarEmoji: '💣',
    game: 'STAY_ALIVE',
    difficultyLabel: 'Stay Alive · Stage 6',
    taunt: '"Better hold onto a 0 card, because the Fuse is lit!"',
    rewardCoins: 450,
    rewardXp: 260,
    unlockTitle: 'Bomb Defuser',
  },
  {
    stage: 7,
    id: 'boss_7_nova',
    name: 'Lady Nova',
    title: 'Cosmic Grid Tactician',
    avatarEmoji: '🌟',
    game: 'FIVE_IN_A_ROW',
    difficultyLabel: '5-in-a-Row · Stage 7',
    taunt: '"One-Eyed Jack sniper locked onto your 4-in-a-row!"',
    rewardCoins: 525,
    rewardXp: 300,
    unlockTitle: '5-in-a-Row Master',
  },
  {
    stage: 8,
    id: 'boss_8_dracula',
    name: 'Count Dracula',
    title: 'Lord of the Cutting Suit',
    avatarEmoji: '🧛‍♂️',
    game: 'DONKEY',
    difficultyLabel: 'Donkey Clash · Stage 8',
    taunt: '"Someone at this table is leaving with Donkey ears—and it won\'t be me!"',
    rewardCoins: 600,
    rewardXp: 350,
    unlockTitle: 'Thulla King',
  },
  {
    stage: 9,
    id: 'boss_9_valkyrie',
    name: 'Ace Valkyrie',
    title: 'Supreme Color Shifter',
    avatarEmoji: '⚔️',
    game: 'COLOR_CLASH',
    difficultyLabel: 'Color Clash · Stage 9',
    taunt: '"Reverse, Skip, +2, Last Call! You won\'t even get a turn!"',
    rewardCoins: 750,
    rewardXp: 420,
    unlockTitle: 'Apex Card Shark',
  },
  {
    stage: 10,
    id: 'boss_10_grandmaster',
    name: 'The Arcade Grandmaster',
    title: '4-in-1 Undisputed Champion',
    avatarEmoji: '👑',
    game: 'FIVE_IN_A_ROW',
    difficultyLabel: 'Grand Finale · Stage 10',
    taunt: '"Defeat me to claim the crown of the 4-in-1 Card Arcade!"',
    rewardCoins: 1200,
    rewardXp: 650,
    unlockTitle: 'Arcade Grandmaster',
  },
];

export const SHOP_COSMETICS: ShopCosmeticItem[] = [
  // Avatar Frames
  {
    id: 'frame_default',
    category: 'frame',
    name: 'Classic Arcade Ring',
    description: 'Clean metallic border around your player badge.',
    icon: '⭕',
    priceCoins: 0,
    previewBadge: 'ring-2 ring-slate-400',
  },
  {
    id: 'frame_neon_cyber',
    category: 'frame',
    name: 'Neon Cyber Aura',
    description: 'Electric cyan-purple pulsing ring for high-tech sharks.',
    icon: '💠',
    priceCoins: 1200,
    previewBadge: 'ring-2 ring-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.8)]',
  },
  {
    id: 'frame_royal_gold',
    category: 'frame',
    name: 'Royal Gold Crown',
    description: 'Gleaming 24K gold rim worn by VIP table champions.',
    icon: '👑',
    priceCoins: 3500,
    previewBadge: 'ring-2 ring-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.9)]',
  },
  {
    id: 'frame_dragon_flame',
    category: 'frame',
    name: 'Dragon Flame Halo',
    description: 'Blazing crimson-orange aura that intimidates every bot.',
    icon: '🔥',
    priceCoins: 7500,
    previewBadge: 'ring-2 ring-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.9)]',
  },

  // Table Accents
  {
    id: 'table_default',
    category: 'table',
    name: 'Classic Casino Felt',
    description: 'Authentic tournament table finish.',
    icon: '🎴',
    priceCoins: 0,
    previewBadge: 'Standard Felt',
  },
  {
    id: 'table_vegas_vip',
    category: 'table',
    name: 'Vegas VIP Crimson',
    description: 'High-stakes velvet trim & golden table insignia.',
    icon: '🎰',
    priceCoins: 2500,
    previewBadge: 'VIP Velvet',
  },
  {
    id: 'table_midnight_galaxy',
    category: 'table',
    name: 'Midnight Nebula',
    description: 'Deep starlight indigo aura across your arcade profile.',
    icon: '🌌',
    priceCoins: 6000,
    previewBadge: 'Nebula Glow',
  },

  // Victory Confetti FX
  {
    id: 'confetti_default',
    category: 'confetti',
    name: 'Classic Arcade Burst',
    description: 'Vibrant multi-color confetti blast when you win any match.',
    icon: '🎉',
    priceCoins: 0,
    previewBadge: 'Multi-Color',
  },
  {
    id: 'confetti_gold_shower',
    category: 'confetti',
    name: '24K Golden Coin Shower',
    description: 'Rains shimmering gold & amber metallic sparks on every victory!',
    icon: '🪙',
    priceCoins: 2200,
    previewBadge: 'Gold Bullion FX',
  },
  {
    id: 'confetti_royal_fireworks',
    category: 'confetti',
    name: 'Grandmaster Double Cannon',
    description: 'Twin side-cannons fire neon stars and fireworks across the screen!',
    icon: '🎆',
    priceCoins: 6500,
    previewBadge: 'Twin Cannons FX',
  },

  // Shop Exclusive Titles
  {
    id: 'title_high_roller',
    category: 'title',
    name: 'Title: "High Roller"',
    description: 'Equip the prestigious High Roller badge on your player profile.',
    icon: '💎',
    priceCoins: 2000,
    previewBadge: 'High Roller',
  },
  {
    id: 'title_untouchable',
    category: 'title',
    name: 'Title: "The Untouchable"',
    description: 'Show opponents nobody can catch you lacking at the card table.',
    icon: '🛡️',
    priceCoins: 5500,
    previewBadge: 'The Untouchable',
  },
];

export function getTodayDateString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function generateDailyQuestsForDate(dateStr: string): DailyQuestItem[] {
  // Deterministic seed from date string so quests rotate daily
  let seed = 0;
  for (let i = 0; i < dateStr.length; i++) {
    seed = (seed * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  const isWinVariant = seed % 2 === 0;

  return [
    {
      id: `q_cc_${dateStr}`,
      game: 'COLOR_CLASH',
      title: isWinVariant ? 'Color Clash Victory' : 'Color Clash Contender',
      description: isWinVariant
        ? 'Win 1 match in Color Clash (Solo or Multiplayer)'
        : 'Complete 2 matches in Color Clash',
      target: isWinVariant ? 1 : 2,
      progress: 0,
      rewardCoins: 150,
      rewardXp: 85,
      claimed: false,
    },
    {
      id: `q_stay_alive_${dateStr}`,
      game: 'STAY_ALIVE',
      title: 'Stay Alive Champion!',
      description: 'Complete or win a match of Stay Alive without losing your cool',
      target: 1,
      progress: 0,
      rewardCoins: 175,
      rewardXp: 95,
      claimed: false,
    },
    {
      id: `q_five_in_a_row_${dateStr}`,
      game: 'FIVE_IN_A_ROW',
      title: '5-in-a-Row Striker',
      description: 'Play a match of 5-in-a-Row (Solo, 2v2 Teams, or Online)',
      target: 1,
      progress: 0,
      rewardCoins: 200,
      rewardXp: 110,
      claimed: false,
    },
    {
      id: `q_donkey_${dateStr}`,
      game: 'DONKEY',
      title: 'Escape the Donkey!',
      description: 'Finish Safe (don\'t be the Donkey!) in 1 match of Donkey Clash',
      target: 1,
      progress: 0,
      rewardCoins: 200,
      rewardXp: 110,
      claimed: false,
    },
  ];
}

export function createDefaultProgression(): ArcadeProgressionData {
  const today = getTodayDateString();
  return {
    coins: 120, // Starter coins — play matches & complete quests to purchase frozen avatars
    xp: 0,
    loginStreak: 0,
    lastLoginClaimDate: null,
    lastLuckyFlipDate: null,
    lastLuckyFlipReward: null,
    questDate: today,
    dailyQuests: generateDailyQuestsForDate(today),
    grandSlamChestClaimed: false,
    highestBossDefeated: 0,
    activeBossStage: 1,
    claimedBossStages: [],
    ownedItemIds: ['frame_default', 'table_default', 'confetti_default'],
    unlockedAvatarIds: [...FREE_STARTER_AVATAR_IDS],
    equippedProfileAvatarId: 'comic_ace_sparks',
    equippedFrameId: 'frame_default',
    equippedTableId: 'table_default',
    equippedConfettiId: 'confetti_default',
    equippedTitle: 'Card Challenger',
    unlockedTitles: ['Card Challenger'],
  };
}

export function loadArcadeProgression(): ArcadeProgressionData {
  if (typeof window === 'undefined') return createDefaultProgression();
  try {
    const raw = gameStorageGet(STORAGE_KEY);
    const defaults = createDefaultProgression();
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ArcadeProgressionData>;
    const today = getTodayDateString();
    const isSameDay = parsed.questDate === today;

    // Reset login streak if more than 1 day was missed
    let streak = parsed.loginStreak ?? 0;
    const lastClaim = parsed.lastLoginClaimDate ?? null;
    if (lastClaim && lastClaim !== today && lastClaim !== getYesterdayDateString()) {
      streak = 0;
    }

    const result: ArcadeProgressionData = {
      coins: typeof parsed.coins === 'number' ? parsed.coins : defaults.coins,
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      loginStreak: streak,
      lastLoginClaimDate: lastClaim,
      lastLuckyFlipDate: parsed.lastLuckyFlipDate ?? null,
      lastLuckyFlipReward: parsed.lastLuckyFlipReward ?? null,
      questDate: today,
      dailyQuests:
        isSameDay && Array.isArray(parsed.dailyQuests) && parsed.dailyQuests.length === 4
          ? parsed.dailyQuests
          : generateDailyQuestsForDate(today),
      grandSlamChestClaimed: isSameDay ? Boolean(parsed.grandSlamChestClaimed) : false,
      highestBossDefeated: parsed.highestBossDefeated ?? 0,
      activeBossStage: parsed.activeBossStage ?? Math.min(10, (parsed.highestBossDefeated ?? 0) + 1),
      claimedBossStages: Array.isArray(parsed.claimedBossStages) ? parsed.claimedBossStages : [],
      ownedItemIds: Array.isArray(parsed.ownedItemIds)
        ? Array.from(new Set([...defaults.ownedItemIds, ...parsed.ownedItemIds]))
        : defaults.ownedItemIds,
      unlockedAvatarIds: Array.isArray(parsed.unlockedAvatarIds)
        ? Array.from(new Set([...FREE_STARTER_AVATAR_IDS, ...parsed.unlockedAvatarIds]))
        : [...FREE_STARTER_AVATAR_IDS],
      equippedProfileAvatarId: parsed.equippedProfileAvatarId || 'comic_ace_sparks',
      equippedFrameId: parsed.equippedFrameId || 'frame_default',
      equippedTableId: parsed.equippedTableId || 'table_default',
      equippedConfettiId: parsed.equippedConfettiId || 'confetti_default',
      equippedTitle: parsed.equippedTitle || 'Card Challenger',
      unlockedTitles: Array.isArray(parsed.unlockedTitles)
        ? Array.from(new Set(['Card Challenger', ...parsed.unlockedTitles]))
        : ['Card Challenger'],
    };

    if (!isSameDay) {
      saveArcadeProgression(result);
    }
    return result;
  } catch {
    return createDefaultProgression();
  }
}

export function saveArcadeProgression(data: ArcadeProgressionData): void {
  if (typeof window === 'undefined') return;
  try {
    gameStorageSet(STORAGE_KEY, JSON.stringify(data));
    saveY8CloudProgress(data);
    window.dispatchEvent(new CustomEvent('arcade-progression-updated'));
  } catch {
    // ignore storage errors
  }
}

export function getLevelAndRankInfo(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  rankName: string;
  rankBadge: string;
  rankColor: string;
} {
  // Every level requires 150 + (level - 1) * 35 XP
  let level = 1;
  let remaining = Math.max(0, xp);
  let needed = 150;

  while (remaining >= needed && level < 100) {
    remaining -= needed;
    level += 1;
    needed = 150 + (level - 1) * 35;
  }

  const progressPercent = Math.min(100, Math.round((remaining / needed) * 100));

  let rankName = 'Bronze Dealer';
  let rankBadge = '🥉';
  let rankColor = 'text-amber-500 border-amber-500/40 bg-amber-500/10';

  if (level >= 30) {
    rankName = 'Arcade Grandmaster';
    rankBadge = '👑';
    rankColor = 'text-yellow-300 border-yellow-400 bg-yellow-500/20';
  } else if (level >= 20) {
    rankName = 'Diamond Strategist';
    rankBadge = '💎';
    rankColor = 'text-cyan-300 border-cyan-400/60 bg-cyan-500/15';
  } else if (level >= 12) {
    rankName = 'Platinum Maverick';
    rankBadge = '⚡';
    rankColor = 'text-purple-300 border-purple-400/60 bg-purple-500/15';
  } else if (level >= 6) {
    rankName = 'Gold Ace';
    rankBadge = '🏆';
    rankColor = 'text-amber-300 border-amber-400/60 bg-amber-500/15';
  } else if (level >= 3) {
    rankName = 'Silver Shark';
    rankBadge = '🥈';
    rankColor = 'text-slate-200 border-slate-400/60 bg-slate-500/15';
  }

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: needed,
    progressPercent,
    rankName,
    rankBadge,
    rankColor,
  };
}

export const RANK_MILESTONES: Array<{
  level: number;
  rankName: string;
  rankBadge: string;
}> = [
  { level: 1, rankName: 'Bronze Dealer', rankBadge: '🥉' },
  { level: 3, rankName: 'Silver Shark', rankBadge: '🥈' },
  { level: 6, rankName: 'Gold Ace', rankBadge: '🏆' },
  { level: 12, rankName: 'Platinum Maverick', rankBadge: '⚡' },
  { level: 20, rankName: 'Diamond Strategist', rankBadge: '💎' },
  { level: 30, rankName: 'Arcade Grandmaster', rankBadge: '👑' },
];

export function getNextRankMilestone(currentLevel: number): {
  level: number;
  rankName: string;
  rankBadge: string;
  levelsRemaining: number;
} | null {
  const next = RANK_MILESTONES.find(m => m.level > currentLevel);
  if (!next) return null;
  return {
    ...next,
    levelsRemaining: next.level - currentLevel,
  };
}

export function dispatchLevelUpEvent(payload: LevelUpEventPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('arcade-level-up', { detail: payload }));
}

/**
 * Applies XP to progression data, checks whether one or more level thresholds were crossed,
 * grants +150 bonus coins per level gained, and returns a LevelUpEventPayload if leveled up.
 */
function applyXpGainAndDetectLevelUp(
  data: ArcadeProgressionData,
  xpEarned: number,
  sourceLabel: string,
  delayMs = 0
): {
  leveledUp: boolean;
  bonusCoins: number;
  levelUpPayload: LevelUpEventPayload | null;
} {
  const prevInfo = getLevelAndRankInfo(data.xp);
  data.xp += Math.max(0, xpEarned);
  const nextInfo = getLevelAndRankInfo(data.xp);

  if (nextInfo.level > prevInfo.level) {
    const levelsGained = nextInfo.level - prevInfo.level;
    const bonusCoins = 150 * levelsGained;
    data.coins += bonusCoins;

    const levelUpPayload: LevelUpEventPayload = {
      id: `lvlup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      previousLevel: prevInfo.level,
      newLevel: nextInfo.level,
      previousRankName: prevInfo.rankName,
      newRankName: nextInfo.rankName,
      newRankBadge: nextInfo.rankBadge,
      rankPromoted: nextInfo.rankName !== prevInfo.rankName,
      xpEarned,
      bonusCoins,
      previousProgressPercent: prevInfo.progressPercent,
      newProgressPercent: nextInfo.progressPercent,
      currentLevelXp: nextInfo.currentLevelXp,
      nextLevelXp: nextInfo.nextLevelXp,
      totalXp: data.xp,
      sourceLabel,
      delayMs,
      isPreview: false,
    };

    return {
      leveledUp: true,
      bonusCoins,
      levelUpPayload,
    };
  }

  return {
    leveledUp: false,
    bonusCoins: 0,
    levelUpPayload: null,
  };
}

/**
 * Triggers a non-destructive preview of the level-up celebration & sound effect
 * based on the player's current career level (never alters stored XP or coins).
 */
export function triggerLevelUpPreview(): void {
  const data = loadArcadeProgression();
  const currentInfo = getLevelAndRankInfo(data.xp);
  const simulatedPrevLevel = Math.max(1, currentInfo.level);
  const simulatedNextLevel = Math.min(100, simulatedPrevLevel + 1);
  // Compute rank info for simulated next level
  let totalXpForNext = 0;
  for (let l = 1; l < simulatedNextLevel; l++) {
    totalXpForNext += 150 + (l - 1) * 35;
  }
  const simulatedNextInfo = getLevelAndRankInfo(totalXpForNext + 35);

  dispatchLevelUpEvent({
    id: `lvlup_preview_${Date.now()}`,
    previousLevel: simulatedPrevLevel,
    newLevel: simulatedNextLevel,
    previousRankName: currentInfo.rankName,
    newRankName: simulatedNextInfo.rankName,
    newRankBadge: simulatedNextInfo.rankBadge,
    rankPromoted: simulatedNextInfo.rankName !== currentInfo.rankName,
    xpEarned: Math.max(50, currentInfo.nextLevelXp - currentInfo.currentLevelXp),
    bonusCoins: 150,
    previousProgressPercent: Math.max(68, currentInfo.progressPercent),
    newProgressPercent: simulatedNextInfo.progressPercent,
    currentLevelXp: simulatedNextInfo.currentLevelXp,
    nextLevelXp: simulatedNextInfo.nextLevelXp,
    totalXp: data.xp,
    sourceLabel: 'Career Celebration Preview',
    delayMs: 0,
    isPreview: true,
  });
}

export function triggerEquippedVictoryConfetti(equippedConfettiId?: string): void {
  if (typeof window === 'undefined') return;
  const styleId = equippedConfettiId || loadArcadeProgression().equippedConfettiId;
  try {
    if (styleId === 'confetti_gold_shower') {
      confetti({
        particleCount: 90,
        spread: 80,
        origin: { y: 0.55 },
        colors: ['#fbbf24', '#f59e0b', '#fef08a', '#d97706', '#ffffff'],
      });
    } else if (styleId === 'confetti_royal_fireworks') {
      confetti({
        particleCount: 65,
        angle: 60,
        spread: 60,
        origin: { x: 0.05, y: 0.65 },
        colors: ['#38bdf8', '#f43f5e', '#fbbf24', '#a855f7', '#10b981'],
      });
      confetti({
        particleCount: 65,
        angle: 120,
        spread: 60,
        origin: { x: 0.95, y: 0.65 },
        colors: ['#38bdf8', '#f43f5e', '#fbbf24', '#a855f7', '#10b981'],
      });
    } else {
      confetti({
        particleCount: 65,
        spread: 70,
        origin: { y: 0.6 },
      });
    }
  } catch {
    // ignore confetti canvas error
  }
}

export function canClaimDailyLogin(data: ArcadeProgressionData): boolean {
  return data.lastLoginClaimDate !== getTodayDateString();
}

export function canPlayDailyLuckyFlip(data: ArcadeProgressionData): boolean {
  return data.lastLuckyFlipDate !== getTodayDateString();
}

export function getUnclaimedRewardsCount(data: ArcadeProgressionData): number {
  let count = 0;
  if (canClaimDailyLogin(data)) count += 1;
  if (canPlayDailyLuckyFlip(data)) count += 1;
  for (const q of data.dailyQuests) {
    if (q.progress >= q.target && !q.claimed) count += 1;
  }
  const allQuestsDone = data.dailyQuests.every(q => q.progress >= q.target);
  if (allQuestsDone && !data.grandSlamChestClaimed) count += 1;
  return count;
}

export function claimDailyLoginReward(): {
  updated: ArcadeProgressionData;
  rewardCoins: number;
  rewardXp: number;
  dayClaimed: number;
  leveledUp: boolean;
} | null {
  const data = loadArcadeProgression();
  const today = getTodayDateString();
  if (data.lastLoginClaimDate === today) return null;

  const nextStreak = (data.loginStreak % 7) + 1;
  const tier = LOGIN_STREAK_REWARDS[nextStreak - 1] || LOGIN_STREAK_REWARDS[0];

  data.loginStreak = nextStreak;
  data.lastLoginClaimDate = today;
  data.coins += tier.coins;

  const { leveledUp, levelUpPayload } = applyXpGainAndDetectLevelUp(
    data,
    tier.xp,
    `Day ${nextStreak} Login Streak`,
    0
  );

  saveArcadeProgression(data);
  if (levelUpPayload) {
    dispatchLevelUpEvent(levelUpPayload);
  } else {
    triggerEquippedVictoryConfetti(data.equippedConfettiId);
  }

  return {
    updated: data,
    rewardCoins: tier.coins,
    rewardXp: tier.xp,
    dayClaimed: nextStreak,
    leveledUp,
  };
}

export function playDailyLuckyCardFlip(cardIndex: number): {
  updated: ArcadeProgressionData;
  rewardLabel: string;
  coinsWon: number;
  xpWon: number;
  leveledUp: boolean;
  allCards: Array<{ label: string; coins: number; xp: number; icon: string }>;
} | null {
  const data = loadArcadeProgression();
  const today = getTodayDateString();
  if (data.lastLuckyFlipDate === today) return null;

  const pool = [
    { label: '+150 Coins & +60 XP', coins: 150, xp: 60, icon: '🪙' },
    { label: '+250 Coins & +100 XP', coins: 250, xp: 100, icon: '💎' },
    { label: 'JACKPOT! +500 Coins & +200 XP', coins: 500, xp: 200, icon: '👑' },
    { label: '+200 Coins & +120 XP', coins: 200, xp: 120, icon: '🔥' },
  ];

  // Shuffle deterministically with current timestamp
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const chosen = shuffled[cardIndex % shuffled.length] || shuffled[0];

  data.lastLuckyFlipDate = today;
  data.lastLuckyFlipReward = chosen.label;
  data.coins += chosen.coins;

  const { leveledUp, levelUpPayload } = applyXpGainAndDetectLevelUp(
    data,
    chosen.xp,
    'Daily Lucky Card Flip',
    0
  );

  saveArcadeProgression(data);
  if (levelUpPayload) {
    dispatchLevelUpEvent(levelUpPayload);
  } else if (chosen.coins >= 400) {
    triggerEquippedVictoryConfetti(data.equippedConfettiId);
  }

  return {
    updated: data,
    rewardLabel: chosen.label,
    coinsWon: chosen.coins,
    xpWon: chosen.xp,
    leveledUp,
    allCards: shuffled,
  };
}

export function claimDailyQuestReward(questId: string): {
  updated: ArcadeProgressionData;
  leveledUp: boolean;
} | null {
  const data = loadArcadeProgression();
  const quest = data.dailyQuests.find(q => q.id === questId);
  if (!quest || quest.claimed || quest.progress < quest.target) return null;

  quest.claimed = true;
  data.coins += quest.rewardCoins;

  const { leveledUp, levelUpPayload } = applyXpGainAndDetectLevelUp(
    data,
    quest.rewardXp,
    `Daily Quest · ${quest.title}`,
    0
  );

  saveArcadeProgression(data);
  if (levelUpPayload) {
    dispatchLevelUpEvent(levelUpPayload);
  }
  return { updated: data, leveledUp };
}

export function claimGrandSlamChest(): {
  updated: ArcadeProgressionData;
  leveledUp: boolean;
} | null {
  const data = loadArcadeProgression();
  const allComplete = data.dailyQuests.every(q => q.progress >= q.target);
  if (!allComplete || data.grandSlamChestClaimed) return null;

  data.grandSlamChestClaimed = true;
  data.coins += 500;
  if (!data.unlockedTitles.includes('Grand Slam Legend')) {
    data.unlockedTitles.push('Grand Slam Legend');
  }

  const { leveledUp, levelUpPayload } = applyXpGainAndDetectLevelUp(
    data,
    300,
    'Grand Slam Mystery Chest',
    0
  );

  saveArcadeProgression(data);
  if (levelUpPayload) {
    dispatchLevelUpEvent(levelUpPayload);
  } else {
    triggerEquippedVictoryConfetti(data.equippedConfettiId);
  }
  return { updated: data, leveledUp };
}

export function selectActiveBossStage(stageNumber: number): ArcadeProgressionData {
  const data = loadArcadeProgression();
  const maxUnlocked = Math.min(10, data.highestBossDefeated + 1);
  if (stageNumber >= 1 && stageNumber <= maxUnlocked) {
    data.activeBossStage = stageNumber;
    saveArcadeProgression(data);
  }
  return data;
}

export function buyOrEquipCosmetic(itemId: string): {
  updated: ArcadeProgressionData;
  action: 'equipped' | 'purchased' | 'insufficient_coins';
} {
  const data = loadArcadeProgression();
  const item = SHOP_COSMETICS.find(i => i.id === itemId);
  if (!item) return { updated: data, action: 'insufficient_coins' };

  const alreadyOwned = data.ownedItemIds.includes(item.id);
  if (!alreadyOwned) {
    if (data.coins < item.priceCoins) {
      return { updated: data, action: 'insufficient_coins' };
    }
    data.coins -= item.priceCoins;
    data.ownedItemIds.push(item.id);
    if (item.category === 'title' && !data.unlockedTitles.includes(item.previewBadge)) {
      data.unlockedTitles.push(item.previewBadge);
    }
  }

  if (item.category === 'frame') {
    data.equippedFrameId = item.id;
  } else if (item.category === 'table') {
    data.equippedTableId = item.id;
  } else if (item.category === 'confetti') {
    data.equippedConfettiId = item.id;
  } else if (item.category === 'title') {
    data.equippedTitle = item.previewBadge;
  }

  saveArcadeProgression(data);
  return {
    updated: data,
    action: alreadyOwned ? 'equipped' : 'purchased',
  };
}

export function equipPlayerTitle(title: string): ArcadeProgressionData {
  const data = loadArcadeProgression();
  if (data.unlockedTitles.includes(title)) {
    data.equippedTitle = title;
    saveArcadeProgression(data);
  }
  return data;
}

export function isAvatarUnlocked(avatarId: string, prog?: ArcadeProgressionData): boolean {
  if (FREE_STARTER_AVATAR_IDS.includes(avatarId)) return true;
  const current = prog || loadArcadeProgression();
  return current.unlockedAvatarIds.includes(avatarId);
}

export function unlockCharacterAvatarWithCoins(
  avatarId: string,
  priceCoins: number
): {
  updated: ArcadeProgressionData;
  status: 'already_unlocked' | 'purchased' | 'insufficient_coins';
} {
  const data = loadArcadeProgression();
  if (isAvatarUnlocked(avatarId, data)) {
    return { updated: data, status: 'already_unlocked' };
  }
  if (data.coins < priceCoins) {
    return { updated: data, status: 'insufficient_coins' };
  }
  data.coins -= priceCoins;
  data.unlockedAvatarIds = Array.from(new Set([...data.unlockedAvatarIds, avatarId]));
  saveArcadeProgression(data);
  triggerEquippedVictoryConfetti(data.equippedConfettiId);
  return { updated: data, status: 'purchased' };
}

export function equipProfileAvatar(avatarId: string): ArcadeProgressionData {
  const data = loadArcadeProgression();
  if (isAvatarUnlocked(avatarId, data)) {
    data.equippedProfileAvatarId = avatarId;
    saveArcadeProgression(data);
  }
  return data;
}

export function unlockAndEquipProfileAvatar(
  avatarId: string,
  priceCoins: number
): {
  updated: ArcadeProgressionData;
  status: 'equipped' | 'purchased' | 'insufficient_coins';
} {
  const data = loadArcadeProgression();
  if (isAvatarUnlocked(avatarId, data)) {
    data.equippedProfileAvatarId = avatarId;
    saveArcadeProgression(data);
    return { updated: data, status: 'equipped' };
  }
  if (data.coins < priceCoins) {
    return { updated: data, status: 'insufficient_coins' };
  }
  data.coins -= priceCoins;
  data.unlockedAvatarIds = Array.from(new Set([...data.unlockedAvatarIds, avatarId]));
  data.equippedProfileAvatarId = avatarId;
  saveArcadeProgression(data);
  triggerEquippedVictoryConfetti(data.equippedConfettiId);
  return { updated: data, status: 'purchased' };
}

/**
 * Automatically called when any match completes across Color Clash, Stay Alive, 5-in-a-Row, or Donkey Clash.
 * Awards Coins, XP, advances Daily Quests, checks Boss Ladder defeat, and triggers Victory Confetti FX!
 */
export function processMatchProgression(input: {
  game: CareerGameId;
  mode: CareerModeId;
  won: boolean;
}): MatchRewardNotification {
  const data = loadArcadeProgression();

  // Base match rewards
  let coinsEarned = input.won ? 90 : 30;
  let xpEarned = input.won ? 100 : 35;

  if (input.mode === 'ONLINE' || input.mode === 'WIFI_LOCAL') {
    coinsEarned += 25;
    xpEarned += 25;
  } else if (input.mode === 'TEAM_2V2') {
    coinsEarned += 15;
    xpEarned += 15;
  }

  // Update Daily Quests for this game
  let questsCompletedCount = 0;
  for (const quest of data.dailyQuests) {
    if (quest.game === input.game && quest.progress < quest.target) {
      // Donkey quest or Color Clash win quest requires `won` if target === 1 and title mentions Win/Escape
      const requiresWin =
        quest.title.includes('Victory') || quest.title.includes('Escape');
      if (!requiresWin || input.won) {
        quest.progress = Math.min(quest.target, quest.progress + 1);
        if (quest.progress >= quest.target && !quest.claimed) {
          questsCompletedCount += 1;
        }
      }
    }
  }

  // Check if active Boss Stage was defeated!
  let bossDefeatedName: string | null = null;
  const activeBoss = BOSS_LADDER_STAGES.find(b => b.stage === data.activeBossStage);
  if (input.won && activeBoss && activeBoss.game === input.game) {
    const firstTimeDefeat = !data.claimedBossStages.includes(activeBoss.stage);
    const bossCoins = firstTimeDefeat
      ? activeBoss.rewardCoins
      : Math.round(activeBoss.rewardCoins * 0.25);
    const bossXp = firstTimeDefeat
      ? activeBoss.rewardXp
      : Math.round(activeBoss.rewardXp * 0.25);

    coinsEarned += bossCoins;
    xpEarned += bossXp;
    bossDefeatedName = activeBoss.name;

    if (firstTimeDefeat) {
      data.claimedBossStages.push(activeBoss.stage);
    }
    if (activeBoss.stage > data.highestBossDefeated) {
      data.highestBossDefeated = activeBoss.stage;
      data.activeBossStage = Math.min(10, activeBoss.stage + 1);
    }
    if (!data.unlockedTitles.includes(activeBoss.unlockTitle)) {
      data.unlockedTitles.push(activeBoss.unlockTitle);
    }
  }

  data.coins += coinsEarned;

  const gameLabelMap: Record<CareerGameId, string> = {
    COLOR_CLASH: 'Color Clash',
    'STAY_ALIVE': 'Stay Alive',
    FIVE_IN_A_ROW: '5-in-a-Row',
    DONKEY: 'Donkey Clash',
  };
  const sourceLabel = bossDefeatedName
    ? `${gameLabelMap[input.game]} · Boss Victory`
    : `${gameLabelMap[input.game]} ${input.won ? 'Victory' : 'Match'}`;

  const { leveledUp, bonusCoins, levelUpPayload } = applyXpGainAndDetectLevelUp(
    data,
    xpEarned,
    sourceLabel,
    1050 // Brief delay so match victory/defeat sound finishes cleanly before level-up fanfare
  );
  if (leveledUp) {
    coinsEarned += bonusCoins;
  }

  const newLevel = getLevelAndRankInfo(data.xp).level;

  saveArcadeProgression(data);

  if (input.won) {
    triggerEquippedVictoryConfetti(data.equippedConfettiId);
  }

  const notification: MatchRewardNotification = {
    id: `reward_${Date.now()}`,
    coinsEarned,
    xpEarned,
    leveledUp,
    newLevel,
    bossDefeatedName,
    questsCompletedCount,
  };

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('arcade-match-reward', { detail: notification })
    );
    if (levelUpPayload) {
      dispatchLevelUpEvent(levelUpPayload);
    }
  }

  return notification;
}
