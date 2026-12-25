/** A few small squares that jump out of a button when you press it. (Off with "Calm menus".) */
import { COMFORT } from '../platform/comfort.ts';

const COLORS = ['#ff5fb0', '#43b4ff', '#e9e7df'];
const LIFE = 0.3; // seconds

export class MenuFx {
  private c = document.createElement('canvas');
  private g = this.c.getContext('2d')!;
  private timer = 0;
  private at = 0;
  private bits: { x: number; y: number; vx: number; vy: number; color: string }[] = [];

  constructor(parent: HTMLElement) {
    this.c.className = 'menu-fx';
    this.c.hidden = true;
    parent.appendChild(this.c);
    parent.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest?.('button');
      if (b && !b.disabled && !b.closest('.dev-panel') && !COMFORT.calm) this.burst(e.clientX, e.clientY);
    });
  }

  private burst(x: number, y: number): void {
    const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 2;
    this.c.width = Math.ceil(window.innerWidth / u);
    this.c.height = Math.ceil(window.innerHeight / u);
    this.c.hidden = false;
    this.at = performance.now() / 1000;
    this.bits = Array.from({ length: 6 }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const v = 30 + Math.random() * 60;
      return { x: x / u, y: y / u, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: COLORS[i % 3] };
    });
    // (a timer, not requestAnimationFrame, so it also finishes in a window nobody is looking at)
    if (!this.timer) this.timer = window.setInterval(() => this.draw(), 30);
  }

  private draw(): void {
    const t = performance.now() / 1000 - this.at;
    this.g.clearRect(0, 0, this.c.width, this.c.height);
    if (t > LIFE) {
      clearInterval(this.timer);
      this.timer = 0;
      this.c.hidden = true;
      return;
    }
    for (const p of this.bits) {
      const s = t > LIFE * 0.6 ? 1 : 2;
      this.g.fillStyle = p.color;
      this.g.fillRect(Math.round(p.x + p.vx * t), Math.round(p.y + p.vy * t), s, s);
    }
  }
}
