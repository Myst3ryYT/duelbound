/**
 * A copy of plain data (numbers, words, lists and objects of those), which is all the World is made of.
 * Online the whole world is copied every tick, and a few times more after a wrong guess (net/rollback.ts): this does the
 * same as structuredClone, only many times faster.
 */
export function copy<T>(v: T): T {
  if (typeof v !== 'object' || v === null) return v;
  if (Array.isArray(v)) {
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = copy(v[i]);
    return out as T;
  }
  const out: Record<string, unknown> = {};
  for (const k in v) out[k] = copy(v[k]);
  return out as T;
}
