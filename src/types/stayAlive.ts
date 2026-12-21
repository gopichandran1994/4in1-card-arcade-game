export type StayAliveVariant = 'standard' | 'sudden-death' | 'team';

export type StayAliveBotDifficulty = 'easy' | 'medium' | 'hard';

export type StayAliveCardType =
  | 'number'
  | 'wild_0'
  | 'wild_10'
  | 'wild_21'
  | 'wild_skip'
  | 'wild_reverse'
  | 'wild_pass'
  | 'wild_draw1'
  | 'wild_draw2'
  | 'wild_redeal'
  | 'wild_bomb';

export interface StayAliveCard {
  id: string;
  type: StayAliveCardType;
  value: number; // 0-7 for number cards, 0 for wilds
  label: string;
  subLabel: string;
  color: string; // Tailwind gradient/accent key
}

export interface StayAlivePlayer {
  id: string;
  name: string;
  isBot: boolean;
  botDifficulty?: StayAliveBotDifficulty;
  lives: number; // 0 to 5 (in team mode, mirrored from team lives)
  hand: StayAliveCard[];
  avatarColor: 'blue' | 'red' | 'green' | 'amber' | 'purple' | 'cyan';
  team?: 'ALPHA' | 'OMEGA';
  eliminated: boolean;
  connected?: boolean;
  socketId?: string;
}

export interface StayAliveVfxEvent {
  id: string;
  title: string; // e.g., "KABOOM!", "WHAM!", "OOF!", "RE-DEAL!", "VICTORY!"
  subtitle?: string;
  type: 'kaboom' | 'wham' | 'oof' | 'wild' | 'round' | 'victory';
}

export interface StayAliveLastPlayInfo {
  playerId: string;
  playerName: string;
  playerIndex: number;
  team?: 'ALPHA' | 'OMEGA';
  card: StayAliveCard | null;
  isBust?: boolean;
  previousTotal: number;
  newTotal: number;
  reversedDirection?: boolean;
  timestamp: number;
}

export interface StayAliveBombCheckItem {
  playerId: string;
  playerName: string;
  team?: 'ALPHA' | 'OMEGA';
  defused: boolean;
}

export interface StayAliveChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface StayAliveRoomState {
  roomId: string; // 4-char code e.g. "POW9"
  hostId: string;
  status: 'WAITING' | 'PLAYING' | 'GAME_OVER';
  variant: StayAliveVariant;
  botDifficulty: StayAliveBotDifficulty;
  turnTimeLimit?: number;
  turnDeadline?: number | null;
  turnRemainingMs?: number | null;
  players: StayAlivePlayer[];
  activePlayerIndex: number;
  direction: 1 | -1;
  runningTotal: number;
  teamLives: {
    ALPHA: number;
    OMEGA: number;
  };
  deckCount: number;
  topDiscard: StayAliveCard | null;
  lastPlayedBy: StayAliveLastPlayInfo | null;
  bombReport?: StayAliveBombCheckItem[] | null;
  roundNumber: number;
  actionLog: string[];
  lastVfx: StayAliveVfxEvent | null;
  chat?: StayAliveChatMessage[];
  winner: {
    id: string;
    name: string;
    reason: string;
    team?: 'ALPHA' | 'OMEGA';
  } | null;
}
