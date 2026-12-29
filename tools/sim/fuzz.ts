/**
 * Players mashing random buttons, every fighter against every fighter and lots of 2v2 teams, checking that the game never breaks:
 * no broken numbers, nobody outside the arena, HP that makes sense, nobody stuck, nothing piling up,
 * and the same buttons always giving the same fight (online depends on it).
 * In 2v2 also: teammates never hurt each other, nothing touches or belongs to someone who is down, and a round
 * ends exactly when a whole team is.
 * Run: npm run sim:test
 */
import { execFile } from 'node:child_process';
import { TUNING } from '../../src/config/tuning.ts';
import { checksum } from '../../src/net/rollback.ts';
import { BUTTONS, emptyInput, type PlayerInput, type World } from '../../src/sim/types.ts';
import { createMatchWorld, stepWorld } from '../../src/sim/world.ts';
import { forPlayers } from '../../src/sim/match.ts';
import { CLASSES } from '../bots/arena.ts';

const SECONDS = 60;

function randomizer(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Someone who holds buttons for a bit, walks somewhere, and aims at an enemy half of the time. */
function masher(rnd: () => number): (w: World, id: number) => PlayerInput {
  const p = emptyInput();
  return (w, id) => {
    const me = w.fighters.find((f) => f.id === id)!;
    const foes = w.fighters.filter((f) => f.side !== me.side);
    const them = foes.find((f) => f.hp > 0) ?? foes[0];
    if (rnd() < 0.06) [p.moveX, p.moveY] = [Math.floor(rnd() * 3) - 1, Math.floor(rnd() * 3) - 1];
    if (rnd() < 0.05) [p.aimX, p.aimY] = rnd() < 0.5 ? [them.x, them.y] : [rnd() * 1500 - 210, rnd() * 1500 - 210];
    for (const b of BUTTONS) if (rnd() < 0.08) p.buttons[b] = !p.buttons[b];
    p.seq++;
    return { ...p, buttons: { ...p.buttons } };
  };
}

/** Everything that's wrong with this moment. */
function problems(w: World, stuck: Map<number, number>, size: number): string[] {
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
    if (f.x < 0 || f.y < 0 || f.x > size || f.y > size) out.push(`${f.classId} outside the arena`);
    if (f.hp > f.maxHp + 0.01) out.push(`${f.classId} has more HP than it can have`);
    // Can't do anything for 6 seconds in a row = stuck.
    const held = f.hp > 0 && (f.stunT > 0 || f.rootedT > 0 || f.hitstunT > 0 || f.pullById > 0);
    stuck.set(f.id, held ? (stuck.get(f.id) ?? 0) + 1 : 0);
    if (stuck.get(f.id)! > 6 * TUNING.world.tickRate) out.push(`${f.classId} stuck (stun ${f.stunT.toFixed(1)}, root ${f.rootedT.toFixed(1)}, pull ${f.pullById})`);
  }
  return out;
}

/** What can only go wrong with teammates. */
function teamProblems(w: World, downBefore: Set<number>): string[] {
  const out: string[] = [];
  const who = (id: number) => w.fighters.find((f) => f.id === id);
  for (const e of w.events)
    if (e.type === 'damage') {
      if (e.sourceId !== e.targetId && who(e.sourceId)?.side === who(e.targetId)?.side) out.push(`${who(e.sourceId)?.classId} hurt their teammate`);
      if (downBefore.has(e.targetId)) out.push('someone who is down was hit');
    }
  for (const f of w.fighters) {
    if (!f.vars.down) continue;
    if (f.hp !== 0) out.push('down with HP left');
    const kept = Object.keys(f.vars).filter((k) => k !== 'down' && !(k === 'animal' && f.classId === 'shifter'));
    if (kept.length) out.push(`${f.classId} is down but still has ${kept}`);
    if (w.projectiles.some((p) => p.ownerId === f.id && p.behavior) || w.placeables.some((p) => p.ownerId === f.id) || w.zones.some((z) => z.ownerId === f.id) || w.objects.some((o) => o.makerId === f.id)) out.push(`${f.classId} is down but left something behind`);
    if (w.fighters.some((o) => o.pullById === f.id || (o.vars.aces > 0 && o.vars.acesBy === f.id))) out.push(`someone is still held by a ${f.classId} who is down`);
  }
  if (w.match!.phase === 'fight') for (const side of [0, 1]) if (w.fighters.every((f) => f.side !== side || f.hp <= 0)) out.push('a whole team is down and the round goes on');
  if (w.match!.phase === 'fight') for (const f of w.fighters) if (f.hp <= 0 && !f.vars.down) out.push('no HP, but not down');
  return out;
}

const seen = { downs: 0, rounds: 0, matches: 0 };

function play(classes: string[], seed: number, found: Map<string, number>): number {
  const name = classes.length > 2 ? `${classes[0]}+${classes[1]} v ${classes[2]}+${classes[3]}` : classes.join(' v ');
  const rnd = randomizer(seed);
  const tuning = forPlayers(TUNING, classes.length);
  const w = createMatchWorld(tuning, 'online', classes, classes.map((_, i) => 'ABCD'[i]));
  const players = classes.map(() => masher(rnd));
  const stuck = new Map<number, number>();
  let rounds = 0;
  for (let t = 0; t < SECONDS * TUNING.world.tickRate; t++) {
    try {
      const down = new Set(w.fighters.filter((f) => f.vars.down).map((f) => f.id));
      stepWorld(w, new Map(w.fighters.map((f, i) => [f.id, players[i](w, f.id)])), tuning);
      if (classes.length > 2) for (const p of teamProblems(w, down)) found.set(`${name}: ${p}`, (found.get(`${name}: ${p}`) ?? 0) + 1);
      seen.downs += w.fighters.filter((f) => f.vars.down && !down.has(f.id)).length;
      const won = w.match!.wins[0] + w.match!.wins[1];
      if (won > rounds) {
        rounds = won;
        seen.rounds++;
      }
    } catch (err) {
      const k = `${name}: crashed: ${(err as Error).stack?.split('\n').slice(0, 2).join(' ')}`;
      found.set(k, (found.get(k) ?? 0) + 1);
      return 0;
    }
    if (w.match!.phase === 'fight') for (const p of problems(w, stuck, tuning.world.arenaSize)) found.set(`${name}: ${p}`, (found.get(`${name}: ${p}`) ?? 0) + 1);
    if (w.match!.phase === 'matchOver') {
      seen.matches++;
      break;
    }
  }
  return checksum(w);
}

// ---- Every fight there is: duels, then 2v2 (every pair of fighters as a team, against several others, mirror teams too) ----
const fights: { team: string[]; seed: number; again: boolean }[] = [];
for (const [i, a] of CLASSES.entries())
  for (const [j, b] of CLASSES.entries()) {
    for (const extra of [1, 2]) fights.push({ team: [a, b], seed: i * 1000 + j * 10 + extra, again: extra === 1 });
    for (const extra of [0, 1, 4])
      fights.push({ team: [a, b, CLASSES[(i + extra * 2) % CLASSES.length], CLASSES[(j + extra) % CLASSES.length]], seed: 50000 + i * 1000 + j * 10 + extra, again: extra === 1 });
  }

// They're shared out over a few processes, to be done sooner.
const PARTS = 6;
const part = process.argv[2];
if (part !== undefined) {
  const found = new Map<string, number>();
  for (const { team, seed, again } of fights.filter((_, i) => i % PARTS === Number(part))) {
    const sum = play(team, seed, found);
    if (again && play(team, seed, new Map()) !== sum) found.set(`${team}: the same buttons gave another fight`, 1);
  }
  console.log(JSON.stringify({ found: [...found], seen }));
} else {
  const outs = await Promise.all(
    Array.from({ length: PARTS }, (_, i) => new Promise<string>((done) => execFile(process.execPath, ['--experimental-strip-types', '--no-warnings', process.argv[1], String(i)], { maxBuffer: 1e8 }, (err, out) => done(err ? `{"found":[[${JSON.stringify(String(err))},1]]}` : out)))),
  );
  const all = outs.map((o) => JSON.parse(o) as { found: [string, number][]; seen?: typeof seen });
  const problems = all.flatMap((o) => o.found);
  for (const [what, times] of problems) console.log(`FAIL ${what} (${times}x)`);
  const sum = (k: keyof typeof seen) => all.reduce((n, o) => n + (o.seen?.[k] ?? 0), 0);
  const duels = fights.filter((f) => f.team.length === 2).length;
  console.log(`${duels} duels, ${fights.length - duels} team fights (${sum('downs')} times someone went down while their teammate fought on), ${sum('rounds')} rounds, ${sum('matches')} whole matches, ${problems.length} problems`);
  process.exitCode = problems.length ? 1 : 0;
}
