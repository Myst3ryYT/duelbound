/**
 * The view: the game is laid out on a fixed 1920 x 1080 "screen", which is
 * scaled to fit the browser window (black bars on two sides if the window has another shape).
 * The arena sits in the middle of that screen. If it's bigger than the screen (2v2), a camera follows you (follow).
 */
import { ART_PIXEL } from '../config/assets.ts';
import { COMFORT } from '../platform/comfort.ts';
import { clamp } from '../sim/math.ts';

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
  offsetX = 0; // where the 1920x1080 area starts in the picture (window pixels)
  offsetY = 0;
  // Where the picture is: its top left corner in the window (window pixels), and how big it ends up (real screen pixels).
  left = 0;
  top = 0;
  outW = 1;
  outH = 1;
  arenaSize = 960;

  constructor(private canvas: HTMLCanvasElement) {}

  /**
   * Resize the canvas backing store to the window (call every frame; cheap if unchanged).
   * `glow` = the shaders are needed anyway. Without them it's quicker to draw it at full size (up to a point).
   * `fight` = a fight, not the menus. `enlarge` = the shaders (post.ts) can blow the picture up, so it may be drawn smaller.
   */
  fit(fight = false, enlarge = false, glow = true): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    // One art pixel (3 world units) has to be a whole number of canvas pixels, or some would come out bigger than others.
    // In a fight one art pixel is also a whole number of SCREEN pixels: perfectly sharp, with black around it if the window has
    // another size. The canvas is only as big as the picture then: every pixel costs time, most of all in Firefox.
    // The menus, a tiny window, or "Fill the window" in Settings: the picture is stretched to fit, a little softer.
    // (Drawn one size down and enlarged by the shaders, or else one size up and shrunk by the browser.)
    const real = window.devicePixelRatio || 1;
    const fit = Math.min(w / SCREEN_W, h / SCREEN_H);
    const wanted = fit * real * ART_PIXEL; // screen pixels per art pixel
    const sharp = Math.floor(wanted + 0.001);
    if (fight && !COMFORT.fill && sharp >= 2) {
      const steps = enlarge && (glow || sharp > 3) ? Math.min(MOST, sharp) : sharp;
      this.scale = sharp / (ART_PIXEL * real);
      this.dpr = (steps / sharp) * real;
      this.offsetX = this.offsetY = 0;
      this.outW = (SCREEN_W / ART_PIXEL) * sharp;
      this.outH = (SCREEN_H / ART_PIXEL) * sharp;
      // (from a whole screen pixel, or it would all be blurry after all)
      this.left = Math.floor((Math.round(w * real) - this.outW) / 2) / real;
      this.top = Math.floor((Math.round(h * real) - this.outH) / 2) / real;
      this.resize((SCREEN_W / ART_PIXEL) * steps, (SCREEN_H / ART_PIXEL) * steps);
      return;
    }
    const down = enlarge && sharp >= 2; // (at 1, there'd be nothing in between two art pixels: things would move in jerks)
    const soft = sharp < wanted * 0.93 || (down && sharp > MOST);
    const steps = down ? Math.min(MOST, sharp) : Math.ceil(wanted);
    const dpr = soft ? (steps / wanted) * real : real;
    this.dpr = dpr;
    this.scale = soft ? fit : sharp / (ART_PIXEL * real);
    this.left = this.top = 0;
    this.outW = Math.round(w * real);
    this.outH = Math.round(h * real);
    this.resize(Math.round(w * dpr), Math.round(h * dpr));
    // Start on a whole canvas pixel too, or neighbouring pictures round to different sides.
    this.offsetX = Math.round(((w - SCREEN_W * this.scale) / 2) * dpr) / dpr;
    this.offsetY = Math.round(((h - SCREEN_H * this.scale) / 2) * dpr) / dpr;
  }

  /** The canvas always covers the window, so clicks beside the picture count too. The black around it is padding. */
  private resize(w: number, h: number): void {
    const { canvas, left, top } = this;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const real = window.devicePixelRatio || 1;
    const right = window.innerWidth - left - this.outW / real;
    const bottom = window.innerHeight - top - this.outH / real;
    const padding = left || top ? `${top}px ${right}px ${bottom}px ${left}px` : '0px';
    if (canvas.style.padding !== padding) canvas.style.padding = padding;
  }

  /** The nearest spot (in world units) that is a whole canvas pixel: much finer than an art pixel, so things move smoothly. */
  snap(v: number): number {
    const k = this.scale * this.dpr;
    return Math.round(v * k) / k;
  }

  /** Top-left of the arena in screen units. */
  get arenaX(): number {
    return this.windowX - this.camX;
  }
  get arenaY(): number {
    return (SCREEN_H - this.shown) / 2 - this.camY;
  }
  /** How much of the arena you can see (its width and height), and where that starts on the screen. */
  get shown(): number {
    return Math.min(this.arenaSize, SCREEN_H);
  }
  get windowX(): number {
    return (SCREEN_W - this.shown) / 2;
  }
  // The top left corner of the part of the arena you see.
  camX = 0;
  camY = 0;
  private camAt = 0; // the size of the arena it was set up for

  /** Keep (x, y) in the middle, a bit towards the crosshair (screen units), without looking past the arena's edge. */
  follow(x: number, y: number, cross: { x: number; y: number } | null, dt: number): void {
    const most = this.arenaSize - this.shown;
    const lean = (v: number, mid: number) => (cross ? clamp(v - mid, -this.shown / 2, this.shown / 2) * 0.3 : 0);
    const wx = clamp(x - this.shown / 2 + lean(cross?.x ?? 0, SCREEN_W / 2), 0, most);
    const wy = clamp(y - this.shown / 2 + lean(cross?.y ?? 0, SCREEN_H / 2), 0, most);
    const k = this.camAt === this.arenaSize ? 1 - Math.exp(-dt * 9) : 1; // (another arena: jump there)
    this.camAt = this.arenaSize;
    this.camX += (wx - this.camX) * k;
    this.camY += (wy - this.camY) * k;
  }

  /** Browser mouse position -> 1920x1080 screen units. (In the black beside the picture: the edge, so you never lose the crosshair.) */
  clientToScreen = (clientX: number, clientY: number): { x: number; y: number } => ({
    x: clamp((clientX - this.left - this.offsetX) / this.scale, 0, SCREEN_W),
    y: clamp((clientY - this.top - this.offsetY) / this.scale, 0, SCREEN_H),
  });

  /** Screen units -> world (arena) units. */
  screenToWorld = (sx: number, sy: number): { x: number; y: number } => {
    return { x: sx - this.arenaX, y: sy - this.arenaY };
  };
}
