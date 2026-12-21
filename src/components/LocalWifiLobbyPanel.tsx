import React, { useState, useEffect } from 'react';
import { Socket } from 'socket.io-client';
import {
  Wifi,
  Play,
  Users,
  RefreshCw,
  Copy,
  Check,
  Share2,
  QrCode,
  Sparkles,
  Smartphone,
  AlertTriangle,
  Radio,
  X,
} from 'lucide-react';
import { soundFx } from '../utils/audio';
import {
  getPublicAppUrl,
  getApiUrl,
  getCustomWifiServerUrl,
  setCustomWifiServerUrl,
  isStandaloneApkOrFile,
} from '../utils/shareUtils';
import {
  detectWifiNetworkId,
  getCurrentWifiNetworkId,
  getDiscoveredWifiRoomsForGame,
} from '../utils/apkMultiplayerBridge';
import { isWebGamePortalHost, shouldHideApkShareUi } from '../utils/portalEnvironment';

export interface WifiRoomEntry {
  game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';
  roomId: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  botCount?: number;
  modeLabel?: string;
  turnTimeLimit?: number;
  networkId: string;
  sameWifiNetwork?: boolean;
  isLocalWifi?: boolean;
}

export interface WifiNetworkInfo {
  networkId: string;
  lanIps: string[];
  rooms: WifiRoomEntry[];
}

interface LocalWifiLobbyPanelProps {
  game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';
  gameTitle: string;
  playerName: string;
  socket: Socket | null;
  isSocketConnected?: boolean;
  onHostWifiRoom: (roomName: string) => void;
  onJoinWifiRoom: (roomCode: string) => void;
  errorMessage?: string | null;
  onClearError?: () => void;
  customHostSettings?: React.ReactNode;
  maxPlayersLabel?: string;
}

/**
 * Generates a crisp deterministic visual QR-style matrix SVG for quick table sharing alongside
 * the direct clickable/copyable URL and Room PIN.
 */
const SimpleQrCodeMatrix: React.FC<{ value: string; code: string }> = ({ value, code }) => {
  // Deterministic 21x21 grid hash from `value` with standard 7x7 finder patterns in the 3 corners
  const size = 21;
  const isFinderCell = (r: number, c: number): boolean | null => {
    const checkCorner = (cr: number, cc: number) => {
      const dr = r - cr;
      const dc = c - cc;
      if (dr >= 0 && dr < 7 && dc >= 0 && dc < 7) {
        if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
        if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
        return false;
      }
      if (dr >= -1 && dr <= 7 && dc >= -1 && dc <= 7) {
        return false; // quiet separator
      }
      return null;
    };
    const tl = checkCorner(0, 0);
    if (tl !== null) return tl;
    const tr = checkCorner(0, size - 7);
    if (tr !== null) return tr;
    const bl = checkCorner(size - 7, 0);
    if (bl !== null) return bl;
    return null;
  };

  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const cells: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      const finder = isFinderCell(r, c);
      if (finder !== null) {
        row.push(finder);
      } else if (r === 6 || c === 6) {
        row.push((r + c) % 2 === 0);
      } else {
        const seed = Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 0;
        const charByte = value.charCodeAt((r * size + c) % value.length) || 7;
        row.push(((seed ^ charByte) & 1) === 1);
      }
    }
    cells.push(row);
  }

  return (
    <div className="inline-flex flex-col items-center bg-white p-3 rounded-2xl border-4 border-emerald-400 shadow-xl">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-36 h-36 sm:w-40 sm:h-40 block" shapeRendering="crispEdges">
        <rect width={size} height={size} fill="#ffffff" />
        {cells.map((row, rIdx) =>
          row.map((filled, cIdx) =>
            filled ? (
              <rect key={`${rIdx}-${cIdx}`} x={cIdx} y={rIdx} width={1} height={1} fill="#020617" />
            ) : null
          )
        )}
      </svg>
      <div className="mt-1.5 px-2.5 py-0.5 rounded-md bg-slate-950 text-amber-400 font-mono font-black text-xs tracking-widest">
        PIN: {code}
      </div>
    </div>
  );
};

export const LocalWifiLobbyPanel: React.FC<LocalWifiLobbyPanelProps> = ({
  game,
  gameTitle,
  playerName,
  socket,
  isSocketConnected = true,
  onHostWifiRoom,
  onJoinWifiRoom,
  errorMessage,
  onClearError,
  customHostSettings,
  maxPlayersLabel,
}) => {
  const [roomNameInput, setRoomNameInput] = useState(`${playerName || 'Host'}'s Wi-Fi Table`);
  const [pinInput, setPinInput] = useState('');
  const [networkId, setNetworkId] = useState<string>('SCANNING');
  const [lanIps, setLanIps] = useState<string[]>([]);
  const [wifiRooms, setWifiRooms] = useState<WifiRoomEntry[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServerInput, setCustomServerInput] = useState(() => getCustomWifiServerUrl());
  const [activeCustomServer, setActiveCustomServer] = useState(() => getCustomWifiServerUrl());
  const isApkMode = isStandaloneApkOrFile();
  const isStaticPortal = isWebGamePortalHost();
  const hideLanConfig = shouldHideApkShareUi();

  useEffect(() => {
    detectWifiNetworkId().then(netId => {
      if (netId) setNetworkId(netId);
      const p2pRooms = getDiscoveredWifiRoomsForGame(netId).filter(rm => rm.game === game);
      if (p2pRooms.length > 0) {
        setWifiRooms(p2pRooms);
      }
    });

    // Skip /api/wifi-info on static portals (e.g. embedded game portals) to prevent 404 console errors
    if (isStaticPortal && !activeCustomServer) {
      return;
    }

    // Also fetch /api/wifi-info when running against a backend server
    fetch(getApiUrl('/api/wifi-info'))
      .then(r => (r.ok ? r.json() : null))
      .then((data: WifiNetworkInfo | null) => {
        if (data) {
          if (data.networkId) setNetworkId(data.networkId);
          if (Array.isArray(data.lanIps)) setLanIps(data.lanIps);
          if (Array.isArray(data.rooms)) {
            const p2pRooms = getDiscoveredWifiRoomsForGame(data.networkId || getCurrentWifiNetworkId()).filter(
              rm => rm.game === game
            );
            const serverRooms = data.rooms.filter(rm => rm.game === game);
            const merged = new Map<string, WifiRoomEntry>();
            for (const r of [...p2pRooms, ...serverRooms]) {
              merged.set(r.roomId, r);
            }
            setWifiRooms(Array.from(merged.values()));
          }
        }
      })
      .catch(() => {
        // Rely on built-in real-time Wi-Fi relay
      });
  }, [game, activeCustomServer, isStaticPortal]);

  useEffect(() => {
    if (!socket) return;

    const handleWifiUpdate = (payload: WifiNetworkInfo | WifiRoomEntry[]) => {
      if (Array.isArray(payload)) {
        setWifiRooms(payload.filter(rm => rm.game === game));
      } else if (payload && typeof payload === 'object') {
        if (payload.networkId) setNetworkId(payload.networkId);
        if (Array.isArray(payload.lanIps)) setLanIps(payload.lanIps);
        if (Array.isArray(payload.rooms)) {
          const p2pRooms = getDiscoveredWifiRoomsForGame(payload.networkId || getCurrentWifiNetworkId()).filter(
            rm => rm.game === game
          );
          const incoming = payload.rooms.filter(rm => rm.game === game);
          const merged = new Map<string, WifiRoomEntry>();
          for (const r of [...p2pRooms, ...incoming]) {
            merged.set(r.roomId, r);
          }
          setWifiRooms(Array.from(merged.values()));
        }
      }
    };

    socket.on('wifi:rooms_update', handleWifiUpdate);
    socket.emit('wifi:list_rooms');

    const interval = window.setInterval(() => {
      socket.emit('wifi:list_rooms');
    }, 2500);

    return () => {
      socket.off('wifi:rooms_update', handleWifiUpdate);
      window.clearInterval(interval);
    };
  }, [socket, game]);

  const handleManualRefresh = () => {
    soundFx.playButton();
    setIsRefreshing(true);
    socket?.emit('wifi:list_rooms');
    const netId = getCurrentWifiNetworkId();
    const p2pRooms = getDiscoveredWifiRoomsForGame(netId).filter(rm => rm.game === game);
    if (p2pRooms.length > 0) {
      setWifiRooms(p2pRooms);
    }
    if (isStaticPortal && !activeCustomServer) {
      setTimeout(() => setIsRefreshing(false), 450);
      return;
    }
    fetch(getApiUrl('/api/wifi-info'))
      .then(r => (r.ok ? r.json() : null))
      .then((data: WifiNetworkInfo | null) => {
        if (data?.rooms) {
          const serverRooms = data.rooms.filter(rm => rm.game === game);
          const merged = new Map<string, WifiRoomEntry>();
          for (const r of [...p2pRooms, ...serverRooms]) {
            merged.set(r.roomId, r);
          }
          setWifiRooms(Array.from(merged.values()));
        }
      })
      .catch(() => {})
      .finally(() => {
        setTimeout(() => setIsRefreshing(false), 450);
      });
  };

  const sameWifiRooms = wifiRooms.filter(r => r.sameWifiNetwork);
  const otherWifiRooms = wifiRooms.filter(r => !r.sameWifiNetwork);
  const orderedRooms = [...sameWifiRooms, ...otherWifiRooms];

  return (
    <div className="w-full space-y-4">
      {/* Top Local Wi-Fi Network Radar Banner */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-emerald-950/95 via-teal-950/95 to-slate-950 border-2 border-emerald-400/80 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-400 flex items-center justify-center text-emerald-300 shadow">
              <Wifi className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-black text-xs sm:text-sm uppercase tracking-wider text-emerald-300">
                  LOCAL WI-FI MULTIPLAYER RADAR
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-mono font-black text-[10px]">
                  WI-FI ID: #{networkId}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-200 mt-0.5">
                Play <strong className="text-amber-300">{gameTitle}</strong> with friends &amp; family connected to the{' '}
                <strong className="text-emerald-300">same Wi-Fi router or phone hotspot</strong>!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!hideLanConfig && lanIps.length > 0 && (
              <div className="px-2.5 py-1 rounded-xl bg-slate-950/90 border border-emerald-500/40 text-[10px] font-mono text-emerald-300">
                LAN IP: {lanIps[0]}:{window.location.port || '3000'}
              </div>
            )}
            {hideLanConfig ? (
              <div className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Live Wi-Fi Relay</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  setShowServerConfig(prev => !prev);
                }}
                className="px-2.5 py-1 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-emerald-400/50 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 cursor-pointer"
              >
                {activeCustomServer
                  ? `LAN Host: ${activeCustomServer.replace(/^https?:\/\//, '')}`
                  : isApkMode
                    ? 'APK Wi-Fi Relay: Active ⚙'
                    : 'LAN Server IP ⚙'}
              </button>
            )}
          </div>
        </div>

        {!hideLanConfig && showServerConfig && (
          <div className="mt-3 p-3 rounded-xl bg-slate-950/90 border border-emerald-400/40 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
              <span className="font-extrabold text-emerald-300 uppercase tracking-wide">
                Standalone APK &amp; Local LAN Host Connection
              </span>
              <span className="text-[10px] text-slate-400">
                {activeCustomServer
                  ? `Connected to Custom LAN: ${activeCustomServer}`
                  : 'Mode: Auto Same-Wi-Fi Cloud Relay (Default)'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              In a standalone Android APK, <strong>Auto Same-Wi-Fi Relay</strong> automatically matches phones on the same Wi-Fi or Hotspot. If you are running a 100% offline LAN server (<code className="text-amber-300">npm start</code> on a laptop/Termux), enter its LAN IP below (e.g. <code className="text-emerald-300">192.168.1.5:3000</code>):
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={customServerInput}
                onChange={e => setCustomServerInput(e.target.value)}
                placeholder="Leave blank for Auto Same-Wi-Fi Relay, or enter 192.168.1.5:3000"
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-slate-900 border border-emerald-500/40 text-white text-xs font-mono focus:outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  const saved = setCustomWifiServerUrl(customServerInput);
                  setActiveCustomServer(saved);
                  setCustomServerInput(saved);
                  setShowServerConfig(false);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs uppercase cursor-pointer"
              >
                Save &amp; Connect
              </button>
              {activeCustomServer && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playButton();
                    setCustomWifiServerUrl('');
                    setActiveCustomServer('');
                    setCustomServerInput('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Reset to Auto Relay
                </button>
              )}
            </div>
          </div>
        )}

        {/* 3-Step Quick Instructions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-emerald-500/30 text-[11px]">
          <div className="flex items-center gap-2 bg-slate-950/70 px-2.5 py-1.5 rounded-xl border border-emerald-500/25 text-slate-200">
            <span className="w-5 h-5 rounded-full bg-emerald-400 text-slate-950 font-black flex items-center justify-center text-[10px] shrink-0">
              1
            </span>
            <span>Connect phones to the same Wi-Fi or Mobile Hotspot</span>
          </div>
          <div className="flex items-center gap-2 bg-slate-950/70 px-2.5 py-1.5 rounded-xl border border-emerald-500/25 text-slate-200">
            <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-black flex items-center justify-center text-[10px] shrink-0">
              2
            </span>
            <span>One player taps &ldquo;Host on Local Wi-Fi&rdquo; below</span>
          </div>
          <div className="flex items-center gap-2 bg-slate-950/70 px-2.5 py-1.5 rounded-xl border border-emerald-500/25 text-slate-200">
            <span className="w-5 h-5 rounded-full bg-sky-400 text-slate-950 font-black flex items-center justify-center text-[10px] shrink-0">
              3
            </span>
            <span>Friends see the room appear automatically &amp; tap Join!</span>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3 rounded-xl bg-red-950/90 border border-red-500 text-red-200 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              className="text-red-300 hover:text-white underline text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Main 2-Column Wi-Fi Setup: Host on Left, Auto-Discovered Wi-Fi Tables on Right */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* LEFT COLUMN: HOST LOCAL WI-FI TABLE */}
        <div className="md:col-span-5 rounded-2xl bg-slate-900/95 border-2 border-emerald-400/60 p-4 flex flex-col justify-between shadow-xl space-y-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wide flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-emerald-400" />
                <span>Host Wi-Fi Table</span>
              </h3>
              {maxPlayersLabel && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                  {maxPlayersLabel}
                </span>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                Wi-Fi Table Name:
              </label>
              <input
                type="text"
                value={roomNameInput}
                maxLength={26}
                onChange={e => setRoomNameInput(e.target.value)}
                placeholder={`${playerName || 'Host'}'s Wi-Fi Table`}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs sm:text-sm font-bold focus:outline-none focus:border-emerald-400"
              />
            </div>

            {customHostSettings}
          </div>

          <button
            type="button"
            disabled={!isSocketConnected}
            onClick={() => {
              soundFx.playButton();
              onHostWifiRoom(roomNameInput.trim() || `${playerName || 'Host'}'s Wi-Fi Table`);
            }}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-lime-400 hover:from-emerald-300 hover:to-lime-300 disabled:opacity-50 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 border border-white cursor-pointer transition active:scale-95"
          >
            <Wifi className="w-4 h-4 stroke-[2.5]" />
            <span>Host on Local Wi-Fi</span>
          </button>
        </div>

        {/* RIGHT COLUMN: AUTO-DISCOVERED TABLES ON SAME WI-FI + QUICK PIN JOIN */}
        <div className="md:col-span-7 rounded-2xl bg-slate-900/95 border-2 border-sky-400/60 p-4 flex flex-col justify-between shadow-xl space-y-3">
          <div>
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wide">
                  Nearby {gameTitle} Tables ({orderedRooms.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[11px] font-bold flex items-center gap-1 border border-slate-700 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>Scan Wi-Fi</span>
              </button>
            </div>

            {/* Discovered Rooms List */}
            <div className="my-2.5 space-y-2 max-h-48 overflow-y-auto pr-1">
              {orderedRooms.length === 0 ? (
                <div className="py-6 px-3 rounded-xl bg-slate-950/80 border border-dashed border-slate-800 text-center space-y-1.5">
                  <Wifi className="w-7 h-7 text-emerald-400/70 mx-auto animate-pulse" />
                  <div className="text-xs font-bold text-slate-200">
                    Scanning Wi-Fi #{networkId} for active {gameTitle} tables...
                  </div>
                  <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                    As soon as a player on your Wi-Fi clicks <strong className="text-emerald-300">Host on Local Wi-Fi</strong>, their table will pop up here automatically for 1-tap joining!
                  </p>
                </div>
              ) : (
                orderedRooms.map(rm => (
                  <div
                    key={rm.roomId}
                    className={`p-3 rounded-xl border-2 flex items-center justify-between gap-2 transition ${
                      rm.sameWifiNetwork
                        ? 'bg-emerald-950/50 border-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.2)]'
                        : 'bg-slate-950 border-slate-800 hover:border-sky-400/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold text-xs sm:text-sm text-white truncate">
                          {rm.roomName}
                        </span>
                        {rm.sameWifiNetwork ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black text-[9px] uppercase flex items-center gap-1">
                            <Wifi className="w-2.5 h-2.5" /> SAME WI-FI
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/40 font-bold text-[9px] uppercase">
                            WI-FI LOBBY
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>Host: <strong>{rm.hostName}</strong></span>
                        <span>•</span>
                        <span>PIN: <strong className="text-amber-400 font-mono">{rm.roomId}</strong></span>
                        <span>•</span>
                        <span className="text-emerald-300 font-bold">
                          {rm.playerCount}/{rm.maxPlayers} Players
                        </span>
                        {rm.modeLabel && (
                          <>
                            <span>•</span>
                            <span className="text-amber-300 font-semibold">{rm.modeLabel}</span>
                          </>
                        )}
                        {rm.turnTimeLimit && rm.turnTimeLimit > 0 ? (
                          <>
                            <span>•</span>
                            <span className="text-sky-300 font-bold">⏱ {rm.turnTimeLimit}s</span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        onJoinWifiRoom(rm.roomId);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-lime-400 hover:from-emerald-300 hover:to-lime-300 text-slate-950 font-black text-xs uppercase tracking-wider shadow flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
                    >
                      <Play className="w-3.5 h-3.5 fill-slate-950" />
                      <span>Join</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Manual Wi-Fi PIN Join Fallback */}
          <div className="pt-2.5 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <span className="text-[11px] font-bold text-slate-300 shrink-0">
              Or Enter Wi-Fi PIN:
            </span>
            <div className="flex flex-1 gap-2">
              <input
                type="text"
                value={pinInput}
                maxLength={8}
                onChange={e => setPinInput(e.target.value.toUpperCase())}
                placeholder="ROOM PIN"
                className="flex-1 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-amber-300 font-mono font-black text-xs sm:text-sm uppercase tracking-widest focus:outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                disabled={!pinInput.trim()}
                onClick={() => {
                  if (!pinInput.trim()) return;
                  soundFx.playButton();
                  onJoinWifiRoom(pinInput.trim().toUpperCase());
                }}
                className="px-4 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-40 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer"
              >
                Join PIN
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Compact banner shown inside an active waiting lobby (Color Clash, Stay Alive, 5-in-a-Row, Donkey Clash)
 * so players on the same Wi-Fi can join via 1-Tap Auto-Discovery, Invite Link, or QR Code.
 */
export const LocalWifiWaitingBanner: React.FC<{
  game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';
  roomId: string;
}> = ({ game, roomId }) => {
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const queryParam =
    game === 'COLOR_CLASH'
      ? `?game=color-clash&cc_room=${roomId}`
      : game === 'STAY_ALIVE'
      ? `?game=stay-alive&sa_room=${roomId}`
      : game === 'DONKEY'
      ? `?game=donkey&donkey_room=${roomId}`
      : `?game=5-in-a-row&room=${roomId}`;

  const joinUrl = getPublicAppUrl(queryParam);

  const handleCopyLink = () => {
    soundFx.playButton();
    navigator.clipboard.writeText(joinUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2200);
  };

  return (
    <div className="my-3 p-3 rounded-2xl bg-gradient-to-r from-emerald-950/90 via-slate-900 to-teal-950/90 border border-emerald-400/60 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Wifi className="w-4 h-4 text-emerald-400 animate-pulse shrink-0" />
          <span className="text-slate-200 font-medium">
            <strong className="text-emerald-300">Same Wi-Fi Broadcast Active:</strong> Friends on your Wi-Fi can open{' '}
            <strong className="text-amber-300">Local Wi-Fi</strong> tab &amp; tap <strong>Join</strong> (PIN:{' '}
            <span className="font-mono font-black text-amber-300">{roomId}</span>)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyLink}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'Wi-Fi Link Copied!' : 'Copy Wi-Fi Link'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setShowQrModal(prev => !prev);
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black flex items-center gap-1 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{showQrModal ? 'Hide Wi-Fi Card' : 'Wi-Fi Join Card'}</span>
          </button>
        </div>
      </div>

      {showQrModal && (
        <div className="mt-3 pt-3 border-t border-emerald-500/30 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-950/90 p-3.5 rounded-xl">
          <SimpleQrCodeMatrix value={joinUrl} code={roomId} />
          <div className="flex-1 space-y-2 text-center sm:text-left">
            <div className="text-xs sm:text-sm font-black text-emerald-300 uppercase tracking-wide flex items-center justify-center sm:justify-start gap-1.5">
              <Smartphone className="w-4 h-4 text-amber-400" />
              <span>How Friends on Same Wi-Fi Can Join Instantly:</span>
            </div>
            <ol className="text-[11px] text-slate-300 space-y-1 list-decimal list-inside">
              <li>
                Open the game on their phone and select the <strong className="text-emerald-300">Local Wi-Fi</strong> tab — this table (<strong className="text-amber-300">#{roomId}</strong>) appears automatically!
              </li>
              <li>
                Or enter Room PIN <strong className="font-mono text-amber-300">{roomId}</strong> / open the direct Wi-Fi link below:
              </li>
            </ol>
            <div className="flex items-center gap-2 bg-slate-900 p-2 rounded-lg border border-slate-700">
              <span className="font-mono text-[10px] text-emerald-300 truncate flex-1 select-all">
                {joinUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-black text-[10px] shrink-0 cursor-pointer"
              >
                {copiedUrl ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
