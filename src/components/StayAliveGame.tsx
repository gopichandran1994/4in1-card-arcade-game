import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Socket } from 'socket.io-client';
import {
  Flame,
  Bot,
  Users,
  Sparkles,
  Volume2,
  VolumeX,
  HelpCircle,
  ArrowLeft,
  Plus,
  Trash2,
  Play,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Trophy,
  Copy,
  Check,
  Swords,
  X,
  Palette,
  Share2,
  Settings,
  Home,
  Eye,
  Zap,
  Wifi,
  Pause,
  Save,
  MessageSquare,
  MessageSquareOff,
} from 'lucide-react';
import { StayAliveCard3D } from './StayAliveCard3D';
import { BeginnersGuidePreviewModal } from './BeginnersGuidePreviewModal';
import { InGameChatBox, InGameChatMessageItem } from './InGameChatBox';
import { LocalWifiLobbyPanel, LocalWifiWaitingBanner } from './LocalWifiLobbyPanel';
import {
  MultiplayerTurnTimerBadge,
  TurnTimerOption,
  TurnTimerSelector,
} from './TurnTimerControl';
import { BotCountStepper } from './BotCountStepper';
import { GamePauseSaveModal, ResumeSavedGameBanner } from './GamePauseSaveModal';
import { useMobileBackHandler } from '../utils/mobileBackNavigation';
import {
  SavedGameEnvelope,
  clearSoloGameState,
  loadSoloGameState,
  saveSoloGameState,
} from '../utils/savedGamesManager';
import { recordCareerMatchResult } from '../utils/careerStatsManager';
import { getGameLogo } from '../utils/gameLogos';
import {
  getInviteQueryParam,
  isWebGamePortalHost,
  isLocalWifiModeAvailable,
} from '../utils/portalEnvironment';
import { TableEmoteOverlay } from './TableEmoteOverlay';
import { buildBotChatReply } from '../utils/botChatReplies';
import { usePlatformChatLocked, useInGameChatEnabled } from '../utils/chatPreferences';
import {
  CARD_FLIGHT_DURATION_MS,
  CardFlightItem,
  DefaultCardBack,
  FlyingCardOverlay,
  findVisibleElementCenter,
  measureCardFlightCoords,
} from './FlyingCardOverlay';
import {
  StayAliveBotDifficulty,
  StayAliveCard,
  StayAliveLastPlayInfo,
  StayAlivePlayer,
  StayAliveRoomState,
  StayAliveVariant,
  StayAliveVfxEvent,
} from '../types/stayAlive';
import {
  BOT_HERO_NAMES,
  PLAYER_COLORS,
  chooseBotAction,
  getHandNumberSum,
  hasAnySafePlay,
  isCardSafeToPlay,
} from '../utils/stayAliveEngine';
import {
  StayAliveFullState,
  applyPlayCard,
  applyPlayerBust,
  startStayAliveMatch,
} from '../utils/stayAliveStateMachine';
import { soundFx } from '../utils/audio';

export type VisualStyleTheme = 'classic' | 'comic';

interface StayAliveGameProps {
  playerId: string;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  socket: Socket | null;
  isSocketConnected: boolean;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  visualTheme: VisualStyleTheme;
  onChangeVisualTheme: (theme: VisualStyleTheme) => void;
  onBackToHub: () => void;
  onOpenShareModal?: () => void;
}

const ALIVE_LETTERS = ['A', 'L', 'I', 'V', 'E'];

interface SeatedOpponentInfo {
  player: StayAlivePlayer;
  seatNumber: number;
  playerIndex: number;
  relativeClockwiseOffset: number;
}

/**
 * Distributes opponents around the circular table relative to the Human Player at Bottom Center (6 o'clock).
 * Moving clockwise:
 * - Left curve (approx 8–10 o'clock): first player(s) clockwise after the user
 * - Top arch (12 o'clock): player(s) across the table (in 2vs2 Team Mode, this is always the User's Teammate!)
 * - Right curve (approx 2–4 o'clock): player(s) before returning to the user
 */
function partitionCircularSeats(opponents: SeatedOpponentInfo[]): {
  leftSeats: SeatedOpponentInfo[];
  topSeats: SeatedOpponentInfo[];
  rightSeats: SeatedOpponentInfo[];
} {
  const count = opponents.length;
  if (count === 0) {
    return { leftSeats: [], topSeats: [], rightSeats: [] };
  }
  if (count === 1) {
    // 2-player game: 1 opponent directly across at 12 o'clock
    return { leftSeats: [], topSeats: [opponents[0]], rightSeats: [] };
  }
  if (count === 2) {
    // 3-player game: Top-Left (10 o'clock) & Top-Right (2 o'clock)
    return { leftSeats: [opponents[0]], topSeats: [], rightSeats: [opponents[1]] };
  }
  if (count === 3) {
    // 4-player game (including 2vs2 Team Mode!):
    // Clockwise from Bottom (User): Left (9 o'clock) -> Top (12 o'clock Teammate) -> Right (3 o'clock)
    return {
      leftSeats: [opponents[0]],
      topSeats: [opponents[1]],
      rightSeats: [opponents[2]],
    };
  }
  if (count === 4) {
    // 5-player game: Left (8:30), Top-Left (11:00), Top-Right (1:00), Right (3:30)
    return {
      leftSeats: [opponents[0]],
      topSeats: [opponents[1], opponents[2]],
      rightSeats: [opponents[3]],
    };
  }
  // 6-player game (5 opponents):
  // Left-Bottom (8:00), Left-Top (10:00) on Left; Top-Center (12:00) on Top; Right-Top (2:00), Right-Bottom (4:00) on Right
  // Note: for leftSeats in flex-col, top-to-bottom visually means [opponents[1] (10 o'clock), opponents[0] (8 o'clock)]
  return {
    leftSeats: [opponents[1], opponents[0]],
    topSeats: [opponents[2]],
    rightSeats: [opponents[3], opponents[4]],
  };
}

export const StayAliveGame: React.FC<StayAliveGameProps> = ({
  playerId,
  playerName,
  onPlayerNameChange,
  socket,
  isSocketConnected,
  sfxEnabled,
  onToggleSfx,
  visualTheme,
  onChangeVisualTheme,
  onBackToHub,
  onOpenShareModal,
}) => {
  const isClassic = visualTheme === 'classic';
  const isStaticPortal = isWebGamePortalHost();

  // Navigation & Setup State
  const [tabMode, setTabMode] = useState<'SOLO' | 'WIFI' | 'MULTI'>('SOLO');
  const [botCount, setBotCount] = useState<number>(3); // 1 to 5 bots in FFA, locked to 3 bots (4 players) in 2vs2 Team Mode
  const [botDifficulty, setBotDifficulty] = useState<StayAliveBotDifficulty>('medium');
  const [variant, setVariant] = useState<StayAliveVariant>('standard');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showBeginnersGuide, setShowBeginnersGuide] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [chatEnabled, setChatEnabled] = useInGameChatEnabled();
  const isPlatformChatLocked = usePlatformChatLocked();
  const [isPaused, setIsPaused] = useState(false);
  const [savedStayAliveGame, setSavedStayAliveGame] = useState<
    SavedGameEnvelope<StayAliveFullState> | null
  >(() => loadSoloGameState<StayAliveFullState>('STAY_ALIVE'));

  // Solo / Local Game State
  const [soloState, setSoloState] = useState<StayAliveFullState | null>(null);
  const [soloChat, setSoloChat] = useState<InGameChatMessageItem[]>([]);

  // Online / Hybrid Lobby State
  const [onlineState, setOnlineState] = useState<StayAliveRoomState | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  // Screen shake, VFX banner, and Card Play Showcase (950ms visual highlight before turn passes)
  const [screenShake, setScreenShake] = useState(false);
  const [activeVfx, setActiveVfx] = useState<StayAliveVfxEvent | null>(null);
  const [showcasePlay, setShowcasePlay] = useState<StayAliveLastPlayInfo | null>(null);
  const [reversePulse, setReversePulse] = useState(false);
  const [lobbyTurnTimer, setLobbyTurnTimer] = useState<TurnTimerOption>(30);

  const lastVfxIdRef = useRef<string | null>(null);
  const lastRunningTotalRef = useRef<number>(0);
  const lastPlayTimestampRef = useRef<number>(0);
  const lastDirectionRef = useRef<1 | -1>(1);

  // Active game state (either soloState or onlineState)
  const isOnlineActive = onlineState !== null;
  const activeGame: StayAliveRoomState | null = isOnlineActive ? onlineState : soloState;

  // Listen to Socket.IO events for Stay Alive Multiplayer + Hybrid rooms
  useEffect(() => {
    if (!socket) return;

    const handleState = (roomState: StayAliveRoomState) => {
      setOnlineState(roomState);
      setOnlineError(null);
    };

    const handleError = (payload: { message: string }) => {
      setOnlineError(payload.message);
    };

    socket.on('fa:state', handleState);
    socket.on('fa:error', handleError);

    try {
      const faRoomParam = getInviteQueryParam('sa_room');
      if (faRoomParam) {
        const cleanCode = faRoomParam.trim().toUpperCase();
        setTabMode('WIFI');
        socket.emit('fa:join_room', {
          roomId: cleanCode,
          playerId,
          playerName: playerName || 'Hero Player',
        });
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch {
      // ignore
    }

    return () => {
      socket.off('fa:state', handleState);
      socket.off('fa:error', handleError);
    };
  }, [socket, playerId, playerName]);

  // Dedicated auto-close timer for activeVfx (2.6s so wildcard & bust popups are easy to read)
  useEffect(() => {
    if (!activeVfx) return;
    const timer = window.setTimeout(() => {
      setActiveVfx(null);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [activeVfx]);

  // Ensure window is scrolled to top whenever an active match starts so mobile users see the full board immediately
  useEffect(() => {
    if (activeGame?.status === 'PLAYING') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeGame?.status, activeGame?.roundNumber]);

  // Detect new card played -> trigger 2200ms Visual Highlight Showcase & Direction Reverse animation
  useEffect(() => {
    if (!activeGame) {
      setShowcasePlay(null);
      return;
    }

    // Detect turn direction flip (Reverse card played)
    if (activeGame.direction !== lastDirectionRef.current) {
      lastDirectionRef.current = activeGame.direction;
      setReversePulse(true);
      const revTimer = window.setTimeout(() => setReversePulse(false), 2200);
      return () => window.clearTimeout(revTimer);
    }
  }, [activeGame?.direction]);

  const [faFlights, setFaFlights] = useState<CardFlightItem[]>([]);
  const [faInTransit, setFaInTransit] = useState<{
    flightId: string;
    timestamp: number;
    playerIndex: number;
    previousDiscard: StayAliveCard | null;
  } | null>(null);
  const faPrevDiscardRef = useRef<StayAliveCard | null>(null);
  const faLocalOriginRef = useRef<{
    cardId: string;
    x: number;
    y: number;
    ts: number;
  } | null>(null);
  const faTransitTimerRef = useRef<number | null>(null);
  const faLandSfxTimerRef = useRef<number | null>(null);
  const botChatReplyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (faTransitTimerRef.current) clearTimeout(faTransitTimerRef.current);
      if (faLandSfxTimerRef.current) clearTimeout(faLandSfxTimerRef.current);
      if (botChatReplyTimerRef.current) window.clearTimeout(botChatReplyTimerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    if (!activeGame || activeGame.status === 'WAITING') {
      if (faTransitTimerRef.current) clearTimeout(faTransitTimerRef.current);
      if (faLandSfxTimerRef.current) clearTimeout(faLandSfxTimerRef.current);
      faPrevDiscardRef.current = null;
      faLocalOriginRef.current = null;
      setFaInTransit(null);
      setFaFlights([]);
      return;
    }
    if (!activeGame.lastPlayedBy) {
      faPrevDiscardRef.current = activeGame.topDiscard || null;
      return;
    }
    const playInfo = activeGame.lastPlayedBy;
    if (playInfo.timestamp !== lastPlayTimestampRef.current) {
      lastPlayTimestampRef.current = playInfo.timestamp;
      const previousDiscard = faPrevDiscardRef.current;
      faPrevDiscardRef.current = activeGame.topDiscard || playInfo.card || null;
      setShowcasePlay(playInfo);

      if (playInfo.reversedDirection) {
        setReversePulse(true);
        window.setTimeout(() => setReversePulse(false), 2200);
      }

      if (faTransitTimerRef.current) clearTimeout(faTransitTimerRef.current);
      if (faLandSfxTimerRef.current) clearTimeout(faLandSfxTimerRef.current);

      // Launch smooth 360ms card flight from the player's hand/avatar to the center discard pile
      if (playInfo.card && Date.now() - playInfo.timestamp < 5000) {
        const isMe = playInfo.playerId === playerId;
        const savedOrigin =
          isMe &&
          faLocalOriginRef.current &&
          faLocalOriginRef.current.cardId === playInfo.card.id &&
          Date.now() - faLocalOriginRef.current.ts < 8000
            ? { x: faLocalOriginRef.current.x, y: faLocalOriginRef.current.y }
            : null;
        faLocalOriginRef.current = null;

        const coords = measureCardFlightCoords(
          [`[data-card-seat="${playInfo.playerId}"]`],
          ['[data-card-target="fa-discard"]'],
          isMe ? 'bottom' : 'top',
          savedOrigin
        );
        const flightId = `fa-fly-${playInfo.timestamp}-${Math.random().toString(36).slice(2, 6)}`;
        const playedCard = playInfo.card;
        const classicSnap = visualTheme === 'classic';

        setFaInTransit({
          flightId,
          timestamp: playInfo.timestamp,
          playerIndex: playInfo.playerIndex,
          previousDiscard,
        });

        setFaFlights([
          {
            id: flightId,
            ...coords,
            startFaceDown: !isMe,
            durationMs: CARD_FLIGHT_DURATION_MS,
            cardNode: (
              <StayAliveCard3D card={playedCard} isClassic={classicSnap} size="discard" />
            ),
            cardBackNode: <DefaultCardBack accent="emerald" />,
          },
        ]);

        soundFx.playCardFlight(!isMe);
        faLandSfxTimerRef.current = window.setTimeout(() => {
          soundFx.playCardLand();
        }, CARD_FLIGHT_DURATION_MS - 25);

        // Reveal the landed card and trigger the next player's turn indicator right after landing
        faTransitTimerRef.current = window.setTimeout(() => {
          setFaFlights(prev => prev.filter(item => item.id !== flightId));
          setFaInTransit(current => (current?.flightId === flightId ? null : current));
          setShowcasePlay(current =>
            current?.timestamp === playInfo.timestamp ? null : current
          );
        }, CARD_FLIGHT_DURATION_MS);
      } else {
        faTransitTimerRef.current = window.setTimeout(() => {
          setShowcasePlay(current =>
            current?.timestamp === playInfo.timestamp ? null : current
          );
        }, CARD_FLIGHT_DURATION_MS);
      }
    }
  }, [activeGame?.lastPlayedBy, activeGame?.status, activeGame?.topDiscard, playerId, visualTheme]);

  // Trigger sound effects & VFX state when game state updates
  useEffect(() => {
    if (!activeGame) {
      setActiveVfx(null);
      return;
    }

    // Check if Running Total hit 19, 20, or 21 -> play dramatic tick-tick warning
    if (
      activeGame.status === 'PLAYING' &&
      activeGame.runningTotal >= 19 &&
      activeGame.runningTotal <= 21 &&
      activeGame.runningTotal !== lastRunningTotalRef.current
    ) {
      soundFx.playTickWarning(activeGame.runningTotal);
    }
    lastRunningTotalRef.current = activeGame.runningTotal;

    if (!activeGame.lastVfx) {
      setActiveVfx(null);
      return;
    }

    // Check for new VFX event
    if (activeGame.lastVfx.id !== lastVfxIdRef.current) {
      const vfx = activeGame.lastVfx;
      lastVfxIdRef.current = vfx.id;

      if (vfx.type === 'kaboom' || vfx.type === 'wham' || vfx.type === 'oof') {
        soundFx.playKaboom();
        if (!isClassic) {
          setScreenShake(true);
          window.setTimeout(() => setScreenShake(false), 500);
        }
      } else if (vfx.type === 'round') {
        soundFx.playCardDeal();
      } else if (vfx.type === 'victory') {
        soundFx.playVictory();
      } else {
        soundFx.playChipPlace();
      }

      if (vfx.type !== 'victory') {
        setActiveVfx(vfx);
      } else {
        setActiveVfx(null);
      }
    }
  }, [activeGame, isClassic]);

  // Auto-save Solo Stay Alive game state on every move so players can resume anytime on Web or Android APK
  useEffect(() => {
    if (!soloState) return;
    if (soloState.status === 'PLAYING' && soloState.players.length > 0) {
      const me = soloState.players.find(p => p.id === playerId) || soloState.players[0];
      const summary = `Round ${soloState.roundNumber} • Running Total ${soloState.runningTotal}/21 • You have ${me?.lives ?? 5} ALIVE lives & ${me?.hand.length ?? 0} cards`;
      saveSoloGameState('STAY_ALIVE', soloState, summary);
      setSavedStayAliveGame(loadSoloGameState<StayAliveFullState>('STAY_ALIVE'));
    } else if (soloState.status === 'GAME_OVER') {
      clearSoloGameState('STAY_ALIVE');
      setSavedStayAliveGame(null);
    }
  }, [soloState, playerId]);

  const handleResumeSavedStayAlive = () => {
    const loaded = loadSoloGameState<StayAliveFullState>('STAY_ALIVE');
    if (!loaded || !loaded.state) return;
    soundFx.playCardDeal();
    setOnlineState(null);
    setShowcasePlay(null);
    setIsPaused(false);
    setSoloState(loaded.state);
  };

  const handleDiscardSavedStayAlive = () => {
    soundFx.playButton();
    clearSoloGameState('STAY_ALIVE');
    setSavedStayAliveGame(null);
  };

  const handleSaveAndExitStayAlive = () => {
    if (soloState && soloState.status === 'PLAYING') {
      const me = soloState.players.find(p => p.id === playerId) || soloState.players[0];
      const summary = `Round ${soloState.roundNumber} • Running Total ${soloState.runningTotal}/21 • You have ${me?.lives ?? 5} ALIVE lives & ${me?.hand.length ?? 0} cards`;
      saveSoloGameState('STAY_ALIVE', soloState, summary);
      setSavedStayAliveGame(loadSoloGameState<StayAliveFullState>('STAY_ALIVE'));
    }
    setIsPaused(false);
    setActiveVfx(null);
    setShowcasePlay(null);
    setSoloState(null);
  };

  // Solo Mode AI Bot Turn Loop:
  // Waits until any active 2200ms Card Placement Showcase finishes, then gives the active Bot a
  // purposeful 2000ms thinking delay (total ~4.2s per turn) so users can easily see every card played!
  useEffect(() => {
    if (!soloState || soloState.status !== 'PLAYING') return;
    if (isPaused || showSettingsModal) return;
    if (showcasePlay || faInTransit) return; // Wait for the card flight to land before next bot acts

    const activePlayer = soloState.players[soloState.activePlayerIndex];
    if (!activePlayer || !activePlayer.isBot || activePlayer.eliminated) return;

    const timer = window.setTimeout(() => {
      setSoloState(prev => {
        if (!prev || prev.status !== 'PLAYING') return prev;
        const currentBot = prev.players[prev.activePlayerIndex];
        if (!currentBot || !currentBot.isBot || currentBot.eliminated) return prev;

        const decision = chooseBotAction(currentBot, prev.runningTotal, {
          difficulty: currentBot.botDifficulty || prev.botDifficulty || botDifficulty,
          players: prev.players,
          activePlayerIndex: prev.activePlayerIndex,
          direction: prev.direction,
          variant: prev.variant,
          discardPile: prev.discardPile,
          teamLives: prev.teamLives,
        });
        if (decision.action === 'play') {
          return applyPlayCard(prev, currentBot.id, decision.card.id);
        } else {
          return applyPlayerBust(prev, currentBot.id);
        }
      });
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [soloState, isPaused, showSettingsModal, showcasePlay, faInTransit, botDifficulty]);

  // Change Bot Difficulty in Lobby or Mid-Game
  const handleChangeDifficulty = (newDiff: StayAliveBotDifficulty) => {
    soundFx.playButton();
    setBotDifficulty(newDiff);

    if (isOnlineActive && onlineState) {
      socket?.emit('fa:set_difficulty', {
        roomId: onlineState.roomId,
        playerId,
        botDifficulty: newDiff,
      });
    } else if (soloState) {
      setSoloState(prev => {
        if (!prev) return null;
        return {
          ...prev,
          botDifficulty: newDiff,
          players: prev.players.map(p =>
            p.isBot ? { ...p, botDifficulty: newDiff } : p
          ),
        };
      });
    }
  };

  // Start Solo Match vs AI Bots (or 2vs2 Team Mode)
  const handleStartSoloMatch = () => {
    soundFx.playCardDeal();
    const effectiveBotCount = variant === 'team' ? 3 : botCount;

    const humanPlayer: StayAlivePlayer = {
      id: playerId,
      name: (playerName || 'Hero Player').slice(0, 18),
      isBot: false,
      botDifficulty,
      lives: 5,
      hand: [],
      avatarColor: PLAYER_COLORS[0],
      team: 'ALPHA',
      eliminated: false,
    };

    // Seat order clockwise around the table:
    // Seat 0 (Bottom): Human Player (Team 1 Player A - ALPHA)
    // Seat 1 (Left):   Bot 1 (Team 2 Player A - OMEGA)
    // Seat 2 (Top):    Bot 2 (Team 1 Player B / AI Teammate - ALPHA)
    // Seat 3 (Right):  Bot 3 (Team 2 Player B - OMEGA)
    const bots: StayAlivePlayer[] = Array.from({ length: effectiveBotCount }).map((_, idx) => {
      const seatIndex = idx + 1;
      const team: 'ALPHA' | 'OMEGA' = seatIndex % 2 === 0 ? 'ALPHA' : 'OMEGA';
      return {
        id: `solo_bot_${idx + 1}`,
        name: BOT_HERO_NAMES[idx % BOT_HERO_NAMES.length],
        isBot: true,
        botDifficulty,
        lives: 5,
        hand: [],
        avatarColor: PLAYER_COLORS[seatIndex % PLAYER_COLORS.length],
        team,
        eliminated: false,
      };
    });

    const initial = startStayAliveMatch(
      'SOLO',
      playerId,
      [humanPlayer, ...bots],
      variant,
      botDifficulty
    );
    lastPlayTimestampRef.current = 0;
    lastDirectionRef.current = 1;
    setShowcasePlay(null);
    setSoloChat([]);
    setIsPaused(false);
    clearSoloGameState('STAY_ALIVE');
    setSavedStayAliveGame(null);
    setSoloState(initial);
  };

  const handleSendStayAliveChat = (text: string) => {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    if (isOnlineActive && onlineState && socket) {
      socket.emit('fa:chat', {
        roomId: onlineState.roomId,
        playerId,
        text: clean,
      });
      return;
    }
    setSoloChat(prev => [
      ...prev.slice(-29),
      {
        id: `fa_msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        senderId: playerId,
        senderName: playerName || 'Hero Player',
        text: clean,
        timestamp: Date.now(),
      },
    ]);

    const seatedBots = (soloState?.players || []).filter(p => p.isBot && !p.eliminated);
    const fallbackBots = seatedBots.length > 0 ? seatedBots : (soloState?.players || []).filter(p => p.isBot);
    if (fallbackBots.length > 0) {
      if (botChatReplyTimerRef.current) {
        window.clearTimeout(botChatReplyTimerRef.current);
      }
      const reply = buildBotChatReply(
        'STAY_ALIVE',
        clean,
        fallbackBots.map(b => b.name)
      );
      const botPlayer = fallbackBots.find(b => b.name === reply.senderName) || fallbackBots[0];
      const delayMs = 1100 + Math.floor(Math.random() * 400);
      botChatReplyTimerRef.current = window.setTimeout(() => {
        botChatReplyTimerRef.current = null;
        setSoloChat(prev => [
          ...prev.slice(-29),
          {
            id: `fa_bot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            senderId: botPlayer.id,
            senderName: botPlayer.name,
            text: reply.text,
            timestamp: Date.now(),
          },
        ]);
        soundFx.playButton();
      }, delayMs);
    }
  };

  // Host Multiplayer Room (generates 4-char code e.g. "POW9")
  const handleHostRoom = () => {
    soundFx.playButton();
    socket?.emit('fa:create_room', {
      playerId,
      playerName: playerName || 'Hero Player',
      variant,
      botDifficulty,
      turnTimeLimit: lobbyTurnTimer,
    });
  };

  // Join Multiplayer Room by 4-char code
  const handleJoinRoomByCode = (codeStr: string) => {
    const clean = codeStr.trim().toUpperCase();
    if (!clean) return;
    soundFx.playButton();
    socket?.emit('fa:join_room', {
      roomId: clean,
      playerId,
      playerName: playerName || 'Hero Player',
    });
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    handleJoinRoomByCode(joinCodeInput);
  };

  // Play a card in Solo or Online mode
  const handlePlayCard = (card: StayAliveCard) => {
    if (!activeGame || activeGame.status !== 'PLAYING') return;
    if (showcasePlay || faInTransit) return; // Lock interactions while a card is in transit

    const currentTurnPlayer = activeGame.players[activeGame.activePlayerIndex];
    if (!currentTurnPlayer || currentTurnPlayer.id !== playerId) return;

    const handOrigin = findVisibleElementCenter([`[data-hand-card="${card.id}"]`]);
    faLocalOriginRef.current = handOrigin
      ? { cardId: card.id, x: handOrigin.x, y: handOrigin.y, ts: Date.now() }
      : null;

    if (isOnlineActive && onlineState) {
      socket?.emit('fa:play_card', {
        roomId: onlineState.roomId,
        playerId,
        cardId: card.id,
      });
    } else if (soloState) {
      setSoloState(prev => (prev ? applyPlayCard(prev, playerId, card.id) : null));
    }
  };

  // Voluntary/Forced Bust when holding only >21 number cards
  const handleBust = () => {
    if (!activeGame || activeGame.status !== 'PLAYING') return;
    if (showcasePlay || faInTransit) return;

    const currentTurnPlayer = activeGame.players[activeGame.activePlayerIndex];
    if (!currentTurnPlayer || currentTurnPlayer.id !== playerId) return;

    if (isOnlineActive && onlineState) {
      socket?.emit('fa:bust', {
        roomId: onlineState.roomId,
        playerId,
      });
    } else if (soloState) {
      setSoloState(prev => (prev ? applyPlayerBust(prev, playerId) : null));
    }
  };

  // Rematch
  const handleRematch = () => {
    soundFx.playCardDeal();
    setShowcasePlay(null);
    lastPlayTimestampRef.current = 0;
    lastDirectionRef.current = 1;
    if (isOnlineActive && onlineState) {
      socket?.emit('fa:rematch', {
        roomId: onlineState.roomId,
        playerId,
      });
    } else if (soloState) {
      const reset = startStayAliveMatch(
        'SOLO',
        playerId,
        soloState.players,
        soloState.variant,
        soloState.botDifficulty || botDifficulty
      );
      setSoloState(reset);
    }
  };

  // Exit active game back to Stay Alive Lobby
  const handleExitMatch = () => {
    soundFx.playButton();
    setActiveVfx(null);
    setShowcasePlay(null);
    if (isOnlineActive && onlineState) {
      socket?.emit('fa:leave_room', {
        roomId: onlineState.roomId,
        playerId,
      });
      setOnlineState(null);
    } else {
      setSoloState(null);
    }
  };

  // Mobile Back Button handling for Stay Alive
  useMobileBackHandler(true, () => {
    if (showSettingsModal) {
      setShowSettingsModal(false);
      return;
    }
    if (isPaused) {
      setIsPaused(false);
      return;
    }
    if (showRulesModal) {
      setShowRulesModal(false);
      return;
    }
    if (showBeginnersGuide) {
      setShowBeginnersGuide(false);
      return;
    }
    if (activeGame && activeGame.status === 'PLAYING') {
      soundFx.playButton();
      setShowSettingsModal(true);
      return;
    }
    if (activeGame) {
      handleExitMatch();
      return;
    }
    // From Stay Alive Lobby -> Return to Home Page (HUB)
    soundFx.playButton();
    onBackToHub();
  });

  const copyRoomCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  // Determine current human player & turn status
  const myPlayerIndex = activeGame
    ? Math.max(
        0,
        activeGame.players.findIndex(p => p.id === playerId)
      )
    : 0;
  const myPlayer = activeGame?.players[myPlayerIndex];

  // Hold visual turn spotlight on the acting player until the card lands on the table
  const displayedActiveIndex =
    faInTransit && activeGame
      ? faInTransit.playerIndex
      : showcasePlay && activeGame
      ? showcasePlay.playerIndex
      : activeGame?.activePlayerIndex ?? 0;

  const activeTurnPlayer = activeGame?.players[displayedActiveIndex];
  const realTurnPlayer = activeGame?.players[activeGame.activePlayerIndex];

  const isMyTurn =
    activeGame?.status === 'PLAYING' &&
    !showcasePlay &&
    !faInTransit &&
    realTurnPlayer?.id === playerId &&
    !myPlayer?.eliminated;

  // Record Stay Alive Career Stats when a match reaches GAME_OVER
  useEffect(() => {
    if (!activeGame || activeGame.status !== 'GAME_OVER' || !activeGame.winner) return;
    const isTeamMode = activeGame.variant === 'team';
    const myTeam = myPlayer?.team || 'ALPHA';
    const won = isTeamMode
      ? activeGame.winner.team === myTeam || activeGame.winner.id === playerId
      : activeGame.winner.id === playerId;
    const mode = isTeamMode
      ? 'TEAM_2V2'
      : isOnlineActive
      ? tabMode === 'WIFI'
        ? 'WIFI_LOCAL'
        : 'ONLINE'
      : 'SOLO';
    const matchKey = `stay_alive_${activeGame.roomId}_r${activeGame.roundNumber}_${activeGame.winner.id}_${activeGame.lastVfx?.id || ''}`;
    const detail = won
      ? isTeamMode
        ? `Won 2vs2 Team Clash (Round ${activeGame.roundNumber})`
        : `Survived to win ${activeGame.players.length}-player Stay Alive (${myPlayer?.lives ?? 1} lives left)`
      : isTeamMode
      ? `Rival Team won 2vs2 Team Clash (Round ${activeGame.roundNumber})`
      : `${activeGame.winner.name || 'Opponent'} won ${activeGame.players.length}-player Stay Alive`;
    recordCareerMatchResult({
      matchKey,
      game: 'STAY_ALIVE',
      mode,
      won,
      detail,
    });
  }, [
    activeGame?.status,
    activeGame?.roomId,
    activeGame?.roundNumber,
    activeGame?.winner,
    activeGame?.lastVfx?.id,
    activeGame?.variant,
    activeGame?.players.length,
    myPlayer?.team,
    myPlayer?.lives,
    isOnlineActive,
    tabMode,
    playerId,
  ]);

  const iHaveSafeMove = myPlayer
    ? hasAnySafePlay(myPlayer.hand, activeGame?.runningTotal || 0)
    : true;

  const currentDifficulty: StayAliveBotDifficulty =
    activeGame?.botDifficulty || botDifficulty;

  // Build Circular Seating Order starting from Human Player at Bottom Center (Seat #1) moving Clockwise
  const orderedOpponents: SeatedOpponentInfo[] = [];
  if (activeGame && activeGame.players.length > 1) {
    const total = activeGame.players.length;
    for (let offset = 1; offset < total; offset++) {
      const pIdx = (myPlayerIndex + offset) % total;
      orderedOpponents.push({
        player: activeGame.players[pIdx],
        seatNumber: pIdx + 1,
        playerIndex: pIdx,
        relativeClockwiseOffset: offset,
      });
    }
  }
  const { leftSeats, topSeats, rightSeats } = partitionCircularSeats(orderedOpponents);

  // Helper to render an Opponent or Teammate Seat around the Circular Table (2D Classic or 3D Comic)
  const renderCircularSeat = (
    seatInfo: SeatedOpponentInfo,
    position: 'left' | 'top' | 'right'
  ) => {
    if (!activeGame) return null;
    const { player: p, seatNumber, playerIndex } = seatInfo;
    const isTeamMode = activeGame.variant === 'team';
    const myTeam = myPlayer?.team || 'ALPHA';
    const isTeammate = isTeamMode && p.team === myTeam;
    const teamNumber = (p.team || 'ALPHA') === 'ALPHA' ? 1 : 2;

    const isJustPlayed = showcasePlay?.playerId === p.id;
    const isCurrentTurn =
      activeGame.status === 'PLAYING' &&
      !showcasePlay &&
      activeGame.activePlayerIndex === playerIndex &&
      !p.eliminated;
    const isHighlighted = isJustPlayed || isCurrentTurn;

    const bombStatus = activeGame.bombReport?.find(b => b.playerId === p.id);

    return (
      <div
        key={p.id}
        data-card-seat={p.id}
        style={
          !isClassic
            ? {
                transform: 'perspective(650px) rotateX(5deg)',
                boxShadow: isHighlighted
                  ? '0 4px 0 #020617, 0 0 22px rgba(250,204,21,0.9), 0 8px 16px rgba(0,0,0,0.85)'
                  : '0 4px 0 #020617, 0 6px 12px rgba(0,0,0,0.75)',
              }
            : undefined
        }
        className={`relative flex flex-col items-center px-2 py-1 sm:p-2 rounded-xl sm:rounded-2xl transition-all duration-300 min-w-[104px] sm:min-w-[144px] max-w-[162px] ${
          isClassic
            ? p.eliminated
              ? 'bg-slate-900/50 border border-slate-800 text-slate-500 opacity-55'
              : isJustPlayed
              ? 'bg-amber-950/95 border-2 border-amber-400 text-white shadow-xl ring-3 ring-amber-400/50 scale-105 z-30'
              : isCurrentTurn
              ? 'bg-emerald-950/95 border-2 border-emerald-400 text-white shadow-xl ring-3 ring-emerald-400/40 scale-105 z-20'
              : isTeamMode
              ? isTeammate
                ? 'bg-sky-950/90 border-2 border-sky-400/60 text-slate-100 shadow-md'
                : 'bg-rose-950/85 border-2 border-rose-500/50 text-slate-100 shadow-md'
              : 'bg-slate-900/95 border border-slate-700 text-slate-100 shadow-md'
            : p.eliminated
            ? 'bg-slate-800 text-slate-400 border-2 sm:border-3 border-slate-950 opacity-60'
            : isJustPlayed
            ? 'bg-gradient-to-b from-yellow-300 via-amber-300 to-orange-400 text-slate-950 border-2 sm:border-3 border-slate-950 ring-3 ring-white scale-105 z-30'
            : isCurrentTurn
            ? 'bg-gradient-to-b from-lime-300 via-emerald-300 to-green-400 text-slate-950 border-2 sm:border-3 border-slate-950 ring-3 ring-amber-300 scale-105 z-20'
            : isTeamMode
            ? isTeammate
              ? 'bg-gradient-to-b from-cyan-100 to-sky-200 text-slate-950 border-2 sm:border-3 border-slate-950'
              : 'bg-gradient-to-b from-orange-100 to-rose-200 text-slate-950 border-2 sm:border-3 border-slate-950'
            : 'bg-white text-slate-950 border-2 sm:border-3 border-slate-950'
        }`}
      >
        {/* Seat Header: Avatar Circle + Name + Team / Seat Tag (No floating -top-3 badges overlapping names!) */}
        <div className="w-full flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <div
              className={`relative w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-black text-xs sm:text-sm shrink-0 border ${
                isHighlighted
                  ? 'bg-amber-400 text-slate-950 border-white ring-2 ring-amber-300 animate-pulse'
                  : isTeamMode
                  ? teamNumber === 1
                    ? 'bg-sky-500 text-slate-950 border-sky-200'
                    : 'bg-rose-500 text-white border-rose-200'
                  : 'bg-slate-950 text-amber-400 border-slate-600'
              }`}
            >
              <span>{p.isBot ? '🤖' : '🦸'}</span>
              <span className="absolute -bottom-1 -left-1 w-3.5 h-3.5 rounded-full bg-slate-950 text-white border border-amber-400 text-[7px] font-black flex items-center justify-center">
                #{seatNumber}
              </span>
            </div>

            <div className="min-w-0 text-left">
              <div className="font-extrabold text-[11px] sm:text-xs truncate leading-tight">
                {p.name}
              </div>
              {isTeamMode ? (
                <div
                  className={`inline-block text-[8px] sm:text-[9px] font-black uppercase px-1 py-0.1 rounded ${
                    teamNumber === 1
                      ? isClassic
                        ? 'bg-sky-500/30 text-sky-200 border border-sky-400/50'
                        : 'bg-sky-600 text-white'
                      : isClassic
                      ? 'bg-rose-500/30 text-rose-200 border border-rose-400/50'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  {isTeammate ? `TEAM 1 • ALLY` : `TEAM 2 • RIVAL`}
                </div>
              ) : (
                <div className="text-[8px] sm:text-[9px] opacity-75 font-bold leading-none">
                  {position === 'left'
                    ? 'Left Seat'
                    : position === 'top'
                    ? 'Top Seat'
                    : 'Right Seat'}
                </div>
              )}
            </div>
          </div>

          {/* Private Hand Card Count Badge (Teammate's cards remain private!) */}
          <div
            className={`px-1.5 py-0.5 rounded-md font-black text-[10px] sm:text-xs shrink-0 flex items-center gap-0.5 border ${
              isClassic
                ? 'bg-slate-950 text-emerald-400 border-slate-700'
                : 'bg-slate-950 text-amber-300 border-slate-800'
            }`}
            title={`${p.name} holds ${p.hand.length} private cards`}
          >
            <span>{p.hand.length}</span>
            <span>🃏</span>
          </div>
        </div>

        {/* In Free-For-All modes, show individual 5 A-L-I-V-E cards on each player's seat.
            In 2vs2 Team Mode, lives are shown in the two Shared Team A-L-I-V-E Racks! */}
        {!isTeamMode && (
          <div className="w-full flex items-center justify-between gap-0.5 mt-1">
            {ALIVE_LETTERS.map((letter, lIdx) => {
              const letterAlive = lIdx < p.lives;
              return (
                <div
                  key={lIdx}
                  className={`flex-1 h-3.5 sm:h-4.5 rounded flex items-center justify-center transition-all duration-300 ${
                    isClassic
                      ? letterAlive
                        ? 'bg-emerald-500/30 border border-emerald-400/70 text-emerald-200 font-black text-[9px]'
                        : 'bg-rose-950/60 border border-rose-800/40 text-rose-500/60 text-[9px] line-through'
                      : letterAlive
                      ? 'bg-gradient-to-b from-lime-300 to-green-500 text-slate-950 border border-slate-950 font-comic text-[9px] sm:text-[11px]'
                      : 'bg-red-950 text-red-400 border border-slate-950 font-comic text-[9px] opacity-45 line-through'
                  }`}
                >
                  {letterAlive ? letter : '✕'}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`min-h-[100dvh] w-full flex flex-col justify-between select-none overflow-x-hidden ${
        isClassic
          ? 'bg-gradient-to-b from-[#073b22] via-[#062d1a] to-[#041d10] text-slate-100 font-sans'
          : `bg-amber-400 comic-dots-dark text-slate-950 transition-colors duration-300 ${
              screenShake ? 'animate-comic-shake' : ''
            }`
      }`}
    >
      {/* Keyframes for Circular Turn Direction Orbit & Card Placement */}
      <style>{`
        @keyframes faOrbitCW {
          from { stroke-dashoffset: 56; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes faOrbitCCW {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: 56; }
        }
        @keyframes faCardLand {
          0% { transform: scale(1.28) translateY(-12px) rotate(-5deg); opacity: 0.7; }
          65% { transform: scale(0.96) translateY(2px) rotate(1deg); opacity: 1; }
          100% { transform: scale(1) translateY(0) rotate(0deg); opacity: 1; }
        }
        .animate-fa-card-land {
          animation: faCardLand 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

      {/* Top Header Bar with Quick AI Difficulty Pill & Single Settings Button */}
      <header
        className={`w-full px-2.5 sm:px-5 py-1 sm:py-1.5 flex items-center justify-between gap-2 z-30 shrink-0 ${
          isClassic
            ? 'bg-slate-900/95 border-b border-emerald-700/60 text-slate-100 shadow-md'
            : 'bg-slate-950 text-white border-b-2 sm:border-b-3 border-black shadow-md'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {!activeGame && (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onBackToHub();
              }}
              className={`p-1.5 sm:p-2 rounded-xl text-slate-200 flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 ${
                isClassic
                  ? 'bg-slate-800 border border-slate-700 hover:bg-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border border-amber-400/50 active:translate-y-0.5'
              }`}
              title="Back to Game Hub"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Game Hub</span>
            </button>
          )}
          <div
            className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl overflow-hidden flex items-center justify-center shadow shrink-0 ${
              isClassic
                ? 'bg-white border border-emerald-300 p-0.5'
                : 'bg-[#002270] border-2 border-lime-400'
            }`}
          >
            <img
              src={getGameLogo('STAY_ALIVE', visualTheme)}
              alt="Stay Alive Logo"
              className={`w-full h-full ${isClassic ? 'object-contain' : 'object-cover'}`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1
                className={`leading-none truncate ${
                  isClassic
                    ? 'font-extrabold text-sm sm:text-lg tracking-tight text-white'
                    : 'font-comic text-base sm:text-2xl tracking-wider text-lime-400'
                }`}
              >
                STAY ALIVE
              </h1>
              {activeGame && (
                <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-black text-[9px] sm:text-[10px]">
                  R{activeGame.roundNumber} • DECK {activeGame.deckCount}
                </span>
              )}
            </div>
            <p className="text-[9px] sm:text-[10px] text-slate-300 font-semibold tracking-wider uppercase truncate">
              {activeGame?.variant === 'team' ? '2VS2 TEAM CLASH' : 'MAX TOTAL 21'} •{' '}
              {isClassic ? '2D Classic' : '3D Comic'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {activeGame && (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setIsPaused(true);
              }}
              className="px-2.5 sm:px-3 h-8 sm:h-10 rounded-xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-amber-200 border-b-3 border-b-amber-900 font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer active:translate-y-0.5 transition"
              title="Pause / Save & Exit"
              aria-label="Pause Game"
            >
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-slate-950" />
              <span className="hidden xs:inline">{isOnlineActive ? 'Pause / Leave' : 'Pause / Save'}</span>
            </button>
          )}
          {/* Single Settings Button (Gear Icon) opening all options */}
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setShowSettingsModal(true);
            }}
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-b from-sky-400 via-blue-500 to-blue-700 hover:from-sky-300 hover:to-blue-600 text-white border-2 border-sky-200 border-b-3 border-b-blue-950 shadow-md flex items-center justify-center cursor-pointer active:translate-y-0.5 transition"
            title="Game Settings & Options"
            aria-label="Open Settings"
          >
            <Settings className="w-4 h-4 sm:w-5 sm:h-5 drop-shadow" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-1.5 sm:px-4 py-1 sm:py-1.5 flex flex-col items-center justify-between relative">
        {/* =============================================================== */}
        {/* 1. LOBBY SETUP VIEW (WHEN NO MATCH OR IN WAITING LOBBY)         */}
        {/* =============================================================== */}
        {!activeGame ? (
          <>
            {/* Slim Full-Width Beginner's Guide Strip Directly Below Header */}
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setShowBeginnersGuide(true);
              }}
              className="w-full max-w-3xl mb-2.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#065f46] to-[#064e3b] hover:from-[#065f46] hover:to-[#047857] border border-emerald-400/70 flex items-center justify-between gap-2 shadow-md cursor-pointer transition active:scale-[0.99]"
            >
              <span className="text-[11px] sm:text-xs font-extrabold text-emerald-50 flex items-center gap-1.5 truncate">
                <Eye className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="truncate">New Player? Interactive Beginner&apos;s Guide</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-400 text-[#022c22] text-[10px] font-black uppercase tracking-wider shrink-0">
                OPEN &rarr;
              </span>
            </button>

            {savedStayAliveGame && (
              <div className="w-full max-w-3xl">
                <ResumeSavedGameBanner
                  gameName="Stay Alive"
                  savedAt={savedStayAliveGame.savedAt}
                  summary={savedStayAliveGame.summary}
                  isClassic={isClassic}
                  onResume={handleResumeSavedStayAlive}
                  onDiscard={handleDiscardSavedStayAlive}
                />
              </div>
            )}

            <div
              className={`w-full max-w-3xl p-3 sm:p-5 transition-all ${
                isClassic
                  ? 'bg-slate-900/90 border border-slate-700/80 rounded-2xl shadow-2xl text-slate-100'
                  : 'bg-white border-4 border-slate-950 rounded-3xl comic-shadow-lg text-slate-950'
              }`}
            >
              {/* Compact Header Strip (No Duplicate Logo) */}
              <div
                className={`w-full rounded-xl px-3.5 py-2.5 mb-3 flex flex-wrap items-center justify-between gap-2 ${
                  isClassic
                    ? 'bg-gradient-to-r from-emerald-900/80 via-teal-900/70 to-slate-900 border border-emerald-500/30 text-white'
                    : 'bg-gradient-to-r from-red-600 via-orange-500 to-amber-500 border-3 border-slate-950 text-white comic-shadow-sm'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2
                      className={
                        isClassic
                          ? 'font-extrabold text-xl sm:text-2xl tracking-tight text-white leading-none'
                          : 'font-comic text-2xl sm:text-3xl tracking-wider text-stroke-sm leading-none'
                      }
                    >
                      STAY ALIVE
                    </h2>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full tracking-wider uppercase font-bold ${
                        isClassic
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : 'bg-slate-950 text-lime-400 font-comic border border-lime-400'
                      }`}
                    >
                      {isClassic ? '2D Classic' : '3D Comic'}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] sm:text-xs mt-0.5 truncate ${
                      isClassic ? 'text-slate-300 font-medium' : 'font-bold text-amber-100'
                    }`}
                  >
                    Keep the Running Total ≤ 21 · Protect your 5 A-L-I-V-E lives!
                  </p>
                </div>
              </div>

              {/* Beginner's Guide Modal in Lobby */}
              <BeginnersGuidePreviewModal
                isOpen={showBeginnersGuide}
                onClose={() => setShowBeginnersGuide(false)}
                visualTheme={visualTheme}
                onChangeVisualTheme={onChangeVisualTheme}
                game="STAY_ALIVE"
              />

              {/* Compact Player Name Row */}
              <div className="mb-3 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                <label
                  className={`text-[11px] uppercase tracking-wider shrink-0 ${
                    isClassic ? 'font-bold text-slate-300' : 'font-comic text-sm text-slate-900'
                  }`}
                >
                  PLAYER NAME
                </label>
                <input
                  type="text"
                  value={playerName}
                  maxLength={18}
                  onChange={e => onPlayerNameChange(e.target.value)}
                  placeholder="Enter your name..."
                  className={`w-full px-3.5 py-2 rounded-xl text-sm focus:outline-none ${
                    isClassic
                      ? 'bg-slate-800/90 border border-slate-600 text-white font-semibold focus:ring-2 focus:ring-emerald-500'
                      : 'bg-amber-50 border-3 border-slate-950 font-black text-slate-950 focus:ring-4 focus:ring-lime-400'
                  }`}
                />
              </div>

              {/* Compact 3-Column Game Mode Strip */}
              <div className="mb-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    className={`text-[11px] uppercase tracking-wider ${
                      isClassic ? 'font-bold text-slate-300' : 'font-comic text-sm text-slate-900'
                    }`}
                  >
                    GAME MODE
                  </label>
                  <span
                    className={`text-[11px] truncate ${
                      isClassic ? 'text-emerald-300/90 font-medium' : 'text-slate-700 font-bold'
                    }`}
                  >
                    {variant === 'standard'
                      ? '5 A-L-I-V-E lives each · Last hero wins'
                      : variant === 'team'
                      ? '2v2 alternating seats · Shared 5 team lives'
                      : 'Ends on 1st knockout · Lowest hand wins'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {[
                    {
                      id: 'standard' as StayAliveVariant,
                      title: 'Standard',
                      badge: 'FFA',
                    },
                    {
                      id: 'team' as StayAliveVariant,
                      title: '2v2 Teams',
                      badge: '2V2',
                    },
                    {
                      id: 'sudden-death' as StayAliveVariant,
                      title: 'Sudden Death',
                      badge: 'FAST',
                    },
                  ].map(v => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setVariant(v.id);
                      }}
                      className={`px-2 py-2 rounded-xl text-center transition cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-1 ${
                        isClassic
                          ? variant === v.id
                            ? 'bg-emerald-500/20 border-2 border-emerald-400 text-white shadow-sm'
                            : 'bg-slate-800/70 hover:bg-slate-800 border border-slate-700 text-slate-300'
                          : variant === v.id
                          ? 'bg-lime-400 text-slate-950 border-3 border-slate-950 comic-shadow-sm'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-3 border-slate-950'
                      }`}
                    >
                      <span
                        className={`truncate ${
                          isClassic ? 'font-bold text-xs sm:text-sm' : 'font-comic text-sm sm:text-base tracking-wide'
                        }`}
                      >
                        {v.title}
                      </span>
                      <span
                        className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase shrink-0 ${
                          v.id === 'team'
                            ? 'bg-amber-400 text-slate-950 border border-black'
                            : 'bg-slate-950 text-white'
                        }`}
                      >
                        {v.badge}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact Mode Tabs: SOLO vs LOCAL WI-FI vs MULTIPLAYER (Hidden on static portals without Node backend) */}
              {!isStaticPortal && (
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setTabMode('SOLO')}
                    className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      isClassic
                        ? tabMode === 'SOLO'
                          ? 'bg-emerald-500 text-slate-950 font-bold text-xs sm:text-sm shadow-sm'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700 font-semibold text-xs sm:text-sm'
                        : tabMode === 'SOLO'
                        ? 'bg-amber-400 text-slate-950 border-3 border-slate-950 font-comic text-sm sm:text-lg comic-shadow-sm'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300 border-3 border-slate-950 font-comic text-sm sm:text-lg'
                    }`}
                  >
                    <Bot className="w-4 h-4 shrink-0" />
                    <span className="sm:hidden">SOLO</span>
                    <span className="hidden sm:inline">SOLO VS BOTS</span>
                  </button>
                  {isLocalWifiModeAvailable() && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setTabMode('WIFI');
                      socket?.emit('wifi:list_rooms');
                    }}
                    className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      isClassic
                        ? tabMode === 'WIFI'
                          ? 'bg-gradient-to-r from-teal-400 to-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shadow-sm'
                          : 'bg-slate-800 text-emerald-300 hover:bg-slate-700 border border-slate-700 font-semibold text-xs sm:text-sm'
                        : tabMode === 'WIFI'
                        ? 'bg-emerald-400 text-slate-950 border-3 border-slate-950 font-comic text-sm sm:text-lg comic-shadow-sm'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300 border-3 border-slate-950 font-comic text-sm sm:text-lg'
                    }`}
                  >
                    <Wifi className="w-4 h-4 shrink-0" />
                    <span className="sm:hidden">WI-FI</span>
                    <span className="hidden sm:inline">LOCAL WI-FI</span>
                  </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTabMode('MULTI')}
                    className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      isClassic
                        ? tabMode === 'MULTI'
                          ? 'bg-sky-500 text-slate-950 font-bold text-xs sm:text-sm shadow-sm'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700 font-semibold text-xs sm:text-sm'
                        : tabMode === 'MULTI'
                        ? 'bg-cyan-400 text-slate-950 border-3 border-slate-950 font-comic text-sm sm:text-lg comic-shadow-sm'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300 border-3 border-slate-950 font-comic text-sm sm:text-lg'
                    }`}
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="sm:hidden">ONLINE</span>
                    <span className="hidden sm:inline">ONLINE ROOMS</span>
                  </button>
                </div>
              )}

              {/* Compact AI Difficulty Bar */}
              <div
                className={`mb-3 p-2.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  isClassic
                    ? 'bg-slate-950/85 border border-slate-800'
                    : 'bg-slate-950 text-white border-3 border-slate-950'
                }`}
              >
                <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1 shrink-0">
                    <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>AI LEVEL</span>
                  </span>
                  <span className="text-[11px] text-slate-300 font-medium truncate">
                    {botDifficulty === 'easy'
                      ? 'Casual & relaxed'
                      : botDifficulty === 'medium'
                      ? 'Balanced strategy'
                      : 'Pro card counter'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:w-64 shrink-0">
                  {(
                    [
                      {
                        id: 'easy' as StayAliveBotDifficulty,
                        title: 'EASY',
                        activeClass: 'bg-emerald-400 text-slate-950 border-white',
                      },
                      {
                        id: 'medium' as StayAliveBotDifficulty,
                        title: 'MEDIUM',
                        activeClass: 'bg-amber-400 text-slate-950 border-white',
                      },
                      {
                        id: 'hard' as StayAliveBotDifficulty,
                        title: 'HARD',
                        activeClass: 'bg-rose-500 text-white border-white',
                      },
                    ] as const
                  ).map(lv => (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => handleChangeDifficulty(lv.id)}
                      className={`py-1.5 px-2 rounded-lg border font-black text-[11px] tracking-wider transition cursor-pointer ${
                        botDifficulty === lv.id
                          ? lv.activeClass
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {lv.title}
                    </button>
                  ))}
                </div>
              </div>

              {tabMode === 'SOLO' ? (
                <div
                  className={`rounded-2xl p-3 ${
                    isClassic
                      ? 'bg-slate-800/60 border border-slate-700'
                      : 'bg-amber-50 border-3 border-slate-950'
                  }`}
                >
                  {variant === 'team' ? (
                    /* Compact 2vs2 Team Mode Seating Preview */
                    <div className="mb-3">
                      <div
                        className={`text-[11px] font-extrabold uppercase tracking-wider mb-1.5 ${
                          isClassic ? 'text-emerald-300' : 'text-slate-900'
                        }`}
                      >
                        2v2 Alternating Table (10 Cards Each · Shared 5 Team Lives)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {[
                          {
                            seat: 'S1 · T1',
                            name: `${playerName || 'You'} (You)`,
                            isTeam1: true,
                          },
                          {
                            seat: 'S2 · T2',
                            name: `${BOT_HERO_NAMES[0]} (AI)`,
                            isTeam1: false,
                          },
                          {
                            seat: 'S3 · T1',
                            name: `${BOT_HERO_NAMES[1]} (Ally)`,
                            isTeam1: true,
                          },
                          {
                            seat: 'S4 · T2',
                            name: `${BOT_HERO_NAMES[2]} (AI)`,
                            isTeam1: false,
                          },
                        ].map((s, i) => (
                          <div
                            key={i}
                            className={`px-2 py-1.5 rounded-xl border text-xs ${
                              s.isTeam1
                                ? isClassic
                                  ? 'bg-sky-950/80 border-sky-400 text-sky-100'
                                  : 'bg-cyan-200 border-slate-950 text-slate-950'
                                : isClassic
                                ? 'bg-rose-950/80 border-rose-400 text-rose-100'
                                : 'bg-orange-200 border-slate-950 text-slate-950'
                            }`}
                          >
                            <div className="text-[10px] font-black uppercase opacity-75">
                              {s.seat}
                            </div>
                            <div className="font-extrabold truncate">{s.name}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mb-3">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label
                          className={`text-[11px] uppercase tracking-wider ${
                            isClassic
                              ? 'font-bold text-slate-300'
                              : 'font-comic text-base text-slate-950'
                          }`}
                        >
                          AI BOT OPPONENTS (1–5 BOTS)
                        </label>
                        <span
                          className={`text-[11px] font-extrabold ${
                            isClassic ? 'text-emerald-300' : 'text-red-600'
                          }`}
                        >
                          {botCount + 1} Players · 10 Cards
                        </span>
                      </div>
                      <BotCountStepper
                        value={botCount}
                        min={1}
                        max={5}
                        onChange={setBotCount}
                        unitSingular="AI Bot"
                        unitPlural="AI Bots"
                        subtitle={`You + ${botCount} ${botDifficulty.toUpperCase()} ${botCount === 1 ? 'Bot' : 'Bots'} · 5 A-L-I-V-E Lives Each`}
                        theme={isClassic ? 'emerald-dark' : 'comic-light'}
                        compact
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleStartSoloMatch}
                    className={`w-full py-3 rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition ${
                      isClassic
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-sm sm:text-base shadow-lg'
                        : 'bg-gradient-to-r from-lime-400 via-emerald-500 to-green-600 hover:from-lime-300 hover:to-green-500 text-slate-950 border-3 border-slate-950 font-comic text-xl sm:text-2xl tracking-wider comic-shadow-sm'
                    }`}
                  >
                    <Play className="w-5 h-5 fill-slate-950" />
                    <span>
                      {variant === 'team'
                        ? 'LAUNCH 2VS2 TEAM MATCH (4 PLAYERS)'
                        : `LAUNCH STAY ALIVE (${botCount + 1} PLAYERS)`}
                    </span>
                  </button>
                </div>
              ) : tabMode === 'WIFI' ? (
                <LocalWifiLobbyPanel
                  game="STAY_ALIVE"
                  gameTitle="Stay Alive"
                  playerName={playerName}
                  socket={socket}
                  isSocketConnected={isSocketConnected}
                  onHostWifiRoom={() => handleHostRoom()}
                  onJoinWifiRoom={roomCode => handleJoinRoomByCode(roomCode)}
                  errorMessage={onlineError}
                  onClearError={() => setOnlineError(null)}
                  maxPlayersLabel={variant === 'team' ? '2vs2 Teams (4P)' : '2–6 Players'}
                  customHostSettings={
                    <TurnTimerSelector
                      value={lobbyTurnTimer}
                      onChange={setLobbyTurnTimer}
                      compact
                    />
                  }
                />
              ) : (
                <div
                  className={`rounded-2xl p-4 space-y-4 ${
                    isClassic
                      ? 'bg-slate-800/60 border border-slate-700'
                      : 'bg-cyan-50 border-3 border-slate-950'
                  }`}
                >
                  {onlineError && (
                    <div className="p-3 rounded-xl bg-red-500/20 border border-red-500 text-red-200 font-bold text-xs flex items-center justify-between">
                      <span>{onlineError}</span>
                      <button
                        type="button"
                        onClick={() => setOnlineError(null)}
                        className="underline ml-2"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Host Room Box */}
                    <div
                      className={`rounded-xl p-4 flex flex-col justify-between ${
                        isClassic
                          ? 'bg-slate-900/90 border border-slate-700'
                          : 'bg-white border-3 border-slate-950'
                      }`}
                    >
                      <div>
                        <h3 className={isClassic ? 'font-bold text-base text-white' : 'font-comic text-xl text-slate-950'}>
                          HOST A ROOM
                        </h3>
                        <p
                          className={`text-xs mt-1 mb-3 ${
                            isClassic ? 'text-slate-400' : 'font-bold text-slate-600'
                          }`}
                        >
                          Generates a 4-character Room Code (e.g. &quot;POW9&quot;). Invite friends and add AI Bots up to 6 players (or 4 players for 2vs2 Team Mode)!
                        </p>
                        <div className="mb-3">
                          <TurnTimerSelector
                            value={lobbyTurnTimer}
                            onChange={setLobbyTurnTimer}
                            compact
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleHostRoom}
                        disabled={!isSocketConnected}
                        className={`w-full py-3 rounded-xl cursor-pointer disabled:opacity-50 ${
                          isClassic
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow'
                            : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-3 border-slate-950 font-comic text-xl tracking-wide comic-shadow-sm'
                        }`}
                      >
                        CREATE 4-CHAR ROOM
                      </button>
                    </div>

                    {/* Join Room Box */}
                    <form
                      onSubmit={handleJoinRoom}
                      className={`rounded-xl p-4 flex flex-col justify-between ${
                        isClassic
                          ? 'bg-slate-900/90 border border-slate-700'
                          : 'bg-white border-3 border-slate-950'
                      }`}
                    >
                      <div>
                        <h3 className={isClassic ? 'font-bold text-base text-white' : 'font-comic text-xl text-slate-950'}>
                          JOIN BY CODE
                        </h3>
                        <p
                          className={`text-xs mt-1 mb-2 ${
                            isClassic ? 'text-slate-400' : 'font-bold text-slate-600'
                          }`}
                        >
                          Enter the 4-character Room Code from your host:
                        </p>
                        <input
                          type="text"
                          value={joinCodeInput}
                          maxLength={4}
                          onChange={e => setJoinCodeInput(e.target.value.toUpperCase())}
                          placeholder="POW9"
                          className={`w-full px-3 py-2 rounded-lg text-center uppercase mb-2 ${
                            isClassic
                              ? 'bg-slate-800 border border-slate-600 text-white font-extrabold text-xl tracking-widest'
                              : 'bg-slate-100 border-3 border-slate-950 font-comic text-2xl tracking-widest text-slate-950'
                          }`}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={joinCodeInput.trim().length < 4}
                        className={`w-full py-2.5 rounded-xl cursor-pointer disabled:opacity-50 ${
                          isClassic
                            ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm shadow'
                            : 'bg-lime-400 hover:bg-lime-300 text-slate-950 border-3 border-slate-950 font-comic text-xl tracking-wide comic-shadow-sm'
                        }`}
                      >
                        JOIN ROOM
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : activeGame.status === 'WAITING' ? (
          /* =============================================================== */
          /* 2. HYBRID MULTIPLAYER WAITING ROOM (4-CHAR CODE + ADD BOT)      */
          /* =============================================================== */
          <div
            className={`w-full max-w-2xl p-5 sm:p-7 ${
              isClassic
                ? 'bg-slate-900/95 border border-slate-700 rounded-2xl shadow-2xl text-slate-100'
                : 'bg-white border-4 border-slate-950 rounded-3xl comic-shadow-lg text-slate-950'
            }`}
          >
            <div
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 ${
                isClassic ? 'border-b border-slate-800' : 'border-b-4 border-slate-950'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-bold uppercase px-2.5 py-0.5 rounded ${
                      isClassic
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-cyan-200 text-slate-950 border border-slate-950 font-black'
                    }`}
                  >
                    HYBRID MULTIPLAYER LOBBY
                  </span>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded ${
                      isClassic
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50'
                        : 'bg-amber-200 text-slate-950 border border-slate-950 font-black'
                    }`}
                  >
                    {activeGame.turnTimeLimit && activeGame.turnTimeLimit > 0
                      ? `⏱ ${activeGame.turnTimeLimit}s Turn`
                      : '⏱ Unlimited'}
                  </span>
                </div>
                <h2 className={isClassic ? 'font-extrabold text-2xl text-white mt-1' : 'font-comic text-3xl text-slate-950 mt-1'}>
                  WAITING FOR PLAYERS ({activeGame.players.length}/{activeGame.variant === 'team' ? 4 : 6})
                </h2>
              </div>

              {/* 4-Character Room Code Badge */}
              <div
                className={`flex items-center gap-2 rounded-2xl px-4 py-2 ${
                  isClassic
                    ? 'bg-slate-800 border border-slate-600'
                    : 'bg-amber-300 border-3 border-slate-950 comic-shadow-sm'
                }`}
              >
                <div>
                  <div className={`text-[10px] font-bold uppercase ${isClassic ? 'text-slate-400' : 'text-slate-800'}`}>
                    ROOM CODE
                  </div>
                  <div
                    className={`text-2xl sm:text-3xl tracking-widest leading-none ${
                      isClassic ? 'font-extrabold text-emerald-400' : 'font-comic text-slate-950'
                    }`}
                  >
                    {activeGame.roomId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyRoomCode(activeGame.roomId)}
                  className={`p-2 rounded-xl cursor-pointer ${
                    isClassic
                      ? 'bg-slate-700 hover:bg-slate-600 text-white'
                      : 'bg-white border-2 border-slate-950 hover:bg-amber-100 text-slate-950'
                  }`}
                  title="Copy 4-character room code"
                >
                  {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <LocalWifiWaitingBanner game="STAY_ALIVE" roomId={activeGame.roomId} />

            {/* Variant & Difficulty toggles for Host */}
            <div className="my-4 space-y-3">
              <div>
                <div className={`text-xs font-bold uppercase mb-1.5 ${isClassic ? 'text-slate-400' : 'text-slate-700'}`}>
                  ACTIVE MODE:{' '}
                  <span className={isClassic ? 'text-emerald-400' : 'text-red-600'}>
                    {activeGame.variant === 'team' ? '2VS2 TEAM MODE' : activeGame.variant.toUpperCase()}
                  </span>
                </div>
                {activeGame.hostId === playerId && (
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'standard', label: 'Standard FFA' },
                        { id: 'team', label: '2vs2 Team Mode' },
                        { id: 'sudden-death', label: 'Sudden Death' },
                      ] as const
                    ).map(v => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() =>
                          socket?.emit('fa:set_variant', {
                            roomId: activeGame.roomId,
                            playerId,
                            variant: v.id,
                          })
                        }
                        className={`px-3 py-1 rounded-lg font-bold text-xs uppercase cursor-pointer ${
                          isClassic
                            ? activeGame.variant === v.id
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                            : activeGame.variant === v.id
                            ? 'bg-lime-400 text-slate-950 border-2 border-slate-950'
                            : 'bg-slate-100 text-slate-600 border-2 border-slate-950'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeGame.hostId === playerId && (
                <div>
                  <div className={`text-xs font-bold uppercase mb-1.5 ${isClassic ? 'text-slate-400' : 'text-slate-700'}`}>
                    AI BOT DIFFICULTY:
                  </div>
                  <div className="flex gap-2">
                    {(['easy', 'medium', 'hard'] as StayAliveBotDifficulty[]).map(diff => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => handleChangeDifficulty(diff)}
                        className={`px-3 py-1 rounded-lg font-bold text-xs uppercase cursor-pointer ${
                          currentDifficulty === diff
                            ? 'bg-amber-400 text-slate-950 border-2 border-black'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Player Slots */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 my-4">
              {activeGame.players.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between p-3 rounded-xl ${
                    isClassic
                      ? 'bg-slate-800/90 border border-slate-700 text-slate-100'
                      : 'bg-amber-50 border-3 border-slate-950 text-slate-950'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-lg ${
                        isClassic
                          ? 'bg-slate-950 text-emerald-400 border border-slate-700'
                          : 'bg-slate-950 text-amber-400 font-comic text-xl'
                      }`}
                    >
                      {p.isBot ? '🤖' : `#${idx + 1}`}
                    </div>
                    <div>
                      <div className="font-bold text-sm flex items-center gap-1.5">
                        <span>{p.name}</span>
                        {p.id === activeGame.hostId && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black">
                            HOST
                          </span>
                        )}
                      </div>
                      <div className={`text-[11px] ${isClassic ? 'text-slate-400' : 'font-bold text-slate-600'}`}>
                        {p.isBot ? `AI Bot (${currentDifficulty.toUpperCase()})` : 'Human Player'}
                        {activeGame.variant === 'team'
                          ? ` • Team ${idx % 2 === 0 ? '1 (ALPHA)' : '2 (OMEGA)'}`
                          : ''}
                      </div>
                    </div>
                  </div>

                  {activeGame.hostId === playerId && p.isBot && (
                    <button
                      type="button"
                      onClick={() =>
                        socket?.emit('fa:remove_bot', {
                          roomId: activeGame.roomId,
                          playerId,
                          botId: p.id,
                        })
                      }
                      className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 cursor-pointer"
                      title="Remove Bot"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Host Actions: ADD BOT + START MATCH */}
            {activeGame.hostId === playerId ? (
              <div className="flex flex-col sm:flex-row gap-3 mt-5">
                <button
                  type="button"
                  onClick={() =>
                    socket?.emit('fa:add_bot', {
                      roomId: activeGame.roomId,
                      playerId,
                    })
                  }
                  disabled={activeGame.players.length >= (activeGame.variant === 'team' ? 4 : 6)}
                  className={`flex-1 py-3 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                    isClassic
                      ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 font-bold text-sm'
                      : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 border-3 border-slate-950 font-comic text-xl comic-shadow-sm'
                  }`}
                >
                  <Plus className="w-5 h-5" />
                  <span>
                    ADD BOT ({activeGame.players.length}/{activeGame.variant === 'team' ? 4 : 6})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    socket?.emit('fa:start_match', {
                      roomId: activeGame.roomId,
                      playerId,
                    })
                  }
                  disabled={activeGame.players.length < 2 && activeGame.variant !== 'team'}
                  className={`flex-1 py-3 rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 ${
                    isClassic
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-base shadow-lg'
                      : 'bg-lime-400 hover:bg-lime-300 text-slate-950 border-3 border-slate-950 font-comic text-2xl comic-shadow-sm'
                  }`}
                >
                  <Play className="w-5 h-5 fill-slate-950" />
                  <span>
                    {activeGame.variant === 'team' ? 'START 2VS2 MATCH' : 'START MATCH'}
                  </span>
                </button>
              </div>
            ) : (
              <div
                className={`text-center py-3 rounded-xl font-bold text-sm ${
                  isClassic
                    ? 'bg-slate-800 text-slate-300 border border-slate-700'
                    : 'bg-slate-100 border-2 border-slate-950 text-slate-900'
                }`}
              >
                Waiting for Host to start the match...
              </div>
            )}
          </div>
        ) : (
          /* =============================================================== */
          /* 3. ACTIVE STAY ALIVE CIRCULAR TABLE ARENA (SINGLE-SCREEN MOBILE)   */
          /* =============================================================== */
          <div className="w-full flex-1 flex flex-col justify-between gap-1 sm:gap-1.5">
            {/* ============================================================= */}
            {/* A. 2VS2 TEAM MODE SHARED "A-L-I-V-E" SURVIVAL HEALTH BAR       */}
            {/* Always side-by-side (grid-cols-2) so both teams' health is     */}
            {/* 100% visible at the top on mobile without scrolling!           */}
            {/* ============================================================= */}
            {activeGame.variant === 'team' && (
              <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5 w-full shrink-0">
                {(['ALPHA', 'OMEGA'] as const).map(t => {
                  const isTeam1 = t === 'ALPHA';
                  const teamMembers = activeGame.players
                    .filter(p => (p.team || 'ALPHA') === t)
                    .map(p => (p.id === playerId ? `${p.name} (You)` : p.name))
                    .join(' & ');
                  const livesLeft = activeGame.teamLives[t];

                  return (
                    <div
                      key={t}
                      style={
                        !isClassic
                          ? {
                              boxShadow: '0 3px 0 #020617, 0 6px 12px rgba(0,0,0,0.45)',
                            }
                          : undefined
                      }
                      className={`px-2 py-1 sm:px-3 sm:py-1.5 rounded-xl sm:rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-1 ${
                        isClassic
                          ? isTeam1
                            ? 'bg-sky-950/95 border-2 border-sky-400/80 text-sky-100 shadow-md'
                            : 'bg-rose-950/95 border-2 border-rose-400/80 text-rose-100 shadow-md'
                          : isTeam1
                          ? 'bg-gradient-to-r from-cyan-300 via-sky-300 to-blue-300 border-2 sm:border-3 border-slate-950 text-slate-950'
                          : 'bg-gradient-to-r from-orange-300 via-rose-300 to-red-300 border-2 sm:border-3 border-slate-950 text-slate-950'
                      }`}
                    >
                      <div className="min-w-0 flex items-center justify-between sm:block gap-1">
                        <div className="flex items-center gap-1">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] sm:text-[10px] font-black uppercase ${
                              isTeam1 ? 'bg-sky-600 text-white' : 'bg-rose-600 text-white'
                            }`}
                          >
                            {isTeam1 ? 'TEAM 1 (YOU)' : 'TEAM 2 (RIVALS)'}
                          </span>
                          <span className="text-[10px] sm:text-xs font-black">
                            {livesLeft}/5
                          </span>
                        </div>
                        <div className="hidden sm:block text-xs font-extrabold truncate mt-0.5">
                          {teamMembers}
                        </div>
                      </div>

                      {/* Shared 5 "A-L-I-V-E" Survival Health Cards for this Team */}
                      <div className="flex items-center justify-between sm:justify-end gap-0.5 sm:gap-1 shrink-0">
                        {ALIVE_LETTERS.map((letter, idx) => {
                          const isAlive = idx < livesLeft;
                          return (
                            <div
                              key={idx}
                              className={`flex-1 sm:flex-initial sm:w-6 h-5 sm:h-7 rounded flex items-center justify-center transition-all duration-300 ${
                                isClassic
                                  ? isAlive
                                    ? 'bg-emerald-500 text-slate-950 font-black text-[11px] sm:text-sm border border-emerald-200 shadow'
                                    : 'bg-slate-900 text-rose-500 border border-rose-800/60 font-black text-[10px] line-through opacity-55'
                                  : isAlive
                                  ? 'bg-lime-400 text-slate-950 border-2 border-slate-950 font-comic text-xs sm:text-sm shadow'
                                  : 'bg-slate-900 text-red-500 border-2 border-slate-950 font-comic text-[10px] line-through opacity-45'
                              }`}
                            >
                              {isAlive ? letter : '✕'}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ============================================================= */}
            {/* B. LIVE NOTIFICATION BAR & WILD-CARD-ONLY POPUP BANNER        */}
            {/* Normal turns show clean notification comments; ONLY Wild      */}
            {/* Cards trigger the highlighted popup right inside this bar!    */}
            {/* ============================================================= */}
            {(() => {
              const isWildCardPopup = Boolean(
                showcasePlay?.card && showcasePlay.card.type !== 'number'
              );
              return (
                <div
                  className={`w-full px-2.5 py-1.5 sm:px-4 sm:py-2 rounded-xl sm:rounded-2xl flex items-center justify-between gap-2 shrink-0 transition-all duration-300 ${
                    isWildCardPopup
                      ? showcasePlay?.card?.type === 'wild_bomb'
                        ? 'bg-gradient-to-r from-red-600 via-rose-600 to-orange-600 text-white border-2 border-yellow-300 shadow-[0_0_20px_rgba(239,68,68,0.75)] animate-pop'
                        : 'bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 text-slate-950 border-2 border-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.75)] animate-pop'
                      : isClassic
                      ? 'bg-slate-900/95 border border-emerald-500/50 text-white shadow-md'
                      : 'bg-slate-950 text-white border-2 border-black shadow-md'
                  }`}
                >
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                    {/* Visual Mini Card Preview of the Last Played Card */}
                    {(showcasePlay?.card || activeGame.lastPlayedBy?.card) && (
                      <StayAliveCard3D
                        card={(showcasePlay?.card || activeGame.lastPlayedBy?.card)!}
                        isClassic={isClassic}
                        size="mini"
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      {isWildCardPopup && showcasePlay?.card ? (
                        <>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] sm:text-[10px] font-black uppercase tracking-wider ${
                                showcasePlay.card.type === 'wild_bomb'
                                  ? 'bg-yellow-300 text-slate-950'
                                  : 'bg-slate-950 text-amber-300'
                              }`}
                            >
                              ⚡ WILD CARD
                            </span>
                            <span className="text-xs sm:text-base font-black uppercase tracking-wide leading-tight truncate">
                              {showcasePlay.playerId === playerId
                                ? 'YOU'
                                : showcasePlay.playerName}{' '}
                              PLAYED [{showcasePlay.card.label}]!
                            </span>
                          </div>
                          <div
                            className={`text-[11px] sm:text-sm font-extrabold leading-tight mt-0.5 truncate ${
                              showcasePlay.card.type === 'wild_bomb'
                                ? 'text-yellow-100'
                                : 'text-slate-900'
                            }`}
                          >
                            {activeVfx?.subtitle ||
                              `Running Total: ${showcasePlay.previousTotal} ➔ ${showcasePlay.newTotal}${
                                showcasePlay.reversedDirection
                                  ? ' • Turn Direction Reversed ↺!'
                                  : ''
                              }`}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-xs sm:text-base font-extrabold text-amber-300 leading-snug line-clamp-2">
                            {activeGame.actionLog[0] ||
                              'Keep the Running Total at or below 21!'}
                          </div>
                          <div className="text-[11px] sm:text-xs font-bold text-emerald-300 mt-0.5 truncate">
                            {showcasePlay
                              ? `🃏 ${
                                  showcasePlay.playerId === playerId
                                    ? 'You'
                                    : showcasePlay.playerName
                                } placed ${
                                  showcasePlay.card?.label || 'Bust'
                                } • Total: ${showcasePlay.previousTotal} ➔ ${
                                  showcasePlay.newTotal
                                }`
                              : isMyTurn
                              ? '👉 YOUR TURN! Tap any card in your hand below'
                              : `⏳ ${activeTurnPlayer?.name || 'Player'}'s Turn (${
                                  activeGame.direction === 1
                                    ? 'Clockwise ↻'
                                    : 'Counter-CW ↺'
                                })`}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Synced Anti-AFK Turn Timer Badge (Online & Wi-Fi, visible on mobile & desktop) */}
                  {isOnlineActive &&
                    activeGame.status === 'PLAYING' &&
                    Boolean(activeGame.turnTimeLimit && activeGame.turnTimeLimit > 0) &&
                    activeTurnPlayer &&
                    !activeTurnPlayer.isBot && (
                      <div className="shrink-0">
                        <MultiplayerTurnTimerBadge
                          turnTimeLimit={activeGame.turnTimeLimit}
                          turnRemainingMs={activeGame.turnRemainingMs}
                          turnKey={`${activeGame.roomId}-${activeGame.roundNumber}-${activeGame.activePlayerIndex}-${activeGame.lastPlayedBy?.timestamp || 0}`}
                          isActive={true}
                          isMyTurn={activeTurnPlayer.id === playerId}
                          activePlayerName={activeTurnPlayer.name}
                          compact
                        />
                      </div>
                    )}

                  {/* Active Turn / Wild Card Status Pill on Right */}
                  <div className="shrink-0 hidden sm:flex flex-col items-end">
                    <span
                      className={`px-2.5 py-1 rounded-xl text-xs font-black uppercase border ${
                        isWildCardPopup
                          ? 'bg-slate-950 text-amber-300 border-white animate-pulse'
                          : isMyTurn
                          ? 'bg-emerald-400 text-slate-950 border-white'
                          : 'bg-slate-800 text-slate-200 border-slate-600'
                      }`}
                    >
                      {isWildCardPopup
                        ? `⚡ ${showcasePlay?.card?.label}`
                        : isMyTurn
                        ? '👉 YOUR TURN'
                        : `🤖 ${activeTurnPlayer?.name.slice(0, 10)}`}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* ============================================================= */}
            {/* C. CIRCULAR / ROUND TABLE ARENA (3D FOR COMIC, 2D FOR CLASSIC) */}
            {/* Compact vertical footprint so rectangular in-hand cards fit!  */}
            {/* ============================================================= */}
            <div
              className={`relative w-full flex-1 rounded-[22px] sm:rounded-[38px] px-2 py-1 sm:px-4 sm:py-2 flex flex-col items-center justify-between gap-0.5 sm:gap-1.5 overflow-hidden transition-all ${
                isClassic
                  ? 'bg-[radial-gradient(ellipse_at_center,#0f5c35_0%,#093d23_62%,#052414_100%)] border-2 sm:border-4 border-[#d4af37]/65 shadow-[0_8px_24px_rgba(0,0,0,0.75),inset_0_0_24px_rgba(0,0,0,0.55)]'
                  : 'bg-[radial-gradient(ellipse_at_center,#1e293b_0%,#0f172a_65%,#020617_100%)] border-2 sm:border-4 border-slate-950 shadow-[0_6px_0_#020617,0_12px_24px_rgba(0,0,0,0.75)]'
              }`}
            >
              {/* Inner Decorative Circular Table Felt Ring */}
              <div
                style={
                  !isClassic
                    ? {
                        transform: 'perspective(900px) rotateX(10deg)',
                      }
                    : undefined
                }
                className={`pointer-events-none absolute inset-1.5 sm:inset-3.5 rounded-[18px] sm:rounded-[32px] border-2 border-dashed ${
                  isClassic
                    ? 'border-emerald-300/30'
                    : activeGame.runningTotal >= 19
                    ? 'border-red-500/50 bg-[radial-gradient(circle_at_center,rgba(239,68,68,0.16),transparent_70%)]'
                    : 'border-amber-400/40 bg-[radial-gradient(circle_at_center,rgba(250,204,21,0.12),transparent_70%)]'
                }`}
              />

              {/* 1. TOP ARCH SEATS (12 o'clock — In 2vs2 Mode, this is always Your AI Teammate!) */}
              {topSeats.length > 0 && (
                <div className="relative z-20 w-full flex items-center justify-center gap-2 sm:gap-5 pt-0">
                  {topSeats.map(seat => renderCircularSeat(seat, 'top'))}
                </div>
              )}

              {/* 2. MIDDLE ROW: LEFT SEATS (9 o'clock) + CENTER TABLE HUB & TURN DIRECTION ARROW + RIGHT SEATS (3 o'clock) */}
              <div className="relative z-20 w-full flex flex-col lg:flex-row items-center justify-between gap-1 sm:gap-3 my-0">
                {/* Desktop Left Column Seats (9 o'clock) */}
                {leftSeats.length > 0 && (
                  <div className="hidden lg:flex flex-col items-center justify-center gap-2 shrink-0">
                    {leftSeats.map(seat => renderCircularSeat(seat, 'left'))}
                  </div>
                )}

                {/* Mobile Side Seats Strip (Left at 9 o'clock & Right at 3 o'clock) */}
                {(leftSeats.length > 0 || rightSeats.length > 0) && (
                  <div className="flex lg:hidden w-full items-center justify-between gap-1 px-0.5">
                    <div className="flex flex-col gap-1">
                      {leftSeats.map(seat => renderCircularSeat(seat, 'left'))}
                    </div>
                    <div className="flex flex-col gap-1">
                      {rightSeats.map(seat => renderCircularSeat(seat, 'right'))}
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* EXACT CENTER OF THE TABLE:                                */}
                {/* RUNNING TOTAL + DYNAMIC TURN DIRECTION ARROW + DISCARD    */}
                {/* ========================================================= */}
                <div className="relative flex-1 max-w-xl mx-auto flex flex-col items-center justify-center py-0 px-1">
                  {/* CENTER ROW: [RUNNING TOTAL] <---> [TURN DIRECTION ARROW HUB] <---> [DISCARD PILE] */}
                  <div className="flex items-center justify-center gap-2.5 sm:gap-5">
                    {/* LEFT: RUNNING TOTAL (0 TO 21) */}
                    <div className="flex flex-col items-center">
                      <span
                        className={`text-[9px] sm:text-xs font-extrabold uppercase tracking-wider mb-0.5 flex items-center gap-1 ${
                          isClassic ? 'text-emerald-200' : 'text-amber-300'
                        }`}
                      >
                        <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-orange-400 shrink-0" />
                        <span>TOTAL (≤ 21)</span>
                      </span>

                      <div
                        style={
                          !isClassic
                            ? {
                                transform: 'perspective(600px) rotateX(8deg)',
                                boxShadow:
                                  '0 5px 0 #020617, 0 8px 14px rgba(0,0,0,0.8)',
                              }
                            : undefined
                        }
                        className={`w-[64px] h-[90px] sm:w-[96px] sm:h-[134px] flex flex-col items-center justify-center transition-all ${
                          isClassic
                            ? activeGame.runningTotal >= 19
                              ? 'rounded-xl sm:rounded-2xl bg-gradient-to-br from-rose-600 to-red-900 border-2 border-rose-300 text-white shadow-xl'
                              : activeGame.runningTotal >= 14
                              ? 'rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-500 to-orange-700 border-2 border-amber-300 text-white shadow-xl'
                              : 'rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-900 border-2 border-emerald-300 text-white shadow-xl'
                            : activeGame.runningTotal >= 19
                            ? 'rounded-xl sm:rounded-2xl border-2 sm:border-3 border-black bg-gradient-to-br from-red-500 via-red-600 to-rose-900 text-white ring-2 ring-yellow-300'
                            : activeGame.runningTotal >= 14
                            ? 'rounded-xl sm:rounded-2xl border-2 sm:border-3 border-black bg-gradient-to-br from-amber-400 via-orange-500 to-red-600 text-slate-950'
                            : 'rounded-xl sm:rounded-2xl border-2 sm:border-3 border-black bg-gradient-to-br from-lime-300 via-emerald-400 to-green-600 text-slate-950'
                        }`}
                      >
                        <span
                          className={`text-2xl sm:text-5xl leading-none tracking-tight ${
                            isClassic ? 'font-black' : 'font-comic'
                          }`}
                        >
                          {activeGame.runningTotal}
                        </span>
                        <span className="font-extrabold text-[8px] sm:text-[10px] uppercase tracking-wider mt-1 px-1.5 py-0.5 rounded bg-black/40 text-white">
                          {activeGame.runningTotal === 21
                            ? '⚠️ MAX 21!'
                            : activeGame.runningTotal >= 19
                            ? '🔥 DANGER!'
                            : `${21 - activeGame.runningTotal} LEFT`}
                        </span>
                      </div>
                    </div>

                    {/* EXACT CENTER: DYNAMIC TURN DIRECTION ARROW MECHANISM */}
                    <div className="flex flex-col items-center justify-center">
                      <div
                        className={`relative w-10 h-10 sm:w-15 sm:h-15 rounded-full flex flex-col items-center justify-center border-2 transition-all duration-500 shadow-xl ${
                          reversePulse
                            ? 'scale-125 ring-4 ring-yellow-300 bg-rose-600 border-white text-white'
                            : activeGame.direction === 1
                            ? 'bg-slate-950/95 border-amber-400 text-amber-300'
                            : 'bg-slate-950/95 border-sky-400 text-sky-300'
                        }`}
                        title={`Active Turn Direction: ${
                          activeGame.direction === 1 ? 'Clockwise (CW)' : 'Counter-Clockwise (CCW)'
                        }`}
                      >
                        {/* Outer Circular Arrow SVG that flips orientation when Reverse is played */}
                        <svg
                          viewBox="0 0 64 64"
                          className={`w-8 h-8 sm:w-11 sm:h-11 transition-transform duration-500 ${
                            activeGame.direction === 1 ? 'rotate-0' : '-scale-x-100'
                          }`}
                        >
                          <path
                            d="M 32 8 A 22 22 0 1 1 12 42"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="5.5"
                            strokeLinecap="round"
                          />
                          {/* Arrowhead */}
                          <polygon points="6,36 19,38 11,49" fill="currentColor" />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          {activeGame.direction === 1 ? (
                            <RotateCw className="w-3 h-3 sm:w-4.5 sm:h-4.5 text-amber-300" />
                          ) : (
                            <RotateCcw className="w-3 h-3 sm:w-4.5 sm:h-4.5 text-sky-300" />
                          )}
                        </div>
                      </div>
                      <span
                        className={`mt-1 px-1.5 py-0.5 rounded-full text-[8px] sm:text-[10px] font-black uppercase tracking-wider border whitespace-nowrap ${
                          reversePulse
                            ? 'bg-rose-600 text-yellow-200 border-white animate-bounce'
                            : activeGame.direction === 1
                            ? 'bg-amber-400/25 text-amber-300 border-amber-400/60'
                            : 'bg-sky-400/25 text-sky-300 border-sky-400/60'
                        }`}
                      >
                        {reversePulse
                          ? '↺ REVERSED!'
                          : activeGame.direction === 1
                          ? '↻ CLOCKWISE'
                          : '↺ COUNTER-CW'}
                      </span>
                    </div>

                    {/* RIGHT: DISCARD PILE WITH VISUAL HIGHLIGHT OF WHO PLAYED IT */}
                    <div className="flex flex-col items-center">
                      <span
                        className={`text-[9px] sm:text-xs font-extrabold uppercase tracking-wider mb-0.5 ${
                          isClassic ? 'text-slate-200' : 'text-amber-300'
                        }`}
                      >
                        LAST CARD PLAYED
                      </span>
                      <div data-card-target="fa-discard" className="relative flex flex-col items-center">
                        {(() => {
                          const visibleDiscardCard = faInTransit
                            ? faInTransit.previousDiscard
                            : showcasePlay?.card || activeGame.topDiscard;
                          if (!visibleDiscardCard) {
                            return (
                              <div className="w-[64px] h-[90px] sm:w-[96px] sm:h-[134px] rounded-xl sm:rounded-2xl border-2 border-dashed border-slate-400/70 bg-slate-950/40 flex items-center justify-center text-slate-200 font-extrabold text-[10px] text-center p-2">
                                Play 1st Card!
                              </div>
                            );
                          }
                          return (
                            <div
                              key={visibleDiscardCard.id}
                              className="relative"
                            >
                              <StayAliveCard3D
                                card={visibleDiscardCard}
                                isClassic={isClassic}
                                size="discard"
                              />
                              {/* Clear Badge showing who played the card on top of the discard pile */}
                              {!faInTransit && activeGame.lastPlayedBy && (
                                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full text-[8px] sm:text-[10px] font-black uppercase border shadow-md z-20 bg-slate-950 text-amber-300 border-amber-400/80">
                                  {activeGame.lastPlayedBy.playerId === playerId
                                    ? `YOU: ${activeGame.lastPlayedBy.card?.label || 'PLAYED'}`
                                    : `${activeGame.lastPlayedBy.playerName.slice(0, 10)}: ${
                                        activeGame.lastPlayedBy.card?.label || ''
                                      }`}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Desktop Right Column Seats (3 o'clock) */}
                {rightSeats.length > 0 && (
                  <div className="hidden lg:flex flex-col items-center justify-center gap-2 shrink-0">
                    {rightSeats.map(seat => renderCircularSeat(seat, 'right'))}
                  </div>
                )}
              </div>
            </div>

            {/* ============================================================= */}
            {/* D. BOTTOM CENTER SEAT (#1 YOU) + PRIVATE 10-CARD HAND DOCK    */}
            {/* Combined into a single compact dock so mobile never scrolls!  */}
            {/* ============================================================= */}
            {myPlayer && (
              <div
                data-card-seat={playerId}
                className={`w-full px-2 py-1.5 sm:p-3 transition-all shrink-0 ${
                  isClassic
                    ? isMyTurn
                      ? 'bg-slate-900/95 border-2 border-emerald-400 rounded-xl sm:rounded-2xl shadow-xl text-slate-100'
                      : 'bg-slate-900/95 border border-slate-800 rounded-xl sm:rounded-2xl shadow-xl text-slate-100'
                    : isMyTurn
                    ? 'bg-white border-3 border-slate-950 ring-2 ring-lime-400 rounded-xl sm:rounded-2xl comic-shadow text-slate-950'
                    : 'bg-white border-2 sm:border-3 border-slate-950 rounded-xl sm:rounded-2xl comic-shadow text-slate-950'
                }`}
              >
                {/* Bottom Seat Header Row: Seat #1 (You) + FFA ALIVE Lives + Turn / Bust Button */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-slate-950 text-amber-300 border border-amber-400/50 text-[9px] sm:text-[10px] font-black">
                      SEAT #{myPlayerIndex + 1} (BOTTOM)
                    </span>
                    <span
                      className={
                        isClassic
                          ? 'font-extrabold text-xs sm:text-sm text-white'
                          : 'font-comic text-sm sm:text-lg text-slate-950'
                      }
                    >
                      🦸 {myPlayer.name} (YOU • {myPlayer.hand.length}🃏)
                    </span>
                    {activeGame.variant === 'team' && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white font-black text-[9px] sm:text-[10px] uppercase">
                        TEAM 1
                      </span>
                    )}

                    {/* In Free-For-All modes, show the user's 5 A-L-I-V-E cards right on their bottom seat */}
                    {activeGame.variant !== 'team' && (
                      <div className="flex items-center gap-0.5 ml-1">
                        {ALIVE_LETTERS.map((letter, lIdx) => {
                          const letterAlive = lIdx < myPlayer.lives;
                          return (
                            <span
                              key={lIdx}
                              className={`w-4.5 h-5 sm:w-5 sm:h-6 rounded flex items-center justify-center text-[10px] sm:text-xs font-black ${
                                letterAlive
                                  ? 'bg-emerald-400 text-slate-950 border border-slate-950'
                                  : 'bg-red-950 text-red-400 line-through opacity-50'
                              }`}
                            >
                              {letterAlive ? letter : '✕'}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {activeGame.variant === 'sudden-death' && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isClassic
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-amber-200 text-slate-950 border border-slate-950 font-black'
                        }`}
                      >
                        Sum: {getHandNumberSum(myPlayer.hand)}
                      </span>
                    )}
                  </div>

                  {/* Right of In-Hand Header: Chat & Emojis Button + Turn Indicator / BUST Action Button */}
                  <div className="flex items-center gap-1.5">
                    <InGameChatBox
                      messages={isOnlineActive ? onlineState?.chat || [] : soloChat}
                      onSendMessage={handleSendStayAliveChat}
                      myPlayerId={playerId}
                      myPlayerName={playerName || 'Hero Player'}
                      isClassic={isClassic}
                      gameTitle="Stay Alive Chat"
                    />

                    {!showcasePlay && isMyTurn ? (
                      !iHaveSafeMove ? (
                        <button
                          type="button"
                          onClick={handleBust}
                          className={`px-2.5 py-1 rounded-xl bg-red-600 hover:bg-red-500 text-white flex items-center gap-1 cursor-pointer ${
                            isClassic
                              ? 'font-extrabold text-[11px] sm:text-xs shadow-lg border-2 border-yellow-300'
                              : 'border-2 border-slate-950 font-comic text-xs sm:text-sm tracking-wider animate-bounce'
                          }`}
                        >
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            OVER 21! TAP CARD OR BUST (-1 {activeGame.variant === 'team' ? 'TEAM ' : ''}
                            LIFE & =0)
                          </span>
                        </button>
                      ) : (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs uppercase ${
                            isClassic
                              ? 'bg-emerald-400 text-slate-950 font-black'
                              : 'bg-lime-400 border-2 border-slate-950 text-slate-950 font-black'
                          }`}
                        >
                          👉 YOUR TURN! TAP A CARD
                        </span>
                      )
                    ) : (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-extrabold ${
                          isClassic
                            ? 'bg-slate-800 text-amber-300 border border-slate-700'
                            : 'bg-slate-900 text-amber-300 border border-slate-950'
                        }`}
                      >
                        ⏳ {activeTurnPlayer?.name}&apos;s Turn...
                      </span>
                    )}
                  </div>
                </div>

                {/* Responsive Grid of Rectangular Cards in Hand (5:7 realistic card proportions) */}
                <div className="grid grid-cols-5 md:grid-cols-10 gap-1 sm:gap-2 place-items-center w-full max-w-[330px] sm:max-w-4xl mx-auto">
                  {myPlayer.hand.map(card => {
                    const safe = isCardSafeToPlay(card, activeGame.runningTotal);
                    const canClick = isMyTurn && !showcasePlay && !faInTransit;

                    return (
                      <div key={card.id} data-hand-card={card.id}>
                        <StayAliveCard3D
                          card={card}
                          isClassic={isClassic}
                          size="hand"
                          canClick={canClick}
                          isSafe={safe}
                          isMyTurn={isMyTurn}
                          onClick={() => handlePlayCard(card)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* =============================================================== */}
      {/* FULL-SCREEN VICTORY CELEBRATION & CONFETTI MODAL                */}
      {/* =============================================================== */}
      {activeGame?.status === 'GAME_OVER' && activeGame.winner && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-hidden">
          {!isClassic && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              {Array.from({ length: 28 }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    left: `${(i * 37) % 100}%`,
                    top: `${(i * 19) % 90}%`,
                    animationDelay: `${(i % 5) * 0.15}s`,
                  }}
                  className={`absolute w-3 h-3 sm:w-4 sm:h-4 rounded-xs border border-black animate-bounce ${
                    ['bg-lime-400', 'bg-amber-400', 'bg-red-500', 'bg-cyan-400', 'bg-fuchsia-500'][
                      i % 5
                    ]
                  }`}
                />
              ))}
            </div>
          )}

          <div
            className={`relative z-10 w-full max-w-lg p-6 sm:p-8 text-center ${
              isClassic
                ? 'bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-white'
                : 'bg-white border-4 border-slate-950 rounded-3xl comic-shadow-lg text-slate-950 animate-pop'
            }`}
          >
            <div
              className={`inline-flex items-center gap-2 px-4 py-1 rounded-full mb-3 ${
                isClassic
                  ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-300 font-bold text-sm'
                  : 'bg-lime-400 border-3 border-slate-950 font-comic text-lg text-slate-950'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>STAY ALIVE CHAMPION!</span>
            </div>

            <h2
              className={
                isClassic
                  ? 'font-extrabold text-4xl sm:text-5xl tracking-tight text-white'
                  : 'font-comic text-6xl sm:text-7xl tracking-wider text-amber-400 text-stroke-md drop-shadow animate-pulse'
              }
            >
              VICTORY!
            </h2>

            <div
              className={`my-4 p-4 rounded-2xl text-white ${
                isClassic
                  ? 'bg-gradient-to-br from-emerald-900/80 to-slate-800 border border-emerald-500/40'
                  : 'bg-gradient-to-br from-indigo-600 via-purple-600 to-rose-600 border-4 border-slate-950 comic-shadow'
              }`}
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-400 border-2 border-slate-950 flex items-center justify-center mb-2 shadow-lg">
                <Trophy className="w-8 h-8 text-slate-950" />
              </div>
              <div
                className={
                  isClassic
                    ? 'font-extrabold text-2xl sm:text-3xl text-emerald-300'
                    : 'font-comic text-3xl sm:text-4xl tracking-wide text-yellow-300'
                }
              >
                {activeGame.winner.name}
              </div>
              <p className="text-xs sm:text-sm font-semibold text-white/90 mt-1">
                {activeGame.winner.reason}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 mt-5">
              <button
                type="button"
                onClick={handleRematch}
                className={`flex-1 py-3.5 rounded-2xl flex items-center justify-center gap-2 cursor-pointer ${
                  isClassic
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-base shadow-lg'
                    : 'bg-lime-400 hover:bg-lime-300 text-slate-950 border-3 border-slate-950 font-comic text-2xl comic-shadow-sm'
                }`}
              >
                <RotateCcw className="w-5 h-5" />
                <span>PLAY AGAIN</span>
              </button>

              <button
                type="button"
                onClick={onBackToHub}
                className={`flex-1 py-3.5 rounded-2xl flex items-center justify-center gap-2 cursor-pointer ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 font-bold text-base'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-3 border-slate-950 font-comic text-2xl comic-shadow-sm'
                }`}
              >
                <Swords className="w-5 h-5" />
                <span>SWITCH GAME</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =============================================================== */}
      {/* STAY ALIVE RULES MODAL                                             */}
      {/* =============================================================== */}
      {showRulesModal && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4">
          <div
            className={`w-full max-w-xl p-5 sm:p-6 max-h-[85vh] overflow-y-auto ${
              isClassic
                ? 'bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-100'
                : 'bg-white border-4 border-slate-950 rounded-3xl comic-shadow-lg text-slate-950'
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 mb-4 ${
                isClassic ? 'border-b border-slate-800' : 'border-b-3 border-slate-950'
              }`}
            >
              <h3 className={isClassic ? 'font-extrabold text-xl text-white' : 'font-comic text-3xl text-slate-950'}>
                HOW TO PLAY STAY ALIVE
              </h3>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="px-3 py-1 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs cursor-pointer"
              >
                CLOSE
              </button>
            </div>

            <div className={`space-y-3 text-xs sm:text-sm ${isClassic ? 'text-slate-300' : 'font-bold text-slate-800'}`}>
              <p>
                🎯 <strong>Goal:</strong> Keep the global <strong>Running Total at or below 21</strong>! Every player starts with <strong>10 private cards</strong> in hand.
              </p>
              <p>
                🔢 <strong>Number Cards (0–7):</strong> Add their value to the Running Total. If you play a card that pushes the total over 21, you (or your team in 2vs2 mode) flip 1 <strong>A-L-I-V-E</strong> card and the Running Total immediately resets to 0!
              </p>
              <div
                className={`p-3 rounded-xl space-y-1 ${
                  isClassic ? 'bg-slate-800 border border-slate-700' : 'bg-amber-50 border-2 border-slate-950'
                }`}
              >
                <div className={isClassic ? 'font-bold text-emerald-400' : 'font-comic text-lg text-slate-950'}>
                  🤝 2VS2 TEAM MODE RULES:
                </div>
                <div>• <strong>Alternating Seating:</strong> Team 1 Player A (You) ➔ Team 2 Player A ➔ Team 1 Player B (Teammate) ➔ Team 2 Player B.</div>
                <div>• <strong>Shared Lives:</strong> Team 1 and Team 2 each share a single set of 5 A-L-I-V-E life cards.</div>
                <div>• <strong>Shedding Cards:</strong> When any player plays their final card to empty their hand, the round ends immediately and the <strong>opposing team loses 1 life</strong>!</div>
                <div>• <strong>The Bomb Exception:</strong> When a Bomb card is played, every other player must discard a <strong>0</strong> card or their team loses a life (if both players on a team lack a 0, that team loses 2 lives!).</div>
              </div>
              <div
                className={`p-3 rounded-xl space-y-1 ${
                  isClassic ? 'bg-slate-800 border border-slate-700' : 'bg-amber-50 border-2 border-slate-950'
                }`}
              >
                <div className={isClassic ? 'font-bold text-emerald-400' : 'font-comic text-lg text-slate-950'}>
                  ⚡ WILD CARDS:
                </div>
                <div>• <strong>=0 / =10 / =21:</strong> Immediately sets the Running Total to 0, 10, or 21!</div>
                <div>• <strong>SKIP / REVERSE / PASS ME BY:</strong> Dodge the count without adding to the total!</div>
                <div>• <strong>DRAW 1 / DRAW 2:</strong> Forces all other players to draw extra cards!</div>
                <div>• <strong>RE-DEAL:</strong> Shuffles everyone&apos;s hands together, deals them back out, and resets the total to 0!</div>
                <div>• <strong>💣 BOMB:</strong> Every other player must discard a <strong>0</strong> card or lose 1 ALIVE life! Resets total to 0.</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =============================================================== */}
      {/* SINGLE SETTINGS MENU MODAL (ALL OPTIONS IN ONE PLACE)           */}
      {/* =============================================================== */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className={`w-full max-w-md p-5 sm:p-6 animate-pop ${
              isClassic
                ? 'bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-100'
                : 'bg-white border-4 border-slate-950 rounded-3xl comic-shadow-lg text-slate-950'
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 mb-4 ${
                isClassic ? 'border-b border-slate-800' : 'border-b-3 border-slate-950'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow">
                  <Settings className="w-4 h-4" />
                </div>
                <h3 className={isClassic ? 'font-extrabold text-lg text-white' : 'font-comic text-2xl text-slate-950'}>
                  STAY ALIVE SETTINGS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                title="Close Settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* 1. Theme Switcher (Classic 2D vs Comic 3D) */}
              <div
                className={`p-3 rounded-2xl ${
                  isClassic ? 'bg-slate-800/90 border border-slate-700' : 'bg-amber-50 border-2 border-slate-950'
                }`}
              >
                <div className="text-xs font-extrabold uppercase tracking-wider mb-2 opacity-80">
                  Visual Theme (2D Classic vs 3D Comic)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      onChangeVisualTheme('classic');
                    }}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      isClassic
                        ? 'bg-emerald-500 text-slate-950 shadow-md ring-2 ring-emerald-300'
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300 border border-slate-400'
                    }`}
                  >
                    <Palette className="w-4 h-4" />
                    <span>2D Classic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      onChangeVisualTheme('comic');
                    }}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      !isClassic
                        ? 'bg-amber-400 text-slate-950 border-2 border-slate-950 font-black comic-shadow-sm'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>3D Comic</span>
                  </button>
                </div>
              </div>

              {/* 2. Sound Effects Toggle */}
              <button
                type="button"
                onClick={onToggleSfx}
                className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-slate-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {sfxEnabled ? (
                    <Volume2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <VolumeX className="w-5 h-5 text-rose-400" />
                  )}
                  <span className="font-bold text-sm">Sound Effects (SFX)</span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                    sfxEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 text-rose-400'
                  }`}
                >
                  {sfxEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* 3. In-Game Chat Toggle */}
              {!isPlatformChatLocked && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setChatEnabled(!chatEnabled);
                }}
                className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-slate-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {chatEnabled ? (
                    <MessageSquare className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <MessageSquareOff className="w-5 h-5 text-rose-400" />
                  )}
                  <span className="font-bold text-sm">In-Game Chat &amp; Emojis</span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                    chatEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 text-rose-400'
                  }`}
                >
                  {chatEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
              )}

              {/* 4. How to Play / Rules */}
              <button
                type="button"
                onClick={() => {
                  setShowSettingsModal(false);
                  setShowRulesModal(true);
                }}
                className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300'
                    : 'bg-amber-100 hover:bg-amber-200 border-2 border-slate-950 text-slate-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <HelpCircle className="w-5 h-5" />
                  <span className="font-bold text-sm">How to Play & 2vs2 Rules</span>
                </div>
                <span className="text-xs font-bold underline">View Rules</span>
              </button>

              {/* 5. Share / APK Install */}
              {onOpenShareModal && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsModal(false);
                    onOpenShareModal();
                  }}
                  className="w-full p-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-slate-950 font-extrabold text-sm flex items-center justify-between cursor-pointer shadow"
                >
                  <div className="flex items-center gap-2.5">
                    <Share2 className="w-5 h-5" />
                    <span>Share Link / Install APK</span>
                  </div>
                  <span className="text-xs font-black uppercase bg-black/15 px-2 py-0.5 rounded">4-in-1</span>
                </button>
              )}

              {/* 6. Active Match Controls (Resume, Save & Exit, Rematch & Return to Stay Alive Lobby) */}
              {activeGame && (
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setShowSettingsModal(false);
                    }}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-300 hover:to-teal-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider border-2 border-slate-950 shadow flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>Resume Match</span>
                  </button>

                  {!isOnlineActive && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setShowSettingsModal(false);
                        handleSaveAndExitStayAlive();
                      }}
                      className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider border-2 border-slate-950 shadow flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>Save &amp; Exit (Resume Later)</span>
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowSettingsModal(false);
                        handleRematch();
                      }}
                      className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Restart Match</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSettingsModal(false);
                        if (!isOnlineActive) {
                          handleSaveAndExitStayAlive();
                        } else {
                          handleExitMatch();
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                    >
                      <Home className="w-4 h-4" />
                      <span>Stay Alive Lobby</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 7. Back to Games Hub */}
              <button
                type="button"
                onClick={() => {
                  setShowSettingsModal(false);
                  if (isOnlineActive && onlineState) {
                    socket?.emit('fa:leave_room', {
                      roomId: onlineState.roomId,
                      playerId,
                    });
                    setOnlineState(null);
                  } else if (soloState) {
                    handleSaveAndExitStayAlive();
                  }
                  onBackToHub();
                }}
                className={`w-full py-3 rounded-2xl flex items-center justify-center gap-2 font-extrabold text-sm cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
                    : 'bg-slate-950 hover:bg-slate-800 text-amber-400 border-2 border-slate-950'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>BACK TO GAMES HUB</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause, Save & Exit, and Multiplayer Bot Overtake Modal */}
      <GamePauseSaveModal
        isOpen={isPaused}
        gameTitle="Stay Alive"
        isMultiplayer={isOnlineActive}
        isClassic={isClassic}
        onResume={() => setIsPaused(false)}
        onSaveAndExit={!isOnlineActive ? handleSaveAndExitStayAlive : undefined}
        onAbandonOrLeave={() => {
          setIsPaused(false);
          if (!isOnlineActive) {
            clearSoloGameState('STAY_ALIVE');
            setSavedStayAliveGame(null);
          }
          handleExitMatch();
        }}
        onRestart={handleRematch}
      />

      <FlyingCardOverlay flights={faFlights} />
      <TableEmoteOverlay
        activeGame="STAY_ALIVE"
        showEmoteButton={
          (activeGame?.status === 'PLAYING' || activeGame?.status === 'GAME_OVER') && !isPaused
        }
      />
    </div>
  );
};
