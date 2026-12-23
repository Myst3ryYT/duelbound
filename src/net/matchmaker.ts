/**
 * The line to the server while looking for a ranked match or playing one (see server/hub.ts).
 * If it breaks it's opened again by itself, and a result that hasn't been answered yet is sent again.
 */
import type { FromServer, MatchReport, ToServer } from './serverProtocol.ts';
import { sessionToken } from './account.ts';

type Found = Extract<FromServer, { t: 'match' }>;
export type Result = Extract<FromServer, { t: 'result' }>;

export class Matchmaker {
  /** Queueing since (seconds, performance clock), or null. */
  since: number | null = null;
  searching = 1;
  onMatch: (m: Found) => void = () => {};
  onDenied: (why: string) => void = () => {};
  /** For the running match. */
  onResult: (r: Result) => void = () => {};
  onClaim: () => void = () => {};
  onRelay: (d: string) => void = () => {};

  private ws: WebSocket | null = null;
  private ready = false;
  private match: string | null = null; // the match we're in
  private again: ToServer[] = []; // repeat these if the line had to be opened again
  private timer: number | null = null;
  private build: string;

  constructor(build: string) {
    this.build = build;
  }

  get queueing(): boolean {
    return this.since !== null;
  }

  queue(): void {
    if (this.match) this.finish();
    this.since = performance.now() / 1000;
    this.searching = 1;
    this.open();
    this.send({ t: 'queue' });
  }

  cancel(): void {
    if (this.since === null) return;
    this.since = null;
    this.send({ t: 'cancel' });
    this.close();
  }

  started(): void {
    this.tellForSure({ t: 'started', id: this.match! });
  }
  report(r: MatchReport): void {
    this.tellForSure({ t: 'report', id: this.match!, r });
  }
  quit(): void {
    this.tellForSure({ t: 'quit', id: this.match! });
  }
  relay(d: string): void {
    if (this.match) this.send({ t: 'relay', id: this.match, d });
  }

  /** Done with this match. */
  finish(): void {
    this.match = null;
    this.again = [];
    this.onResult = this.onClaim = this.onRelay = () => {};
    // (a moment later, so a last message still gets out)
    setTimeout(() => this.since === null && !this.match && this.close(), 300);
  }

  private tellForSure(m: ToServer): void {
    if (!this.match) return;
    this.again.push(m);
    this.send(m);
  }

  private send(m: ToServer): void {
    if (this.ready) this.ws!.send(JSON.stringify(m));
  }

  private open(): void {
    if (this.ws) return;
    const url = new URL('/api/play', window.location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: sessionToken(), v: this.build } satisfies ToServer));
    ws.onmessage = (e) => e.data !== 'pong' && ws === this.ws && this.receive(JSON.parse(String(e.data)) as FromServer);
    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.close();
      if (this.since !== null || this.match) setTimeout(() => (this.since !== null || this.match) && this.open(), 1000 + Math.random() * 1500);
    };
    this.timer = window.setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 25_000); // so nothing in between closes a quiet line
  }

  private close(): void {
    const ws = this.ws;
    this.ws = null;
    this.ready = false;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    ws?.close();
  }

  private receive(m: FromServer): void {
    switch (m.t) {
      case 'me':
        this.ready = true;
        if (this.since !== null) this.send({ t: 'queue' });
        for (const a of this.again) this.send(a);
        return;
      case 'denied':
        this.since = null;
        this.match = null;
        this.close();
        this.onDenied(m.why);
        return;
      case 'queue':
        this.searching = m.searching;
        return;
      case 'match':
        this.since = null;
        this.match = m.id;
        this.again = [];
        this.onMatch(m);
        return;
      case 'claim':
        if (m.id === this.match) this.onClaim();
        return;
      case 'relay':
        if (m.id === this.match) this.onRelay(m.d);
        return;
      case 'result':
        if (m.id !== this.match) return;
        this.again = [];
        this.onResult(m);
        return;
    }
  }
}
