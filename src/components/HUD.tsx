import React, { useState } from 'react';
import { Player, MoveRecord, ChipColor, ChatMessage } from '../types/game';
import { Copy, Check, Settings, Pause } from 'lucide-react';
import { soundFx } from '../utils/audio';

interface HUDProps {
  players: Player[];
  activePlayerIndex: number;
  targetRows: number;
  turnTimeRemaining: number;
  hasTimer: boolean;
  latestMoveRecord: MoveRecord | null;
  deckCount: number;
  isOnline?: boolean;
  roomId?: string;
  myPlayerId?: string;
  chat?: ChatMessage[];
  onSendChat?: (text: string) => void;
  onOpenSettings?: () => void;
  onOpenPause?: () => void;
  visualTheme?: 'classic' | 'comic';
}

export const HUD: React.FC<HUDProps> = ({
  players,
  activePlayerIndex,
  targetRows,
  latestMoveRecord,
  isOnline = false,
  roomId,
  myPlayerId,
  chat = [],
  onSendChat,
  onOpenSettings,
  onOpenPause,
  visualTheme = 'comic',
}) => {
  const isClassic = visualTheme === 'classic';
  const [copiedCode, setCopiedCode] = useState(false);

  const bannerGradient: Record<ChipColor, string> = {
    green: 'from-emerald-500 via-green-600 to-emerald-800 border-emerald-300',
    blue: 'from-sky-500 via-blue-600 to-indigo-900 border-sky-300',
    red: 'from-rose-500 via-red-600 to-red-900 border-rose-300',
    amber: 'from-amber-400 via-orange-500 to-amber-800 border-amber-200',
    purple: 'from-purple-500 via-purple-600 to-purple-900 border-purple-300',
  };

  const dotFill: Record<ChipColor, string> = {
    green: 'bg-emerald-500 border-emerald-200',
    blue: 'bg-blue-500 border-sky-200',
    red: 'bg-red-500 border-rose-200',
    amber: 'bg-amber-400 border-amber-100',
    purple: 'bg-purple-500 border-purple-200',
  };

  const chipColorName: Record<ChipColor, string> = {
    blue: 'BLUE CHIPS',
    red: 'RED CHIPS',
    green: 'GREEN CHIPS',
    amber: 'AMBER CHIPS',
    purple: 'PURPLE CHIPS',
  };

  const handleCopyCode = () => {
    if (!roomId) return;
    soundFx.playButton();
    navigator.clipboard.writeText(roomId);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const blueTeamPlayers = players.filter(p => p.color === 'blue');
  const redTeamPlayers = players.filter(p => p.color === 'red');
  const isTeamMatch =
    players.some(p => Boolean(p.teamId)) || (players.length === 4 && blueTeamPlayers.length === 2);
  const blueRows = blueTeamPlayers[0]?.rowsCompleted || 0;
  const redRows = redTeamPlayers[0]?.rowsCompleted || 0;
  const myPlayerObj = isOnline
    ? players.find(p => p.id === myPlayerId) || players[0]
    : players[0];

  return (
    <div className="w-full min-w-0 max-w-[100vw] sm:max-w-[660px] lg:max-w-full mx-auto px-1 sm:px-2 pt-0.5 pb-0 flex flex-col gap-1 lg:gap-1.5 relative select-none">
      {/* Top Row: Score / Room Code + Pause & Settings Buttons + Move Prompt (wraps to clean row 2 on lg+ desktop panel) */}
      <div className="w-full min-w-0 flex flex-nowrap lg:flex-wrap items-center justify-between gap-1.5 px-0.5">
        {/* Left: Online Room Code OR Team / Solo Score Pill */}
        <div className="order-1 flex items-center gap-1.5 shrink-0">
          {isOnline && roomId ? (
            <button
              type="button"
              onClick={handleCopyCode}
              title="Copy Room Code"
              className="px-2 py-0.5 rounded-lg bg-slate-900/90 border border-amber-400/60 text-amber-300 font-mono text-[11px] font-bold flex items-center gap-1 shadow cursor-pointer"
            >
              <span>#{roomId}</span>
              {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            </button>
          ) : isTeamMatch ? (
            /* Compact 2v2 Team 5-in-a-Row Score Counter (Blue Team vs Red Team) */
            <div
              className={`px-2 py-0.5 rounded-lg flex items-center gap-1.5 ${
                isClassic
                  ? 'bg-slate-900/95 border border-slate-700 text-white'
                  : 'bg-gradient-to-b from-[#f9e5b9] via-[#efd08e] to-[#dfb464] border-2 border-[#7c581b] text-slate-950 shadow'
              }`}
            >
              <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-black">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-white inline-block" />
                <span>{blueRows}/{targetRows}</span>
              </span>
              <span className="text-[9px] font-black opacity-60">VS</span>
              <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-black">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 border border-white inline-block" />
                <span>{redRows}/{targetRows}</span>
              </span>
            </div>
          ) : (
            /* Solo vs Bots Score Pill */
            <div
              className={`px-2 py-0.5 rounded-lg flex items-center gap-1.5 ${
                isClassic
                  ? 'bg-slate-900/95 border border-slate-700 text-white'
                  : 'bg-gradient-to-b from-[#f9e5b9] via-[#efd08e] to-[#dfb464] border-2 border-[#7c581b] text-slate-950 shadow'
              }`}
            >
              <span className="text-[10px] sm:text-[11px] font-black">
                GOAL: {targetRows} {targetRows === 1 ? 'ROW OF 5' : 'ROWS OF 5'}
              </span>
            </div>
          )}
        </div>

        {/* Center Status Bar (Inline with min-w-0 truncation on mobile/tablet; full-width row 2 on lg+ desktop sidebar) */}
        <div
          className={`order-2 lg:order-3 flex-1 lg:flex-none lg:basis-full min-w-0 max-w-full px-2 py-0.5 lg:py-1 text-center transition-all ${
            latestMoveRecord?.action === 'remove'
              ? 'bg-gradient-to-r from-red-700 via-rose-600 to-red-800 border-2 border-yellow-300 rounded-xl text-white shadow-[0_0_14px_rgba(220,38,38,0.8)] animate-pulse'
              : isClassic
              ? 'bg-slate-900/90 border border-slate-700 rounded-lg text-slate-100'
              : 'bg-white border-2 border-slate-950 border-b-3 rounded-xl shadow-md text-blue-950'
          }`}
        >
          {latestMoveRecord ? (
            <p
              className={`text-[10px] sm:text-xs font-extrabold leading-tight truncate ${
                latestMoveRecord.action === 'remove' ? 'text-yellow-200' : ''
              }`}
              title={latestMoveRecord.description}
            >
              {latestMoveRecord.description}
            </p>
          ) : (
            <p className="text-[10px] sm:text-xs font-extrabold leading-tight truncate">
              {isTeamMatch ? '2 vs 2 Team Clash' : `${players.length}-Player Clash`} ·{' '}
              <span className={isClassic ? 'text-emerald-400' : 'text-emerald-600'}>
                {targetRows} {targetRows === 1 ? '5-in-a-Row' : '5-in-a-Rows'}
              </span>{' '}
              to win!
            </p>
          )}
        </div>

        {/* Right: Pause & Settings Buttons (Always visible on top-right in both mobile and laptop/desktop views) */}
        <div className="order-3 lg:order-2 flex items-center gap-1.5 shrink-0">
          {onOpenPause && (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onOpenPause();
              }}
              className="px-2 lg:px-2.5 h-7 sm:h-8 rounded-xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 border-2 border-amber-200 border-b-3 border-b-amber-900 font-black text-[10px] sm:text-xs flex items-center gap-1 shadow-md cursor-pointer active:translate-y-0.5 transition shrink-0"
              title="Pause / Save & Exit"
              aria-label="Pause Game"
            >
              <Pause className="w-3.5 h-3.5 fill-slate-950 shrink-0" />
              <span className="hidden xs:inline lg:inline">{isOnline ? 'Pause' : 'Save'}</span>
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onOpenSettings();
              }}
              className={`h-7 sm:h-8 w-7 sm:w-8 lg:w-auto lg:px-2.5 flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                isClassic
                  ? 'rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-500 shadow'
                  : 'rounded-xl bg-gradient-to-b from-sky-400 via-blue-500 to-blue-700 hover:from-sky-300 hover:to-blue-600 text-white border-2 border-sky-200 border-b-3 border-b-blue-950 shadow-md active:translate-y-0.5 transition'
              }`}
              title="Settings (Home, Theme, Sound, Rules, Share)"
              aria-label="Open Settings"
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline font-black text-xs leading-none">Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* ROUNDED-RECTANGLE SEATING LAYOUT (For 2vs2 & 4-Player Table Seating)  */}
      {/* Clockwise perimeter order:                                            */}
      {/*   Top-Left: Seat #1 (You)   ───▶  Top-Right: Seat #2 (Left Rival)     */}
      {/*        ▲                                            ▼                 */}
      {/*   Bottom-Left: Seat #4      ◀───  Bottom-Right: Seat #3 (Teammate)    */}
      {/* Keeps exact compact height so the 10x10 board & symbols are untouched */}
      {/* ===================================================================== */}
      {(() => {
        const renderSeatCard = (p: Player, idx: number, seatPosLabel?: string) => {
          const isTurn = activePlayerIndex === idx;
          const isMe = isOnline ? p.id === myPlayerId : idx === 0;
          const isPartner = isTeamMatch && !isMe && myPlayerObj && p.color === myPlayerObj.color;
          const subLabel = isTeamMatch
            ? p.color === 'blue'
              ? 'TEAM 1 (BLUE)'
              : 'TEAM 2 (RED)'
            : chipColorName[p.color];

          return (
            <div
              key={p.id}
              data-card-seat={p.id}
              className={`px-2 py-1 rounded-xl flex items-center justify-between gap-1.5 transition-all ${
                isClassic
                  ? `bg-slate-900/95 border ${
                      isTurn
                        ? 'border-2 border-emerald-400 ring-1 ring-emerald-400/50 text-white'
                        : 'border-slate-700 text-slate-200 opacity-90'
                    }`
                  : isTurn
                  ? `bg-gradient-to-r ${bannerGradient[p.color]} border-2 border-b-3 border-yellow-300 text-white shadow-md ring-2 ring-yellow-300`
                  : `bg-gradient-to-r ${bannerGradient[p.color]} border border-b-2 border-b-slate-950 text-white opacity-90`
              }`}
            >
              {/* Left: Seat Number + Avatar Icon + Player Name + Team/Partner Tag */}
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="relative flex items-center justify-center shrink-0">
                  <span className="text-xs sm:text-sm">
                    {p.type === 'human' ? '🦸' : '🤖'}
                  </span>
                  <span className="ml-0.5 px-1 py-0.1 rounded-full bg-slate-950/90 border border-amber-300/70 text-amber-300 text-[8px] font-black leading-tight">
                    #{idx + 1}
                  </span>
                </div>
                <div className="min-w-0 flex flex-col leading-none">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] sm:text-xs font-extrabold truncate text-white">
                      {p.name}
                    </span>
                    {isMe && (
                      <span className="text-[8px] px-1 py-0.2 rounded bg-amber-400 text-slate-950 font-black shrink-0">
                        YOU
                      </span>
                    )}
                    {isPartner && (
                      <span className="text-[8px] px-1 py-0.2 rounded bg-sky-300 text-slate-950 font-black shrink-0">
                        ALLY
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span
                      className={`w-2 h-2 rounded-full border shrink-0 ${dotFill[p.color]}`}
                    />
                    <span className="text-[8px] sm:text-[9px] font-bold text-white/90 truncate">
                      {seatPosLabel ? `${seatPosLabel} · ${subLabel}` : subLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: 5-in-a-Row Dots + Card Count Pill */}
              <div className="flex items-center gap-1 shrink-0">
                <div className="flex items-center gap-0.5 bg-black/30 px-1.5 py-0.5 rounded-md border border-white/15">
                  {Array.from({ length: targetRows }).map((_, sIdx) => {
                    const earned = sIdx < p.rowsCompleted;
                    return (
                      <span
                        key={sIdx}
                        className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border ${
                          earned
                            ? dotFill[p.color]
                            : 'bg-slate-800/90 border-slate-500'
                        }`}
                        title={`5-in-a-Rows: ${p.rowsCompleted}/${targetRows}`}
                      />
                    );
                  })}
                  <span className="text-[9px] font-black text-white ml-0.5">
                    {p.rowsCompleted}/{targetRows}
                  </span>
                </div>

                <div className="bg-slate-950/85 border border-white/20 rounded-md px-1.5 py-0.5 flex items-center gap-0.5 text-[10px] font-black text-white">
                  <span>{p.hand.length}</span>
                  <span className="text-[9px]">🃏</span>
                </div>
              </div>
            </div>
          );
        };

        if (players.length === 4) {
          // Clockwise Rounded-Rectangle Table Seating:
          // Top-Left: Seat #1 (index 0)  ──▶  Top-Right: Seat #2 (index 1)
          //      ▲                                         ▼
          // Bottom-Left: Seat #4 (index 3) ◀── Bottom-Right: Seat #3 (index 2, Partner)
          return (
            <div
              className={`relative w-full rounded-[20px] sm:rounded-[26px] p-1 sm:p-1.5 ${
                isClassic
                  ? 'bg-slate-950/80 border-2 border-emerald-500/40 shadow-inner'
                  : 'bg-slate-950/55 border-2 border-amber-400/60 shadow-inner'
              }`}
            >
              {/* Center Rounded-Rectangle Table Rim Direction Pill */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/95 border border-amber-400/80 text-amber-300 text-[8px] font-black uppercase tracking-wider shadow">
                <span>↻ TABLE ORDER: #1 ➔ #2 ➔ #3 ➔ #4</span>
              </div>

              <div className="grid grid-cols-2 gap-1 sm:gap-1.5">
                {renderSeatCard(players[0], 0, 'SEAT 1')}
                {renderSeatCard(players[1], 1, 'SEAT 2')}
                {renderSeatCard(players[3], 3, 'SEAT 4')}
                {renderSeatCard(players[2], 2, 'SEAT 3')}
              </div>
            </div>
          );
        }

        return (
          <div
            className={`w-full grid gap-1 sm:gap-1.5 ${
              players.length >= 5 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {players.map((p, idx) => renderSeatCard(p, idx, `SEAT ${idx + 1}`))}
          </div>
        );
      })()}

    </div>
  );
};
