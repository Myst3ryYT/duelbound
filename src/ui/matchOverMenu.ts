/**
 * End of match: how you did, Rematch, and leave. (The big VICTORY / DEFEAT is drawn by render/hud.ts.)
 */
import { playSound } from '../audio/sfx.ts';
import { getClass } from '../sim/classes/registry.ts';
import { drawPortrait } from './uiFeel.ts';

export interface MatchStats {
  dealt: number;
  taken: number;
  hits: number;
  bestCombo: number;
  bestHit: number;
}

export class MatchOverMenu {
  private root: HTMLDivElement;

  constructor(parent: HTMLElement, callbacks: { onRematch: () => void; onLeave: () => void }) {
    this.root = document.createElement('div');
    this.root.className = 'overlay overlay-low';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="menu-box results">
        <div class="winner"><canvas data-id="pic" width="16" height="20"></canvas><h2 data-id="title"></h2></div>
        <div class="stats" data-id="stats"></div>
        <div class="status" data-id="status"></div>
        <button class="primary" data-id="rematch">Rematch</button>
        <button data-id="leave">Back to menu</button>
      </div>`;
    parent.appendChild(this.root);
    this.el('rematch').addEventListener('click', () => {
      playSound('ui_click');
      callbacks.onRematch();
    });
    this.el('leave').addEventListener('click', () => {
      playSound('ui_click');
      callbacks.onLeave();
    });
  }

  private el(id: string): HTMLElement {
    return this.root.querySelector(`[data-id="${id}"]`) as HTMLElement;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  show(won: boolean, winnerClass: string, s: MatchStats, status = ''): void {
    this.el('title').textContent = won ? 'Fastest in the west' : `The ${getClass(winnerClass)?.name ?? 'other one'} got away`;
    drawPortrait(this.el('pic') as HTMLCanvasElement, winnerClass);
    const rows: [string, number][] = [
      ['Damage dealt', s.dealt],
      ['Damage taken', s.taken],
      ['Hits landed', s.hits],
      ['Best combo', s.bestCombo],
      ['Biggest hit', s.bestHit],
    ];
    this.el('stats').innerHTML = rows.map(([name, v], i) => `<div style="animation-delay:${i * 90}ms"><span>${name}</span><b>${Math.round(v)}</b></div>`).join('');
    this.setStatus(status);
    this.root.hidden = false;
  }

  setStatus(text: string): void {
    this.el('status').textContent = text;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
