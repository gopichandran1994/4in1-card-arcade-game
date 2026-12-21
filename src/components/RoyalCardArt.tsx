import React from 'react';
import { JackType, Rank, SuitCode } from '../types/game';

/**
 * Renders the crisp vector Suit Symbol (♠, ♥, ♦, ♣) matching the attached playing card reference sheet.
 */
export const SuitSymbolSvg: React.FC<{ suitCode: SuitCode; className?: string }> = ({
  suitCode,
  className = 'w-4 h-4',
}) => {
  if (suitCode === 'S') {
    return (
      <svg viewBox="0 0 32 32" className={className}>
        <path
          d="M16 3 C10 10 4 14.5 4 20 C4 23.8 6.8 26 10.2 26 C12.5 26 14.2 24.8 15 23.5 L13.2 29 L18.8 29 L17 23.5 C17.8 24.8 19.5 26 21.8 26 C25.2 26 28 23.8 28 20 C28 14.5 22 10 16 3 Z"
          fill="#111827"
        />
      </svg>
    );
  }
  if (suitCode === 'H') {
    return (
      <svg viewBox="0 0 32 32" className={className}>
        <path
          d="M16 28 C16 28 4 19.5 4 11.2 C4 6.8 7.4 4 11.2 4 C13.6 4 15.2 5.4 16 7.2 C16.8 5.4 18.4 4 20.8 4 C24.6 4 28 6.8 28 11.2 C28 19.5 16 28 16 28 Z"
          fill="#dc2626"
        />
      </svg>
    );
  }
  if (suitCode === 'D') {
    return (
      <svg viewBox="0 0 32 32" className={className}>
        <polygon points="16,3 27,16 16,29 5,16" fill="#dc2626" />
      </svg>
    );
  }
  // Clubs ('C')
  return (
    <svg viewBox="0 0 32 32" className={className}>
      <path
        d="M16 4.5 C12.8 4.5 10.5 7 10.5 10 C10.5 11.2 11 12.3 11.6 13.1 C7.8 13.4 5 16.1 5 19.6 C5 23.1 7.8 25.5 11.2 25.5 C13.2 25.5 14.6 24.4 15.2 23.2 L13.4 29 L18.6 29 L16.8 23.2 C17.4 24.4 18.8 25.5 20.8 25.5 C24.2 25.5 27 23.1 27 19.6 C27 16.1 24.2 13.4 20.4 13.1 C21 12.3 21.5 11.2 21.5 10 C21.5 7 19.2 4.5 16 4.5 Z"
        fill="#111827"
      />
    </svg>
  );
};

/**
 * Coordinates (in a 100x140 pip area) for the exact multi-pip card layouts shown in
 * the user's attached reference image (file_00000000e0ec820b9c7e88da7255fd87_cd4f300a.png).
 */
const PIP_COORDS: Record<string, { x: number; y: number; scale?: number }[]> = {
  A: [{ x: 52, y: 70, scale: 1.75 }],
  '2': [
    { x: 52, y: 40, scale: 1.15 },
    { x: 52, y: 100, scale: 1.15 },
  ],
  '3': [
    { x: 34, y: 36, scale: 1.05 },
    { x: 52, y: 72, scale: 1.05 },
    { x: 70, y: 106, scale: 1.05 },
  ],
  '4': [
    { x: 34, y: 42, scale: 1.05 },
    { x: 72, y: 42, scale: 1.05 },
    { x: 34, y: 102, scale: 1.05 },
    { x: 72, y: 102, scale: 1.05 },
  ],
  '5': [
    { x: 32, y: 38, scale: 0.98 },
    { x: 74, y: 38, scale: 0.98 },
    { x: 53, y: 72, scale: 0.98 },
    { x: 32, y: 106, scale: 0.98 },
    { x: 74, y: 106, scale: 0.98 },
  ],
  '6': [
    { x: 33, y: 34, scale: 0.95 },
    { x: 73, y: 34, scale: 0.95 },
    { x: 33, y: 72, scale: 0.95 },
    { x: 73, y: 72, scale: 0.95 },
    { x: 33, y: 108, scale: 0.95 },
    { x: 73, y: 108, scale: 0.95 },
  ],
  '7': [
    { x: 32, y: 32, scale: 0.9 },
    { x: 74, y: 32, scale: 0.9 },
    { x: 53, y: 54, scale: 0.9 },
    { x: 32, y: 74, scale: 0.9 },
    { x: 74, y: 74, scale: 0.9 },
    { x: 32, y: 110, scale: 0.9 },
    { x: 74, y: 110, scale: 0.9 },
  ],
  '8': [
    { x: 32, y: 30, scale: 0.88 },
    { x: 74, y: 30, scale: 0.88 },
    { x: 53, y: 52, scale: 0.88 },
    { x: 32, y: 72, scale: 0.88 },
    { x: 74, y: 72, scale: 0.88 },
    { x: 53, y: 92, scale: 0.88 },
    { x: 32, y: 112, scale: 0.88 },
    { x: 74, y: 112, scale: 0.88 },
  ],
  '9': [
    { x: 32, y: 26, scale: 0.84 },
    { x: 74, y: 26, scale: 0.84 },
    { x: 32, y: 56, scale: 0.84 },
    { x: 74, y: 56, scale: 0.84 },
    { x: 53, y: 72, scale: 0.84 },
    { x: 32, y: 88, scale: 0.84 },
    { x: 74, y: 88, scale: 0.84 },
    { x: 32, y: 116, scale: 0.84 },
    { x: 74, y: 116, scale: 0.84 },
  ],
  '10': [
    { x: 32, y: 24, scale: 0.82 },
    { x: 74, y: 24, scale: 0.82 },
    { x: 53, y: 42, scale: 0.82 },
    { x: 32, y: 56, scale: 0.82 },
    { x: 74, y: 56, scale: 0.82 },
    { x: 32, y: 86, scale: 0.82 },
    { x: 74, y: 86, scale: 0.82 },
    { x: 53, y: 100, scale: 0.82 },
    { x: 32, y: 116, scale: 0.82 },
    { x: 74, y: 116, scale: 0.82 },
  ],
};

function renderSuitPath(suitCode: SuitCode) {
  if (suitCode === 'S') {
    return (
      <path
        d="M0 -13 C-6 -6 -12 -1.5 -12 4 C-12 7.8 -9.2 10 -5.8 10 C-3.5 10 -1.8 8.8 -1 7.5 L-2.8 13 L2.8 13 L1 7.5 C1.8 8.8 3.5 10 5.8 10 C9.2 10 12 7.8 12 4 C12 -1.5 6 -6 0 -13 Z"
        fill="#111827"
      />
    );
  }
  if (suitCode === 'H') {
    return (
      <path
        d="M0 12 C0 12 -12 3.5 -12 -4.8 C-12 -9.2 -8.6 -12 -4.8 -12 C-2.4 -12 -0.8 -10.6 0 -8.8 C0.8 -10.6 2.4 -12 4.8 -12 C8.6 -12 12 -9.2 12 -4.8 C12 3.5 0 12 0 12 Z"
        fill="#dc2626"
      />
    );
  }
  if (suitCode === 'D') {
    return <polygon points="0,-13 11,0 0,13 -11,0" fill="#dc2626" />;
  }
  return (
    <path
      d="M0 -11.5 C-3.2 -11.5 -5.5 -9 -5.5 -6 C-5.5 -4.8 -5 -3.7 -4.4 -2.9 C-8.2 -2.6 -11 0.1 -11 3.6 C-11 7.1 -8.2 9.5 -4.8 9.5 C-2.8 9.5 -1.4 8.4 -0.8 7.2 L-2.6 13 L2.6 13 L0.8 7.2 C1.4 8.4 2.8 9.5 4.8 9.5 C8.2 9.5 11 7.1 11 3.6 C11 0.1 8.2 -2.6 4.4 -2.9 C5 -3.7 5.5 -4.8 5.5 -6 C5.5 -9 3.2 -11.5 0 -11.5 Z"
      fill="#111827"
    />
  );
}

/**
 * Renders the multi-pip playing card center layout matching the user's attached image
 * (file_00000000e0ec820b9c7e88da7255fd87_cd4f300a.png).
 */
export const CardMultiPipsSvg: React.FC<{
  rank: Rank;
  suitCode: SuitCode;
  is3D?: boolean;
  className?: string;
}> = ({ rank, suitCode, is3D = false, className = 'w-full h-full' }) => {
  const coords = PIP_COORDS[rank] || PIP_COORDS['A'];
  const pipPath = renderSuitPath(suitCode);

  return (
    <svg
      viewBox="0 0 100 140"
      className={`${className} ${is3D ? 'drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]' : ''}`}
    >
      {coords.map((pt, i) => (
        <g
          key={i}
          transform={`translate(${pt.x}, ${pt.y}) scale(${pt.scale || 1})`}
        >
          {pipPath}
        </g>
      ))}
    </svg>
  );
};

/**
 * Renders the exact court portrait (K, Q, One-Eye Jack, Two-Eyes Jack) extracted from
 * the user's attached reference sheet (/public/assets/aistudio/file_00000000e0ec820b9c7e88da7255fd87_cd4f300a.png).
 */
export const RoyalCharacterPortrait: React.FC<{
  rank: 'K' | 'Q' | 'J';
  suitCode: SuitCode;
  jackType?: JackType;
  is3D?: boolean;
  className?: string;
}> = ({ rank, jackType, is3D = false, className = 'w-full h-full' }) => {
  let src = './assets/five-in-a-row/K.png';
  if (rank === 'Q') {
    src = './assets/five-in-a-row/Q.png';
  } else if (rank === 'J') {
    src = jackType === 'ONE_EYED' ? './assets/five-in-a-row/J_ONE.png' : './assets/five-in-a-row/J_TWO.png';
  }

  return (
    <img
      src={src}
      alt={rank === 'J' ? `${jackType === 'ONE_EYED' ? 'One-Eye' : 'Two-Eyes'} Jack` : rank}
      draggable={false}
      className={`object-contain select-none pointer-events-none ${className} ${
        is3D ? 'drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)] scale-[1.03]' : ''
      }`}
    />
  );
};

export const ClassicCourtPortraitSvg = RoyalCharacterPortrait;

/**
 * Renders the 3D Golden-Bronze Corner Coin Token shown in the 4 corners of the 5-in-a-Row board.
 */
export const CornerMedallionSvg: React.FC<{ className?: string }> = ({ className = 'w-full h-full' }) => (
  <svg viewBox="0 0 64 64" className={className}>
    <defs>
      <radialGradient id="coinGold" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#f6d38b" />
        <stop offset="50%" stopColor="#c88232" />
        <stop offset="100%" stopColor="#7c4310" />
      </radialGradient>
    </defs>
    {/* Outer 3D Shadow Rim */}
    <circle cx="32" cy="34" r="26" fill="#5c310a" />
    {/* Main Coin Body */}
    <circle cx="32" cy="31" r="26" fill="url(#coinGold)" stroke="#5c310a" strokeWidth="2.5" />
    {/* Segmented Coin Notches */}
    <circle
      cx="32"
      cy="31"
      r="21"
      fill="none"
      stroke="#7c4310"
      strokeWidth="3"
      strokeDasharray="8 5"
    />
    {/* Inner Embossed Medallion */}
    <circle cx="32" cy="31" r="14" fill="#d99543" stroke="#7c4310" strokeWidth="2" />
    <ellipse cx="27" cy="25" rx="6" ry="3.5" transform="rotate(-25 27 25)" fill="white" fillOpacity="0.35" />
  </svg>
);
