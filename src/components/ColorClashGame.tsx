/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { Socket } from 'socket.io-client';
import {
  ArrowLeft,
  ArrowUpDown,
  Bot,
  Check,
  Coins,
  Copy,
  Crown,
  Eye,
  Flame,
  Globe,
  HelpCircle,
  Lock,
  MessageSquare,
  MessageSquareOff,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  Sparkles,
  Trophy,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { GamePauseSaveModal, ResumeSavedGameBanner } from './GamePauseSaveModal';
import { useMobileBackHandler } from '../utils/mobileBackNavigation';
import {
  SavedGameEnvelope,
  clearSoloGameState,
  loadSoloGameState,
  saveSoloGameState,
} from '../utils/savedGamesManager';
import { recordCareerMatchResult } from '../utils/careerStatsManager';
import {
  isAvatarUnlocked,
  loadArcadeProgression,
  unlockCharacterAvatarWithCoins,
} from '../utils/arcadeProgressionManager';
import { getGameLogo } from '../utils/gameLogos';
import {
  gameStorageGet,
  gameStorageSet,
  getInviteQueryParam,
  isLocalWifiModeAvailable,
} from '../utils/portalEnvironment';
import { GameLogoBanner } from './GameLogoBanner';
import { TableEmoteOverlay } from './TableEmoteOverlay';
import { buildBotChatReply } from '../utils/botChatReplies';
import { usePlatformChatLocked, useInGameChatEnabled } from '../utils/chatPreferences';
import {
  COLOR_CLASH_AVATAR_COLORS,
  COLOR_CLASH_BOT_NAMES,
  COLOR_CLASH_CHARACTER_AVATARS,
  COLOR_CLASH_COLORS,
  ColorClashBotDifficulty,
  ColorClashCard,
  ColorClashCharacterAvatar,
  ColorClashClientRoomState,
  ColorClashColor,
  ColorClashEngineState,
  ColorClashPlayer,
  ColorClashRoomSummary,
  applyCallColorClash,
  applyCatchColorClashFailure,
  applyInitialWildColor,
  applyColorClashDrawCard,
  applyColorClashKeepDrawnCard,
  applyColorClashPlayCard,
  canPlayColorClashCard,
  computeSmartBotTurn,
  getCatchablePlayers,
  getColorClashAvatarById,
  initializeColorClashMatch,
} from '../utils/colorClashLogic';
import { VisualStyleTheme } from './StayAliveGame';
import { BeginnersGuidePreviewModal } from './BeginnersGuidePreviewModal';
import { InGameChatBox } from './InGameChatBox';
import { LocalWifiLobbyPanel, LocalWifiWaitingBanner } from './LocalWifiLobbyPanel';
import {
  MultiplayerTurnTimerBadge,
  TurnTimerOption,
  TurnTimerSelector,
} from './TurnTimerControl';
import { BotCountStepper } from './BotCountStepper';
import { soundFx } from '../utils/audio';
import { getPublicAppUrl } from '../utils/shareUtils';
import {
  CARD_FLIGHT_DURATION_MS,
  CardFlightItem,
  FlyingCardOverlay,
  findVisibleElementCenter,
  measureCardFlightCoords,
} from './FlyingCardOverlay';

interface ColorClashGameProps {
  playerId: string;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  socket: Socket | null;
  isSocketConnected: boolean;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  visualTheme: VisualStyleTheme;
  onChangeVisualTheme: (theme: VisualStyleTheme) => void;
  onOpenShareModal?: () => void;
  onBackToHub: () => void;
}

const COLOR_STYLES: Record<
  ColorClashColor,
  {
    bg2d: string;
    grad3d: string;
    border: string;
    text: string;
    ring: string;
    glow: string;
    hex: string;
    name: string;
  }
> = {
  red: {
    bg2d: 'bg-[#e31b23]',
    grad3d: 'from-[#ff3b30] via-[#e31b23] to-[#9b0008]',
    border: 'border-red-500',
    text: 'text-[#e31b23]',
    ring: 'ring-red-500',
    glow: 'shadow-[0_0_36px_rgba(227,27,35,0.75)]',
    hex: '#e31b23',
    name: 'RED',
  },
  yellow: {
    bg2d: 'bg-[#ffde00]',
    grad3d: 'from-[#fff04d] via-[#ffd500] to-[#d49600]',
    border: 'border-yellow-400',
    text: 'text-[#b88600]',
    ring: 'ring-yellow-400',
    glow: 'shadow-[0_0_36px_rgba(255,222,0,0.75)]',
    hex: '#ffde00',
    name: 'YELLOW',
  },
  green: {
    bg2d: 'bg-[#28a745]',
    grad3d: 'from-[#4cd964] via-[#28a745] to-[#0e6b24]',
    border: 'border-emerald-500',
    text: 'text-[#28a745]',
    ring: 'ring-emerald-500',
    glow: 'shadow-[0_0_36px_rgba(40,167,69,0.75)]',
    hex: '#28a745',
    name: 'GREEN',
  },
  blue: {
    bg2d: 'bg-[#0066cc]',
    grad3d: 'from-[#2da8ff] via-[#0066cc] to-[#003377]',
    border: 'border-blue-500',
    text: 'text-[#0066cc]',
    ring: 'ring-blue-500',
    glow: 'shadow-[0_0_36px_rgba(0,102,204,0.75)]',
    hex: '#0066cc',
    name: 'BLUE',
  },
};

/**
 * Mini 4-color tilted oval used on Wild corners and deck backs (matching reference images)
 */
const MiniFourColorOval: React.FC<{ className?: string }> = ({
  className = 'w-4 h-6',
}) => (
  <div
    className={`${className} rounded-[50%] overflow-hidden grid grid-cols-2 grid-rows-2 border-[1.5px] border-white shadow-xs rotate-24 shrink-0`}
  >
    <div className="bg-[#e31b23]" />
    <div className="bg-[#0066cc]" />
    <div className="bg-[#ffde00]" />
    <div className="bg-[#28a745]" />
  </div>
);

/**
 * Authentic Color Clash Reverse Double-Arrow SVG (matching the attached 2D/3D reference images)
 */
const ColorClashReverseSvg: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 64 64" className={className}>
    <g
      fill="#ffffff"
      stroke="#000000"
      strokeWidth="4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {/* Top-right pointing arrow */}
      <path d="M 14 30 L 34 10 L 34 19 L 44 19 C 50 19 54 23 54 29 L 54 31 L 45 31 L 45 28 C 45 26 44 25 42 25 L 34 25 L 34 34 Z" />
      {/* Bottom-left pointing arrow */}
      <path d="M 50 34 L 30 54 L 30 45 L 20 45 C 14 45 10 41 10 35 L 10 33 L 19 33 L 19 36 C 19 38 20 39 22 39 L 30 39 L 30 30 Z" />
    </g>
  </svg>
);

/**
 * Authentic Color Clash Skip Prohibition Circle-Slash SVG (matching the attached reference images)
 */
const ColorClashSkipSvg: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 64 64" className={className}>
    <circle
      cx="32"
      cy="32"
      r="22"
      fill="none"
      stroke="#000000"
      strokeWidth="11"
    />
    <line
      x1="17"
      y1="17"
      x2="47"
      y2="47"
      stroke="#000000"
      strokeWidth="11"
      strokeLinecap="round"
    />
    <circle
      cx="32"
      cy="32"
      r="22"
      fill="none"
      stroke="#ffffff"
      strokeWidth="6.5"
    />
    <line
      x1="17"
      y1="17"
      x2="47"
      y2="47"
      stroke="#ffffff"
      strokeWidth="6.5"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Authentic Color Clash Draw Two (+2) Overlapping White Cards Icon (matching both reference images)
 */
const ColorClashDrawTwoGraphic: React.FC<{ isCenter?: boolean }> = ({ isCenter = true }) => {
  if (!isCenter) {
    return (
      <span
        className="font-black tracking-tighter text-white"
        style={{
          WebkitTextStroke: '1.5px #000',
          paintOrder: 'stroke fill',
        }}
      >
        +2
      </span>
    );
  }
  return (
    <div className="relative w-12 h-14 sm:w-14 sm:h-16 flex items-center justify-center">
      {/* Back overlapping white card */}
      <div className="absolute w-7 h-10 sm:w-8 sm:h-11 rounded-md bg-white border-[2.5px] border-black shadow-md translate-x-2 -translate-y-2 rotate-12" />
      {/* Front overlapping white card */}
      <div className="absolute w-7 h-10 sm:w-8 sm:h-11 rounded-md bg-white border-[2.5px] border-black shadow-md -translate-x-1.5 translate-y-1.5 -rotate-6" />
    </div>
  );
};

/**
 * Renders an authentic Color Clash Card in either:
 * - **2D Classic Mode (`visualTheme === 'classic'`)**: Flat 2D high-contrast card with crisp borders, huge black-outlined white numbers, underline on 6/9, and senior-friendly readability.
 * - **3D Comic Mode (`visualTheme === 'comic'`)**: Extruded 3D perspective card with multi-layer depth, glossy foil sweep, and 3D hover/idle animations.
 */
export const ColorClashCardView: React.FC<{
  card: ColorClashCard;
  size?: 'sm' | 'table' | 'md' | 'lg';
  playable?: boolean;
  disabled?: boolean;
  highlight?: boolean;
  animateSlam?: boolean;
  showHelperLabel?: boolean;
  visualTheme: VisualStyleTheme;
  onClick?: () => void;
}> = ({
  card,
  size = 'md',
  playable = true,
  disabled = false,
  highlight = false,
  animateSlam = false,
  showHelperLabel = false,
  visualTheme,
  onClick,
}) => {
  const isClassic = visualTheme === 'classic';
  const isWild = card.color === 'wild';
  const colorStyle = !isWild ? COLOR_STYLES[card.color as ColorClashColor] : null;
  const needsUnderline = card.value === '6' || card.value === '9';

  // Responsive card dimensions so mobile, tablet, and desktop screens show table + opponents + hand simultaneously
  const sizeClasses =
    size === 'sm'
      ? 'w-13 h-19 sm:w-16 sm:h-24 rounded-xl'
      : size === 'table'
      ? isClassic
        ? 'w-[54px] h-[80px] sm:w-24 sm:h-36 md:w-26 md:h-39 rounded-lg sm:rounded-2xl'
        : 'w-[52px] h-[78px] sm:w-22 sm:h-34 md:w-25 md:h-38 rounded-lg sm:rounded-2xl'
      : size === 'lg'
      ? 'w-20 h-30 sm:w-28 sm:h-42 md:w-32 md:h-48 rounded-xl sm:rounded-2xl'
      : isClassic
      ? 'w-18 h-27 sm:w-24 sm:h-36 md:w-26 md:h-39 rounded-xl sm:rounded-2xl'
      : 'w-17 h-26 sm:w-22 sm:h-34 md:w-25 md:h-38 rounded-xl sm:rounded-2xl';

  const cornerTextSize =
    size === 'sm'
      ? 'text-[11px] sm:text-xs'
      : size === 'table'
      ? 'text-[10px] sm:text-base md:text-lg'
      : size === 'lg'
      ? 'text-sm sm:text-lg md:text-xl'
      : 'text-xs sm:text-base md:text-lg';

  const centerNumberSize =
    size === 'sm'
      ? 'text-xl sm:text-2xl'
      : size === 'table'
      ? 'text-xl sm:text-4xl md:text-5xl'
      : size === 'lg'
      ? 'text-3xl sm:text-5xl md:text-6xl'
      : 'text-2xl sm:text-4xl md:text-5xl';

  const renderCornerIndex = () => {
    if (card.value === 'wild') {
      return (
        <MiniFourColorOval
          className={
            size === 'sm'
              ? 'w-2.5 h-3.5'
              : size === 'table'
              ? 'w-2.5 h-3.5 sm:w-4 sm:h-5.5'
              : 'w-3.5 h-5 sm:w-4 sm:h-5.5'
          }
        />
      );
    }
    if (card.value === 'wild4') {
      return (
        <span
          className={`font-black leading-none text-white ${cornerTextSize}`}
          style={{ WebkitTextStroke: '1.5px #000', paintOrder: 'stroke fill' }}
        >
          +4
        </span>
      );
    }
    if (card.value === 'skip') {
      return (
        <ColorClashSkipSvg
          className={
            size === 'sm'
              ? 'w-3.5 h-3.5'
              : size === 'table'
              ? 'w-3 h-3 sm:w-5 sm:h-5'
              : 'w-4 h-4 sm:w-5 sm:h-5'
          }
        />
      );
    }
    if (card.value === 'reverse') {
      return (
        <ColorClashReverseSvg
          className={
            size === 'sm'
              ? 'w-3.5 h-3.5'
              : size === 'table'
              ? 'w-3 h-3 sm:w-5 sm:h-5'
              : 'w-4 h-4 sm:w-5 sm:h-5'
          }
        />
      );
    }
    if (card.value === 'draw2') {
      return (
        <span
          className={`font-black leading-none text-white ${cornerTextSize}`}
          style={{ WebkitTextStroke: '1.5px #000', paintOrder: 'stroke fill' }}
        >
          +2
        </span>
      );
    }
    return (
      <span
        className={`font-black leading-none text-white ${cornerTextSize} ${
          needsUnderline ? 'underline decoration-2 underline-offset-2' : ''
        }`}
        style={{ WebkitTextStroke: '1.5px #000', paintOrder: 'stroke fill' }}
      >
        {card.value}
      </span>
    );
  };

  const renderCenterGraphic = () => {
    switch (card.value) {
      case 'skip':
        return (
          <ColorClashSkipSvg
            className={
              size === 'sm'
                ? 'w-7 h-7'
                : size === 'table'
                ? 'w-6 h-6 sm:w-11 sm:h-11 md:w-13 md:h-13'
                : size === 'lg'
                ? 'w-10 h-10 sm:w-14 sm:h-14 md:w-16 md:h-16'
                : 'w-8 h-8 sm:w-11 sm:h-11 md:w-13 md:h-13'
            }
          />
        );
      case 'reverse':
        return (
          <ColorClashReverseSvg
            className={
              size === 'sm'
                ? 'w-7 h-7'
                : size === 'table'
                ? 'w-6 h-6 sm:w-11 sm:h-11 md:w-13 md:h-13'
                : size === 'lg'
                ? 'w-10 h-10 sm:w-14 sm:h-14 md:w-16 md:h-16'
                : 'w-8 h-8 sm:w-11 sm:h-11 md:w-13 md:h-13'
            }
          />
        );
      case 'draw2':
        return (
          <div className={size === 'table' ? 'scale-75 sm:scale-100' : ''}>
            <ColorClashDrawTwoGraphic isCenter={true} />
          </div>
        );
      case 'wild':
        return <div className="relative w-full h-full flex items-center justify-center" />;
      case 'wild4':
        return (
          <div
            className={`relative w-10 h-10 sm:w-14 sm:h-14 flex items-center justify-center ${
              size === 'table' ? 'scale-75 sm:scale-100' : 'scale-90 sm:scale-100'
            }`}
          >
            <div className="absolute -left-1 top-2 w-4 h-6 sm:w-5 sm:h-7 rounded bg-[#e31b23] border-2 border-black -rotate-15 shadow-md" />
            <div className="absolute left-1.5 -top-1 w-4 h-6 sm:w-5 sm:h-7 rounded bg-[#0066cc] border-2 border-black -rotate-4 shadow-md" />
            <div className="absolute right-1.5 top-0.5 w-4 h-6 sm:w-5 sm:h-7 rounded bg-[#28a745] border-2 border-black rotate-6 shadow-md" />
            <div className="absolute -right-1 bottom-1 w-4 h-6 sm:w-5 sm:h-7 rounded bg-[#ffde00] border-2 border-black rotate-15 shadow-md flex items-center justify-center">
              <span className="text-[9px] sm:text-[10px] font-black text-black">+4</span>
            </div>
          </div>
        );
      default:
        return (
          <div className="flex flex-col items-center justify-center leading-none">
            <span
              className={`font-black text-white select-none leading-none ${centerNumberSize}`}
              style={{
                WebkitTextStroke: size === 'sm' ? '2px #000' : '2.8px #000',
                paintOrder: 'stroke fill',
                textShadow: isClassic
                  ? '2px 2px 0 #000'
                  : '0 2px 0 #000, 2px 4px 0 #000, 0 6px 10px rgba(0,0,0,0.65)',
              }}
            >
              {card.value}
            </span>
            {needsUnderline && (
              <div className="w-5 sm:w-7 h-1 sm:h-1.5 bg-white border-[1.5px] border-black rounded-full mt-0.5 shadow-xs" />
            )}
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col items-center">
      {/* In Classic 2D mode, show a crystal-clear PLAYABLE badge above matching cards */}
      {isClassic && showHelperLabel && playable && !disabled && (
        <span className="mb-0.5 px-1.5 py-0.2 rounded bg-emerald-500 text-slate-950 font-extrabold text-[9px] sm:text-[11px] uppercase tracking-wider shadow-xs">
          ✓ Play
        </span>
      )}
      {isClassic && showHelperLabel && (!playable || disabled) && (
        <span className="mb-0.5 px-1.5 py-0.2 rounded bg-transparent text-transparent text-[9px] sm:text-[11px] select-none">
          •
        </span>
      )}

      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`group relative ${sizeClasses} p-1 sm:p-1.5 select-none transition-all duration-200 flex flex-col justify-between overflow-hidden ${
          isClassic
            ? 'bg-white border-[2.5px] border-black shadow-md'
            : 'cc-card-3d-extrude'
        } ${
          !isClassic && playable && !disabled && showHelperLabel
            ? 'animate-cc-3d-hand'
            : ''
        } ${animateSlam && !isClassic ? 'animate-cc-3d-slam' : ''} ${
          playable && !disabled
            ? isClassic
              ? 'cursor-pointer hover:-translate-y-2 ring-2 sm:ring-3 ring-emerald-500'
              : 'cursor-pointer'
            : disabled
            ? isClassic
              ? 'opacity-55 cursor-not-allowed'
              : 'opacity-50 grayscale-[20%] cursor-not-allowed'
            : 'cursor-default'
        } ${highlight ? 'ring-3 sm:ring-4 ring-amber-400 -translate-y-1.5' : ''}`}
      >
        {/* Inner Colored Card Face (Clean White Frame in 3D Comic Mode matching "3D ANIMATION" image) */}
        <div
          className={`relative w-full h-full rounded-lg sm:rounded-xl overflow-hidden flex flex-col justify-between p-1 sm:p-1.5 ${
            isClassic
              ? 'border-[1.5px] sm:border-[2px] border-black'
              : 'shadow-[inset_0_1px_2px_rgba(255,255,255,0.45),0_1px_3px_rgba(0,0,0,0.3)]'
          } ${
            isWild
              ? isClassic
                ? 'bg-[#141414]'
                : 'bg-gradient-to-br from-[#262626] via-[#141414] to-[#050505]'
              : isClassic
              ? colorStyle!.bg2d
              : `bg-gradient-to-br ${colorStyle!.grad3d}`
          }`}
        >
          {/* 3D Comic Studio Light Reflection & Specular Foil Sweep (matching the glossy cards in 3D Animation image) */}
          {!isClassic && (
            <>
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_72%_22%,rgba(255,255,255,0.62)_0%,rgba(255,255,255,0.18)_28%,transparent_56%)]" />
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_80%,rgba(0,0,0,0.22),transparent_55%)]" />
              <div className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-foil-3d-sweep" />
            </>
          )}

          {/* Top-Left Corner Index */}
          <div className="relative z-10 flex items-start justify-start leading-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]">
            {renderCornerIndex()}
          </div>

          {/* Authentic Tilted Color Clash Oval in Center:
              - 2D Classic Mode: Black oval ring matching the classic edition deck
              - 3D Comic Mode: Crisp WHITE oval ring matching the "3D ANIMATION" reference artwork! */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {isWild ? (
              /* 4-Color Quadrant Oval for Wild & Wild +4 */
              <div
                className={`relative w-[85%] h-[74%] rounded-[50%] -rotate-26 overflow-hidden grid grid-cols-2 grid-rows-2 ${
                  isClassic
                    ? 'border-[2px] sm:border-[3px] border-white shadow-inner'
                    : 'border-[2.5px] sm:border-[3.5px] border-white shadow-[0_3px_12px_rgba(0,0,0,0.55),inset_0_2px_10px_rgba(255,255,255,0.35)]'
                }`}
              >
                <div className="bg-[#e31b23]" />
                <div className="bg-[#0066cc]" />
                <div className="bg-[#ffde00]" />
                <div className="bg-[#28a745]" />
                {!isClassic && (
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_65%_25%,rgba(255,255,255,0.45),transparent_55%)]" />
                )}
                <div className="absolute inset-0 rotate-26 flex items-center justify-center">
                  {renderCenterGraphic()}
                </div>
              </div>
            ) : (
              /* Tilted Oval Ring on Colored Cards */
              <div
                className={`w-[86%] h-[74%] rounded-[50%] -rotate-26 flex items-center justify-center ${
                  isClassic
                    ? `border-[2px] sm:border-[3px] border-black ${colorStyle!.bg2d}`
                    : `border-[2.5px] sm:border-[3.5px] border-white/95 bg-gradient-to-br ${colorStyle!.grad3d} shadow-[0_3px_10px_rgba(0,0,0,0.32),inset_0_3px_12px_rgba(255,255,255,0.38)]`
                }`}
              >
                <div className="rotate-26 flex items-center justify-center">
                  {renderCenterGraphic()}
                </div>
              </div>
            )}
          </div>

          {/* Bottom-Right Corner Index (Inverted) */}
          <div className="relative z-10 flex items-end justify-end rotate-180 leading-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]">
            {renderCornerIndex()}
          </div>
        </div>
      </button>

      {/* Senior/Adult-Friendly Readable Card Name Underneath in Classic 2D Mode */}
      {isClassic && showHelperLabel && (
        <span className="mt-0.5 text-[10px] sm:text-xs font-extrabold text-slate-800 bg-white/90 px-1.5 py-0.2 rounded border border-slate-300 shadow-2xs truncate max-w-[76px] sm:max-w-[100px]">
          {card.label}
        </span>
      )}
    </div>
  );
};

/**
 * Renders the Color Clash Card Back & Deck Top Card matching the exact attached reference image:
 * - Crisp white outer frame with black outline
 * - Sleek black interior with subtle diagonal sheen
 * - Tilted crimson-red oval across the center
 * - Bold golden-yellow 3D "COLOR_CLASH" lettering with black 3D shadow and white highlight outline
 * - Vertical multi-layered white card stack edges below the top card when `isDeckStack` is true
 */
export const ColorClashCardBack: React.FC<{
  size?: 'xs' | 'sm' | 'table' | 'md' | 'lg';
  visualTheme: VisualStyleTheme;
  onClick?: () => void;
  interactive?: boolean;
  isDeckStack?: boolean;
  badgeText?: string;
}> = ({
  size = 'md',
  visualTheme,
  onClick,
  interactive = false,
  isDeckStack = false,
  badgeText,
}) => {
  const isClassic = visualTheme === 'classic';
  const sizeClasses =
    size === 'xs'
      ? 'w-5 h-7 sm:w-6 sm:h-9 rounded-[5px] p-[1.5px]'
      : size === 'sm'
      ? 'w-11 h-16 sm:w-12 sm:h-18 rounded-lg p-1'
      : size === 'table'
      ? 'w-[52px] h-[78px] sm:w-22 sm:h-32 rounded-lg sm:rounded-2xl p-[3px] sm:p-1.5'
      : size === 'lg'
      ? 'w-20 h-30 sm:w-28 sm:h-42 md:w-32 md:h-48 rounded-xl sm:rounded-2xl p-1 sm:p-1.5'
      : 'w-17 h-25 sm:w-22 sm:h-32 rounded-xl sm:rounded-2xl p-1 sm:p-1.5';

  return (
    <div
      className={`relative inline-flex items-center justify-center ${
        isDeckStack ? (size === 'table' ? 'mb-1.5 sm:mb-3.5' : 'mb-2.5 sm:mb-3.5') : ''
      }`}
    >
      {/* Multi-layered Vertical 3D Deck Stack Edges Directly Underneath Top Card (matches reference image) */}
      {isDeckStack && (
        <>
          <div
            className={`pointer-events-none absolute inset-0 ${sizeClasses} bg-[#cbd5e1] border-2 border-black ${
              size === 'table' ? 'translate-y-1.5 sm:translate-y-3.5' : 'translate-y-2.5 sm:translate-y-3.5'
            } rounded-lg sm:rounded-2xl shadow-[0_10px_20px_rgba(0,0,0,0.65)]`}
          />
          <div
            className={`pointer-events-none absolute inset-0 ${sizeClasses} bg-[#e2e8f0] border-2 border-black ${
              size === 'table' ? 'translate-y-1 sm:translate-y-2.5' : 'translate-y-2 sm:translate-y-2.5'
            } rounded-lg sm:rounded-2xl`}
          />
          <div
            className={`pointer-events-none absolute inset-0 ${sizeClasses} bg-[#f1f5f9] border-2 border-black ${
              size === 'table' ? 'translate-y-0.5 sm:translate-y-1.5' : 'translate-y-1 sm:translate-y-1.5'
            } rounded-lg sm:rounded-2xl`}
          />
          <div
            className={`pointer-events-none absolute inset-0 ${sizeClasses} bg-white border-2 border-black translate-y-0.5 sm:translate-y-1 rounded-lg sm:rounded-2xl`}
          />
        </>
      )}

      <div
        onClick={onClick}
        className={`relative z-10 ${sizeClasses} bg-white border-2 border-black select-none flex items-center justify-center transition-all ${
          !isClassic
            ? 'shadow-[0_4px_10px_rgba(0,0,0,0.5),inset_0_1px_2px_rgba(255,255,255,0.9)]'
            : 'shadow-md'
        } ${
          interactive
            ? 'cursor-pointer hover:-translate-y-1 hover:scale-105 active:scale-95 ring-3 sm:ring-4 ring-amber-400'
            : ''
        }`}
      >
        {/* Inner Black Card Face with Subtle Diagonal Brush Texture */}
        <div
          className="relative w-full h-full rounded-[3px] sm:rounded-lg bg-[#0d0d0d] overflow-hidden flex items-center justify-center border border-black"
          style={{
            backgroundImage:
              'repeating-linear-gradient(135deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 2px, transparent 2px, transparent 7px), radial-gradient(circle at 30% 25%, #262626 0%, #0a0a0a 75%)',
          }}
        >
          {/* Tilted Crimson Red Oval Across Center */}
          <div className="relative w-[92%] h-[68%] rounded-[50%] -rotate-32 bg-gradient-to-b from-[#ef231c] via-[#d9141d] to-[#b00b13] border border-red-400/30 shadow-[inset_0_2px_6px_rgba(255,255,255,0.25),0_2px_6px_rgba(0,0,0,0.7)] flex items-center justify-center">
            {/* Golden-Yellow 3D Outlined "CLASH" Logo Tilted Along the Red Oval */}
            <span
              className={`font-black italic tracking-tighter select-none leading-none bg-gradient-to-b from-[#fff36d] via-[#ffd500] to-[#f59e0b] bg-clip-text text-transparent ${
                size === 'xs'
                  ? 'text-[5.5px] sm:text-[6.5px]'
                  : size === 'sm'
                  ? 'text-[9px] sm:text-[10px]'
                  : size === 'table'
                  ? 'text-[9.5px] sm:text-base'
                  : size === 'lg'
                  ? 'text-lg sm:text-2xl md:text-3xl'
                  : 'text-xs sm:text-base'
              }`}
              style={{
                WebkitTextStroke: size === 'xs' ? '0.5px #000' : '1.2px #000',
                filter:
                  size === 'xs'
                    ? 'drop-shadow(0.5px 1px 0px #000)'
                    : 'drop-shadow(0px 0px 1px #fff) drop-shadow(-1.5px 2px 0px #000) drop-shadow(0px 2.5px 2px rgba(0,0,0,0.75))',
              }}
            >
              CLASH
            </span>
          </div>

          {badgeText && (
            <div className="absolute bottom-0.5 inset-x-0.5 z-30 bg-amber-400 text-slate-950 font-black text-[8px] sm:text-[10px] text-center rounded py-0.2 border border-black shadow leading-none">
              {badgeText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ColorClashGame: React.FC<ColorClashGameProps> = ({
  playerId,
  playerName,
  onPlayerNameChange,
  socket,
  isSocketConnected,
  sfxEnabled,
  onToggleSfx,
  visualTheme,
  onChangeVisualTheme,
  onOpenShareModal,
  onBackToHub,
}) => {
  const isClassic = visualTheme === 'classic';
  const localWifiAvailable = isLocalWifiModeAvailable();

  // Mode: 'SOLO' (Offline vs 1-9 Bots), 'WIFI' (Local Same-WiFi Multiplayer), or 'ONLINE' (Multiplayer Room)
  const [playMode, setPlayMode] = useState<'SOLO' | 'WIFI' | 'ONLINE'>(() => {
    try {
      if (getInviteQueryParam('cc_room')) return 'ONLINE';
    } catch {
      // ignore
    }
    return 'SOLO';
  });

  // Solo configuration (1 to 9 AI bots => 2 to 10 total players)
  const [soloBotCount, setSoloBotCount] = useState<number>(3);
  const [botDifficulty, setBotDifficulty] = useState<ColorClashBotDifficulty>(() => {
    const saved = gameStorageGet('cc_bot_difficulty');
    if (saved === 'easy' || saved === 'medium' || saved === 'hard') return saved;
    return 'easy';
  });
  const [chatEnabled, setChatEnabled] = useInGameChatEnabled();
  const isPlatformChatLocked = usePlatformChatLocked();
  const [sortByColor, setSortByColor] = useState<boolean>(true);
  const [arcadeProg, setArcadeProg] = useState(() => loadArcadeProgression());
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(() => {
    const saved = gameStorageGet('cc_selected_avatar_id') || 'alex';
    if (isAvatarUnlocked(saved)) return saved;
    return 'alex';
  });
  const [avatarGenderFilter, setAvatarGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [lobbyTurnTimer, setLobbyTurnTimer] = useState<TurnTimerOption>(30);

  useEffect(() => {
    const refreshProg = () => {
      const latest = loadArcadeProgression();
      setArcadeProg(latest);
      const savedAvatar = gameStorageGet('cc_selected_avatar_id');
      if (savedAvatar && isAvatarUnlocked(savedAvatar, latest)) {
        setSelectedAvatarId(savedAvatar);
      } else {
        setSelectedAvatarId(curr => (isAvatarUnlocked(curr, latest) ? curr : 'alex'));
      }
      const savedDiff = gameStorageGet('cc_bot_difficulty');
      if (savedDiff === 'easy' || savedDiff === 'medium' || savedDiff === 'hard') {
        setBotDifficulty(savedDiff);
      }
    };
    window.addEventListener('arcade-progression-updated', refreshProg);
    window.addEventListener('arcade-data-ready', refreshProg);
    return () => {
      window.removeEventListener('arcade-progression-updated', refreshProg);
      window.removeEventListener('arcade-data-ready', refreshProg);
    };
  }, []);

  const showAvatarNotice = (msg: string) => {
    setAvatarNotice(msg);
    window.setTimeout(() => {
      setAvatarNotice(curr => (curr === msg ? null : curr));
    }, 3400);
  };

  const handleSelectAvatar = (avatar: ColorClashCharacterAvatar) => {
    const unlocked = isAvatarUnlocked(avatar.id, arcadeProg);
    if (!unlocked) {
      const res = unlockCharacterAvatarWithCoins(avatar.id, avatar.priceCoins);
      setArcadeProg(res.updated);
      if (res.status === 'purchased') {
        soundFx.playVictory();
        setSelectedAvatarId(avatar.id);
        gameStorageSet('cc_selected_avatar_id', avatar.id);
        showAvatarNotice(
          `🎉 Purchased & Unlocked ${avatar.name} for ${avatar.priceCoins.toLocaleString()} Coins!`
        );
      } else {
        soundFx.playButton();
        showAvatarNotice(
          `🔒 ${avatar.name} is frozen! Play matches to earn ${avatar.priceCoins.toLocaleString()} Coins (You have ${res.updated.coins.toLocaleString()} Coins).`
        );
      }
      return;
    }

    soundFx.playButton();
    setSelectedAvatarId(avatar.id);
    gameStorageSet('cc_selected_avatar_id', avatar.id);
  };

  const handleChangeBotDifficulty = (nextDiff: ColorClashBotDifficulty) => {
    soundFx.playButton();
    setBotDifficulty(nextDiff);
    gameStorageSet('cc_bot_difficulty', nextDiff);
    setLocalState(prev => ({ ...prev, botDifficulty: nextDiff }));
    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:set_bot_difficulty', {
        roomId: onlineRoom.roomId,
        playerId,
        botDifficulty: nextDiff,
      });
    }
  };

  const [localState, setLocalState] = useState<ColorClashEngineState>(() => ({
    roomId: 'SOLO',
    roomName: 'Solo Clash',
    hostId: playerId,
    isPublic: false,
    maxPlayers: 4,
    botCount: 3,
    botDifficulty: 'easy',
    gameState: 'LOBBY',
    deck: [],
    discardPile: [],
    players: [],
    currentTurn: 0,
    direction: 1,
    currentColor: 'red',
    pendingDrawnCard: null,
    awaitingInitialColorFrom: null,
    lastActionText: 'Configure 1 to 9 Smart AI Bots and start the Color Clash match!',
    lastEventBanner: null,
    winner: null,
    roundPointsWon: 0,
    chat: [],
  }));

  // Online Multiplayer State
  const [onlineRoom, setOnlineRoom] = useState<ColorClashClientRoomState | null>(null);
  const botChatReplyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (botChatReplyTimerRef.current) {
        window.clearTimeout(botChatReplyTimerRef.current);
      }
    };
  }, []);
  const [publicRooms, setPublicRooms] = useState<ColorClashRoomSummary[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [createRoomName, setCreateRoomName] = useState('');
  const [createIsPublic, setCreateIsPublic] = useState(true);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);

  // Modals & UI Overlays
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isBeginnersGuideOpen, setIsBeginnersGuideOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [savedColorClashGame, setSavedColorClashGame] = useState<SavedGameEnvelope<ColorClashEngineState> | null>(() =>
    loadSoloGameState<ColorClashEngineState>('COLOR_CLASH')
  );
  const [pendingWildCard, setPendingWildCard] = useState<ColorClashCard | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const botTurnTimeoutRef = useRef<number | null>(null);
  const lastBannerIdRef = useRef<string | null>(null);

  // Tick every 250ms while playing so 2-second Color Clash grace timers and Catch! buttons update live
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowTick(Date.now());
    }, 250);
    return () => clearInterval(interval);
  }, []);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    setTimeout(() => {
      setActionToast(curr => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Wire up Socket.IO listeners for Online Multiplayer
  useEffect(() => {
    if (!socket) return;

    socket.emit('cc:list_rooms');

    try {
      const colorClashRoomParam = getInviteQueryParam('cc_room');
      if (colorClashRoomParam) {
        const cleanCode = colorClashRoomParam.trim().toUpperCase();
        setPlayMode('ONLINE');
        socket.emit('cc:join_room', {
          roomId: cleanCode,
          playerId,
          playerName: playerName || 'Ace Hero',
          avatarId: selectedAvatarId,
        });
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch {
      // ignore
    }

    const handleRoomsList = (list: ColorClashRoomSummary[]) => {
      setPublicRooms(list);
    };

    const handleRoomState = (state: ColorClashClientRoomState) => {
      setOnlineRoom(state);
      setOnlineError(null);
      if (
        state.lastEventBanner &&
        state.lastEventBanner.id !== lastBannerIdRef.current
      ) {
        lastBannerIdRef.current = state.lastEventBanner.id;
        if (state.lastEventBanner.type === 'win') {
          soundFx.playVictory();
        } else if (
          state.lastEventBanner.type === 'wild4' ||
          state.lastEventBanner.type === 'catch'
        ) {
          soundFx.playJackAttack();
        } else if (state.lastEventBanner.type === 'clash') {
          soundFx.playVictoryFanfare();
        } else {
          soundFx.playCardWhoosh();
        }
      }
    };

    const handleError = (payload: { message: string }) => {
      setOnlineError(payload.message);
      showToast(payload.message);
    };

    socket.on('cc:rooms_list', handleRoomsList);
    socket.on('cc:state', handleRoomState);
    socket.on('cc:error', handleError);

    return () => {
      socket.off('cc:rooms_list', handleRoomsList);
      socket.off('cc:state', handleRoomState);
      socket.off('cc:error', handleError);
    };
  }, [socket, playerId, playerName, showToast]);

  // Start Solo Game against 1 to 9 Smart AI Bots
  const handleStartSoloGame = (botCountOverride?: number) => {
    soundFx.playButton();
    const count = Math.min(9, Math.max(1, botCountOverride ?? soloBotCount));
    const humanAvatar = getColorClashAvatarById(selectedAvatarId);
    const playersList: ColorClashPlayer[] = [
      {
        id: playerId,
        name: playerName || 'Ace Hero',
        hand: [],
        isBot: false,
        score: localState.players.find(p => p.id === playerId)?.score || 0,
        avatarColor: humanAvatar.ringColor,
        avatarId: humanAvatar.id,
        calledColorClash: false,
        colorClashGraceUntil: 0,
      },
    ];

    // Pick distinct character avatars for all AI bots (excluding the human player's chosen character)
    const botAvatars = COLOR_CLASH_CHARACTER_AVATARS.filter(a => a.id !== humanAvatar.id);

    for (let i = 0; i < count; i++) {
      const botId = `cc_bot_${i + 1}`;
      const existingScore = localState.players.find(p => p.id === botId)?.score || 0;
      const botAvatar = botAvatars[i % botAvatars.length] || COLOR_CLASH_CHARACTER_AVATARS[i % COLOR_CLASH_CHARACTER_AVATARS.length];
      playersList.push({
        id: botId,
        name: botAvatar.name || COLOR_CLASH_BOT_NAMES[i] || `AI Bot ${i + 1}`,
        hand: [],
        isBot: true,
        score: existingScore,
        avatarColor: botAvatar.ringColor || COLOR_CLASH_AVATAR_COLORS[(i + 1) % COLOR_CLASH_AVATAR_COLORS.length],
        avatarId: botAvatar.id,
        calledColorClash: false,
        colorClashGraceUntil: 0,
      });
    }

    const initialized = initializeColorClashMatch({
      ...localState,
      maxPlayers: count + 1,
      botCount: count,
      botDifficulty,
      players: playersList,
    });

    setPendingWildCard(null);
    setIsPaused(false);
    clearSoloGameState('COLOR_CLASH');
    setSavedColorClashGame(null);
    setLocalState(initialized);
  };

  // Auto-save Solo Color Clash game state on every move so players can resume anytime on Web or Android APK
  useEffect(() => {
    if (playMode !== 'SOLO') return;
    if (localState.gameState === 'PLAYING' && localState.players.length > 0) {
      const me = localState.players.find(p => p.id === playerId) || localState.players[0];
      const diffLabel = (localState.botDifficulty || 'easy').toUpperCase();
      const summary = `${localState.players.length} Players (${diffLabel} AI) • You have ${me?.hand.length ?? 0} cards`;
      saveSoloGameState('COLOR_CLASH', localState, summary);
      setSavedColorClashGame(loadSoloGameState<ColorClashEngineState>('COLOR_CLASH'));
    } else if (localState.gameState === 'GAME_OVER') {
      clearSoloGameState('COLOR_CLASH');
      setSavedColorClashGame(null);
    }
  }, [playMode, localState, playerId]);

  const handleResumeSavedColorClashGame = () => {
    const loaded = loadSoloGameState<ColorClashEngineState>('COLOR_CLASH');
    if (!loaded || !loaded.state) return;
    soundFx.playCardWhoosh();
    setPlayMode('SOLO');
    setOnlineRoom(null);
    setPendingWildCard(null);
    setIsPaused(false);
    setLocalState(loaded.state);
    showToast('Resumed your saved Color Clash match!');
  };

  const handleDiscardSavedColorClashGame = () => {
    soundFx.playButton();
    clearSoloGameState('COLOR_CLASH');
    setSavedColorClashGame(null);
    showToast('Cleared saved Color Clash match.');
  };

  const handleSaveAndExitColorClash = () => {
    if (localState.gameState === 'PLAYING' && localState.players.length > 0) {
      const me = localState.players.find(p => p.id === playerId) || localState.players[0];
      const diffLabel = (localState.botDifficulty || 'easy').toUpperCase();
      const summary = `${localState.players.length} Players (${diffLabel} AI) • You have ${me?.hand.length ?? 0} cards`;
      saveSoloGameState('COLOR_CLASH', localState, summary);
      setSavedColorClashGame(loadSoloGameState<ColorClashEngineState>('COLOR_CLASH'));
    }
    setIsPaused(false);
    setPendingWildCard(null);
    setLocalState(prev => ({ ...prev, gameState: 'LOBBY' }));
    showToast('Game saved to device! You can resume anytime.');
  };

  // Player-to-table card placing animation & transit lock state
  const [colorClashFlights, setColorClashFlights] = useState<CardFlightItem[]>([]);
  const [colorClashInTransit, setColorClashInTransit] = useState<{
    flightId: string;
    cardId: string;
    actorTurnIndex: number;
    previousTopCard?: ColorClashCard;
  } | null>(null);
  const colorClashLastDiscardKeyRef = useRef<string | null>(null);
  const colorClashLastPlayTsRef = useRef<number>(0);
  const colorClashPrevTopDiscardRef = useRef<ColorClashCard | undefined>(undefined);
  const colorClashLocalOriginRef = useRef<{
    cardId: string;
    x: number;
    y: number;
    ts: number;
  } | null>(null);
  const colorClashTransitTimerRef = useRef<number | null>(null);
  const colorClashLandSfxTimerRef = useRef<number | null>(null);
  const isColorClashCardInTransit = colorClashInTransit !== null;

  useEffect(() => {
    return () => {
      if (colorClashTransitTimerRef.current) clearTimeout(colorClashTransitTimerRef.current);
      if (colorClashLandSfxTimerRef.current) clearTimeout(colorClashLandSfxTimerRef.current);
    };
  }, []);

  // Offline AI Bot Turn Scheduler (3.2s pacing so players clearly see every bot's move!)
  useEffect(() => {
    if (playMode !== 'SOLO' || localState.gameState !== 'PLAYING') return;
    if (isPaused || isSettingsOpen || isColorClashCardInTransit) return;
    if (localState.awaitingInitialColorFrom) return;

    const activePlayer = localState.players[localState.currentTurn];
    if (!activePlayer || !activePlayer.isBot) return;

    botTurnTimeoutRef.current = window.setTimeout(() => {
      setLocalState(prev => {
        if (prev.gameState !== 'PLAYING') return prev;
        const currentActor = prev.players[prev.currentTurn];
        if (!currentActor || !currentActor.isBot) return prev;
        const next = computeSmartBotTurn({
          ...prev,
          botDifficulty: prev.botDifficulty || botDifficulty,
        });
        if (next.gameState === 'GAME_OVER') {
          if (next.winner?.id === playerId) {
            soundFx.playVictory();
          } else {
            soundFx.playDefeat();
          }
        }
        return next;
      });
    }, 3200);

    return () => {
      if (botTurnTimeoutRef.current) clearTimeout(botTurnTimeoutRef.current);
    };
  }, [
    playMode,
    isPaused,
    isSettingsOpen,
    isColorClashCardInTransit,
    localState.gameState,
    localState.currentTurn,
    localState.awaitingInitialColorFrom,
    localState.players,
    playerId,
    botDifficulty,
  ]);

  // Active Game State Resolution (Solo vs Wi-Fi / Online)
  const isOnlineActive = (playMode === 'ONLINE' || playMode === 'WIFI') && onlineRoom !== null;
  const activeState: ColorClashClientRoomState = isOnlineActive
    ? onlineRoom
    : {
        ...localState,
        deckCount: localState.deck.length,
      };

  const myPlayerIndex = activeState.players.findIndex(p => p.id === playerId);
  const myPlayer = myPlayerIndex >= 0 ? activeState.players[myPlayerIndex] : null;
  const currentTurnPlayer = activeState.players[activeState.currentTurn] || null;
  const displayedTurnIndex =
    colorClashInTransit !== null ? colorClashInTransit.actorTurnIndex : activeState.currentTurn;
  const displayedTurnPlayer = activeState.players[displayedTurnIndex] || currentTurnPlayer;
  const isMyTurn =
    activeState.gameState === 'PLAYING' &&
    !isColorClashCardInTransit &&
    currentTurnPlayer?.id === playerId &&
    !activeState.awaitingInitialColorFrom;

  // Record Color Clash Career Stats when a match finishes
  useEffect(() => {
    if (activeState.gameState !== 'GAME_OVER' || !activeState.winner) return;
    const won = activeState.winner.id === playerId;
    const mode =
      playMode === 'WIFI' ? 'WIFI_LOCAL' : playMode === 'ONLINE' ? 'ONLINE' : 'SOLO';
    const matchKey = `cc_${activeState.roomId}_${activeState.winner.id}_${activeState.roundPointsWon}_${activeState.lastEventBanner?.id || activeState.deckCount}`;
    const detail = won
      ? `Won ${activeState.players.length}-player Color Clash match (+${activeState.roundPointsWon} pts)`
      : `${activeState.winner.name} won the ${activeState.players.length}-player Color Clash match`;
    recordCareerMatchResult({
      matchKey,
      game: 'COLOR_CLASH',
      mode,
      won,
      detail,
    });
  }, [
    activeState.gameState,
    activeState.winner,
    activeState.roomId,
    activeState.roundPointsWon,
    activeState.lastEventBanner?.id,
    activeState.deckCount,
    activeState.players.length,
    playMode,
    playerId,
  ]);

  const topDiscard =
    activeState.discardPile.length > 0
      ? activeState.discardPile[activeState.discardPile.length - 1]
      : undefined;

  const previousDiscards =
    activeState.discardPile.length > 1
      ? activeState.discardPile.slice(-4, -1)
      : [];

  // Trigger smooth 360ms card flight (local + AI + remote) and lock board until landing
  useLayoutEffect(() => {
    if (activeState.gameState === 'LOBBY' || !topDiscard) {
      colorClashLastDiscardKeyRef.current = null;
      colorClashLastPlayTsRef.current = 0;
      colorClashPrevTopDiscardRef.current = undefined;
      colorClashLocalOriginRef.current = null;
      if (colorClashTransitTimerRef.current) clearTimeout(colorClashTransitTimerRef.current);
      if (colorClashLandSfxTimerRef.current) clearTimeout(colorClashLandSfxTimerRef.current);
      setColorClashInTransit(null);
      setColorClashFlights([]);
      return;
    }

    const discardKey = `${topDiscard.id}_${activeState.discardPile.length}`;
    if (colorClashLastDiscardKeyRef.current === null) {
      colorClashLastDiscardKeyRef.current = discardKey;
      colorClashPrevTopDiscardRef.current = topDiscard;
      const maxTs = activeState.players.reduce(
        (acc, p) => Math.max(acc, p.lastMove?.timestamp || 0),
        0
      );
      colorClashLastPlayTsRef.current = maxTs;
      return;
    }

    if (discardKey === colorClashLastDiscardKeyRef.current) return;
    const previousTopCard = colorClashPrevTopDiscardRef.current;
    colorClashLastDiscardKeyRef.current = discardKey;
    colorClashPrevTopDiscardRef.current = topDiscard;

    const playedCandidates = activeState.players
      .filter(
        p => p.lastMove?.action === 'played' && (p.lastMove.timestamp || 0) > colorClashLastPlayTsRef.current
      )
      .sort((a, b) => (b.lastMove?.timestamp || 0) - (a.lastMove?.timestamp || 0));

    const actor =
      playedCandidates[0] ||
      activeState.players
        .filter(p => p.lastMove?.action === 'played')
        .sort((a, b) => (b.lastMove?.timestamp || 0) - (a.lastMove?.timestamp || 0))[0];

    if (!actor) return;
    if (actor.lastMove?.timestamp) {
      colorClashLastPlayTsRef.current = Math.max(colorClashLastPlayTsRef.current, actor.lastMove.timestamp);
    }

    const isMe = actor.id === playerId;
    const actorTurnIndex = activeState.players.findIndex(p => p.id === actor.id);
    const savedOrigin =
      isMe &&
      colorClashLocalOriginRef.current &&
      colorClashLocalOriginRef.current.cardId === topDiscard.id &&
      Date.now() - colorClashLocalOriginRef.current.ts < 30000
        ? { x: colorClashLocalOriginRef.current.x, y: colorClashLocalOriginRef.current.y }
        : null;
    colorClashLocalOriginRef.current = null;

    const coords = measureCardFlightCoords(
      [`[data-card-seat="${actor.id}"]`],
      ['[data-card-target="cc-discard"]'],
      isMe ? 'bottom' : 'top',
      savedOrigin
    );

    const flightId = `cc-fly-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const cardSnapshot = topDiscard;
    const themeSnapshot = visualTheme;

    const newFlight: CardFlightItem = {
      id: flightId,
      ...coords,
      startFaceDown: !isMe,
      durationMs: CARD_FLIGHT_DURATION_MS,
      cardNode: (
        <ColorClashCardView
          card={cardSnapshot}
          size="table"
          playable={false}
          visualTheme={themeSnapshot}
        />
      ),
      cardBackNode: <ColorClashCardBack size="table" visualTheme={themeSnapshot} />,
    };

    if (colorClashTransitTimerRef.current) clearTimeout(colorClashTransitTimerRef.current);
    if (colorClashLandSfxTimerRef.current) clearTimeout(colorClashLandSfxTimerRef.current);

    setColorClashInTransit({
      flightId,
      cardId: cardSnapshot.id,
      actorTurnIndex: actorTurnIndex >= 0 ? actorTurnIndex : activeState.currentTurn,
      previousTopCard,
    });
    setColorClashFlights([newFlight]);

    soundFx.playCardFlight(!isMe);
    colorClashLandSfxTimerRef.current = window.setTimeout(() => {
      soundFx.playCardLand();
    }, CARD_FLIGHT_DURATION_MS - 25);

    colorClashTransitTimerRef.current = window.setTimeout(() => {
      setColorClashFlights(prev => prev.filter(item => item.id !== flightId));
      setColorClashInTransit(current => (current?.flightId === flightId ? null : current));
    }, CARD_FLIGHT_DURATION_MS);
  }, [
    activeState.gameState,
    activeState.discardPile.length,
    topDiscard?.id,
    activeState.currentTurn,
    activeState.players,
    playerId,
    visualTheme,
  ]);

  // Catchable players (anyone with 1 card who hasn't called Color Clash and whose 2-second grace expired)
  const catchablePlayers = getCatchablePlayers(activeState.players, nowTick);

  // Check if human player is currently in their 2-second Color Clash grace period
  const myColorClashGraceRemainingMs =
    myPlayer &&
    myPlayer.hand.length === 1 &&
    !myPlayer.calledColorClash &&
    myPlayer.colorClashGraceUntil > nowTick
      ? myPlayer.colorClashGraceUntil - nowTick
      : 0;

  const canPressColorClashButton =
    activeState.gameState === 'PLAYING' &&
    myPlayer !== null &&
    !myPlayer.calledColorClash &&
    (myPlayer.hand.length === 1 || (myPlayer.hand.length === 2 && isMyTurn));

  // Rotate opponents so human player is at the bottom and opponents are arranged clockwise around the table
  const orderedOpponents: { player: ColorClashPlayer; seatIndex: number }[] = [];
  if (activeState.players.length > 1) {
    const startIdx = myPlayerIndex >= 0 ? myPlayerIndex : 0;
    for (let offset = 1; offset < activeState.players.length; offset++) {
      const idx = (startIdx + offset) % activeState.players.length;
      orderedOpponents.push({
        player: activeState.players[idx],
        seatIndex: idx,
      });
    }
  }

  // Sort human player's hand by color & value if enabled (makes finding cards much easier for adults/seniors)
  const displayedHand = React.useMemo(() => {
    if (!myPlayer) return [];
    if (!sortByColor) return myPlayer.hand;
    const colorOrder: Record<string, number> = {
      red: 1,
      yellow: 2,
      green: 3,
      blue: 4,
      wild: 5,
    };
    return [...myPlayer.hand].sort((a, b) => {
      const ca = colorOrder[a.color] || 9;
      const cb = colorOrder[b.color] || 9;
      if (ca !== cb) return ca - cb;
      return a.value.localeCompare(b.value);
    });
  }, [myPlayer, sortByColor]);

  // Count how many playable cards the human player currently has
  const playableCardCount = React.useMemo(() => {
    if (!myPlayer) return 0;
    return myPlayer.hand.filter(c =>
      canPlayColorClashCard(c, topDiscard, activeState.currentColor, myPlayer.hand)
    ).length;
  }, [myPlayer, topDiscard, activeState.currentColor]);

  // Handle clicking a card in human player's hand
  const handleCardClick = (card: ColorClashCard) => {
    if (!isMyTurn || !myPlayer || isColorClashCardInTransit) return;

    if (
      activeState.pendingDrawnCard &&
      activeState.pendingDrawnCard.playerId === playerId &&
      activeState.pendingDrawnCard.card.id !== card.id
    ) {
      showToast('Choose "Play Immediately" or "Keep Card" for your drawn card first!');
      return;
    }

    if (!canPlayColorClashCard(card, topDiscard, activeState.currentColor, myPlayer.hand)) {
      soundFx.playButton();
      if (card.value === 'wild4') {
        showToast(
          `Wild Draw Four (+4) is only allowed when you have NO ${activeState.currentColor.toUpperCase()} cards in your hand!`
        );
      } else {
        showToast(
          `Choose a ${activeState.currentColor.toUpperCase()} card, a "${topDiscard?.value.toUpperCase()}" card, or a Wild card!`
        );
      }
      return;
    }

    // Capture exact DOM center of the clicked card in the player's hand before state removes it
    const handOrigin = findVisibleElementCenter([`[data-hand-card="${card.id}"]`]);
    colorClashLocalOriginRef.current = handOrigin
      ? { cardId: card.id, x: handOrigin.x, y: handOrigin.y, ts: Date.now() }
      : null;

    if (card.color === 'wild') {
      soundFx.playCardSelect();
      setPendingWildCard(card);
      return;
    }

    executePlayCard(card.id);
  };

  const executePlayCard = (cardId: string, chosenColor?: ColorClashColor) => {
    if (isColorClashCardInTransit) return;
    if (!colorClashLocalOriginRef.current || colorClashLocalOriginRef.current.cardId !== cardId) {
      const handOrigin = findVisibleElementCenter([`[data-hand-card="${cardId}"]`]);
      if (handOrigin) {
        colorClashLocalOriginRef.current = {
          cardId,
          x: handOrigin.x,
          y: handOrigin.y,
          ts: Date.now(),
        };
      }
    } else {
      colorClashLocalOriginRef.current.ts = Date.now();
    }
    setPendingWildCard(null);

    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:play_card', {
        roomId: onlineRoom.roomId,
        playerId,
        cardId,
        chosenColor,
      });
      return;
    }

    const res = applyColorClashPlayCard(localState, playerId, cardId, chosenColor);
    if (res.error) {
      showToast(res.error);
      return;
    }
    if (res.nextState.gameState === 'GAME_OVER') {
      soundFx.playVictory();
    }
    setLocalState(res.nextState);
  };

  // Handle clicking the Draw Pile
  const handleDrawCard = () => {
    if (isColorClashCardInTransit) return;
    if (!isMyTurn) {
      showToast('Please wait for your turn to draw a card.');
      return;
    }
    if (activeState.pendingDrawnCard?.playerId === playerId) {
      showToast('Choose "Play Immediately" or "Keep Card" for the card you just drew!');
      return;
    }

    soundFx.playCardWhoosh();
    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:draw_card', {
        roomId: onlineRoom.roomId,
        playerId,
      });
      return;
    }

    const res = applyColorClashDrawCard(localState, playerId);
    if (res.error) {
      showToast(res.error);
      return;
    }
    setLocalState(res.nextState);
  };

  const handleKeepDrawnCard = () => {
    if (isColorClashCardInTransit) return;
    soundFx.playButton();
    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:keep_drawn', {
        roomId: onlineRoom.roomId,
        playerId,
      });
      return;
    }
    setLocalState(prev => applyColorClashKeepDrawnCard(prev, playerId));
  };

  const handleSelectInitialWildColor = (color: ColorClashColor) => {
    soundFx.playButton();
    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:choose_initial_color', {
        roomId: onlineRoom.roomId,
        playerId,
        color,
      });
      return;
    }
    setLocalState(prev => applyInitialWildColor(prev, playerId, color));
  };

  const handleShoutColorClash = () => {
    soundFx.playVictoryFanfare();
    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:call_clash', {
        roomId: onlineRoom.roomId,
        playerId,
      });
      return;
    }
    setLocalState(prev => applyCallColorClash(prev, playerId));
  };

  const handleCatchColorClash = (targetId?: string) => {
    soundFx.playJackAttack();
    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:catch_clash', {
        roomId: onlineRoom.roomId,
        catcherId: playerId,
        targetId,
      });
      return;
    }
    setLocalState(prev => applyCatchColorClashFailure(prev, playerId, targetId));
  };

  // Online / Local Wi-Fi Room Actions
  const handleCreateOnlineRoom = (customName?: string) => {
    if (!socket) return;
    soundFx.playButton();
    const chosenRoomName =
      typeof customName === 'string' && customName.trim()
        ? customName.trim()
        : createRoomName.trim() || `${playerName || 'Ace Hero'}'s Color Clash Table`;
    socket.emit('cc:create_room', {
      playerId,
      playerName: playerName || 'Ace Hero',
      avatarId: selectedAvatarId,
      roomName: chosenRoomName,
      isPublic: playMode === 'WIFI' ? true : createIsPublic,
      botCount: 2,
      botDifficulty,
      turnTimeLimit: lobbyTurnTimer,
    });
  };

  const handleJoinOnlineRoom = (codeToJoin?: string) => {
    if (!socket) return;
    const code = (codeToJoin ?? joinCodeInput).trim().toUpperCase();
    if (!code) {
      setOnlineError('Please enter a Room Code.');
      return;
    }
    soundFx.playButton();
    socket.emit('cc:join_room', {
      roomId: code,
      playerId,
      playerName: playerName || 'Ace Hero',
      avatarId: selectedAvatarId,
    });
  };

  const handleSetOnlineBotCount = (nextBotCount: number) => {
    if (!socket || !onlineRoom) return;
    soundFx.playButton();
    socket.emit('cc:set_bot_count', {
      roomId: onlineRoom.roomId,
      playerId,
      botCount: nextBotCount,
    });
  };

  const handleStartOnlineGame = () => {
    if (!socket || !onlineRoom) return;
    soundFx.playButton();
    socket.emit('cc:start', {
      roomId: onlineRoom.roomId,
      playerId,
    });
  };

  const handleLeaveOnlineRoom = () => {
    if (socket && onlineRoom) {
      socket.emit('cc:leave_room', {
        roomId: onlineRoom.roomId,
        playerId,
      });
    }
    setOnlineRoom(null);
    setPendingWildCard(null);
  };

  // Mobile Back Button handling for Color Clash
  useMobileBackHandler(true, () => {
    if (isSettingsOpen) {
      setIsSettingsOpen(false);
      return;
    }
    if (isPaused) {
      setIsPaused(false);
      return;
    }
    if (isRulesOpen) {
      setIsRulesOpen(false);
      return;
    }
    if (isBeginnersGuideOpen) {
      setIsBeginnersGuideOpen(false);
      return;
    }
    if (isChatOpen) {
      setIsChatOpen(false);
      return;
    }
    if (pendingWildCard) {
      setPendingWildCard(null);
      return;
    }
    if (activeState.gameState === 'PLAYING') {
      soundFx.playButton();
      setIsSettingsOpen(true);
      return;
    }
    if (activeState.gameState === 'GAME_OVER') {
      soundFx.playButton();
      if (isOnlineActive) {
        handleLeaveOnlineRoom();
      } else {
        setLocalState(prev => ({ ...prev, gameState: 'LOBBY' }));
      }
      return;
    }
    if (isOnlineActive) {
      soundFx.playButton();
      handleLeaveOnlineRoom();
      return;
    }
    // From Color Clash Lobby -> Return to Home Page (HUB)
    onBackToHub();
  });

  const handleRematch = () => {
    soundFx.playButton();
    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:rematch', {
        roomId: onlineRoom.roomId,
        playerId,
      });
      return;
    }
    handleStartSoloGame(localState.botCount);
  };

  const handleSendColorClashMessage = (text: string) => {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    if (isOnlineActive && socket && onlineRoom) {
      socket.emit('cc:chat', {
        roomId: onlineRoom.roomId,
        playerId,
        text: clean,
      });
      return;
    }
    setLocalState(prev => ({
      ...prev,
      chat: [
        ...prev.chat.slice(-29),
        {
          id: `cc_msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          senderId: playerId,
          senderName: playerName || 'You',
          text: clean,
          timestamp: Date.now(),
        },
      ],
    }));

    const seatedBots = localState.players.filter(p => p.isBot);
    if (seatedBots.length > 0) {
      if (botChatReplyTimerRef.current) {
        window.clearTimeout(botChatReplyTimerRef.current);
      }
      const reply = buildBotChatReply(
        'COLOR_CLASH',
        clean,
        seatedBots.map(b => b.name)
      );
      const botPlayer = seatedBots.find(b => b.name === reply.senderName) || seatedBots[0];
      const delayMs = 1100 + Math.floor(Math.random() * 400);
      botChatReplyTimerRef.current = window.setTimeout(() => {
        botChatReplyTimerRef.current = null;
        setLocalState(prev => {
          if (prev.gameState === 'LOBBY') return prev;
          return {
            ...prev,
            chat: [
              ...prev.chat.slice(-29),
              {
                id: `cc_bot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                senderId: botPlayer.id,
                senderName: botPlayer.name,
                text: reply.text,
                timestamp: Date.now(),
              },
            ],
          };
        });
        soundFx.playButton();
      }, delayMs);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    handleSendColorClashMessage(chatInput.trim());
    setChatInput('');
  };

  const handleCopyRoomCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyInviteLink = (code: string) => {
    const url = getPublicAppUrl(`?game=color-clash&cc_room=${code}`);
    navigator.clipboard.writeText(url);
    setCopiedInviteLink(true);
    setTimeout(() => setCopiedInviteLink(false), 2200);
  };

  const activeColorStyle = COLOR_STYLES[activeState.currentColor || 'red'];

  const isInMatch = activeState.gameState !== 'LOBBY';

  return (
    <div
      className={`${
        isInMatch
          ? 'h-[100dvh] max-h-[100dvh] overflow-hidden'
          : 'min-h-[100dvh] overflow-x-clip touch-pan-y'
      } w-full flex flex-col justify-between select-none transition-colors duration-300 ${
        isClassic
          ? 'bg-[#14532d] text-white font-sans'
          : 'bg-gradient-to-b from-[#1a0b2e] via-[#0f172a] to-[#090d16] comic-dots text-white'
      }`}
    >
      {/* ===================================================================== */}
      {/* TOP NAVIGATION HEADER WITH SINGLE SETTINGS BUTTON AT TOP RIGHT        */}
      {/* ===================================================================== */}
      <header
        className={`w-full shrink-0 px-3 sm:px-5 py-1.5 flex items-center justify-between gap-2 z-30 ${
          isClassic
            ? 'bg-[#0f3d21] border-b-2 border-emerald-700/80 shadow-md'
            : 'bg-slate-950 border-b-3 border-black shadow-md'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {activeState.gameState === 'LOBBY' && (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onBackToHub();
              }}
              className={`p-2 rounded-xl text-slate-200 flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 ${
                isClassic
                  ? 'bg-slate-900 border border-slate-700 hover:bg-slate-800'
                  : 'bg-slate-900 hover:bg-slate-800 border border-amber-400/50 active:translate-y-0.5'
              }`}
              title="Back to Game Hub"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Game Hub</span>
            </button>
          )}
          <div
            className={`w-12 h-8 sm:w-14 sm:h-9 rounded-xl overflow-hidden flex items-center justify-center shadow-md shrink-0 bg-white p-0.5 ${
              isClassic ? 'border border-emerald-400/70' : 'border-2 border-amber-300'
            }`}
          >
            <img
              src={getGameLogo('COLOR_CLASH', visualTheme)}
              alt="Color Clash Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1
              className={
                isClassic
                  ? 'font-extrabold text-sm sm:text-lg text-white leading-none truncate'
                  : 'font-comic text-base sm:text-2xl text-amber-400 tracking-wider leading-none truncate'
              }
            >
              {isClassic ? 'COLOR CLASH (2D CLASSIC)' : 'COLOR CLASH (3D COMIC)'}
            </h1>
            <p className="text-[10px] text-emerald-200/90 font-semibold tracking-wider uppercase truncate">
              {isClassic
                ? 'Classic 2D Cards • Easy Read'
                : '3D Table • Animated 3D Cards'}
            </p>
          </div>
        </div>

        {/* Top-Right Pause & Settings Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {isInMatch && (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                setIsPaused(true);
              }}
              className="px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-amber-200 border-b-4 border-b-amber-900 font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer active:translate-y-0.5 transition"
              title="Pause / Save & Exit"
              aria-label="Pause Game"
            >
              <Pause className="w-4 h-4 fill-slate-950" />
              <span className="hidden xs:inline">{isOnlineActive ? 'Pause / Leave' : 'Pause / Save'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setIsSettingsOpen(true);
            }}
            className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-b from-sky-400 via-blue-500 to-blue-700 hover:from-sky-300 hover:to-blue-600 text-white border-2 border-sky-200 border-b-4 border-b-blue-950 shadow-md flex items-center justify-center cursor-pointer active:translate-y-0.5 transition shrink-0"
            title="Game Settings & Options"
            aria-label="Open Settings"
          >
            <Settings className="w-5 h-5 drop-shadow" />
          </button>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* TRANSIENT ERROR / HELPER TOAST                                        */}
      {/* ===================================================================== */}
      {actionToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl bg-slate-950 border-2 border-amber-400 text-amber-300 font-extrabold text-sm sm:text-base shadow-2xl flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* LOBBY SCREEN (SOLO VS 1-9 BOTS & ONLINE MULTIPLAYER ROOMS)            */}
      {/* ===================================================================== */}
      {activeState.gameState === 'LOBBY' ? (
        <main className="flex-1 w-full max-w-5xl mx-auto px-2.5 sm:px-4 py-1.5 sm:py-2 flex flex-col items-center justify-start md:justify-center">
          <BeginnersGuidePreviewModal
            isOpen={isBeginnersGuideOpen}
            onClose={() => setIsBeginnersGuideOpen(false)}
            visualTheme={visualTheme}
            onChangeVisualTheme={onChangeVisualTheme}
            game="COLOR_CLASH"
          />

          {/* Option 2: Slim Full-Width Beginner's Guide Strip Directly Below Header */}
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setIsBeginnersGuideOpen(true);
            }}
            className="w-full max-w-5xl mb-2 px-3 py-1 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#065f46] to-[#064e3b] hover:from-[#065f46] hover:to-[#047857] border border-emerald-400/70 flex items-center justify-between gap-2 shadow-md cursor-pointer transition active:scale-[0.99]"
          >
            <span className="text-[11px] sm:text-xs font-extrabold text-emerald-50 flex items-center gap-1.5 truncate">
              <Eye className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span className="truncate">New Player? Interactive Beginner&apos;s Guide</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-md bg-emerald-400 text-[#022c22] text-[10px] font-black uppercase tracking-wider shrink-0">
              OPEN &rarr;
            </span>
          </button>

          {savedColorClashGame && !onlineRoom && (
            <div className="w-full max-w-5xl mb-1.5">
              <ResumeSavedGameBanner
                gameName="Color Clash"
                savedAt={savedColorClashGame.savedAt}
                summary={savedColorClashGame.summary}
                isClassic={isClassic}
                onResume={handleResumeSavedColorClashGame}
                onDiscard={handleDiscardSavedColorClashGame}
              />
            </div>
          )}

          {/* Compact 2-Column Lobby Grid (Fits cleanly inside 1280×720 / 960×540 / 800×600) */}
          <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3 items-start">
            {/* LEFT COLUMN: Player Name + Character Avatar Selector */}
            <div className="md:col-span-5 flex flex-col gap-2">
              <div
                className={`w-full flex items-center gap-2 p-2.5 rounded-2xl transition ${
                  isClassic
                    ? 'bg-slate-900/95 border-2 border-slate-700 shadow-lg'
                    : 'bg-slate-900/95 border-2 border-amber-400/80 comic-shadow'
                }`}
              >
                <span className="text-[11px] font-black text-amber-300 uppercase tracking-wide whitespace-nowrap">
                  Name:
                </span>
                <input
                  type="text"
                  value={playerName}
                  maxLength={18}
                  onChange={e => onPlayerNameChange(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border-2 border-slate-700 text-white font-extrabold text-sm focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Animated Character Avatar Selector (Male & Female Characters) */}
              <div
                className={`w-full rounded-2xl p-2.5 sm:p-3 transition ${
                  isClassic
                    ? 'bg-slate-900/95 border-2 border-slate-700 shadow-lg'
                    : 'bg-slate-900/95 border-2 border-amber-400/90 comic-shadow'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={getColorClashAvatarById(selectedAvatarId).imageUrl}
                      alt={getColorClashAvatarById(selectedAvatarId).name}
                      className="w-8 h-8 rounded-full object-cover border-2 border-amber-300 shadow-md animate-char-3d shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1 leading-tight">
                        <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                        <span className="truncate">Character Avatar</span>
                      </h4>
                      <p className="text-[10px] text-slate-300 truncate leading-tight">
                        <strong className="text-white">
                          {getColorClashAvatarById(selectedAvatarId).name}
                        </strong>{' '}
                        ({getColorClashAvatarById(selectedAvatarId).gender === 'female' ? '♀' : '♂'})
                      </p>
                    </div>
                  </div>

                  {/* Coins Balance */}
                  <div className="px-2 py-0.5 rounded-lg bg-slate-950 border border-amber-400/70 flex items-center gap-1 shadow-sm shrink-0">
                    <Coins className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className="text-[11px] font-black text-amber-300">
                      {arcadeProg.coins.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Gender Filter Bar */}
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <div className="grid grid-cols-3 gap-0.5 bg-slate-950 p-0.5 rounded-lg border border-slate-800 w-full">
                    {(
                      [
                        { id: 'all', label: 'All (10)' },
                        { id: 'male', label: '♂ Male (6)' },
                        { id: 'female', label: '♀ Female (4)' },
                      ] as const
                    ).map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setAvatarGenderFilter(tab.id);
                        }}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-black transition cursor-pointer ${
                          avatarGenderFilter === tab.id
                            ? 'bg-amber-400 text-slate-950 shadow'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-1.5 text-[10px] font-bold text-cyan-200/90 bg-slate-950/70 px-2 py-1 rounded-lg border border-cyan-500/25 truncate">
                  ❄️ <strong>Alex (♂)</strong> &amp; <strong>Mia (♀)</strong> free · Win (+90 Coins) to unlock others
                </div>

                {avatarNotice && (
                  <div className="mb-1.5 px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400 text-amber-200 text-[10px] font-extrabold text-center animate-bounce">
                    {avatarNotice}
                  </div>
                )}

                {/* Avatar Grid (5 cols × 2 rows) */}
                <div className="grid grid-cols-5 gap-1">
                  {COLOR_CLASH_CHARACTER_AVATARS.filter(a =>
                    avatarGenderFilter === 'all' ? true : a.gender === avatarGenderFilter
                  ).map(avatar => {
                    const isUnlocked = isAvatarUnlocked(avatar.id, arcadeProg);
                    const isSelected = isUnlocked && avatar.id === selectedAvatarId;
                    const canAfford = arcadeProg.coins >= avatar.priceCoins;
                    return (
                      <button
                        key={avatar.id}
                        type="button"
                        onClick={() => handleSelectAvatar(avatar)}
                        title={
                          isUnlocked
                            ? `Select ${avatar.name}`
                            : `Frozen Avatar · Tap to unlock ${avatar.name} for ${avatar.priceCoins.toLocaleString()} Coins`
                        }
                        className={`group relative flex flex-col items-center p-1 rounded-xl border-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-gradient-to-b from-amber-400/25 to-emerald-500/20 border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.5)] scale-[1.03]'
                            : isUnlocked
                            ? 'bg-slate-950/80 hover:bg-slate-800/90 border-slate-700 hover:border-amber-300/70'
                            : 'bg-cyan-950/35 hover:bg-cyan-900/45 border-cyan-400/40 hover:border-amber-400/80'
                        }`}
                      >
                        {/* Gender Tag Badge */}
                        <span
                          className={`absolute top-0.5 right-0.5 z-20 w-3.5 h-3.5 rounded-full text-[8px] font-black flex items-center justify-center border border-black/60 ${
                            avatar.gender === 'female'
                              ? 'bg-pink-500 text-white'
                              : 'bg-sky-500 text-white'
                          }`}
                          title={avatar.gender === 'female' ? 'Female Character' : 'Male Character'}
                        >
                          {avatar.gender === 'female' ? '♀' : '♂'}
                        </span>

                        {/* Selected Check Badge OR Frozen Lock Badge */}
                        {isSelected ? (
                          <span className="absolute top-0.5 left-0.5 z-20 w-3.5 h-3.5 rounded-full bg-emerald-400 text-slate-950 text-[8px] font-black flex items-center justify-center border border-black shadow">
                            ✓
                          </span>
                        ) : !isUnlocked ? (
                          <span className="absolute top-0.5 left-0.5 z-20 w-3.5 h-3.5 rounded-full bg-cyan-400 text-slate-950 text-[8px] font-black flex items-center justify-center border border-black shadow">
                            🔒
                          </span>
                        ) : null}

                        <div
                          className={`relative w-9 h-9 rounded-full p-0.5 transition-transform overflow-hidden ${
                            isSelected ? 'animate-char-3d' : 'group-hover:scale-105'
                          }`}
                          style={{
                            backgroundColor: isUnlocked ? avatar.ringColor : '#38bdf8',
                            boxShadow: isSelected ? `0 0 10px ${avatar.ringColor}` : undefined,
                          }}
                        >
                          <img
                            src={avatar.imageUrl}
                            alt={avatar.name}
                            className={`w-full h-full rounded-full object-cover ${
                              !isUnlocked ? 'grayscale-[55%] brightness-75 contrast-110' : ''
                            }`}
                          />
                          {!isUnlocked && (
                            <div className="absolute inset-0 rounded-full bg-cyan-500/25 backdrop-blur-[0.5px] flex items-center justify-center">
                              <Lock className="w-3 h-3 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                            </div>
                          )}
                        </div>

                        <span
                          className={`mt-0.5 px-1.5 py-0.5 rounded-full text-[8.5px] font-black leading-none tracking-wide text-white border ${
                            isUnlocked
                              ? `${avatar.pillBg} ${avatar.pillBorder}`
                              : canAfford
                              ? 'bg-gradient-to-r from-amber-500 to-orange-600 border-amber-200 text-slate-950'
                              : 'bg-slate-900 border-cyan-400/50 text-cyan-200'
                          } shadow whitespace-nowrap max-w-full truncate`}
                        >
                          {isUnlocked ? avatar.name : `🪙 ${avatar.priceCoins.toLocaleString()}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Mode Tabs + Active Panel (Solo / Wi-Fi / Online) */}
            <div className="md:col-span-7 flex flex-col gap-2">
              {/* Mode Switcher Tabs */}
              <div
                className={`grid ${localWifiAvailable ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 rounded-xl bg-slate-950 border ${
                  isClassic ? 'border-slate-700' : 'border-amber-400/60'
                } w-full`}
              >
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    if (onlineRoom) handleLeaveOnlineRoom();
                    setPlayMode('SOLO');
                  }}
                  className={`px-2.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                    playMode === 'SOLO'
                      ? 'bg-emerald-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Bot className="w-4 h-4 shrink-0" />
                  <span>Solo vs. Bots</span>
                </button>
                {localWifiAvailable && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setPlayMode('WIFI');
                    socket?.emit('wifi:list_rooms');
                  }}
                  className={`px-2.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                    playMode === 'WIFI'
                      ? 'bg-gradient-to-r from-teal-400 to-emerald-400 text-slate-950 shadow'
                      : 'text-emerald-300 hover:text-white'
                  }`}
                >
                  <Wifi className="w-4 h-4 shrink-0" />
                  <span>Local Wi-Fi</span>
                </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setPlayMode('ONLINE');
                    socket?.emit('cc:list_rooms');
                  }}
                  className={`px-2.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                    playMode === 'ONLINE'
                      ? 'bg-sky-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Globe className="w-4 h-4 shrink-0" />
                  <span>Online Rooms</span>
                </button>
              </div>

          {playMode === 'SOLO' ? (
            /* =============================================================== */
            /* SOLO / OFFLINE VS 1-9 SMART AI BOTS PANEL                       */
            /* =============================================================== */
            <div
              className={`w-full rounded-2xl p-3 sm:p-4 ${
                isClassic
                  ? 'bg-slate-900/95 border-2 border-slate-700 shadow-2xl'
                  : 'bg-slate-900/95 border-2 border-amber-400 comic-shadow-lg'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5 leading-tight">
                    <Bot className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>SOLO VS. SMART AI BOTS</span>
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Choose 1 to 9 computer opponents:
                  </p>
                </div>
                <div className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-[11px] text-center shadow whitespace-nowrap">
                  {soloBotCount + 1} Players (You + {soloBotCount}{' '}
                  {soloBotCount === 1 ? 'Bot' : 'Bots'})
                </div>
              </div>

              {/* Bot Count Stepper (- / + for 1 to 9 Bots) */}
              <div className="my-2.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 mb-1">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-200">
                    Computer Bots
                  </label>
                  <span className="text-[10px] font-bold text-emerald-400">
                    3.2s Bot Pacing
                  </span>
                </div>
                <BotCountStepper
                  value={soloBotCount}
                  min={1}
                  max={9}
                  onChange={setSoloBotCount}
                  unitSingular="Bot"
                  unitPlural="Bots"
                  subtitle={`You + ${soloBotCount} ${soloBotCount === 1 ? 'Bot' : 'Bots'} • ${soloBotCount + 1} Players Total (1–9 Bots)`}
                  theme="amber-dark"
                  compact
                />
              </div>

              {/* AI Bot Difficulty Selector (Easy / Medium / Hard) */}
              <div className="mb-3 p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    AI Difficulty
                  </span>
                  <span className="text-[10px] text-slate-300 font-semibold truncate">
                    {botDifficulty === 'easy'
                      ? '🟢 Casual & Friendly'
                      : botDifficulty === 'medium'
                      ? '🟡 Balanced Classic'
                      : '🔴 Pro Strategist'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        id: 'easy',
                        title: 'EASY',
                        subtitle: 'Friendly & Relaxed',
                        activeClass:
                          'bg-emerald-400 text-slate-950 border-white shadow-[0_0_12px_rgba(52,211,153,0.45)]',
                      },
                      {
                        id: 'medium',
                        title: 'MEDIUM',
                        subtitle: 'Balanced Classic',
                        activeClass:
                          'bg-amber-400 text-slate-950 border-white shadow-[0_0_12px_rgba(251,191,36,0.45)]',
                      },
                      {
                        id: 'hard',
                        title: 'HARD',
                        subtitle: 'Smart Pro AI',
                        activeClass:
                          'bg-rose-500 text-white border-white shadow-[0_0_12px_rgba(244,63,94,0.45)]',
                      },
                    ] as const
                  ).map(lv => (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => handleChangeBotDifficulty(lv.id)}
                      className={`py-1.5 px-2 rounded-xl border-2 flex flex-col items-center justify-center transition cursor-pointer ${
                        botDifficulty === lv.id
                          ? `${lv.activeClass} scale-[1.02]`
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      <span className="font-black text-xs tracking-wider">
                        {lv.title}
                      </span>
                      <span className="text-[9.5px] font-bold opacity-85 leading-tight">{lv.subtitle}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleStartSoloGame(soloBotCount)}
                className="w-full py-2.5 sm:py-3 rounded-xl bg-gradient-to-r from-emerald-400 via-lime-400 to-amber-400 hover:opacity-95 text-slate-950 font-black text-sm sm:text-base tracking-wide shadow-xl flex items-center justify-center gap-2 border-2 border-white cursor-pointer active:scale-98"
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-slate-950" />
                <span>START COLOR CLASH ({soloBotCount + 1} PLAYERS)</span>
              </button>
            </div>
          ) : onlineRoom ? (
            /* =============================================================== */
            /* ONLINE ROOM WAITING LOBBY                                       */
            /* =============================================================== */
            <div className="w-full rounded-2xl p-4 sm:p-5 bg-slate-900/95 border-2 border-sky-400 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                      Online Color Clash Room
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-300 text-[11px] font-bold">
                      {onlineRoom.turnTimeLimit && onlineRoom.turnTimeLimit > 0
                        ? `⏱ ${onlineRoom.turnTimeLimit}s Turn`
                        : '⏱ Unlimited'}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black text-white">
                    {onlineRoom.roomName}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="px-3.5 py-1.5 rounded-xl bg-slate-950 border-2 border-amber-400 flex items-center gap-2">
                    <span className="text-xs text-slate-300 font-bold">ROOM CODE:</span>
                    <span className="font-mono font-black text-lg text-amber-400 tracking-widest">
                      {onlineRoom.roomId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyRoomCode(onlineRoom.roomId)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5 border border-slate-600 cursor-pointer"
                  >
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyInviteLink(onlineRoom.roomId)}
                    className="px-3 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedInviteLink ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedInviteLink ? 'Invite Copied!' : 'Share Invite Link'}</span>
                  </button>
                </div>
              </div>

              <LocalWifiWaitingBanner game="COLOR_CLASH" roomId={onlineRoom.roomId} />

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 my-5">
                <div className="md:col-span-7 bg-slate-950/90 rounded-2xl p-4 border border-slate-800">
                  <div className="text-xs font-bold uppercase text-slate-300 mb-3">
                    Seated Players ({onlineRoom.players.length} Human + {onlineRoom.botCount} Bots ={' '}
                    {Math.min(10, onlineRoom.players.length + onlineRoom.botCount)}/10)
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {onlineRoom.players.map((p, idx) => {
                      const pAvatar = getColorClashAvatarById(p.avatarId);
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800"
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-6 h-6 rounded-full flex items-center justify-center font-black text-[11px] text-white border border-white/60"
                              style={{ backgroundColor: pAvatar.ringColor }}
                            >
                              {idx + 1}
                            </div>
                            <img
                              src={pAvatar.imageUrl}
                              alt={p.name}
                              className="w-7 h-7 rounded-full object-cover border border-amber-300 animate-char-3d"
                            />
                            <span className="text-sm font-bold text-white">{p.name}</span>
                            {p.id === onlineRoom.hostId && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black flex items-center gap-0.5">
                                <Crown className="w-3 h-3" /> HOST
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-bold text-emerald-400">Ready</span>
                        </div>
                      );
                    })}

                    {Array.from({
                      length: Math.min(10 - onlineRoom.players.length, onlineRoom.botCount),
                    }).map((_, bIdx) => (
                      <div
                        key={`bot_slot_${bIdx}`}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800 text-slate-300"
                      >
                        <span className="text-xs font-bold">
                          🤖 {COLOR_CLASH_BOT_NAMES[bIdx] || `Smart Bot ${bIdx + 1}`}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-amber-400">
                          AI Bot
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-5 bg-slate-950/90 rounded-2xl p-4 border border-slate-800 flex flex-col justify-between">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-amber-400 mb-2">
                      Host Bot Count Settings
                    </h4>
                    <p className="text-xs text-slate-300 mb-3">
                      Configure AI Bots to play alongside human players (up to 10 total players).
                    </p>

                    {onlineRoom.hostId === playerId ? (
                      <BotCountStepper
                        value={onlineRoom.botCount}
                        min={0}
                        max={Math.max(0, 10 - onlineRoom.players.length)}
                        onChange={handleSetOnlineBotCount}
                        unitSingular="AI Bot"
                        unitPlural="AI Bots"
                        subtitle={`${onlineRoom.players.length} Human + ${onlineRoom.botCount} Bots (${Math.min(10, onlineRoom.players.length + onlineRoom.botCount)}/10)`}
                        theme="amber-dark"
                        compact
                      />
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-300">
                        Host configured <strong className="text-amber-400">{onlineRoom.botCount}</strong> AI Bots. Waiting for host to start...
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-2">
                    {onlineRoom.hostId === playerId && (
                      <button
                        type="button"
                        onClick={handleStartOnlineGame}
                        disabled={onlineRoom.players.length + onlineRoom.botCount < 2}
                        className="w-full py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-slate-950" />
                        <span>Start Online Color Clash</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleLeaveOnlineRoom}
                      className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      Leave Room
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : playMode === 'WIFI' ? (
            /* =============================================================== */
            /* LOCAL WI-FI MULTIPLAYER AUTO-DISCOVERY PANEL                    */
            /* =============================================================== */
            <div className="w-full">
              <LocalWifiLobbyPanel
                game="COLOR_CLASH"
                gameTitle="Color Clash"
                playerName={playerName}
                socket={socket}
                isSocketConnected={isSocketConnected}
                onHostWifiRoom={roomName => handleCreateOnlineRoom(roomName)}
                onJoinWifiRoom={roomCode => handleJoinOnlineRoom(roomCode)}
                errorMessage={onlineError}
                onClearError={() => setOnlineError(null)}
                maxPlayersLabel="2–10 Players"
                customHostSettings={
                  <TurnTimerSelector
                    value={lobbyTurnTimer}
                    onChange={setLobbyTurnTimer}
                    compact
                  />
                }
              />
            </div>
          ) : (
            /* =============================================================== */
            /* ONLINE MULTIPLAYER CREATE / JOIN BY CODE                        */
            /* =============================================================== */
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-3xl bg-slate-900/95 border border-slate-700 p-5 flex flex-col justify-between shadow-xl">
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2 mb-1">
                    <Plus className="w-5 h-5 text-emerald-400" />
                    <span>CREATE ONLINE ROOM</span>
                  </h3>
                  <p className="text-xs text-slate-300 mb-4">
                    Create a private or public room and share your Room Code with friends.
                  </p>

                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Room Name:
                  </label>
                  <input
                    type="text"
                    value={createRoomName}
                    onChange={e => setCreateRoomName(e.target.value)}
                    placeholder={`${playerName || 'Ace Hero'}'s Color Clash Room`}
                    maxLength={26}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-600 text-white text-sm font-semibold mb-3 focus:outline-none focus:border-emerald-400"
                  />

                  <div className="flex items-center gap-2 mb-4">
                    <button
                      type="button"
                      onClick={() => setCreateIsPublic(true)}
                      className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                        createIsPublic
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Public</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateIsPublic(false)}
                      className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                        !createIsPublic
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Private</span>
                    </button>
                  </div>

                  <div className="mb-4">
                    <TurnTimerSelector
                      value={lobbyTurnTimer}
                      onChange={setLobbyTurnTimer}
                      compact
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCreateOnlineRoom()}
                  className="w-full py-3.5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>Create Room &amp; Get Code</span>
                </button>
              </div>

              <div className="rounded-3xl bg-slate-900/95 border border-slate-700 p-5 flex flex-col justify-between shadow-xl">
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2 mb-1">
                    <Users className="w-5 h-5 text-sky-400" />
                    <span>JOIN BY ROOM CODE</span>
                  </h3>
                  <p className="text-xs text-slate-300 mb-3">
                    Enter a Room Code below or click an open room:
                  </p>

                  {onlineError && (
                    <div className="mb-3 p-2.5 rounded-xl bg-red-950 border border-red-500 text-red-200 text-xs font-bold">
                      {onlineError}
                    </div>
                  )}

                  <div className="flex gap-2 mb-4">
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={e => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="ROOM CODE"
                      maxLength={8}
                      className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-600 text-amber-400 font-mono font-black text-sm uppercase tracking-widest focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => handleJoinOnlineRoom()}
                      className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Join
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs font-bold text-slate-300 mb-2">
                    <span>OPEN PUBLIC ROOMS ({publicRooms.length})</span>
                    <button
                      type="button"
                      onClick={() => socket?.emit('cc:list_rooms')}
                      className="text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Refresh
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {publicRooms.length === 0 ? (
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">
                        No open public rooms yet. Create one on the left!
                      </div>
                    ) : (
                      publicRooms.map(rm => (
                        <div
                          key={rm.roomId}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950 border border-slate-800"
                        >
                          <div>
                            <div className="text-xs font-bold text-white">{rm.roomName}</div>
                            <div className="text-[11px] text-slate-400">
                              Code: <span className="text-amber-400 font-mono">{rm.roomId}</span> •{' '}
                              {rm.playerCount} Human + {rm.botCount} Bots
                              {rm.turnTimeLimit && rm.turnTimeLimit > 0 ? (
                                <span className="text-sky-300 font-bold"> • ⏱ {rm.turnTimeLimit}s</span>
                              ) : null}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleJoinOnlineRoom(rm.roomId)}
                            className="px-3 py-1 rounded-lg bg-sky-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                          >
                            Join
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
            </div>
          </div>
        </main>
      ) : (
        /* ===================================================================== */
        /* ACTIVE GAMEPLAY AREA: REALISTIC SEMI-CIRCLE Color Clash BOARD & SEATED ARENA  */
        /* - PLAYERS SIT AROUND THE SEMI-CIRCLE TABLE IN CLOCKWISE ORDER         */
        /* - CLEARLY SHOWS WHO SITS TO YOUR LEFT, ACROSS, AND TO YOUR RIGHT      */
        /* ===================================================================== */
        <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-1.5 sm:px-4 py-1 sm:py-1.5 flex flex-col justify-between gap-1 sm:gap-1.5 relative overflow-hidden">
          {(() => {
            // Partition orderedOpponents clockwise around the Semi-Circle Table:
            // Seat #1 is immediately to your Left, then Top Semi-Circle Arch, then Right side back down toward You.
            const totalOpp = orderedOpponents.length;
            let leftSideCount = 0;
            let rightSideCount = 0;
            if (totalOpp === 2) {
              // 3-player game: Seat #1 on Left Arch, Seat #2 on Right Arch
              leftSideCount = 1;
              rightSideCount = 1;
            } else if (totalOpp === 3) {
              // 4-player game (You + 3 Bots): Seat #1 Left, Seat #2 Top Center, Seat #3 Right
              leftSideCount = 1;
              rightSideCount = 1;
            } else if (totalOpp >= 4 && totalOpp <= 6) {
              leftSideCount = 1;
              rightSideCount = 1;
            } else if (totalOpp >= 7) {
              leftSideCount = 2;
              rightSideCount = 2;
            }

            const topArchCount = Math.max(0, totalOpp - leftSideCount - rightSideCount);
            // Left seats ordered from top-to-bottom visually so Seat #1 is closest to You at bottom-left
            const leftSeats = orderedOpponents
              .slice(0, leftSideCount)
              .map((item, idx) => ({ ...item, displayNum: idx + 1 }))
              .reverse();
            const topArchSeats = orderedOpponents
              .slice(leftSideCount, leftSideCount + topArchCount)
              .map((item, idx) => ({ ...item, displayNum: leftSideCount + idx + 1 }));
            const rightSeats = orderedOpponents
              .slice(leftSideCount + topArchCount)
              .map((item, idx) => ({
                ...item,
                displayNum: leftSideCount + topArchCount + idx + 1,
              }));

            const renderOpponentSeat = (
              item: { player: ColorClashPlayer; seatIndex: number; displayNum: number },
              sidePosition: 'left' | 'top' | 'right',
              archIndex = 0,
              archTotal = 1
            ) => {
              const { player, seatIndex, displayNum } = item;
              const isTurn =
                activeState.gameState === 'PLAYING' && displayedTurnIndex === seatIndex;
              const isColorClash = player.hand.length === 1;
              const isCatchable =
                isColorClash && !player.calledColorClash && nowTick >= player.colorClashGraceUntil;

              // Resolve character avatar (fallback by seat index so every seat has a distinct character portrait)
              const fallbackAvatar =
                COLOR_CLASH_CHARACTER_AVATARS[(displayNum - 1) % COLOR_CLASH_CHARACTER_AVATARS.length];
              const charAvatar = player.avatarId
                ? getColorClashAvatarById(player.avatarId)
                : fallbackAvatar;

              // Calculate semi-circle arch curve offset for top seats so they form a realistic curved arc
              let archTranslateY = 0;
              if (sidePosition === 'top' && archTotal >= 3) {
                const norm = (archIndex / (archTotal - 1)) * 2 - 1; // -1 to +1
                archTranslateY = Math.round(norm * norm * 14);
              }

              const isLeftNeighbor = displayNum === 1;
              const isRightNeighbor = displayNum === totalOpp && totalOpp > 1;
              const fanCardsCount = Math.min(6, Math.max(1, player.hand.length));

              return (
                <div
                  key={player.id}
                  data-card-seat={player.id}
                  style={{
                    transform: archTranslateY ? `translateY(${archTranslateY}px)` : undefined,
                  }}
                  className={`relative flex flex-col items-center select-none transition-all duration-300 ${
                    isTurn ? 'z-30 scale-105 sm:scale-110' : 'z-20'
                  }`}
                >
                  {/* Active Turn Indicator / Neighbor Tag */}
                  {isTurn ? (
                    <div className="mb-0.5 px-1.5 sm:px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[8px] sm:text-[10px] uppercase tracking-wider border-2 border-black shadow-[0_0_16px_rgba(251,191,36,0.95)] animate-bounce leading-none whitespace-nowrap max-w-[74px] sm:max-w-none truncate">
                      ⏳ {player.name.toUpperCase()}
                    </div>
                  ) : isLeftNeighbor ? (
                    <div className="mb-0.5 px-1 sm:px-1.5 py-0.2 rounded-full bg-slate-950/85 text-amber-300 font-bold text-[7.5px] sm:text-[9px] uppercase tracking-wider border border-amber-400/40 leading-none whitespace-nowrap">
                      ⬅ Left
                    </div>
                  ) : isRightNeighbor ? (
                    <div className="mb-0.5 px-1 sm:px-1.5 py-0.2 rounded-full bg-slate-950/85 text-sky-300 font-bold text-[7.5px] sm:text-[9px] uppercase tracking-wider border border-sky-400/40 leading-none whitespace-nowrap">
                      Right ➡
                    </div>
                  ) : null}

                  {/* Circular Animated Character Portrait + Seat Number Badge */}
                  <div className="relative flex flex-col items-center">
                    {/* Seat Number Circle Badge (1..N) matching reference image */}
                    <div
                      className="absolute -left-2 sm:-left-3 top-0.5 z-20 w-4.5 h-4.5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center font-black text-[9px] sm:text-xs text-white border-2 border-white shadow-md"
                      style={{ backgroundColor: charAvatar.ringColor }}
                      title={`Seat #${displayNum}`}
                    >
                      {displayNum}
                    </div>

                    {/* Card Count Pill on Top-Right of Portrait */}
                    <div
                      className={`absolute -right-2 sm:-right-3 top-0.5 z-20 px-1 sm:px-1.5 py-0.5 rounded-full font-black text-[8.5px] sm:text-[11px] leading-none border-2 shadow-md ${
                        isColorClash
                          ? 'bg-red-600 text-white border-amber-300 animate-bounce'
                          : 'bg-slate-950 text-amber-300 border-white/80'
                      }`}
                    >
                      {player.hand.length}
                    </div>

                    {/* Portrait Circle with Colored Glow Ring */}
                    <div
                      className={`w-10 h-10 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-full p-0.5 sm:p-1 transition-all duration-300 ${
                        isTurn
                          ? 'ring-3 sm:ring-4 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.95)] animate-char-3d'
                          : 'shadow-lg animate-char-3d'
                      }`}
                      style={{
                        backgroundColor: charAvatar.ringColor,
                        boxShadow: isTurn
                          ? '0 0 24px rgba(251,191,36,0.95)'
                          : `0 0 12px ${charAvatar.ringColor}80`,
                      }}
                    >
                      <img
                        src={charAvatar.imageUrl}
                        alt={player.name}
                        className="w-full h-full rounded-full object-cover bg-slate-900"
                      />
                    </div>

                    {/* Colored Name Pill Overlapping Bottom of Portrait */}
                    <div
                      className={`-mt-2 sm:-mt-2.5 z-20 px-2 sm:px-3.5 py-0.5 rounded-full border-2 text-white font-black text-[9.5px] sm:text-xs leading-tight tracking-wide shadow-md truncate max-w-[70px] sm:max-w-[105px] text-center ${
                        charAvatar.pillBg
                      } ${isTurn ? 'border-amber-300 ring-2 ring-amber-300/60' : charAvatar.pillBorder}`}
                    >
                      {player.name}
                    </div>
                  </div>

                  {/* Curved Fan of Color Clash Card Backs Underneath Name Pill */}
                  <div className="relative flex items-center justify-center h-6 sm:h-9 mt-0.5">
                    {Array.from({ length: fanCardsCount }).map((_, cIdx) => {
                      const mid = (fanCardsCount - 1) / 2;
                      const deg = (cIdx - mid) * 9;
                      const yOff = Math.abs(cIdx - mid) * 1.2;
                      return (
                        <div
                          key={cIdx}
                          className="origin-bottom transition-transform duration-300 -mx-2 sm:-mx-1"
                          style={{
                            transform: `rotate(${deg}deg) translateY(${yOff}px)`,
                          }}
                        >
                          <ColorClashCardBack size="xs" visualTheme={visualTheme} />
                        </div>
                      );
                    })}
                  </div>

                  {/* LIVE LAST PLACED CARD / DREW BADGE ON SEAT SO USER SEES EVERY BOT'S MOVE */}
                  {player.lastMove && (
                    <div
                      className={`mt-0.5 z-30 px-1.5 sm:px-2 py-0.5 rounded-full font-black text-[8px] sm:text-[10px] leading-none border shadow-md max-w-[72px] sm:max-w-[140px] truncate flex items-center gap-0.5 sm:gap-1 ${
                        player.lastMove.action === 'played'
                          ? player.lastMove.cardColor === 'red'
                            ? 'bg-[#e31b23] text-white border-white'
                            : player.lastMove.cardColor === 'yellow'
                            ? 'bg-[#ffde00] text-slate-950 border-black'
                            : player.lastMove.cardColor === 'green'
                            ? 'bg-[#28a745] text-white border-white'
                            : player.lastMove.cardColor === 'blue'
                            ? 'bg-[#0066cc] text-white border-white'
                            : 'bg-slate-900 text-amber-300 border-amber-300'
                          : 'bg-slate-950/95 text-sky-300 border-sky-400/70'
                      }`}
                      title={player.lastMove.action === 'played' ? player.lastMove.text : 'Drew 1'}
                    >
                      <span className="truncate">
                        {player.lastMove.action === 'played'
                          ? `🃏 ${player.lastMove.text}`
                          : '📥 Drew 1'}
                      </span>
                    </div>
                  )}

                  {/* Last Call Shout Badge or Clickable Catch (+2) Button */}
                  {isColorClash && player.calledColorClash && (
                    <span className="mt-0.5 z-30 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[9px] uppercase tracking-wider border border-black shadow">
                      🔥 LAST CALL!
                    </span>
                  )}
                  {isCatchable && (
                    <button
                      type="button"
                      onClick={() => handleCatchColorClash(player.id)}
                      className="mt-0.5 z-30 px-2 py-0.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-black text-[9px] sm:text-[10px] uppercase tracking-wider border-2 border-white shadow-lg animate-bounce cursor-pointer leading-none"
                    >
                      🚨 CATCH (+2)
                    </button>
                  )}
                </div>
              );
            };

            const myAvatar = getColorClashAvatarById(myPlayer?.avatarId || selectedAvatarId);

            return (
              <>
                {/* ============================================================= */}
                {/* SEMI-CIRCLE Color Clash TABLE ARENA (SURROUNDING SEATS + OVAL BOARD)  */}
                {/* ============================================================= */}
                <div
                  className={`relative flex-1 min-h-0 w-full rounded-[28px] sm:rounded-[44px] px-2 py-1.5 sm:px-5 sm:py-3 flex flex-col justify-between overflow-hidden transition-all duration-500 ${
                    isClassic
                      ? 'bg-[radial-gradient(ellipse_at_center,#228b46_0%,#14532d_65%,#0a2e18_100%)] border-3 sm:border-4 border-[#e2c792] shadow-2xl'
                      : 'bg-[radial-gradient(ellipse_at_center,#ef231c_0%,#b80d14_58%,#590408_100%)] border-3 sm:border-4 border-amber-400 shadow-[0_0_40px_rgba(227,27,35,0.45)]'
                  }`}
                >
                  {/* Decorative Golden Semi-Circle Table Rim & Sweeping Arcs */}
                  <div
                    className={`pointer-events-none absolute inset-1.5 sm:inset-3 rounded-t-[140px] sm:rounded-t-[260px] rounded-b-[24px] sm:rounded-b-[40px] border-2 ${
                      isClassic
                        ? 'border-amber-200/30'
                        : 'border-amber-400/50 shadow-[inset_0_0_35px_rgba(255,213,0,0.25)]'
                    }`}
                  />

                  {/* Top Status Pill Bar: Current Color, Prominent Direction Banner & Bot Difficulty */}
                  <div className="relative z-30 w-full flex flex-wrap items-center justify-between gap-1.5 px-1 sm:px-3">
                    <div className="flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-slate-950/90 border border-amber-400/60 shadow">
                      <span className="text-[9px] sm:text-xs font-extrabold text-slate-200 uppercase">
                        Color:
                      </span>
                      <span
                        className={`px-2 py-0.2 rounded-full text-[9px] sm:text-xs font-black uppercase tracking-wider border border-black ${
                          activeState.currentColor === 'yellow'
                            ? 'bg-[#ffde00] text-slate-950'
                            : `${activeColorStyle.bg2d} text-white`
                        }`}
                      >
                        {activeColorStyle.name}
                      </span>
                    </div>

                    {/* Synced Anti-AFK Turn Timer Badge (Online & Wi-Fi) */}
                    {isOnlineActive &&
                      activeState.gameState === 'PLAYING' &&
                      Boolean(activeState.turnTimeLimit && activeState.turnTimeLimit > 0) &&
                      !activeState.players[activeState.currentTurn]?.isBot && (
                        <MultiplayerTurnTimerBadge
                          turnTimeLimit={activeState.turnTimeLimit}
                          turnRemainingMs={activeState.turnRemainingMs}
                          turnKey={`${activeState.roomId}-${activeState.currentTurn}-${activeState.discardPile.length}-${activeState.pendingDrawnCard?.card.id || ''}-${activeState.awaitingInitialColorFrom || ''}`}
                          isActive={true}
                          isMyTurn={
                            activeState.players[activeState.currentTurn]?.id === playerId ||
                            activeState.awaitingInitialColorFrom === playerId
                          }
                          activePlayerName={
                            activeState.players[activeState.currentTurn]?.name || 'Turn'
                          }
                          compact
                        />
                      )}

                    {/* Prominent Live Play Direction Pill */}
                    <div
                      className={`flex items-center gap-1.5 px-3 py-0.5 sm:py-1 rounded-full border-2 font-black text-[10px] sm:text-xs uppercase tracking-wider shadow-lg transition-all ${
                        activeState.direction === 1
                          ? 'bg-emerald-950/95 border-emerald-400 text-emerald-300 shadow-[0_0_15px_rgba(52,211,153,0.4)]'
                          : 'bg-amber-950/95 border-amber-400 text-amber-300 shadow-[0_0_15px_rgba(251,191,36,0.4)]'
                      }`}
                    >
                      {activeState.direction === 1 ? (
                        <>
                          <RotateCw
                            className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 animate-spin"
                            style={{ animationDuration: '3.5s' }}
                          />
                          <span>CLOCKWISE ↻</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw
                            className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 animate-spin"
                            style={{ animationDuration: '3.5s', animationDirection: 'reverse' }}
                          />
                          <span>ANTICLOCKWISE ↺</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* ========================================================= */}
                  {/* TOP SEMI-CIRCLE ARCH SEATS                                */}
                  {/* ========================================================= */}
                  {topArchSeats.length > 0 && (
                    <div className="relative z-20 w-full flex items-start justify-around sm:justify-center gap-2 sm:gap-6 md:gap-10 px-1 pt-0.5">
                      {topArchSeats.map((item, idx) =>
                        renderOpponentSeat(item, 'top', idx, topArchSeats.length)
                      )}
                    </div>
                  )}

                  {/* ========================================================= */}
                  {/* MIDDLE ROW: LEFT SEATS + CENTER OVAL TABLE + RIGHT SEATS  */}
                  {/* ========================================================= */}
                  <div className="relative z-20 flex-1 min-h-0 w-full flex items-center justify-between gap-1 sm:gap-4 my-0.5">
                    {/* Left Curve Seated Players (fixed safe width on mobile so center cards never overlap) */}
                    <div
                      className={`${
                        leftSeats.length > 0 || rightSeats.length > 0
                          ? 'w-[74px] sm:w-[114px]'
                          : 'w-0'
                      } flex flex-col items-center justify-around gap-1.5 sm:gap-3 shrink-0`}
                    >
                      {leftSeats.map(item => renderOpponentSeat(item, 'left'))}
                    </div>

                    {/* Central Card Pit with Non-Overlapping Top & Bottom Directional Flow Arcs */}
                    <div className="relative flex-1 min-w-0 max-w-xl mx-auto flex flex-col items-center justify-center py-0.5 sm:py-1">
                      {/* Soft Background Glow Behind Center Cards (Never Clips) */}
                      <div
                        className={`pointer-events-none absolute inset-x-0.5 sm:inset-x-1 inset-y-1.5 sm:inset-y-2 rounded-2xl sm:rounded-3xl transition-all duration-500 ${
                          isClassic
                            ? 'bg-[#175e33]/65 border border-[#e2c792]/50 shadow-[inset_0_0_25px_rgba(0,0,0,0.35)]'
                            : 'bg-[radial-gradient(ellipse_at_center,rgba(255,140,0,0.42)_0%,rgba(217,22,22,0.22)_58%,transparent_80%)]'
                        }`}
                      />

                      {/* ===================================================== */}
                      {/* TOP CURVED ANIMATED DIRECTIONAL ARROW ARC             */}
                      {/* Positioned cleanly ABOVE the Draw & Discard labels    */}
                      {/* ===================================================== */}
                      <div className="pointer-events-none relative z-10 w-28 sm:w-64 h-4 sm:h-7 flex items-center justify-center mb-0.5">
                        <svg
                          viewBox="0 0 240 34"
                          className="w-full h-full overflow-visible drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                        >
                          <path
                            d="M 18 28 Q 120 2 222 28"
                            fill="none"
                            stroke={activeState.direction === 1 ? '#fde047' : '#38bdf8'}
                            strokeWidth="4.5"
                            strokeDasharray="16 10"
                            strokeLinecap="round"
                            style={{
                              animation:
                                activeState.direction === 1
                                  ? 'colorClashOrbitDashCW 1.2s linear infinite'
                                  : 'colorClashOrbitDashCCW 1.2s linear infinite',
                            }}
                          />
                          {activeState.direction === 1 ? (
                            <>
                              {/* Clockwise Top Arrowheads pointing Right (Left Seat -> Top Seat -> Right Seat) */}
                              <polygon
                                points="132,14 114,6 117,22"
                                fill="#fde047"
                                stroke="#000"
                                strokeWidth="2"
                              />
                              <polygon
                                points="228,30 209,18 214,33"
                                fill="#fde047"
                                stroke="#000"
                                strokeWidth="2"
                              />
                            </>
                          ) : (
                            <>
                              {/* Anticlockwise Top Arrowheads pointing Left (Right Seat -> Top Seat -> Left Seat) */}
                              <polygon
                                points="108,14 126,6 123,22"
                                fill="#38bdf8"
                                stroke="#000"
                                strokeWidth="2"
                              />
                              <polygon
                                points="12,30 31,18 26,33"
                                fill="#38bdf8"
                                stroke="#000"
                                strokeWidth="2"
                              />
                            </>
                          )}
                        </svg>
                      </div>

                      {/* ===================================================== */}
                      {/* DRAW PILE & TOP DISCARD PILE (100% UNCLIPPED)         */}
                      {/* ===================================================== */}
                      <div className="relative z-20 flex items-start justify-center gap-2 sm:gap-9 px-0.5 sm:px-1">
                        {/* DRAW PILE WITH EASY-CLICK "DRAW 1" BUTTON DIRECTLY BELOW THE DECK */}
                        <div className="flex flex-col items-center">
                          <span className="text-[9px] sm:text-xs font-black uppercase tracking-wider text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] mb-0.5 whitespace-nowrap">
                            Draw ({activeState.deckCount})
                          </span>
                          <ColorClashCardBack
                            size="table"
                            visualTheme={visualTheme}
                            isDeckStack={true}
                            interactive={isMyTurn && !activeState.pendingDrawnCard}
                            onClick={handleDrawCard}
                          />
                          <button
                            type="button"
                            onClick={handleDrawCard}
                            disabled={!isMyTurn || Boolean(activeState.pendingDrawnCard)}
                            className={`mt-1 px-2 py-0.5 sm:px-4 sm:py-1.5 rounded-full font-black text-[9px] sm:text-xs uppercase tracking-wider border-2 transition flex items-center justify-center gap-0.5 sm:gap-1 shadow-lg whitespace-nowrap ${
                              isMyTurn && !activeState.pendingDrawnCard
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-black cursor-pointer active:scale-95 ring-2 ring-white/80'
                                : 'bg-slate-950/90 text-slate-200 border-white/30 cursor-not-allowed'
                            }`}
                          >
                            <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
                            <span>Draw 1</span>
                          </button>
                        </div>

                        {/* DISCARD PILE */}
                        <div className="flex flex-col items-center min-w-0">
                          <span
                            className="text-[9px] sm:text-xs font-black uppercase tracking-wider text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] mb-0.5 max-w-[74px] sm:max-w-none truncate text-center"
                            title={`Discard (${topDiscard?.label || 'None'})`}
                          >
                            <span className="sm:hidden">{topDiscard?.label || 'Discard'}</span>
                            <span className="hidden sm:inline">
                              Discard ({topDiscard?.label || 'None'})
                            </span>
                          </span>
                          <div data-card-target="cc-discard" className="relative flex items-center justify-center">
                            {!isClassic &&
                              previousDiscards.map((prevCard, idx) => (
                                <div
                                  key={prevCard.id}
                                  className="pointer-events-none absolute opacity-75"
                                  style={{
                                    transform: `rotate(${(idx - 1) * 12}deg) translate(${
                                      (idx - 1) * 3
                                    }px, ${idx * 2}px)`,
                                  }}
                                >
                                  <ColorClashCardView
                                    card={prevCard}
                                    size="table"
                                    playable={false}
                                    visualTheme={visualTheme}
                                  />
                                </div>
                              ))}

                            {(() => {
                              const visibleTopDiscard =
                                colorClashInTransit && colorClashInTransit.cardId === topDiscard?.id
                                  ? colorClashInTransit.previousTopCard
                                  : topDiscard;
                              if (!visibleTopDiscard) {
                                return (
                                  <div className="w-[52px] h-[78px] sm:w-20 sm:h-30 rounded-lg sm:rounded-xl border-2 border-dashed border-white/40 flex items-center justify-center text-[10px] sm:text-xs text-white/70">
                                    Empty
                                  </div>
                                );
                              }
                              return (
                                <div key={visibleTopDiscard.id} className="relative z-10">
                                  <ColorClashCardView
                                    card={visibleTopDiscard}
                                    size="table"
                                    playable={false}
                                    animateSlam={false}
                                    visualTheme={visualTheme}
                                  />
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </div>

                      {/* ===================================================== */}
                      {/* BOTTOM CURVED ANIMATED DIRECTIONAL ARROW ARC          */}
                      {/* Positioned cleanly BELOW the Draw 1 & Discard cards   */}
                      {/* ===================================================== */}
                      <div className="pointer-events-none relative z-10 w-28 sm:w-64 h-4 sm:h-7 flex items-center justify-center mt-0.5">
                        <svg
                          viewBox="0 0 240 34"
                          className="w-full h-full overflow-visible drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                        >
                          <path
                            d="M 222 6 Q 120 32 18 6"
                            fill="none"
                            stroke={activeState.direction === 1 ? '#fde047' : '#38bdf8'}
                            strokeWidth="4.5"
                            strokeDasharray="16 10"
                            strokeLinecap="round"
                            style={{
                              animation:
                                activeState.direction === 1
                                  ? 'colorClashOrbitDashCW 1.2s linear infinite'
                                  : 'colorClashOrbitDashCCW 1.2s linear infinite',
                            }}
                          />
                          {activeState.direction === 1 ? (
                            <>
                              {/* Clockwise Bottom Arrowheads pointing Left (Right Seat -> You -> Left Seat) */}
                              <polygon
                                points="108,20 126,12 123,28"
                                fill="#fde047"
                                stroke="#000"
                                strokeWidth="2"
                              />
                              <polygon
                                points="12,4 31,16 26,1"
                                fill="#fde047"
                                stroke="#000"
                                strokeWidth="2"
                              />
                            </>
                          ) : (
                            <>
                              {/* Anticlockwise Bottom Arrowheads pointing Right (Left Seat -> You -> Right Seat) */}
                              <polygon
                                points="132,20 114,12 117,28"
                                fill="#38bdf8"
                                stroke="#000"
                                strokeWidth="2"
                              />
                              <polygon
                                points="228,4 209,16 214,1"
                                fill="#38bdf8"
                                stroke="#000"
                                strokeWidth="2"
                              />
                            </>
                          )}
                        </svg>
                      </div>
                    </div>

                    {/* Right Curve Seated Players (symmetric width with left column so center cards never overlap) */}
                    <div
                      className={`${
                        leftSeats.length > 0 || rightSeats.length > 0
                          ? 'w-[74px] sm:w-[114px]'
                          : 'w-0'
                      } flex flex-col items-center justify-around gap-1.5 sm:gap-3 shrink-0`}
                    >
                      {rightSeats.map(item => renderOpponentSeat(item, 'right'))}
                    </div>
                  </div>

                  {/* ========================================================= */}
                  {/* DRAWING LOOP PROMPT OR COMPACT ACTION STATUS BANNER       */}
                  {/* ========================================================= */}
                  <div className="relative z-30 w-full flex justify-center">
                    {activeState.pendingDrawnCard &&
                    activeState.pendingDrawnCard.playerId === playerId ? (
                      <div className="w-full max-w-md px-3 py-1 rounded-xl bg-slate-950 border-2 border-amber-400 shadow-2xl flex items-center justify-between gap-2">
                        <div className="text-left min-w-0">
                          <div className="text-[9px] font-black uppercase text-amber-400">
                            Drew Matching Card:
                          </div>
                          <div className="text-xs font-extrabold text-white truncate">
                            {activeState.pendingDrawnCard.card.label}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCardClick(activeState.pendingDrawnCard!.card)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-[10px] sm:text-xs uppercase border border-black shadow cursor-pointer"
                          >
                            Play Now
                          </button>
                          <button
                            type="button"
                            onClick={handleKeepDrawnCard}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-[10px] sm:text-xs uppercase border border-slate-500 cursor-pointer"
                          >
                            Keep
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full max-w-lg px-3 py-0.5 sm:py-1 rounded-full bg-slate-950/85 border border-amber-300/40 text-center shadow">
                        <p className="text-[10px] sm:text-xs font-extrabold text-amber-100 truncate">
                          {activeState.lastActionText}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* ============================================================= */}
                {/* 3. HUMAN PLAYER SEAT AT BOTTOM CENTER ("YOU" + ANIMATED AVATAR)*/}
                {/* ============================================================= */}
                <div
                  data-card-seat={playerId}
                  className={`relative w-full shrink-0 rounded-2xl sm:rounded-3xl px-2.5 py-1.5 sm:p-2.5 transition-all z-20 ${
                    isClassic
                      ? isMyTurn
                        ? 'bg-[#f8fafc] text-slate-950 border-3 sm:border-4 border-amber-400 shadow-2xl'
                        : 'bg-[#e2e8f0] text-slate-900 border-2 border-slate-400 shadow-lg'
                      : isMyTurn
                      ? 'bg-gradient-to-b from-slate-900/95 to-slate-950 border-2 sm:border-3 border-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.45)]'
                      : 'bg-slate-900/90 border-2 border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                    <div className="flex items-center gap-2">
                      {/* Human Player's Chosen Animated Character Avatar + "You" Pill */}
                      <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0a1936] border-2 border-amber-400 shadow-md">
                        <img
                          src={myAvatar.imageUrl}
                          alt={myPlayer?.name || playerName}
                          className="w-6 h-6 sm:w-7 sm:h-7 rounded-full object-cover border border-amber-300 animate-char-3d"
                        />
                        <span className="font-black text-xs sm:text-sm text-white tracking-wide">
                          You ({myPlayer?.name || playerName})
                        </span>
                      </div>
                      <span
                        className={`font-extrabold text-xs sm:text-sm ${
                          isClassic ? 'text-slate-800' : 'text-amber-300'
                        }`}
                      >
                        • {myPlayer?.hand.length || 0} Cards
                      </span>
                      {myPlayer?.calledColorClash && myPlayer.hand.length === 1 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] border border-black">
                          🔥 LAST CALL SAFE!
                        </span>
                      )}
                    </div>

              {/* Last Call Button, Catch Button, Sort Hand & Turn Helper Right in Bottom In-Hand Section */}
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Easy-Click Last Call Button right in the bottom hand bar */}
                <button
                  type="button"
                  onClick={handleShoutColorClash}
                  disabled={!canPressColorClashButton}
                  className={`px-3 sm:px-4 py-1 rounded-full font-black text-[10px] sm:text-xs uppercase tracking-wider transition-all flex items-center gap-1 shadow-md ${
                    canPressColorClashButton
                      ? 'bg-gradient-to-r from-red-600 via-amber-400 to-orange-500 text-slate-950 border-2 border-white shadow-[0_0_20px_rgba(239,68,68,0.95)] animate-bounce cursor-pointer'
                      : isClassic
                      ? 'bg-slate-200 text-slate-500 border border-slate-400 cursor-not-allowed'
                      : 'bg-slate-800/90 text-slate-300 border border-slate-600 cursor-not-allowed'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    {myColorClashGraceRemainingMs > 0
                      ? `Last Call (${(myColorClashGraceRemainingMs / 1000).toFixed(1)}s)`
                      : myPlayer?.calledColorClash
                      ? 'Last Call ✓'
                      : 'Last Call'}
                  </span>
                </button>

                {catchablePlayers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleCatchColorClash(catchablePlayers[0].id)}
                    className="px-2.5 sm:px-3 py-1 rounded-full bg-red-600 hover:bg-red-500 text-white font-black text-[10px] sm:text-xs uppercase tracking-wider border-2 border-amber-300 shadow-lg animate-bounce cursor-pointer flex items-center gap-1"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>CATCH {catchablePlayers[0].name.toUpperCase()}!</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setSortByColor(prev => !prev);
                  }}
                  className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[10px] sm:text-xs font-extrabold flex items-center gap-1 border cursor-pointer ${
                    isClassic
                      ? 'bg-slate-200 hover:bg-slate-300 text-slate-900 border-slate-400'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                  }`}
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>{sortByColor ? 'Sorted' : 'Sort'}</span>
                </button>

                {/* Chat & 2D/3D Emoji Button right beside In-Hand Cards */}
                <InGameChatBox
                  messages={activeState.chat || []}
                  onSendMessage={handleSendColorClashMessage}
                  myPlayerId={playerId}
                  myPlayerName={playerName || 'You'}
                  isClassic={isClassic}
                  gameTitle="Color Clash Chat"
                />

                {isMyTurn ? (
                  playableCardCount > 0 ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-black text-[10px] sm:text-xs uppercase tracking-wide border border-black shadow">
                      👉 Your Turn! Tap a Card ({playableCardCount})
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] sm:text-xs uppercase tracking-wide border border-black shadow animate-pulse">
                      👉 Tap &ldquo;Draw 1&rdquo; Above!
                    </span>
                  )
                ) : (
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-extrabold text-[10px] sm:text-xs ${
                      isClassic
                        ? 'bg-slate-300 text-slate-800'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {displayedTurnPlayer?.name || 'Opponent'}&apos;s Turn...
                  </span>
                )}
              </div>
            </div>

            {/* Human Player's Face-Up In-Hand Cards (Horizontal Scrollable Fan on Mobile/Tablet/Laptop) */}
            <div className="flex items-center justify-start sm:justify-center gap-1.5 sm:gap-2.5 overflow-x-auto py-1.5 sm:py-2 px-1.5">
              {displayedHand.map(card => {
                const legal = canPlayColorClashCard(
                  card,
                  topDiscard,
                  activeState.currentColor,
                  myPlayer?.hand || []
                );
                const isPendingDrawn =
                  activeState.pendingDrawnCard?.playerId === playerId &&
                  activeState.pendingDrawnCard.card.id === card.id;

                return (
                  <div key={card.id} data-hand-card={card.id} className="shrink-0">
                    <ColorClashCardView
                      card={card}
                      size="md"
                      playable={isMyTurn && legal}
                      disabled={!isMyTurn || !legal}
                      highlight={isPendingDrawn}
                      showHelperLabel={true}
                      visualTheme={visualTheme}
                      onClick={() => handleCardClick(card)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
              </>
            );
          })()}
        </main>
      )}

      {/* ===================================================================== */}
      {/* WILD COLOR PICKER MODAL                                               */}
      {/* ===================================================================== */}
      {(pendingWildCard !== null ||
        activeState.awaitingInitialColorFrom === playerId) && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border-4 border-amber-400 p-6 text-center shadow-2xl">
            <h3 className="text-2xl sm:text-3xl font-black text-amber-400 tracking-wide mb-1">
              CHOOSE NEXT COLOR
            </h3>
            <p className="text-xs sm:text-sm text-slate-200 mb-5 font-semibold">
              {pendingWildCard
                ? `Tap a color below for your ${pendingWildCard.label}:`
                : 'The first flipped card is a Wild! Tap the starting color:'}
            </p>

            <div className="grid grid-cols-2 gap-3.5 mb-4">
              {COLOR_CLASH_COLORS.map(col => {
                const st = COLOR_STYLES[col];
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => {
                      if (pendingWildCard) {
                        executePlayCard(pendingWildCard.id, col);
                      } else {
                        handleSelectInitialWildColor(col);
                      }
                    }}
                    className={`py-5 rounded-2xl ${st.bg2d} hover:opacity-95 ${
                      col === 'yellow' ? 'text-slate-950' : 'text-white'
                    } font-black text-xl uppercase tracking-wider border-3 border-white shadow-xl transition transform hover:scale-105 active:scale-95 cursor-pointer`}
                  >
                    {st.name}
                  </button>
                );
              })}
            </div>

            {pendingWildCard && (
              <button
                type="button"
                onClick={() => setPendingWildCard(null)}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-bold cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* GAME OVER VICTORY MODAL                                               */}
      {/* ===================================================================== */}
      {activeState.gameState === 'GAME_OVER' && activeState.winner && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border-4 border-amber-400 p-6 text-center shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-400/20 border-2 border-amber-400 flex items-center justify-center mx-auto mb-3">
              <Trophy className="w-9 h-9 text-amber-400" />
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-amber-400 tracking-wide">
              {activeState.winner.id === playerId
                ? 'YOU WON COLOR CLASH!'
                : `${activeState.winner.name.toUpperCase()} WINS!`}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 mt-1 mb-4">
              {activeState.winner.name} played all their cards and earned{' '}
              <strong className="text-emerald-400">+{activeState.roundPointsWon} points</strong>!
            </p>

            <div className="bg-slate-950 rounded-2xl p-3.5 border border-slate-800 mb-5 text-left space-y-1.5 max-h-48 overflow-y-auto">
              <div className="text-[11px] font-bold uppercase text-slate-400 mb-1">
                Match Standings
              </div>
              {[...activeState.players]
                .sort((a, b) => b.score - a.score)
                .map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-900 text-xs sm:text-sm"
                  >
                    <span className="font-bold text-white">
                      #{idx + 1} {p.name} {p.id === activeState.winner?.id ? '🏆' : ''}
                    </span>
                    <span className="font-mono font-black text-amber-400">
                      {p.score} pts ({p.hand.length} left)
                    </span>
                  </div>
                ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleRematch}
                className="flex-1 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isOnlineActive) {
                    handleLeaveOnlineRoom();
                  } else {
                    setLocalState(prev => ({ ...prev, gameState: 'LOBBY' }));
                  }
                }}
                className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ONLINE ROOM CHAT DRAWER                                               */}
      {/* ===================================================================== */}
      {isOnlineActive && isChatOpen && (
        <div className="fixed bottom-4 right-4 z-40 w-80 sm:w-96 rounded-2xl bg-slate-900 border-2 border-sky-400 shadow-2xl overflow-hidden flex flex-col max-h-[420px]">
          <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-black uppercase text-sky-400">
              Room #{onlineRoom.roomId} Chat
            </span>
            <button
              type="button"
              onClick={() => setIsChatOpen(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 p-3 space-y-2 overflow-y-auto max-h-64 bg-slate-950/80">
            {onlineRoom.chat.map(msg => (
              <div key={msg.id} className="text-xs">
                <span className="font-bold text-amber-400">{msg.senderName}: </span>
                <span className="text-slate-200">{msg.text}</span>
              </div>
            ))}
          </div>
          <form onSubmit={handleSendChat} className="p-2 bg-slate-900 flex gap-1.5">
            <input
              type="text"
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              placeholder="Send a message..."
              maxLength={120}
              className="flex-1 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* Color Clash RULES MODAL                                                       */}
      {/* ===================================================================== */}
      {isRulesOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border-2 border-amber-400 p-6 text-slate-100 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <h3 className="text-xl sm:text-2xl font-black text-amber-400">
                HOW TO PLAY COLOR CLASH (EASY GUIDE)
              </h3>
              <button
                type="button"
                onClick={() => setIsRulesOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs sm:text-sm leading-relaxed">
              <div className="w-full rounded-2xl border border-slate-700 mb-2 overflow-hidden">
                <GameLogoBanner
                  game="COLOR_CLASH"
                  visualTheme={visualTheme}
                  alt="Color Clash Logo"
                  className="h-36"
                  zoomOnGroupHover={false}
                />
              </div>
              <p>
                <strong className="text-amber-300">Goal:</strong> Be the first player to play all 7 cards from your hand!
              </p>
              <p>
                <strong className="text-emerald-300">On Your Turn:</strong> Tap any card in your hand that matches the <strong>Current Color</strong> or <strong>Number/Symbol</strong> of the Top Discard card. In 2D Classic Mode, matching cards are clearly labeled with <strong>&ldquo;✓ Play&rdquo;</strong>!
              </p>
              <ul className="list-disc list-inside space-y-1.5 text-slate-200">
                <li>
                  <strong>No Matching Card?</strong> Tap the <strong>Draw 1</strong> button. If the card you draw matches, you can click <strong>Play Now</strong> or <strong>Keep</strong>.
                </li>
                <li>
                  <strong>Skip (⊘):</strong> Skips the next player&apos;s turn.
                </li>
                <li>
                  <strong>Reverse (⇄):</strong> Reverses the direction of play (acts like a Skip in a 2-player game).
                </li>
                <li>
                  <strong>Draw Two (+2):</strong> Next player draws 2 cards and misses their turn.
                </li>
                <li>
                  <strong>Wild:</strong> Lets you choose the next color (Red, Yellow, Green, or Blue).
                </li>
                <li>
                  <strong>Wild Draw Four (+4):</strong> Choose the next color and force the next player to draw 4 cards. (Only playable when you have no cards of the current active color.)
                </li>
                <li>
                  <strong className="text-red-400">Call &ldquo;Last Call&rdquo;:</strong> When you have 1 card left, press the <strong>Last Call</strong> button within 2 seconds, or another player can click <strong>CATCH!</strong> to make you draw 2 penalty cards!
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SINGLE COMPREHENSIVE SETTINGS MODAL (MATCHES OTHER GAMES)             */}
      {/* ===================================================================== */}
      {isSettingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setIsSettingsOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className={`w-full max-w-md p-5 sm:p-6 animate-pop ${
              isClassic
                ? 'bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-100'
                : 'bg-white border-4 border-slate-950 rounded-3xl comic-shadow-lg text-slate-950'
            }`}
          >
            <div
              className={`flex items-center justify-between pb-3 mb-4 ${
                isClassic ? 'border-b border-slate-800' : 'border-b-3 border-slate-950'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow">
                  <Settings className="w-4 h-4" />
                </div>
                <h3
                  className={
                    isClassic
                      ? 'font-extrabold text-lg text-white'
                      : 'font-comic text-2xl text-slate-950'
                  }
                >
                  COLOR CLASH SETTINGS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="p-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                title="Close Settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {/* 1. Theme Switcher (2D Classic vs 3D Comic) */}
              <div
                className={`p-3 rounded-2xl ${
                  isClassic
                    ? 'bg-slate-800/90 border border-slate-700'
                    : 'bg-amber-50 border-2 border-slate-950'
                }`}
              >
                <div className="text-xs font-extrabold uppercase tracking-wider mb-2 opacity-80">
                  Visual Theme (2D Classic vs 3D Comic)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      onChangeVisualTheme('classic');
                    }}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      isClassic
                        ? 'bg-emerald-500 text-slate-950 shadow-md ring-2 ring-emerald-300'
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300 border border-slate-400'
                    }`}
                  >
                    <Eye className="w-4 h-4" />
                    <span>2D Classic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      onChangeVisualTheme('comic');
                    }}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      !isClassic
                        ? 'bg-amber-400 text-slate-950 border-2 border-slate-950 font-black comic-shadow-sm'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>3D Comic</span>
                  </button>
                </div>
              </div>

              {/* 2. Sound Effects Toggle */}
              <button
                type="button"
                onClick={onToggleSfx}
                className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-slate-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {sfxEnabled ? (
                    <Volume2 className="w-5 h-5 text-emerald-500" />
                  ) : (
                    <VolumeX className="w-5 h-5 text-rose-500" />
                  )}
                  <span className="font-bold text-sm">Sound Effects (SFX)</span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                    sfxEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 text-rose-500'
                  }`}
                >
                  {sfxEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* 2b. In-Game Chat Toggle */}
              {!isPlatformChatLocked && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setChatEnabled(!chatEnabled);
                }}
                className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-slate-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {chatEnabled ? (
                    <MessageSquare className="w-5 h-5 text-emerald-500" />
                  ) : (
                    <MessageSquareOff className="w-5 h-5 text-rose-500" />
                  )}
                  <span className="font-bold text-sm">In-Game Chat &amp; Emojis</span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                    chatEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500/20 text-rose-500'
                  }`}
                >
                  {chatEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
              )}

              {/* 3. How to Play / Rules */}
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  setIsRulesOpen(true);
                }}
                className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300'
                    : 'bg-amber-100 hover:bg-amber-200 border-2 border-slate-950 text-slate-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <HelpCircle className="w-5 h-5" />
                  <span className="font-bold text-sm">How to Play &amp; Card Guide</span>
                </div>
                <span className="text-xs font-bold underline">View Rules</span>
              </button>

              {/* 4. Room Chat (when in an Online Multiplayer Room) */}
              {isOnlineActive && (
                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsOpen(false);
                    setIsChatOpen(true);
                  }}
                  className={`w-full p-3 rounded-2xl flex items-center justify-between cursor-pointer transition ${
                    isClassic
                      ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300'
                      : 'bg-sky-100 hover:bg-sky-200 border-2 border-slate-950 text-slate-950'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="w-5 h-5" />
                    <span className="font-bold text-sm">Online Room Chat</span>
                  </div>
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-sky-400 text-slate-950">
                    {activeState.chat.length} msgs
                  </span>
                </button>
              )}

              {/* 5. Share / APK Install */}
              {onOpenShareModal && (
                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsOpen(false);
                    onOpenShareModal();
                  }}
                  className="w-full p-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-slate-950 font-extrabold text-sm flex items-center justify-between cursor-pointer shadow"
                >
                  <div className="flex items-center gap-2.5">
                    <Share2 className="w-5 h-5" />
                    <span>Share Link / Install APK</span>
                  </div>
                  <span className="text-xs font-black uppercase bg-black/15 px-2 py-0.5 rounded">
                    4-in-1
                  </span>
                </button>
              )}

              {/* 6. Active Match Controls (Resume, Save & Exit, Restart & Color Clash Lobby) */}
              {isInMatch && (
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setIsSettingsOpen(false);
                    }}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-300 hover:to-teal-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider border-2 border-slate-950 shadow flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>Resume Match</span>
                  </button>

                  {!isOnlineActive && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setIsSettingsOpen(false);
                        handleSaveAndExitColorClash();
                      }}
                      className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider border-2 border-slate-950 shadow flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>Save &amp; Exit (Resume Later)</span>
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        handleRematch();
                      }}
                      className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Restart Match</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        if (isOnlineActive) {
                          handleLeaveOnlineRoom();
                        } else {
                          handleSaveAndExitColorClash();
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Color Clash Lobby</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 7. Back to Games Hub */}
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  if (isOnlineActive) {
                    handleLeaveOnlineRoom();
                  } else if (isInMatch) {
                    handleSaveAndExitColorClash();
                  }
                  onBackToHub();
                }}
                className={`w-full py-3 rounded-2xl flex items-center justify-center gap-2 font-extrabold text-sm cursor-pointer transition ${
                  isClassic
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
                    : 'bg-slate-950 hover:bg-slate-800 text-amber-400 border-2 border-slate-950'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>BACK TO GAMES HUB</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause, Save & Exit, and Multiplayer Bot Overtake Modal */}
      <GamePauseSaveModal
        isOpen={isPaused}
        gameTitle="Color Clash"
        isMultiplayer={isOnlineActive}
        isClassic={isClassic}
        onResume={() => setIsPaused(false)}
        onSaveAndExit={!isOnlineActive ? handleSaveAndExitColorClash : undefined}
        onAbandonOrLeave={() => {
          setIsPaused(false);
          if (isOnlineActive) {
            handleLeaveOnlineRoom();
            showToast('Left multiplayer room — AI Bot took over your seat!');
          } else {
            clearSoloGameState('COLOR_CLASH');
            setSavedColorClashGame(null);
            setPendingWildCard(null);
            setLocalState(prev => ({ ...prev, gameState: 'LOBBY' }));
          }
        }}
        onRestart={handleRematch}
      />

      <FlyingCardOverlay flights={colorClashFlights} />
      <TableEmoteOverlay activeGame="COLOR_CLASH" showEmoteButton={isInMatch && !isPaused} />
    </div>
  );
};
