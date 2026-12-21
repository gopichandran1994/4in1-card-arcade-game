import React, { useState, useEffect } from 'react';
import {
  X,
  Coins,
  Check,
  Lock,
  Sparkles,
  User,
  Gift,
  Award,
} from 'lucide-react';
import { VisualStyleTheme } from './StayAliveGame';
import {
  ArcadeProgressionData,
  SHOP_COSMETICS,
  equipPlayerTitle,
  getLevelAndRankInfo,
  isAvatarUnlocked,
  loadArcadeProgression,
  unlockAndEquipProfileAvatar,
} from '../utils/arcadeProgressionManager';
import {
  COMIC_PROFILE_AVATARS,
  ComicProfileAvatar,
  getComicProfileAvatarById,
} from '../utils/profileAvatars';
import { soundFx } from '../utils/audio';
import { useMobileBackHandler } from '../utils/mobileBackNavigation';

interface PlayerProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  visualTheme: VisualStyleTheme;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  onOpenDailyHub?: () => void;
}

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  isOpen,
  onClose,
  visualTheme,
  playerName,
  onPlayerNameChange,
  onOpenDailyHub,
}) => {
  const isClassic = visualTheme === 'classic';
  const [prog, setProg] = useState<ArcadeProgressionData>(() => loadArcadeProgression());
  const [nameInput, setNameInput] = useState<string>(playerName || 'Ace Hero');
  const [filter, setFilter] = useState<'ALL' | 'UNLOCKED' | 'LOCKED'>('ALL');
  const [confirmUnlockId, setConfirmUnlockId] = useState<string | null>(null);
  const [syncHeroNameOnEquip, setSyncHeroNameOnEquip] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'warn' } | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useMobileBackHandler(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setProg(loadArcadeProgression());
    setNameInput(playerName || 'Ace Hero');
    setConfirmUnlockId(null);
    setNotice(null);

    const handleUpdate = () => setProg(loadArcadeProgression());
    window.addEventListener('arcade-progression-updated', handleUpdate);
    return () => window.removeEventListener('arcade-progression-updated', handleUpdate);
  }, [isOpen, playerName]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const equippedAvatar = getComicProfileAvatarById(prog.equippedProfileAvatarId);
  const levelInfo = getLevelAndRankInfo(prog.xp);
  const equippedFrameObj =
    SHOP_COSMETICS.find(c => c.id === prog.equippedFrameId) || SHOP_COSMETICS[0];

  const unlockedCount = COMIC_PROFILE_AVATARS.filter(a => isAvatarUnlocked(a.id, prog)).length;

  const showNotice = (text: string, tone: 'success' | 'warn' = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice(curr => (curr?.text === text ? null : curr));
    }, 3600);
  };

  const handleSaveName = (customName?: string) => {
    const trimmed = (customName ?? nameInput).trim().slice(0, 20) || 'Ace Hero';
    setNameInput(trimmed);
    onPlayerNameChange(trimmed);
    soundFx.playButton();
    showNotice(`Profile name updated to "${trimmed}".`, 'success');
  };

  const handleSelectOrUnlockAvatar = (avatar: ComicProfileAvatar) => {
    const unlocked = isAvatarUnlocked(avatar.id, prog);

    if (unlocked) {
      setConfirmUnlockId(null);
      const res = unlockAndEquipProfileAvatar(avatar.id, 0);
      setProg(res.updated);
      soundFx.playCardSelect();
      if (syncHeroNameOnEquip) {
        setNameInput(avatar.name);
        onPlayerNameChange(avatar.name);
        showNotice(`Equipped ${avatar.name} and updated display name.`, 'success');
      } else {
        showNotice(`Equipped comic avatar: ${avatar.name}.`, 'success');
      }
      return;
    }

    if (prog.coins < avatar.priceCoins) {
      setConfirmUnlockId(null);
      soundFx.playButton();
      const missing = avatar.priceCoins - prog.coins;
      showNotice(
        `Need ${missing.toLocaleString()} more Coins to unlock ${avatar.name}. Earn coins from matches and daily missions!`,
        'warn'
      );
      return;
    }

    // Two-tap inline confirm prevents accidental spending on higher-tier avatars
    if (confirmUnlockId !== avatar.id) {
      soundFx.playButton();
      setConfirmUnlockId(avatar.id);
      return;
    }

    const res = unlockAndEquipProfileAvatar(avatar.id, avatar.priceCoins);
    setProg(res.updated);
    setConfirmUnlockId(null);
    if (res.status === 'purchased') {
      soundFx.playVictory();
      if (syncHeroNameOnEquip) {
        setNameInput(avatar.name);
        onPlayerNameChange(avatar.name);
      }
      showNotice(
        `Unlocked & equipped ${avatar.name} for ${avatar.priceCoins.toLocaleString()} Coins!`,
        'success'
      );
    }
  };

  const filteredAvatars = COMIC_PROFILE_AVATARS.filter(avatar => {
    const unlocked = isAvatarUnlocked(avatar.id, prog);
    if (filter === 'UNLOCKED') return unlocked;
    if (filter === 'LOCKED') return !unlocked;
    return true;
  });

  const markImageFailed = (id: string) => {
    setFailedImages(prev => ({ ...prev, [id]: true }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-profile-modal-title"
      className="fixed inset-0 z-[190] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 select-none"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className={`w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden animate-pop ${
          isClassic
            ? 'bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-100 font-sans'
            : 'bg-slate-950 border-4 border-amber-400 rounded-3xl comic-shadow-lg text-white'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`px-5 py-4 flex items-center justify-between gap-4 shrink-0 ${
            isClassic
              ? 'bg-slate-950/90 border-b border-slate-800'
              : 'bg-gradient-to-r from-slate-900 via-[#1d1438] to-slate-900 border-b-2 border-amber-400/60'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isClassic
                  ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                  : 'bg-amber-400 text-slate-950 border-2 border-white shadow-md'
              }`}
            >
              <User className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2
                id="player-profile-modal-title"
                className={
                  isClassic
                    ? 'font-extrabold text-xl sm:text-2xl text-white tracking-tight truncate'
                    : 'font-comic text-2xl sm:text-3xl text-amber-400 tracking-wider leading-none truncate'
                }
              >
                Player Profile &amp; Comic Avatars
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                Customize your display name and unlock 10 comic-style avatars with coins from matches and missions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-amber-400/60 flex items-center gap-1.5 tabular-nums">
              <Coins className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-mono font-bold text-sm text-amber-300">
                {prog.coins.toLocaleString()}
              </span>
              <span className="hidden sm:inline text-xs text-slate-400">Coins</span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onClose();
              }}
              aria-label="Close Player Profile"
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer transition shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Status Notice */}
        {notice && (
          <div
            className={`mx-5 mt-4 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2 shrink-0 ${
              notice.tone === 'success'
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                : 'bg-amber-500/15 border-amber-400/50 text-amber-200'
            }`}
          >
            <span>{notice.text}</span>
            {notice.tone === 'warn' && onOpenDailyHub && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  onClose();
                  onOpenDailyHub();
                }}
                className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Open Daily Missions</span>
              </button>
            )}
          </div>
        )}

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {/* Active Profile Identity Card */}
          <section className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col md:flex-row items-start md:items-center gap-5">
            {/* Equipped Comic Portrait */}
            <div className="flex items-center gap-4 shrink-0">
              <div
                style={{ borderColor: equippedAvatar.accentColor }}
                className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-slate-950 border-2 shrink-0 ${
                  equippedFrameObj?.previewBadge || 'ring-2 ring-amber-400'
                }`}
              >
                {!failedImages[equippedAvatar.id] ? (
                  <img
                    src={equippedAvatar.imageUrl}
                    alt={`${equippedAvatar.name} comic avatar portrait`}
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed(equippedAvatar.id)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 flex flex-col items-center justify-center text-amber-300 font-extrabold text-2xl">
                    <span>{equippedAvatar.name.slice(0, 2).toUpperCase()}</span>
                  </div>
                )}
              </div>

              <div className="md:hidden min-w-0">
                <div className="text-lg font-extrabold text-white truncate">
                  {playerName || 'Ace Hero'}
                </div>
                <div className="text-xs text-amber-300 font-semibold mt-0.5">
                  Avatar: {equippedAvatar.name}
                </div>
                <div className="text-xs text-slate-400 mt-1 tabular-nums">
                  Level {levelInfo.level} · {levelInfo.rankName}
                </div>
              </div>
            </div>

            {/* Name Editor & Profile Metadata */}
            <div className="flex-1 w-full min-w-0 space-y-3">
              <div className="hidden md:flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xl font-extrabold text-white tracking-tight truncate">
                    {playerName || 'Ace Hero'}
                  </h3>
                  <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 tabular-nums">
                    <span className="text-amber-300 font-semibold">
                      {equippedAvatar.name} ({equippedAvatar.heroTitle})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Level {levelInfo.level} · {levelInfo.rankName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{unlockedCount}/10 Comic Avatars Unlocked</span>
                  </div>
                </div>
              </div>

              {/* Display Name Form */}
              <form
                onSubmit={e => {
                  e.preventDefault();
                  handleSaveName();
                }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <label htmlFor="profile-display-name" className="sr-only">
                  Player Display Name
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  maxLength={20}
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  placeholder="Enter your player name..."
                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-sm font-bold text-white placeholder:text-slate-500"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                      isClassic
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    Save Name
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveName(equippedAvatar.name)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                    title={`Set your display name to "${equippedAvatar.name}"`}
                  >
                    Use Avatar Name
                  </button>
                </div>
              </form>

              {/* Unlocked Titles & Name Sync Option */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-semibold flex items-center gap-1 mr-1">
                    <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Title:</span>
                  </span>
                  {prog.unlockedTitles.map(title => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setProg(equipPlayerTitle(title));
                        showNotice(`Equipped title "${title}".`, 'success');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                        prog.equippedTitle === title
                          ? isClassic
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
                      }`}
                    >
                      {title}
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={syncHeroNameOnEquip}
                    onChange={e => setSyncHeroNameOnEquip(e.target.checked)}
                    className="w-4 h-4 rounded accent-amber-400 cursor-pointer"
                  />
                  <span>Adopt hero name on equip</span>
                </label>
              </div>
            </div>
          </section>

          {/* 10 Unlockable Comic-Style Avatars Gallery */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                  Comic Hero Avatar Roster
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  {unlockedCount} of 10 unlocked · Play Color Clash, Stay Alive, 5-in-a-Row, Donkey Clash &amp; Daily Missions to earn coins
                </p>
              </div>

              {/* Interactive Filter Control */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
                {(
                  [
                    { id: 'ALL', label: `All (10)` },
                    { id: 'UNLOCKED', label: `Unlocked (${unlockedCount})` },
                    { id: 'LOCKED', label: `Locked (${10 - unlockedCount})` },
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setFilter(tab.id);
                      setConfirmUnlockId(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      filter === tab.id
                        ? isClassic
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAvatars.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-900/60 border border-slate-800 text-center text-sm text-slate-300">
                {filter === 'LOCKED'
                  ? 'You have unlocked all 10 comic-style hero avatars!'
                  : 'No avatars match this filter.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                {filteredAvatars.map(avatar => {
                  const unlocked = isAvatarUnlocked(avatar.id, prog);
                  const isEquipped = unlocked && prog.equippedProfileAvatarId === avatar.id;
                  const canAfford = prog.coins >= avatar.priceCoins;
                  const isConfirming = confirmUnlockId === avatar.id;

                  return (
                    <div
                      key={avatar.id}
                      className={`p-3 rounded-2xl border flex flex-col justify-between gap-3 transition-colors ${
                        isEquipped
                          ? isClassic
                            ? 'bg-emerald-950/35 border-emerald-400 shadow-lg'
                            : 'bg-amber-500/10 border-2 border-amber-400 shadow-lg'
                          : unlocked
                          ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                          : 'bg-slate-900/65 border-slate-800/90 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        {/* Square 1:1 Comic Avatar Portrait */}
                        <div
                          style={{ borderColor: unlocked ? avatar.accentColor : undefined }}
                          className={`relative aspect-square w-full rounded-xl overflow-hidden bg-slate-950 border-2 mb-2.5 ${
                            unlocked ? '' : 'border-slate-700'
                          }`}
                        >
                          {!failedImages[avatar.id] ? (
                            <img
                              src={avatar.imageUrl}
                              alt={`${avatar.name} — ${avatar.heroTitle}`}
                              referrerPolicy="no-referrer"
                              onError={() => markImageFailed(avatar.id)}
                              className={`w-full h-full object-cover transition-transform duration-200 ${
                                unlocked
                                  ? 'hover:scale-105'
                                  : 'grayscale-[45%] brightness-75 contrast-105'
                              }`}
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 flex flex-col items-center justify-center text-amber-300 font-extrabold text-2xl">
                              <span>{avatar.name.slice(0, 2).toUpperCase()}</span>
                            </div>
                          )}

                          {/* Subtle Scrim & Lock Indicator for Locked Portraits */}
                          {!unlocked && (
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex items-center justify-center">
                              <div className="w-9 h-9 rounded-full bg-slate-950/85 border border-slate-600 flex items-center justify-center shadow-lg">
                                <Lock className="w-4 h-4 text-amber-300" />
                              </div>
                            </div>
                          )}

                          {isEquipped && (
                            <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow-md">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                          )}
                        </div>

                        {/* Avatar Name & Quiet Unboxed Metadata */}
                        <div className="min-w-0">
                          <div className="font-extrabold text-sm text-white truncate">
                            {avatar.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {avatar.tierLabel} · {avatar.heroTitle}
                          </div>
                          <p className="text-[11px] text-slate-400/90 mt-1 line-clamp-2 leading-snug">
                            {avatar.tagline}
                          </p>
                        </div>
                      </div>

                      {/* Action Button */}
                      <div className="space-y-1.5">
                        {isEquipped ? (
                          <div
                            className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              isClassic
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                                : 'bg-amber-400/20 text-amber-300 border border-amber-400/50'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>Equipped</span>
                          </div>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => handleSelectOrUnlockAvatar(avatar)}
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition cursor-pointer active:scale-95 whitespace-nowrap"
                          >
                            Equip Avatar
                          </button>
                        ) : isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSelectOrUnlockAvatar(avatar)}
                              className="flex-1 min-h-[38px] px-2 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-black transition cursor-pointer active:scale-95 whitespace-nowrap tabular-nums"
                            >
                              Confirm · {avatar.priceCoins.toLocaleString()}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.playButton();
                                setConfirmUnlockId(null);
                              }}
                              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSelectOrUnlockAvatar(avatar)}
                            className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95 whitespace-nowrap tabular-nums ${
                              canAfford
                                ? 'bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 shadow-md'
                                : 'bg-slate-800/90 hover:bg-slate-800 text-slate-300 border border-slate-700'
                            }`}
                          >
                            {canAfford ? (
                              <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>{avatar.priceCoins.toLocaleString()} Coins</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-400">
            Your display name syncs across Color Clash, Stay Alive, 5-in-a-Row, and Donkey Clash.
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              onClose();
            }}
            className={`min-h-[40px] px-5 py-2 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap ${
              isClassic
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-2 border-white'
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
