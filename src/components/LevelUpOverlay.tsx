import React, { useState, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { Award, Coins, Sparkles, TrendingUp, X } from 'lucide-react';
import {
  LevelUpEventPayload,
  getNextRankMilestone,
} from '../utils/arcadeProgressionManager';
import { soundFx } from '../utils/audio';
import { useMobileBackHandler } from '../utils/mobileBackNavigation';
import { VisualStyleTheme } from './StayAliveGame';

interface LevelUpOverlayProps {
  visualTheme: VisualStyleTheme;
}

interface SparkSpec {
  id: number;
  x: string;
  y: string;
  size: number;
  delay: string;
  color: string;
}

const CELEBRATION_SPARKS: SparkSpec[] = [
  { id: 0, x: '-118px', y: '-74px', size: 8, delay: '0ms', color: '#fbbf24' },
  { id: 1, x: '-84px', y: '-114px', size: 6, delay: '45ms', color: '#34d399' },
  { id: 2, x: '-26px', y: '-128px', size: 7, delay: '90ms', color: '#fde047' },
  { id: 3, x: '34px', y: '-124px', size: 6, delay: '30ms', color: '#fb923c' },
  { id: 4, x: '92px', y: '-104px', size: 8, delay: '70ms', color: '#fbbf24' },
  { id: 5, x: '126px', y: '-54px', size: 6, delay: '110ms', color: '#38bdf8' },
  { id: 6, x: '124px', y: '28px', size: 7, delay: '60ms', color: '#fde047' },
  { id: 7, x: '86px', y: '86px', size: 6, delay: '120ms', color: '#34d399' },
  { id: 8, x: '-122px', y: '22px', size: 7, delay: '80ms', color: '#fde047' },
  { id: 9, x: '-94px', y: '82px', size: 6, delay: '140ms', color: '#fb923c' },
  { id: 10, x: '0px', y: '-138px', size: 9, delay: '20ms', color: '#ffffff' },
  { id: 11, x: '58px', y: '-118px', size: 5, delay: '100ms', color: '#ffffff' },
];

function fireLevelUpConfetti(isRankPromotion: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const palette = isRankPromotion
      ? ['#fbbf24', '#fde047', '#34d399', '#38bdf8', '#f59e0b', '#ffffff']
      : ['#fbbf24', '#f59e0b', '#34d399', '#fde047', '#ffffff'];

    // Center celebratory burst
    confetti({
      particleCount: isRankPromotion ? 95 : 68,
      spread: 78,
      startVelocity: 38,
      origin: { x: 0.5, y: 0.44 },
      colors: palette,
      zIndex: 240,
    });

    // Twin side flourishes for rank promotions or level milestones
    window.setTimeout(() => {
      confetti({
        particleCount: isRankPromotion ? 48 : 30,
        angle: 60,
        spread: 55,
        origin: { x: 0.08, y: 0.62 },
        colors: palette,
        zIndex: 240,
      });
      confetti({
        particleCount: isRankPromotion ? 48 : 30,
        angle: 120,
        spread: 55,
        origin: { x: 0.92, y: 0.62 },
        colors: palette,
        zIndex: 240,
      });
    }, 180);
  } catch {
    // Ignore canvas-confetti environment errors
  }
}

export const LevelUpOverlay: React.FC<LevelUpOverlayProps> = ({ visualTheme }) => {
  const isClassic = visualTheme === 'classic';
  const [activeEvent, setActiveEvent] = useState<LevelUpEventPayload | null>(null);
  const [phase, setPhase] = useState<'FILLING' | 'CELEBRATE'>('FILLING');
  const [barPercent, setBarPercent] = useState<number>(0);
  const [isPausedAutoDismiss, setIsPausedAutoDismiss] = useState(false);

  const queueRef = useRef<LevelUpEventPayload[]>([]);
  const activeEventRef = useRef<LevelUpEventPayload | null>(null);
  const scheduledTimersRef = useRef<number[]>([]);
  const phaseTimersRef = useRef<number[]>([]);
  const autoDismissTimerRef = useRef<number | null>(null);

  const clearPhaseTimers = useCallback(() => {
    phaseTimersRef.current.forEach(id => window.clearTimeout(id));
    phaseTimersRef.current = [];
  }, []);

  const clearAutoDismiss = useCallback(() => {
    if (autoDismissTimerRef.current !== null) {
      window.clearTimeout(autoDismissTimerRef.current);
      autoDismissTimerRef.current = null;
    }
  }, []);

  const launchNextFromQueue = useCallback(() => {
    if (activeEventRef.current || queueRef.current.length === 0) return;
    const next = queueRef.current.shift()!;
    activeEventRef.current = next;
    setActiveEvent(next);
  }, []);

  const dismissCurrent = useCallback(() => {
    clearPhaseTimers();
    clearAutoDismiss();
    activeEventRef.current = null;
    setActiveEvent(null);
    setIsPausedAutoDismiss(false);

    // If another level-up is queued, reveal it smoothly after a short beat
    if (queueRef.current.length > 0) {
      const t = window.setTimeout(() => {
        launchNextFromQueue();
      }, 220);
      scheduledTimersRef.current.push(t);
    }
  }, [clearAutoDismiss, clearPhaseTimers, launchNextFromQueue]);

  // Mobile hardware back button dismisses the overlay
  useMobileBackHandler(Boolean(activeEvent), dismissCurrent);

  // Subscribe to global arcade-level-up events across all games and modals
  useEffect(() => {
    const handleLevelUp = (e: Event) => {
      const custom = e as CustomEvent<LevelUpEventPayload>;
      if (!custom.detail) return;
      const payload = custom.detail;

      const enqueue = () => {
        queueRef.current.push(payload);
        launchNextFromQueue();
      };

      const delay = payload.delayMs && payload.delayMs > 0 ? payload.delayMs : 0;
      if (delay > 0) {
        const timerId = window.setTimeout(enqueue, delay);
        scheduledTimersRef.current.push(timerId);
      } else {
        enqueue();
      }
    };

    window.addEventListener('arcade-level-up', handleLevelUp);
    return () => {
      window.removeEventListener('arcade-level-up', handleLevelUp);
      scheduledTimersRef.current.forEach(id => window.clearTimeout(id));
      scheduledTimersRef.current = [];
      clearPhaseTimers();
      clearAutoDismiss();
    };
  }, [clearAutoDismiss, clearPhaseTimers, launchNextFromQueue]);

  // Choreograph the threshold bar surge -> impact burst -> rollover progress + Web Audio fanfare
  useEffect(() => {
    if (!activeEvent) return;
    clearPhaseTimers();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Trigger synchronized multi-stage Web Audio API fanfare
    soundFx.playLevelUp(activeEvent.rankPromoted);

    if (prefersReduced) {
      setPhase('CELEBRATE');
      setBarPercent(activeEvent.newProgressPercent);
      return;
    }

    // Stage 1: Show old level progress and rapidly surge across 100% threshold
    setPhase('FILLING');
    setBarPercent(Math.max(12, Math.min(96, activeEvent.previousProgressPercent)));

    const surgeTimer = window.setTimeout(() => {
      setBarPercent(100);
    }, 35);

    // Stage 2: Threshold breach impact synchronized with fanfare arpeggio at 340ms
    const impactTimer = window.setTimeout(() => {
      setPhase('CELEBRATE');
      fireLevelUpConfetti(activeEvent.rankPromoted);
      setBarPercent(0);
    }, 350);

    // Stage 3: Smoothly fill rollover XP for the newly reached level
    const rolloverTimer = window.setTimeout(() => {
      setBarPercent(activeEvent.newProgressPercent);
    }, 520);

    phaseTimersRef.current.push(surgeTimer, impactTimer, rolloverTimer);

    return () => {
      clearPhaseTimers();
    };
  }, [activeEvent, clearPhaseTimers]);

  // Graceful auto-dismiss so post-match flow is never blocked indefinitely
  useEffect(() => {
    if (!activeEvent || isPausedAutoDismiss) {
      clearAutoDismiss();
      return;
    }
    autoDismissTimerRef.current = window.setTimeout(() => {
      dismissCurrent();
    }, 7500);
    return () => clearAutoDismiss();
  }, [activeEvent, isPausedAutoDismiss, clearAutoDismiss, dismissCurrent]);

  // Keyboard Escape dismissal
  useEffect(() => {
    if (!activeEvent) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        dismissCurrent();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeEvent, dismissCurrent]);

  if (!activeEvent) return null;

  const isCelebrating = phase === 'CELEBRATE';
  const levelsGained = Math.max(1, activeEvent.newLevel - activeEvent.previousLevel);
  const nextRank = getNextRankMilestone(activeEvent.newLevel);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="levelup-overlay-title"
      className="fixed inset-0 z-[220] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 select-none animate-levelup-backdrop"
      onClick={dismissCurrent}
    >
      <div
        onClick={e => e.stopPropagation()}
        onMouseEnter={() => setIsPausedAutoDismiss(true)}
        onMouseLeave={() => setIsPausedAutoDismiss(false)}
        onFocus={() => setIsPausedAutoDismiss(true)}
        onBlur={() => setIsPausedAutoDismiss(false)}
        className={`relative w-full max-w-md overflow-hidden animate-levelup-card ${
          isClassic
            ? 'bg-slate-900 border border-amber-400/50 rounded-3xl shadow-[0_24px_70px_rgba(0,0,0,0.85)] text-slate-100 font-sans'
            : 'bg-slate-950 border-4 border-amber-400 rounded-3xl comic-shadow-lg text-white'
        }`}
      >
        {/* Top Ambient Radial Illumination */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full opacity-35 blur-3xl bg-gradient-to-b from-amber-400 via-emerald-400/50 to-transparent"
        />

        {/* Subtle Close Affordance */}
        <button
          type="button"
          onClick={() => {
            soundFx.playButton();
            dismissCurrent();
          }}
          aria-label="Close level-up celebration"
          className="absolute top-3.5 right-3.5 z-20 w-10 h-10 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Celebration Visual Stage */}
        <div className="relative px-6 pt-8 pb-6 flex flex-col items-center text-center">
          {/* Quiet Kicker */}
          <div className="text-xs font-semibold text-amber-300 tracking-wide mb-4">
            {activeEvent.isPreview
              ? 'Career Level-Up Preview'
              : activeEvent.rankPromoted
                ? 'Rank Tier Promotion'
                : 'Career Milestone Reached'}
          </div>

          {/* Central Level Crest Stage with Sunburst, Shockwaves & Sparks */}
          <div className="relative w-32 h-32 flex items-center justify-center mb-5">
            {/* Rotating Conic Sunburst Behind Crest */}
            {isCelebrating && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 w-56 h-56 rounded-full opacity-25 animate-levelup-sunburst"
                style={{
                  background:
                    'repeating-conic-gradient(from 0deg, rgba(251,191,36,0.55) 0deg 12deg, transparent 12deg 30deg)',
                  maskImage: 'radial-gradient(circle, black 18%, transparent 70%)',
                  WebkitMaskImage: 'radial-gradient(circle, black 18%, transparent 70%)',
                }}
              />
            )}

            {/* Expanding Threshold Shockwave Rings */}
            {isCelebrating && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 w-28 h-28 rounded-full border-2 border-amber-300/90 animate-levelup-shockwave"
                />
                <div
                  aria-hidden="true"
                  style={{ animationDelay: '140ms' }}
                  className="pointer-events-none absolute top-1/2 left-1/2 w-28 h-28 rounded-full border-2 border-emerald-400/80 animate-levelup-shockwave"
                />
              </>
            )}

            {/* Radiating Spark Particles */}
            {isCelebrating &&
              CELEBRATION_SPARKS.map(spark => (
                <span
                  key={spark.id}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 rounded-full animate-levelup-spark"
                  style={
                    {
                      width: `${spark.size}px`,
                      height: `${spark.size}px`,
                      backgroundColor: spark.color,
                      boxShadow: `0 0 10px ${spark.color}`,
                      animationDelay: spark.delay,
                      '--spark-x': spark.x,
                      '--spark-y': spark.y,
                    } as React.CSSProperties
                  }
                />
              ))}

            {/* Metallic Crest Emblem */}
            <div
              key={isCelebrating ? `crest-new-${activeEvent.newLevel}` : 'crest-prev'}
              className={`relative z-10 w-28 h-28 rounded-3xl flex flex-col items-center justify-center overflow-hidden ${
                isCelebrating ? 'animate-levelup-crest' : 'scale-95 opacity-85 transition-transform duration-300'
              } ${
                isClassic
                  ? 'bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 border-2 border-amber-200/90 shadow-[0_12px_32px_rgba(245,158,11,0.45)]'
                  : 'bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 border-4 border-white shadow-[0_14px_38px_rgba(245,158,11,0.55)]'
              }`}
            >
              {/* Metallic Diagonal Sheen */}
              {isCelebrating && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/70 to-transparent animate-levelup-sheen"
                />
              )}

              <span className="text-3xl leading-none drop-shadow-sm relative z-10">
                {activeEvent.newRankBadge}
              </span>
              <span className="text-[11px] font-extrabold tracking-widest text-slate-950/80 uppercase mt-1 relative z-10">
                Level
              </span>
              <span className="font-mono text-3xl font-black leading-none text-slate-950 tabular-nums relative z-10">
                {isCelebrating ? activeEvent.newLevel : activeEvent.previousLevel}
              </span>
            </div>
          </div>

          {/* Main Headline */}
          <h2
            id="levelup-overlay-title"
            className={
              isClassic
                ? 'font-extrabold text-3xl sm:text-4xl tracking-tight text-white text-balance'
                : 'font-comic text-4xl sm:text-5xl tracking-wider text-amber-300 text-stroke-sm drop-shadow text-balance'
            }
          >
            {isCelebrating ? 'Level Up!' : 'Threshold Reached'}
          </h2>

          {/* Level Transition & Rank Line */}
          <p className="mt-1.5 text-sm sm:text-base font-bold text-slate-200 tabular-nums">
            Level {activeEvent.previousLevel}
            <span className="mx-2 text-amber-400" aria-hidden="true">
              →
            </span>
            <span className="text-amber-300">Level {activeEvent.newLevel}</span>
            {levelsGained > 1 && (
              <span className="ml-1.5 text-emerald-400 text-xs font-extrabold">
                (+{levelsGained} Levels)
              </span>
            )}
          </p>

          {/* Rank Tier Display */}
          <div className="mt-2 flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-300">
            <Award className="w-4 h-4 text-amber-400 shrink-0" />
            {activeEvent.rankPromoted ? (
              <span>
                Promoted to{' '}
                <strong className="text-emerald-300 font-bold">
                  {activeEvent.newRankName}
                </strong>
              </span>
            ) : (
              <span>
                Career Rank:{' '}
                <strong className="text-white font-bold">{activeEvent.newRankName}</strong>
              </span>
            )}
          </div>

          {/* Unboxed Clean Reward Metadata Line */}
          <div className="mt-4 pt-3.5 w-full border-t border-slate-800/90 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-300 tabular-nums">
            <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              +{activeEvent.xpEarned.toLocaleString()} XP
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-amber-300 font-bold inline-flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" />
              {activeEvent.isPreview
                ? `+${activeEvent.bonusCoins.toLocaleString()} Bonus Coins (Preview)`
                : `+${activeEvent.bonusCoins.toLocaleString()} Bonus Coins`}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-400 truncate max-w-[220px]">
              {activeEvent.sourceLabel}
            </span>
          </div>

          {/* Animated XP Progress Track */}
          <div className="mt-4 w-full text-left">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1.5 tabular-nums">
              <span>
                {isCelebrating
                  ? `Progress to Level ${activeEvent.newLevel + 1}`
                  : `Crossing Level ${activeEvent.previousLevel} Threshold`}
              </span>
              <span className="font-mono text-amber-300">
                {isCelebrating
                  ? `${activeEvent.currentLevelXp.toLocaleString()} / ${activeEvent.nextLevelXp.toLocaleString()} XP`
                  : '100%'}
              </span>
            </div>

            <div className="w-full h-3 rounded-full bg-slate-950 border border-slate-700/90 overflow-hidden p-0.5">
              <div
                className={`h-full w-full origin-left rounded-full transition-transform ease-out ${
                  phase === 'FILLING'
                    ? 'duration-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-white shadow-[0_0_14px_rgba(251,191,36,0.9)]'
                    : 'duration-700 bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-400'
                }`}
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(100, barPercent)) / 100})`,
                }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
              <span>
                {activeEvent.isPreview
                  ? 'Preview only · stored XP and coins unchanged'
                  : `Total Career XP: ${activeEvent.totalXp.toLocaleString()}`}
              </span>
              {nextRank && (
                <span className="text-slate-300">
                  Next Rank: {nextRank.rankName} (Lv.{nextRank.level})
                </span>
              )}
            </div>
          </div>

          {/* Primary Action */}
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              dismissCurrent();
            }}
            className={`mt-6 w-full min-h-[44px] py-2.5 px-5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
              isClassic
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg'
                : 'bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-white shadow-lg'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Continue</span>
          </button>
        </div>
      </div>
    </div>
  );
};
