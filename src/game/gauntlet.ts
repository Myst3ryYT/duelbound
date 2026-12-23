/**
 * The Gauntlet: pick a fighter and a difficulty, then beat every fighter on it, one match after
 * another (your own mirror image comes last). Clearing it earns that fighter's trophy for that
 * difficulty, with a star if you never lost a match. Lose one and you just try that fight again.
 * Trophies and the current run are saved in the browser.
 */
import { CLASS_ORDER } from '../sim/classes/registry.ts';
import type { BotDifficulty } from '../sim/bot.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';

export interface GauntletRun {
  classId: string;
  difficulty: BotDifficulty;
  stage: number; // fights won so far
  losses: number;
}
/** 'flawless' = cleared without losing a match. */
export type Trophy = 'clear' | 'flawless';

let trophies = loadSetting<Record<string, Trophy>>('trophies', {});
let run = loadSetting<GauntletRun | null>('gauntletRun', null);

/** Everything worth keeping: saved in this browser, and with your account (net/account.ts). */
export interface Progress {
  trophies: Record<string, Trophy>;
  run: GauntletRun | null;
}
let changed: () => void = () => {};
/** Call this whenever there's something new to save. */
export function onProgress(fn: () => void): void {
  changed = fn;
}
export const getProgress = (): Progress => ({ trophies, run });
export function setProgress(p: Progress): void {
  trophies = p.trophies;
  run = p.run;
  saveSetting('trophies', trophies);
  saveSetting('gauntletRun', run);
}

/** Who you fight, in order: everyone else, then yourself. */
export function gauntletOrder(classId: string): string[] {
  return [...CLASS_ORDER.filter((c) => c !== classId), classId];
}

export function trophyFor(classId: string, difficulty: BotDifficulty): Trophy | undefined {
  return trophies[`${classId}.${difficulty}`];
}
export function trophyCount(): number {
  return Object.keys(trophies).filter((k) => CLASS_ORDER.includes(k.split('.')[0])).length; // (not those of fighters who left the game)
}

/** A half-finished run with this pick, if there is one. */
export function savedRun(classId: string, difficulty: BotDifficulty): GauntletRun | null {
  return run && run.classId === classId && run.difficulty === difficulty && run.stage > 0 && run.stage < gauntletOrder(classId).length ? run : null;
}

/** Start this gauntlet, or carry on with it. */
export function startRun(classId: string, difficulty: BotDifficulty): GauntletRun {
  run = savedRun(classId, difficulty) ?? { classId, difficulty, stage: 0, losses: 0 };
  saveSetting('gauntletRun', run);
  return run;
}

/** A gauntlet match ended. Returns the trophy if that was the last one. */
export function recordFight(r: GauntletRun, won: boolean): Trophy | null {
  if (won) r.stage++;
  else r.losses++;
  const done = r.stage >= gauntletOrder(r.classId).length;
  run = done ? null : r;
  saveSetting('gauntletRun', run);
  queueMicrotask(() => changed());
  if (!done) return null;
  const earned: Trophy = r.losses === 0 ? 'flawless' : 'clear';
  const key = `${r.classId}.${r.difficulty}`;
  if (trophies[key] !== 'flawless') trophies = { ...trophies, [key]: earned };
  saveSetting('trophies', trophies);
  return earned;
}
