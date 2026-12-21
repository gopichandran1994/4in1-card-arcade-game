import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  ArrowLeft,
  Users,
  Bot,
  Crown,
  Sparkles,
  Copy,
  Check,
  Volume2,
  VolumeX,
  HelpCircle,
  RefreshCw,
  LogOut,
  Plus,
  Trash2,
  Play,
  Globe,
  Lock,
  Send,
  AlertTriangle,
  Settings,
  Palette,
  Share2,
  X,
  Eye,
  Wifi,
  Pause,
  Save,
  Coins,
  MessageSquare,
  MessageSquareOff,
} from 'lucide-react';
import {
  DonkeyCard,
  DonkeySuit,
  DonkeyBotDifficulty,
  DonkeyEngineState,
  DonkeyCompletedTrick,
  DonkeyPlayer,
  DonkeyRoomSummary,
  DonkeyAvatarMeta,
  DONKEY_AVATARS,
  SUIT_SYMBOLS,
  SUIT_NAMES,
  RANK_LABELS,
  sortDonkeyHand,
  getLegalCardIdsForPlayer,
  initializeDonkeyMatch,
  applyDonkeyPlayCard,
  chooseDonkeyBotCard,
  simulateRemainingDonkeyMatch,
} from '../utils/donkeyLogic';
import { soundFx } from '../utils/audio';
import { VisualStyleTheme } from './StayAliveGame';
import { BeginnersGuidePreviewModal } from './BeginnersGuidePreviewModal';
import { InGameChatBox } from './InGameChatBox';
import { LocalWifiLobbyPanel, LocalWifiWaitingBanner } from './LocalWifiLobbyPanel';
import {
  MultiplayerTurnTimerBadge,
  TurnTimerOption,
  TurnTimerSelector,
} from './TurnTimerControl';
import { BotCountStepper } from './BotCountStepper';
import { GamePauseSaveModal, ResumeSavedGameBanner } from './GamePauseSaveModal';
import {
  SavedGameEnvelope,
  clearSoloGameState,
  loadSoloGameState,
  saveSoloGameState,
} from '../utils/savedGamesManager';
import { recordCareerMatchResult } from '../utils/careerStatsManager';
import { getGameLogo } from '../utils/gameLogos';
import { TableEmoteOverlay } from './TableEmoteOverlay';
import { buildBotChatReply } from '../utils/botChatReplies';
import {
  isAvatarUnlocked,
  loadArcadeProgression,
  unlockCharacterAvatarWithCoins,
} from '../utils/arcadeProgressionManager';
import { getSocketServerUrl } from '../utils/shareUtils';
import {
  gameStorageGet,
  gameStorageSet,
  getInviteQueryParam,
  isWebGamePortalHost,
  isLocalWifiModeAvailable,
} from '../utils/portalEnvironment';
import { usePlatformChatLocked, useInGameChatEnabled } from '../utils/chatPreferences';
import { createSmartSocket } from '../utils/apkMultiplayerBridge';
import { useMobileBackHandler } from '../utils/mobileBackNavigation';
import {
  CARD_FLIGHT_DURATION_MS,
  CardFlightItem,
  DefaultCardBack,
  FlyingCardOverlay,
  findVisibleElementCenter,
  measureCardFlightCoords,
} from './FlyingCardOverlay';

interface DonkeyMasterGameProps {
  playerId?: string;
  playerName?: string;
  onPlayerNameChange?: (name: string) => void;
  socket?: Socket | null;
  isSocketConnected?: boolean;
  sfxEnabled?: boolean;
  onToggleSfx?: () => void;
  visualTheme: VisualStyleTheme;
  onChangeVisualTheme?: (theme: VisualStyleTheme) => void;
  onToggleVisualTheme?: () => void;
  onOpenShareModal?: () => void;
  onOpenPlayDrop?: () => void;
  onBackToHub: () => void;
}

const SUIT_COLOR_STYLES: Record<
  DonkeySuit,
  {
    bgGradient: string;
    border: string;
    edge3D: string;
    badgeBg: string;
    text: string;
    accentDot: string;
  }
> = {
  spades: {
    bgGradient: 'from-[#f3f0ff] via-[#e4dcff] to-[#d0c2ff]',
    border: 'border-[#7c3aed]',
    edge3D: '#4c1d95',
    badgeBg: 'bg-[#3b0764] text-purple-100',
    text: 'text-[#2e1065]',
    accentDot: 'bg-amber-400',
  },
  hearts: {
    bgGradient: 'from-[#fff1f2] via-[#ffe4e6] to-[#fecdd3]',
    border: 'border-[#e11d48]',
    edge3D: '#881337',
    badgeBg: 'bg-[#9f1239] text-rose-100',
    text: 'text-[#881337]',
    accentDot: 'bg-rose-500',
  },
  diamonds: {
    bgGradient: 'from-[#fffbeb] via-[#fef3c7] to-[#fde68a]',
    border: 'border-[#d97706]',
    edge3D: '#78350f',
    badgeBg: 'bg-[#92400e] text-amber-100',
    text: 'text-[#78350f]',
    accentDot: 'bg-amber-500',
  },
  clubs: {
    bgGradient: 'from-[#ecfdf5] via-[#d1fae5] to-[#a7f3d0]',
    border: 'border-[#059669]',
    edge3D: '#064e3b',
    badgeBg: 'bg-[#065f46] text-emerald-100',
    text: 'text-[#064e3b]',
    accentDot: 'bg-emerald-500',
  },
};

export type DonkeyCardThemeId =
  | 'default'
  | 'midnight_manor'
  | 'mood_squad'
  | 'gadget_agents';

export interface DonkeyCardThemeConfig {
  id: DonkeyCardThemeId;
  name: string;
  shortName: string;
  badge: string;
  tagline: string;
  desc: string;
  icon: string;
  accentColor: string;
  borderClass: string;
  cardBgClass: string;
  innerBorderClass: string;
  emblemBgClass: string;
  namePillClass: string;
}

export function normalizeDonkeyCardTheme(saved: string | null | undefined): DonkeyCardThemeId {
  if (saved === 'midnight_manor' || saved === 'mood_squad' || saved === 'gadget_agents' || saved === 'default') {
    return saved;
  }
  if (saved === 'hotel_transylvania' || saved === 'halloween') return 'midnight_manor';
  if (saved === 'inside_out') return 'mood_squad';
  if (saved === 'despicable_me') return 'gadget_agents';
  return 'default';
}

export const DONKEY_CARD_THEMES: Record<DonkeyCardThemeId, DonkeyCardThemeConfig> = {
  default: {
    id: 'default',
    name: 'Neon Foil 3D',
    shortName: 'Neon 3D',
    badge: 'Standard Deck',
    tagline: '3D Metallic Foil, Cyber Edges & Holographic Sheen',
    desc: 'Sleek 3D metallic neon foil card deck with cyber bevels, dynamic tilt & rich holographic sheen.',
    icon: '🃏',
    accentColor: '#38bdf8',
    borderClass: 'border-sky-400',
    cardBgClass: 'bg-gradient-to-br from-[#1e2638] via-[#0e131d] to-[#05070c]',
    innerBorderClass: 'border-sky-400/60',
    emblemBgClass: 'bg-[#0b1324]',
    namePillClass: 'bg-slate-900/90 text-sky-300',
  },
  midnight_manor: {
    id: 'midnight_manor',
    name: 'Midnight Manor',
    shortName: 'Manor',
    badge: 'Gothic Castle Deck',
    tagline: 'Count Nocturne, Lady Velvet, Baron Fang, Sir Cobweb & Moon Wisp',
    desc: 'Original royal amethyst & moonlight parchment playing cards with gothic castle emblems and crisp suit colors.',
    icon: '🦇',
    accentColor: '#c084fc',
    borderClass: 'border-purple-400',
    cardBgClass: 'bg-gradient-to-b from-[#faf5ff] via-[#f3e8ff] to-[#e9d5ff]',
    innerBorderClass: 'border-purple-500/70',
    emblemBgClass: 'bg-gradient-to-br from-[#3b0764] via-[#581c87] to-[#1e1b4b]',
    namePillClass: 'bg-purple-950/90 text-purple-100',
  },
  mood_squad: {
    id: 'mood_squad',
    name: 'Mood Squad',
    shortName: 'Mood Squad',
    badge: 'Prism Orbs Deck',
    tagline: 'Sunbeam, Raindrop, Ember, Zest, Spark, Chill, Giggle & Zen',
    desc: 'Original vibrant emotion-orb playing cards with colorful prism frames and expressive character icons.',
    icon: '✨',
    accentColor: '#facc15',
    borderClass: 'border-amber-400',
    cardBgClass: 'bg-gradient-to-b from-[#fffef5] via-[#fef9c3] to-[#fde68a]',
    innerBorderClass: 'border-amber-500/75',
    emblemBgClass: 'bg-gradient-to-br from-[#1d4ed8] via-[#7c3aed] to-[#db2777]',
    namePillClass: 'bg-indigo-950/90 text-amber-200',
  },
  gadget_agents: {
    id: 'gadget_agents',
    name: 'Gadget Agents',
    shortName: 'Agents',
    badge: 'Secret Spy Deck',
    tagline: 'Agent Nova, Prof. Gear, Gizmo Bot, Turbo Pup & Captain Laser',
    desc: 'Original secret-agent blueprint playing cards with tactical gold accents and quirky gadget crew icons.',
    icon: '🕶️',
    accentColor: '#fde047',
    borderClass: 'border-yellow-400',
    cardBgClass: 'bg-gradient-to-b from-[#fefce8] via-[#fef08a] to-[#fde047]',
    innerBorderClass: 'border-slate-900/75',
    emblemBgClass: 'bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155]',
    namePillClass: 'bg-slate-950/95 text-yellow-300',
  },
};

export const THEME_CHARACTERS: Record<
  'midnight_manor' | 'mood_squad' | 'gadget_agents',
  Record<number, { name: string; icon: string; subtitle: string }>
> = {
  midnight_manor: {
    14: { name: 'Noctis', icon: '🧛', subtitle: 'Ace Count' },
    13: { name: 'Fang', icon: '👑', subtitle: 'Manor King' },
    12: { name: 'Velvet', icon: '🌙', subtitle: 'Moon Queen' },
    11: { name: 'Wraith', icon: '👻', subtitle: 'Mist Knight' },
    10: { name: 'Raven', icon: '🪶', subtitle: 'Tower Scout' },
    9: { name: 'Wisp', icon: '🏮', subtitle: 'Crypt Keeper' },
    8: { name: 'Gooey', icon: '🧪', subtitle: 'Alchemist' },
    7: { name: 'Hoot', icon: '🦉', subtitle: 'Night Owl' },
    6: { name: 'Mummy', icon: '📜', subtitle: 'Scroll Mummy' },
    5: { name: 'Howler', icon: '🐺', subtitle: 'Silver Wolf' },
    4: { name: 'Bolts', icon: '⚡', subtitle: 'Tower Golem' },
    3: { name: 'Cobweb', icon: '🕸️', subtitle: 'Attic Weaver' },
    2: { name: 'Pip', icon: '🦇', subtitle: 'Winged Pal' },
  },
  mood_squad: {
    14: { name: 'Sunny', icon: '☀️', subtitle: 'Ace Spark' },
    13: { name: 'Zenith', icon: '🧘', subtitle: 'Calm King' },
    12: { name: 'Dream', icon: '🌈', subtitle: 'Dream Queen' },
    11: { name: 'Vibe', icon: '😎', subtitle: 'Cool Star' },
    10: { name: 'Prism', icon: '💎', subtitle: 'Core Gem' },
    9: { name: 'Jitter', icon: '😮', subtitle: 'Quick Pulse' },
    8: { name: 'Breeze', icon: '🍃', subtitle: 'Chill Wave' },
    7: { name: 'Dazzle', icon: '🤩', subtitle: 'Starry Glow' },
    6: { name: 'Blush', icon: '🌸', subtitle: 'Shy Petal' },
    5: { name: 'Bolt', icon: '⚡', subtitle: 'Hyper Zing' },
    4: { name: 'Zest', icon: '🍋', subtitle: 'Tangy Pop' },
    3: { name: 'Ember', icon: '🔥', subtitle: 'Fiery Flame' },
    2: { name: 'Rainy', icon: '💧', subtitle: 'Blue Cloud' },
  },
  gadget_agents: {
    14: { name: 'Nova', icon: '🕶️', subtitle: 'Ace Spy' },
    13: { name: 'Gear', icon: '👑', subtitle: 'Tech King' },
    12: { name: 'Cipher', icon: '💼', subtitle: 'Code Queen' },
    11: { name: 'Jet', icon: '🚀', subtitle: 'Sky Flyer' },
    10: { name: 'Optic', icon: '🔭', subtitle: 'Night Scope' },
    9: { name: 'Clank', icon: '🤖', subtitle: 'Bot Crew' },
    8: { name: 'Wrench', icon: '🔧', subtitle: 'Mech Pro' },
    7: { name: 'Turbo', icon: '🐶', subtitle: 'Radar Dog' },
    6: { name: 'Laser', icon: '🎯', subtitle: 'Pinpoint' },
    5: { name: 'Fizz', icon: '⚗️', subtitle: 'Lab Genius' },
    4: { name: 'Magnet', icon: '🧲', subtitle: 'Vault Pull' },
    3: { name: 'Drone', icon: '🛸', subtitle: 'Hover Scout' },
    2: { name: 'Gizmo', icon: '⚙️', subtitle: 'Mini Bot' },
  },
};

/**
 * Seat coordinates around the outer perimeter of the table (for 1 to 5 opponents).
 * Keeps the entire center area (left 24%..76%, top 28%..78%) 100% clear for the trick cards!
 */
function getCircleOpponentCoords(
  totalOpponents: number,
  isClassicCircle: boolean
): Array<{ left: string; top: string }> {
  if (totalOpponents <= 1) {
    return [{ left: '50%', top: '12%' }];
  }
  if (totalOpponents === 2) {
    return [
      { left: '22%', top: '18%' },
      { left: '78%', top: '18%' },
    ];
  }
  if (totalOpponents === 3) {
    return [
      { left: '14%', top: isClassicCircle ? '31%' : '30%' },
      { left: '50%', top: '11%' },
      { left: '86%', top: isClassicCircle ? '31%' : '30%' },
    ];
  }
  if (totalOpponents === 4) {
    return [
      { left: '12%', top: isClassicCircle ? '38%' : '36%' },
      { left: '31%', top: '12%' },
      { left: '69%', top: '12%' },
      { left: '88%', top: isClassicCircle ? '38%' : '36%' },
    ];
  }
  return [
    { left: '11%', top: isClassicCircle ? '42%' : '40%' },
    { left: '25%', top: '15%' },
    { left: '50%', top: '9%' },
    { left: '75%', top: '15%' },
    { left: '89%', top: isClassicCircle ? '42%' : '40%' },
  ];
}

export const DonkeyMasterGame: React.FC<DonkeyMasterGameProps> = ({
  playerId: propPlayerId,
  playerName: propPlayerName,
  onPlayerNameChange,
  sfxEnabled: propSfxEnabled,
  onToggleSfx,
  visualTheme,
  onChangeVisualTheme,
  onToggleVisualTheme,
  onOpenShareModal,
  onOpenPlayDrop,
  onBackToHub,
}) => {
  const isClassic = visualTheme === 'classic';
  const handleShareModalOpen = onOpenShareModal || onOpenPlayDrop;

  const setVisualMode = (targetMode: VisualStyleTheme) => {
    if (onChangeVisualTheme) {
      onChangeVisualTheme(targetMode);
    } else if (onToggleVisualTheme && targetMode !== visualTheme) {
      onToggleVisualTheme();
    }
  };

  const toggleVisualMode = () => {
    const nextMode: VisualStyleTheme = isClassic ? 'comic' : 'classic';
    setVisualMode(nextMode);
  };

  // Persistent local player identity
  const [localPlayerId] = useState<string>(() => {
    if (propPlayerId) return propPlayerId;
    const saved = gameStorageGet('donkey_player_id');
    if (saved) return saved;
    const created = `dm_p_${Math.random().toString(36).slice(2, 9)}`;
    gameStorageSet('donkey_player_id', created);
    return created;
  });

  const [playerName, setPlayerName] = useState<string>(() => {
    if (propPlayerName) return propPlayerName;
    return gameStorageGet('donkey_player_name') || 'You';
  });

  const [chatEnabled, setChatEnabled] = useInGameChatEnabled();
  const isPlatformChatLocked = usePlatformChatLocked();
  const [arcadeProg, setArcadeProg] = useState(() => loadArcadeProgression());
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(() => {
    const saved = gameStorageGet('donkey_avatar_id');
    if (saved && DONKEY_AVATARS.some(a => a.id === saved) && isAvatarUnlocked(saved)) {
      return saved;
    }
    return DONKEY_AVATARS[0].id;
  });
  const [avatarGenderFilter, setAvatarGenderFilter] = useState<'all' | 'male' | 'female'>('all');

  useEffect(() => {
    const refreshProg = () => {
      const latest = loadArcadeProgression();
      setArcadeProg(latest);
      const savedAvatar = gameStorageGet('donkey_avatar_id');
      if (savedAvatar && DONKEY_AVATARS.some(a => a.id === savedAvatar) && isAvatarUnlocked(savedAvatar, latest)) {
        setSelectedAvatarId(savedAvatar);
      } else {
        setSelectedAvatarId(curr => (isAvatarUnlocked(curr, latest) ? curr : DONKEY_AVATARS[0].id));
      }
      const savedTheme = gameStorageGet('donkey_cards_theme');
      if (savedTheme) {
        setCardsTheme(normalizeDonkeyCardTheme(savedTheme));
      }
    };
    window.addEventListener('arcade-progression-updated', refreshProg);
    window.addEventListener('arcade-data-ready', refreshProg);
    return () => {
      window.removeEventListener('arcade-progression-updated', refreshProg);
      window.removeEventListener('arcade-data-ready', refreshProg);
    };
  }, []);

  const showDonkeyAvatarNotice = (msg: string) => {
    setAvatarNotice(msg);
    window.setTimeout(() => {
      setAvatarNotice(curr => (curr === msg ? null : curr));
    }, 3400);
  };

  const handleSelectDonkeyAvatar = (av: DonkeyAvatarMeta) => {
    const unlocked = isAvatarUnlocked(av.id, arcadeProg);
    if (!unlocked) {
      const res = unlockCharacterAvatarWithCoins(av.id, av.priceCoins);
      setArcadeProg(res.updated);
      if (res.status === 'purchased') {
        soundFx.playVictory();
        setSelectedAvatarId(av.id);
        gameStorageSet('donkey_avatar_id', av.id);
        showDonkeyAvatarNotice(
          `🎉 Purchased & Unlocked ${av.name} for ${av.priceCoins.toLocaleString()} Coins!`
        );
      } else {
        soundFx.playButton();
        showDonkeyAvatarNotice(
          `🔒 ${av.name} is frozen! Play matches to earn ${av.priceCoins.toLocaleString()} Coins (You have ${res.updated.coins.toLocaleString()} Coins).`
        );
      }
      return;
    }

    soundFx.playButton();
    setSelectedAvatarId(av.id);
    gameStorageSet('donkey_avatar_id', av.id);
  };

  // Mode selection: 'SETUP' | 'SOLO_GAME' | 'ONLINE_LOBBY' | 'ONLINE_GAME'
  const [screenMode, setScreenMode] = useState<'SETUP' | 'SOLO_GAME' | 'ONLINE_LOBBY' | 'ONLINE_GAME'>('SETUP');
  const [setupTab, setSetupTab] = useState<'SOLO' | 'WIFI' | 'MULTIPLAYER'>('SOLO');

  // Solo configuration
  const [soloPlayerCount, setSoloPlayerCount] = useState<number>(4); // 3 to 6 players
  const [soloBotDifficulty, setSoloBotDifficulty] = useState<DonkeyBotDifficulty>('medium');

  // Online room creation / join state
  const [roomNameInput, setRoomNameInput] = useState<string>('');
  const [isPublicRoom, setIsPublicRoom] = useState<boolean>(true);
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [publicRooms, setPublicRooms] = useState<DonkeyRoomSummary[]>([]);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  // Game Engine State (used by both Solo and Online modes)
  const [engineState, setEngineState] = useState<DonkeyEngineState | null>(null);

  // Holds the just-completed trick for 2.2 seconds when currentTrick becomes empty so players see the final card placed!
  const [displayedCompletedTrick, setDisplayedCompletedTrick] = useState<DonkeyCompletedTrick | null>(null);
  const lastSeenCompletedTrickIdRef = useRef<string | null>(null);

  // UI Helpers
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    propSfxEnabled !== undefined ? propSfxEnabled : soundFx.getSfxEnabled()
  );
  const [showRulesModal, setShowRulesModal] = useState<boolean>(false);
  const [showBeginnersGuide, setShowBeginnersGuide] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [showChatDrawer, setShowChatDrawer] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>('');
  const [copiedRoomId, setCopiedRoomId] = useState<boolean>(false);
  const isStaticPortal = isWebGamePortalHost();
  const [cardsTheme, setCardsTheme] = useState<DonkeyCardThemeId>(() =>
    normalizeDonkeyCardTheme(gameStorageGet('donkey_cards_theme'))
  );
  const [showCardThemeModal, setShowCardThemeModal] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [savedDonkeyGame, setSavedDonkeyGame] = useState<
    SavedGameEnvelope<DonkeyEngineState> | null
  >(() => loadSoloGameState<DonkeyEngineState>('DONKEY'));
  const lastPlayedGameOverRoundRef = useRef<number | null>(null);

  const handleSelectCardsTheme = (themeId: DonkeyCardThemeId) => {
    soundFx.playButton();
    setCardsTheme(themeId);
    gameStorageSet('donkey_cards_theme', themeId);
  };

  const socketRef = useRef<Socket | null>(null);
  const soloTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const botChatReplyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (botChatReplyTimerRef.current) {
        window.clearTimeout(botChatReplyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    gameStorageSet('donkey_player_name', playerName);
    if (onPlayerNameChange) {
      onPlayerNameChange(playerName);
    }
  }, [playerName]);

  useEffect(() => {
    gameStorageSet('donkey_avatar_id', selectedAvatarId);
  }, [selectedAvatarId]);

  const toggleSound = () => {
    if (onToggleSfx) {
      onToggleSfx();
      setSoundEnabled(prev => !prev);
      return;
    }
    const next = !soundEnabled;
    soundFx.setSfxEnabled(next);
    setSoundEnabled(next);
    if (next) soundFx.playButton();
  };

  // Filtered avatars for the Setup character picker
  const filteredAvatars = useMemo(() => {
    if (avatarGenderFilter === 'all') return DONKEY_AVATARS;
    return DONKEY_AVATARS.filter(a => a.gender === avatarGenderFilter);
  }, [avatarGenderFilter]);

  const [serverUrlEpoch, setServerUrlEpoch] = useState(0);
  const [lobbyTurnTimer, setLobbyTurnTimer] = useState<TurnTimerOption>(30);

  useEffect(() => {
    const onUrlChange = () => setServerUrlEpoch(prev => prev + 1);
    window.addEventListener('wifi-server-url-changed', onUrlChange);
    return () => window.removeEventListener('wifi-server-url-changed', onUrlChange);
  }, []);

  // ============================================================================
  // SOCKET.IO MULTIPLAYER CONNECTION (WITH BUILT-IN APK LOCAL WI-FI P2P BRIDGE)
  // ============================================================================
  useEffect(() => {
    const targetServerUrl = getSocketServerUrl();
    const socket = createSmartSocket(targetServerUrl);
    socketRef.current = socket;

    socket.on('donkey:rooms_list', (rooms: DonkeyRoomSummary[]) => {
      setPublicRooms(rooms || []);
    });

    const handleIncomingRoomState = (state: DonkeyEngineState) => {
      setEngineState(prev => {
        if (prev && state.gameState === 'PLAYING') {
          if (
            state.lastCompletedTrick?.outcome === 'THULLA_PICKUP' &&
            state.lastCompletedTrick?.id !== prev.lastCompletedTrick?.id
          ) {
            soundFx.playCuttingCardStrike();
          } else if (
            state.lastCompletedTrick?.outcome === 'CLEAN_DISCARD' &&
            state.lastCompletedTrick?.id !== prev.lastCompletedTrick?.id
          ) {
            soundFx.playCardSelect();
            soundFx.playChipPlace();
          } else if (state.currentTrick.length > prev.currentTrick.length) {
            soundFx.playCard();
            soundFx.playChipPlace();
          }
        }
        return state;
      });
      setOnlineError(null);
      if (state.gameState === 'LOBBY') {
        setScreenMode('ONLINE_LOBBY');
      } else {
        setScreenMode('ONLINE_GAME');
      }
    };

    socket.on('donkey:room_state', handleIncomingRoomState);
    socket.on('donkey:state', handleIncomingRoomState);

    socket.on('donkey:error', (payload: { message: string }) => {
      setOnlineError(payload.message || 'An error occurred');
      soundFx.playPenalty();
    });

    socket.emit('donkey:list_rooms');

    try {
      const roomParam = getInviteQueryParam('donkey_room');
      if (roomParam && roomParam.trim()) {
        const cleanCode = roomParam.trim().toUpperCase();
        setSetupTab('WIFI');
        setJoinCodeInput(cleanCode);
        setTimeout(() => {
          socket.emit('donkey:join_room', {
            roomId: cleanCode,
            playerId: localPlayerId,
            playerName: (playerName || 'Player').trim(),
            avatarId: selectedAvatarId,
          });
        }, 350);
      }
    } catch {
      // ignore URL parse error
    }

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [serverUrlEpoch]);

  // ============================================================================
  // KEEP COMPLETED TRICK VISIBLE ON TABLE (4.8s FOR CUTTING CARD, 3.6s FOR CLEAN)
  // ============================================================================
  useEffect(() => {
    const completed = engineState?.lastCompletedTrick;
    if (!completed) {
      setDisplayedCompletedTrick(null);
      return;
    }
    if (completed.id !== lastSeenCompletedTrickIdRef.current) {
      lastSeenCompletedTrickIdRef.current = completed.id;
      setDisplayedCompletedTrick(completed);
      const holdMs = completed.outcome === 'THULLA_PICKUP' ? 4800 : 3600;
      const timer = setTimeout(() => {
        setDisplayedCompletedTrick(curr => (curr?.id === completed.id ? null : curr));
      }, holdMs);
      return () => clearTimeout(timer);
    }
  }, [engineState?.lastCompletedTrick?.id]);

  // Automatically play the Donkey Bray ("HEE-HAW!") sound & record Career Stats when GAME_OVER is reached
  useEffect(() => {
    if (engineState?.gameState === 'GAME_OVER') {
      if (lastPlayedGameOverRoundRef.current !== engineState.roundNumber) {
        lastPlayedGameOverRoundRef.current = engineState.roundNumber;
        soundFx.playDonkeyHeeHaw();
      }
      const me =
        engineState.players.find(p => p.id === localPlayerId) || engineState.players[0];
      if (me) {
        const won = !me.isDonkey && engineState.donkeyPlayerId !== me.id;
        const mode =
          screenMode === 'ONLINE_GAME'
            ? setupTab === 'WIFI'
              ? 'WIFI_LOCAL'
              : 'ONLINE'
            : 'SOLO';
        const matchKey = `donkey_${engineState.roomId}_r${engineState.roundNumber}_${engineState.donkeyPlayerId || 'end'}`;
        const donkeyPlayer = engineState.players.find(
          p => p.id === engineState.donkeyPlayerId || p.isDonkey
        );
        const detail = won
          ? `Escaped Safe #${me.safeRank || 1} in ${engineState.players.length}-player table (${donkeyPlayer?.name || 'Opponent'} crowned Donkey)`
          : `Left holding the final cards as Donkey in ${engineState.players.length}-player table`;
        recordCareerMatchResult({
          matchKey,
          game: 'DONKEY',
          mode,
          won,
          detail,
        });
      }
    }
  }, [
    engineState?.gameState,
    engineState?.roundNumber,
    engineState?.roomId,
    engineState?.donkeyPlayerId,
    engineState?.players,
    localPlayerId,
    screenMode,
    setupTab,
  ]);

  // Auto-save Solo Donkey Clash state on every move so players can resume anytime on Web or Android APK
  useEffect(() => {
    if (screenMode !== 'SOLO_GAME' || !engineState) return;
    if (engineState.gameState === 'PLAYING' && engineState.players.length > 0) {
      const me = engineState.players.find(p => p.id === localPlayerId) || engineState.players[0];
      const summary = `${engineState.players.length} Players (${engineState.botDifficulty.toUpperCase()} AI) • Discarded ${engineState.discardedCards.length}/52 • You hold ${me?.hand.length ?? 0} cards`;
      saveSoloGameState('DONKEY', engineState, summary);
      setSavedDonkeyGame(loadSoloGameState<DonkeyEngineState>('DONKEY'));
    } else if (engineState.gameState === 'GAME_OVER') {
      clearSoloGameState('DONKEY');
      setSavedDonkeyGame(null);
    }
  }, [screenMode, engineState, localPlayerId]);

  const handleResumeSavedDonkeyGame = () => {
    const loaded = loadSoloGameState<DonkeyEngineState>('DONKEY');
    if (!loaded || !loaded.state) return;
    soundFx.playCard();
    lastSeenCompletedTrickIdRef.current = null;
    setDisplayedCompletedTrick(null);
    setIsPaused(false);
    setEngineState(loaded.state);
    setScreenMode('SOLO_GAME');
  };

  const handleDiscardSavedDonkeyGame = () => {
    soundFx.playButton();
    clearSoloGameState('DONKEY');
    setSavedDonkeyGame(null);
  };

  const handleSaveAndExitDonkey = () => {
    if (screenMode === 'SOLO_GAME' && engineState && engineState.gameState === 'PLAYING') {
      const me = engineState.players.find(p => p.id === localPlayerId) || engineState.players[0];
      const summary = `${engineState.players.length} Players (${engineState.botDifficulty.toUpperCase()} AI) • Discarded ${engineState.discardedCards.length}/52 • You hold ${me?.hand.length ?? 0} cards`;
      saveSoloGameState('DONKEY', engineState, summary);
      setSavedDonkeyGame(loadSoloGameState<DonkeyEngineState>('DONKEY'));
    }
    if (soloTimerRef.current) {
      clearTimeout(soloTimerRef.current);
      soloTimerRef.current = null;
    }
    setIsPaused(false);
    setDisplayedCompletedTrick(null);
    setEngineState(null);
    setScreenMode('SETUP');
  };

  // Player-to-table card placing animation & transit lock state for Donkey Clash
  interface DonkeyPendingFlight {
    id: string;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    isLocalPlayer: boolean;
    card: DonkeyCard;
    isThulla: boolean;
  }
  const [donkeyFlights, setDonkeyFlights] = useState<DonkeyPendingFlight[]>([]);
  const [donkeyInTransitIds, setDonkeyInTransitIds] = useState<string[]>([]);
  const [donkeyTransitActorIndex, setDonkeyTransitActorIndex] = useState<number | null>(null);
  const seenDonkeyPlayKeysRef = useRef<Set<string>>(new Set());
  const donkeyFlightRoundRef = useRef<string | null>(null);
  const donkeyLocalOriginRef = useRef<{
    cardId: string;
    x: number;
    y: number;
    ts: number;
  } | null>(null);
  const donkeyTimersRef = useRef<number[]>([]);
  const isDonkeyCardInTransit = donkeyInTransitIds.length > 0;

  useEffect(() => {
    return () => {
      for (const t of donkeyTimersRef.current) clearTimeout(t);
      donkeyTimersRef.current = [];
    };
  }, []);

  // ============================================================================
  // SOLO VS BOTS TURN LOOP (3.3s RELAXED BOT TURNS, PAUSED WHILE TRICK SHOWS)
  // ============================================================================
  useEffect(() => {
    if (
      screenMode !== 'SOLO_GAME' ||
      !engineState ||
      isPaused ||
      showSettingsModal ||
      isDonkeyCardInTransit
    ) {
      return;
    }

    if (soloTimerRef.current) {
      clearTimeout(soloTimerRef.current);
      soloTimerRef.current = null;
    }

    // Wait while the completed trick / Cutting Card showcase is visible so the user sees every card placed
    if (displayedCompletedTrick && engineState.currentTrick.length === 0) {
      return;
    }

    if (engineState.gameState === 'PLAYING') {
      const activePlayer = engineState.players[engineState.currentTurnIndex];
      if (activePlayer && activePlayer.isBot && !activePlayer.isSafe) {
        soloTimerRef.current = setTimeout(() => {
          setEngineState(prev => {
            if (!prev || prev.gameState !== 'PLAYING') return prev;
            const currentBot = prev.players[prev.currentTurnIndex];
            if (!currentBot || !currentBot.isBot) return prev;
            const chosenCard = chooseDonkeyBotCard(prev, currentBot);
            if (!chosenCard) return prev;
            const { nextState } = applyDonkeyPlayCard(prev, currentBot.id, chosenCard.id);
            if (nextState.gameState === 'GAME_OVER') {
              if (
                nextState.lastCompletedTrick?.outcome === 'THULLA_PICKUP' &&
                nextState.lastCompletedTrick?.id !== prev.lastCompletedTrick?.id
              ) {
                soundFx.playCuttingCardStrike();
              }
              soundFx.playWin();
            } else if (
              nextState.lastCompletedTrick?.outcome === 'THULLA_PICKUP' &&
              nextState.lastCompletedTrick?.id !== prev.lastCompletedTrick?.id
            ) {
              soundFx.playCuttingCardStrike();
            } else if (
              nextState.lastCompletedTrick?.outcome === 'CLEAN_DISCARD' &&
              nextState.lastCompletedTrick?.id !== prev.lastCompletedTrick?.id
            ) {
              soundFx.playCardSelect();
            }
            return nextState;
          });
        }, 3300);
      }
    }

    return () => {
      if (soloTimerRef.current) {
        clearTimeout(soloTimerRef.current);
        soloTimerRef.current = null;
      }
    };
  }, [
    screenMode,
    engineState,
    isPaused,
    showSettingsModal,
    displayedCompletedTrick,
    isDonkeyCardInTransit,
  ]);

  // ============================================================================
  // ACTIONS: START SOLO GAME, CREATE/JOIN ONLINE ROOM, PLAY CARD
  // ============================================================================
  const handleStartSoloGame = () => {
    soundFx.playButton();
    const totalPlayers = Math.min(6, Math.max(3, soloPlayerCount));
    const humanPlayer: DonkeyPlayer = {
      id: localPlayerId,
      name: (playerName || 'You').trim().slice(0, 18),
      avatarId: selectedAvatarId,
      isBot: false,
      botDifficulty: soloBotDifficulty,
      hand: [],
      handCount: 0,
      isSafe: false,
      safeRank: null,
      isDonkey: false,
      isReady: true,
      connected: true,
    };

    const otherAvatars = DONKEY_AVATARS.filter(a => a.id !== selectedAvatarId);
    const botPlayers: DonkeyPlayer[] = [];
    for (let i = 0; i < totalPlayers - 1; i++) {
      const avatar = otherAvatars[i % otherAvatars.length];
      botPlayers.push({
        id: `solo_bot_${i + 1}`,
        name: avatar.name, // Match bot name to its exact character avatar!
        avatarId: avatar.id,
        isBot: true,
        botDifficulty: soloBotDifficulty,
        hand: [],
        handCount: 0,
        isSafe: false,
        safeRank: null,
        isDonkey: false,
        isReady: true,
        connected: true,
      });
    }

    const baseState: DonkeyEngineState = {
      roomId: 'SOLO-TABLE',
      roomName: `${humanPlayer.name}'s Table`,
      hostId: humanPlayer.id,
      isPublic: false,
      maxPlayers: totalPlayers,
      botDifficulty: soloBotDifficulty,
      gameState: 'LOBBY',
      players: [humanPlayer, ...botPlayers],
      currentTurnIndex: 0,
      trickLeaderIndex: 0,
      ledSuit: null,
      currentTrick: [],
      ActiveTrickParticipants: [],
      discardedCards: [],
      knownVoidSuits: {},
      isFirstTurnOfRound: true,
      safeOrder: [],
      donkeyPlayerId: null,
      lastCompletedTrick: null,
      lastEventBanner: '',
      roundNumber: 0,
      chat: [],
    };

    lastSeenCompletedTrickIdRef.current = null;
    setDisplayedCompletedTrick(null);
    setIsPaused(false);
    clearSoloGameState('DONKEY');
    setSavedDonkeyGame(null);
    const startedState = initializeDonkeyMatch(baseState);
    setEngineState(startedState);
    setScreenMode('SOLO_GAME');
  };

  const handleRestartSoloRound = () => {
    if (!engineState) return;
    soundFx.playButton();
    lastSeenCompletedTrickIdRef.current = null;
    setDisplayedCompletedTrick(null);
    const nextRound = initializeDonkeyMatch(engineState);
    setEngineState(nextRound);
    setShowSettingsModal(false);
  };

  const handleSimulateRemainingSoloGame = () => {
    if (!engineState || screenMode !== 'SOLO_GAME' || engineState.gameState !== 'PLAYING') return;
    soundFx.playButton();
    if (soloTimerRef.current) {
      clearTimeout(soloTimerRef.current);
      soloTimerRef.current = null;
    }
    setDisplayedCompletedTrick(null);
    const finalState = simulateRemainingDonkeyMatch(engineState);
    setEngineState(finalState);
    soundFx.playWin();
  };

  const handleChangeSoloDifficultyInGame = (diff: DonkeyBotDifficulty) => {
    soundFx.playButton();
    setSoloBotDifficulty(diff);
    if (screenMode === 'SOLO_GAME' && engineState) {
      setEngineState(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          botDifficulty: diff,
          players: prev.players.map(p => (p.isBot ? { ...p, botDifficulty: diff } : p)),
        };
      });
    } else if ((screenMode === 'ONLINE_LOBBY' || screenMode === 'ONLINE_GAME') && engineState && socketRef.current) {
      socketRef.current.emit('donkey:update_settings', {
        roomId: engineState.roomId,
        playerId: localPlayerId,
        botDifficulty: diff,
      });
    }
  };

  const handleCreateOnlineRoom = (customRoomName?: string) => {
    if (!socketRef.current) return;
    soundFx.playButton();
    setOnlineError(null);
    socketRef.current.emit('donkey:create_room', {
      roomName: (customRoomName || roomNameInput || `${playerName || 'Host'}'s Room`).trim(),
      playerId: localPlayerId,
      playerName: (playerName || 'Host').trim(),
      avatarId: selectedAvatarId,
      maxPlayers: soloPlayerCount,
      botDifficulty: soloBotDifficulty,
      isPublic: isPublicRoom,
      turnTimeLimit: lobbyTurnTimer,
    });
  };

  const handleJoinOnlineRoom = (codeToJoin?: string) => {
    if (!socketRef.current) return;
    const cleanCode = (codeToJoin || joinCodeInput).trim().toUpperCase();
    if (!cleanCode) {
      setOnlineError('Please enter a valid 6-character Room Code.');
      return;
    }
    soundFx.playButton();
    setOnlineError(null);
    socketRef.current.emit('donkey:join_room', {
      roomId: cleanCode,
      playerId: localPlayerId,
      playerName: (playerName || 'Player').trim(),
      avatarId: selectedAvatarId,
    });
  };

  const handlePlayCard = (card: DonkeyCard) => {
    if (!engineState || engineState.gameState !== 'PLAYING' || isDonkeyCardInTransit) return;
    const activePlayer = engineState.players[engineState.currentTurnIndex];
    if (!activePlayer || activePlayer.id !== localPlayerId) return;

    const legalIds = getLegalCardIdsForPlayer(engineState, activePlayer);
    if (!legalIds.has(card.id)) {
      soundFx.playPenalty();
      return;
    }

    // Capture exact DOM center of clicked hand card before state removes it
    const handOrigin = findVisibleElementCenter([`[data-hand-card="${card.id}"]`]);
    donkeyLocalOriginRef.current = handOrigin
      ? { cardId: card.id, x: handOrigin.x, y: handOrigin.y, ts: Date.now() }
      : null;

    // Clear any lingering completed trick preview immediately when human plays
    setDisplayedCompletedTrick(null);

    if (screenMode === 'SOLO_GAME') {
      setEngineState(prev => {
        if (!prev) return prev;
        const { nextState, error } = applyDonkeyPlayCard(prev, localPlayerId, card.id);
        if (error) {
          soundFx.playPenalty();
          return prev;
        }
        if (nextState.gameState === 'GAME_OVER') {
          if (
            nextState.lastCompletedTrick?.outcome === 'THULLA_PICKUP' &&
            nextState.lastCompletedTrick?.id !== prev.lastCompletedTrick?.id
          ) {
            soundFx.playCuttingCardStrike();
          }
          soundFx.playWin();
        } else if (
          nextState.lastCompletedTrick?.outcome === 'THULLA_PICKUP' &&
          nextState.lastCompletedTrick?.id !== prev.lastCompletedTrick?.id
        ) {
          soundFx.playCuttingCardStrike();
        } else if (
          nextState.lastCompletedTrick?.outcome === 'CLEAN_DISCARD' &&
          nextState.lastCompletedTrick?.id !== prev.lastCompletedTrick?.id
        ) {
          soundFx.playCardSelect();
        }
        return nextState;
      });
    } else if (screenMode === 'ONLINE_GAME' && socketRef.current) {
      socketRef.current.emit('donkey:play_card', {
        roomId: engineState.roomId,
        playerId: localPlayerId,
        cardId: card.id,
      });
    }
  };

  const handleCopyInviteCode = () => {
    if (!engineState) return;
    soundFx.playButton();
    navigator.clipboard.writeText(engineState.roomId);
    setCopiedRoomId(true);
    setTimeout(() => setCopiedRoomId(false), 2000);
  };

  const handleSendDonkeyChatMessage = (text: string) => {
    const clean = text.trim().slice(0, 120);
    if (!clean || !engineState) return;
    if (
      (screenMode === 'ONLINE_GAME' || screenMode === 'ONLINE_LOBBY') &&
      socketRef.current
    ) {
      socketRef.current.emit('donkey:chat', {
        roomId: engineState.roomId,
        playerId: localPlayerId,
        text: clean,
      });
      return;
    }
    setEngineState(prev =>
      prev
        ? {
            ...prev,
            chat: [
              ...prev.chat.slice(-29),
              {
                id: `dm_msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                senderId: localPlayerId,
                senderName: playerName || 'Hero Player',
                text: clean,
                timestamp: Date.now(),
              },
            ],
          }
        : prev
    );

    const seatedBots = engineState.players.filter(p => p.isBot);
    if (seatedBots.length > 0) {
      if (botChatReplyTimerRef.current) {
        window.clearTimeout(botChatReplyTimerRef.current);
      }
      const reply = buildBotChatReply(
        'DONKEY',
        clean,
        seatedBots.map(b => b.name)
      );
      const botPlayer = seatedBots.find(b => b.name === reply.senderName) || seatedBots[0];
      const delayMs = 1100 + Math.floor(Math.random() * 400);
      botChatReplyTimerRef.current = window.setTimeout(() => {
        botChatReplyTimerRef.current = null;
        setEngineState(prev =>
          prev
            ? {
                ...prev,
                chat: [
                  ...prev.chat.slice(-29),
                  {
                    id: `dm_bot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                    senderId: botPlayer.id,
                    senderName: botPlayer.name,
                    text: reply.text,
                    timestamp: Date.now(),
                  },
                ],
              }
            : prev
        );
        soundFx.playButton();
      }, delayMs);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    handleSendDonkeyChatMessage(chatInput.trim());
    setChatInput('');
  };

  const handleLeaveToSetup = () => {
    soundFx.playButton();
    if (soloTimerRef.current) {
      clearTimeout(soloTimerRef.current);
      soloTimerRef.current = null;
    }
    if (botChatReplyTimerRef.current) {
      window.clearTimeout(botChatReplyTimerRef.current);
      botChatReplyTimerRef.current = null;
    }
    if (
      (screenMode === 'ONLINE_LOBBY' || screenMode === 'ONLINE_GAME') &&
      engineState &&
      socketRef.current
    ) {
      socketRef.current.emit('donkey:leave_room', {
        roomId: engineState.roomId,
        playerId: localPlayerId,
      });
      socketRef.current.emit('donkey:list_rooms');
    }
    setShowSettingsModal(false);
    setDisplayedCompletedTrick(null);
    setEngineState(null);
    setScreenMode('SETUP');
  };

  // Mobile Back Button handling for Donkey Clash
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
    if (showCardThemeModal) {
      setShowCardThemeModal(false);
      return;
    }
    if (showBeginnersGuide) {
      setShowBeginnersGuide(false);
      return;
    }
    if (showChatDrawer) {
      setShowChatDrawer(false);
      return;
    }
    if (
      (screenMode === 'SOLO_GAME' || screenMode === 'ONLINE_GAME') &&
      engineState?.gameState === 'PLAYING'
    ) {
      soundFx.playButton();
      setShowSettingsModal(true);
      return;
    }
    if (screenMode !== 'SETUP') {
      handleLeaveToSetup();
      return;
    }
    // From Donkey Clash Setup/Lobby -> Return to Home Page (HUB)
    soundFx.playButton();
    onBackToHub();
  });

  // ============================================================================
  // DERIVED GAMEPLAY DATA
  // ============================================================================
  const myPlayer = useMemo(() => {
    if (!engineState) return null;
    return engineState.players.find(p => p.id === localPlayerId) || engineState.players[0] || null;
  }, [engineState, localPlayerId]);

  const mySortedHand = useMemo(() => {
    if (!myPlayer) return [];
    return sortDonkeyHand(myPlayer.hand || []);
  }, [myPlayer]);

  const myLegalCardIds = useMemo(() => {
    if (!engineState || !myPlayer || engineState.gameState !== 'PLAYING') return new Set<string>();
    return getLegalCardIdsForPlayer(engineState, myPlayer);
  }, [engineState, myPlayer]);

  const isMyTurn = useMemo(() => {
    if (!engineState || !myPlayer || engineState.gameState !== 'PLAYING') return false;
    if (isDonkeyCardInTransit) return false;
    // Wait until completed trick finishes displaying before prompting human turn
    if (displayedCompletedTrick && engineState.currentTrick.length === 0) return false;
    return engineState.players[engineState.currentTurnIndex]?.id === myPlayer.id;
  }, [engineState, myPlayer, displayedCompletedTrick, isDonkeyCardInTransit]);

  const suitCounts = useMemo(() => {
    const counts: Record<DonkeySuit, number> = {
      spades: 0,
      hearts: 0,
      diamonds: 0,
      clubs: 0,
    };
    for (const c of mySortedHand) {
      counts[c.suit] = (counts[c.suit] || 0) + 1;
    }
    return counts;
  }, [mySortedHand]);

  // Rotate opponents clockwise starting from the player sitting immediately after `myPlayer`
  const orderedOpponents = useMemo(() => {
    if (!engineState || !myPlayer) return [];
    const myIdx = engineState.players.findIndex(p => p.id === myPlayer.id);
    if (myIdx === -1) return [];
    const rotated: Array<{ player: DonkeyPlayer; seatNumber: number; globalIdx: number }> = [];
    const total = engineState.players.length;
    for (let offset = 1; offset < total; offset++) {
      const idx = (myIdx + offset) % total;
      rotated.push({
        player: engineState.players[idx],
        seatNumber: idx + 1,
        globalIdx: idx,
      });
    }
    return rotated;
  }, [engineState, myPlayer]);

  const getAvatarInfo = (avatarId: string) => {
    return DONKEY_AVATARS.find(a => a.id === avatarId) || DONKEY_AVATARS[0];
  };

  // Active trick plays to render in the center of the table:
  // Either the live in-progress `currentTrick`, OR the `displayedCompletedTrick` for 2.2s after a trick finishes!
  const visibleTrickPlays = useMemo(() => {
    if (!engineState) return [];
    if (engineState.currentTrick.length > 0) {
      return engineState.currentTrick;
    }
    if (displayedCompletedTrick) {
      return displayedCompletedTrick.plays;
    }
    return [];
  }, [engineState, displayedCompletedTrick]);

  // Trigger smooth 360ms card flight to exact trick slot (local + AI + remote) and lock board until landing
  useLayoutEffect(() => {
    if (screenMode === 'SETUP' || !engineState || engineState.gameState === 'LOBBY') {
      seenDonkeyPlayKeysRef.current.clear();
      donkeyFlightRoundRef.current = null;
      donkeyLocalOriginRef.current = null;
      for (const t of donkeyTimersRef.current) clearTimeout(t);
      donkeyTimersRef.current = [];
      setDonkeyInTransitIds([]);
      setDonkeyTransitActorIndex(null);
      setDonkeyFlights([]);
      return;
    }

    const roundTag = `${engineState.roomId}_${engineState.roundNumber}`;
    if (donkeyFlightRoundRef.current !== roundTag) {
      donkeyFlightRoundRef.current = roundTag;
      seenDonkeyPlayKeysRef.current.clear();
      // If resuming mid-trick with existing cards already on table, seed them so they don't replay
      if (visibleTrickPlays.length > 1) {
        for (const existingPlay of visibleTrickPlays) {
          seenDonkeyPlayKeysRef.current.add(
            `${roundTag}_${existingPlay.playerId}_${existingPlay.card.id}`
          );
        }
        return;
      }
    }

    if (visibleTrickPlays.length === 0) {
      seenDonkeyPlayKeysRef.current.clear();
      return;
    }

    const newPlays = visibleTrickPlays.filter(
      play => !seenDonkeyPlayKeysRef.current.has(`${roundTag}_${play.playerId}_${play.card.id}`)
    );

    if (newPlays.length === 0) return;

    const createdFlights: DonkeyPendingFlight[] = [];
    const newTransitCardIds: string[] = [];
    let latestActorIdx: number | null = null;
    let hasOpponentFlip = false;

    for (const play of newPlays) {
      const key = `${roundTag}_${play.playerId}_${play.card.id}`;
      seenDonkeyPlayKeysRef.current.add(key);

      const isMe = Boolean(myPlayer && play.playerId === myPlayer.id);
      if (!isMe) hasOpponentFlip = true;
      const actorIdx = engineState.players.findIndex(p => p.id === play.playerId);
      if (actorIdx >= 0) latestActorIdx = actorIdx;

      const savedOrigin =
        isMe &&
        donkeyLocalOriginRef.current &&
        donkeyLocalOriginRef.current.cardId === play.card.id &&
        Date.now() - donkeyLocalOriginRef.current.ts < 8000
          ? { x: donkeyLocalOriginRef.current.x, y: donkeyLocalOriginRef.current.y }
          : null;
      if (savedOrigin) donkeyLocalOriginRef.current = null;

      const coords = measureCardFlightCoords(
        [`[data-card-seat="${play.playerId}"]`],
        [`[data-donkey-trick-slot="${play.card.id}"]`, '[data-card-target="donkey-table"]'],
        isMe ? 'bottom' : 'top',
        savedOrigin
      );

      const flightId = `donkey-fly-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      newTransitCardIds.push(play.card.id);
      createdFlights.push({
        id: flightId,
        ...coords,
        isLocalPlayer: isMe,
        card: play.card,
        isThulla: Boolean(play.isThulla),
      });

      const landTimer = window.setTimeout(() => {
        setDonkeyFlights(prev => prev.filter(item => item.id !== flightId));
        setDonkeyInTransitIds(prev => {
          const next = prev.filter(id => id !== play.card.id);
          if (next.length === 0) {
            setDonkeyTransitActorIndex(null);
          }
          return next;
        });
      }, CARD_FLIGHT_DURATION_MS);
      donkeyTimersRef.current.push(landTimer);
    }

    if (createdFlights.length > 0) {
      if (latestActorIdx !== null) {
        setDonkeyTransitActorIndex(latestActorIdx);
      }
      setDonkeyInTransitIds(prev => [...prev, ...newTransitCardIds]);
      setDonkeyFlights(prev => [...prev.slice(-3), ...createdFlights]);

      soundFx.playCardFlight(hasOpponentFlip);
      const sfxTimer = window.setTimeout(() => {
        soundFx.playCardLand();
      }, CARD_FLIGHT_DURATION_MS - 25);
      donkeyTimersRef.current.push(sfxTimer);
    }
  }, [
    screenMode,
    engineState?.roomId,
    engineState?.roundNumber,
    engineState?.gameState,
    engineState?.players,
    visibleTrickPlays,
    myPlayer?.id,
  ]);

  // ============================================================================
  // RENDER HELPERS: SETTINGS MODAL & RULES MODAL
  // ============================================================================
  const renderSettingsModal = () => {
    if (!showSettingsModal) return null;
    return (
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md ${
          isClassic ? '' : 'animate-fade-in'
        }`}
        onClick={() => setShowSettingsModal(false)}
      >
        <div
          onClick={e => e.stopPropagation()}
          className={`w-full max-w-md p-5 sm:p-6 ${
            isClassic
              ? 'bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-100'
              : 'bg-white border-4 border-slate-950 rounded-3xl comic-shadow-lg text-slate-950 animate-pop'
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
              <h3
                className={
                  isClassic
                    ? 'font-extrabold text-lg text-white'
                    : 'font-comic text-2xl text-slate-950'
                }
              >
                DONKEY CLASH SETTINGS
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

          <div className="space-y-2.5">
            {/* 1. Theme Switcher (2D Classic vs 3D Comic) */}
            <div
              className={`p-3 rounded-2xl ${
                isClassic
                  ? 'bg-slate-800/90 border border-slate-700'
                  : 'bg-amber-50 border-2 border-slate-950'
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
                    setVisualMode('classic');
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
                    setVisualMode('comic');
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
              onClick={toggleSound}
              className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                isClassic
                  ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-slate-950'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {soundEnabled ? (
                  <Volume2 className="w-5 h-5 text-emerald-500" />
                ) : (
                  <VolumeX className="w-5 h-5 text-rose-500" />
                )}
                <span className="font-bold text-sm">Sound Effects (SFX)</span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                  soundEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 text-rose-500'
                }`}
              >
                {soundEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            {/* 2b. In-Game Chat Toggle */}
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
                  <MessageSquare className="w-5 h-5 text-emerald-500" />
                ) : (
                  <MessageSquareOff className="w-5 h-5 text-rose-500" />
                )}
                <span className="font-bold text-sm">In-Game Chat &amp; Emojis</span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                  chatEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 text-rose-500'
                }`}
              >
                {chatEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
            )}

            {/* 3. How to Play / Rules */}
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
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
                <span className="font-bold text-sm">How to Play &amp; Card Guide</span>
              </div>
              <span className="text-xs font-bold underline">View Rules</span>
            </button>

            {/* 3b. Cards Theme (Comic Mode Only) */}
            {!isClassic && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setShowSettingsModal(false);
                  setShowCardThemeModal(true);
                }}
                className="w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition bg-gradient-to-r from-purple-900/80 via-[#261345] to-indigo-950/80 hover:from-purple-800 hover:to-indigo-900 border-2 border-purple-400 text-purple-100 shadow"
              >
                <div className="flex items-center gap-2.5">
                  <Palette className="w-5 h-5 text-amber-300 shrink-0" />
                  <div className="text-left">
                    <span className="font-bold text-sm text-white block leading-tight">
                      Cards Theme (Comic Mode)
                    </span>
                    <span className="text-xs text-amber-300 font-comic leading-tight">
                      {DONKEY_CARD_THEMES[cardsTheme].name}
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-xl text-xs font-black uppercase bg-amber-400 text-slate-950 shrink-0 shadow">
                  Change
                </span>
              </button>
            )}

            {/* 4. Share / APK Install */}
            {handleShareModalOpen && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setShowSettingsModal(false);
                  handleShareModalOpen();
                }}
                className="w-full p-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-slate-950 font-extrabold text-sm flex items-center justify-between cursor-pointer shadow"
              >
                <div className="flex items-center gap-2.5">
                  <Share2 className="w-5 h-5" />
                  <span>Share Link / Install APK</span>
                </div>
                <span className="text-xs font-black uppercase bg-black/15 px-2 py-0.5 rounded">
                  4-in-1
                </span>
              </button>
            )}

            {/* 5. Active Match Controls (Resume, Save & Exit, Restart Match & Return to Game Lobby) */}
            {screenMode !== 'SETUP' && (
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

                {screenMode === 'SOLO_GAME' && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setShowSettingsModal(false);
                      handleSaveAndExitDonkey();
                    }}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider border-2 border-slate-950 shadow flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save &amp; Exit (Resume Later)</span>
                  </button>
                )}

                <div
                  className={`grid ${
                    screenMode === 'SOLO_GAME' ? 'grid-cols-2' : 'grid-cols-1'
                  } gap-2`}
                >
                  {screenMode === 'SOLO_GAME' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSettingsModal(false);
                        handleRestartSoloRound();
                      }}
                      className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Restart Match</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsModal(false);
                      if (screenMode === 'SOLO_GAME') {
                        handleSaveAndExitDonkey();
                      } else {
                        handleLeaveToSetup();
                      }
                    }}
                    className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Game Lobby</span>
                  </button>
                </div>
              </div>
            )}

            {/* 6. Back to Games Hub */}
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setShowSettingsModal(false);
                if (screenMode === 'SOLO_GAME') {
                  handleSaveAndExitDonkey();
                } else if (screenMode !== 'SETUP') {
                  handleLeaveToSetup();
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
    );
  };

  const renderRulesModal = () => {
    if (!showRulesModal) return null;
    return (
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md ${
          isClassic ? '' : 'animate-fade-in'
        }`}
      >
        <div className="relative w-full max-w-lg bg-[#18112c] border-2 border-amber-400 rounded-3xl p-5 sm:p-6 text-slate-100 shadow-2xl max-h-[88vh] overflow-y-auto">
          <button
            type="button"
            onClick={() => setShowRulesModal(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5 mb-4">
            <span className="text-3xl">🫏👑</span>
            <div>
              <h2 className="font-comic text-2xl sm:text-3xl text-amber-300 tracking-wide">
                DONKEY CLASH RULES
              </h2>
              <p className="text-xs text-purple-300 font-semibold">
                52-Card Trick &amp; Cutting Card Shedding Game (3–6 Players)
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
            <div className="p-3 rounded-2xl bg-[#22183d] border border-purple-500/30">
              <div className="font-extrabold text-amber-300 mb-1">1. Deal &amp; First Lead (Ace of Spades ♠)</div>
              All 52 cards are dealt clockwise. The player holding the{' '}
              <strong className="text-white">Ace of Spades (A♠)</strong> must start the round by playing it face-up.
            </div>

            <div className="p-3 rounded-2xl bg-[#22183d] border border-purple-500/30">
              <div className="font-extrabold text-emerald-300 mb-1">2. Following Suit (Clean Trick)</div>
              Turns move clockwise around active players. You <strong className="text-white">must follow the led suit</strong>{' '}
              if you hold any card of that suit. If everyone follows suit, all trick cards are discarded out of the game and the highest card of the led suit leads the next trick!
            </div>

            <div className="p-3 rounded-2xl bg-rose-950/60 border border-rose-500/40">
              <div className="font-extrabold text-rose-300 mb-1">3. Cutting Card (Off-Suit Penalty!)</div>
              If you have <strong className="text-white">no cards of the led suit</strong>, you may play any card from another suit — called a{' '}
              <strong className="text-rose-300">Cutting Card</strong>! Playing a Cutting Card immediately halts the trick, and the player who laid the{' '}
              <strong className="text-amber-300">highest card of the led suit</strong> must pick up the entire pile into their hand!
            </div>

            <div className="p-3 rounded-2xl bg-[#22183d] border border-purple-500/30">
              <div className="font-extrabold text-amber-300 mb-1">4. Going Safe vs. The Donkey 🫏</div>
              As soon as your hand reaches <strong className="text-emerald-300">0 cards</strong>, you are{' '}
              <strong className="text-emerald-300">SAFE</strong>! The last player remaining with cards is crowned{' '}
              <strong className="text-rose-400">THE DONKEY 🫏</strong>!
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRulesModal(false)}
            className="mt-5 w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg cursor-pointer"
          >
            Got It — Let&apos;s Play!
          </button>
        </div>
      </div>
    );
  };

  const renderCardThemeModal = () => {
    if (!showCardThemeModal || isClassic) return null;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/90 backdrop-blur-md overflow-y-auto"
        onClick={() => setShowCardThemeModal(false)}
      >
        <div
          onClick={e => e.stopPropagation()}
          className="relative w-full max-w-3xl rounded-3xl overflow-hidden bg-[#180f33] border-4 border-amber-400 p-4 sm:p-6 shadow-2xl flex flex-col max-h-[92vh]"
        >
          {/* Top-Right Close Button */}
          <button
            type="button"
            onClick={() => setShowCardThemeModal(false)}
            className="absolute top-3.5 right-3.5 p-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-600 transition cursor-pointer z-30"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Modal Header */}
          <div className="flex items-center gap-3 pb-3 mb-4 border-b border-purple-500/30 pr-12">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 text-white flex items-center justify-center shadow-md shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-comic text-xl sm:text-2xl text-amber-300 tracking-wide">
                  CARDS THEME PREFERENCE
                </h2>
                <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-purple-500/30 text-purple-200 border border-purple-400/40">
                  Comic Mode
                </span>
              </div>
              <p className="text-xs text-purple-300">
                Choose what playing cards artwork deck you want to play with in Donkey Clash.
              </p>
            </div>
          </div>

          {/* 4 Original Theme Option Cards (Neon Foil 3D, Midnight Manor, Mood Squad, Gadget Agents) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 overflow-y-auto pr-1 pb-2 flex-1">
            {/* 1. Neon Foil 3D */}
            <div
              onClick={() => handleSelectCardsTheme('default')}
              className={`rounded-2xl p-3.5 flex flex-col justify-between border-2 transition cursor-pointer ${
                cardsTheme === 'default'
                  ? 'bg-gradient-to-b from-[#172033] to-[#0a0f1d] border-sky-400 ring-2 ring-sky-400/50 shadow-xl'
                  : 'bg-[#101422] border-slate-700 hover:border-slate-500'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    Standard Deck
                  </span>
                  {cardsTheme === 'default' && (
                    <span className="flex items-center gap-1 text-[10px] font-black text-sky-400">
                      <Check className="w-3.5 h-3.5" /> SELECTED
                    </span>
                  )}
                </div>

                <div className="font-comic text-lg text-white mb-1">
                  Neon Foil 3D
                </div>
                <p className="text-[11px] text-slate-300 leading-snug mb-2.5">
                  Sleek metallic neon foil cards with cybernetic bevels, dynamic lighting &amp; holographic sheen.
                </p>

                {/* Visual Preview */}
                <div className="h-24 rounded-xl bg-slate-950/80 border border-slate-800 p-2 flex items-center justify-center gap-3">
                  <div className="w-12 h-18 rounded-lg bg-gradient-to-br from-[#1e2638] via-[#0e131d] to-[#05070c] border border-sky-400/80 p-1 flex flex-col justify-between shadow-md">
                    <span className="text-[10px] font-black text-sky-400">A♠</span>
                    <span className="text-lg text-center text-sky-300">♠</span>
                    <span className="text-[7px] font-extrabold text-right text-sky-400">FOIL</span>
                  </div>
                  <div className="w-12 h-18 rounded-lg bg-gradient-to-br from-[#2a1320] via-[#15070f] to-[#070205] border border-rose-400/80 p-1 flex flex-col justify-between shadow-md">
                    <span className="text-[10px] font-black text-rose-400">K♥</span>
                    <span className="text-lg text-center text-rose-400">♥</span>
                    <span className="text-[7px] font-extrabold text-right text-rose-400">FOIL</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectCardsTheme('default');
                }}
                className={`mt-3 w-full py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition ${
                  cardsTheme === 'default'
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {cardsTheme === 'default' ? '✓ Active Theme' : 'Select Theme'}
              </button>
            </div>

            {/* 2. Midnight Manor (Original Gothic Castle Deck) */}
            <div
              onClick={() => handleSelectCardsTheme('midnight_manor')}
              className={`rounded-2xl p-3.5 flex flex-col justify-between border-2 transition cursor-pointer ${
                cardsTheme === 'midnight_manor'
                  ? 'bg-gradient-to-b from-[#2e1247] to-[#140622] border-purple-400 ring-2 ring-purple-400/50 shadow-xl'
                  : 'bg-[#150926] border-purple-900/60 hover:border-purple-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-purple-500/20 text-purple-200 border border-purple-400/30">
                    Gothic Castle Deck
                  </span>
                  {cardsTheme === 'midnight_manor' && (
                    <span className="flex items-center gap-1 text-[10px] font-black text-purple-300">
                      <Check className="w-3.5 h-3.5" /> SELECTED
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 mb-1">
                  <span className="w-8 h-8 rounded-lg bg-purple-950 border border-purple-400/60 flex items-center justify-center text-lg shadow">
                    🦇
                  </span>
                  <div className="font-comic text-lg text-amber-300 leading-tight">
                    Midnight Manor
                  </div>
                </div>
                <p className="text-[11px] text-purple-200 leading-snug mb-2.5">
                  Nocturne (A), Lord Fang (K), Velvet (Q), Phantom (J), Howler (5) &amp; Pip Bat (2) on amethyst cards!
                </p>

                {/* Original Vector Preview */}
                <div className="h-24 rounded-xl bg-slate-950/90 border border-purple-500/40 p-2 flex items-center justify-center gap-2.5">
                  {[
                    { r: 'A♠', icon: '🧛', name: 'Noctis', red: false },
                    { r: 'K♥', icon: '👑', name: 'Fang', red: true },
                    { r: '2♣', icon: '🦇', name: 'Pip', red: false },
                  ].map(sample => (
                    <div
                      key={sample.r}
                      className="w-13 h-19 rounded-lg bg-gradient-to-b from-[#faf5ff] to-[#e9d5ff] border-2 border-purple-400 p-1 flex flex-col justify-between shadow-md overflow-hidden"
                    >
                      <span className={`text-[9px] font-serif font-black leading-none ${sample.red ? 'text-[#d91b24]' : 'text-[#0f141c]'}`}>
                        {sample.r}
                      </span>
                      <div className="w-6 h-6 mx-auto rounded-full bg-gradient-to-br from-[#3b0764] to-[#1e1b4b] flex items-center justify-center text-xs shadow-inner shrink-0">
                        {sample.icon}
                      </div>
                      <span className="w-full text-[6px] font-black text-center text-purple-950 truncate leading-none">
                        {sample.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectCardsTheme('midnight_manor');
                }}
                className={`mt-3 w-full py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition ${
                  cardsTheme === 'midnight_manor'
                    ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow'
                    : 'bg-purple-950/70 text-purple-200 hover:bg-purple-900 border border-purple-500/40'
                }`}
              >
                {cardsTheme === 'midnight_manor' ? '✓ Active Theme' : 'Select Theme'}
              </button>
            </div>

            {/* 3. Mood Squad (Original Prism Orbs Deck) */}
            <div
              onClick={() => handleSelectCardsTheme('mood_squad')}
              className={`rounded-2xl p-3.5 flex flex-col justify-between border-2 transition cursor-pointer ${
                cardsTheme === 'mood_squad'
                  ? 'bg-gradient-to-b from-[#1e295b] to-[#0d132e] border-amber-400 ring-2 ring-amber-400/50 shadow-xl'
                  : 'bg-[#101736] border-indigo-900/60 hover:border-amber-400/70'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-400/30">
                    Prism Orbs Deck
                  </span>
                  {cardsTheme === 'mood_squad' && (
                    <span className="flex items-center gap-1 text-[10px] font-black text-amber-300">
                      <Check className="w-3.5 h-3.5" /> SELECTED
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 mb-1">
                  <span className="w-8 h-8 rounded-lg bg-indigo-950 border border-amber-400/60 flex items-center justify-center text-lg shadow">
                    ✨
                  </span>
                  <div className="font-comic text-lg text-yellow-300 leading-tight">
                    Mood Squad
                  </div>
                </div>
                <p className="text-[11px] text-indigo-200 leading-snug mb-2.5">
                  Sunbeam (A), Daydream (Q), Bolt (5), Zest (4), Ember (3) &amp; Raindrop (2) in vibrant prism frames!
                </p>

                {/* Original Vector Preview */}
                <div className="h-24 rounded-xl bg-slate-950/90 border border-amber-500/40 p-2 flex items-center justify-center gap-2.5">
                  {[
                    { r: 'A♦', icon: '☀️', name: 'Sunny', red: true },
                    { r: '3♥', icon: '🔥', name: 'Ember', red: true },
                    { r: '2♠', icon: '💧', name: 'Rainy', red: false },
                  ].map(sample => (
                    <div
                      key={sample.r}
                      className="w-13 h-19 rounded-lg bg-gradient-to-b from-[#fffef5] to-[#fde68a] border-2 border-amber-400 p-1 flex flex-col justify-between shadow-md overflow-hidden"
                    >
                      <span className={`text-[9px] font-serif font-black leading-none ${sample.red ? 'text-[#d91b24]' : 'text-[#0f141c]'}`}>
                        {sample.r}
                      </span>
                      <div className="w-6 h-6 mx-auto rounded-full bg-gradient-to-br from-[#1d4ed8] via-[#7c3aed] to-[#db2777] flex items-center justify-center text-xs shadow-inner shrink-0">
                        {sample.icon}
                      </div>
                      <span className="w-full text-[6px] font-black text-center text-indigo-950 truncate leading-none">
                        {sample.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectCardsTheme('mood_squad');
                }}
                className={`mt-3 w-full py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition ${
                  cardsTheme === 'mood_squad'
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow font-black'
                    : 'bg-indigo-950/70 text-amber-200 hover:bg-indigo-900 border border-amber-500/40'
                }`}
              >
                {cardsTheme === 'mood_squad' ? '✓ Active Theme' : 'Select Theme'}
              </button>
            </div>

            {/* 4. Gadget Agents (Original Secret Spy Deck) */}
            <div
              onClick={() => handleSelectCardsTheme('gadget_agents')}
              className={`rounded-2xl p-3.5 flex flex-col justify-between border-2 transition cursor-pointer ${
                cardsTheme === 'gadget_agents'
                  ? 'bg-gradient-to-b from-[#33280a] to-[#171204] border-yellow-400 ring-2 ring-yellow-400/50 shadow-xl'
                  : 'bg-[#191406] border-yellow-900/60 hover:border-yellow-500'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-yellow-500/20 text-yellow-300 border border-yellow-400/30">
                    Secret Spy Deck
                  </span>
                  {cardsTheme === 'gadget_agents' && (
                    <span className="flex items-center gap-1 text-[10px] font-black text-yellow-400">
                      <Check className="w-3.5 h-3.5" /> SELECTED
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 mb-1">
                  <span className="w-8 h-8 rounded-lg bg-slate-950 border border-yellow-400/60 flex items-center justify-center text-lg shadow">
                    🕶️
                  </span>
                  <div className="font-comic text-lg text-yellow-400 leading-tight">
                    Gadget Agents
                  </div>
                </div>
                <p className="text-[11px] text-amber-100 leading-snug mb-2.5">
                  Agent Nova (A), Boss Gear (K), Jetpack (J), Turbo Pup (7), Prof. Fizz (5) &amp; Gizmo (2) in gold spy frames!
                </p>

                {/* Original Vector Preview */}
                <div className="h-24 rounded-xl bg-slate-950/90 border border-yellow-500/40 p-2 flex items-center justify-center gap-2.5">
                  {[
                    { r: 'A♠', icon: '🕶️', name: 'Nova', red: false },
                    { r: 'J♥', icon: '🚀', name: 'Jet', red: true },
                    { r: '2♣', icon: '⚙️', name: 'Gizmo', red: false },
                  ].map(sample => (
                    <div
                      key={sample.r}
                      className="w-13 h-19 rounded-lg bg-gradient-to-b from-[#fefce8] to-[#fde047] border-2 border-slate-950 p-1 flex flex-col justify-between shadow-md overflow-hidden"
                    >
                      <span className={`text-[9px] font-serif font-black leading-none ${sample.red ? 'text-[#d91b24]' : 'text-[#0f141c]'}`}>
                        {sample.r}
                      </span>
                      <div className="w-6 h-6 mx-auto rounded-full bg-gradient-to-br from-[#0f172a] to-[#334155] flex items-center justify-center text-xs shadow-inner shrink-0">
                        {sample.icon}
                      </div>
                      <span className="w-full text-[6px] font-black text-center text-slate-950 truncate leading-none">
                        {sample.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectCardsTheme('gadget_agents');
                }}
                className={`mt-3 w-full py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition ${
                  cardsTheme === 'gadget_agents'
                    ? 'bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-950 shadow font-black'
                    : 'bg-yellow-950/70 text-yellow-200 hover:bg-yellow-900 border border-yellow-500/40'
                }`}
              >
                {cardsTheme === 'gadget_agents' ? '✓ Active Theme' : 'Select Theme'}
              </button>
            </div>
          </div>

          {/* Footer Bar */}
          <div className="mt-4 pt-3 border-t border-purple-500/30 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-purple-300 flex items-center gap-1.5">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Theme preference is saved automatically for Donkey Clash in Comic Mode.</span>
            </div>
            <button
              type="button"
              onClick={() => setShowCardThemeModal(false)}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg cursor-pointer transition active:scale-95"
            >
              Done — Play Match
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // 3D ANIMATED "YOU'RE THE DONKEY!" LOSER SHOWCASE (AT GAME OVER)
  // Renders the generated 3D animation (/assets/donkey-loser-3d.gif) with 3D
  // motion, dynamically filling the bottom golden "DONKEY:" name box and the
  // held Donkey playing card with the losing player's name, plus real donkey sound!
  // ============================================================================
  const renderDonkeyLoserShowcase = (
    loserName: string,
    loserAvatarImg?: string,
    compact = false
  ) => {
    const cleanLoserName = (loserName || 'PLAYER').trim().toUpperCase();
    return (
      <div className="w-full flex flex-col items-center space-y-2">
        <style>{`
          @keyframes donkey3dCardRock {
            0%, 100% {
              transform: perspective(850px) rotateY(-7deg) rotateX(4deg) translateY(0px) scale(1);
            }
            25% {
              transform: perspective(850px) rotateY(6deg) rotateX(-3deg) translateY(-4px) scale(1.015);
            }
            50% {
              transform: perspective(850px) rotateY(8deg) rotateX(5deg) translateY(-2px) scale(1.025);
            }
            75% {
              transform: perspective(850px) rotateY(-5deg) rotateX(-4deg) translateY(-5px) scale(1.01);
            }
          }
          @keyframes donkeyHoloSweep {
            0% { transform: translateX(-130%) skewX(-22deg); }
            55%, 100% { transform: translateX(230%) skewX(-22deg); }
          }
          @keyframes donkeyLaughPulse {
            0%, 100% { transform: scale(1) rotate(-6deg); }
            50% { transform: scale(1.12) rotate(4deg); }
          }
          @keyframes donkeyHeldCardWobble {
            0%, 100% { transform: rotate(-14deg) scale(1); }
            50% { transform: rotate(-10deg) scale(1.08); }
          }
          @keyframes donkeyNameStampIn {
            0% { transform: scale(0.35); opacity: 0; }
            65% { transform: scale(1.12); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
          }
        `}</style>

        {/* 3D Animated Card Scene Container */}
        <div
          onClick={() => soundFx.playDonkeyHeeHaw()}
          title="Click to replay real Donkey HEE-HAW sound!"
          style={{
            animation: 'donkey3dCardRock 3.4s ease-in-out infinite',
            transformStyle: 'preserve-3d',
            boxShadow:
              '0 10px 0 #78350f, 0 16px 0 #090314, 0 22px 42px rgba(0,0,0,0.92), 0 0 32px rgba(245,158,11,0.45)',
          }}
          className={`relative w-full ${
            compact ? 'max-w-[360px]' : 'max-w-[420px]'
          } aspect-[4/3] rounded-2xl overflow-hidden border-[3.5px] border-amber-400 bg-[#140a29] cursor-pointer select-none group`}
        >
          {/* Generated 3D Animation GIF */}
          <img
            src="./assets/donkey-loser-3d.gif"
            alt={`${cleanLoserName} is The Donkey!`}
            className="w-full h-full object-cover"
          />

          {/* Holographic 3D Light Sweep Overlay */}
          <div
            style={{ animation: 'donkeyHoloSweep 3.2s ease-in-out infinite' }}
            className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-amber-200/30 to-transparent z-10"
          />

          {/* Floating 3D "HEE-HAW! 🫏" Laughing Callout Badge (Top-Left) */}
          <div
            style={{ animation: 'donkeyLaughPulse 1.5s ease-in-out infinite' }}
            className="pointer-events-none absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400 border-2 border-slate-950 text-slate-950 font-comic text-xs sm:text-sm tracking-wider shadow-[0_3px_0_#000]"
          >
            😂 HEE-HAW! 🫏
          </div>

          {/* Replay Real Donkey Sound Button (Top-Right Corner on Card) */}
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              soundFx.playDonkeyHeeHaw();
            }}
            className="absolute top-2.5 right-2.5 z-30 px-2.5 py-1 rounded-full bg-rose-600/95 hover:bg-rose-500 border-2 border-amber-200 text-white font-black text-[10px] uppercase tracking-wider shadow-lg flex items-center gap-1 cursor-pointer active:scale-95"
          >
            <Volume2 className="w-3.5 h-3.5 animate-bounce" />
            <span>HEE-HAW!</span>
          </button>

          {/* Loser Name Overlaid Directly on the Held "DONKEY" Playing Card in Her Hand */}
          <div
            style={{
              left: '43.5%',
              top: '63.5%',
              animation: 'donkeyHeldCardWobble 1.8s ease-in-out infinite',
            }}
            className="pointer-events-none absolute z-20 px-1.5 py-0.5 rounded bg-gradient-to-b from-amber-100 to-amber-300 border border-[#5c240a] shadow-[0_2px_4px_rgba(0,0,0,0.75)] max-w-[82px] sm:max-w-[96px]"
          >
            <span className="block font-comic text-[9px] sm:text-[11px] font-black text-[#881337] tracking-wider uppercase truncate leading-none text-center">
              {cleanLoserName}
            </span>
          </div>

          {/* Ornate Bottom Golden Scroll "DONKEY:" Name Box — Dynamically Filled When Player Loses */}
          <div
            style={{
              left: '50%',
              bottom: '6.2%',
              width: '50%',
              height: '11.5%',
            }}
            className="pointer-events-none absolute -translate-x-1/2 z-20 flex items-center justify-center px-2"
          >
            <div
              style={{ animation: 'donkeyNameStampIn 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
              className="w-full h-full rounded-lg flex items-center justify-center gap-1.5 px-2"
            >
              {loserAvatarImg && (
                <img
                  src={loserAvatarImg}
                  alt={cleanLoserName}
                  className="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover border-2 border-[#78350f] shrink-0 bg-slate-900 shadow"
                />
              )}
              <span
                style={{
                  textShadow: '0 1px 0 #fffbeb, 0 2px 4px rgba(120,53,15,0.45)',
                }}
                className="font-comic text-base sm:text-xl font-black text-[#7f1d1d] tracking-wider uppercase truncate leading-none"
              >
                {cleanLoserName}
              </span>
              <span className="text-sm sm:text-base leading-none shrink-0">🫏</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER CARD COMPONENT:
  // - CLASSIC MODE: Matte Jet-Black & Electric Blue/Ruby Foil Playing Cards
  //   (matching reference image, with ornate Court artwork & ZERO animations)
  // - COMIC MODE: Deep 3D Extruded Playing Cards with 3D perspective & bevels
  // ============================================================================
  const renderDonkeyCard = (
    card: DonkeyCard,
    options?: {
      onClick?: () => void;
      disabled?: boolean;
      isTableCard?: boolean;
      isLegalHighlight?: boolean;
      badgeText?: string;
      isCuttingCard?: boolean;
      isVictimHighestCard?: boolean;
      isLatestPlay?: boolean;
      compact?: boolean;
      ownerName?: string;
    }
  ) => {
    const style = SUIT_COLOR_STYLES[card.suit];
    const suitSymbol = SUIT_SYMBOLS[card.suit];
    const suitName = SUIT_NAMES[card.suit];
    const rankLabel = RANK_LABELS[card.rank];
    const compact = options?.compact ?? false;
    const isTableCard = options?.isTableCard ?? false;
    const isCourtCard = card.rank >= 11 && card.rank <= 13;
    const isAce = card.rank === 14;

    // ==========================================================================
    // CLASSIC VERSION: FLAT 2D TRADITIONAL WHITE PLAYING CARDS
    // Clean 2D white poker face + flat 2D border + ZERO 3D transforms/animations
    // ==========================================================================
    if (isClassic) {
      const isRedSuit = card.suit === 'hearts' || card.suit === 'diamonds';
      const realSuitColor = isRedSuit ? 'text-[#dc2626]' : 'text-[#1e1b4b]';
      const realInnerBorder = isRedSuit ? 'border-rose-200' : 'border-slate-200';

      const outerBorderClass = options?.isCuttingCard
        ? 'border-2 border-rose-600 ring-2 ring-rose-500'
        : options?.isVictimHighestCard
        ? 'border-2 border-amber-500 ring-2 ring-amber-400'
        : options?.isLatestPlay
        ? 'border-2 border-emerald-500 ring-2 ring-emerald-400/80'
        : options?.isLegalHighlight
        ? 'border-2 border-amber-500 ring-2 ring-sky-400 cursor-pointer'
        : isTableCard
        ? 'border-[1.5px] border-slate-400'
        : 'border-[1.5px] border-slate-300';

      return (
        <button
          key={`${card.id}_${options?.ownerName || 'hand'}`}
          type="button"
          onClick={options?.onClick}
          disabled={options?.disabled || isTableCard}
          className={`relative shrink-0 select-none rounded-lg bg-[#ffffff] ${outerBorderClass} ${
            compact
              ? 'w-[52px] h-[74px] sm:w-[62px] sm:h-[88px] p-1'
              : 'w-[56px] h-[80px] sm:w-[66px] sm:h-[94px] p-1 sm:p-1.5'
          } flex flex-col justify-between shadow-sm transition-none ${
            !isTableCard && options?.disabled && !options?.isLegalHighlight
              ? 'opacity-50 cursor-not-allowed'
              : 'opacity-100'
          }`}
        >
          {/* Flat 2D Inner Playing Card Frame */}
          <div
            className={`pointer-events-none absolute inset-1 rounded border ${realInnerBorder}`}
          />

          {/* Top-Left 2D Authentic Poker Index: Bold Rank + Suit Pip */}
          <div className="relative z-10 w-full flex items-start justify-between leading-none">
            <div className="flex flex-col items-center leading-none pl-0.5">
              <span
                className={`font-black tracking-tighter ${realSuitColor} ${
                  compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'
                } leading-none`}
              >
                {rankLabel}
              </span>
              <span
                className={`${realSuitColor} ${
                  compact ? 'text-[10px] sm:text-[11px]' : 'text-[10px] sm:text-xs'
                } leading-none mt-0.5`}
              >
                {suitSymbol}
              </span>
            </div>

            {options?.isLegalHighlight && !isTableCard && (
              <span
                className={`px-1 py-0.5 rounded text-[6.5px] font-black uppercase leading-none ${
                  options?.badgeText === 'CUTTING CARD'
                    ? 'bg-rose-600 text-white'
                    : 'bg-amber-400 text-slate-950'
                }`}
              >
                {options?.badgeText === 'CUTTING CARD' ? 'CUT' : 'PLAY'}
              </span>
            )}
          </div>

          {/* Flat 2D Center Playing Card Artwork */}
          <div className="relative z-10 flex flex-col items-center justify-center my-auto">
            {isCourtCard ? (
              <div
                className={`${
                  compact ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7 sm:w-8 sm:h-8'
                } rounded-md ${
                  isRedSuit
                    ? 'bg-rose-600 border border-rose-800'
                    : 'bg-slate-800 border border-slate-950'
                } flex flex-col items-center justify-center leading-none`}
              >
                <span className="text-[7px] leading-none">👑</span>
                <span className="text-white font-black text-[10px] sm:text-xs leading-none">
                  {rankLabel}
                  {suitSymbol}
                </span>
              </div>
            ) : isAce ? (
              <div
                className={`${
                  compact
                    ? 'w-6 h-6 text-sm sm:w-7 sm:h-7 sm:text-base'
                    : 'w-7 h-7 text-base sm:w-8 sm:h-8 sm:text-lg'
                } rounded-full ${style.badgeBg} flex items-center justify-center border border-amber-400`}
              >
                <span>{suitSymbol}</span>
              </div>
            ) : (
              <span
                className={`${realSuitColor} ${
                  compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-[26px]'
                } leading-none select-none`}
              >
                {suitSymbol}
              </span>
            )}
          </div>

          {/* Bottom-Right Inverted 2D Poker Index */}
          <div className="relative z-10 w-full flex items-end justify-end leading-none">
            <div className="flex flex-col items-center leading-none pr-0.5 rotate-180">
              <span
                className={`font-black tracking-tighter ${realSuitColor} ${
                  compact ? 'text-[10px] sm:text-[11px]' : 'text-[11px] sm:text-xs'
                } leading-none`}
              >
                {rankLabel}
              </span>
              <span
                className={`${realSuitColor} ${
                  compact ? 'text-[9px] sm:text-[10px]' : 'text-[9px] sm:text-[10px]'
                } leading-none mt-0.5`}
              >
                {suitSymbol}
              </span>
            </div>
          </div>

          {/* Static 2D Status Tags on Table Cards (No animations in Classic Mode) */}
          {options?.isCuttingCard && (
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-1 py-0.5 rounded bg-rose-600 border border-white text-[7px] font-black text-white uppercase">
              CUT CARD
            </div>
          )}
          {!options?.isCuttingCard && options?.isVictimHighestCard && (
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-1 py-0.5 rounded bg-amber-400 border border-slate-950 text-[7px] font-black text-slate-950 uppercase">
              HIGHEST
            </div>
          )}
          {!options?.isCuttingCard && !options?.isVictimHighestCard && options?.isLatestPlay && (
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-1 py-0.5 rounded bg-emerald-400 border border-slate-950 text-[7px] font-black text-slate-950 uppercase">
              PLAYED
            </div>
          )}

          {options?.ownerName && (
            <div
              className={`absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-full border text-[8px] sm:text-[9px] font-black z-20 ${
                options?.isCuttingCard
                  ? 'bg-rose-600 border-white text-white'
                  : options?.isVictimHighestCard
                  ? 'bg-amber-400 border-slate-950 text-slate-950'
                  : 'bg-slate-950 border-sky-400 text-sky-300'
              }`}
            >
              {options.ownerName}
            </div>
          )}
        </button>
      );
    }

    // ==========================================================================
    // DONKEY CLASH (COMIC VERSION): 3D METALLIC FOIL & ORIGINAL CUSTOM THEMES
    // Deep 3D multi-layered card-stock extrusion + 3D hover tilt & Z-depth parallax
    // ==========================================================================
    const isRedFoil = card.suit === 'hearts' || card.suit === 'diamonds';
    const isCustomDeck = cardsTheme !== 'default';
    const activeThemeCfg = DONKEY_CARD_THEMES[cardsTheme];
    const themeChar =
      cardsTheme !== 'default'
        ? THEME_CHARACTERS[cardsTheme]?.[card.rank] || null
        : null;

    let foilText = isRedFoil ? 'text-[#fb7185]' : 'text-[#38bdf8]';
    let innerFrameBorder = isRedFoil ? 'border-rose-400/55' : 'border-sky-400/60';
    let strokeHex = isRedFoil ? '#fb7185' : '#38bdf8';
    let accentHex = isRedFoil ? '#fda4af' : '#bae6fd';
    let edge3DHex = isRedFoil ? '#881337' : '#0c4a6e';
    let cardBgClass = activeThemeCfg.cardBgClass;
    let baseBorderClass = isRedFoil ? 'border-rose-400/70' : 'border-sky-400/70';

    let rankTextClass = foilText;
    let suitTextClass = foilText;

    if (isCustomDeck) {
      innerFrameBorder = activeThemeCfg.innerBorderClass;
      baseBorderClass = `border-[1.5px] ${activeThemeCfg.borderClass} shadow-[0_4px_12px_rgba(0,0,0,0.75)]`;
      strokeHex = activeThemeCfg.accentColor;
      accentHex = isRedFoil ? '#fda4af' : '#e2e8f0';
      edge3DHex = isRedFoil ? '#991b1b' : '#1e293b';
    }

    const tableCardStyle: React.CSSProperties = isTableCard
      ? {
          transform: 'perspective(620px) rotateX(11deg)',
          boxShadow: options?.isCuttingCard
            ? `0 2px 0 #fda4af, 0 4px 0 #e11d48, 0 6.5px 0 #881337, 0 9px 0 #020617, 0 0 24px rgba(244,63,94,0.95), 0 14px 20px rgba(0,0,0,0.9), inset 0 1.5px 2px rgba(255,255,255,0.45)`
            : options?.isVictimHighestCard
            ? `0 2px 0 #fde047, 0 4px 0 #d97706, 0 6.5px 0 #78350f, 0 9px 0 #020617, 0 0 22px rgba(251,191,36,0.9), 0 14px 20px rgba(0,0,0,0.9), inset 0 1.5px 2px rgba(255,255,255,0.45)`
            : `0 2px 0 ${strokeHex}, 0 4px 0 #1e293b, 0 6px 0 ${edge3DHex}, 0 8.5px 0 #020617, 0 12px 18px rgba(0,0,0,0.88), inset 0 1.5px 2px rgba(255,255,255,0.38)`,
        }
      : ({
          '--donkey-rim-color': strokeHex,
          '--donkey-mid-edge': '#1e293b',
          '--donkey-edge-color': edge3DHex,
        } as React.CSSProperties);

    const renderReferenceSuitSvg = (sizeClass: string) => (
      <svg
        viewBox="0 0 24 24"
        className={`${sizeClass} shrink-0`}
        fill={isRedFoil ? '#d91b24' : '#0f141c'}
      >
        {card.suit === 'hearts' && (
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        )}
        {card.suit === 'diamonds' && <polygon points="12,1.5 21,12 12,22.5 3,12" />}
        {card.suit === 'spades' && (
          <path d="M12 2C7 8 3 11.5 3 15c0 2.5 2 4.5 4.5 4.5 1.5 0 2.8-.8 3.5-2-.2 2-.8 3.5-2 4.5h6c-1.2-1-1.8-2.5-2-4.5.7 1.2 2 2 3.5 2 2.5 0 4.5-2 4.5-4.5 0-3.5-4-7-9-13z" />
        )}
        {card.suit === 'clubs' && (
          <path d="M12 3a4.2 4.2 0 0 0-4.2 4.2c0 1.3.6 2.4 1.5 3.2A4.3 4.3 0 0 0 3.5 14.5a4.3 4.3 0 0 0 4.3 4.3c1.4 0 2.6-.7 3.4-1.7-.2 1.8-.8 3.2-2.2 4.4h6c-1.4-1.2-2-2.6-2.2-4.4.8 1 2 1.7 3.4 1.7a4.3 4.3 0 0 0 4.3-4.3 4.3 4.3 0 0 0-5.8-4.1c.9-.8 1.5-1.9 1.5-3.2A4.2 4.2 0 0 0 12 3z" />
        )}
      </svg>
    );

    return (
      <button
        key={`${card.id}_${options?.ownerName || 'hand'}`}
        type="button"
        onClick={options?.onClick}
        disabled={options?.disabled || isTableCard}
        onMouseMove={
          !isTableCard
            ? (e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const xRatio = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
                const yRatio = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
                const tiltX = Math.round((0.35 - yRatio) * 28);
                const tiltY = Math.round(xRatio * 26);
                e.currentTarget.style.setProperty('--donkey-tilt-x', `${tiltX}deg`);
                e.currentTarget.style.setProperty('--donkey-tilt-y', `${tiltY}deg`);
              }
            : undefined
        }
        onMouseLeave={
          !isTableCard
            ? (e) => {
                e.currentTarget.style.removeProperty('--donkey-tilt-x');
                e.currentTarget.style.removeProperty('--donkey-tilt-y');
              }
            : undefined
        }
        style={tableCardStyle}
        className={`group relative shrink-0 select-none rounded-lg sm:rounded-xl ${cardBgClass} border-[1.5px] ${
          !isTableCard
            ? `donkey-comic-hand-card ${options?.isLegalHighlight ? 'donkey-comic-hand-card-legal' : ''}`
            : ''
        } ${
          options?.isCuttingCard
            ? 'border-rose-500 ring-3 ring-rose-500/90 animate-bounce scale-105 z-30'
            : options?.isVictimHighestCard
            ? 'border-amber-400 ring-3 ring-amber-400/90 animate-pulse z-20'
            : options?.isLatestPlay
            ? 'border-emerald-400 ring-2 ring-emerald-400 scale-105 z-20'
            : isTableCard
            ? baseBorderClass
            : options?.isLegalHighlight
            ? 'border-amber-300 ring-2 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.85)] cursor-pointer -translate-y-1'
            : baseBorderClass
        } ${
          compact
            ? 'w-[52px] h-[74px] sm:w-[62px] sm:h-[88px]'
            : 'w-[56px] h-[80px] sm:w-[66px] sm:h-[94px]'
        } transition-all duration-200 overflow-visible ${
          !isTableCard && options?.disabled && !options?.isLegalHighlight
            ? isCustomDeck
              ? 'opacity-90 cursor-not-allowed'
              : 'opacity-80 saturate-95 cursor-not-allowed hover:opacity-95'
            : 'opacity-100'
        }`}
      >
        {/* Clipped Inner Card Face Layer so all text, indices & emblems stay 100% inside card bounds with zero overlap */}
        <div
          className={`relative w-full h-full rounded-[inherit] overflow-hidden flex flex-col justify-between ${
            compact
              ? 'px-[4.5px] py-[4px] sm:px-[5.5px] sm:py-[5px]'
              : 'px-[5px] py-[4.5px] sm:px-[6px] sm:py-[5.5px]'
          }`}
        >
          {/* Subtle Inner Card Frame (inset-[2px] sits cleanly OUTSIDE the 4.5-6px content padding so text never touches the border on any theme) */}
          <div className="pointer-events-none absolute inset-x-1 top-0.5 h-3 rounded-t-lg bg-gradient-to-b from-white/35 via-white/10 to-transparent z-10" />
          <div
            className={`pointer-events-none absolute inset-[2px] rounded-[7px] border ${innerFrameBorder} z-10 ${
              isCustomDeck
                ? 'shadow-[inset_0_1px_2px_rgba(0,0,0,0.14)]'
                : 'bg-[radial-gradient(circle_at_50%_50%,rgba(56,189,248,0.12)_0%,transparent_75%)] shadow-[inset_0_1px_4px_rgba(0,0,0,0.75)]'
            }`}
          />
          {!isTableCard && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-10">
              <div className="absolute -inset-y-4 -left-12 w-7 -skew-x-20 bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-0 transition-all duration-500 group-hover:translate-x-28 group-hover:opacity-100" />
            </div>
          )}

          {/* Top-Left Playing Card Corner Index */}
          <div className="donkey-card-3d-index relative z-20 flex items-center justify-between w-full leading-none shrink-0 gap-0.5">
            {isCustomDeck ? (
              <div className="flex items-center gap-[1.5px] leading-none">
                <span
                  className={`font-serif font-black tracking-tighter leading-none ${
                    isRedFoil ? 'text-[#d91b24]' : 'text-[#0f141c]'
                  } ${
                    card.rank === 10
                      ? compact
                        ? 'text-[8.5px] sm:text-[10px]'
                        : 'text-[9px] sm:text-[11px]'
                      : compact
                      ? 'text-[9.5px] sm:text-[11px]'
                      : 'text-[10.5px] sm:text-[12px]'
                  }`}
                >
                  {rankLabel}
                </span>
                {renderReferenceSuitSvg(
                  compact
                    ? 'w-[7px] h-[7px] sm:w-[8.5px] sm:h-[8.5px]'
                    : 'w-[8px] h-[8px] sm:w-[9.5px] sm:h-[9.5px]'
                )}
              </div>
            ) : (
              <div className="flex items-center gap-[1.5px] leading-none">
                <span
                  className={`font-black tracking-tighter ${rankTextClass} ${
                    card.rank === 10
                      ? compact
                        ? 'text-[9px] sm:text-[10.5px]'
                        : 'text-[9.5px] sm:text-[11.5px]'
                      : compact
                      ? 'text-[10px] sm:text-[11.5px]'
                      : 'text-[11px] sm:text-[13px]'
                  } leading-none drop-shadow-[0_1.5px_2px_rgba(0,0,0,1)]`}
                >
                  {rankLabel}
                </span>
                <span
                  className={`${suitTextClass} ${
                    compact ? 'text-[9px] sm:text-[10.5px]' : 'text-[10px] sm:text-[11.5px]'
                  } leading-none`}
                >
                  {suitSymbol}
                </span>
              </div>
            )}

            {options?.isLegalHighlight && !isTableCard && (
              <span
                className={`px-[3px] py-[1.5px] rounded text-[5.5px] sm:text-[6px] font-black uppercase leading-none shadow-sm shrink-0 ${
                  options?.badgeText === 'CUTTING CARD'
                    ? 'bg-rose-600 text-white animate-pulse'
                    : 'bg-amber-400 text-slate-950 animate-bounce'
                }`}
              >
                {options?.badgeText === 'CUTTING CARD' ? 'CUT' : 'PLAY'}
              </span>
            )}
          </div>

          {/* Center Artwork: Dedicated Flex Row so Medallion & Name Pill / Neon Foil Emblem NEVER touch Corner Indices or Inner Border */}
          {isCustomDeck && themeChar ? (
            <div className="donkey-card-3d-emblem pointer-events-none relative z-10 flex-1 min-h-0 w-full flex flex-col items-center justify-center gap-[2px] sm:gap-[3px] px-[1px]">
              <div
                className={`${
                  compact
                    ? 'w-[20px] h-[20px] text-[10.5px] sm:w-[24px] sm:h-[24px] sm:text-xs'
                    : 'w-[22px] h-[22px] text-[12px] sm:w-[28px] sm:h-[28px] sm:text-sm'
                } rounded-full ${activeThemeCfg.emblemBgClass} border border-white/85 flex items-center justify-center shadow-[0_2px_4px_rgba(0,0,0,0.38)] shrink-0`}
              >
                <span className="leading-none">{themeChar.icon}</span>
              </div>
              <span
                className={`max-w-full px-1.5 py-[1.5px] rounded text-[5.5px] sm:text-[6.5px] font-black uppercase tracking-tight leading-none text-center whitespace-nowrap truncate ${activeThemeCfg.namePillClass}`}
              >
                {themeChar.name}
              </span>
            </div>
          ) : (
            <div className="donkey-card-3d-emblem pointer-events-none relative z-10 flex-1 min-h-0 w-full flex flex-col items-center justify-center">
              {isCourtCard ? (
                <svg
                  viewBox="0 0 64 64"
                  className={`${
                    compact ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7 sm:w-8 sm:h-8'
                  } drop-shadow-[0_3px_3px_rgba(0,0,0,0.85)]`}
                  fill="none"
                >
                  <polygon
                    points="32,4 58,32 32,60 6,32"
                    fill="#0b111e"
                    stroke={strokeHex}
                    strokeWidth="2.5"
                  />
                  <polygon
                    points="32,10 52,32 32,54 12,32"
                    fill="none"
                    stroke={accentHex}
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  <path
                    d="M18 24 L22 14 L32 21 L42 14 L46 24 Z"
                    fill={strokeHex}
                    stroke="#f8fafc"
                    strokeWidth="1.4"
                  />
                  <circle cx="32" cy="31" r="5.5" fill="#f8fafc" stroke={strokeHex} strokeWidth="1.8" />
                  <path
                    d="M19 49 C19 40 45 40 45 49 Z"
                    fill={strokeHex}
                    stroke="#f8fafc"
                    strokeWidth="1.5"
                  />
                  <text
                    x="32"
                    y="48"
                    textAnchor="middle"
                    fill="#090d16"
                    fontSize="9.5"
                    fontWeight="900"
                  >
                    {rankLabel}
                  </text>
                </svg>
              ) : isAce ? (
                <div
                  className={`${
                    compact
                      ? 'w-6 h-6 text-sm sm:w-7 sm:h-7 sm:text-base'
                      : 'w-7 h-7 text-base sm:w-8 sm:h-8 sm:text-lg'
                  } rounded-lg bg-[#0b1324] border ${
                    isRedFoil ? 'border-rose-400' : 'border-sky-400'
                  } flex items-center justify-center ${foilText} shadow-[0_3px_0_rgba(0,0,0,0.9),0_5px_8px_rgba(0,0,0,0.85),inset_0_1px_2px_rgba(255,255,255,0.3)]`}
                >
                  {suitSymbol}
                </div>
              ) : (
                <span
                  className={`${foilText} ${
                    compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
                  } leading-none drop-shadow-[0_3px_2px_rgba(0,0,0,0.9)] select-none`}
                >
                  {suitSymbol}
                </span>
              )}
            </div>
          )}

          {/* Bottom-Right Inverted Playing Card Corner Index */}
          <div className="donkey-card-3d-index relative z-20 flex items-center justify-end w-full leading-none shrink-0">
            {isCustomDeck ? (
              <div className="flex items-center gap-[1.5px] leading-none rotate-180">
                <span
                  className={`font-serif font-black tracking-tighter leading-none ${
                    isRedFoil ? 'text-[#d91b24]' : 'text-[#0f141c]'
                  } ${
                    card.rank === 10
                      ? compact
                        ? 'text-[8.5px] sm:text-[10px]'
                        : 'text-[9px] sm:text-[11px]'
                      : compact
                      ? 'text-[9.5px] sm:text-[11px]'
                      : 'text-[10.5px] sm:text-[12px]'
                  }`}
                >
                  {rankLabel}
                </span>
                {renderReferenceSuitSvg(
                  compact
                    ? 'w-[7px] h-[7px] sm:w-[8.5px] sm:h-[8.5px]'
                    : 'w-[8px] h-[8px] sm:w-[9.5px] sm:h-[9.5px]'
                )}
              </div>
            ) : (
              <div className="flex items-center gap-[1.5px] leading-none rotate-180">
                <span
                  className={`font-black tracking-tighter ${foilText} ${
                    card.rank === 10
                      ? compact
                        ? 'text-[8.5px] sm:text-[10px]'
                        : 'text-[9px] sm:text-[11px]'
                      : compact
                      ? 'text-[9.5px] sm:text-[11px]'
                      : 'text-[10.5px] sm:text-[12px]'
                  } leading-none`}
                >
                  {rankLabel}
                </span>
                <span
                  className={`${foilText} ${
                    compact ? 'text-[8.5px] sm:text-[10px]' : 'text-[9.5px] sm:text-[11px]'
                  } leading-none`}
                >
                  {suitSymbol}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Top Floating 3D Tag for Cutting Card / Victim Highest Card / Latest Play */}
        {options?.isCuttingCard && (
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-full bg-rose-600 border border-white text-[7px] font-black text-white shadow-[0_2px_0_#881337] uppercase z-30">
            ⚡ CUT!
          </div>
        )}
        {!options?.isCuttingCard && options?.isVictimHighestCard && (
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-full bg-amber-400 border border-slate-950 text-[7px] font-black text-slate-950 shadow-[0_2px_0_#78350f] uppercase z-30">
            🎯 HIGHEST
          </div>
        )}
        {!options?.isCuttingCard && !options?.isVictimHighestCard && options?.isLatestPlay && (
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-full bg-emerald-400 border border-slate-950 text-[7px] font-black text-slate-950 shadow-[0_2px_0_#064e3b] uppercase z-30">
            PLAYED
          </div>
        )}

        {/* 3D Owner Name Tag underneath trick card */}
        {options?.ownerName && (
          <div
            className={`absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-full border text-[8px] sm:text-[9px] font-black shadow-[0_2px_0_#000] z-30 ${
              options?.isCuttingCard
                ? 'bg-rose-600 border-white text-white'
                : options?.isVictimHighestCard
                ? 'bg-amber-400 border-slate-950 text-slate-950'
                : 'bg-slate-950 border-amber-400 text-amber-300'
            }`}
          >
            {options.ownerName}
          </div>
        )}
      </button>
    );
  };

  // ============================================================================
  // SCREEN 1: SETUP & MODE SELECTION (WITH MALE/FEMALE AVATARS)
  // ============================================================================
  if (screenMode === 'SETUP') {
    const selectedAvatar = getAvatarInfo(selectedAvatarId);
    return (
      <div
        className={`min-h-screen w-full text-slate-100 flex flex-col justify-between p-3 sm:p-6 select-none overflow-x-hidden ${
          isClassic
            ? 'bg-gradient-to-b from-[#0b0f17] via-[#111827] to-[#07090e]'
            : 'bg-[radial-gradient(circle_at_50%_20%,#3b1d7a_0%,#190d36_55%,#090414_100%)]'
        }`}
      >
        {renderSettingsModal()}
        {renderRulesModal()}
        {renderCardThemeModal()}
        <BeginnersGuidePreviewModal
          isOpen={showBeginnersGuide}
          onClose={() => setShowBeginnersGuide(false)}
          visualTheme={visualTheme}
          onChangeVisualTheme={onChangeVisualTheme}
          game="DONKEY"
        />

        {/* Clean Top Header with Back Button, Donkey Clash Logo & Settings Button */}
        <header className="w-full max-w-4xl mx-auto flex items-center justify-between gap-2 pb-2.5 border-b border-purple-500/20">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onBackToHub();
              }}
              className={`p-2 rounded-xl text-slate-200 flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 ${
                isClassic
                  ? 'bg-slate-900 border border-slate-700 hover:bg-slate-800'
                  : 'bg-[#251745] hover:bg-[#311f59] border border-purple-300/40 active:translate-y-0.5'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Game Hub</span>
            </button>

            <div
              className={`flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl min-w-0 ${
                isClassic
                  ? 'bg-slate-900 border border-sky-400/50 shadow'
                  : 'bg-gradient-to-b from-[#2b1954] to-[#1a0e36] border border-amber-400/80 shadow-md'
              }`}
            >
              <div
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg overflow-hidden flex items-center justify-center shrink-0 ${
                  isClassic ? 'bg-white border border-sky-300 p-0.5' : 'bg-[#002270] border border-amber-400'
                }`}
              >
                <img
                  src={getGameLogo('DONKEY', visualTheme)}
                  alt="Donkey Clash Logo"
                  className={`w-full h-full ${isClassic ? 'object-contain' : 'object-cover'}`}
                />
              </div>
              <div className="min-w-0">
                <div
                  className={
                    isClassic
                      ? 'font-extrabold text-xs sm:text-sm text-white tracking-tight leading-none whitespace-nowrap'
                      : 'font-comic text-sm sm:text-base text-amber-300 tracking-wider leading-none whitespace-nowrap'
                  }
                >
                  04. DONKEY CLASH
                </div>
                <div className="text-[9px] font-bold text-purple-200/90 uppercase tracking-wider mt-0.5 truncate">
                  {isClassic ? 'Classic 2D Cards' : '3D Table & Cards'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setShowSettingsModal(true);
              }}
              aria-label="Game Settings"
              className={`p-2 rounded-xl cursor-pointer shrink-0 ${
                isClassic
                  ? 'bg-slate-900 hover:bg-slate-800 border border-sky-400/50 text-sky-300'
                  : 'bg-gradient-to-b from-[#2b1954] to-[#1a0e36] border border-amber-400 text-amber-300 active:translate-y-0.5'
              }`}
            >
              <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </header>

        {/* Option 2: Slim Full-Width Beginner's Guide Strip Directly Below Header */}
        <button
          type="button"
          onClick={() => {
            soundFx.playButton();
            setShowBeginnersGuide(true);
          }}
          className="w-full max-w-4xl mx-auto mt-2.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#065f46] to-[#064e3b] hover:from-[#065f46] hover:to-[#047857] border border-emerald-400/70 flex items-center justify-between gap-2 shadow-md cursor-pointer transition active:scale-[0.99]"
        >
          <span className="text-[11px] sm:text-xs font-extrabold text-emerald-50 flex items-center gap-1.5 truncate">
            <Eye className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span className="truncate">New Player? Interactive Beginner&apos;s Guide</span>
          </span>
          <span className="px-2.5 py-0.5 rounded-md bg-emerald-400 text-[#022c22] text-[10px] font-black uppercase tracking-wider shrink-0">
            OPEN &rarr;
          </span>
        </button>

        {savedDonkeyGame && (
          <div className="w-full max-w-4xl mx-auto mt-2.5">
            <ResumeSavedGameBanner
              gameName="Donkey Clash"
              savedAt={savedDonkeyGame.savedAt}
              summary={savedDonkeyGame.summary}
              isClassic={isClassic}
              onResume={handleResumeSavedDonkeyGame}
              onDiscard={handleDiscardSavedDonkeyGame}
            />
          </div>
        )}

        {/* Main Setup Card */}
        <main className="w-full max-w-4xl mx-auto my-2.5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Player Identity & Male/Female Character Avatar Picker */}
          <div
            className={`lg:col-span-5 rounded-2xl p-3.5 sm:p-4 shadow-xl ${
              isClassic
                ? 'bg-[#111622] border border-sky-500/35'
                : 'bg-gradient-to-b from-[#26174a] to-[#160d2e] border-2 border-purple-400/80'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              <div
                style={{ borderColor: selectedAvatar.ring }}
                className="relative w-14 h-14 rounded-full p-0.5 border-2 shadow-lg shrink-0 bg-slate-900"
              >
                <img
                  src={selectedAvatar.img}
                  alt={selectedAvatar.name}
                  className="w-full h-full rounded-full object-cover bg-slate-900"
                />
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[8px] uppercase shadow">
                  YOU
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-purple-300 mb-1">
                  Your Player Name
                </label>
                <input
                  type="text"
                  value={playerName}
                  maxLength={18}
                  onChange={e => setPlayerName(e.target.value)}
                  placeholder="Enter your name..."
                  className="w-full px-3 py-1.5 rounded-xl bg-[#0d1018] border border-purple-500/40 text-white font-bold text-sm focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Male / Female Animated Character Avatar Filter + Coin Balance */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-300">
                  Character Avatar
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-[#0d1018] border border-amber-400/70 text-amber-300 text-[10px] font-black flex items-center gap-1">
                  <Coins className="w-3 h-3 text-amber-400" />
                  {arcadeProg.coins.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-1 bg-[#0d1018] p-0.5 rounded-lg border border-purple-500/30">
                {(['all', 'male', 'female'] as const).map(g => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setAvatarGenderFilter(g);
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase cursor-pointer ${
                      avatarGenderFilter === g
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-purple-300 hover:text-white'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-[#0d1018] border border-cyan-400/30 text-[10px] font-bold text-cyan-200 leading-snug">
              ❄️ <strong>Ryan (♂)</strong> &amp; <strong>Evelyn (♀)</strong> are Free · Other avatars are frozen until purchased with Coins!
            </div>

            {avatarNotice && (
              <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400 text-amber-200 text-[11px] font-extrabold text-center animate-bounce">
                {avatarNotice}
              </div>
            )}

            <div className="grid grid-cols-5 gap-1.5">
              {filteredAvatars.map(av => {
                const isUnlocked = isAvatarUnlocked(av.id, arcadeProg);
                const isSelected = isUnlocked && av.id === selectedAvatarId;
                const canAfford = arcadeProg.coins >= av.priceCoins;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => handleSelectDonkeyAvatar(av)}
                    title={
                      isUnlocked
                        ? `Select ${av.name}`
                        : `Frozen Avatar · Tap to unlock ${av.name} for ${av.priceCoins.toLocaleString()} Coins`
                    }
                    className={`group relative flex flex-col items-center p-1.5 rounded-xl border cursor-pointer transition ${
                      isSelected
                        ? 'bg-purple-900/70 border-amber-400 ring-1 ring-amber-400/50'
                        : isUnlocked
                        ? 'bg-[#0d1018]/90 border-purple-500/20 hover:border-purple-400/60'
                        : 'bg-cyan-950/30 border-cyan-400/35 hover:border-amber-400/75'
                    }`}
                  >
                    {isSelected ? (
                      <span className="absolute top-1 left-1 z-20 w-3.5 h-3.5 rounded-full bg-emerald-400 text-slate-950 text-[8px] font-black flex items-center justify-center border border-black">
                        ✓
                      </span>
                    ) : !isUnlocked ? (
                      <span className="absolute top-1 left-1 z-20 w-3.5 h-3.5 rounded-full bg-cyan-400 text-slate-950 text-[8px] font-black flex items-center justify-center border border-black">
                        🔒
                      </span>
                    ) : null}

                    <div
                      style={{ borderColor: isUnlocked ? av.ring : '#38bdf8' }}
                      className="relative w-10 h-10 rounded-full p-0.5 border-2 shadow-sm overflow-hidden bg-slate-900"
                    >
                      <img
                        src={av.img}
                        alt={av.name}
                        className={`w-full h-full rounded-full object-cover bg-slate-900 ${
                          !isUnlocked ? 'grayscale-[55%] brightness-75 contrast-110' : ''
                        }`}
                      />
                      {!isUnlocked && (
                        <div className="absolute inset-0 rounded-full bg-cyan-500/25 flex items-center justify-center">
                          <Lock className="w-3.5 h-3.5 text-white drop-shadow" />
                        </div>
                      )}
                    </div>
                    <span
                      className={`mt-1 text-[9.5px] font-extrabold truncate max-w-full ${
                        isUnlocked
                          ? 'text-slate-200'
                          : canAfford
                          ? 'text-amber-300'
                          : 'text-cyan-300'
                      }`}
                    >
                      {isUnlocked ? av.name : `🪙 ${av.priceCoins.toLocaleString()}`}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Rules Summary Card */}
            <div className="mt-3 p-3 rounded-xl bg-[#0d1018] border border-purple-500/25 text-xs text-purple-200 space-y-1">
              <div className="font-extrabold text-amber-300 flex items-center gap-1.5 text-[11px]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Quick Rules (Cutting Card Shedding)</span>
              </div>
              <p className="text-[11px] leading-snug text-slate-300">
                • Holder of <strong className="text-white">A♠</strong> leads the first trick.
                <br />• Follow the led suit to discard the trick cleanly.
                <br />• Can&apos;t follow suit? Play an off-suit{' '}
                <strong className="text-rose-300">Cutting Card</strong> — the highest led-suit card holder picks up the pile!
              </p>
            </div>
          </div>

          {/* Right Column: Solo vs AI Bots OR Live Online Multiplayer */}
          <div
            className={`lg:col-span-7 rounded-2xl p-3.5 sm:p-4 shadow-xl ${
              isClassic
                ? 'bg-[#111622] border border-sky-500/35'
                : 'bg-gradient-to-b from-[#26174a] to-[#160d2e] border-2 border-amber-400/80'
            }`}
          >
            {/* Mode Switcher Tabs (Hidden on static portals without Node backend) */}
            {!isStaticPortal && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 sm:gap-1.5 p-1 rounded-xl bg-[#0d1018] border border-purple-500/30 mb-3.5">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setSetupTab('SOLO');
                  }}
                  className={`py-2 px-1 sm:px-2 rounded-lg font-extrabold text-[10px] sm:text-xs uppercase tracking-wide flex items-center justify-center gap-1 cursor-pointer text-center leading-tight ${
                    setupTab === 'SOLO'
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow'
                      : 'text-purple-200 hover:text-white'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  <span>Solo AI</span>
                </button>
                {isLocalWifiModeAvailable() && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setSetupTab('WIFI');
                    socketRef.current?.emit('wifi:list_rooms');
                  }}
                  className={`py-2 px-1 sm:px-2 rounded-lg font-extrabold text-[10px] sm:text-xs uppercase tracking-wide flex items-center justify-center gap-1 cursor-pointer text-center leading-tight ${
                    setupTab === 'WIFI'
                      ? 'bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 shadow'
                      : 'text-emerald-300 hover:text-white'
                  }`}
                >
                  <Wifi className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">Wi-Fi</span>
                  <span className="hidden sm:inline">Local Wi-Fi</span>
                </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setSetupTab('MULTIPLAYER');
                    socketRef.current?.emit('donkey:list_rooms');
                  }}
                  className={`py-2 px-1 sm:px-2 rounded-lg font-extrabold text-[10px] sm:text-xs uppercase tracking-wide flex items-center justify-center gap-1 cursor-pointer text-center leading-tight ${
                    setupTab === 'MULTIPLAYER'
                      ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white shadow'
                      : 'text-purple-200 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">Online</span>
                  <span className="hidden sm:inline">Online Rooms</span>
                </button>
              </div>
            )}

            {setupTab === 'SOLO' ? (
              <div className="space-y-3.5">
                {/* AI Bots Stepper (- / + for 2 to 5 Bots, 3 to 6 Total Players) */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-purple-300 mb-1.5">
                    <span>AI Bot Opponents (2–5 Bots)</span>
                    <span className="text-amber-300">
                      {soloPlayerCount} Players Total
                    </span>
                  </div>
                  <BotCountStepper
                    value={soloPlayerCount - 1}
                    min={2}
                    max={5}
                    onChange={bots => setSoloPlayerCount(bots + 1)}
                    unitSingular="Bot"
                    unitPlural="Bots"
                    subtitle={`You + ${soloPlayerCount - 1} Bots • ${soloPlayerCount} Players Seated (Min 3, Max 6)`}
                    theme="purple-dark"
                  />
                </div>

                {/* Bot Difficulty Selector (Easy, Medium, Hard) */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-purple-300 mb-1.5">
                    <span>AI Bot Intelligence</span>
                    <span className="text-amber-300 uppercase">{soloBotDifficulty} AI</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'easy',
                          label: 'Easy',
                          desc: 'Random legal & cutting cards',
                        },
                        {
                          id: 'medium',
                          label: 'Medium',
                          desc: 'Sheds low & dumps high cards',
                        },
                        {
                          id: 'hard',
                          label: 'Hard (Pro)',
                          desc: 'Tracks suits & targets rivals',
                        },
                      ] as const
                    ).map(tier => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setSoloBotDifficulty(tier.id);
                        }}
                        className={`p-2 sm:p-2.5 rounded-xl text-left border cursor-pointer flex flex-col justify-between transition ${
                          soloBotDifficulty === tier.id
                            ? 'bg-gradient-to-b from-amber-400/20 to-purple-900/60 border-amber-400 shadow-md'
                            : 'bg-[#0d1018] border-purple-500/25 hover:border-purple-400/60'
                        }`}
                      >
                        <div className="font-extrabold text-xs text-amber-300 uppercase leading-tight">{tier.label}</div>
                        <div className="text-[9px] text-slate-300 mt-0.5 leading-tight">{tier.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cards Theme Preference (Only for Comic Mode) */}
                {!isClassic && (
                  <div className="p-2.5 sm:p-3 rounded-2xl bg-gradient-to-r from-[#22103f] via-[#160b2d] to-[#120726] border border-purple-400/50 flex items-center justify-between gap-3 shadow-md">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-xl overflow-hidden border-2 ${DONKEY_CARD_THEMES[cardsTheme].borderClass} shrink-0 ${DONKEY_CARD_THEMES[cardsTheme].emblemBgClass} flex items-center justify-center text-xl shadow`}
                      >
                        {DONKEY_CARD_THEMES[cardsTheme].icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-300">
                            Cards Theme
                          </span>
                        </div>
                        <div className="font-comic text-sm sm:text-base text-amber-300 tracking-wide truncate">
                          {DONKEY_CARD_THEMES[cardsTheme].name}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setShowCardThemeModal(true);
                      }}
                      className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-extrabold text-xs uppercase tracking-wide border border-pink-300 shadow cursor-pointer shrink-0 transition active:scale-95 flex items-center gap-1.5"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>Cards Theme</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleStartSoloGame}
                  className={`w-full py-2.5 sm:py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 flex items-center justify-center gap-2 cursor-pointer shadow-lg transition active:translate-y-0.5 ${
                    isClassic
                      ? 'font-extrabold text-sm sm:text-base uppercase tracking-wider'
                      : 'font-comic text-base sm:text-lg tracking-wider uppercase border-2 border-white'
                  }`}
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-slate-950 shrink-0" />
                  <span>Start Donkey Clash ({soloPlayerCount} Players)</span>
                </button>
              </div>
            ) : setupTab === 'WIFI' ? (
              <div className="space-y-3">
                {onlineError && (
                  <div className="p-3 rounded-xl bg-rose-950/90 border border-rose-500 text-rose-200 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{onlineError}</span>
                  </div>
                )}

                <LocalWifiLobbyPanel
                  game="DONKEY"
                  gameTitle="Donkey Clash"
                  playerName={playerName || 'Host'}
                  socket={socketRef.current}
                  onHostWifiRoom={(customRoomName) => {
                    setIsPublicRoom(true);
                    handleCreateOnlineRoom(customRoomName || `${playerName || 'Host'}'s Wi-Fi Table`);
                  }}
                  onJoinWifiRoom={(code) => handleJoinOnlineRoom(code)}
                  customHostSettings={
                    <div className="space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 mb-1">
                          <span>Max Seats on Wi-Fi Table</span>
                          <span className="text-amber-300">{soloPlayerCount} Players</span>
                        </div>
                        <BotCountStepper
                          value={soloPlayerCount}
                          min={3}
                          max={6}
                          onChange={setSoloPlayerCount}
                          unitSingular="Player"
                          unitPlural="Players"
                          subtitle={`Up to ${soloPlayerCount - 1} Friends or AI Bots (3–6 Seats)`}
                          theme="emerald-dark"
                          compact
                          showBotIcon={false}
                        />
                      </div>

                      <TurnTimerSelector
                        value={lobbyTurnTimer}
                        onChange={setLobbyTurnTimer}
                        compact
                      />

                      {!isClassic && (
                        <div className="p-2 rounded-xl bg-[#140b26] border border-purple-500/40 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-amber-300 truncate">
                            Cards: {DONKEY_CARD_THEMES[cardsTheme].name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playButton();
                              setShowCardThemeModal(true);
                            }}
                            className="py-1 px-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-[10px] uppercase tracking-wide border border-purple-300 cursor-pointer shrink-0"
                          >
                            Change
                          </button>
                        </div>
                      )}
                    </div>
                  }
                />
              </div>
            ) : (
              /* MULTIPLAYER ROOM HOST / JOIN */
              <div className="space-y-4">
                {onlineError && (
                  <div className="p-3 rounded-xl bg-rose-950/90 border border-rose-500 text-rose-200 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{onlineError}</span>
                  </div>
                )}

                {/* Host Room Box */}
                <div className="p-4 rounded-2xl bg-[#0d1018] border border-purple-500/30 space-y-3">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    Host a New Online Table (3–6 Players)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={roomNameInput}
                      maxLength={24}
                      onChange={e => setRoomNameInput(e.target.value)}
                      placeholder={`${playerName || 'Host'}'s Room`}
                      className="px-3.5 py-2 rounded-xl bg-[#161b29] border border-purple-500/40 text-white text-xs font-bold focus:outline-none focus:border-amber-400"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPublicRoom(true)}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                          isPublicRoom
                            ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                            : 'bg-[#161b29] border-purple-500/30 text-slate-400'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" /> Public
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPublicRoom(false)}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                          !isPublicRoom
                            ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                            : 'bg-[#161b29] border-purple-500/30 text-slate-400'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" /> Private
                      </button>
                    </div>
                  </div>

                  <TurnTimerSelector
                    value={lobbyTurnTimer}
                    onChange={setLobbyTurnTimer}
                    compact
                  />

                  {/* Cards Theme Preference (Only for Comic Mode) */}
                  {!isClassic && (
                    <div className="p-2.5 rounded-xl bg-[#140b26] border border-purple-500/40 flex items-center justify-between gap-2.5 shadow-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg border ${DONKEY_CARD_THEMES[cardsTheme].borderClass} ${DONKEY_CARD_THEMES[cardsTheme].emblemBgClass} flex items-center justify-center text-base shrink-0 shadow`}
                        >
                          {DONKEY_CARD_THEMES[cardsTheme].icon}
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-extrabold uppercase text-purple-300 block leading-tight">
                            Cards Theme:
                          </span>
                          <span className="font-comic text-xs text-amber-300 truncate block leading-tight">
                            {DONKEY_CARD_THEMES[cardsTheme].name}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setShowCardThemeModal(true);
                        }}
                        className="py-1 px-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-[11px] uppercase tracking-wide border border-purple-300 shadow cursor-pointer shrink-0 transition active:scale-95"
                      >
                        Change
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCreateOnlineRoom()}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-400 hover:to-indigo-400 text-white font-black text-xs uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Online Room ({soloPlayerCount} Max Players)</span>
                  </button>
                </div>

                {/* Join by Room Code */}
                <div className="p-4 rounded-2xl bg-[#0d1018] border border-purple-500/30 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-purple-300">
                    Join Room by Invite Code
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCodeInput}
                      maxLength={8}
                      onChange={e => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="ENTER 6-DIGIT CODE"
                      className="flex-1 px-3.5 py-2 rounded-xl bg-[#161b29] border border-purple-500/40 text-amber-300 font-mono font-bold text-sm uppercase tracking-widest focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => handleJoinOnlineRoom()}
                      className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                </div>

                {/* Public Rooms List */}
                <div className="p-4 rounded-2xl bg-[#0d1018] border border-purple-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-purple-300">
                      Open Public Rooms ({publicRooms.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => socketRef.current?.emit('donkey:list_rooms')}
                      className="text-[11px] text-amber-300 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Refresh
                    </button>
                  </div>
                  {publicRooms.length === 0 ? (
                    <div className="text-xs text-slate-400 py-3 text-center">
                      No public rooms waiting right now. Create one above or play Solo vs AI Bots!
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-36 overflow-y-auto">
                      {publicRooms.map(rm => (
                        <div
                          key={rm.roomId}
                          className="p-2.5 rounded-xl bg-[#161b29] border border-purple-500/30 flex items-center justify-between"
                        >
                          <div>
                            <div className="font-bold text-xs text-white">{rm.roomName}</div>
                            <div className="text-[10px] text-purple-300">
                              Host: {rm.hostName} · {rm.playerCount}/{rm.maxPlayers} Players · {rm.botDifficulty.toUpperCase()} AI
                              {rm.turnTimeLimit && rm.turnTimeLimit > 0 ? (
                                <span className="text-sky-300 font-bold"> · ⏱ {rm.turnTimeLimit}s</span>
                              ) : null}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleJoinOnlineRoom(rm.roomId)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>

        <footer className="text-center text-[11px] text-purple-300/60 py-2">
          Donkey Clash · Standard 52-Card Trick &amp; Cutting Card Shedding Game
        </footer>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 2: ONLINE LOBBY (WAITING FOR PLAYERS / ADDING AI BOTS)
  // ============================================================================
  if (screenMode === 'ONLINE_LOBBY' && engineState) {
    const isHost = engineState.hostId === localPlayerId;
    return (
      <div className="min-h-screen w-full bg-gradient-to-b from-[#120c24] via-[#1c1238] to-[#0b0716] text-slate-100 flex flex-col justify-between p-4 sm:p-6 select-none">
        {renderSettingsModal()}
        {renderRulesModal()}
        {renderCardThemeModal()}

        <header className="w-full max-w-4xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={handleLeaveToSetup}
            className="px-3.5 py-2 rounded-2xl bg-[#22173d] hover:bg-[#2d1f52] border border-purple-400/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Leave Lobby</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="px-4 py-1.5 rounded-2xl bg-[#22173d] border border-amber-400/50 flex items-center gap-2">
              <span className="text-xs text-purple-200 font-bold">Invite Code:</span>
              <span className="font-mono font-black text-base text-amber-300 tracking-widest">
                {engineState.roomId}
              </span>
              <button
                type="button"
                onClick={handleCopyInviteCode}
                className="p-1 rounded-lg bg-purple-900/70 hover:bg-purple-800 text-amber-300 cursor-pointer"
              >
                {copiedRoomId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="p-2.5 rounded-2xl bg-[#22173d] hover:bg-[#2d1f52] border border-amber-400/50 text-amber-300 cursor-pointer"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        <main className="w-full max-w-4xl mx-auto my-4 bg-[#191230]/95 border border-purple-500/30 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-500/20 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-comic text-2xl sm:text-3xl text-amber-300 tracking-wide">
                  {engineState.roomName}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-300 text-[11px] font-bold">
                  {engineState.turnTimeLimit && engineState.turnTimeLimit > 0
                    ? `⏱ ${engineState.turnTimeLimit}s Turn`
                    : '⏱ Unlimited'}
                </span>
              </div>
              <p className="text-xs text-purple-200">
                Donkey Clash Lobby · Seated Players: {engineState.players.length} / {engineState.maxPlayers} (Minimum 3 Required)
              </p>
            </div>

            {isHost && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit('donkey:add_bot', {
                      roomId: engineState.roomId,
                      playerId: localPlayerId,
                    })
                  }
                  disabled={engineState.players.length >= engineState.maxPlayers}
                  className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  <span>+ Add AI Bot</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit('donkey:start_game', {
                      roomId: engineState.roomId,
                      playerId: localPlayerId,
                    })
                  }
                  disabled={engineState.players.length < 3}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 disabled:opacity-40 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>Deal Cards &amp; Start</span>
                </button>
              </div>
            )}
          </div>

          {/* Same Wi-Fi Broadcast Banner + QR Join Card */}
          <LocalWifiWaitingBanner game="DONKEY" roomId={engineState.roomId} />

          {/* Seated Players Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {engineState.players.map((p, idx) => {
              const av = getAvatarInfo(p.avatarId);
              return (
                <div
                  key={p.id}
                  className="p-3.5 rounded-2xl bg-[#120c24] border border-purple-500/30 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      style={{ borderColor: av.ring }}
                      className="w-12 h-12 rounded-full p-0.5 border-2 shrink-0 bg-slate-900"
                    >
                      <img
                        src={av.img}
                        alt={p.name}
                        className="w-full h-full rounded-full object-cover bg-slate-900"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs sm:text-sm text-white truncate flex items-center gap-1">
                        <span>
                          #{idx + 1} {p.name}
                        </span>
                        {p.id === engineState.hostId && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      </div>
                      <div className="text-[10px] font-bold text-purple-300 uppercase">
                        {p.isBot ? `AI Bot (${p.botDifficulty})` : 'Human Player'}
                      </div>
                    </div>
                  </div>

                  {isHost && p.id !== localPlayerId && (
                    <button
                      type="button"
                      onClick={() =>
                        socketRef.current?.emit('donkey:kick_player', {
                          roomId: engineState.roomId,
                          hostId: localPlayerId,
                          targetId: p.id,
                        })
                      }
                      className="p-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-800 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </main>

        <footer className="text-center text-xs text-purple-300/60">
          Share Invite Code <strong className="text-amber-300">{engineState.roomId}</strong> with friends or add AI Bots to start Donkey Clash immediately.
        </footer>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 3: ACTIVE GAME BOARD (CLASSIC STATIC 2D CIRCLE OR COMIC 3D ARENA)
  // ============================================================================
  if (!engineState || !myPlayer) return null;

  const displayedTurnIndex =
    donkeyTransitActorIndex !== null ? donkeyTransitActorIndex : engineState.currentTurnIndex;
  const activeTurnPlayer = engineState.players[displayedTurnIndex];
  const activeLedSuit =
    engineState.ledSuit ||
    (displayedCompletedTrick && engineState.currentTrick.length === 0
      ? displayedCompletedTrick.ledSuit
      : null);
  const ledSuitSymbol = activeLedSuit ? SUIT_SYMBOLS[activeLedSuit] : null;
  const ledSuitName = activeLedSuit ? SUIT_NAMES[activeLedSuit] : null;
  const circleCoords = getCircleOpponentCoords(orderedOpponents.length, isClassic);
  const mySeatNumber = engineState.players.findIndex(p => p.id === myPlayer.id) + 1;
  const myAvatar = getAvatarInfo(myPlayer.avatarId);
  const isShowingFinishedTrick =
    engineState.currentTrick.length === 0 && displayedCompletedTrick !== null;
  const isCuttingShowcase =
    isShowingFinishedTrick && displayedCompletedTrick?.outcome === 'THULLA_PICKUP';

  // Resolve Cutting Card Attacker, Victim, Cutting Card placed, and Victim's Highest Led Card
  const cuttingPlayInTrick = visibleTrickPlays.find(t => t.isThulla);
  const cuttingCardPlaced =
    displayedCompletedTrick?.cuttingCard || cuttingPlayInTrick?.card || null;
  const cuttingAttackerId =
    displayedCompletedTrick?.thullaByPlayerId || cuttingPlayInTrick?.playerId || null;
  const cuttingAttackerName =
    displayedCompletedTrick?.thullaByPlayerName || cuttingPlayInTrick?.playerName || 'Player';
  const cuttingVictimId =
    isCuttingShowcase && displayedCompletedTrick ? displayedCompletedTrick.targetPlayerId : null;
  const cuttingVictimName =
    isCuttingShowcase && displayedCompletedTrick ? displayedCompletedTrick.targetPlayerName : '';

  const cuttingAttackerPlayer = cuttingAttackerId
    ? engineState.players.find(p => p.id === cuttingAttackerId) || null
    : null;
  const cuttingVictimPlayer = cuttingVictimId
    ? engineState.players.find(p => p.id === cuttingVictimId) || null
    : null;
  const cuttingAttackerAvatar = cuttingAttackerPlayer
    ? getAvatarInfo(cuttingAttackerPlayer.avatarId)
    : DONKEY_AVATARS[0];
  const cuttingVictimAvatar = cuttingVictimPlayer
    ? getAvatarInfo(cuttingVictimPlayer.avatarId)
    : DONKEY_AVATARS[1];

  const ledPlaysInTrick = activeLedSuit
    ? visibleTrickPlays.filter(t => t.card.suit === activeLedSuit)
    : [];
  const victimHighestLedPlay =
    ledPlaysInTrick.length > 0
      ? ledPlaysInTrick.reduce(
          (best, curr) => (curr.card.rank > best.card.rank ? curr : best),
          ledPlaysInTrick[0]
        )
      : null;

  const highestLedCard =
    displayedCompletedTrick?.highestLedCard || victimHighestLedPlay?.card || null;
  const pickedUpCardsCount =
    displayedCompletedTrick?.pickedUpCount || visibleTrickPlays.length;

  return (
    <div
      className={`min-h-screen w-full flex flex-col justify-between overflow-hidden select-none relative ${
        isClassic
          ? 'bg-gradient-to-b from-[#0b0f17] via-[#111827] to-[#080b12] text-slate-100'
          : 'bg-[radial-gradient(circle_at_50%_28%,#4c1d95_0%,#1b0f3b_55%,#070312_100%)] text-slate-100'
      }`}
    >
      {renderSettingsModal()}
      {renderRulesModal()}
      {renderCardThemeModal()}

      {/* ===================================================================== */}
      {/* TOP HEADER: DONKEY CLASH LOGO + LED SUIT STATUS + SETTINGS BUTTON     */}
      {/* ===================================================================== */}
      <header className="relative z-30 w-full max-w-6xl mx-auto px-3 sm:px-5 pt-2.5 pb-1 flex items-center justify-between gap-2">
        {/* Left: Donkey Clash Title Pill (Navigation handled via Settings modal) */}
        <div className="flex items-center gap-2">
          <div
            style={
              !isClassic
                ? {
                    boxShadow:
                      '0 5px 0 #78350f, 0 8px 0 #090314, 0 12px 20px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.35)',
                  }
                : undefined
            }
            className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl ${
              isClassic
                ? 'bg-slate-900 border border-sky-400/50 shadow'
                : 'bg-gradient-to-b from-[#2e1c59] via-[#1f123d] to-[#130a29] border-2 border-amber-400'
            }`}
          >
            <div
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg overflow-hidden flex items-center justify-center shrink-0 ${
                isClassic ? 'bg-white border border-sky-300 p-0.5' : 'bg-[#002270] border border-amber-400'
              }`}
            >
              <img
                src={getGameLogo('DONKEY', visualTheme)}
                alt="Donkey Clash Logo"
                className={`w-full h-full ${isClassic ? 'object-contain' : 'object-cover'}`}
              />
            </div>
            <div>
              <div
                className={
                  isClassic
                    ? 'font-extrabold text-sm sm:text-base text-white tracking-tight leading-none'
                    : 'font-comic text-sm sm:text-base text-amber-300 tracking-wider leading-none'
                }
              >
                DONKEY CLASH
              </div>
              <div className="text-[9px] font-bold text-purple-200 uppercase tracking-widest">
                {isClassic ? 'Classic 2D Cards' : '3D Semi-Circle'} · {engineState.botDifficulty.toUpperCase()} AI
              </div>
            </div>
          </div>
        </div>

        {/* Right: Pause & Settings Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setIsPaused(true);
            }}
            className="px-2.5 sm:px-3 py-2 rounded-2xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-amber-200 border-b-4 border-b-amber-900 font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer active:translate-y-0.5 transition"
            title="Pause / Save & Exit"
            aria-label="Pause Game"
          >
            <Pause className="w-4 h-4 fill-slate-950" />
            <span className="hidden xs:inline">
              {screenMode === 'ONLINE_GAME' ? 'Pause / Leave' : 'Pause / Save'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setShowSettingsModal(true);
            }}
            aria-label="Open Settings"
            style={
              !isClassic
                ? {
                    boxShadow:
                      '0 5px 0 #78350f, 0 8px 0 #090314, 0 12px 18px rgba(0,0,0,0.75)',
                  }
                : undefined
            }
            className={`p-2.5 rounded-2xl cursor-pointer ${
              isClassic
                ? 'bg-slate-900 hover:bg-slate-800 border border-sky-400/60 text-sky-300'
                : 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 border-2 border-white active:translate-y-0.5'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Led Suit, Discarded Counter & Live Status Banner Strip (Outside Table — Zero Overlap) */}
      <div className="relative z-20 w-full max-w-4xl mx-auto flex flex-col items-center gap-1.5 px-3 py-0.5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            style={!isClassic ? { boxShadow: '0 3px 0 #120826' } : undefined}
            className={`px-3 py-0.5 rounded-full text-[11px] font-extrabold ${
              isClassic
                ? 'bg-slate-900 border border-sky-400/50 text-sky-300'
                : 'bg-[#1d1436]/95 border-2 border-amber-400/60 text-amber-300'
            }`}
          >
            LED SUIT:{' '}
            {ledSuitSymbol && ledSuitName
              ? `${ledSuitSymbol} ${ledSuitName.toUpperCase()}`
              : 'OPEN LEAD'}
          </div>
          <div
            style={!isClassic ? { boxShadow: '0 3px 0 #090414' } : undefined}
            className="px-3 py-0.5 rounded-full bg-slate-950/85 border border-purple-500/35 text-[11px] font-bold text-purple-200"
          >
            Discarded: {engineState.discardedCards.length} / 52
          </div>
          {screenMode === 'ONLINE_GAME' &&
            engineState.gameState === 'PLAYING' &&
            Boolean(engineState.turnTimeLimit && engineState.turnTimeLimit > 0) &&
            engineState.players[engineState.currentTurnIndex] &&
            !engineState.players[engineState.currentTurnIndex].isBot && (
              <MultiplayerTurnTimerBadge
                turnTimeLimit={engineState.turnTimeLimit}
                turnRemainingMs={engineState.turnRemainingMs}
                turnKey={`${engineState.roomId}-${engineState.roundNumber}-${engineState.currentTurnIndex}-${engineState.currentTrick.length}-${engineState.discardedCards.length}`}
                isActive={true}
                isMyTurn={engineState.players[engineState.currentTurnIndex].id === localPlayerId}
                activePlayerName={engineState.players[engineState.currentTurnIndex].name}
                compact
              />
            )}
        </div>

        {/* Dedicated Single Live Action / Cutting Card Banner (Never overlaps table seats) */}
        {isCuttingShowcase && cuttingCardPlaced ? (
          <div
            style={
              !isClassic
                ? {
                    boxShadow:
                      '0 6px 0 #881337, 0 10px 0 #090314, 0 14px 24px rgba(0,0,0,0.85)',
                  }
                : undefined
            }
            className={`w-full max-w-md rounded-2xl px-2.5 py-1.5 border-2 ${
              !isClassic
                ? 'bg-gradient-to-r from-[#881337] via-[#be123c] to-[#7c2d12] border-amber-300'
                : 'bg-slate-950 border-rose-500 shadow-xl'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              {/* Attacker */}
              <div className="flex items-center gap-1.5 min-w-0">
                <img
                  src={cuttingAttackerAvatar.img}
                  alt={cuttingAttackerName}
                  className="w-7 h-7 rounded-full object-cover border border-rose-400 shrink-0 bg-slate-900"
                />
                <div className="min-w-0">
                  <div className="text-[8px] font-black uppercase text-rose-300 leading-none">
                    CUT BY
                  </div>
                  <div className="text-[11px] font-black text-white truncate">
                    {cuttingAttackerName}
                  </div>
                </div>
              </div>

              {/* Center: Cutting Card Placed */}
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-300 text-slate-950 border border-white font-black text-[10px] shrink-0">
                <span>⚡ {cuttingCardPlaced.label}</span>
                <span>➔</span>
                <span>+{pickedUpCardsCount} CARDS</span>
              </div>

              {/* Victim */}
              <div className="flex items-center gap-1.5 min-w-0 justify-end text-right">
                <div className="min-w-0">
                  <div className="text-[8px] font-black uppercase text-amber-300 leading-none">
                    {highestLedCard ? `HELD ${highestLedCard.label}` : 'PICKS UP'}
                  </div>
                  <div className="text-[11px] font-black text-white truncate">
                    {cuttingVictimName}
                  </div>
                </div>
                <img
                  src={cuttingVictimAvatar.img}
                  alt={cuttingVictimName}
                  className="w-7 h-7 rounded-full object-cover border border-amber-400 shrink-0 bg-slate-900"
                />
              </div>
            </div>
          </div>
        ) : (
          <div
            style={
              !isClassic
                ? { boxShadow: '0 4px 0 #090314, 0 8px 16px rgba(0,0,0,0.7)' }
                : undefined
            }
            className={`px-3.5 py-1 rounded-full border text-center max-w-lg shadow ${
              isClassic
                ? 'bg-slate-950/95 border-sky-400/45 text-sky-200'
                : 'bg-slate-950/95 border-amber-400/55 text-amber-200'
            }`}
          >
            <p className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wide leading-tight">
              {isShowingFinishedTrick && displayedCompletedTrick
                ? displayedCompletedTrick.summaryText
                : engineState.lastEventBanner}
            </p>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* UNIFIED ARENA: DEEP 3D SEMI-CIRCLE VAULT TABLE (COMIC) OR             */}
      {/* CALM STATIC 2D CIRCULAR TABLE (CLASSIC)                               */}
      {/* ===================================================================== */}
      <main className="relative flex-1 w-full max-w-5xl mx-auto flex flex-col items-center justify-center px-2 sm:px-6 my-0.5">
        <div className="relative w-full h-[310px] sm:h-[370px]">
          {!isClassic ? (
            /* COMIC 3D MULTI-TIERED SEMI-CIRCLE STADIUM TABLE WITH DEEP 3D RIM & SUNKEN FELT WELL */
            <div
              style={{
                transform: 'perspective(920px) rotateX(25deg)',
                boxShadow: isCuttingShowcase
                  ? '0 14px 0 #9f1239, 0 26px 0 #4c0519, 0 34px 0 #090314, 0 0 70px rgba(244,63,94,0.75), 0 48px 70px rgba(0,0,0,0.95), inset 0 14px 34px rgba(0,0,0,0.8)'
                  : '0 14px 0 #b45309, 0 26px 0 #1e0b3b, 0 34px 0 #090314, 0 48px 70px rgba(0,0,0,0.95), inset 0 14px 36px rgba(0,0,0,0.85)',
              }}
              className={`pointer-events-none absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2 w-[90%] sm:w-[84%] h-[230px] sm:h-[280px] rounded-t-[240px] rounded-b-[52px] transition-colors duration-300 ${
                isCuttingShowcase
                  ? 'bg-[radial-gradient(circle_at_50%_42%,#9f1239_0%,#4c0519_62%,#1f0412_100%)] border-[6px] border-rose-400'
                  : 'bg-[radial-gradient(circle_at_50%_42%,#5b21b6_0%,#2e1065_60%,#13072e_100%)] border-[6px] border-amber-400'
              }`}
            >
              {/* 3D Inner Sculpted Gold Bumper Rim & Recessed Felt Pit */}
              <div
                className={`absolute inset-3 sm:inset-4 rounded-t-[215px] rounded-b-[38px] border-2 border-dashed shadow-[inset_0_12px_28px_rgba(0,0,0,0.75)] ${
                  isCuttingShowcase ? 'border-rose-200/70' : 'border-amber-300/50'
                }`}
              />
              {/* 3D Table Center Watermark Ring */}
              <div className="absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2 w-40 h-20 sm:w-56 sm:h-28 rounded-full border border-amber-300/20 bg-amber-400/5" />
            </div>
          ) : (
            /* CLASSIC STATIC 2D CIRCULAR / OVAL CARD TABLE SURFACE (NO ANIMATIONS) */
            <div
              className={`pointer-events-none absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2 w-[88%] sm:w-[80%] h-[225px] sm:h-[275px] rounded-full bg-gradient-to-b from-[#131c2e] via-[#0d1320] to-[#090d16] border-4 ${
                isCuttingShowcase
                  ? 'border-rose-500 shadow-2xl'
                  : 'border-sky-500/45 shadow-2xl'
              }`}
            >
              <div className="absolute inset-3.5 rounded-full border border-dashed border-sky-400/25" />
            </div>
          )}

          {/* SEATED OPPONENTS AROUND THE CIRCLE / 3D SEMI-CIRCLE PERIMETER */}
          {orderedOpponents.map(({ player, seatNumber }, idx) => {
            const coord = circleCoords[idx] || { left: '50%', top: '11%' };
            const av = getAvatarInfo(player.avatarId);
            const isTurn =
              !isShowingFinishedTrick &&
              engineState.gameState === 'PLAYING' &&
              engineState.players[displayedTurnIndex]?.id === player.id;
            const playedInTrick = visibleTrickPlays.find(t => t.playerId === player.id);
            const isCutterSeat = isCuttingShowcase && cuttingAttackerId === player.id;
            const isVictimSeat = isCuttingShowcase && cuttingVictimId === player.id;

            return (
              <div
                key={player.id}
                data-card-seat={player.id}
                style={{ left: coord.left, top: coord.top }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
              >
                {/* Avatar Portrait with Seat Number & Card Count */}
                <div className="relative">
                  <div
                    style={{
                      borderColor: isCutterSeat ? '#f43f5e' : isVictimSeat ? '#f59e0b' : av.ring,
                      boxShadow: !isClassic
                        ? '0 5px 0 #090314, 0 10px 18px rgba(0,0,0,0.85)'
                        : undefined,
                    }}
                    className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full p-0.5 border-[2.5px] bg-slate-900 shadow-xl ${
                      isClassic
                        ? isCutterSeat
                          ? 'ring-2 ring-rose-500'
                          : isVictimSeat || isTurn
                          ? 'ring-2 ring-amber-400'
                          : ''
                        : isCutterSeat
                        ? 'scale-110 ring-4 ring-rose-500 animate-bounce'
                        : isVictimSeat
                        ? 'scale-105 ring-4 ring-amber-400 animate-pulse'
                        : isTurn
                        ? 'scale-105 ring-4 ring-amber-400 animate-pulse'
                        : ''
                    }`}
                  >
                    <img
                      src={av.img}
                      alt={player.name}
                      className="w-full h-full rounded-full object-cover bg-slate-900"
                    />
                  </div>

                  {/* Seat Number Badge */}
                  <span className="absolute -top-1 -left-1 w-4.5 h-4.5 rounded-full bg-amber-400 text-slate-950 font-black text-[9px] flex items-center justify-center border border-slate-950 shadow">
                    {seatNumber}
                  </span>

                  {/* Hand Card Count Badge */}
                  <span
                    className={`absolute -top-1 -right-2 px-1.5 py-0.5 rounded-full border font-black text-[9px] shadow ${
                      isVictimSeat
                        ? `bg-rose-600 border-white text-white ${isClassic ? '' : 'animate-bounce'}`
                        : 'bg-slate-950 border-amber-400 text-amber-300'
                    }`}
                  >
                    {player.isSafe ? 'SAFE' : `${player.handCount} 🃏`}
                  </span>
                </div>

                {/* Name Pill */}
                <div
                  style={!isClassic ? { boxShadow: '0 2px 0 #090314' } : undefined}
                  className="mt-0.5 px-2 py-0.5 rounded-full bg-slate-950/95 border border-purple-400/50 text-[10px] sm:text-xs font-extrabold text-white shadow whitespace-nowrap"
                >
                  {player.name}
                </div>

                {/* Compact Role / Action Pill (No dangling mini-card fan that overlaps the table) */}
                {isCutterSeat && cuttingCardPlaced ? (
                  <span
                    className={`mt-0.5 px-1.5 py-0.5 rounded-full bg-rose-600 text-white border border-white font-black text-[8px] sm:text-[9px] uppercase shadow whitespace-nowrap ${
                      isClassic ? '' : 'animate-bounce'
                    }`}
                  >
                    ⚡ CUT {cuttingCardPlaced.label}
                  </span>
                ) : isVictimSeat ? (
                  <span
                    className={`mt-0.5 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 border border-slate-950 font-black text-[8px] sm:text-[9px] uppercase shadow whitespace-nowrap ${
                      isClassic ? '' : 'animate-pulse'
                    }`}
                  >
                    +{pickedUpCardsCount} CARDS
                  </span>
                ) : player.isSafe ? (
                  <span className="mt-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-black text-[8px] uppercase shadow">
                    SAFE #{player.safeRank}
                  </span>
                ) : isTurn && player.isBot ? (
                  <span
                    className={`mt-0.5 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 border border-white font-black text-[8px] uppercase shadow whitespace-nowrap ${
                      isClassic ? '' : 'animate-pulse'
                    }`}
                  >
                    ⏳ Thinking...
                  </span>
                ) : playedInTrick ? (
                  <span
                    className={`mt-0.5 px-1.5 py-0.5 rounded-full font-black text-[9px] uppercase shadow ${
                      playedInTrick.isThulla
                        ? `bg-rose-600 text-white border border-white ${isClassic ? '' : 'animate-bounce'}`
                        : 'bg-sky-400 text-slate-950 border border-slate-950'
                    }`}
                  >
                    {playedInTrick.isThulla
                      ? `⚡ ${playedInTrick.card.label}`
                      : `🃏 ${playedInTrick.card.label}`}
                  </span>
                ) : null}
              </div>
            );
          })}

          {/* ================================================================= */}
          {/* CENTER TRICK CARDS AREA (CONTAINED STRICTLY INSIDE TABLE CENTER)  */}
          {/* ================================================================= */}
          <div
            data-card-target="donkey-table"
            className="absolute left-1/2 top-[57%] -translate-x-1/2 -translate-y-1/2 z-30 w-[64%] sm:w-[62%] flex flex-col items-center justify-center pointer-events-none"
          >
            {visibleTrickPlays.length === 0 ? (
              <div
                style={
                  !isClassic
                    ? { boxShadow: '0 5px 0 #090314, 0 10px 20px rgba(0,0,0,0.8)' }
                    : undefined
                }
                className={`px-3.5 py-2 rounded-2xl bg-slate-950/90 border border-dashed text-center max-w-[185px] sm:max-w-[230px] shadow-lg ${
                  isClassic ? 'border-sky-400/50' : 'border-amber-300/60'
                }`}
              >
                <div
                  className={`text-[11px] sm:text-xs font-extrabold uppercase tracking-wider ${
                    isClassic ? 'text-sky-300' : 'text-amber-300'
                  }`}
                >
                  {engineState.isFirstTurnOfRound ? 'First Trick · Lead A♠' : 'Trick Table Clear'}
                </div>
                <div className="text-[10px] text-slate-300 mt-0.5">
                  {isMyTurn ? 'Tap a highlighted card below' : `Waiting for ${activeTurnPlayer?.name || 'lead'}...`}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 pb-5 pt-3">
                {visibleTrickPlays.map((play, idx) => {
                  const isVictimHighest =
                    isCuttingShowcase &&
                    victimHighestLedPlay?.card.id === play.card.id &&
                    !play.isThulla;
                  const isLatest =
                    !isShowingFinishedTrick && idx === visibleTrickPlays.length - 1;
                  const isCardFlying = donkeyInTransitIds.includes(play.card.id);
                  return (
                    <div
                      key={play.card.id}
                      data-donkey-trick-slot={play.card.id}
                      className={isCardFlying ? 'opacity-0' : 'opacity-100'}
                    >
                      {renderDonkeyCard(play.card, {
                        compact: true,
                        isTableCard: true,
                        isCuttingCard: play.isThulla,
                        isVictimHighestCard: isVictimHighest,
                        isLatestPlay: isLatest && !isCardFlying,
                        badgeText: play.isThulla
                          ? 'CUTTING CARD!'
                          : isVictimHighest
                          ? 'PICKS UP PILE'
                          : idx === 0
                          ? 'FIRST LEAD'
                          : undefined,
                        ownerName: play.playerName,
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* BOTTOM OF THE CIRCLE: LOCAL PLAYER ("YOU · SEAT #1") + TURN NOTIFICATION PILL */}
          <div
            style={
              !isClassic
                ? {
                    boxShadow:
                      '0 5px 0 #78350f, 0 9px 0 #090314, 0 14px 22px rgba(0,0,0,0.85)',
                  }
                : undefined
            }
            className={`absolute bottom-0 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1 rounded-full border-2 shadow-xl whitespace-nowrap transition-all ${
              isCuttingShowcase && cuttingAttackerId === myPlayer.id
                ? 'bg-rose-950 border-rose-400 ring-2 ring-rose-400'
                : isCuttingShowcase && cuttingVictimId === myPlayer.id
                ? `bg-amber-950 border-amber-400 ring-2 ring-amber-400 ${isClassic ? '' : 'animate-pulse'}`
                : isMyTurn
                ? isClassic
                  ? 'bg-slate-950 border-amber-400 ring-2 ring-amber-400/60 shadow-2xl'
                  : 'bg-slate-950/95 border-amber-400 ring-2 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.5)]'
                : isClassic
                ? 'bg-slate-950 border-sky-400'
                : 'bg-slate-950/95 border-amber-400/70'
            }`}
          >
            <div className="relative shrink-0">
              <img
                src={myAvatar.img}
                alt={myPlayer.name}
                className="w-7 h-7 rounded-full object-cover border border-amber-300 bg-slate-900"
              />
              <span className="absolute -top-1 -left-1.5 w-4 h-4 rounded-full bg-amber-400 text-slate-950 font-black text-[9px] flex items-center justify-center border border-slate-950">
                {mySeatNumber}
              </span>
            </div>
            <span className="text-xs font-extrabold text-amber-300">
              Seat #{mySeatNumber} · {myPlayer.name} (You)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-purple-900/90 border border-purple-400/40 text-[10px] font-black text-white">
              {myPlayer.handCount} Cards
            </span>

            {/* Turn Notification Pill (Matching Color Clash, Stay Alive & 5-in-a-Row) */}
            {isCuttingShowcase && cuttingAttackerId === myPlayer.id && cuttingCardPlaced ? (
              <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-black text-[10px] sm:text-xs uppercase border border-white shadow">
                ⚡ YOU CUT ({cuttingCardPlaced.label})
              </span>
            ) : isCuttingShowcase && cuttingVictimId === myPlayer.id ? (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] sm:text-xs uppercase border border-slate-950 shadow">
                😱 PICKED UP +{pickedUpCardsCount}
              </span>
            ) : isMyTurn ? (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wide shadow ${
                  isClassic
                    ? 'bg-emerald-500 text-slate-950 border border-black'
                    : 'bg-lime-400 text-slate-950 border-2 border-slate-950 animate-pulse'
                }`}
              >
                👉 YOUR TURN! TAP A CARD ({myLegalCardIds.size})
              </span>
            ) : myPlayer.isSafe ? (
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-black text-[10px] sm:text-xs uppercase border border-slate-950 shadow">
                  🎉 SAFE (#{myPlayer.safeRank})
                </span>
                {screenMode === 'SOLO_GAME' && engineState.gameState === 'PLAYING' && (
                  <button
                    type="button"
                    onClick={handleSimulateRemainingSoloGame}
                    className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-[10px] sm:text-xs uppercase tracking-wider border border-slate-950 shadow cursor-pointer active:scale-95 transition"
                  >
                    ⚡ Simulate
                  </button>
                )}
              </div>
            ) : (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-extrabold ${
                  isClassic
                    ? 'bg-slate-800 text-slate-300 border border-slate-700'
                    : 'bg-slate-800/95 text-slate-300 border border-purple-400/30'
                }`}
              >
                Waiting for {activeTurnPlayer?.name || 'Opponent'}...
              </span>
            )}
          </div>
        </div>
      </main>

      {/* ===================================================================== */}
      {/* BOTTOM IN-HAND CARDS SECTION (MATTE BLACK IN CLASSIC vs 3D IN COMIC)  */}
      {/* ===================================================================== */}
      <section
        data-card-seat={myPlayer.id}
        className="relative z-20 w-full max-w-6xl mx-auto px-3 sm:px-6 pb-3 pt-0.5 flex flex-col items-center"
      >
        {/* Suit Summary Pill */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-1.5">
          <div
            style={
              !isClassic
                ? {
                    boxShadow:
                      '0 5px 0 #92400e, 0 8px 0 #090314, 0 12px 20px rgba(0,0,0,0.75)',
                  }
                : undefined
            }
            className={`px-4 py-1 rounded-full border-2 font-black text-xs flex items-center gap-3 shadow-lg ${
              isClassic
                ? 'bg-[#0e131d] border-sky-400/60 text-slate-100'
                : 'bg-[#fef3c7] border-amber-400 text-slate-950'
            }`}
          >
            {(['spades', 'hearts', 'diamonds', 'clubs'] as DonkeySuit[]).map(s => {
              const symbol = SUIT_SYMBOLS[s];
              const isLed = activeLedSuit === s;
              const isRedSuit = s === 'hearts' || s === 'diamonds';
              return (
                <span
                  key={s}
                  className={`px-2 py-0.5 rounded-full flex items-center gap-1 ${
                    isLed
                      ? isClassic
                        ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400'
                        : 'bg-slate-950 text-amber-300 ring-2 ring-amber-500'
                      : ''
                  }`}
                >
                  <span
                    className={
                      isClassic
                        ? isRedSuit
                          ? 'text-rose-400'
                          : 'text-sky-400'
                        : isLed
                        ? isRedSuit
                          ? 'text-rose-400'
                          : 'text-amber-300'
                        : isRedSuit
                        ? 'text-rose-600'
                        : 'text-slate-900'
                    }
                  >
                    {symbol}
                  </span>
                  <span>x{suitCounts[s]}</span>
                </span>
              );
            })}
          </div>

          {/* Chat & 2D/3D Emoji Button right beside In-Hand Cards */}
          <InGameChatBox
            messages={engineState.chat || []}
            onSendMessage={handleSendDonkeyChatMessage}
            myPlayerId={localPlayerId}
            myPlayerName={playerName || 'Hero Player'}
            isClassic={isClassic}
            gameTitle="Donkey Clash Chat"
          />

          {isMyTurn && engineState.ledSuit && suitCounts[engineState.ledSuit] === 0 && (
            <span
              className={`px-3 py-1 rounded-full bg-rose-600 text-white font-black text-xs uppercase tracking-wider shadow ${
                isClassic ? '' : 'animate-pulse'
              }`}
            >
              No {SUIT_NAMES[engineState.ledSuit]} — Tap Any Card to Play a Cutting Card!
            </span>
          )}
        </div>

        {/* Compact 3D In-Hand Card Rack (All cards visible without horizontal scrolling) */}
        {myPlayer.isSafe ? (
          <div className="w-full py-4 px-4 rounded-3xl bg-emerald-950/85 border-2 border-emerald-400 text-center shadow-xl flex flex-col items-center gap-2.5">
            <div>
              <div className="font-comic text-xl sm:text-2xl text-emerald-300 tracking-wide">
                🎉 YOU ARE SAFE (#{myPlayer.safeRank})!
              </div>
              <p className="text-xs text-emerald-100 mt-0.5">
                You shed all your cards! Watch the remaining bots battle live or simulate straight to the final scoreboard:
              </p>
            </div>

            {screenMode === 'SOLO_GAME' && engineState.gameState === 'PLAYING' && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
                <span className="px-3 py-1.5 rounded-xl bg-emerald-900/80 border border-emerald-400/50 text-emerald-200 font-bold text-xs flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
                  <span>Watching Bots Live...</span>
                </span>
                <button
                  type="button"
                  onClick={handleSimulateRemainingSoloGame}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider border-2 border-slate-950 shadow-[0_4px_0_#000] flex items-center gap-1.5 cursor-pointer active:translate-y-0.5 transition"
                >
                  <Sparkles className="w-4 h-4 fill-slate-950" />
                  <span>⚡ Simulate Remaining Game</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            style={
              !isClassic
                ? {
                    boxShadow:
                      '0 6px 0 #1e1035, 0 12px 24px rgba(0,0,0,0.7), inset 0 2px 6px rgba(0,0,0,0.45)',
                  }
                : undefined
            }
            className={`w-full rounded-2xl px-2 py-2.5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 ${
              isClassic
                ? 'bg-[#080c14]/90 border border-slate-700/80'
                : 'bg-[#190d33]/85 border-2 border-amber-400/50'
            }`}
          >
            {mySortedHand.map(card => {
              const isLegal = myLegalCardIds.has(card.id);
              const isCutting =
                isLegal && engineState.ledSuit !== null && card.suit !== engineState.ledSuit;
              return (
                <div key={card.id} data-hand-card={card.id}>
                  {renderDonkeyCard(card, {
                    onClick: () => handlePlayCard(card),
                    disabled: !isMyTurn || !isLegal || isDonkeyCardInTransit,
                    isLegalHighlight: isMyTurn && isLegal,
                    badgeText: isCutting ? 'CUTTING CARD' : undefined,
                  })}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* GAME OVER MODAL (3D DONKEY LOSER ANIMATION + SAFE RANKINGS)           */}
      {/* ===================================================================== */}
      {engineState.gameState === 'GAME_OVER' && (() => {
        const donkeyPlayer =
          engineState.players.find(p => p.isDonkey) ||
          engineState.players[engineState.players.length - 1];
        const donkeyAvatar = donkeyPlayer ? getAvatarInfo(donkeyPlayer.avatarId) : undefined;
        return (
          <div
            className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/90 backdrop-blur-md overflow-y-auto ${
              isClassic ? '' : 'animate-fade-in'
            }`}
          >
            <div className="w-full max-w-md rounded-3xl bg-[#191230] border-4 border-amber-400 p-4 sm:p-5 text-slate-100 shadow-2xl text-center space-y-3 my-auto max-h-[94vh] overflow-y-auto">
              <div>
                <h2 className="font-comic text-2xl sm:text-3xl text-amber-300 tracking-wide leading-none">
                  DONKEY CLASH COMPLETE!
                </h2>
                <p className="text-[11px] sm:text-xs text-purple-200 font-bold mt-1">
                  {engineState.lastEventBanner}
                </p>
              </div>

              {/* 3D Animated "YOU'RE THE DONKEY!" Card with Loser Name & Donkey Sound */}
              {renderDonkeyLoserShowcase(
                donkeyPlayer?.name || 'LOSER',
                donkeyAvatar?.img,
                true
              )}

              {/* Final Match Leaderboard */}
              <div className="space-y-1.5 text-left max-h-44 overflow-y-auto pt-1">
                {engineState.players
                  .slice()
                  .sort((a, b) => {
                    if (a.isDonkey) return 1;
                    if (b.isDonkey) return -1;
                    return (a.safeRank || 99) - (b.safeRank || 99);
                  })
                  .map(p => {
                    const av = getAvatarInfo(p.avatarId);
                    return (
                      <div
                        key={p.id}
                        className={`p-2.5 rounded-2xl border flex items-center justify-between ${
                          p.isDonkey
                            ? 'bg-rose-950/85 border-rose-500 text-rose-200 ring-1 ring-rose-400'
                            : 'bg-[#120c24] border-emerald-500/40 text-emerald-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={av.img}
                            alt={p.name}
                            className="w-9 h-9 rounded-full object-cover border border-white/40 bg-slate-900 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-extrabold text-xs sm:text-sm text-white truncate">
                              {p.name}
                            </div>
                            <div className="text-[10px] uppercase font-bold">
                              {p.isDonkey ? 'Crowned The Donkey 🫏' : `Escaped Safe #${p.safeRank}`}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-xl font-black text-[11px] shrink-0 ${
                            p.isDonkey ? 'bg-rose-600 text-white' : 'bg-emerald-500 text-slate-950'
                          }`}
                        >
                          {p.isDonkey ? 'DONKEY 🫏' : `SAFE #${p.safeRank}`}
                        </span>
                      </div>
                    );
                  })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                {screenMode === 'SOLO_GAME' ? (
                  <button
                    type="button"
                    onClick={handleRestartSoloRound}
                    className="py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Play Again</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit('donkey:rematch', {
                        roomId: engineState.roomId,
                        playerId: localPlayerId,
                      })
                    }
                    className="py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Rematch</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLeaveToSetup}
                  className="py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  Setup / Hub
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Online Chat Drawer Modal (only when in Online Room) */}
      {showChatDrawer && screenMode === 'ONLINE_GAME' && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#18112c] border-2 border-purple-400 rounded-3xl p-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="font-comic text-xl text-amber-300">Room Chat</span>
              <button
                type="button"
                onClick={() => setShowChatDrawer(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="h-48 overflow-y-auto space-y-2 bg-[#110b22] p-3 rounded-2xl mb-3 text-xs">
              {engineState.chat.map(msg => (
                <div key={msg.id}>
                  <strong className="text-amber-300">{msg.senderName}: </strong>
                  <span className="text-slate-200">{msg.text}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#110b22] border border-purple-500/40 text-xs text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Pause, Save & Exit, and Multiplayer Bot Overtake Modal */}
      <GamePauseSaveModal
        isOpen={isPaused}
        gameTitle="Donkey Clash"
        isMultiplayer={screenMode === 'ONLINE_GAME'}
        isClassic={isClassic}
        onResume={() => setIsPaused(false)}
        onSaveAndExit={screenMode === 'SOLO_GAME' ? handleSaveAndExitDonkey : undefined}
        onAbandonOrLeave={() => {
          setIsPaused(false);
          if (screenMode === 'SOLO_GAME') {
            clearSoloGameState('DONKEY');
            setSavedDonkeyGame(null);
          }
          handleLeaveToSetup();
        }}
        onRestart={() => {
          setIsPaused(false);
          if (screenMode === 'SOLO_GAME') {
            handleRestartSoloRound();
          } else {
            socketRef.current?.emit('donkey:rematch', {
              roomId: engineState.roomId,
              playerId: localPlayerId,
            });
          }
        }}
      />

      <FlyingCardOverlay
        flights={donkeyFlights.map(
          (f): CardFlightItem => ({
            id: f.id,
            fromX: f.fromX,
            fromY: f.fromY,
            toX: f.toX,
            toY: f.toY,
            startFaceDown: !f.isLocalPlayer,
            durationMs: CARD_FLIGHT_DURATION_MS,
            cardNode: renderDonkeyCard(f.card, {
              compact: true,
              isTableCard: true,
              isCuttingCard: f.isThulla,
            }),
            cardBackNode: <DefaultCardBack accent="purple" />,
          })
        )}
      />
      <TableEmoteOverlay activeGame="DONKEY" showEmoteButton={!isPaused} />
    </div>
  );
};
