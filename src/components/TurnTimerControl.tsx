import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { soundFx } from '../utils/audio';

export type TurnTimerOption = 0 | 30 | 60;

export const TURN_TIMER_OPTIONS: { value: TurnTimerOption; label: string; shortLabel: string }[] = [
  { value: 30, label: '30s Fast', shortLabel: '30s' },
  { value: 60, label: '60s Standard', shortLabel: '60s' },
  { value: 0, label: 'Unlimited', shortLabel: 'Off' },
];

export function normalizeTurnTimeLimit(value: unknown, fallback: TurnTimerOption = 30): TurnTimerOption {
  const num = Number(value);
  if (num === 0) return 0;
  if (num === 30) return 30;
  if (num === 60) return 60;
  return fallback;
}

/**
 * Reusable Turn Timer selector matching 5-in-a-Row's 30s / 60s / Unlimited style.
 * Used in both Online Multiplayer and Local Wi-Fi room creation lobbies across all 4 games.
 */
export const TurnTimerSelector: React.FC<{
  value: TurnTimerOption;
  onChange: (val: TurnTimerOption) => void;
  compact?: boolean;
  label?: string;
}> = ({ value, onChange, compact = false, label = 'Turn Timer (Anti-AFK):' }) => {
  return (
    <div>
      <label
        className={`flex items-center gap-1.5 font-bold uppercase tracking-wider mb-1 ${
          compact ? 'text-[11px] text-slate-300' : 'text-xs text-slate-400'
        }`}
      >
        <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>{label}</span>
      </label>
      <div className="grid grid-cols-3 gap-1.5">
        {TURN_TIMER_OPTIONS.map(opt => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                soundFx.playButton();
                onChange(opt.value);
              }}
              className={`${
                compact ? 'py-1.5 px-2 text-[11px]' : 'py-2 px-2.5 text-xs'
              } rounded-xl font-bold border transition cursor-pointer ${
                active
                  ? opt.value === 0
                    ? 'bg-slate-700 text-white border-slate-400 shadow'
                    : 'bg-sky-600 text-white border-sky-300 shadow'
                  : 'bg-slate-950/90 text-slate-400 border-slate-700 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Clock-skew-safe synced countdown hook driven by server/host-provided turnRemainingMs.
 * Plays a gentle tick warning during the final 5 seconds when it is the local player's turn.
 */
export function useSyncedTurnCountdown(params: {
  turnTimeLimit?: number;
  turnRemainingMs?: number | null;
  turnKey: string;
  isActive: boolean;
  isMyTurn: boolean;
}): { secondsLeft: number; progressPct: number; isUrgent: boolean } {
  const { turnTimeLimit = 0, turnRemainingMs, turnKey, isActive, isMyTurn } = params;
  const deadlineRef = useRef<number | null>(null);
  const lastBeepSecRef = useRef<number>(-1);
  const [remainingMs, setRemainingMs] = useState<number>(
    turnTimeLimit > 0 ? (turnRemainingMs ?? turnTimeLimit * 1000) : 0
  );

  useEffect(() => {
    if (!isActive || !turnTimeLimit || turnTimeLimit <= 0) {
      deadlineRef.current = null;
      lastBeepSecRef.current = -1;
      setRemainingMs(0);
      return;
    }

    const baseMs =
      typeof turnRemainingMs === 'number' && Number.isFinite(turnRemainingMs)
        ? Math.max(0, Math.min(turnTimeLimit * 1000, turnRemainingMs))
        : turnTimeLimit * 1000;

    deadlineRef.current = Date.now() + baseMs;
    lastBeepSecRef.current = -1;
    setRemainingMs(baseMs);
  }, [turnTimeLimit, turnRemainingMs, turnKey, isActive]);

  useEffect(() => {
    if (!isActive || !turnTimeLimit || turnTimeLimit <= 0) return;

    const id = window.setInterval(() => {
      if (deadlineRef.current === null) return;
      const ms = Math.max(0, deadlineRef.current - Date.now());
      setRemainingMs(ms);

      const sec = Math.ceil(ms / 1000);
      if (isMyTurn && sec > 0 && sec <= 5 && sec !== lastBeepSecRef.current) {
        lastBeepSecRef.current = sec;
        soundFx.playTickWarning(21);
      }
    }, 200);

    return () => window.clearInterval(id);
  }, [isActive, turnTimeLimit, isMyTurn]);

  if (!isActive || !turnTimeLimit || turnTimeLimit <= 0) {
    return { secondsLeft: 0, progressPct: 100, isUrgent: false };
  }

  const totalMs = turnTimeLimit * 1000;
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
  const isUrgent = secondsLeft <= 5;
  return { secondsLeft, progressPct, isUrgent };
}

/**
 * Compact, high-visibility live countdown badge for Online & Wi-Fi Multiplayer matches.
 */
export const MultiplayerTurnTimerBadge: React.FC<{
  turnTimeLimit?: number;
  turnRemainingMs?: number | null;
  turnKey: string;
  isActive: boolean;
  isMyTurn: boolean;
  activePlayerName?: string;
  compact?: boolean;
}> = ({
  turnTimeLimit = 0,
  turnRemainingMs,
  turnKey,
  isActive,
  isMyTurn,
  activePlayerName,
  compact = false,
}) => {
  const { secondsLeft, progressPct, isUrgent } = useSyncedTurnCountdown({
    turnTimeLimit,
    turnRemainingMs,
    turnKey,
    isActive,
    isMyTurn,
  });

  if (!isActive || !turnTimeLimit || turnTimeLimit <= 0) return null;

  const isWarning = secondsLeft <= 10 && !isUrgent;

  const containerStyle = isUrgent
    ? 'bg-red-950/95 border-red-400 text-red-100 shadow-[0_0_16px_rgba(248,113,113,0.6)] animate-pulse'
    : isWarning
      ? 'bg-amber-950/95 border-amber-400 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
      : isMyTurn
        ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100 shadow-[0_0_12px_rgba(52,211,153,0.4)]'
        : 'bg-slate-950/95 border-sky-400/80 text-sky-100 shadow-lg';

  const barStyle = isUrgent
    ? 'bg-red-400'
    : isWarning
      ? 'bg-amber-400'
      : isMyTurn
        ? 'bg-emerald-400'
        : 'bg-sky-400';

  return (
    <div
      className={`inline-flex flex-col rounded-xl border-2 overflow-hidden transition-colors ${containerStyle} ${
        compact ? 'px-2 py-0.5 min-w-[78px]' : 'px-2.5 py-1 min-w-[106px]'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="flex items-center gap-1 text-[10px] sm:text-xs font-black uppercase tracking-wider truncate max-w-[110px]">
          <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          <span>{isMyTurn ? 'YOUR TURN' : activePlayerName || 'TURN'}</span>
        </span>
        <span className="font-mono font-black text-xs sm:text-sm tabular-nums shrink-0">
          {secondsLeft}s
        </span>
      </div>
      <div className="w-full h-1 bg-black/45 rounded-full mt-0.5 overflow-hidden">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-linear ${barStyle}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
};
