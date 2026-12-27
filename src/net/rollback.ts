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
 * No browser code here, so it can be tested without a window (tools/net/test.ts).
 */
import type { Tuning } from '../config/tuning.ts';
import { BUTTONS, emptyInput, type GameEvent, type PlayerInput, type World } from '../sim/types.ts';
import { stepWorld } from '../sim/world.ts';

/** One player's input for one tick: which keys, and where they aim (whole numbers, so both sides use the same). */
export type NetInput = [keys: number, aimX: number, aimY: number];

/** Sent every tick. Repeats every input the other side hasn't confirmed, so lost packets don't matter. */
export interface InputPacket {
  t: 'i';
  m: number; // which match this belongs to
  k: number; // tick of the first input in `d`
  d: number[]; // inputs, three numbers each (see NetInput)
  a: number; // how many of YOUR inputs I have
  n: number; // the tick I'm at
  v: number; // how many ticks I seem to be ahead of you
  c: [tick: number, sum: number]; // my newest checksum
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

const same = (a: NetInput, b: NetInput) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** A short number that's (almost surely) different if anything at all in the world is different. */
export function checksum(w: World): number {
  const text = JSON.stringify([w.tick, w.nextId, w.fighters, w.projectiles, w.placeables, w.objects, w.zones, w.match]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export class Rollback {
  /** The game right now, as well as we can guess it. */
  world: World;
  /** Everything before this tick is certain. */
  confirmed = 0;
  /** The checksums didn't match at some point: the two games are no longer the same. */
  desynced = false;
  /** How many ticks the last correction went back (for the network overlay). */
  lastRollback = 0;

  /** Something happened that should be heard or seen. Each thing is only reported once. */
  onEvents: (events: GameEvent[], world: World) => void = () => {};

  private mine: NetInput[] = [];
  private theirs: NetInput[] = [];
  private guessed: NetInput[] = []; // what we used for them, by tick
  private saves: (World | undefined)[] = []; // the world just before each tick (index = tick % KEEP)
  private redoFrom = Infinity; // earliest tick that was guessed wrong
  private acked = 0; // how many of our inputs they have
  private played: { tick: number; key: string }[] = []; // recently reported events
  private held = new Map<number, { events: GameEvent[]; world: World }>(); // waiting to be certain
  private sums = new Map<number, number>(); // our checksums, by tick
  private theirSums = new Map<number, number>();
  private newestSum: [number, number] = [0, 0];
  private ahead = 0; // smoothed: how far ahead of them we seem to be...
  private theirAhead = 0; // ...and how far ahead of us they say they are
  private pendingState: World | null = null;

  readonly delay: number;
  private tuning: Tuning;
  private myId: number;
  private theirId: number;
  private matchNo: number;

  constructor(world: World, tuning: Tuning, myId: number, theirId: number, delay: number, matchNo = 0) {
    this.world = world;
    this.tuning = tuning;
    this.myId = myId;
    this.theirId = theirId;
    this.delay = delay;
    this.matchNo = matchNo;
    for (let i = 0; i < delay; i++) this.mine.push([5, 0, 0]); // (5 = standing still)
    if (world.tick !== 0) throw new Error('Rollback needs a fresh world');
  }

  get tick(): number {
    return this.world.tick;
  }

  /** Too far ahead of the other player's inputs: we have to wait for them. */
  get waiting(): boolean {
    return this.tick - this.theirs.length >= MAX_GUESS;
  }

  /** Run a bit slower when we're ahead of the other computer, and a bit faster when behind, so both guess equally little. */
  get speed(): number {
    const off = (this.ahead - this.theirAhead) / 2;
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

  /** Move the game one tick on, using this input of ours. Check `waiting` first. */
  advance(input: PlayerInput): void {
    this.mine.push(packInput(input));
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
    const them = this.theirs[t] ?? this.theirs[this.theirs.length - 1] ?? [5, 0, 0];
    this.guessed[t] = them;
    this.saves[t % KEEP] = structuredClone(this.world);
    stepWorld(this.world, new Map([[this.myId, unpackInput(this.mine[t])], [this.theirId, unpackInput(them)]]), this.tuning);
    this.report(t);
  }

  /** Work out what's certain by now. */
  private settle(): void {
    const upTo = Math.min(this.theirs.length, this.tick);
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
        this.compare(this.confirmed);
      }
    }
  }

  private compare(tick: number): void {
    const a = this.sums.get(tick);
    const b = this.theirSums.get(tick);
    if (a === undefined || b === undefined) return;
    this.theirSums.delete(tick);
    if (a !== b) this.desynced = true;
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
    if (hold.length) this.held.set(tick, { events: hold, world: structuredClone(this.world) });
    else this.held.delete(tick);
    if (fresh.length) this.onEvents(fresh, this.world);
  }
  private newest = 0; // first tick that has never been simulated

  // ------------------------------------------------------------- network ----

  /** What to send them now. */
  packet(): InputPacket {
    const from = Math.min(this.acked, this.mine.length);
    return { t: 'i', m: this.matchNo, k: from, d: this.mine.slice(from, from + MAX_SEND).flat(), a: this.theirs.length, n: this.tick, v: Math.round(this.ahead * 10) / 10, c: this.newestSum };
  }

  /** A packet arrived. Anything odd in it is ignored. */
  receive(p: InputPacket): void {
    if (p.m !== this.matchNo || !Array.isArray(p.d) || !Array.isArray(p.c)) return;
    if (![p.k, p.a, p.n, p.v, ...p.d, ...p.c].every((n) => typeof n === 'number' && Number.isFinite(n))) return;
    if (p.d.length > MAX_SEND * 3 || p.d.length % 3) return;
    if (p.a > this.acked && p.a <= this.mine.length) this.acked = p.a;
    for (let i = 0; i * 3 < p.d.length; i++) {
      const tick = p.k + i;
      if (tick !== this.theirs.length) continue; // had it already (or a gap: they'll send it again)
      const input: NetInput = [p.d[i * 3] & 0xfff, Math.round(p.d[i * 3 + 1]), Math.round(p.d[i * 3 + 2])];
      this.theirs.push(input);
      if (tick < this.tick && !same(input, this.guessed[tick])) this.redoFrom = Math.min(this.redoFrom, tick);
    }
    this.ahead += (this.tick - p.n - this.ahead) * 0.05;
    this.theirAhead = p.v;
    if (p.c[0] > 0 && !this.theirSums.has(p.c[0]) && p.c[0] >= this.newestSum[0] - CHECK_EVERY * 19) {
      this.theirSums.set(p.c[0], p.c[1]);
      if (this.theirSums.size > 40) this.theirSums.delete(this.theirSums.keys().next().value!);
      this.compare(p.c[0]);
    }
  }

  // ------------------------------------------- out of step (friend games) ----

  /** A certain state to send to the other computer, so it can carry on from the same point. */
  exportState(): World {
    return structuredClone(this.certain);
  }

  /** The other computer's state: from its tick on, use that instead of ours. */
  importState(w: World): void {
    this.pendingState = w;
  }

  /** After sending or receiving a state, start comparing afresh. */
  clearDesync(): void {
    this.desynced = false;
    this.sums.clear();
    this.theirSums.clear();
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
    case 'parry': return `p${e.fighterId}`;
    case 'feat': return `a${e.feat}${e.fighterId}`;
    case 'fx': return `f${e.fx}${e.color}${e.radius | 0}`;
  }
}
