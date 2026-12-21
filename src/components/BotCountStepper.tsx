import React from 'react';
import { Bot, Minus, Plus } from 'lucide-react';
import { soundFx } from '../utils/audio';

export type BotStepperTheme = 'amber-dark' | 'emerald-dark' | 'comic-light' | 'purple-dark';

interface BotCountStepperProps {
  value: number;
  min: number;
  max: number;
  onChange: (nextValue: number) => void;
  unitSingular?: string;
  unitPlural?: string;
  subtitle?: string;
  theme?: BotStepperTheme;
  compact?: boolean;
  showBotIcon?: boolean;
}

export const BotCountStepper: React.FC<BotCountStepperProps> = ({
  value,
  min,
  max,
  onChange,
  unitSingular = 'Bot',
  unitPlural = 'Bots',
  subtitle,
  theme = 'amber-dark',
  compact = false,
  showBotIcon = true,
}) => {
  const canDecrease = value > min;
  const canIncrease = value < max;

  const handleDecrease = () => {
    if (!canDecrease) return;
    soundFx.playButton();
    onChange(Math.max(min, value - 1));
  };

  const handleIncrease = () => {
    if (!canIncrease) return;
    soundFx.playButton();
    onChange(Math.min(max, value + 1));
  };

  const themeStyles: Record<
    BotStepperTheme,
    {
      container: string;
      btn: string;
      btnDisabled: string;
      countText: string;
      unitText: string;
      subText: string;
      iconColor: string;
    }
  > = {
    'amber-dark': {
      container: 'bg-slate-950/90 border-2 border-slate-700/90 shadow-inner',
      btn: 'bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 border-2 border-amber-200 shadow-md cursor-pointer',
      btnDisabled:
        'bg-slate-900 text-slate-600 border-2 border-slate-800 opacity-50 cursor-not-allowed',
      countText: 'text-amber-400',
      unitText: 'text-white',
      subText: 'text-slate-300',
      iconColor: 'text-amber-400',
    },
    'emerald-dark': {
      container: 'bg-slate-900/90 border border-slate-700 shadow-inner',
      btn: 'bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 border border-emerald-300 shadow-md cursor-pointer',
      btnDisabled:
        'bg-slate-950 text-slate-600 border border-slate-800 opacity-50 cursor-not-allowed',
      countText: 'text-emerald-400',
      unitText: 'text-white',
      subText: 'text-slate-300',
      iconColor: 'text-emerald-400',
    },
    'comic-light': {
      container: 'bg-white border-3 border-slate-950 comic-shadow-sm',
      btn: 'bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 border-3 border-slate-950 shadow cursor-pointer',
      btnDisabled:
        'bg-slate-200 text-slate-400 border-3 border-slate-400 opacity-60 cursor-not-allowed',
      countText: 'text-red-600 font-comic',
      unitText: 'text-slate-950 font-comic',
      subText: 'text-slate-700',
      iconColor: 'text-red-600',
    },
    'purple-dark': {
      container: 'bg-[#0d1018] border border-purple-500/40 shadow-inner',
      btn: 'bg-purple-600 hover:bg-purple-500 active:scale-95 text-white border border-amber-300/80 shadow-md cursor-pointer',
      btnDisabled:
        'bg-[#161b29] text-slate-600 border border-purple-500/20 opacity-50 cursor-not-allowed',
      countText: 'text-amber-300',
      unitText: 'text-white',
      subText: 'text-purple-200/90',
      iconColor: 'text-amber-300',
    },
  };

  const st = themeStyles[theme];
  const unitLabel = value === 1 ? unitSingular : unitPlural;

  return (
    <div
      className={`w-full flex items-center justify-between gap-2 sm:gap-3 md:gap-4 rounded-2xl ${st.container} ${
        compact ? 'p-1.5 sm:p-2' : 'p-2 sm:p-3 md:p-3.5'
      }`}
    >
      <button
        type="button"
        onClick={handleDecrease}
        disabled={!canDecrease}
        aria-label={`Decrease ${unitPlural.toLowerCase()}`}
        className={`flex items-center justify-center rounded-xl transition shrink-0 ${
          compact
            ? 'w-9 h-9 sm:w-10 sm:h-10'
            : 'w-10 h-10 sm:w-12 sm:h-12 md:w-13 md:h-13'
        } ${canDecrease ? st.btn : st.btnDisabled}`}
      >
        <Minus
          className={
            compact
              ? 'w-4 h-4 sm:w-5 sm:h-5 stroke-[3]'
              : 'w-5 h-5 sm:w-6 sm:h-6 stroke-[3]'
          }
        />
      </button>

      <div className="flex-1 min-w-0 px-1 text-center select-none">
        <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
          {showBotIcon && (
            <Bot
              className={`${
                compact ? 'w-3.5 h-3.5 sm:w-4 sm:h-4' : 'w-4 h-4 sm:w-5 sm:h-5'
              } ${st.iconColor} shrink-0`}
            />
          )}
          <span
            className={`font-black leading-none tabular-nums ${st.countText} ${
              compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl md:text-3xl'
            }`}
          >
            {value}
          </span>
          <span
            className={`font-black uppercase tracking-wide leading-none ${st.unitText} ${
              compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm md:text-base'
            }`}
          >
            {unitLabel}
          </span>
        </div>
        {subtitle && (
          <div
            className={`font-bold whitespace-normal break-words leading-snug mt-1 ${st.subText} ${
              compact ? 'text-[10px] sm:text-[11px]' : 'text-[11px] sm:text-xs md:text-sm'
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={handleIncrease}
        disabled={!canIncrease}
        aria-label={`Increase ${unitPlural.toLowerCase()}`}
        className={`flex items-center justify-center rounded-xl transition shrink-0 ${
          compact
            ? 'w-9 h-9 sm:w-10 sm:h-10'
            : 'w-10 h-10 sm:w-12 sm:h-12 md:w-13 md:h-13'
        } ${canIncrease ? st.btn : st.btnDisabled}`}
      >
        <Plus
          className={
            compact
              ? 'w-4 h-4 sm:w-5 sm:h-5 stroke-[3]'
              : 'w-5 h-5 sm:w-6 sm:h-6 stroke-[3]'
          }
        />
      </button>
    </div>
  );
};
