/**
 * Placeholder pixel art, drawn in code, for sprites that don't have a PNG yet (the parked classes).
 *
 * Each placeholder is painted on a tiny canvas (e.g. 20 x 20 pixels) and then
 * scaled up in game with smoothing off, which gives the chunky pixel look.
 * Real art dropped into public/art/ replaces these automatically (see config/assets.ts).
 * Sprites that rotate face to the RIGHT.
 */
import type { SpriteId } from '../config/assets.ts';

/** A tiny pixel painter. */
class Pixels {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d')!;
  }
  px(x: number, y: number, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  }
  rect(x: number, y: number, w: number, h: number, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }
  /** Circle outline between radius r-thick and r. */
  ring(cx: number, cy: number, r: number, thick: number, color: string): void {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && d > r - thick) this.px(x, y, color);
      }
  }
  /** One-pixel line from (x0, y0) to (x1, y1). */
  line(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, color);
  }
  /** Filled circle centred on (cx, cy). Use .5 centres for even-sized circles. */
  disc(cx: number, cy: number, r: number, color: string): void {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) this.px(x, y, color);
      }
  }
}

/** Deterministic "random" so placeholder textures look the same every time. */
function noise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function fighterDefault(): HTMLCanvasElement {
  const p = new Pixels(20, 20);
  p.rect(13, 9, 7, 2, '#2a2a33'); // arm / weapon pointing right
  p.disc(10, 10, 8, '#1c1c24'); // outline
  p.disc(10, 10, 7, '#8a8fa3'); // shoulders
  p.disc(10, 10, 4, '#c9cddb'); // head
  p.rect(12, 8, 2, 1, '#1c1c24'); // eyes looking right
  p.rect(12, 11, 2, 1, '#1c1c24');
  return p.canvas;
}

// ------------------------------------------------------------------ MAGE ----
const GOLD = '#ffd34d';
const GOLD_DARK = '#b8860b';
const BLUE = '#3d6fe0';
const BLUE_DARK = '#1f3a8a';
const BLUE_LIGHT = '#7fb0ff';
const OUTLINE = '#10121c';

function mage(): HTMLCanvasElement {
  const p = new Pixels(20, 20);
  p.rect(9, 15, 10, 1, '#7a4b22'); // staff held forward
  p.disc(18.5, 15.5, 1.8, GOLD); // staff orb
  p.disc(10, 10, 8, OUTLINE);
  p.disc(10, 10, 7, BLUE); // robe / shoulders
  p.ring(10, 10, 7, 1, GOLD_DARK); // gold trim
  p.disc(10, 10, 4.5, BLUE_DARK); // hood
  p.disc(11, 10, 2.5, '#f0d0a8'); // face peeking out, looking right
  p.px(12, 9, OUTLINE);
  p.px(12, 11, OUTLINE);
  p.rect(4, 9, 3, 2, GOLD); // emblem on the back
  return p.canvas;
}

function mageBolt(): HTMLCanvasElement {
  const p = new Pixels(10, 10);
  p.disc(5, 5, 5, 'rgba(61,111,224,0.55)'); // glow
  p.disc(5, 5, 3.6, BLUE_LIGHT);
  p.disc(5, 5, 2.2, GOLD);
  p.disc(5, 5, 1, '#ffffff');
  return p.canvas;
}

function mageWatchtower(): HTMLCanvasElement {
  const p = new Pixels(20, 20);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    p.disc(10 + Math.cos(a) * 8, 10 + Math.sin(a) * 8, 1.6, GOLD_DARK); // 8 turrets
  }
  p.disc(10, 10, 8, OUTLINE);
  p.disc(10, 10, 7, '#5b5e70'); // stone
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) if (noise(x, y, 3) > 0.8 && Math.hypot(x - 9.5, y - 9.5) < 6.5) p.px(x, y, '#4b4e5e');
  p.disc(10, 10, 4.5, BLUE_DARK);
  p.disc(10, 10, 3, BLUE);
  p.disc(10, 10, 1.6, GOLD); // crystal
  return p.canvas;
}

function mageShield(): HTMLCanvasElement {
  // One piece of the curved wall, lying flat (stretched along its length in game).
  const p = new Pixels(24, 4);
  p.rect(0, 0, 24, 4, 'rgba(90,160,255,0.55)');
  p.rect(0, 1, 24, 2, 'rgba(170,210,255,0.95)');
  for (let x = 3; x < 24; x += 8) p.px(x, 1, GOLD);
  return p.canvas;
}

function teleportMarker(): HTMLCanvasElement {
  const p = new Pixels(14, 14);
  p.ring(7, 7, 7, 1, BLUE_LIGHT);
  p.ring(7, 7, 4, 1, GOLD);
  p.px(6, 6, '#fff');
  p.px(7, 7, '#fff');
  return p.canvas;
}

// ---- Ability icons (16 x 16) ----
function iconBase(bg: string): Pixels {
  const p = new Pixels(16, 16);
  p.rect(0, 0, 16, 16, OUTLINE);
  p.rect(1, 1, 14, 14, bg);
  return p;
}
function iconStaff(): HTMLCanvasElement {
  const p = iconBase(BLUE_DARK);
  p.line(3, 13, 11, 5, '#a0703a');
  p.disc(12, 4, 2.2, GOLD);
  p.px(12, 3, '#fff');
  return p.canvas;
}
function iconShield(): HTMLCanvasElement {
  const p = iconBase(BLUE_DARK);
  p.ring(8, 8, 6, 1.5, BLUE_LIGHT);
  p.line(3, 3, 6, 6, GOLD); // incoming arrow bouncing off
  p.line(6, 6, 3, 9, GOLD);
  return p.canvas;
}
function iconWatchtower(): HTMLCanvasElement {
  const p = iconBase(BLUE_DARK);
  p.line(8, 2, 8, 14, GOLD_DARK);
  p.line(2, 8, 14, 8, GOLD_DARK);
  p.line(3, 3, 13, 13, GOLD_DARK);
  p.line(13, 3, 3, 13, GOLD_DARK);
  p.disc(8, 8, 3.5, '#5b5e70');
  p.disc(8, 8, 1.6, GOLD);
  return p.canvas;
}
function iconSwitch(): HTMLCanvasElement {
  const p = iconBase(BLUE_DARK);
  p.line(3, 5, 12, 5, GOLD); // arrow right
  p.line(10, 3, 12, 5, GOLD);
  p.line(10, 7, 12, 5, GOLD);
  p.line(4, 11, 13, 11, BLUE_LIGHT); // arrow left
  p.line(4, 11, 6, 9, BLUE_LIGHT);
  p.line(4, 11, 6, 13, BLUE_LIGHT);
  return p.canvas;
}
function iconTeleport(): HTMLCanvasElement {
  const p = iconBase(BLUE_DARK);
  p.ring(5, 10, 3, 1, BLUE_LIGHT);
  p.ring(11, 5, 3, 1, GOLD);
  for (const [x, y] of [[7, 8], [8, 7], [9, 6]]) p.px(x, y, '#fff');
  return p.canvas;
}

// ---- Frog ----
const FROG_GREEN = '#5aa84a';
const FROG_DARK = '#2f6a2a';
const FROG_BELLY = '#c8e07a';
function frog(): HTMLCanvasElement {
  const p = new Pixels(20, 20);
  p.disc(10, 10, 8, OUTLINE);
  p.disc(10, 10, 7, FROG_GREEN); // body, seen from above
  p.disc(11, 10, 4, FROG_BELLY);
  p.disc(14, 6, 2.5, OUTLINE); // eyes (facing right)
  p.disc(14, 14, 2.5, OUTLINE);
  p.disc(14, 6, 1.8, '#f0f0d0');
  p.disc(14, 14, 1.8, '#f0f0d0');
  p.px(14, 6, '#111');
  p.px(14, 14, '#111');
  p.rect(3, 9, 2, 2, FROG_DARK); // spots
  p.rect(7, 4, 2, 2, FROG_DARK);
  return p.canvas;
}
function frogBelch(): HTMLCanvasElement {
  const p = new Pixels(12, 12);
  p.disc(6, 6, 6, 'rgba(160,200,80,0.45)');
  p.disc(6, 6, 4.5, 'rgba(190,220,90,0.8)');
  p.disc(5, 5, 2, 'rgba(240,250,180,0.9)');
  return p.canvas;
}
function frogGlob(): HTMLCanvasElement {
  const p = new Pixels(12, 12);
  p.disc(6, 6, 6, FROG_DARK);
  p.disc(6, 6, 5, '#7ad05a');
  p.disc(4.5, 4.5, 1.5, '#e0ffc0');
  return p.canvas;
}
function iconTongue(): HTMLCanvasElement {
  const p = iconBase(FROG_DARK);
  p.disc(4, 8, 3, FROG_GREEN);
  p.line(6, 8, 13, 5, '#e07a9a');
  p.disc(13, 5, 1.5, '#e07a9a');
  return p.canvas;
}
function iconBelch(): HTMLCanvasElement {
  const p = iconBase(FROG_DARK);
  p.disc(9, 8, 4.5, 'rgba(190,220,90,0.9)');
  p.px(3, 4, '#111');
  p.px(13, 3, '#111');
  p.px(4, 12, '#111');
  return p.canvas;
}
function iconGoop(): HTMLCanvasElement {
  const p = iconBase(FROG_DARK);
  p.disc(4, 11, 2.5, '#7ad05a');
  p.disc(8, 9, 2.5, '#7ad05a');
  p.disc(12, 6, 2.5, '#7ad05a');
  return p.canvas;
}
function iconSwallow(): HTMLCanvasElement {
  const p = iconBase(FROG_DARK);
  p.disc(8, 8, 5, FROG_GREEN);
  p.rect(8, 6, 6, 4, OUTLINE); // open mouth
  p.px(13, 8, '#ffd34d'); // a shot going in
  return p.canvas;
}
function iconHop(): HTMLCanvasElement {
  const p = iconBase(FROG_DARK);
  p.line(2, 13, 6, 5, '#c9cddb');
  p.line(6, 5, 10, 13, '#c9cddb');
  p.disc(11, 11, 2.5, FROG_GREEN);
  return p.canvas;
}

/** Only sprites without a PNG in public/art/ need one (the parked classes, mostly). */
export const PLACEHOLDERS: Partial<Record<SpriteId, () => HTMLCanvasElement>> = {
  fighter_default: fighterDefault,
  class_mage: mage,
  mage_bolt: mageBolt,
  mage_watchtower: mageWatchtower,
  mage_shield: mageShield,
  teleport_marker: teleportMarker,
  icon_mage_staff: iconStaff,
  icon_mage_shield: iconShield,
  icon_mage_watchtower: iconWatchtower,
  icon_mage_switch: iconSwitch,
  icon_mage_teleport: iconTeleport,
  class_frog: frog,
  frog_belch: frogBelch,
  frog_glob: frogGlob,
  icon_frog_tongue: iconTongue,
  icon_frog_belch: iconBelch,
  icon_frog_goop: iconGoop,
  icon_frog_swallow: iconSwallow,
  icon_frog_hop: iconHop,
};
