/**
 * Two players mashing random buttons, every fighter against every fighter, checking that the game never breaks:
 * no broken numbers, nobody outside the arena, HP that makes sense, nobody stuck, nothing piling up,
 * and the same buttons always giving the same fight (online depends on it).
 * Run: npm run sim:test
 */
import { TUNING } from '../../src/config/tuning.ts';
import { checksum } from '../../src/net/rollback.ts';
import { BUTTONS, emptyInput, type PlayerInput, type World } from '../../src/sim/types.ts';
import { createMatchWorld, stepWorld } from '../../src/sim/world.ts';
import { CLASSES } from '../bots/arena.ts';

const SECONDS = 60;
const SIZE = TUNING.world.arenaSize;

function randomizer(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Someone who holds buttons for a bit, walks somewhere, and aims at the other player half of the time. */
function masher(rnd: () => number): (w: World, id: number) => PlayerInput {
  const p = emptyInput();
  return (w, id) => {
    const them = w.fighters.find((f) => f.id !== id)!;
    if (rnd() < 0.06) [p.moveX, p.moveY] = [Math.floor(rnd() * 3) - 1, Math.floor(rnd() * 3) - 1];
    if (rnd() < 0.05) [p.aimX, p.aimY] = rnd() < 0.5 ? [them.x, them.y] : [rnd() * SIZE * 1.4 - SIZE * 0.2, rnd() * SIZE * 1.4 - SIZE * 0.2];
    for (const b of BUTTONS) if (rnd() < 0.08) p.buttons[b] = !p.buttons[b];
    p.seq++;
    return { ...p, buttons: { ...p.buttons } };
  };
}

/** Everything that's wrong with this moment. */
function problems(w: World, stuck: Map<number, number>): string[] {
  const out: string[] = [];
  const things: [string, object[]][] = [['fighter', w.fighters], ['projectile', w.projectiles], ['object', w.objects], ['structure', w.placeables], ['zone', w.zones]];
  for (const [what, list] of things) {
    if (list.length > 400) out.push(`${list.length} of ${what}`);
    for (const t of list)
      for (const [k, v] of Object.entries(t)) {
        if (typeof v === 'number' && Number.isNaN(v)) out.push(`${what} ${k} is not a number`);
        // (pullLast is NaN on purpose: "no last place yet")
        if (k === 'vars') for (const [n, x] of Object.entries(v as Record<string, number>)) if (Number.isNaN(x) && !n.startsWith('pullLast')) out.push(`${what} vars.${n} is not a number`);
      }
  }
  for (const f of w.fighters) {
    if (f.x < 0 || f.y < 0 || f.x > SIZE || f.y > SIZE) out.push(`${f.classId} outside the arena`);
    if (f.hp > f.maxHp + 0.01) out.push(`${f.classId} has more HP than it can have`);
    // Can't do anything for 6 seconds in a row = stuck.
    const held = f.hp > 0 && (f.stunT > 0 || f.rootedT > 0 || f.hitstunT > 0 || f.pullById > 0);
    stuck.set(f.id, held ? (stuck.get(f.id) ?? 0) + 1 : 0);
    if (stuck.get(f.id)! > 6 * TUNING.world.tickRate) out.push(`${f.classId} stuck (stun ${f.stunT.toFixed(1)}, root ${f.rootedT.toFixed(1)}, pull ${f.pullById})`);
  }
  return out;
}

function play(a: string, b: string, seed: number, found: Map<string, number>): number {
  const rnd = randomizer(seed);
  const w = createMatchWorld(TUNING, 'online', [a, b], ['A', 'B']);
  const [pa, pb] = [masher(rnd), masher(rnd)];
  const stuck = new Map<number, number>();
  for (let t = 0; t < SECONDS * TUNING.world.tickRate; t++) {
    try {
      const [fa, fb] = w.fighters;
      stepWorld(w, new Map([[fa.id, pa(w, fa.id)], [fb.id, pb(w, fb.id)]]), TUNING);
    } catch (err) {
      const k = `${a} v ${b}: crashed: ${(err as Error).stack?.split('\n').slice(0, 2).join(' ')}`;
      found.set(k, (found.get(k) ?? 0) + 1);
      return 0;
    }
    if (w.match!.phase === 'fight') for (const p of problems(w, stuck)) found.set(`${a} v ${b}: ${p}`, (found.get(`${a} v ${b}: ${p}`) ?? 0) + 1);
    if (w.match!.phase === 'matchOver') break;
  }
  return checksum(w);
}

const found = new Map<string, number>();
let fights = 0;
for (const [i, a] of CLASSES.entries())
  for (const [j, b] of CLASSES.entries())
    for (const extra of [1, 2]) {
      const seed = i * 1000 + j * 10 + extra;
      const sum = play(a, b, seed, found);
      if (extra === 1 && play(a, b, seed, new Map()) !== sum) found.set(`${a} v ${b}: the same buttons gave another fight`, 1);
      fights++;
    }
for (const [what, times] of found) console.log(`FAIL ${what} (${times}x)`);
console.log(`${fights} fights, ${found.size} problems`);
process.exit(found.size ? 1 : 0);
