import {
  StayAliveBotDifficulty,
  StayAliveCard,
  StayAliveCardType,
  StayAlivePlayer,
  StayAliveVariant,
} from '../types/stayAlive.js';

export const BOT_HERO_NAMES = [
  'Captain Zap',
  'Blaze Viper',
  'Lady Nova',
  'Professor Boom',
  'Turbo Rex',
];

export const PLAYER_COLORS: StayAlivePlayer['avatarColor'][] = [
  'blue',
  'red',
  'green',
  'amber',
  'purple',
  'cyan',
];

/**
 * Builds an official Stay Alive deck (~108 cards to comfortably support up to 6 players with 10 cards each + draws):
 * - Number Cards (0 through 7):
 *   0 (x8), 1 (x8), 2 (x8), 3 (x8), 4 (x8), 5 (x7), 6 (x6), 7 (x4)
 * - Wild Cards:
 *   =0 (x4), =10 (x4), =21 (x3),
 *   SKIP (x6), REVERSE (x5), PASS ME BY (x6),
 *   DRAW 1 (x5), DRAW 2 (x4), RE-DEAL (x3), BOMB (x4)
 */
export function createStayAliveDeck(): StayAliveCard[] {
  const deck: StayAliveCard[] = [];
  let counter = 1;

  const addCards = (
    count: number,
    type: StayAliveCardType,
    value: number,
    label: string,
    subLabel: string,
    color: string
  ) => {
    for (let i = 0; i < count; i++) {
      deck.push({
        id: `fa_${counter++}_${Math.random().toString(36).slice(2, 6)}`,
        type,
        value,
        label,
        subLabel,
        color,
      });
    }
  };

  // Number cards (0 to 7) - plain numbers without '+' prefix
  addCards(8, 'number', 0, '0', 'SAFE ZERO', 'from-cyan-400 to-blue-600');
  addCards(8, 'number', 1, '1', 'NUMBER 1', 'from-emerald-400 to-green-600');
  addCards(8, 'number', 2, '2', 'NUMBER 2', 'from-lime-400 to-emerald-600');
  addCards(8, 'number', 3, '3', 'NUMBER 3', 'from-amber-400 to-yellow-600');
  addCards(8, 'number', 4, '4', 'NUMBER 4', 'from-orange-400 to-amber-600');
  addCards(7, 'number', 5, '5', 'NUMBER 5', 'from-orange-500 to-red-600');
  addCards(6, 'number', 6, '6', 'NUMBER 6', 'from-rose-500 to-red-700');
  addCards(4, 'number', 7, '7', 'NUMBER 7', 'from-red-600 to-rose-900');

  // Wild cards
  addCards(4, 'wild_0', 0, '= 0', 'TOTAL = 0', 'from-sky-400 via-blue-500 to-indigo-700');
  addCards(4, 'wild_10', 0, '= 10', 'TOTAL = 10', 'from-violet-400 via-purple-600 to-indigo-800');
  addCards(3, 'wild_21', 0, '= 21', 'TOTAL = 21', 'from-fuchsia-500 via-pink-600 to-rose-800');
  addCards(6, 'wild_skip', 0, 'SKIP', 'SKIP NEXT', 'from-amber-400 via-orange-500 to-red-600');
  addCards(5, 'wild_reverse', 0, 'REVERSE', 'REVERSE', 'from-teal-400 via-emerald-500 to-green-700');
  addCards(6, 'wild_pass', 0, 'PASS', 'PASS ME BY', 'from-indigo-400 via-blue-600 to-slate-800');
  addCards(5, 'wild_draw1', 0, 'DRAW 1', 'OTHERS +1', 'from-pink-500 via-rose-600 to-red-800');
  addCards(4, 'wild_draw2', 0, 'DRAW 2', 'OTHERS +2', 'from-red-500 via-rose-700 to-purple-900');
  addCards(3, 'wild_redeal', 0, 'RE-DEAL', 'RE-DEAL', 'from-yellow-300 via-amber-500 to-orange-700');
  addCards(4, 'wild_bomb', 0, 'BOMB', 'DROP 0!', 'from-slate-800 via-red-950 to-black');

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck;
}

/**
 * Checks if a specific card can be legally played without busting (> 21).
 * Wild cards are ALWAYS safe to play regardless of the running total.
 * Number cards are safe if runningTotal + card.value <= 21.
 */
export function isCardSafeToPlay(card: StayAliveCard, runningTotal: number): boolean {
  if (card.type !== 'number') {
    return true;
  }
  return runningTotal + card.value <= 21;
}

/**
 * Checks if a player has at least one card in their hand that will not push the total over 21.
 */
export function hasAnySafePlay(hand: StayAliveCard[], runningTotal: number): boolean {
  return hand.some(card => isCardSafeToPlay(card, runningTotal));
}

/**
 * Computes sum of number cards in a player's hand (used for Sudden Death tie-breaker).
 */
export function getHandNumberSum(hand: StayAliveCard[]): number {
  return hand.reduce((sum, card) => (card.type === 'number' ? sum + card.value : sum), 0);
}

/**
 * Finds the next non-eliminated player index in the current direction.
 */
export function getNextActivePlayerIndex(
  players: StayAlivePlayer[],
  currentIndex: number,
  direction: 1 | -1,
  steps = 1
): number {
  const total = players.length;
  if (total === 0) return 0;

  let idx = currentIndex;
  let remainingSteps = steps;
  let safety = 0;

  while (remainingSteps > 0 && safety < total * 3) {
    idx = (idx + direction + total) % total;
    if (!players[idx].eliminated) {
      remainingSteps--;
    }
    safety++;
  }

  return idx;
}

export interface BotContext {
  difficulty?: StayAliveBotDifficulty;
  players?: StayAlivePlayer[];
  activePlayerIndex?: number;
  direction?: 1 | -1;
  variant?: StayAliveVariant;
  discardPile?: StayAliveCard[];
  teamLives?: { ALPHA: number; OMEGA: number };
}

/**
 * Multi-Tier Bot AI Decision Engine (Easy / Medium / Hard):
 * - Easy: Plays semi-randomly, occasionally making sub-optimal choices (playing low numbers,
 *   wasting 0s or wildcards early, or holding onto helpful wildcards longer than necessary).
 * - Medium: Tracks the running total safely and plays standard strategy (saving 0s and wildcards
 *   for tight situations, playing highest safe non-zero numbers first).
 * - Hard: Aggressively optimizes hand, tracks discard pile & opponent hand counts, uses wildcards
 *   strategically to force opponents over 21, and coordinates defensively with its teammate in 2v2 mode.
 */
export function chooseBotAction(
  bot: StayAlivePlayer,
  runningTotal: number,
  context?: BotContext
): { action: 'play'; card: StayAliveCard } | { action: 'bust' } {
  const difficulty: StayAliveBotDifficulty =
    context?.difficulty || bot.botDifficulty || 'medium';
  const safeCards = bot.hand.filter(c => isCardSafeToPlay(c, runningTotal));

  if (safeCards.length === 0) {
    // No safe card exists — if bot has >1 card in hand, playing its highest busting number card
    // sheds a heavy number card while triggering the Going Over 21 penalty & resetting total to 0!
    if (bot.hand.length > 1) {
      const sortedBust = [...bot.hand].sort((a, b) => b.value - a.value);
      return { action: 'play', card: sortedBust[0] };
    }
    return { action: 'bust' };
  }

  // If the bot only has 1 card left and it's safe, ALWAYS play it immediately to empty hand & win the round!
  if (bot.hand.length === 1) {
    return { action: 'play', card: safeCards[0] };
  }

  const safeNumberCards = safeCards.filter(c => c.type === 'number');
  const wildCards = safeCards.filter(c => c.type !== 'number');
  const zeroCards = safeNumberCards.filter(c => c.value === 0);
  const nonZeroSafeNumbers = safeNumberCards.filter(c => c.value > 0);

  // ============================================================================
  // 1. EASY DIFFICULTY: Semi-random, sub-optimal choices, occasional wildcard misuse
  // ============================================================================
  if (difficulty === 'easy') {
    // 35% of the time, pick completely randomly from any safe card (might waste a 0 or wildcard early)
    if (Math.random() < 0.35) {
      const randomIdx = Math.floor(Math.random() * safeCards.length);
      return { action: 'play', card: safeCards[randomIdx] };
    }

    // If safe number cards exist (including 0s), pick a lower or random number card instead of maximizing pressure
    if (safeNumberCards.length > 0) {
      const sortedAsc = [...safeNumberCards].sort((a, b) => a.value - b.value);
      // Pick randomly between the lowest two safe number cards
      const pickIdx = Math.min(sortedAsc.length - 1, Math.floor(Math.random() * 2));
      return { action: 'play', card: sortedAsc[pickIdx] };
    }

    // Only wildcards are safe: pick a random wildcard
    const randomWild = wildCards[Math.floor(Math.random() * wildCards.length)];
    return { action: 'play', card: randomWild || safeCards[0] };
  }

  // ============================================================================
  // 2. HARD DIFFICULTY: Card counting, opponent pressure traps, 2v2 Team Coordination
  // ============================================================================
  if (difficulty === 'hard') {
    const players = context?.players || [];
    const currentIdx = context?.activePlayerIndex ?? 0;
    const dir = context?.direction ?? 1;
    const isTeamMode = context?.variant === 'team';
    const myTeam = bot.team || 'ALPHA';
    const discardPile = context?.discardPile || [];

    const nextIdx =
      players.length > 0 ? getNextActivePlayerIndex(players, currentIdx, dir, 1) : -1;
    const skipTargetIdx =
      players.length > 0 ? getNextActivePlayerIndex(players, currentIdx, dir, 2) : -1;

    const nextPlayer = nextIdx >= 0 ? players[nextIdx] : null;
    const skipTargetPlayer = skipTargetIdx >= 0 ? players[skipTargetIdx] : null;

    const isNextOpponent =
      nextPlayer !== null && (!isTeamMode || (nextPlayer.team || 'OMEGA') !== myTeam);
    const isSkipTargetTeammate =
      isTeamMode &&
      skipTargetPlayer !== null &&
      (skipTargetPlayer.team || 'ALPHA') === myTeam &&
      skipTargetPlayer.id !== bot.id;

    // Count how many '0' cards have already been discarded (out of 8 in deck)
    const discardedZeros = discardPile.filter(c => c.type === 'number' && c.value === 0).length;
    const zeroslikelyScarce = discardedZeros + zeroCards.length >= 4;

    // A) 2v2 TEAM ASSIST: If teammate has <= 2 cards and runningTotal is low (<= 13),
    // play SKIP to jump over the opponent and let teammate empty their hand!
    if (
      isSkipTargetTeammate &&
      skipTargetPlayer &&
      skipTargetPlayer.hand.length <= 2 &&
      runningTotal <= 13
    ) {
      const skipCard = wildCards.find(c => c.type === 'wild_skip');
      if (skipCard) {
        return { action: 'play', card: skipCard };
      }
    }

    // B) STOP OPPONENT FROM GOING OUT: If an opponent has <= 2 cards left
    const dangerousOpponents = players.filter(
      p =>
        !p.eliminated &&
        p.id !== bot.id &&
        (!isTeamMode || (p.team || 'OMEGA') !== myTeam) &&
        p.hand.length <= 2
    );

    if (dangerousOpponents.length > 0) {
      // Force opponents to draw cards or spike total to 21!
      const draw2 = wildCards.find(c => c.type === 'wild_draw2');
      if (draw2) return { action: 'play', card: draw2 };

      const draw1 = wildCards.find(c => c.type === 'wild_draw1');
      if (draw1) return { action: 'play', card: draw1 };

      // If bot has many cards (5+) and opponent is about to go out (1-2 cards), RE-DEAL!
      const redeal = wildCards.find(c => c.type === 'wild_redeal');
      const teammateLowCards =
        isTeamMode &&
        players.some(
          p => !p.eliminated && p.id !== bot.id && p.team === myTeam && p.hand.length <= 2
        );
      if (redeal && bot.hand.length >= 4 && !teammateLowCards) {
        return { action: 'play', card: redeal };
      }

      if (isNextOpponent && runningTotal < 20) {
        const wild21 = wildCards.find(c => c.type === 'wild_21');
        if (wild21) return { action: 'play', card: wild21 };
      }
    }

    // C) OFFENSIVE BOMB STRIKE: If bot holds BOMB and either zeros are scarce or opponents have small hands
    const bombCard = wildCards.find(c => c.type === 'wild_bomb');
    if (bombCard) {
      const teammate = isTeamMode
        ? players.find(p => !p.eliminated && p.id !== bot.id && p.team === myTeam)
        : null;
      const myTeamLives = context?.teamLives ? context.teamLives[myTeam] : bot.lives;
      // Safe to bomb if we aren't on our last shared team life (or if we have no non-zero safe numbers)
      if (
        (zeroslikelyScarce || nonZeroSafeNumbers.length === 0) &&
        (!isTeamMode || myTeamLives > 1 || (teammate && teammate.hand.length >= 6))
      ) {
        return { action: 'play', card: bombCard };
      }
    }

    // D) OFFENSIVE =21 SLAM: If next player is an opponent and runningTotal <= 15 and bot has =21 + plenty of high numbers
    if (isNextOpponent && runningTotal <= 14 && nonZeroSafeNumbers.length <= 1) {
      const wild21 = wildCards.find(c => c.type === 'wild_21');
      if (wild21) return { action: 'play', card: wild21 };
    }

    // E) PLAY OPTIMAL NON-ZERO SAFE NUMBER CARD (prefer hitting 20 or 21 against an opponent!)
    if (nonZeroSafeNumbers.length > 0) {
      const sortedDesc = [...nonZeroSafeNumbers].sort((a, b) => b.value - a.value);
      return { action: 'play', card: sortedDesc[0] };
    }

    // F) TIGHT SITUATION (Running total is high, no non-zero number card fits):
    // Choose the smartest Wild Card while protecting teammate in 2v2 mode!
    if (wildCards.length > 0) {
      const filteredWilds = wildCards.filter(w => {
        // Never play RE-DEAL if bot has <= 2 cards
        if (w.type === 'wild_redeal' && bot.hand.length <= 2 && wildCards.length > 1) {
          return false;
        }
        // In 2v2 Team mode, if runningTotal >= 17, avoid SKIP if other wilds exist because SKIP passes the 17-21 count to our TEAMMATE!
        if (
          isTeamMode &&
          w.type === 'wild_skip' &&
          runningTotal >= 17 &&
          wildCards.length > 1
        ) {
          return false;
        }
        return true;
      });

      const candidateWilds = filteredWilds.length > 0 ? filteredWilds : wildCards;

      // In 2v2 mode when total is 18-21, PASS and REVERSE pass the hot potato directly to an OPPONENT!
      const priorityOrder: StayAliveCardType[] = isTeamMode
        ? [
            'wild_21',
            'wild_draw2',
            'wild_draw1',
            'wild_pass',
            'wild_reverse',
            'wild_bomb',
            'wild_10',
            'wild_0',
            'wild_skip',
            'wild_redeal',
          ]
        : [
            'wild_21',
            'wild_draw2',
            'wild_draw1',
            'wild_bomb',
            'wild_skip',
            'wild_reverse',
            'wild_pass',
            'wild_10',
            'wild_0',
            'wild_redeal',
          ];

      // Keep at least one '0' card in reserve for Bomb defense unless no wild cards exist
      const sortedWilds = [...candidateWilds].sort(
        (a, b) => priorityOrder.indexOf(a.type) - priorityOrder.indexOf(b.type)
      );
      return { action: 'play', card: sortedWilds[0] };
    }

    if (zeroCards.length > 0) {
      return { action: 'play', card: zeroCards[0] };
    }

    return { action: 'play', card: safeCards[0] };
  }

  // ============================================================================
  // 3. MEDIUM DIFFICULTY: Balanced standard strategy (saves 0s & wildcards)
  // ============================================================================
  // 1. If bot has non-zero safe number cards, play the highest safe number card to push total closer to 21
  if (nonZeroSafeNumbers.length > 0) {
    const sortedDesc = [...nonZeroSafeNumbers].sort((a, b) => b.value - a.value);
    return { action: 'play', card: sortedDesc[0] };
  }

  // If bot has 2 or more '0' cards, it can spend one '0' card while keeping one '0' in reserve for Bomb defense
  if (zeroCards.length >= 2) {
    return { action: 'play', card: zeroCards[0] };
  }

  // 2. If all non-zero numbers bust (>21), prioritize playing a Wild Card to save itself!
  if (wildCards.length > 0) {
    const priorityOrder: StayAliveCardType[] = [
      'wild_21',
      'wild_draw2',
      'wild_draw1',
      'wild_bomb',
      'wild_skip',
      'wild_reverse',
      'wild_pass',
      'wild_10',
      'wild_0',
      'wild_redeal',
    ];
    const sortedWilds = [...wildCards].sort(
      (a, b) => priorityOrder.indexOf(a.type) - priorityOrder.indexOf(b.type)
    );
    return { action: 'play', card: sortedWilds[0] };
  }

  // 3. Otherwise play a '0' number card
  if (zeroCards.length > 0) {
    return { action: 'play', card: zeroCards[0] };
  }

  return { action: 'play', card: safeCards[0] };
}

/**
 * Evaluates win condition based on variant ('standard', 'sudden-death', 'team').
 */
export function evaluateWinner(
  players: StayAlivePlayer[],
  variant: StayAliveVariant,
  teamLives: { ALPHA: number; OMEGA: number }
): { id: string; name: string; reason: string; team?: 'ALPHA' | 'OMEGA' } | null {
  if (variant === 'team') {
    if (teamLives.ALPHA <= 0) {
      const team2Names = players
        .filter(p => p.team === 'OMEGA')
        .map(p => p.name)
        .join(' & ');
      return {
        id: 'TEAM_OMEGA',
        name: `TEAM 2 (${team2Names || 'OMEGA'})`,
        reason: 'Team 1 flipped all 5 shared A-L-I-V-E cards and was eliminated!',
        team: 'OMEGA',
      };
    }
    if (teamLives.OMEGA <= 0) {
      const team1Names = players
        .filter(p => p.team === 'ALPHA')
        .map(p => p.name)
        .join(' & ');
      return {
        id: 'TEAM_ALPHA',
        name: `TEAM 1 (${team1Names || 'ALPHA'})`,
        reason: 'Team 2 flipped all 5 shared A-L-I-V-E cards and was eliminated!',
        team: 'ALPHA',
      };
    }
    return null;
  }

  const eliminatedPlayers = players.filter(p => p.eliminated || p.lives <= 0);
  const alivePlayers = players.filter(p => !p.eliminated && p.lives > 0);

  if (variant === 'sudden-death' && eliminatedPlayers.length > 0 && alivePlayers.length > 0) {
    // Sudden Death: As soon as the 1st player loses all lives, lowest sum of number cards in hand wins!
    const sorted = [...alivePlayers].sort((a, b) => {
      const sumA = getHandNumberSum(a.hand);
      const sumB = getHandNumberSum(b.hand);
      if (sumA !== sumB) return sumA - sumB;
      return b.lives - a.lives;
    });
    const best = sorted[0];
    const bestSum = getHandNumberSum(best.hand);
    return {
      id: best.id,
      name: best.name,
      reason: `Sudden Death Triggered! Won with lowest hand number sum (${bestSum} pts)!`,
    };
  }

  // Standard: Last player standing wins
  if (alivePlayers.length === 1) {
    return {
      id: alivePlayers[0].id,
      name: alivePlayers[0].name,
      reason: `Last Hero Standing with ${alivePlayers[0].lives} ALIVE ${
        alivePlayers[0].lives === 1 ? 'life' : 'lives'
      } remaining!`,
    };
  }

  return null;
}
