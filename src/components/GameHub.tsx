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
      className={`min-h-full md:h-[100dvh] md:max-h-[100dvh] w-full flex flex-col justify-between select-none overflow-x-clip md:overflow-hidden touch-pan-y transition-colors duration-300 ${
        isClassic
          ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-emerald-950 text-slate-100 font-sans'
          : 'bg-slate-950 comic-dots text-white'
      }`}
    >
      {/* Top Arcade Header: Clean 3-Zone Layout */}
      <header
        className={`sticky top-0 z-40 w-full shrink-0 transition-colors ${
          isClassic
            ? 'bg-slate-950/90 backdrop-blur-md border-b border-slate-800/90'
            : 'bg-slate-950/95 backdrop-blur-md border-b-2 border-amber-400/80'
        }`}
      >
        <div className="max-w-7xl mx-auto px-2.5 sm:px-5 h-12 sm:h-14 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Brand Wordmark (single line, responsive so right profile menu never clips) */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <img
              src={APP_GAME_ICON}
              alt="4 in 1 Card Mania"
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover shrink-0 shadow-md ${
                isClassic
                  ? 'border border-emerald-400/70'
                  : 'border border-amber-400/80'
              }`}
            />
            <h1
              className={`truncate leading-none ${
                isClassic
                  ? 'font-extrabold text-sm sm:text-lg tracking-tight text-white'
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
              className={`h-9 sm:h-10 pl-1.5 pr-2 sm:pr-3 rounded-xl flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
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
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg overflow-hidden bg-slate-800 border border-slate-600/80 flex items-center justify-center">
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
                className={`absolute right-0 mt-2 w-[min(calc(100vw-1.5rem),340px)] max-h-[calc(100dvh-4.5rem)] overflow-y-auto rounded-2xl p-2 shadow-2xl z-50 ${
                  isClassic
                    ? 'bg-slate-900 border border-slate-700/90 text-slate-100'
                    : 'bg-slate-900 border-2 border-amber-400 text-white'
                }`}
              >
                {/* Player Summary Header */}
                <div className="px-3 py-2 flex items-center justify-between gap-3 border-b border-slate-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl overflow-hidden bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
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
                <div className="py-1 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={openProfile}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-amber-300 shrink-0">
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
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-amber-400 shrink-0">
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
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-sky-400 shrink-0">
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
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-emerald-400 shrink-0">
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
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/90 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-300 shrink-0">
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
                <div className="px-3 pt-2 pb-1.5 border-t border-slate-800 flex items-center justify-between gap-3">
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
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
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
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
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
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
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
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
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

      {/* Main Game Selection Grid: Single-row 4-col on desktop/portal frames, compact 2x2 on mobile portrait */}
      <main className="flex-1 min-h-0 w-full max-w-7xl mx-auto px-2.5 sm:px-4 lg:px-6 py-2 sm:py-3 flex flex-col items-center justify-center">
        <div className="text-center mb-2 sm:mb-3 shrink-0">
          <div className="text-[10px] sm:text-[11px] font-bold text-amber-400 uppercase tracking-widest leading-tight">
            {isClassic
              ? '4-in-1 Card Suite · Solo AI & Live Online Rooms'
              : '4-in-1 Card Clash Suite · Choose Your Table'}
          </div>
          <h2
            className={
              isClassic
                ? 'font-extrabold text-xl sm:text-2xl lg:text-3xl tracking-tight text-white leading-tight'
                : 'font-comic text-2xl sm:text-3xl lg:text-4xl tracking-wider text-white text-stroke-sm drop-shadow leading-tight'
            }
          >
            SELECT A CARD GAME TO PLAY
          </h2>
        </div>

        {/* 4-Card Game Selection Grid: #1 Color Clash, #2 Stay Alive, #3 5-in-a-Row, #4 Donkey Clash */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 lg:gap-4 w-full min-w-0">
          {/* =============================================================== */}
          {/* GAME #1: COLOR CLASH (CLASSIC 108-CARD CLASH)                   */}
          {/* =============================================================== */}
          <div
            onClick={() => onSelectGame('COLOR_CLASH')}
            className={`group relative rounded-2xl p-2 sm:p-3 flex flex-col justify-between hover:-translate-y-0.5 transition-all duration-200 cursor-pointer overflow-hidden min-w-0 ${
              isClassic
                ? 'bg-slate-900/90 border border-red-500/40 shadow-xl'
                : 'bg-gradient-to-b from-slate-900 to-slate-950 border-3 border-red-500 comic-shadow'
            }`}
          >
            <div className="flex items-center justify-between gap-1 mb-1.5 text-[10px] font-bold">
              <span className="text-red-400 uppercase tracking-wider truncate">01 · Color Clash</span>
              <span className="text-amber-300 hidden xl:flex items-center gap-1 shrink-0">
                <Users className="w-3 h-3" /> 2–10P
              </span>
            </div>

            <div
              className={`relative w-full rounded-xl overflow-hidden shadow-inner mb-2 flex flex-col ${
                isClassic
                  ? 'border border-red-500/35 bg-white'
                  : 'border-2 border-slate-950 bg-white'
              }`}
            >
              <GameThumbnailPreview
                game="COLOR_CLASH"
                visualTheme={visualTheme}
                alt={isClassic ? 'Color Clash 2D Classic Logo' : 'Color Clash 3D Comic Logo'}
              />
              <div className="w-full px-1.5 py-1 bg-slate-950/95 border-t border-amber-400/30 text-[9px] sm:text-[10px] font-bold text-amber-200 flex items-center justify-center gap-1 truncate">
                <Flame className="w-3 h-3 text-amber-300 shrink-0" />
                <span className="truncate">2–10P · AI &amp; Online</span>
              </div>
            </div>

            <div className="flex flex-col flex-1 justify-between min-w-0">
              <div>
                <h3
                  className={
                    isClassic
                      ? 'font-extrabold text-sm sm:text-base lg:text-lg text-white tracking-tight truncate'
                      : 'font-comic text-lg sm:text-xl lg:text-2xl text-amber-400 tracking-wide truncate leading-tight'
                  }
                >
                  Color Clash
                </h3>
                <p className="text-[10px] sm:text-[11px] text-slate-300 font-medium mt-0.5 mb-2 line-clamp-2 leading-snug">
                  Match colors, numbers &amp; Action cards. Solo vs 1–9 bots or Online Rooms!
                </p>

                {savedGames.COLOR_CLASH && (
                  <div className="mb-1.5 px-2 py-1 rounded-lg bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-[9px] sm:text-[10px] font-extrabold flex items-center justify-between gap-1">
                    <span className="flex items-center gap-1 truncate">
                      <Save className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate">Saved</span>
                    </span>
                    <span className="text-[9px] text-emerald-300 shrink-0">
                      {formatSavedTimeAgo(savedGames.COLOR_CLASH.savedAt)}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectGame('COLOR_CLASH');
                }}
                className={`w-full py-2 rounded-xl flex items-center justify-center gap-1.5 shadow cursor-pointer active:scale-95 ${
                  isClassic
                    ? 'bg-red-500 hover:bg-red-400 text-white font-extrabold text-xs sm:text-sm'
                    : 'bg-gradient-to-r from-red-500 via-amber-400 to-yellow-400 hover:from-red-400 hover:to-yellow-300 text-slate-950 border-2 border-black font-comic text-base sm:text-lg tracking-wider'
                }`}
              >
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" />
                <span className="truncate">{savedGames.COLOR_CLASH ? 'Resume' : 'Play Now'}</span>
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* GAME #2: STAY ALIVE                                             */}
          {/* =============================================================== */}
          <div
            onClick={() => onSelectGame('STAY_ALIVE')}
            className={`group relative rounded-2xl p-2 sm:p-3 flex flex-col justify-between hover:-translate-y-0.5 transition-all duration-200 cursor-pointer overflow-hidden min-w-0 ${
              isClassic
                ? 'bg-slate-900/90 border border-emerald-500/40 shadow-xl'
                : 'bg-gradient-to-b from-slate-900 to-slate-950 border-3 border-lime-400 comic-shadow'
            }`}
          >
            <div className="flex items-center justify-between gap-1 mb-1.5 text-[10px] font-bold">
              <span className="text-emerald-400 uppercase tracking-wider truncate">02 · Survival</span>
              <span className="text-emerald-300 hidden xl:flex items-center gap-1 shrink-0">
                <Users className="w-3 h-3" /> 2–6P
              </span>
            </div>

            <div
              className={`relative w-full rounded-xl overflow-hidden shadow-inner mb-2 flex flex-col ${
                isClassic
                  ? 'border border-emerald-500/35 bg-slate-950'
                  : 'border-2 border-slate-950 bg-slate-950'
              }`}
            >
              <GameThumbnailPreview
                game="STAY_ALIVE"
                visualTheme={visualTheme}
                alt={isClassic ? 'Stay Alive 2D Classic Logo' : 'Stay Alive 3D Comic Logo'}
              />
              <div className="w-full px-1.5 py-1 bg-slate-950/95 border-t border-emerald-400/30 text-[9px] sm:text-[10px] font-bold text-emerald-200 flex items-center justify-center gap-1 truncate">
                <Bomb className="w-3 h-3 text-red-400 shrink-0" />
                <span className="truncate">2–6P · Bombs &amp; Teams</span>
              </div>
            </div>

            <div className="flex flex-col flex-1 justify-between min-w-0">
              <div>
                <h3
                  className={
                    isClassic
                      ? 'font-extrabold text-sm sm:text-base lg:text-lg text-white tracking-tight truncate'
                      : 'font-comic text-lg sm:text-xl lg:text-2xl text-lime-400 tracking-wide truncate leading-tight'
                  }
                >
                  Stay Alive
                </h3>
                <p className="text-[10px] sm:text-[11px] text-slate-300 font-medium mt-0.5 mb-2 line-clamp-2 leading-snug">
                  Play up to 21, drop Wilds &amp; Bombs, and save your 5 lives vs AI or online!
                </p>

                {savedGames['STAY_ALIVE'] && (
                  <div className="mb-1.5 px-2 py-1 rounded-lg bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-[9px] sm:text-[10px] font-extrabold flex items-center justify-between gap-1">
                    <span className="flex items-center gap-1 truncate">
                      <Save className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate">Saved</span>
                    </span>
                    <span className="text-[9px] text-emerald-300 shrink-0">
                      {formatSavedTimeAgo(savedGames['STAY_ALIVE'].savedAt)}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectGame('STAY_ALIVE');
                }}
                className={`w-full py-2 rounded-xl flex items-center justify-center gap-1.5 shadow cursor-pointer active:scale-95 ${
                  isClassic
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm'
                    : 'bg-gradient-to-r from-lime-400 via-emerald-400 to-green-500 hover:from-lime-300 hover:to-green-400 text-slate-950 border-2 border-black font-comic text-base sm:text-lg tracking-wider'
                }`}
              >
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-slate-950 shrink-0" />
                <span className="truncate">{savedGames['STAY_ALIVE'] ? 'Resume' : 'Play Now'}</span>
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* GAME #3: 5-IN-A-ROW: HERO CLASH                                 */}
          {/* =============================================================== */}
          <div
            onClick={() => onSelectGame('FIVE_IN_A_ROW')}
            className={`group relative rounded-2xl p-2 sm:p-3 flex flex-col justify-between hover:-translate-y-0.5 transition-all duration-200 cursor-pointer overflow-hidden min-w-0 ${
              isClassic
                ? 'bg-slate-900/90 border border-amber-500/40 shadow-xl'
                : 'bg-gradient-to-b from-slate-900 to-slate-950 border-3 border-amber-400 comic-shadow'
            }`}
          >
            <div className="flex items-center justify-between gap-1 mb-1.5 text-[10px] font-bold">
              <span className="text-amber-400 uppercase tracking-wider truncate">03 · Strategy</span>
              <span className="text-amber-300 hidden xl:flex items-center gap-1 shrink-0">
                <Swords className="w-3 h-3" /> 2–4P
              </span>
            </div>

            <div
              className={`relative w-full rounded-xl overflow-hidden mb-2 shadow-inner flex flex-col ${
                isClassic
                  ? 'border border-amber-500/35 bg-slate-950'
                  : 'border-2 border-slate-950 bg-slate-950'
              }`}
            >
              <GameThumbnailPreview
                game="FIVE_IN_A_ROW"
                visualTheme={visualTheme}
                alt={isClassic ? '5-in-a-Row 2D Classic Logo' : '5-in-a-Row 3D Comic Logo'}
              />
              <div className="w-full px-1.5 py-1 bg-slate-950/95 border-t border-amber-400/30 text-[9px] sm:text-[10px] font-bold text-amber-200 flex items-center justify-center gap-1 truncate">
                <Swords className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">2v2 · Local &amp; Online</span>
              </div>
            </div>

            <div className="flex flex-col flex-1 justify-between min-w-0">
              <div>
                <h3
                  className={
                    isClassic
                      ? 'font-extrabold text-sm sm:text-base lg:text-lg text-white tracking-tight truncate'
                      : 'font-comic text-lg sm:text-xl lg:text-2xl text-amber-400 tracking-wide truncate leading-tight'
                  }
                >
                  5-in-a-Row
                </h3>
                <p className="text-[10px] sm:text-[11px] text-slate-300 font-medium mt-0.5 mb-2 line-clamp-2 leading-snug">
                  Align 5 chips on the 10×10 board! Solo AI, 2v2 Teams, Pass &amp; Play &amp; Online.
                </p>

                {savedGames.FIVE_IN_A_ROW && (
                  <div className="mb-1.5 px-2 py-1 rounded-lg bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-[9px] sm:text-[10px] font-extrabold flex items-center justify-between gap-1">
                    <span className="flex items-center gap-1 truncate">
                      <Save className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate">Saved</span>
                    </span>
                    <span className="text-[9px] text-emerald-300 shrink-0">
                      {formatSavedTimeAgo(savedGames.FIVE_IN_A_ROW.savedAt)}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectGame('FIVE_IN_A_ROW');
                }}
                className={`w-full py-2 rounded-xl flex items-center justify-center gap-1.5 shadow cursor-pointer active:scale-95 ${
                  isClassic
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm'
                    : 'bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-black font-comic text-base sm:text-lg tracking-wider'
                }`}
              >
                <Swords className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">{savedGames.FIVE_IN_A_ROW ? 'Resume' : 'Play Now'}</span>
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* GAME #4: DONKEY CLASH (TRICK & CUTTING CARD SHEDDING GAME)      */}
          {/* =============================================================== */}
          <div
            onClick={() => onSelectGame('DONKEY')}
            className={`group relative rounded-2xl p-2 sm:p-3 flex flex-col justify-between hover:-translate-y-0.5 transition-all duration-200 cursor-pointer overflow-hidden min-w-0 ${
              isClassic
                ? 'bg-slate-900/90 border border-sky-500/40 shadow-xl'
                : 'bg-gradient-to-b from-[#1a1333] to-slate-950 border-3 border-purple-400 comic-shadow'
            }`}
          >
            <div className="flex items-center justify-between gap-1 mb-1.5 text-[10px] font-bold">
              <span className="text-purple-300 uppercase tracking-wider truncate">04 · Trick Card</span>
              <span className="text-amber-300 hidden xl:flex items-center gap-1 shrink-0">
                <Crown className="w-3 h-3" /> 3–6P
              </span>
            </div>

            {/* Donkey Clash Logo Artwork Box */}
            <div
              className={`relative w-full rounded-xl overflow-hidden shadow-inner mb-2 flex flex-col ${
                isClassic
                  ? 'border border-sky-500/35 bg-slate-950'
                  : 'border-2 border-slate-950 bg-slate-950'
              }`}
            >
              <GameThumbnailPreview
                game="DONKEY"
                visualTheme={visualTheme}
                alt={isClassic ? 'Donkey Clash 2D Classic Logo' : 'Donkey Clash 3D Comic Logo'}
              />
              <div className="w-full px-1.5 py-1 bg-slate-950/95 border-t border-purple-400/30 text-[9px] sm:text-[10px] font-bold text-purple-200 flex items-center justify-center gap-1 truncate">
                <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="truncate">3–6P · AI &amp; Online</span>
              </div>
            </div>

            <div className="flex flex-col flex-1 justify-between min-w-0">
              <div>
                <h3
                  className={
                    isClassic
                      ? 'font-extrabold text-sm sm:text-base lg:text-lg text-white tracking-tight truncate'
                      : 'font-comic text-lg sm:text-xl lg:text-2xl text-purple-300 tracking-wide truncate leading-tight'
                  }
                >
                  Donkey Clash
                </h3>
                <p className="text-[10px] sm:text-[11px] text-slate-300 font-medium mt-0.5 mb-2 line-clamp-2 leading-snug">
                  Follow suit or cut off-suit with A♠ tricks to shed your hand first!
                </p>

                {savedGames.DONKEY && (
                  <div className="mb-1.5 px-2 py-1 rounded-lg bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-[9px] sm:text-[10px] font-extrabold flex items-center justify-between gap-1">
                    <span className="flex items-center gap-1 truncate">
                      <Save className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate">Saved</span>
                    </span>
                    <span className="text-[9px] text-emerald-300 shrink-0">
                      {formatSavedTimeAgo(savedGames.DONKEY.savedAt)}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onSelectGame('DONKEY');
                }}
                className={`w-full py-2 rounded-xl flex items-center justify-center gap-1.5 shadow cursor-pointer active:scale-95 ${
                  isClassic
                    ? 'bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs sm:text-sm'
                    : 'bg-gradient-to-r from-purple-500 via-amber-400 to-yellow-400 hover:from-purple-400 hover:to-yellow-300 text-slate-950 border-2 border-black font-comic text-base sm:text-lg tracking-wider'
                }`}
              >
                <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">{savedGames.DONKEY ? 'Resume' : 'Play Now'}</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full shrink-0 py-1.5 px-3 text-center text-[10px] sm:text-[11px] text-slate-500 font-semibold border-t border-slate-900">
        Hero Card Arcade · <span className="text-red-400">Color Clash</span> ·{' '}
        <span className="text-emerald-400">Stay Alive</span> ·{' '}
        <span className="text-amber-400">5-in-a-Row</span> ·{' '}
        <span className="text-purple-400">Donkey Clash</span>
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
