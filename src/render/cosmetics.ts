/**
 * What shop items look like in the game (what there is and what it costs: config/cosmetics.ts).
 * Paint swaps the colours of a fighter's clothes for another set, going from dark to light. Skin, hair,
 * weapons and outlines stay as they are, so everyone is still easy to recognise.
 */
import { itemOf, type Look } from '../config/cosmetics.ts';
import { getClass } from '../sim/classes/registry.ts';
import type { Fighter } from '../sim/types.ts';
import { getFacings, type Facings, type Sprite } from './sprites.ts';

/** The colours of each fighter's clothes, dark to light. (A new fighter: list theirs here. Not listed = can't be painted.) */
const CLOTHES: Record<string, string[]> = {
  sheriff: ['#2e1a20', '#381c22', '#3f2328', '#56302a', '#5a3028', '#6d4334', '#744534', '#8f5a40', '#96603e', '#e0ab72'],
  refractor: ['#26102f', '#2e123e', '#43205a', '#5a2a72', '#5f2e78', '#8244a0', '#8a44a8', '#c57ae0'],
  builder: ['#7a3216', '#a85a12', '#d8641c', '#f0902a', '#ffc04d', '#fff09a'],
  conductor: ['#101630', '#141a38', '#1d2956', '#26346a', '#2c3d7c', '#3d529c', '#4059a8', '#5a7ad0'],
  slugger: ['#8a1024', '#c01830', '#e0203c', '#ff5c70', '#f4a0aa'],
  fencer: ['#12301e', '#14713a', '#2a5c3c', '#2fbf5b', '#7ae89a'],
  dealer: ['#1c1c24', '#1d1d26', '#31313d', '#33333f', '#525262', '#5a5a6a'],
  shinobi: ['#1c2230', '#2c3446', '#3d4860', '#56637e'],
  shifter: ['#17171f', '#2b2b38', '#454557', '#6b6b80', '#b03a34', '#ff7a5a', '#ffc0a0'],
  panda: ['#1a1a24', '#34344a', '#4c4c66', '#b03a34', '#ff7a5a', '#ffc0a0'],
  cobra: ['#1c5a34', '#b03a34', '#2f9a4c', '#6fd05a', '#ff7a5a', '#b8f078', '#ffc0a0'],
  mage: ['#0a343c', '#14525c', '#143642', '#1f7a80', '#235a6a', '#36a09e', '#3f8898', '#16c7c0', '#a8fbf0'],
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const done = new WeakMap<Facings, Map<string, Facings>>();

/** Animated paint: which set of colours a pixel gets in a frame, and how many frames there are before it repeats. */
const MOVES: Record<string, { frames: (n: number) => number; ramp: (x: number, y: number, f: number, n: number) => number }> = {
  halves: { frames: () => 1, ramp: (x) => (x < 11 ? 0 : 1) },
  halvesFlash: { frames: () => 2, ramp: (x, _y, f) => (x < 11 ? f : 1 - f) },
  pulse: { frames: (n) => n, ramp: (_x, _y, f) => f },
  diagonal: { frames: (n) => n * 3, ramp: (x, y, f, n) => Math.floor((x + y + f) / 3) % n },
  flow: { frames: (n) => n * 2, ramp: (x, y, f, n) => Math.floor((y + (x % 5 > 2 ? 1 : 0) + f) / 2) % n },
  sparkle: { frames: (n) => n, ramp: (x, y, f, n) => (((x * 73) ^ (y * 151)) + f) % n },
};

/** This fighter's frames, painted if their look says so. (time in seconds: some paint moves) */
export function dressed(classId: string, look: Look | undefined, time = 0, sprite = getClass(classId)?.sprite ?? ''): Facings | undefined {
  const plain = getFacings(sprite); // (another sheet than usual: the Shifter as another animal)
  const item = itemOf(look?.paint);
  const ramps = item?.ramps ?? (item?.colors ? [item.colors] : null);
  const clothes = CLOTHES[sprite.replace('class_', '')] ?? CLOTHES[classId];
  if (!plain || !item || !ramps || !clothes) return plain;
  const move = MOVES[item.fx ?? ''];
  const frame = move ? Math.floor(time * 8) % move.frames(ramps.length) : 0;
  const key = `${item.id} ${frame}`;
  let made = done.get(plain);
  if (!made) done.set(plain, (made = new Map()));
  let f = made.get(key);
  if (!f) {
    const swaps = ramps.map((colors) => new Map(clothes.map((c, i) => [rgb(c).join(), rgb(colors[Math.min(colors.length - 1, Math.floor((i / clothes.length) * colors.length))])])));
    const paint = (s: Sprite) => ({ ...s, image: repaint(s.image, (x, y) => swaps[move ? move.ramp(x, y, frame, ramps.length) : 0]) });
    f = { front: plain.front.map(paint), side: plain.side.map(paint), back: plain.back.map(paint) };
    made.set(key, f);
  }
  return f;
}

function repaint(image: Sprite['image'], swap: (x: number, y: number) => Map<string, number[]>): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d')!;
  g.drawImage(image, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const to = d.data[i + 3] && swap((i / 4) % c.width, Math.floor(i / 4 / c.width)).get(`${d.data[i]},${d.data[i + 1]},${d.data[i + 2]}`);
    if (to) d.data.set(to, i);
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** The sheet of a fighter in a fight: a Shifter looks like the animal he is. */
export function sheetOf(f: Fighter): string {
  const cls = getClass(f.classId);
  return cls?.spriteNow?.(f) ?? cls?.sprite ?? 'fighter_default';
}

/** The colour of the n-th after-image of a dash, or null for the usual one. */
export function trailColor(look: Look | undefined, n: number, clock: number): string | null {
  const colors = itemOf(look?.trail)?.colors;
  return colors ? colors[(n + Math.floor(clock * 16)) % colors.length] : null;
}
