import React, { useState, useEffect } from 'react';
import { Sparkles, Coins, Trophy, Swords } from 'lucide-react';
import { CareerGameId } from '../utils/careerStatsManager';
import { MatchRewardNotification } from '../utils/arcadeProgressionManager';

interface TableEmoteOverlayProps {
  activeGame: CareerGameId;
  showEmoteButton?: boolean;
}

/**
 * Renders Post-Match Progression Reward Toast Banners (Coins, XP, Level Up, Boss Defeated).
 * The duplicate bottom-right floating emoji button has been removed since all 4 games use InGameChatBox
 * with 2D/3D emojis and automatic AI bot chat replies.
 */
export const TableEmoteOverlay: React.FC<TableEmoteOverlayProps> = () => {
  const [rewardBanner, setRewardBanner] = useState<MatchRewardNotification | null>(null);

  useEffect(() => {
    const handleMatchReward = (e: Event) => {
      const custom = e as CustomEvent<MatchRewardNotification>;
      if (custom.detail) {
        const detail = custom.detail;
        setRewardBanner(detail);
        window.setTimeout(() => {
          setRewardBanner((curr: MatchRewardNotification | null) =>
            curr?.id === detail.id ? null : curr
          );
        }, 6500);
      }
    };
    window.addEventListener('arcade-match-reward', handleMatchReward);
    return () => {
      window.removeEventListener('arcade-match-reward', handleMatchReward);
    };
  }, []);

  if (!rewardBanner) return null;

  return (
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[70] w-[92vw] max-w-md pointer-events-none">
      <div className="p-3.5 rounded-2xl bg-slate-950/95 border-2 border-amber-400 shadow-2xl text-white flex flex-col gap-1.5 animate-bounce">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
            <Sparkles className="w-4 h-4" /> Arcade Match Rewards
          </span>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-300 text-xs font-black flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" /> +{rewardBanner.coinsEarned} Coins
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-emerald-400/20 border border-emerald-400/50 text-emerald-300 text-xs font-black">
              +{rewardBanner.xpEarned} XP
            </span>
          </div>
        </div>

        {rewardBanner.leveledUp && (
          <div className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4" /> LEVEL UP! You reached Level {rewardBanner.newLevel}!
          </div>
        )}

        {rewardBanner.bossDefeatedName && (
          <div className="px-2.5 py-1 rounded-xl bg-rose-500/30 border border-rose-400 text-rose-200 text-xs font-extrabold flex items-center justify-center gap-1.5">
            <Swords className="w-4 h-4 text-amber-300" /> BOSS DEFEATED:{' '}
            {rewardBanner.bossDefeatedName}!
          </div>
        )}

        {rewardBanner.questsCompletedCount > 0 && (
          <div className="text-[11px] font-bold text-emerald-300 text-center">
            {rewardBanner.questsCompletedCount} Daily Quest
            {rewardBanner.questsCompletedCount > 1 ? 's' : ''} Completed! Claim in Daily / Pass!
          </div>
        )}
      </div>
    </div>
  );
};
