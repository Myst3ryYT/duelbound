/**
 * The Gauntlet: beat every fighter on every difficulty. Who YOU play doesn't matter, and you can take the
 * fights in any order. Beating everyone on a difficulty wins its trophy; a fight won without losing a
 * round gets a star, and a trophy with all the stars gets one too.
 * Progress is saved in the browser, and with your account (net/account.ts).
 */
import { CLASS_ORDER } from '../sim/classes/registry.ts';
import { BOT_DIFFICULTIES, type BotDifficulty } from '../sim/bot.ts';
import type { Tally } from '../config/achievements.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';

/** One square of the gauntlet: who you're up against. */
export interface GauntletFight {
  enemy: string;
  difficulty: BotDifficulty;
}
/** 'flawless' = won without losing a round (a star). */
export type Win = 'clear' | 'flawless';

/** Everything worth keeping. */
export interface Progress {
  wins: Record<string, Win>; // 'enemy.difficulty' -> how it was won
  stats: Tally; // numbers for the achievements
}

/** The first gauntlet: a trophy per class you played, for beating everyone in a row. Those wins still count. */
interface OldProgress {
  trophies?: Record<string, unknown>;
  run?: { classId: string; difficulty: string; stage: number } | null;
}
const OLD_CLASSES = ['sheriff', 'refractor', 'builder', 'conductor']; // (who was in it back then)

function fromOld({ trophies, run }: OldProgress): Record<string, Win> {
  const wins: Record<string, Win> = {};
  for (const k of Object.keys(trophies ?? {})) for (const c of OLD_CLASSES) wins[`${c}.${k.split('.')[1]}`] = 'clear';
  if (run) for (const c of [...OLD_CLASSES.filter((x) => x !== run.classId), run.classId].slice(0, run.stage)) wins[`${c}.${run.difficulty}`] = 'clear';
  return wins;
}

/** Put saves together: every win counts, and the best one of each. (Of two counts, the higher.) */
export function combine(...saves: (Partial<Progress> & OldProgress)[]): Progress {
  const wins: Record<string, Win> = {};
  const stats: Tally = {};
  for (const s of saves) {
    for (const [k, n] of Object.entries(s.stats ?? {})) stats[k] = Math.max(stats[k] ?? 0, n);
    for (const [k, w] of [...Object.entries(fromOld(s)), ...Object.entries(s.wins ?? {})]) if (wins[k] !== 'flawless') wins[k] = w;
  }
  return { wins, stats };
}

let progress = combine({
  wins: loadSetting('gauntletWins', {}),
  stats: loadSetting('stats', {}),
  trophies: loadSetting('trophies', {}),
  run: loadSetting('gauntletRun', null),
});

const listeners: (() => void)[] = [];
const changed = () => listeners.forEach((fn) => fn());
/** Call this whenever there's something new to save. */
export function onProgress(fn: () => void): void {
  listeners.push(fn);
}
export const getProgress = (): Progress => progress;
export function setProgress(p: Progress): void {
  progress = p;
  saveSetting('gauntletWins', p.wins);
  saveSetting('stats', p.stats);
  saveSetting('trophies', {}); // (the old kind has been taken over)
  saveSetting('gauntletRun', null);
}

export const winOf = (enemy: string, difficulty: BotDifficulty): Win | undefined => progress.wins[`${enemy}.${difficulty}`];
/** Everyone you've beaten on this difficulty. */
export const beatenOn = (difficulty: BotDifficulty): string[] => CLASS_ORDER.filter((c) => winOf(c, difficulty));
export const winCount = (): number => BOT_DIFFICULTIES.reduce((n, d) => n + beatenOn(d.id).length, 0);
export const fightCount = (): number => BOT_DIFFICULTIES.length * CLASS_ORDER.length;

/** The trophy of a difficulty, if you have it. */
export function trophyOf(difficulty: BotDifficulty): Win | undefined {
  if (beatenOn(difficulty).length < CLASS_ORDER.length) return undefined;
  return CLASS_ORDER.every((c) => winOf(c, difficulty) === 'flawless') ? 'flawless' : 'clear';
}

/** Who to fight next: someone still standing on this difficulty, or else on the first one that isn't done. */
export function nextFight(difficulty: BotDifficulty): GauntletFight {
  for (const d of [difficulty, ...BOT_DIFFICULTIES.map((x) => x.id)]) {
    const enemy = CLASS_ORDER.find((c) => !winOf(c, d));
    if (enemy) return { enemy, difficulty: d };
  }
  return { enemy: CLASS_ORDER[0], difficulty };
}

/** Count these on top of what we have (game/feats.ts). */
export function addStats(more: Tally): void {
  const stats = { ...progress.stats };
  for (const [k, n] of Object.entries(more)) stats[k] = (stats[k] ?? 0) + n;
  setProgress({ ...progress, stats });
  queueMicrotask(() => changed());
}

/** You won a gauntlet fight. Returns the trophy if this one completed (or perfected) it. */
export function recordWin(fight: GauntletFight, flawless: boolean): Win | null {
  const before = trophyOf(fight.difficulty);
  setProgress(combine(progress, { wins: { [`${fight.enemy}.${fight.difficulty}`]: flawless ? 'flawless' : 'clear' } }));
  queueMicrotask(() => changed());
  const now = trophyOf(fight.difficulty);
  return now && now !== before ? now : null;
}
