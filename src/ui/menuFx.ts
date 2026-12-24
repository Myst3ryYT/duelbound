/**
 * Menu effects, all in chunky interface pixels on one canvas over the menus:
 *  - wipe()    the old screen breaks up into blocks and the new one is underneath
 *  - burst()   little squares jump out of a button when you press it
 *  - decode()  a title that scrambles for a moment before it can be read
 * "Calm menus" in the settings (or the computer's own "reduce motion") switches them all off.
 */
import { COMFORT } from '../platform/comfort.ts';

const COLORS = ['#ff5fb0', '#43b4ff', '#e9e7df'];
const BLOCK = 16; // interface pixels
const WIPE = 0.34; // seconds

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
}

export class MenuFx {
  private c = document.createElement('canvas');
  private g = this.c.getContext('2d')!;
  private timer = 0;
  private wipeAt = -9;
  private blocks: { x: number; y: number; at: number; color: string }[] = [];
  private bits: Bit[] = [];
  private burstAt = -9;

  constructor(parent: HTMLElement) {
    this.c.className = 'menu-fx';
    this.c.hidden = true;
    parent.appendChild(this.c);
    parent.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest?.('button');
      if (b && !b.disabled && !b.closest('.dev-panel')) this.burst(e.clientX, e.clientY);
    });
  }

  wipe(): void {
    if (COMFORT.calm) return;
    this.start();
    const cols = Math.ceil(this.c.width / BLOCK);
    const rows = Math.ceil(this.c.height / BLOCK);
    this.blocks = [];
    // Blocks vanish from left to right, but not in a straight line.
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const at = (x / cols) * 0.55 + Math.random() * 0.45;
        this.blocks.push({ x, y, at, color: Math.random() < 0.16 ? COLORS[Math.floor(Math.random() * 3)] : '#0b0b0e' });
      }
    this.wipeAt = performance.now() / 1000;
    this.draw();
  }

  private burst(x: number, y: number): void {
    if (COMFORT.calm) return;
    this.start();
    const k = this.c.width / window.innerWidth;
    this.burstAt = performance.now() / 1000;
    this.bits = Array.from({ length: 14 }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * 150;
      return { x: x * k, y: y * k, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, size: 2 + (i % 3), color: COLORS[i % 3] };
    });
  }

  private start(): void {
    const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 2;
    this.c.width = Math.ceil(window.innerWidth / u);
    this.c.height = Math.ceil(window.innerHeight / u);
    this.c.hidden = false;
    // (a timer, not requestAnimationFrame, so it also finishes in a window nobody is looking at)
    if (!this.timer) this.timer = window.setInterval(() => this.draw(), 30);
  }

  private draw(): void {
    const { g } = this;
    const now = performance.now() / 1000;
    const t = (now - this.wipeAt) / WIPE;
    const b = now - this.burstAt;
    g.clearRect(0, 0, this.c.width, this.c.height);
    if (t >= 1 && b > 0.45) {
      clearInterval(this.timer);
      this.timer = 0;
      this.c.hidden = true;
      return;
    }
    if (t < 1)
      for (const k of this.blocks) {
        const left = k.at - t; // shrinks away in three steps
        if (left <= 0) continue;
        const s = left > 0.12 ? BLOCK : left > 0.06 ? 10 : 4;
        g.fillStyle = left < 0.12 && k.color === '#0b0b0e' ? COLORS[(k.x + k.y) % 3] : k.color;
        g.fillRect(k.x * BLOCK + (BLOCK - s) / 2, k.y * BLOCK + (BLOCK - s) / 2, s, s);
      }
    if (b <= 0.45)
      for (const p of this.bits) {
        const s = b > 0.3 ? 1 : p.size;
        g.fillStyle = p.color;
        g.fillRect(Math.round(p.x + p.vx * b), Math.round(p.y + p.vy * b + 260 * b * b), s, s);
      }
  }
}

const NOISE = 'ABCDEFGHKLMNPRSTUVXZ0123456789#/+=';
const decoding = new WeakMap<HTMLElement, { text: string; shown: string }>();

/** Scramble the titles inside `root` for a moment. */
export function decodeTitles(root: HTMLElement): void {
  if (COMFORT.calm) return;
  for (const el of root.querySelectorAll<HTMLElement>('h1, h1 > span')) if (!el.children.length && el.textContent) decode(el);
}

function decode(el: HTMLElement): void {
  const old = decoding.get(el);
  const text = old && old.shown === el.textContent ? old.text : el.textContent!; // (already scrambling: the real text is in there)
  const mine = { text, shown: el.textContent! };
  decoding.set(el, mine);
  let step = 0;
  const steps = 9;
  const go = () => {
    if (decoding.get(el) !== mine || el.textContent !== mine.shown) return; // someone wrote something new: leave it
    step++;
    const clear = Math.floor((step / steps) * text.length);
    mine.shown = step >= steps ? text : [...text].map((ch, i) => (i < clear || ch === ' ' ? ch : NOISE[Math.floor(Math.random() * NOISE.length)])).join('');
    el.textContent = mine.shown;
    if (step < steps) setTimeout(go, 34);
    else decoding.delete(el);
  };
  go();
}
