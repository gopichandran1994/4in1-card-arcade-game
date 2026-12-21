/**
 * Donkey Master — Core State Engine & Multi-Tier Bot AI
 *
 * Rules Implemented:
 * 1. Standard 52-card deck (No Jokers). Shuffled and dealt clockwise completely to all players (3 to 6 players).
 * 2. First Lead: Player holding the Ace of Spades (A♠) MUST start the round by playing A♠ face-up.
 * 3. Subsequent Leads: Winner of a clean trick (Scenario A) or penalised picker of a Cutting Card trick (Scenario B) leads the next trick with any card.
 *    (If the clean-trick winner just went Safe on that card, lead passes clockwise to the next active player).
 * 4. Turn Order: Clockwise around active players, skipping players who are already "Safe" (0 cards).
 * 5. Following Suit: Players MUST play a card matching the led suit if they hold one.
 * 6. Scenario A (All Follow Suit): When all active players in the trick follow suit, the highest card of the led suit wins the trick.
 *    The trick cards are permanently discarded, and the trick winner leads the next trick.
 * 7. Scenario B (Cutting Card / Off-Suit Played): If a player cannot follow suit, they play any off-suit card ("Cutting Card").
 *    This IMMEDIATELY halts the trick! The player who played the highest card of the original led suit must pick up all cards
 *    on the table into their hand, and that penalised player leads the next trick.
 * 8. Winning ("Safe"): Players become "Safe" and exit the round immediately when their hand size reaches 0.
 * 9. Losing ("The Donkey"): The final player left holding cards after all others are Safe loses and is crowned "The Donkey".
 */

export type DonkeySuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type DonkeyRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A
export type DonkeyBotDifficulty = 'easy' | 'medium' | 'hard';
export type DonkeyGameState = 'LOBBY' | 'PLAYING' | 'GAME_OVER';

export interface DonkeyCard {
  id: string;
  suit: DonkeySuit;
  rank: DonkeyRank;
  label: string; // e.g. "A♠", "10♥"
  title: string; // e.g. "Ace of Spades"
}

export interface DonkeyTrickPlay {
  playerId: string;
  playerName: string;
  card: DonkeyCard;
  isThulla: boolean; // True when played as an off-suit Cutting Card
}

export interface DonkeyCompletedTrick {
  id: string;
  ledSuit: DonkeySuit;
  plays: DonkeyTrickPlay[];
  outcome: 'CLEAN_DISCARD' | 'THULLA_PICKUP';
  targetPlayerId: string; // Winner (if CLEAN_DISCARD) or Penalised Picker (if THULLA_PICKUP)
  targetPlayerName: string;
  thullaByPlayerId?: string;
  thullaByPlayerName?: string;
  cuttingCard?: DonkeyCard;
  highestLedCard?: DonkeyCard;
  pickedUpCount?: number;
  summaryText: string;
  timestamp: number;
}

export interface DonkeyPlayer {
  id: string;
  name: string;
  avatarId: string;
  isBot: boolean;
  botDifficulty: DonkeyBotDifficulty;
  hand: DonkeyCard[];
  handCount: number;
  isSafe: boolean;
  safeRank: number | null; // 1st safe, 2nd safe, etc.
  isDonkey: boolean;
  isReady: boolean;
  connected: boolean;
  socketId?: string;
  lastActionText?: string;
}

export interface DonkeyChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface DonkeyEngineState {
  roomId: string;
  roomName: string;
  hostId: string;
  isPublic: boolean;
  maxPlayers: number; // 3 to 6
  botDifficulty: DonkeyBotDifficulty;
  turnTimeLimit?: number;
  turnDeadline?: number | null;
  turnRemainingMs?: number | null;
  gameState: DonkeyGameState;
  players: DonkeyPlayer[];
  currentTurnIndex: number;
  trickLeaderIndex: number;
  ledSuit: DonkeySuit | null;
  currentTrick: DonkeyTrickPlay[];
  ActiveTrickParticipants: string[]; // Snapshot of active player IDs at the start of the trick
  discardedCards: DonkeyCard[]; // Permanently discarded cards (used by Hard AI card counting)
  knownVoidSuits: Record<string, DonkeySuit[]>; // playerId -> suits known to be void (used by Hard AI)
  isFirstTurnOfRound: boolean; // True until Ace of Spades is played
  safeOrder: string[]; // Player IDs in order of becoming Safe
  donkeyPlayerId: string | null;
  lastCompletedTrick: DonkeyCompletedTrick | null;
  lastEventBanner: string;
  roundNumber: number;
  chat: DonkeyChatMessage[];
}

export interface DonkeyClientState extends Omit<DonkeyEngineState, 'discardedCards'> {
  discardedCount: number;
  discardedCards: DonkeyCard[];
}

export interface DonkeyRoomSummary {
  roomId: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  botDifficulty: DonkeyBotDifficulty;
  turnTimeLimit?: number;
  isPublic: boolean;
  gameState: DonkeyGameState;
}

export const SUIT_ORDER: Record<DonkeySuit, number> = {
  spades: 0,
  hearts: 1,
  diamonds: 2,
  clubs: 3,
};

export const SUIT_SYMBOLS: Record<DonkeySuit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const SUIT_NAMES: Record<DonkeySuit, string> = {
  spades: 'Spades',
  hearts: 'Hearts',
  diamonds: 'Diamonds',
  clubs: 'Clubs',
};

export const RANK_LABELS: Record<DonkeyRank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export const RANK_NAMES: Record<DonkeyRank, string> = {
  2: 'Two',
  3: 'Three',
  4: 'Four',
  5: 'Five',
  6: 'Six',
  7: 'Seven',
  8: 'Eight',
  9: 'Nine',
  10: 'Ten',
  11: 'Jack',
  12: 'Queen',
  13: 'King',
  14: 'Ace',
};

export const DONKEY_BOT_NAMES = [
  'Ryan',
  'Evelyn',
  'Caleb',
  'Hazel',
  'Dylan',
  'Lila',
  'Owen',
  'Scarlett',
  'Aiden',
  'Chloe',
];

export interface DonkeyAvatarMeta {
  id: string;
  name: string;
  gender: 'male' | 'female';
  img: string;
  ring: string;
  tagline: string;
  priceCoins: number;
  isFreeStarter?: boolean;
}

export const DONKEY_AVATARS: DonkeyAvatarMeta[] = [
  {
    id: 'ryan',
    name: 'Ryan',
    gender: 'male',
    img: './assets/donkey-avatars/ryan.png',
    ring: '#3b82f6',
    tagline: 'Card Strategist',
    priceCoins: 0,
    isFreeStarter: true,
  },
  {
    id: 'evelyn',
    name: 'Evelyn',
    gender: 'female',
    img: './assets/donkey-avatars/evelyn.png',
    ring: '#ec4899',
    tagline: 'Trick Master',
    priceCoins: 0,
    isFreeStarter: true,
  },
  {
    id: 'caleb',
    name: 'Caleb',
    gender: 'male',
    img: './assets/donkey-avatars/caleb.png',
    ring: '#10b981',
    tagline: 'Sharp Ace',
    priceCoins: 500,
  },
  {
    id: 'hazel',
    name: 'Hazel',
    gender: 'female',
    img: './assets/donkey-avatars/hazel.png',
    ring: '#a855f7',
    tagline: 'Suit Tactician',
    priceCoins: 500,
  },
  {
    id: 'dylan',
    name: 'Dylan',
    gender: 'male',
    img: './assets/donkey-avatars/dylan.png',
    ring: '#f97316',
    tagline: 'Bold Leader',
    priceCoins: 1200,
  },
  {
    id: 'lila',
    name: 'Lila',
    gender: 'female',
    img: './assets/donkey-avatars/lila.png',
    ring: '#eab308',
    tagline: 'Cutting Card Pro',
    priceCoins: 1200,
  },
  {
    id: 'owen',
    name: 'Owen',
    gender: 'male',
    img: './assets/donkey-avatars/owen.png',
    ring: '#06b6d4',
    tagline: 'Card Counter',
    priceCoins: 2400,
  },
  {
    id: 'scarlett',
    name: 'Scarlett',
    gender: 'female',
    img: './assets/donkey-avatars/scarlett.png',
    ring: '#f43f5e',
    tagline: 'Royal Queen',
    priceCoins: 2400,
  },
  {
    id: 'aiden',
    name: 'Aiden',
    gender: 'male',
    img: './assets/donkey-avatars/aiden.png',
    ring: '#6366f1',
    tagline: 'Ace Hunter',
    priceCoins: 4500,
  },
  {
    id: 'chloe',
    name: 'Chloe',
    gender: 'female',
    img: './assets/donkey-avatars/chloe.png',
    ring: '#14b8a6',
    tagline: 'Grand Champion',
    priceCoins: 8000,
  },
];

/**
 * Generates a standard 52-card deck (no Jokers) and shuffles it with Fisher-Yates.
 */
export function createDonkeyDeck(): DonkeyCard[] {
  const suits: DonkeySuit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const ranks: DonkeyRank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const deck: DonkeyCard[] = [];

  for (const suit of suits) {
    for (const rank of ranks) {
      const symbol = SUIT_SYMBOLS[suit];
      const rLabel = RANK_LABELS[rank];
      deck.push({
        id: `${suit}_${rank}`,
        suit,
        rank,
        label: `${rLabel}${symbol}`,
        title: `${RANK_NAMES[rank]} of ${SUIT_NAMES[suit]}`,
      });
    }
  }

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck;
}

/**
 * Sorts a player's hand cleanly by Suit (Spades, Hearts, Diamonds, Clubs) and ascending Rank (2..A).
 */
export function sortDonkeyHand(hand: DonkeyCard[]): DonkeyCard[] {
  return [...hand].sort((a, b) => {
    const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    if (suitDiff !== 0) return suitDiff;
    return a.rank - b.rank;
  });
}

/**
 * Finds the next active (non-Safe) player index moving clockwise starting after `fromIndex`.
 */
export function getNextActivePlayerIndex(players: DonkeyPlayer[], fromIndex: number): number {
  const total = players.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (fromIndex + offset) % total;
    if (!players[idx].isSafe && players[idx].hand.length > 0) {
      return idx;
    }
  }
  return fromIndex;
}

/**
 * Returns the list of legal playable card IDs for the given player in the current state.
 */
export function getLegalCardIdsForPlayer(
  state: DonkeyEngineState,
  player: DonkeyPlayer
): Set<string> {
  const legal = new Set<string>();
  if (state.gameState !== 'PLAYING' || player.isSafe || player.hand.length === 0) {
    return legal;
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== player.id) {
    return legal;
  }

  // Rule 1: First lead of the round MUST be the Ace of Spades (A♠)
  if (state.isFirstTurnOfRound) {
    const aceOfSpades = player.hand.find(c => c.suit === 'spades' && c.rank === 14);
    if (aceOfSpades) {
      legal.add(aceOfSpades.id);
      return legal;
    }
  }

  // Rule 2: Leading a new trick -> any card in hand is legal
  if (!state.ledSuit || state.currentTrick.length === 0) {
    player.hand.forEach(c => legal.add(c.id));
    return legal;
  }

  // Rule 3: Following suit -> MUST play a card of `state.ledSuit` if holding at least one
  const sameSuitCards = player.hand.filter(c => c.suit === state.ledSuit);
  if (sameSuitCards.length > 0) {
    sameSuitCards.forEach(c => legal.add(c.id));
    return legal;
  }

  // Rule 4: No cards of ledSuit -> Player may play ANY card from another suit (Cutting Card!)
  player.hand.forEach(c => legal.add(c.id));
  return legal;
}

/**
 * Initializes or restarts a Donkey Master match, dealing all 52 cards clockwise
 * and setting the initial turn to the holder of the Ace of Spades (A♠).
 */
export function initializeDonkeyMatch(existingState: DonkeyEngineState): DonkeyEngineState {
  const state: DonkeyEngineState = JSON.parse(JSON.stringify(existingState));

  // Ensure total players is between 3 and 6 by filling any open slots with AI bots if needed
  const targetCount = Math.min(6, Math.max(3, state.maxPlayers || 4));
  const usedNames = new Set(state.players.map(p => p.name));
  const usedAvatars = new Set(state.players.map(p => p.avatarId));

  while (state.players.length < targetCount) {
    const avatar =
      DONKEY_AVATARS.find(a => !usedAvatars.has(a.id) && !usedNames.has(a.name)) ||
      DONKEY_AVATARS[state.players.length % DONKEY_AVATARS.length];
    usedAvatars.add(avatar.id);

    const candidateName = !usedNames.has(avatar.name)
      ? avatar.name
      : DONKEY_BOT_NAMES.find(n => !usedNames.has(n)) || `Bot ${state.players.length + 1}`;
    usedNames.add(candidateName);

    state.players.push({
      id: `donkey_bot_${Date.now()}_${state.players.length}`,
      name: candidateName,
      avatarId: avatar.id,
      isBot: true,
      botDifficulty: state.botDifficulty || 'medium',
      hand: [],
      handCount: 0,
      isSafe: false,
      safeRank: null,
      isDonkey: false,
      isReady: true,
      connected: true,
    });
  }

  // Sync bot difficulty to room's selected difficulty
  state.players.forEach(p => {
    if (p.isBot) {
      p.botDifficulty = state.botDifficulty || 'medium';
    }
    p.hand = [];
    p.handCount = 0;
    p.isSafe = false;
    p.safeRank = null;
    p.isDonkey = false;
    p.lastActionText = undefined;
  });

  // Shuffle and deal all 52 cards clockwise
  const deck = createDonkeyDeck();
  const numPlayers = state.players.length;
  deck.forEach((card, i) => {
    state.players[i % numPlayers].hand.push(card);
  });

  // Sort each player's hand and find the holder of the Ace of Spades (A♠)
  let aceHolderIndex = 0;
  state.players.forEach((p, idx) => {
    p.hand = sortDonkeyHand(p.hand);
    p.handCount = p.hand.length;
    if (p.hand.some(c => c.suit === 'spades' && c.rank === 14)) {
      aceHolderIndex = idx;
    }
  });

  const aceHolder = state.players[aceHolderIndex];
  const activeIds = state.players.map(p => p.id);

  state.gameState = 'PLAYING';
  state.currentTurnIndex = aceHolderIndex;
  state.trickLeaderIndex = aceHolderIndex;
  state.ledSuit = null;
  state.currentTrick = [];
  state.ActiveTrickParticipants = activeIds;
  state.discardedCards = [];
  state.knownVoidSuits = {};
  state.isFirstTurnOfRound = true;
  state.safeOrder = [];
  state.donkeyPlayerId = null;
  state.lastCompletedTrick = null;
  state.roundNumber = (state.roundNumber || 0) + 1;
  state.lastEventBanner = `${aceHolder.name} holds the Ace of Spades (A♠) and leads the first trick!`;

  return state;
}

/**
 * Evaluates whether only 1 (or 0) active player remains with cards, crowning the Donkey if so.
 */
function checkAndFinalizeDonkeyGameOver(state: DonkeyEngineState): boolean {
  for (const p of state.players) {
    if (!p.isSafe && p.hand.length === 0) {
      p.isSafe = true;
      state.safeOrder.push(p.id);
      p.safeRank = state.safeOrder.length;
      p.lastActionText = `SAFE (#${p.safeRank})`;
    }
  }

  const remainingPlayers = state.players.filter(p => !p.isSafe && p.hand.length > 0);
  if (remainingPlayers.length <= 1) {
    state.gameState = 'GAME_OVER';
    state.currentTrick = [];
    state.ledSuit = null;

    if (remainingPlayers.length === 1) {
      const loser = remainingPlayers[0];
      loser.isDonkey = true;
      loser.lastActionText = 'DONKEY 🫏';
      state.donkeyPlayerId = loser.id;
      state.lastEventBanner = `🫏 GAME OVER! All others escaped Safe — ${loser.name} is crowned THE DONKEY!`;
    } else {
      const lastPlayerId = state.safeOrder[state.safeOrder.length - 1];
      const loser = state.players.find(p => p.id === lastPlayerId) || state.players[0];
      loser.isDonkey = true;
      loser.isSafe = false;
      loser.safeRank = null;
      state.donkeyPlayerId = loser.id;
      state.lastEventBanner = `🫏 GAME OVER! ${loser.name} was the last player out and is crowned THE DONKEY!`;
    }
    return true;
  }

  return false;
}

/**
 * Finds the highest-ranking play of the original `ledSuit` in the current trick.
 */
function findHighestLedSuitPlay(
  trick: DonkeyTrickPlay[],
  ledSuit: DonkeySuit
): DonkeyTrickPlay {
  const ledPlays = trick.filter(t => t.card.suit === ledSuit);
  let highest = ledPlays[0] || trick[0];
  for (const play of ledPlays) {
    if (play.card.rank > highest.card.rank) {
      highest = play;
    }
  }
  return highest;
}

/**
 * Applies a card play from `playerId` and resolves:
 * - Immediate Cutting Card penalty pickup (Scenario B) if off-suit is played
 * - Trick completion (Scenario A) if all active participants in the trick have followed suit
 * - Advancing turn clockwise to the next active player
 */
export function applyDonkeyPlayCard(
  existingState: DonkeyEngineState,
  playerId: string,
  cardId: string
): { nextState: DonkeyEngineState; error?: string } {
  const state: DonkeyEngineState = JSON.parse(JSON.stringify(existingState));

  if (state.gameState !== 'PLAYING') {
    return { nextState: state, error: 'Game is not currently active.' };
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { nextState: state, error: 'It is not your turn.' };
  }

  const cardIndex = activePlayer.hand.findIndex(c => c.id === cardId);
  if (cardIndex === -1) {
    return { nextState: state, error: 'Card not found in hand.' };
  }

  const card = activePlayer.hand[cardIndex];
  const legalIds = getLegalCardIdsForPlayer(state, activePlayer);
  if (!legalIds.has(card.id)) {
    if (state.isFirstTurnOfRound) {
      return {
        nextState: state,
        error: 'The round must begin with the Ace of Spades (A♠)!',
      };
    }
    return {
      nextState: state,
      error: `You must follow the led suit (${SUIT_NAMES[state.ledSuit!]})!`,
    };
  }

  const isLeadingTrick = state.currentTrick.length === 0 || !state.ledSuit;
  if (isLeadingTrick) {
    state.ledSuit = card.suit;
    state.trickLeaderIndex = state.currentTurnIndex;
    state.ActiveTrickParticipants = state.players
      .filter(p => !p.isSafe && p.hand.length > 0)
      .map(p => p.id);
  }

  const ledSuit = state.ledSuit!;
  const isCuttingCard = !isLeadingTrick && card.suit !== ledSuit;

  // Remove card from player's hand
  activePlayer.hand.splice(cardIndex, 1);
  activePlayer.hand = sortDonkeyHand(activePlayer.hand);
  activePlayer.handCount = activePlayer.hand.length;
  state.isFirstTurnOfRound = false;

  const trickPlay: DonkeyTrickPlay = {
    playerId: activePlayer.id,
    playerName: activePlayer.name,
    card,
    isThulla: isCuttingCard,
  };
  state.currentTrick.push(trickPlay);
  activePlayer.lastActionText = isCuttingCard ? `Cut ${card.label}!` : `🃏 ${card.label}`;

  // =========================================================================
  // SCENARIO B: CUTTING CARD (OFF-SUIT PLAYED) -> IMMEDIATELY HALTS THE TRICK!
  // =========================================================================
  if (isCuttingCard) {
    if (!state.knownVoidSuits[activePlayer.id]) {
      state.knownVoidSuits[activePlayer.id] = [];
    }
    if (!state.knownVoidSuits[activePlayer.id].includes(ledSuit)) {
      state.knownVoidSuits[activePlayer.id].push(ledSuit);
    }

    // Find the player who laid the highest card of the original led suit
    const highestPlay = findHighestLedSuitPlay(state.currentTrick, ledSuit);
    const penalisedIndex = state.players.findIndex(p => p.id === highestPlay.playerId);
    const penalisedPlayer = state.players[penalisedIndex] || state.players[state.trickLeaderIndex];

    // If the player who played the Cutting Card just emptied their hand, they immediately go SAFE!
    if (activePlayer.hand.length === 0 && !activePlayer.isSafe) {
      activePlayer.isSafe = true;
      state.safeOrder.push(activePlayer.id);
      activePlayer.safeRank = state.safeOrder.length;
      activePlayer.lastActionText = `SAFE (#${activePlayer.safeRank})`;
    }

    // Penalised player picks up all cards currently on the table
    const tableCards = state.currentTrick.map(t => t.card);
    penalisedPlayer.isSafe = false;
    penalisedPlayer.safeRank = null;
    state.safeOrder = state.safeOrder.filter(id => id !== penalisedPlayer.id);

    penalisedPlayer.hand = sortDonkeyHand([...penalisedPlayer.hand, ...tableCards]);
    penalisedPlayer.handCount = penalisedPlayer.hand.length;
    penalisedPlayer.lastActionText = `Picked up ${tableCards.length} cards!`;

    const summaryText = `⚡ CUTTING CARD! ${activePlayer.name} put ${card.label} (${card.title}) on ${penalisedPlayer.name} (${highestPlay.card.label}) — ${penalisedPlayer.name} picks up all ${tableCards.length} cards!`;

    state.lastCompletedTrick = {
      id: `trick_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ledSuit,
      plays: [...state.currentTrick],
      outcome: 'THULLA_PICKUP',
      targetPlayerId: penalisedPlayer.id,
      targetPlayerName: penalisedPlayer.name,
      thullaByPlayerId: activePlayer.id,
      thullaByPlayerName: activePlayer.name,
      cuttingCard: card,
      highestLedCard: highestPlay.card,
      pickedUpCount: tableCards.length,
      summaryText,
      timestamp: Date.now(),
    };

    state.lastEventBanner = summaryText;
    state.currentTrick = [];
    state.ledSuit = null;

    if (checkAndFinalizeDonkeyGameOver(state)) {
      return { nextState: state };
    }

    state.currentTurnIndex = penalisedIndex >= 0 ? penalisedIndex : 0;
    state.trickLeaderIndex = state.currentTurnIndex;
    state.ActiveTrickParticipants = state.players
      .filter(p => !p.isSafe && p.hand.length > 0)
      .map(p => p.id);

    return { nextState: state };
  }

  const expectedPlaysCount = state.ActiveTrickParticipants.length;

  // =========================================================================
  // SCENARIO A: ALL ACTIVE PLAYERS FOLLOWED SUIT -> TRICK COMPLETE!
  // =========================================================================
  if (state.currentTrick.length >= expectedPlaysCount) {
    const highestPlay = findHighestLedSuitPlay(state.currentTrick, ledSuit);
    const winnerIndex = state.players.findIndex(p => p.id === highestPlay.playerId);
    const trickWinner = state.players[winnerIndex] || activePlayer;

    const trickCards = state.currentTrick.map(t => t.card);
    state.discardedCards.push(...trickCards);

    for (const p of state.players) {
      if (!p.isSafe && p.hand.length === 0) {
        p.isSafe = true;
        state.safeOrder.push(p.id);
        p.safeRank = state.safeOrder.length;
        p.lastActionText = `SAFE (#${p.safeRank})`;
      }
    }

    const summaryText = `✨ Clean Trick! ${trickWinner.name} won with ${highestPlay.card.label} — ${trickCards.length} cards discarded!`;

    state.lastCompletedTrick = {
      id: `trick_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ledSuit,
      plays: [...state.currentTrick],
      outcome: 'CLEAN_DISCARD',
      targetPlayerId: trickWinner.id,
      targetPlayerName: trickWinner.name,
      highestLedCard: highestPlay.card,
      pickedUpCount: trickCards.length,
      summaryText,
      timestamp: Date.now(),
    };

    state.lastEventBanner = summaryText;
    state.currentTrick = [];
    state.ledSuit = null;

    if (checkAndFinalizeDonkeyGameOver(state)) {
      return { nextState: state };
    }

    if (!trickWinner.isSafe && trickWinner.hand.length > 0 && winnerIndex >= 0) {
      state.currentTurnIndex = winnerIndex;
    } else {
      state.currentTurnIndex = getNextActivePlayerIndex(
        state.players,
        winnerIndex >= 0 ? winnerIndex : state.currentTurnIndex
      );
    }
    state.trickLeaderIndex = state.currentTurnIndex;
    state.ActiveTrickParticipants = state.players
      .filter(p => !p.isSafe && p.hand.length > 0)
      .map(p => p.id);

    return { nextState: state };
  }

  // =========================================================================
  // TRICK CONTINUES TO NEXT ACTIVE PLAYER CLOCKWISE
  // =========================================================================
  const currentHighestPlay = findHighestLedSuitPlay(state.currentTrick, ledSuit);
  if (
    activePlayer.hand.length === 0 &&
    !activePlayer.isSafe &&
    currentHighestPlay.playerId !== activePlayer.id
  ) {
    activePlayer.isSafe = true;
    state.safeOrder.push(activePlayer.id);
    activePlayer.safeRank = state.safeOrder.length;
    activePlayer.lastActionText = `SAFE (#${activePlayer.safeRank})`;

    if (checkAndFinalizeDonkeyGameOver(state)) {
      return { nextState: state };
    }
  }

  const playedIds = new Set(state.currentTrick.map(t => t.playerId));
  const total = state.players.length;
  let nextIdx = state.currentTurnIndex;

  for (let offset = 1; offset <= total; offset++) {
    const candidateIdx = (state.currentTurnIndex + offset) % total;
    const candidate = state.players[candidateIdx];
    if (
      state.ActiveTrickParticipants.includes(candidate.id) &&
      !playedIds.has(candidate.id) &&
      !candidate.isSafe &&
      candidate.hand.length > 0
    ) {
      nextIdx = candidateIdx;
      break;
    }
  }

  const nextPlayer = state.players[nextIdx];
  state.currentTurnIndex = nextIdx;
  state.lastEventBanner = `${activePlayer.name} played ${card.label}. Waiting for ${nextPlayer.name} to follow ${SUIT_NAMES[ledSuit]} (${SUIT_SYMBOLS[ledSuit]})...`;

  return { nextState: state };
}

/**
 * ============================================================================
 * MULTI-TIER BOT AI SYSTEM (EASY, MEDIUM, HARD)
 * ============================================================================
 */
export function chooseDonkeyBotCard(
  state: DonkeyEngineState,
  bot: DonkeyPlayer
): DonkeyCard {
  const legalIds = getLegalCardIdsForPlayer(state, bot);
  const legalCards = bot.hand.filter(c => legalIds.has(c.id));

  if (legalCards.length === 0) {
    return bot.hand[0];
  }
  if (legalCards.length === 1) {
    return legalCards[0];
  }

  const difficulty: DonkeyBotDifficulty = bot.botDifficulty || state.botDifficulty || 'medium';

  // 1. EASY AI: Completely random legal card (unchanged)
  if (difficulty === 'easy') {
    const randIndex = Math.floor(Math.random() * legalCards.length);
    return legalCards[randIndex];
  }

  const isLeading = !state.ledSuit || state.currentTrick.length === 0;
  const ledSuit = state.ledSuit;
  const isCuttingMove = !isLeading && ledSuit !== null && legalCards[0].suit !== ledSuit;

  const mySuitCounts: Record<DonkeySuit, number> = {
    spades: 0,
    hearts: 0,
    diamonds: 0,
    clubs: 0,
  };
  bot.hand.forEach(c => {
    mySuitCounts[c.suit]++;
  });

  const activeOpponents = state.players.filter(
    p => p.id !== bot.id && !p.isSafe && p.handCount > 0
  );

  // 2. MEDIUM AI: Smart tactical card shedding, high-under-high ducking, and void awareness
  if (difficulty === 'medium') {
    if (isCuttingMove) {
      // Throw highest card, preferring singletons (to void another suit) or longest suits
      const sortedCut = [...legalCards].sort((a, b) => {
        const aSingletonBonus = mySuitCounts[a.suit] === 1 && a.rank >= 10 ? 2 : 0;
        const bSingletonBonus = mySuitCounts[b.suit] === 1 && b.rank >= 10 ? 2 : 0;
        if (b.rank + bSingletonBonus !== a.rank + aSingletonBonus) {
          return b.rank + bSingletonBonus - (a.rank + aSingletonBonus);
        }
        return mySuitCounts[b.suit] - mySuitCounts[a.suit];
      });
      return sortedCut[0];
    }

    if (isLeading) {
      let bestLead = legalCards[0];
      let bestLeadScore = -Infinity;

      for (const card of legalCards) {
        let score = 0;
        const discardedInSuit = state.discardedCards.filter(c => c.suit === card.suit).length;
        const opponentVoidInSuit = activeOpponents.some(opp =>
          (state.knownVoidSuits[opp.id] || []).includes(card.suit)
        );

        if (opponentVoidInSuit) {
          // If an opponent is known void in this suit, only lead low cards to trap others
          if (card.rank <= 7) {
            score += 35 + (8 - card.rank) * 3;
          } else {
            score -= 60 + card.rank * 3;
          }
        } else if (discardedInSuit <= 4 && activeOpponents.length >= 2) {
          // Suit is fresh and nobody is known void: shed medium-high cards early
          if (card.rank >= 9 && card.rank <= 13) {
            score += 28 + card.rank * 2;
          } else if (card.rank === 14) {
            score += 22;
          } else {
            score += (14 - card.rank) * 2;
          }
        } else {
          // Later in the round: prefer safe low-to-mid leads
          score += (15 - card.rank) * 3.5;
        }

        // Prefer leading from longer suits or clearing a safe low singleton
        score += mySuitCounts[card.suit] * 2.5;
        if (mySuitCounts[card.suit] === 1 && card.rank <= 8) {
          score += 12;
        }

        if (score > bestLeadScore) {
          bestLeadScore = score;
          bestLead = card;
        }
      }

      return bestLead;
    }

    // Following suit in Medium mode
    const currentHighest = findHighestLedSuitPlay(state.currentTrick, ledSuit!);
    const isLastInTrick =
      state.currentTrick.length + 1 >= state.ActiveTrickParticipants.length;

    // Cards strictly below the current highest on table, sorted HIGHEST first (e.g. K under A)
    const duckingCards = legalCards
      .filter(c => c.rank < currentHighest.card.rank)
      .sort((a, b) => b.rank - a.rank);

    // Cards higher than the current highest on table, sorted LOWEST first
    const overtakingCards = legalCards
      .filter(c => c.rank > currentHighest.card.rank)
      .sort((a, b) => a.rank - b.rank);

    if (isLastInTrick) {
      // Last player in the trick: 0% chance of a Cutting Card! Trick will cleanly discard!
      if (duckingCards.length > 0 && duckingCards[0].rank >= 9) {
        return duckingCards[0];
      }
      const hasLowNextLead = bot.hand.some(c => c.rank <= 7);
      if (hasLowNextLead && overtakingCards.length > 0) {
        const highestOvertake = overtakingCards[overtakingCards.length - 1];
        if (highestOvertake.rank >= 10) {
          return highestOvertake;
        }
      }
      if (duckingCards.length > 0) {
        return duckingCards[0];
      }
      // Forced to overtake on last seat of a clean trick -> burn the highest card!
      return overtakingCards[overtakingCards.length - 1] || legalCards[0];
    }

    // Mid-trick: always dump the highest card safely underneath currentHighest
    if (duckingCards.length > 0) {
      return duckingCards[0];
    }

    // Forced to overtake mid-trick: check if suit is still fresh and un-voided
    const opponentVoidInLed = activeOpponents.some(opp =>
      (state.knownVoidSuits[opp.id] || []).includes(ledSuit!)
    );
    const discardedInLed = state.discardedCards.filter(c => c.suit === ledSuit).length;
    if (!opponentVoidInLed && discardedInLed <= 3) {
      return overtakingCards[overtakingCards.length - 1];
    }
    return overtakingCards[0] || legalCards[0];
  }

  // ==========================================================================
  // 3. HARD AI (Full Card Counting + Void Trap Setup + Endgame Targeting)
  // ==========================================================================
  const seenCardIds = new Set<string>();
  state.discardedCards.forEach(c => seenCardIds.add(c.id));
  state.currentTrick.forEach(t => seenCardIds.add(t.card.id));
  bot.hand.forEach(c => seenCardIds.add(c.id));

  // Count unseen cards (held by opponents) per suit
  const countUnseenInSuit = (suit: DonkeySuit, minRank = 2, maxRank = 14): number => {
    let count = 0;
    for (let r = minRank as DonkeyRank; r <= maxRank; r = (r + 1) as DonkeyRank) {
      if (!seenCardIds.has(`${suit}_${r}`)) {
        count++;
      }
    }
    return count;
  };

  // Identify the most dangerous opponent (human or player closest to going Safe)
  const threatOpponents = [...activeOpponents].sort((a, b) => {
    if (a.handCount !== b.handCount) return a.handCount - b.handCount;
    if (!a.isBot && b.isBot) return -1;
    if (a.isBot && !b.isBot) return 1;
    return 0;
  });
  const primaryTarget = threatOpponents[0];

  if (isCuttingMove) {
    const currentHighest = findHighestLedSuitPlay(state.currentTrick, ledSuit!);
    const victimId = currentHighest.playerId;

    const scoredCuts = legalCards.map(card => {
      let score = card.rank * 7; // Strongly prioritize dumping A, K, Q, J

      // Huge bonus for dumping a high singleton so the bot voids another suit
      if (mySuitCounts[card.suit] === 1 && card.rank >= 9) {
        score += 36;
      }

      // Bonus if the bot also holds a low card (<= 7) in this suit to trap the victim later
      const holdsLowTrapInSameSuit = bot.hand.some(
        c => c.id !== card.id && c.suit === card.suit && c.rank <= 7
      );
      if (holdsLowTrapInSameSuit && card.rank >= 11) {
        score += 28;
      }

      // Bonus if other opponents are known void in card.suit (making this card a future cut magnet for the victim)
      const othersVoid = activeOpponents.some(
        opp => opp.id !== victimId && (state.knownVoidSuits[opp.id] || []).includes(card.suit)
      );
      if (othersVoid && card.rank >= 10) {
        score += 22;
      }

      // Never waste safe low cards (2..6) as a Cutting Card if high cards exist
      if (card.rank <= 6) {
        score -= 45;
      }

      score += mySuitCounts[card.suit] * 3;
      return { card, score };
    });

    scoredCuts.sort((a, b) => b.score - a.score);
    return scoredCuts[0].card;
  }

  if (isLeading) {
    let bestCard = legalCards[0];
    let bestScore = -Infinity;

    for (const candidate of legalCards) {
      let score = 0;
      const suit = candidate.suit;
      const unseenTotal = countUnseenInSuit(suit, 2, 14);
      const unseenHigher = countUnseenInSuit(suit, candidate.rank + 1, 14);
      const unseenLower = countUnseenInSuit(suit, 2, candidate.rank - 1);

      const voidOpponents = activeOpponents.filter(opp =>
        (state.knownVoidSuits[opp.id] || []).includes(suit)
      );
      const nonVoidOpponents = activeOpponents.filter(
        opp => !(state.knownVoidSuits[opp.id] || []).includes(suit)
      );
      const anyOpponentVoid = voidOpponents.length > 0;

      if (unseenTotal === 0) {
        // Every opponent is void in this suit! Leading it guarantees eating a Cut!
        score -= 220 + candidate.rank * 5;
      } else if (anyOpponentVoid) {
        if (unseenHigher === 0) {
          // Bot's card is the highest remaining in this suit and someone is void -> guaranteed self-trap!
          score -= 180 + candidate.rank * 4;
        } else {
          // TRAP PLAY: At least one non-void opponent holds a higher card in this suit AND another opponent is void!
          score += 55 + unseenHigher * 10 - candidate.rank * 3;
          // Extra bonus if the primary threat (or human) is not void and likely holds the higher card
          if (primaryTarget && nonVoidOpponents.some(o => o.id === primaryTarget.id)) {
            score += 30;
          }
        }
      } else {
        // No opponent is known void in this suit yet
        if (unseenTotal >= activeOpponents.length + 3) {
          // Fresh suit with plenty of cards out: safely burn high cards (A, K, Q, J, 10) while everyone must follow!
          if (candidate.rank >= 10) {
            score += 48 + candidate.rank * 3;
          } else {
            score += 20 + candidate.rank;
          }
        } else if (unseenHigher > 0 && candidate.rank <= 7) {
          // Suit is drying up (someone might secretly be void): lead a low card so an opponent overtakes it
          score += 46 + (8 - candidate.rank) * 4;
        } else if (unseenHigher === 0 && unseenTotal <= activeOpponents.length) {
          // High risk someone is newly void and bot holds the boss card
          score -= 75 + candidate.rank * 3;
        } else {
          score += (15 - candidate.rank) * 4 - unseenLower * 2;
        }
      }

      // Bonus for voiding a safe singleton suit so the bot can cut future tricks
      if (mySuitCounts[suit] === 1 && candidate.rank <= 8 && unseenHigher >= 1) {
        score += 26;
      }

      score += mySuitCounts[suit] * 3;

      if (score > bestScore) {
        bestScore = score;
        bestCard = candidate;
      }
    }

    return bestCard;
  }

  // ==========================================================================
  // HARD AI: FOLLOWING SUIT IN AN ACTIVE TRICK
  // ==========================================================================
  const currentHighest = findHighestLedSuitPlay(state.currentTrick, ledSuit!);
  const isLastInTrick =
    state.currentTrick.length + 1 >= state.ActiveTrickParticipants.length;

  // Players who still have to act after this bot in the current trick
  const playedIds = new Set(state.currentTrick.map(t => t.playerId));
  playedIds.add(bot.id);
  const yetToPlayOpponents = state.players.filter(
    p =>
      state.ActiveTrickParticipants.includes(p.id) &&
      !playedIds.has(p.id) &&
      !p.isSafe &&
      p.handCount > 0
  );

  // Ducking cards (< currentHighest), sorted HIGHEST first so duckingCards[0] sheds maximum rank safely
  const duckingCards = legalCards
    .filter(c => c.rank < currentHighest.card.rank)
    .sort((a, b) => b.rank - a.rank);

  // Overtaking cards (> currentHighest), sorted LOWEST first
  const overtakingCards = legalCards
    .filter(c => c.rank > currentHighest.card.rank)
    .sort((a, b) => a.rank - b.rank);

  if (isLastInTrick) {
    // 0% chance of being cut! The trick is guaranteed to be discarded cleanly.
    const highestOvertake =
      overtakingCards.length > 0 ? overtakingCards[overtakingCards.length - 1] : null;
    const highestDuck = duckingCards.length > 0 ? duckingCards[0] : null;

    if (highestOvertake) {
      // Check if the bot has a safe or trap lead ready for the next trick
      const hasGoodNextLead = bot.hand.some(
        c =>
          c.id !== highestOvertake.id &&
          (c.rank <= 7 || countUnseenInSuit(c.suit, 2, 14) >= activeOpponents.length + 3)
      );

      // Burn a high card (J, Q, K, A) on the last seat of a guaranteed clean trick!
      if (
        hasGoodNextLead &&
        highestOvertake.rank >= 11 &&
        (!highestDuck || highestOvertake.rank - highestDuck.rank >= 2)
      ) {
        return highestOvertake;
      }
    }

    if (highestDuck) {
      return highestDuck;
    }

    // Forced to overtake on the final seat of a clean trick: always burn the highest card!
    return highestOvertake || legalCards[0];
  }

  // Mid-trick (other players act after this bot)
  if (duckingCards.length > 0) {
    // Safely dump the highest possible card underneath currentHighest
    return duckingCards[0];
  }

  // Bot holds NO card below currentHighest -> forced to overtake!
  const someoneAfterKnownVoid = yetToPlayOpponents.some(opp =>
    (state.knownVoidSuits[opp.id] || []).includes(ledSuit!)
  );
  const unseenInLed = countUnseenInSuit(ledSuit!, 2, 14);
  const highCutRisk =
    someoneAfterKnownVoid ||
    unseenInLed < yetToPlayOpponents.length + 1 ||
    yetToPlayOpponents.some(opp => opp.handCount <= 2);

  if (!highCutRisk && unseenInLed >= yetToPlayOpponents.length + 3) {
    // Suit is completely fresh and safe: burn highest card
    return overtakingCards[overtakingCards.length - 1];
  }

  // Cut risk exists: play the lowest overtaking card so a subsequent player has the highest chance to overtake us
  return overtakingCards[0] || legalCards[0];
}

/**
 * Instantly simulates the remainder of a solo Donkey Clash match (used when the human
 * player has already escaped Safe and chooses "Simulate Remaining Game" instead of watching).
 * Runs all remaining AI bot turns until `gameState === 'GAME_OVER'` and returns the final state.
 */
export function simulateRemainingDonkeyMatch(
  existingState: DonkeyEngineState
): DonkeyEngineState {
  let state: DonkeyEngineState = JSON.parse(JSON.stringify(existingState));
  let safetySteps = 0;
  const maxSteps = 800;

  while (state.gameState === 'PLAYING' && safetySteps < maxSteps) {
    safetySteps++;
    const activePlayer = state.players[state.currentTurnIndex];

    if (!activePlayer || activePlayer.isSafe || activePlayer.hand.length === 0) {
      if (checkAndFinalizeDonkeyGameOver(state)) {
        break;
      }
      state.currentTurnIndex = getNextActivePlayerIndex(
        state.players,
        state.currentTurnIndex
      );
      continue;
    }

    const chosenCard = chooseDonkeyBotCard(state, activePlayer);
    if (!chosenCard) {
      break;
    }

    const { nextState, error } = applyDonkeyPlayCard(
      state,
      activePlayer.id,
      chosenCard.id
    );
    if (error) {
      break;
    }
    state = nextState;
  }

  // Fallback safeguard if a rare 2-bot suit-lock exceeds maxSteps: crown the heaviest hand as Donkey
  if (state.gameState !== 'GAME_OVER') {
    const remaining = state.players
      .filter(p => !p.isSafe && p.hand.length > 0)
      .sort((a, b) => {
        if (a.hand.length !== b.hand.length) return a.hand.length - b.hand.length;
        const sumA = a.hand.reduce((acc, c) => acc + c.rank, 0);
        const sumB = b.hand.reduce((acc, c) => acc + c.rank, 0);
        return sumA - sumB;
      });

    for (let i = 0; i < remaining.length - 1; i++) {
      const p = remaining[i];
      p.hand = [];
      p.handCount = 0;
      p.isSafe = true;
      state.safeOrder.push(p.id);
      p.safeRank = state.safeOrder.length;
      p.lastActionText = `SAFE (#${p.safeRank})`;
    }

    checkAndFinalizeDonkeyGameOver(state);
  }

  return state;
}
