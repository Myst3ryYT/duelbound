/** Frames per second, and the ping online: a small line at the top of the arena (Settings > Show FPS and ping). */
import { NET_STATS } from '../net/netDebug.ts';
import { COMFORT, setComfort } from '../platform/comfort.ts';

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
    this.root.hidden = !fighting || !(COMFORT.meter || this.note > 0);
    this.frames++;
    const now = performance.now();
    if (now - this.since < 500) return;
    const fps = (this.frames * 1000) / (now - this.since);
    this.autoGraphics(fighting, fps, now - this.since);
    this.root.textContent = this.note > 0 ? 'Fast graphics are on now. You can change it in Settings.' : `${Math.round(fps)} FPS${online ? `  ${Math.round(NET_STATS.pingMs)} ms` : ''}`;
    this.frames = 0;
    this.since = now;
  }

  private low = 0; // half seconds in a row that were slow
  private note = 0; // half seconds left of telling them
  /** Graphics on Automatic: a few slow seconds in a fight, and the glow goes. */
  private autoGraphics(fighting: boolean, fps: number, ms: number): void {
    this.note--;
    const slow = fighting && !document.hidden && document.hasFocus() && ms < 900 && fps < 50; // (much longer: the page was asleep)
    this.low = slow ? this.low + 1 : 0;
    if (this.low < 8 || COMFORT.graphics !== 'auto' || COMFORT.slow) return;
    setComfort({ slow: true });
    this.note = 10;
  }
}
