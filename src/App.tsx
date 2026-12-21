/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  BoardCell,
  Card,
  ChatMessage,
  ChipColor,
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
} from './utils/fiveInARowBoard';
import { computeAIMove } from './utils/ai';
import { soundFx } from './utils/audio';
import { requestY8Interstitial } from './utils/y8Ads';
import { Header } from './components/Header';
import { TitleScreen } from './components/TitleScreen';
import { GameBoard } from './components/GameBoard';
import { PlayerHand } from './components/PlayerHand';
import { HUD } from './components/HUD';
import { ClashVFX, ComicVFX } from './components/ClashVFX';
import { RulesModal } from './components/RulesModal';
import { PlayDropListingModal } from './components/PlayDropListingModal';
import { VictoryModal } from './components/VictoryModal';
import { OnlineLobby } from './components/OnlineLobby';
import { GameHub } from './components/GameHub';
import { FamilyCardNightSplash } from './components/FamilyCardNightSplash';
import { StayAliveGame, VisualStyleTheme } from './components/StayAliveGame';
import { ColorClashGame } from './components/ColorClashGame';
import { DonkeyMasterGame } from './components/DonkeyMasterGame';
import { GamePauseSaveModal } from './components/GamePauseSaveModal';
import { getSocketServerUrl } from './utils/shareUtils';
import {
  gameStorageGet,
  gameStorageSet,
  getInviteQueryParam,
  isWebGamePortalHost,
  shouldHideApkShareUi,
} from './utils/portalEnvironment';
import { createSmartSocket } from './utils/apkMultiplayerBridge';
import {
  SavedGameEnvelope,
  clearSoloGameState,
  loadSoloGameState,
  saveSoloGameState,
} from './utils/savedGamesManager';
import { recordCareerMatchResult } from './utils/careerStatsManager';
import { useMobileBackHandler } from './utils/mobileBackNavigation';
import { TableEmoteOverlay } from './components/TableEmoteOverlay';
import { buildBotChatReply } from './utils/botChatReplies';
import { LevelUpOverlay } from './components/LevelUpOverlay';
import {
  CARD_FLIGHT_DURATION_MS,
  CardFlightItem,
  DefaultCardBack,
  FlyingCardOverlay,
  findVisibleElementCenter,
  measureCardFlightCoords,
} from './components/FlyingCardOverlay';
import { useSyncedTurnCountdown } from './components/TurnTimerControl';

interface SavedFiveInARowMatchState {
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
  settings: GameSettings;
}

function safeGetStorage(key: string): string | null {
  return gameStorageGet(key);
}

function safeSetStorage(key: string, value: string): void {
  gameStorageSet(key, value);
}

function getOrCreatePlayerId(): string {
  const key = 'five_in_a_row_hero_clash_player_id';
  let id = safeGetStorage(key);
  if (!id) {
    id = `hero_${Math.random().toString(36).substring(2, 10)}`;
    safeSetStorage(key, id);
  }
  return id;
}

export default function App() {
  // Active Arcade Game Selection: 'HUB' (Home Page), 'COLOR_CLASH' (1st), 'STAY_ALIVE' (2nd), 'FIVE_IN_A_ROW' (3rd), or 'DONKEY' (4th)
  const [selectedGame, setSelectedGame] = useState<'HUB' | 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY'>(() => {
    try {
      const gameParam = getInviteQueryParam('game')?.toLowerCase();
      if (gameParam === 'color-clash' || getInviteQueryParam('cc_room')) return 'COLOR_CLASH';
      if (gameParam === 'stay-alive' || getInviteQueryParam('sa_room')) return 'STAY_ALIVE';
      if (gameParam === 'donkey' || getInviteQueryParam('donkey_room')) return 'DONKEY';
      if (gameParam === '5-in-a-row') return 'FIVE_IN_A_ROW';
      if (getInviteQueryParam('room')) return 'FIVE_IN_A_ROW';
    } catch {
      // ignore
    }
    return 'HUB';
  });

  // 3D Family Card Night Splash Screen shown before Home Page (bypassed on game portals for instant play and for direct room invite links)
  const [showFamilySplash, setShowFamilySplash] = useState<boolean>(
    () => selectedGame === 'HUB' && !isWebGamePortalHost()
  );

  // Global Visual Style Theme ('classic' Professional vs 'comic' Pop-Art)
  const [visualTheme, setVisualTheme] = useState<VisualStyleTheme>(() => {
    const saved = safeGetStorage('hero_arcade_visual_theme');
    return saved === 'classic' || saved === 'comic' ? saved : 'comic';
  });

  // Navigation & High-Level State for 5-in-a-Row: Hero Clash
  const [gameState, setGameState] = useState<'TITLE' | 'ONLINE_LOBBY' | 'PLAYING' | 'GAME_OVER'>('TITLE');
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isPlayDropOpen, setIsPlayDropOpen] = useState(false);
  const [isFiveInARowSettingsOpen, setIsFiveInARowSettingsOpen] = useState(false);
  const [isFiveInARowPaused, setIsFiveInARowPaused] = useState(false);
  const [savedFiveInARowGame, setSavedFiveInARowGame] = useState<
    SavedGameEnvelope<SavedFiveInARowMatchState> | null
  >(() => loadSoloGameState<SavedFiveInARowMatchState>('FIVE_IN_A_ROW'));

  // Persistent Player Identity
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [localFiveInARowChat, setLocalFiveInARowChat] = useState<ChatMessage[]>([]);
  const fiveInARowBotChatTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (fiveInARowBotChatTimerRef.current) {
        window.clearTimeout(fiveInARowBotChatTimerRef.current);
      }
    };
  }, []);

  // Settings (Supports Solo vs 1-4 Bots, 2v2 Teams of 4 Players, Online 1 vs Friends/Bots, and Pass & Play)
  const [settings, setSettings] = useState<GameSettings>(() => {
    const savedStyle = safeGetStorage('hero_arcade_visual_theme');
    return {
      mode: 'solo',
      difficulty: 'hero',
      playerCount: 2,
      botCount: 1,
      isTeamMode: false,
      targetRows: 2,
      turnTimeLimit: 0,
      theme: savedStyle === 'classic' ? 'royal-casino' : 'hero-comic',
      soundEnabled: true,
      musicEnabled: false,
      playerName: safeGetStorage('five_in_a_row_hero_name') || 'Ace Hero',
    };
  });

  // Online Multiplayer State
  const socketRef = useRef<Socket | null>(null);
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const [publicRooms, setPublicRooms] = useState<OnlineRoomSummary[]>([]);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomState | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const lastProcessedVfxId = useRef<string | null>(null);

  // Offline / Local / AI Game Core State
  const [board, setBoard] = useState<BoardCell[][]>(() => initializeBoard());
  const [deck, setDeck] = useState<Card[]>([]);
  const [discardPile, setDiscardPile] = useState<Card[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [activePlayerIndex, setActivePlayerIndex] = useState(0);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [playableSpaces, setPlayableSpaces] = useState<
    { row: number; col: number; action: 'place' | 'remove' }[]
  >([]);

  // Tickers & Visual Feedback
  const [latestMove, setLatestMove] = useState<{
    row: number;
    col: number;
    playerColor: ChipColor;
    action: string;
    removedChipColor?: ChipColor | null;
    boardCardLabel?: string;
    coordLabel?: string;
  } | null>(null);
  const [latestMoveRecord, setLatestMoveRecord] = useState<MoveRecord | null>(null);
  const [turnTimeRemaining, setTurnTimeRemaining] = useState(0);
  const [vfx, setVfx] = useState<ComicVFX | null>(null);
  const [winner, setWinner] = useState<Player | null>(null);

  const turnTimerRef = useRef<number | null>(null);
  const aiTimeoutRef = useRef<number | null>(null);

  // Show transient comic visual effect
  const triggerVfx = useCallback(
    (
      text: string,
      type: 'slam' | 'clash' | 'row5' | 'wild' | 'victory',
      subtitle?: string
    ) => {
      const id = `vfx-${Date.now()}-${Math.random()}`;
      setVfx({ id, text, subtitle, type });
      const duration = type === 'victory' ? 2400 : type === 'clash' ? 2100 : 1400;
      setTimeout(() => {
        setVfx(curr => (curr?.id === id ? null : curr));
      }, duration);
    },
    []
  );

  const [serverUrlEpoch, setServerUrlEpoch] = useState(0);
  const isPortalHost = shouldHideApkShareUi();
  const openShareModal = isPortalHost ? undefined : () => setIsPlayDropOpen(true);

  useEffect(() => {
    const hydrateFromCloud = () => {
      const cloudTheme = safeGetStorage('hero_arcade_visual_theme');
      if (cloudTheme === 'classic' || cloudTheme === 'comic') {
        setVisualTheme(cloudTheme);
      }
      const cloudName = safeGetStorage('five_in_a_row_hero_name');
      if (cloudName && cloudName.trim()) {
        setSettings(prev => ({ ...prev, playerName: cloudName.trim() }));
      }
      setSavedFiveInARowGame(loadSoloGameState<SavedFiveInARowMatchState>('FIVE_IN_A_ROW'));
    };
    window.addEventListener('arcade-data-ready', hydrateFromCloud);
    return () => window.removeEventListener('arcade-data-ready', hydrateFromCloud);
  }, []);



  useEffect(() => {
    const handleServerUrlChanged = () => {
      setServerUrlEpoch(prev => prev + 1);
    };
    window.addEventListener('wifi-server-url-changed', handleServerUrlChanged);
    return () => window.removeEventListener('wifi-server-url-changed', handleServerUrlChanged);
  }, []);

  // Initialize Socket.IO client connection (with built-in APK Local Wi-Fi P2P bridge)
  useEffect(() => {
    const targetServerUrl = getSocketServerUrl();
    const socket = createSmartSocket(targetServerUrl);
    socketRef.current = socket;

    socket.on('connect', () => {
      setIsSocketConnected(true);
      socket.emit('lobby:list');

      // Check URL / URL invite query parameter for direct room invite link (?room=XXXXXX)
      const roomParam = getInviteQueryParam('room');
      if (roomParam) {
        const cleanCode = roomParam.trim().toUpperCase();
        setSettings(prev => ({ ...prev, mode: 'online' }));
        setGameState('ONLINE_LOBBY');
        socket.emit('room:join', {
          roomId: cleanCode,
          playerId,
          playerName: safeGetStorage('five_in_a_row_hero_name') || 'Ace Hero',
        });
        // Clear query parameter without reloading
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    });

    socket.on('disconnect', () => {
      setIsSocketConnected(false);
    });

    socket.on('lobby:rooms_list', (roomsList: OnlineRoomSummary[]) => {
      setPublicRooms(roomsList);
    });

    socket.on('room:error', (payload: { message: string }) => {
      setOnlineError(payload.message);
    });

    const handleRoomUpdate = (roomState: OnlineRoomState) => {
      setOnlineRoom(roomState);
      setOnlineError(null);

      // Trigger sound & popup VFX if new special event arrived (chip removal, two-eyed jack, dead card, 5-in-a-row, or victory)
      if (roomState.lastVfx && roomState.lastVfx.id !== lastProcessedVfxId.current) {
        lastProcessedVfxId.current = roomState.lastVfx.id;
        triggerVfx(roomState.lastVfx.text, roomState.lastVfx.type, roomState.lastVfx.subtitle);

        if (roomState.lastVfx.type === 'victory') {
          if (roomState.winner?.id === playerId) {
            soundFx.playVictory();
          } else {
            soundFx.playDefeat();
          }
        } else if (roomState.lastVfx.type === 'row5') {
          soundFx.playVictoryFanfare();
        } else if (roomState.lastVfx.type === 'clash') {
          soundFx.playOneEyedJackRemove();
        } else if (roomState.lastVfx.type === 'wild') {
          soundFx.playJackAttack();
        } else if (roomState.lastVfx.type === 'slam') {
          soundFx.playCardWhoosh();
        } else {
          soundFx.playChipPlace();
        }
      }

      if (roomState.status === 'WAITING') {
        setGameState('ONLINE_LOBBY');
        setWinner(null);
      } else if (roomState.status === 'PLAYING') {
        setGameState('PLAYING');
        setWinner(null);
      } else if (roomState.status === 'GAME_OVER') {
        setGameState('GAME_OVER');
        setWinner(roomState.winner);
      }
    };

    socket.on('room:joined', handleRoomUpdate);
    socket.on('room:state', handleRoomUpdate);

    return () => {
      socket.disconnect();
    };
  }, [playerId, triggerVfx, serverUrlEpoch]);

  // Sound settings sync
  const toggleSfx = () => {
    const next = !settings.soundEnabled;
    soundFx.setSfxEnabled(next);
    setSettings(prev => ({ ...prev, soundEnabled: next }));
  };

  const toggleMusic = () => {
    const next = !settings.musicEnabled;
    soundFx.setMusicEnabled(next);
    setSettings(prev => ({ ...prev, musicEnabled: next }));
  };

  const setTheme = (theme: ThemeId) => {
    setSettings(prev => ({ ...prev, theme }));
    const nextVisual: VisualStyleTheme = theme === 'hero-comic' ? 'comic' : 'classic';
    setVisualTheme(nextVisual);
    safeSetStorage('hero_arcade_visual_theme', nextVisual);
  };

  const handleVisualThemeChange = (nextStyle: VisualStyleTheme) => {
    setVisualTheme(nextStyle);
    safeSetStorage('hero_arcade_visual_theme', nextStyle);
    setSettings(prev => ({
      ...prev,
      theme: nextStyle === 'comic' ? 'hero-comic' : 'royal-casino',
    }));
  };

  const updatePlayerName = (name: string) => {
    safeSetStorage('five_in_a_row_hero_name', name);
    safeSetStorage('donkey_player_name', name);
    setSettings(prev => ({ ...prev, playerName: name }));
  };

  // Open Online Lobby
  const handleOpenOnlineLobby = (newSettings: GameSettings) => {
    updatePlayerName(newSettings.playerName);
    setSettings({ ...newSettings, mode: 'online' });
    setGameState('ONLINE_LOBBY');
    socketRef.current?.emit('lobby:list');
  };

  // Online Lobby Handlers
  const handleCreateOnlineRoom = (
    roomName: string,
    maxPlayers: 2 | 3 | 4,
    isPublic: boolean,
    isTeamMode = true,
    turnTimeLimit = 30
  ) => {
    socketRef.current?.emit('room:create', {
      playerId,
      playerName: settings.playerName || 'Ace Hero',
      roomName,
      maxPlayers,
      isPublic,
      isTeamMode,
      turnTimeLimit,
    });
  };

  const handleJoinOnlineRoom = (roomId: string) => {
    socketRef.current?.emit('room:join', {
      roomId,
      playerId,
      playerName: settings.playerName || 'Ace Hero',
    });
  };

  const handleQuickMatch = (turnTimeLimit = 30) => {
    socketRef.current?.emit('room:quick_match', {
      playerId,
      playerName: settings.playerName || 'Ace Hero',
      turnTimeLimit,
    });
  };

  const handleAddOnlineBot = () => {
    if (!onlineRoom) return;
    socketRef.current?.emit('room:add_bot', {
      roomId: onlineRoom.roomId,
      playerId,
    });
  };

  const handleRemoveOnlineBot = (botId: string) => {
    if (!onlineRoom) return;
    socketRef.current?.emit('room:remove_bot', {
      roomId: onlineRoom.roomId,
      playerId,
      botId,
    });
  };

  const handleStartOnlineMatch = () => {
    if (!onlineRoom) return;
    socketRef.current?.emit('room:start', {
      roomId: onlineRoom.roomId,
      playerId,
    });
  };

  const handleLeaveOnlineRoom = () => {
    if (onlineRoom) {
      socketRef.current?.emit('room:leave', {
        roomId: onlineRoom.roomId,
        playerId,
      });
    }
    setOnlineRoom(null);
    setSelectedCard(null);
    setPlayableSpaces([]);
    setWinner(null);
    setGameState('ONLINE_LOBBY');
  };

  const handleSendOnlineChat = (text: string) => {
    if (!onlineRoom) return;
    socketRef.current?.emit('room:chat', {
      roomId: onlineRoom.roomId,
      playerId,
      text,
    });
  };

  const handleSendFiveInARowChat = (text: string) => {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    if (settings.mode === 'online' && onlineRoom) {
      handleSendOnlineChat(clean);
      return;
    }
    setLocalFiveInARowChat(prev => [
      ...prev.slice(-29),
      {
        id: `seq_msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        senderId: playerId,
        senderName: settings.playerName || 'Ace Hero',
        senderColor: 'blue',
        text: clean,
        timestamp: Date.now(),
      },
    ]);

    const aiBots = players.filter(p => p.type === 'ai');
    if (aiBots.length > 0) {
      if (fiveInARowBotChatTimerRef.current) {
        window.clearTimeout(fiveInARowBotChatTimerRef.current);
      }
      const reply = buildBotChatReply(
        'FIVE_IN_A_ROW',
        clean,
        aiBots.map(b => b.name)
      );
      const botPlayer = aiBots.find(b => b.name === reply.senderName) || aiBots[0];
      const delayMs = 1100 + Math.floor(Math.random() * 400);
      fiveInARowBotChatTimerRef.current = window.setTimeout(() => {
        fiveInARowBotChatTimerRef.current = null;
        setLocalFiveInARowChat(prev => [
          ...prev.slice(-29),
          {
            id: `seq_bot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            senderId: botPlayer.id,
            senderName: botPlayer.name,
            senderColor: botPlayer.color,
            text: reply.text,
            timestamp: Date.now(),
          },
        ]);
        soundFx.playButton();
      }, delayMs);
    }
  };

  // Start new match (Supports Solo vs 1-4 Bots, 2v2 Team Match of 4 Players, and Local Pass & Play)
  const handleStartGame = useCallback((newSettings: GameSettings) => {
    updatePlayerName(newSettings.playerName);
    const isTeamMatch = Boolean(newSettings.isTeamMode || newSettings.mode === 'team2v2');
    const totalPlayers: 2 | 3 | 4 | 5 = isTeamMatch
      ? 4
      : newSettings.mode === 'solo' || newSettings.mode === 'challenge'
      ? (((newSettings.botCount || 1) + 1) as 2 | 3 | 4 | 5)
      : (newSettings.playerCount as 2 | 3 | 4 | 5);
    const targetRows = isTeamMatch || totalPlayers === 2 ? 2 : 1;

    const normalizedSettings: GameSettings = {
      ...newSettings,
      playerCount: totalPlayers,
      isTeamMode: isTeamMatch,
      targetRows,
    };
    setSettings(normalizedSettings);

    const newBoard = initializeBoard();
    const newDeck = createDeck();
    const isLocalPassAndPlay = normalizedSettings.mode === 'local';

    let playerList: Player[] = [];

    if (isTeamMatch) {
      // 2 vs. 2 Team Match (4 Players across 2 Teams, 6 cards each, alternating seats)
      const handSize = 6;
      playerList = [
        {
          id: 'p1',
          name: normalizedSettings.playerName || 'Ace Hero',
          type: 'human',
          color: 'blue',
          teamId: 'TEAM_1',
          teamName: 'Blue Team',
          hand: newDeck.splice(0, handSize),
          rowsCompleted: 0,
          avatar: 'ace',
          title: 'Blue Team · Seat 1',
        },
        {
          id: isLocalPassAndPlay ? 'p2' : 'ai-2',
          name: isLocalPassAndPlay ? 'Player 2' : 'Captain Zap',
          type: isLocalPassAndPlay ? 'human' : 'ai',
          color: 'red',
          teamId: 'TEAM_2',
          teamName: 'Red Team',
          hand: newDeck.splice(0, handSize),
          rowsCompleted: 0,
          avatar: 'king',
          title: 'Red Team · Seat 2',
        },
        {
          id: isLocalPassAndPlay ? 'p3' : 'ai-3',
          name: isLocalPassAndPlay ? 'Player 3' : 'Blaze Viper',
          type: isLocalPassAndPlay ? 'human' : 'ai',
          color: 'blue',
          teamId: 'TEAM_1',
          teamName: 'Blue Team',
          hand: newDeck.splice(0, handSize),
          rowsCompleted: 0,
          avatar: 'royal',
          title: 'Blue Team Partner · Seat 3',
        },
        {
          id: isLocalPassAndPlay ? 'p4' : 'ai-4',
          name: isLocalPassAndPlay ? 'Player 4' : 'Lady Nova',
          type: isLocalPassAndPlay ? 'human' : 'ai',
          color: 'red',
          teamId: 'TEAM_2',
          teamName: 'Red Team',
          hand: newDeck.splice(0, handSize),
          rowsCompleted: 0,
          avatar: 'royal',
          title: 'Red Team · Seat 4',
        },
      ];
    } else {
      // Free-for-All Mode (Solo vs 1 to 4 Bots, or Local 2-4 Players FFA)
      const handSize = totalPlayers === 2 ? 7 : totalPlayers <= 4 ? 6 : 5;
      const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber', 'purple'];
      const botRoster = ['Captain Zap', 'Blaze Viper', 'Lady Nova', 'King of Spades'];

      playerList = [
        {
          id: 'p1',
          name: normalizedSettings.playerName || 'Ace Hero',
          type: 'human',
          color: ffaColors[0],
          hand: newDeck.splice(0, handSize),
          rowsCompleted: 0,
          avatar: 'ace',
          title: 'Challenger 1',
        },
      ];

      for (let i = 1; i < totalPlayers; i++) {
        playerList.push({
          id: isLocalPassAndPlay ? `p${i + 1}` : `ai-${i + 1}`,
          name: isLocalPassAndPlay ? `Player ${i + 1}` : botRoster[i - 1] || `Bot ${i}`,
          type: isLocalPassAndPlay ? 'human' : 'ai',
          color: ffaColors[i],
          hand: newDeck.splice(0, handSize),
          rowsCompleted: 0,
          avatar: 'royal',
          title: isLocalPassAndPlay ? `Challenger ${i + 1}` : `AI Opponent ${i}`,
        });
      }
    }

    setBoard(newBoard);
    setDeck(newDeck);
    setDiscardPile([]);
    setPlayers(playerList);
    setActivePlayerIndex(0);
    setSelectedCard(null);
    setPlayableSpaces([]);
    setLatestMove(null);
    setLatestMoveRecord(null);
    setWinner(null);
    setIsFiveInARowPaused(false);
    clearSoloGameState('FIVE_IN_A_ROW');
    setSavedFiveInARowGame(null);
    setTurnTimeRemaining(normalizedSettings.turnTimeLimit);
    setGameState('PLAYING');
  }, []);

  // Determine active game data source (Online vs Local/AI)
  const isOnlineMatch =
    (settings.mode === 'online' || settings.mode === 'wifi') && onlineRoom !== null;
  const currentBoard = isOnlineMatch ? onlineRoom.board : board;
  const currentPlayers = isOnlineMatch ? onlineRoom.players : players;
  const currentActiveIndex = isOnlineMatch ? onlineRoom.activePlayerIndex : activePlayerIndex;
  const currentTargetRows = isOnlineMatch
    ? onlineRoom.targetRows
    : settings.targetRows;
  const currentLatestMove = isOnlineMatch ? onlineRoom.latestMove : latestMove;
  const currentLatestMoveRecord = isOnlineMatch ? onlineRoom.latestMoveRecord : latestMoveRecord;
  const currentDeckCount = isOnlineMatch ? onlineRoom.deckCount : deck.length;

  const activePlayer = currentPlayers[currentActiveIndex];
  const myOnlinePlayer = isOnlineMatch
    ? currentPlayers.find(p => p.id === playerId) || null
    : null;

  // Player-to-board-cell card placing animation & transit lock for 5-in-a-Row
  const [seqFlights, setSeqFlights] = useState<CardFlightItem[]>([]);
  const [seqInTransit, setSeqInTransit] = useState<{
    flightId: string;
    actorIndex: number;
    targetRow: number;
    targetCol: number;
    action: 'place' | 'remove';
  } | null>(null);
  const lastSeqFlightTsRef = useRef<number>(0);
  const seqLocalOriginRef = useRef<{
    cardId: string;
    x: number;
    y: number;
    ts: number;
  } | null>(null);
  const seqTransitTimerRef = useRef<number | null>(null);
  const seqLandSfxTimerRef = useRef<number | null>(null);
  const isSeqCardInTransit = seqInTransit !== null;

  useEffect(() => {
    return () => {
      if (seqTransitTimerRef.current) clearTimeout(seqTransitTimerRef.current);
      if (seqLandSfxTimerRef.current) clearTimeout(seqLandSfxTimerRef.current);
    };
  }, []);

  const displayedActiveIndex =
    seqInTransit !== null ? seqInTransit.actorIndex : currentActiveIndex;

  const isMyTurn =
    !isSeqCardInTransit &&
    (isOnlineMatch
      ? activePlayer?.id === playerId && onlineRoom?.status === 'PLAYING'
      : activePlayer?.type === 'human' && gameState === 'PLAYING');

  const onlineHasActiveTurnTimer = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'PLAYING' &&
      onlineRoom.turnTimeLimit &&
      onlineRoom.turnTimeLimit > 0 &&
      activePlayer?.type !== 'ai'
  );

  const onlineTurnCountdown = useSyncedTurnCountdown({
    turnTimeLimit: onlineRoom?.turnTimeLimit || 0,
    turnRemainingMs: onlineRoom?.turnRemainingMs ?? null,
    turnKey: `${onlineRoom?.roomId || ''}-${onlineRoom?.activePlayerIndex ?? -1}-${
      onlineRoom?.latestMoveRecord?.timestamp || 0
    }`,
    isActive: onlineHasActiveTurnTimer,
    isMyTurn: Boolean(isOnlineMatch && activePlayer?.id === playerId && onlineRoom?.status === 'PLAYING'),
  });

  const effectiveTurnTimeRemaining = isOnlineMatch
    ? onlineTurnCountdown.secondsLeft
    : turnTimeRemaining;
  const effectiveHasTimer = isOnlineMatch
    ? onlineHasActiveTurnTimer
    : settings.turnTimeLimit > 0;

  useLayoutEffect(() => {
    if (selectedGame !== 'FIVE_IN_A_ROW' || gameState === 'TITLE' || gameState === 'ONLINE_LOBBY') {
      lastSeqFlightTsRef.current = 0;
      seqLocalOriginRef.current = null;
      if (seqTransitTimerRef.current) clearTimeout(seqTransitTimerRef.current);
      if (seqLandSfxTimerRef.current) clearTimeout(seqLandSfxTimerRef.current);
      setSeqInTransit(null);
      setSeqFlights([]);
      return;
    }

    if (!currentLatestMoveRecord) return;
    const move = currentLatestMoveRecord;
    if (move.timestamp === lastSeqFlightTsRef.current) return;
    lastSeqFlightTsRef.current = move.timestamp;

    if (move.action === 'discard_dead' || Date.now() - move.timestamp > 5000) return;

    const isLocalHuman = isOnlineMatch
      ? move.player.id === playerId
      : move.player.type === 'human';

    const savedOrigin =
      isLocalHuman &&
      seqLocalOriginRef.current &&
      seqLocalOriginRef.current.cardId === move.card.id &&
      Date.now() - seqLocalOriginRef.current.ts < 8000
        ? { x: seqLocalOriginRef.current.x, y: seqLocalOriginRef.current.y }
        : null;
    seqLocalOriginRef.current = null;

    const sourceSelectors = isLocalHuman
      ? ['[data-card-seat="seq-hand"]', `[data-card-seat="${move.player.id}"]`]
      : [`[data-card-seat="${move.player.id}"]`];

    const coords = measureCardFlightCoords(
      sourceSelectors,
      [`[data-board-cell="${move.targetRow}-${move.targetCol}"]`],
      isLocalHuman ? 'bottom' : 'top',
      savedOrigin
    );

    const actorIndex = currentPlayers.findIndex(p => p.id === move.player.id);
    const flightId = `seq-fly-${move.timestamp}-${Math.random().toString(36).slice(2, 6)}`;
    const playedCard = move.card;

    const cardNode = (
      <div
        className={`w-14 h-20 sm:w-16 sm:h-24 rounded-xl bg-gradient-to-b from-white via-[#fffdf7] to-[#f1e6cc] border-2 border-slate-950 shadow-2xl flex flex-col items-center justify-between p-1.5 ${
          playedCard.isRed ? 'text-red-600' : 'text-slate-950'
        }`}
      >
        <div className="w-full flex items-center justify-between text-xs sm:text-sm font-black leading-none">
          <span>{playedCard.rank}</span>
          <span>{playedCard.suit}</span>
        </div>
        <div className="text-2xl sm:text-3xl leading-none">{playedCard.suit}</div>
        {playedCard.jackType !== 'NONE' ? (
          <div
            className={`w-full text-center rounded px-1 py-0.2 text-[8px] font-black uppercase text-white ${
              playedCard.jackType === 'ONE_EYED' ? 'bg-red-600' : 'bg-emerald-600'
            }`}
          >
            {playedCard.jackType === 'ONE_EYED' ? 'REMOVE' : 'WILD'}
          </div>
        ) : (
          <div className="w-full flex items-center justify-end text-[10px] font-black leading-none opacity-80">
            {playedCard.label}
          </div>
        )}
      </div>
    );

    if (seqTransitTimerRef.current) clearTimeout(seqTransitTimerRef.current);
    if (seqLandSfxTimerRef.current) clearTimeout(seqLandSfxTimerRef.current);

    setSeqInTransit({
      flightId,
      actorIndex: actorIndex >= 0 ? actorIndex : currentActiveIndex,
      targetRow: move.targetRow,
      targetCol: move.targetCol,
      action: move.action === 'remove' ? 'remove' : 'place',
    });

    setSeqFlights([
      {
        id: flightId,
        ...coords,
        startFaceDown: !isLocalHuman,
        durationMs: CARD_FLIGHT_DURATION_MS,
        cardNode,
        cardBackNode: <DefaultCardBack accent="blue" />,
      },
    ]);

    soundFx.playCardFlight(!isLocalHuman);
    seqLandSfxTimerRef.current = window.setTimeout(() => {
      soundFx.playCardLand();
    }, CARD_FLIGHT_DURATION_MS - 25);

    seqTransitTimerRef.current = window.setTimeout(() => {
      setSeqFlights(prev => prev.filter(item => item.id !== flightId));
      setSeqInTransit(current => (current?.flightId === flightId ? null : current));
    }, CARD_FLIGHT_DURATION_MS);
  }, [
    selectedGame,
    gameState,
    currentLatestMoveRecord,
    currentPlayers,
    currentActiveIndex,
    isOnlineMatch,
    playerId,
    settings.mode,
  ]);

  // Record 5-in-a-Row: Hero Clash Career Stats when a match reaches GAME_OVER
  useEffect(() => {
    if (gameState !== 'GAME_OVER' || !winner) return;
    const isTeamMatch = Boolean(
      isOnlineMatch
        ? onlineRoom?.isTeamMode
        : settings.isTeamMode || settings.mode === 'team2v2'
    );
    const me = isOnlineMatch
      ? myOnlinePlayer
      : currentPlayers.find(p => p.type === 'human') || currentPlayers[0];
    const won = isTeamMatch
      ? Boolean(me && winner.color === me.color)
      : Boolean(me && winner.id === me.id);
    const mode = isTeamMatch
      ? 'TEAM_2V2'
      : isOnlineMatch
      ? settings.mode === 'wifi'
        ? 'WIFI_LOCAL'
        : 'ONLINE'
      : 'SOLO';
    const matchKey = `five_in_a_row_${onlineRoom?.roomId || 'local'}_${winner.id}_${currentLatestMoveRecord?.timestamp || currentDeckCount}`;
    const detail = won
      ? `Completed ${currentTargetRows} ${currentTargetRows === 1 ? '5-in-a-Row' : '5-in-a-Rows'} to win (${currentPlayers.length} Players)`
      : `${winner.name} completed ${currentTargetRows} ${currentTargetRows === 1 ? '5-in-a-Row' : '5-in-a-Rows'} (${currentPlayers.length} Players)`;
    recordCareerMatchResult({
      matchKey,
      game: 'FIVE_IN_A_ROW',
      mode,
      won,
      detail,
    });
  }, [
    gameState,
    winner,
    isOnlineMatch,
    onlineRoom?.roomId,
    onlineRoom?.isTeamMode,
    settings.isTeamMode,
    settings.mode,
    myOnlinePlayer,
    currentPlayers,
    currentLatestMoveRecord?.timestamp,
    currentDeckCount,
    currentTargetRows,
  ]);

  // Auto-save 5-in-a-Row Solo/Offline match state on every move so players can resume anytime on Web or Android APK
  useEffect(() => {
    if (isOnlineMatch) return;
    if (gameState === 'PLAYING' && players.length > 0) {
      const me = players.find(p => p.type === 'human') || players[0];
      const modeDesc =
        settings.isTeamMode || settings.mode === 'team2v2'
          ? '2v2 Team Match'
          : `${players.length} Players`;
      const summary = `${modeDesc} • ${me?.rowsCompleted ?? 0}/${settings.targetRows} Rows of 5 • Deck ${deck.length}`;
      const payload: SavedFiveInARowMatchState = {
        board,
        deck,
        discardPile,
        players,
        activePlayerIndex,
        latestMove,
        latestMoveRecord,
        settings,
      };
      saveSoloGameState('FIVE_IN_A_ROW', payload, summary);
      setSavedFiveInARowGame(loadSoloGameState<SavedFiveInARowMatchState>('FIVE_IN_A_ROW'));
    } else if (gameState === 'GAME_OVER') {
      clearSoloGameState('FIVE_IN_A_ROW');
      setSavedFiveInARowGame(null);
    }
  }, [
    isOnlineMatch,
    gameState,
    board,
    deck,
    discardPile,
    players,
    activePlayerIndex,
    latestMove,
    latestMoveRecord,
    settings,
  ]);

  const handleResumeSavedFiveInARowGame = () => {
    const loaded = loadSoloGameState<SavedFiveInARowMatchState>('FIVE_IN_A_ROW');
    if (!loaded || !loaded.state) return;
    soundFx.playCardWhoosh();
    const s = loaded.state;
    setOnlineRoom(null);
    setSettings(s.settings);
    setBoard(s.board);
    setDeck(s.deck);
    setDiscardPile(s.discardPile);
    setPlayers(s.players);
    setActivePlayerIndex(s.activePlayerIndex);
    setLatestMove(s.latestMove);
    setLatestMoveRecord(s.latestMoveRecord);
    setSelectedCard(null);
    setPlayableSpaces([]);
    setWinner(null);
    setIsFiveInARowPaused(false);
    setTurnTimeRemaining(s.settings.turnTimeLimit);
    setGameState('PLAYING');
  };

  const handleDiscardSavedFiveInARowGame = () => {
    soundFx.playButton();
    clearSoloGameState('FIVE_IN_A_ROW');
    setSavedFiveInARowGame(null);
  };

  const handleSaveAndExitFiveInARow = () => {
    if (!isOnlineMatch && gameState === 'PLAYING' && players.length > 0) {
      const me = players.find(p => p.type === 'human') || players[0];
      const modeDesc =
        settings.isTeamMode || settings.mode === 'team2v2'
          ? '2v2 Team Match'
          : `${players.length} Players`;
      const summary = `${modeDesc} • ${me?.rowsCompleted ?? 0}/${settings.targetRows} Rows of 5 • Deck ${deck.length}`;
      saveSoloGameState(
        'FIVE_IN_A_ROW',
        {
          board,
          deck,
          discardPile,
          players,
          activePlayerIndex,
          latestMove,
          latestMoveRecord,
          settings,
        },
        summary
      );
      setSavedFiveInARowGame(loadSoloGameState<SavedFiveInARowMatchState>('FIVE_IN_A_ROW'));
    }
    setIsFiveInARowPaused(false);
    setSelectedCard(null);
    setPlayableSpaces([]);
    setGameState('TITLE');
  };

  // Update playable spaces whenever selected card or active board changes
  useEffect(() => {
    if (gameState !== 'PLAYING') {
      setPlayableSpaces([]);
      return;
    }

    const playerColor = isOnlineMatch ? myOnlinePlayer?.color : activePlayer?.color;
    if (selectedCard && playerColor && isMyTurn) {
      const spaces = getPlayableSpaces(currentBoard, selectedCard, playerColor);
      setPlayableSpaces(spaces);
    } else {
      setPlayableSpaces([]);
    }
  }, [selectedCard, currentBoard, isOnlineMatch, myOnlinePlayer, activePlayer, isMyTurn, gameState]);

  // Turn timer countdown (Offline modes)
  useEffect(() => {
    if (
      isOnlineMatch ||
      gameState !== 'PLAYING' ||
      isFiveInARowPaused ||
      isFiveInARowSettingsOpen ||
      settings.turnTimeLimit <= 0
    )
      return;

    turnTimerRef.current = window.setInterval(() => {
      setTurnTimeRemaining(prev => {
        if (prev <= 1) {
          handleTurnTimeout();
          return settings.turnTimeLimit;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (turnTimerRef.current) clearInterval(turnTimerRef.current);
    };
  }, [
    isOnlineMatch,
    gameState,
    isFiveInARowPaused,
    isFiveInARowSettingsOpen,
    activePlayerIndex,
    settings.turnTimeLimit,
  ]);

  // Handle card selection from player hand
  const handleSelectCard = (card: Card) => {
    if (!isMyTurn || isSeqCardInTransit) return;
    soundFx.playCardSelect();
    if (selectedCard?.id === card.id) {
      setSelectedCard(null);
    } else {
      setSelectedCard(card);
    }
  };

  // Discard a dead card and immediately draw a fresh one
  const handleDiscardDeadCard = (deadCard: Card) => {
    if (!isMyTurn || isSeqCardInTransit) return;

    if (isOnlineMatch && onlineRoom) {
      soundFx.playCardWhoosh();
      socketRef.current?.emit('game:discard_dead', {
        roomId: onlineRoom.roomId,
        playerId,
        cardId: deadCard.id,
      });
      setSelectedCard(null);
      return;
    }

    if (!activePlayer || activePlayer.type !== 'human') return;

    soundFx.playCardWhoosh();
    triggerVfx(`${activePlayer.name.toUpperCase()}: DEAD CARD SWAPPED!`, 'slam');

    let currentDeck = [...deck];
    let currentDiscard = [...discardPile, deadCard];
    let replacementCard: Card | null = null;

    if (currentDeck.length === 0) {
      currentDeck = [...currentDiscard];
      currentDiscard = [];
    }

    if (currentDeck.length > 0) {
      replacementCard = currentDeck.shift()!;
    }

    setDeck(currentDeck);
    setDiscardPile(currentDiscard);

    setLatestMoveRecord({
      player: activePlayer,
      card: deadCard,
      targetRow: -1,
      targetCol: -1,
      action: 'place',
      description: `${activePlayer.name} swapped dead card ${deadCard.label}`,
      timestamp: Date.now(),
    });

    setPlayers(prev =>
      prev.map((p, idx) => {
        if (idx !== activePlayerIndex) return p;
        const newHand = p.hand.filter(c => c.id !== deadCard.id);
        if (replacementCard) {
          newHand.push(replacementCard);
        }
        return { ...p, hand: newHand };
      })
    );

    setSelectedCard(null);
  };

  // Execute an offline human or AI move on board space (row, col)
  const executeMove = useCallback(
    (
      cardToPlay: Card,
      targetRow: number,
      targetCol: number,
      action: 'place' | 'remove',
      player: Player
    ) => {
      if (gameState !== 'PLAYING') return;

      const newBoard = board.map(r => r.map(c => ({ ...c })));
      const targetCell = newBoard[targetRow][targetCol];
      const removedChipColor = action === 'remove' ? targetCell.chip : null;
      const boardCardLabel = targetCell.card?.label || targetCell.code;
      const coordLabel = `Row ${targetRow + 1}, Col ${targetCol + 1}`;

      if (action === 'place') {
        targetCell.chip = player.color;
      } else if (action === 'remove') {
        targetCell.chip = null;
        targetCell.lockedInRow = false;
        targetCell.rowId = null;
      }

      // Record move for UI ticker and board reticle
      setLatestMove({
        row: targetRow,
        col: targetCol,
        playerColor: player.color,
        action,
        removedChipColor,
        boardCardLabel,
        coordLabel,
      });

      setLatestMoveRecord({
        player,
        card: cardToPlay,
        targetRow,
        targetCol,
        action,
        removedChipColor,
        boardCardLabel,
        coordLabel,
        description:
          action === 'remove'
            ? `👁️ ${player.name} REMOVED ${(removedChipColor || 'opponent').toUpperCase()} chip from [${boardCardLabel}] (${coordLabel}) with One-Eyed Jack (${cardToPlay.label})!`
            : cardToPlay.jackType === 'TWO_EYED'
              ? `${player.name} placed Wild Two-Eyed Jack (${cardToPlay.label}) on [${boardCardLabel}] (${coordLabel})`
              : `${player.name} played ${cardToPlay.label} (${coordLabel})`,
        timestamp: Date.now(),
      });

      // Draw replacement card
      let currentDeck = [...deck];
      let currentDiscard = [...discardPile, cardToPlay];
      let drawnCard: Card | null = null;

      if (currentDeck.length === 0) {
        currentDeck = [...currentDiscard];
        currentDiscard = [];
      }

      if (currentDeck.length > 0) {
        drawnCard = currentDeck.shift()!;
      }

      // Check for completed completedRows (shared across teammates with the same chip color)
      const { completedRows, updatedBoard } = detectFiveInARows(newBoard);
      const playerRows = completedRows.filter(s => s.color === player.color).length;

      const previousSeq = player.rowsCompleted;
      const gainedRow = playerRows > previousSeq;
      const effectiveTargetRows = settings.targetRows || 2;
      const hasWon = playerRows >= effectiveTargetRows;

      // Update players state (teammates in 2v2 share the team's 5-in-a-row total)
      const updatedPlayers = players.map(p => {
        const teamSeq = completedRows.filter(s => s.color === p.color).length;
        if (p.id !== player.id) {
          return { ...p, rowsCompleted: teamSeq };
        }
        const updatedHand = p.hand.filter(c => c.id !== cardToPlay.id);
        if (drawnCard) {
          updatedHand.push(drawnCard);
        }
        return {
          ...p,
          hand: updatedHand,
          rowsCompleted: teamSeq,
        };
      });

      setBoard(updatedBoard);
      setDeck(currentDeck);
      setDiscardPile(currentDiscard);
      setPlayers(updatedPlayers);
      setSelectedCard(null);
      setPlayableSpaces([]);

      // Check if current player or team has reached target completedRows
      const victor = hasWon
        ? { ...player, rowsCompleted: playerRows }
        : updatedPlayers.find(p => p.rowsCompleted >= effectiveTargetRows);

      const isTeamMatch = Boolean(settings.isTeamMode || player.teamId);

      if (victor) {
        if (aiTimeoutRef.current) {
          clearTimeout(aiTimeoutRef.current);
          aiTimeoutRef.current = null;
        }
        if (turnTimerRef.current) {
          clearInterval(turnTimerRef.current);
          turnTimerRef.current = null;
        }
        const winnerTitle = isTeamMatch
          ? victor.color === 'blue'
            ? 'BLUE TEAM (TEAM 1)'
            : 'RED TEAM (TEAM 2)'
          : victor.name.toUpperCase();
        triggerVfx(`${winnerTitle} WINS THE CLASH!`, 'victory');
        setWinner(victor);
        setGameState('GAME_OVER');
        if (
          (isTeamMatch && victor.color === 'blue') ||
          (!isTeamMatch && victor.type === 'human')
        ) {
          soundFx.playVictory();
        } else {
          soundFx.playDefeat();
        }
        return;
      }

      // Notify players for 5-in-a-row completion, One-Eyed Jack chip removal, or Two-Eyed Jack wild placement (no BAM for regular cards)
      if (gainedRow) {
        soundFx.playVictoryFanfare();
        const actorTitle = isTeamMatch
          ? `${player.color === 'blue' ? 'BLUE TEAM' : 'RED TEAM'} (${player.name.toUpperCase()})`
          : player.name.toUpperCase();
        triggerVfx(
          `${actorTitle}: 5-IN-A-ROW ${playerRows}/${effectiveTargetRows} COMPLETED!`,
          'row5'
        );
      } else if (action === 'remove') {
        soundFx.playOneEyedJackRemove();
        triggerVfx(
          `👁️ CHIP REMOVED: [${boardCardLabel}]!`,
          'clash',
          `${player.name} removed ${(removedChipColor || 'opponent').toUpperCase()} chip from [${boardCardLabel}] at ${coordLabel} with One-Eyed Jack (${cardToPlay.label})!`
        );
      } else if (cardToPlay.jackType === 'TWO_EYED') {
        soundFx.playJackAttack();
        triggerVfx(
          `${player.name.toUpperCase()}: TWO-EYED JACK PLACED!`,
          'wild',
          `Placed on [${boardCardLabel}] at ${coordLabel}!`
        );
      } else {
        soundFx.playChipPlace();
      }

      // Advance turn to next player
      const nextIndex = (activePlayerIndex + 1) % players.length;
      setActivePlayerIndex(nextIndex);
      setTurnTimeRemaining(settings.turnTimeLimit);
    },
    [
      gameState,
      board,
      deck,
      discardPile,
      players,
      activePlayerIndex,
      settings.targetRows,
      settings.turnTimeLimit,
      triggerVfx,
    ]
  );

  // Cell click handler for active human player
  const handleCellClick = (row: number, col: number) => {
    if (!isMyTurn || !selectedCard || isSeqCardInTransit) return;

    const matchingSpace = playableSpaces.find(sp => sp.row === row && sp.col === col);
    if (!matchingSpace) return;

    // Capture exact clicked hand card position before state removes it from hand
    const handOrigin = findVisibleElementCenter([`[data-hand-card="${selectedCard.id}"]`]);
    seqLocalOriginRef.current = handOrigin
      ? { cardId: selectedCard.id, x: handOrigin.x, y: handOrigin.y, ts: Date.now() }
      : null;

    if (isOnlineMatch && onlineRoom) {
      socketRef.current?.emit('game:move', {
        roomId: onlineRoom.roomId,
        playerId,
        cardId: selectedCard.id,
        targetRow: row,
        targetCol: col,
      });
      setSelectedCard(null);
      setPlayableSpaces([]);
      return;
    }

    if (activePlayer) {
      executeMove(selectedCard, row, col, matchingSpace.action, activePlayer);
    }
  };

  // Turn timeout handler
  const handleTurnTimeout = () => {
    if (!activePlayer) return;
    const nextIndex = (activePlayerIndex + 1) % players.length;
    setActivePlayerIndex(nextIndex);
    setSelectedCard(null);
    setPlayableSpaces([]);
  };

  // AI Turn orchestration with realistic comic timing
  useEffect(() => {
    if (
      isOnlineMatch ||
      gameState !== 'PLAYING' ||
      isFiveInARowPaused ||
      isFiveInARowSettingsOpen ||
      isSeqCardInTransit ||
      winner
    )
      return;
    const currentActor = players[activePlayerIndex];
    if (!currentActor || currentActor.type !== 'ai') return;

    aiTimeoutRef.current = window.setTimeout(() => {
      const decision = computeAIMove(currentActor, board, players, settings.difficulty);

      if (decision.type === 'discard_dead') {
        handleAIDiscard(currentActor, decision.card);
      } else if (
        decision.targetRow !== undefined &&
        decision.targetCol !== undefined &&
        decision.action
      ) {
        executeMove(
          decision.card,
          decision.targetRow,
          decision.targetCol,
          decision.action,
          currentActor
        );
      }
    }, 2600);

    return () => {
      if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
    };
  }, [
    isOnlineMatch,
    gameState,
    isFiveInARowPaused,
    isFiveInARowSettingsOpen,
    isSeqCardInTransit,
    winner,
    activePlayerIndex,
    board,
    players,
    settings.difficulty,
    executeMove,
  ]);

  // AI Dead card discard
  const handleAIDiscard = (aiPlayer: Player, deadCard: Card) => {
    soundFx.playCardWhoosh();
    triggerVfx(`${aiPlayer.name.toUpperCase()}: DEAD CARD SWAPPED!`, 'slam');
    let currentDeck = [...deck];
    let currentDiscard = [...discardPile, deadCard];
    let drawn: Card | null = null;

    if (currentDeck.length === 0) {
      currentDeck = [...currentDiscard];
      currentDiscard = [];
    }
    if (currentDeck.length > 0) {
      drawn = currentDeck.shift()!;
    }

    setDeck(currentDeck);
    setDiscardPile(currentDiscard);

    setLatestMoveRecord({
      player: aiPlayer,
      card: deadCard,
      targetRow: -1,
      targetCol: -1,
      action: 'place',
      description: `${aiPlayer.name} swapped dead card ${deadCard.label}`,
      timestamp: Date.now(),
    });

    setPlayers(prev =>
      prev.map(p => {
        if (p.id !== aiPlayer.id) return p;
        const newHand = p.hand.filter(c => c.id !== deadCard.id);
        if (drawn) newHand.push(drawn);
        return { ...p, hand: newHand };
      })
    );
  };

  // Rematch with current settings
  const handleRematch = () => {
    if (isOnlineMatch && onlineRoom) {
      socketRef.current?.emit('room:rematch', {
        roomId: onlineRoom.roomId,
        playerId,
      });
      return;
    }
    handleStartGame(settings);
  };

  const handleGoHome = () => {
    if (isOnlineMatch && onlineRoom) {
      socketRef.current?.emit('room:leave', {
        roomId: onlineRoom.roomId,
        playerId,
      });
      setOnlineRoom(null);
    }
    setGameState('TITLE');
    setWinner(null);
  };

  // Mobile Back Button handling for 5-in-a-Row: Hero Clash
  useMobileBackHandler(selectedGame === 'FIVE_IN_A_ROW', () => {
    if (isFiveInARowSettingsOpen) {
      setIsFiveInARowSettingsOpen(false);
      return;
    }
    if (isFiveInARowPaused) {
      setIsFiveInARowPaused(false);
      return;
    }
    if (isRulesOpen) {
      setIsRulesOpen(false);
      return;
    }
    if (gameState === 'PLAYING') {
      soundFx.playButton();
      setIsFiveInARowSettingsOpen(true);
      return;
    }
    if (gameState === 'GAME_OVER') {
      soundFx.playButton();
      handleGoHome();
      return;
    }
    if (gameState === 'ONLINE_LOBBY') {
      soundFx.playButton();
      if (onlineRoom) {
        handleLeaveOnlineRoom();
      } else {
        setGameState('TITLE');
      }
      return;
    }
    // From 5-in-a-Row Title/Lobby -> Return to Home Page (HUB)
    soundFx.playButton();
    setSelectedGame('HUB');
  });

  // Top-priority mobile Back Button handler when the Share / APK modal is open
  useMobileBackHandler(isPlayDropOpen, () => {
    setIsPlayDropOpen(false);
  });

  // Board themes
  const themeBackdrop: Record<ThemeId, string> = {
    'hero-comic': 'bg-gradient-to-b from-[#137a43] via-[#10894a] to-[#0b6133]',
    'royal-casino': 'bg-gradient-to-b from-[#137a43] via-[#10894a] to-[#0b6133]',
    'cyber-clash': 'bg-slate-950',
    'accessible-light': 'bg-slate-100 text-slate-900',
  };

  // Determine hand to display at bottom of screen
  const displayedHand = isOnlineMatch
    ? myOnlinePlayer?.hand || []
    : settings.mode === 'local'
    ? activePlayer?.hand || []
    : players.find(p => p.type === 'human')?.hand || [];

  const displayedPlayerName = isOnlineMatch
    ? myOnlinePlayer?.name || settings.playerName
    : settings.mode === 'local'
    ? activePlayer?.name || 'Player'
    : players.find(p => p.type === 'human')?.name || 'Your';

  const renderActiveScreen = () => {
    if (selectedGame === 'HUB') {
      return (
        <>
          <GameHub
            onSelectGame={game => {
              soundFx.playButton();
              void requestY8Interstitial(`launch-${game.toLowerCase()}`, 'start');
              setSelectedGame(game);
            }}
            onOpenShareModal={openShareModal}
            visualTheme={visualTheme}
            onChangeVisualTheme={handleVisualThemeChange}
            playerName={settings.playerName}
            onPlayerNameChange={updatePlayerName}
          />
          {!isPortalHost && (
            <PlayDropListingModal
              isOpen={isPlayDropOpen}
              onClose={() => setIsPlayDropOpen(false)}
              onSelectGame={game => setSelectedGame(game)}
            />
          )}
        </>
      );
    }

  if (selectedGame === 'COLOR_CLASH') {
    return (
      <>
        <ColorClashGame
          playerId={playerId}
          playerName={settings.playerName}
          onPlayerNameChange={updatePlayerName}
          socket={socketRef.current}
          isSocketConnected={isSocketConnected}
          sfxEnabled={settings.soundEnabled}
          onToggleSfx={toggleSfx}
          visualTheme={visualTheme}
          onChangeVisualTheme={handleVisualThemeChange}
          onOpenShareModal={openShareModal}
          onBackToHub={() => {
            soundFx.playButton();
            setSelectedGame('HUB');
          }}
        />
        {!isPortalHost && (
          <PlayDropListingModal
            isOpen={isPlayDropOpen}
            onClose={() => setIsPlayDropOpen(false)}
            onSelectGame={game => setSelectedGame(game)}
          />
        )}
      </>
    );
  }

  if (selectedGame === 'STAY_ALIVE') {
    return (
      <>
        <StayAliveGame
          playerId={playerId}
          playerName={settings.playerName}
          onPlayerNameChange={updatePlayerName}
          socket={socketRef.current}
          isSocketConnected={isSocketConnected}
          sfxEnabled={settings.soundEnabled}
          onToggleSfx={toggleSfx}
          visualTheme={visualTheme}
          onChangeVisualTheme={handleVisualThemeChange}
          onOpenShareModal={openShareModal}
          onBackToHub={() => {
            soundFx.playButton();
            setSelectedGame('HUB');
          }}
        />
        {!isPortalHost && (
          <PlayDropListingModal
            isOpen={isPlayDropOpen}
            onClose={() => setIsPlayDropOpen(false)}
            onSelectGame={game => setSelectedGame(game)}
          />
        )}
      </>
    );
  }

  if (selectedGame === 'DONKEY') {
    return (
      <>
        <DonkeyMasterGame
          playerId={playerId}
          playerName={settings.playerName}
          onPlayerNameChange={updatePlayerName}
          socket={socketRef.current}
          isSocketConnected={isSocketConnected}
          sfxEnabled={settings.soundEnabled}
          onToggleSfx={toggleSfx}
          visualTheme={visualTheme}
          onChangeVisualTheme={handleVisualThemeChange}
          onOpenShareModal={openShareModal}
          onBackToHub={() => {
            soundFx.playButton();
            setSelectedGame('HUB');
          }}
        />
        {!isPortalHost && (
          <PlayDropListingModal
            isOpen={isPlayDropOpen}
            onClose={() => setIsPlayDropOpen(false)}
            onSelectGame={game => setSelectedGame(game)}
          />
        )}
      </>
    );
  }

  return (
    <div
      className={`min-h-[100dvh] w-full max-w-full overflow-x-hidden flex flex-col justify-between ${
        visualTheme === 'classic'
          ? 'bg-[#1b4332] text-slate-100 font-sans'
          : `transition-colors duration-500 comic-dots ${themeBackdrop[settings.theme]}`
      }`}
    >
      {/* Top Bar Navigation & Unified Settings Modal */}
      <Header
        currentTheme={settings.theme}
        onThemeChange={setTheme}
        visualTheme={visualTheme}
        onChangeVisualTheme={handleVisualThemeChange}
        isSettingsOpen={isFiveInARowSettingsOpen}
        onToggleSettings={setIsFiveInARowSettingsOpen}
        sfxEnabled={settings.soundEnabled}
        onToggleSfx={toggleSfx}
        musicEnabled={settings.musicEnabled}
        onToggleMusic={toggleMusic}
        onOpenRules={() => setIsRulesOpen(true)}
        onOpenPlayDrop={openShareModal}
        onRestart={handleRematch}
        onGoHome={handleGoHome}
        onSaveAndExit={!isOnlineMatch ? handleSaveAndExitFiveInARow : undefined}
        onBackToHub={() => {
          soundFx.playButton();
          setSelectedGame('HUB');
        }}
        inGame={gameState === 'PLAYING'}
        isOnlineMatch={isOnlineMatch}
        activeModeName={
          settings.mode === 'online' || settings.mode === 'wifi'
            ? onlineRoom
              ? `${settings.mode === 'wifi' ? 'Wi-Fi' : 'Online'} Room #${onlineRoom.roomId}`
              : settings.mode === 'wifi'
              ? 'Local Wi-Fi Lobby'
              : 'Online Matchmaking'
            : settings.isTeamMode || settings.mode === 'team2v2'
            ? '2v2 Team Clash (4 Players · 2 Teams)'
            : settings.mode === 'solo'
            ? `Solo vs ${settings.botCount || 1} AI ${(settings.botCount || 1) === 1 ? 'Bot' : 'Bots'}`
            : `${settings.playerCount}-Player Local Pass & Play`
        }
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto flex flex-col items-center justify-start lg:justify-center px-0.5 py-0.5 sm:px-2 sm:py-1 lg:px-5 lg:py-2">
        {gameState === 'TITLE' ? (
          <TitleScreen
            onStartGame={handleStartGame}
            onOpenOnlineLobby={handleOpenOnlineLobby}
            onOpenRules={() => setIsRulesOpen(true)}
            onOpenPlayDrop={openShareModal}
            initialSettings={settings}
            visualTheme={visualTheme}
            onChangeVisualTheme={handleVisualThemeChange}
            savedGame={savedFiveInARowGame}
            onResumeSavedGame={handleResumeSavedFiveInARowGame}
            onDiscardSavedGame={handleDiscardSavedFiveInARowGame}
          />
        ) : gameState === 'ONLINE_LOBBY' ? (
          <OnlineLobby
            playerId={playerId}
            playerName={settings.playerName}
            onPlayerNameChange={updatePlayerName}
            socket={socketRef.current}
            initialLobbyTab={settings.mode === 'wifi' ? 'WIFI' : 'ONLINE'}
            isConnected={isSocketConnected}
            publicRooms={publicRooms}
            currentRoom={onlineRoom}
            errorMsg={onlineError}
            onClearError={() => setOnlineError(null)}
            onCreateRoom={handleCreateOnlineRoom}
            onJoinRoom={handleJoinOnlineRoom}
            onQuickMatch={handleQuickMatch}
            onAddBot={handleAddOnlineBot}
            onRemoveBot={handleRemoveOnlineBot}
            onStartMatch={handleStartOnlineMatch}
            onLeaveRoom={handleLeaveOnlineRoom}
            onSendChat={handleSendOnlineChat}
            onRefreshRooms={() => socketRef.current?.emit('lobby:list')}
            onBackToTitle={handleGoHome}
          />
        ) : (
          /* Adaptive Gameplay Layout:
           * - Mobile & Tablet Portrait (< lg): Full-bleed 5-in-a-Row vertical stack (Compact Top HUD -> Large 10x10 Board -> Bottom Hand)
           * - Windows Desktop Widescreen (lg+): 2-Column Arena with Large 8-Column 10x10 Board on Left & 4-Column Scoreboard + Hand Panel on Right
           */
          <div className="w-full flex-1 flex flex-col lg:grid lg:grid-cols-12 items-center justify-start lg:justify-center gap-0.5 sm:gap-1.5 lg:gap-4 xl:gap-5">
            {/* Mobile/Tablet Top HUD (Hidden on lg+ because it sits in the right desktop command panel) */}
            <div className="w-full min-w-0 lg:hidden">
              <HUD
                players={currentPlayers}
                activePlayerIndex={displayedActiveIndex}
                targetRows={currentTargetRows}
                turnTimeRemaining={effectiveTurnTimeRemaining}
                hasTimer={effectiveHasTimer}
                latestMoveRecord={currentLatestMoveRecord}
                deckCount={currentDeckCount}
                isOnline={isOnlineMatch}
                roomId={onlineRoom?.roomId}
                myPlayerId={playerId}
                chat={isOnlineMatch ? onlineRoom?.chat || [] : localFiveInARowChat}
                onSendChat={handleSendFiveInARowChat}
                onOpenSettings={() => setIsFiveInARowSettingsOpen(true)}
                onOpenPause={() => setIsFiveInARowPaused(true)}
                visualTheme={visualTheme}
              />
            </div>

            {/* Enlarged 10 x 10 5-in-a-Row Game Board (Full-Width on Mobile, Left 7 Cols on Laptop/Desktop) */}
            <div className="w-full min-w-0 lg:col-span-7 flex items-center justify-center">
              <GameBoard
                board={currentBoard}
                onCellClick={handleCellClick}
                selectedCard={selectedCard}
                playableSpaces={playableSpaces}
                latestMove={currentLatestMove}
                theme={settings.theme}
                visualTheme={visualTheme}
                hiddenLandingCoord={
                  seqInTransit && seqInTransit.action === 'place'
                    ? { row: seqInTransit.targetRow, col: seqInTransit.targetCol }
                    : null
                }
              />
            </div>

            {/* Right Desktop Command Panel (HUD + PlayerHand on Laptop/Desktop, PlayerHand at Bottom on Mobile) */}
            <div className="w-full min-w-0 lg:col-span-5 flex flex-col items-center justify-between gap-1.5 lg:gap-4 lg:bg-black/20 lg:p-3 xl:p-4 lg:rounded-3xl lg:border lg:border-white/15 lg:shadow-2xl">
              {/* Desktop Top HUD */}
              <div className="hidden lg:block w-full min-w-0">
                <HUD
                  players={currentPlayers}
                  activePlayerIndex={displayedActiveIndex}
                  targetRows={currentTargetRows}
                  turnTimeRemaining={effectiveTurnTimeRemaining}
                  hasTimer={effectiveHasTimer}
                  latestMoveRecord={currentLatestMoveRecord}
                  deckCount={currentDeckCount}
                  isOnline={isOnlineMatch}
                  roomId={onlineRoom?.roomId}
                  myPlayerId={playerId}
                  chat={isOnlineMatch ? onlineRoom?.chat || [] : localFiveInARowChat}
                  onSendChat={handleSendFiveInARowChat}
                  onOpenSettings={() => setIsFiveInARowSettingsOpen(true)}
                  onOpenPause={() => setIsFiveInARowPaused(true)}
                  visualTheme={visualTheme}
                />
              </div>

              {/* Player's Hand & Draw Deck Display */}
              <PlayerHand
                hand={displayedHand}
                selectedCard={selectedCard}
                onSelectCard={handleSelectCard}
                onDiscardDeadCard={handleDiscardDeadCard}
                board={currentBoard}
                isMyTurn={isMyTurn}
                playerName={displayedPlayerName}
                deckCount={currentDeckCount}
                turnTimeRemaining={effectiveTurnTimeRemaining}
                hasTimer={effectiveHasTimer}
                visualTheme={visualTheme}
                chat={isOnlineMatch ? onlineRoom?.chat || [] : localFiveInARowChat}
                onSendChat={handleSendFiveInARowChat}
                myPlayerId={playerId}
              />
            </div>
          </div>
        )}
      </main>

      {/* Event Popup (Only shown on Chip Removed, 5-in-a-Row Completed, or Victory) */}
      <ClashVFX vfx={vfx} isClassic={visualTheme === 'classic'} />

      {/* Modals */}
      <RulesModal isOpen={isRulesOpen} onClose={() => setIsRulesOpen(false)} />
      {!isPortalHost && (
        <PlayDropListingModal
          isOpen={isPlayDropOpen}
          onClose={() => setIsPlayDropOpen(false)}
          onSelectGame={game => setSelectedGame(game)}
        />
      )}
      <VictoryModal
        winner={winner}
        players={currentPlayers}
        onRematch={handleRematch}
        onGoHome={handleGoHome}
        targetRows={currentTargetRows}
        onOpenShare={openShareModal}
      />

      {/* Pause, Save & Exit, and Multiplayer Bot Overtake Modal */}
      <GamePauseSaveModal
        isOpen={isFiveInARowPaused}
        gameTitle="5-in-a-Row"
        isMultiplayer={isOnlineMatch}
        isClassic={visualTheme === 'classic'}
        onResume={() => setIsFiveInARowPaused(false)}
        onSaveAndExit={!isOnlineMatch ? handleSaveAndExitFiveInARow : undefined}
        onAbandonOrLeave={() => {
          setIsFiveInARowPaused(false);
          if (!isOnlineMatch) {
            clearSoloGameState('FIVE_IN_A_ROW');
            setSavedFiveInARowGame(null);
          }
          handleGoHome();
        }}
        onRestart={handleRematch}
      />

      <FlyingCardOverlay flights={seqFlights} />
      <TableEmoteOverlay activeGame="FIVE_IN_A_ROW" showEmoteButton={!isFiveInARowPaused} />
    </div>
    );
  };

  if (showFamilySplash) {
    return (
      <FamilyCardNightSplash
        durationMs={5000}
        onComplete={() => setShowFamilySplash(false)}
      />
    );
  }

  return (
    <>
      {renderActiveScreen()}
      <LevelUpOverlay visualTheme={visualTheme} />
    </>
  );
}
