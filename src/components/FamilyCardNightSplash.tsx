import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play } from 'lucide-react';
import desktopSplashArt from '../assets/images/family_card_night_desktop_1795359784216.jpg';
import mobileSplashArt from '../assets/images/family_card_night_mobile_1795359780201.jpg';
import { soundFx } from '../utils/audio';

interface FamilyCardNightSplashProps {
  durationMs?: number;
  onComplete: () => void;
}

const SKY_STARS = [
  { left: '8%', top: '7%', size: 3, delay: '0s', dur: '2.1s' },
  { left: '16%', top: '14%', size: 2.5, delay: '0.6s', dur: '2.7s' },
  { left: '25%', top: '6%', size: 3.5, delay: '1.1s', dur: '2.3s' },
  { left: '36%', top: '11%', size: 2, delay: '0.3s', dur: '1.9s' },
  { left: '47%', top: '5%', size: 3, delay: '0.9s', dur: '2.5s' },
  { left: '58%', top: '12%', size: 2.5, delay: '1.4s', dur: '2.2s' },
  { left: '68%', top: '6%', size: 3.5, delay: '0.2s', dur: '2.6s' },
  { left: '78%', top: '15%', size: 2.5, delay: '0.8s', dur: '2.0s' },
  { left: '87%', top: '8%', size: 3, delay: '1.2s', dur: '2.4s' },
  { left: '93%', top: '18%', size: 2, delay: '0.5s', dur: '2.1s' },
  { left: '12%', top: '24%', size: 2, delay: '1.5s', dur: '2.8s' },
  { left: '82%', top: '26%', size: 2.5, delay: '0.4s', dur: '2.3s' },
];

export const FamilyCardNightSplash: React.FC<FamilyCardNightSplashProps> = ({
  durationMs = 5000,
  onComplete,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isExiting, setIsExiting] = useState(false);
  const [isMuted, setIsMuted] = useState(() => !soundFx.getSfxEnabled());
  const [audioPlaying, setAudioPlaying] = useState(() => soundFx.getSfxEnabled());

  const completedRef = useRef(false);
  const introPlayedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const triggerExit = useCallback((withEntryChime: boolean) => {
    if (completedRef.current) return;
    completedRef.current = true;
    soundFx.stopFamilyCardNightIntro();
    if (withEntryChime) {
      soundFx.playJoyfulEntryChime();
    }
    setIsExiting(true);
    window.setTimeout(() => {
      onCompleteRef.current();
    }, 260);
  }, []);

  // Automatically play Family Card Night intro audio on mount (with focus/visibility retry)
  useEffect(() => {
    let active = true;
    if (!soundFx.getSfxEnabled()) {
      setIsMuted(true);
      setAudioPlaying(false);
      return;
    }

    const attemptAutoPlay = (fromGesture = false) => {
      if (!active || completedRef.current || introPlayedRef.current || !soundFx.getSfxEnabled()) {
        return;
      }
      soundFx.playFamilyCardNightIntro(fromGesture).then(started => {
        if (!active || completedRef.current) return;
        if (started) {
          introPlayedRef.current = true;
          setAudioPlaying(true);
        }
      });
    };

    setAudioPlaying(true);
    attemptAutoPlay(false);

    // Retry briefly in case the WebView/iframe unlocks audio right after initial paint or focus
    const retryTimer1 = window.setTimeout(() => attemptAutoPlay(false), 180);
    const retryTimer2 = window.setTimeout(() => attemptAutoPlay(false), 650);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        attemptAutoPlay(false);
      }
    };
    const handleEarlyTouch = () => attemptAutoPlay(true);

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('touchstart', handleEarlyTouch, { passive: true, once: true });

    return () => {
      active = false;
      window.clearTimeout(retryTimer1);
      window.clearTimeout(retryTimer2);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('touchstart', handleEarlyTouch);
    };
  }, []);

  // 60fps golden progress bar & exact 5-second auto-enter countdown
  useEffect(() => {
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.max(0, Math.min(durationMs, now - startTime));
      setElapsedMs(elapsed);

      if (elapsed >= durationMs && !completedRef.current) {
        triggerExit(false);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    const safetyTimeout = window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        soundFx.stopFamilyCardNightIntro();
        onCompleteRef.current();
      }
    }, durationMs + 420);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimeout);
    };
  }, [durationMs, triggerExit]);

  // Keyboard Enter / Space immediately triggers joyful entry chime and enters Home Page
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerExit(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerExit]);

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    soundFx.setSfxEnabled(!nextMuted);
    if (nextMuted) {
      soundFx.stopFamilyCardNightIntro();
      setAudioPlaying(false);
    } else {
      setAudioPlaying(true);
      if (!introPlayedRef.current) {
        introPlayedRef.current = true;
        void soundFx.playFamilyCardNightIntro(true);
      } else {
        soundFx.playButton();
      }
    }
  };

  const progressPct = Math.min(100, (elapsedMs / durationMs) * 100);
  const secondsLeft = Math.max(1, Math.ceil((durationMs - elapsedMs) / 1000));

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Hero Card Arcade — Tap anywhere to enter Home Page"
      onClick={() => triggerExit(true)}
      className={`relative h-[100dvh] w-full overflow-hidden bg-[#060b16] select-none cursor-pointer transition-opacity duration-250 ${
        isExiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Matched 3D Family Card Night Artwork: Dedicated Portrait on Phones, Widescreen on Tablets/Desktops */}
      <div className="absolute inset-0 overflow-hidden">
        <img
          src={mobileSplashArt}
          alt="Hero Card Arcade 3D Family Card Night Portrait"
          className="md:hidden w-full h-full object-cover object-center animate-splash-kenburns"
        />
        <img
          src={desktopSplashArt}
          alt="Hero Card Arcade 3D Family Card Night Widescreen"
          className="hidden md:block w-full h-full object-cover object-center animate-splash-kenburns"
        />
      </div>

      {/* Twinkling Twilight Sky Stars Overlay */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {SKY_STARS.map((star, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-amber-100 animate-splash-star shadow-[0_0_8px_rgba(253,230,138,0.95)]"
            style={{
              left: star.left,
              top: star.top,
              width: `${star.size}px`,
              height: `${star.size}px`,
              animationDelay: star.delay,
              animationDuration: star.dur,
            }}
          />
        ))}
      </div>

      {/* Subtle Bottom Vignette so Progress Bar & CTA Stay Crisp over Wooden Table Foreground */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 sm:h-48 bg-gradient-to-t from-[#050814]/95 via-[#050814]/65 to-transparent"
      />

      {/* Top-Right Audio Controls: Animated Equalizer + Mute/Unmute Toggle */}
      <div className="absolute top-3 right-3 sm:top-5 sm:right-5 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Unmute intro audio' : 'Mute intro audio'}
          title={isMuted ? 'Unmute audio' : 'Mute audio'}
          className="px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-900 text-white border border-amber-400/50 backdrop-blur-md flex items-center gap-2 shadow-lg cursor-pointer transition active:scale-95"
        >
          {/* Animated Equalizer Bars */}
          <span aria-hidden="true" className="flex items-end gap-[2.5px] h-3.5">
            {[0, 1, 2, 3].map(bar => (
              <span
                key={bar}
                className={`w-[2.5px] rounded-full transition-colors ${
                  !isMuted && audioPlaying
                    ? 'bg-amber-400 animate-splash-eq-bar'
                    : 'bg-slate-500 h-1'
                }`}
                style={
                  !isMuted && audioPlaying
                    ? {
                        height: '100%',
                        animationDelay: `${bar * 0.14}s`,
                        animationDuration: `${0.58 + (bar % 2) * 0.18}s`,
                      }
                    : undefined
                }
              />
            ))}
          </span>

          {isMuted ? (
            <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <Volume2 className="w-4 h-4 text-amber-300 shrink-0" />
          )}
        </button>
      </div>

      {/* Bottom 5-Second Golden Progress Bar + Play Now CTA */}
      <div className="absolute inset-x-0 bottom-4 sm:bottom-7 z-20 px-4 sm:px-6 flex flex-col items-center">
        <div className="w-full max-w-lg flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              triggerExit(true);
            }}
            className="px-7 py-2.5 sm:py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 border-2 border-yellow-100 font-extrabold text-sm sm:text-base tracking-wide shadow-[0_8px_28px_rgba(251,191,36,0.45)] flex items-center gap-2 cursor-pointer transition active:scale-95"
          >
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-slate-950 shrink-0" />
            <span>Play Now</span>
          </button>

          <div className="w-full">
            <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold text-amber-100/90 mb-1.5 px-0.5 drop-shadow">
              <span>Tap anywhere or press Space to skip</span>
              <span className="text-amber-300 font-extrabold tabular-nums">
                Entering in {secondsLeft}s
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-slate-950/85 border border-amber-400/45 overflow-hidden shadow-inner backdrop-blur-sm">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.9)]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
