import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Flame,
  Gamepad2,
  BarChart3,
  RotateCcw,
  X,
  Play,
  History,
  Award,
  Sparkles,
  User,
} from 'lucide-react';
import {
  CareerGameId,
  CareerModeId,
  CareerStatsData,
  GAME_LABELS,
  MODE_LABELS,
  getFavoriteGame,
  getFavoriteGameMode,
  loadCareerStats,
  resetCareerStats,
} from '../utils/careerStatsManager';
import {
  ArcadeProgressionData,
  getLevelAndRankInfo,
  getNextRankMilestone,
  loadArcadeProgression,
  triggerLevelUpPreview,
} from '../utils/arcadeProgressionManager';
import { getComicProfileAvatarById } from '../utils/profileAvatars';
import { formatSavedTimeAgo } from '../utils/savedGamesManager';
import { VisualStyleTheme } from './StayAliveGame';
import { soundFx } from '../utils/audio';

interface CareerStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  visualTheme: VisualStyleTheme;
  onSelectGame?: (game: CareerGameId) => void;
  playerName?: string;
  onOpenProfile?: () => void;
}

const GAME_ORDER: CareerGameId[] = ['COLOR_CLASH', 'STAY_ALIVE', 'FIVE_IN_A_ROW', 'DONKEY'];
const MODE_ORDER: CareerModeId[] = ['SOLO', 'TEAM_2V2', 'WIFI_LOCAL', 'ONLINE'];

export const CareerStatsModal: React.FC<CareerStatsModalProps> = ({
  isOpen,
  onClose,
  visualTheme,
  onSelectGame,
  playerName,
  onOpenProfile,
}) => {
  const isClassic = visualTheme === 'classic';
  const [stats, setStats] = useState<CareerStatsData>(() => loadCareerStats());
  const [progression, setProgression] = useState<ArcadeProgressionData>(() =>
    loadArcadeProgression()
  );
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'HISTORY'>('OVERVIEW');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStats(loadCareerStats());
    setProgression(loadArcadeProgression());
    setConfirmReset(false);

    const handleStatsUpdate = () => setStats(loadCareerStats());
    const handleProgUpdate = () => setProgression(loadArcadeProgression());
    window.addEventListener('career-stats-updated', handleStatsUpdate);
    window.addEventListener('arcade-progression-updated', handleProgUpdate);
    return () => {
      window.removeEventListener('career-stats-updated', handleStatsUpdate);
      window.removeEventListener('arcade-progression-updated', handleProgUpdate);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const overallWinRate =
    stats.totalGamesPlayed > 0
      ? Math.round((stats.totalWins / stats.totalGamesPlayed) * 100)
      : 0;
  const favGame = getFavoriteGame(stats);
  const favMode = getFavoriteGameMode(stats);
  const levelInfo = getLevelAndRankInfo(progression.xp);
  const xpRemaining = Math.max(0, levelInfo.nextLevelXp - levelInfo.currentLevelXp);
  const nextRankMilestone = getNextRankMilestone(levelInfo.level);
  const equippedAvatar = getComicProfileAvatarById(progression.equippedProfileAvatarId);

  const handleReset = () => {
    soundFx.playButton();
    const fresh = resetCareerStats();
    setStats(fresh);
    setConfirmReset(false);
  };

  return (
    <div
      className="fixed inset-0 z-[180] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 select-none"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className={`w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-pop ${
          isClassic
            ? 'bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-100 font-sans'
            : 'bg-slate-950 border-4 border-amber-400 rounded-3xl comic-shadow-lg text-white'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`px-5 py-4 flex items-center justify-between gap-4 shrink-0 ${
            isClassic
              ? 'bg-slate-950/90 border-b border-slate-800'
              : 'bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 border-b-2 border-amber-400/60'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isClassic
                  ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300'
                  : 'bg-amber-400 text-slate-950 border-2 border-white shadow-md'
              }`}
            >
              <Trophy className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2
                className={
                  isClassic
                    ? 'font-extrabold text-xl sm:text-2xl text-white tracking-tight truncate'
                    : 'font-comic text-2xl sm:text-3xl text-amber-400 tracking-wider leading-none truncate'
                }
              >
                Player Career Stats
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                Lifetime performance across Color Clash · Stay Alive · 5-in-a-Row · Donkey Clash
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Segmented View Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setActiveTab('OVERVIEW');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  activeTab === 'OVERVIEW'
                    ? isClassic
                      ? 'bg-emerald-500 text-slate-950 shadow-xs'
                      : 'bg-amber-400 text-slate-950 font-black shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Overview</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setActiveTab('HISTORY');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  activeTab === 'HISTORY'
                    ? isClassic
                      ? 'bg-emerald-500 text-slate-950 shadow-xs'
                      : 'bg-amber-400 text-slate-950 font-black shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Recent ({stats.recentMatches.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onClose();
              }}
              aria-label="Close Career Stats"
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {activeTab === 'OVERVIEW' ? (
            <>
              {/* Career Level, Rank Tier & XP Threshold Progress */}
              <div
                className={`p-4 sm:p-5 rounded-2xl border ${
                  isClassic
                    ? 'bg-slate-900/90 border-amber-400/35'
                    : 'bg-gradient-to-r from-slate-900 via-[#1b1633] to-slate-900 border-2 border-amber-400/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      style={{ borderColor: equippedAvatar.accentColor }}
                      className={`relative w-14 h-14 rounded-2xl overflow-hidden shrink-0 border-2 bg-slate-950 ${
                        isClassic ? 'shadow-md' : 'shadow-lg'
                      }`}
                    >
                      <img
                        src={equippedAvatar.imageUrl}
                        alt={equippedAvatar.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-0 inset-x-0 bg-slate-950/85 text-amber-300 font-mono text-[9px] font-black text-center leading-tight py-0.5 tabular-nums">
                        LV.{levelInfo.level}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                          {playerName ? `${playerName} · ` : ''}Level {levelInfo.level} · {levelInfo.rankName}
                        </h3>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2">
                        <span>{equippedAvatar.name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{progression.equippedTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span>{progression.xp.toLocaleString()} Total XP</span>
                        {nextRankMilestone ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-300/90">
                              Next Rank: {nextRankMilestone.rankName} (Lv.{nextRankMilestone.level})
                            </span>
                          </>
                        ) : (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-300">Highest Rank Tier Achieved</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {onOpenProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          onOpenProfile();
                        }}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                      >
                        <User className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span>Edit Profile</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => triggerLevelUpPreview()}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer active:scale-95 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                        isClassic
                          ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/40'
                          : 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-400/70'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>Preview Level-Up</span>
                    </button>
                  </div>
                </div>

                {/* XP Threshold Progress Bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs font-semibold mb-1.5 tabular-nums">
                    <span className="text-slate-300">
                      Experience to Level {levelInfo.level + 1}
                    </span>
                    <span className="font-mono text-amber-300">
                      {levelInfo.currentLevelXp.toLocaleString()} / {levelInfo.nextLevelXp.toLocaleString()} XP ({levelInfo.progressPercent}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500 transition-all duration-500"
                      style={{ width: `${levelInfo.progressPercent}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                    <span>
                      {xpRemaining.toLocaleString()} XP needed to reach Level {levelInfo.level + 1}
                    </span>
                    <span className="text-amber-300/90">+150 Coins awarded per level-up</span>
                  </div>
                </div>
              </div>

              {/* Top 4 Headline KPI Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
                  <div className="text-xs font-semibold text-slate-400 flex items-center justify-between">
                    <span>Games Played</span>
                    <Gamepad2 className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="mt-2 text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
                    {stats.totalGamesPlayed}
                  </div>
                  <div className="mt-1 text-xs text-slate-400 tabular-nums">
                    {stats.totalWins}W · {stats.totalLosses}L
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
                  <div className="text-xs font-semibold text-slate-400 flex items-center justify-between">
                    <span>Total Wins</span>
                    <Trophy className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="mt-2 text-3xl sm:text-4xl font-extrabold text-emerald-400 tabular-nums">
                    {stats.totalWins}
                  </div>
                  <div className="mt-1 text-xs text-slate-400 tabular-nums">
                    {overallWinRate}% Overall Win Rate
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
                  <div className="text-xs font-semibold text-slate-400 flex items-center justify-between">
                    <span>Current Win Streak</span>
                    <Flame className="w-4 h-4 text-orange-400" />
                  </div>
                  <div className="mt-2 text-3xl sm:text-4xl font-extrabold text-amber-300 tabular-nums">
                    {stats.currentWinStreak}
                  </div>
                  <div className="mt-1 text-xs text-slate-400 tabular-nums">
                    Best Streak: {stats.bestWinStreak}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
                  <div className="text-xs font-semibold text-slate-400 flex items-center justify-between">
                    <span>Favorite Mode</span>
                    <Award className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="mt-2 text-base sm:text-lg font-extrabold text-white truncate">
                    {favMode.mode ? favMode.label : 'Play a Match'}
                  </div>
                  <div className="mt-1 text-xs text-slate-400 tabular-nums">
                    {favMode.mode
                      ? `${favMode.gamesPlayed} played · ${favMode.winRate}% win rate`
                      : 'Tracked automatically'}
                  </div>
                </div>
              </div>

              {/* Favorite Game & Mode Spotlights */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-400">
                      Most Played Card Game
                    </div>
                    <div className="text-lg font-bold text-white truncate mt-0.5">
                      {favGame.label}
                    </div>
                    <div className="text-xs text-slate-400 mt-1 tabular-nums">
                      {favGame.game
                        ? `${favGame.gamesPlayed} matches · ${favGame.winRate}% win rate`
                        : 'Finish any match to unlock your top game'}
                    </div>
                  </div>
                  {favGame.game && onSelectGame && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        onClose();
                        onSelectGame(favGame.game!);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-slate-950" />
                      <span>Play Now</span>
                    </button>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                  <div className="text-xs font-semibold text-slate-400 mb-2">
                    Favorite Game Modes Breakdown
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {MODE_ORDER.map(modeId => {
                      const entry = stats.byMode[modeId];
                      const rate =
                        entry.gamesPlayed > 0
                          ? Math.round((entry.wins / entry.gamesPlayed) * 100)
                          : 0;
                      return (
                        <div
                          key={modeId}
                          className="flex items-center justify-between py-1 border-b border-slate-800/80 last:border-b-0"
                        >
                          <span className="text-slate-300 truncate pr-2">
                            {MODE_LABELS[modeId]}
                          </span>
                          <span className="font-mono font-bold text-amber-300 tabular-nums shrink-0">
                            {entry.gamesPlayed} ({rate}% W)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Performance By Game Table */}
              <div>
                <h3 className="text-sm font-bold text-slate-200 mb-3">
                  Performance by Game
                </h3>
                <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 text-xs">
                        <th className="py-3 px-4 font-semibold">Game</th>
                        <th className="py-3 px-3 font-semibold text-right">Played</th>
                        <th className="py-3 px-3 font-semibold text-right">Wins</th>
                        <th className="py-3 px-3 font-semibold text-right">Win Rate</th>
                        <th className="py-3 px-3 font-semibold text-right">Streak (Best)</th>
                        {onSelectGame && <th className="py-3 px-4 font-semibold text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 tabular-nums">
                      {GAME_ORDER.map((gameId, index) => {
                        const g = stats.byGame[gameId];
                        const winRate =
                          g.gamesPlayed > 0 ? Math.round((g.wins / g.gamesPlayed) * 100) : 0;
                        return (
                          <tr key={gameId} className="hover:bg-slate-800/40 transition-colors">
                            <td className="py-3 px-4 font-bold text-white">
                              0{index + 1}. {GAME_LABELS[gameId]}
                            </td>
                            <td className="py-3 px-3 text-right text-slate-200 font-mono">
                              {g.gamesPlayed}
                            </td>
                            <td className="py-3 px-3 text-right text-emerald-400 font-mono font-bold">
                              {g.wins}
                            </td>
                            <td className="py-3 px-3 text-right text-slate-200 font-mono">
                              {winRate}%
                            </td>
                            <td className="py-3 px-3 text-right text-amber-300 font-mono">
                              {g.currentWinStreak} ({g.bestWinStreak})
                            </td>
                            {onSelectGame && (
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundFx.playButton();
                                    onClose();
                                    onSelectGame(gameId);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Open
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            /* Recent Match History Tab */
            <div className="space-y-2.5">
              {stats.recentMatches.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-2">
                  <div className="text-base font-bold text-white">
                    No Completed Matches Recorded Yet
                  </div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Complete a round in Color Clash, Stay Alive, 5-in-a-Row, or Donkey Clash to see your match history, win streaks, and favorite modes here.
                  </p>
                </div>
              ) : (
                stats.recentMatches.map(item => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span
                          className={
                            item.won
                              ? 'font-extrabold text-emerald-400'
                              : 'font-extrabold text-rose-400'
                          }
                        >
                          {item.won ? 'VICTORY' : 'DEFEAT'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-white">
                          {GAME_LABELS[item.game]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.modeLabel}</span>
                      </div>
                      <div className="text-xs text-slate-300 mt-1 truncate">
                        {item.detail}
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 tabular-nums shrink-0">
                      {formatSavedTimeAgo(item.timestamp)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setConfirmReset(true);
              }}
              disabled={stats.totalGamesPlayed === 0}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-400 hover:text-rose-300 border border-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Career Stats</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-rose-300">
                Clear all career stats?
              </span>
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              onClose();
            }}
            className={`px-5 py-2 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap ${
              isClassic
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-2 border-white'
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
