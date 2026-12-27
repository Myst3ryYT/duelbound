/** Frames per second, and the ping online: a small line at the top of the arena (Settings > Show FPS and ping). */
import { NET_STATS } from '../net/netDebug.ts';
import { COMFORT } from '../platform/comfort.ts';

export class Meter {
  private root = document.createElement('div');
  private frames = 0;
  private since = performance.now();

  constructor(parent: HTMLElement) {
    this.root.className = 'meter';
    parent.appendChild(this.root);
  }

  /** Every frame. */
  update(fighting: boolean, online: boolean): void {
    this.root.hidden = !COMFORT.meter || !fighting;
    this.frames++;
    const now = performance.now();
    if (now - this.since < 500) return;
    this.root.textContent = `${Math.round((this.frames * 1000) / (now - this.since))} FPS${online ? `  ${Math.round(NET_STATS.pingMs)} ms` : ''}`;
    this.frames = 0;
    this.since = now;
  }
}
