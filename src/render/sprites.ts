/**
 * Loads every sprite listed in config/assets.ts from public/art/.
 * PNGs are always drawn at 3 world units per pixel (ART_PIXEL), so nothing ever ends up with
 * different sized pixels. A missing PNG falls back to its code-drawn placeholder.
 */
import { ART_PIXEL, SHEETS, SPRITES, type SpriteId } from '../config/assets.ts';
import { PLACEHOLDERS } from './placeholders.ts';

export interface Sprite {
  image: HTMLCanvasElement | HTMLImageElement;
  size: number; // drawn width in world units
  aspect: number; // height / width of the image
}

const sprites = new Map<string, Sprite>();

/** The three facings of a sprite-sheet character. */
export interface Facings {
  front: Sprite[]; // aiming down: [idle, walk 1, walk 2]
  side: Sprite[]; // aiming right (flip it for left)
  back: Sprite[]; // aiming up
}
const facings = new Map<string, Facings>();

function load(file: string, onload: (img: HTMLImageElement) => void): void {
  const img = new Image();
  img.onload = () => onload(img);
  img.onerror = () => {}; // no such file: keep the placeholder
  img.src = `${import.meta.env.BASE_URL}art/${file}`;
}

/** Cut frame `i` (of `n`) out of a sheet. */
function cut(img: HTMLImageElement, i: number, n: number): Sprite {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth / n;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, -i * c.width, 0);
  return { image: c, size: c.width * ART_PIXEL, aspect: c.height / c.width };
}

/** The Frog (parked) and a fighter without a class have no picture files: don't go asking the server for them. */
const NO_PICTURE = /frog|^fighter_default$/;

export function loadSprites(): void {
  const blank = document.createElement('canvas');
  blank.width = blank.height = 1;
  for (const id of Object.keys(SPRITES) as (keyof typeof SPRITES)[]) {
    const ph = PLACEHOLDERS[id]?.() ?? blank; // (blank until the picture has loaded)
    sprites.set(id, { image: ph, size: SPRITES[id].size, aspect: ph.height / ph.width });
    if (NO_PICTURE.test(id)) continue;
    load(SPRITES[id].file, (img) => sprites.set(id, { image: img, size: img.naturalWidth * ART_PIXEL, aspect: img.naturalHeight / img.naturalWidth }));
  }
  for (const id of Object.keys(SHEETS) as (keyof typeof SHEETS)[]) {
    sprites.set(id, { image: blank, size: 63, aspect: 27 / 21 });
    load(SHEETS[id].file, (img) => {
      const f = Array.from({ length: SHEETS[id].frames }, (_, i) => cut(img, i, SHEETS[id].frames));
      facings.set(id, { front: f.slice(0, 3), side: f.slice(3, 6), back: f.slice(6, 9) });
      sprites.set(id, f[0]); // menus show the front view
    });
  }
}

/** The facing frames for a sprite id, if it comes from a sheet. */
export function getFacings(id: string): Facings | undefined {
  return facings.get(id);
}

export function getSprite(id: SpriteId): Sprite {
  return sprites.get(id)!;
}

/** Look up a sprite by a name coming from the simulation (which only knows plain strings). */
export function findSprite(name: string): Sprite | undefined {
  return sprites.get(name);
}

// ------------------------------------------------- recoloured copies (made once, then reused) ----

type Pic = Sprite['image'];
const widthOf = (p: Pic) => (p instanceof HTMLImageElement ? p.naturalWidth : p.width);
const heightOf = (p: Pic) => (p instanceof HTMLImageElement ? p.naturalHeight : p.height);
const washes = new Map<string, WeakMap<Pic, HTMLCanvasElement>>();
const outlines = new Map<string, WeakMap<Pic, HTMLCanvasElement>>();

function cached(store: Map<string, WeakMap<Pic, HTMLCanvasElement>>, color: string, image: Pic, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let m = store.get(color);
  if (!m) store.set(color, (m = new WeakMap()));
  let c = m.get(image);
  if (!c) m.set(image, (c = make()));
  return c;
}

/** The picture with `color` painted over its own pixels (white = hit flash, see-through red = enemy). */
export function washed(image: Pic, color: string): HTMLCanvasElement {
  return cached(washes, color, image, () => {
    const c = document.createElement('canvas');
    c.width = widthOf(image);
    c.height = heightOf(image);
    const g = c.getContext('2d')!;
    g.drawImage(image, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  });
}

/** The same fighter, crouched by `n` pixels: everything above the legs sinks down over them. */
const crouches = new Map<string, WeakMap<object, HTMLCanvasElement>>();
export function crouched(image: Pic, n: number): HTMLCanvasElement {
  return cached(crouches, String(n), image, () => {
    const c = document.createElement('canvas');
    const [w, h] = [(c.width = widthOf(image)), (c.height = heightOf(image))];
    const waist = Math.round(h * 0.8);
    const g = c.getContext('2d')!;
    g.drawImage(image, 0, waist + n, w, h - waist - n, 0, waist + n, w, h - waist - n);
    g.drawImage(image, 0, 0, w, waist, 0, n, w, waist);
    return c;
  });
}

/** Just a one-pixel outline around the picture (the canvas is one pixel bigger on every side). */
export function outlineOf(image: Pic, color: string): HTMLCanvasElement {
  return cached(outlines, color, image, () => {
    const solid = washed(image, color);
    const c = document.createElement('canvas');
    c.width = solid.width + 2;
    c.height = solid.height + 2;
    const g = c.getContext('2d')!;
    for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(solid, x, y);
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(solid, 1, 1);
    return c;
  });
}
