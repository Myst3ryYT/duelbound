/**
 * The line to the server (see server/hub.ts). It's open the whole time someone is logged in, so friends can
 * see them and invite them; it also finds ranked matches and carries their results.
 * If it breaks it's opened again by itself, and a result that hasn't been answered yet is sent again.
 */
import type { FromServer, MatchReport, ToServer } from './serverProtocol.ts';
import { sessionToken } from './account.ts';

type Found = Extract<FromServer, { t: 'match' }>;
export type Invite = Extract<FromServer, { t: 'invite' }>;
export type Result = Extract<FromServer, { t: 'result' }>;

export class Matchmaker {
  /** Queueing since (seconds, performance clock), or null. */
  since: number | null = null;
  searching = 1;
  onMatch: (m: Found) => void = () => {};
  /** Thrown out. `lost` = that ended a search or a ranked match. */
  onDenied: (why: string, lost: boolean) => void = () => {};
  onFriends: () => void = () => {};
  onProfile: () => void = () => {};
  onInvite: (i: Invite) => void = () => {};
  onUninvite: (name: string) => void = () => {};
  onLocked: (seconds: number) => void = () => {};
  onNotice: (text: string) => void = () => {};
  /** For the running match. */
  onResult: (r: Result) => void = () => {};
  onClaim: () => void = () => {};
  onRelay: (d: string) => void = () => {};

  private ws: WebSocket | null = null;
  private ready = false;
  private wanted = false; // someone is logged in
  private isBusy = false;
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
  get connected(): boolean {
    return this.ready;
  }

  /** Someone logged in (open the line) or out (close it). */
  online(yes: boolean): void {
    if (yes === this.wanted) return;
    this.wanted = yes;
    if (yes) this.open();
    else {
      this.since = null;
      this.match = null;
      this.close();
    }
  }

  queue(): void {
    if (this.match) this.finish();
    this.since = performance.now() / 1000;
    this.searching = 1;
    this.wanted = true;
    this.open();
    this.send({ t: 'queue' });
  }

  cancel(): void {
    if (this.since === null) return;
    this.since = null;
    this.send({ t: 'cancel' });
  }

  /** In a match, or not: friends see that. */
  busy(on: boolean): void {
    if (on === this.isBusy) return;
    this.isBusy = on;
    this.send({ t: 'busy', on });
  }
  invite(to: string, code: string, team: boolean): void {
    this.send({ t: 'invite', to, code, team });
  }
  uninvite(): void {
    this.send({ t: 'uninvite' });
  }

  started(): void {
    this.tellForSure({ t: 'started', id: this.match! });
  }
  report(r: MatchReport): void {
    this.tellForSure({ t: 'report', id: this.match!, r });
  }
  /** `mine` = walking out on purpose. */
  quit(mine: boolean): void {
    this.tellForSure({ t: 'quit', id: this.match!, mine });
  }
  relay(d: string): void {
    if (this.match) this.send({ t: 'relay', id: this.match, d });
  }

  /** Done with this match. */
  finish(): void {
    this.match = null;
    this.again = [];
    this.onResult = this.onClaim = this.onRelay = () => {};
  }

  private tellForSure(m: ToServer): void {
    if (!this.match) return;
    this.again.push(m);
    this.send(m);
  }

  private send(m: ToServer): void {
    if (this.ready) this.ws!.send(JSON.stringify(m));
  }

  private tries = 0;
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
      // Try again soon in a match or the queue; otherwise slower and slower.
      const hurry = this.since !== null || this.match;
      const pause = hurry ? 1000 : Math.min(60_000, 2000 * 2 ** this.tries++);
      setTimeout(() => this.wanted && this.open(), pause + Math.random() * 1500);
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
        this.tries = 0;
        if (this.isBusy) this.send({ t: 'busy', on: true });
        if (this.since !== null) this.send({ t: 'queue' });
        for (const a of this.again) this.send(a);
        this.onFriends();
        return;
      case 'denied': {
        const lost = this.since !== null || this.match !== null;
        this.since = null;
        this.match = null;
        this.wanted = false;
        this.close();
        this.onDenied(m.why, lost);
        return;
      }
      case 'queue':
        this.searching = m.searching;
        return;
      case 'match':
        this.since = null;
        this.match = m.id;
        this.again = [];
        this.onMatch(m);
        return;
      case 'locked':
        this.since = null;
        return this.onLocked(m.seconds);
      case 'friends':
        return this.onFriends();
      case 'profile':
        return this.onProfile();
      case 'invite':
        return this.onInvite(m);
      case 'uninvite':
        return this.onUninvite(m.name);
      case 'notice':
        return this.onNotice(m.text);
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
