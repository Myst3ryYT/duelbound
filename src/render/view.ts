/**
 * The view: the game is laid out on a fixed 1920 x 1080 "screen", which is
 * scaled to fit the browser window (black bars on two sides if the window has another shape).
 * The arena sits in the middle of that screen.
 */
import { ART_PIXEL } from '../config/assets.ts';

export const SCREEN_W = 1920;
export const SCREEN_H = 1080;
/**
 * Canvas pixels per art pixel in a fight, at most: more isn't sharper, things only move in finer steps, and it's slower.
 * Firefox (and what's built on it, like Zen) hands the picture to the shaders far slower than Chrome does, so less there.
 */
const MOST = typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent) ? 2 : 3;

export class View {
  scale = 1; // window pixels per screen unit
  dpr = 1; // canvas pixels per window pixel
  offsetX = 0; // where the 1920x1080 area starts in the window (CSS pixels)
  offsetY = 0;
  arenaSize = 960;

  constructor(private canvas: HTMLCanvasElement) {}

  /**
   * Resize the canvas backing store to the window (call every frame; cheap if unchanged).
   * `enlarge` = the shaders (post.ts) will blow the picture up to the window, so it may be drawn smaller than that.
   */
  fit(enlarge = false): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    // One art pixel (3 world units) has to be a whole number of canvas pixels, or some would come out bigger than others.
    // The biggest whole number that fits the window is best: perfectly sharp. But in many windows (a laptop, a browser that
    // isn't full screen) that leaves a lot of room unused. Then we draw one size down, and the shaders enlarge the finished
    // picture to fit, with hard edges. Without them (menus): one size up, and the browser shrinks it, a tiny bit softer.
    // Why down in a fight: every canvas pixel costs time there, most of all in Firefox. That's also why there's a MOST.
    const real = window.devicePixelRatio || 1;
    const fit = Math.min(w / SCREEN_W, h / SCREEN_H);
    const wanted = fit * real * ART_PIXEL; // screen pixels per art pixel
    const sharp = Math.floor(wanted + 0.001);
    const down = enlarge && sharp >= 2; // (at 1, there'd be nothing in between two art pixels: things would move in jerks)
    const soft = sharp < wanted * 0.93 || (down && sharp > MOST);
    const steps = down ? Math.min(MOST, sharp) : Math.ceil(wanted);
    const dpr = soft ? (steps / wanted) * real : real;
    this.dpr = dpr;
    this.scale = soft ? fit : sharp / (ART_PIXEL * real);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
    }
    // Start on a whole canvas pixel too, or neighbouring pictures round to different sides.
    this.offsetX = Math.round(((w - SCREEN_W * this.scale) / 2) * dpr) / dpr;
    this.offsetY = Math.round(((h - SCREEN_H * this.scale) / 2) * dpr) / dpr;
  }

  /** The nearest spot (in world units) that is a whole canvas pixel: much finer than an art pixel, so things move smoothly. */
  snap(v: number): number {
    const k = this.scale * this.dpr;
    return Math.round(v * k) / k;
  }

  /** Top-left of the arena in screen units. */
  get arenaX(): number {
    return (SCREEN_W - this.arenaSize) / 2;
  }
  get arenaY(): number {
    return (SCREEN_H - this.arenaSize) / 2;
  }

  /** Browser mouse position -> 1920x1080 screen units. */
  clientToScreen = (clientX: number, clientY: number): { x: number; y: number } => {
    const r = this.canvas.getBoundingClientRect();
    return { x: (clientX - r.left - this.offsetX) / this.scale, y: (clientY - r.top - this.offsetY) / this.scale };
  };

  /** Screen units -> world (arena) units. */
  screenToWorld = (sx: number, sy: number): { x: number; y: number } => {
    return { x: sx - this.arenaX, y: sy - this.arenaY };
  };
}
