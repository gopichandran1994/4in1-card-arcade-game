import React, { useState } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  MousePointerClick,
  ArrowDown,
  Flame,
  Bomb,
  Swords,
  Crown,
  ShieldAlert,
  Layers,
} from 'lucide-react';
import { VisualStyleTheme } from './StayAliveGame';

interface BeginnersGuidePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  visualTheme: VisualStyleTheme;
  onChangeVisualTheme?: (theme: VisualStyleTheme) => void;
  game?: 'FIVE_IN_A_ROW' | 'COLOR_CLASH' | 'STAY_ALIVE' | 'DONKEY';
}

type PreviewGameTab = 'FIVE_IN_A_ROW' | 'COLOR_CLASH' | 'STAY_ALIVE' | 'DONKEY';

export const BeginnersGuidePreviewModal: React.FC<BeginnersGuidePreviewModalProps> = ({
  isOpen,
  onClose,
  visualTheme,
  onChangeVisualTheme,
  game,
}) => {
  const [activeTab, setActiveTab] = useState<PreviewGameTab>(game || 'FIVE_IN_A_ROW');
  // 5-in-a-Row sub-step: 1 = Select Card in Hand, 2 = Highlight Valid Cells on 10x10 Board
  const [seqStep, setSeqStep] = useState<1 | 2>(2);
  const [seqSelectedCardType, setSeqSelectedCardType] = useState<'NORMAL' | 'TWO_EYE' | 'ONE_EYE'>('NORMAL');
  // Donkey sub-scenario: 'ACE_LEAD' | 'FOLLOW_SUIT' | 'CUT_CARD'
  const [donkeyScenario, setDonkeyScenario] = useState<'ACE_LEAD' | 'FOLLOW_SUIT' | 'CUT_CARD'>('ACE_LEAD');

  if (!isOpen) return null;

  const isClassic = visualTheme === 'classic';
  const currentTab: PreviewGameTab = game || activeTab;

  // Sample 5x5 slice of the 10x10 5-in-a-Row board for high-clarity visual preview
  const sampleSeqCells = [
    { pos: '0,0', label: 'FREE', suit: '★', isCorner: true, chip: null },
    { pos: '0,1', label: '2♠', suit: '♠', isCorner: false, chip: null },
    { pos: '0,2', label: '3♠', suit: '♠', isCorner: false, chip: 'blue' },
    { pos: '0,3', label: '4♠', suit: '♠', isCorner: false, chip: null },
    { pos: '0,4', label: '5♠', suit: '♠', isCorner: false, chip: null },

    { pos: '1,0', label: '6♣', suit: '♣', isCorner: false, chip: null },
    { pos: '1,1', label: '7♥', suit: '♥', isCorner: false, chip: null, isTargetNormal: true },
    { pos: '1,2', label: '8♥', suit: '♥', isCorner: false, chip: 'red' },
    { pos: '1,3', label: '9♥', suit: '♥', isCorner: false, chip: 'red' },
    { pos: '1,4', label: '10♠', suit: '♠', isCorner: false, chip: null },

    { pos: '2,0', label: '5♣', suit: '♣', isCorner: false, chip: null },
    { pos: '2,1', label: 'A♠', suit: '♠', isCorner: false, chip: 'blue' },
    { pos: '2,2', label: 'K♥', suit: '♥', isCorner: false, chip: null },
    { pos: '2,3', label: '7♥', suit: '♥', isCorner: false, chip: null, isTargetNormal: true },
    { pos: '2,4', label: 'Q♠', suit: '♠', isCorner: false, chip: null },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/90 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className={`relative w-full max-w-5xl rounded-3xl overflow-hidden flex flex-col max-h-[94vh] ${
          isClassic
            ? 'bg-slate-900 border border-emerald-500/40 shadow-2xl text-slate-100'
            : 'bg-slate-900 border-4 border-amber-400 comic-shadow-lg text-white'
        }`}
      >
        {/* Floating Top-Right Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 sm:top-4 sm:right-4 z-40 p-2 sm:p-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-600 shadow-xl cursor-pointer transition active:scale-95"
          title="Close Beginner's Guide"
          aria-label="Close Beginner's Guide"
        >
          <X className="w-5 h-5" />
        </button>

        {/* 4 Game Selector Tabs (Only shown if no specific game prop is passed) */}
        {!game && (
          <div className="px-4 sm:px-6 pt-3 pb-2 bg-slate-950/60 border-b border-slate-800 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('FIVE_IN_A_ROW')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                currentTab === 'FIVE_IN_A_ROW'
                  ? isClassic
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'bg-amber-400 text-slate-950 border-2 border-white shadow-md'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Swords className="w-4 h-4" />
              <span>#3 5-in-a-Row (10×10 Board)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('COLOR_CLASH')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                currentTab === 'COLOR_CLASH'
                  ? isClassic
                    ? 'bg-red-500 text-white shadow-md'
                    : 'bg-red-500 text-white border-2 border-amber-300 shadow-md'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>#1 Color Clash</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('STAY_ALIVE')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                currentTab === 'STAY_ALIVE'
                  ? isClassic
                    ? 'bg-emerald-500 text-slate-950 shadow-md'
                    : 'bg-emerald-400 text-slate-950 border-2 border-white shadow-md'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Bomb className="w-4 h-4" />
              <span>#2 Stay Alive (Count to 21)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('DONKEY')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                currentTab === 'DONKEY'
                  ? isClassic
                    ? 'bg-purple-500 text-white shadow-md'
                    : 'bg-purple-500 text-white border-2 border-amber-300 shadow-md'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Crown className="w-4 h-4" />
              <span>#4 Donkey Clash</span>
            </button>
          </div>
        )}

        {/* Interactive Stage Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 pt-12 sm:pt-6 space-y-5">
          {/* ================================================================= */}
          {/* TAB 1: 5-IN-A-ROW 10x10 BOARD BEGINNER'S GUIDE VISUAL               */}
          {/* ================================================================= */}
          {currentTab === 'FIVE_IN_A_ROW' && (
            <div className="space-y-4">
              {/* Sub-controls to inspect Step 1 vs Step 2 and Jack types */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 p-3 rounded-2xl border border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400">Preview Step:</span>
                  <button
                    type="button"
                    onClick={() => setSeqStep(1)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                      seqStep === 1
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Step 1: Pick a Card in Hand
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeqStep(2)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                      seqStep === 2
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Step 2: 10×10 Board Valid Move Spotlight
                  </button>
                </div>

                {seqStep === 2 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400">Selected Card Type:</span>
                    <button
                      type="button"
                      onClick={() => setSeqSelectedCardType('NORMAL')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        seqSelectedCardType === 'NORMAL'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      7♥ (2 Matching Cells)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSeqSelectedCardType('TWO_EYE')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        seqSelectedCardType === 'TWO_EYE'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      J♦ Two-Eyed (Wild)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSeqSelectedCardType('ONE_EYE')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        seqSelectedCardType === 'ONE_EYE'
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      J♠ One-Eyed (Remove)
                    </button>
                  </div>
                )}
              </div>

              {/* Simulated 5-in-a-Row Game Screen with Beginner Overlay */}
              <div
                className={`relative rounded-2xl p-4 sm:p-5 overflow-hidden ${
                  isClassic
                    ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-emerald-950/60 border border-slate-700'
                    : 'bg-slate-950 border-4 border-slate-800 comic-dots'
                }`}
              >
                {/* TOP FLOATING COACH BANNER */}
                <div
                  className={`mb-4 p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 ${
                    isClassic
                      ? 'bg-emerald-950/90 border border-emerald-400/60 shadow-lg'
                      : 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-slate-950 border-4 border-slate-950 comic-shadow'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`px-2.5 py-1 rounded-lg text-xs font-black uppercase ${
                        isClassic
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-slate-950 text-amber-300'
                      }`}
                    >
                      FIRST TURN GUIDE · {seqStep === 1 ? 'STEP 1 OF 2' : 'STEP 2 OF 2'}
                    </div>
                    <div>
                      <div
                        className={`text-sm sm:text-base font-extrabold ${
                          isClassic ? 'text-white' : 'text-slate-950'
                        }`}
                      >
                        {seqStep === 1
                          ? 'Tap any card in your hand below to preview where it can be played on the 10×10 board!'
                          : seqSelectedCardType === 'NORMAL'
                          ? '7♥ selected! Tap either of the 2 glowing green 7♥ spaces on the board to place your Blue chip.'
                          : seqSelectedCardType === 'TWO_EYE'
                          ? 'Two-Eyed Jack (J♦) is WILD! Tap ANY open space on the board to place your chip.'
                          : 'One-Eyed Jack (J♠) is an ATTACK card! Tap any glowing red opponent chip to remove it.'}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          isClassic ? 'text-emerald-200/90' : 'text-slate-800'
                        }`}
                      >
                        Goal: Connect 5 chips in a row (horizontally, vertically, or diagonally). The 4 ★ corners are FREE wild spaces for everyone!
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      isClassic
                        ? 'bg-slate-900/90 text-slate-200 border border-slate-700 hover:bg-slate-800'
                        : 'bg-slate-950 text-white border-2 border-white'
                    }`}
                  >
                    Got It · Close Guide
                  </button>
                </div>

                {/* 10x10 BOARD SLICE WITH SPOTLIGHT CALLOUTS */}
                <div className="mb-5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      10×10 5-in-a-Row Board (Showing Top-Left 3×5 Section)
                    </span>
                    <span className="text-xs font-bold text-amber-300">
                      ★ Corner cells count as a free chip for all players
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-2 sm:gap-2.5 bg-slate-950/90 p-3 sm:p-4 rounded-2xl border border-slate-800">
                    {sampleSeqCells.map(cell => {
                      const isTarget =
                        seqStep === 2 &&
                        ((seqSelectedCardType === 'NORMAL' && cell.isTargetNormal) ||
                          (seqSelectedCardType === 'TWO_EYE' && !cell.chip && !cell.isCorner) ||
                          (seqSelectedCardType === 'ONE_EYE' && cell.chip === 'red'));

                      const isDimmed = seqStep === 2 && !isTarget && !cell.isCorner && cell.chip !== 'blue';

                      return (
                        <div
                          key={cell.pos}
                          className={`relative h-16 sm:h-20 rounded-xl flex flex-col items-center justify-center p-1.5 transition-all select-none ${
                            isTarget
                              ? seqSelectedCardType === 'ONE_EYE'
                                ? 'bg-rose-950/90 border-2 border-rose-400 ring-4 ring-rose-500/40 scale-105 z-10 cursor-pointer shadow-xl'
                                : 'bg-emerald-950/90 border-2 border-emerald-400 ring-4 ring-emerald-400/40 scale-105 z-10 cursor-pointer shadow-xl'
                              : cell.isCorner
                              ? 'bg-amber-950/60 border-2 border-amber-400/80'
                              : 'bg-slate-900 border border-slate-700'
                          } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
                        >
                          {/* Corner Callout Badge */}
                          {cell.isCorner && (
                            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black shadow">
                              FREE WILD CORNER
                            </div>
                          )}

                          {/* Target Spotlight Floating Pill */}
                          {isTarget && (
                            <div
                              className={`absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black flex items-center gap-0.5 shadow-lg animate-bounce ${
                                seqSelectedCardType === 'ONE_EYE'
                                  ? 'bg-rose-500 text-white border border-white'
                                  : 'bg-emerald-400 text-slate-950 border border-slate-950'
                              }`}
                            >
                              <MousePointerClick className="w-3 h-3" />
                              <span>
                                {seqSelectedCardType === 'ONE_EYE' ? 'TAP TO REMOVE' : 'TAP TO PLACE CHIP'}
                              </span>
                            </div>
                          )}

                          <span
                            className={`text-xs sm:text-sm font-black ${
                              cell.suit === '♥' || cell.suit === '♦'
                                ? 'text-rose-400'
                                : cell.isCorner
                                ? 'text-amber-300'
                                : 'text-slate-200'
                            }`}
                          >
                            {cell.label}
                          </span>

                          {/* Existing Chip or Ghost Preview Chip */}
                          {cell.chip === 'blue' && (
                            <div className="mt-1 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-blue-500 border-2 border-white shadow flex items-center justify-center text-[9px] font-black text-white">
                              YOU
                            </div>
                          )}
                          {cell.chip === 'red' && (
                            <div className="mt-1 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-rose-600 border-2 border-white shadow flex items-center justify-center text-[9px] font-black text-white">
                              BOT
                            </div>
                          )}
                          {isTarget && !cell.chip && (
                            <div className="mt-1 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-emerald-400/30 border-2 border-dashed border-emerald-300 flex items-center justify-center text-[9px] font-black text-emerald-200">
                              +CHIP
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* PLAYER HAND WITH FLOATING HELPER TAGS */}
                <div className="bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800">
                  <div className="text-xs font-bold text-slate-400 mb-3 flex items-center justify-between">
                    <span>YOUR HAND (Card Helper Badges Shown on First Turn):</span>
                    <span className="text-emerald-400">Tap any card below to test Step 2 board highlights</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 pt-3">
                    {/* Card 1: 7 of Hearts */}
                    <div
                      onClick={() => {
                        setSeqStep(2);
                        setSeqSelectedCardType('NORMAL');
                      }}
                      className={`relative w-24 sm:w-28 h-32 sm:h-36 rounded-2xl p-2.5 flex flex-col justify-between cursor-pointer transition-all ${
                        seqSelectedCardType === 'NORMAL' && seqStep === 2
                          ? 'bg-white text-slate-950 ring-4 ring-emerald-400 -translate-y-2 shadow-2xl'
                          : 'bg-slate-100 text-slate-900 hover:-translate-y-1 shadow-lg'
                      }`}
                    >
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-black shadow">
                        2 SPACES ON BOARD
                      </div>
                      <div className="text-left font-black text-base text-rose-600 leading-none">7♥</div>
                      <div className="text-center text-3xl text-rose-600">♥</div>
                      <div className="text-right font-black text-xs text-slate-600">MATCH CELL</div>
                    </div>

                    {/* Card 2: Two-Eyed Jack (Wild) */}
                    <div
                      onClick={() => {
                        setSeqStep(2);
                        setSeqSelectedCardType('TWO_EYE');
                      }}
                      className={`relative w-24 sm:w-28 h-32 sm:h-36 rounded-2xl p-2.5 flex flex-col justify-between cursor-pointer transition-all ${
                        seqSelectedCardType === 'TWO_EYE' && seqStep === 2
                          ? 'bg-amber-50 text-slate-950 ring-4 ring-amber-400 -translate-y-2 shadow-2xl'
                          : 'bg-slate-100 text-slate-900 hover:-translate-y-1 shadow-lg'
                      }`}
                    >
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black shadow">
                        WILD · PLACE ANYWHERE
                      </div>
                      <div className="text-left font-black text-base text-rose-600 leading-none">J♦</div>
                      <div className="text-center">
                        <div className="text-2xl">👀</div>
                        <div className="text-[10px] font-black text-amber-700">2-EYED JACK</div>
                      </div>
                      <div className="text-right font-black text-xs text-amber-700">WILD CARD</div>
                    </div>

                    {/* Card 3: One-Eyed Jack (Remove) */}
                    <div
                      onClick={() => {
                        setSeqStep(2);
                        setSeqSelectedCardType('ONE_EYE');
                      }}
                      className={`relative w-24 sm:w-28 h-32 sm:h-36 rounded-2xl p-2.5 flex flex-col justify-between cursor-pointer transition-all ${
                        seqSelectedCardType === 'ONE_EYE' && seqStep === 2
                          ? 'bg-rose-50 text-slate-950 ring-4 ring-rose-500 -translate-y-2 shadow-2xl'
                          : 'bg-slate-100 text-slate-900 hover:-translate-y-1 shadow-lg'
                      }`}
                    >
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black shadow">
                        REMOVE ENEMY CHIP
                      </div>
                      <div className="text-left font-black text-base text-slate-900 leading-none">J♠</div>
                      <div className="text-center">
                        <div className="text-2xl">👁️</div>
                        <div className="text-[10px] font-black text-rose-700">1-EYED JACK</div>
                      </div>
                      <div className="text-right font-black text-xs text-rose-700">ATTACK</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: Color Clash BEGINNER'S GUIDE VISUAL                                */}
          {/* ================================================================= */}
          {currentTab === 'COLOR_CLASH' && (
            <div
              className={`rounded-2xl p-4 sm:p-5 space-y-5 ${
                isClassic
                  ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-red-950/40 border border-slate-700'
                  : 'bg-slate-950 border-4 border-slate-800 comic-dots'
              }`}
            >
              {/* Coach Banner */}
              <div
                className={`p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 ${
                  isClassic
                    ? 'bg-red-950/80 border border-red-400/50'
                    : 'bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 border-4 border-slate-950 comic-shadow'
                }`}
              >
                <div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-red-500 text-white mr-2">
                    COLOR CLASH BEGINNER&apos;S GUIDE
                  </span>
                  <span className={`text-sm sm:text-base font-extrabold ${isClassic ? 'text-white' : 'text-slate-950'}`}>
                    Top Discard is <strong className="underline">RED 7</strong>. Play a card that matches{' '}
                    <strong>Color (Red)</strong>, <strong>Number (7)</strong>, or play a <strong>Wild Card</strong>!
                  </span>
                </div>
                <span className={`text-xs font-bold ${isClassic ? 'text-amber-300' : 'text-slate-900'}`}>
                  Press &ldquo;Last Call&rdquo; when down to 1 card
                </span>
              </div>

              {/* Center Table Top Discard + Draw Pile */}
              <div className="flex items-center justify-center gap-8 py-2">
                <div className="text-center">
                  <div className="text-[11px] font-bold text-slate-400 mb-1">DRAW PILE</div>
                  <div className="w-20 h-28 rounded-2xl bg-slate-800 border-2 border-slate-600 flex items-center justify-center font-black text-xs text-slate-300 shadow-lg">
                    DRAW
                  </div>
                </div>

                <div className="text-center">
                  <div className="text-[11px] font-bold text-amber-300 mb-1">TOP DISCARD TO MATCH</div>
                  <div className="w-20 h-28 rounded-2xl bg-red-600 border-4 border-white flex flex-col items-center justify-center font-black text-white shadow-2xl">
                    <span className="text-2xl">7</span>
                    <span className="text-[10px] uppercase">RED</span>
                  </div>
                </div>
              </div>

              {/* Player Hand with Reason Badges */}
              <div className="bg-slate-900/90 p-4 rounded-2xl border border-slate-800">
                <div className="text-xs font-bold text-slate-400 mb-4 text-center">
                  YOUR HAND — Glowing badges explain WHY each card can or cannot be played:
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 pt-3">
                  {/* Matches Color */}
                  <div className="relative w-24 h-34 rounded-2xl bg-red-600 border-4 border-emerald-400 ring-4 ring-emerald-400/30 p-2.5 flex flex-col justify-between text-white -translate-y-2 shadow-2xl">
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-black shadow">
                      ✓ MATCHES COLOR
                    </div>
                    <span className="font-black text-sm">⊘</span>
                    <span className="font-black text-xl text-center">SKIP</span>
                    <span className="text-[10px] font-bold text-right">RED</span>
                  </div>

                  {/* Matches Number */}
                  <div className="relative w-24 h-34 rounded-2xl bg-blue-600 border-4 border-emerald-400 ring-4 ring-emerald-400/30 p-2.5 flex flex-col justify-between text-white -translate-y-2 shadow-2xl">
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950 text-[9px] font-black shadow">
                      ✓ MATCHES NUMBER
                    </div>
                    <span className="font-black text-sm">7</span>
                    <span className="font-black text-3xl text-center">7</span>
                    <span className="text-[10px] font-bold text-right">BLUE</span>
                  </div>

                  {/* Wild Card */}
                  <div className="relative w-24 h-34 rounded-2xl bg-gradient-to-br from-red-500 via-amber-400 to-blue-600 border-4 border-amber-300 ring-4 ring-amber-400/30 p-2.5 flex flex-col justify-between text-white -translate-y-2 shadow-2xl">
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[9px] font-black shadow">
                      ★ WILD · ANYTIME
                    </div>
                    <span className="font-black text-sm">+4</span>
                    <span className="font-black text-base text-center drop-shadow">WILD +4</span>
                    <span className="text-[10px] font-bold text-right">PICK COLOR</span>
                  </div>

                  {/* Unplayable Card (Dimmed) */}
                  <div className="relative w-24 h-34 rounded-2xl bg-emerald-700 border-2 border-slate-700 p-2.5 flex flex-col justify-between text-white opacity-40">
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[9px] font-bold border border-slate-700">
                      NO MATCH
                    </div>
                    <span className="font-black text-sm">2</span>
                    <span className="font-black text-3xl text-center">2</span>
                    <span className="text-[10px] font-bold text-right">GREEN</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: STAY ALIVE BEGINNER'S GUIDE VISUAL                            */}
          {/* ================================================================= */}
          {currentTab === 'STAY_ALIVE' && (
            <div
              className={`rounded-2xl p-4 sm:p-5 space-y-5 ${
                isClassic
                  ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-emerald-950/50 border border-slate-700'
                  : 'bg-slate-950 border-4 border-slate-800 comic-dots'
              }`}
            >
              {/* Coach Banner */}
              <div
                className={`p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 ${
                  isClassic
                    ? 'bg-emerald-950/90 border border-emerald-400/50'
                    : 'bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 border-4 border-slate-950 comic-shadow'
                }`}
              >
                <div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-slate-950 text-emerald-300 mr-2">
                    STAY ALIVE BEGINNER&apos;S GUIDE
                  </span>
                  <span className={`text-sm sm:text-base font-extrabold ${isClassic ? 'text-white' : 'text-slate-950'}`}>
                    Keep the Running Total <strong>at or under 21</strong>! Going over 21 costs 1 A-L-I-V-E life and resets the pile to 0.
                  </span>
                </div>
                <span className={`text-xs font-bold ${isClassic ? 'text-emerald-300' : 'text-slate-900'}`}>
                  Current Running Total: 16 / 21
                </span>
              </div>

              {/* Center Running Total Gauge */}
              <div className="flex items-center justify-center gap-6 py-1">
                <div className="px-6 py-3 rounded-2xl bg-slate-900 border-2 border-amber-400 text-center shadow-lg">
                  <div className="text-[10px] font-bold uppercase text-slate-400">RUNNING TOTAL</div>
                  <div className="text-3xl font-black text-amber-400">16 / 21</div>
                  <div className="text-[11px] text-emerald-300 font-semibold">Max +5 allowed without Power Card</div>
                </div>
              </div>

              {/* Player Hand with Live Math Badges */}
              <div className="bg-slate-900/90 p-4 rounded-2xl border border-slate-800">
                <div className="text-xs font-bold text-slate-400 mb-4 text-center">
                  YOUR HAND — Live math badges prevent accidental busts on your first turn:
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 pt-3">
                  {/* Safe Number Card */}
                  <div className="relative w-24 h-34 rounded-2xl bg-slate-100 text-slate-950 border-4 border-emerald-400 ring-4 ring-emerald-400/30 p-2.5 flex flex-col justify-between -translate-y-2 shadow-2xl">
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-black shadow">
                      SAFE → TOTAL 20/21
                    </div>
                    <span className="font-black text-sm text-emerald-700">+4</span>
                    <span className="font-black text-3xl text-center text-slate-900">4</span>
                    <span className="text-[10px] font-extrabold text-right text-emerald-700">16 + 4 = 20</span>
                  </div>

                  {/* Power Card =0 */}
                  <div className="relative w-24 h-34 rounded-2xl bg-cyan-950 text-white border-4 border-cyan-400 ring-4 ring-cyan-400/30 p-2.5 flex flex-col justify-between -translate-y-2 shadow-2xl">
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950 text-[9px] font-black shadow">
                      POWER → RESETS TO 0!
                    </div>
                    <span className="font-black text-sm text-cyan-300">=0</span>
                    <span className="font-black text-2xl text-center text-cyan-300">= 0</span>
                    <span className="text-[10px] font-bold text-right text-cyan-200">RESET TOTAL</span>
                  </div>

                  {/* Bust Card (Over 21) */}
                  <div className="relative w-24 h-34 rounded-2xl bg-rose-950/60 text-rose-200 border-2 border-rose-500/50 p-2.5 flex flex-col justify-between opacity-55">
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black shadow">
                      ⚠️ BUSTS (22/21)
                    </div>
                    <span className="font-black text-sm">+6</span>
                    <span className="font-black text-3xl text-center">6</span>
                    <span className="text-[10px] font-bold text-right text-rose-300">16 + 6 = 22</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: DONKEY CLASH BEGINNER'S GUIDE VISUAL                       */}
          {/* ================================================================= */}
          {currentTab === 'DONKEY' && (
            <div className="space-y-4">
              {/* Scenario Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 p-3 rounded-2xl border border-slate-800">
                <span className="text-xs font-bold text-slate-400">Select Donkey Clash Scenario:</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDonkeyScenario('ACE_LEAD')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      donkeyScenario === 'ACE_LEAD'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    1. Holding A♠ (Trick #1 Lead)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDonkeyScenario('FOLLOW_SUIT')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      donkeyScenario === 'FOLLOW_SUIT'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    2. Following Led Suit (Hearts ♥)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDonkeyScenario('CUT_CARD')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      donkeyScenario === 'CUT_CARD'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    3. Void in Suit (Play Cutting Card!)
                  </button>
                </div>
              </div>

              <div
                className={`rounded-2xl p-4 sm:p-5 space-y-5 ${
                  isClassic
                    ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-purple-950/40 border border-slate-700'
                    : 'bg-slate-950 border-4 border-slate-800 comic-dots'
                }`}
              >
                {/* Coach Banner */}
                <div
                  className={`p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 ${
                    isClassic
                      ? 'bg-purple-950/90 border border-purple-400/60'
                      : 'bg-gradient-to-r from-purple-500 via-fuchsia-500 to-amber-400 text-white border-4 border-slate-950 comic-shadow'
                  }`}
                >
                  <div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-400 text-slate-950 mr-2">
                      DONKEY CLASH GUIDE
                    </span>
                    <span className="text-sm sm:text-base font-extrabold">
                      {donkeyScenario === 'ACE_LEAD' &&
                        'You hold the Ace of Spades (A♠)! By rule, A♠ must start the very first trick of the match.'}
                      {donkeyScenario === 'FOLLOW_SUIT' &&
                        'Led Suit is HEARTS (♥). You MUST play a Heart if you have one. Highest Heart played will lead next!'}
                      {donkeyScenario === 'CUT_CARD' &&
                        'You have NO Hearts (♥)! Any card you play becomes a CUTTING CARD (PETTU) — forcing the highest ♥ holder to pick up the whole pile!'}
                    </span>
                  </div>
                </div>

                {/* Hand Cards Preview */}
                <div className="bg-slate-900/90 p-4 rounded-2xl border border-slate-800">
                  <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 pt-3">
                    {donkeyScenario === 'ACE_LEAD' && (
                      <>
                        <div className="relative w-24 h-34 rounded-2xl bg-slate-950 border-2 border-amber-400 ring-4 ring-amber-400/40 p-2.5 flex flex-col justify-between text-white -translate-y-2 shadow-2xl">
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black shadow">
                            ★ MUST LEAD A♠
                          </div>
                          <span className="font-black text-sm text-cyan-300">A♠</span>
                          <span className="text-3xl text-center text-cyan-300">♠</span>
                          <span className="text-[10px] font-bold text-right text-amber-300">1ST TRICK</span>
                        </div>
                        <div className="relative w-24 h-34 rounded-2xl bg-slate-950 border border-slate-800 p-2.5 flex flex-col justify-between text-slate-400 opacity-40">
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[9px] font-bold">
                            LOCKED (PLAY A♠)
                          </div>
                          <span className="font-black text-sm">10♥</span>
                          <span className="text-3xl text-center">♥</span>
                          <span className="text-[10px] font-bold text-right">HEARTS</span>
                        </div>
                      </>
                    )}

                    {donkeyScenario === 'FOLLOW_SUIT' && (
                      <>
                        <div className="relative w-24 h-34 rounded-2xl bg-slate-950 border-2 border-emerald-400 ring-4 ring-emerald-400/40 p-2.5 flex flex-col justify-between text-white -translate-y-2 shadow-2xl">
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-black shadow">
                            ✓ FOLLOW SUIT (SAFE)
                          </div>
                          <span className="font-black text-sm text-rose-400">7♥</span>
                          <span className="text-3xl text-center text-rose-400">♥</span>
                          <span className="text-[10px] font-bold text-right text-emerald-300">UNDER K♥</span>
                        </div>
                        <div className="relative w-24 h-34 rounded-2xl bg-slate-950 border border-slate-800 p-2.5 flex flex-col justify-between text-slate-400 opacity-40">
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[9px] font-bold">
                            MUST PLAY ♥ FIRST
                          </div>
                          <span className="font-black text-sm">J♠</span>
                          <span className="text-3xl text-center">♠</span>
                          <span className="text-[10px] font-bold text-right">SPADES</span>
                        </div>
                      </>
                    )}

                    {donkeyScenario === 'CUT_CARD' && (
                      <>
                        <div className="relative w-24 h-34 rounded-2xl bg-rose-950/90 border-2 border-rose-400 ring-4 ring-rose-500/40 p-2.5 flex flex-col justify-between text-white -translate-y-2 shadow-2xl">
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black shadow">
                            🔥 CUTS TRICK! (DUMP HIGH)
                          </div>
                          <span className="font-black text-sm text-amber-300">K♠</span>
                          <span className="text-3xl text-center text-cyan-300">♠</span>
                          <span className="text-[10px] font-bold text-right text-rose-300">PUNISH LEADER</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Info Bar */}
        <div
          className={`px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 border-t text-xs ${
            isClassic
              ? 'bg-slate-950 border-slate-800 text-slate-400'
              : 'bg-slate-950 border-t-4 border-amber-400 text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Quick Tip:</strong> You can open this Beginner&apos;s Guide anytime from the game lobby before starting a match.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition cursor-pointer"
          >
            Got It — Ready to Play!
          </button>
        </div>
      </div>
    </div>
  );
};
