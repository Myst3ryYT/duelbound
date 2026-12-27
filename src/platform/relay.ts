/**
 * PLATFORM LAYER: playing through our own server, for when two computers can't connect directly.
 * RelayLink is one such connection. RelayHost / joinRelay are for friendly rooms (server/room.ts);
 * ranked matches go through the matchmaker's line (game/RankedGame.ts).
 */
import type { NetLink } from './peer.ts';

export class RelayLink implements NetLink {
  open = true;
  onMessage: (msg: unknown, fast: boolean) => void = () => {};
  onClose: () => void = () => {};
  private odd = false;

  /** `out` sends something to the other player, `bye` hangs up. */
  constructor(private out: (d: string) => void, private bye: () => void = () => {}) {}

  send(msg: unknown): void {
    if (this.open) this.out(JSON.stringify(msg));
  }
  sendFast(msg: unknown): void {
    this.odd = !this.odd;
    if (this.odd || (msg as { t?: string }).t !== 'i') this.send(msg); // half as often is plenty: every packet repeats the last one
  }
  receive(d: string): void {
    if (!this.open) return;
    let m: unknown;
    try {
      m = JSON.parse(d);
    } catch {
      return; // garbled
    }
    this.onMessage(m, false);
  }
  close(): void {
    if (!this.open) return;
    this.open = false;
    this.bye();
  }
  /** The other end is gone. */
  lost(): void {
    if (!this.open) return;
    this.open = false;
    this.onClose();
  }
}

const KEEP_ALIVE = 25_000;

function openLine(code: string, hello: object): WebSocket {
  const url = new URL(`/api/room/${code}`, window.location.href);
  url.protocol = url.protocol.replace('http', 'ws');
  const ws = new WebSocket(url);
  ws.addEventListener('open', () => ws.send(JSON.stringify(hello)));
  const timer = window.setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), KEEP_ALIVE); // so nothing in between closes a quiet line
  ws.addEventListener('close', () => clearInterval(timer));
  return ws;
}

/** The host's line to the server. It comes back by itself after a drop. */
export class RelayHost {
  private ws: WebSocket | null = null;
  private links = new Map<number, RelayLink>();
  private closed = false;
  private secret = crypto.randomUUID();
  private tries = 0;

  /** `ready` hears once whether the code is ours (false = someone else has it, or there's no server). */
  constructor(private code: string, private onGuest: (link: NetLink, key: string) => void, private ready: (ok: boolean) => void = () => {}) {
    this.open();
  }

  private open(): void {
    if (this.closed) return;
    const ws = openLine(this.code, { host: this.secret });
    this.ws = ws;
    ws.onmessage = (e) => e.data !== 'pong' && this.receive(JSON.parse(String(e.data)));
    ws.onclose = () => {
      this.ready(false);
      const links = [...this.links.values()];
      this.links.clear();
      for (const l of links) l.lost();
      setTimeout(() => this.open(), Math.min(30_000, 500 * 2 ** this.tries++));
    };
  }

  private receive(m: { ok?: number; from: number; hi?: string; d?: string; bye?: number }): void {
    if (m.ok) {
      this.tries = 0;
      this.ready(true);
    }
    else if (m.hi !== undefined) {
      const send = (x: object) => this.ws?.readyState === WebSocket.OPEN && this.ws.send(JSON.stringify({ to: m.from, ...x }));
      const link = new RelayLink((d) => send({ d }), () => {
        this.links.delete(m.from);
        send({ bye: 1 });
      });
      this.links.set(m.from, link);
      this.onGuest(link, m.hi);
    } else if (m.bye) {
      const link = this.links.get(m.from);
      this.links.delete(m.from);
      link?.lost();
    } else if (m.d) this.links.get(m.from)?.receive(m.d);
  }

  close(): void {
    this.closed = true;
    this.ws?.close();
  }
}

/** Open a room on the server. `wait` = only once we're sure it's ours (null = it isn't; try another code). */
export function openRelay(code: string, onGuest: (link: NetLink, key: string) => void, wait: boolean): Promise<RelayHost | null> {
  return new Promise((done) => {
    const host: RelayHost = new RelayHost(code, onGuest, (ok) => {
      if (!ok && wait) host.close();
      if (wait) done(ok ? host : null);
      wait = false; // (only the first answer counts)
    });
    if (!wait) done(host);
  });
}

/** Into a friend's room, through the server. */
export function joinRelay(code: string, key: string, timeoutMs: number): Promise<NetLink> {
  return new Promise((done, fail) => {
    const ws = openLine(code, { key });
    const link = new RelayLink((d) => ws.readyState === WebSocket.OPEN && ws.send(d), () => ws.close());
    const timer = window.setTimeout(() => ws.close(), timeoutMs);
    let first = true;
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      if (!first) return link.receive(String(e.data));
      first = false; // ("you're in")
      clearTimeout(timer);
      done(link);
    };
    ws.onclose = (e) => {
      clearTimeout(timer);
      fail(new Error(e.code === 4004 ? 'No room with that code. Check the code and try again.' : 'Could not connect to that room. Please try again.')); // (does nothing if we were in)
      link.lost();
    };
  });
}
