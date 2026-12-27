/**
 * The bot's neural network: a small one per class (about 1,400 numbers each) that sits on top of the
 * hand-written skills in bot.ts. The skills know HOW to do things (aim, bank a shot, lay a track);
 * the network has learned WHEN: where to stand, when to rush, which abilities to hold on to.
 *
 * It learned by playing: tools/bots/train.ts plays hundreds of thousands of rounds against the plain
 * bot and against other networks, and keeps the changes that win. The result is botWeights.ts.
 * How much the bot listens to it: tuning.bot.<difficulty>.brain
 *
 * It sees the fight from the bot's own point of view: "forward" is towards the enemy, "side" is to
 * the left or right of that. So what it learns works all over the arena.
 */
import type { Tuning } from '../config/tuning.ts';
import { ACTIONS, type Fighter, type World } from './types.ts';
import { clamp } from './math.ts';
import { isReady } from './abilities.ts';
import { distToZone } from './zones.ts';
import { WEIGHTS } from './botWeights.ts';
import { sameTeam } from './teams.ts';

declare function atob(s: string): string; // (built into both browsers and Node)
declare function btoa(s: string): string;

const CLASSES = ['sheriff', 'refractor', 'builder', 'conductor']; // (a Slugger is "none of these": adding it would throw away everything they learned)
const HIDDEN = 20;
export const INPUTS = 58;
export const OUTPUTS = 11;
export const NET_SIZE = (INPUTS + 1) * HIDDEN + (HIDDEN + 1) * OUTPUTS;
export const HIDDEN_START = (INPUTS + 1) * HIDDEN; // where the output layer's weights begin

/** What the network decides. All between -1 and 1; 0 = "do what the script says". */
export interface Advice {
  forward: number; // walk towards (+) or away from (-) the enemy
  side: number; // walk sideways
  range: number; // stand further away (+) or closer (-)
  ignoreDodge: number; // > 0.5: keep going instead of stepping out of a shot's way
  lead: number; // aim further ahead (+) or less (-)
  gates: number[]; // per ability (in ACTIONS order) + kick: below -0.5 = hold it, above 0.5 = use it now
}

/** What the scripts already worked out this tick. */
export interface Seen {
  los: boolean; // a clear line to the enemy
  threat: { time: number; sideX: number; sideY: number } | null; // a shot about to hit us
  wander: number; // -1, 0 or 1: a coin flip that changes now and then (so it isn't predictable)
}

/** Turn the world into numbers around -1..1. */
export function look(world: World, tuning: Tuning, me: Fighter, enemy: Fighter, seen: Seen): Float32Array {
  const v = new Float32Array(INPUTS);
  let n = 0;
  const put = (x: number) => (v[n++] = Number.isFinite(x) ? clamp(x, -2, 2) : 0);
  const d = Math.hypot(enemy.x - me.x, enemy.y - me.y) || 1;
  const fx = (enemy.x - me.x) / d;
  const fy = (enemy.y - me.y) / d;
  const fwd = (x: number, y: number) => x * fx + y * fy;
  const side = (x: number, y: number) => -x * fy + y * fx;
  const size = tuning.world.arenaSize;
  const room = (dx: number, dy: number) => {
    const tx = dx > 0 ? (size - me.x) / dx : dx < 0 ? -me.x / dx : Infinity;
    const ty = dy > 0 ? (size - me.y) / dy : dy < 0 ? -me.y / dy : Infinity;
    return Math.min(tx, ty, 500) / 250 - 1;
  };

  put((d - 350) / 250);
  put(d < 150 ? 1 : 0);
  put(seen.los ? 1 : 0);
  put(seen.wander);
  put((world.match?.roundTime ?? 45) / 45 - 1);
  put((me.hp - enemy.hp) / 250);
  put(room(fx, fy));
  put(room(-fx, -fy));
  put(room(-fy, fx));
  put(room(fy, -fx));
  for (const [f, sign] of [[me, 1], [enemy, -1]] as const) {
    put((f.hp / f.maxHp) * 2 - 1);
    put(fwd(f.vx, f.vy) / 300);
    put(side(f.vx, f.vy) / 300);
    for (const a of ACTIONS) put(isReady(f, a) ? 1 : -Math.min(1, f.cooldowns[a] / 5));
    put(f.vars.reloading > 0 ? 1 : 0);
    put(f.stunT > 0 || f.hitstunT > 0 || f.pullById ? 1 : 0);
    put(f.invulnT > 0 ? 1 : 0);
    put(f.vars.mountT > 0 || f.vars.rayOn ? 1 : 0);
    const off = f.aimAngle - Math.atan2(fy * sign, fx * sign); // are they aiming at the other one?
    put(Math.cos(off));
    put(Math.sin(off));
  }
  for (const c of CLASSES) put(enemy.classId === c ? 1 : 0);
  put((me.vars.hamT > 0 ? 1 : 0) - (enemy.vars.hamT > 0 ? 1 : 0)); // whose hammer is up
  put(seen.threat ? 1 - Math.min(1, seen.threat.time) : 0);
  put(seen.threat ? side(seen.threat.sideX, seen.threat.sideY) : 0);
  // Rails: how close each of us is to the nearest one, and whether a train is on it
  let mine = 300;
  let theirs = 300;
  let trainMine = 0;
  let trainTheirs = 0;
  for (const z of world.zones) {
    if (z.kind !== 'conductor_track') continue;
    const on = (z.vars?.head ?? -1) >= 0;
    if (sameTeam(world, z.ownerId, me.id)) {
      mine = Math.min(mine, distToZone(z, enemy.x, enemy.y));
      if (on) trainMine = 1;
    } else {
      theirs = Math.min(theirs, distToZone(z, me.x, me.y));
      if (on) trainTheirs = 1;
    }
  }
  put(1 - mine / 150);
  put(1 - theirs / 150);
  put(trainMine);
  put(trainTheirs);
  // The nearest loose object and structure of each side
  for (const own of [true, false]) {
    let best = 400;
    let bx = 0;
    let by = 0;
    for (const o of [...world.objects, ...world.placeables]) {
      if (sameTeam(world, o.ownerId, me.id) !== own) continue;
      const od = Math.hypot(o.x - me.x, o.y - me.y);
      if (od < best) [best, bx, by] = [od, o.x - me.x, o.y - me.y];
    }
    put(1 - best / 200);
    put(fwd(bx, by) / 200);
    put(side(bx, by) / 200);
  }
  // Shots in the air towards us, left and right
  let left = 0;
  let right = 0;
  for (const p of world.projectiles) {
    if (sameTeam(world, p.ownerId, me.id)) continue;
    const s = side(p.x - me.x, p.y - me.y);
    if (s > 0) left++;
    else right++;
  }
  put(left / 4);
  put(right / 4);
  put(me.vars.rayPool !== undefined ? me.vars.rayPool / 100 : (me.vars.ammo ?? 6) / 6);
  if (n !== INPUTS) throw new Error(`look() made ${n} numbers: set INPUTS to that and retrain`);
  return v;
}

/** Run the network: 58 numbers in, 20 in the middle, 11 out. */
export function run(net: Float32Array, input: Float32Array): Advice {
  const hidden = new Float32Array(HIDDEN);
  let k = 0;
  for (let h = 0; h < HIDDEN; h++) {
    let s = net[k++];
    for (let i = 0; i < INPUTS; i++) s += net[k++] * input[i];
    hidden[h] = Math.tanh(s);
  }
  const o: number[] = [];
  for (let j = 0; j < OUTPUTS; j++) {
    let s = net[k++];
    for (let h = 0; h < HIDDEN; h++) s += net[k++] * hidden[h];
    o.push(Math.tanh(s));
  }
  return { forward: o[0], side: o[1], range: o[2], ignoreDodge: o[3], lead: o[4], gates: o.slice(5) };
}

/** Weights are stored as text: base64 of 16-bit whole numbers, each 1/2048. */
export function encodeNet(net: Float32Array): string {
  const bytes = new Uint8Array(Int16Array.from(net, (w) => clamp(Math.round(w * 2048), -32767, 32767)).buffer);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function decodeNet(text: string): Float32Array | null {
  const s = atob(text);
  const bytes = Uint8Array.from(s, (c: string) => c.charCodeAt(0));
  const net = Float32Array.from(new Int16Array(bytes.buffer), (w) => w / 2048);
  return net.length === NET_SIZE ? net : null; // (made for an older version of look(): needs retraining)
}

const cache = new Map<string, Float32Array | null>();
/** The trained network for a class, if there is one. */
export function trainedNet(classId: string): Float32Array | null {
  let net = cache.get(classId);
  if (net === undefined) cache.set(classId, (net = WEIGHTS[classId] ? decodeNet(WEIGHTS[classId]) : null));
  return net;
}
