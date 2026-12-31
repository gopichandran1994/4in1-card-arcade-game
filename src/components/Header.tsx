import React from 'react';
import {
  Volume2,
  VolumeX,
  Music,
  HelpCircle,
  RotateCcw,
  Home,
  Swords,
  Palette,
  Share2,
  ArrowLeft,
  Sparkles,
  Settings,
  X,
  Play,
  Save,
  MessageSquare,
  MessageSquareOff,
} from 'lucide-react';
import { ThemeId } from '../types/game';
import { VisualStyleTheme } from './StayAliveGame';
import { soundFx } from '../utils/audio';
import { getGameLogo } from '../utils/gameLogos';
import { usePlatformChatLocked, useInGameChatEnabled } from '../utils/chatPreferences';

interface HeaderProps {
  currentTheme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  visualTheme?: VisualStyleTheme;
  onChangeVisualTheme?: (theme: VisualStyleTheme) => void;
  isSettingsOpen: boolean;
  onToggleSettings: (open: boolean) => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  musicEnabled: boolean;
  onToggleMusic: () => void;
  onOpenRules: () => void;
  onOpenPlayDrop?: () => void;
  onRestart: () => void;
  onGoHome: () => void;
  onSaveAndExit?: () => void;
  onBackToHub?: () => void;
  inGame: boolean;
  isOnlineMatch?: boolean;
  activeModeName?: string;
}

export const Header: React.FC<HeaderProps> = ({
  currentTheme,
  onThemeChange,
  visualTheme = 'comic',
  onChangeVisualTheme,
  isSettingsOpen,
  onToggleSettings,
  sfxEnabled,
  onToggleSfx,
  musicEnabled,
  onToggleMusic,
  onOpenRules,
  onOpenPlayDrop,
  onRestart,
  onGoHome,
  onSaveAndExit,
  onBackToHub,
  inGame,
  isOnlineMatch = false,
  activeModeName,
}) => {
  const isClassic = visualTheme === 'classic';
  const [chatEnabled, setChatEnabled] = useInGameChatEnabled();
  const isPlatformChatLocked = usePlatformChatLocked();

  const themes: { id: ThemeId; label: string; badge: string }[] = [
    { id: 'royal-casino', label: 'Emerald World', badge: '👑' },
    { id: 'hero-comic', label: 'Hero Comic', badge: '💥' },
    { id: 'cyber-clash', label: 'Cyber Clash', badge: '⚡' },
    { id: 'accessible-light', label: 'Daylight Clear', badge: '☀️' },
  ];

  return (
    <>
      {/* Show top header bar on Title/Setup screens; during inGame, the Settings Gear is in HUD */}
      {!inGame && (
        <header
          className={`w-full px-3 sm:px-5 py-1.5 flex items-center justify-between z-30 shrink-0 transition-colors ${
            isClassic
              ? 'bg-slate-900/95 backdrop-blur-md border-b border-slate-800 shadow-md'
              : 'bg-slate-950/90 backdrop-blur-md border-b-2 sm:border-b-3 border-amber-500/80 shadow-lg'
          }`}
        >
          {/* Left: Back Button + Brand Title */}
          <div className="flex items-center gap-2 min-w-0">
            {onBackToHub && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  onBackToHub();
                }}
                className={`p-2 rounded-xl text-slate-200 flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 ${
                  isClassic
                    ? 'bg-slate-800 border border-slate-700 hover:bg-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border border-amber-400/50 active:translate-y-0.5'
                }`}
                title="Back to Game Hub"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Game Hub</span>
              </button>
            )}
            <div
              onClick={onGoHome}
              className="flex items-center gap-2 cursor-pointer group select-none min-w-0"
            >
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden flex items-center justify-center shadow-md group-hover:scale-105 transition shrink-0 ${
                  isClassic
                    ? 'bg-white border border-emerald-300 p-0.5'
                    : 'bg-[#002270] border-2 border-amber-400'
                }`}
              >
                <img
                  src={getGameLogo('FIVE_IN_A_ROW', visualTheme)}
                  alt="5-in-a-Row Logo"
                  className={`w-full h-full ${isClassic ? 'object-contain' : 'object-cover'}`}
                />
              </div>
              <div className="min-w-0">
                <h1
                  className={
                    isClassic
                      ? 'font-extrabold text-sm sm:text-lg tracking-tight text-white leading-none truncate'
                      : 'font-comic text-base sm:text-2xl tracking-wider text-white leading-none truncate'
                  }
                >
                  5-IN-A-ROW{' '}
                  <span className={isClassic ? 'text-emerald-400' : 'text-amber-400'}>
                    HERO CLASH
                  </span>
                </h1>
                <p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase truncate">
                  {activeModeName || '5-In-A-Row Strategy Card Battle'}
                </p>
              </div>
            </div>
          </div>

          {/* Right: Single 3D Blue Settings Gear Button */}
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              onToggleSettings(true);
            }}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-b from-sky-400 via-blue-500 to-blue-700 hover:from-sky-300 hover:to-blue-600 text-white border-2 border-sky-200 border-b-4 border-b-blue-950 shadow-lg flex items-center justify-center cursor-pointer active:translate-y-0.5 transition"
            title="Settings & Game Options"
            aria-label="Open Settings"
          >
            <Settings className="w-5 h-5 sm:w-6 sm:h-6 drop-shadow" />
          </button>
        </header>
      )}

      {/* Unified 5-in-a-Row Settings Modal (Opened from Header OR In-Game HUD Gear Button) */}
      {isSettingsOpen && (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => onToggleSettings(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className={`w-full max-w-md p-5 sm:p-6 max-h-[90vh] overflow-y-auto animate-pop ${
              isClassic
                ? 'bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-100'
                : 'bg-white border-4 border-slate-950 rounded-3xl comic-shadow-lg text-slate-950'
            }`}
          >
            {/* Modal Header */}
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
                  5-IN-A-ROW SETTINGS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onToggleSettings(false)}
                className="p-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                title="Close Settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* 1. Visual Theme Style (Classic vs Comic) */}
              {onChangeVisualTheme && (
                <div
                  className={`p-3 rounded-2xl ${
                    isClassic
                      ? 'bg-slate-800/90 border border-slate-700'
                      : 'bg-amber-50 border-2 border-slate-950'
                  }`}
                >
                  <div className="text-xs font-extrabold uppercase tracking-wider mb-2 opacity-80">
                    Visual Style Theme
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        onChangeVisualTheme('classic');
                      }}
                      className={`py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        isClassic
                          ? 'bg-emerald-500 text-slate-950 shadow-md ring-2 ring-emerald-300'
                          : 'bg-slate-200 text-slate-700 hover:bg-slate-300 border border-slate-400'
                      }`}
                    >
                      <Palette className="w-4 h-4" />
                      <span>Classic Theme</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        onChangeVisualTheme('comic');
                      }}
                      className={`py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        !isClassic
                          ? 'bg-amber-400 text-slate-950 border-2 border-slate-950 font-black comic-shadow-sm'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                      }`}
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Comic Theme</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. Arena Backdrop Theme */}
              <div
                className={`p-3 rounded-2xl ${
                  isClassic
                    ? 'bg-slate-800/90 border border-slate-700'
                    : 'bg-slate-100 border-2 border-slate-950'
                }`}
              >
                <div className="text-xs font-extrabold uppercase tracking-wider mb-2 opacity-80">
                  Table & Board Backdrop
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {themes.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        onThemeChange(t.id);
                      }}
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        currentTheme === t.id
                          ? 'bg-amber-400 text-slate-950 font-black shadow border border-slate-950'
                          : isClassic
                          ? 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                          : 'bg-white text-slate-800 hover:bg-slate-200 border border-slate-300'
                      }`}
                    >
                      <span>{t.badge}</span>
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Audio Controls: SFX & Music */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleSfx}
                  className={`p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                    isClassic
                      ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-slate-950'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {sfxEnabled ? (
                      <Volume2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    )}
                    <span className="font-bold text-xs">SFX</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      sfxEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 text-rose-400'
                    }`}
                  >
                    {sfxEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleMusic}
                  className={`p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                    isClassic
                      ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-slate-950'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Music
                      className={`w-4 h-4 ${musicEnabled ? 'text-sky-400' : 'text-slate-500'}`}
                    />
                    <span className="font-bold text-xs">Music</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      musicEnabled ? 'bg-sky-400 text-slate-950' : 'bg-slate-700 text-slate-400'
                    }`}
                  >
                    {musicEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              {/* 3b. In-Game Chat Toggle */}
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
                  onToggleSettings(false);
                  onOpenRules();
                }}
                className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300'
                    : 'bg-amber-100 hover:bg-amber-200 border-2 border-slate-950 text-slate-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <HelpCircle className="w-5 h-5" />
                  <span className="font-bold text-sm">How to Play 5-in-a-Row</span>
                </div>
                <span className="text-xs font-bold underline">Rules</span>
              </button>

              {/* 5. Share / APK Install */}
              {onOpenPlayDrop && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleSettings(false);
                    onOpenPlayDrop();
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

              {/* 6. Active Match Controls: Resume, Save & Exit, Restart & 5-in-a-Row Lobby */}
              {inGame && (
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      onToggleSettings(false);
                    }}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-300 hover:to-teal-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider border-2 border-slate-950 shadow flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>Resume Match</span>
                  </button>

                  {!isOnlineMatch && onSaveAndExit && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        onToggleSettings(false);
                        onSaveAndExit();
                      }}
                      className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider border-2 border-slate-950 shadow flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>Save &amp; Exit (Resume Later)</span>
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                {inGame && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleSettings(false);
                      onRestart();
                    }}
                    className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Restart Match</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onToggleSettings(false);
                    onGoHome();
                  }}
                  className={`py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow ${
                    !inGame ? 'col-span-2' : ''
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>5-in-a-Row Lobby</span>
                </button>
              </div>

              {/* 7. Back to Games Hub */}
              {onBackToHub && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleSettings(false);
                    if (inGame && !isOnlineMatch && onSaveAndExit) {
                      onSaveAndExit();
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
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
