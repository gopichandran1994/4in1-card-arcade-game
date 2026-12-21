import React from 'react';

/** Smooth GPU-composited ease-out card flight duration (380ms = crisp & fluid inside 300–400ms) */
export const CARD_FLIGHT_DURATION_MS = 380;

export interface CardFlightItem {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** True when played by an opponent (AI or remote) whose cards start face-down and flip face-up mid-flight */
  startFaceDown?: boolean;
  /** Optional custom duration in ms (defaults to CARD_FLIGHT_DURATION_MS = 380ms) */
  durationMs?: number;
  /** The face-up card artwork rendered onto the table */
  cardNode: React.ReactNode;
  /** Optional game-themed face-down card back shown during the first half of opponent flights */
  cardBackNode?: React.ReactNode;
}

/**
 * Finds the first visible DOM element matching any of the provided CSS selectors
 * (skipping hidden responsive clones where width/height === 0) and returns its viewport center.
 */
export function findVisibleElementCenter(selectors: string[]): { x: number; y: number } | null {
  if (typeof document === 'undefined') return null;
  for (const selector of selectors) {
    try {
      const nodes = document.querySelectorAll(selector);
      for (const node of Array.from(nodes)) {
        const rect = node.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          };
        }
      }
    } catch {
      // Ignore invalid selector
    }
  }
  return null;
}

/**
 * Measures exact viewport coordinates from a player's specific hand card or seat/avatar
 * to a center table pile, trick slot, or board cell.
 */
export function measureCardFlightCoords(
  sourceSelectors: string[],
  targetSelectors: string[],
  fallbackSource: 'top' | 'bottom' = 'top',
  explicitOrigin?: { x: number; y: number } | null
): { fromX: number; fromY: number; toX: number; toY: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 600;

  const source =
    explicitOrigin ||
    findVisibleElementCenter(sourceSelectors) || {
      x: vw * 0.5,
      y: fallbackSource === 'bottom' ? vh * 0.86 : vh * 0.16,
    };

  const target = findVisibleElementCenter(targetSelectors) || {
    x: vw * 0.5,
    y: vh * 0.48,
  };

  return {
    fromX: source.x,
    fromY: source.y,
    toX: target.x,
    toY: target.y,
  };
}

/**
 * Crisp default playing-card back used when a flight starts face-down and no game-specific back is passed.
 */
export const DefaultCardBack: React.FC<{ accent?: 'blue' | 'purple' | 'emerald' | 'amber' }> = ({
  accent = 'blue',
}) => {
  const palette = {
    blue: 'from-blue-900 via-indigo-950 to-slate-950 border-amber-300',
    purple: 'from-purple-900 via-indigo-950 to-slate-950 border-amber-300',
    emerald: 'from-emerald-900 via-teal-950 to-slate-950 border-amber-300',
    amber: 'from-amber-800 via-orange-950 to-slate-950 border-amber-300',
  }[accent];

  return (
    <div
      className={`w-full h-full rounded-xl bg-gradient-to-br ${palette} border-2 shadow-inner p-1.5 flex items-center justify-center`}
    >
      <div className="w-full h-full rounded-lg border border-amber-300/60 bg-[radial-gradient(rgba(251,191,36,0.22)_1.2px,transparent_1.2px)] [background-size:7px_7px] flex items-center justify-center">
        <div className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/80 flex items-center justify-center text-amber-300 text-xs font-black">
          ✦
        </div>
      </div>
    </div>
  );
};

/**
 * Full-viewport non-blocking overlay that smoothly animates placed cards from the
 * active player's hand/avatar to the center table/play area with:
 * - Continuous GPU-composited ease-out motion (no mid-air pause/hitch)
 * - Smooth parabolic arc lift + 1.12x scale-up mid-flight returning to 1.0x on landing
 * - Mid-flight 3D face-down -> face-up flip for opponent plays
 */
export const FlyingCardOverlay: React.FC<{ flights: CardFlightItem[] }> = ({ flights }) => {
  if (flights.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[85] overflow-hidden select-none"
    >
      {flights.map(f => {
        const dx = f.toX - f.fromX;
        const dy = f.toY - f.fromY;
        const dist = Math.hypot(dx, dy);
        // Subtle natural arc lift proportional to travel distance
        const arcLift = Math.min(34, Math.max(14, dist * 0.095));
        const rotStart = dx >= 0 ? -7 : 7;
        const rotMid = dx >= 0 ? 2.5 : -2.5;
        const duration = f.durationMs ?? CARD_FLIGHT_DURATION_MS;

        return (
          <div
            key={f.id}
            className="fixed left-0 top-0 animate-card-flight-travel"
            style={
              {
                '--from-x': `${f.fromX}px`,
                '--from-y': `${f.fromY}px`,
                '--to-x': `${f.toX}px`,
                '--to-y': `${f.toY}px`,
                '--arc-lift': `${arcLift}px`,
                '--rot-start': `${rotStart}deg`,
                '--rot-mid': `${rotMid}deg`,
                '--flight-duration': `${duration}ms`,
              } as React.CSSProperties
            }
          >
            <div className="animate-card-flight-arc card-flight-shadow-static">
              {f.startFaceDown ? (
                <div className="card-flight-flip-stage">
                  <div className="card-flight-flip-inner animate-card-flight-flip">
                    {/* Face-up front (revealed midway through flight) */}
                    <div className="card-flight-face">{f.cardNode}</div>
                    {/* Face-down back (visible as card leaves opponent's hand/avatar) */}
                    <div className="card-flight-face-back">
                      {f.cardBackNode ?? <DefaultCardBack />}
                    </div>
                  </div>
                </div>
              ) : (
                f.cardNode
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
