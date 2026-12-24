/**
 * CREDORA — Shared Real-Time Client (WebSocket + automatic SSE HTTP fallback)
 *
 * Opens ONE resilient real-time push connection per browser tab:
 *   1. Tries WebSocket (`/ws/messenger`) first.
 *   2. If the proxy / iframe blocks or drops WebSockets (or doesn't open within 2.5s),
 *      automatically switches to real-time HTTP Server-Sent Events (`/api/realtime/stream`),
 *      so live updates, push notifications, presence, and Developer Observability stay Live.
 */

type WsHandler = (payload: any) => void;

interface AuthIdentity {
  email: string;
  name: string;
  role: string;
  isDev: boolean;
}

class RealtimeClient {
  private ws: WebSocket | null = null;
  private sse: EventSource | null = null;
  private wsFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Map<string, Set<WsHandler>>();
  private identity: AuthIdentity | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private intentionalClose = false;
  public isConnected = false;
  public transport: 'ws' | 'sse' | 'none' = 'none';

  public connect(identity: AuthIdentity): void {
    const cleanEmail = (identity.email || '').trim().toLowerCase();
    if (!cleanEmail) return;

    const changed =
      !this.identity ||
      this.identity.email !== cleanEmail ||
      this.identity.isDev !== identity.isDev;

    this.identity = { ...identity, email: cleanEmail };
    this.intentionalClose = false;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (changed) this.sendAuth();
      return;
    }
    if (this.sse && this.sse.readyState === EventSource.OPEN && !changed) {
      return;
    }
    if (changed) {
      this.closeTransports();
    }
    if (!this.ws && !this.sse) {
      this.openSocket();
    }
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.identity = null;
    this.isConnected = false;
    this.transport = 'none';
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.closeTransports();
    this.emitLocal('connection:state', { connected: false, transport: 'none' });
  }

  public on(event: string, handler: WsHandler): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  private closeTransports(): void {
    if (this.wsFallbackTimer) {
      clearTimeout(this.wsFallbackTimer);
      this.wsFallbackTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.sse) {
      try {
        this.sse.close();
      } catch {
        // ignore
      }
      this.sse = null;
    }
  }

  private emitLocal(event: string, payload: any): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  private sendAuth(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.identity) return;
    try {
      this.ws.send(JSON.stringify({ event: 'auth', ...this.identity }));
    } catch {
      // ignore
    }
  }

  private openSocket(): void {
    if (typeof window === 'undefined' || !this.identity) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/messenger`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      // If WebSocket upgrade is blocked by proxy/iframe, switch to real-time SSE over HTTPS
      if (this.wsFallbackTimer) clearTimeout(this.wsFallbackTimer);
      this.wsFallbackTimer = setTimeout(() => {
        if (this.ws && this.ws.readyState !== WebSocket.OPEN && !this.intentionalClose) {
          this.closeTransports();
          this.openSse();
        }
      }, 2500);

      ws.onopen = () => {
        if (this.wsFallbackTimer) {
          clearTimeout(this.wsFallbackTimer);
          this.wsFallbackTimer = null;
        }
        this.isConnected = true;
        this.transport = 'ws';
        this.reconnectAttempts = 0;
        this.sendAuth();
        this.emitLocal('connection:state', { connected: true, transport: 'ws' });
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data || '{}'));
          if (parsed?.event) {
            this.emitLocal(parsed.event, parsed.payload);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (this.wsFallbackTimer) {
          clearTimeout(this.wsFallbackTimer);
          this.wsFallbackTimer = null;
        }
        this.ws = null;
        if (!this.intentionalClose && this.identity) {
          // Immediately fall back to SSE stream instead of hanging on "Connecting..."
          this.openSse();
        }
      };

      ws.onerror = () => {
        // onclose triggers SSE fallback
      };
    } catch {
      this.openSse();
    }
  }

  private openSse(): void {
    if (typeof window === 'undefined' || !this.identity || this.intentionalClose) return;
    if (this.sse) return;

    const params = new URLSearchParams({
      email: this.identity.email,
      name: this.identity.name,
      role: this.identity.role,
      isDev: String(Boolean(this.identity.isDev)),
    });
    const url = `/api/realtime/stream?${params.toString()}`;

    try {
      const es = new EventSource(url);
      this.sse = es;

      es.onopen = () => {
        this.isConnected = true;
        this.transport = 'sse';
        this.reconnectAttempts = 0;
        this.emitLocal('connection:state', { connected: true, transport: 'sse' });
      };

      es.onmessage = (evt) => {
        if (!this.isConnected) {
          this.isConnected = true;
          this.transport = 'sse';
          this.emitLocal('connection:state', { connected: true, transport: 'sse' });
        }
        try {
          const parsed = JSON.parse(String(evt.data || '{}'));
          if (parsed?.event) {
            this.emitLocal(parsed.event, parsed.payload);
          }
        } catch {
          // ignore
        }
      };

      es.onerror = () => {
        this.isConnected = false;
        this.transport = 'none';
        this.emitLocal('connection:state', { connected: false, transport: 'none' });
        // EventSource auto-reconnects; only replace if CLOSED
        if (es.readyState === EventSource.CLOSED) {
          this.sse = null;
          this.scheduleReconnect();
        }
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.intentionalClose) return;
    const delay = Math.min(12000, 1500 * Math.pow(1.5, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionalClose && this.identity) {
        this.openSse();
      }
    }, delay);
  }
}

export const realtimeClient = new RealtimeClient();
