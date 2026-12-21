/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ColorClashColor = 'red' | 'yellow' | 'green' | 'blue';
export type ColorClashCardColor = ColorClashColor | 'wild';

export type ColorClashCardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface ColorClashCard {
  id: string;
  color: ColorClashCardColor;
  value: ColorClashCardValue;
  label: string;
  points: number;
}

export interface ColorClashCharacterAvatar {
  id: string;
  name: string;
  gender: 'male' | 'female';
  imageUrl: string;
  ringColor: string;
  pillBg: string;
  pillBorder: string;
  tagline: string;
  priceCoins: number;
  isFreeStarter?: boolean;
}

export type ColorClashBotDifficulty = 'easy' | 'medium' | 'hard';

export interface ColorClashPlayerLastMove {
  action: 'played' | 'drew';
  text: string;
  cardLabel?: string;
  cardColor?: ColorClashCardColor;
  timestamp: number;
}

export interface ColorClashPlayer {
  id: string;
  name: string;
  hand: ColorClashCard[];
  isBot: boolean;
  score: number;
  avatarColor: string;
  avatarId?: string;
  calledColorClash: boolean;
  /** Timestamp (ms) when the 2-second grace window expires after playing down to 1 card */
  colorClashGraceUntil: number;
  /** Tracks what this player most recently placed or drew so users can clearly see every bot's move */
  lastMove?: ColorClashPlayerLastMove;
  connected?: boolean;
  socketId?: string;
}

export type ColorClashGameState = 'LOBBY' | 'PLAYING' | 'GAME_OVER';

export interface ColorClashChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface ColorClashRoomSummary {
  roomId: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  botCount: number;
  turnTimeLimit?: number;
  isPublic: boolean;
  gameState: ColorClashGameState;
}

export interface ColorClashEngineState {
  roomId: string;
  roomName: string;
  hostId: string;
  isPublic: boolean;
  maxPlayers: number;
  botCount: number;
  botDifficulty?: ColorClashBotDifficulty;
  turnTimeLimit?: number;
  turnDeadline?: number | null;
  turnRemainingMs?: number | null;
  gameState: ColorClashGameState;
  deck: ColorClashCard[];
  discardPile: ColorClashCard[];
  players: ColorClashPlayer[];
  currentTurn: number;
  direction: 1 | -1;
  currentColor: ColorClashColor;
  /** Set when a player draws a playable card and must choose "Play Immediately" or "Keep Card" */
  pendingDrawnCard: {
    playerId: string;
    card: ColorClashCard;
  } | null;
  /** Set when the initial flipped card is a Wild and the first player must pick the starting color */
  awaitingInitialColorFrom: string | null;
  lastActionText: string;
  lastEventBanner: {
    id: string;
    text: string;
    type: 'clash' | 'catch' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4' | 'win';
  } | null;
  winner: ColorClashPlayer | null;
  roundPointsWon: number;
  chat: ColorClashChatMessage[];
}

export type ColorClashClientRoomState = Omit<ColorClashEngineState, 'deck'> & {
  deckCount: number;
};

export const COLOR_CLASH_COLORS: ColorClashColor[] = ['red', 'yellow', 'green', 'blue'];

export const COLOR_CLASH_CHARACTER_AVATARS: ColorClashCharacterAvatar[] = [
  {
    id: 'alex',
    name: 'Alex',
    gender: 'male',
    imageUrl: './assets/color-clash-avatars/alex.png',
    ringColor: '#3b82f6',
    pillBg: 'from-blue-500 to-blue-700',
    pillBorder: 'border-sky-300',
    tagline: 'Red Hoodie • Card Strategist',
    priceCoins: 0,
    isFreeStarter: true,
  },
  {
    id: 'mia',
    name: 'Mia',
    gender: 'female',
    imageUrl: './assets/color-clash-avatars/mia.png',
    ringColor: '#ec4899',
    pillBg: 'from-pink-500 to-rose-600',
    pillBorder: 'border-pink-300',
    tagline: 'Bright Smile • Wild Master',
    priceCoins: 0,
    isFreeStarter: true,
  },
  {
    id: 'noah',
    name: 'Noah',
    gender: 'male',
    imageUrl: './assets/color-clash-avatars/noah.png',
    ringColor: '#10b981',
    pillBg: 'from-emerald-500 to-green-700',
    pillBorder: 'border-emerald-300',
    tagline: 'Emerald Ace • Quick Shouter',
    priceCoins: 500,
  },
  {
    id: 'emma',
    name: 'Emma',
    gender: 'female',
    imageUrl: './assets/color-clash-avatars/emma.png',
    ringColor: '#a855f7',
    pillBg: 'from-purple-500 to-violet-700',
    pillBorder: 'border-purple-300',
    tagline: 'Sharp Glasses • Tactician',
    priceCoins: 500,
  },
  {
    id: 'leo',
    name: 'Leo',
    gender: 'male',
    imageUrl: './assets/color-clash-avatars/leo.png',
    ringColor: '#f97316',
    pillBg: 'from-amber-500 to-orange-600',
    pillBorder: 'border-amber-300',
    tagline: 'Gold Cap • Reverse Pro',
    priceCoins: 1200,
  },
  {
    id: 'ava',
    name: 'Ava',
    gender: 'female',
    imageUrl: './assets/color-clash-avatars/ava.png',
    ringColor: '#06b6d4',
    pillBg: 'from-cyan-500 to-teal-600',
    pillBorder: 'border-cyan-300',
    tagline: 'Cool Shades • High Roller',
    priceCoins: 1200,
  },
  {
    id: 'jay',
    name: 'Jay',
    gender: 'male',
    imageUrl: './assets/color-clash-avatars/jay.png',
    ringColor: '#eab308',
    pillBg: 'from-yellow-500 to-amber-600',
    pillBorder: 'border-yellow-200',
    tagline: 'Green Hoodie • Draw +4 Ace',
    priceCoins: 2400,
  },
  {
    id: 'zoe',
    name: 'Zoe',
    gender: 'female',
    imageUrl: './assets/color-clash-avatars/zoe.png',
    ringColor: '#f43f5e',
    pillBg: 'from-rose-500 to-pink-600',
    pillBorder: 'border-rose-300',
    tagline: 'Pink Beanie • Peace & Wilds',
    priceCoins: 2400,
  },
  {
    id: 'max',
    name: 'Max',
    gender: 'male',
    imageUrl: './assets/color-clash-avatars/max.png',
    ringColor: '#2563eb',
    pillBg: 'from-blue-600 to-indigo-700',
    pillBorder: 'border-blue-300',
    tagline: 'Blue Hoodie • Card Counter',
    priceCoins: 4500,
  },
  {
    id: 'sam',
    name: 'Sam',
    gender: 'male',
    imageUrl: './assets/color-clash-avatars/sam.png',
    ringColor: '#8b5cf6',
    pillBg: 'from-violet-600 to-purple-800',
    pillBorder: 'border-violet-300',
    tagline: 'Cool Beanie • Color Clash Legend',
    priceCoins: 8000,
  },
];

export function getColorClashAvatarById(avatarId?: string, fallbackIndex = 0): ColorClashCharacterAvatar {
  if (avatarId) {
    const found = COLOR_CLASH_CHARACTER_AVATARS.find(a => a.id === avatarId);
    if (found) return found;
  }
  return COLOR_CLASH_CHARACTER_AVATARS[fallbackIndex % COLOR_CLASH_CHARACTER_AVATARS.length];
}

export const COLOR_CLASH_BOT_NAMES: string[] = [
  'Alex',
  'Mia',
  'Noah',
  'Emma',
  'Leo',
  'Ava',
  'Jay',
  'Zoe',
  'Max',
  'Sam',
];

export const COLOR_CLASH_AVATAR_COLORS: string[] = [
  '#3b82f6', // Blue (Alex)
  '#ec4899', // Pink (Mia)
  '#10b981', // Emerald (Noah)
  '#a855f7', // Purple (Emma)
  '#f97316', // Orange (Leo)
  '#06b6d4', // Cyan (Ava)
  '#eab308', // Gold (Jay)
  '#f43f5e', // Rose (Zoe)
  '#2563eb', // Royal Blue (Max)
  '#8b5cf6', // Violet (Sam)
];

export function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getCardLabel(color: ColorClashCardColor, value: ColorClashCardValue): string {
  const colorTitle =
    color === 'wild' ? '' : `${color.charAt(0).toUpperCase()}${color.slice(1)} `;
  switch (value) {
    case 'skip':
      return `${colorTitle}Skip`;
    case 'reverse':
      return `${colorTitle}Reverse`;
    case 'draw2':
      return `${colorTitle}Draw Two (+2)`;
    case 'wild':
      return 'Wild';
    case 'wild4':
      return 'Wild Draw Four (+4)';
    default:
      return `${colorTitle}${value}`;
  }
}

export function getCardPoints(value: ColorClashCardValue): number {
  if (value === 'wild' || value === 'wild4') return 50;
  if (value === 'skip' || value === 'reverse' || value === 'draw2') return 20;
  return parseInt(value, 10) || 0;
}

/**
 * Generates the exact 108-card official Color Clash deck:
 * - For each of Red, Yellow, Green, Blue:
 *   - One '0' card (4 total)
 *   - Two each of '1' through '9' (72 total)
 *   - Two 'skip' cards (8 total)
 *   - Two 'reverse' cards (8 total)
 *   - Two 'draw2' cards (8 total)
 * - Four 'wild' cards (4 total)
 * - Four 'wild4' (Wild Draw Four) cards (4 total)
 * Total = 4 + 72 + 8 + 8 + 8 + 4 + 4 = 108 cards.
 */
export function createColorClashDeck(): ColorClashCard[] {
  const deck: ColorClashCard[] = [];
  let seq = 1;

  for (const color of COLOR_CLASH_COLORS) {
    // Single 0 per color
    deck.push({
      id: `cc_${seq++}_${color}_0`,
      color,
      value: '0',
      label: getCardLabel(color, '0'),
      points: 0,
    });

    // Two of each 1-9 per color
    const numbers: ColorClashCardValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    for (const num of numbers) {
      for (let copy = 0; copy < 2; copy++) {
        deck.push({
          id: `cc_${seq++}_${color}_${num}_${copy}`,
          color,
          value: num,
          label: getCardLabel(color, num),
          points: getCardPoints(num),
        });
      }
    }

    // Two each of Skip, Reverse, Draw Two per color
    const actions: ColorClashCardValue[] = ['skip', 'reverse', 'draw2'];
    for (const action of actions) {
      for (let copy = 0; copy < 2; copy++) {
        deck.push({
          id: `cc_${seq++}_${color}_${action}_${copy}`,
          color,
          value: action,
          label: getCardLabel(color, action),
          points: 20,
        });
      }
    }
  }

  // Four Wild and Four Wild Draw Four (+4)
  for (let i = 0; i < 4; i++) {
    deck.push({
      id: `cc_${seq++}_wild_${i}`,
      color: 'wild',
      value: 'wild',
      label: 'Wild',
      points: 50,
    });
    deck.push({
      id: `cc_${seq++}_wild4_${i}`,
      color: 'wild',
      value: 'wild4',
      label: 'Wild Draw Four (+4)',
      points: 50,
    });
  }

  return shuffleCards(deck);
}

/**
 * Validates whether a card can be legally played on the current discard pile.
 * - Matches active `currentColor`, OR matches `topCard.value` (number/symbol).
 * - Standard `wild` can be played anytime.
 * - `wild4` (Wild Draw Four) can ONLY be played if the player has NO cards in hand matching `currentColor`.
 */
export function canPlayColorClashCard(
  card: ColorClashCard,
  topCard: ColorClashCard | undefined,
  currentColor: ColorClashColor,
  playerHand: ColorClashCard[]
): boolean {
  if (!topCard) return true;

  if (card.value === 'wild') {
    return true;
  }

  if (card.value === 'wild4') {
    const hasMatchingColorInHand = playerHand.some(
      c => c.id !== card.id && c.color === currentColor
    );
    return !hasMatchingColorInHand;
  }

  if (card.color === currentColor) {
    return true;
  }

  if (card.value === topCard.value) {
    return true;
  }

  return false;
}

/**
 * Helper to draw N cards from the deck, automatically reshuffling the discard pile
 * (keeping the top discard card) if the draw pile runs low.
 */
export function drawCardsFromDeck(
  deck: ColorClashCard[],
  discardPile: ColorClashCard[],
  count: number
): {
  drawn: ColorClashCard[];
  nextDeck: ColorClashCard[];
  nextDiscardPile: ColorClashCard[];
} {
  let workingDeck = [...deck];
  let workingDiscard = [...discardPile];
  const drawn: ColorClashCard[] = [];

  for (let i = 0; i < count; i++) {
    if (workingDeck.length === 0) {
      if (workingDiscard.length <= 1) {
        // If even discard pile has no cards underneath, generate a fresh auxiliary deck so play never deadlocks
        workingDeck = createColorClashDeck();
      } else {
        const top = workingDiscard[workingDiscard.length - 1];
        const underCards = workingDiscard.slice(0, workingDiscard.length - 1);
        workingDeck = shuffleCards(underCards);
        workingDiscard = [top];
      }
    }
    const card = workingDeck.shift();
    if (card) {
      drawn.push(card);
    }
  }

  return {
    drawn,
    nextDeck: workingDeck,
    nextDiscardPile: workingDiscard,
  };
}

export function getNextTurnIndex(
  currentTurn: number,
  direction: 1 | -1,
  playerCount: number,
  steps = 1
): number {
  if (playerCount <= 0) return 0;
  return (((currentTurn + direction * steps) % playerCount) + playerCount) % playerCount;
}

export function calculateWinnerPoints(players: ColorClashPlayer[], winnerId: string): number {
  let total = 0;
  for (const p of players) {
    if (p.id === winnerId) continue;
    for (const c of p.hand) {
      total += c.points;
    }
  }
  return total;
}

/**
 * Chooses the color the player/bot holds the most of in their hand.
 */
export function chooseDominantColor(hand: ColorClashCard[]): ColorClashColor {
  const counts: Record<ColorClashColor, number> = {
    red: 0,
    yellow: 0,
    green: 0,
    blue: 0,
  };
  for (const c of hand) {
    if (c.color !== 'wild') {
      counts[c.color]++;
    }
  }
  let bestColor: ColorClashColor = COLOR_CLASH_COLORS[Math.floor(Math.random() * COLOR_CLASH_COLORS.length)];
  let bestCount = -1;
  for (const col of COLOR_CLASH_COLORS) {
    if (counts[col] > bestCount) {
      bestCount = counts[col];
      bestColor = col;
    }
  }
  return bestColor;
}

/**
 * Checks if any player is currently vulnerable to being caught for not shouting "CLASH!"
 * A player is vulnerable if:
 * - They have exactly 1 card in hand (`hand.length === 1`)
 * - They have NOT called Color Clash (`!calledColorClash`)
 * - For bots/opponents: after the 2-second grace window (`now >= colorClashGraceUntil`), or for human opponents immediately / after grace.
 */
export function getCatchablePlayers(players: ColorClashPlayer[], now = Date.now()): ColorClashPlayer[] {
  return players.filter(
    p => p.hand.length === 1 && !p.calledColorClash && now >= p.colorClashGraceUntil
  );
}

/**
 * Starts or restarts a full Color Clash match with 7 cards dealt to each player
 * and legal evaluation of the flipped initial top card.
 */
export function initializeColorClashMatch(baseState: ColorClashEngineState): ColorClashEngineState {
  let fullDeck = createColorClashDeck();
  const players: ColorClashPlayer[] = baseState.players.map((p, idx) => {
    const hand = fullDeck.splice(0, 7);
    return {
      ...p,
      hand,
      calledColorClash: false,
      colorClashGraceUntil: 0,
      lastMove: undefined,
      avatarColor: p.avatarColor || COLOR_CLASH_AVATAR_COLORS[idx % COLOR_CLASH_AVATAR_COLORS.length],
    };
  });

  // Flip top card for discard pile. Per official rules, if the first flipped card is Wild Draw Four,
  // return it to the deck, shuffle, and flip another card.
  let firstCard = fullDeck.shift()!;
  while (firstCard.value === 'wild4') {
    fullDeck.push(firstCard);
    fullDeck = shuffleCards(fullDeck);
    firstCard = fullDeck.shift()!;
  }

  const discardPile: ColorClashCard[] = [firstCard];
  let currentTurn = 0;
  let direction: 1 | -1 = 1;
  let currentColor: ColorClashColor =
    firstCard.color === 'wild' ? 'red' : firstCard.color;
  let awaitingInitialColorFrom: string | null = null;
  let lastActionText = `Dealt 7 cards to ${players.length} players. Top card: ${firstCard.label}!`;
  let lastEventBanner: ColorClashEngineState['lastEventBanner'] = null;

  // Evaluate initial flipped card legally
  if (firstCard.value === 'wild') {
    const firstPlayer = players[0];
    if (firstPlayer.isBot) {
      currentColor = chooseDominantColor(firstPlayer.hand);
      lastActionText = `Starting card is WILD! ${firstPlayer.name} chose ${currentColor.toUpperCase()}!`;
    } else {
      awaitingInitialColorFrom = firstPlayer.id;
      lastActionText = `Starting card is WILD! ${firstPlayer.name}, choose the starting color!`;
    }
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: 'STARTING WILD CARD!',
      type: 'wild',
    };
  } else if (firstCard.value === 'skip') {
    const skippedPlayer = players[0];
    currentTurn = getNextTurnIndex(0, direction, players.length, 1);
    lastActionText = `Starting card is SKIP! ${skippedPlayer.name} is skipped!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${skippedPlayer.name.toUpperCase()} SKIPPED!`,
      type: 'skip',
    };
  } else if (firstCard.value === 'reverse') {
    direction = -1;
    if (players.length === 2) {
      currentTurn = getNextTurnIndex(0, direction, players.length, 1);
      lastActionText = `Starting card is REVERSE (Acts as Skip in 2P)!`;
    } else {
      // Dealer is player 0, reverse goes to last player
      currentTurn = getNextTurnIndex(0, direction, players.length, 1);
      lastActionText = `Starting card is REVERSE! Flow reversed counter-clockwise!`;
    }
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: 'DIRECTION REVERSED!',
      type: 'reverse',
    };
  } else if (firstCard.value === 'draw2') {
    const victim = players[0];
    const drawRes = drawCardsFromDeck(fullDeck, discardPile, 2);
    fullDeck = drawRes.nextDeck;
    victim.hand.push(...drawRes.drawn);
    currentTurn = getNextTurnIndex(0, direction, players.length, 1);
    lastActionText = `Starting card is DRAW TWO! ${victim.name} draws 2 cards and is skipped!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${victim.name.toUpperCase()} +2 CARDS!`,
      type: 'draw2',
    };
  }

  return {
    ...baseState,
    gameState: 'PLAYING',
    deck: fullDeck,
    discardPile,
    players,
    currentTurn,
    direction,
    currentColor,
    pendingDrawnCard: null,
    awaitingInitialColorFrom,
    lastActionText,
    lastEventBanner,
    winner: null,
    roundPointsWon: 0,
  };
}

/**
 * Applies playing a card from the active player's hand.
 */
export function applyColorClashPlayCard(
  state: ColorClashEngineState,
  playerId: string,
  cardId: string,
  chosenColor?: ColorClashColor,
  autoCallColorClash?: boolean
): { nextState: ColorClashEngineState; error?: string } {
  if (state.gameState !== 'PLAYING') {
    return { nextState: state, error: 'Game is not currently active.' };
  }

  if (state.awaitingInitialColorFrom) {
    return { nextState: state, error: 'Waiting for starting Wild color selection.' };
  }

  const playerIndex = state.players.findIndex(p => p.id === playerId);
  if (playerIndex === -1 || playerIndex !== state.currentTurn) {
    return { nextState: state, error: "It isn't your turn!" };
  }

  const player = state.players[playerIndex];

  // If player has a pending drawn card, they can only play that drawn card
  if (state.pendingDrawnCard && state.pendingDrawnCard.playerId === playerId) {
    if (state.pendingDrawnCard.card.id !== cardId) {
      return {
        nextState: state,
        error: 'You must either play the card you just drew or keep it.',
      };
    }
  }

  const cardToPlay = player.hand.find(c => c.id === cardId);
  if (!cardToPlay) {
    return { nextState: state, error: 'Card not found in hand.' };
  }

  const topCard = state.discardPile[state.discardPile.length - 1];
  if (!canPlayColorClashCard(cardToPlay, topCard, state.currentColor, player.hand)) {
    if (cardToPlay.value === 'wild4') {
      return {
        nextState: state,
        error: `Wild Draw Four (+4) can only be played when you have NO ${state.currentColor.toUpperCase()} cards in hand!`,
      };
    }
    return {
      nextState: state,
      error: `Card must match ${state.currentColor.toUpperCase()} or ${topCard?.value.toUpperCase()}!`,
    };
  }

  // Clone mutable collections
  let nextDeck = [...state.deck];
  let nextDiscard = [...state.discardPile, cardToPlay];
  const nextPlayers = state.players.map(p => ({ ...p, hand: [...p.hand] }));
  const activePlayer = nextPlayers[playerIndex];

  // Remove card from player's hand
  activePlayer.hand = activePlayer.hand.filter(c => c.id !== cardToPlay.id);

  const nextColor: ColorClashColor =
    cardToPlay.color === 'wild' ? chosenColor || state.currentColor : cardToPlay.color;

  activePlayer.lastMove = {
    action: 'played',
    text:
      cardToPlay.color === 'wild'
        ? `${cardToPlay.label} (${nextColor.toUpperCase()})`
        : cardToPlay.label,
    cardLabel: cardToPlay.label,
    cardColor: cardToPlay.color === 'wild' ? nextColor : cardToPlay.color,
    timestamp: Date.now(),
  };

  // Check if player won the game (0 cards left)
  if (activePlayer.hand.length === 0) {
    const pointsWon = calculateWinnerPoints(nextPlayers, activePlayer.id);
    activePlayer.score += pointsWon;

    return {
      nextState: {
        ...state,
        gameState: 'GAME_OVER',
        deck: nextDeck,
        discardPile: nextDiscard,
        players: nextPlayers,
        currentColor: nextColor,
        pendingDrawnCard: null,
        winner: activePlayer,
        roundPointsWon: pointsWon,
        lastActionText: `🏆 ${activePlayer.name} played their final card (${cardToPlay.label}) and WON (+${pointsWon} pts)!`,
        lastEventBanner: {
          id: `ev_${Date.now()}`,
          text: `${activePlayer.name.toUpperCase()} WINS!`,
          type: 'win',
        },
      },
    };
  }

  // Handle Color Clash status when dropping down to 1 card
  if (activePlayer.hand.length === 1) {
    if (autoCallColorClash || activePlayer.calledColorClash) {
      activePlayer.calledColorClash = true;
      activePlayer.colorClashGraceUntil = 0;
    } else {
      activePlayer.calledColorClash = false;
      // 2-second grace period for the player to hit the "CLASH!" button before opponents can Catch!
      activePlayer.colorClashGraceUntil = Date.now() + 2000;
    }
  } else {
    activePlayer.calledColorClash = false;
    activePlayer.colorClashGraceUntil = 0;
  }

  let nextDirection: 1 | -1 = state.direction;
  let nextTurn = state.currentTurn;
  let lastActionText = `${activePlayer.name} played ${cardToPlay.label}.`;
  let lastEventBanner: ColorClashEngineState['lastEventBanner'] = null;

  // Apply card system effects
  if (cardToPlay.value === 'skip') {
    const skippedIdx = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
    const skippedPlayer = nextPlayers[skippedIdx];
    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 2);
    lastActionText = `${activePlayer.name} played ${cardToPlay.label} — ${skippedPlayer.name}'s turn is SKIPPED!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${skippedPlayer.name.toUpperCase()} SKIPPED!`,
      type: 'skip',
    };
  } else if (cardToPlay.value === 'reverse') {
    nextDirection = (state.direction * -1) as 1 | -1;
    if (nextPlayers.length === 2) {
      // In a 2-player game, Reverse acts like a Skip!
      nextTurn = state.currentTurn;
      const otherIdx = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
      lastActionText = `${activePlayer.name} played ${cardToPlay.label} — acts as SKIP in 2-Player! ${nextPlayers[otherIdx].name} skipped!`;
      lastEventBanner = {
        id: `ev_${Date.now()}`,
        text: 'REVERSE (2P SKIP)!',
        type: 'reverse',
      };
    } else {
      nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
      lastActionText = `${activePlayer.name} reversed direction to ${
        nextDirection === 1 ? 'Clockwise ↻' : 'Counter-Clockwise ↺'
      }!`;
      lastEventBanner = {
        id: `ev_${Date.now()}`,
        text: 'DIRECTION REVERSED!',
        type: 'reverse',
      };
    }
  } else if (cardToPlay.value === 'draw2') {
    const victimIdx = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
    const victim = nextPlayers[victimIdx];
    const drawRes = drawCardsFromDeck(nextDeck, nextDiscard, 2);
    nextDeck = drawRes.nextDeck;
    nextDiscard = drawRes.nextDiscardPile;
    victim.hand.push(...drawRes.drawn);
    victim.calledColorClash = false;
    victim.colorClashGraceUntil = 0;

    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 2);
    lastActionText = `${activePlayer.name} played ${cardToPlay.label} — ${victim.name} draws 2 cards and is skipped!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${victim.name.toUpperCase()} +2 CARDS!`,
      type: 'draw2',
    };
  } else if (cardToPlay.value === 'wild') {
    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
    lastActionText = `${activePlayer.name} played WILD and set the color to ${nextColor.toUpperCase()}!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `COLOR: ${nextColor.toUpperCase()}!`,
      type: 'wild',
    };
  } else if (cardToPlay.value === 'wild4') {
    const victimIdx = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
    const victim = nextPlayers[victimIdx];
    const drawRes = drawCardsFromDeck(nextDeck, nextDiscard, 4);
    nextDeck = drawRes.nextDeck;
    nextDiscard = drawRes.nextDiscardPile;
    victim.hand.push(...drawRes.drawn);
    victim.calledColorClash = false;
    victim.colorClashGraceUntil = 0;

    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 2);
    lastActionText = `${activePlayer.name} unleashed WILD DRAW FOUR (+4)! Color is ${nextColor.toUpperCase()} & ${victim.name} draws 4 cards!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `WILD +4! ${victim.name.toUpperCase()} DRAWS 4!`,
      type: 'wild4',
    };
  } else {
    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
  }

  if (activePlayer.hand.length === 1 && activePlayer.calledColorClash) {
    lastActionText += ` 🔥 ${activePlayer.name} called "Last Call!"`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${activePlayer.name.toUpperCase()}: LAST CALL!`,
      type: 'clash',
    };
  }

  return {
    nextState: {
      ...state,
      deck: nextDeck,
      discardPile: nextDiscard,
      players: nextPlayers,
      currentTurn: nextTurn,
      direction: nextDirection,
      currentColor: nextColor,
      pendingDrawnCard: null,
      lastActionText,
      lastEventBanner,
    },
  };
}

/**
 * Handles a player clicking the Draw Pile on their turn.
 * - Draws 1 card.
 * - If the drawn card is legally playable:
 *   - For a human player: sets `pendingDrawnCard` so the UI prompts "Play Immediately" or "Keep Card".
 *   - For a bot: immediately plays it (or caller handles it).
 * - If the drawn card does NOT match: automatically ends turn.
 */
export function applyColorClashDrawCard(
  state: ColorClashEngineState,
  playerId: string
): { nextState: ColorClashEngineState; drawnCard?: ColorClashCard; isPlayable?: boolean; error?: string } {
  if (state.gameState !== 'PLAYING') {
    return { nextState: state, error: 'Game is not active.' };
  }
  if (state.awaitingInitialColorFrom) {
    return { nextState: state, error: 'Choose the starting color first.' };
  }

  const playerIndex = state.players.findIndex(p => p.id === playerId);
  if (playerIndex === -1 || playerIndex !== state.currentTurn) {
    return { nextState: state, error: "It isn't your turn!" };
  }

  if (state.pendingDrawnCard) {
    return {
      nextState: state,
      error: 'Decide whether to Play Immediately or Keep the card you already drew.',
    };
  }

  const nextPlayers = state.players.map(p => ({ ...p, hand: [...p.hand] }));
  const activePlayer = nextPlayers[playerIndex];

  const drawRes = drawCardsFromDeck(state.deck, state.discardPile, 1);
  const drawnCard = drawRes.drawn[0];
  if (!drawnCard) {
    return { nextState: state, error: 'No cards available to draw.' };
  }

  activePlayer.hand.push(drawnCard);
  activePlayer.calledColorClash = false;
  activePlayer.colorClashGraceUntil = 0;
  activePlayer.lastMove = {
    action: 'drew',
    text: 'Drew 1 Card',
    timestamp: Date.now(),
  };

  const topCard = drawRes.nextDiscardPile[drawRes.nextDiscardPile.length - 1];
  const isPlayable = canPlayColorClashCard(
    drawnCard,
    topCard,
    state.currentColor,
    activePlayer.hand
  );

  if (isPlayable && !activePlayer.isBot) {
    return {
      drawnCard,
      isPlayable: true,
      nextState: {
        ...state,
        deck: drawRes.nextDeck,
        discardPile: drawRes.nextDiscardPile,
        players: nextPlayers,
        pendingDrawnCard: {
          playerId: activePlayer.id,
          card: drawnCard,
        },
        lastActionText: `${activePlayer.name} drew a playable card! Play Immediately or Keep Card?`,
      },
    };
  }

  // Not playable (or bot handled separately): advance turn
  const nextTurn = getNextTurnIndex(state.currentTurn, state.direction, nextPlayers.length, 1);

  return {
    drawnCard,
    isPlayable,
    nextState: {
      ...state,
      deck: drawRes.nextDeck,
      discardPile: drawRes.nextDiscardPile,
      players: nextPlayers,
      currentTurn: nextTurn,
      pendingDrawnCard: null,
      lastActionText: `${activePlayer.name} drew 1 card and ended their turn.`,
    },
  };
}

/**
 * Player chooses "Keep Card" after drawing a playable card -> advances turn.
 */
export function applyColorClashKeepDrawnCard(
  state: ColorClashEngineState,
  playerId: string
): ColorClashEngineState {
  if (!state.pendingDrawnCard || state.pendingDrawnCard.playerId !== playerId) {
    return state;
  }
  const activePlayer = state.players[state.currentTurn];
  const nextTurn = getNextTurnIndex(state.currentTurn, state.direction, state.players.length, 1);
  return {
    ...state,
    currentTurn: nextTurn,
    pendingDrawnCard: null,
    lastActionText: `${activePlayer?.name || 'Player'} kept the drawn card. Next turn!`,
  };
}

/**
 * Sets the starting color when the initial flipped card at the start of the game was a Wild.
 */
export function applyInitialWildColor(
  state: ColorClashEngineState,
  playerId: string,
  color: ColorClashColor
): ColorClashEngineState {
  if (state.awaitingInitialColorFrom !== playerId) return state;
  const player = state.players.find(p => p.id === playerId);
  return {
    ...state,
    currentColor: color,
    awaitingInitialColorFrom: null,
    lastActionText: `${player?.name || 'Player'} chose ${color.toUpperCase()} as the starting color!`,
    lastEventBanner: {
      id: `ev_${Date.now()}`,
      text: `STARTING COLOR: ${color.toUpperCase()}!`,
      type: 'wild',
    },
  };
}

/**
 * Player clicks the "CLASH!" shout button.
 * Players can pre-arm Color Clash when holding 2 cards on their turn, or shout it within the 2-second grace window when holding 1 card.
 */
export function applyCallColorClash(
  state: ColorClashEngineState,
  playerId: string
): ColorClashEngineState {
  const playerIdx = state.players.findIndex(p => p.id === playerId);
  if (playerIdx === -1) return state;
  const player = state.players[playerIdx];

  if (player.hand.length > 2) return state;
  if (player.calledColorClash) return state;

  const nextPlayers = state.players.map((p, idx) =>
    idx === playerIdx ? { ...p, calledColorClash: true, colorClashGraceUntil: 0 } : p
  );

  return {
    ...state,
    players: nextPlayers,
    lastActionText: `🔥 ${player.name} called "Last Call!"`,
    lastEventBanner: {
      id: `ev_${Date.now()}`,
      text: `${player.name.toUpperCase()}: LAST CALL!`,
      type: 'clash',
    },
  };
}

/**
 * Another player (or bot) clicks "Catch!" when a player with 1 card failed to press "CLASH!" within the 2-second grace window.
 * Forces the vulnerable player to draw 2 penalty cards!
 */
export function applyCatchColorClashFailure(
  state: ColorClashEngineState,
  catcherId: string,
  targetId?: string
): ColorClashEngineState {
  if (state.gameState !== 'PLAYING') return state;
  const now = Date.now();
  const catchable = getCatchablePlayers(state.players, now);
  const victim = targetId
    ? catchable.find(p => p.id === targetId)
    : catchable[0];

  if (!victim) return state;

  const catcher = state.players.find(p => p.id === catcherId);
  const drawRes = drawCardsFromDeck(state.deck, state.discardPile, 2);

  const nextPlayers = state.players.map(p => {
    if (p.id !== victim.id) return p;
    return {
      ...p,
      hand: [...p.hand, ...drawRes.drawn],
      calledColorClash: false,
      colorClashGraceUntil: 0,
    };
  });

  const catcherName = catcher ? catcher.name : 'An opponent';

  return {
    ...state,
    deck: drawRes.nextDeck,
    discardPile: drawRes.nextDiscardPile,
    players: nextPlayers,
    lastActionText: `🚨 CAUGHT! ${catcherName} caught ${victim.name} missing Last Call! ${victim.name} draws +2 penalty cards!`,
    lastEventBanner: {
      id: `ev_${Date.now()}`,
      text: `CAUGHT! ${victim.name.toUpperCase()} +2 PENALTY!`,
      type: 'catch',
    },
  };
}

/**
 * Smart Bot AI Decision Engine with Easy, Medium, and Hard Difficulty Modes:
 * - 'easy': Friendly & forgiving pacing. Prioritizes low-value number cards, avoids aggressive action cards
 *   when numbers are available, sometimes draws instead of finishing when low on cards, picks random Wild colors,
 *   frequently forgets to call Color Clash (45% chance), and never auto-catches the human player.
 * - 'medium': Balanced classic opponent. Plays number cards first, action cards second, Wilds last.
 *   Forgets Color Clash 25% of the time and catches opponents 35% of the time.
 * - 'hard': Tactical Pro AI. Prioritizes Action cards (Draw Two, Skip, Reverse), high-point numbers,
 *   chooses its mathematically dominant color on Wilds, remembers Color Clash 90% of the time, and catches opponents.
 */
export function computeSmartBotTurn(state: ColorClashEngineState): ColorClashEngineState {
  if (state.gameState !== 'PLAYING') return state;

  const bot = state.players[state.currentTurn];
  if (!bot || !bot.isBot) return state;

  const difficulty: ColorClashBotDifficulty = state.botDifficulty || 'easy';

  // Check if any opponent has forgotten to call Color Clash and their 2-second grace window expired
  const catchableOpponents = getCatchablePlayers(state.players, Date.now()).filter(
    p => p.id !== bot.id
  );
  let workingState = state;
  if (catchableOpponents.length > 0) {
    const shouldCatch =
      difficulty === 'hard'
        ? true
        : difficulty === 'medium'
        ? Math.random() < 0.35
        : false; // In Easy mode, bots let the human player enjoy the game without auto-catching them!
    if (shouldCatch) {
      workingState = applyCatchColorClashFailure(workingState, bot.id, catchableOpponents[0].id);
    }
  }

  const currentBot = workingState.players[workingState.currentTurn];
  const topCard = workingState.discardPile[workingState.discardPile.length - 1];

  const validCards = currentBot.hand.filter(card =>
    canPlayColorClashCard(card, topCard, workingState.currentColor, currentBot.hand)
  );

  // In Easy mode, if the bot is close to winning (<= 3 cards left), give a 40% chance to draw a card
  // instead of playing immediately so bots don't always rush to win!
  const easyMercyDraw =
    difficulty === 'easy' &&
    validCards.length > 0 &&
    currentBot.hand.length <= 3 &&
    Math.random() < 0.4;

  const pickCardPriority = (card: ColorClashCard): number => {
    if (difficulty === 'easy') {
      // Easy mode: play low number cards first (0..9 -> 1..10), Wilds next (20), and hold off on Skip/Reverse/Draw2/Wild4 (30..40)
      if (card.color !== 'wild' && card.value !== 'skip' && card.value !== 'reverse' && card.value !== 'draw2') {
        const num = parseInt(card.value, 10) || 0;
        return 1 + num;
      }
      if (card.value === 'wild') return 20;
      if (card.value === 'reverse') return 28;
      if (card.value === 'skip') return 32;
      if (card.value === 'draw2') return 36;
      return 40; // wild4 last
    }

    if (difficulty === 'medium') {
      // Medium mode: play matching number cards first, then action cards, then Wilds
      if (card.color !== 'wild' && card.value !== 'skip' && card.value !== 'reverse' && card.value !== 'draw2') {
        const num = parseInt(card.value, 10) || 0;
        return 15 - num;
      }
      if (card.value === 'reverse') return 18;
      if (card.value === 'skip') return 19;
      if (card.value === 'draw2') return 20;
      if (card.value === 'wild') return 30;
      return 35;
    }

    // Hard mode: aggressive action cards first, high numbers second, Wilds last
    if (card.value === 'draw2') return 1;
    if (card.value === 'skip') return 2;
    if (card.value === 'reverse') return 3;
    if (card.color !== 'wild') {
      const num = parseInt(card.value, 10) || 0;
      return 20 - num;
    }
    if (card.value === 'wild') return 30;
    return 35;
  };

  const selectWildColorForBot = (remainingHand: ColorClashCard[]): ColorClashColor => {
    if (difficulty === 'easy') {
      return COLOR_CLASH_COLORS[Math.floor(Math.random() * COLOR_CLASH_COLORS.length)];
    }
    if (difficulty === 'medium' && Math.random() < 0.35) {
      return COLOR_CLASH_COLORS[Math.floor(Math.random() * COLOR_CLASH_COLORS.length)];
    }
    return chooseDominantColor(remainingHand);
  };

  const forgetColorClashChance =
    difficulty === 'easy' ? 0.45 : difficulty === 'medium' ? 0.25 : 0.1;

  if (validCards.length > 0 && !easyMercyDraw) {
    const sorted = [...validCards].sort((a, b) => pickCardPriority(a) - pickCardPriority(b));
    const chosenCard = sorted[0];
    const remainingHand = currentBot.hand.filter(c => c.id !== chosenCard.id);
    const chosenColor =
      chosenCard.color === 'wild' ? selectWildColorForBot(remainingHand) : undefined;

    const botRemembersColorClash =
      remainingHand.length === 1 ? Math.random() >= forgetColorClashChance : false;

    const res = applyColorClashPlayCard(
      workingState,
      currentBot.id,
      chosenCard.id,
      chosenColor,
      botRemembersColorClash
    );
    return res.nextState;
  }

  // Otherwise, bot draws 1 card
  const drawResult = applyColorClashDrawCard(workingState, currentBot.id);
  const playDrawnProbability =
    difficulty === 'easy' ? 0.25 : difficulty === 'medium' ? 0.65 : 1.0;

  if (
    drawResult.isPlayable &&
    drawResult.drawnCard &&
    Math.random() < playDrawnProbability
  ) {
    const drawn = drawResult.drawnCard;
    const updatedBot = drawResult.nextState.players[workingState.currentTurn];
    const remainingHand = updatedBot.hand.filter(c => c.id !== drawn.id);
    const chosenColor =
      drawn.color === 'wild' ? selectWildColorForBot(remainingHand) : undefined;
    const botRemembersColorClash =
      remainingHand.length === 1 ? Math.random() >= forgetColorClashChance : false;

    const stateBeforePlay: ColorClashEngineState = {
      ...drawResult.nextState,
      currentTurn: workingState.currentTurn,
    };
    const playRes = applyColorClashPlayCard(
      stateBeforePlay,
      currentBot.id,
      drawn.id,
      chosenColor,
      botRemembersColorClash
    );
    return {
      ...playRes.nextState,
      lastActionText: `${currentBot.name} drew a card and played ${drawn.label}!`,
    };
  }

  return drawResult.nextState;
}

/**
 * Authoritative anti-AFK timeout turn resolution for Color Clash Online & Wi-Fi rooms.
 * Guarantees the turn advances cleanly if a human player runs out of time.
 */
export function applyColorClashTimeoutTurn(
  state: ColorClashEngineState
): ColorClashEngineState {
  if (state.gameState !== 'PLAYING') return state;

  // 1. If waiting on initial Wild color selection, pick player's dominant color
  if (state.awaitingInitialColorFrom) {
    const picker = state.players.find(p => p.id === state.awaitingInitialColorFrom);
    const chosenColor = picker ? chooseDominantColor(picker.hand) : 'red';
    const next = applyInitialWildColor(state, state.awaitingInitialColorFrom, chosenColor);
    return {
      ...next,
      lastActionText: `⏱ ${picker?.name || 'Player'} ran out of time — Auto-picked ${chosenColor.toUpperCase()}!`,
    };
  }

  // 2. If player already drew a playable card and stalled on Play/Keep, keep it to advance turn
  if (state.pendingDrawnCard) {
    const p = state.players.find(pl => pl.id === state.pendingDrawnCard?.playerId);
    const next = applyColorClashKeepDrawnCard(state, state.pendingDrawnCard.playerId);
    return {
      ...next,
      lastActionText: `⏱ ${p?.name || 'Player'} ran out of time — Kept drawn card!`,
    };
  }

  const activePlayer = state.players[state.currentTurn];
  if (!activePlayer) return state;

  // 3. Draw 1 penalty card and immediately keep it so turn advances without letting AFK players win
  const drawResult = applyColorClashDrawCard(state, activePlayer.id);
  let resolved = drawResult.nextState;
  if (resolved.pendingDrawnCard?.playerId === activePlayer.id) {
    resolved = applyColorClashKeepDrawnCard(resolved, activePlayer.id);
  }
  return {
    ...resolved,
    lastActionText: `⏱ ${activePlayer.name} ran out of time — Drew 1 penalty card!`,
  };
}
