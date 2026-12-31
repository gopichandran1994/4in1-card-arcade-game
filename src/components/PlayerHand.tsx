import React from 'react';
import { BoardCell, Card, ChatMessage } from '../types/game';
import { isDeadCard } from '../utils/fiveInARowBoard';
import { Flame } from 'lucide-react';
import {
  CardMultiPipsSvg,
  RoyalCharacterPortrait,
  SuitSymbolSvg,
} from './RoyalCardArt';
import { InGameChatBox } from './InGameChatBox';

interface PlayerHandProps {
  hand: Card[];
  board: BoardCell[][];
  selectedCard: Card | null;
  isMyTurn: boolean;
  playerName: string;
  deckCount?: number;
  turnTimeRemaining?: number;
  hasTimer?: boolean;
  visualTheme?: 'classic' | 'comic';
  chat?: ChatMessage[];
  onSendChat?: (text: string) => void;
  myPlayerId?: string;
  onSelectCard: (card: Card) => void;
  onDiscardDeadCard: (card: Card) => void;
}

export const PlayerHand: React.FC<PlayerHandProps> = ({
  hand,
  board,
  selectedCard,
  isMyTurn,
  playerName,
  deckCount = 52,
  turnTimeRemaining = 30,
  hasTimer = false,
  visualTheme = 'comic',
  chat = [],
  onSendChat,
  myPlayerId,
  onSelectCard,
  onDiscardDeadCard,
}) => {
  const isClassic = visualTheme === 'classic';
  const deadCardsInHand = hand.filter(c => isDeadCard(board, c));
  const isLargeHand = hand.length >= 7;

  // Helpful banner text when a One-Eyed or Two-Eyed Jack is selected
  const selectedJackHint =
    selectedCard?.rank === 'J'
      ? selectedCard.jackType === 'TWO_EYED'
        ? 'J (TWO EYES) — WILD: Tap ANY open space!'
        : "J (ONE EYE) — REMOVE: Tap an opponent's chip!"
      : null;

  return (
    <div
      data-card-seat="seq-hand"
      className="w-full max-w-[100vw] sm:max-w-[660px] md:max-w-full mx-auto px-1 sm:px-2 pt-0.5 pb-1 flex flex-col items-center select-none overflow-hidden"
    >
      {/* Turn Status & Progress Bar + In-Hand Chat & Emojis Button */}
      <div className="w-full flex flex-col items-center mb-1">
        <div className="flex items-center justify-between w-full px-1 mb-0.5 gap-2">
          <span
            className={`text-xs sm:text-sm font-extrabold text-white truncate ${
              isClassic ? 'font-serif tracking-wide' : 'font-comic tracking-wider text-sm sm:text-base text-amber-300'
            }`}
          >
            {selectedJackHint
              ? selectedJackHint
              : isMyTurn
              ? 'YOUR TURN'
              : `Waiting for ${playerName}...`}
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Dead Card Burn Quick Action if Player holds a Dead Card */}
            {isMyTurn && deadCardsInHand.length > 0 && (
              <button
                type="button"
                onClick={() => onDiscardDeadCard(deadCardsInHand[0])}
                className={`px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-[10px] sm:text-xs flex items-center gap-1 shadow cursor-pointer border border-slate-950 shrink-0 ${
                  isClassic ? '' : 'animate-bounce'
                }`}
              >
                <Flame className="w-3 h-3 fill-slate-950" />
                <span>Burn Dead ({deadCardsInHand[0].label})</span>
              </button>
            )}

            {/* Chat & 2D/3D Emoji Button right beside In-Hand Cards */}
            {onSendChat && (
              <InGameChatBox
                messages={chat}
                onSendMessage={onSendChat}
                myPlayerId={myPlayerId}
                myPlayerName={playerName || 'You'}
                isClassic={isClassic}
                gameTitle="5-in-a-Row Chat"
                compactButton
              />
            )}
          </div>
        </div>

        {/* Turn Bar: Simple Flat Bar in Classic vs 3D Glossy Bar in Comic */}
        <div
          className={`w-full max-w-[340px] sm:max-w-[420px] h-4 sm:h-4.5 p-0.5 relative overflow-hidden flex items-center justify-center ${
            isClassic
              ? 'rounded-md bg-slate-900 border border-slate-700'
              : 'rounded-full bg-slate-950 border-2 border-slate-950 shadow-inner'
          }`}
        >
          <div
            style={{
              width: hasTimer
                ? `${Math.max(8, Math.min(100, (turnTimeRemaining / 30) * 100))}%`
                : isMyTurn
                ? '65%'
                : '30%',
            }}
            className={`h-full mr-auto ${
              isClassic ? 'rounded-xs' : 'rounded-full transition-all duration-300'
            } ${
              isMyTurn
                ? isClassic
                  ? 'bg-emerald-600'
                  : 'bg-gradient-to-r from-amber-400 via-yellow-300 to-lime-400'
                : 'bg-sky-700'
            }`}
          />
          <span className="absolute inset-0 flex items-center justify-center text-[10px] sm:text-xs font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            {hasTimer ? `${turnTimeRemaining}s` : isMyTurn ? 'TAP A CARD TO PLAY' : 'OPPONENT TURN'}
          </span>
        </div>
      </div>

      {/* Bottom Row: Left Draw Deck + Right Player Hand Cards */}
      <div className="w-full flex items-end justify-between gap-1.5 sm:gap-3 pt-1 pb-0.5 px-0.5">
        {/* Left: Draw Deck (Traditional Red Bicycle Card Back in Classic vs 3D Glowing Deck in Comic) */}
        {isClassic ? (
          <div className="relative shrink-0 w-12 h-19 sm:w-16 sm:h-24 md:w-12 md:h-19 lg:w-14 lg:h-22 xl:w-17 xl:h-25 rounded-md bg-[#faf6eb] p-1 border border-slate-400 shadow-md flex flex-col items-center justify-between">
            <div className="w-full h-full rounded-xs bg-red-800 border border-red-950 flex flex-col items-center justify-center p-1 bg-[radial-gradient(#ffffff33_1px,transparent_1px)] [background-size:6px_6px]">
              <span className="text-[7px] sm:text-[9px] font-serif font-bold text-white uppercase tracking-tighter">
                DECK
              </span>
              <span className="mt-0.5 px-1.5 py-0.2 rounded bg-slate-950/90 text-white font-bold text-[9px] sm:text-[11px]">
                {deckCount}
              </span>
            </div>
          </div>
        ) : (
          <div className="relative shrink-0 w-12 h-19 sm:w-16 sm:h-24 md:w-12 md:h-19 lg:w-14 lg:h-22 xl:w-17 xl:h-25 rounded-xl bg-gradient-to-b from-sky-400 via-blue-600 to-indigo-950 border-2 border-white border-b-[6px] border-r-[3px] border-b-slate-950 border-r-slate-950 shadow-[0_8px_16px_rgba(0,0,0,0.65)] flex flex-col items-center justify-center p-1 overflow-hidden">
            <div className="absolute inset-0.5 rounded-lg border border-sky-300/40 pointer-events-none" />
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-amber-300 via-orange-400 to-red-600 border-2 border-slate-950 flex items-center justify-center shadow">
              <span className="bg-slate-950 text-amber-300 font-comic text-[7px] sm:text-[9px] px-1 py-[1px] rounded tracking-wider">
                3D DECK
              </span>
            </div>
            <span className="mt-1 px-1.5 py-[1px] rounded-full bg-slate-950 text-lime-300 font-extrabold text-[8px] sm:text-[10px] leading-none border border-lime-400/50">
              {deckCount} left
            </span>
          </div>
        )}

        {/* Right: Player Hand Cards */}
        <div className="flex-1 min-w-0 flex items-end justify-center px-1.5">
          <div className="flex items-end justify-center max-w-full">
            {hand.map((card, idx) => {
              const isSelected = selectedCard?.id === card.id;
              const dead = isDeadCard(board, card);
              const isRed = card.isRed;
              const isRoyal = card.rank === 'K' || card.rank === 'Q' || card.rank === 'J';
              const isJack = card.rank === 'J';
              const isTwoEyed = card.jackType === 'TWO_EYED';
              const animDelay = `${(idx % 7) * 0.22}s`;

              // Classic Mode: straight playing cards; Comic Mode: fanned 3D cards
              const mid = (hand.length - 1) / 2;
              const angle = isClassic ? 0 : (idx - mid) * 1.8;

              return (
                <div
                  key={card.id}
                  data-hand-card={card.id}
                  style={{
                    transform: isSelected
                      ? isClassic
                        ? 'translateY(-8px)'
                        : 'translateY(-12px) scale(1.08)'
                      : `rotate(${angle}deg)`,
                    zIndex: isSelected ? 30 : idx + 1,
                  }}
                  className={`relative shrink ${isClassic ? '' : 'transition-all duration-150'} ${
                    idx > 0
                      ? isLargeHand
                        ? '-ml-3 sm:-ml-2.5 md:-ml-4 lg:-ml-3.5 xl:-ml-2'
                        : '-ml-2 sm:-ml-1.5 md:-ml-3 lg:-ml-2.5 xl:-ml-1.5'
                      : ''
                  }`}
                >
                  {isClassic ? (
                    /* ============================================================== */
                    /* CLASSIC MODE: Attached Reference Card Design (Flat & Crisp)    */
                    /* ============================================================== */
                    <button
                      type="button"
                      disabled={!isMyTurn}
                      onClick={() => onSelectCard(card)}
                      className={`
                        relative w-[48px] h-[74px] sm:w-[64px] sm:h-[96px] md:w-[48px] md:h-[74px] lg:w-[58px] lg:h-[88px] xl:w-[68px] xl:h-[102px]
                        rounded-md p-1 sm:p-1.5
                        flex flex-col justify-between select-none overflow-hidden
                        border shadow-md
                        ${
                          isSelected
                            ? 'bg-[#fffbeb] border-2 border-amber-500 ring-2 ring-amber-400'
                            : dead
                            ? 'bg-red-50 border-red-400 opacity-85'
                            : 'bg-[#faf6eb] border-slate-400'
                        }
                        ${isMyTurn ? 'cursor-pointer' : 'opacity-85 cursor-not-allowed'}
                      `}
                    >
                      {/* Top-Left Corner Index: Stacked Serif Rank + Suit Symbol */}
                      <div className="relative z-20 flex flex-col items-center self-start leading-none">
                        <span
                          className={`font-serif font-bold text-xs sm:text-base leading-none ${
                            isRed ? 'text-[#dc2626]' : 'text-[#111827]'
                          }`}
                        >
                          {card.rank}
                        </span>
                        <SuitSymbolSvg
                          suitCode={card.suitCode}
                          className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 mt-[1px]"
                        />
                      </div>

                      {/* Card Center Artwork: Cropped Court Portrait (K, Q, J) or Multi-Pip Layout (A..10) */}
                      {isRoyal ? (
                        <div className="absolute inset-x-0.5 top-1.5 bottom-3 sm:bottom-3.5 flex items-end justify-end pl-3 sm:pl-4 pr-0.5 overflow-hidden pointer-events-none">
                          <RoyalCharacterPortrait
                            rank={card.rank as 'K' | 'Q' | 'J'}
                            suitCode={card.suitCode}
                            jackType={card.jackType}
                            is3D={false}
                            className="w-full h-full object-contain object-bottom"
                          />
                        </div>
                      ) : (
                        <div className="absolute inset-x-1 top-2 bottom-1 pl-2 sm:pl-3 flex items-center justify-center pointer-events-none">
                          <CardMultiPipsSvg
                            rank={card.rank}
                            suitCode={card.suitCode}
                            is3D={false}
                            className="w-full h-full"
                          />
                        </div>
                      )}

                      {/* Bottom Row on Royal Cards: "(ONE EYE)" / "(TWO EYES)" + Bottom-Right Mini Suit Pip */}
                      {isRoyal && (
                        <div className="relative z-20 w-full flex items-end justify-between mt-auto leading-none pt-0.5">
                          {isJack ? (
                            <span className="font-sans font-extrabold text-[6.5px] sm:text-[8.5px] tracking-tighter text-[#111827] uppercase leading-none">
                              {isTwoEyed ? '(TWO EYES)' : '(ONE EYE)'}
                            </span>
                          ) : (
                            <span />
                          )}
                          <SuitSymbolSvg
                            suitCode={card.suitCode}
                            className="w-2 h-2 sm:w-3 sm:h-3 shrink-0"
                          />
                        </div>
                      )}

                      {/* Dead Card Burn Overlay Badge */}
                      {dead && isMyTurn && (
                        <span
                          onClick={e => {
                            e.stopPropagation();
                            onDiscardDeadCard(card);
                          }}
                          className="absolute inset-x-0.5 bottom-0.5 z-30 bg-red-700 text-white font-bold text-[7px] py-0.5 rounded-xs text-center uppercase"
                        >
                          BURN
                        </span>
                      )}
                    </button>
                  ) : (
                    /* ============================================================== */
                    /* COMIC 3D MODE: Attached Reference Card as a 3D Extruded Card   */
                    /* ============================================================== */
                    <button
                      type="button"
                      disabled={!isMyTurn}
                      onClick={() => onSelectCard(card)}
                      style={{
                        perspective: '750px',
                        transformStyle: 'preserve-3d',
                        animationDelay: animDelay,
                      }}
                      className={`
                        group relative w-[48px] h-[74px] sm:w-[64px] sm:h-[96px] md:w-[48px] md:h-[74px] lg:w-[58px] lg:h-[88px] xl:w-[68px] xl:h-[102px]
                        rounded-xl sm:rounded-2xl p-1 sm:p-1.5
                        flex flex-col justify-between select-none overflow-hidden
                        border-2 border-slate-950 border-b-[7px] sm:border-b-[9px] border-r-[4px] sm:border-r-[5px]
                        shadow-[0_12px_22px_rgba(0,0,0,0.7)]
                        ${
                          isSelected
                            ? 'bg-gradient-to-b from-amber-100 via-[#fff9db] to-amber-200 border-amber-400 border-b-amber-800 border-r-amber-800 ring-2 ring-amber-300'
                            : dead
                            ? 'bg-red-100 border-red-600 border-b-red-900 opacity-85'
                            : 'bg-gradient-to-b from-[#fffef9] via-[#faf4e4] to-[#e9d8b4] border-b-slate-950 border-r-slate-950'
                        }
                        ${
                          isMyTurn
                            ? 'animate-card-3d-hand cursor-pointer hover:-translate-y-2 hover:scale-105'
                            : 'opacity-85 cursor-not-allowed'
                        }
                      `}
                    >
                      {/* 3D Holographic Foil Sheen Sweep */}
                      {isMyTurn && (
                        <div
                          style={{ animationDelay: animDelay }}
                          className="absolute inset-0 w-[70%] h-full bg-gradient-to-r from-transparent via-amber-200/50 to-transparent pointer-events-none animate-foil-3d-sweep z-20"
                        />
                      )}

                      {/* Top 3D Specular Glass Bevel Rim */}
                      <div className="absolute inset-x-1 top-0.5 h-2.5 rounded-t-lg bg-gradient-to-b from-white/95 to-transparent pointer-events-none z-10" />

                      {/* Top-Left Corner 3D Index: Stacked Rank + Suit Symbol */}
                      <div className="relative z-20 flex flex-col items-center self-start leading-none">
                        <span
                          className={`font-serif font-black text-xs sm:text-base leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.95)] ${
                            isRed ? 'text-[#dc2626]' : 'text-[#111827]'
                          }`}
                        >
                          {card.rank}
                        </span>
                        <SuitSymbolSvg
                          suitCode={card.suitCode}
                          className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 mt-[1px] drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]"
                        />
                      </div>

                      {/* 3D Card Center Artwork: 3D Relief Court Portrait (K, Q, J) or 3D Multi-Pips (A..10) */}
                      {isRoyal ? (
                        <div className="absolute inset-x-0.5 top-1.5 bottom-3.5 sm:bottom-4 flex items-end justify-end pl-3 sm:pl-4 pr-0.5 overflow-hidden pointer-events-none z-10">
                          <RoyalCharacterPortrait
                            rank={card.rank as 'K' | 'Q' | 'J'}
                            suitCode={card.suitCode}
                            jackType={card.jackType}
                            is3D={true}
                            className="w-full h-full object-contain object-bottom"
                          />
                        </div>
                      ) : (
                        <div className="absolute inset-x-1 top-2 bottom-1 pl-2 sm:pl-3 flex items-center justify-center pointer-events-none z-10">
                          <CardMultiPipsSvg
                            rank={card.rank}
                            suitCode={card.suitCode}
                            is3D={true}
                            className="w-full h-full"
                          />
                        </div>
                      )}

                      {/* Bottom Row on 3D Royal Cards: "(ONE EYE)" / "(TWO EYES)" + Mini Suit Pip */}
                      {isRoyal && (
                        <div className="relative z-20 w-full flex items-end justify-between mt-auto leading-none pt-0.5">
                          {isJack ? (
                            <span
                              className={`px-1 py-[1px] rounded font-sans font-black text-[6px] sm:text-[7.5px] tracking-tighter uppercase leading-none border border-slate-950 shadow-xs text-white ${
                                isTwoEyed ? 'bg-emerald-600' : 'bg-rose-600'
                              }`}
                            >
                              {isTwoEyed ? '(TWO EYES)' : '(ONE EYE)'}
                            </span>
                          ) : (
                            <span />
                          )}
                          <SuitSymbolSvg
                            suitCode={card.suitCode}
                            className="w-2 h-2 sm:w-3 sm:h-3 shrink-0 drop-shadow-xs"
                          />
                        </div>
                      )}

                      {/* Dead Card Burn Overlay Badge */}
                      {dead && isMyTurn && (
                        <span
                          onClick={e => {
                            e.stopPropagation();
                            onDiscardDeadCard(card);
                          }}
                          className="absolute inset-x-0.5 bottom-0.5 z-30 bg-red-600 text-white font-black text-[7px] py-0.5 rounded text-center shadow uppercase border border-slate-950"
                        >
                          🔥 BURN
                        </span>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
