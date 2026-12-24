/**
 * CREDORA — Shared Real-Time WebSocket Client
 *
 * Single resilient WebSocket connection per browser tab to `/ws/messenger`.
 * Features:
 *   • Automatic reconnect with exponential backoff
 *   • Authenticates current logged-in user for presence & targeted push delivery
 *   • Event-bus subscriptions for Messenger, NotificationDrawer, Header & Dev Observability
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
  private listeners = new Map<string, Set<WsHandler>>();
  private identity: AuthIdentity | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private intentionalClose = false;
  public isConnected = false;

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
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }
    this.openSocket();
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.identity = null;
    this.isConnected = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.emitLocal('connection:state', { connected: false });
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
    if (typeof window === 'undefined') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/messenger`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.sendAuth();
        this.emitLocal('connection:state', { connected: true });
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
        this.isConnected = false;
        this.ws = null;
        this.emitLocal('connection:state', { connected: false });
        if (!this.intentionalClose && this.identity) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        // Let onclose handle reconnect
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.intentionalClose) return;
    const delay = Math.min(15000, 1200 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionalClose && this.identity) {
        this.openSocket();
      }
    }, delay);
  }
}

export const realtimeClient = new RealtimeClient();
