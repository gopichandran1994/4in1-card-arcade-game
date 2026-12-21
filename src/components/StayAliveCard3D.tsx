import React from 'react';
import { StayAliveCard } from '../types/stayAlive';

interface StayAliveCard3DProps {
  card: StayAliveCard;
  isClassic?: boolean;
  size?: 'hand' | 'discard' | 'mini';
  canClick?: boolean;
  isSafe?: boolean;
  isMyTurn?: boolean;
  onClick?: () => void;
}

/**
 * Maps each Stay Alive card to its full-bleed cropped image asset from the user's attached
 * Stay_alive_2d_icon.webp and Stay_alive_3d_icon.webp sheets.
 */
function getCardImageSrc(card: StayAliveCard, isClassic: boolean): string {
  const folder = isClassic ? './assets/cards/classic' : './assets/cards/comic';
  const v = '?v=fullbleed6';

  switch (card.type) {
    case 'number': {
      const n = Math.max(0, Math.min(9, card.value));
      return `${folder}/num${n}.png${v}`;
    }
    case 'wild_bomb':
      return `${folder}/bomb.png${v}`;
    case 'wild_reverse':
      return `${folder}/reverse.png${v}`;
    case 'wild_skip':
      return `${folder}/skip.png${v}`;
    case 'wild_pass':
      return `${folder}/pass.png${v}`;
    case 'wild_21':
      return `${folder}/eq21.png${v}`;
    case 'wild_10':
      return `${folder}/eq10.png${v}`;
    case 'wild_0':
      return `${folder}/eq0.png${v}`;
    case 'wild_draw1':
      return `${folder}/num1.png${v}`;
    case 'wild_draw2':
      return `${folder}/num2.png${v}`;
    case 'wild_redeal':
      return `${folder}/reverse.png${v}`;
    default:
      return `${folder}/num0.png${v}`;
  }
}

/**
 * Vibrant full-bleed background gradient and bright 3D edge colors matching each card's artwork
 * so there is NEVER any black or dark border surrounding the card or shrinking the 3D characters.
 */
function getCardThemeClasses(card: StayAliveCard): { bg: string; border: string; bottom3d: string } {
  switch (card.type) {
    case 'number': {
      switch (card.value) {
        case 0:
          return {
            bg: 'bg-gradient-to-br from-purple-500 via-fuchsia-600 to-indigo-600',
            border: 'border-white',
            bottom3d: 'border-b-purple-500 border-r-purple-500',
          };
        case 1:
          return {
            bg: 'bg-gradient-to-br from-sky-400 via-blue-500 to-blue-600',
            border: 'border-white',
            bottom3d: 'border-b-sky-500 border-r-sky-500',
          };
        case 2:
          return {
            bg: 'bg-gradient-to-br from-red-500 via-rose-500 to-red-600',
            border: 'border-white',
            bottom3d: 'border-b-red-500 border-r-red-500',
          };
        case 3:
          return {
            bg: 'bg-gradient-to-br from-yellow-300 via-amber-400 to-orange-500',
            border: 'border-white',
            bottom3d: 'border-b-amber-500 border-r-amber-500',
          };
        case 4:
          return {
            bg: 'bg-gradient-to-br from-lime-400 via-emerald-500 to-green-600',
            border: 'border-white',
            bottom3d: 'border-b-emerald-500 border-r-emerald-500',
          };
        case 5:
          return {
            bg: 'bg-gradient-to-br from-pink-400 via-rose-500 to-pink-600',
            border: 'border-white',
            bottom3d: 'border-b-pink-500 border-r-pink-500',
          };
        case 6:
          return {
            bg: 'bg-gradient-to-br from-amber-400 via-orange-500 to-red-500',
            border: 'border-white',
            bottom3d: 'border-b-orange-500 border-r-orange-500',
          };
        case 7:
          return {
            bg: 'bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-600',
            border: 'border-white',
            bottom3d: 'border-b-cyan-500 border-r-cyan-500',
          };
        case 8:
          return {
            bg: 'bg-gradient-to-br from-teal-400 via-sky-500 to-blue-600',
            border: 'border-white',
            bottom3d: 'border-b-teal-500 border-r-teal-500',
          };
        case 9:
        default:
          return {
            bg: 'bg-gradient-to-br from-purple-500 via-violet-600 to-indigo-600',
            border: 'border-white',
            bottom3d: 'border-b-violet-500 border-r-violet-500',
          };
      }
    }
    case 'wild_bomb':
      return {
        bg: 'bg-gradient-to-br from-orange-500 via-red-600 to-rose-600',
        border: 'border-white',
        bottom3d: 'border-b-red-500 border-r-red-500',
      };
    case 'wild_reverse':
    case 'wild_redeal':
      return {
        bg: 'bg-gradient-to-br from-yellow-300 via-amber-400 to-orange-500',
        border: 'border-white',
        bottom3d: 'border-b-amber-500 border-r-amber-500',
      };
    case 'wild_skip':
    case 'wild_10':
    case 'wild_draw1':
      return {
        bg: 'bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-600',
        border: 'border-white',
        bottom3d: 'border-b-sky-500 border-r-sky-500',
      };
    case 'wild_pass':
      return {
        bg: 'bg-gradient-to-br from-purple-500 via-violet-600 to-indigo-600',
        border: 'border-white',
        bottom3d: 'border-b-purple-500 border-r-purple-500',
      };
    case 'wild_21':
      return {
        bg: 'bg-gradient-to-br from-amber-400 via-orange-500 to-red-600',
        border: 'border-white',
        bottom3d: 'border-b-orange-500 border-r-orange-500',
      };
    case 'wild_0':
    case 'wild_draw2':
    default:
      return {
        bg: 'bg-gradient-to-br from-fuchsia-400 via-pink-500 to-purple-600',
        border: 'border-white',
        bottom3d: 'border-b-fuchsia-500 border-r-fuchsia-500',
      };
  }
}

/**
 * Special overlay banner only for the 3 wild cards not individually labeled on the sprite sheet
 * (DRAW 1, DRAW 2, RE-DEAL), styled to match Classic or 3D Comic mode.
 */
function getExtraWildOverlay(card: StayAliveCard): { topBadge: string; bottomBanner: string; bg: string } | null {
  if (card.type === 'wild_draw1') {
    return {
      topBadge: '+1 CARD',
      bottomBanner: 'DRAW 1',
      bg: 'from-pink-500 via-rose-500 to-red-600',
    };
  }
  if (card.type === 'wild_draw2') {
    return {
      topBadge: '+2 CARDS',
      bottomBanner: 'DRAW 2',
      bg: 'from-purple-500 via-fuchsia-500 to-indigo-700',
    };
  }
  if (card.type === 'wild_redeal') {
    return {
      topBadge: 'SHUFFLE',
      bottomBanner: 'RE-DEAL',
      bg: 'from-amber-400 via-orange-500 to-red-600',
    };
  }
  return null;
}

export const StayAliveCard3D: React.FC<StayAliveCard3DProps> = ({
  card,
  isClassic = false,
  size = 'hand',
  canClick = true,
  isSafe = true,
  isMyTurn = false,
  onClick,
}) => {
  const isDiscard = size === 'discard';
  const isMini = size === 'mini';
  const imgSrc = getCardImageSrc(card, isClassic);
  const extraWild = getExtraWildOverlay(card);
  const theme = getCardThemeClasses(card);

  // ============================================================================
  // 1. CLASSIC MODE: Full-Bleed Classic Card Design (Zero Black Surround, Zero Overlap)
  // ============================================================================
  if (isClassic) {
    return (
      <button
        type="button"
        disabled={!isDiscard && !isMini && !canClick}
        onClick={onClick}
        className={`relative ${theme.bg} rounded-lg sm:rounded-xl overflow-hidden select-none flex items-center justify-center p-0 ${
          isMini
            ? 'w-10 h-14 sm:w-12 sm:h-17 border-2 border-white shadow-md cursor-default shrink-0'
            : isDiscard
            ? 'w-[64px] h-[90px] sm:w-[96px] sm:h-[134px] border-2 border-white shadow-md cursor-default shrink-0'
            : `w-[52px] h-[74px] xs:w-[56px] xs:h-[80px] sm:w-[74px] sm:h-[106px] mx-auto border-2 border-white shadow-sm ${
                canClick
                  ? 'cursor-pointer hover:ring-2 hover:ring-emerald-400 active:scale-95'
                  : 'opacity-85 cursor-not-allowed'
              }`
        }`}
      >
        <img
          src={imgSrc}
          alt={card.label}
          draggable={false}
          className="w-full h-full object-fill pointer-events-none"
        />

        {/* Overlay for Draw 1 / Draw 2 / Re-Deal using Vibrant Card Banner */}
        {extraWild && (
          <div className="absolute inset-0 flex flex-col justify-between p-0.5 sm:p-1 pointer-events-none">
            <span
              className={`self-start px-1 py-0.2 rounded bg-gradient-to-r ${extraWild.bg} text-white font-black text-[8px] sm:text-[10px] border border-white leading-none shadow`}
            >
              {extraWild.topBadge}
            </span>
            <div
              className={`w-full py-0.5 bg-gradient-to-r ${extraWild.bg} border-y border-white text-white font-black text-[8px] sm:text-[11px] uppercase text-center tracking-wider shadow`}
            >
              {extraWild.bottomBanner}
            </div>
          </div>
        )}

        {/* Static High-Contrast Warning if playing this number card exceeds 21 */}
        {!isSafe && isMyTurn && !isDiscard && !isMini && (
          <div className="absolute inset-x-0 bottom-0 bg-red-600 text-yellow-200 font-black text-[8px] sm:text-[10px] py-0.5 text-center uppercase border-t border-yellow-200 leading-none">
            OVER 21
          </div>
        )}
      </button>
    );
  }

  // ============================================================================
  // 2. COMIC 3D MODE: Full-Bleed 3D Character Card Design (Zero Black Border Surround)
  // ============================================================================
  const animDelay = `${((card.value * 3 + card.id.charCodeAt(0)) % 7) * 0.25}s`;

  return (
    <button
      type="button"
      disabled={!isDiscard && !isMini && !canClick}
      onClick={onClick}
      style={{
        perspective: '750px',
        transformStyle: 'preserve-3d',
        animationDelay: animDelay,
      }}
      className={`group relative rounded-lg sm:rounded-xl overflow-hidden select-none ${theme.bg} p-0 transition-transform duration-200 ${
        isMini
          ? `w-10 h-14 sm:w-12 sm:h-17 border-2 ${theme.border} border-b-[4px] border-r-[2px] ${theme.bottom3d} shadow-md cursor-default shrink-0`
          : isDiscard
          ? `w-[64px] h-[90px] sm:w-[96px] sm:h-[134px] border-2 ${theme.border} border-b-[4px] sm:border-b-[5px] border-r-[2px] sm:border-r-[3px] ${theme.bottom3d} shadow-lg animate-pop cursor-default shrink-0`
          : `w-[52px] h-[74px] xs:w-[56px] xs:h-[80px] sm:w-[74px] sm:h-[106px] mx-auto border-2 ${theme.border} border-b-[4px] sm:border-b-[5px] border-r-[2px] ${theme.bottom3d} shadow-md ${
              canClick
                ? 'animate-card-3d-hand cursor-pointer hover:scale-[1.05] active:scale-95'
                : 'opacity-85 cursor-not-allowed'
            }`
      }`}
    >
      {/* Full-Bleed 3D Comic Card Artwork */}
      <img
        src={imgSrc}
        alt={card.label}
        draggable={false}
        className="w-full h-full object-fill pointer-events-none"
      />

      {/* 3D Holographic Foil Light Sweep Overlay */}
      {canClick && !isMini && (
        <div
          style={{ animationDelay: animDelay }}
          className="absolute inset-0 w-[70%] h-full bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none animate-foil-3d-sweep z-20"
        />
      )}

      {/* Top 3D Specular Glass Highlight Rim */}
      <div className="absolute inset-x-1 top-0.5 h-2 rounded-t-lg bg-gradient-to-b from-white/55 to-transparent pointer-events-none z-10" />

      {/* 3D Extruded Banner for Draw 1 / Draw 2 / Re-Deal */}
      {extraWild && (
        <div className="absolute inset-0 flex flex-col justify-between p-0.5 sm:p-1 pointer-events-none z-20">
          <span
            className={`self-start px-1 py-0.2 rounded bg-gradient-to-r ${extraWild.bg} text-yellow-100 font-comic text-[8px] sm:text-[11px] border border-white/80 shadow leading-none tracking-wider`}
          >
            {extraWild.topBadge}
          </span>
          <div
            className={`w-full py-0.5 rounded bg-gradient-to-r ${extraWild.bg} border border-white/90 text-white font-comic text-[9px] sm:text-xs uppercase text-center tracking-wider shadow`}
          >
            {extraWild.bottomBanner}
          </div>
        </div>
      )}

      {/* Warning Badge if playing this number card exceeds 21 */}
      {!isSafe && isMyTurn && !isDiscard && !isMini && (
        <div className="absolute inset-x-0.5 bottom-0.5 z-30 rounded bg-red-600/95 border border-yellow-200 text-yellow-100 font-black text-[8px] sm:text-[10px] py-0.5 text-center uppercase animate-pulse leading-none">
          ⚠️ &gt;21
        </div>
      )}
    </button>
  );
};
