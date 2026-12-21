import React from 'react';
import {
  Play,
  Pause,
  Save,
  RotateCcw,
  LogOut,
  Bot,
  Trash2,
  Clock,
  Sparkles,
} from 'lucide-react';
import { soundFx } from '../utils/audio';
import {
  SavedGameEnvelope,
  formatSavedTimeAgo,
} from '../utils/savedGamesManager';
import { shouldHideApkShareUi } from '../utils/portalEnvironment';

interface GamePauseSaveModalProps {
  isOpen: boolean;
  gameTitle: string;
  isMultiplayer: boolean;
  isClassic?: boolean;
  summaryText?: string;
  onResume: () => void;
  onSaveAndExit?: () => void;
  onRestart?: () => void;
  onDiscardAndExit?: () => void;
  onAbandonOrLeave?: () => void;
}

export const GamePauseSaveModal: React.FC<GamePauseSaveModalProps> = ({
  isOpen,
  gameTitle,
  isMultiplayer,
  summaryText,
  onResume,
  onSaveAndExit,
  onRestart,
  onDiscardAndExit,
  onAbandonOrLeave,
}) => {
  if (!isOpen) return null;
  const handleExit = onAbandonOrLeave || onDiscardAndExit || onResume;

  return (
    <div
      className="fixed inset-0 z-[190] bg-slate-950/88 backdrop-blur-md flex items-center justify-center p-4 select-none"
      onClick={onResume}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 via-[#15192b] to-slate-950 border-2 border-amber-400 shadow-[0_24px_70px_rgba(0,0,0,0.95)] p-5 sm:p-6 space-y-4 animate-pop"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 shadow">
              <Pause className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400 block">
                {isMultiplayer ? 'Multiplayer Match Menu' : 'Match Paused · Offline Save Ready'}
              </span>
              <h3 className="font-comic text-2xl sm:text-3xl text-white tracking-wide leading-none mt-0.5">
                {gameTitle}
              </h3>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
            {isMultiplayer ? 'LIVE TABLE' : 'PAUSED'}
          </span>
        </div>

        {summaryText && (
          <div className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800 text-xs text-slate-300 flex items-center justify-between gap-2">
            <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">
              Current Status:
            </span>
            <span className="font-extrabold text-amber-300 text-right">{summaryText}</span>
          </div>
        )}

        {isMultiplayer ? (
          <div className="p-3.5 rounded-2xl bg-indigo-950/60 border border-indigo-400/40 text-xs text-indigo-100 leading-relaxed flex items-start gap-2.5">
            <Bot className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <strong className="text-amber-300 block mb-0.5">
                Smart AI Bot Takeover Enabled
              </strong>
              If you leave or close the app during a multiplayer game, an{' '}
              <strong className="text-emerald-300">AI Bot automatically takes over your hand</strong>{' '}
              and plays the rest of the match so other players can finish without interruption!
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-100 leading-relaxed flex items-start gap-2.5">
            <Save className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-emerald-300 block mb-0.5">
                {shouldHideApkShareUi()
                  ? 'Local Device Save (Works Offline)'
                  : 'Local Device Save (Works Offline & in APK)'}
              </strong>
              Tap <strong>Save &amp; Exit</strong> below to store your exact cards, scores, and turn{' '}
              {shouldHideApkShareUi() ? 'on this device' : 'on your phone'}. You can resume anytime from the lobby!
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          {/* 1. Resume Game */}
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              onResume();
            }}
            className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-300 hover:to-teal-400 text-slate-950 font-comic text-xl tracking-wider uppercase border-2 border-white shadow-lg flex items-center justify-center gap-2 cursor-pointer active:translate-y-0.5 transition"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            <span>Resume Match</span>
          </button>

          {/* 2. Save & Exit (Solo Mode) */}
          {!isMultiplayer && onSaveAndExit && (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onSaveAndExit();
              }}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider border-2 border-amber-200 shadow-lg flex items-center justify-center gap-2 cursor-pointer active:translate-y-0.5 transition"
            >
              <Save className="w-4 h-4" />
              <span>Save &amp; Exit (Resume Later)</span>
            </button>
          )}

          {/* 3. Restart Match (Solo Mode) */}
          {!isMultiplayer && onRestart && (
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onRestart();
              }}
              className="w-full py-2.5 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-extrabold text-xs uppercase tracking-wider border border-slate-600 flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <RotateCcw className="w-4 h-4 text-sky-400" />
              <span>Restart Match From Beginning</span>
            </button>
          )}

          {/* 4. Leave / Abandon */}
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              handleExit();
            }}
            className="w-full py-2.5 px-4 rounded-2xl bg-rose-950/80 hover:bg-rose-900/90 text-rose-200 font-extrabold text-xs uppercase tracking-wider border border-rose-500/50 flex items-center justify-center gap-2 cursor-pointer transition"
          >
            {isMultiplayer ? (
              <>
                <Bot className="w-4 h-4 text-amber-300" />
                <span>Leave Match (AI Bot Takes Over Your Seat)</span>
              </>
            ) : (
              <>
                <LogOut className="w-4 h-4 text-rose-400" />
                <span>Abandon Match &amp; Delete Save</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ResumeSavedGameBannerProps {
  savedEnvelope?: SavedGameEnvelope | null;
  gameTitle?: string;
  gameName?: string;
  savedAt?: number;
  summary?: string;
  isClassic?: boolean;
  onResumeSaved?: () => void;
  onDiscardSaved?: () => void;
  onResume?: () => void;
  onDiscard?: () => void;
}

export const ResumeSavedGameBanner: React.FC<ResumeSavedGameBannerProps> = ({
  savedEnvelope,
  gameTitle,
  gameName,
  savedAt,
  summary,
  onResumeSaved,
  onDiscardSaved,
  onResume,
  onDiscard,
}) => {
  const effectiveSavedAt = savedAt ?? savedEnvelope?.savedAt;
  const effectiveSummary = summary ?? savedEnvelope?.summary ?? savedEnvelope?.summaryText;
  const effectiveTitle = gameName || gameTitle || 'Saved Game';
  const handleResume = onResume || onResumeSaved;
  const handleDiscard = onDiscard || onDiscardSaved;

  if (!effectiveSavedAt || !handleResume || !handleDiscard) return null;

  return (
    <div className="w-full mb-3 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-950 border-2 border-emerald-400 shadow-[0_10px_30px_rgba(16,185,129,0.25)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pop">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-emerald-400/20 border border-emerald-400 flex items-center justify-center text-emerald-300 shrink-0 shadow">
          <Save className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> SAVED MATCH READY
            </span>
            <span className="text-[11px] text-emerald-300/90 font-semibold flex items-center gap-1">
              <Clock className="w-3 h-3" /> {formatSavedTimeAgo(effectiveSavedAt)}
            </span>
          </div>
          <div className="font-extrabold text-xs sm:text-sm text-white truncate mt-1">
            {effectiveTitle}: <span className="text-amber-300">{effectiveSummary}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundFx.playButton();
            handleResume();
          }}
          className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
        >
          <Play className="w-4 h-4 fill-slate-950" />
          <span>Resume Game</span>
        </button>
        <button
          type="button"
          onClick={() => {
            soundFx.playButton();
            handleDiscard();
          }}
          title="Discard saved game"
          className="p-2.5 rounded-xl bg-slate-900 hover:bg-rose-950 border border-slate-700 hover:border-rose-500 text-slate-300 hover:text-rose-300 cursor-pointer transition"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
