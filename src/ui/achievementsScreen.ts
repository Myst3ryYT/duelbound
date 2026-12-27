/** Achievements, and next to them every way there is to earn coins (config/achievements.ts, config/coins.ts). */
import { ACHIEVEMENTS, isDone, tally, type Tally } from '../config/achievements.ts';
import { WAYS } from '../config/coins.ts';
import { getProgress } from '../game/gauntlet.ts';
import { profile } from '../net/account.ts';
import { Screen } from './screen.ts';

export const iconFile = (name: string): string => `${import.meta.env.BASE_URL}art/icon_${name}.png`;

/** All the achievement numbers of whoever is playing here. */
export const myTally = (): Tally => tally(getProgress(), profile()?.tally);
/** Done: the server paid for it, or (not logged in) the numbers say so. */
export function doneIds(): Set<string> {
  const now = myTally();
  return new Set([...(profile()?.done ?? []), ...ACHIEVEMENTS.filter((a) => isDone(a, now)).map((a) => a.id)]);
}

export class AchievementsScreen extends Screen {
  constructor(parent: HTMLElement, actions: { back: () => void; shop: () => void; login: () => void }) {
    super(
      parent,
      `<header>
        <button data-id="back">Back</button><h1>Achievements</h1>
        <div class="total"><i data-id="fill"></i><b data-id="count"></b></div>
        <b class="coins" data-id="coins"></b><button data-id="shop">Shop</button>
      </header>
      <aside>
        <h2>How to earn coins</h2>
        ${WAYS.map((w) => `<div class="way"><img src="${iconFile(w.icon)}" alt=""><p><b>${w.name}</b><em>${w.pays}</em><span>${w.about}</span></p></div>`).join('')}
        <div class="nothing">Friendly matches, bot matches and single gauntlet fights don't pay coins.</div>
        <button data-id="login">Log in to collect coins</button>
      </aside>
      <main class="wall" data-id="list"></main>`,
      'full-screen achievements',
    );
    this.onClick('back', actions.back);
    this.onClick('shop', actions.shop);
    this.onClick('login', actions.login);
  }

  open(): void {
    this.refresh();
    this.show();
  }

  refresh(): void {
    const me = profile();
    const now = myTally();
    const done = doneIds();
    const n = ACHIEVEMENTS.filter((a) => done.has(a.id)).length;
    this.el('count').textContent = `${n} / ${ACHIEVEMENTS.length}`;
    this.el('fill').style.width = `${(n / ACHIEVEMENTS.length) * 100}%`;
    this.el('coins').textContent = me ? `${me.coins} coins` : '';
    this.el('login').hidden = !!me;
    this.el('list').innerHTML = ACHIEVEMENTS.map((a) => {
      const have = Math.min(a.goal, Math.floor(now[a.stat] ?? 0));
      const got = done.has(a.id);
      const state = got ? 'Done' : a.goal > 1 ? `${have} / ${a.goal}` : '';
      const bar = !got && a.goal > 1 ? `<i><u style="width:${(have / a.goal) * 100}%"></u></i>` : '';
      return `<div class="feat ${got ? 'done' : ''}"><img src="${iconFile(a.icon)}" alt=""><p><b>${a.name}</b><span>${a.about}</span>${bar}</p><em>${a.coins}<small>${state}</small></em></div>`;
    }).join('');
  }
}
