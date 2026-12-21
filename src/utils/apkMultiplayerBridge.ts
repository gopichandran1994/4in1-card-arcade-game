import { io, Socket } from 'socket.io-client';
import { isWebGamePortalHost } from './portalEnvironment';
import {
  BoardCell,
  Card,
  ChatMessage,
  ChipColor,
  OnlineRoomState,
  OnlineRoomSummary,
  Player,
} from '../types/game';
import {
  createDeck,
  detectFiveInARows,
  getPlayableSpaces,
  initializeBoard,
  isDeadCard,
} from './fiveInARowBoard';
import { computeAIMove } from './ai';
import {
  StayAliveBotDifficulty,
  StayAlivePlayer,
  StayAliveRoomState,
  StayAliveVariant,
} from '../types/stayAlive';
import {
  BOT_HERO_NAMES,
  PLAYER_COLORS,
  chooseBotAction,
} from './stayAliveEngine';
import {
  StayAliveFullState,
  applyPlayCard,
  applyPlayerBust,
  startStayAliveMatch,
} from './stayAliveStateMachine';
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
} from './colorClashLogic';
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
} from './donkeyLogic';

// ============================================================================
// 1. SAME-WI-FI NETWORK ID DETECTOR (WORKS IN ANDROID APK & BROWSERS)
// ============================================================================

let cachedNetworkId = 'WIFI';
let networkIdPromise: Promise<string> | null = null;

function hashIpToNetworkId(rawIp: string): string {
  const cleaned = (rawIp || 'local').split(',')[0].trim().replace(/^::ffff:/, '');
  let key = cleaned;
  if (/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(cleaned)) {
    const parts = cleaned.split('.');
    if (parts.length === 4) {
      key = `${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
  }
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

export function detectWifiNetworkId(): Promise<string> {
  if (networkIdPromise && cachedNetworkId !== 'WIFI') return networkIdPromise;
  networkIdPromise = (async () => {
    const endpoints = [
      'https://api.ipify.org?format=json',
      'https://api64.ipify.org?format=json',
    ];
    for (const url of endpoints) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.ip) {
            cachedNetworkId = hashIpToNetworkId(String(data.ip));
            return cachedNetworkId;
          }
        }
      } catch {
        // try next endpoint
      }
    }
    // Reset promise if still fallback so switching from Offline -> Online re-detects Wi-Fi ID
    networkIdPromise = null;
    return cachedNetworkId;
  })();
  return networkIdPromise;
}

export function getCurrentWifiNetworkId(): string {
  return cachedNetworkId;
}

// ============================================================================
// 2. LIGHTWEIGHT MQTT-OVER-WEBSOCKET P2P BUS (ZERO EXTERNAL DEPENDENCIES)
// ============================================================================

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

function getCloudflareWsBaseUrl(): string {
  const raw = (import.meta.env.VITE_CLOUDFLARE_WS_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  if (raw.startsWith('https://')) return `wss://${raw.slice('https://'.length)}`;
  if (raw.startsWith('http://')) return `ws://${raw.slice('http://'.length)}`;
  return raw;
}

function topicToCloudflarePath(topic: string): string {
  const roomMatch = topic.match(/^cardarena\/v2\/room\/([^/]+)\/(in|out)$/i);
  if (roomMatch) {
    const code = roomMatch[1].toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    return `/ws/card-arcade/${code || 'LOBBY'}`;
  }
  return '/ws/discovery/LOBBY';
}

function encodeRemainingLength(len: number): number[] {
  const out: number[] = [];
  do {
    let digit = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) digit |= 128;
    out.push(digit);
  } while (len > 0);
  return out;
}

function encodeUtf8Bytes(str: string): number[] {
  const bytes = new TextEncoder().encode(str);
  return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...Array.from(bytes)];
}

class P2PRealtimeBus {
  private ws: WebSocket | null = null;
  private brokerIndex = 0;
  private connected = false;
  private subscriptions = new Set<string>();
  private messageHandlers = new Set<(topic: string, data: any) => void>();
  private outboundQueue: Array<{ topic: string; payload: string }> = [];
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private connectWatchdog: number | null = null;
  private bc: BroadcastChannel | null = null;
  private rxBuffer: Uint8Array = new Uint8Array(0);
  private cfSockets = new Map<string, WebSocket>();
  private cfQueues = new Map<string, string[]>();
  private cfPingTimers = new Map<string, number>();
  private cfReconnectTimers = new Map<string, number>();
  public readonly clientId = `ca_${Math.random().toString(36).slice(2, 10)}`;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        if ('BroadcastChannel' in window) {
          this.bc = new BroadcastChannel('cardarena_local_bus_v2');
          this.bc.onmessage = ev => {
            if (ev.data?.topic && ev.data?.data) {
              this.dispatch(ev.data.topic, ev.data.data);
            }
          };
        }
      } catch {
        // ignore
      }
      window.addEventListener('online', () => {
        detectWifiNetworkId().catch(() => {});
        if (this.reconnectTimer) {
          window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.connect();
      });
      this.connect();
    }
  }

  private ensureCfSocket(path: string): WebSocket | null {
    const base = getCloudflareWsBaseUrl();
    if (!base || typeof window === 'undefined') return null;
    const existing = this.cfSockets.get(path);
    if (
      existing &&
      (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)
    ) {
      return existing;
    }

    try {
      const ws = new WebSocket(`${base}${path}`);
      this.cfSockets.set(path, ws);

      ws.onopen = () => {
        const queued = this.cfQueues.get(path);
        if (queued && queued.length > 0) {
          while (queued.length > 0) {
            const msg = queued.shift();
            if (msg && ws.readyState === WebSocket.OPEN) {
              ws.send(msg);
            }
          }
        }
        const prevPing = this.cfPingTimers.get(path);
        if (prevPing) window.clearInterval(prevPing);
        const pingId = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
        this.cfPingTimers.set(path, pingId);
      };

      ws.onmessage = ev => {
        if (typeof ev.data !== 'string') return;
        try {
          const parsed = JSON.parse(ev.data);
          if (!parsed || typeof parsed !== 'object') return;
          if (parsed.type === 'pong' || parsed.type === 'error') return;
          if (parsed._senderCid === this.clientId) return;
          if (typeof parsed.topic === 'string' && parsed.data !== undefined) {
            this.dispatch(parsed.topic, parsed.data);
          }
        } catch {
          // ignore malformed relay payload
        }
      };

      ws.onerror = () => {
        // handled in onclose
      };

      ws.onclose = () => {
        if (this.cfSockets.get(path) === ws) {
          this.cfSockets.delete(path);
        }
        const pingId = this.cfPingTimers.get(path);
        if (pingId) {
          window.clearInterval(pingId);
          this.cfPingTimers.delete(path);
        }
        const prevReconnect = this.cfReconnectTimers.get(path);
        if (prevReconnect) window.clearTimeout(prevReconnect);
        // Only auto-reconnect while at least one subscription maps to this channel
        const stillSubscribed = Array.from(this.subscriptions).some(
          t => topicToCloudflarePath(t) === path
        );
        if (stillSubscribed || path === '/ws/discovery/LOBBY') {
          const timer = window.setTimeout(() => {
            this.cfReconnectTimers.delete(path);
            this.ensureCfSocket(path);
          }, 2200);
          this.cfReconnectTimers.set(path, timer);
        }
      };

      return ws;
    } catch {
      return null;
    }
  }

  private connect() {
    if (typeof window === 'undefined') return;
    if (getCloudflareWsBaseUrl()) {
      this.ensureCfSocket('/ws/discovery/LOBBY');
      for (const topic of this.subscriptions) {
        this.ensureCfSocket(topicToCloudflarePath(topic));
      }
      return;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const brokerUrl = MQTT_BROKERS[this.brokerIndex % MQTT_BROKERS.length];
    try {
      const ws = new WebSocket(brokerUrl, 'mqtt');
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      // Fast failover watchdog: if a broker stalls while opening, switch to the next WSS broker
      if (this.connectWatchdog) window.clearTimeout(this.connectWatchdog);
      this.connectWatchdog = window.setTimeout(() => {
        if (!this.connected && this.ws === ws) {
          try {
            ws.close();
          } catch {
            // ignore
          }
        }
      }, 4500);

      ws.onopen = () => {
        if (this.connectWatchdog) {
          window.clearTimeout(this.connectWatchdog);
          this.connectWatchdog = null;
        }
        this.rxBuffer = new Uint8Array(0);
        const cidBytes = encodeUtf8Bytes(this.clientId);
        // MQTT 3.1.1 CONNECT packet
        const varHeaderAndPayload = [
          0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, // "MQTT"
          0x04, // Protocol level 4 (v3.1.1)
          0x02, // Clean session
          0x00, 0x3c, // Keepalive 60s
          ...cidBytes,
        ];
        ws.send(
          new Uint8Array([
            0x10,
            ...encodeRemainingLength(varHeaderAndPayload.length),
            ...varHeaderAndPayload,
          ])
        );
      };

      ws.onmessage = ev => {
        const incoming = new Uint8Array(ev.data as ArrayBuffer);
        // Append incoming chunk to rxBuffer so multi-frame large packets (e.g. 10x10 board state) reassemble cleanly
        const buf = new Uint8Array(this.rxBuffer.length + incoming.length);
        buf.set(this.rxBuffer, 0);
        buf.set(incoming, this.rxBuffer.length);

        let offset = 0;
        while (offset < buf.length) {
          const packetStart = offset;
          if (offset + 2 > buf.length) break;
          const header = buf[offset++];
          const packetType = header >> 4;
          let multiplier = 1;
          let remLen = 0;
          let encodedByte = 0;
          let headerComplete = true;
          do {
            if (offset >= buf.length) {
              headerComplete = false;
              break;
            }
            encodedByte = buf[offset++];
            remLen += (encodedByte & 127) * multiplier;
            multiplier *= 128;
          } while ((encodedByte & 128) !== 0);

          if (!headerComplete) {
            offset = packetStart;
            break;
          }

          const packetEnd = offset + remLen;
          if (packetEnd > buf.length) {
            // Incomplete MQTT packet — keep trailing bytes until the next WebSocket frame arrives
            offset = packetStart;
            break;
          }

          if (packetType === 2) {
            // CONNACK
            this.connected = true;
            this.subscriptions.forEach(t => this.sendSubscribePacket(t));
            while (this.outboundQueue.length > 0) {
              const item = this.outboundQueue.shift();
              if (item) this.sendPublishPacket(item.topic, item.payload);
            }
            if (this.pingTimer) window.clearInterval(this.pingTimer);
            this.pingTimer = window.setInterval(() => {
              if (this.ws?.readyState === WebSocket.OPEN) {
                this.ws.send(new Uint8Array([0xc0, 0x00]));
              }
            }, 25000);
          } else if (packetType === 3) {
            // PUBLISH
            const topicLen = (buf[offset] << 8) | buf[offset + 1];
            const topicBytes = buf.slice(offset + 2, offset + 2 + topicLen);
            const topic = new TextDecoder().decode(topicBytes);
            let payloadStart = offset + 2 + topicLen;
            const qos = (header >> 1) & 0x03;
            if (qos > 0) payloadStart += 2;
            const payloadBytes = buf.slice(payloadStart, packetEnd);
            const payloadStr = new TextDecoder().decode(payloadBytes);
            try {
              const parsed = JSON.parse(payloadStr);
              // Skip our own echoed MQTT messages since publish() already dispatched them locally
              if (parsed && parsed._senderCid === this.clientId) {
                offset = packetEnd;
                continue;
              }
              this.dispatch(topic, parsed);
            } catch {
              // ignore malformed JSON
            }
          }
          offset = packetEnd;
        }
        this.rxBuffer = offset < buf.length ? buf.slice(offset) : new Uint8Array(0);
      };

      ws.onerror = () => {
        // handled in onclose
      };

      ws.onclose = () => {
        this.connected = false;
        this.rxBuffer = new Uint8Array(0);
        if (this.connectWatchdog) {
          window.clearTimeout(this.connectWatchdog);
          this.connectWatchdog = null;
        }
        if (this.pingTimer) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.brokerIndex = (this.brokerIndex + 1) % MQTT_BROKERS.length;
        if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.connect(), 1800);
      };
    } catch {
      this.brokerIndex = (this.brokerIndex + 1) % MQTT_BROKERS.length;
      this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
    }
  }

  private sendSubscribePacket(topic: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.connected) return;
    const pid = Math.floor(Math.random() * 60000) + 1;
    const body = [(pid >> 8) & 0xff, pid & 0xff, ...encodeUtf8Bytes(topic), 0x00];
    this.ws.send(new Uint8Array([0x82, ...encodeRemainingLength(body.length), ...body]));
  }

  private sendPublishPacket(topic: string, payloadStr: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.connected) return;
    const topicBytes = new Uint8Array(encodeUtf8Bytes(topic));
    const msgBytes = new TextEncoder().encode(payloadStr);
    const bodyLen = topicBytes.length + msgBytes.length;
    const remLenBytes = encodeRemainingLength(bodyLen);
    const packet = new Uint8Array(1 + remLenBytes.length + bodyLen);
    packet[0] = 0x30;
    packet.set(remLenBytes, 1);
    packet.set(topicBytes, 1 + remLenBytes.length);
    packet.set(msgBytes, 1 + remLenBytes.length + topicBytes.length);
    this.ws.send(packet);
  }

  public subscribe(topic: string) {
    if (!this.subscriptions.has(topic)) {
      this.subscriptions.add(topic);
      if (getCloudflareWsBaseUrl()) {
        this.ensureCfSocket(topicToCloudflarePath(topic));
        return;
      }
      this.sendSubscribePacket(topic);
    }
  }

  public publish(topic: string, data: any) {
    const taggedData =
      data && typeof data === 'object' && !Array.isArray(data)
        ? { ...data, _senderCid: this.clientId }
        : data;
    const payloadStr = JSON.stringify(taggedData);
    // Also dispatch locally and via BroadcastChannel for instant local/same-device response
    this.dispatch(topic, data);
    try {
      this.bc?.postMessage({ topic, data });
    } catch {
      // ignore
    }
    if (getCloudflareWsBaseUrl()) {
      const path = topicToCloudflarePath(topic);
      const envelope = JSON.stringify({
        topic,
        data: taggedData,
        _senderCid: this.clientId,
      });
      const ws = this.ensureCfSocket(path);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(envelope);
      } else {
        const q = this.cfQueues.get(path) || [];
        q.push(envelope);
        if (q.length > 40) q.shift();
        this.cfQueues.set(path, q);
      }
      return;
    }
    if (this.connected && this.ws?.readyState === WebSocket.OPEN) {
      this.sendPublishPacket(topic, payloadStr);
    } else {
      this.outboundQueue.push({ topic, payload: payloadStr });
      if (this.outboundQueue.length > 40) this.outboundQueue.shift();
      this.connect();
    }
  }

  public onMessage(cb: (topic: string, data: any) => void) {
    this.messageHandlers.add(cb);
    return () => this.messageHandlers.delete(cb);
  }

  private dispatch(topic: string, data: any) {
    for (const cb of this.messageHandlers) {
      try {
        cb(topic, data);
      } catch {
        // ignore handler error
      }
    }
  }
}

// Singleton P2P Bus across the app
let sharedBus: P2PRealtimeBus | null = null;
function getP2PBus(): P2PRealtimeBus {
  if (!sharedBus) {
    sharedBus = new P2PRealtimeBus();
  }
  return sharedBus;
}

// ============================================================================
// 3. BUILT-IN ANDROID APK / LOCAL WI-FI AUTHORITATIVE ROOM HOST ENGINE
// ============================================================================

const TOPIC_DISCOVERY = 'cardarena/v2/discovery';
const topicRoomIn = (code: string) => `cardarena/v2/room/${code.toUpperCase()}/in`;
const topicRoomOut = (code: string) => `cardarena/v2/room/${code.toUpperCase()}/out`;

interface FiveInARowServerRoom extends OnlineRoomState {
  deck: Card[];
  discardPile: Card[];
  createdAt: number;
}

const HERO_TITLES = [
  'Blue Team · Seat 1',
  'Red Team · Seat 2',
  'Blue Team Partner · Seat 3',
  'Red Team · Seat 4',
];

function randomRoomCode(len: number, prefix = ''): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = prefix;
  for (let i = 0; i < len; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Hosted rooms stored on the Host phone's memory
const hostedColorClashRooms = new Map<string, ColorClashEngineState>();
const hostedColorClashBotTimers = new Map<string, number>();
const hostedColorClashTurnTimers = new Map<string, number>();

const hostedStayAliveRooms = new Map<string, StayAliveFullState>();
const hostedStayAliveBotTimers = new Map<string, number>();
const hostedStayAliveTurnTimers = new Map<string, number>();

const hostedFiveInARowRooms = new Map<string, FiveInARowServerRoom>();
const hostedFiveInARowBotTimers = new Map<string, number>();
const hostedFiveInARowTurnTimers = new Map<string, number>();

const hostedDonkeyRooms = new Map<string, DonkeyEngineState>();
const hostedDonkeyBotTimers = new Map<string, number>();
const hostedDonkeyTurnTimers = new Map<string, number>();

function normalizeP2PTurnLimit(value: unknown, fallback: 0 | 30 | 60 = 30): 0 | 30 | 60 {
  const n = Number(value);
  if (n === 0) return 0;
  if (n === 30) return 30;
  if (n === 60) return 60;
  return fallback;
}

// Discovered rooms from other phones on Wi-Fi / P2P
export interface DiscoveredP2PRoom {
  game: 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';
  roomId: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  botCount?: number;
  botDifficulty?: string;
  isTeamMode?: boolean;
  targetRows?: number;
  modeLabel?: string;
  turnTimeLimit?: number;
  networkId: string;
  updatedAt: number;
}

const discoveredRoomsMap = new Map<string, DiscoveredP2PRoom>();

export function getDiscoveredWifiRoomsForGame(viewerNetworkId: string) {
  const now = Date.now();
  const result: Array<{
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

  for (const [key, rm] of discoveredRoomsMap.entries()) {
    if (now - rm.updatedAt > 25000) {
      discoveredRoomsMap.delete(key);
      continue;
    }
    result.push({
      game: rm.game,
      roomId: rm.roomId,
      roomName: rm.roomName,
      hostName: rm.hostName,
      playerCount: rm.playerCount,
      maxPlayers: rm.maxPlayers,
      botCount: rm.botCount,
      modeLabel: rm.modeLabel,
      turnTimeLimit: rm.turnTimeLimit || 0,
      networkId: rm.networkId,
      sameWifiNetwork: rm.networkId === viewerNetworkId,
      isLocalWifi: true,
    });
  }
  return result;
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

function getClientFiveInARowState(room: FiveInARowServerRoom): OnlineRoomState {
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

function getClientDonkeyStateForPlayer(
  room: DonkeyEngineState,
  viewerPlayerId?: string
): DonkeyClientState {
  const sanitizedPlayers: DonkeyPlayer[] = room.players.map(p => {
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

// ============================================================================
// 4. SMART SOCKET FACTORY (SEAMLESS FALLBACK FOR ANDROID APK & LOCAL WI-FI)
// ============================================================================

export function createSmartSocket(serverUrl?: string): Socket {
  const bus = getP2PBus();
  bus.subscribe(TOPIC_DISCOVERY);

  const isStandaloneApk =
    typeof window !== 'undefined' &&
    ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
      !window.location.port);

  const rawSocket: Socket = serverUrl
    ? io(serverUrl, {
        path: '/socket.io',
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
        timeout: 4000,
      })
    : io({
        path: '/socket.io',
        transports: ['websocket', 'polling'],
        autoConnect: !isStandaloneApk && !isWebGamePortalHost(),
      });

  const localListeners = new Map<string, Set<(...args: any[]) => void>>();
  const joinedRoomTopics = new Set<string>();
  let activeLocalPlayerId: string | null = null;

  const triggerLocal = (event: string, ...args: any[]) => {
    const set = localListeners.get(event);
    if (set) {
      for (const fn of set) {
        try {
          fn(...args);
        } catch {
          // ignore
        }
      }
    }
  };

  const emitWifiRoomsUpdate = () => {
    const netId = getCurrentWifiNetworkId();
    const rooms = getDiscoveredWifiRoomsForGame(netId);
    triggerLocal('wifi:rooms_update', {
      networkId: netId,
      lanIps: [],
      rooms,
    });

    // Also update game-specific public room lists
    const colorClashSummaries: ColorClashRoomSummary[] = rooms
      .filter(r => r.game === 'COLOR_CLASH')
      .map(r => ({
        roomId: r.roomId,
        roomName: r.roomName,
        hostName: r.hostName,
        playerCount: r.playerCount,
        maxPlayers: r.maxPlayers,
        botCount: r.botCount || 0,
        turnTimeLimit: r.turnTimeLimit || 0,
        isPublic: true,
        gameState: 'LOBBY',
      }));
    triggerLocal('cc:rooms_list', colorClashSummaries);

    const seqSummaries: OnlineRoomSummary[] = rooms
      .filter(r => r.game === 'FIVE_IN_A_ROW')
      .map(r => ({
        roomId: r.roomId,
        roomName: r.roomName,
        hostName: r.hostName,
        playerCount: r.playerCount,
        maxPlayers: (r.maxPlayers as 2 | 3 | 4) || 4,
        isTeamMode: r.modeLabel?.includes('2vs2') ?? true,
        isPublic: true,
        status: 'WAITING',
        targetRows: 2,
        turnTimeLimit: r.turnTimeLimit || 0,
      }));
    triggerLocal('lobby:rooms_list', seqSummaries);

    const donkeySummaries: DonkeyRoomSummary[] = rooms
      .filter(r => r.game === 'DONKEY')
      .map(r => ({
        roomId: r.roomId,
        roomName: r.roomName,
        hostName: r.hostName,
        playerCount: r.playerCount,
        maxPlayers: r.maxPlayers,
        botDifficulty: 'medium',
        turnTimeLimit: r.turnTimeLimit || 0,
        isPublic: true,
        gameState: 'LOBBY',
      }));
    triggerLocal('donkey:rooms_list', donkeySummaries);
  };

  // Broadcast all rooms hosted by this device onto TOPIC_DISCOVERY
  const advertiseHostedRooms = () => {
    const netId = getCurrentWifiNetworkId();
    const entries: DiscoveredP2PRoom[] = [];

    for (const room of hostedColorClashRooms.values()) {
      if (room.gameState === 'LOBBY' && room.players.length < 10) {
        const host = room.players.find(p => p.id === room.hostId) || room.players[0];
        entries.push({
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
          updatedAt: Date.now(),
        });
      }
    }

    for (const room of hostedStayAliveRooms.values()) {
      const maxP = room.variant === 'team' ? 4 : 6;
      if (room.status === 'WAITING' && room.players.length < maxP) {
        const host = room.players.find(p => p.id === room.hostId) || room.players[0];
        entries.push({
          game: 'STAY_ALIVE',
          roomId: room.roomId,
          roomName: `${host ? host.name : 'Host'}'s Stay Alive Table`,
          hostName: host ? host.name : 'Host',
          playerCount: room.players.length,
          maxPlayers: maxP,
          modeLabel: room.variant === 'team' ? '2vs2 Team Mode' : 'Standard FFA',
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          updatedAt: Date.now(),
        });
      }
    }

    for (const room of hostedFiveInARowRooms.values()) {
      if (room.status === 'WAITING' && room.players.length < room.maxPlayers) {
        const host = room.players.find(p => p.id === room.hostId) || room.players[0];
        entries.push({
          game: 'FIVE_IN_A_ROW',
          roomId: room.roomId,
          roomName: room.roomName,
          hostName: host ? host.name : 'Host',
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
          isTeamMode: room.isTeamMode,
          modeLabel: room.isTeamMode ? '2vs2 Teams' : `${room.maxPlayers}P Clash`,
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          updatedAt: Date.now(),
        });
      }
    }

    for (const room of hostedDonkeyRooms.values()) {
      if (room.gameState === 'LOBBY' && room.players.length < room.maxPlayers) {
        const host = room.players.find(p => p.id === room.hostId) || room.players[0];
        entries.push({
          game: 'DONKEY',
          roomId: room.roomId,
          roomName: room.roomName,
          hostName: host ? host.name : 'Host',
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
          botDifficulty: room.botDifficulty,
          modeLabel: `${room.maxPlayers}P · ${room.botDifficulty.toUpperCase()} AI`,
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          updatedAt: Date.now(),
        });
      }
    }

    if (entries.length > 0) {
      bus.publish(TOPIC_DISCOVERY, {
        type: 'rooms_announce',
        rooms: entries,
      });
    }
  };

  const subscribeToRoomOut = (roomId: string) => {
    const outTopic = topicRoomOut(roomId);
    if (!joinedRoomTopics.has(outTopic)) {
      joinedRoomTopics.add(outTopic);
      bus.subscribe(outTopic);
    }
  };

  const broadcastRoomOut = (roomId: string, event: string, data: any, targetPlayerId?: string) => {
    bus.publish(topicRoomOut(roomId), {
      event,
      data,
      targetPlayerId: targetPlayerId || null,
      ts: Date.now(),
    });
  };

  // ==========================================================================
  // HOST ENGINE HELPERS FOR Color Clash, STAY ALIVE, 5-IN-A-ROW, AND DONKEY CLASH
  // ==========================================================================

  const scheduleHostedColorClashBotTurn = (roomId: string) => {
    const existing = hostedColorClashBotTimers.get(roomId);
    if (existing) {
      window.clearTimeout(existing);
      hostedColorClashBotTimers.delete(roomId);
    }
    const existingTurn = hostedColorClashTurnTimers.get(roomId);
    if (existingTurn) {
      window.clearTimeout(existingTurn);
      hostedColorClashTurnTimers.delete(roomId);
    }
    const room = hostedColorClashRooms.get(roomId);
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
        const turnTimer = window.setTimeout(() => {
          hostedColorClashTurnTimers.delete(roomId);
          const curr = hostedColorClashRooms.get(roomId);
          if (!curr || curr.gameState !== 'PLAYING') return;
          const currActive = curr.awaitingInitialColorFrom
            ? curr.players.find(p => p.id === curr.awaitingInitialColorFrom)
            : curr.players[curr.currentTurn];
          if (!currActive || currActive.isBot || currActive.id !== expectedPlayerId) return;
          if (!curr.awaitingInitialColorFrom && curr.currentTurn !== expectedTurn) return;
          const updated = applyColorClashTimeoutTurn(curr);
          hostedColorClashRooms.set(roomId, updated);
          scheduleHostedColorClashBotTurn(roomId);
          broadcastRoomOut(roomId, 'cc:state', getClientColorClashState(updated));
        }, limitSec * 1000);
        hostedColorClashTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }

    room.turnDeadline = null;
    if (room.awaitingInitialColorFrom) return;

    const timer = window.setTimeout(() => {
      const curr = hostedColorClashRooms.get(roomId);
      if (!curr || curr.gameState !== 'PLAYING' || curr.awaitingInitialColorFrom) return;
      const bot = curr.players[curr.currentTurn];
      if (!bot || !bot.isBot) return;
      const updated = computeSmartBotTurn(curr);
      hostedColorClashRooms.set(roomId, updated);
      scheduleHostedColorClashBotTurn(roomId);
      broadcastRoomOut(roomId, 'cc:state', getClientColorClashState(updated));
    }, 2800);
    hostedColorClashBotTimers.set(roomId, timer);
  };

  const scheduleHostedStayAliveBotTurn = (roomId: string) => {
    const existing = hostedStayAliveBotTimers.get(roomId);
    if (existing) {
      window.clearTimeout(existing);
      hostedStayAliveBotTimers.delete(roomId);
    }
    const existingTurn = hostedStayAliveTurnTimers.get(roomId);
    if (existingTurn) {
      window.clearTimeout(existingTurn);
      hostedStayAliveTurnTimers.delete(roomId);
    }
    const room = hostedStayAliveRooms.get(roomId);
    if (!room || room.status !== 'PLAYING') {
      if (room) room.turnDeadline = null;
      return;
    }
    const active = room.players[room.activePlayerIndex];
    if (!active || active.eliminated) {
      room.turnDeadline = null;
      return;
    }
    if (!active.isBot) {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.activePlayerIndex;
        const expectedPlayerId = active.id;
        room.turnDeadline = Date.now() + limitSec * 1000;
        const turnTimer = window.setTimeout(() => {
          hostedStayAliveTurnTimers.delete(roomId);
          const curr = hostedStayAliveRooms.get(roomId);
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
          hostedStayAliveRooms.set(roomId, updated);
          scheduleHostedStayAliveBotTurn(roomId);
          broadcastRoomOut(roomId, 'fa:state', getClientStayAliveState(updated));
        }, limitSec * 1000);
        hostedStayAliveTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }

    room.turnDeadline = null;

    const timer = window.setTimeout(() => {
      const curr = hostedStayAliveRooms.get(roomId);
      if (!curr || curr.status !== 'PLAYING') return;
      const bot = curr.players[curr.activePlayerIndex];
      if (!bot || !bot.isBot || bot.eliminated) return;
      const decision = chooseBotAction(bot, curr.runningTotal, {
        difficulty: bot.botDifficulty || curr.botDifficulty || 'medium',
        players: curr.players,
        activePlayerIndex: curr.activePlayerIndex,
        direction: curr.direction,
        variant: curr.variant,
        discardPile: curr.discardPile,
        teamLives: curr.teamLives,
      });
      const updated =
        decision.action === 'play'
          ? applyPlayCard(curr, bot.id, decision.card.id)
          : applyPlayerBust(curr, bot.id);
      updated.chat = curr.chat || [];
      updated.turnTimeLimit = curr.turnTimeLimit ?? 0;
      hostedStayAliveRooms.set(roomId, updated);
      scheduleHostedStayAliveBotTurn(roomId);
      broadcastRoomOut(roomId, 'fa:state', getClientStayAliveState(updated));
    }, 3400);
    hostedStayAliveBotTimers.set(roomId, timer);
  };

  const startHostedFiveInARowMatch = (room: FiveInARowServerRoom) => {
    const newDeck = createDeck();
    const isTeamMode = Boolean(room.isTeamMode);
    const targetPlayerCount = isTeamMode ? 4 : Math.max(2, room.maxPlayers || 4);
    const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber'];
    const botNames = ['Captain Zap', 'Blaze Viper', 'Lady Nova', 'King of Spades'];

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
  };

  const scheduleHostedFiveInARowBotTurn = (roomId: string) => {
    const existing = hostedFiveInARowBotTimers.get(roomId);
    if (existing) {
      window.clearTimeout(existing);
      hostedFiveInARowBotTimers.delete(roomId);
    }
    const existingTurn = hostedFiveInARowTurnTimers.get(roomId);
    if (existingTurn) {
      window.clearTimeout(existingTurn);
      hostedFiveInARowTurnTimers.delete(roomId);
    }
    const room = hostedFiveInARowRooms.get(roomId);
    if (!room || room.status !== 'PLAYING') {
      if (room) room.turnDeadline = null;
      return;
    }
    const active = room.players[room.activePlayerIndex];
    if (!active) {
      room.turnDeadline = null;
      return;
    }
    if (active.type !== 'ai') {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.activePlayerIndex;
        const expectedPlayerId = active.id;
        room.turnDeadline = Date.now() + limitSec * 1000;
        const turnTimer = window.setTimeout(() => {
          hostedFiveInARowTurnTimers.delete(roomId);
          const curr = hostedFiveInARowRooms.get(roomId);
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
            scheduleHostedFiveInARowBotTurn(roomId);
            broadcastRoomOut(roomId, 'room:state', getClientFiveInARowState(curr));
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
            } else {
              curr.activePlayerIndex = (curr.activePlayerIndex + 1) % curr.players.length;
              curr.lastVfx = {
                id: `vfx-${Date.now()}`,
                text: `⏱ ${p.name.toUpperCase()} TIMED OUT!`,
                subtitle: `Auto-played ${cardToPlay.label}`,
                type: 'slam',
              };
            }
            scheduleHostedFiveInARowBotTurn(roomId);
            broadcastRoomOut(roomId, 'room:state', getClientFiveInARowState(curr));
          } else {
            curr.activePlayerIndex = (curr.activePlayerIndex + 1) % curr.players.length;
            scheduleHostedFiveInARowBotTurn(roomId);
            broadcastRoomOut(roomId, 'room:state', getClientFiveInARowState(curr));
          }
        }, limitSec * 1000);
        hostedFiveInARowTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }

    room.turnDeadline = null;

    const timer = window.setTimeout(() => {
      const currentRoom = hostedFiveInARowRooms.get(roomId);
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
        scheduleHostedFiveInARowBotTurn(roomId);
        broadcastRoomOut(roomId, 'room:state', getClientFiveInARowState(currentRoom));
        return;
      }

      if (
        decision.targetRow !== undefined &&
        decision.targetCol !== undefined &&
        decision.action
      ) {
        const cardToPlay = decision.card;
        const targetCell = currentRoom.board[decision.targetRow][decision.targetCol];
        const removedChipColor = decision.action === 'remove' ? targetCell.chip : null;
        const boardCardLabel = targetCell.card?.label || targetCell.code;
        const coordLabel = `Row ${decision.targetRow + 1}, Col ${decision.targetCol + 1}`;

        if (decision.action === 'place') {
          targetCell.chip = bot.color;
        } else if (decision.action === 'remove') {
          targetCell.chip = null;
          targetCell.lockedInRow = false;
          targetCell.rowId = null;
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
        currentRoom.players.forEach(p => {
          p.rowsCompleted = completedRows.filter(s => s.color === p.color).length;
        });

        if (bot.rowsCompleted >= currentRoom.targetRows) {
          currentRoom.status = 'GAME_OVER';
          currentRoom.winner = bot;
        } else {
          currentRoom.activePlayerIndex =
            (currentRoom.activePlayerIndex + 1) % currentRoom.players.length;
        }

        scheduleHostedFiveInARowBotTurn(roomId);
        broadcastRoomOut(roomId, 'room:state', getClientFiveInARowState(currentRoom));
      }
    }, 2400);
    hostedFiveInARowBotTimers.set(roomId, timer);
  };

  const broadcastHostedDonkeyRoom = (room: DonkeyEngineState) => {
    for (const p of room.players) {
      if (!p.isBot) {
        const tailored = getClientDonkeyStateForPlayer(room, p.id);
        broadcastRoomOut(room.roomId, 'donkey:state', tailored, p.id);
      }
    }
  };

  const scheduleHostedDonkeyBotTurn = (roomId: string) => {
    const existing = hostedDonkeyBotTimers.get(roomId);
    if (existing) {
      window.clearTimeout(existing);
      hostedDonkeyBotTimers.delete(roomId);
    }
    const existingTurn = hostedDonkeyTurnTimers.get(roomId);
    if (existingTurn) {
      window.clearTimeout(existingTurn);
      hostedDonkeyTurnTimers.delete(roomId);
    }
    const room = hostedDonkeyRooms.get(roomId);
    if (!room || room.gameState !== 'PLAYING') {
      if (room) room.turnDeadline = null;
      return;
    }
    const active = room.players[room.currentTurnIndex];
    if (!active || active.isSafe) {
      room.turnDeadline = null;
      return;
    }
    if (!active.isBot) {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.currentTurnIndex;
        const expectedPlayerId = active.id;
        room.turnDeadline = Date.now() + limitSec * 1000;
        const turnTimer = window.setTimeout(() => {
          hostedDonkeyTurnTimers.delete(roomId);
          const curr = hostedDonkeyRooms.get(roomId);
          if (!curr || curr.gameState !== 'PLAYING') return;
          const p = curr.players[curr.currentTurnIndex];
          if (!p || p.isBot || p.isSafe || curr.currentTurnIndex !== expectedTurn || p.id !== expectedPlayerId) return;
          const chosen = chooseDonkeyBotCard(curr, p);
          if (!chosen) return;
          const res = applyDonkeyPlayCard(curr, p.id, chosen.id);
          if (!res.error) {
            res.nextState.lastEventBanner = `⏱ ${p.name} ran out of time — Auto-played ${chosen.label}!`;
            hostedDonkeyRooms.set(roomId, res.nextState);
            scheduleHostedDonkeyBotTurn(roomId);
            broadcastHostedDonkeyRoom(res.nextState);
          }
        }, limitSec * 1000);
        hostedDonkeyTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }

    room.turnDeadline = null;

    const holdDelay =
      room.currentTrick.length === 0 && room.lastCompletedTrick
        ? room.lastCompletedTrick.outcome === 'THULLA_PICKUP'
          ? 4800
          : 3600
        : 1300;

    const timer = window.setTimeout(() => {
      const curr = hostedDonkeyRooms.get(roomId);
      if (!curr || curr.gameState !== 'PLAYING') return;
      const bot = curr.players[curr.currentTurnIndex];
      if (!bot || !bot.isBot || bot.isSafe) return;
      const chosen = chooseDonkeyBotCard(curr, bot);
      if (!chosen) return;
      const res = applyDonkeyPlayCard(curr, bot.id, chosen.id);
      if (!res.error) {
        hostedDonkeyRooms.set(roomId, res.nextState);
        scheduleHostedDonkeyBotTurn(roomId);
        broadcastHostedDonkeyRoom(res.nextState);
      }
    }, holdDelay);
    hostedDonkeyBotTimers.set(roomId, timer);
  };

  // Handle incoming room requests sent to a room hosted on THIS device
  const processHostedRoomAction = (roomCode: string, event: string, payload: any) => {
    // 1. Color Clash actions
    if (event.startsWith('cc:')) {
      const room = hostedColorClashRooms.get(roomCode);
      if (!room) {
        broadcastRoomOut(roomCode, 'cc:error', { message: `Color Clash Room "${roomCode}" not found.` });
        return;
      }

      if (event === 'cc:join_room') {
        const existing = room.players.find(p => p.id === payload.playerId);
        if (!existing) {
          if (room.gameState !== 'LOBBY') {
            broadcastRoomOut(roomCode, 'cc:error', { message: 'Match already started.' }, payload.playerId);
            return;
          }
          const slotIdx = room.players.length;
          const chosenAvatar = getColorClashAvatarById(payload.avatarId, slotIdx);
          room.players.push({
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
          });
          if (room.players.length + room.botCount > 10) {
            room.botCount = Math.max(0, 10 - room.players.length);
          }
        }
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(room));
        advertiseHostedRooms();
      } else if (event === 'cc:set_bot_count') {
        const humanCount = room.players.filter(p => !p.isBot).length;
        room.botCount = Math.min(Math.max(0, 10 - humanCount), Math.max(0, payload.botCount));
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(room));
        advertiseHostedRooms();
      } else if (event === 'cc:set_bot_difficulty') {
        room.botDifficulty = payload.botDifficulty || 'easy';
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(room));
      } else if (event === 'cc:start') {
        const humanPlayers = room.players.filter(p => !p.isBot);
        const totalBots = Math.min(10 - humanPlayers.length, Math.max(0, room.botCount));
        if (humanPlayers.length + totalBots < 2) {
          broadcastRoomOut(roomCode, 'cc:error', {
            message: 'Need at least 2 players (wait for a friend or add 1 AI Bot).',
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
        const started = initializeColorClashMatch({ ...room, players: fullPlayers });
        hostedColorClashRooms.set(roomCode, started);
        scheduleHostedColorClashBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(started));
      } else if (event === 'cc:play_card') {
        const res = applyColorClashPlayCard(room, payload.playerId, payload.cardId, payload.chosenColor);
        if (!res.error) {
          hostedColorClashRooms.set(roomCode, res.nextState);
          scheduleHostedColorClashBotTurn(roomCode);
          broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(res.nextState));
        }
      } else if (event === 'cc:draw_card') {
        const res = applyColorClashDrawCard(room, payload.playerId);
        if (!res.error) {
          hostedColorClashRooms.set(roomCode, res.nextState);
          scheduleHostedColorClashBotTurn(roomCode);
          broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(res.nextState));
        }
      } else if (event === 'cc:keep_drawn') {
        const nextState = applyColorClashKeepDrawnCard(room, payload.playerId);
        hostedColorClashRooms.set(roomCode, nextState);
        scheduleHostedColorClashBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(nextState));
      } else if (event === 'cc:choose_initial_color') {
        const nextState = applyInitialWildColor(room, payload.playerId, payload.color);
        hostedColorClashRooms.set(roomCode, nextState);
        scheduleHostedColorClashBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(nextState));
      } else if (event === 'cc:call_clash') {
        const nextState = applyCallColorClash(room, payload.playerId);
        hostedColorClashRooms.set(roomCode, nextState);
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(nextState));
      } else if (event === 'cc:catch_clash') {
        const nextState = applyCatchColorClashFailure(room, payload.catcherId, payload.targetId);
        hostedColorClashRooms.set(roomCode, nextState);
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(nextState));
      } else if (event === 'cc:rematch') {
        const restarted = initializeColorClashMatch(room);
        hostedColorClashRooms.set(roomCode, restarted);
        scheduleHostedColorClashBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(restarted));
      } else if (event === 'cc:chat') {
        const sender = room.players.find(p => p.id === payload.playerId);
        if (sender && payload.text?.trim()) {
          room.chat.push({
            id: `msg_${Date.now()}`,
            senderId: sender.id,
            senderName: sender.name,
            text: payload.text.trim().slice(0, 140),
            timestamp: Date.now(),
          });
          broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(room));
        }
      } else if (event === 'cc:leave_room') {
        const p = room.players.find(pl => pl.id === payload.playerId);
        if (room.gameState === 'PLAYING' && p) {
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
          if (room.awaitingInitialColorFrom === payload.playerId) {
            const updated = applyInitialWildColor(room, payload.playerId, 'red');
            hostedColorClashRooms.set(roomCode, updated);
            broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(updated));
            scheduleHostedColorClashBotTurn(roomCode);
            return;
          }
          broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(room));
          scheduleHostedColorClashBotTurn(roomCode);
        } else if (p) {
          room.players = room.players.filter(pl => pl.id !== payload.playerId);
          broadcastRoomOut(roomCode, 'cc:state', getClientColorClashState(room));
          advertiseHostedRooms();
        }
      }
      return;
    }

    // 2. Stay Alive actions
    if (event.startsWith('fa:')) {
      const room = hostedStayAliveRooms.get(roomCode);
      if (!room) {
        broadcastRoomOut(roomCode, 'fa:error', { message: `Stay Alive Room "${roomCode}" not found.` });
        return;
      }

      if (event === 'fa:join_room') {
        const existing = room.players.find(p => p.id === payload.playerId);
        if (!existing) {
          if (room.status !== 'WAITING') {
            broadcastRoomOut(roomCode, 'fa:error', { message: 'Match already in progress.' }, payload.playerId);
            return;
          }
          const slotIdx = room.players.length;
          room.players.push({
            id: payload.playerId,
            name: (payload.playerName || `Hero ${slotIdx + 1}`).slice(0, 18),
            isBot: false,
            lives: 5,
            hand: [],
            avatarColor: PLAYER_COLORS[slotIdx % PLAYER_COLORS.length],
            team: slotIdx % 2 === 0 ? 'ALPHA' : 'OMEGA',
            eliminated: false,
            connected: true,
          });
        }
        broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(room));
        advertiseHostedRooms();
      } else if (event === 'fa:add_bot') {
        if (room.players.length < 6) {
          const usedNames = new Set(room.players.map(p => p.name));
          const botName = BOT_HERO_NAMES.find(n => !usedNames.has(n)) || `AI Bot ${room.players.length}`;
          const slotIdx = room.players.length;
          room.players.push({
            id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            name: botName,
            isBot: true,
            lives: 5,
            hand: [],
            avatarColor: PLAYER_COLORS[slotIdx % PLAYER_COLORS.length],
            team: slotIdx % 2 === 0 ? 'ALPHA' : 'OMEGA',
            eliminated: false,
            connected: true,
          });
          broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(room));
        }
      } else if (event === 'fa:remove_bot') {
        room.players = room.players.filter(p => !(p.isBot && p.id === payload.botId));
        broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(room));
      } else if (event === 'fa:set_variant') {
        room.variant = payload.variant;
        broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(room));
      } else if (event === 'fa:set_difficulty') {
        room.botDifficulty = payload.botDifficulty;
        broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(room));
      } else if (event === 'fa:start_match' || event === 'fa:rematch') {
        const started = startStayAliveMatch(
          room.roomId,
          room.hostId,
          room.players,
          room.variant,
          room.botDifficulty || 'medium'
        );
        started.chat = room.chat || [];
        started.turnTimeLimit = room.turnTimeLimit ?? 30;
        hostedStayAliveRooms.set(roomCode, started);
        scheduleHostedStayAliveBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(started));
      } else if (event === 'fa:play_card') {
        const nextState = applyPlayCard(room, payload.playerId, payload.cardId);
        nextState.chat = room.chat || [];
        nextState.turnTimeLimit = room.turnTimeLimit ?? 0;
        hostedStayAliveRooms.set(roomCode, nextState);
        scheduleHostedStayAliveBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(nextState));
      } else if (event === 'fa:bust') {
        const nextState = applyPlayerBust(room, payload.playerId);
        nextState.chat = room.chat || [];
        nextState.turnTimeLimit = room.turnTimeLimit ?? 0;
        hostedStayAliveRooms.set(roomCode, nextState);
        scheduleHostedStayAliveBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(nextState));
      } else if (event === 'fa:chat') {
        const sender = room.players.find(p => p.id === payload.playerId);
        if (sender && payload.text?.trim()) {
          if (!room.chat) room.chat = [];
          room.chat.push({
            id: `fa_msg_${Date.now()}`,
            senderId: sender.id,
            senderName: sender.name,
            text: payload.text.trim().slice(0, 140),
            timestamp: Date.now(),
          });
          broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(room));
        }
      } else if (event === 'fa:leave_room') {
        const p = room.players.find(pl => pl.id === payload.playerId);
        if (room.status === 'PLAYING' && p) {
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
          broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(room));
          scheduleHostedStayAliveBotTurn(roomCode);
        } else if (p) {
          room.players = room.players.filter(pl => pl.id !== payload.playerId);
          broadcastRoomOut(roomCode, 'fa:state', getClientStayAliveState(room));
          advertiseHostedRooms();
        }
      }
      return;
    }

    // 3. 5-in-a-Row actions
    if (event.startsWith('room:') || event.startsWith('game:')) {
      const room = hostedFiveInARowRooms.get(roomCode);
      if (!room) {
        broadcastRoomOut(roomCode, 'room:error', { message: `Room "${roomCode}" not found.` });
        return;
      }

      if (event === 'room:join') {
        const existing = room.players.find(p => p.id === payload.playerId);
        if (!existing) {
          if (room.status !== 'WAITING') {
            broadcastRoomOut(roomCode, 'room:error', { message: 'Match already started.' }, payload.playerId);
            return;
          }
          const slotIndex = room.players.length;
          const ffaColors: ChipColor[] = ['blue', 'red', 'green', 'amber'];
          const seatColor: ChipColor = room.isTeamMode
            ? slotIndex % 2 === 0
              ? 'blue'
              : 'red'
            : ffaColors[slotIndex % 4];
          room.players.push({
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
          });
        }
        const clientState = getClientFiveInARowState(room);
        broadcastRoomOut(roomCode, 'room:joined', clientState, payload.playerId);
        broadcastRoomOut(roomCode, 'room:state', clientState);
        advertiseHostedRooms();
      } else if (event === 'room:add_bot') {
        if (room.players.length < room.maxPlayers) {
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
          room.players.push({
            id: `seq_bot_${Date.now()}`,
            name: botName,
            type: 'ai',
            color: seatColor,
            teamId: room.isTeamMode ? (slotIndex % 2 === 0 ? 'TEAM_1' : 'TEAM_2') : undefined,
            teamName: room.isTeamMode ? (slotIndex % 2 === 0 ? 'Blue Team' : 'Red Team') : undefined,
            hand: [],
            rowsCompleted: 0,
            avatar: 'royal',
            title: room.isTeamMode ? HERO_TITLES[slotIndex % HERO_TITLES.length] : `AI Opponent ${slotIndex}`,
            connected: true,
          });
          broadcastRoomOut(roomCode, 'room:state', getClientFiveInARowState(room));
        }
      } else if (event === 'room:remove_bot') {
        room.players = room.players.filter(p => !(p.type === 'ai' && p.id === payload.botId));
        broadcastRoomOut(roomCode, 'room:state', getClientFiveInARowState(room));
      } else if (event === 'room:start' || event === 'room:rematch') {
        startHostedFiveInARowMatch(room);
        scheduleHostedFiveInARowBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'room:state', getClientFiveInARowState(room));
      } else if (event === 'game:move') {
        const activePlayer = room.players[room.activePlayerIndex];
        if (!activePlayer || activePlayer.id !== payload.playerId) return;
        const cardToPlay = activePlayer.hand.find(c => c.id === payload.cardId);
        if (!cardToPlay) return;
        const validSpaces = getPlayableSpaces(room.board, cardToPlay, activePlayer.color);
        const matchSpace = validSpaces.find(
          sp => sp.row === payload.targetRow && sp.col === payload.targetCol
        );
        if (!matchSpace) return;
        const targetCell = room.board[payload.targetRow][payload.targetCol];
        const removedChipColor = matchSpace.action === 'remove' ? targetCell.chip : null;
        const boardCardLabel = targetCell.card?.label || targetCell.code;
        const coordLabel = `Row ${payload.targetRow + 1}, Col ${payload.targetCol + 1}`;
        if (matchSpace.action === 'place') {
          targetCell.chip = activePlayer.color;
        } else if (matchSpace.action === 'remove') {
          targetCell.chip = null;
          targetCell.lockedInRow = false;
          targetCell.rowId = null;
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
        room.discardPile.push(cardToPlay);
        if (room.deck.length === 0 && room.discardPile.length > 0) {
          room.deck = [...room.discardPile];
          room.discardPile = [];
        }
        const drawnCard = room.deck.shift() || null;
        activePlayer.hand = activePlayer.hand.filter(c => c.id !== cardToPlay.id);
        if (drawnCard) activePlayer.hand.push(drawnCard);
        const { completedRows, updatedBoard } = detectFiveInARows(room.board);
        room.board = updatedBoard;
        room.players.forEach(p => {
          p.rowsCompleted = completedRows.filter(s => s.color === p.color).length;
        });
        if (activePlayer.rowsCompleted >= room.targetRows) {
          room.status = 'GAME_OVER';
          room.winner = activePlayer;
        } else {
          room.activePlayerIndex = (room.activePlayerIndex + 1) % room.players.length;
        }
        scheduleHostedFiveInARowBotTurn(roomCode);
        broadcastRoomOut(roomCode, 'room:state', getClientFiveInARowState(room));
      } else if (event === 'game:discard_dead') {
        const activePlayer = room.players[room.activePlayerIndex];
        if (!activePlayer || activePlayer.id !== payload.playerId) return;
        const deadCard = activePlayer.hand.find(c => c.id === payload.cardId);
        if (!deadCard || !isDeadCard(room.board, deadCard)) return;
        room.discardPile.push(deadCard);
        const replacement = room.deck.shift() || null;
        activePlayer.hand = activePlayer.hand.filter(c => c.id !== deadCard.id);
        if (replacement) activePlayer.hand.push(replacement);
        broadcastRoomOut(roomCode, 'room:state', getClientFiveInARowState(room));
      } else if (event === 'room:chat') {
        const sender = room.players.find(p => p.id === payload.playerId);
        if (sender && payload.text?.trim()) {
          room.chat.push({
            id: `msg-${Date.now()}`,
            senderId: sender.id,
            senderName: sender.name,
            senderColor: sender.color,
            text: payload.text.trim().slice(0, 140),
            timestamp: Date.now(),
          });
          broadcastRoomOut(roomCode, 'room:state', getClientFiveInARowState(room));
        }
      } else if (event === 'room:leave') {
        const p = room.players.find(pl => pl.id === payload.playerId);
        if (room.status === 'PLAYING' && p) {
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
          broadcastRoomOut(roomCode, 'room:state', getClientFiveInARowState(room));
          scheduleHostedFiveInARowBotTurn(roomCode);
        } else if (p) {
          room.players = room.players.filter(pl => pl.id !== payload.playerId);
          broadcastRoomOut(roomCode, 'room:state', getClientFiveInARowState(room));
          advertiseHostedRooms();
        }
      }
      return;
    }

    // 4. Donkey Clash actions
    if (event.startsWith('donkey:')) {
      const room = hostedDonkeyRooms.get(roomCode);
      if (!room) {
        broadcastRoomOut(roomCode, 'donkey:error', { message: `Donkey Clash room "${roomCode}" not found.` });
        return;
      }

      if (event === 'donkey:join_room') {
        const existing = room.players.find(p => p.id === payload.playerId);
        if (!existing) {
          if (room.gameState !== 'LOBBY') {
            broadcastRoomOut(roomCode, 'donkey:error', { message: 'Game already started.' }, payload.playerId);
            return;
          }
          const avatar =
            DONKEY_AVATARS.find(a => a.id === payload.avatarId) ||
            DONKEY_AVATARS[room.players.length % DONKEY_AVATARS.length];
          room.players.push({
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
          });
        }
        broadcastHostedDonkeyRoom(room);
        advertiseHostedRooms();
      } else if (event === 'donkey:add_bot') {
        if (room.players.length < room.maxPlayers) {
          const usedNames = new Set(room.players.map(p => p.name));
          const botName = DONKEY_BOT_NAMES.find(n => !usedNames.has(n)) || `Bot ${room.players.length + 1}`;
          const avatar = DONKEY_AVATARS[room.players.length % DONKEY_AVATARS.length];
          room.players.push({
            id: `donkey_bot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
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
          broadcastHostedDonkeyRoom(room);
        }
      } else if (event === 'donkey:update_settings') {
        if (payload.maxPlayers !== undefined) {
          room.maxPlayers = Math.min(6, Math.max(3, Number(payload.maxPlayers)));
        }
        if (payload.botDifficulty) {
          room.botDifficulty = payload.botDifficulty;
        }
        broadcastHostedDonkeyRoom(room);
      } else if (event === 'donkey:start_game' || event === 'donkey:rematch') {
        const started = initializeDonkeyMatch(room);
        hostedDonkeyRooms.set(roomCode, started);
        scheduleHostedDonkeyBotTurn(roomCode);
        broadcastHostedDonkeyRoom(started);
      } else if (event === 'donkey:play_card') {
        const res = applyDonkeyPlayCard(room, payload.playerId, payload.cardId);
        if (!res.error) {
          hostedDonkeyRooms.set(roomCode, res.nextState);
          scheduleHostedDonkeyBotTurn(roomCode);
          broadcastHostedDonkeyRoom(res.nextState);
        }
      } else if (event === 'donkey:chat') {
        const sender = room.players.find(p => p.id === payload.playerId);
        if (sender && payload.text?.trim()) {
          room.chat.push({
            id: `dm_msg_${Date.now()}`,
            senderId: sender.id,
            senderName: sender.name,
            text: payload.text.trim().slice(0, 140),
            timestamp: Date.now(),
          });
          broadcastHostedDonkeyRoom(room);
        }
      } else if (event === 'donkey:kick_player') {
        if (room.hostId === payload.playerId && payload.targetPlayerId && payload.targetPlayerId !== room.hostId) {
          room.players = room.players.filter(pl => pl.id !== payload.targetPlayerId);
          broadcastHostedDonkeyRoom(room);
          advertiseHostedRooms();
        }
      } else if (event === 'donkey:leave_room') {
        const p = room.players.find(pl => pl.id === payload.playerId);
        if (room.gameState === 'PLAYING' && p) {
          p.isBot = true;
          p.botDifficulty = room.botDifficulty || 'medium';
          p.connected = false;
          if (!p.name.includes('(Bot)')) {
            p.name = `${p.name.slice(0, 12)} (Bot)`;
          }
          room.lastEventBanner = `🤖 ${p.name} took over and will play the rest of the match!`;
          broadcastHostedDonkeyRoom(room);
          scheduleHostedDonkeyBotTurn(roomCode);
        } else if (p) {
          room.players = room.players.filter(pl => pl.id !== payload.playerId);
          broadcastHostedDonkeyRoom(room);
          advertiseHostedRooms();
        }
      }
    }
  };

  // Listen to P2P Bus messages
  bus.onMessage((topic, msg) => {
    if (topic === TOPIC_DISCOVERY) {
      if (msg?.type === 'discover_request') {
        advertiseHostedRooms();
      } else if (msg?.type === 'rooms_announce' && Array.isArray(msg.rooms)) {
        for (const r of msg.rooms as DiscoveredP2PRoom[]) {
          if (r && r.roomId && r.game) {
            discoveredRoomsMap.set(`${r.game}_${r.roomId}`, {
              ...r,
              updatedAt: Date.now(),
            });
          }
        }
        emitWifiRoomsUpdate();
      }
      return;
    }

    // Check if it's an incoming action for a room we host (`cardarena/v2/room/<CODE>/in`)
    if (topic.endsWith('/in') && topic.startsWith('cardarena/v2/room/')) {
      const parts = topic.split('/');
      const roomCode = parts[3];
      if (roomCode && msg?.event) {
        processHostedRoomAction(roomCode, msg.event, msg.payload || {});
      }
      return;
    }

    // Check if it's an outgoing state update for a room we joined (`cardarena/v2/room/<CODE>/out`)
    if (topic.endsWith('/out') && topic.startsWith('cardarena/v2/room/')) {
      if (!msg?.event) return;
      if (msg.targetPlayerId && activeLocalPlayerId && msg.targetPlayerId !== activeLocalPlayerId) {
        return;
      }
      if (msg.event === 'donkey:state') {
        triggerLocal('donkey:state', msg.data);
        triggerLocal('donkey:room_state', msg.data);
      } else {
        triggerLocal(msg.event, msg.data);
      }
    }
  });

  // Periodic room advertisement for hosted lobbies
  const advInterval = window.setInterval(() => {
    advertiseHostedRooms();
  }, 2500);

  // Detect Wi-Fi Network ID immediately and notify listeners
  detectWifiNetworkId().then(() => {
    emitWifiRoomsUpdate();
    bus.publish(TOPIC_DISCOVERY, { type: 'discover_request' });
  });

  // Simulate immediate 'connect' so APK & portal P2P UI never stalls on "Reconnecting..."
  let p2pConnectEmitted = false;
  window.setTimeout(() => {
    if (!rawSocket.connected) {
      p2pConnectEmitted = true;
      triggerLocal('connect');
    }
  }, 120);

  // Intercept .on(), .off(), .emit(), .disconnect()
  const origOn = rawSocket.on.bind(rawSocket);
  const origOff = rawSocket.off.bind(rawSocket);
  const origEmit = rawSocket.emit.bind(rawSocket);
  const origDisconnect = rawSocket.disconnect.bind(rawSocket);

  (rawSocket as any).on = (event: string, listener: (...args: any[]) => void) => {
    if (!localListeners.has(event)) {
      localListeners.set(event, new Set());
    }
    localListeners.get(event)!.add(listener);
    origOn(event, listener);
    if (event === 'connect' && p2pConnectEmitted && !rawSocket.connected) {
      queueMicrotask(() => {
        try {
          listener();
        } catch {
          // ignore
        }
      });
    }
    return rawSocket;
  };

  (rawSocket as any).off = (event: string, listener?: (...args: any[]) => void) => {
    if (listener && localListeners.has(event)) {
      localListeners.get(event)!.delete(listener);
    } else if (!listener) {
      localListeners.delete(event);
    }
    origOff(event, listener as any);
    return rawSocket;
  };

  (rawSocket as any).emit = (event: string, payload?: any, ...rest: any[]) => {
    if (payload?.playerId) {
      activeLocalPlayerId = payload.playerId;
    }

    // Always forward to rawSocket if connected to backend server.ts
    if (rawSocket.connected) {
      origEmit(event, payload, ...rest);
    }

    // Always query P2P bus for room lists so Web Browser & Android APK see each other's rooms
    if (
      event === 'wifi:list_rooms' ||
      event === 'cc:list_rooms' ||
      event === 'lobby:list' ||
      event === 'donkey:list_rooms'
    ) {
      bus.publish(TOPIC_DISCOVERY, { type: 'discover_request' });
      if (!rawSocket.connected) {
        emitWifiRoomsUpdate();
        return rawSocket;
      }
    }

    // Also run P2P Discovery & In-App Host/Join Fallback when rawSocket is disconnected (e.g. inside Android APK)
    if (!rawSocket.connected) {

      // 1. Color Clash Room Creation on Host Browser/Device
      if (event === 'cc:create_room' && payload) {
        const roomId = randomRoomCode(5);
        const modeTag = payload.isLocalWifi ? 'Wi-Fi' : 'Online';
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
        };
        const newRoom: ColorClashEngineState = {
          roomId,
          roomName: (payload.roomName || `${host.name}'s ${modeTag} Table`).slice(0, 28),
          hostId: host.id,
          isPublic: true,
          maxPlayers: 10,
          botCount: Math.min(9, Math.max(0, payload.botCount ?? 2)),
          botDifficulty: payload.botDifficulty || 'easy',
          turnTimeLimit: normalizeP2PTurnLimit(payload.turnTimeLimit, 30),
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
          lastActionText: `${modeTag} Room ${roomId} created by ${host.name}!`,
          lastEventBanner: null,
          winner: null,
          roundPointsWon: 0,
          chat: [],
        };
        hostedColorClashRooms.set(roomId, newRoom);
        bus.subscribe(topicRoomIn(roomId));
        subscribeToRoomOut(roomId);
        broadcastRoomOut(roomId, 'cc:state', getClientColorClashState(newRoom));
        advertiseHostedRooms();
        return rawSocket;
      }

      // 2. Stay Alive Room Creation on Host Browser/Device
      if (event === 'fa:create_room' && payload) {
        const roomId = randomRoomCode(4);
        const modeTag = payload.isLocalWifi ? 'Wi-Fi' : 'Online';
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
        };
        const newRoom: StayAliveFullState = {
          roomId,
          hostId: host.id,
          status: 'WAITING',
          variant: payload.variant || 'standard',
          botDifficulty,
          turnTimeLimit: normalizeP2PTurnLimit(payload.turnTimeLimit, 30),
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
          actionLog: [`${modeTag} Lobby ${roomId} created by ${host.name}.`],
          lastVfx: null,
          chat: [],
          winner: null,
        };
        hostedStayAliveRooms.set(roomId, newRoom);
        bus.subscribe(topicRoomIn(roomId));
        subscribeToRoomOut(roomId);
        broadcastRoomOut(roomId, 'fa:state', getClientStayAliveState(newRoom));
        advertiseHostedRooms();
        return rawSocket;
      }

      // 3. 5-in-a-Row Room Creation & Quick Match on Host Browser/Device
      if ((event === 'room:create' || event === 'room:quick_match') && payload) {
        if (event === 'room:quick_match') {
          const openSeqRooms = Array.from(discoveredRoomsMap.values()).filter(
            r =>
              r.game === 'FIVE_IN_A_ROW' &&
              r.playerCount < r.maxPlayers &&
              Date.now() - r.updatedAt < 25000
          );
          const preferred =
            openSeqRooms.find(r => Boolean(r.isTeamMode) === Boolean(payload.isTeamMode)) ||
            openSeqRooms[0];
          if (preferred) {
            subscribeToRoomOut(preferred.roomId);
            window.setTimeout(() => {
              bus.publish(topicRoomIn(preferred.roomId), {
                event: 'room:join',
                payload: {
                  roomId: preferred.roomId,
                  playerId: payload.playerId,
                  playerName: payload.playerName,
                },
                ts: Date.now(),
              });
            }, 140);
            return rawSocket;
          }
        }

        const roomId = randomRoomCode(6);
        const modeTag = payload.isLocalWifi ? 'Wi-Fi' : 'Online';
        const isTeamMode =
          payload.isTeamMode !== undefined ? Boolean(payload.isTeamMode) : payload.maxPlayers === 4;
        const maxPlayers: 2 | 3 | 4 = isTeamMode
          ? 4
          : payload.maxPlayers === 2 || payload.maxPlayers === 3 || payload.maxPlayers === 4
            ? payload.maxPlayers
            : 4;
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
        };
        const newRoom: FiveInARowServerRoom = {
          roomId,
          roomName: (payload.roomName || `${hostPlayer.name}'s ${modeTag} Clash`).slice(0, 28),
          hostId: hostPlayer.id,
          maxPlayers,
          isTeamMode,
          isPublic: true,
          status: 'WAITING',
          targetRows: isTeamMode || maxPlayers === 2 ? 2 : 1,
          turnTimeLimit: normalizeP2PTurnLimit(payload.turnTimeLimit, 30),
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
          chat: [],
          createdAt: Date.now(),
        };
        hostedFiveInARowRooms.set(roomId, newRoom);
        bus.subscribe(topicRoomIn(roomId));
        subscribeToRoomOut(roomId);
        const clientState = getClientFiveInARowState(newRoom);
        broadcastRoomOut(roomId, 'room:joined', clientState);
        broadcastRoomOut(roomId, 'room:state', clientState);
        advertiseHostedRooms();
        return rawSocket;
      }

      // 4. Donkey Clash Room Creation on Host Browser/Device
      if (event === 'donkey:create_room' && payload) {
        const roomId = randomRoomCode(4, 'DM');
        const modeTag = payload.isLocalWifi ? 'Wi-Fi' : 'Online';
        const maxPlayers = Math.min(6, Math.max(3, Number(payload.maxPlayers ?? 4)));
        const botDifficulty: DonkeyBotDifficulty = payload.botDifficulty || 'medium';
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
        };
        const newRoom: DonkeyEngineState = {
          roomId,
          roomName: (payload.roomName || `${hostPlayer.name}'s ${modeTag} Table`).slice(0, 28),
          hostId: hostPlayer.id,
          isPublic: true,
          maxPlayers,
          botDifficulty,
          turnTimeLimit: normalizeP2PTurnLimit(payload.turnTimeLimit, 30),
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
          lastEventBanner: `${modeTag} Room ${roomId} created by ${hostPlayer.name}.`,
          roundNumber: 0,
          chat: [],
        };
        hostedDonkeyRooms.set(roomId, newRoom);
        bus.subscribe(topicRoomIn(roomId));
        subscribeToRoomOut(roomId);
        broadcastHostedDonkeyRoom(newRoom);
        advertiseHostedRooms();
        return rawSocket;
      }

    }

    // Forward room-targeted actions (join, play_card, add_bot, start, chat, etc.) to P2P bus
    // whenever rawSocket is disconnected OR the room was discovered on the P2P bus (cross-device play)
    const targetRoomId = (payload?.roomId || '').trim().toUpperCase();
    const isDiscoveredP2PRoom =
      targetRoomId !== '' &&
      Array.from(discoveredRoomsMap.values()).some(r => r.roomId === targetRoomId);
    if (targetRoomId && (!rawSocket.connected || isDiscoveredP2PRoom)) {
      const wasSubscribed = joinedRoomTopics.has(topicRoomOut(targetRoomId));
      subscribeToRoomOut(targetRoomId);
      const isJoinEvent =
        event === 'cc:join_room' ||
        event === 'fa:join_room' ||
        event === 'room:join' ||
        event === 'donkey:join_room';

      const sendToHost = () => {
        bus.publish(topicRoomIn(targetRoomId), {
          event,
          payload,
          ts: Date.now(),
        });
      };

      // Give the MQTT broker a brief moment to register our /out subscription before sending a join request
      if (isJoinEvent && !wasSubscribed) {
        window.setTimeout(sendToHost, 140);
        window.setTimeout(sendToHost, 900);
      } else {
        sendToHost();
      }
    }

    return rawSocket;
  };

  (rawSocket as any).disconnect = () => {
    window.clearInterval(advInterval);
    return origDisconnect();
  };

  return rawSocket;
}
