/**
 * Cloudflare Worker + Hibernatable Durable Objects WebSocket relay
 * for Hero Card Arcade 4 in 1.
 *
 * Isolation model:
 * - Each deployment sets its own fixed `PLATFORM_NAMESPACE` ("y8" | "gamepix" | "website").
 * - Platform is never accepted from client messages or query params.
 * - Identical game/room codes on different deployments resolve to distinct Durable Objects.
 *
 * Endpoint:
 *   wss://<worker-host>/ws/<game-slug>/<ROOMCODE>
 *
 * Health check:
 *   GET https://<worker-host>/health
 */

export interface Env {
  ROOM: DurableObjectNamespace;
  PLATFORM_NAMESPACE: string;
  ALLOWED_ORIGINS: string;
}

const MAX_MESSAGE_BYTES = 64 * 1024;
const GAME_SLUG_PATTERN = /^[a-z0-9-]{2,32}$/;
const ROOM_CODE_PATTERN = /^[A-Z0-9_-]{2,32}$/;

function parseAllowedOrigins(raw: string): Set<string> {
  const out = new Set<string>();
  for (const entry of (raw || '').split(',')) {
    const trimmed = entry.trim().replace(/\/+$/, '');
    if (trimmed) {
      out.add(trimmed);
    }
  }
  return out;
}

function isOriginAllowed(origin: string | null, allowedRaw: string): boolean {
  if (!origin) return false;
  const allowed = parseAllowedOrigins(allowedRaw);
  if (allowed.size === 0) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  return allowed.has(normalized);
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const platform = (env.PLATFORM_NAMESPACE || 'website').trim().toLowerCase();

    if (url.pathname === '/health') {
      return jsonResponse({
        ok: true,
        platform,
        originsConfigured: parseAllowedOrigins(env.ALLOWED_ORIGINS).size > 0,
      });
    }

    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length !== 3 || parts[0] !== 'ws') {
      return jsonResponse({ error: 'Not found. Use /ws/<game-slug>/<ROOMCODE>' }, 404);
    }

    const upgrade = request.headers.get('Upgrade');
    if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
      return jsonResponse({ error: 'Expected WebSocket upgrade' }, 426);
    }

    const origin = request.headers.get('Origin');
    if (!isOriginAllowed(origin, env.ALLOWED_ORIGINS)) {
      return jsonResponse(
        {
          error:
            parseAllowedOrigins(env.ALLOWED_ORIGINS).size === 0
              ? 'ALLOWED_ORIGINS is not configured on this worker deployment'
              : 'Origin not allowed',
        },
        403
      );
    }

    const gameSlug = parts[1].toLowerCase();
    const roomCode = parts[2].toUpperCase();

    if (!GAME_SLUG_PATTERN.test(gameSlug) || !ROOM_CODE_PATTERN.test(roomCode)) {
      return jsonResponse({ error: 'Invalid game slug or room code' }, 400);
    }

    const objectName = `${platform}:${gameSlug}:${roomCode}`;
    const id = env.ROOM.idFromName(objectName);
    const stub = env.ROOM.get(id);
    return stub.fetch(request);
  },
};

export class MultiplayerRoom implements DurableObject {
  private ctx: DurableObjectState;

  constructor(ctx: DurableObjectState, _env: Env) {
    this.ctx = ctx;
  }

  async fetch(_request: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Hibernatable WebSocket API so idle rooms cost minimal resources
    this.ctx.acceptWebSocket(server);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') {
      this.safeSend(ws, JSON.stringify({ type: 'error', error: 'Binary frames are not supported' }));
      return;
    }

    const sizeBytes = new TextEncoder().encode(message).byteLength;
    if (sizeBytes > MAX_MESSAGE_BYTES) {
      this.safeSend(ws, JSON.stringify({ type: 'error', error: 'Message exceeds 64 KB limit' }));
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      const value: unknown = JSON.parse(message);
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('Expected JSON object');
      }
      parsed = value as Record<string, unknown>;
    } catch {
      this.safeSend(ws, JSON.stringify({ type: 'error', error: 'Invalid JSON payload' }));
      return;
    }

    if (parsed.type === 'ping') {
      this.safeSend(ws, JSON.stringify({ type: 'pong', ts: Date.now() }));
      return;
    }

    // Room-scoped broadcast relay to all other connected peers in this Durable Object
    const sockets = this.ctx.getWebSockets();
    for (const peer of sockets) {
      if (peer === ws) continue;
      this.safeSend(peer, message);
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string, _wasClean: boolean): Promise<void> {
    try {
      ws.close(code, reason || 'Closed');
    } catch {
      // socket already closed
    }
  }

  async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // socket already closed
    }
  }

  private safeSend(ws: WebSocket, payload: string): void {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    } catch {
      // ignore disconnected peer send errors
    }
  }
}
