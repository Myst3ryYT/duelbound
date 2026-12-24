/**
 * What shop items look like in the game (what there is and what it costs: config/cosmetics.ts).
 * Paint swaps the colours of a fighter's clothes for another set, going from dark to light. Skin, hair,
 * weapons and outlines stay as they are, so everyone is still easy to recognise.
 */
import { itemOf, type Look } from '../config/cosmetics.ts';
import { getClass } from '../sim/classes/registry.ts';
import { getFacings, type Facings, type Sprite } from './sprites.ts';

/** The colours of each fighter's clothes, dark to light. (A new fighter: list theirs here. Not listed = can't be painted.) */
const CLOTHES: Record<string, string[]> = {
  sheriff: ['#4d1f25', '#5c322a', '#663931', '#6d4334', '#8f563b'],
  refractor: ['#26102f', '#2e123e', '#4c2362', '#5a2a72', '#6e3488', '#8a44a8', '#c57ae0'],
  builder: ['#6e2a1c', '#a04a28', '#a85a12', '#d8641c', '#f0902a', '#ffc04d', '#ffee9a'],
  conductor: ['#141a38', '#1c2750', '#26346a', '#364a8e', '#3d529c', '#5a7ad0'],
  slugger: ['#8a1024', '#e0203c', '#ff7080', '#f08a94'],
  mage: ['#0e3a44', '#14525c', '#1a6a72', '#2a9298', '#16c7c0', '#a8fbf0'],
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const done = new WeakMap<Facings, Map<string, Facings>>();

/** This fighter's frames, painted if their look says so. */
export function dressed(classId: string, look: Look | undefined): Facings | undefined {
  const plain = getFacings(getClass(classId)?.sprite ?? '');
  const colors = itemOf(look?.paint)?.colors;
  const clothes = CLOTHES[classId];
  if (!plain || !colors || !clothes) return plain;
  let made = done.get(plain);
  if (!made) done.set(plain, (made = new Map()));
  let f = made.get(look!.paint!);
  if (!f) {
    const swap = new Map(clothes.map((c, i) => [rgb(c).join(), rgb(colors[Math.min(colors.length - 1, Math.floor((i / clothes.length) * colors.length))])]));
    const paint = (s: Sprite) => ({ ...s, image: repaint(s.image, swap) });
    f = { front: plain.front.map(paint), side: plain.side.map(paint), back: plain.back.map(paint) };
    made.set(look!.paint!, f);
  }
  return f;
}

function repaint(image: Sprite['image'], swap: Map<string, number[]>): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d')!;
  g.drawImage(image, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const to = d.data[i + 3] && swap.get(`${d.data[i]},${d.data[i + 1]},${d.data[i + 2]}`);
    if (to) d.data.set(to, i);
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** The colour of the n-th after-image of a dash, or null for the usual one. */
export function trailColor(look: Look | undefined, n: number, clock: number): string | null {
  const colors = itemOf(look?.trail)?.colors;
  return colors ? colors[(n + Math.floor(clock * 16)) % colors.length] : null;
}
