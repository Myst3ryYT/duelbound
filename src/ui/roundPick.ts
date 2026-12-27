/**
 * Ranked, between two rounds: choose your next fighter. Everyone you've already played is out for this match.
 * The choice itself travels through the match like any other input (sim/match.ts), so there's nothing to send here.
 */
import { playSound } from '../audio/sfx.ts';
import type { OnlineSession } from '../game/OnlineSession.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { classInfo } from './classInfo.ts';
import { drawHead } from './uiFeel.ts';

export class RoundPick {
  private root = document.createElement('div');
  private round = 0;
  private shown = ''; // what the tiles look like now (so they're only rebuilt when something changed)

  constructor(parent: HTMLElement) {
    this.root.className = 'overlay round-pick';
    this.root.hidden = true;
    this.root.innerHTML = `
      <header><b data-id="score"></b><h1>Next fighter</h1><b data-id="time"></b></header>
      <div class="bar"><i data-id="bar"></i></div>
      <div class="big-tiles" data-id="tiles"></div>
      <footer>
        <div class="side"><span>You played</span><div data-id="mine"></div></div>
        <button data-id="lock"></button>
        <div class="side theirs"><span data-id="who"></span><div data-id="theirs"></div></div>
      </footer>`;
    parent.appendChild(this.root);
    this.el('lock').addEventListener('click', () => this.lock());
  }

  private session: OnlineSession | null = null;
  private el(id: string): HTMLElement {
    return this.root.querySelector(`[data-id="${id}"]`) as HTMLElement;
  }

  private lock(): void {
    if (!this.session || this.session.pick.sure) return;
    playSound('ui_click');
    this.session.pick.sure = true;
  }

  /** Every frame. Null = no online match. */
  update(s: OnlineSession | null): void {
    const m = s?.rollback.certain.match;
    const open = !!s && !s.matchOver && m?.phase === 'pick' && s.world.match!.phase === 'pick';
    this.root.hidden = !open;
    if (!open) return void (this.round = 0);
    this.session = s;
    const me = s.world.fighters.indexOf(s.player);
    const used = m!.used[me];
    if (this.round !== m!.round) {
      this.round = m!.round;
      this.shown = '';
      s.pick = { classId: CLASS_ORDER.find((c) => !used.includes(c)) ?? CLASS_ORDER[0], sure: false };
    }
    const left = Math.max(0, m!.phaseT);
    this.el('time').textContent = String(Math.ceil(left));
    this.el('bar').style.width = `${(left / s.numbers.match.pickTime) * 100}%`;
    const theirsDone = !!m!.picks[1 - me];
    const now = [s.pick.classId, s.pick.sure, theirsDone].join();
    if (now === this.shown) return;
    this.shown = now;
    this.root.classList.toggle('locked', s.pick.sure);
    this.el('score').textContent = `${m!.wins[s.side]} : ${m!.wins[1 - s.side]}`;
    this.el('lock').textContent = s.pick.sure ? (theirsDone ? 'Here we go' : 'Locked in') : `Lock in ${getClass(s.pick.classId)?.name}`;
    this.el('who').textContent = `${s.opponent.name} ${theirsDone ? 'has chosen' : 'is choosing'}`;
    this.el('who').classList.toggle('done', theirsDone);
    this.el('tiles').replaceChildren(...CLASS_ORDER.map((id) => {
      const b = document.createElement('button');
      const out = used.includes(id);
      b.className = `${id === s.pick.classId ? 'selected' : ''} ${out ? 'out' : ''}`;
      b.disabled = out || s.pick.sure;
      b.style.setProperty('--theme', classInfo(id).color);
      b.append(head(id), Object.assign(document.createElement('span'), { textContent: out ? 'Played' : getClass(id)?.name ?? '' }));
      b.addEventListener('click', () => {
        playSound('ui_click');
        if (s.pick.classId === id) s.pick.sure = true; // (a second click means yes)
        else s.pick.classId = id;
      });
      return b;
    }));
    this.el('mine').replaceChildren(...used.map(head));
    this.el('theirs').replaceChildren(...m!.used[1 - me].map(head));
  }
}

function head(id: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 21;
  c.style.background = classInfo(id).color;
  drawHead(c, id);
  return c;
}
