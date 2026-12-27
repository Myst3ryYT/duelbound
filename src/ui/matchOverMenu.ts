/**
 * End of match: how you did, Rematch, and leave. (The big VICTORY / DEFEAT is drawn by render/hud.ts.)
 */
import { playSound } from '../audio/sfx.ts';
import { getClass } from '../sim/classes/registry.ts';
import type { Result } from '../net/matchmaker.ts';
import { RankChange } from './rankedScreens.ts';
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
  private rank = new RankChange();

  constructor(parent: HTMLElement, callbacks: { onRematch: () => void; onLeave: () => void; onFriend: () => void; onReport: () => void }) {
    this.root = document.createElement('div');
    this.root.className = 'overlay overlay-low';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="menu-box results">
        <div class="winner"><canvas data-id="pic" width="21" height="27"></canvas><h2 data-id="title"></h2></div>
        <div class="prize" data-id="prize" hidden><img alt=""><span></span></div>
        <div class="prize" data-id="dp" hidden></div>
        <div class="stats" data-id="stats"></div>
        <div class="status" data-id="status"></div>
        <button class="primary" data-id="rematch">Rematch</button>
        <button data-id="leave">Back to menu</button>
        <div class="row" data-id="them" hidden><button data-id="friend">Add friend</button><button data-id="report">Report</button></div>
      </div>`;
    parent.appendChild(this.root);
    this.el('rematch').addEventListener('click', () => {
      playSound('ui_click');
      callbacks.onRematch();
    });
    for (const [id, go] of [['friend', callbacks.onFriend], ['report', callbacks.onReport]] as const)
      this.el(id).addEventListener('click', () => {
        playSound('ui_click');
        go();
      });
    this.el('leave').addEventListener('click', () => {
      playSound('ui_click');
      callbacks.onLeave();
    });
  }

  /** Online: what you can do about the other player. */
  setThem(friend: boolean, report: boolean): void {
    this.el('them').hidden = !friend && !report;
    this.el('friend').hidden = !friend;
    this.el('report').hidden = !report;
  }

  private el(id: string): HTMLElement {
    return this.root.querySelector(`[data-id="${id}"]`) as HTMLElement;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** `again` = what the main button says. `prize` = a trophy that was just won. `leave` = what the other one says. */
  show(won: boolean, winnerClass: string, s: MatchStats, status = '', again = 'Rematch', prize: { image: string; text: string } | null = null, leave = 'Back to menu'): void {
    this.el('title').textContent = won ? 'Clean work' : `${getClass(winnerClass)?.name ?? 'They'} got you`;
    this.el('rematch').textContent = again;
    this.el('leave').textContent = leave;
    const box = this.el('prize');
    box.hidden = !prize;
    if (prize) {
      box.querySelector('img')!.src = prize.image;
      box.querySelector('span')!.textContent = prize.text;
    }
    drawPortrait(this.el('pic') as HTMLCanvasElement, winnerClass);
    const rows: [string, number][] = [
      ['Damage dealt', s.dealt],
      ['Damage taken', s.taken],
      ['Hits landed', s.hits],
      ['Best combo', s.bestCombo],
      ['Biggest hit', s.bestHit],
    ];
    this.el('stats').innerHTML = rows.map(([name, v], i) => `<div style="animation-delay:${i * 90}ms"><span>${name}</span><b>${Math.round(v)}</b></div>`).join('');
    this.setDp('');
    this.setThem(false, false);
    this.setStatus(status);
    this.root.hidden = false;
  }

  /** 2v2: it wasn't one fighter who got you. */
  setTitle(text: string): void {
    this.el('title').textContent = text;
  }

  /** Ranked: what the match did to your Duel Points. */
  setDp(text: string): void {
    this.el('dp').hidden = !text;
    this.el('dp').textContent = text;
  }
  /** The server has decided: show what it did to your rank. */
  setResult(r: Result): void {
    this.el('dp').hidden = false;
    this.el('dp').replaceChildren(this.rank.root);
    this.rank.show(r);
  }

  setStatus(text: string): void {
    this.el('status').textContent = text;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
