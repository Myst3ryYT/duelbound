/** Plays bot against bot without a screen, as fast as possible. Used by train.ts and ladder.ts. */
import { TUNING } from '../../src/config/tuning.ts';
import { BotBrain, type BotDifficulty } from '../../src/sim/bot.ts';
import { createMatchWorld, stepWorld } from '../../src/sim/world.ts';

export const CLASSES = ['sheriff', 'refractor', 'builder', 'conductor', 'slugger', 'boxer', 'fencer', 'dealer', 'shinobi', 'shifter'];

export interface Side {
  classId: string;
  difficulty: BotDifficulty;
  net?: Float32Array | null; // undefined = the trained one, null = none
}

/** One round. Returns side a's result: 1 win, 0 tie, -1 loss, how much HP each has left (0..1) and how long it took. */
export function playRound(a: Side, b: Side, seed: number, maxTime = 90): { result: number; hpA: number; hpB: number; time: number } {
  const w = createMatchWorld(TUNING, 'bot', [a.classId, b.classId], ['A', 'B']);
  w.match!.phaseT = 0.01; // no countdown
  const fa = w.fighters.find((f) => f.side === 0)!;
  const fb = w.fighters.find((f) => f.side === 1)!;
  // Start somewhere random, so they don't just learn one opening.
  const r = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
  fa.y += (r - 0.5) * 500;
  fb.y -= (r - 0.5) * 500;
  const ba = new BotBrain(fa.id, seed * 2 + 1, a.difficulty, a.net);
  const bb = new BotBrain(fb.id, seed * 7 + 5, b.difficulty, b.net);
  const ticks = maxTime * TUNING.world.tickRate;
  let t = 0;
  for (; t < ticks; t++) {
    stepWorld(w, new Map([[fa.id, ba.think(w, TUNING)], [fb.id, bb.think(w, TUNING)]]), TUNING);
    w.events.length = 0;
    if (t > 5 && w.match!.phase !== 'fight') break;
  }
  const hpA = Math.max(0, fa.hp / fa.maxHp);
  const hpB = Math.max(0, fb.hp / fb.maxHp);
  return { result: Math.sign(hpA - hpB), hpA, hpB, time: t / TUNING.world.tickRate };
}
