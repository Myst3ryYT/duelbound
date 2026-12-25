/**
 * Whatever arrives from the other player's computer could have been tampered with. These turn it into
 * something that's safe to use, or refuse it. (Looks, rules and names have their own: cleanLook,
 * cleanRules, cleanName. In ranked none of this is used: both sides play with their own numbers.)
 */
import { TUNING, type Tuning } from '../config/tuning.ts';
import type { World } from '../sim/types.ts';

/** The host's numbers: only ones we know, and none so extreme that they would freeze the game. */
export function cleanTuning(theirs: unknown): Tuning {
  const clean = structuredClone(TUNING);
  const copy = (to: Record<string, unknown>, from: unknown) => {
    if (!from || typeof from !== 'object') return;
    for (const k of Object.keys(to)) {
      const v = Object.hasOwn(from, k) ? (from as Record<string, unknown>)[k] : undefined;
      if (typeof to[k] === 'object' && to[k]) copy(to[k] as Record<string, unknown>, v);
      else if (typeof to[k] === 'number' && typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= Math.max(1000, Math.abs(to[k] as number) * 50)) to[k] = v;
    }
  };
  copy(clean as unknown as Record<string, unknown>, theirs);
  clean.world = structuredClone(TUNING.world); // the clock and the arena are never up for discussion
  return clean;
}

/** The host's copy of the match (friend games that drifted apart). Null = not something we can use. */
export function cleanWorld(theirs: unknown, ours: World): World | null {
  let left = 20_000; // more parts than any real match has
  const sane = (v: unknown, depth: number): boolean => {
    if (--left < 0 || depth > 8) return false;
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'string') return v.length < 200;
    if (!v || typeof v !== 'object') return v !== undefined;
    return Object.entries(v).every(([k, x]) => k !== '__proto__' && sane(x, depth + 1));
  };
  /** Everything we have, they have, and it's the same kind of thing. */
  const alike = (a: object, b: object) => Object.entries(a).every(([k, v]) => v === null || v === undefined || ((b as Record<string, unknown>)[k] === null && !Array.isArray(v)) || (typeof (b as Record<string, unknown>)[k] === typeof v && Array.isArray((b as Record<string, unknown>)[k]) === Array.isArray(v)));
  if (!theirs || typeof theirs !== 'object' || !sane(theirs, 0) || !alike(ours, theirs)) return null;
  const w = theirs as World;
  if (w.fighters.length !== ours.fighters.length || !ours.fighters.every((f, i) => alike(f, w.fighters[i] ?? {}) && w.fighters[i].id === f.id && w.fighters[i].classId === f.classId)) return null;
  return w;
}
