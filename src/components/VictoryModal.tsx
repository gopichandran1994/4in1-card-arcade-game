import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, RotateCcw, Home, Eye, Sparkles, Star, ChevronUp, Share2 } from 'lucide-react';
import { Player } from '../types/game';
import { soundFx } from '../utils/audio';

interface VictoryModalProps {
  winner: Player | null;
  players?: Player[];
  onRematch: () => void;
  onGoHome: () => void;
  targetRows: number;
  onOpenShare?: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  winner,
  players = [],
  onRematch,
  onGoHome,
  targetRows,
  onOpenShare,
}) => {
  const [isViewingBoard, setIsViewingBoard] = useState(false);

  useEffect(() => {
    if (!winner) {
      setIsViewingBoard(false);
      return;
    }

    // Fire celebratory confetti shower on win!
    try {
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#facc15', '#ef4444', '#3b82f6', '#10b981'],
      });

      const timer = setTimeout(() => {
        confetti({
          particleCount: 70,
          angle: 60,
          spread: 60,
          origin: { x: 0 },
        });
        confetti({
          particleCount: 70,
          angle: 120,
          spread: 60,
          origin: { x: 1 },
        });
      }, 350);

      return () => clearTimeout(timer);
    } catch (e) {
      // safe fallback
    }
  }, [winner]);

  if (!winner) return null;

  const winningTeamPlayers = players.filter(p => p.color === winner.color);
  const isTeamVictory = winningTeamPlayers.length > 1 || Boolean(winner.teamId);
  const winningTeamNames =
    winningTeamPlayers.length > 0
      ? winningTeamPlayers.map(p => p.name).join(' & ')
      : winner.name;
  const headlineTitle = isTeamVictory
    ? winner.color === 'blue'
      ? 'BLUE TEAM (TEAM 1)'
      : 'RED TEAM (TEAM 2)'
    : winner.name.toUpperCase();
  const isHumanTeam =
    winner.type === 'human' || winningTeamPlayers.some(p => p.type === 'human');

  // If user clicked "View Final Board", show a compact floating HUD banner so they can inspect the full board
  if (isViewingBoard) {
    return (
      <div className="fixed top-14 left-0 right-0 z-40 flex justify-center px-3 pointer-events-none animate-pop">
        <div className="pointer-events-auto bg-slate-900/95 border-2 border-amber-400 rounded-2xl px-4 py-2.5 shadow-2xl flex flex-wrap items-center justify-between gap-3 text-slate-100 max-w-xl w-full">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-300 flex items-center justify-center text-slate-950 font-black shadow">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <div className="font-comic text-base sm:text-lg text-amber-300 tracking-wide leading-none">
                {headlineTitle} WON THE CLASH!
              </div>
              <span className="text-[11px] text-slate-400 font-medium">
                {winningTeamNames} · {winner.rowsCompleted}/{targetRows} 5-in-a-Rows
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setIsViewingBoard(false);
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 shadow cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Stats / Rematch</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onRematch();
              }}
              className="p-1.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition cursor-pointer"
              title="Quick Rematch"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Full-screen Victory Dialog
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-md bg-slate-900 border-4 border-amber-400 rounded-3xl p-6 sm:p-8 text-center comic-shadow-lg text-slate-100 animate-pop">
        {/* Comic burst trophy icon */}
        <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 border-4 border-slate-950 flex items-center justify-center shadow-xl mb-4">
          <Trophy className="w-10 h-10 text-slate-950" />
        </div>

        {/* Victory headline */}
        <span className="font-comic text-xs sm:text-sm tracking-widest text-amber-400 uppercase font-black">
          {isTeamVictory ? '2 VS 2 TEAM CHAMPIONS!' : '5-IN-A-ROW CHAMPION!'}
        </span>

        <h2 className="font-comic text-3xl sm:text-5xl text-white tracking-wide text-stroke-sm my-1">
          {headlineTitle} WINS!
        </h2>

        <p className="text-sm font-semibold text-slate-300 mb-5">
          {isTeamVictory
            ? isHumanTeam
              ? `Epic team victory! ${winningTeamNames} combined forces to complete ${targetRows} 5-in-a-rows!`
              : `${winningTeamNames} teamed up to complete ${targetRows} 5-in-a-rows and claim the board!`
            : isHumanTeam
            ? `You conquered the 10×10 board and completed ${targetRows} ${
                targetRows === 1 ? '5-in-a-row' : '5-in-a-rows'
              }!`
            : `${winner.name} completed ${targetRows} ${
                targetRows === 1 ? '5-in-a-row' : '5-in-a-rows'
              } to claim the match!`}
        </p>

        {/* Stats card */}
        <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800 mb-5 flex justify-around text-xs">
          <div>
            <span className="text-slate-500 block">
              {isTeamVictory ? 'Team 5-in-a-Rows' : '5-in-a-Rows'}
            </span>
            <strong className="text-amber-400 font-comic text-xl">
              {winner.rowsCompleted} / {targetRows}
            </strong>
          </div>
          <div className="w-px bg-slate-800" />
          <div>
            <span className="text-slate-500 block">
              {isTeamVictory ? 'Winning Duo' : 'Winner'}
            </span>
            <strong className="text-sky-400 font-comic text-base">
              {winningTeamNames}
            </strong>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-col gap-2.5">
          {/* Primary View Final Board inspect button */}
          <button
            onClick={() => {
              soundFx.playButton();
              setIsViewingBoard(true);
            }}
            className="w-full py-3 px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm tracking-wide shadow-md flex items-center justify-center gap-2 transition active:scale-95 border border-sky-400"
          >
            <Eye className="w-4 h-4 text-sky-200" />
            <span>View Final Board</span>
          </button>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              onClick={() => {
                soundFx.playButton();
                onRematch();
              }}
              className="flex-1 py-3 px-5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-comic text-xl tracking-wider shadow-lg flex items-center justify-center gap-2 transition active:scale-95"
            >
              <RotateCcw className="w-5 h-5" />
              <span>PLAY AGAIN</span>
            </button>

            <button
              onClick={() => {
                soundFx.playButton();
                onGoHome();
              }}
              className="py-3 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition active:scale-95"
            >
              <Home className="w-4 h-4" />
              <span>Menu</span>
            </button>
          </div>

          {onOpenShare && (
            <button
              onClick={() => {
                soundFx.playButton();
                onOpenShare();
              }}
              className="py-2 text-xs font-semibold text-slate-400 hover:text-amber-300 flex items-center justify-center gap-1.5 transition"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Game Link or Install APK</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
