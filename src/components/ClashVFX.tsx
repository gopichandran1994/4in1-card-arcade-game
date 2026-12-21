import React from 'react';

export interface ComicVFX {
  id: string;
  text: string;
  subtitle?: string;
  type: 'slam' | 'clash' | 'row5' | 'wild' | 'victory';
  x?: number;
  y?: number;
}

interface ClashVFXProps {
  vfx: ComicVFX | null;
  isClassic?: boolean;
}

export const ClashVFX: React.FC<ClashVFXProps> = ({ vfx, isClassic = false }) => {
  if (!vfx) return null;

  if (isClassic) {
    const classicStyles: Record<ComicVFX['type'], string> = {
      slam: 'bg-slate-900 border-amber-400 text-white',
      clash: 'bg-red-950 border-amber-300 text-white',
      row5: 'bg-emerald-900 border-amber-300 text-amber-200',
      wild: 'bg-slate-900 border-emerald-400 text-white',
      victory: 'bg-amber-600 border-white text-slate-950',
    };

    return (
      <div className="fixed inset-0 pointer-events-none z-50 flex items-center justify-center px-4">
        <div
          className={`px-6 py-4 rounded-xl ${classicStyles[vfx.type]} border-2 shadow-2xl flex flex-col items-center justify-center text-center max-w-md`}
        >
          <span className="font-serif font-black text-xl sm:text-3xl tracking-wide uppercase">
            {vfx.text}
          </span>
          {vfx.type === 'clash' && (
            <span className="text-xs sm:text-sm font-bold text-amber-200 mt-1 uppercase tracking-wider">
              {vfx.subtitle || 'One-Eyed Jack Removed Opponent Chip!'}
            </span>
          )}
          {vfx.type === 'wild' && (
            <span className="text-xs sm:text-sm font-bold text-emerald-200 mt-1 uppercase tracking-wider">
              {vfx.subtitle || 'Two-Eyed Jack Placed on Open Space!'}
            </span>
          )}
          {vfx.type === 'slam' && (
            <span className="text-xs sm:text-sm font-bold text-amber-200 mt-1 uppercase tracking-wider">
              {vfx.subtitle || 'Dead Card Burned & Replaced from Deck!'}
            </span>
          )}
          {vfx.type === 'row5' && (
            <span className="text-xs sm:text-sm font-bold text-white mt-1 uppercase tracking-wider">
              {vfx.subtitle || '★ 5-in-a-Row Completed! ★'}
            </span>
          )}
          {vfx.type === 'victory' && (
            <span className="text-xs sm:text-sm font-bold text-slate-950 mt-1 uppercase tracking-wider">
              🏆 Match Victory Achieved! 🏆
            </span>
          )}
        </div>
      </div>
    );
  }

  const colorStyles = {
    slam: 'from-amber-400 via-orange-500 to-red-600 border-amber-300 text-yellow-100',
    clash: 'from-rose-500 via-red-600 to-red-900 border-amber-300 text-white',
    row5: 'from-yellow-300 via-amber-400 to-yellow-600 border-white text-slate-950',
    wild: 'from-fuchsia-500 via-purple-600 to-pink-600 border-pink-300 text-white',
    victory: 'from-emerald-400 via-yellow-300 to-amber-500 border-white text-slate-950',
  };

  return (
    <div className="fixed inset-0 pointer-events-none z-50 flex items-center justify-center px-4">
      <div className="relative animate-comic-shake max-w-lg">
        {/* Comic burst rays behind text */}
        <div className="absolute -inset-16 bg-gradient-to-r from-yellow-400/40 via-amber-500/40 to-red-500/40 rounded-full blur-2xl animate-pulse" />

        {/* Comic banner badge */}
        <div
          className={`px-6 py-4 sm:px-8 sm:py-5 rounded-3xl bg-gradient-to-r ${colorStyles[vfx.type]} border-4 shadow-[0_12px_45px_rgba(0,0,0,0.85)] transform -rotate-1 scale-105 flex flex-col items-center justify-center text-center transition-all`}
        >
          <span className="font-comic text-2xl sm:text-4xl tracking-wider text-stroke-md drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)] uppercase">
            {vfx.text}
          </span>
          {vfx.type === 'clash' && (
            <span className="text-xs sm:text-sm font-black tracking-wide text-yellow-200 bg-slate-950/95 px-3 py-1 rounded-xl mt-1.5 border border-yellow-300 uppercase">
              {vfx.subtitle || '⚔️ One-Eyed Jack Removed Opponent Chip! ⚔️'}
            </span>
          )}
          {vfx.type === 'wild' && (
            <span className="text-xs sm:text-sm font-black tracking-widest text-pink-100 bg-slate-950/90 px-3 py-0.5 rounded-full mt-1.5 border border-pink-300 uppercase">
              {vfx.subtitle || '🃏 Two-Eyed Jack Placed on Open Space! 🃏'}
            </span>
          )}
          {vfx.type === 'slam' && (
            <span className="text-xs sm:text-sm font-black tracking-widest text-amber-200 bg-slate-950/90 px-3 py-0.5 rounded-full mt-1.5 border border-amber-400 uppercase">
              {vfx.subtitle || '♻️ Dead Card Burned & Replaced! ♻️'}
            </span>
          )}
          {vfx.type === 'row5' && (
            <span className="text-xs sm:text-sm font-black tracking-widest text-slate-950 bg-yellow-300 px-3 py-0.5 rounded-full mt-1.5 border border-black uppercase">
              ★ 5-in-a-Row Completed! ★
            </span>
          )}
          {vfx.type === 'victory' && (
            <span className="text-xs sm:text-sm font-black tracking-widest text-white bg-red-600 px-4 py-1 rounded-full mt-2 border-2 border-yellow-300 uppercase shadow-lg">
              🏆 VICTORY ACHIEVED! CLASH CHAMPION! 🏆
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
