import React from 'react';
import { X, CheckCircle, ShieldAlert, Sparkles, Sword, HelpCircle } from 'lucide-react';

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-slate-900 border-2 border-amber-500 rounded-2xl shadow-2xl p-5 sm:p-7 text-slate-200 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
              <HelpCircle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-comic text-2xl sm:text-3xl text-amber-400 tracking-wide leading-none">
                HOW TO PLAY 5-IN-A-ROW
              </h2>
              <p className="text-xs text-slate-400 font-medium">
                Official Rules & Hero Clash Battle Mechanics
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content sections */}
        <div className="space-y-4 pt-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
          {/* Objective */}
          <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700/80">
            <h3 className="font-bold text-amber-300 text-sm sm:text-base flex items-center gap-2 mb-1">
              <CheckCircle className="w-4 h-4 text-amber-400" />
              2 vs. 2 Team Clash Objective (4 Players · 2 Teams)
            </h3>
            <p>
              5-in-a-Row is played with <strong className="text-white">4 players across 2 teams (2 vs. 2)</strong>: <strong className="text-sky-400">Team 1 (Blue Chips)</strong> vs. <strong className="text-rose-400">Team 2 (Red Chips)</strong>. Partners sit in alternating seats and share the same chip color on the 10×10 board. The first team to connect <strong className="text-amber-400">2 completed 5-chip lines</strong> wins!
            </p>
          </div>

          {/* Turn order */}
          <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700/80">
            <h3 className="font-bold text-sky-300 text-sm sm:text-base flex items-center gap-2 mb-1">
              <Sparkles className="w-4 h-4 text-sky-400" />
              Turn by Turn (6 Cards per Player)
            </h3>
            <ol className="list-decimal list-inside space-y-1 text-slate-300">
              <li>Turns alternate between teams around the table (Team 1 → Team 2 → Team 1 Partner → Team 2 Partner).</li>
              <li>Choose a card from your 6-card hand and place your team's chip on a matching board space to build onto your or your partner's chips.</li>
              <li>Draw a fresh card from the deck automatically at the end of your turn.</li>
            </ol>
          </div>

          {/* The Jacks: Comic Powers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 2-Eyed Jack */}
            <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40">
              <div className="flex items-center gap-2 mb-1 text-emerald-400 font-bold">
                <Sparkles className="w-4 h-4" />
                <span>Two-Eyed Jacks (J♣ & J♦)</span>
              </div>
              <p className="text-xs text-emerald-200/90">
                <strong className="text-white">WILD HERO CARD!</strong> You can place a chip on <em>any open space</em> on the board (except the 4 free corners). Use it to complete a 5-in-a-row or block an opponent!
              </p>
            </div>

            {/* 1-Eyed Jack */}
            <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40">
              <div className="flex items-center gap-2 mb-1 text-red-400 font-bold">
                <Sword className="w-4 h-4" />
                <span>One-Eyed Jacks (J♠ & J♥)</span>
              </div>
              <p className="text-xs text-red-200/90">
                <strong className="text-white">REMOVER STRIKE!</strong> Remove one of your opponent's chips from the board! <em>Crucial restriction:</em> You cannot remove a chip that is already locked inside an active completed 5-in-a-row.
              </p>
            </div>
          </div>

          {/* Corners & Sharing Rules */}
          <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700/80 space-y-2">
            <h3 className="font-bold text-amber-300 text-sm sm:text-base flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              Corner Free Spaces &amp; Line Locking
            </h3>
            <ul className="space-y-1.5 list-disc list-inside text-xs sm:text-sm">
              <li>
                <strong className="text-white">4 Free Corner Spaces:</strong> The four corners of the board are Wild/Free spaces. They act as a chip of any color. You only need 4 chips connecting to a corner space to complete a 5-in-a-row!
              </li>
              <li>
                <strong className="text-white">5-in-a-Row Protection:</strong> Once a 5-in-a-row is formed, it is permanently locked with a golden battle shield. Opponents cannot remove these chips!
              </li>
              <li>
                <strong className="text-white">Chip Sharing:</strong> Two 5-in-a-row lines of the same player may share at most <em>one common chip</em> (for instance, the center pivot of an intersecting 'X' or '+' shape).
              </li>
              <li>
                <strong className="text-white">Dead Card Rule:</strong> If you hold a card whose two matching board spaces are both occupied, it is a Dead Card. Simply tap the Dead Card badge on your turn to discard and draw a replacement without forfeiting your turn!
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-5 pt-3 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-red-600 hover:from-amber-400 hover:to-red-500 text-slate-950 font-bold text-sm tracking-wide shadow-lg transition active:scale-95"
          >
            Got It, Let's Clash!
          </button>
        </div>
      </div>
    </div>
  );
};
