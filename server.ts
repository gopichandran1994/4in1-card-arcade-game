import express from 'express';
import fs from 'fs';
import os from 'os';
import { createServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  BoardCell,
  Card,
  ChatMessage,
  ChipColor,
  MoveRecord,
  OnlineRoomState,
  OnlineRoomSummary,
  Player,
} from './src/types/game.js';
import {
  createDeck,
  detectFiveInARows,
  getPlayableSpaces,
  initializeBoard,
  isDeadCard,
} from './src/utils/fiveInARowBoard.js';
import { computeAIMove } from './src/utils/ai.js';
import { buildBotChatReply } from './src/utils/botChatReplies.js';
import {
  StayAliveBotDifficulty,
  StayAlivePlayer,
  StayAliveRoomState,
  StayAliveVariant,
} from './src/types/stayAlive.js';
import {
  BOT_HERO_NAMES,
  PLAYER_COLORS,
  chooseBotAction,
} from './src/utils/stayAliveEngine.js';
import {
  StayAliveFullState,
  applyPlayCard,
  applyPlayerBust,
  startStayAliveMatch,
} from './src/utils/stayAliveStateMachine.js';
import {
  COLOR_CLASH_AVATAR_COLORS,
  COLOR_CLASH_BOT_NAMES,
  COLOR_CLASH_CHARACTER_AVATARS,
  ColorClashClientRoomState,
  ColorClashColor,
  ColorClashEngineState,
  ColorClashPlayer,
  ColorClashRoomSummary,
  applyCallColorClash,
  applyCatchColorClashFailure,
  applyInitialWildColor,
  applyColorClashDrawCard,
  applyColorClashKeepDrawnCard,
  applyColorClashPlayCard,
  applyColorClashTimeoutTurn,
  computeSmartBotTurn,
  getColorClashAvatarById,
  initializeColorClashMatch,
} from './src/utils/colorClashLogic.js';
import {
  DONKEY_AVATARS,
  DONKEY_BOT_NAMES,
  DonkeyBotDifficulty,
  DonkeyClientState,
  DonkeyEngineState,
  DonkeyPlayer,
  DonkeyRoomSummary,
  applyDonkeyPlayCard,
  chooseDonkeyBotCard,
  initializeDonkeyMatch,
} from './src/utils/donkeyLogic.js';

const getFilename = (): string => {
  try {
    return fileURLToPath(import.meta.url);
  } catch (_) {
    return '';
  }
};
const currentFilename = getFilename();
const currentDir = currentFilename ? path.dirname(currentFilename) : process.cwd();
const projectRoot = currentDir.endsWith('dist') ? path.resolve(currentDir, '..') : currentDir;

interface ServerRoom extends OnlineRoomState {
  deck: Card[];
  discardPile: Card[];
  createdAt: number;
}

const rooms = new Map<string, ServerRoom>();
// Map socketId -> { roomId, playerId }
const socketRoomMap = new Map<string, { roomId: string; playerId: string }>();

// Stay Alive Multiplayer + Hybrid AI Rooms (4-character codes e.g. "POW9")
const stayAliveRooms = new Map<string, StayAliveFullState>();
const stayAliveBotTimers = new Map<string, NodeJS.Timeout>();
const stayAliveTurnTimers = new Map<string, NodeJS.Timeout>();
const socketStayAliveMap = new Map<string, { roomId: string; playerId: string }>();

// 5-in-a-Row 2v2 Bot & Turn Timers
const fiveInARowBotTimers = new Map<string, NodeJS.Timeout>();
const fiveInARowTurnTimers = new Map<string, NodeJS.Timeout>();

// Color Clash Online Multiplayer + Smart AI Rooms (up to 10 players)
const colorClashRooms = new Map<string, ColorClashEngineState>();
const colorClashBotTimers = new Map<string, NodeJS.Timeout>();
const colorClashTurnTimers = new Map<string, NodeJS.Timeout>();
const socketColorClashMap = new Map<string, { roomId: string; playerId: string }>();

// Donkey Master Online Multiplayer + AI Rooms (3 to 6 players)
const donkeyRooms = new Map<string, DonkeyEngineState>();
const donkeyBotTimers = new Map<string, NodeJS.Timeout>();
const donkeyTurnTimers = new Map<string, NodeJS.Timeout>();
const socketDonkeyMap = new Map<string, { roomId: string; playerId: string }>();

function normalizeTurnLimit(value: unknown, fallback: 0 | 30 | 60 = 30): 0 | 30 | 60 {
  const n = Number(value);
  if (n === 0) return 0;
  if (n === 30) return 30;
  if (n === 60) return 60;
  return fallback;
}

// Local Wi-Fi Network Metadata Registry across all 4 games
interface WifiRoomMeta {
  game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';
  roomId: string;
  networkId: string;
  isLocalWifi: boolean;
}
const wifiRoomMeta = new Map<string, WifiRoomMeta>();

function getLocalLanIps(): string[] {
  const ips: string[] = [];
  try {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      const ifaceList = nets[name] || [];
      for (const net of ifaceList) {
        if (
          net.family === 'IPv4' &&
          !net.internal &&
          net.address &&
          !net.address.startsWith('169.254.')
        ) {
          ips.push(net.address);
        }
      }
    }
  } catch (_) {
    // ignore
  }
  return ips;
}

function getNetworkIdFromIp(rawIp: string): string {
  const cleaned = (rawIp || 'local').split(',')[0].trim().replace(/^::ffff:/, '');
  let key = cleaned;
  // Group private LAN /24 subnets together so all devices on the same home router match
  if (/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(cleaned)) {
    const parts = cleaned.split('.');
    if (parts.length === 4) {
      key = `${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
  } else if (cleaned === '127.0.0.1' || cleaned === '::1') {
    key = 'LOCAL-LAN';
  }
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

function getSocketNetworkId(socket: Socket): string {
  const xff = socket.handshake.headers['x-forwarded-for'];
  const rawIp =
    (Array.isArray(xff) ? xff[0] : xff) ||
    socket.handshake.address ||
    'local';
  return getNetworkIdFromIp(rawIp);
}

function getAllWifiRooms(viewerNetworkId: string) {
  const list: Array<{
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
    sameWifiNetwork: boolean;
    isLocalWifi: boolean;
  }> = [];

  // 1. Color Clash waiting rooms
  for (const room of colorClashRooms.values()) {
    if (room.gameState === 'LOBBY' && room.players.length < 10) {
      const meta = wifiRoomMeta.get(`COLOR_CLASH_${room.roomId}`);
      const netId = meta?.networkId || viewerNetworkId;
      const sameWifi = netId === viewerNetworkId;
      if (room.isPublic || meta?.isLocalWifi || sameWifi) {
        const host = room.players.find(p => p.id === room.hostId) || room.players[0];
        list.push({
          game: 'COLOR_CLASH',
          roomId: room.roomId,
          roomName: room.roomName,
          hostName: host ? host.name : 'Host',
          playerCount: room.players.length,
          maxPlayers: 10,
          botCount: room.botCount,
          modeLabel: `${room.botCount} AI Bots · ${(room.botDifficulty || 'easy').toUpperCase()}`,
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          sameWifiNetwork: sameWifi,
          isLocalWifi: Boolean(meta?.isLocalWifi),
        });
      }
    }
  }

  // 2. Stay Alive waiting rooms
  for (const room of stayAliveRooms.values()) {
    const maxP = room.variant === 'team' ? 4 : 6;
    if (room.status === 'WAITING' && room.players.length < maxP) {
      const meta = wifiRoomMeta.get(`STAY_ALIVE_${room.roomId}`);
      const netId = meta?.networkId || viewerNetworkId;
      const sameWifi = netId === viewerNetworkId;
      const host = room.players.find(p => p.id === room.hostId) || room.players[0];
      list.push({
        game: 'STAY_ALIVE',
        roomId: room.roomId,
        roomName: `${host ? host.name : 'Host'}'s Stay Alive Table`,
        hostName: host ? host.name : 'Host',
        playerCount: room.players.length,
        maxPlayers: maxP,
        modeLabel: room.variant === 'team' ? '2vs2 Team Mode' : 'Standard FFA',
        turnTimeLimit: room.turnTimeLimit || 0,
        networkId: netId,
        sameWifiNetwork: sameWifi,
        isLocalWifi: Boolean(meta?.isLocalWifi),
      });
    }
  }

  // 3. 5-in-a-Row waiting rooms
  for (const room of rooms.values()) {
    if (room.status === 'WAITING' && room.players.length < room.maxPlayers) {
      const meta = wifiRoomMeta.get(`FIVE_IN_A_ROW_${room.roomId}`);
      const netId = meta?.networkId || viewerNetworkId;
      const sameWifi = netId === viewerNetworkId;
      if (room.isPublic || meta?.isLocalWifi || sameWifi) {
        const host = room.players.find(p => p.id === room.hostId) || room.players[0];
        list.push({
          game: 'FIVE_IN_A_ROW',
          roomId: room.roomId,
          roomName: room.roomName,
          hostName: host ? host.name : 'Host',
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
          modeLabel: room.isTeamMode ? '2vs2 Teams' : `${room.maxPlayers}P Clash`,
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          sameWifiNetwork: sameWifi,
          isLocalWifi: Boolean(meta?.isLocalWifi),
        });
      }
    }
  }

  // 4. Donkey Clash waiting rooms
  for (const room of donkeyRooms.values()) {
    if (room.gameState === 'LOBBY' && room.players.length < room.maxPlayers) {
      const meta = wifiRoomMeta.get(`DONKEY_${room.roomId}`);
      const netId = meta?.networkId || viewerNetworkId;
      const sameWifi = netId === viewerNetworkId;
      if (room.isPublic || meta?.isLocalWifi || sameWifi) {
        const host = room.players.find(p => p.id === room.hostId) || room.players[0];
        list.push({
          game: 'DONKEY',
          roomId: room.roomId,
          roomName: room.roomName,
          hostName: host ? host.name : 'Host',
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
          modeLabel: `${room.maxPlayers}P · ${room.botDifficulty.toUpperCase()} AI`,
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          sameWifiNetwork: sameWifi,
          isLocalWifi: Boolean(meta?.isLocalWifi),
        });
      }
    }
  }

  return list;
}

function broadcastWifiRooms(io: SocketIOServer) {
  const lanIps = getLocalLanIps();
  for (const clientSocket of io.sockets.sockets.values()) {
    const netId = getSocketNetworkId(clientSocket);
    clientSocket.emit('wifi:rooms_update', {
      networkId: netId,
      lanIps,
      rooms: getAllWifiRooms(netId),
    });
  }
}

const CHIP_COLORS: ChipColor[] = ['blue', 'red', 'blue', 'red'];
const HERO_TITLES = [
  'Blue Team · Seat 1',
  'Red Team · Seat 2',
  'Blue Team Partner · Seat 3',
  'Red Team · Seat 4',
];

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function generateFourCharCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return stayAliveRooms.has(code) ? generateFourCharCode() : code;
}

function getClientStayAliveState(room: StayAliveFullState): StayAliveRoomState {
  const { deck, discardPile, ...clientState } = room;
  return {
    ...clientState,
    deckCount: deck.length,
    turnRemainingMs:
      room.turnDeadline && room.status === 'PLAYING'
        ? Math.max(0, room.turnDeadline - Date.now())
        : null,
  };
}

function generateColorClashRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return colorClashRooms.has(code) ? generateColorClashRoomCode() : code;
}

function getClientColorClashState(room: ColorClashEngineState): ColorClashClientRoomState {
  const { deck, ...clientState } = room;
  return {
    ...clientState,
    deckCount: deck.length,
    turnRemainingMs:
      room.turnDeadline && room.gameState === 'PLAYING'
        ? Math.max(0, room.turnDeadline - Date.now())
        : null,
  };
}

function getPublicColorClashRoomSummaries(): ColorClashRoomSummary[] {
  const list: ColorClashRoomSummary[] = [];
  for (const room of colorClashRooms.values()) {
    if (room.isPublic && room.gameState === 'LOBBY' && room.players.length < 10) {
      const host = room.players.find(p => p.id === room.hostId) || room.players[0];
      list.push({
        roomId: room.roomId,
        roomName: room.roomName,
        hostName: host ? host.name : 'Host',
        playerCount: room.players.length,
        maxPlayers: 10,
        botCount: room.botCount,
        turnTimeLimit: room.turnTimeLimit || 0,
        isPublic: room.isPublic,
        gameState: room.gameState,
      });
    }
  }
  return list;
}

function generateDonkeyRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'DM';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return donkeyRooms.has(code) ? generateDonkeyRoomCode() : code;
}

function getClientDonkeyStateForPlayer(
  room: DonkeyEngineState,
  viewerPlayerId?: string
): DonkeyClientState {
  const sanitizedPlayers: DonkeyPlayer[] = room.players.map(p => {
    // Only send the actual card objects to the owner of that hand (or when game is over)
    const canSeeHand = room.gameState === 'GAME_OVER' || (viewerPlayerId && p.id === viewerPlayerId);
    return {
      ...p,
      hand: canSeeHand ? p.hand : [],
      handCount: p.hand.length,
    };
  });

  return {
    ...room,
    players: sanitizedPlayers,
    discardedCount: room.discardedCards.length,
    discardedCards: room.discardedCards,
    turnRemainingMs:
      room.turnDeadline && room.gameState === 'PLAYING'
        ? Math.max(0, room.turnDeadline - Date.now())
        : null,
  };
}

function getPublicDonkeyRoomSummaries(): DonkeyRoomSummary[] {
  const list: DonkeyRoomSummary[] = [];
  for (const room of donkeyRooms.values()) {
    if (room.isPublic && room.gameState === 'LOBBY' && room.players.length < room.maxPlayers) {
      const host = room.players.find(p => p.id === room.hostId) || room.players[0];
      list.push({
        roomId: room.roomId,
        roomName: room.roomName,
        hostName: host ? host.name : 'Host',
        playerCount: room.players.length,
        maxPlayers: room.maxPlayers,
        botDifficulty: room.botDifficulty,
        turnTimeLimit: room.turnTimeLimit || 0,
        isPublic: room.isPublic,
        gameState: room.gameState,
      });
    }
  }
  return list;
}

function getClientRoomState(room: ServerRoom): OnlineRoomState {
  const { deck, discardPile, createdAt, ...clientState } = room;
  return {
    ...clientState,
    deckCount: deck.length,
    turnRemainingMs:
      room.turnDeadline && room.status === 'PLAYING'
        ? Math.max(0, room.turnDeadline - Date.now())
        : null,
  };
}

function getPublicRoomSummaries(): OnlineRoomSummary[] {
  const list: OnlineRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.isPublic && room.status === 'WAITING' && room.players.length < room.maxPlayers) {
      const host = room.players.find(p => p.id === room.hostId) || room.players[0];
      list.push({
        roomId: room.roomId,
        roomName: room.roomName,
        hostName: host ? host.name : 'Hero',
        playerCount: room.players.length,
        maxPlayers: room.maxPlayers,
        isTeamMode: room.isTeamMode,
        isPublic: room.isPublic,
        status: room.status,
        targetRows: room.targetRows,
        turnTimeLimit: room.turnTimeLimit || 0,
      });
    }
  }
  return list;
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  app.use(express.json());

  // Enable CORS supporting both credentialed requests (crossorigin="use-credentials") and external tools
  app.use((req, res, next) => {
    const requestOrigin = req.headers.origin;
    if (requestOrigin) {
      res.header('Access-Control-Allow-Origin', requestOrigin);
      res.header('Access-Control-Allow-Credentials', 'true');
      res.header('Vary', 'Origin');
    } else {
      res.header('Access-Control-Allow-Origin', '*');
    }
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  // Explicit manifest route with exact MIME type and credentialed CORS support
  app.get('/manifest.json', (req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (req.headers.origin) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.sendFile(path.join(projectRoot, 'public', 'manifest.json'));
  });

  // Standalone manifest with base64 embedded icons (never fails external fetch/SSRF checks)
  app.get('/manifest-standalone.json', (req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (req.headers.origin) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.sendFile(path.join(projectRoot, 'public', 'manifest-standalone.json'));
  });

  // Explicit service worker route (never cache sw.js itself so updates take effect immediately)
  app.get('/sw.js', (req, res) => {
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    if (req.headers.origin) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.sendFile(path.join(projectRoot, 'public', 'sw.js'));
  });

  // Serve all public assets (icons, screenshots, card themes)
  app.use(
    express.static(path.join(projectRoot, 'public'), {
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.includes('cards-themes')) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        } else if (filePath.endsWith('.png') || filePath.endsWith('.svg') || filePath.endsWith('.webp')) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        }
      },
    })
  );

  // API health check and room list
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', rooms: rooms.size });
  });

  // Force-refresh endpoint under /api/* (which legacy v18 Service Workers never intercept)
  // Wipes stale CacheStorage & unregisters old Service Workers, then redirects to fresh root
  app.get('/api/refresh', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Clear-Site-Data', '"cache"');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Updating Hero Card Arcade...</title>
</head>
<body style="background:#020617;color:#f8fafc;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
  <div style="font-size:20px;font-weight:800;color:#fbbf24;margin-bottom:8px;">Updating 4-in-1 Card Arcade...</div>
  <div style="font-size:13px;color:#94a3b8;">Clearing old Service Worker cache and loading latest build...</div>
  <script>
    (async function() {
      try {
        localStorage.setItem('hero_arcade_build_ver', 'v28');
      } catch (_) {}
      try {
        if ('serviceWorker' in navigator) {
          var regs = await navigator.serviceWorker.getRegistrations();
          for (var i = 0; i < regs.length; i++) {
            await regs[i].unregister();
          }
        }
      } catch (_) {}
      try {
        if ('caches' in window) {
          var keys = await caches.keys();
          for (var j = 0; j < keys.length; j++) {
            await caches.delete(keys[j]);
          }
        }
      } catch (_) {}
      window.location.replace('/?v=' + Date.now());
    })();
  </script>
</body>
</html>`);
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getPublicRoomSummaries() });
  });

  app.get('/api/wifi-info', (req, res) => {
    const xff = req.headers['x-forwarded-for'];
    const rawIp = (Array.isArray(xff) ? xff[0] : xff) || req.socket.remoteAddress || 'local';
    const netId = getNetworkIdFromIp(rawIp);
    res.json({
      networkId: netId,
      lanIps: getLocalLanIps(),
      rooms: getAllWifiRooms(netId),
    });
  });

  io.on('connection', socket => {
    // Send initial public rooms list & Wi-Fi radar list
    socket.emit('lobby:rooms_list', getPublicRoomSummaries());
    const initialNetId = getSocketNetworkId(socket);
    socket.emit('wifi:rooms_update', {
      networkId: initialNetId,
      lanIps: getLocalLanIps(),
      rooms: getAllWifiRooms(initialNetId),
    });

    socket.on('wifi:list_rooms', () => {
      const netId = getSocketNetworkId(socket);
      socket.emit('wifi:rooms_update', {
        networkId: netId,
        lanIps: getLocalLanIps(),
        rooms: getAllWifiRooms(netId),
      });
    });

    socket.on('lobby:list', () => {
      socket.emit('lobby:rooms_list', getPublicRoomSummaries());
      broadcastWifiRooms(io);
    });

    // Create a new room (Supports 2v2 Teams of 4 OR 1 vs Friends/Bots Free-for-All of 2-4 Players)
    socket.on(
      'room:create',
      (payload: {
        playerId: string;
        playerName: string;
        roomName: string;
        maxPlayers: 2 | 3 | 4;
        isPublic: boolean;
        isTeamMode?: boolean;
        turnTimeLimit?: number;
      }) => {
        const roomId = generateRoomCode();
        const isTeamMode =
          payload.isTeamMode !== undefined ? Boolean(payload.isTeamMode) : payload.maxPlayers === 4;
        const maxPlayers: 2 | 3 | 4 = isTeamMode
          ? 4
          : payload.maxPlayers === 2 || payload.maxPlayers === 3 || payload.maxPlayers === 4
          ? payload.maxPlayers
          : 4;
        const targetRows = isTeamMode || maxPlayers === 2 ? 2 : 1;

        const hostPlayer: Player = {
          id: payload.playerId,
          name: (payload.playerName || 'Hero Ace').slice(0, 18),
          type: 'human',
          color: 'blue',
          teamId: isTeamMode ? 'TEAM_1' : undefined,
          teamName: isTeamMode ? 'Blue Team' : undefined,
          hand: [],
          rowsCompleted: 0,
          avatar: 'ace',
          title: isTeamMode ? HERO_TITLES[0] : 'Challenger 1',
          connected: true,
          socketId: socket.id,
        };

        const newRoom: ServerRoom = {
          roomId,
          roomName: (payload.roomName || `${hostPlayer.name}'s Clash`).slice(0, 28),
          hostId: hostPlayer.id,
          maxPlayers,
          isTeamMode,
          isPublic: payload.isPublic !== false,
          status: 'WAITING',
          targetRows,
          turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
          turnDeadline: null,
          players: [hostPlayer],
          activePlayerIndex: 0,
          board: initializeBoard(),
          deck: [],
          discardPile: [],
          deckCount: 104,
          latestMove: null,
          latestMoveRecord: null,
          winner: null,
          chat: [
            {
              id: `sys-${Date.now()}`,
              senderId: 'system',
              senderName: 'Clash Arena',
              senderColor: 'amber',
              text: `${hostPlayer.name} created lobby ${roomId}. Invite friends or add AI Bots!`,
              timestamp: Date.now(),
            },
          ],
          createdAt: Date.now(),
        };

        rooms.set(roomId, newRoom);
        wifiRoomMeta.set(`FIVE_IN_A_ROW_${roomId}`, {
          game: 'FIVE_IN_A_ROW',
          roomId,
          networkId: getSocketNetworkId(socket),
          isLocalWifi: true,
        });
        socketRoomMap.set(socket.id, { roomId, playerId: hostPlayer.id });
        socket.join(roomId);

        socket.emit('room:joined', getClientRoomState(newRoom));
        io.emit('lobby:rooms_list', getPublicRoomSummaries());
        broadcastWifiRooms(io);
      }
    );

    // Join an existing room by code
    socket.on(
      'room:join',
      (payload: { roomId: string; playerId: string; playerName: string }) => {
        const code = (payload.roomId || '').trim().toUpperCase();
        const room = rooms.get(code);

        if (!room) {
          socket.emit('room:error', { message: `Room "${code}" not found.` });
          return;
        }

        // Check if this player is reconnecting to an existing slot
        const existingPlayer = room.players.find(p => p.id === payload.playerId);
        if (existingPlayer) {
          existingPlayer.connected = true;
          existingPlayer.socketId = socket.id;
          socketRoomMap.set(socket.id, { roomId: code, playerId: existingPlayer.id });
          socket.join(code);
          io.to(code).emit('room:state', getClientRoomState(room));
          socket.emit('room:joined', getClientRoomState(room));
          return;
        }

        if (room.status !== 'WAITING') {
          socket.emit('room:error', { message: `Match in room "${code}" has already started.` });
          return;
        }

        if (room.players.length >= room.maxPlayers) {
          socket.emit('room:error', {
            message: `Room "${code}" is full (${room.maxPlayers}/${room.maxPlayers}).`,
          });
          return;
        }

        const slotIndex = room.players.length;
        const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber'];
        const seatColor: ChipColor = room.isTeamMode
          ? slotIndex % 2 === 0
            ? 'blue'
            : 'red'
          : ffaColors[slotIndex % 4];

        const newPlayer: Player = {
          id: payload.playerId,
          name: (payload.playerName || `Hero ${slotIndex + 1}`).slice(0, 18),
          type: 'human',
          color: seatColor,
          teamId: room.isTeamMode ? (slotIndex % 2 === 0 ? 'TEAM_1' : 'TEAM_2') : undefined,
          teamName: room.isTeamMode ? (slotIndex % 2 === 0 ? 'Blue Team' : 'Red Team') : undefined,
          hand: [],
          rowsCompleted: 0,
          avatar: 'royal',
          title: room.isTeamMode
            ? HERO_TITLES[slotIndex % HERO_TITLES.length]
            : `Challenger ${slotIndex + 1}`,
          connected: true,
          socketId: socket.id,
        };

        room.players.push(newPlayer);
        room.chat.push({
          id: `sys-${Date.now()}-${Math.random()}`,
          senderId: 'system',
          senderName: 'Clash Arena',
          senderColor: seatColor,
          text: `${newPlayer.name} joined the clash! (${room.players.length}/${room.maxPlayers})`,
          timestamp: Date.now(),
        });

        socketRoomMap.set(socket.id, { roomId: code, playerId: newPlayer.id });
        socket.join(code);

        socket.emit('room:joined', getClientRoomState(room));
        io.to(code).emit('room:state', getClientRoomState(room));
        io.emit('lobby:rooms_list', getPublicRoomSummaries());
        broadcastWifiRooms(io);
      }
    );

    // Host adds an AI Bot to the 5-in-a-Row online waiting room
    socket.on('room:add_bot', (payload: { roomId: string; playerId: string }) => {
      const room = rooms.get(payload.roomId);
      if (!room || room.status !== 'WAITING' || room.hostId !== payload.playerId) return;
      if (room.players.length >= room.maxPlayers) {
        socket.emit('room:error', {
          message: `Room is already at max capacity (${room.maxPlayers}/${room.maxPlayers}).`,
        });
        return;
      }

      const slotIndex = room.players.length;
      const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber'];
      const seatColor: ChipColor = room.isTeamMode
        ? slotIndex % 2 === 0
          ? 'blue'
          : 'red'
        : ffaColors[slotIndex % 4];

      const botNames = ['Captain Zap', 'Blaze Viper', 'Lady Nova', 'King of Spades'];
      const usedNames = new Set(room.players.map(p => p.name));
      const botName = botNames.find(n => !usedNames.has(n)) || `AI Hero ${slotIndex + 1}`;

      const botPlayer: Player = {
        id: `seq_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: botName,
        type: 'ai',
        color: seatColor,
        teamId: room.isTeamMode ? (slotIndex % 2 === 0 ? 'TEAM_1' : 'TEAM_2') : undefined,
        teamName: room.isTeamMode ? (slotIndex % 2 === 0 ? 'Blue Team' : 'Red Team') : undefined,
        hand: [],
        rowsCompleted: 0,
        avatar: 'royal',
        title: room.isTeamMode
          ? HERO_TITLES[slotIndex % HERO_TITLES.length]
          : `AI Opponent ${slotIndex}`,
        connected: true,
      };

      room.players.push(botPlayer);
      room.chat.push({
        id: `sys-${Date.now()}`,
        senderId: 'system',
        senderName: 'Clash Arena',
        senderColor: seatColor,
        text: `🤖 AI Bot ${botName} added to Seat ${slotIndex + 1} (${room.players.length}/${room.maxPlayers}).`,
        timestamp: Date.now(),
      });

      io.to(room.roomId).emit('room:state', getClientRoomState(room));
      io.emit('lobby:rooms_list', getPublicRoomSummaries());
    });

    // Host removes an AI Bot from the 5-in-a-Row online waiting room
    socket.on(
      'room:remove_bot',
      (payload: { roomId: string; playerId: string; botId: string }) => {
        const room = rooms.get(payload.roomId);
        if (!room || room.status !== 'WAITING' || room.hostId !== payload.playerId) return;

        room.players = room.players.filter(p => !(p.type === 'ai' && p.id === payload.botId));
        const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber'];
        room.players.forEach((p, idx) => {
          p.color = room.isTeamMode ? (idx % 2 === 0 ? 'blue' : 'red') : ffaColors[idx % 4];
          p.teamId = room.isTeamMode ? (idx % 2 === 0 ? 'TEAM_1' : 'TEAM_2') : undefined;
          p.teamName = room.isTeamMode ? (idx % 2 === 0 ? 'Blue Team' : 'Red Team') : undefined;
        });

        io.to(room.roomId).emit('room:state', getClientRoomState(room));
        io.emit('lobby:rooms_list', getPublicRoomSummaries());
      }
    );

    // Quick Match: join first waiting public room or create one
    socket.on(
      'room:quick_match',
      (payload: { playerId: string; playerName: string }) => {
        let targetRoom: ServerRoom | null = null;
        for (const r of rooms.values()) {
          if (r.isPublic && r.status === 'WAITING' && r.players.length < r.maxPlayers) {
            targetRoom = r;
            break;
          }
        }

        if (targetRoom) {
          const slotIndex = targetRoom.players.length;
          const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber'];
          const seatColor: ChipColor = targetRoom.isTeamMode
            ? slotIndex % 2 === 0
              ? 'blue'
              : 'red'
            : ffaColors[slotIndex % 4];

          const newPlayer: Player = {
            id: payload.playerId,
            name: (payload.playerName || `Hero ${slotIndex + 1}`).slice(0, 18),
            type: 'human',
            color: seatColor,
            teamId: targetRoom.isTeamMode ? (slotIndex % 2 === 0 ? 'TEAM_1' : 'TEAM_2') : undefined,
            teamName: targetRoom.isTeamMode
              ? slotIndex % 2 === 0
                ? 'Blue Team'
                : 'Red Team'
              : undefined,
            hand: [],
            rowsCompleted: 0,
            avatar: 'royal',
            title: targetRoom.isTeamMode
              ? HERO_TITLES[slotIndex % HERO_TITLES.length]
              : `Challenger ${slotIndex + 1}`,
            connected: true,
            socketId: socket.id,
          };

          targetRoom.players.push(newPlayer);
          targetRoom.chat.push({
            id: `sys-${Date.now()}-${Math.random()}`,
            senderId: 'system',
            senderName: 'Clash Arena',
            senderColor: seatColor,
            text: `${newPlayer.name} joined via Quick Match!`,
            timestamp: Date.now(),
          });

          socketRoomMap.set(socket.id, { roomId: targetRoom.roomId, playerId: newPlayer.id });
          socket.join(targetRoom.roomId);

          if (targetRoom.players.length === targetRoom.maxPlayers) {
            startMatchInRoom(targetRoom);
          }

          socket.emit('room:joined', getClientRoomState(targetRoom));
          io.to(targetRoom.roomId).emit('room:state', getClientRoomState(targetRoom));
          io.emit('lobby:rooms_list', getPublicRoomSummaries());
          if (targetRoom.status === 'PLAYING') {
            scheduleFiveInARowBotTurnIfNeeded(targetRoom.roomId);
          }
        } else {
          // Create a new public 4-player (2v2) room
          const roomId = generateRoomCode();
          const hostPlayer: Player = {
            id: payload.playerId,
            name: (payload.playerName || 'Hero Ace').slice(0, 18),
            type: 'human',
            color: 'blue',
            teamId: 'TEAM_1',
            teamName: 'Blue Team',
            hand: [],
            rowsCompleted: 0,
            avatar: 'ace',
            title: HERO_TITLES[0],
            connected: true,
            socketId: socket.id,
          };

          const newRoom: ServerRoom = {
            roomId,
            roomName: `${hostPlayer.name}'s 2v2 Clash`,
            hostId: hostPlayer.id,
            maxPlayers: 4,
            isTeamMode: true,
            isPublic: true,
            status: 'WAITING',
            targetRows: 2,
            turnTimeLimit: normalizeTurnLimit((payload as { turnTimeLimit?: number }).turnTimeLimit, 30),
            turnDeadline: null,
            players: [hostPlayer],
            activePlayerIndex: 0,
            board: initializeBoard(),
            deck: [],
            discardPile: [],
            deckCount: 104,
            latestMove: null,
            latestMoveRecord: null,
            winner: null,
            chat: [
              {
                id: `sys-${Date.now()}`,
                senderId: 'system',
                senderName: 'Clash Arena',
                senderColor: 'amber',
                text: `Waiting for players or AI Bots in Quick Match (Code: ${roomId})...`,
                timestamp: Date.now(),
              },
            ],
            createdAt: Date.now(),
          };

          rooms.set(roomId, newRoom);
          socketRoomMap.set(socket.id, { roomId, playerId: hostPlayer.id });
          socket.join(roomId);

          socket.emit('room:joined', getClientRoomState(newRoom));
          io.emit('lobby:rooms_list', getPublicRoomSummaries());
        }
      }
    );

    // Host starts the match (auto-fills open seats up to room.maxPlayers with AI Bots)
    socket.on('room:start', (payload: { roomId: string; playerId: string }) => {
      const room = rooms.get(payload.roomId);
      if (!room) return;
      if (room.hostId !== payload.playerId) {
        socket.emit('room:error', { message: 'Only the lobby host can start the clash.' });
        return;
      }

      startMatchInRoom(room);
      scheduleFiveInARowBotTurnIfNeeded(room.roomId);
      io.to(room.roomId).emit('room:state', getClientRoomState(room));
      io.emit('lobby:rooms_list', getPublicRoomSummaries());
    });

    // Execute a move in an online room
    socket.on(
      'game:move',
      (payload: {
        roomId: string;
        playerId: string;
        cardId: string;
        targetRow: number;
        targetCol: number;
      }) => {
        const room = rooms.get(payload.roomId);
        if (!room || room.status !== 'PLAYING') return;

        const activePlayer = room.players[room.activePlayerIndex];
        if (!activePlayer || activePlayer.id !== payload.playerId) {
          socket.emit('room:error', { message: "It isn't your turn!" });
          return;
        }

        const cardToPlay = activePlayer.hand.find(c => c.id === payload.cardId);
        if (!cardToPlay) {
          socket.emit('room:error', { message: 'Card not found in hand.' });
          return;
        }

        // Validate move against authoritative board
        const validSpaces = getPlayableSpaces(room.board, cardToPlay, activePlayer.color);
        const matchSpace = validSpaces.find(
          sp => sp.row === payload.targetRow && sp.col === payload.targetCol
        );
        if (!matchSpace) {
          socket.emit('room:error', { message: 'Invalid board position for that card.' });
          return;
        }

        const targetCell = room.board[payload.targetRow][payload.targetCol];
        let vfxPayload: OnlineRoomState['lastVfx'] = null;

        const removedChipColor =
          matchSpace.action === 'remove' ? targetCell.chip : null;
        const boardCardLabel = targetCell.card?.label || targetCell.code;
        const coordLabel = `Row ${payload.targetRow + 1}, Col ${payload.targetCol + 1}`;

        if (matchSpace.action === 'place') {
          targetCell.chip = activePlayer.color;
          if (cardToPlay.jackType === 'TWO_EYED') {
            vfxPayload = {
              id: `vfx-${Date.now()}`,
              text: `${activePlayer.name.toUpperCase()}: TWO-EYED JACK PLACED!`,
              subtitle: `Placed on [${boardCardLabel}] at ${coordLabel}!`,
              type: 'wild',
            };
          }
        } else if (matchSpace.action === 'remove') {
          targetCell.chip = null;
          targetCell.lockedInRow = false;
          targetCell.rowId = null;
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `👁️ CHIP REMOVED: [${boardCardLabel}]!`,
            subtitle: `${activePlayer.name} removed ${(removedChipColor || 'opponent').toUpperCase()} chip from [${boardCardLabel}] at ${coordLabel} with One-Eyed Jack (${cardToPlay.label})!`,
            type: 'clash',
          };
        }

        room.latestMove = {
          row: payload.targetRow,
          col: payload.targetCol,
          playerColor: activePlayer.color,
          action: matchSpace.action,
          removedChipColor,
          boardCardLabel,
          coordLabel,
        };

        room.latestMoveRecord = {
          player: { ...activePlayer, hand: [] },
          card: cardToPlay,
          targetRow: payload.targetRow,
          targetCol: payload.targetCol,
          action: matchSpace.action,
          removedChipColor,
          boardCardLabel,
          coordLabel,
          description:
            matchSpace.action === 'remove'
              ? `👁️ ${activePlayer.name} REMOVED ${(removedChipColor || 'opponent').toUpperCase()} chip from [${boardCardLabel}] (${coordLabel}) with One-Eyed Jack (${cardToPlay.label})!`
              : cardToPlay.jackType === 'TWO_EYED'
                ? `${activePlayer.name} placed Wild Two-Eyed Jack (${cardToPlay.label}) on [${boardCardLabel}] (${coordLabel})`
                : `${activePlayer.name} played ${cardToPlay.label} (${coordLabel})`,
          timestamp: Date.now(),
        };

        // Draw replacement card
        room.discardPile.push(cardToPlay);
        if (room.deck.length === 0 && room.discardPile.length > 0) {
          room.deck = [...room.discardPile];
          room.discardPile = [];
        }
        const drawnCard = room.deck.shift() || null;

        // Remove played card and push drawn card
        activePlayer.hand = activePlayer.hand.filter(c => c.id !== cardToPlay.id);
        if (drawnCard) {
          activePlayer.hand.push(drawnCard);
        }

        // Detect completedRows
        const { completedRows, updatedBoard } = detectFiveInARows(room.board);
        room.board = updatedBoard;

        const prevSeqCount = activePlayer.rowsCompleted;
        room.players.forEach(p => {
          p.rowsCompleted = completedRows.filter(s => s.color === p.color).length;
        });

        if (activePlayer.rowsCompleted > prevSeqCount) {
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `${activePlayer.name.toUpperCase()}: 5-IN-A-ROW ${activePlayer.rowsCompleted}/${room.targetRows} COMPLETED!`,
            type: 'row5',
          };
        }

        // Check win condition (2 completedRows for 2v2 team victory)
        if (activePlayer.rowsCompleted >= room.targetRows) {
          room.status = 'GAME_OVER';
          room.winner = activePlayer;
          const teamTitle =
            activePlayer.color === 'blue' ? 'BLUE TEAM (TEAM 1)' : 'RED TEAM (TEAM 2)';
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `${teamTitle} WINS!`,
            type: 'victory',
          };
          room.chat.push({
            id: `sys-${Date.now()}`,
            senderId: 'system',
            senderName: 'Clash Arena',
            senderColor: activePlayer.color,
            text: `🏆 ${teamTitle} completed ${activePlayer.rowsCompleted} 5-in-a-rows and won the 2v2 Clash!`,
            timestamp: Date.now(),
          });
        } else {
          // Advance turn to next player
          room.activePlayerIndex = (room.activePlayerIndex + 1) % room.players.length;
        }

        room.lastVfx = vfxPayload;
        scheduleFiveInARowBotTurnIfNeeded(room.roomId);
        io.to(room.roomId).emit('room:state', getClientRoomState(room));
      }
    );

    // Discard dead card in online room
    socket.on(
      'game:discard_dead',
      (payload: { roomId: string; playerId: string; cardId: string }) => {
        const room = rooms.get(payload.roomId);
        if (!room || room.status !== 'PLAYING') return;

        const activePlayer = room.players[room.activePlayerIndex];
        if (!activePlayer || activePlayer.id !== payload.playerId) return;

        const deadCard = activePlayer.hand.find(c => c.id === payload.cardId);
        if (!deadCard || !isDeadCard(room.board, deadCard)) return;

        room.discardPile.push(deadCard);
        if (room.deck.length === 0 && room.discardPile.length > 0) {
          room.deck = [...room.discardPile];
          room.discardPile = [];
        }
        const replacement = room.deck.shift() || null;

        activePlayer.hand = activePlayer.hand.filter(c => c.id !== deadCard.id);
        if (replacement) {
          activePlayer.hand.push(replacement);
        }

        room.latestMoveRecord = {
          player: { ...activePlayer, hand: [] },
          card: deadCard,
          targetRow: -1,
          targetCol: -1,
          action: 'place',
          description: `${activePlayer.name} swapped dead card ${deadCard.label}`,
          timestamp: Date.now(),
        };

        room.lastVfx = {
          id: `vfx-${Date.now()}`,
          text: `${activePlayer.name.toUpperCase()}: DEAD CARD SWAPPED!`,
          type: 'slam',
        };
        io.to(room.roomId).emit('room:state', getClientRoomState(room));
      }
    );

    // Rematch in online room
    socket.on('room:rematch', (payload: { roomId: string; playerId: string }) => {
      const room = rooms.get(payload.roomId);
      if (!room) return;

      startMatchInRoom(room);
      room.chat.push({
        id: `sys-${Date.now()}`,
        senderId: 'system',
        senderName: 'Clash Arena',
        senderColor: 'amber',
        text: `🔄 2v2 Rematch started! Let the Team Clash begin!`,
        timestamp: Date.now(),
      });
      scheduleFiveInARowBotTurnIfNeeded(room.roomId);
      io.to(room.roomId).emit('room:state', getClientRoomState(room));
    });

    // Chat / Emote message
    socket.on(
      'room:chat',
      (payload: { roomId: string; playerId: string; text: string }) => {
        const room = rooms.get(payload.roomId);
        if (!room) return;
        const sender = room.players.find(p => p.id === payload.playerId);
        if (!sender || !payload.text.trim()) return;

        const msg: ChatMessage = {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          senderColor: sender.color,
          text: payload.text.trim().slice(0, 140),
          timestamp: Date.now(),
        };

        room.chat.push(msg);
        if (room.chat.length > 50) {
          room.chat.shift();
        }

        io.to(room.roomId).emit('room:state', getClientRoomState(room));

        const seatedBots = room.players.filter(p => p.type === 'ai');
        if (sender.type !== 'ai' && seatedBots.length > 0) {
          const roomIdCopy = room.roomId;
          const userText = msg.text;
          setTimeout(() => {
            const latestRoom = rooms.get(roomIdCopy);
            if (!latestRoom) return;
            const activeBots = latestRoom.players.filter(p => p.type === 'ai');
            if (activeBots.length === 0) return;
            const reply = buildBotChatReply(
              'FIVE_IN_A_ROW',
              userText,
              activeBots.map(b => b.name)
            );
            const botPlayer = activeBots.find(b => b.name === reply.senderName) || activeBots[0];
            latestRoom.chat.push({
              id: `msg-bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: botPlayer.id,
              senderName: botPlayer.name,
              senderColor: botPlayer.color,
              text: reply.text,
              timestamp: Date.now(),
            });
            if (latestRoom.chat.length > 50) latestRoom.chat.shift();
            io.to(roomIdCopy).emit('room:state', getClientRoomState(latestRoom));
          }, 1150 + Math.floor(Math.random() * 400));
        }
      }
    );

    // Leave room
    socket.on('room:leave', (payload: { roomId: string; playerId: string }) => {
      handlePlayerLeave(socket.id, payload.roomId, payload.playerId);
    });

    socket.on('disconnect', () => {
      const info = socketRoomMap.get(socket.id);
      if (info) {
        handlePlayerLeave(socket.id, info.roomId, info.playerId);
        socketRoomMap.delete(socket.id);
      }

      const faInfo = socketStayAliveMap.get(socket.id);
      if (faInfo) {
        handleStayAliveLeave(socket.id, faInfo.roomId, faInfo.playerId);
        socketStayAliveMap.delete(socket.id);
      }

      const colorClashInfo = socketColorClashMap.get(socket.id);
      if (colorClashInfo) {
        handleColorClashLeave(socket.id, colorClashInfo.roomId, colorClashInfo.playerId);
        socketColorClashMap.delete(socket.id);
      }

      const donkeyInfo = socketDonkeyMap.get(socket.id);
      if (donkeyInfo) {
        const dRoom = donkeyRooms.get(donkeyInfo.roomId);
        if (dRoom) {
          const p = dRoom.players.find(pl => pl.id === donkeyInfo.playerId);
          if (p) {
            p.connected = false;
            if (dRoom.gameState === 'LOBBY') {
              handleDonkeyLeave(socket.id, donkeyInfo.roomId, donkeyInfo.playerId);
            } else if (dRoom.gameState === 'PLAYING') {
              // Graceful disconnection: replace disconnected human player with a Medium AI Bot
              const anyOtherHuman = dRoom.players.some(
                pl => pl.id !== p.id && !pl.isBot && pl.connected
              );
              if (!anyOtherHuman) {
                const t = donkeyBotTimers.get(dRoom.roomId);
                if (t) clearTimeout(t);
                donkeyBotTimers.delete(dRoom.roomId);
                donkeyRooms.delete(dRoom.roomId);
              } else {
                p.isBot = true;
                p.botDifficulty = 'medium';
                if (!p.name.includes('(Bot)')) {
                  p.name = `${p.name.slice(0, 12)} (Bot)`;
                }
                dRoom.lastEventBanner = `${p.name} disconnected and was replaced by a Medium AI Bot.`;
                if (dRoom.hostId === p.id) {
                  const nextHuman = dRoom.players.find(pl => !pl.isBot && pl.connected);
                  if (nextHuman) dRoom.hostId = nextHuman.id;
                }
                broadcastDonkeyRoomState(dRoom);
                scheduleDonkeyBotTurnIfNeeded(dRoom.roomId);
              }
            } else {
              broadcastDonkeyRoomState(dRoom);
            }
          }
        }
        socketDonkeyMap.delete(socket.id);
      }
    });

    // =========================================================================
    // STAY ALIVE MULTIPLAYER & HYBRID AI LOBBY EVENTS
    // =========================================================================

    socket.on(
      'fa:create_room',
      (payload: {
        playerId: string;
        playerName: string;
        variant?: StayAliveVariant;
        botDifficulty?: StayAliveBotDifficulty;
        turnTimeLimit?: number;
      }) => {
        const roomId = generateFourCharCode();
        const botDifficulty: StayAliveBotDifficulty = payload.botDifficulty || 'medium';
        const host: StayAlivePlayer = {
          id: payload.playerId,
          name: (payload.playerName || 'Hero Player').slice(0, 18),
          isBot: false,
          botDifficulty,
          lives: 5,
          hand: [],
          avatarColor: PLAYER_COLORS[0],
          team: 'ALPHA',
          eliminated: false,
          connected: true,
          socketId: socket.id,
        };

        const newRoom: StayAliveFullState = {
          roomId,
          hostId: host.id,
          status: 'WAITING',
          variant: payload.variant || 'standard',
          botDifficulty,
          turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
          turnDeadline: null,
          players: [host],
          activePlayerIndex: 0,
          direction: 1,
          runningTotal: 0,
          teamLives: { ALPHA: 5, OMEGA: 5 },
          deck: [],
          discardPile: [],
          deckCount: 108,
          topDiscard: null,
          lastPlayedBy: null,
          bombReport: null,
          roundNumber: 1,
          actionLog: [`Lobby ${roomId} created by ${host.name}. Add Bots or share code!`],
          lastVfx: null,
          chat: [],
          winner: null,
        };

        stayAliveRooms.set(roomId, newRoom);
        wifiRoomMeta.set(`STAY_ALIVE_${roomId}`, {
          game: 'STAY_ALIVE',
          roomId,
          networkId: getSocketNetworkId(socket),
          isLocalWifi: true,
        });
        socketStayAliveMap.set(socket.id, { roomId, playerId: host.id });
        socket.join(`fa_${roomId}`);
        socket.emit('fa:state', getClientStayAliveState(newRoom));
        broadcastWifiRooms(io);
      }
    );

    socket.on(
      'fa:join_room',
      (payload: { roomId: string; playerId: string; playerName: string }) => {
        const code = (payload.roomId || '').trim().toUpperCase();
        const room = stayAliveRooms.get(code);
        if (!room) {
          socket.emit('fa:error', { message: `Stay Alive Room "${code}" not found.` });
          return;
        }

        const existing = room.players.find(p => p.id === payload.playerId);
        if (existing) {
          existing.connected = true;
          existing.socketId = socket.id;
          socketStayAliveMap.set(socket.id, { roomId: code, playerId: existing.id });
          socket.join(`fa_${code}`);
          io.to(`fa_${code}`).emit('fa:state', getClientStayAliveState(room));
          return;
        }

        if (room.status !== 'WAITING') {
          socket.emit('fa:error', { message: `Match in room "${code}" is already in progress.` });
          return;
        }

        if (room.players.length >= 6) {
          socket.emit('fa:error', { message: `Room "${code}" is full (6/6 players max).` });
          return;
        }

        const slotIdx = room.players.length;
        const newPlayer: StayAlivePlayer = {
          id: payload.playerId,
          name: (payload.playerName || `Hero ${slotIdx + 1}`).slice(0, 18),
          isBot: false,
          lives: 5,
          hand: [],
          avatarColor: PLAYER_COLORS[slotIdx % PLAYER_COLORS.length],
          team: slotIdx % 2 === 0 ? 'ALPHA' : 'OMEGA',
          eliminated: false,
          connected: true,
          socketId: socket.id,
        };

        room.players.push(newPlayer);
        room.actionLog = [
          `${newPlayer.name} joined room ${code}! (${room.players.length}/6)`,
          ...room.actionLog,
        ];

        socketStayAliveMap.set(socket.id, { roomId: code, playerId: newPlayer.id });
        socket.join(`fa_${code}`);
        io.to(`fa_${code}`).emit('fa:state', getClientStayAliveState(room));
        broadcastWifiRooms(io);
      }
    );

    socket.on('fa:add_bot', (payload: { roomId: string; playerId: string }) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.status !== 'WAITING' || room.hostId !== payload.playerId) return;
      if (room.players.length >= 6) {
        socket.emit('fa:error', { message: 'Maximum of 6 players reached!' });
        return;
      }

      const usedNames = new Set(room.players.map(p => p.name));
      const botName =
        BOT_HERO_NAMES.find(n => !usedNames.has(n)) || `AI Bot ${room.players.length}`;
      const slotIdx = room.players.length;

      const botPlayer: StayAlivePlayer = {
        id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: botName,
        isBot: true,
        lives: 5,
        hand: [],
        avatarColor: PLAYER_COLORS[slotIdx % PLAYER_COLORS.length],
        team: slotIdx % 2 === 0 ? 'ALPHA' : 'OMEGA',
        eliminated: false,
        connected: true,
      };

      room.players.push(botPlayer);
      room.actionLog = [`🤖 Added AI Bot ${botName} (${room.players.length}/6).`, ...room.actionLog];
      io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(room));
    });

    socket.on('fa:remove_bot', (payload: { roomId: string; playerId: string; botId: string }) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.status !== 'WAITING' || room.hostId !== payload.playerId) return;

      room.players = room.players.filter(p => !(p.isBot && p.id === payload.botId));
      room.players.forEach((p, idx) => {
        p.avatarColor = PLAYER_COLORS[idx % PLAYER_COLORS.length];
        p.team = idx % 2 === 0 ? 'ALPHA' : 'OMEGA';
      });
      io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(room));
    });

    socket.on(
      'fa:set_variant',
      (payload: { roomId: string; playerId: string; variant: StayAliveVariant }) => {
        const room = stayAliveRooms.get(payload.roomId);
        if (!room || room.status !== 'WAITING' || room.hostId !== payload.playerId) return;
        room.variant = payload.variant;
        io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(room));
      }
    );

    socket.on(
      'fa:set_difficulty',
      (payload: { roomId: string; playerId: string; botDifficulty: StayAliveBotDifficulty }) => {
        const room = stayAliveRooms.get(payload.roomId);
        if (!room) return;
        room.botDifficulty = payload.botDifficulty;
        room.players.forEach(p => {
          if (p.isBot) p.botDifficulty = payload.botDifficulty;
        });
        io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(room));
      }
    );

    socket.on('fa:start_match', (payload: { roomId: string; playerId: string }) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.hostId !== payload.playerId) return;
      if (room.players.length < 2 && room.variant !== 'team') {
        socket.emit('fa:error', { message: 'Need at least 2 players (or Add a Bot) to start!' });
        return;
      }

      const started = startStayAliveMatch(
        room.roomId,
        room.hostId,
        room.players,
        room.variant,
        room.botDifficulty || 'medium'
      );
      started.chat = room.chat || [];
      started.turnTimeLimit = room.turnTimeLimit ?? 30;
      stayAliveRooms.set(room.roomId, started);
      scheduleStayAliveBotTurnIfNeeded(room.roomId);
      io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(started));
    });

    socket.on(
      'fa:play_card',
      (payload: { roomId: string; playerId: string; cardId: string }) => {
        const room = stayAliveRooms.get(payload.roomId);
        if (!room || room.status !== 'PLAYING') return;

        const nextState = applyPlayCard(room, payload.playerId, payload.cardId);
        nextState.chat = room.chat || [];
        nextState.turnTimeLimit = room.turnTimeLimit ?? 0;
        stayAliveRooms.set(room.roomId, nextState);
        scheduleStayAliveBotTurnIfNeeded(room.roomId);
        io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(nextState));
      }
    );

    socket.on('fa:bust', (payload: { roomId: string; playerId: string }) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.status !== 'PLAYING') return;

      const nextState = applyPlayerBust(room, payload.playerId);
      nextState.chat = room.chat || [];
      nextState.turnTimeLimit = room.turnTimeLimit ?? 0;
      stayAliveRooms.set(room.roomId, nextState);
      scheduleStayAliveBotTurnIfNeeded(room.roomId);
      io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(nextState));
    });

    socket.on('fa:rematch', (payload: { roomId: string; playerId: string }) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || (room.players.length < 2 && room.variant !== 'team')) return;

      const started = startStayAliveMatch(
        room.roomId,
        room.hostId,
        room.players,
        room.variant,
        room.botDifficulty || 'medium'
      );
      started.chat = room.chat || [];
      started.turnTimeLimit = room.turnTimeLimit ?? 30;
      stayAliveRooms.set(room.roomId, started);
      scheduleStayAliveBotTurnIfNeeded(room.roomId);
      io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(started));
    });

    socket.on(
      'fa:chat',
      (payload: { roomId: string; playerId: string; text: string }) => {
        const room = stayAliveRooms.get(payload.roomId);
        if (!room || !payload.text?.trim()) return;
        const sender = room.players.find(p => p.id === payload.playerId);
        if (!sender) return;

        if (!room.chat) room.chat = [];
        room.chat.push({
          id: `fa_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          text: payload.text.trim().slice(0, 140),
          timestamp: Date.now(),
        });
        if (room.chat.length > 50) room.chat.shift();
        io.to(`fa_${room.roomId}`).emit('fa:state', getClientStayAliveState(room));

        const seatedBots = room.players.filter(p => p.isBot);
        if (!sender.isBot && seatedBots.length > 0) {
          const roomIdCopy = room.roomId;
          const userText = payload.text.trim().slice(0, 140);
          setTimeout(() => {
            const latestRoom = stayAliveRooms.get(roomIdCopy);
            if (!latestRoom) return;
            const activeBots = latestRoom.players.filter(p => p.isBot && !p.eliminated);
            const pool = activeBots.length > 0 ? activeBots : latestRoom.players.filter(p => p.isBot);
            if (pool.length === 0) return;
            const reply = buildBotChatReply(
              'STAY_ALIVE',
              userText,
              pool.map(b => b.name)
            );
            const botPlayer = pool.find(b => b.name === reply.senderName) || pool[0];
            if (!latestRoom.chat) latestRoom.chat = [];
            latestRoom.chat.push({
              id: `fa_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderId: botPlayer.id,
              senderName: botPlayer.name,
              text: reply.text,
              timestamp: Date.now(),
            });
            if (latestRoom.chat.length > 50) latestRoom.chat.shift();
            io.to(`fa_${roomIdCopy}`).emit('fa:state', getClientStayAliveState(latestRoom));
          }, 1150 + Math.floor(Math.random() * 400));
        }
      }
    );

    socket.on('fa:leave_room', (payload: { roomId: string; playerId: string }) => {
      handleStayAliveLeave(socket.id, payload.roomId, payload.playerId);
    });

    // =========================================================================
    // Color Clash MULTIPLAYER & HYBRID AI LOBBY EVENTS
    // =========================================================================

    socket.on('cc:list_rooms', () => {
      socket.emit('cc:rooms_list', getPublicColorClashRoomSummaries());
    });

    socket.on(
      'cc:create_room',
      (payload: {
        playerId: string;
        playerName: string;
        avatarId?: string;
        roomName?: string;
        isPublic?: boolean;
        botCount?: number;
        botDifficulty?: 'easy' | 'medium' | 'hard';
        turnTimeLimit?: number;
      }) => {
        const roomId = generateColorClashRoomCode();
        const chosenAvatar = getColorClashAvatarById(payload.avatarId, 0);
        const host: ColorClashPlayer = {
          id: payload.playerId,
          name: (payload.playerName || chosenAvatar.name || 'Alex').slice(0, 18),
          hand: [],
          isBot: false,
          score: 0,
          avatarColor: chosenAvatar.ringColor || COLOR_CLASH_AVATAR_COLORS[0],
          avatarId: chosenAvatar.id,
          calledColorClash: false,
          colorClashGraceUntil: 0,
          connected: true,
          socketId: socket.id,
        };

        const botCount = Math.min(9, Math.max(0, payload.botCount ?? 2));
        const newRoom: ColorClashEngineState = {
          roomId,
          roomName: (payload.roomName || `${host.name}'s Color Clash Table`).slice(0, 28),
          hostId: host.id,
          isPublic: payload.isPublic !== false,
          maxPlayers: 10,
          botCount,
          botDifficulty: payload.botDifficulty || 'easy',
          turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
          turnDeadline: null,
          gameState: 'LOBBY',
          deck: [],
          discardPile: [],
          players: [host],
          currentTurn: 0,
          direction: 1,
          currentColor: 'red',
          pendingDrawnCard: null,
          awaitingInitialColorFrom: null,
          lastActionText: `Room ${roomId} created by ${host.name}. Share the code or add AI Bots!`,
          lastEventBanner: null,
          winner: null,
          roundPointsWon: 0,
          chat: [
            {
              id: `sys_${Date.now()}`,
              senderId: 'system',
              senderName: 'Color Clash Arena',
              text: `${host.name} created room ${roomId}.`,
              timestamp: Date.now(),
            },
          ],
        };

        colorClashRooms.set(roomId, newRoom);
        wifiRoomMeta.set(`COLOR_CLASH_${roomId}`, {
          game: 'COLOR_CLASH',
          roomId,
          networkId: getSocketNetworkId(socket),
          isLocalWifi: true,
        });
        socketColorClashMap.set(socket.id, { roomId, playerId: host.id });
        socket.join(`cc_${roomId}`);
        socket.emit('cc:state', getClientColorClashState(newRoom));
        io.emit('cc:rooms_list', getPublicColorClashRoomSummaries());
        broadcastWifiRooms(io);
      }
    );

    socket.on(
      'cc:join_room',
      (payload: { roomId: string; playerId: string; playerName: string; avatarId?: string }) => {
        const code = (payload.roomId || '').trim().toUpperCase();
        const room = colorClashRooms.get(code);
        if (!room) {
          socket.emit('cc:error', { message: `Color Clash Room "${code}" not found.` });
          return;
        }

        const existing = room.players.find(p => p.id === payload.playerId);
        if (existing) {
          existing.connected = true;
          existing.socketId = socket.id;
          if (payload.avatarId) {
            const av = getColorClashAvatarById(payload.avatarId);
            existing.avatarId = av.id;
            existing.avatarColor = av.ringColor;
          }
          socketColorClashMap.set(socket.id, { roomId: code, playerId: existing.id });
          socket.join(`cc_${code}`);
          io.to(`cc_${code}`).emit('cc:state', getClientColorClashState(room));
          return;
        }

        if (room.gameState !== 'LOBBY') {
          socket.emit('cc:error', { message: `Match in room "${code}" has already started.` });
          return;
        }

        const humanPlayers = room.players.filter(p => !p.isBot);
        if (humanPlayers.length >= 10) {
          socket.emit('cc:error', { message: `Room "${code}" is full (10/10 players).` });
          return;
        }

        const slotIdx = room.players.length;
        const chosenAvatar = getColorClashAvatarById(payload.avatarId, slotIdx);
        const newPlayer: ColorClashPlayer = {
          id: payload.playerId,
          name: (payload.playerName || chosenAvatar.name || `Player ${slotIdx + 1}`).slice(0, 18),
          hand: [],
          isBot: false,
          score: 0,
          avatarColor: chosenAvatar.ringColor || COLOR_CLASH_AVATAR_COLORS[slotIdx % COLOR_CLASH_AVATAR_COLORS.length],
          avatarId: chosenAvatar.id,
          calledColorClash: false,
          colorClashGraceUntil: 0,
          connected: true,
          socketId: socket.id,
        };

        room.players.push(newPlayer);
        if (room.players.length + room.botCount > 10) {
          room.botCount = Math.max(0, 10 - room.players.length);
        }

        room.chat.push({
          id: `sys_${Date.now()}`,
          senderId: 'system',
          senderName: 'Color Clash Arena',
          text: `${newPlayer.name} joined room ${code}!`,
          timestamp: Date.now(),
        });

        socketColorClashMap.set(socket.id, { roomId: code, playerId: newPlayer.id });
        socket.join(`cc_${code}`);
        io.to(`cc_${code}`).emit('cc:state', getClientColorClashState(room));
        io.emit('cc:rooms_list', getPublicColorClashRoomSummaries());
        broadcastWifiRooms(io);
      }
    );

    socket.on(
      'cc:set_bot_count',
      (payload: { roomId: string; playerId: string; botCount: number }) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.gameState !== 'LOBBY' || room.hostId !== payload.playerId) return;
        const humanCount = room.players.filter(p => !p.isBot).length;
        const maxBots = Math.max(0, 10 - humanCount);
        room.botCount = Math.min(maxBots, Math.max(0, payload.botCount));
        io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(room));
        io.emit('cc:rooms_list', getPublicColorClashRoomSummaries());
      }
    );

    socket.on(
      'cc:set_bot_difficulty',
      (payload: { roomId: string; playerId: string; botDifficulty: 'easy' | 'medium' | 'hard' }) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.hostId !== payload.playerId) return;
        if (['easy', 'medium', 'hard'].includes(payload.botDifficulty)) {
          room.botDifficulty = payload.botDifficulty;
          io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(room));
        }
      }
    );

    socket.on('cc:start', (payload: { roomId: string; playerId: string }) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.hostId !== payload.playerId) return;

      const humanPlayers = room.players.filter(p => !p.isBot);
      const totalBots = Math.min(10 - humanPlayers.length, Math.max(0, room.botCount));
      if (humanPlayers.length + totalBots < 2) {
        socket.emit('cc:error', {
          message: 'Need at least 2 total players (add at least 1 AI Bot or wait for a friend).',
        });
        return;
      }

      const fullPlayers: ColorClashPlayer[] = [...humanPlayers];
      const usedAvatarIds = new Set(fullPlayers.map(p => p.avatarId).filter(Boolean));
      const usedNames = new Set(fullPlayers.map(p => p.name));
      for (let i = 0; i < totalBots; i++) {
        const botAvatar =
          COLOR_CLASH_CHARACTER_AVATARS.find(a => !usedAvatarIds.has(a.id) && !usedNames.has(a.name)) ||
          COLOR_CLASH_CHARACTER_AVATARS[(fullPlayers.length + i) % COLOR_CLASH_CHARACTER_AVATARS.length];
        usedAvatarIds.add(botAvatar.id);
        const botName = !usedNames.has(botAvatar.name)
          ? botAvatar.name
          : COLOR_CLASH_BOT_NAMES.find(n => !usedNames.has(n)) || `AI Bot ${i + 1}`;
        usedNames.add(botName);
        fullPlayers.push({
          id: `cc_bot_${i + 1}_${Date.now()}`,
          name: botName,
          hand: [],
          isBot: true,
          score: 0,
          avatarColor: botAvatar.ringColor,
          avatarId: botAvatar.id,
          calledColorClash: false,
          colorClashGraceUntil: 0,
          connected: true,
        });
      }

      const started = initializeColorClashMatch({
        ...room,
        players: fullPlayers,
      });

      colorClashRooms.set(room.roomId, started);
      scheduleColorClashBotTurnIfNeeded(room.roomId);
      io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(started));
      io.emit('cc:rooms_list', getPublicColorClashRoomSummaries());
    });

    socket.on(
      'cc:play_card',
      (payload: {
        roomId: string;
        playerId: string;
        cardId: string;
        chosenColor?: ColorClashColor;
      }) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.gameState !== 'PLAYING') return;

        const res = applyColorClashPlayCard(
          room,
          payload.playerId,
          payload.cardId,
          payload.chosenColor
        );
        if (res.error) {
          socket.emit('cc:error', { message: res.error });
          return;
        }

        colorClashRooms.set(room.roomId, res.nextState);
        scheduleColorClashBotTurnIfNeeded(room.roomId);
        io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(res.nextState));
      }
    );

    socket.on('cc:draw_card', (payload: { roomId: string; playerId: string }) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.gameState !== 'PLAYING') return;

      const res = applyColorClashDrawCard(room, payload.playerId);
      if (res.error) {
        socket.emit('cc:error', { message: res.error });
        return;
      }

      colorClashRooms.set(room.roomId, res.nextState);
      scheduleColorClashBotTurnIfNeeded(room.roomId);
      io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(res.nextState));
    });

    socket.on('cc:keep_drawn', (payload: { roomId: string; playerId: string }) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.gameState !== 'PLAYING') return;

      const nextState = applyColorClashKeepDrawnCard(room, payload.playerId);
      colorClashRooms.set(room.roomId, nextState);
      scheduleColorClashBotTurnIfNeeded(room.roomId);
      io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(nextState));
    });

    socket.on(
      'cc:choose_initial_color',
      (payload: { roomId: string; playerId: string; color: ColorClashColor }) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.gameState !== 'PLAYING') return;

        const nextState = applyInitialWildColor(room, payload.playerId, payload.color);
        colorClashRooms.set(room.roomId, nextState);
        scheduleColorClashBotTurnIfNeeded(room.roomId);
        io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(nextState));
      }
    );

    socket.on('cc:call_clash', (payload: { roomId: string; playerId: string }) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.gameState !== 'PLAYING') return;

      const nextState = applyCallColorClash(room, payload.playerId);
      colorClashRooms.set(room.roomId, nextState);
      io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(nextState));
    });

    socket.on(
      'cc:catch_clash',
      (payload: { roomId: string; catcherId: string; targetId?: string }) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.gameState !== 'PLAYING') return;

        const nextState = applyCatchColorClashFailure(
          room,
          payload.catcherId,
          payload.targetId
        );
        colorClashRooms.set(room.roomId, nextState);
        io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(nextState));
      }
    );

    socket.on('cc:rematch', (payload: { roomId: string; playerId: string }) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.players.length < 2) return;

      const restarted = initializeColorClashMatch(room);
      colorClashRooms.set(room.roomId, restarted);
      scheduleColorClashBotTurnIfNeeded(room.roomId);
      io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(restarted));
    });

    socket.on(
      'cc:chat',
      (payload: { roomId: string; playerId: string; text: string }) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || !payload.text?.trim()) return;
        const sender = room.players.find(p => p.id === payload.playerId);
        if (!sender) return;

        room.chat.push({
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          text: payload.text.trim().slice(0, 140),
          timestamp: Date.now(),
        });
        if (room.chat.length > 50) room.chat.shift();
        io.to(`cc_${room.roomId}`).emit('cc:state', getClientColorClashState(room));

        const seatedBots = room.players.filter(p => p.isBot);
        if (!sender.isBot && seatedBots.length > 0) {
          const roomIdCopy = room.roomId;
          const userText = payload.text.trim().slice(0, 140);
          setTimeout(() => {
            const latestRoom = colorClashRooms.get(roomIdCopy);
            if (!latestRoom) return;
            const activeBots = latestRoom.players.filter(p => p.isBot);
            if (activeBots.length === 0) return;
            const reply = buildBotChatReply(
              'COLOR_CLASH',
              userText,
              activeBots.map(b => b.name)
            );
            const botPlayer = activeBots.find(b => b.name === reply.senderName) || activeBots[0];
            latestRoom.chat.push({
              id: `cc_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderId: botPlayer.id,
              senderName: botPlayer.name,
              text: reply.text,
              timestamp: Date.now(),
            });
            if (latestRoom.chat.length > 50) latestRoom.chat.shift();
            io.to(`cc_${roomIdCopy}`).emit('cc:state', getClientColorClashState(latestRoom));
          }, 1150 + Math.floor(Math.random() * 400));
        }
      }
    );

    socket.on('cc:leave_room', (payload: { roomId: string; playerId: string }) => {
      handleColorClashLeave(socket.id, payload.roomId, payload.playerId);
    });

    // =========================================================================
    // DONKEY MASTER ONLINE MULTIPLAYER & HYBRID AI LOBBY EVENTS
    // =========================================================================
    socket.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());

    socket.on('donkey:list_rooms', () => {
      socket.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());
    });

    socket.on(
      'donkey:create_room',
      (payload: {
        playerId: string;
        playerName: string;
        avatarId?: string;
        roomName?: string;
        maxPlayers?: number;
        botDifficulty?: DonkeyBotDifficulty;
        turnTimeLimit?: number;
        isPublic?: boolean;
      }) => {
        const roomId = generateDonkeyRoomCode();
        const maxPlayers = Math.min(6, Math.max(3, Number(payload.maxPlayers ?? 4)));
        const botDifficulty: DonkeyBotDifficulty =
          payload.botDifficulty === 'easy' ||
          payload.botDifficulty === 'medium' ||
          payload.botDifficulty === 'hard'
            ? payload.botDifficulty
            : 'medium';

        const hostPlayer: DonkeyPlayer = {
          id: payload.playerId,
          name: (payload.playerName || 'Lord Ace').slice(0, 18),
          avatarId: payload.avatarId || DONKEY_AVATARS[0].id,
          isBot: false,
          botDifficulty,
          hand: [],
          handCount: 0,
          isSafe: false,
          safeRank: null,
          isDonkey: false,
          isReady: true,
          connected: true,
          socketId: socket.id,
        };

        const newRoom: DonkeyEngineState = {
          roomId,
          roomName: (payload.roomName || `${hostPlayer.name}'s Room`).slice(0, 28),
          hostId: hostPlayer.id,
          isPublic: payload.isPublic !== false,
          maxPlayers,
          botDifficulty,
          turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
          turnDeadline: null,
          gameState: 'LOBBY',
          players: [hostPlayer],
          currentTurnIndex: 0,
          trickLeaderIndex: 0,
          ledSuit: null,
          currentTrick: [],
          ActiveTrickParticipants: [],
          discardedCards: [],
          knownVoidSuits: {},
          isFirstTurnOfRound: true,
          safeOrder: [],
          donkeyPlayerId: null,
          lastCompletedTrick: null,
          lastEventBanner: `Room ${roomId} created by ${hostPlayer.name}. Waiting for players or AI bots...`,
          roundNumber: 0,
          chat: [
            {
              id: `dm_sys_${Date.now()}`,
              senderId: 'system',
              senderName: 'Game Host',
              text: `Invite ID ${roomId} opened! Up to ${maxPlayers} players can join.`,
              timestamp: Date.now(),
            },
          ],
        };

        donkeyRooms.set(roomId, newRoom);
        wifiRoomMeta.set(`DONKEY_${roomId}`, {
          game: 'DONKEY',
          roomId,
          networkId: getSocketNetworkId(socket),
          isLocalWifi: true,
        });
        socketDonkeyMap.set(socket.id, { roomId, playerId: hostPlayer.id });
        socket.join(`donkey_${roomId}`);
        broadcastDonkeyRoomState(newRoom);
        io.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());
        broadcastWifiRooms(io);
      }
    );

    socket.on(
      'donkey:join_room',
      (payload: {
        roomId: string;
        playerId: string;
        playerName: string;
        avatarId?: string;
      }) => {
        const code = (payload.roomId || '').trim().toUpperCase();
        const room = donkeyRooms.get(code);
        if (!room) {
          socket.emit('donkey:error', { message: `Donkey Clash room "${code}" not found.` });
          return;
        }

        const existing = room.players.find(p => p.id === payload.playerId);
        if (existing) {
          existing.connected = true;
          existing.isBot = false;
          existing.socketId = socket.id;
          if (payload.avatarId) existing.avatarId = payload.avatarId;
          socketDonkeyMap.set(socket.id, { roomId: code, playerId: existing.id });
          socket.join(`donkey_${code}`);
          broadcastDonkeyRoomState(room);
          return;
        }

        if (room.gameState !== 'LOBBY') {
          socket.emit('donkey:error', { message: `Game in room "${code}" has already started.` });
          return;
        }

        if (room.players.length >= room.maxPlayers) {
          socket.emit('donkey:error', {
            message: `Room "${code}" is full (${room.maxPlayers}/${room.maxPlayers}).`,
          });
          return;
        }

        const avatar =
          DONKEY_AVATARS.find(a => a.id === payload.avatarId) ||
          DONKEY_AVATARS[room.players.length % DONKEY_AVATARS.length];

        const newPlayer: DonkeyPlayer = {
          id: payload.playerId,
          name: (payload.playerName || `Guest ${room.players.length + 1}`).slice(0, 18),
          avatarId: avatar.id,
          isBot: false,
          botDifficulty: room.botDifficulty,
          hand: [],
          handCount: 0,
          isSafe: false,
          safeRank: null,
          isDonkey: false,
          isReady: true,
          connected: true,
          socketId: socket.id,
        };

        room.players.push(newPlayer);
        room.chat.push({
          id: `dm_sys_${Date.now()}`,
          senderId: 'system',
          senderName: 'Game Host',
          text: `${newPlayer.name} joined the table (${room.players.length}/${room.maxPlayers}).`,
          timestamp: Date.now(),
        });

        socketDonkeyMap.set(socket.id, { roomId: code, playerId: newPlayer.id });
        socket.join(`donkey_${code}`);
        broadcastDonkeyRoomState(room);
        io.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());
        broadcastWifiRooms(io);
      }
    );

    socket.on(
      'donkey:toggle_ready',
      (payload: { roomId: string; playerId: string }) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || room.gameState !== 'LOBBY') return;
        const player = room.players.find(p => p.id === payload.playerId);
        if (!player) return;
        player.isReady = !player.isReady;
        broadcastDonkeyRoomState(room);
      }
    );

    socket.on(
      'donkey:update_settings',
      (payload: {
        roomId: string;
        playerId: string;
        maxPlayers?: number;
        botDifficulty?: DonkeyBotDifficulty;
      }) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || room.gameState !== 'LOBBY' || room.hostId !== payload.playerId) return;

        if (payload.maxPlayers !== undefined) {
          room.maxPlayers = Math.min(6, Math.max(3, Number(payload.maxPlayers)));
          if (room.players.length > room.maxPlayers) {
            // Trim excess bots first if maxPlayers was reduced
            while (room.players.length > room.maxPlayers) {
              const lastBotIdx = room.players.map(p => p.isBot).lastIndexOf(true);
              if (lastBotIdx !== -1) {
                room.players.splice(lastBotIdx, 1);
              } else {
                break;
              }
            }
          }
        }

        if (
          payload.botDifficulty === 'easy' ||
          payload.botDifficulty === 'medium' ||
          payload.botDifficulty === 'hard'
        ) {
          room.botDifficulty = payload.botDifficulty;
          room.players.forEach(p => {
            if (p.isBot) p.botDifficulty = room.botDifficulty;
          });
        }

        broadcastDonkeyRoomState(room);
        io.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());
      }
    );

    socket.on('donkey:add_bot', (payload: { roomId: string; playerId: string }) => {
      const room = donkeyRooms.get(payload.roomId);
      if (!room || room.gameState !== 'LOBBY' || room.hostId !== payload.playerId) return;
      if (room.players.length >= room.maxPlayers) {
        socket.emit('donkey:error', {
          message: `Table is full (${room.maxPlayers}/${room.maxPlayers}). Increase Max Players to add more bots.`,
        });
        return;
      }

      const usedNames = new Set(room.players.map(p => p.name));
      const botName =
        DONKEY_BOT_NAMES.find(n => !usedNames.has(n)) || `Bot ${room.players.length + 1}`;
      const avatar = DONKEY_AVATARS[room.players.length % DONKEY_AVATARS.length];

      room.players.push({
        id: `donkey_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: botName,
        avatarId: avatar.id,
        isBot: true,
        botDifficulty: room.botDifficulty,
        hand: [],
        handCount: 0,
        isSafe: false,
        safeRank: null,
        isDonkey: false,
        isReady: true,
        connected: true,
      });

      broadcastDonkeyRoomState(room);
      io.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());
    });

    socket.on(
      'donkey:kick_player',
      (payload: { roomId: string; hostId: string; targetId: string }) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || room.gameState !== 'LOBBY' || room.hostId !== payload.hostId) return;
        if (payload.targetId === room.hostId) return;

        const target = room.players.find(p => p.id === payload.targetId);
        if (!target) return;

        room.players = room.players.filter(p => p.id !== payload.targetId);
        if (target.socketId) {
          io.to(target.socketId).emit('donkey:kicked', {
            message: 'You were removed from the room by the host.',
          });
          socketDonkeyMap.delete(target.socketId);
        }

        broadcastDonkeyRoomState(room);
        io.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());
      }
    );

    socket.on('donkey:start_game', (payload: { roomId: string; playerId: string }) => {
      const room = donkeyRooms.get(payload.roomId);
      if (!room || room.hostId !== payload.playerId) return;

      const started = initializeDonkeyMatch(room);
      donkeyRooms.set(room.roomId, started);
      scheduleDonkeyBotTurnIfNeeded(room.roomId);
      broadcastDonkeyRoomState(started);
      io.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());
    });

    socket.on(
      'donkey:play_card',
      (payload: { roomId: string; playerId: string; cardId: string }) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || room.gameState !== 'PLAYING') return;

        const res = applyDonkeyPlayCard(room, payload.playerId, payload.cardId);
        if (res.error) {
          socket.emit('donkey:error', { message: res.error });
          return;
        }

        donkeyRooms.set(room.roomId, res.nextState);
        scheduleDonkeyBotTurnIfNeeded(room.roomId);
        broadcastDonkeyRoomState(res.nextState);
      }
    );

    socket.on('donkey:rematch', (payload: { roomId: string; playerId: string }) => {
      const room = donkeyRooms.get(payload.roomId);
      if (!room) return;

      const restarted = initializeDonkeyMatch(room);
      donkeyRooms.set(room.roomId, restarted);
      scheduleDonkeyBotTurnIfNeeded(room.roomId);
      broadcastDonkeyRoomState(restarted);
    });

    socket.on(
      'donkey:chat',
      (payload: { roomId: string; playerId: string; text: string }) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || !payload.text?.trim()) return;
        const sender = room.players.find(p => p.id === payload.playerId);
        if (!sender) return;

        room.chat.push({
          id: `dm_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          text: payload.text.trim().slice(0, 140),
          timestamp: Date.now(),
        });
        if (room.chat.length > 50) room.chat.shift();
        broadcastDonkeyRoomState(room);

        const seatedBots = room.players.filter(p => p.isBot);
        if (!sender.isBot && seatedBots.length > 0) {
          const roomIdCopy = room.roomId;
          const userText = payload.text.trim().slice(0, 140);
          setTimeout(() => {
            const latestRoom = donkeyRooms.get(roomIdCopy);
            if (!latestRoom) return;
            const activeBots = latestRoom.players.filter(p => p.isBot);
            if (activeBots.length === 0) return;
            const reply = buildBotChatReply(
              'DONKEY',
              userText,
              activeBots.map(b => b.name)
            );
            const botPlayer = activeBots.find(b => b.name === reply.senderName) || activeBots[0];
            latestRoom.chat.push({
              id: `dm_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderId: botPlayer.id,
              senderName: botPlayer.name,
              text: reply.text,
              timestamp: Date.now(),
            });
            if (latestRoom.chat.length > 50) latestRoom.chat.shift();
            broadcastDonkeyRoomState(latestRoom);
          }, 1150 + Math.floor(Math.random() * 400));
        }
      }
    );

    socket.on('donkey:leave_room', (payload: { roomId: string; playerId: string }) => {
      handleDonkeyLeave(socket.id, payload.roomId, payload.playerId);
    });
  });

  function scheduleColorClashBotTurnIfNeeded(roomId: string) {
    const existing = colorClashBotTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      colorClashBotTimers.delete(roomId);
    }
    const existingTurn = colorClashTurnTimers.get(roomId);
    if (existingTurn) {
      clearTimeout(existingTurn);
      colorClashTurnTimers.delete(roomId);
    }

    const room = colorClashRooms.get(roomId);
    if (!room || room.gameState !== 'PLAYING') {
      if (room) room.turnDeadline = null;
      return;
    }

    const activePlayer = room.awaitingInitialColorFrom
      ? room.players.find(p => p.id === room.awaitingInitialColorFrom)
      : room.players[room.currentTurn];
    if (!activePlayer) {
      room.turnDeadline = null;
      return;
    }

    if (!activePlayer.isBot) {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.currentTurn;
        const expectedPlayerId = activePlayer.id;
        room.turnDeadline = Date.now() + limitSec * 1000;
        const turnTimer = setTimeout(() => {
          colorClashTurnTimers.delete(roomId);
          const curr = colorClashRooms.get(roomId);
          if (!curr || curr.gameState !== 'PLAYING') return;
          const currActive = curr.awaitingInitialColorFrom
            ? curr.players.find(p => p.id === curr.awaitingInitialColorFrom)
            : curr.players[curr.currentTurn];
          if (!currActive || currActive.isBot || currActive.id !== expectedPlayerId) return;
          if (!curr.awaitingInitialColorFrom && curr.currentTurn !== expectedTurn) return;

          const updated = applyColorClashTimeoutTurn(curr);
          colorClashRooms.set(roomId, updated);
          scheduleColorClashBotTurnIfNeeded(roomId);
          io.to(`cc_${roomId}`).emit('cc:state', getClientColorClashState(updated));
        }, limitSec * 1000);
        colorClashTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }

    room.turnDeadline = null;
    if (room.awaitingInitialColorFrom) return;

    const timer = setTimeout(() => {
      const currentRoom = colorClashRooms.get(roomId);
      if (
        !currentRoom ||
        currentRoom.gameState !== 'PLAYING' ||
        currentRoom.awaitingInitialColorFrom
      ) {
        return;
      }
      const bot = currentRoom.players[currentRoom.currentTurn];
      if (!bot || !bot.isBot) return;

      const updated = computeSmartBotTurn(currentRoom);
      colorClashRooms.set(roomId, updated);
      scheduleColorClashBotTurnIfNeeded(roomId);
      io.to(`cc_${roomId}`).emit('cc:state', getClientColorClashState(updated));
    }, 3200);

    colorClashBotTimers.set(roomId, timer);
  }

  function handleColorClashLeave(socketId: string, roomId: string, playerId: string) {
    const room = colorClashRooms.get(roomId);
    if (!room) return;

    socketColorClashMap.delete(socketId);

    if (room.gameState === 'PLAYING') {
      const p = room.players.find(pl => pl.id === playerId);
      const anyOtherHuman = room.players.some(
        pl => pl.id !== playerId && !pl.isBot && pl.connected
      );
      if (p && anyOtherHuman) {
        p.isBot = true;
        p.connected = false;
        if (!p.name.includes('(Bot)')) {
          p.name = `${p.name.slice(0, 12)} (Bot)`;
        }
        room.lastActionText = `🤖 ${p.name} took over and is playing the rest of the match!`;
        room.lastEventBanner = {
          id: `bot_takeover_${Date.now()}`,
          text: `🤖 AI BOT TOOK OVER FOR ${p.name.toUpperCase()}!`,
          type: 'clash',
        };
        if (room.hostId === playerId) {
          const nextHuman = room.players.find(pl => !pl.isBot && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        if (room.awaitingInitialColorFrom === playerId) {
          const updated = applyInitialWildColor(room, playerId, 'red');
          colorClashRooms.set(roomId, updated);
          io.to(`cc_${roomId}`).emit('cc:state', getClientColorClashState(updated));
          scheduleColorClashBotTurnIfNeeded(roomId);
          return;
        }
        io.to(`cc_${roomId}`).emit('cc:state', getClientColorClashState(room));
        scheduleColorClashBotTurnIfNeeded(roomId);
        return;
      }
    }

    room.players = room.players.filter(p => p.id !== playerId);
    const humanRemaining = room.players.some(p => !p.isBot && p.connected);

    if (!humanRemaining || room.players.length === 0) {
      const t = colorClashBotTimers.get(roomId);
      if (t) clearTimeout(t);
      colorClashBotTimers.delete(roomId);
      const tt = colorClashTurnTimers.get(roomId);
      if (tt) clearTimeout(tt);
      colorClashTurnTimers.delete(roomId);
      colorClashRooms.delete(roomId);
    } else {
      if (room.hostId === playerId) {
        const nextHost = room.players.find(p => !p.isBot) || room.players[0];
        room.hostId = nextHost.id;
      }
      if (room.currentTurn >= room.players.length) {
        room.currentTurn = 0;
      }
      io.to(`cc_${roomId}`).emit('cc:state', getClientColorClashState(room));
    }

    io.emit('cc:rooms_list', getPublicColorClashRoomSummaries());
    broadcastWifiRooms(io);
  }

  function broadcastDonkeyRoomState(room: DonkeyEngineState) {
    // Send tailored state to each connected human player so opponent hands remain hidden
    for (const p of room.players) {
      if (!p.isBot && p.connected && p.socketId) {
        const clientPayload = getClientDonkeyStateForPlayer(room, p.id);
        io.to(p.socketId).emit('donkey:state', clientPayload);
        io.to(p.socketId).emit('donkey:room_state', clientPayload);
      }
    }
  }

  function scheduleDonkeyBotTurnIfNeeded(roomId: string) {
    const existing = donkeyBotTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      donkeyBotTimers.delete(roomId);
    }
    const existingTurn = donkeyTurnTimers.get(roomId);
    if (existingTurn) {
      clearTimeout(existingTurn);
      donkeyTurnTimers.delete(roomId);
    }

    const room = donkeyRooms.get(roomId);
    if (!room || room.gameState !== 'PLAYING') {
      if (room) room.turnDeadline = null;
      return;
    }

    const activePlayer = room.players[room.currentTurnIndex];
    if (!activePlayer || activePlayer.isSafe) {
      room.turnDeadline = null;
      return;
    }

    if (!activePlayer.isBot) {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.currentTurnIndex;
        const expectedPlayerId = activePlayer.id;
        room.turnDeadline = Date.now() + limitSec * 1000;
        const turnTimer = setTimeout(() => {
          donkeyTurnTimers.delete(roomId);
          const curr = donkeyRooms.get(roomId);
          if (!curr || curr.gameState !== 'PLAYING') return;
          const p = curr.players[curr.currentTurnIndex];
          if (!p || p.isBot || p.isSafe || curr.currentTurnIndex !== expectedTurn || p.id !== expectedPlayerId) return;

          const chosenCard = chooseDonkeyBotCard(curr, p);
          if (!chosenCard) return;
          const res = applyDonkeyPlayCard(curr, p.id, chosenCard.id);
          if (!res.error) {
            res.nextState.lastEventBanner = `⏱ ${p.name} ran out of time — Auto-played ${chosenCard.label}!`;
            donkeyRooms.set(roomId, res.nextState);
            scheduleDonkeyBotTurnIfNeeded(roomId);
            broadcastDonkeyRoomState(res.nextState);
          }
        }, limitSec * 1000);
        donkeyTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }

    room.turnDeadline = null;

    // Give extra time right after a completed trick or Cutting Card so players can watch the result
    const justFinishedTrick = room.currentTrick.length === 0 && room.lastCompletedTrick !== null;
    const isCuttingResult =
      justFinishedTrick && room.lastCompletedTrick?.outcome === 'THULLA_PICKUP';
    const turnDelayMs = isCuttingResult ? 5200 : justFinishedTrick ? 3800 : 3400;

    const timer = setTimeout(() => {
      const currentRoom = donkeyRooms.get(roomId);
      if (!currentRoom || currentRoom.gameState !== 'PLAYING') return;
      const bot = currentRoom.players[currentRoom.currentTurnIndex];
      if (!bot || !bot.isBot || bot.isSafe) return;

      const chosenCard = chooseDonkeyBotCard(currentRoom, bot);
      if (!chosenCard) return;

      const res = applyDonkeyPlayCard(currentRoom, bot.id, chosenCard.id);
      donkeyRooms.set(roomId, res.nextState);
      scheduleDonkeyBotTurnIfNeeded(roomId);
      broadcastDonkeyRoomState(res.nextState);
    }, turnDelayMs);

    donkeyBotTimers.set(roomId, timer);
  }

  function handleDonkeyLeave(socketId: string, roomId: string, playerId: string) {
    const room = donkeyRooms.get(roomId);
    if (!room) return;

    socketDonkeyMap.delete(socketId);

    if (room.gameState === 'PLAYING') {
      const p = room.players.find(pl => pl.id === playerId);
      const anyOtherHuman = room.players.some(
        pl => pl.id !== playerId && !pl.isBot && pl.connected
      );
      if (p && anyOtherHuman) {
        p.isBot = true;
        p.botDifficulty = 'medium';
        p.connected = false;
        if (!p.name.includes('(Bot)')) {
          p.name = `${p.name.slice(0, 12)} (Bot)`;
        }
        room.lastEventBanner = `${p.name} left and was replaced by a Medium AI Bot.`;
        if (room.hostId === playerId) {
          const nextHuman = room.players.find(pl => !pl.isBot && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        broadcastDonkeyRoomState(room);
        scheduleDonkeyBotTurnIfNeeded(roomId);
        return;
      }
    }

    room.players = room.players.filter(p => p.id !== playerId);
    const humanRemaining = room.players.some(p => !p.isBot && p.connected);

    if (!humanRemaining || room.players.length === 0) {
      const t = donkeyBotTimers.get(roomId);
      if (t) clearTimeout(t);
      donkeyBotTimers.delete(roomId);
      const tt = donkeyTurnTimers.get(roomId);
      if (tt) clearTimeout(tt);
      donkeyTurnTimers.delete(roomId);
      donkeyRooms.delete(roomId);
    } else {
      if (room.hostId === playerId) {
        const nextHost = room.players.find(p => !p.isBot) || room.players[0];
        room.hostId = nextHost.id;
      }
      broadcastDonkeyRoomState(room);
    }

    io.emit('donkey:rooms_list', getPublicDonkeyRoomSummaries());
  }

  function scheduleStayAliveBotTurnIfNeeded(roomId: string) {
    const existingTimer = stayAliveBotTimers.get(roomId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      stayAliveBotTimers.delete(roomId);
    }
    const existingTurn = stayAliveTurnTimers.get(roomId);
    if (existingTurn) {
      clearTimeout(existingTurn);
      stayAliveTurnTimers.delete(roomId);
    }

    const room = stayAliveRooms.get(roomId);
    if (!room || room.status !== 'PLAYING') {
      if (room) room.turnDeadline = null;
      return;
    }

    const activePlayer = room.players[room.activePlayerIndex];
    if (!activePlayer || activePlayer.eliminated) {
      room.turnDeadline = null;
      return;
    }

    if (!activePlayer.isBot) {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.activePlayerIndex;
        const expectedPlayerId = activePlayer.id;
        room.turnDeadline = Date.now() + limitSec * 1000;
        const turnTimer = setTimeout(() => {
          stayAliveTurnTimers.delete(roomId);
          const curr = stayAliveRooms.get(roomId);
          if (!curr || curr.status !== 'PLAYING') return;
          const p = curr.players[curr.activePlayerIndex];
          if (!p || p.isBot || p.eliminated || curr.activePlayerIndex !== expectedTurn || p.id !== expectedPlayerId) return;

          const decision = chooseBotAction(p, curr.runningTotal, {
            difficulty: curr.botDifficulty || 'medium',
            players: curr.players,
            activePlayerIndex: curr.activePlayerIndex,
            direction: curr.direction,
            variant: curr.variant,
            discardPile: curr.discardPile,
            teamLives: curr.teamLives,
          });
          const updated =
            decision.action === 'play'
              ? applyPlayCard(curr, p.id, decision.card.id)
              : applyPlayerBust(curr, p.id);
          updated.chat = curr.chat || [];
          updated.turnTimeLimit = curr.turnTimeLimit ?? 0;
          updated.actionLog = [
            `⏱ ${p.name} ran out of time — Auto-${decision.action === 'play' ? `played ${decision.card.label}` : 'busted'}!`,
            ...updated.actionLog,
          ];
          stayAliveRooms.set(roomId, updated);
          scheduleStayAliveBotTurnIfNeeded(roomId);
          io.to(`fa_${roomId}`).emit('fa:state', getClientStayAliveState(updated));
        }, limitSec * 1000);
        stayAliveTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }

    room.turnDeadline = null;

    const timer = setTimeout(() => {
      const currentRoom = stayAliveRooms.get(roomId);
      if (!currentRoom || currentRoom.status !== 'PLAYING') return;
      const bot = currentRoom.players[currentRoom.activePlayerIndex];
      if (!bot || !bot.isBot || bot.eliminated) return;

      const decision = chooseBotAction(bot, currentRoom.runningTotal, {
        difficulty: bot.botDifficulty || currentRoom.botDifficulty || 'medium',
        players: currentRoom.players,
        activePlayerIndex: currentRoom.activePlayerIndex,
        direction: currentRoom.direction,
        variant: currentRoom.variant,
        discardPile: currentRoom.discardPile,
        teamLives: currentRoom.teamLives,
      });
      let updated: StayAliveFullState;
      if (decision.action === 'play') {
        updated = applyPlayCard(currentRoom, bot.id, decision.card.id);
      } else {
        updated = applyPlayerBust(currentRoom, bot.id);
      }
      updated.chat = currentRoom.chat || [];
      updated.turnTimeLimit = currentRoom.turnTimeLimit ?? 0;

      stayAliveRooms.set(roomId, updated);
      scheduleStayAliveBotTurnIfNeeded(roomId);
      io.to(`fa_${roomId}`).emit('fa:state', getClientStayAliveState(updated));
    }, 4200);

    stayAliveBotTimers.set(roomId, timer);
  }

  function handleStayAliveLeave(socketId: string, roomId: string, playerId: string) {
    const room = stayAliveRooms.get(roomId);
    if (!room) return;

    socketStayAliveMap.delete(socketId);

    if (room.status === 'PLAYING') {
      const p = room.players.find(pl => pl.id === playerId);
      const anyOtherHuman = room.players.some(
        pl => pl.id !== playerId && !pl.isBot && pl.connected
      );
      if (p && anyOtherHuman) {
        p.isBot = true;
        p.botDifficulty = room.botDifficulty || 'medium';
        p.connected = false;
        if (!p.name.includes('(Bot)')) {
          p.name = `${p.name.slice(0, 12)} (Bot)`;
        }
        room.actionLog = [
          `🤖 ${p.name} took over and will play the rest of the match!`,
          ...room.actionLog,
        ];
        if (room.hostId === playerId) {
          const nextHuman = room.players.find(pl => !pl.isBot && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        io.to(`fa_${roomId}`).emit('fa:state', getClientStayAliveState(room));
        scheduleStayAliveBotTurnIfNeeded(roomId);
        return;
      }
    }

    room.players = room.players.filter(p => p.id !== playerId);
    const humanRemaining = room.players.some(p => !p.isBot && p.connected);

    if (!humanRemaining || room.players.length === 0) {
      const t = stayAliveBotTimers.get(roomId);
      if (t) clearTimeout(t);
      stayAliveBotTimers.delete(roomId);
      const tt = stayAliveTurnTimers.get(roomId);
      if (tt) clearTimeout(tt);
      stayAliveTurnTimers.delete(roomId);
      stayAliveRooms.delete(roomId);
      broadcastWifiRooms(io);
      return;
    }

    if (room.hostId === playerId) {
      const nextHost = room.players.find(p => !p.isBot) || room.players[0];
      room.hostId = nextHost.id;
    }
    if (room.activePlayerIndex >= room.players.length) {
      room.activePlayerIndex = 0;
    }
    io.to(`fa_${roomId}`).emit('fa:state', getClientStayAliveState(room));
    broadcastWifiRooms(io);
  }

  function startMatchInRoom(room: ServerRoom) {
    const newDeck = createDeck();
    const isTeamMode = Boolean(room.isTeamMode);
    const targetPlayerCount = isTeamMode ? 4 : Math.max(2, room.maxPlayers || 4);
    const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber'];
    const botNames = ['Captain Zap', 'Blaze Viper', 'Lady Nova', 'King of Spades'];

    // Fill any open seats up to targetPlayerCount with AI Bots
    while (room.players.length < targetPlayerCount) {
      const idx = room.players.length;
      const usedNames = new Set(room.players.map(p => p.name));
      const botName = botNames.find(n => !usedNames.has(n)) || `AI Hero ${idx + 1}`;
      room.players.push({
        id: `seq_bot_${idx + 1}_${Date.now()}`,
        name: botName,
        type: 'ai',
        color: isTeamMode ? (idx % 2 === 0 ? 'blue' : 'red') : ffaColors[idx % 4],
        teamId: isTeamMode ? (idx % 2 === 0 ? 'TEAM_1' : 'TEAM_2') : undefined,
        teamName: isTeamMode ? (idx % 2 === 0 ? 'Blue Team' : 'Red Team') : undefined,
        hand: [],
        rowsCompleted: 0,
        avatar: 'royal',
        title: isTeamMode ? HERO_TITLES[idx % HERO_TITLES.length] : `AI Opponent ${idx}`,
        connected: true,
      });
    }

    const handSize = targetPlayerCount === 2 ? 7 : 6;
    room.targetRows = isTeamMode || targetPlayerCount === 2 ? 2 : 1;
    room.board = initializeBoard();
    room.discardPile = [];
    room.latestMove = null;
    room.latestMoveRecord = null;
    room.winner = null;
    room.activePlayerIndex = 0;
    room.status = 'PLAYING';

    room.players.forEach((p, idx) => {
      p.color = isTeamMode ? (idx % 2 === 0 ? 'blue' : 'red') : ffaColors[idx % 4];
      p.teamId = isTeamMode ? (idx % 2 === 0 ? 'TEAM_1' : 'TEAM_2') : undefined;
      p.teamName = isTeamMode ? (idx % 2 === 0 ? 'Blue Team' : 'Red Team') : undefined;
      p.hand = newDeck.splice(0, handSize);
      p.rowsCompleted = 0;
    });

    room.deck = newDeck;
    room.deckCount = newDeck.length;
    room.lastVfx = null;
  }

  function scheduleFiveInARowBotTurnIfNeeded(roomId: string) {
    const existing = fiveInARowBotTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      fiveInARowBotTimers.delete(roomId);
    }
    const existingTurn = fiveInARowTurnTimers.get(roomId);
    if (existingTurn) {
      clearTimeout(existingTurn);
      fiveInARowTurnTimers.delete(roomId);
    }

    const room = rooms.get(roomId);
    if (!room || room.status !== 'PLAYING') {
      if (room) room.turnDeadline = null;
      return;
    }

    const activePlayer = room.players[room.activePlayerIndex];
    if (!activePlayer) {
      room.turnDeadline = null;
      return;
    }

    if (activePlayer.type !== 'ai') {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.activePlayerIndex;
        const expectedPlayerId = activePlayer.id;
        room.turnDeadline = Date.now() + limitSec * 1000;
        const turnTimer = setTimeout(() => {
          fiveInARowTurnTimers.delete(roomId);
          const curr = rooms.get(roomId);
          if (!curr || curr.status !== 'PLAYING') return;
          const p = curr.players[curr.activePlayerIndex];
          if (!p || p.type === 'ai' || curr.activePlayerIndex !== expectedTurn || p.id !== expectedPlayerId) return;

          const decision = computeAIMove(p, curr.board, curr.players, 'hero');
          if (decision.type === 'discard_dead') {
            const deadCard = decision.card;
            curr.discardPile.push(deadCard);
            if (curr.deck.length === 0 && curr.discardPile.length > 0) {
              curr.deck = [...curr.discardPile];
              curr.discardPile = [];
            }
            const replacement = curr.deck.shift() || null;
            p.hand = p.hand.filter(c => c.id !== deadCard.id);
            if (replacement) p.hand.push(replacement);
            curr.activePlayerIndex = (curr.activePlayerIndex + 1) % curr.players.length;
            curr.latestMoveRecord = {
              player: { ...p, hand: [] },
              card: deadCard,
              targetRow: -1,
              targetCol: -1,
              action: 'discard_dead',
              description: `⏱ ${p.name} timed out — Swapped dead card ${deadCard.label}`,
              timestamp: Date.now(),
            };
            curr.lastVfx = {
              id: `vfx-${Date.now()}`,
              text: `⏱ ${p.name.toUpperCase()} TIMED OUT!`,
              subtitle: `Auto-swapped dead card ${deadCard.label}`,
              type: 'slam',
            };
            scheduleFiveInARowBotTurnIfNeeded(roomId);
            io.to(roomId).emit('room:state', getClientRoomState(curr));
            return;
          }

          if (
            decision.targetRow !== undefined &&
            decision.targetCol !== undefined &&
            decision.action
          ) {
            const cardToPlay = decision.card;
            const targetCell = curr.board[decision.targetRow][decision.targetCol];
            const removedChipColor = decision.action === 'remove' ? targetCell.chip : null;
            const boardCardLabel = targetCell.card?.label || targetCell.code;
            const coordLabel = `Row ${decision.targetRow + 1}, Col ${decision.targetCol + 1}`;
            if (decision.action === 'place') {
              targetCell.chip = p.color;
            } else if (decision.action === 'remove') {
              targetCell.chip = null;
              targetCell.lockedInRow = false;
              targetCell.rowId = null;
            }
            curr.latestMove = {
              row: decision.targetRow,
              col: decision.targetCol,
              playerColor: p.color,
              action: decision.action,
              removedChipColor,
              boardCardLabel,
              coordLabel,
            };
            curr.latestMoveRecord = {
              player: { ...p, hand: [] },
              card: cardToPlay,
              targetRow: decision.targetRow,
              targetCol: decision.targetCol,
              action: decision.action,
              removedChipColor,
              boardCardLabel,
              coordLabel,
              description: `⏱ ${p.name} ran out of time — Auto-played ${cardToPlay.label} (${coordLabel})`,
              timestamp: Date.now(),
            };
            curr.discardPile.push(cardToPlay);
            if (curr.deck.length === 0 && curr.discardPile.length > 0) {
              curr.deck = [...curr.discardPile];
              curr.discardPile = [];
            }
            const drawnCard = curr.deck.shift() || null;
            p.hand = p.hand.filter(c => c.id !== cardToPlay.id);
            if (drawnCard) p.hand.push(drawnCard);
            const { completedRows, updatedBoard } = detectFiveInARows(curr.board);
            curr.board = updatedBoard;
            curr.players.forEach(pl => {
              pl.rowsCompleted = completedRows.filter(s => s.color === pl.color).length;
            });
            if (p.rowsCompleted >= curr.targetRows) {
              curr.status = 'GAME_OVER';
              curr.winner = p;
              curr.lastVfx = {
                id: `vfx-${Date.now()}`,
                text: `${p.name.toUpperCase()} WINS!`,
                type: 'victory',
              };
            } else {
              curr.activePlayerIndex = (curr.activePlayerIndex + 1) % curr.players.length;
              curr.lastVfx = {
                id: `vfx-${Date.now()}`,
                text: `⏱ ${p.name.toUpperCase()} TIMED OUT!`,
                subtitle: `Auto-played ${cardToPlay.label}`,
                type: 'slam',
              };
            }
            scheduleFiveInARowBotTurnIfNeeded(roomId);
            io.to(roomId).emit('room:state', getClientRoomState(curr));
          } else {
            curr.activePlayerIndex = (curr.activePlayerIndex + 1) % curr.players.length;
            scheduleFiveInARowBotTurnIfNeeded(roomId);
            io.to(roomId).emit('room:state', getClientRoomState(curr));
          }
        }, limitSec * 1000);
        fiveInARowTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }

    room.turnDeadline = null;

    const timer = setTimeout(() => {
      const currentRoom = rooms.get(roomId);
      if (!currentRoom || currentRoom.status !== 'PLAYING') return;
      const bot = currentRoom.players[currentRoom.activePlayerIndex];
      if (!bot || bot.type !== 'ai') return;

      const decision = computeAIMove(bot, currentRoom.board, currentRoom.players, 'hero');
      if (decision.type === 'discard_dead') {
        const deadCard = decision.card;
        currentRoom.discardPile.push(deadCard);
        if (currentRoom.deck.length === 0 && currentRoom.discardPile.length > 0) {
          currentRoom.deck = [...currentRoom.discardPile];
          currentRoom.discardPile = [];
        }
        const replacement = currentRoom.deck.shift() || null;
        bot.hand = bot.hand.filter(c => c.id !== deadCard.id);
        if (replacement) bot.hand.push(replacement);

        currentRoom.latestMoveRecord = {
          player: { ...bot, hand: [] },
          card: deadCard,
          targetRow: -1,
          targetCol: -1,
          action: 'place',
          description: `${bot.name} swapped dead card ${deadCard.label}`,
          timestamp: Date.now(),
        };
        currentRoom.lastVfx = {
          id: `vfx-${Date.now()}`,
          text: `${bot.name.toUpperCase()}: DEAD CARD SWAPPED!`,
          type: 'slam',
        };
        io.to(roomId).emit('room:state', getClientRoomState(currentRoom));
        scheduleFiveInARowBotTurnIfNeeded(roomId);
        return;
      }

      if (
        decision.targetRow !== undefined &&
        decision.targetCol !== undefined &&
        decision.action
      ) {
        const cardToPlay = decision.card;
        const targetCell = currentRoom.board[decision.targetRow][decision.targetCol];
        let vfxPayload: OnlineRoomState['lastVfx'] = null;

        const removedChipColor =
          decision.action === 'remove' ? targetCell.chip : null;
        const boardCardLabel = targetCell.card?.label || targetCell.code;
        const coordLabel = `Row ${decision.targetRow + 1}, Col ${decision.targetCol + 1}`;

        if (decision.action === 'place') {
          targetCell.chip = bot.color;
          if (cardToPlay.jackType === 'TWO_EYED') {
            vfxPayload = {
              id: `vfx-${Date.now()}`,
              text: `${bot.name.toUpperCase()}: TWO-EYED JACK PLACED!`,
              subtitle: `Placed on [${boardCardLabel}] at ${coordLabel}!`,
              type: 'wild',
            };
          }
        } else if (decision.action === 'remove') {
          targetCell.chip = null;
          targetCell.lockedInRow = false;
          targetCell.rowId = null;
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `👁️ CHIP REMOVED: [${boardCardLabel}]!`,
            subtitle: `${bot.name} removed ${(removedChipColor || 'opponent').toUpperCase()} chip from [${boardCardLabel}] at ${coordLabel} with One-Eyed Jack (${cardToPlay.label})!`,
            type: 'clash',
          };
        }

        currentRoom.latestMove = {
          row: decision.targetRow,
          col: decision.targetCol,
          playerColor: bot.color,
          action: decision.action,
          removedChipColor,
          boardCardLabel,
          coordLabel,
        };

        currentRoom.latestMoveRecord = {
          player: { ...bot, hand: [] },
          card: cardToPlay,
          targetRow: decision.targetRow,
          targetCol: decision.targetCol,
          action: decision.action,
          removedChipColor,
          boardCardLabel,
          coordLabel,
          description:
            decision.action === 'remove'
              ? `👁️ ${bot.name} REMOVED ${(removedChipColor || 'opponent').toUpperCase()} chip from [${boardCardLabel}] (${coordLabel}) with One-Eyed Jack (${cardToPlay.label})!`
              : cardToPlay.jackType === 'TWO_EYED'
                ? `${bot.name} placed Wild Two-Eyed Jack (${cardToPlay.label}) on [${boardCardLabel}] (${coordLabel})`
                : `${bot.name} played ${cardToPlay.label} (${coordLabel})`,
          timestamp: Date.now(),
        };

        currentRoom.discardPile.push(cardToPlay);
        if (currentRoom.deck.length === 0 && currentRoom.discardPile.length > 0) {
          currentRoom.deck = [...currentRoom.discardPile];
          currentRoom.discardPile = [];
        }
        const drawnCard = currentRoom.deck.shift() || null;
        bot.hand = bot.hand.filter(c => c.id !== cardToPlay.id);
        if (drawnCard) bot.hand.push(drawnCard);

        const { completedRows, updatedBoard } = detectFiveInARows(currentRoom.board);
        currentRoom.board = updatedBoard;

        const prevSeqCount = bot.rowsCompleted;
        currentRoom.players.forEach(p => {
          p.rowsCompleted = completedRows.filter(s => s.color === p.color).length;
        });

        if (bot.rowsCompleted > prevSeqCount) {
          const teamLabel = bot.color === 'blue' ? 'BLUE TEAM' : 'RED TEAM';
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `${teamLabel} (${bot.name.toUpperCase()}): 5-IN-A-ROW ${bot.rowsCompleted}/${currentRoom.targetRows} COMPLETED!`,
            type: 'row5',
          };
        }

        if (bot.rowsCompleted >= currentRoom.targetRows) {
          currentRoom.status = 'GAME_OVER';
          currentRoom.winner = bot;
          const teamTitle =
            bot.color === 'blue' ? 'BLUE TEAM (TEAM 1)' : 'RED TEAM (TEAM 2)';
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `${teamTitle} WINS!`,
            type: 'victory',
          };
        } else {
          currentRoom.activePlayerIndex =
            (currentRoom.activePlayerIndex + 1) % currentRoom.players.length;
        }

        currentRoom.lastVfx = vfxPayload;
        scheduleFiveInARowBotTurnIfNeeded(roomId);
        io.to(roomId).emit('room:state', getClientRoomState(currentRoom));
      }
    }, 2600);

    fiveInARowBotTimers.set(roomId, timer);
  }

  function handlePlayerLeave(socketId: string, roomId: string, playerId: string) {
    const room = rooms.get(roomId);
    if (!room) return;

    socketRoomMap.delete(socketId);

    if (room.status === 'PLAYING') {
      const p = room.players.find(pl => pl.id === playerId);
      const anyOtherHuman = room.players.some(
        pl => pl.id !== playerId && pl.type === 'human' && pl.connected
      );
      if (p && anyOtherHuman) {
        p.type = 'ai';
        p.connected = false;
        if (!p.name.includes('(Bot)')) {
          p.name = `${p.name.slice(0, 12)} (Bot)`;
        }
        room.chat.push({
          id: `sys-${Date.now()}`,
          senderId: 'system',
          senderName: 'Clash Arena',
          senderColor: p.color,
          text: `🤖 ${p.name} took over and will play the rest of the match!`,
          timestamp: Date.now(),
        });
        if (room.hostId === playerId) {
          const nextHuman = room.players.find(pl => pl.type === 'human' && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        io.to(roomId).emit('room:state', getClientRoomState(room));
        scheduleFiveInARowBotTurnIfNeeded(roomId);
        return;
      }
    }

    room.players = room.players.filter(p => p.id !== playerId);
    const hasHuman = room.players.some(p => p.type === 'human' && p.connected);

    if (!hasHuman || room.players.length === 0) {
      const t = fiveInARowBotTimers.get(roomId);
      if (t) clearTimeout(t);
      fiveInARowBotTimers.delete(roomId);
      const tt = fiveInARowTurnTimers.get(roomId);
      if (tt) clearTimeout(tt);
      fiveInARowTurnTimers.delete(roomId);
      rooms.delete(roomId);
    } else {
      if (room.hostId === playerId) {
        const nextHost = room.players.find(p => p.type === 'human') || room.players[0];
        room.hostId = nextHost.id;
      }
      if (room.activePlayerIndex >= room.players.length) {
        room.activePlayerIndex = 0;
      }
      io.to(roomId).emit('room:state', getClientRoomState(room));
    }

    io.emit('lobby:rooms_list', getPublicRoomSummaries());
    broadcastWifiRooms(io);
  }



  // Prevent browser/proxy caching of HTML shell and source modules so updates appear immediately
  app.use((req, res, next) => {
    if (
      req.path === '/' ||
      req.path === '/index.html' ||
      req.path.startsWith('/src/')
    ) {
      delete req.headers['if-none-match'];
      delete req.headers['if-modified-since'];
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      const origSetHeader = res.setHeader.bind(res);
      res.setHeader = function (name: string, value: number | string | readonly string[]) {
        const lower = name.toLowerCase();
        if (lower === 'cache-control') {
          return origSetHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
        }
        if (lower === 'etag') {
          return res;
        }
        return origSetHeader(name, value);
      };
    }
    next();
  });

  // Also serve built dist/assets if an older cached HTML shell requests a hashed bundle
  app.use('/assets', express.static(path.join(projectRoot, 'dist', 'assets')));

  // Mount Vite middleware in dev or static files in prod
  const isProd =
    process.env.NODE_ENV !== 'development' &&
    fs.existsSync(path.join(projectRoot, 'dist', 'index.html'));
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(projectRoot, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`4-in-1 Card Game Arcade server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
