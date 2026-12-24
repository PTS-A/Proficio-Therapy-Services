/**
 * CREDORA — Real-Time WebSocket Hub
 *
 * Attached to the Express HTTP server on port 3000 (`/ws/messenger`).
 * Powers:
 *   • Real-time Direct & Group Messaging (`message:created`, `conversation:updated`)
 *   • Per-user Push Notifications (`notification:created`)
 *   • Live Presence Awareness (`presence:update`)
 *   • Live Developer Telemetry Pulses (`telemetry:pulse`) — zero polling needed
 */

import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';

export interface ConnectedClientInfo {
  socketId: string;
  email: string;
  name: string;
  role: string;
  connectedAt: string;
  lastActivityAt: string;
  isDev: boolean;
}

interface ManagedSocket extends WebSocket {
  clientInfo?: ConnectedClientInfo;
  isAlive?: boolean;
}

let wss: WebSocketServer | null = null;
const clients = new Map<string, ManagedSocket>();
let heartbeatInterval: ReturnType<typeof setInterval> | null = null;
let lastTelemetryBroadcastAt = 0;

function makeSocketId(): string {
  return `ws-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeEmail(email: unknown): string {
  return String(email || '').trim().toLowerCase();
}

export function sendToSocket(ws: WebSocket, event: string, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify({ event, payload, ts: new Date().toISOString() }));
    } catch {
      // Ignore transient broken pipe
    }
  }
}

export function getConnectedClients(): ConnectedClientInfo[] {
  const list: ConnectedClientInfo[] = [];
  for (const ws of clients.values()) {
    if (ws.readyState === WebSocket.OPEN && ws.clientInfo) {
      list.push(ws.clientInfo);
    }
  }
  return list;
}

export function getConnectedSocketCount(): number {
  let count = 0;
  for (const ws of clients.values()) {
    if (ws.readyState === WebSocket.OPEN) count++;
  }
  return count;
}

export function broadcastPresence(): void {
  const users = getConnectedClients();
  // Deduplicate unique users for presence summary while preserving connection count
  const uniqueMap = new Map<string, ConnectedClientInfo & { tabs: number }>();
  for (const u of users) {
    const existing = uniqueMap.get(u.email);
    if (existing) {
      existing.tabs += 1;
      if (u.connectedAt < existing.connectedAt) existing.connectedAt = u.connectedAt;
      if (u.lastActivityAt > existing.lastActivityAt) existing.lastActivityAt = u.lastActivityAt;
    } else {
      uniqueMap.set(u.email, { ...u, tabs: 1 });
    }
  }
  const summary = {
    totalSockets: users.length,
    onlineUsers: Array.from(uniqueMap.values()),
  };
  for (const ws of clients.values()) {
    sendToSocket(ws, 'presence:update', summary);
  }
}

export function sendToUsers(emails: string[], event: string, payload: unknown): number {
  const targets = new Set(emails.map(normalizeEmail).filter(Boolean));
  let delivered = 0;
  for (const ws of clients.values()) {
    if (ws.readyState === WebSocket.OPEN && ws.clientInfo && targets.has(ws.clientInfo.email)) {
      sendToSocket(ws, event, payload);
      delivered++;
    }
  }
  return delivered;
}

export function broadcastToDevelopers(event: string, payload: unknown): number {
  let delivered = 0;
  for (const ws of clients.values()) {
    if (ws.readyState === WebSocket.OPEN && ws.clientInfo?.isDev) {
      sendToSocket(ws, event, payload);
      delivered++;
    }
  }
  return delivered;
}

/**
 * Throttled telemetry pulse to connected Developer Observability tabs.
 * Eliminates the need for browser interval polling.
 */
export function emitTelemetryPulse(reason: string): void {
  const now = Date.now();
  if (now - lastTelemetryBroadcastAt < 1200) return;
  lastTelemetryBroadcastAt = now;
  broadcastToDevelopers('telemetry:pulse', {
    reason,
    connectedSockets: getConnectedSocketCount(),
    ts: new Date().toISOString(),
  });
}

export function attachWebSocketHub(server: Server): WebSocketServer {
  if (wss) return wss;

  wss = new WebSocketServer({ server, path: '/ws/messenger' });

  wss.on('connection', (rawSocket) => {
    const ws = rawSocket as ManagedSocket;
    const socketId = makeSocketId();
    ws.isAlive = true;
    clients.set(socketId, ws);

    ws.on('pong', () => {
      ws.isAlive = true;
      if (ws.clientInfo) {
        ws.clientInfo.lastActivityAt = new Date().toISOString();
      }
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        const type = String(msg?.event || msg?.type || '');
        if (type === 'auth') {
          const email = normalizeEmail(msg?.email);
          if (!email) return;
          const now = new Date().toISOString();
          const role = String(msg?.role || 'Staff');
          const isDev = Boolean(
            msg?.isDev ||
              role.toLowerCase().includes('developer') ||
              role.toLowerCase().includes('super admin')
          );
          ws.clientInfo = {
            socketId,
            email,
            name: String(msg?.name || email),
            role,
            connectedAt: now,
            lastActivityAt: now,
            isDev,
          };
          sendToSocket(ws, 'auth:ok', {
            socketId,
            email,
            connectedSockets: getConnectedSocketCount(),
          });
          broadcastPresence();
          emitTelemetryPulse('ws_auth');
        } else if (type === 'ping') {
          ws.isAlive = true;
          if (ws.clientInfo) {
            ws.clientInfo.lastActivityAt = new Date().toISOString();
          }
          sendToSocket(ws, 'pong', { ts: new Date().toISOString() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      clients.delete(socketId);
      broadcastPresence();
      emitTelemetryPulse('ws_disconnect');
    });

    ws.on('error', () => {
      clients.delete(socketId);
    });
  });

  if (heartbeatInterval) clearInterval(heartbeatInterval);
  heartbeatInterval = setInterval(() => {
    for (const [id, ws] of clients.entries()) {
      if (ws.isAlive === false) {
        try {
          ws.terminate();
        } catch {
          // ignore
        }
        clients.delete(id);
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {
        clients.delete(id);
      }
    }
  }, 30000);

  return wss;
}
