/**
 * ROLLBACK NETCODE. Both computers run the whole game themselves and only send each other their inputs.
 *
 * - Your own inputs work (almost) straight away: nobody waits for the other computer.
 * - The other player's newest inputs haven't arrived yet, so we GUESS them: they're still doing what
 *   they did last. That's right most of the time.
 * - When the real inputs arrive and the guess was wrong, we go back to the moment it went wrong and
 *   quickly replay everything up to now with the real ones. That takes well under a millisecond.
 *
 * Words used here:
 *   tick       one step of the simulation (60 a second)
 *   confirmed  the real inputs of both players are known, so this can't change any more
 *   delay      our own inputs count this many ticks later, which hides most wrong guesses
 *
 * This only works because the simulation gives exactly the same result on both computers (see sim/dmath.ts).
 * To be sure, both compare checksums of the confirmed game twice a second (this also catches cheaters).
 * With more than two players everyone is connected to the host only, who passes everybody's inputs on. So a
 * `Link` (a connection) can carry the inputs of several players. The host also plays for bots.
 * No browser code here, so it can be tested without a window (tools/net/test.ts).
 */
import type { Tuning } from '../config/tuning.ts';
import { BUTTONS, emptyInput, type GameEvent, type PlayerInput, type World } from '../sim/types.ts';
import { copy } from '../sim/copy.ts';
import { stepWorld } from '../sim/world.ts';

/** One player's input for one tick: which keys, and where they aim (whole numbers, so both sides use the same). */
export type NetInput = [keys: number, aimX: number, aimY: number];

/** Sent every tick. Repeats every input the other side hasn't confirmed, so lost packets don't matter. */
export interface InputPacket {
  t: 'i';
  m: number; // which match this belongs to
  k: number[]; // for each player I tell you about: tick of the first input in `d`
  d: number[][]; // their inputs, three numbers each (see NetInput)
  a: number[]; // for each player you tell me about: how many of their inputs I have
  n: number; // the tick I'm at
  v: number; // how many ticks I seem to be ahead of you
  c: [tick: number, sum: number]; // my newest checksum
}

/** One connection: whose inputs come in over it, and whose we send. (Fighter ids, in the same order on both sides.) */
export interface LinkPlayers {
  from: number[];
  to: number[];
}

/** What we keep track of for one connection. */
interface Link extends LinkPlayers {
  acked: number[]; // how many inputs of each `to` they have
  sums: Map<number, number>; // their checksums, by tick
  ahead: number; // smoothed: how far ahead of them we seem to be...
  theirAhead: number; // ...and how far ahead of us they say they are
  checkFrom: number; // checksums before this tick don't count any more
  desynced: boolean;
}

/** One player's inputs. */
interface Lane {
  id: number;
  local: boolean; // played on this computer
  inputs: NetInput[];
  guessed: NetInput[]; // what we used for them, by tick
}

const MAX_GUESS = 14; // never run further than this ahead of the other player's real inputs (then we wait)
const KEEP = 128; // how many past states to keep
const CHECK_EVERY = 30; // ticks between checksums
const MAX_SEND = 90; // inputs per packet at most
/** Don't play these on a guess: they wait until they're certain (a few hundredths of a second). */
const CERTAIN_ONLY = new Set(['round_win', 'round_tie', 'match_win']);

export function packInput(i: PlayerInput): NetInput {
  let keys = Math.sign(i.moveX) + 1 + (Math.sign(i.moveY) + 1) * 4;
  BUTTONS.forEach((b, n) => (keys += i.buttons[b] ? 16 << n : 0));
  const whole = (v: number) => (Number.isFinite(v) ? Math.round(Math.max(-9999, Math.min(9999, v))) : 0);
  return [keys, whole(i.aimX), whole(i.aimY)];
}

function unpackInput(n: NetInput): PlayerInput {
  const i = emptyInput();
  i.moveX = Math.min(1, (n[0] & 3) - 1);
  i.moveY = Math.min(1, ((n[0] >> 2) & 3) - 1);
  i.aimX = n[1];
  i.aimY = n[2];
  BUTTONS.forEach((b, k) => (i.buttons[b] = (n[0] & (16 << k)) !== 0));
  return i;
}

const STILL: NetInput = [5, 0, 0]; // no keys

const same = (a: NetInput, b: NetInput) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** A short number that's (almost surely) different if anything at all in the world is different. */
export function checksum(w: World): number {
  const text = JSON.stringify([w.tick, w.nextId, w.fighters, w.projectiles, w.placeables, w.objects, w.zones, w.match, w.stage]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export class Rollback {
  /** The game right now, as well as we can guess it. */
  world: World;
  /** Everything before this tick is certain. */
  confirmed = 0;
  /** How many ticks the last correction went back (for the network overlay). */
  lastRollback = 0;

  /** Something happened that should be heard or seen. Each thing is only reported once. */
  onEvents: (events: GameEvent[], world: World) => void = () => {};

  private lanes: Lane[];
  private links: Link[];
  private saves: (World | undefined)[] = []; // the world just before each tick (index = tick % KEEP)
  private redoFrom = Infinity; // earliest tick that was guessed wrong
  private played: { tick: number; key: string }[] = []; // recently reported events
  private held = new Map<number, { events: GameEvent[]; world: World }>(); // waiting to be certain
  private sums = new Map<number, number>(); // our checksums, by tick
  private newestSum: [number, number] = [0, 0];
  private pendingState: World | null = null;

  readonly delay: number;
  private tuning: Tuning;
  private myId: number;
  private matchNo: number;

  /** `others` = the other player's id, or every connection we have. Whoever comes in over none of them is played here (bots). */
  constructor(world: World, tuning: Tuning, myId: number, others: number | LinkPlayers[], delay: number, matchNo = 0) {
    this.world = world;
    this.tuning = tuning;
    this.myId = myId;
    this.delay = delay;
    this.matchNo = matchNo;
    const links = typeof others === 'number' ? [{ from: [others], to: [myId] }] : others;
    this.links = links.map((l) => ({ ...l, acked: l.to.map(() => 0), sums: new Map(), ahead: 0, theirAhead: 0, checkFrom: 0, desynced: false }));
    this.lanes = world.fighters.map(({ id }) => {
      const local = !links.some((l) => l.from.includes(id));
      return { id, local, guessed: [], inputs: local ? Array.from({ length: delay }, () => STILL) : [] };
    });
    if (world.tick !== 0) throw new Error('Rollback needs a fresh world');
  }

  get tick(): number {
    return this.world.tick;
  }

  /** How many inputs we have of the player we have the fewest of. */
  private get known(): number {
    return Math.min(...this.lanes.map((l) => (l.local ? Infinity : l.inputs.length)), this.tick);
  }

  /** Too far ahead of somebody's inputs: we have to wait for them. */
  get waiting(): boolean {
    return this.tick - this.known >= MAX_GUESS;
  }

  /** The checksums didn't match at some point: the two games are no longer the same. */
  get desynced(): boolean {
    return this.links.some((l) => l.desynced);
  }
  /** Is it this connection's game that's different? */
  isDesynced(link: number): boolean {
    return this.links[link].desynced;
  }

  /** Run a bit slower when we're ahead of the other computers, and a bit faster when behind, so both guess equally little. */
  get speed(): number {
    if (!this.links.length) return 1;
    const off = this.links.reduce((sum, l) => sum + (l.ahead - l.theirAhead) / 2, 0) / this.links.length;
    if (Math.abs(off) < 0.6) return 1;
    return 1 - Math.max(-0.3, Math.min(0.3, off * (Math.abs(off) > 6 ? 0.05 : 0.015)));
  }

  /** The certain state of the game (a few ticks ago). */
  get certain(): World {
    return this.confirmed >= this.tick ? this.world : (this.saves[this.confirmed % KEEP] ?? this.world);
  }

  /** The state one tick ago, to draw smoothly in between. */
  get before(): World {
    return this.saves[(this.tick - 1) % KEEP] ?? this.world;
  }

  /** Move the game one tick on, using this input of ours (and what the bots we play for do). Check `waiting` first. */
  advance(input: PlayerInput, bots?: Map<number, PlayerInput>): void {
    for (const l of this.lanes) {
      if (!l.local || l.inputs.length > this.tick + this.delay) continue;
      const i = l.id === this.myId ? input : bots?.get(l.id);
      l.inputs.push(i ? packInput(i) : STILL);
    }
    this.simulate();
    this.settle();
  }

  /** Go back and replay, if something was guessed wrong. */
  correct(): void {
    this.adoptState();
    if (this.redoFrom >= this.tick) {
      this.redoFrom = Infinity;
      return this.settle();
    }
    const now = this.tick;
    this.lastRollback = now - this.redoFrom;
    this.world = this.saves[this.redoFrom % KEEP]!;
    this.redoFrom = Infinity;
    while (this.world.tick < now) this.simulate();
    this.settle();
  }

  private simulate(): void {
    const t = this.world.tick;
    const inputs = new Map<number, PlayerInput>();
    for (const l of this.lanes) {
      l.guessed[t] = l.inputs[t] ?? l.inputs[l.inputs.length - 1] ?? STILL;
      inputs.set(l.id, unpackInput(l.guessed[t]));
    }
    this.saves[t % KEEP] = copy(this.world);
    stepWorld(this.world, inputs, this.tuning);
    this.report(t);
  }

  /** Work out what's certain by now. */
  private settle(): void {
    const upTo = this.known;
    while (this.confirmed < upTo) {
      const h = this.held.get(this.confirmed);
      if (h) {
        this.held.delete(this.confirmed);
        this.onEvents(h.events, h.world);
      }
      this.confirmed++;
      if (this.confirmed % CHECK_EVERY === 0) {
        const sum = checksum(this.certain);
        this.newestSum = [this.confirmed, sum];
        this.sums.set(this.confirmed, sum);
        this.sums.delete(this.confirmed - CHECK_EVERY * 20);
        for (const l of this.links) this.compare(l, this.confirmed);
      }
    }
  }

  private compare(l: Link, tick: number): void {
    const a = this.sums.get(tick);
    const b = l.sums.get(tick);
    if (a === undefined || b === undefined) return;
    l.sums.delete(tick);
    if (a !== b && tick >= l.checkFrom) l.desynced = true;
  }

  /** Report this tick's events, except the ones already reported before a correction. */
  private report(tick: number): void {
    const fresh: GameEvent[] = [];
    const hold: GameEvent[] = [];
    this.played = this.played.filter((p) => p.tick > tick - 60);
    const spare = this.played.slice();
    for (const e of this.world.events) {
      const ko = e.type === 'damage' && this.world.fighters.some((f) => f.id === e.targetId && f.hp <= 0);
      if (ko || (e.type === 'sound' && CERTAIN_ONLY.has(e.sound))) {
        hold.push(e);
        continue;
      }
      const key = eventKey(e);
      // The replay may put the same thing a few ticks earlier or later.
      let best = -1;
      spare.forEach((p, i) => {
        if (p.key === key && Math.abs(p.tick - tick) <= 8 && (best < 0 || Math.abs(p.tick - tick) < Math.abs(spare[best].tick - tick))) best = i;
      });
      if (best >= 0 && (tick < this.newest || spare[best].tick === tick)) {
        spare.splice(best, 1);
        continue;
      }
      fresh.push(e);
      this.played.push({ tick, key });
    }
    this.newest = Math.max(this.newest, tick + 1);
    if (hold.length) this.held.set(tick, { events: hold, world: copy(this.world) });
    else this.held.delete(tick);
    if (fresh.length) this.onEvents(fresh, this.world);
  }
  private newest = 0; // first tick that has never been simulated

  // ------------------------------------------------------------- network ----

  private lane(id: number): Lane {
    return this.lanes.find((l) => l.id === id)!;
  }

  /** What to send over this connection now. */
  packet(link = 0): InputPacket {
    const l = this.links[link];
    const from = l.to.map((id, i) => Math.min(l.acked[i], this.lane(id).inputs.length));
    return { t: 'i', m: this.matchNo, k: from, d: l.to.map((id, i) => this.lane(id).inputs.slice(from[i], from[i] + MAX_SEND).flat()), a: l.from.map((id) => this.lane(id).inputs.length), n: this.tick, v: Math.round(l.ahead * 10) / 10, c: this.newestSum };
  }

  /** Someone isn't coming back: from now on they're played here (by a bot). Their connection is no longer used. */
  takeOver(link: number, id: number): void {
    const l = this.lane(id);
    l.local = true;
    const last = l.inputs[l.inputs.length - 1] ?? STILL;
    while (l.inputs.length < this.tick + this.delay) {
      const t = l.inputs.push(last) - 1;
      if (t < this.tick && !same(last, l.guessed[t])) this.redoFrom = Math.min(this.redoFrom, t);
    }
    // (Kept, so the others keep their numbers, but it no longer counts for anything.)
    Object.assign(this.links[link], { from: [], ahead: 0, theirAhead: 0, desynced: false, checkFrom: Infinity });
  }

  /** A packet arrived. Anything odd in it is ignored. */
  receive(p: InputPacket, link = 0): void {
    const l = this.links[link];
    if (!l || p.m !== this.matchNo || ![p.k, p.d, p.a, p.c].every(Array.isArray)) return;
    if (p.k.length !== l.from.length || p.d.length !== l.from.length || p.a.length !== l.to.length || !l.from.length) return;
    if (!p.d.every((d) => Array.isArray(d) && d.length <= MAX_SEND * 3 && d.length % 3 === 0)) return;
    if (![p.n, p.v, ...p.k, ...p.a, ...p.c, ...p.d.flat()].every((n) => typeof n === 'number' && Number.isFinite(n))) return;
    l.to.forEach((id, i) => p.a[i] > l.acked[i] && p.a[i] <= this.lane(id).inputs.length && (l.acked[i] = p.a[i]));
    l.from.forEach((id, i) => this.take(this.lane(id), p.k[i], p.d[i]));
    l.ahead += (this.tick - p.n - l.ahead) * 0.05;
    l.theirAhead = p.v;
    if (p.c[0] > 0 && !l.sums.has(p.c[0]) && p.c[0] >= this.newestSum[0] - CHECK_EVERY * 19) {
      l.sums.set(p.c[0], p.c[1]);
      if (l.sums.size > 40) l.sums.delete(l.sums.keys().next().value!);
      this.compare(l, p.c[0]);
    }
  }

  /** New inputs of one player. If we had guessed something else, that has to be played again. */
  private take(l: Lane, first: number, d: number[]): void {
    for (let i = 0; i * 3 < d.length; i++) {
      const tick = first + i;
      if (tick !== l.inputs.length) continue; // had it already (or a gap: they'll send it again)
      const input: NetInput = [d[i * 3] & 0xfff, Math.round(d[i * 3 + 1]), Math.round(d[i * 3 + 2])];
      l.inputs.push(input);
      if (tick < this.tick && !same(input, l.guessed[tick])) this.redoFrom = Math.min(this.redoFrom, tick);
    }
  }

  // ------------------------------------------- out of step (friend games) ----

  /** A certain state to send to the other computer, so it can carry on from the same point. */
  exportState(): World {
    return copy(this.certain);
  }

  /** The other computer's state: from its tick on, use that instead of ours. */
  importState(w: World): void {
    this.pendingState = w;
  }

  /** After sending or receiving a state, start comparing afresh. */
  clearDesync(link?: number): void {
    if (link === undefined) this.sums.clear();
    this.links.forEach((l, i) => {
      if (link !== undefined && link !== i) return;
      l.desynced = false;
      l.sums.clear();
      l.checkFrom = Math.max(l.checkFrom, this.newestSum[0] + 1);
    });
  }

  private adoptState(): void {
    const w = this.pendingState;
    if (!w || w.tick > this.confirmed) return;
    this.pendingState = null;
    if (w.tick <= this.tick - KEEP) return; // too old to use
    if (w.tick === this.tick) this.world = w;
    else {
      this.saves[w.tick % KEEP] = w;
      this.redoFrom = Math.min(this.redoFrom, w.tick);
    }
    this.clearDesync();
  }
}

function eventKey(e: GameEvent): string {
  switch (e.type) {
    case 'damage': return `d${e.targetId},${e.sourceId}`;
    case 'hpReset': return `h${e.targetId}`;
    case 'sound': return `s${e.sound}`;
    case 'bounce': return `b${e.projectileId}`;
    case 'counter': return `p${e.fighterId}`;
    case 'feat': return `a${e.feat}${e.fighterId}`;
    case 'fx': return `f${e.fx}${e.color}${e.radius | 0}`;
  }
}
