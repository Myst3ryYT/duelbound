/**
 * The menu background: a moving poster, drawn in code at 480 x 270 pixels and scaled up.
 * A huge fighter on a slab of their own colour, big type, barcodes and a news ticker. Every few
 * seconds it cuts to the next fighter with a glitch.
 */
import { BLUE, PINK } from '../config/palette.ts';
import { COMFORT } from '../platform/comfort.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { classInfo } from '../ui/classInfo.ts';
import { getFacings, outlineOf, washed } from './sprites.ts';
import { barcode, text, textWidth, title } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
const W = 480;
const H = 270;
const INK = '#0b0b0e';
const PAPER = '#e9e7df';
const HOT = '#ff2a1a';
const HOLD = 5; // seconds per fighter
const TICKER = 'DUELBOUND /// ONE ON ONE /// BUILD IT. BOUNCE IT. BLOW IT UP. /// NO TEAMS, NO EXCUSES /// ';

export class Backdrop {
  private c = document.createElement('canvas');
  private g: Ctx;
  private t = 0;

  constructor() {
    this.c.width = W;
    this.c.height = H;
    this.g = this.c.getContext('2d')!;
  }

  draw(ctx: Ctx, dt: number): void {
    this.t += dt;
    this.poster();
    if (!COMFORT.calm) this.glitch();

    // Scale it up to cover the window (whole pixels, no smoothing)
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const k = Math.max(1, Math.ceil(Math.max(cw / W, ch / H)));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.c, Math.round((cw - W * k) / 2), Math.round((ch - H * k) / 2), W * k, H * k);
  }

  private poster(): void {
    const { g, t } = this;
    const n = Math.floor(t / HOLD);
    const id = CLASS_ORDER[n % CLASS_ORDER.length];
    const color = classInfo(id).color;
    g.imageSmoothingEnabled = false;
    g.fillStyle = PAPER;
    g.fillRect(0, 0, W, H);

    // Dot grid on the paper side
    g.fillStyle = '#c9c7be';
    for (let y = 10; y < H; y += 10) for (let x = 6; x < 270; x += 10) g.fillRect(x, y, 1, 1);

    // The colour slab, with a slanted left edge and a halftone running into it
    g.fillStyle = color;
    for (let y = 0; y < H; y++) g.fillRect(272 - Math.floor(y / 6), y, W, 1);
    for (let i = 0; i < 9; i++)
      for (let y = 4; y < H; y += 8) {
        const s = Math.max(1, 7 - i);
        g.fillRect(266 - Math.floor(y / 6) - i * 8 - Math.floor(s / 2), y + (i % 2) * 4 - Math.floor(s / 2), s, s);
      }
    // Name, running up the edge
    const name = (getClass(id)?.name ?? '').toUpperCase();
    g.save();
    g.translate(474, 238);
    g.rotate(-Math.PI / 2);
    title(g, name, 0, -26, 24, INK);
    g.restore();

    this.globe(292, 44, 26);

    // The fighter, nine times life size
    const set = getFacings(getClass(id)?.sprite ?? '');
    if (set) {
      const f = set.front[1 + (Math.floor(t * 4) % 2)];
      const k = 10;
      const x = 288;
      const y = 40 + (Math.floor(t * 4) % 2) * 2;
      const w = f.image.width;
      const h = f.image.height;
      g.drawImage(washed(f.image, INK), x + 10, y + 10, w * k, h * k);
      g.drawImage(outlineOf(f.image, INK), x - k / 2, y - k / 2, w * k + k, h * k + k);
      g.drawImage(f.image, x, y, w * k, h * k);
    }

    // Print marks
    g.fillStyle = INK;
    for (const [x, y] of [[14, 14], [250, 14], [14, 236], [458, 14]]) {
      g.fillRect(x - 4, y, 9, 1);
      g.fillRect(x, y - 4, 1, 9);
    }
    barcode(g, 372, 20, 60, 10, INK, n + 3, 1);
    text(g, `NO.${String((n % CLASS_ORDER.length) + 1).padStart(2, '0')}`, 372, 10, 8, INK);
    g.fillStyle = HOT;
    g.fillRect(262, 0, 7, 20);

    // Ticker
    g.fillStyle = INK;
    g.fillRect(0, 250, W, 20);
    const tw = textWidth(g, TICKER, 8);
    for (let x = -Math.floor((t * 30) % tw); x < W; x += tw) text(g, TICKER, x, 257, 8, PINK);
  }

  /** A slowly turning wireframe globe. */
  private globe(cx: number, cy: number, r: number): void {
    const { g, t } = this;
    g.fillStyle = INK;
    const dot = (x: number, y: number) => g.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
    for (let a = 0; a < 130; a++) {
      const s = (a / 130) * Math.PI * 2;
      dot(Math.cos(s) * r, Math.sin(s) * r);
      for (let m = 0; m < 3; m++) dot(Math.cos(s) * r * Math.cos(t * 0.6 + (m * Math.PI) / 3), Math.sin(s) * r);
    }
    for (const lat of [-0.6, 0, 0.6]) {
      const w = Math.cos(lat) * r;
      for (let x = -w; x <= w; x += 1) dot(x, Math.sin(lat) * r);
    }
  }

  /** Right after a cut: slices of the picture jump sideways for a moment. */
  private glitch(): void {
    const since = this.t % HOLD;
    if (since > 0.28 && since < HOLD - 0.08) return;
    const { g } = this;
    for (let i = 0; i < 7; i++) {
      const y = Math.floor(Math.random() * 240);
      const h = 3 + Math.floor(Math.random() * 18);
      const dx = Math.floor((Math.random() - 0.5) * 60);
      g.drawImage(this.c, 200, y, 280, h, 200 + dx, y, 280, h);
      g.fillStyle = [BLUE, PINK, INK][i % 3];
      if (i < 3) g.fillRect(210 + Math.floor(Math.random() * 200), y, 20 + Math.floor(Math.random() * 60), 2);
    }
  }
}
