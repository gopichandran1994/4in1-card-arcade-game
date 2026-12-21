import React, { useState, useEffect, useRef } from 'react';
import {
  Swords,
  Sparkles,
  Users,
  Share2,
  Play,
  Bomb,
  Palette,
  Flame,
  Crown,
  ShieldCheck,
  Save,
  Trophy,
  Gift,
  Coins,
  ShoppingBag,
  User,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  MessageSquareOff,
} from 'lucide-react';
import { VisualStyleTheme } from './StayAliveGame';
import { APP_GAME_ICON } from '../utils/gameLogos';
import { GameThumbnailPreview } from './GameThumbnailPreview';
import { getAllSavedSoloGames, formatSavedTimeAgo } from '../utils/savedGamesManager';
import { CareerStatsModal } from './CareerStatsModal';
import { ArcadeDailyHubModal } from './ArcadeDailyHubModal';
import { PlayerProfileModal } from './PlayerProfileModal';
import {
  getLevelAndRankInfo,
  getUnclaimedRewardsCount,
  loadArcadeProgression,
} from '../utils/arcadeProgressionManager';
import { getComicProfileAvatarById } from '../utils/profileAvatars';
import { soundFx } from '../utils/audio';
import { useMobileBackHandler } from '../utils/mobileBackNavigation';
import { usePlatformChatLocked, useInGameChatEnabled } from '../utils/chatPreferences';
import { isWebGamePortalHost } from '../utils/portalEnvironment';

interface GameHubProps {
  onSelectGame: (game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY') => void;
  onOpenShareModal?: () => void;
  visualTheme: VisualStyleTheme;
  onChangeVisualTheme: (theme: VisualStyleTheme) => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
}

export const GameHub: React.FC<GameHubProps> = ({
  onSelectGame,
  onOpenShareModal,
  visualTheme,
  onChangeVisualTheme,
  playerName,
  onPlayerNameChange,
}) => {
  const isClassic = visualTheme === 'classic';
  const isStaticPortal = isWebGamePortalHost();
  const [savedGames, setSavedGames] = useState(() => getAllSavedSoloGames());
  const [isCareerStatsOpen, setIsCareerStatsOpen] = useState(false);
  const [isDailyHubOpen, setIsDailyHubOpen] = useState(false);
  const [dailyHubTab, setDailyHubTab] = useState<'DAILY' | 'QUESTS' | 'BOSSES' | 'SHOP'>('DAILY');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [arcadeProg, setArcadeProg] = useState(() => loadArcadeProgression());
  const [chatEnabled, setChatEnabled] = useInGameChatEnabled();
  const isPlatformChatLocked = usePlatformChatLocked();
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useMobileBackHandler(isMenuOpen, () => {
    setIsMenuOpen(false);
  });

  useMobileBackHandler(isCareerStatsOpen, () => {
    setIsCareerStatsOpen(false);
  });

  useEffect(() => {
    const refreshSaved = () => setSavedGames(getAllSavedSoloGames());
    const refreshProg = () => setArcadeProg(loadArcadeProgression());
    window.addEventListener('saved-games-updated', refreshSaved);
    window.addEventListener('arcade-progression-updated', refreshProg);
    return () => {
      window.removeEventListener('saved-games-updated', refreshSaved);
      window.removeEventListener('arcade-progression-updated', refreshProg);
    };
  }, []);

  useEffect(() => {
    setAvatarImgFailed(false);
  }, [arcadeProg.equippedProfileAvatarId]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const levelInfo = getLevelAndRankInfo(arcadeProg.xp);
  const unclaimedCount = getUnclaimedRewardsCount(arcadeProg);
  const equippedProfileAvatar = getComicProfileAvatarById(arcadeProg.equippedProfileAvatarId);
  const displayName = playerName?.trim() || 'Player';
  const avatarInitials = displayName
    .split(/\s+/)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const openDailyHub = (tab: 'DAILY' | 'QUESTS' | 'BOSSES' | 'SHOP' = 'DAILY') => {
    soundFx.playButton();
    setIsMenuOpen(false);
    setDailyHubTab(tab);
    setIsDailyHubOpen(true);
  };

  const openProfile = () => {
    soundFx.playButton();
    setIsMenuOpen(false);
    setIsProfileOpen(true);
  };

  const openStats = () => {
    soundFx.playButton();
    setIsMenuOpen(false);
    setIsCareerStatsOpen(true);
  };

  const openShare = () => {
    if (!onOpenShareModal) return;
    soundFx.playButton();
    setIsMenuOpen(false);
    onOpenShareModal();
  };

  return (
    <div
      className={`min-h-screen w-full flex flex-col justify-between select-none overflow-x-hidden transition-colors duration-300 ${
        isClassic
          ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-emerald-950 text-slate-100 font-sans'
          : 'bg-slate-950 comic-dots text-white'
      }`}
    >
      {/* Top Arcade Header: Clean 3-Zone Layout */}
      <header
        className={`sticky top-0 z-40 w-full transition-colors ${
          isClassic
            ? 'bg-slate-950/90 backdrop-blur-md border-b border-slate-800/90'
            : 'bg-slate-950/95 backdrop-blur-md border-b-2 border-amber-400/80'
        }`}
      >
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Brand Wordmark (single line, responsive so right profile menu never clips) */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <img
              src={APP_GAME_ICON}
              alt="4 in 1 Card Mania"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover shrink-0 shadow-md ${
                isClassic
                  ? 'border border-emerald-400/70'
                  : 'border border-amber-400/80'
              }`}
            />
            <h1
              className={`truncate leading-none ${
                isClassic
                  ? 'font-extrabold text-sm sm:text-xl tracking-tight text-white'
                  : 'font-comic text-base sm:text-2xl tracking-wide sm:tracking-wider text-amber-400'
              }`}
            >
              HERO CARD ARCADE
            </h1>
          </div>

          {/* Zone 2: Primary Single-Line Navigation (Desktop) */}
          <nav
            aria-label="Arcade navigation"
            className="hidden lg:flex items-center gap-1"
          >
            <button
              type="button"
              onClick={() => openDailyHub('DAILY')}
              title="Daily login streak, missions, lucky card flip, and boss ladder"
              className="px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-200 hover:text-white hover:bg-slate-800/80 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <Gift className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Daily Rewards</span>
              {unclaimedCount > 0 && (
                <span className="text-xs font-extrabold text-amber-300 tabular-nums">
                  ({unclaimedCount})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openDailyHub('SHOP')}
              title="Spend coins on portrait frames, card tables, victory effects, and character avatars"
              className="px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-200 hover:text-white hover:bg-slate-800/80 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <ShoppingBag className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Shop</span>
            </button>

            <button
              type="button"
              onClick={openStats}
              title="View your match history, win rates, and level progression across all 4 games"
              className="px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-200 hover:text-white hover:bg-slate-800/80 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <Trophy className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Stats</span>
            </button>

            <button
              type="button"
              onClick={openProfile}
              title="Customize your display name, prestige title, and 10 comic avatars"
              className="px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-200 hover:text-white hover:bg-slate-800/80 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <User className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Profile</span>
            </button>
          </nav>

          {/* Zone 3: Unified Player Account & Arcade Menu */}
          <div ref={menuContainerRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setIsMenuOpen(prev => !prev);
              }}
              aria-expanded={isMenuOpen}
              aria-haspopup="menu"
              aria-label={
                unclaimedCount > 0
                  ? `Open player menu (${unclaimedCount} unclaimed rewards)`
                  : 'Open player menu'
              }
              className={`h-10 sm:h-11 pl-1.5 pr-2 sm:pr-3 rounded-xl flex items-center gap-1.5 sm:gap-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                isClassic
                  ? isMenuOpen
                    ? 'bg-slate-800 text-white border border-emerald-400/70'
                    : unclaimedCount > 0
                      ? 'bg-slate-900 hover:bg-slate-800 text-slate-100 border border-amber-400/80'
                      : 'bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-700/90'
                  : isMenuOpen
                    ? 'bg-slate-800 text-white border-2 border-amber-400'
                    : unclaimedCount > 0
                      ? 'bg-slate-900 hover:bg-slate-800 text-white border border-amber-400'
                      : 'bg-slate-900 hover:bg-slate-800 text-white border border-amber-400/60'
              }`}
            >
              <div className="relative shrink-0">
                <div className="w-7 h-7 rounded-lg overflow-hidden bg-slate-800 border border-slate-600/80 flex items-center justify-center">
                  {!avatarImgFailed ? (
                    <img
                      src={equippedProfileAvatar.imageUrl}
                      alt={equippedProfileAvatar.name}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] font-extrabold text-amber-300">
                      {avatarInitials}
                    </span>
                  )}
                </div>
                {unclaimedCount > 0 && (
                  <span
                    title={`${unclaimedCount} unclaimed reward${unclaimedCount === 1 ? '' : 's'}`}
                    className="lg:hidden absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-amber-400 text-slate-950 border-2 border-slate-950 text-[10px] font-black leading-none flex items-center justify-center tabular-nums shadow"
                  >
                    {unclaimedCount > 9 ? '9+' : unclaimedCount}
                  </span>
                )}
              </div>

              <span className="max-w-[72px] sm:max-w-[112px] truncate text-slate-100">
                {displayName}
              </span>

              <span
                aria-hidden="true"
                className="hidden sm:inline text-slate-600"
              >
                ·
              </span>

              <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-amber-300 tabular-nums">
                <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                {arcadeProg.coins.toLocaleString()}
              </span>

              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                  isMenuOpen ? 'rotate-180 text-white' : ''
                }`}
              />
            </button>

            {/* Clean, Self-Explanatory Arcade Menu Popover */}
            {isMenuOpen && (
              <div
                role="menu"
                className={`absolute right-0 mt-2 w-[min(calc(100vw-1.5rem),340px)] rounded-2xl p-2 shadow-2xl z-50 ${
                  isClassic
                    ? 'bg-slate-900 border border-slate-700/90 text-slate-100'
                    : 'bg-slate-900 border-2 border-amber-400 text-white'
                }`}
              >
                {/* Player Summary Header */}
                <div className="px-3 py-2.5 flex items-center justify-between gap-3 border-b border-slate-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl overflow-hidden bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                      {!avatarImgFailed ? (
                        <img
                          src={equippedProfileAvatar.imageUrl}
                          alt={equippedProfileAvatar.name}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-extrabold text-amber-300">
                          {avatarInitials}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {displayName}
                      </div>
                      <div className="text-xs text-slate-400 tabular-nums truncate">
                        Level {levelInfo.level} · {levelInfo.rankName}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="inline-flex items-center gap-1 text-sm font-extrabold text-amber-300 tabular-nums">
                      <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      {arcadeProg.coins.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-slate-400">Coins</div>
                  </div>
                </div>

                {/* Clear Navigation Rows with Plain-English Descriptions */}
                <div className="py-1.5 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={openProfile}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-amber-300 shrink-0">
                        <User className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white leading-tight">
                          Profile &amp; Avatars
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">
                          Change name, title &amp; 10 comic avatars
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openDailyHub('DAILY')}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-amber-400 shrink-0">
                        <Gift className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white leading-tight flex items-center gap-2 flex-wrap">
                          <span>Daily Rewards &amp; Missions</span>
                          {unclaimedCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/50 text-[11px] font-extrabold text-amber-300 tabular-nums">
                              {unclaimedCount} ready
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">
                          Login streak, quests, lucky flip &amp; bosses
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openDailyHub('SHOP')}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-sky-400 shrink-0">
                        <ShoppingBag className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white leading-tight">
                          Cosmetic Shop
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">
                          Unlock frames, card tables, effects &amp; heroes
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={openStats}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-emerald-400 shrink-0">
                        <Trophy className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white leading-tight">
                          Career Stats
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">
                          Win rates, match records &amp; XP level
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  {onOpenShareModal && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={openShare}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-300 shrink-0">
                          <Share2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white leading-tight">
                            Share &amp; Install APK
                          </div>
                          <div className="text-xs text-slate-400 truncate mt-0.5">
                            Invite friends or install on Android
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  )}
                </div>

                {/* Visual Style Segmented Control */}
                <div className="px-3 pt-2.5 pb-1.5 border-t border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-200">Visual Theme</div>
                    <div className="text-[11px] text-slate-400">Table &amp; card style</div>
                  </div>
                  <div
                    className="flex items-center p-1 rounded-lg bg-slate-950 border border-slate-800 shrink-0"
                    role="group"
                    aria-label="Visual theme switcher"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        onChangeVisualTheme('classic');
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                        isClassic
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Palette className="w-3.5 h-3.5 shrink-0" />
                      <span>Classic</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        onChangeVisualTheme('comic');
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                        !isClassic
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Comic</span>
                    </button>
                  </div>
                </div>

                {/* In-Game Chat On / Off Toggle */}
                {!isPlatformChatLocked && (
                <div className="px-3 pt-2 pb-1.5 border-t border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-200">In-Game Chat</div>
                    <div className="text-[11px] text-slate-400">Chat &amp; emoji popups</div>
                  </div>
                  <div
                    className="flex items-center p-1 rounded-lg bg-slate-950 border border-slate-800 shrink-0"
                    role="group"
                    aria-label="In-game chat toggle"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setChatEnabled(true);
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                        chatEnabled
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>On</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setChatEnabled(false);
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                        !chatEnabled
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <MessageSquareOff className="w-3.5 h-3.5 shrink-0" />
                      <span>Off</span>
                    </button>
                  </div>
                </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Game Selection Grid */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-8 flex flex-col items-center justify-center">
        <div className="text-center mb-5 sm:mb-7">
          <div className="text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
            {isClassic
              ? isStaticPortal
                ? '4-in-1 Classic & Illustrated Editions · Smart AI & Pass-and-Play'
                : '4-in-1 Classic & Illustrated Editions · Solo AI & Live Online Rooms'
              : '4-in-1 Card Clash Suite · Choose Your Table'}
          </div>
          <h2
            className={
              isClassic
                ? 'font-extrabold text-3xl sm:text-5xl tracking-tight text-white'
                : 'font-comic text-4xl sm:text-6xl tracking-wider text-white text-stroke-sm drop-shadow'
            }
          >
            SELECT A CARD GAME TO PLAY
          </h2>
        </div>

        {/* 4-Card Game Selection Grid: #1 Color Clash, #2 Stay Alive, #3 5-in-a-Row, #4 Donkey Clash */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 w-full">
          {/* =============================================================== */}
          {/* GAME #1: COLOR CLASH (CLASSIC 108-CARD CLASH)                   */}
          {/* =============================================================== */}
          <div
            onClick={() => onSelectGame('COLOR_CLASH')}
            className={`group relative rounded-3xl p-5 sm:p-6 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 cursor-pointer overflow-hidden ${
              isClassic
                ? 'bg-slate-900/90 border border-red-500/40 shadow-2xl'
                : 'bg-gradient-to-b from-slate-900 to-slate-950 border-4 border-red-500 comic-shadow-lg'
            }`}
          >
            <div className="flex items-center justify-between mb-3 text-xs font-bold">
              <span className="text-red-400 uppercase tracking-wider">01 · Featured Card Game</span>
              <span className="text-amber-300 flex items-center gap-1">
                <Users className="w-3.5 h-3.5" /> {isStaticPortal ? '2–10 Players · Smart AI' : '2–10 Players · Solo & Online'}
              </span>
            </div>

            <div
              className={`relative w-full rounded-2xl overflow-hidden shadow-inner mb-4 flex flex-col ${
                isClassic
                  ? 'border border-red-500/35 bg-white'
                  : 'border-4 border-slate-950 bg-white'
              }`}
            >
              <GameThumbnailPreview
                game="COLOR_CLASH"
                visualTheme={visualTheme}
                alt={isClassic ? 'Color Clash 2D Classic Logo' : 'Color Clash 3D Comic Logo'}
              />
              <div className="w-full px-3 py-1.5 bg-slate-950/95 border-t border-amber-400/30 text-[11px] font-bold text-amber-200 flex items-center justify-center gap-1.5 truncate">
                <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">{isClassic ? '2D Classic Cards' : '3D Table & Cards'} · Easy/Medium/Hard AI · Last Call</span>
              </div>
            </div>

            <div>
              <h3
                className={
                  isClassic
                    ? 'font-extrabold text-2xl sm:text-3xl text-white tracking-tight'
                    : 'font-comic text-3xl sm:text-4xl text-amber-400 tracking-wide'
                }
              >
                01. Color Clash
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 font-medium mt-1 mb-4">
                {isStaticPortal
                  ? 'Match colors, numbers, and Action cards across a semi-circle card table! Play Solo against 1–9 smart AI bots with Easy, Medium & Hard difficulty!'
                  : 'Match colors, numbers, and Action cards across a semi-circle card table! Play Solo vs 1–9 smart AI bots or host/join 2–10 player Online Rooms!'}
              </p>

              {savedGames.COLOR_CLASH && (
                <div className="mb-3 px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-xs font-extrabold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate">
                    <Save className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">Saved Game: {savedGames.COLOR_CLASH.summary}</span>
                  </span>
                  <span className="text-[10px] text-emerald-300 shrink-0">
                    {formatSavedTimeAgo(savedGames.COLOR_CLASH.savedAt)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectGame('COLOR_CLASH');
                }}
                className={`w-full py-3 rounded-2xl flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-95 ${
                  isClassic
                    ? 'bg-red-500 hover:bg-red-400 text-white font-extrabold text-base'
                    : 'bg-gradient-to-r from-red-500 via-amber-400 to-yellow-400 hover:from-red-400 hover:to-yellow-300 text-slate-950 border-3 border-black font-comic text-2xl tracking-wider'
                }`}
              >
                <Play className="w-5 h-5 fill-current" />
                <span>{savedGames.COLOR_CLASH ? 'Resume / Play #1: Color Clash' : 'Play #1: Color Clash'}</span>
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* GAME #2: STAY ALIVE                                             */}
          {/* =============================================================== */}
          <div
            onClick={() => onSelectGame('STAY_ALIVE')}
            className={`group relative rounded-3xl p-5 sm:p-6 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 cursor-pointer overflow-hidden ${
              isClassic
                ? 'bg-slate-900/90 border border-emerald-500/40 shadow-2xl'
                : 'bg-gradient-to-b from-slate-900 to-slate-950 border-4 border-lime-400 comic-shadow-lg'
            }`}
          >
            <div className="flex items-center justify-between mb-3 text-xs font-bold">
              <span className="text-emerald-400 uppercase tracking-wider">02 · Card Survival Game</span>
              <span className="text-emerald-300 flex items-center gap-1">
                <Users className="w-3.5 h-3.5" /> 2–6 Players · Hybrid AI
              </span>
            </div>

            <div
              className={`relative w-full rounded-2xl overflow-hidden shadow-inner mb-4 flex flex-col ${
                isClassic
                  ? 'border border-emerald-500/35 bg-slate-950'
                  : 'border-4 border-slate-950 bg-slate-950'
              }`}
            >
              <GameThumbnailPreview
                game="STAY_ALIVE"
                visualTheme={visualTheme}
                alt={isClassic ? 'Stay Alive 2D Classic Logo' : 'Stay Alive 3D Comic Logo'}
              />
              <div className="w-full px-3 py-1.5 bg-slate-950/95 border-t border-emerald-400/30 text-[11px] font-bold text-emerald-200 flex items-center justify-center gap-1.5 truncate">
                <Bomb className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span className="truncate">Bomb Cards · Re-Deal &amp; Wilds · Sudden Death &amp; Teams</span>
              </div>
            </div>

            <div>
              <h3
                className={
                  isClassic
                    ? 'font-extrabold text-2xl sm:text-3xl text-white tracking-tight'
                    : 'font-comic text-3xl sm:text-4xl text-lime-400 tracking-wide'
                }
              >
                02. Stay Alive
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 font-medium mt-1 mb-4">
                {isStaticPortal
                  ? 'Fast-paced card survival! Play number cards up to 21, unleash Wilds & Bombs, and protect your 5 A-L-I-V-E lives against 1–5 smart AI bots!'
                  : 'Fast-paced card survival! Play number cards up to 21, unleash Wilds & Bombs, and protect your 5 A-L-I-V-E lives against 1–5 AI Bots or Friends online!'}
              </p>

              {savedGames['STAY_ALIVE'] && (
                <div className="mb-3 px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-xs font-extrabold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate">
                    <Save className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">Saved Game: {savedGames['STAY_ALIVE'].summary}</span>
                  </span>
                  <span className="text-[10px] text-emerald-300 shrink-0">
                    {formatSavedTimeAgo(savedGames['STAY_ALIVE'].savedAt)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectGame('STAY_ALIVE');
                }}
                className={`w-full py-3 rounded-2xl flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-95 ${
                  isClassic
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-base'
                    : 'bg-gradient-to-r from-lime-400 via-emerald-400 to-green-500 hover:from-lime-300 hover:to-green-400 text-slate-950 border-3 border-black font-comic text-2xl tracking-wider'
                }`}
              >
                <Play className="w-5 h-5 fill-slate-950" />
                <span>{savedGames['STAY_ALIVE'] ? 'Resume / Play #2: Stay Alive' : 'Play #2: Stay Alive'}</span>
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* GAME #3: 5-IN-A-ROW: HERO CLASH                                 */}
          {/* =============================================================== */}
          <div
            onClick={() => onSelectGame('FIVE_IN_A_ROW')}
            className={`group relative rounded-3xl p-5 sm:p-6 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 cursor-pointer overflow-hidden ${
              isClassic
                ? 'bg-slate-900/90 border border-amber-500/40 shadow-2xl'
                : 'bg-gradient-to-b from-slate-900 to-slate-950 border-4 border-amber-400 comic-shadow-lg'
            }`}
          >
            <div className="flex items-center justify-between mb-3 text-xs font-bold">
              <span className="text-amber-400 uppercase tracking-wider">03 · Board &amp; Card Strategy</span>
              <span className="text-amber-300 flex items-center gap-1">
                <Swords className="w-3.5 h-3.5" /> {isStaticPortal ? '1–4 Bots · 2v2 Teams · Pass & Play' : '1–4 Bots · 2v2 Teams · Online'}
              </span>
            </div>

            <div
              className={`relative w-full rounded-2xl overflow-hidden mb-4 shadow-inner flex flex-col ${
                isClassic
                  ? 'border border-amber-500/35 bg-slate-950'
                  : 'border-4 border-slate-950 bg-slate-950'
              }`}
            >
              <GameThumbnailPreview
                game="FIVE_IN_A_ROW"
                visualTheme={visualTheme}
                alt={isClassic ? '5-in-a-Row 2D Classic Logo' : '5-in-a-Row 3D Comic Logo'}
              />
              <div className="w-full px-3 py-1.5 bg-slate-950/95 border-t border-amber-400/30 text-[11px] font-bold text-amber-200 flex items-center justify-center gap-1.5 truncate">
                <Swords className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  {isStaticPortal
                    ? 'Solo vs 1–4 Bots · 2v2 Teams · Local Pass & Play'
                    : 'Solo vs 1–4 Bots · 2v2 Teams · Online Rooms'}
                </span>
              </div>
            </div>

            <div>
              <h3
                className={
                  isClassic
                    ? 'font-extrabold text-2xl sm:text-3xl text-white tracking-tight'
                    : 'font-comic text-3xl sm:text-4xl text-amber-400 tracking-wide'
                }
              >
                03. 5-in-a-Row
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 font-medium mt-1 mb-4">
                {isStaticPortal
                  ? 'Play Solo vs 1 to 4 AI Bots, team up in 2 vs. 2 Team Match (4 Players), or share the screen in Local Pass & Play on the 10×10 board!'
                  : 'Play Solo vs 1 to 4 AI Bots, team up in 2 vs. 2 Team Match (4 Players), or play Online 1 vs Friends & Bots up to 4 players on the 10×10 board!'}
              </p>

              {savedGames.FIVE_IN_A_ROW && (
                <div className="mb-3 px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-xs font-extrabold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate">
                    <Save className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">Saved Game: {savedGames.FIVE_IN_A_ROW.summary}</span>
                  </span>
                  <span className="text-[10px] text-emerald-300 shrink-0">
                    {formatSavedTimeAgo(savedGames.FIVE_IN_A_ROW.savedAt)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectGame('FIVE_IN_A_ROW');
                }}
                className={`w-full py-3 rounded-2xl flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-95 ${
                  isClassic
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-base'
                    : 'bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-3 border-black font-comic text-2xl tracking-wider'
                }`}
              >
                <Swords className="w-5 h-5" />
                <span>{savedGames.FIVE_IN_A_ROW ? 'Resume / Play #3: 5-in-a-Row' : 'Play #3: 5-in-a-Row'}</span>
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* GAME #4: DONKEY CLASH (TRICK & CUTTING CARD SHEDDING GAME)      */}
          {/* =============================================================== */}
          <div
            onClick={() => onSelectGame('DONKEY')}
            className={`group relative rounded-3xl p-5 sm:p-6 flex flex-col justify-between hover:-translate-y-1 transition-all duration-200 cursor-pointer overflow-hidden ${
              isClassic
                ? 'bg-slate-900/90 border border-sky-500/40 shadow-2xl'
                : 'bg-gradient-to-b from-[#1a1333] to-slate-950 border-4 border-purple-400 comic-shadow-lg'
            }`}
          >
            <div className="flex items-center justify-between mb-3 text-xs font-bold">
              <span className="text-purple-300 uppercase tracking-wider">04 · Trick &amp; Cutting Card</span>
              <span className="text-amber-300 flex items-center gap-1">
                <Crown className="w-3.5 h-3.5" /> 3–6 Players · Easy/Med/Hard AI
              </span>
            </div>

            {/* Donkey Clash Logo Artwork Box */}
            <div
              className={`relative w-full rounded-2xl overflow-hidden shadow-inner mb-4 flex flex-col ${
                isClassic
                  ? 'border border-sky-500/35 bg-slate-950'
                  : 'border-4 border-slate-950 bg-slate-950'
              }`}
            >
              <GameThumbnailPreview
                game="DONKEY"
                visualTheme={visualTheme}
                alt={isClassic ? 'Donkey Clash 2D Classic Logo' : 'Donkey Clash 3D Comic Logo'}
              />
              <div className="w-full px-3 py-1.5 bg-slate-950/95 border-t border-purple-400/30 text-[10px] sm:text-[11px] font-bold text-purple-200 flex items-center justify-center gap-1.5 truncate">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  {isClassic
                    ? isStaticPortal
                      ? '2D Classic Cards · Static 2D Table · Smart AI'
                      : '2D Classic Cards · Static 2D Table · Online'
                    : isStaticPortal
                    ? '3D Foil Cards · 4 Original Themes · Smart AI'
                    : '3D Foil Cards · 3D Semi-Circle Table · Online'}
                </span>
              </div>
            </div>

            <div>
              <h3
                className={
                  isClassic
                    ? 'font-extrabold text-2xl sm:text-3xl text-white tracking-tight'
                    : 'font-comic text-3xl sm:text-4xl text-purple-300 tracking-wide'
                }
              >
                04. Donkey Clash
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 font-medium mt-1 mb-4">
                Start with the Ace of Spades (A♠), follow suit to discard clean tricks, or play an off-suit Cutting Card to force the highest card holder to pick up the pile!
              </p>

              {savedGames.DONKEY && (
                <div className="mb-3 px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-xs font-extrabold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate">
                    <Save className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">Saved Game: {savedGames.DONKEY.summary}</span>
                  </span>
                  <span className="text-[10px] text-emerald-300 shrink-0">
                    {formatSavedTimeAgo(savedGames.DONKEY.savedAt)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectGame('DONKEY');
                }}
                className={`w-full py-3 rounded-2xl flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-95 ${
                  isClassic
                    ? 'bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-base'
                    : 'bg-gradient-to-r from-purple-500 via-amber-400 to-yellow-400 hover:from-purple-400 hover:to-yellow-300 text-slate-950 border-3 border-black font-comic text-2xl tracking-wider'
                }`}
              >
                <Crown className="w-5 h-5" />
                <span>{savedGames.DONKEY ? 'Resume / Play #4: Donkey Clash' : 'Play #4: Donkey Clash'}</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full py-3 px-4 text-center text-xs text-slate-500 font-semibold border-t border-slate-900">
        Hero Card Arcade · featuring <span className="text-red-400">#1 Color Clash</span>,{' '}
        <span className="text-emerald-400">#2 Stay Alive</span>,{' '}
        <span className="text-amber-400">#3 5-in-a-Row</span> &amp;{' '}
        <span className="text-purple-400">#4 Donkey Clash</span>
      </footer>

      <CareerStatsModal
        isOpen={isCareerStatsOpen}
        onClose={() => setIsCareerStatsOpen(false)}
        visualTheme={visualTheme}
        onSelectGame={onSelectGame}
        playerName={playerName}
        onOpenProfile={() => {
          setIsCareerStatsOpen(false);
          setIsProfileOpen(true);
        }}
      />

      <ArcadeDailyHubModal
        isOpen={isDailyHubOpen}
        onClose={() => setIsDailyHubOpen(false)}
        visualTheme={visualTheme}
        onSelectGame={onSelectGame}
        initialTab={dailyHubTab}
      />

      <PlayerProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        visualTheme={visualTheme}
        playerName={playerName}
        onPlayerNameChange={onPlayerNameChange}
        onOpenDailyHub={() => openDailyHub('QUESTS')}
      />
    </div>
  );
};
