/** The shop: things that change how you look, for coins you earn by playing (config/cosmetics.ts). */
import { COINS, ITEMS, itemOf, SLOTS, type Item, type Look, type Slot } from '../config/cosmetics.ts';
import { profile, shop } from '../net/account.ts';
import { playSound } from '../audio/sfx.ts';
import { dressed, trailColor } from '../render/cosmetics.ts';
import { outlineOf, washed } from '../render/sprites.ts';
import { classInfo } from './classInfo.ts';
import { Screen } from './screen.ts';

export class ShopScreen extends Screen {
  private slot: Slot = 'paint';
  private trying: Item | null = null;
  private classId = '';
  private timer = 0;
  private busy = false;

  constructor(parent: HTMLElement, actions: { login: () => void; back: () => void }) {
    super(
      parent,
      `<div class="menu-box shop">
        <h1>Shop</h1>
        <div class="row" data-id="tabs"></div>
        <div class="shop-main">
          <div class="mirror"><canvas data-id="pic" width="32" height="32"></canvas><span data-id="title"></span></div>
          <div><p class="label" data-id="about"></p><div class="items" data-id="items"></div></div>
        </div>
        <div class="row bottom"><button data-id="back">Back</button><div class="status" data-id="status"></div><b class="coins" data-id="coins"></b><button class="primary" data-id="buy"></button></div>
      </div>`,
    );
    this.onClick('back', actions.back);
    this.onClick('buy', () => (profile() ? void this.press() : actions.login()));
  }

  /** `classId` = who stands in front of the mirror. */
  open(classId: string): void {
    this.classId = classId;
    this.trying = null;
    this.say(`Win ranked matches (${COINS.rankedWin} coins) and beat the gauntlet to earn more.`);
    this.refresh();
    this.show();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => (this.isOpen ? this.draw() : clearInterval(this.timer)), 50);
  }

  private say(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  private async press(): Promise<void> {
    const item = this.trying;
    if (!item || this.busy) return;
    const me = profile()!;
    const has = me.owned.includes(item.id);
    this.busy = true;
    try {
      await shop(!has ? { buy: item.id } : me.look[item.slot] === item.id ? { off: item.slot } : { wear: item.id });
      if (!has) playSound('match_win');
      this.say(!has ? `${item.name} is yours, and you're wearing it.` : '');
    } catch (err) {
      this.say((err as Error).message, true);
    }
    this.busy = false;
    this.refresh();
  }

  private refresh(): void {
    const me = profile();
    this.el('coins').textContent = `${me?.coins ?? 0} coins`;
    this.el('tabs').replaceChildren(...SLOTS.map((s) => this.button(s.name, s.id === this.slot ? 'selected' : '', () => ((this.slot = s.id), (this.trying = null)))));
    this.el('about').textContent = SLOTS.find((s) => s.id === this.slot)!.about;
    this.el('items').replaceChildren(
      ...ITEMS.filter((i) => i.slot === this.slot).map((i) => {
        const wearing = me?.look[i.slot] === i.id;
        const b = this.button('', `item ${this.trying === i ? 'selected' : ''} ${wearing ? 'worn' : ''}`, () => (this.trying = i));
        const name = document.createElement('b');
        name.textContent = i.name;
        const price = document.createElement('span');
        price.textContent = wearing ? 'Wearing' : me?.owned.includes(i.id) ? 'Yours' : `${i.price} coins`;
        const dots = document.createElement('i');
        for (const c of i.colors ?? []) dots.append(Object.assign(document.createElement('u'), { style: `background:${c}` }));
        b.append(dots, name, price);
        return b;
      }),
    );
    const buy = this.el<HTMLButtonElement>('buy');
    const t = this.trying;
    const has = !!t && !!me?.owned.includes(t.id);
    buy.textContent = !me ? 'Log in to shop' : !t ? 'Pick something' : !has ? `Buy for ${t.price}` : me.look[t.slot] === t.id ? 'Take off' : 'Wear';
    buy.disabled = !!me && !t;
  }

  private button(label: string, cls: string, go: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', () => {
      playSound('ui_click');
      go();
      this.refresh();
    });
    return b;
  }

  /** The mirror: your fighter with what you own, and what you're trying on. */
  private draw(): void {
    const g = this.el<HTMLCanvasElement>('pic').getContext('2d')!;
    g.setTransform(1, 0, 0, 1, -16, -20); // (the fighter stands around 32, 38)
    const look: Look = { ...profile()?.look, ...(this.trying ? { [this.trying.slot]: this.trying.id } : {}) };
    const t = performance.now() / 1000;
    this.el('title').textContent = itemOf(look.title)?.name ?? '';
    g.fillStyle = classInfo(this.classId).color;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(11,11,14,0.25)';
    g.fillRect(16, 47, 32, 3);
    const frames = dressed(this.classId, look);
    if (!frames) return;
    if (this.slot === 'trail') {
      const x = Math.round(((t * 1.1) % 1) * 110 - 24);
      const f = frames.side[1].image;
      for (let i = 3; i >= 1; i--) {
        g.globalAlpha = 0.8 / i;
        g.drawImage(washed(f, trailColor(look, i, t) ?? '#0b0b0e'), x - i * 9, 28);
      }
      g.globalAlpha = 1;
      g.drawImage(f, x, 28);
      return;
    }
    const f = frames.front[1 + (Math.floor(t * 5) % 2)].image;
    g.drawImage(outlineOf(f, '#0b0b0e'), 23, 27);
    g.drawImage(f, 24, 28);
    const colors = this.slot === 'ko' ? itemOf(look.ko)?.colors : undefined;
    if (!colors) return;
    const age = t % 1.3;
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4;
      const v = 18 + ((i * 37) % 50);
      g.fillStyle = colors[i % colors.length];
      const s = 1 + (i % 3);
      g.fillRect(Math.round(32 + Math.cos(a) * v * age), Math.round(34 + Math.sin(a) * v * age * 0.7 + 26 * age * age), s, s);
    }
  }
}
