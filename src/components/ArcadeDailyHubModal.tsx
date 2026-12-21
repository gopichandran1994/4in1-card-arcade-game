import React, { useState, useEffect } from 'react';
import {
  X,
  Coins,
  Sparkles,
  Flame,
  Calendar,
  Swords,
  ShoppingBag,
  CheckCircle2,
  Gift,
  Play,
  Lock,
} from 'lucide-react';
import { VisualStyleTheme } from './StayAliveGame';
import { CareerGameId, GAME_LABELS } from '../utils/careerStatsManager';
import { COLOR_CLASH_CHARACTER_AVATARS } from '../utils/colorClashLogic';
import { DONKEY_AVATARS } from '../utils/donkeyLogic';
import {
  ArcadeProgressionData,
  BOSS_LADDER_STAGES,
  LOGIN_STREAK_REWARDS,
  SHOP_COSMETICS,
  ShopCosmeticItem,
  buyOrEquipCosmetic,
  canClaimDailyLogin,
  canPlayDailyLuckyFlip,
  claimDailyLoginReward,
  claimDailyQuestReward,
  claimGrandSlamChest,
  equipPlayerTitle,
  getLevelAndRankInfo,
  isAvatarUnlocked,
  loadArcadeProgression,
  playDailyLuckyCardFlip,
  selectActiveBossStage,
  triggerEquippedVictoryConfetti,
  unlockCharacterAvatarWithCoins,
} from '../utils/arcadeProgressionManager';
import { soundFx } from '../utils/audio';
import { getComicProfileAvatarById } from '../utils/profileAvatars';
import { useMobileBackHandler } from '../utils/mobileBackNavigation';
import {
  Y8CloudSaveStatus,
  getY8CloudSaveStatus,
  isY8Platform,
  promptY8Login,
  requestY8RewardedCoins,
} from '../utils/y8Ads';
import { isGamePixPlatform, requestGamePixRewardedCoins } from '../utils/gamepixAds';

interface ArcadeDailyHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  visualTheme: VisualStyleTheme;
  onSelectGame: (game: CareerGameId) => void;
  initialTab?: 'DAILY' | 'QUESTS' | 'BOSSES' | 'SHOP';
}

export const ArcadeDailyHubModal: React.FC<ArcadeDailyHubModalProps> = ({
  isOpen,
  onClose,
  visualTheme,
  onSelectGame,
  initialTab = 'DAILY',
}) => {
  const isClassic = visualTheme === 'classic';
  const [activeTab, setActiveTab] = useState<'DAILY' | 'QUESTS' | 'BOSSES' | 'SHOP'>(initialTab);
  const [prog, setProg] = useState<ArcadeProgressionData>(() => loadArcadeProgression());
  const [shopFilter, setShopFilter] = useState<
    'ALL' | 'avatars' | 'frame' | 'table' | 'confetti' | 'title'
  >('ALL');
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [revealedCards, setRevealedCards] = useState<Array<{
    label: string;
    coins: number;
    xp: number;
    icon: string;
  }> | null>(null);
  const [pickedCardIdx, setPickedCardIdx] = useState<number | null>(null);
  const [y8CloudStatus, setY8CloudStatus] = useState<Y8CloudSaveStatus>(() =>
    getY8CloudSaveStatus()
  );

  useMobileBackHandler(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setProg(loadArcadeProgression());
    setY8CloudStatus(getY8CloudSaveStatus());
    const handleUpdate = () => setProg(loadArcadeProgression());
    const handleY8Status = (e: Event) => {
      const detail = (e as CustomEvent<{ status?: Y8CloudSaveStatus }>).detail;
      if (detail?.status) setY8CloudStatus(detail.status);
    };
    window.addEventListener('arcade-progression-updated', handleUpdate);
    window.addEventListener('y8-cloud-save-status', handleY8Status);
    return () => {
      window.removeEventListener('arcade-progression-updated', handleUpdate);
      window.removeEventListener('y8-cloud-save-status', handleY8Status);
    };
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const levelInfo = getLevelAndRankInfo(prog.xp);
  const canClaimLoginToday = canClaimDailyLogin(prog);
  const canFlipToday = canPlayDailyLuckyFlip(prog);

  const showQuickToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => {
      setStatusToast(curr => (curr === msg ? null : curr));
    }, 3200);
  };

  const equippedFrameObj =
    SHOP_COSMETICS.find(c => c.id === prog.equippedFrameId) || SHOP_COSMETICS[0];
  const equippedProfileAvatar = getComicProfileAvatarById(prog.equippedProfileAvatarId);

  const unclaimedQuestsCount = prog.dailyQuests.filter(q => q.progress >= q.target && !q.claimed).length;
  const allQuestsComplete =
    prog.dailyQuests.length > 0 && prog.dailyQuests.every(q => q.progress >= q.target);
  const canClaimGrandSlam = allQuestsComplete && !prog.grandSlamChestClaimed;

  const handleWatchRewardedAd = () => {
    const onRewardResult = (result: 'rewarded' | 'unavailable' | 'dismissed') => {
      if (result === 'rewarded') { setProg(loadArcadeProgression()); showQuickToast('Reward unlocked! +250 Arcade Coins!'); soundFx.playVictory(); }
      else if (result === 'dismissed') showQuickToast('Ad closed early. No coins were added.');
      else showQuickToast('No rewarded ad is available right now. Please try again later.');
    };
    if (isGamePixPlatform()) {
      void requestGamePixRewardedCoins(onRewardResult);
      return;
    }
    void requestY8RewardedCoins(onRewardResult);
  };

  const handleClaimLogin = () => {
    const res = claimDailyLoginReward();
    if (res) {
      if (!res.leveledUp) {
        soundFx.playVictory();
      }
      setProg(res.updated);
      showQuickToast(
        `Day ${res.dayClaimed} Streak Claimed! +${res.rewardCoins} Coins & +${res.rewardXp} XP!`
      );
    }
  };

  const handleFlipCard = (idx: number) => {
    const res = playDailyLuckyCardFlip(idx);
    if (res) {
      if (!res.leveledUp) {
        soundFx.playVictory();
      }
      setProg(res.updated);
      setPickedCardIdx(idx);
      setRevealedCards(res.allCards);
      showQuickToast(`Lucky Flip: ${res.rewardLabel}!`);
    }
  };

  const handleClaimQuest = (questId: string, coins: number, xp: number) => {
    const res = claimDailyQuestReward(questId);
    if (res) {
      if (!res.leveledUp) {
        soundFx.playVictory();
      }
      setProg(res.updated);
      showQuickToast(`Quest Complete! +${coins} Coins & +${xp} XP!`);
    }
  };

  const handleClaimGrandSlam = () => {
    const res = claimGrandSlamChest();
    if (res) {
      if (!res.leveledUp) {
        soundFx.playVictory();
      }
      setProg(res.updated);
      showQuickToast('GRAND SLAM MYSTERY CHEST! +500 Coins & +300 XP!');
    }
  };

  const handleChallengeBoss = (stage: number, game: CareerGameId) => {
    soundFx.playButton();
    const updated = selectActiveBossStage(stage);
    setProg(updated);
    onClose();
    onSelectGame(game);
  };

  const handleBuyOrEquip = (item: ShopCosmeticItem) => {
    const res = buyOrEquipCosmetic(item.id);
    soundFx.playButton();
    setProg(res.updated);
    if (res.action === 'purchased') {
      showQuickToast(`Unlocked & Equipped ${item.name}!`);
    } else if (res.action === 'equipped') {
      showQuickToast(`Equipped ${item.name}!`);
    } else {
      showQuickToast(
        `Need ${item.priceCoins.toLocaleString()} Coins to unlock ${item.name}!`
      );
    }
  };

  const filteredShopItems = SHOP_COSMETICS.filter(item =>
    shopFilter === 'ALL' ? true : item.category === shopFilter
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div
        className={`relative w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-3xl overflow-hidden shadow-2xl ${
          isClassic
            ? 'bg-slate-900 border border-amber-400/40 text-slate-100'
            : 'bg-slate-900 border-4 border-amber-400 comic-shadow-lg text-white'
        }`}
      >
        {/* Top Player Pass Header */}
        <div
          className={`px-3 sm:px-6 py-2.5 sm:py-4 flex flex-col gap-2 border-b ${
            isClassic
              ? 'bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950/40 border-slate-800'
              : 'bg-gradient-to-r from-slate-950 via-[#1e1338] to-slate-950 border-b-4 border-amber-400'
          }`}
        >
          {/* Row 1: Avatar Badge + Title + Coins + Close Button */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-slate-950 overflow-hidden shrink-0 ${
                  equippedFrameObj?.previewBadge || 'ring-2 ring-amber-400'
                }`}
              >
                <img
                  src={equippedProfileAvatar.imageUrl}
                  alt={equippedProfileAvatar.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-0 inset-x-0 bg-slate-950/85 text-[9px] sm:text-[10px] font-black text-amber-300 text-center leading-tight py-0.5 tabular-nums">
                  LV.{levelInfo.level}
                </span>
              </div>
              <div className="min-w-0">
                <h2
                  className={
                    isClassic
                      ? 'font-extrabold text-sm sm:text-xl text-white leading-tight'
                      : 'font-comic text-lg sm:text-2xl text-amber-400 tracking-wide leading-tight'
                  }
                >
                  ARCADE PASS &amp; DAILY REWARDS
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[10px] font-extrabold">
                    🎖️ {prog.equippedTitle}
                  </span>
                  <span className="text-[11px] font-extrabold text-emerald-300 whitespace-nowrap">
                    · {levelInfo.rankName}
                  </span>
                </div>
              </div>
            </div>

            {/* Coins Balance & Close Button */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-2xl bg-slate-950 border-2 border-amber-400/80 flex items-center gap-1 sm:gap-1.5 shadow-md">
                <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                <span className="font-black text-xs sm:text-base text-amber-300">
                  {prog.coins.toLocaleString()}
                </span>
                <span className="hidden xs:inline text-[10px] font-bold text-slate-400 uppercase">
                  Coins
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  onClose();
                }}
                className="p-1.5 sm:p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer active:scale-95"
                title="Close"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Row 2: Compact XP Progress Bar */}
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-700">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500 transition-all duration-500"
                style={{ width: `${levelInfo.progressPercent}%` }}
              />
            </div>
            <span className="text-[10px] font-bold text-slate-300 whitespace-nowrap">
              {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP to LV.{levelInfo.level + 1}
            </span>
          </div>
        </div>

        {/* Navigation Tabs: 2x2 Grid on Mobile Portrait so full headers are always readable, 4-Column Row on Tablet/Desktop */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 px-3 sm:px-6 py-2.5 bg-slate-950/95 border-b border-slate-800">
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setActiveTab('DAILY');
            }}
            className={`relative py-2 px-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'DAILY'
                ? 'bg-amber-400 text-slate-950 shadow-md'
                : 'bg-slate-900 text-slate-200 hover:bg-slate-800 border border-slate-700'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="whitespace-nowrap">Daily Streak &amp; Flip</span>
            {(canClaimLoginToday || canFlipToday) && (
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setActiveTab('QUESTS');
            }}
            className={`relative py-2 px-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'QUESTS'
                ? 'bg-emerald-400 text-slate-950 shadow-md'
                : 'bg-slate-900 text-slate-200 hover:bg-slate-800 border border-slate-700'
            }`}
          >
            <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="whitespace-nowrap">Daily Quests</span>
            {(unclaimedQuestsCount > 0 || canClaimGrandSlam) && (
              <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-black shrink-0">
                {unclaimedQuestsCount + (canClaimGrandSlam ? 1 : 0)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setActiveTab('BOSSES');
            }}
            className={`relative py-2 px-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'BOSSES'
                ? 'bg-rose-500 text-white shadow-md'
                : 'bg-slate-900 text-slate-200 hover:bg-slate-800 border border-slate-700'
            }`}
          >
            <Swords className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="whitespace-nowrap">
              Boss Ladder ({prog.claimedBossStages.length}/10)
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setActiveTab('SHOP');
            }}
            className={`relative py-2 px-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'SHOP'
                ? 'bg-purple-400 text-slate-950 shadow-md'
                : 'bg-slate-900 text-slate-200 hover:bg-slate-800 border border-slate-700'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="whitespace-nowrap">Cosmetic Shop</span>
          </button>
        </div>

        {(isY8Platform() || isGamePixPlatform()) && (
          <div className="mx-3 sm:mx-6 mt-3 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleWatchRewardedAd}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-emerald-300 bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 shadow-lg hover:bg-emerald-400 active:scale-95 cursor-pointer"
            >
              <Play className="h-4 w-4" /> Watch an Ad · Earn 250 Coins
            </button>
            {isY8Platform() && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs font-bold text-slate-200">
                <span
                  className={`h-2 w-2 rounded-full ${
                    y8CloudStatus === 'saved'
                      ? 'bg-emerald-400'
                      : y8CloudStatus === 'syncing'
                      ? 'bg-amber-400 animate-pulse'
                      : y8CloudStatus === 'error'
                      ? 'bg-rose-400'
                      : 'bg-slate-400'
                  }`}
                />
                <span>
                  {y8CloudStatus === 'saved'
                    ? 'Y8 Cloud Saved'
                    : y8CloudStatus === 'syncing'
                    ? 'Syncing Cloud Save…'
                    : y8CloudStatus === 'error'
                    ? 'Cloud Save Retry Pending'
                    : 'Local Save (Guest)'}
                </span>
                {y8CloudStatus === 'guest' && (
                  <button
                    type="button"
                    onClick={() => promptY8Login()}
                    className="ml-1 rounded-lg bg-amber-400 px-2 py-0.5 text-[11px] font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
                  >
                    Sign In
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Status Toast Banner */}
        {statusToast && (
          <div className="mx-4 mt-2.5 px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-200 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 animate-bounce">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{statusToast}</span>
          </div>
        )}

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-5">
          {/* ================================================================= */}
          {/* TAB 1: 7-DAY LOGIN STREAK & DAILY LUCKY CARD FLIP                 */}
          {/* ================================================================= */}
          {activeTab === 'DAILY' && (
            <div className="space-y-6">
              {/* 7-Day Login Streak */}
              <div className="p-3.5 sm:p-5 rounded-2xl bg-slate-950/90 border border-amber-400/40">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-extrabold text-sm sm:text-lg text-amber-300 flex items-center gap-1.5">
                      <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-orange-400 shrink-0" />
                      <span>7-Day Daily Login Streak</span>
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-400">
                      Tap today&apos;s highlighted Coin card below to claim your daily bonus instantly!
                    </p>
                  </div>
                  <div className="px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[11px] sm:text-xs font-extrabold">
                    Current Streak: {prog.loginStreak}{' '}
                    {prog.loginStreak === 1 ? 'Day' : 'Days'}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 mb-3">
                  {LOGIN_STREAK_REWARDS.map(item => {
                    const currentCycleDay = canClaimLoginToday
                      ? (prog.loginStreak % 7) + 1
                      : ((prog.loginStreak - 1 + 7) % 7) + 1;
                    const isClaimed =
                      item.day < currentCycleDay ||
                      (item.day === currentCycleDay && !canClaimLoginToday);
                    const isNextToClaim = item.day === currentCycleDay && canClaimLoginToday;

                    return (
                      <button
                        key={item.day}
                        type="button"
                        onClick={() => {
                          if (canClaimLoginToday) {
                            handleClaimLogin();
                          } else {
                            soundFx.playButton();
                            showQuickToast(
                              isClaimed
                                ? `Day ${item.day} reward already claimed!`
                                : `Come back on Day ${item.day} to claim +${item.coins} Coins!`
                            );
                          }
                        }}
                        className={`p-2.5 rounded-xl border flex flex-col items-center justify-between text-center transition ${
                          isNextToClaim
                            ? 'bg-gradient-to-b from-amber-500/35 to-orange-600/25 border-2 border-amber-400 shadow-lg scale-[1.02] cursor-pointer active:scale-95 ring-2 ring-amber-400/40'
                            : isClaimed
                            ? 'bg-emerald-950/40 border-emerald-500/40 opacity-85 cursor-pointer'
                            : 'bg-slate-900 border-slate-800 cursor-pointer hover:border-slate-700'
                        }`}
                      >
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-300">
                          Day {item.day}
                        </span>
                        <div className="my-1 text-xl sm:text-2xl">{item.icon}</div>
                        <div className="text-xs font-extrabold text-amber-300">
                          +{item.coins} Coins
                        </div>
                        <div className="text-[10px] font-bold text-emerald-300">
                          +{item.xp} XP
                        </div>
                        {isNextToClaim ? (
                          <span className="mt-1.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow animate-pulse">
                            TAP TO CLAIM!
                          </span>
                        ) : isClaimed ? (
                          <span className="mt-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black flex items-center gap-0.5">
                            <CheckCircle2 className="w-3 h-3" /> Claimed
                          </span>
                        ) : (
                          <span className="mt-1 text-[9px] font-bold text-slate-500">
                            Day {item.day}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={!canClaimLoginToday}
                  onClick={handleClaimLogin}
                  className={`w-full py-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition ${
                    canClaimLoginToday
                      ? 'bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 text-slate-950 shadow-lg cursor-pointer active:scale-95'
                      : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Gift className="w-4 h-4" />
                  <span>
                    {canClaimLoginToday
                      ? 'Tap Above Coin Card or Here to Claim Today’s Bonus!'
                      : 'Today’s Login Bonus Claimed — Come Back Tomorrow!'}
                  </span>
                </button>
              </div>

              {/* Daily 4-Card Mystery Lucky Card Flip */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-purple-400/40">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                  <div>
                    <h3 className="font-extrabold text-base sm:text-lg text-purple-300 flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-amber-400" />
                      <span>Daily Mystery Lucky Card Flip (4-in-1 Pick)</span>
                    </h3>
                    <p className="text-xs text-slate-400">
                      Pick 1 of the 4 face-down Arcade Cards each day for an instant Coin &amp; XP prize!
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-400/40 text-purple-200 text-xs font-bold">
                    {canFlipToday
                      ? '1 Free Flip Ready!'
                      : `Today: ${prog.lastLuckyFlipReward || 'Claimed'}`}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[0, 1, 2, 3].map(idx => {
                    const cardSuitIcons = [
                      '🟥 Color Clash Wild',
                      '💣 Stay Alive Bomb',
                      '🃏 5-in-a-Row Jack',
                      '♠️ Ace of Spades',
                    ];
                    const isRevealed = !canFlipToday;
                    const cardReward = revealedCards?.[idx];
                    const isPicked = pickedCardIdx === idx;

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={isRevealed}
                        onClick={() => handleFlipCard(idx)}
                        className={`relative h-36 sm:h-40 rounded-2xl p-3 flex flex-col items-center justify-center text-center transition-all ${
                          !isRevealed
                            ? 'bg-gradient-to-br from-indigo-900 via-purple-900 to-slate-950 border-2 border-amber-400 hover:-translate-y-1 hover:shadow-xl cursor-pointer'
                            : isPicked
                            ? 'bg-gradient-to-br from-amber-500/30 via-emerald-600/20 to-slate-950 border-2 border-emerald-400 shadow-lg scale-[1.02]'
                            : 'bg-slate-900/70 border border-slate-800 opacity-75'
                        }`}
                      >
                        {!isRevealed ? (
                          <>
                            <div className="w-11 h-11 rounded-full bg-amber-400/20 border border-amber-300 flex items-center justify-center text-2xl mb-2">
                              🎴
                            </div>
                            <div className="text-xs font-extrabold text-amber-300">TAP TO FLIP</div>
                            <div className="text-[10px] font-semibold text-purple-200 mt-1">
                              {cardSuitIcons[idx]}
                            </div>
                          </>
                        ) : (
                          <>
                            {isPicked && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-black uppercase mb-1">
                                YOUR PICK
                              </span>
                            )}
                            <div className="text-2xl mb-1">{cardReward?.icon || '👑'}</div>
                            <div className="text-xs font-extrabold text-white">
                              {cardReward?.label || prog.lastLuckyFlipReward || 'Lucky Prize'}
                            </div>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: 4-GAME DAILY QUESTS & GRAND SLAM CHEST                     */}
          {/* ================================================================= */}
          {activeTab === 'QUESTS' && (
            <div className="space-y-4">
              {/* Grand Slam Mystery Chest Banner */}
              <div
                className={`p-4 sm:p-5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                  canClaimGrandSlam
                    ? 'bg-gradient-to-r from-amber-500/30 via-emerald-500/20 to-slate-950 border-2 border-amber-400'
                    : 'bg-slate-950/90 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400 flex items-center justify-center text-2xl shrink-0">
                    🎁
                  </div>
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                      The 4-Game Daily Tour · Grand Slam Bonus
                    </div>
                    <h3 className="font-extrabold text-base sm:text-lg text-white">
                      Complete All 4 Daily Quests (+500 Coins &amp; +300 XP)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Play across Color Clash, Stay Alive, 5-in-a-Row &amp; Donkey Clash every day!
                    </p>
                  </div>
                </div>

                {prog.grandSlamChestClaimed ? (
                  <span className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-extrabold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Grand Slam Claimed!
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!canClaimGrandSlam}
                    onClick={handleClaimGrandSlam}
                    className={`px-4 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm transition ${
                      canClaimGrandSlam
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-lg cursor-pointer active:scale-95'
                        : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {canClaimGrandSlam
                      ? 'Open Grand Slam Chest!'
                      : `${prog.dailyQuests.filter(q => q.progress >= q.target).length}/4 Quests Done`}
                  </button>
                )}
              </div>

              {/* Individual Daily Quests */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {prog.dailyQuests.map(quest => {
                  const isDone = quest.progress >= quest.target;
                  const pct = Math.min(100, Math.round((quest.progress / quest.target) * 100));

                  return (
                    <div
                      key={quest.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                        isDone && !quest.claimed
                          ? 'bg-emerald-950/40 border-2 border-emerald-400'
                          : 'bg-slate-950/90 border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded-md bg-slate-800 text-amber-300 text-[10px] font-extrabold uppercase">
                            {GAME_LABELS[quest.game]}
                          </span>
                          <span className="text-xs font-extrabold text-amber-300">
                            +{quest.rewardCoins} Coins · +{quest.rewardXp} XP
                          </span>
                        </div>
                        <h4 className="font-extrabold text-sm sm:text-base text-white">
                          {quest.title}
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">{quest.description}</p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-1">
                          <span>Progress</span>
                          <span>
                            {quest.progress} / {quest.target}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800 mb-3">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-400 to-amber-400 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          {quest.claimed ? (
                            <span className="w-full py-2 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" /> Reward Claimed
                            </span>
                          ) : isDone ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleClaimQuest(quest.id, quest.rewardCoins, quest.rewardXp)
                              }
                              className="w-full py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer active:scale-95"
                            >
                              Claim +{quest.rewardCoins} Coins &amp; +{quest.rewardXp} XP
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.playButton();
                                onClose();
                                onSelectGame(quest.game);
                              }}
                              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>Play Now</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: 10-STAGE BOSS BATTLE LADDER ("BEAT THE ARCADE CHAMPIONS")  */}
          {/* ================================================================= */}
          {activeTab === 'BOSSES' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-950/60 via-slate-950 to-amber-950/40 border border-rose-500/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-rose-400">
                    Solo Campaign Ladder · 10 Arcade Champions
                  </div>
                  <h3 className="font-extrabold text-base sm:text-lg text-white">
                    Click &ldquo;Challenge Boss&rdquo; and win a match in their signature game!
                  </h3>
                  <p className="text-xs text-slate-400">
                    Active Boss Target:{' '}
                    <span className="text-amber-300 font-bold">
                      {prog.activeBossStage
                        ? `Stage #${prog.activeBossStage}: ${
                            BOSS_LADDER_STAGES.find(b => b.stage === prog.activeBossStage)?.name
                          }`
                        : 'Select a Boss below to start your challenge'}
                    </span>
                  </p>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold">
                  Bosses Defeated: {prog.claimedBossStages.length} / 10
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {BOSS_LADDER_STAGES.map(boss => {
                  const isDefeated = prog.claimedBossStages.includes(boss.stage);
                  const isUnlocked =
                    boss.stage === 1 ||
                    boss.stage <= prog.highestBossDefeated + 1 ||
                    isDefeated;
                  const isActiveTarget = prog.activeBossStage === boss.stage;

                  return (
                    <div
                      key={boss.stage}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition ${
                        isActiveTarget
                          ? 'bg-rose-950/40 border-2 border-amber-400 shadow-lg'
                          : isDefeated
                          ? 'bg-emerald-950/30 border-emerald-500/40'
                          : isUnlocked
                          ? 'bg-slate-950/90 border-slate-800'
                          : 'bg-slate-950/50 border-slate-900 opacity-60'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center text-2xl shrink-0">
                          {boss.avatarEmoji}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-rose-400">
                              STAGE #{boss.stage} · {boss.difficultyLabel}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 text-[10px] font-extrabold">
                              {GAME_LABELS[boss.game]}
                            </span>
                          </div>
                          <h4 className="font-extrabold text-base text-white truncate">
                            {boss.name}{' '}
                            <span className="text-xs font-semibold text-slate-400">
                              ({boss.title})
                            </span>
                          </h4>
                          <p className="text-xs italic text-slate-300 mt-1">{boss.taunt}</p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-amber-300">
                          Bounty: +{boss.rewardCoins} Coins · +{boss.rewardXp} XP
                        </div>

                        {isDefeated ? (
                          <button
                            type="button"
                            onClick={() => handleChallengeBoss(boss.stage, boss.game)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-300 text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Defeated · Rematch</span>
                          </button>
                        ) : isUnlocked ? (
                          <button
                            type="button"
                            onClick={() => handleChallengeBoss(boss.stage, boss.game)}
                            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-md cursor-pointer active:scale-95"
                          >
                            <Swords className="w-3.5 h-3.5" />
                            <span>Challenge Boss</span>
                          </button>
                        ) : (
                          <span className="px-3 py-1.5 rounded-xl bg-slate-900 text-slate-500 text-xs font-bold flex items-center gap-1">
                            <Lock className="w-3.5 h-3.5" /> Defeat Stage #{boss.stage - 1}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: COSMETIC SHOP & MASTERY TITLES                             */}
          {/* ================================================================= */}
          {activeTab === 'SHOP' && (
            <div className="space-y-4">
              {/* Unlocked Player Titles Quick Switcher */}
              <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-300">
                  Unlocked Mastery Titles (Tap to Equip):
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {prog.unlockedTitles.map(title => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setProg(equipPlayerTitle(title));
                        showQuickToast(`Equipped Title: "${title}"!`);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                        prog.equippedTitle === title
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-700'
                      }`}
                    >
                      🎖️ {title}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: 'All Items' },
                      { id: 'avatars', label: 'Character Avatars' },
                      { id: 'frame', label: 'Avatar Frames' },
                      { id: 'table', label: 'Table Felts' },
                      { id: 'confetti', label: 'Victory Confetti FX' },
                      { id: 'title', label: 'Prestige Titles' },
                    ] as const
                  ).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setShopFilter(tab.id);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        shopFilter === tab.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playVictory();
                    triggerEquippedVictoryConfetti(prog.equippedConfettiId);
                    showQuickToast('Previewing your equipped Victory Confetti FX!');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/50 text-purple-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Test Equipped Victory FX</span>
                </button>
              </div>

              {/* Character Avatars Section (1 Male & 1 Female Free per game, rest Frozen until purchased with Coins) */}
              {(shopFilter === 'ALL' || shopFilter === 'avatars') && (
                <div className="p-4 rounded-2xl bg-slate-950/90 border border-cyan-400/35 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-extrabold text-sm sm:text-base text-cyan-300 flex items-center gap-1.5">
                        <span>❄️ Character Avatars (Color Clash &amp; Donkey Clash)</span>
                      </h4>
                      <p className="text-xs text-slate-400">
                        1 Male &amp; 1 Female starter avatar are free. Play matches &amp; earn Coins to unfreeze the rest!
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-extrabold tabular-nums">
                      Unlocked:{' '}
                      {[...COLOR_CLASH_CHARACTER_AVATARS, ...DONKEY_AVATARS].filter(a =>
                        isAvatarUnlocked(a.id, prog)
                      ).length}{' '}
                      / {COLOR_CLASH_CHARACTER_AVATARS.length + DONKEY_AVATARS.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                    {[
                      ...COLOR_CLASH_CHARACTER_AVATARS.map(a => ({
                        id: a.id,
                        name: a.name,
                        gender: a.gender,
                        img: a.imageUrl,
                        ring: a.ringColor,
                        tagline: a.tagline,
                        priceCoins: a.priceCoins,
                        gameLabel: 'Color Clash',
                      })),
                      ...DONKEY_AVATARS.map(a => ({
                        id: a.id,
                        name: a.name,
                        gender: a.gender,
                        img: a.img,
                        ring: a.ring,
                        tagline: a.tagline,
                        priceCoins: a.priceCoins,
                        gameLabel: 'Donkey',
                      })),
                    ].map(av => {
                      const unlocked = isAvatarUnlocked(av.id, prog);
                      return (
                        <div
                          key={`${av.gameLabel}_${av.id}`}
                          className={`p-2.5 rounded-2xl border flex flex-col items-center justify-between text-center gap-2 ${
                            unlocked
                              ? 'bg-slate-900/90 border-emerald-500/40'
                              : 'bg-cyan-950/25 border-cyan-400/35'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between text-[9px] font-black uppercase">
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                              {av.gameLabel}
                            </span>
                            <span
                              className={
                                av.gender === 'female' ? 'text-pink-400' : 'text-sky-400'
                              }
                            >
                              {av.gender === 'female' ? '♀ Female' : '♂ Male'}
                            </span>
                          </div>

                          <div
                            style={{ borderColor: unlocked ? av.ring : '#38bdf8' }}
                            className="relative w-13 h-13 rounded-full p-0.5 border-2 overflow-hidden bg-slate-950"
                          >
                            <img
                              src={av.img}
                              alt={av.name}
                              className={`w-full h-full rounded-full object-cover ${
                                !unlocked ? 'grayscale-[55%] brightness-75' : ''
                              }`}
                            />
                            {!unlocked && (
                              <div className="absolute inset-0 bg-cyan-500/25 flex items-center justify-center">
                                <Lock className="w-4 h-4 text-white drop-shadow" />
                              </div>
                            )}
                          </div>

                          <div>
                            <div className="text-xs font-extrabold text-white">{av.name}</div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[120px]">
                              {av.tagline}
                            </div>
                          </div>

                          {unlocked ? (
                            <span className="w-full py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-[10px] font-black flex items-center justify-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />{' '}
                              {av.priceCoins === 0 ? 'Free Starter' : 'Unlocked'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const res = unlockCharacterAvatarWithCoins(
                                  av.id,
                                  av.priceCoins
                                );
                                setProg(res.updated);
                                if (res.status === 'purchased') {
                                  soundFx.playVictory();
                                  showQuickToast(
                                    `Unlocked ${av.name} (${av.gameLabel}) for ${av.priceCoins.toLocaleString()} Coins!`
                                  );
                                } else {
                                  soundFx.playButton();
                                  showQuickToast(
                                    `🔒 Need ${av.priceCoins.toLocaleString()} Coins to unfreeze ${av.name} (You have ${res.updated.coins.toLocaleString()} Coins)!`
                                  );
                                }
                              }}
                              className={`w-full py-1.5 rounded-xl text-[10px] font-black transition cursor-pointer active:scale-95 tabular-nums ${
                                prog.coins >= av.priceCoins
                                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow'
                                  : 'bg-slate-800 text-cyan-200 border border-cyan-500/30'
                              }`}
                            >
                              🔒 Unfreeze · 🪙 {av.priceCoins.toLocaleString()}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {shopFilter !== 'avatars' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {filteredShopItems.map(item => {
                    const isUnlocked = prog.ownedItemIds.includes(item.id);
                    const isEquipped =
                      prog.equippedFrameId === item.id ||
                      prog.equippedTableId === item.id ||
                      prog.equippedConfettiId === item.id ||
                      (item.category === 'title' && prog.equippedTitle === item.previewBadge);

                    return (
                      <div
                        key={item.id}
                        className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                          isEquipped
                            ? 'bg-amber-500/15 border-2 border-amber-400 shadow-lg'
                            : isUnlocked
                            ? 'bg-slate-950/90 border-emerald-500/40'
                            : 'bg-slate-950/90 border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                              {item.category}
                            </span>
                            {isEquipped ? (
                              <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black">
                                EQUIPPED
                              </span>
                            ) : isUnlocked ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                OWNED
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 text-xs font-extrabold flex items-center gap-1 tabular-nums">
                                <Coins className="w-3 h-3" /> {item.priceCoins.toLocaleString()}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5 mb-1.5">
                            <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center text-xl shrink-0">
                              {item.icon}
                            </div>
                            <h4 className="font-extrabold text-sm sm:text-base text-white">
                              {item.name}
                            </h4>
                          </div>
                          <p className="text-xs text-slate-400">{item.description}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleBuyOrEquip(item)}
                          className={`w-full py-2 rounded-xl font-extrabold text-xs transition cursor-pointer active:scale-95 tabular-nums ${
                            isEquipped
                              ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                              : isUnlocked
                              ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                              : prog.coins >= item.priceCoins
                              ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-md'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {isEquipped
                            ? 'Currently Equipped'
                            : isUnlocked
                            ? 'Equip Item'
                            : `Unlock for ${item.priceCoins.toLocaleString()} Coins`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
