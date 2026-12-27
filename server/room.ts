/**
 * A friendly room, for players whose computers can't connect directly (some home, school and phone networks don't
 * allow it): the host keeps a line open here, and whoever can't reach them comes in through us. We only pass
 * messages along, and look at none of them. One of these per room code; it sleeps while nobody says anything.
 *
 * First message: { host: secret } or { key } (what a returning guest was given earlier, or '').
 *   guest -> us: anything           -> host gets { from, d }
 *   host  -> us: { to, d }          -> that guest gets d;  { to, bye: 1 } = hang up on them
 *   host also hears { from, hi: key } when someone comes and { from, bye: 1 } when they go
 */
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './worker.ts';

interface Line {
  id: number; // 0 = hasn't said who they are yet
  host: string; // the host's secret ('' = a guest)
}
const MAX_LINES = 10;
const MAX_MESSAGE = 200_000;
const MAX_PER_SECOND = 400;

export class Room extends DurableObject<Env> {
  private rate = new WeakMap<WebSocket, { at: number; n: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking up
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_LINES) return new Response('Full', { status: 429 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id: 0, host: '' } satisfies Line);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE || this.tooFast(ws)) return ws.close(1008, 'Too much');
    const line = ws.deserializeAttachment() as Line;
    if (!line.id) return this.hello(ws, raw);
    if (!line.host) return this.toHost({ from: line.id, d: raw });
    const m = parse(raw);
    const guest = this.lines().find((l) => !l.host && l.id && l.id === m?.to)?.ws;
    if (!guest) return;
    if (m!.bye) guest.close(1000, 'Bye');
    else if (typeof m!.d === 'string') guest.send(m!.d);
  }

  webSocketClose(ws: WebSocket): void {
    const line = ws.deserializeAttachment() as Line;
    if (!line.id) return;
    if (!line.host) return this.toHost({ from: line.id, bye: 1 });
    if (!this.lines().some((l) => l.host && l.ws !== ws)) this.hangUp(); // (unless the host is already back)
  }

  private hello(ws: WebSocket, raw: string): void {
    const m = parse(raw);
    const host = this.lines().find((l) => l.host);
    if (typeof m?.host === 'string' && m.host.length >= 20) {
      if (host && host.host !== m.host) return ws.close(4003, 'Taken');
      // The host again, after a drop: the old line is dead, and everyone comes back over the new one.
      if (host) {
        this.hangUp();
        host.ws.serializeAttachment({ id: 0, host: '' } satisfies Line);
        host.ws.close(1000, 'Replaced');
      }
      ws.serializeAttachment({ id: 1, host: m.host } satisfies Line);
      return ws.send('{"ok":1}');
    }
    if (!host) return ws.close(4004, 'No room');
    const id = 2 + Math.floor(Math.random() * 1e9);
    ws.serializeAttachment({ id, host: '' } satisfies Line);
    ws.send('{"ok":1}');
    this.toHost({ from: id, hi: String(m?.key ?? '').slice(0, 60) });
  }

  private lines(): (Line & { ws: WebSocket })[] {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map((ws) => ({ ws, ...(ws.deserializeAttachment() as Line) }));
  }
  private toHost(m: object): void {
    this.lines().find((l) => l.host)?.ws.send(JSON.stringify(m));
  }
  private hangUp(): void {
    for (const l of this.lines()) if (!l.host && l.id) l.ws.close(1000, 'The host is gone');
  }
  private tooFast(ws: WebSocket): boolean {
    const r = this.rate.get(ws);
    const now = Date.now();
    if (!r || now - r.at > 1000) this.rate.set(ws, { at: now, n: 1 });
    else if (++r.n > MAX_PER_SECOND) return true;
    return false;
  }
}

function parse(raw: string): { host?: unknown; key?: unknown; to?: unknown; d?: unknown; bye?: unknown } | null {
  try {
    const m = JSON.parse(raw);
    return m && typeof m === 'object' ? m : null;
  } catch {
    return null;
  }
}
