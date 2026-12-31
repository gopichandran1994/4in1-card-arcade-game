import React from 'react';
import { BoardCell, Card, ChipColor, ThemeId } from '../types/game';
import { Star } from 'lucide-react';
import {
  CornerMedallionSvg,
  RoyalCharacterPortrait,
  SuitSymbolSvg,
} from './RoyalCardArt';

interface GameBoardProps {
  board: BoardCell[][];
  onCellClick: (row: number, col: number) => void;
  selectedCard: Card | null;
  playableSpaces: { row: number; col: number; action: 'place' | 'remove' }[];
  latestMove: {
    row: number;
    col: number;
    playerColor: ChipColor;
    action: string;
    removedChipColor?: ChipColor | null;
    boardCardLabel?: string;
    coordLabel?: string;
  } | null;
  theme: ThemeId;
  visualTheme?: 'classic' | 'comic';
  hiddenLandingCoord?: { row: number; col: number } | null;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  board,
  onCellClick,
  selectedCard,
  playableSpaces,
  latestMove,
  visualTheme = 'comic',
  hiddenLandingCoord = null,
}) => {
  const isClassic = visualTheme === 'classic';

  const getPlayableAction = (r: number, c: number) =>
    playableSpaces.find(sp => sp.row === r && sp.col === c);

  const isLastMove = (r: number, c: number) =>
    latestMove !== null && latestMove.row === r && latestMove.col === c;

  const chipPalette: Record<
    ChipColor,
    { bg: string; border: string; classicBg: string }
  > = {
    blue: {
      bg: 'bg-gradient-to-b from-sky-400 via-blue-600 to-blue-950',
      border: 'border-sky-200',
      classicBg: 'bg-blue-700 border-white',
    },
    green: {
      bg: 'bg-gradient-to-b from-emerald-400 via-green-600 to-green-950',
      border: 'border-emerald-200',
      classicBg: 'bg-emerald-700 border-white',
    },
    red: {
      bg: 'bg-gradient-to-b from-rose-400 via-red-600 to-red-950',
      border: 'border-rose-200',
      classicBg: 'bg-red-700 border-white',
    },
    amber: {
      bg: 'bg-gradient-to-b from-amber-300 via-amber-500 to-amber-900',
      border: 'border-amber-100',
      classicBg: 'bg-amber-600 border-white',
    },
    purple: {
      bg: 'bg-gradient-to-b from-purple-400 via-purple-600 to-purple-950',
      border: 'border-purple-200',
      classicBg: 'bg-purple-700 border-white',
    },
  };

  return (
    <div className="w-full max-w-[min(100vw,calc((100dvh-260px)*0.8))] sm:max-w-[min(620px,calc((100dvh-260px)*0.8))] md:max-w-[min(760px,calc((100dvh-32px)*0.82))] mx-auto px-0.5 sm:px-1.5 flex items-center justify-center">
      {/* Board Frame: Edge-to-Edge Enlarged 5-in-a-Row Board */}
      <div
        className={`w-full p-1 sm:p-2 relative ${
          isClassic
            ? 'bg-[#e6dec8] rounded-xl border-2 border-[#b5a47e] shadow-xl'
            : 'bg-gradient-to-b from-[#f9ecd2] via-[#ebd4a7] to-[#d6b472] rounded-2xl border-2 sm:border-3 border-[#8c6727] border-b-[6px] shadow-[0_12px_30px_rgba(0,0,0,0.65)]'
        }`}
      >
        <div className="grid grid-cols-10 gap-[2px] sm:gap-[3px] w-full">
          {board.map((row, rIdx) =>
            row.map((cell, cIdx) => {
              const playable = getPlayableAction(rIdx, cIdx);
              const isValid = Boolean(playable);
              const isRecent = isLastMove(rIdx, cIdx);
              const isRecentRemoval = isRecent && latestMove?.action === 'remove';
              const card = cell.card;
              const isRedSuit = card?.isRed || false;
              const isRoyal = card?.rank === 'K' || card?.rank === 'Q';
              const isRemoving =
                (selectedCard?.jackType === 'ONE_EYED' || playable?.action === 'remove') &&
                isValid;

              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  data-board-cell={`${rIdx}-${cIdx}`}
                  type="button"
                  disabled={!isValid}
                  onClick={() => onCellClick(rIdx, cIdx)}
                  className={`
                    relative aspect-[10/13.4] sm:aspect-[10/12.4] md:aspect-[10/11.4] p-[1px] sm:p-0.5
                    flex flex-col items-center justify-between select-none overflow-hidden
                    ${
                      isClassic
                        ? /* CLASSIC MODE: Crisp Ivory Card Tile */
                          `rounded-[4px] sm:rounded-md ${
                            cell.isCorner
                              ? 'bg-[#f7f0dc] border border-[#c7b693]'
                              : isValid
                              ? isRemoving
                                ? 'bg-red-100 border-2 border-red-600 z-10 cursor-pointer ring-2 ring-red-400'
                                : 'bg-amber-100 border-2 border-emerald-700 z-10 cursor-pointer ring-2 ring-amber-400'
                              : 'bg-[#fffdf7] border border-[#d6c9ae] shadow-[0_1px_1px_rgba(0,0,0,0.12)]'
                          }`
                        : /* COMIC 3D MODE: 3D Extruded Bevelled Card Tile */
                          `rounded-[5px] sm:rounded-lg transition-all duration-150 ${
                            cell.isCorner
                              ? 'bg-gradient-to-b from-[#fffaf0] to-[#eedcb9] border border-[#c4a76d] border-b-[3px] border-b-[#8c6b32]'
                              : isValid
                              ? isRemoving
                                ? 'bg-gradient-to-b from-red-200 to-red-400 border-2 border-red-700 border-b-[4px] shadow-lg scale-[1.04] z-10 cursor-pointer'
                                : 'bg-gradient-to-b from-cyan-100 via-sky-200 to-blue-300 border-2 border-blue-900 border-b-[4px] shadow-lg scale-[1.04] z-10 cursor-pointer ring-2 ring-amber-300'
                              : 'bg-gradient-to-b from-[#ffffff] via-[#fdf9ee] to-[#efe2c4] border border-[#d4c3a1] border-b-[3px] sm:border-b-[4px] border-b-[#96815b] shadow-xs'
                          }`
                    }
                    ${
                      isRecentRemoval
                        ? 'ring-3 ring-red-600 bg-red-100 z-30 shadow-[0_0_18px_rgba(220,38,38,0.9)] animate-pulse'
                        : isRecent
                        ? 'ring-2 ring-sky-500 bg-sky-100/90 z-10'
                        : ''
                    }
                    ${!isValid ? 'cursor-default' : ''}
                  `}
                >
                  {/* ========================================================== */}
                  {/* LARGE, EYE-FRIENDLY 5-IN-A-ROW BOARD CELL ARTWORK      */}
                  {/* ========================================================== */}
                  {cell.isCorner ? (
                    <div className="w-full h-full flex items-center justify-center p-0.5 sm:p-1">
                      <CornerMedallionSvg className="w-full h-full drop-shadow-xs" />
                    </div>
                  ) : card ? (
                    isRoyal ? (
                      /* KING & QUEEN CELLS: Centered Bold "K♥" / "Q♠" at Top + Clear Portrait Below */
                      <div className="relative w-full h-full flex flex-col items-center justify-between pt-[1px] sm:pt-0.5">
                        <div className="relative z-10 flex items-center justify-center gap-[1px] leading-none">
                          <span
                            className={`font-sans font-black text-[11px] xs:text-[13px] sm:text-base lg:text-lg leading-none tracking-tight ${
                              isRedSuit ? 'text-[#d92638]' : 'text-[#1e293b]'
                            }`}
                          >
                            {card.rank}
                          </span>
                          <SuitSymbolSvg
                            suitCode={card.suitCode}
                            className="w-2.5 h-2.5 xs:w-3 xs:h-3 sm:w-3.5 sm:h-3.5 shrink-0"
                          />
                        </div>

                        <div className="w-full flex-1 min-h-0 flex items-end justify-center overflow-hidden pointer-events-none px-[1px]">
                          <RoyalCharacterPortrait
                            rank={card.rank as 'K' | 'Q'}
                            suitCode={card.suitCode}
                            is3D={!isClassic}
                            className="w-full h-full object-contain object-bottom"
                          />
                        </div>
                      </div>
                    ) : (
                      /* NUMBER & ACE CELLS (2..10, A): Large Bold Centered Rank on Top + Single Large Suit Below */
                      <div className="w-full h-full flex flex-col items-center justify-between py-[2px] sm:py-1">
                        <span
                          className={`font-sans font-black text-[13px] xs:text-[15px] sm:text-lg lg:text-xl leading-none tracking-tight ${
                            isRedSuit ? 'text-[#d92638]' : 'text-[#1e293b]'
                          } ${!isClassic ? 'drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]' : ''}`}
                        >
                          {card.rank}
                        </span>

                        <div className="flex-1 flex items-center justify-center w-full">
                          <SuitSymbolSvg
                            suitCode={card.suitCode}
                            className={`w-4 h-4 xs:w-[18px] xs:h-[18px] sm:w-6 sm:h-6 lg:w-7 lg:h-7 ${
                              !isClassic ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.22)]' : ''
                            }`}
                          />
                        </div>
                      </div>
                    )
                  ) : null}

                  {/* Target Highlight Overlay when a matching card in hand is selected */}
                  {isValid && !cell.chip && (
                    <div
                      className={`absolute inset-0 rounded-[4px] sm:rounded-lg pointer-events-none border-2 ${
                        isClassic
                          ? 'border-emerald-700 bg-amber-300/25'
                          : 'border-amber-400 bg-sky-400/25 animate-pulse'
                      }`}
                    />
                  )}

                  {/* Placed Chip (Flat Casino Token in Classic vs 3D Slamming Chip in Comic) */}
                  {cell.chip &&
                    !(
                      hiddenLandingCoord &&
                      hiddenLandingCoord.row === rIdx &&
                      hiddenLandingCoord.col === cIdx
                    ) && (
                    <div
                      className={`
                        absolute inset-[7%] aspect-square m-auto rounded-full flex items-center justify-center z-20
                        ${
                          isClassic
                            ? `${chipPalette[cell.chip].classicBg} border-2 shadow-md`
                            : `${chipPalette[cell.chip].bg} border-2 ${chipPalette[cell.chip].border} border-b-4 border-b-slate-950 shadow-[0_4px_8px_rgba(0,0,0,0.65)] animate-chip-slam`
                        }
                        ${cell.lockedInRow ? 'ring-2 ring-yellow-300 scale-105' : ''}
                      `}
                    >
                      <div className="w-[74%] h-[74%] rounded-full border border-dashed border-white/60 flex items-center justify-center">
                        {cell.lockedInRow ? (
                          <Star
                            className={`w-3 h-3 sm:w-4 sm:h-4 text-yellow-200 fill-yellow-300 ${
                              isClassic ? '' : 'drop-shadow animate-pulse'
                            }`}
                          />
                        ) : (
                          <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white/50" />
                        )}
                      </div>
                    </div>
                  )}

                  {/* One-Eyed Jack Selection Crosshair */}
                  {isRemoving && (
                    <div className="absolute inset-0 flex items-center justify-center z-30 pointer-events-none">
                      <span className="bg-red-600 text-white font-black text-[10px] sm:text-xs px-1 rounded shadow">
                        ✕
                      </span>
                    </div>
                  )}

                  {/* Recently Removed Chip Reticle (Clearly shows which card had its chip removed & where!) */}
                  {isRecentRemoval && !cell.chip && (
                    <div
                      className="absolute inset-0 flex flex-col items-center justify-center z-30 pointer-events-none bg-red-600/20"
                      title={`Removed from ${card?.label || cell.code} (Row ${rIdx + 1}, Col ${cIdx + 1})`}
                    >
                      <div
                        className={`w-[72%] aspect-square rounded-full border-2 border-dashed border-red-600 flex items-center justify-center shadow-md ${
                          latestMove?.removedChipColor
                            ? `${chipPalette[latestMove.removedChipColor].bg} opacity-80`
                            : 'bg-red-700/80'
                        }`}
                      >
                        <span className="text-white font-black text-[11px] sm:text-sm drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                          ✕
                        </span>
                      </div>
                      <span className="absolute bottom-0 inset-x-0 bg-red-700 text-yellow-200 font-black text-[6px] sm:text-[8px] leading-tight text-center uppercase tracking-tighter py-[1px]">
                        REMOVED
                      </span>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
