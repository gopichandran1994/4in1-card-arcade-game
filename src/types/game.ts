export type Suit = '♠' | '♥' | '♦' | '♣';
export type SuitCode = 'S' | 'H' | 'D' | 'C';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';

export type JackType = 'TWO_EYED' | 'ONE_EYED' | 'NONE';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
  suitCode: SuitCode;
  label: string;
  isRed: boolean;
  jackType: JackType;
}

export type ChipColor = 'blue' | 'green' | 'red' | 'amber' | 'purple';

export type TeamId = 'TEAM_1' | 'TEAM_2';

export interface Player {
  id: string;
  name: string;
  type: 'human' | 'ai';
  color: ChipColor;
  teamId?: TeamId;
  teamName?: string;
  hand: Card[];
  rowsCompleted: number;
  avatar: string;
  title: string;
  connected?: boolean;
  socketId?: string;
}

export interface BoardCell {
  row: number;
  col: number;
  code: string; // e.g. '2S', 'AH', 'FREE'
  card: Card | null;
  isCorner: boolean;
  chip: ChipColor | null;
  lockedInRow: boolean;
  rowId: string | null;
}

export interface RowLine {
  id: string;
  color: ChipColor;
  cells: { row: number; col: number }[];
}

export type GameMode = 'solo' | 'team2v2' | 'challenge' | 'local' | 'wifi' | 'online';
export type Difficulty = 'apprentice' | 'hero' | 'grandmaster';

export type ThemeId = 'hero-comic' | 'royal-casino' | 'cyber-clash' | 'accessible-light';

export interface GameSettings {
  mode: GameMode;
  difficulty: Difficulty;
  playerCount: 2 | 3 | 4 | 5;
  botCount?: 1 | 2 | 3 | 4;
  isTeamMode?: boolean;
  targetRows: number; // 2 for 1v1 or 2v2 teams, 1 for 3-5 player free-for-all
  turnTimeLimit: number; // 0 for off, or 30 / 60 seconds
  theme: ThemeId;
  soundEnabled: boolean;
  musicEnabled: boolean;
  playerName: string;
}

export interface MoveRecord {
  player: Player;
  card: Card;
  targetRow: number;
  targetCol: number;
  action: 'place' | 'remove' | 'discard_dead';
  description: string;
  timestamp: number;
  removedChipColor?: ChipColor | null;
  boardCardLabel?: string;
  coordLabel?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: ChipColor;
  text: string;
  timestamp: number;
}

export interface OnlineRoomSummary {
  roomId: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: 2 | 3 | 4;
  isTeamMode?: boolean;
  isPublic: boolean;
  status: 'WAITING' | 'PLAYING' | 'GAME_OVER';
  targetRows: number;
  turnTimeLimit?: number;
}

export interface OnlineRoomState {
  roomId: string;
  roomName: string;
  hostId: string;
  maxPlayers: 2 | 3 | 4;
  isTeamMode?: boolean;
  isPublic: boolean;
  status: 'WAITING' | 'PLAYING' | 'GAME_OVER';
  targetRows: number;
  turnTimeLimit: number;
  turnDeadline?: number | null;
  turnRemainingMs?: number | null;
  players: Player[];
  activePlayerIndex: number;
  board: BoardCell[][];
  deckCount: number;
  latestMove: {
    row: number;
    col: number;
    playerColor: ChipColor;
    action: string;
    removedChipColor?: ChipColor | null;
    boardCardLabel?: string;
    coordLabel?: string;
  } | null;
  latestMoveRecord: MoveRecord | null;
  winner: Player | null;
  chat: ChatMessage[];
  lastVfx?: {
    id: string;
    text: string;
    subtitle?: string;
    type: 'slam' | 'clash' | 'row5' | 'wild' | 'victory';
  } | null;
}
