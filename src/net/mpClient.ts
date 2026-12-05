import type { MpClientMsg, MpServerMsg } from '../types/multiplayer';

type MsgListener = (msg: MpServerMsg) => void;
type StatusListener = (connected: boolean) => void;

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private connectingPromise: Promise<void> | null = null;
  private listeners = new Set<MsgListener>();
  private statusListeners = new Set<StatusListener>();
  private heartbeatTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private lastActivityAt = 0;
  private manualClose = false;
  private keepAlive = false;
  private _connected = false;

  public get connected(): boolean {
    return this._connected;
  }

  public setKeepAlive(active: boolean) {
    this.keepAlive = active;
    if (!active) {
      this.clearReconnectTimer();
      this.reconnectAttempt = 0;
    } else if (!this._connected && !this.connectingPromise && !this.manualClose) {
      this.scheduleReconnect(150);
    }
  }

  public subscribe(listener: MsgListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this._connected);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setConnected(val: boolean) {
    if (this._connected === val) return;
    this._connected = val;
    for (const l of this.statusListeners) {
      try {
        l(val);
      } catch (err) {
        console.error('[mpClient] status listener error:', err);
      }
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(explicitDelayMs?: number) {
    if (!this.keepAlive || this.manualClose) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    if (this.reconnectTimer !== null || this.connectingPromise) return;

    const backoff = [450, 900, 1800, 3000, 5000];
    const delay =
      explicitDelayMs ?? backoff[Math.min(this.reconnectAttempt, backoff.length - 1)];
    this.reconnectAttempt++;

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.keepAlive || this.manualClose) return;
      void this.ensureConnected().catch(() => {
        if (this.keepAlive && !this.manualClose) {
          this.scheduleReconnect();
        }
      });
    }, delay);
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      const sock = this.ws;
      if (!sock || sock.readyState !== WebSocket.OPEN) return;
      if (this.lastActivityAt > 0 && Date.now() - this.lastActivityAt > 24_000) {
        // Stale half-open connection — tear down and trigger reconnect
        try {
          sock.close();
        } catch {
          // Ignore
        }
        return;
      }
      try {
        sock.send(JSON.stringify({ type: 'ping' }));
      } catch {
        // Handled by socket close/error
      }
    }, 10_000);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  public ensureConnected(): Promise<void> {
    this.manualClose = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    this.clearReconnectTimer();

    this.connectingPromise = new Promise<void>((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${proto}://${window.location.host}/ws`;
      let socket: WebSocket;
      try {
        socket = new WebSocket(url);
      } catch (err) {
        this.connectingPromise = null;
        reject(err instanceof Error ? err : new Error('WebSocket failed to initialize'));
        return;
      }
      this.ws = socket;

      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.connectingPromise = null;
          this.setConnected(false);
          try {
            socket.close();
          } catch {
            // Ignore
          }
          if (this.ws === socket) {
            this.ws = null;
          }
          if (this.keepAlive && !this.manualClose) {
            this.scheduleReconnect();
          }
          reject(new Error('WebSocket connection timed out'));
        }
      }, 8_000);

      socket.onopen = () => {
        window.clearTimeout(timeoutId);
        this.lastActivityAt = Date.now();
        this.reconnectAttempt = 0;
        this.connectingPromise = null;
        this.startHeartbeat();
        this.setConnected(true);
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      socket.onmessage = (evt) => {
        this.lastActivityAt = Date.now();
        let parsed: MpServerMsg;
        try {
          parsed = JSON.parse(String(evt.data)) as MpServerMsg;
        } catch {
          return;
        }
        if (!parsed || parsed.type === 'pong') return;
        for (const listener of this.listeners) {
          try {
            listener(parsed);
          } catch (err) {
            console.error('[mpClient] listener error:', err);
          }
        }
      };

      socket.onerror = () => {
        window.clearTimeout(timeoutId);
        this.stopHeartbeat();
        this.setConnected(false);
        this.connectingPromise = null;
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket connection failed'));
        }
        if (this.keepAlive && !this.manualClose) {
          this.scheduleReconnect();
        }
      };

      socket.onclose = () => {
        window.clearTimeout(timeoutId);
        this.stopHeartbeat();
        this.setConnected(false);
        this.connectingPromise = null;
        if (this.ws === socket) {
          this.ws = null;
        }
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket closed before opening'));
        }
        if (this.keepAlive && !this.manualClose) {
          this.scheduleReconnect();
        }
      };
    });

    return this.connectingPromise;
  }

  public async send(msg: MpClientMsg): Promise<void> {
    await this.ensureConnected();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public sendImmediate(msg: MpClientMsg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
        return;
      } catch {
        // Fallback below
      }
    }
    if (msg.type !== 'player:state') {
      void this.send(msg).catch(() => {});
    } else if (this.keepAlive && !this.manualClose) {
      this.scheduleReconnect(100);
    }
  }

  public disconnect() {
    this.manualClose = true;
    this.keepAlive = false;
    this.clearReconnectTimer();
    this.stopHeartbeat();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.connectingPromise = null;
    this.setConnected(false);
  }
}

export const mpClient = new MultiplayerClient();
