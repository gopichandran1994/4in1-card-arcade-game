import React from 'react';
import {
  ArcadeGameLogoId,
  getGameLandscapeLogo,
  VisualThemeMode,
} from '../utils/gameLogos';

interface GameLogoBannerProps {
  game: ArcadeGameLogoId;
  visualTheme: VisualThemeMode;
  alt: string;
  className?: string;
  zoomOnGroupHover?: boolean;
}

const COLOR_CLASH_WING_TINTS: Record<VisualThemeMode, string> = {
  classic: 'rgba(239, 68, 68, 0.14)',
  comic: 'rgba(245, 158, 11, 0.16)',
};

/**
 * Renders each game's landscape showcase artwork cleanly inside a widescreen container:
 * - Stay Alive, 5-in-a-Row, and Donkey Clash use dedicated full-bleed 16:9 illustrated
 *   landscape banners (separate 2D Classic and 3D Comic artwork) rendered edge-to-edge.
 * - Color Clash keeps its existing 3:2 2D/3D logos centered on a matching pure-white
 *   canvas with subtle edge-only wing glow.
 */
export const GameLogoBanner: React.FC<GameLogoBannerProps> = ({
  game,
  visualTheme,
  alt,
  className = '',
  zoomOnGroupHover = true,
}) => {
  const src = getGameLandscapeLogo(game, visualTheme);
  const hoverZoom = zoomOnGroupHover
    ? 'group-hover:scale-105 transition-transform duration-300'
    : '';

  if (game !== 'COLOR_CLASH') {
    return (
      <div
        className={`relative w-full overflow-hidden flex items-center justify-center bg-slate-950 ${className}`}
      >
        <img
          src={src}
          alt={alt}
          className={`w-full h-full object-cover object-center ${hoverZoom}`}
        />
      </div>
    );
  }

  const wingTint = COLOR_CLASH_WING_TINTS[visualTheme];

  return (
    <div
      className={`relative w-full overflow-hidden flex items-center justify-center bg-white ${className}`}
    >
      <div
        aria-hidden="true"
        style={{
          background: `linear-gradient(to right, ${wingTint} 0%, rgba(255,255,255,0) 14%, rgba(255,255,255,0) 86%, ${wingTint} 100%)`,
        }}
        className="absolute inset-0 pointer-events-none z-20"
      />
      <img
        src={src}
        alt={alt}
        className={`relative z-10 w-full h-full object-contain object-center p-1 ${hoverZoom}`}
      />
    </div>
  );
};
