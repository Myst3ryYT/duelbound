/**
 * Loads every sprite listed in config/assets.ts from public/art/.
 * PNGs are always drawn at 3 world units per pixel (ART_PIXEL), so nothing ever ends up with
 * different sized pixels. A missing PNG falls back to its code-drawn placeholder.
 */
import { ART_PIXEL, SHEETS, SPRITES, type SpriteId } from '../config/assets.ts';
import { FRAME_H, FRAME_W, POSES, type PoseName } from '../config/poses.ts';
import { PLACEHOLDERS } from './placeholders.ts';

export interface Sprite {
  image: HTMLCanvasElement | HTMLImageElement;
  size: number; // drawn width in world units
  aspect: number; // height / width of the image
}

type Pic = Sprite['image'];
const sprites = new Map<string, Sprite>();

/** Which way someone is turned: towards us (aiming down), to the right (flip it for left), or away (aiming up). */
export const FRONT = 0;
export const SIDE = 1;
export const BACK = 2;
export type Facing = 0 | 1 | 2;

/** The part of a frame that menus show: a fighter standing there, without the room for their kicks (21 x 29). */
const ICON = { x: 12, y: 5, w: 21, h: 29 };

/** A character sheet (tools/art/rig.py). Frames are cut out, and painted, the first time they're needed. */
export class Sheet {
  private frames: Sprite[] = [];
  private icons: Sprite[] = [];
  constructor(private make: (facing: Facing, column: number) => Pic) {}

  /** The n-th frame of a pose. */
  frame(facing: Facing, column: number): Sprite {
    return (this.frames[facing * 100 + column] ??= { image: this.make(facing, column), size: FRAME_W * ART_PIXEL, aspect: FRAME_H / FRAME_W });
  }

  /** Cut to size for a menu. */
  icon(facing: Facing = FRONT, pose: PoseName = 'stand', n = 0): Sprite {
    const column = POSES[pose][0] + n;
    return (this.icons[facing * 100 + column] ??= { image: cut(this.frame(facing, column).image, ICON.x, ICON.y, ICON.w, ICON.h), size: ICON.w * ART_PIXEL, aspect: ICON.h / ICON.w });
  }
}
const sheets = new Map<string, Sheet>();

function load(file: string, onload: (img: HTMLImageElement) => void): void {
  const img = new Image();
  img.onload = () => onload(img);
  img.onerror = () => {}; // no such file: keep the placeholder
  img.src = `${import.meta.env.BASE_URL}art/${file}`;
}

function cut(img: Pic, x: number, y: number, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(img, -x, -y);
  return c;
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
    sprites.set(id, { image: blank, size: ICON.w * ART_PIXEL, aspect: ICON.h / ICON.w });
    load(SHEETS[id].file, (img) => {
      const sheet = new Sheet((facing, column) => cut(img, column * FRAME_W, facing * FRAME_H, FRAME_W, FRAME_H));
      sheets.set(id, sheet);
      sprites.set(id, sheet.icon()); // (for menus)
    });
  }
}

/** The character sheet with this sprite id, once it has loaded. */
export function getSheet(id: string): Sheet | undefined {
  return sheets.get(id);
}

export function getSprite(id: SpriteId): Sprite {
  return sprites.get(id)!;
}

/** Look up a sprite by a name coming from the simulation (which only knows plain strings). */
export function findSprite(name: string): Sprite | undefined {
  return sprites.get(name);
}

// ------------------------------------------------- recoloured copies (made once, then reused) ----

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

/**
 * The picture and its outline in one, so it's one thing to draw instead of two (one pixel bigger on every side).
 * `wash` = a colour painted over the picture first.
 */
const inks = new Map<string, WeakMap<Pic, HTMLCanvasElement>>();
export function inked(image: Pic, outline: string, wash = ''): HTMLCanvasElement {
  return cached(inks, outline + wash, image, () => {
    const c = document.createElement('canvas');
    c.width = widthOf(image) + 2;
    c.height = heightOf(image) + 2;
    const g = c.getContext('2d')!;
    g.drawImage(outlineOf(image, outline), 0, 0);
    g.drawImage(wash ? washed(image, wash) : image, 1, 1);
    return c;
  });
}
