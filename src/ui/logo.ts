/**
 * The logo on the main menu. It arrives in pieces: strips of it shoot in from both sides, first as flat pink
 * and blue, then they lock together with a slam and a shower of pixels. After that it can't quite sit
 * still: now and then a few strips slip, or a line of light runs over it. Click it to see it again.
 */
import { COMFORT } from '../platform/comfort.ts';
import { washed } from '../render/sprites.ts';

const W = 232; // the picture
const H = 84;
const PAD_X = 24; // room around it for flying pieces
const PAD_Y = 16;
const ROWS = 12;
const COLS = 4;
const IN = 0.75; // seconds until the slam
const PINK = '#ff5fb0';
const BLUE = '#43b4ff';

interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
  from: number; // where it starts, sideways
  start: number;
  end: number;
}

export class Logo {
  readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private img = new Image();
  private pieces: Piece[] = [];
  private bits: { x: number; y: number; vx: number; vy: number; c: string; s: number }[] = [];
  private began = 0;
  private glitchAt = 0;
  private glitchEnd = 0;
  private timer = 0;

  constructor() {
    this.canvas.width = W + PAD_X * 2;
    this.canvas.height = H + PAD_Y * 2;
    this.canvas.className = 'logo';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Duelbound');
    this.img.onload = () => this.draw();
    this.img.src = `${import.meta.env.BASE_URL}art/logo.png`;
    this.canvas.addEventListener('click', () => this.play());
    this.canvas.addEventListener('mouseenter', () => this.glitch());
  }

  /** Come in from the start. */
  play(): void {
    this.began = performance.now() / 1000;
    this.glitchAt = this.began + IN + 2;
    this.glitchEnd = 0;
    this.pieces = [];
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const start = Math.random() * 0.3 + (r / ROWS) * 0.12;
        this.pieces.push({ x: (c * W) / COLS, y: (r * H) / ROWS, w: W / COLS, h: H / ROWS, from: (r % 2 ? 1 : -1) * (180 + Math.random() * 160), start, end: start + 0.2 + Math.random() * 0.1 });
      }
    this.bits = Array.from({ length: 70 }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 240;
      return { x: PAD_X + Math.random() * W, y: PAD_Y + H * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, c: [PINK, BLUE, '#0b0b0e', '#e9e7df'][i % 4], s: 1 + (i % 3) };
    });
    if (!this.timer) this.timer = window.setInterval(() => this.draw(), 33);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = 0;
  }

  private glitch(): void {
    if (this.glitchEnd < performance.now() / 1000) this.glitchEnd = performance.now() / 1000 + 0.22;
  }

  private draw(): void {
    const { g, img } = this;
    if (!img.complete || !img.naturalWidth) return;
    const now = performance.now() / 1000;
    const t = now - this.began;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (COMFORT.calm) return void g.drawImage(img, PAD_X, PAD_Y);

    if (t < IN) return this.arrive(t);

    // The slam: white, then pulled apart into pink and blue, then whole.
    const s = t - IN;
    const shake = s < 0.24 ? Math.round((1 - s / 0.24) * 5) * (Math.floor(s * 30) % 2 ? 1 : -1) : 0;
    if (now > this.glitchAt) {
      this.glitch();
      this.glitchAt = now + 2.5 + Math.random() * 4;
    }
    const split = Math.abs(shake);
    if (split) {
      g.drawImage(washed(img, PINK), PAD_X - split * 2, PAD_Y);
      g.drawImage(washed(img, BLUE), PAD_X + split * 2, PAD_Y);
    }
    g.drawImage(s < 0.07 ? washed(img, '#ffffff') : img, PAD_X + shake, PAD_Y);
    if (now < this.glitchEnd) this.slip();

    // A stripe of light, every few seconds.
    const shine = (s % 4.5) * 420 - 60;
    if (shine < W + 60) {
      g.save();
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,255,0.55)';
      for (let y = 0; y < H; y += 4) g.fillRect(PAD_X + Math.round(shine) - Math.floor(y / 2), PAD_Y + y, 14, 4);
      g.restore();
    }
    if (s < 0.6)
      for (const b of this.bits) {
        const size = s > 0.4 ? 1 : b.s;
        g.fillStyle = b.c;
        g.fillRect(Math.round(b.x + b.vx * s), Math.round(b.y + b.vy * s + 200 * s * s), size, size);
      }
  }

  private arrive(t: number): void {
    const { g, img } = this;
    this.pieces.forEach((p, i) => {
      if (t < p.start) return;
      const k = Math.min(1, (t - p.start) / (p.end - p.start));
      const dx = Math.round(((1 - k) * (1 - k) * p.from) / 4) * 4; // fast, then braking, in chunky steps
      const age = t - p.end;
      const pic = k < 1 ? washed(img, i % 2 ? PINK : BLUE) : age < 0.05 ? washed(img, '#ffffff') : img;
      g.drawImage(pic, p.x, p.y, p.w, p.h, PAD_X + p.x + dx, PAD_Y + p.y, p.w, p.h);
      if (k < 1) {
        g.fillStyle = i % 2 ? PINK : BLUE; // speed line
        g.fillRect(PAD_X + p.x + dx + (p.from > 0 ? p.w : -30), PAD_Y + p.y + 3, 30, 1);
      }
    });
  }

  /** A few strips out of place, with their colours coming apart. */
  private slip(): void {
    const { g, img } = this;
    for (let i = 0; i < 5; i++) {
      const y = Math.floor(Math.random() * (H - 10));
      const h = 2 + Math.floor(Math.random() * 11);
      const dx = Math.round((Math.random() - 0.5) * 26);
      g.clearRect(0, PAD_Y + y, this.canvas.width, h);
      g.drawImage(washed(img, i % 2 ? PINK : BLUE), 0, y, W, h, PAD_X + dx * 1.6, PAD_Y + y, W, h);
      g.drawImage(img, 0, y, W, h, PAD_X + dx, PAD_Y + y, W, h);
    }
  }
}
