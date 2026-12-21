import React, { useState } from 'react';
import {
  Play,
  Users,
  Bot,
  Swords,
  Settings,
  Smartphone,
  Sparkles,
  Clock,
  Globe,
  Eye,
  Wifi,
} from 'lucide-react';
import { Difficulty, GameMode, GameSettings } from '../types/game';
import { soundFx } from '../utils/audio';
import { VisualStyleTheme } from './StayAliveGame';
import { BeginnersGuidePreviewModal } from './BeginnersGuidePreviewModal';
import { ResumeSavedGameBanner } from './GamePauseSaveModal';
import { SavedGameEnvelope } from '../utils/savedGamesManager';
import { BotCountStepper } from './BotCountStepper';
import { isWebGamePortalHost } from '../utils/portalEnvironment';

interface TitleScreenProps {
  onStartGame: (settings: GameSettings) => void;
  onOpenOnlineLobby: (settings: GameSettings) => void;
  onOpenRules: () => void;
  onOpenPlayDrop?: () => void;
  initialSettings: GameSettings;
  visualTheme?: VisualStyleTheme;
  onChangeVisualTheme?: (theme: VisualStyleTheme) => void;
  savedGame?: SavedGameEnvelope<unknown> | null;
  onResumeSavedGame?: () => void;
  onDiscardSavedGame?: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGame,
  onOpenOnlineLobby,
  onOpenRules,
  onOpenPlayDrop,
  initialSettings,
  visualTheme = 'comic',
  onChangeVisualTheme,
  savedGame,
  onResumeSavedGame,
  onDiscardSavedGame,
}) => {
  const isStaticPortal = isWebGamePortalHost();
  const [mode, setMode] = useState<GameMode>(() => {
    const init = initialSettings.mode || 'solo';
    if (isStaticPortal && (init === 'online' || init === 'wifi')) return 'solo';
    return init;
  });
  const [botCount, setBotCount] = useState<1 | 2 | 3 | 4>(initialSettings.botCount || 1);
  const [localPlayerCount, setLocalPlayerCount] = useState<2 | 3 | 4>(4);
  const [localIsTeam, setLocalIsTeam] = useState<boolean>(true);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialSettings.difficulty);
  const [turnTimer, setTurnTimer] = useState<number>(initialSettings.turnTimeLimit);
  const [playerName, setPlayerName] = useState<string>(initialSettings.playerName);
  const [showSetup, setShowSetup] = useState<boolean>(false);
  const [showBeginnersGuide, setShowBeginnersGuide] = useState<boolean>(false);

  const handleLaunch = () => {
    soundFx.playButton();

    const isTeamMode =
      mode === 'team2v2' || (mode === 'local' && localPlayerCount === 4 && localIsTeam);
    const computedPlayerCount: 2 | 3 | 4 | 5 =
      mode === 'team2v2'
        ? 4
        : mode === 'solo' || mode === 'challenge'
        ? ((botCount + 1) as 2 | 3 | 4 | 5)
        : mode === 'local'
        ? localPlayerCount
        : 4;

    const computedTargetRows =
      isTeamMode || computedPlayerCount === 2 ? 2 : 1;

    const nextSettings: GameSettings = {
      ...initialSettings,
      mode,
      playerCount: computedPlayerCount,
      botCount,
      isTeamMode,
      difficulty,
      turnTimeLimit: turnTimer,
      playerName: playerName.trim() || 'Ace Hero',
      targetRows: computedTargetRows,
    };

    if (mode === 'online' || mode === 'wifi') {
      onOpenOnlineLobby(nextSettings);
    } else {
      onStartGame(nextSettings);
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-57px)] w-full flex flex-col items-center justify-center p-3 sm:p-6 comic-dots overflow-hidden">
      <BeginnersGuidePreviewModal
        isOpen={showBeginnersGuide}
        onClose={() => setShowBeginnersGuide(false)}
        visualTheme={visualTheme}
        onChangeVisualTheme={onChangeVisualTheme}
        game="FIVE_IN_A_ROW"
      />
      {/* Background action burst and vignette */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950 via-slate-900/90 to-slate-950 -z-10" />

      {/* Slim Full-Width Beginner's Guide Strip Directly Below Header */}
      <button
        type="button"
        onClick={() => {
          soundFx.playButton();
          setShowBeginnersGuide(true);
        }}
        className="w-full max-w-2xl mx-auto mb-3 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#065f46] to-[#064e3b] hover:from-[#065f46] hover:to-[#047857] border border-emerald-400/70 flex items-center justify-between gap-2 shadow-md cursor-pointer transition active:scale-[0.99]"
      >
        <span className="text-[11px] sm:text-xs font-extrabold text-emerald-50 flex items-center gap-1.5 truncate">
          <Eye className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span className="truncate">New Player? Interactive Beginner&apos;s Guide</span>
        </span>
        <span className="px-2.5 py-0.5 rounded-md bg-emerald-400 text-[#022c22] text-[10px] font-black uppercase tracking-wider shrink-0">
          OPEN &rarr;
        </span>
      </button>

      {savedGame && onResumeSavedGame && onDiscardSavedGame && (
        <div className="w-full max-w-2xl mx-auto">
          <ResumeSavedGameBanner
            gameName="5-in-a-Row"
            savedAt={savedGame.savedAt}
            summary={savedGame.summary}
            isClassic={visualTheme === 'classic'}
            onResume={onResumeSavedGame}
            onDiscard={onDiscardSavedGame}
          />
        </div>
      )}

      <div className="max-w-2xl w-full flex flex-col items-center text-center space-y-3">
        {/* Tagline kicker */}
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-amber-300 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>
            {isStaticPortal
              ? 'Solo vs 1–4 Bots · 2v2 Teams (4P) · Pass & Play'
              : 'Solo vs 1–4 Bots · 2v2 Teams (4P) · Online Friends & Bots'}
          </span>
        </div>

        {/* Main Title Typography */}
        <div>
          <h1 className="font-comic text-4xl sm:text-6xl tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500 text-stroke-md leading-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]">
            5-IN-A-ROW
          </h1>
          <div className="font-comic text-xl sm:text-3xl tracking-widest text-red-500 text-stroke-sm leading-none mt-1">
            HERO CLASH ARENA
          </div>
        </div>

        {/* Mode Selector Tabs */}
        <div className="w-full max-w-xl pt-1">
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
            Select Game Mode
          </label>
            <div className={`grid grid-cols-2 ${isStaticPortal ? 'sm:grid-cols-3' : 'sm:grid-cols-5'} gap-2`}>
              {/* 1. Solo vs 1 to 4 Bots */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setMode('solo');
                }}
                className={`p-2.5 rounded-2xl border-2 flex flex-col items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                  mode === 'solo'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-lg'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:bg-slate-800'
                }`}
              >
                <Bot className="w-5 h-5" />
                <span className="font-comic text-sm sm:text-base tracking-wide leading-none">Solo vs Bots</span>
                <span className="text-[10px] text-slate-400">1 up to 4 Bots</span>
              </button>

              {/* 2. 2 vs 2 Team Match (4 Players) */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setMode('team2v2');
                }}
                className={`p-2.5 rounded-2xl border-2 flex flex-col items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                  mode === 'team2v2'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300 shadow-lg'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:bg-slate-800'
                }`}
              >
                <Swords className="w-5 h-5" />
                <span className="font-comic text-sm sm:text-base tracking-wide leading-none">2 vs 2 Teams</span>
                <span className="text-[10px] text-slate-400">4 Players · 2 Teams</span>
              </button>

              {/* 3. Local Wi-Fi Multiplayer (Hidden on static portals without Node backend) */}
              {!isStaticPortal && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setMode('wifi');
                  }}
                  className={`p-2.5 rounded-2xl border-2 flex flex-col items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                    mode === 'wifi'
                      ? 'bg-teal-500/25 border-emerald-400 text-emerald-300 shadow-lg'
                      : 'bg-slate-800/60 border-slate-700 text-emerald-300/80 hover:bg-slate-800'
                  }`}
                >
                  <Wifi className="w-5 h-5" />
                  <span className="font-comic text-sm sm:text-base tracking-wide leading-none">Local Wi-Fi</span>
                  <span className="text-[10px] text-slate-400">Same Wi-Fi (2–4P)</span>
                </button>
              )}

              {/* 4. Online 1 vs Friends / Bots (Hidden on static portals without Node backend) */}
              {!isStaticPortal && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setMode('online');
                  }}
                  className={`p-2.5 rounded-2xl border-2 flex flex-col items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                    mode === 'online'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-lg'
                      : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <Globe className="w-5 h-5" />
                  <span className="font-comic text-sm sm:text-base tracking-wide leading-none">Online Clash</span>
                  <span className="text-[10px] text-slate-400">Friends & Bots (2–4P)</span>
                </button>
              )}

              {/* 5. Local Pass & Play */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setMode('local');
                }}
                className={`p-2.5 rounded-2xl border-2 flex flex-col items-center gap-1 transition-all active:scale-95 cursor-pointer col-span-2 sm:col-span-1 ${
                  mode === 'local'
                    ? 'bg-purple-500/20 border-purple-400 text-purple-300 shadow-lg'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:bg-slate-800'
                }`}
              >
                <Users className="w-5 h-5" />
                <span className="font-comic text-sm sm:text-base tracking-wide leading-none">Pass & Play</span>
                <span className="text-[10px] text-slate-400">Local 2–4P / 2v2</span>
              </button>
            </div>
          </div>

          {/* Dynamic Mode Panel: Bot Count Selector / 2v2 Team Preview / Online Preview */}
          <div className="w-full max-w-xl bg-slate-900/90 border-2 border-slate-700/80 rounded-2xl p-3.5 text-left space-y-2.5">
            {mode === 'solo' && (
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-2">
                  Select AI Bot Opponents (1 to 4 Bots):
                </label>
                <BotCountStepper
                  value={botCount}
                  min={1}
                  max={4}
                  onChange={next => setBotCount(next as 1 | 2 | 3 | 4)}
                  unitSingular="AI Bot"
                  unitPlural="AI Bots"
                  subtitle={`You + ${botCount} ${botCount === 1 ? 'Bot' : 'Bots'} • ${botCount + 1} Players Total (1–4 Bots)`}
                  theme="amber-dark"
                />
                <p className="text-xs text-slate-300 mt-2 font-medium">
                  Total Players:{' '}
                  <strong className="text-amber-400">{botCount + 1} Players</strong> (You +{' '}
                  {botCount} AI {botCount === 1 ? 'Bot' : 'Bots'}) · Goal:{' '}
                  <strong className="text-emerald-400">
                    {botCount === 1 ? '2 Lines of 5' : '1 Line of 5'}
                  </strong>{' '}
                  to win!
                </p>
              </div>
            )}

            {mode === 'team2v2' && (
              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                  2 vs. 2 Team Match (4 Players · 2 Teams · Alternating Turns)
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-blue-950/50 border border-blue-500/40 text-blue-200">
                    <div className="font-extrabold text-sky-300">Team 1 (Blue Chips)</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      Seat 1: {playerName || 'Ace Hero'} (You)
                      <br />
                      Seat 3: Blaze Viper (AI Partner)
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200">
                    <div className="font-extrabold text-rose-300">Team 2 (Red Chips)</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      Seat 2: Captain Zap (AI)
                      <br />
                      Seat 4: Lady Nova (AI)
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300 font-medium">
                  Teammates share chip colors on the 10×10 board! First team to complete{' '}
                  <strong className="text-amber-400">2 Lines of 5-in-a-Row</strong> wins (6 cards each).
                </p>
              </div>
            )}

            {mode === 'wifi' && (
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Wifi className="w-4 h-4 text-emerald-400" />
                  <span>Local Wi-Fi Multiplayer (Same Wi-Fi Router / Hotspot)</span>
                </div>
                <p className="text-xs text-slate-300 font-medium">
                  Play across phones &amp; tablets connected to the <strong className="text-emerald-300">same Wi-Fi network</strong>! Friends see your table appear automatically for <strong>1-Tap Joining</strong> in <strong className="text-sky-300">2 vs. 2 Teams</strong> or <strong className="text-amber-300">2–4P Free-for-All</strong>.
                </p>
              </div>
            )}

            {mode === 'online' && (
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  Online 1 vs Friends / AI Bots (Up to 4 Players)
                </div>
                <p className="text-xs text-slate-300 font-medium">
                  Host or join a live room with a 6-character code! Play{' '}
                  <strong className="text-amber-300">1 vs Friends / Bots (2–4 Players)</strong> or{' '}
                  <strong className="text-sky-300">2 vs. 2 Teams (4 Players)</strong>—and add AI Bots to any open seat!
                </p>
              </div>
            )}

            {mode === 'local' && (
              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-purple-300">
                  Local Pass & Play Format:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLocalPlayerCount(4);
                      setLocalIsTeam(true);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      localPlayerCount === 4 && localIsTeam
                        ? 'bg-sky-600 text-white border-sky-300'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    2 vs 2 Teams (4P)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalPlayerCount(2);
                      setLocalIsTeam(false);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      localPlayerCount === 2 && !localIsTeam
                        ? 'bg-amber-500 text-slate-950 border-amber-200'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    2 Players (1v1)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalPlayerCount(3);
                      setLocalIsTeam(false);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      localPlayerCount === 3 && !localIsTeam
                        ? 'bg-emerald-600 text-white border-emerald-300'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    3 Players FFA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalPlayerCount(4);
                      setLocalIsTeam(false);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      localPlayerCount === 4 && !localIsTeam
                        ? 'bg-purple-600 text-white border-purple-300'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    4 Players FFA
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Setup Drawer Toggle */}
          <div className="w-full max-w-xl">
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setShowSetup(!showSetup);
              }}
              className="w-full py-2 px-3 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 flex items-center justify-between transition cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Settings className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Hero Name: <strong className="text-white">{playerName || 'Ace Hero'}</strong> ·{' '}
                  {difficulty.toUpperCase()} AI ·{' '}
                  {turnTimer === 0 ? 'No Timer' : `${turnTimer}s Timer`}
                </span>
              </span>
              <span className="text-amber-400 font-bold">{showSetup ? '▲ Hide' : '▼ Customize'}</span>
            </button>

            {/* Collapsible Setup Options */}
            {showSetup && (
              <div className="mt-2.5 p-4 bg-slate-900 border border-slate-700 rounded-2xl text-left space-y-3 animate-fade-in shadow-xl">
                {/* Player Name */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Your Hero Name:
                  </label>
                  <input
                    type="text"
                    value={playerName}
                    onChange={e => setPlayerName(e.target.value)}
                    maxLength={16}
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-amber-400"
                    placeholder="Enter name (e.g. Ace Hero)"
                  />
                </div>

                {/* AI Difficulty */}
                {(mode === 'solo' || mode === 'team2v2' || mode === 'challenge') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      AI Bot Difficulty:
                    </label>
                    <div className="flex gap-2">
                      {(['apprentice', 'hero', 'grandmaster'] as const).map(diff => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => setDifficulty(diff)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold capitalize border cursor-pointer ${
                            difficulty === diff
                              ? 'bg-red-600 text-white border-red-400'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {diff}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Turn Timer */}
                {mode !== 'online' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      Turn Timer:
                    </label>
                    <div className="flex gap-2">
                      {[
                        { val: 0, label: 'Unlimited' },
                        { val: 30, label: '30s Fast' },
                        { val: 60, label: '60s Standard' },
                      ].map(opt => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setTurnTimer(opt.val)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                            turnTimer === opt.val
                              ? 'bg-sky-600 text-white border-sky-400'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Action Button */}
          <div className="w-full max-w-xl pt-1">
            <button
              type="button"
              onClick={handleLaunch}
              className="w-full py-3 px-6 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-red-600 hover:from-amber-300 hover:to-red-500 text-slate-950 font-comic text-xl sm:text-2xl tracking-wider shadow-[0_6px_25px_rgba(234,179,8,0.4)] border-2 border-yellow-200 flex items-center justify-center gap-2.5 transition-transform active:scale-95 group cursor-pointer"
            >
              {mode === 'wifi' ? (
                <>
                  <Wifi className="w-5 h-5 sm:w-6 sm:h-6 text-slate-950 group-hover:scale-110 transition-transform" />
                  <span>OPEN LOCAL WI-FI LOBBY!</span>
                </>
              ) : mode === 'online' ? (
                <>
                  <Globe className="w-5 h-5 sm:w-6 sm:h-6 text-slate-950 group-hover:scale-110 transition-transform" />
                  <span>ENTER ONLINE ARENA!</span>
                </>
              ) : mode === 'team2v2' ? (
                <>
                  <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-slate-950 group-hover:scale-110 transition-transform" />
                  <span>START 2 VS 2 TEAM CLASH!</span>
                </>
              ) : mode === 'solo' ? (
                <>
                  <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-slate-950 group-hover:scale-110 transition-transform" />
                  <span>
                    PLAY SOLO VS {botCount} {botCount === 1 ? 'BOT' : 'BOTS'}!
                  </span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-slate-950 group-hover:scale-110 transition-transform" />
                  <span>START PASS &amp; PLAY!</span>
                </>
              )}
            </button>
          </div>
      </div>
    </div>
  );
};
