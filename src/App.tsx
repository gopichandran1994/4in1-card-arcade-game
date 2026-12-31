import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Socket } from 'socket.io-client';
import {
  BoardCell,
  Card,
  ChatMessage,
  ChipColor,
  Difficulty,
  GameSettings,
  MoveRecord,
  OnlineRoomState,
  OnlineRoomSummary,
  Player,
  ThemeId,
} from './types/game';
import {
  createDeck,
  detectFiveInARows,
  getPlayableSpaces,
  initializeBoard,
  isDeadCard,
} from './utils/fiveInARowBoard';
import { computeAIMove } from './utils/ai';
import { buildBotChatReply } from './utils/botChatReplies';
import { soundFx } from './utils/audio';
import {
  clearSoloGameState,
  loadSoloGameState,
  saveSoloGameState,
} from './utils/savedGamesManager';
import { recordCareerMatchResult } from './utils/careerStatsManager';
import {
  gameStorageGet,
  gameStorageSet,
  getInviteQueryParam,
  shouldHideApkShareUi,
} from './utils/portalEnvironment';
import { getSocketServerUrl } from './utils/shareUtils';
import { createSmartSocket } from './utils/apkMultiplayerBridge';
import { useMobileBackHandler } from './utils/mobileBackNavigation';
import { initY8Ads, requestY8Interstitial } from './utils/y8Ads';
import {
  initGamePixAds,
  notifyGamePixGameStart,
  requestGamePixInterstitial,
} from './utils/gamepixAds';
import { FamilyCardNightSplash } from './components/FamilyCardNightSplash';
import { GameHub } from './components/GameHub';
import { ColorClashGame } from './components/ColorClashGame';
import { StayAliveGame, VisualStyleTheme } from './components/StayAliveGame';
import { DonkeyMasterGame } from './components/DonkeyMasterGame';
import { Header } from './components/Header';
import { TitleScreen } from './components/TitleScreen';
import { OnlineLobby } from './components/OnlineLobby';
import { HUD } from './components/HUD';
import { GameBoard } from './components/GameBoard';
import { PlayerHand } from './components/PlayerHand';
import { VictoryModal } from './components/VictoryModal';
import { RulesModal } from './components/RulesModal';
import { ClashVFX, ComicVFX } from './components/ClashVFX';
import { GamePauseSaveModal } from './components/GamePauseSaveModal';
import { PlayDropListingModal } from './components/PlayDropListingModal';
import { LevelUpOverlay } from './components/LevelUpOverlay';

type ActiveGameId = 'HUB' | 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';
type FiveScreen = 'TITLE' | 'LOBBY' | 'GAME';

interface FiveSavedSoloState {
  settings: GameSettings;
  board: BoardCell[][];
  deck: Card[];
  discardPile: Card[];
  players: Player[];
  activePlayerIndex: number;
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
  chat: ChatMessage[];
}

const DEFAULT_FIVE_SETTINGS: GameSettings = {
  mode: 'solo',
  difficulty: 'hero',
  playerCount: 2,
  botCount: 1,
  isTeamMode: false,
  targetRows: 2,
  turnTimeLimit: 30,
  theme: 'royal-casino',
  soundEnabled: true,
  musicEnabled: false,
  playerName: 'Hero Ace',
};

const PLAYER_ID_KEY = 'hero_arcade_player_id_v1';
const PLAYER_NAME_KEY = 'hero_arcade_player_name_v1';
const VISUAL_THEME_KEY = 'hero_arcade_visual_theme_v1';
const BOARD_THEME_KEY = 'hero_arcade_five_board_theme_v1';

function getOrCreatePlayerId(): string {
  const existing = gameStorageGet(PLAYER_ID_KEY);
  if (existing && existing.trim()) return existing.trim();
  const created = `hero_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  gameStorageSet(PLAYER_ID_KEY, created);
  return created;
}

function getInitialPlayerName(): string {
  const stored = gameStorageGet(PLAYER_NAME_KEY);
  if (stored && stored.trim()) return stored.trim().slice(0, 18);
  return 'Hero Ace';
}

function getInitialVisualTheme(): VisualStyleTheme {
  return gameStorageGet(VISUAL_THEME_KEY) === 'classic' ? 'classic' : 'comic';
}

function getInitialBoardTheme(): ThemeId {
  const stored = gameStorageGet(BOARD_THEME_KEY);
  if (
    stored === 'hero-comic' ||
    stored === 'royal-casino' ||
    stored === 'cyber-clash' ||
    stored === 'accessible-light'
  ) {
    return stored;
  }
  return 'royal-casino';
}

function detectInitialGameFromUrl(): ActiveGameId {
  const gameParam = (getInviteQueryParam('game') || '').toUpperCase();
  if (gameParam === 'COLOR_CLASH' || gameParam === 'COLORCLASH') return 'COLOR_CLASH';
  if (gameParam === 'STAY_ALIVE' || gameParam === 'STAYALIVE') return 'STAY_ALIVE';
  if (gameParam === 'FIVE_IN_A_ROW' || gameParam === '5INAROW') return 'FIVE_IN_A_ROW';
  if (gameParam === 'DONKEY' || gameParam === 'DONKEY_CLASH') return 'DONKEY';
  return 'HUB';
}

function buildLocalPlayers(settings: GameSettings, playerId: string): Player[] {
  const humanName = (settings.playerName || 'Hero Ace').trim().slice(0, 18);
  const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber', 'purple'];
  const botNames = ['Captain Zap', 'Blaze Viper', 'Lady Nova', 'King of Spades', 'Shadow Ace'];

  if (settings.mode === 'team2v2' || (settings.mode === 'local' && settings.isTeamMode && settings.playerCount === 4)) {
    const seats = [
      { name: humanName, type: 'human' as const, color: 'blue' as ChipColor, teamId: 'TEAM_1' as const, teamName: 'Blue Team', title: 'Blue Team · Seat 1' },
      { name: settings.mode === 'local' ? 'Player 2' : botNames[0], type: settings.mode === 'local' ? 'human' as const : 'ai' as const, color: 'red' as ChipColor, teamId: 'TEAM_2' as const, teamName: 'Red Team', title: 'Red Team · Seat 2' },
      { name: settings.mode === 'local' ? 'Player 3' : botNames[1], type: settings.mode === 'local' ? 'human' as const : 'ai' as const, color: 'blue' as ChipColor, teamId: 'TEAM_1' as const, teamName: 'Blue Team', title: 'Blue Team Partner · Seat 3' },
      { name: settings.mode === 'local' ? 'Player 4' : botNames[2], type: settings.mode === 'local' ? 'human' as const : 'ai' as const, color: 'red' as ChipColor, teamId: 'TEAM_2' as const, teamName: 'Red Team', title: 'Red Team · Seat 4' },
    ];
    return seats.map((seat, idx) => ({
      id: idx === 0 ? playerId : `${seat.type}_p${idx + 1}`,
      name: seat.name,
      type: seat.type,
      color: seat.color,
      teamId: seat.teamId,
      teamName: seat.teamName,
      hand: [],
      rowsCompleted: 0,
      avatar: idx === 0 ? 'ace' : 'royal',
      title: seat.title,
      connected: true,
    }));
  }

  const count = Math.max(2, Math.min(5, settings.playerCount || 2));
  const players: Player[] = [
    {
      id: playerId,
      name: humanName,
      type: 'human',
      color: ffaColors[0],
      hand: [],
      rowsCompleted: 0,
      avatar: 'ace',
      title: 'Challenger 1',
      connected: true,
    },
  ];
  for (let i = 1; i < count; i++) {
    const isLocalHuman = settings.mode === 'local';
    players.push({
      id: isLocalHuman ? `local_p${i + 1}` : `ai_bot_${i}`,
      name: isLocalHuman ? `Player ${i + 1}` : botNames[(i - 1) % botNames.length],
      type: isLocalHuman ? 'human' : 'ai',
      color: ffaColors[i % ffaColors.length],
      hand: [],
      rowsCompleted: 0,
      avatar: 'royal',
      title: isLocalHuman ? `Local Seat ${i + 1}` : `AI Opponent ${i}`,
      connected: true,
    });
  }
  return players;
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeGame, setActiveGame] = useState<ActiveGameId>(() => detectInitialGameFromUrl());
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [playerName, setPlayerName] = useState<string>(() => getInitialPlayerName());
  const [visualTheme, setVisualTheme] = useState<VisualStyleTheme>(() => getInitialVisualTheme());
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => soundFx.getSfxEnabled());
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => soundFx.getMusicEnabled());
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  // Shared smart socket (supports real Socket.IO backend + automatic P2P WSS fallback on Y8/static hosts)
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isSocketConnected, setIsSocketConnected] = useState(false);

  // 5-in-a-Row state
  const [fiveScreen, setFiveScreen] = useState<FiveScreen>('TITLE');
  const [fiveSettings, setFiveSettings] = useState<GameSettings>(() => ({
    ...DEFAULT_FIVE_SETTINGS,
    playerName: getInitialPlayerName(),
    theme: getInitialBoardTheme(),
  }));
  const [fiveBoard, setFiveBoard] = useState<BoardCell[][]>(() => initializeBoard());
  const [fiveDeck, setFiveDeck] = useState<Card[]>([]);
  const [fiveDiscardPile, setFiveDiscardPile] = useState<Card[]>([]);
  const [fivePlayers, setFivePlayers] = useState<Player[]>([]);
  const [fiveActivePlayerIndex, setFiveActivePlayerIndex] = useState(0);
  const [fiveSelectedCard, setFiveSelectedCard] = useState<Card | null>(null);
  const [fiveLatestMove, setFiveLatestMove] = useState<FiveSavedSoloState['latestMove']>(null);
  const [fiveLatestMoveRecord, setFiveLatestMoveRecord] = useState<MoveRecord | null>(null);
  const [fiveWinner, setFiveWinner] = useState<Player | null>(null);
  const [fiveChat, setFiveChat] = useState<ChatMessage[]>([]);
  const [fiveVfx, setFiveVfx] = useState<ComicVFX | null>(null);
  const [fiveTurnTimer, setFiveTurnTimer] = useState(30);
  const [fiveRulesOpen, setFiveRulesOpen] = useState(false);
  const [fiveSettingsOpen, setFiveSettingsOpen] = useState(false);
  const [fivePauseOpen, setFivePauseOpen] = useState(false);
  const [fiveSavedEnvelope, setFiveSavedEnvelope] = useState(() =>
    loadSoloGameState<FiveSavedSoloState>('FIVE_IN_A_ROW')
  );
  const [fiveInitialLobbyTab, setFiveInitialLobbyTab] = useState<'WIFI' | 'ONLINE'>('ONLINE');

  // 5-in-a-Row Online room state
  const [fivePublicRooms, setFivePublicRooms] = useState<OnlineRoomSummary[]>([]);
  const [fiveOnlineRoom, setFiveOnlineRoom] = useState<OnlineRoomState | null>(null);
  const [fiveOnlineError, setFiveOnlineError] = useState<string | null>(null);
  const fiveMatchKeyRef = useRef<string>(`five_${Date.now()}`);
  const fiveVfxTimerRef = useRef<number | null>(null);
  const lastOnlineVfxIdRef = useRef<string | null>(null);
  const hideShareUi = shouldHideApkShareUi();

  // Initialize portal SDKs (Y8 ads + cloud save, GamePix ads + lifecycle) on startup
  useEffect(() => {
    initY8Ads();
    initGamePixAds();
  }, []);

  // Scroll the inner #root container back to top whenever switching views
  useEffect(() => {
    document.getElementById('root')?.scrollTo({ top: 0 });
  }, [activeGame]);

  // App-wide focus-loss / visibility mute controller (Y8 portal requirement)
  useEffect(() => {
    const handleVisibilityChange = () => {
      soundFx.setExternalMute(document.hidden);
    };
    const handleBlur = () => {
      soundFx.setExternalMute(true);
    };
    const handleFocus = () => {
      if (!document.hidden) {
        soundFx.setExternalMute(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Initialize shared smart Socket.IO / P2P connection
  useEffect(() => {
    const sock = createSmartSocket(getSocketServerUrl());
    setSocket(sock);

    const onConnect = () => setIsSocketConnected(true);
    const onDisconnect = () => setIsSocketConnected(false);
    const onRoomsList = (list: OnlineRoomSummary[]) => {
      setFivePublicRooms(Array.isArray(list) ? list : []);
    };
    const onRoomJoined = (room: OnlineRoomState) => {
      setFiveOnlineRoom(room);
      setFiveOnlineError(null);
      if (room.status === 'PLAYING' || room.status === 'GAME_OVER') {
        setFiveScreen('GAME');
      } else {
        setFiveScreen('LOBBY');
      }
    };
    const onRoomState = (room: OnlineRoomState) => {
      setFiveOnlineRoom(room);
      if (room.status === 'PLAYING' || room.status === 'GAME_OVER') {
        setFiveScreen('GAME');
      }
    };
    const onRoomError = (err: { message?: string }) => {
      setFiveOnlineError(err?.message || 'Unable to complete online room action.');
    };

    sock.on('connect', onConnect);
    sock.on('disconnect', onDisconnect);
    sock.on('lobby:rooms_list', onRoomsList);
    sock.on('room:joined', onRoomJoined);
    sock.on('room:state', onRoomState);
    sock.on('room:error', onRoomError);

    if (sock.connected) setIsSocketConnected(true);

    return () => {
      sock.off('connect', onConnect);
      sock.off('disconnect', onDisconnect);
      sock.off('lobby:rooms_list', onRoomsList);
      sock.off('room:joined', onRoomJoined);
      sock.off('room:state', onRoomState);
      sock.off('room:error', onRoomError);
      sock.disconnect();
    };
  }, []);

  // Keep 5-in-a-Row saved solo state refreshed
  useEffect(() => {
    const refresh = () => setFiveSavedEnvelope(loadSoloGameState<FiveSavedSoloState>('FIVE_IN_A_ROW'));
    window.addEventListener('saved-games-updated', refresh);
    return () => window.removeEventListener('saved-games-updated', refresh);
  }, []);

  const showVfx = useCallback((vfx: ComicVFX) => {
    setFiveVfx(vfx);
    if (fiveVfxTimerRef.current) window.clearTimeout(fiveVfxTimerRef.current);
    fiveVfxTimerRef.current = window.setTimeout(() => setFiveVfx(null), 1900);
  }, []);

  const handlePlayerNameChange = useCallback((name: string) => {
    const cleaned = name.slice(0, 18);
    setPlayerName(cleaned);
    gameStorageSet(PLAYER_NAME_KEY, cleaned);
    setFiveSettings(prev => ({ ...prev, playerName: cleaned }));
  }, []);

  const handleChangeVisualTheme = useCallback((theme: VisualStyleTheme) => {
    setVisualTheme(theme);
    gameStorageSet(VISUAL_THEME_KEY, theme);
  }, []);

  const handleToggleSfx = useCallback(() => {
    setSfxEnabled(prev => {
      const next = !prev;
      soundFx.setSfxEnabled(next);
      return next;
    });
  }, []);

  const handleToggleMusic = useCallback(() => {
    setMusicEnabled(prev => {
      const next = !prev;
      soundFx.setMusicEnabled(next);
      return next;
    });
  }, []);

  const handleSelectGame = useCallback((game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY') => {
    soundFx.playButton();
    notifyGamePixGameStart();
    void requestY8Interstitial(`launch-${game.toLowerCase()}`, 'start');
    void requestGamePixInterstitial();
    setActiveGame(game);
    if (game === 'FIVE_IN_A_ROW') {
      setFiveScreen('TITLE');
      setFiveRulesOpen(false);
      setFivePauseOpen(false);
      setFiveSettingsOpen(false);
    }
  }, []);

  const handleBackToHub = useCallback(() => {
    soundFx.playButton();
    void requestGamePixInterstitial();
    if (fiveOnlineRoom && socket) {
      socket.emit('room:leave', { roomId: fiveOnlineRoom.roomId, playerId });
      setFiveOnlineRoom(null);
    }
    setFivePauseOpen(false);
    setFiveRulesOpen(false);
    setFiveSettingsOpen(false);
    setFiveScreen('TITLE');
    setActiveGame('HUB');
  }, [fiveOnlineRoom, socket, playerId]);

  useMobileBackHandler(isShareModalOpen, () => setIsShareModalOpen(false));
  useMobileBackHandler(fiveRulesOpen, () => setFiveRulesOpen(false));
  useMobileBackHandler(fivePauseOpen, () => setFivePauseOpen(false));
  useMobileBackHandler(
    activeGame === 'FIVE_IN_A_ROW' && !fiveRulesOpen && !fivePauseOpen && !isShareModalOpen,
    () => {
      if (fiveScreen === 'GAME' && !fiveOnlineRoom && !fiveWinner) {
        setFivePauseOpen(true);
      } else if (fiveScreen === 'LOBBY') {
        if (fiveOnlineRoom && socket) {
          socket.emit('room:leave', { roomId: fiveOnlineRoom.roomId, playerId });
          setFiveOnlineRoom(null);
        }
        setFiveScreen('TITLE');
      } else {
        handleBackToHub();
      }
    }
  );

  // =========================================================================
  // 5-IN-A-ROW LOCAL / SOLO ENGINE
  // =========================================================================

  const startLocalFiveMatch = useCallback(
    (incomingSettings: GameSettings) => {
      const merged: GameSettings = {
        ...incomingSettings,
        playerName: (incomingSettings.playerName || playerName || 'Hero Ace').trim().slice(0, 18),
      };
      if (merged.playerName !== playerName) {
        handlePlayerNameChange(merged.playerName);
      }
      setFiveSettings(merged);
      gameStorageSet(BOARD_THEME_KEY, merged.theme);

      const newDeck = createDeck();
      const players = buildLocalPlayers(merged, playerId);
      const handSize = players.length === 2 ? 7 : 6;
      players.forEach(p => {
        p.hand = newDeck.splice(0, handSize);
      });

      clearSoloGameState('FIVE_IN_A_ROW');
      setFiveBoard(initializeBoard());
      setFiveDeck(newDeck);
      setFiveDiscardPile([]);
      setFivePlayers(players);
      setFiveActivePlayerIndex(0);
      setFiveSelectedCard(null);
      setFiveLatestMove(null);
      setFiveLatestMoveRecord(null);
      setFiveWinner(null);
      setFiveChat([
        {
          id: `sys-${Date.now()}`,
          senderId: 'system',
          senderName: 'Clash Arena',
          senderColor: 'amber',
          text:
            merged.mode === 'team2v2'
              ? `2v2 Team Match started! First team to ${merged.targetRows} 5-in-a-rows wins!`
              : `Match started! First player to ${merged.targetRows} 5-in-a-row${merged.targetRows > 1 ? 's' : ''} wins!`,
          timestamp: Date.now(),
        },
      ]);
      setFiveTurnTimer(merged.turnTimeLimit || 30);
      setFiveOnlineRoom(null);
      setFivePauseOpen(false);
      setFiveScreen('GAME');
      fiveMatchKeyRef.current = `five_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    },
    [playerId, playerName, handlePlayerNameChange]
  );

  const handleOpenFiveOnlineLobby = useCallback(
    (incomingSettings: GameSettings) => {
      setFiveSettings(incomingSettings);
      if (incomingSettings.playerName && incomingSettings.playerName !== playerName) {
        handlePlayerNameChange(incomingSettings.playerName);
      }
      setFiveInitialLobbyTab(incomingSettings.mode === 'wifi' ? 'WIFI' : 'ONLINE');
      setFiveOnlineError(null);
      socket?.emit('lobby:list');
      setFiveScreen('LOBBY');
    },
    [playerName, handlePlayerNameChange, socket]
  );

  const handleResumeSavedFive = useCallback(() => {
    const saved = loadSoloGameState<FiveSavedSoloState>('FIVE_IN_A_ROW');
    if (!saved?.state) return;
    const s = saved.state;
    setFiveSettings(s.settings);
    setFiveBoard(s.board);
    setFiveDeck(s.deck);
    setFiveDiscardPile(s.discardPile);
    setFivePlayers(s.players);
    setFiveActivePlayerIndex(s.activePlayerIndex);
    setFiveLatestMove(s.latestMove);
    setFiveLatestMoveRecord(s.latestMoveRecord);
    setFiveChat(s.chat || []);
    setFiveWinner(null);
    setFiveSelectedCard(null);
    setFiveOnlineRoom(null);
    setFiveTurnTimer(s.settings.turnTimeLimit || 30);
    setFiveScreen('GAME');
  }, []);

  const handleSaveAndExitFive = useCallback(() => {
    if (!fiveOnlineRoom && fivePlayers.length > 0 && !fiveWinner) {
      const myRows = fivePlayers[0]?.rowsCompleted ?? 0;
      const summary = `${myRows}/${fiveSettings.targetRows} rows · ${fivePlayers.length}P`;
      const payload: FiveSavedSoloState = {
        settings: fiveSettings,
        board: fiveBoard,
        deck: fiveDeck,
        discardPile: fiveDiscardPile,
        players: fivePlayers,
        activePlayerIndex: fiveActivePlayerIndex,
        latestMove: fiveLatestMove,
        latestMoveRecord: fiveLatestMoveRecord,
        chat: fiveChat,
      };
      saveSoloGameState('FIVE_IN_A_ROW', payload, summary);
    }
    setFivePauseOpen(false);
    setFiveScreen('TITLE');
    setActiveGame('HUB');
  }, [
    fiveOnlineRoom,
    fivePlayers,
    fiveWinner,
    fiveSettings,
    fiveBoard,
    fiveDeck,
    fiveDiscardPile,
    fiveActivePlayerIndex,
    fiveLatestMove,
    fiveLatestMoveRecord,
    fiveChat,
  ]);

  const executeLocalFiveMove = useCallback(
    (card: Card, targetRow: number, targetCol: number, action: 'place' | 'remove') => {
      const activePlayer = fivePlayers[fiveActivePlayerIndex];
      if (!activePlayer || fiveWinner) return;

      const boardCopy = fiveBoard.map(r => r.map(c => ({ ...c })));
      const cell = boardCopy[targetRow][targetCol];
      const removedChipColor = action === 'remove' ? cell.chip : null;
      const boardCardLabel = cell.card?.label || cell.code;
      const coordLabel = `Row ${targetRow + 1}, Col ${targetCol + 1}`;

      if (action === 'place') {
        cell.chip = activePlayer.color;
        soundFx.playChipPlace();
        if (card.jackType === 'TWO_EYED') {
          showVfx({
            id: `vfx-${Date.now()}`,
            text: `${activePlayer.name.toUpperCase()}: WILD JACK!`,
            subtitle: `Placed on [${boardCardLabel}] (${coordLabel})`,
            type: 'wild',
          });
        }
      } else {
        cell.chip = null;
        cell.lockedInRow = false;
        cell.rowId = null;
        soundFx.playOneEyedJackRemove();
        showVfx({
          id: `vfx-${Date.now()}`,
          text: `CHIP REMOVED: [${boardCardLabel}]!`,
          subtitle: `${activePlayer.name} removed a chip with One-Eyed Jack!`,
          type: 'clash',
        });
      }

      let nextDeck = [...fiveDeck];
      const nextDiscard = [...fiveDiscardPile, card];
      if (nextDeck.length === 0 && nextDiscard.length > 0) {
        nextDeck = [...nextDiscard].sort(() => Math.random() - 0.5);
        nextDiscard.length = 0;
      }
      const drawn = nextDeck.shift() || null;

      const { completedRows, updatedBoard } = detectFiveInARows(boardCopy);
      const prevRows = activePlayer.rowsCompleted;

      const nextPlayers = fivePlayers.map((p, idx) => {
        const updatedHand =
          idx === fiveActivePlayerIndex
            ? [...p.hand.filter(c => c.id !== card.id), ...(drawn ? [drawn] : [])]
            : p.hand;
        return {
          ...p,
          hand: updatedHand,
          rowsCompleted: completedRows.filter(s => s.color === p.color).length,
        };
      });

      const updatedActive = nextPlayers[fiveActivePlayerIndex];
      setFiveBoard(updatedBoard);
      setFiveDeck(nextDeck);
      setFiveDiscardPile(nextDiscard);
      setFivePlayers(nextPlayers);
      setFiveSelectedCard(null);
      setFiveLatestMove({
        row: targetRow,
        col: targetCol,
        playerColor: activePlayer.color,
        action,
        removedChipColor,
        boardCardLabel,
        coordLabel,
      });
      setFiveLatestMoveRecord({
        player: { ...activePlayer, hand: [] },
        card,
        targetRow,
        targetCol,
        action,
        removedChipColor,
        boardCardLabel,
        coordLabel,
        description:
          action === 'remove'
            ? `${activePlayer.name} removed ${(removedChipColor || 'opponent').toUpperCase()} chip from [${boardCardLabel}]`
            : `${activePlayer.name} played ${card.label} at ${coordLabel}`,
        timestamp: Date.now(),
      });

      if (updatedActive.rowsCompleted > prevRows && updatedActive.rowsCompleted < fiveSettings.targetRows) {
        showVfx({
          id: `vfx-row-${Date.now()}`,
          text: `5-IN-A-ROW ${updatedActive.rowsCompleted}/${fiveSettings.targetRows}!`,
          subtitle: `${updatedActive.name} locked a row!`,
          type: 'row5',
        });
      }

      if (updatedActive.rowsCompleted >= fiveSettings.targetRows) {
        setFiveWinner(updatedActive);
        clearSoloGameState('FIVE_IN_A_ROW');
        const didHumanWin =
          fiveSettings.mode === 'team2v2'
            ? updatedActive.teamId === 'TEAM_1'
            : updatedActive.id === playerId;
        if (didHumanWin) {
          soundFx.playVictory();
        } else {
          soundFx.playDefeat();
        }
        recordCareerMatchResult({
          matchKey: fiveMatchKeyRef.current,
          game: 'FIVE_IN_A_ROW',
          mode: fiveSettings.mode === 'team2v2' ? 'TEAM_2V2' : 'SOLO',
          won: didHumanWin,
          detail: didHumanWin
            ? `Completed ${updatedActive.rowsCompleted} 5-in-a-row${updatedActive.rowsCompleted > 1 ? 's' : ''}`
            : `${updatedActive.name} won the match`,
        });
        showVfx({
          id: `vfx-win-${Date.now()}`,
          text: `${updatedActive.teamName ? updatedActive.teamName.toUpperCase() : updatedActive.name.toUpperCase()} WINS!`,
          type: 'victory',
        });
      } else {
        setFiveActivePlayerIndex((fiveActivePlayerIndex + 1) % nextPlayers.length);
        setFiveTurnTimer(fiveSettings.turnTimeLimit || 30);
      }
    },
    [
      fivePlayers,
      fiveActivePlayerIndex,
      fiveWinner,
      fiveBoard,
      fiveDeck,
      fiveDiscardPile,
      fiveSettings,
      playerId,
      showVfx,
    ]
  );

  const executeLocalDiscardDead = useCallback(
    (card: Card) => {
      const activePlayer = fivePlayers[fiveActivePlayerIndex];
      if (!activePlayer || !isDeadCard(fiveBoard, card)) return;
      let nextDeck = [...fiveDeck];
      const nextDiscard = [...fiveDiscardPile, card];
      if (nextDeck.length === 0 && nextDiscard.length > 0) {
        nextDeck = [...nextDiscard].sort(() => Math.random() - 0.5);
        nextDiscard.length = 0;
      }
      const replacement = nextDeck.shift() || null;
      setFiveDeck(nextDeck);
      setFiveDiscardPile(nextDiscard);
      setFivePlayers(prev =>
        prev.map((p, idx) =>
          idx === fiveActivePlayerIndex
            ? { ...p, hand: [...p.hand.filter(c => c.id !== card.id), ...(replacement ? [replacement] : [])] }
            : p
        )
      );
      setFiveSelectedCard(null);
      soundFx.playCardSelect();
      showVfx({
        id: `vfx-dead-${Date.now()}`,
        text: `${activePlayer.name.toUpperCase()}: DEAD CARD SWAPPED`,
        type: 'slam',
      });
    },
    [fivePlayers, fiveActivePlayerIndex, fiveBoard, fiveDeck, fiveDiscardPile, showVfx]
  );

  // Local AI turn automation
  useEffect(() => {
    if (activeGame !== 'FIVE_IN_A_ROW' || fiveScreen !== 'GAME' || fiveOnlineRoom || fiveWinner || fivePauseOpen) {
      return;
    }
    const activePlayer = fivePlayers[fiveActivePlayerIndex];
    if (!activePlayer || activePlayer.type !== 'ai') return;

    const timer = window.setTimeout(() => {
      const decision = computeAIMove(activePlayer, fiveBoard, fivePlayers, fiveSettings.difficulty);
      if (decision.type === 'discard_dead') {
        executeLocalDiscardDead(decision.card);
      } else if (
        decision.targetRow !== undefined &&
        decision.targetCol !== undefined &&
        decision.action
      ) {
        executeLocalFiveMove(decision.card, decision.targetRow, decision.targetCol, decision.action);
      }
    }, 950);

    return () => window.clearTimeout(timer);
  }, [
    activeGame,
    fiveScreen,
    fiveOnlineRoom,
    fiveWinner,
    fivePauseOpen,
    fivePlayers,
    fiveActivePlayerIndex,
    fiveBoard,
    fiveSettings.difficulty,
    executeLocalDiscardDead,
    executeLocalFiveMove,
  ]);

  // Local turn countdown timer
  useEffect(() => {
    if (
      activeGame !== 'FIVE_IN_A_ROW' ||
      fiveScreen !== 'GAME' ||
      fiveOnlineRoom ||
      fiveWinner ||
      fivePauseOpen ||
      !fiveSettings.turnTimeLimit
    ) {
      return;
    }
    const activePlayer = fivePlayers[fiveActivePlayerIndex];
    if (!activePlayer || activePlayer.type !== 'human') return;

    const interval = window.setInterval(() => {
      setFiveTurnTimer(prev => {
        if (prev <= 1) {
          const decision = computeAIMove(activePlayer, fiveBoard, fivePlayers, 'hero');
          if (decision.type === 'discard_dead') {
            executeLocalDiscardDead(decision.card);
          } else if (
            decision.targetRow !== undefined &&
            decision.targetCol !== undefined &&
            decision.action
          ) {
            executeLocalFiveMove(decision.card, decision.targetRow, decision.targetCol, decision.action);
          }
          return fiveSettings.turnTimeLimit || 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [
    activeGame,
    fiveScreen,
    fiveOnlineRoom,
    fiveWinner,
    fivePauseOpen,
    fiveSettings.turnTimeLimit,
    fivePlayers,
    fiveActivePlayerIndex,
    fiveBoard,
    executeLocalDiscardDead,
    executeLocalFiveMove,
  ]);

  // Show VFX events from online 5-in-a-Row rooms
  useEffect(() => {
    const vfx = fiveOnlineRoom?.lastVfx;
    if (!vfx || vfx.id === lastOnlineVfxIdRef.current) return;
    lastOnlineVfxIdRef.current = vfx.id;
    showVfx(vfx);
  }, [fiveOnlineRoom?.lastVfx, showVfx]);

  // Record career stats when an online 5-in-a-Row room finishes
  useEffect(() => {
    if (!fiveOnlineRoom || fiveOnlineRoom.status !== 'GAME_OVER' || !fiveOnlineRoom.winner) return;
    const me = fiveOnlineRoom.players.find(p => p.id === playerId);
    const won = fiveOnlineRoom.isTeamMode
      ? Boolean(me && me.teamId && me.teamId === fiveOnlineRoom.winner.teamId)
      : fiveOnlineRoom.winner.id === playerId;
    recordCareerMatchResult({
      matchKey: `five_online_${fiveOnlineRoom.roomId}_${fiveOnlineRoom.winner.id}`,
      game: 'FIVE_IN_A_ROW',
      mode: 'ONLINE',
      won,
      detail: won ? 'Online 5-in-a-Row Victory!' : `${fiveOnlineRoom.winner.name} won online`,
    });
  }, [fiveOnlineRoom?.status, fiveOnlineRoom?.roomId, fiveOnlineRoom?.winner, fiveOnlineRoom?.isTeamMode, fiveOnlineRoom?.players, playerId]);

  const activePlayers = fiveOnlineRoom ? fiveOnlineRoom.players : fivePlayers;
  const activeBoard = fiveOnlineRoom ? fiveOnlineRoom.board : fiveBoard;
  const activeTurnIndex = fiveOnlineRoom ? fiveOnlineRoom.activePlayerIndex : fiveActivePlayerIndex;
  const activeWinner = fiveOnlineRoom ? fiveOnlineRoom.winner : fiveWinner;
  const activeTargetRows = fiveOnlineRoom ? fiveOnlineRoom.targetRows : fiveSettings.targetRows;
  const activeTurnLimit = fiveOnlineRoom ? fiveOnlineRoom.turnTimeLimit : fiveSettings.turnTimeLimit;
  const activeDeckCount = fiveOnlineRoom ? fiveOnlineRoom.deckCount : fiveDeck.length;
  const activeLatestMove = fiveOnlineRoom ? fiveOnlineRoom.latestMove : fiveLatestMove;
  const activeLatestMoveRecord = fiveOnlineRoom
    ? fiveOnlineRoom.latestMoveRecord
    : fiveLatestMoveRecord;
  const activeChat = fiveOnlineRoom ? fiveOnlineRoom.chat : fiveChat;

  const currentTurnPlayer = activePlayers[activeTurnIndex] || null;
  const myFivePlayer = fiveOnlineRoom
    ? fiveOnlineRoom.players.find(p => p.id === playerId) || null
    : currentTurnPlayer && currentTurnPlayer.type === 'human'
    ? currentTurnPlayer
    : fivePlayers[0] || null;
  const isMyFiveTurn = Boolean(
    currentTurnPlayer &&
      !activeWinner &&
      (fiveOnlineRoom ? currentTurnPlayer.id === playerId : currentTurnPlayer.type === 'human')
  );

  const playableSpaces = useMemo(() => {
    if (!fiveSelectedCard || !currentTurnPlayer || !isMyFiveTurn) return [];
    return getPlayableSpaces(activeBoard, fiveSelectedCard, currentTurnPlayer.color);
  }, [fiveSelectedCard, currentTurnPlayer, isMyFiveTurn, activeBoard]);

  const handleFiveCellClick = useCallback(
    (row: number, col: number) => {
      if (!fiveSelectedCard || !isMyFiveTurn) return;
      const match = playableSpaces.find(s => s.row === row && s.col === col);
      if (!match) return;
      if (fiveOnlineRoom && socket) {
        socket.emit('game:move', {
          roomId: fiveOnlineRoom.roomId,
          playerId,
          cardId: fiveSelectedCard.id,
          targetRow: row,
          targetCol: col,
        });
        setFiveSelectedCard(null);
      } else {
        executeLocalFiveMove(fiveSelectedCard, row, col, match.action);
      }
    },
    [fiveSelectedCard, isMyFiveTurn, playableSpaces, fiveOnlineRoom, socket, playerId, executeLocalFiveMove]
  );

  const handleFiveDiscardDead = useCallback(
    (card: Card) => {
      if (!isMyFiveTurn) return;
      if (fiveOnlineRoom && socket) {
        socket.emit('game:discard_dead', {
          roomId: fiveOnlineRoom.roomId,
          playerId,
          cardId: card.id,
        });
        setFiveSelectedCard(null);
      } else {
        executeLocalDiscardDead(card);
      }
    },
    [isMyFiveTurn, fiveOnlineRoom, socket, playerId, executeLocalDiscardDead]
  );

  const handleFiveSendChat = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      if (fiveOnlineRoom && socket) {
        socket.emit('room:chat', { roomId: fiveOnlineRoom.roomId, playerId, text });
      } else {
        const sender = myFivePlayer || fivePlayers[0];
        if (!sender) return;
        const msg: ChatMessage = {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          senderColor: sender.color,
          text: text.trim().slice(0, 140),
          timestamp: Date.now(),
        };
        setFiveChat(prev => [...prev.slice(-49), msg]);
        const bots = fivePlayers.filter(p => p.type === 'ai');
        if (bots.length > 0) {
          window.setTimeout(() => {
            const reply = buildBotChatReply('FIVE_IN_A_ROW', msg.text, bots.map(b => b.name));
            const bot = bots.find(b => b.name === reply.senderName) || bots[0];
            setFiveChat(prev => [
              ...prev.slice(-49),
              {
                id: `bot-${Date.now()}`,
                senderId: bot.id,
                senderName: bot.name,
                senderColor: bot.color,
                text: reply.text,
                timestamp: Date.now(),
              },
            ]);
          }, 850);
        }
      }
    },
    [fiveOnlineRoom, socket, playerId, myFivePlayer, fivePlayers]
  );

  return (
    <div className="min-h-full w-full bg-slate-950 text-slate-100 select-none overflow-x-clip touch-pan-y">
      {showSplash && <FamilyCardNightSplash onComplete={() => setShowSplash(false)} />}

      {activeGame === 'HUB' && (
        <GameHub
          onSelectGame={handleSelectGame}
          onOpenShareModal={hideShareUi ? undefined : () => setIsShareModalOpen(true)}
          visualTheme={visualTheme}
          onChangeVisualTheme={handleChangeVisualTheme}
          playerName={playerName}
          onPlayerNameChange={handlePlayerNameChange}
        />
      )}

      {activeGame === 'COLOR_CLASH' && (
        <ColorClashGame
          playerId={playerId}
          playerName={playerName}
          onPlayerNameChange={handlePlayerNameChange}
          socket={socket}
          isSocketConnected={isSocketConnected}
          sfxEnabled={sfxEnabled}
          onToggleSfx={handleToggleSfx}
          visualTheme={visualTheme}
          onChangeVisualTheme={handleChangeVisualTheme}
          onOpenShareModal={hideShareUi ? undefined : () => setIsShareModalOpen(true)}
          onBackToHub={handleBackToHub}
        />
      )}

      {activeGame === 'STAY_ALIVE' && (
        <StayAliveGame
          playerId={playerId}
          playerName={playerName}
          onPlayerNameChange={handlePlayerNameChange}
          socket={socket}
          isSocketConnected={isSocketConnected}
          sfxEnabled={sfxEnabled}
          onToggleSfx={handleToggleSfx}
          visualTheme={visualTheme}
          onChangeVisualTheme={handleChangeVisualTheme}
          onOpenShareModal={hideShareUi ? undefined : () => setIsShareModalOpen(true)}
          onBackToHub={handleBackToHub}
        />
      )}

      {activeGame === 'DONKEY' && (
        <DonkeyMasterGame
          playerId={playerId}
          playerName={playerName}
          onPlayerNameChange={handlePlayerNameChange}
          socket={socket}
          isSocketConnected={isSocketConnected}
          sfxEnabled={sfxEnabled}
          onToggleSfx={handleToggleSfx}
          visualTheme={visualTheme}
          onChangeVisualTheme={handleChangeVisualTheme}
          onOpenShareModal={hideShareUi ? undefined : () => setIsShareModalOpen(true)}
          onBackToHub={handleBackToHub}
        />
      )}

      {activeGame === 'FIVE_IN_A_ROW' && (
        <div
          className={`min-h-screen md:h-[100dvh] md:max-h-[100dvh] md:overflow-hidden w-full flex flex-col ${
            visualTheme === 'classic'
              ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-emerald-950'
              : 'bg-slate-950 comic-dots'
          }`}
        >
          <Header
            currentTheme={fiveSettings.theme}
            onThemeChange={theme => {
              setFiveSettings(prev => ({ ...prev, theme }));
              gameStorageSet(BOARD_THEME_KEY, theme);
            }}
            visualTheme={visualTheme}
            onChangeVisualTheme={handleChangeVisualTheme}
            isSettingsOpen={fiveSettingsOpen}
            onToggleSettings={setFiveSettingsOpen}
            sfxEnabled={sfxEnabled}
            onToggleSfx={handleToggleSfx}
            musicEnabled={musicEnabled}
            onToggleMusic={handleToggleMusic}
            onOpenRules={() => setFiveRulesOpen(true)}
            onOpenPlayDrop={hideShareUi ? undefined : () => setIsShareModalOpen(true)}
            onRestart={() => {
              if (fiveOnlineRoom && socket) {
                socket.emit('room:rematch', { roomId: fiveOnlineRoom.roomId, playerId });
              } else {
                startLocalFiveMatch(fiveSettings);
              }
            }}
            onGoHome={() => {
              if (fiveOnlineRoom && socket) {
                socket.emit('room:leave', { roomId: fiveOnlineRoom.roomId, playerId });
                setFiveOnlineRoom(null);
              }
              setFiveScreen('TITLE');
            }}
            onSaveAndExit={
              !fiveOnlineRoom && fiveScreen === 'GAME' ? handleSaveAndExitFive : undefined
            }
            onBackToHub={handleBackToHub}
            inGame={fiveScreen === 'GAME'}
            isOnlineMatch={Boolean(fiveOnlineRoom)}
            activeModeName={
              fiveOnlineRoom
                ? `Room ${fiveOnlineRoom.roomId}`
                : fiveSettings.mode === 'team2v2'
                ? '2v2 Team Match'
                : fiveSettings.mode === 'local'
                ? 'Local Pass & Play'
                : 'Solo vs AI'
            }
          />

          {fiveScreen === 'TITLE' && (
            <TitleScreen
              onStartGame={startLocalFiveMatch}
              onOpenOnlineLobby={handleOpenFiveOnlineLobby}
              onOpenRules={() => setFiveRulesOpen(true)}
              onOpenPlayDrop={hideShareUi ? undefined : () => setIsShareModalOpen(true)}
              initialSettings={fiveSettings}
              visualTheme={visualTheme}
              onChangeVisualTheme={handleChangeVisualTheme}
              savedGame={fiveSavedEnvelope}
              onResumeSavedGame={handleResumeSavedFive}
              onDiscardSavedGame={() => clearSoloGameState('FIVE_IN_A_ROW')}
            />
          )}

          {fiveScreen === 'LOBBY' && (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <OnlineLobby
              playerId={playerId}
              playerName={playerName}
              onPlayerNameChange={handlePlayerNameChange}
              socket={socket}
              initialLobbyTab={fiveInitialLobbyTab}
              isConnected={isSocketConnected}
              publicRooms={fivePublicRooms}
              currentRoom={fiveOnlineRoom}
              errorMsg={fiveOnlineError}
              onClearError={() => setFiveOnlineError(null)}
              onCreateRoom={(roomName, maxPlayers, isPublic, isTeamMode, turnTimeLimit) => {
                socket?.emit('room:create', {
                  playerId,
                  playerName,
                  roomName,
                  maxPlayers,
                  isPublic,
                  isTeamMode,
                  turnTimeLimit,
                });
              }}
              onJoinRoom={roomId => {
                socket?.emit('room:join', { roomId, playerId, playerName });
              }}
              onQuickMatch={turnTimeLimit => {
                socket?.emit('room:quick_match', { playerId, playerName, turnTimeLimit });
              }}
              onAddBot={() => {
                if (fiveOnlineRoom) {
                  socket?.emit('room:add_bot', { roomId: fiveOnlineRoom.roomId, playerId });
                }
              }}
              onRemoveBot={botId => {
                if (fiveOnlineRoom) {
                  socket?.emit('room:remove_bot', {
                    roomId: fiveOnlineRoom.roomId,
                    playerId,
                    botId,
                  });
                }
              }}
              onStartMatch={() => {
                if (fiveOnlineRoom) {
                  socket?.emit('room:start', { roomId: fiveOnlineRoom.roomId, playerId });
                }
              }}
              onLeaveRoom={() => {
                if (fiveOnlineRoom) {
                  socket?.emit('room:leave', { roomId: fiveOnlineRoom.roomId, playerId });
                  setFiveOnlineRoom(null);
                }
              }}
              onSendChat={handleFiveSendChat}
              onRefreshRooms={() => socket?.emit('lobby:list')}
              onBackToTitle={() => {
                if (fiveOnlineRoom) {
                  socket?.emit('room:leave', { roomId: fiveOnlineRoom.roomId, playerId });
                  setFiveOnlineRoom(null);
                }
                setFiveScreen('TITLE');
              }}
            />
            </div>
          )}

          {fiveScreen === 'GAME' && (
            <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto flex flex-col md:flex-row items-center md:items-stretch justify-between md:justify-center gap-2 md:gap-3 lg:gap-5 px-2 sm:px-3 md:px-4 py-1.5 md:py-2 md:overflow-hidden">
              {/* Left / Center: Full-height 10x10 Board */}
              <div className="w-full md:flex-1 md:min-w-0 md:min-h-0 flex items-center justify-center order-2 md:order-1">
                <GameBoard
                  board={activeBoard}
                  onCellClick={handleFiveCellClick}
                  selectedCard={fiveSelectedCard}
                  playableSpaces={playableSpaces}
                  latestMove={activeLatestMove}
                  theme={fiveSettings.theme}
                  visualTheme={visualTheme}
                />
              </div>

              {/* Right Sidebar on Windows/Portal Desktop (HUD on top, Player Hand on bottom) */}
              <div className="w-full md:w-[325px] lg:w-[380px] xl:w-[430px] shrink-0 flex flex-col justify-between gap-2 md:min-h-0 order-1 md:order-2">
                <HUD
                  players={activePlayers}
                  activePlayerIndex={activeTurnIndex}
                  targetRows={activeTargetRows}
                  turnTimeRemaining={
                    fiveOnlineRoom?.turnRemainingMs != null
                      ? Math.ceil(fiveOnlineRoom.turnRemainingMs / 1000)
                      : fiveTurnTimer
                  }
                  hasTimer={activeTurnLimit > 0}
                  latestMoveRecord={activeLatestMoveRecord}
                  deckCount={activeDeckCount}
                  isOnline={Boolean(fiveOnlineRoom)}
                  roomId={fiveOnlineRoom?.roomId}
                  myPlayerId={playerId}
                  chat={activeChat}
                  onSendChat={handleFiveSendChat}
                  onOpenSettings={() => setFiveSettingsOpen(true)}
                  onOpenPause={() => setFivePauseOpen(true)}
                  visualTheme={visualTheme}
                />

                <div className="hidden md:block w-full">
                  <PlayerHand
                    hand={myFivePlayer?.hand || []}
                    board={activeBoard}
                    selectedCard={fiveSelectedCard}
                    isMyTurn={isMyFiveTurn}
                    playerName={myFivePlayer?.name || playerName}
                    deckCount={activeDeckCount}
                    turnTimeRemaining={
                      fiveOnlineRoom?.turnRemainingMs != null
                        ? Math.ceil(fiveOnlineRoom.turnRemainingMs / 1000)
                        : fiveTurnTimer
                    }
                    hasTimer={activeTurnLimit > 0}
                    visualTheme={visualTheme}
                    chat={activeChat}
                    onSendChat={handleFiveSendChat}
                    myPlayerId={playerId}
                    onSelectCard={card => {
                      if (!isMyFiveTurn) return;
                      soundFx.playCardSelect();
                      setFiveSelectedCard(prev => (prev?.id === card.id ? null : card));
                    }}
                    onDiscardDeadCard={handleFiveDiscardDead}
                  />
                </div>
              </div>

              {/* Mobile-only bottom PlayerHand below the board */}
              <div className="w-full md:hidden order-3">
                <PlayerHand
                  hand={myFivePlayer?.hand || []}
                  board={activeBoard}
                  selectedCard={fiveSelectedCard}
                  isMyTurn={isMyFiveTurn}
                  playerName={myFivePlayer?.name || playerName}
                  deckCount={activeDeckCount}
                  turnTimeRemaining={
                    fiveOnlineRoom?.turnRemainingMs != null
                      ? Math.ceil(fiveOnlineRoom.turnRemainingMs / 1000)
                      : fiveTurnTimer
                  }
                  hasTimer={activeTurnLimit > 0}
                  visualTheme={visualTheme}
                  chat={activeChat}
                  onSendChat={handleFiveSendChat}
                  myPlayerId={playerId}
                  onSelectCard={card => {
                    if (!isMyFiveTurn) return;
                    soundFx.playCardSelect();
                    setFiveSelectedCard(prev => (prev?.id === card.id ? null : card));
                  }}
                  onDiscardDeadCard={handleFiveDiscardDead}
                />
              </div>
            </main>
          )}

          <ClashVFX vfx={fiveVfx} isClassic={visualTheme === 'classic'} />

          <VictoryModal
            winner={activeWinner}
            players={activePlayers}
            onRematch={() => {
              if (fiveOnlineRoom && socket) {
                socket.emit('room:rematch', { roomId: fiveOnlineRoom.roomId, playerId });
              } else {
                startLocalFiveMatch(fiveSettings);
              }
            }}
            onGoHome={() => {
              if (fiveOnlineRoom && socket) {
                socket.emit('room:leave', { roomId: fiveOnlineRoom.roomId, playerId });
                setFiveOnlineRoom(null);
              }
              setFiveScreen('TITLE');
            }}
            targetRows={activeTargetRows}
            onOpenShare={hideShareUi ? undefined : () => setIsShareModalOpen(true)}
          />

          <RulesModal isOpen={fiveRulesOpen} onClose={() => setFiveRulesOpen(false)} />

          <GamePauseSaveModal
            isOpen={fivePauseOpen}
            gameTitle="5-in-a-Row: Hero Clash"
            isMultiplayer={Boolean(fiveOnlineRoom)}
            isClassic={visualTheme === 'classic'}
            summaryText={`${myFivePlayer?.rowsCompleted ?? 0}/${activeTargetRows} rows completed`}
            onResume={() => setFivePauseOpen(false)}
            onSaveAndExit={!fiveOnlineRoom ? handleSaveAndExitFive : undefined}
            onRestart={
              !fiveOnlineRoom ? () => startLocalFiveMatch(fiveSettings) : undefined
            }
            onDiscardAndExit={() => {
              if (!fiveOnlineRoom) clearSoloGameState('FIVE_IN_A_ROW');
              setFivePauseOpen(false);
              setFiveScreen('TITLE');
              setActiveGame('HUB');
            }}
            onAbandonOrLeave={
              fiveOnlineRoom
                ? () => {
                    socket?.emit('room:leave', { roomId: fiveOnlineRoom.roomId, playerId });
                    setFiveOnlineRoom(null);
                    setFivePauseOpen(false);
                    setFiveScreen('TITLE');
                    setActiveGame('HUB');
                  }
                : undefined
            }
          />
        </div>
      )}

      <PlayDropListingModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        onSelectGame={game => {
          setIsShareModalOpen(false);
          handleSelectGame(game);
        }}
      />

      <LevelUpOverlay visualTheme={visualTheme} />
    </div>
  );
}
