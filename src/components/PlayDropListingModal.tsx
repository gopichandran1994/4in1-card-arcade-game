import React, { useState } from 'react';
import {
  X,
  Download,
  ShieldCheck,
  Check,
  Star,
  Smartphone,
  Share2,
  Copy,
  Globe,
  Bomb,
  Flame,
  Play,
  Palette,
  Crown,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundFx } from '../utils/audio';
import { getPublicAppUrl, isDevSandboxUrl } from '../utils/shareUtils';
import { APP_GAME_ICON } from '../utils/gameLogos';
import { GameLogoBanner } from './GameLogoBanner';

interface PlayDropListingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectGame?: (game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY') => void;
}

export const PlayDropListingModal: React.FC<PlayDropListingModalProps> = ({
  isOpen,
  onClose,
  onSelectGame,
}) => {
  const { isInstalled, triggerInstall } = usePWAInstall();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedStandalone, setCopiedStandalone] = useState(false);
  const [downloadedIcon, setDownloadedIcon] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  if (!isOpen) return null;

  const publicAppUrl = getPublicAppUrl();
  const isDev = isDevSandboxUrl();

  const getShareableUrl = () => {
    return publicAppUrl;
  };

  const handleCopyUrl = () => {
    soundFx.playButton();
    const url = getShareableUrl();
    navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2200);
  };

  const handleCopyStandaloneManifest = async () => {
    soundFx.playButton();
    try {
      const res = await fetch('./manifest-standalone.json');
      const text = await res.text();
      navigator.clipboard.writeText(text);
      setCopiedStandalone(true);
      setTimeout(() => setCopiedStandalone(false), 2500);
    } catch {
      // fallback
    }
  };

  // Exports the official 4-in-1 Card Mania app icon as a 512x512 PNG download
  const handleDownloadIcon = () => {
    soundFx.playButton();
    const fallbackDownload = () => {
      const link = document.createElement('a');
      link.href = './icon-512.png?v=4in1mania';
      link.download = 'icon-512.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadedIcon(true);
      setTimeout(() => setDownloadedIcon(false), 2500);
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        fallbackDownload();
        return;
      }
      ctx.drawImage(img, 0, 0, 512, 512);
      const pngDataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngDataUrl;
      link.download = 'icon-512.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadedIcon(true);
      setTimeout(() => setDownloadedIcon(false), 2500);
    };
    img.onerror = fallbackDownload;
    img.src = APP_GAME_ICON;
  };

  const handleNativeShare = async () => {
    soundFx.playButton();
    const url = getShareableUrl();
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Color Clash, Stay Alive, 5-in-a-Row & Donkey Clash: 4-in-1 Card Arcade',
          text: 'Play #1: Color Clash, #2: Stay Alive, #3: 5-in-a-Row, and #4: Donkey Clash (Cutting Card) — Solo vs Smart AI or Live Online Multiplayer!',
          url,
        });
      } catch {
        // Ignored if cancelled
      }
    } else {
      handleCopyUrl();
    }
  };

  const handleLaunchGame = (game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY') => {
    soundFx.playButton();
    if (onSelectGame) {
      onSelectGame(game);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-slate-900 border-2 border-amber-400 rounded-3xl shadow-2xl p-4 sm:p-7 text-slate-100 max-h-[92vh] overflow-y-auto">
        {/* Modal close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition z-10 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Public vs Dev URL Notice */}
        {isDev && (
          <div className="mb-4 p-3.5 bg-gradient-to-r from-amber-950/90 to-red-950/90 border-2 border-amber-500 rounded-2xl shadow-lg">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-xs sm:text-sm">
              <Globe className="w-4 h-4 text-amber-400 shrink-0" />
              <span>PUBLIC APK INSTALL &amp; SHARE LINK (IMPORTANT FOR ANDROID CHROME)</span>
            </div>
            <p className="text-[11px] text-slate-200 mt-1 leading-relaxed">
              You are currently viewing the private{' '}
              <code className="bg-slate-900/90 px-1 py-0.5 rounded text-amber-400 font-mono">ais-dev-...</code> developer sandbox.
              For <strong className="text-emerald-300">Chrome Android APK installation</strong> and sharing with friends, use the{' '}
              <strong>
                Public Shared URL (<code className="text-emerald-400 font-mono">ais-pre-...</code>)
              </strong>{' '}
              below so Android&apos;s WebAPK installer can reach the app without login blocks:
            </p>
            <div className="mt-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-slate-950 p-2 rounded-xl border border-amber-500/40">
              <span className="font-mono text-[11px] text-emerald-400 truncate flex-1 select-all px-1">
                {publicAppUrl}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={`${publicAppUrl}/api/refresh`}
                  target="_top"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Open Public URL</span>
                </a>
                <button
                  onClick={handleCopyUrl}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'Copied!' : 'Copy Link'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Header Kicker */}
        <div className="flex flex-wrap items-center gap-2 mb-4 text-xs font-semibold uppercase tracking-wider text-amber-300 pr-8">
          <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
          <span>4-in-1 Card Arcade · #1 Color Clash · #2 Stay Alive · #3 5-in-a-Row · #4 Donkey Clash</span>
        </div>

        {/* Unified 4-in-1 App Icon & Quadruple Game Logos Lockup */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center mb-6 bg-slate-950/75 p-4 sm:p-5 rounded-2xl border border-slate-800">
          <div className="sm:col-span-4 flex flex-col items-center">
            <div className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-3xl overflow-hidden shadow-2xl border-2 border-amber-400/90 bg-slate-950">
              <img
                src={APP_GAME_ICON}
                alt="4 in 1 Card Mania App Icon"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="mt-2.5 text-[11px] font-bold text-slate-300 text-center">
              #1 Color Clash · #2 Stay Alive · #3 5-in-a-Row · #4 Donkey Clash
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 font-mono">4-in-1 App Icon (512×512)</span>
          </div>

          {/* Title, All 4 Games Summary & Quick Install Actions */}
          <div className="sm:col-span-8 flex flex-col justify-center">
            <div className="text-xs font-bold text-purple-300 uppercase tracking-wider mb-1">
              Complete 4-in-1 Card Game Suite
            </div>

            <h1 className="font-comic text-2xl sm:text-4xl text-white tracking-wide leading-tight">
              <span className="text-red-400">COLOR CLASH</span>
              <span className="text-slate-400">, </span>
              <span className="text-lime-400">STAY ALIVE</span>
              <span className="text-slate-400">, </span>
              <span className="text-amber-400">5-IN-A-ROW</span>{' '}
              <span className="text-amber-400">&amp;</span>{' '}
              <span className="text-purple-400">DONKEY CLASH</span>
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-slate-300 mt-1">
              Complete 4-in-1 Card Game Arcade! Install once to play all 4 games:{' '}
              <strong className="text-red-300">#1 Color Clash</strong> (2D &amp; 3D Comic, 2–10P),{' '}
              <strong className="text-lime-300">#2 Stay Alive</strong> (Stay under 21, Bombs &amp; Wilds),{' '}
              <strong className="text-amber-300">#3 5-in-a-Row</strong> (10×10 Board), and{' '}
              <strong className="text-purple-300">#4 Donkey Clash</strong> (Cutting Card Shedding, 3–6P).
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-slate-300">
              <div className="flex items-center gap-1 text-amber-400 font-bold">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>4.9</span>
                <span className="text-slate-400 font-normal">(4 Games Included)</span>
              </div>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-400 font-medium">Solo AI &amp; Online Multiplayer</span>
              <span className="text-slate-600">·</span>
              <span className="text-sky-400 font-medium">v4.0 4-in-1 APK</span>
            </div>

            {/* Share & Install Quick Action Buttons */}
            <div className="mt-4 flex flex-wrap gap-2.5 items-center">
              {isInstalled ? (
                <div className="px-4 py-2 bg-emerald-950/90 border border-emerald-500 text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-2 shadow">
                  <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
                  <span>Installed as 4-in-1 Standalone App!</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    soundFx.playButton();
                    const res = await triggerInstall();
                    if (!res.promptShown) {
                      setShowInstallGuide(true);
                    }
                  }}
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 via-lime-500 to-amber-500 hover:from-emerald-400 hover:to-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg flex items-center gap-2 transition active:scale-95 cursor-pointer ring-2 ring-lime-300/40"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>Install 4-in-1 App / APK</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleNativeShare}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs sm:text-sm font-bold rounded-xl shadow flex items-center gap-2 transition active:scale-95 cursor-pointer"
              >
                {copiedUrl ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
                <span>{copiedUrl ? 'Web URL Copied!' : 'Share 4-in-1 Link'}</span>
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => setShowInstallGuide(prev => !prev)}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5 text-lime-400" />
                  <span>Chrome Install Steps</span>
                </button>
              )}
            </div>

            {showInstallGuide && !isInstalled && (
              <div className="mt-3.5 p-3.5 rounded-2xl bg-slate-950/95 border-2 border-lime-400/80 shadow-2xl">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-comic text-base text-lime-400 tracking-wide">
                    HOW TO INSTALL IN GOOGLE CHROME
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowInstallGuide(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-200 mb-3">
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-2.5">
                    <div className="w-6 h-6 rounded-full bg-lime-400 text-slate-950 font-black flex items-center justify-center shrink-0">
                      1
                    </div>
                    <div>
                      <div className="font-bold text-white">Tap Chrome Menu</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Tap the three dots (<strong>⋮</strong>) at the top-right corner of Chrome.
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-2.5">
                    <div className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black flex items-center justify-center shrink-0">
                      2
                    </div>
                    <div>
                      <div className="font-bold text-white">Select &ldquo;Install app&rdquo;</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) to save the 4-in-1 Arcade icon!
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 4-IN-1 GAMES SHOWCASE SECTION: #1 COLOR CLASH, #2 STAY ALIVE, #3 5-IN-A-ROW, #4 DONKEY */}
        {/* ===================================================================== */}
        <div className="mb-6 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-amber-400 uppercase tracking-wider">
            <span>INCLUDED GAMES IN THIS ARCADE (4-IN-1 BUNDLE)</span>
            <span className="text-emerald-400 font-mono">All 4 Games Ready to Play</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* CARD #1: COLOR CLASH */}
            <div className="rounded-2xl bg-slate-950 border-2 border-red-500/80 p-3.5 flex flex-col justify-between shadow-lg">
              <div>
                <div className="flex items-center justify-between mb-2 text-[11px] font-bold">
                  <span className="text-red-400">#1 CARD GAME</span>
                  <span className="text-amber-300">2–10 Players</span>
                </div>
                <div className="relative rounded-xl overflow-hidden border border-slate-800 mb-2.5">
                  <GameLogoBanner
                    game="COLOR_CLASH"
                    visualTheme="comic"
                    alt="Color Clash Logo"
                    className="h-28"
                    zoomOnGroupHover={false}
                  />
                </div>
                <h4 className="font-comic text-xl text-red-400 tracking-wide">01. Color Clash</h4>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                  108-card deck! Solo vs 1–9 Bots (Easy/Med/Hard) or Online Rooms with Last Call shouts.
                </p>
              </div>
              {onSelectGame && (
                <button
                  type="button"
                  onClick={() => handleLaunchGame('COLOR_CLASH')}
                  className="mt-3 w-full py-2 rounded-xl bg-gradient-to-r from-red-500 to-amber-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1 shadow cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-slate-950" />
                  <span>Open #1: Color Clash</span>
                </button>
              )}
            </div>

            {/* CARD #2: STAY ALIVE */}
            <div className="rounded-2xl bg-slate-950 border-2 border-lime-400/80 p-3.5 flex flex-col justify-between shadow-lg">
              <div>
                <div className="flex items-center justify-between mb-2 text-[11px] font-bold">
                  <span className="text-lime-400">#2 CARD GAME</span>
                  <span className="text-emerald-300">2–6 Players</span>
                </div>
                <div className="relative rounded-xl overflow-hidden border border-slate-800 mb-2.5">
                  <GameLogoBanner
                    game="STAY_ALIVE"
                    visualTheme="comic"
                    alt="Stay Alive Logo"
                    className="h-28"
                    zoomOnGroupHover={false}
                  />
                </div>
                <h4 className="font-comic text-xl text-lime-400 tracking-wide">02. Stay Alive</h4>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                  Keep Running Total ≤ 21! Play Bombs, Re-Deal &amp; Wilds to protect your 5 A-L-I-V-E lives.
                </p>
              </div>
              {onSelectGame && (
                <button
                  type="button"
                  onClick={() => handleLaunchGame('STAY_ALIVE')}
                  className="mt-3 w-full py-2 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1 shadow cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-slate-950" />
                  <span>Open #2: Stay Alive</span>
                </button>
              )}
            </div>

            {/* CARD #3: 5-IN-A-ROW */}
            <div className="rounded-2xl bg-slate-950 border-2 border-amber-400/80 p-3.5 flex flex-col justify-between shadow-lg">
              <div>
                <div className="flex items-center justify-between mb-2 text-[11px] font-bold">
                  <span className="text-amber-400">#3 BOARD GAME</span>
                  <span className="text-amber-300">10×10 Board</span>
                </div>
                <div className="relative rounded-xl overflow-hidden border border-slate-800 mb-2.5">
                  <GameLogoBanner
                    game="FIVE_IN_A_ROW"
                    visualTheme="comic"
                    alt="5-in-a-Row Logo"
                    className="h-28"
                    zoomOnGroupHover={false}
                  />
                </div>
                <h4 className="font-comic text-xl text-amber-400 tracking-wide">03. 5-in-a-Row</h4>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                  Claim spaces on the 10×10 board with 2-Eyed Wild Jacks &amp; 1-Eyed Remover Jacks!
                </p>
              </div>
              {onSelectGame && (
                <button
                  type="button"
                  onClick={() => handleLaunchGame('FIVE_IN_A_ROW')}
                  className="mt-3 w-full py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1 shadow cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-slate-950" />
                  <span>Open #3: 5-in-a-Row</span>
                </button>
              )}
            </div>

            {/* CARD #4: DONKEY CLASH */}
            <div className="rounded-2xl bg-slate-950 border-2 border-purple-400/80 p-3.5 flex flex-col justify-between shadow-lg">
              <div>
                <div className="flex items-center justify-between mb-2 text-[11px] font-bold">
                  <span className="text-purple-300">#4 CARD GAME</span>
                  <span className="text-amber-300">3–6 Players</span>
                </div>
                <div className="relative rounded-xl overflow-hidden border border-slate-800 mb-2.5">
                  <GameLogoBanner
                    game="DONKEY"
                    visualTheme="comic"
                    alt="Donkey Clash Logo"
                    className="h-28"
                    zoomOnGroupHover={false}
                  />
                </div>
                <h4 className="font-comic text-xl text-purple-300 tracking-wide">04. Donkey Clash</h4>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                  Lead A♠, follow suit or play a Cutting Card penalty! Escape Safe before you are crowned The Donkey!
                </p>
              </div>
              {onSelectGame && (
                <button
                  type="button"
                  onClick={() => handleLaunchGame('DONKEY')}
                  className="mt-3 w-full py-2 rounded-xl bg-gradient-to-r from-purple-500 to-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1 shadow cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Open #4: Donkey Clash</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Offline Mode & Standalone APK Builder Helper */}
        <div className="p-4 bg-slate-950/95 rounded-2xl border-2 border-emerald-500/60 text-xs space-y-3 mb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-emerald-300 flex items-center gap-1.5 text-xs sm:text-sm">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              100% Offline Mode Ready &amp; Standalone Android .APK Packaging
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold text-[10px] uppercase">
              Service Worker v21 Active
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-slate-300 leading-relaxed">
            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
              <div className="font-extrabold text-amber-300 uppercase tracking-wide">
                1. Play Offline (No Internet Needed)
              </div>
              <p>
                Open the app once while connected, tap <strong>Install 4-in-1 App</strong> (or Chrome{' '}
                <strong>⋮ → Install app</strong>). All 4 games (<strong>Color Clash</strong>, <strong>Stay Alive</strong>,{' '}
                <strong>5-in-a-Row</strong>, and <strong>Donkey Clash</strong>), Smart AI Bots, 2D/3D Emoji packs, and
                Donkey audio are cached locally on your phone for 100% offline play!
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
              <div className="font-extrabold text-sky-300 uppercase tracking-wide">
                2. Generate a Standalone .APK File
              </div>
              <p>
                <strong>Method A (1-Click WebAPK/TWA):</strong> Copy the Public URL above, paste it into{' '}
                <span className="text-amber-300 font-mono">pwabuilder.com</span>, and click{' '}
                <strong>Package for Stores → Android → Download APK</strong>.
                <br />
                <strong>Method B (100% Self-Contained Offline APK):</strong> Export source code and build with{' '}
                <span className="text-emerald-300 font-mono">Capacitor (@capacitor/android)</span> in Android Studio.
              </p>
            </div>
          </div>
        </div>

        {/* PWABuilder Icon & Manifest Helper */}
        <div className="p-3.5 bg-slate-900/95 rounded-xl border-2 border-purple-500/50 text-xs space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="font-bold text-amber-300 flex items-center gap-1.5 text-xs sm:text-sm">
              <Smartphone className="w-4 h-4 text-purple-400 shrink-0" />
              PWABuilder 4-in-1 Assets (Color Clash + Stay Alive + 5-in-a-Row + Donkey Clash Icon &amp; Manifest)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={handleDownloadIcon}
                className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 transition cursor-pointer"
              >
                {downloadedIcon ? <Check className="w-3 h-3 text-emerald-300" /> : <Download className="w-3 h-3" />}
                <span>{downloadedIcon ? '4-in-1 Icon Downloaded!' : 'Download 4-in-1 icon-512.png'}</span>
              </button>
              <button
                onClick={handleCopyStandaloneManifest}
                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-[11px] flex items-center gap-1 transition cursor-pointer"
              >
                {copiedStandalone ? <Check className="w-3 h-3 text-slate-950" /> : <Copy className="w-3 h-3" />}
                <span>{copiedStandalone ? 'Copied Embedded Manifest!' : 'Copy Embedded Manifest'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
