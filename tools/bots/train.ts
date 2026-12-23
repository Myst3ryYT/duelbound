/**
 * Trains the bots' neural networks (src/sim/botNet.ts) by letting them fight:
 *   node --experimental-strip-types tools/bots/train.ts [minutes] [class ...]
 * Name classes to train only those (faster, when one has fallen behind); the others stay as they are.
 *
 * It's an "evolution strategy". For each class, over and over:
 *   1. make a crowd of slightly different copies of the network
 *   2. each copy plays the same few rounds, against the plain bot and against the current networks
 *   3. nudge the network towards the copies that did well
 * Starts from the networks in src/sim/botWeights.ts and saves back there every so often.
 * Retrain after big balance changes. (Weights that are all zero play exactly like the plain bot.)
 */
import { writeFileSync } from 'node:fs';
import { encodeNet, HIDDEN_START, NET_SIZE, trainedNet } from '../../src/sim/botNet.ts';
import { CLASSES, type Side } from './arena.ts';
import { Pool, type Job } from './pool.ts';

const MINUTES = Number(process.argv[2] ?? 8);
const LEARNING = process.argv.length > 3 ? CLASSES.filter((c) => process.argv.slice(3).includes(c)) : CLASSES;
const PAIRS = 24; // copies per class: twice this (each random change is tried forwards and backwards)
const ROUNDS = 6; // rounds each copy plays
const SPREAD = 0.06; // how different the copies are
const STEP = 0.025; // how far the network moves each time
const FORGET = 0.002; // pulls weights gently back to zero, so they stay sensible

let spare: number | null = null;
function gauss(): number {
  if (spare !== null) {
    const s = spare;
    spare = null;
    return s;
  }
  const r = Math.sqrt(-2 * Math.log(1 - Math.random()));
  const a = Math.random() * Math.PI * 2;
  spare = r * Math.sin(a);
  return r * Math.cos(a);
}
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** A fresh network: a random first layer, and an output layer of zeros (= does nothing yet). */
function fresh(): Float32Array {
  return Float32Array.from({ length: NET_SIZE }, (_, i) => (i < HIDDEN_START ? gauss() * 0.15 : 0));
}

const nets = new Map(CLASSES.map((c) => [c, trainedNet(c) ?? fresh()]));
const old = new Map(CLASSES.map((c) => [c, [Float32Array.from(nets.get(c)!)]])); // past versions, to practise against
const momentum = new Map(CLASSES.map((c) => [c, { m: new Float32Array(NET_SIZE), v: new Float32Array(NET_SIZE), t: 0 }]));
const pool = new Pool();
const grad = new Float32Array(NET_SIZE);

function save(): void {
  const lines = CLASSES.map((c) => `  ${c}: '${encodeNet(nets.get(c)!)}',`);
  writeFileSync(new URL('../../src/sim/botWeights.ts', import.meta.url), `/** The bots' trained networks (see botNet.ts). Written by tools/bots/train.ts: don't edit by hand. */\nexport const WEIGHTS: Record<string, string> = {\n${lines.join('\n')}\n};\n`);
}

/** Win rate of each network against the plain expert bot (over all classes). */
async function report(gen: number): Promise<void> {
  const n = 160;
  const jobs = CLASSES.flatMap((c) => Array.from({ length: n }, (_, k): Job => [{ classId: c, difficulty: 'expert', net: nets.get(c)! }, { classId: CLASSES[k % CLASSES.length], difficulty: 'expert', net: null }, 5000 + k, 60]));
  const r = await pool.play(jobs);
  const rates = CLASSES.map((c, i) => `${c} ${Math.round((r.slice(i * n, (i + 1) * n).reduce((s, x) => s + (x.result + 1) / 2, 0) / n) * 100)}%`);
  console.log(`${((Date.now() - start) / 60000).toFixed(1)} min, step ${gen}: against the plain bot: ${rates.join('  ')}`);
}

const start = Date.now();
let gen = 0;
await report(gen);
while (Date.now() - start < MINUTES * 60000) {
  gen++;
  const jobs: Job[] = [];
  const noise = new Map<string, Float32Array[]>();
  for (const c of LEARNING) {
    const base = nets.get(c)!;
    const rounds = Array.from({ length: ROUNDS }, (_, k) => {
      const classId = CLASSES[(gen + k) % CLASSES.length];
      const net = k % 3 === 0 ? null : k % 3 === 1 ? nets.get(classId)! : pick(old.get(classId)!);
      return { them: { classId, difficulty: 'expert', net } satisfies Side, seed: Math.floor(Math.random() * 1e6) };
    });
    const eps = Array.from({ length: PAIRS }, () => Float32Array.from({ length: NET_SIZE }, gauss));
    noise.set(c, eps);
    for (const e of eps)
      for (const sign of [1, -1]) {
        const net = base.map((w, i) => w + sign * SPREAD * e[i]);
        for (const r of rounds) jobs.push([{ classId: c, difficulty: 'expert', net }, r.them, r.seed, 45]);
      }
  }
  const results = await pool.play(jobs);
  let at = 0;
  for (const c of LEARNING) {
    // Score: win, win by a lot, do damage (not just hide), and don't take all day.
    const scores = Array.from({ length: PAIRS * 2 }, () => {
      let s = 0;
      for (let k = 0; k < ROUNDS; k++) {
        const r = results[at++];
        s += r.result + (r.hpA - r.hpB) + 0.4 * (1 - r.hpB) - r.time / 200;
      }
      return s;
    });
    // Only the order counts, so one lucky round can't throw everything off.
    const order = scores.map((_, i) => i).sort((x, y) => scores[x] - scores[y]);
    const rank = new Float32Array(scores.length);
    order.forEach((i, place) => (rank[i] = place / (scores.length - 1) - 0.5));
    const w = nets.get(c)!;
    const mo = momentum.get(c)!;
    mo.t++;
    const next = Float32Array.from(w);
    noise.get(c)!.forEach((e, p) => {
      const g = (rank[p * 2] - rank[p * 2 + 1]) / PAIRS / SPREAD;
      if (p === 0) grad.fill(0);
      for (let i = 0; i < NET_SIZE; i++) grad[i] += g * e[i];
    });
    for (let i = 0; i < NET_SIZE; i++) {
      mo.m[i] = 0.9 * mo.m[i] + 0.1 * grad[i];
      mo.v[i] = 0.99 * mo.v[i] + 0.01 * grad[i] * grad[i];
      const m = mo.m[i] / (1 - 0.9 ** mo.t);
      const v = mo.v[i] / (1 - 0.99 ** mo.t);
      next[i] += (STEP * m) / (Math.sqrt(v) + 1e-6) - FORGET * STEP * 10 * w[i];
    }
    nets.set(c, next);
  }
  if (gen % 25 === 0) for (const c of LEARNING) {
    const past = old.get(c)!;
    past.push(Float32Array.from(nets.get(c)!));
    if (past.length > 6) past.splice(1 + Math.floor(Math.random() * 3), 1);
  }
  if (gen % 40 === 0) {
    save();
    await report(gen);
  }
}
save();
await report(gen);
pool.close();
