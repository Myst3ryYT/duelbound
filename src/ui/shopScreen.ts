/**
 * The shop (two of every kind, and two deals; it changes twice a day) and the locker (what you're wearing, and
 * everything there is). Both are sorted into two halves: your character and your card.
 * All of it only changes how you look, and it's paid with coins you earn by playing: config/cosmetics.ts.
 */
import { faceOf, ITEMS, itemOf, owns, priceIn, RARITIES, shopNow, shopOn, SLOTS, untilRestock, type Item, type Slot } from '../config/cosmetics.ts';
import { profile, shop } from '../net/account.ts';
import { playSound } from '../audio/sfx.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { CARD_H, CARD_W, drawCard, drawAvatar } from '../render/card.ts';
import { Screen } from './screen.ts';
import { Stage, thumbnail } from './stage.ts';

export interface WardrobeActions {
  login: () => void;
  back: () => void;
  /** To the locker (from the shop) or the shop (from the locker). */
  other: () => void;
  /** To the list of ways to earn coins. */
  earn: () => void;
}
type Half = 'character' | 'card';
const DARK = '#24242c';
const ORDER = { common: 0, rare: 1, epic: 2, legendary: 3 };
const HALVES: { id: Half; name: string; about: string }[] = [
  { id: 'character', name: 'Character', about: 'What you look like in a fight.' },
  { id: 'card', name: 'Card', about: 'What others see before it, and your profile picture.' },
];
const slotOf = (id: Slot) => SLOTS.find((s) => s.id === id)!;

/** Is it theirs? */
export const mine = (i: Item): boolean => {
  const me = profile();
  return !!me && owns(i, me.owned, me.best);
};

/** What both screens share: a big preview on the left (your fighter, or your card), a wall of items on the right. */
abstract class Wardrobe extends Screen {
  protected picked: Item | null = null;
  protected classId = CLASS_ORDER[0];
  /** What the preview shows when nothing is picked. */
  protected half: Half = 'character';
  protected stage: Stage;
  protected small: Stage[] = [];
  private timer = 0;
  private busy = false;

  constructor(parent: HTMLElement, name: string, other: string, middle: string, actions: WardrobeActions) {
    super(
      parent,
      `<header>
        <button data-id="back">Back</button><h1>${name}</h1><span class="note" data-id="note"></span>
        <b class="coins" data-id="coins"></b><button data-id="earn">Get coins</button><button data-id="other">${other}</button>
      </header>
      <aside>
        <div class="stage" data-id="character"><canvas data-id="stage"></canvas><button data-id="prev" title="Another fighter">&lt;</button><button data-id="next" title="Another fighter">&gt;</button></div>
        <canvas class="card-view" data-id="card" width="${CARD_W + 8}" height="${CARD_H + 8}"></canvas>
        <div class="about"><b data-id="name"></b><i data-id="rarity"></i><p data-id="about"></p></div>
        <button class="big" data-id="act"></button>
        <div class="status" data-id="status"></div>
      </aside>
      <main>${middle}</main>`,
      'full-screen wardrobe',
    );
    this.stage = new Stage(this.el('stage'), 60, 54, 4);
    this.stage.floor = '#d6d7d4';
    this.onClick('back', () => this.goBack() || actions.back());
    this.onClick('other', actions.other);
    this.onClick('earn', actions.earn);
    this.onClick('act', () => (profile() ? void this.act() : actions.login()));
    const step = (n: number) => {
      this.classId = CLASS_ORDER[(CLASS_ORDER.indexOf(this.classId) + n + CLASS_ORDER.length) % CLASS_ORDER.length];
      this.refresh();
    };
    this.onClick('prev', () => step(-1));
    this.onClick('next', () => step(1));
  }

  /** One step back inside this screen, if there is one. */
  protected goBack(): boolean {
    return false;
  }

  /** `classId` = who tries things on. */
  open(classId: string): void {
    this.classId = classId;
    this.picked = null;
    this.say('');
    this.refresh();
    this.show();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => (this.isOpen ? this.animate() : clearInterval(this.timer)), 40);
  }

  /** What they'd look like with the picked thing on. */
  protected trying() {
    const i = this.picked;
    return { ...profile()?.look, ...(i ? { [i.slot]: i.id } : {}) };
  }

  protected showCard(canvas: HTMLCanvasElement, now: number): void {
    const g = canvas.getContext('2d')!;
    g.clearRect(0, 0, canvas.width, canvas.height);
    const me = profile();
    drawCard(g, { name: me?.name ?? 'You', dp: me?.dp ?? null, look: this.trying(), face: this.classId }, 0, 0, 1, now);
  }

  private frame = 0;
  protected animate(): void {
    const now = performance.now() / 1000;
    if (this.showing === 'card') this.showCard(this.el('card'), now);
    else this.stage.draw(now);
    // The little ones take turns, half of them every frame, and only while you can see them.
    this.frame++;
    const view = this.el('items').getBoundingClientRect();
    this.small.forEach((s, i) => {
      if ((i + this.frame) % 2) return;
      const r = s.canvas.getBoundingClientRect();
      if (r.bottom > view.top && r.top < view.bottom) s.draw(now);
    });
  }
  private get showing(): Half {
    return this.picked ? slotOf(this.picked.slot).half : this.half;
  }

  /** The items on the wall, and anything else that may have changed. */
  protected abstract fill(): HTMLElement[];
  /** What the big button says for the picked item. '' = nothing to do with it. */
  protected abstract verb(i: Item): string;

  refresh(): void {
    const me = profile();
    this.small = [];
    this.el('coins').textContent = me ? `${me.coins} coins` : '';
    this.el('items').replaceChildren(...this.fill());

    const i = this.picked;
    const s = this.stage;
    s.classId = this.classId;
    s.look = this.trying();
    s.slot = i?.slot ?? null;
    s.restart();
    this.el('character').hidden = this.showing === 'card';
    this.el('card').hidden = this.showing !== 'card';
    this.el('name').textContent = i?.name ?? (this.showing === 'card' ? 'Your card' : (getClass(this.classId)?.name ?? ''));
    const kind = i && slotOf(i.slot);
    this.el('rarity').textContent = i ? `${RARITIES[i.rarity].name} ${kind!.name.toLowerCase()}` : 'What you have on';
    this.el('rarity').style.color = i ? RARITIES[i.rarity].color : '';
    this.el('about').textContent = i ? (i.rank && !mine(i) ? `Not for sale. Reach ${i.rank} in ranked and it is yours for good.` : kind!.about) : 'Pick something to try it on.';
    const act = this.el<HTMLButtonElement>('act');
    const words = !me ? 'Log in' : i ? this.verb(i) : '';
    act.textContent = words || (i ? 'Not yours yet' : 'Nothing picked');
    act.disabled = !words;
    act.hidden = !!me && !i;
  }

  protected say(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  protected async send(what: Parameters<typeof shop>[0]): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    try {
      await shop(what);
      this.say('');
      return true;
    } catch (err) {
      this.say((err as Error).message, true);
      return false;
    } finally {
      this.busy = false;
    }
  }

  /** The big button: buy it, wear it, or take it off. */
  protected async act(): Promise<void> {
    const i = this.picked;
    if (!i) return;
    const had = mine(i);
    const ok = await this.send(!had ? { buy: i.id } : profile()!.look[i.slot] === i.id ? { off: i.slot } : { wear: i.id });
    if (ok && !had) {
      playSound('match_win');
      this.say(`${i.name} is yours, and you're wearing it.`);
    }
    this.refresh();
  }

  /** One item on the wall. */
  protected tile(i: Item, note: string | HTMLElement, big = false): HTMLElement {
    const b = document.createElement('button');
    b.className = `item ${big ? 'featured' : ''} ${i === this.picked ? 'selected' : ''} ${mine(i) ? 'owned' : ''}`;
    b.style.setProperty('--rarity', RARITIES[i.rarity].color);
    if (i.slot === 'title') b.append(this.words('q', i.name));
    else {
      const s = thumbnail(i, slotOf(i.slot).half === 'card' ? faceOf(profile()?.look, this.classId) : this.classId, DARK, big);
      this.small.push(s);
      b.append(s.canvas);
    }
    b.append(this.words('b', i.slot === 'title' ? 'Title' : i.name), typeof note === 'string' ? this.words('span', note) : note);
    b.addEventListener('click', () => {
      playSound('ui_click');
      const again = this.picked === i && mine(i);
      this.picked = i;
      this.say('');
      if (again) void this.act();
      else this.refresh();
    });
    b.addEventListener('mouseenter', () => this.small.find((s) => s.canvas.parentElement === b)?.restart());
    return b;
  }

  protected words(tag: string, words: string, className = ''): HTMLElement {
    return Object.assign(document.createElement(tag), { textContent: words, className });
  }

  protected box(className: string, ...inside: (HTMLElement | string)[]): HTMLElement {
    const d = this.words('section', '', className);
    d.append(...inside);
    return d;
  }
}

export class ShopScreen extends Wardrobe {
  private number = 0; // which shop we're showing

  constructor(parent: HTMLElement, actions: WardrobeActions) {
    super(parent, 'Shop', 'Locker', '<div class="shelves" data-id="items"></div>', actions);
  }

  protected animate(): void {
    super.animate();
    if (this.number !== shopNow()) this.refresh(); // new things
    const s = Math.floor(untilRestock() / 1000);
    this.el('note').textContent = `New items in ${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  protected fill(): HTMLElement[] {
    this.number = shopNow();
    const { deals, shelves } = shopOn(this.number);
    if (this.picked && priceIn(this.number, this.picked) === null) this.picked = null;
    const deal = deals.map(({ item, off, price }) => {
      const note = this.words('span', '', 'price');
      if (mine(item)) note.textContent = 'Yours';
      else note.append(this.words('s', String(item.price)), ` ${price} coins`);
      const t = this.tile(item, note, true);
      t.append(this.words('em', `-${off}%`));
      return t;
    });
    return [
      this.box('deals', this.words('h2', 'Deals'), ...deal),
      ...HALVES.flatMap((h) => [
        this.words('h2', h.name, 'half'),
        ...shelves.filter((s) => slotOf(s.slot).half === h.id).map((s) => this.box('shelf', this.words('h3', slotOf(s.slot).name), ...s.items.map((i) => this.tile(i, mine(i) ? 'Yours' : `${i.price} coins`)))),
      ]),
    ];
  }

  protected verb(i: Item): string {
    if (mine(i)) return profile()!.look[i.slot] === i.id ? 'Take off' : 'Wear it';
    return `Buy for ${priceIn(this.number, i)}`;
  }
}

/** First both halves next to each other. Click a slot and its half goes to the left, with everything for that slot on the right. */
export class LockerScreen extends Wardrobe {
  private slot: Slot | 'face' | null = null; // null = both halves
  private all: boolean | null = null; // show what isn't theirs too? (null = not chosen: yes, until they own a few)
  private body: Stage; // the fighter in the left half

  constructor(parent: HTMLElement, actions: WardrobeActions) {
    super(
      parent,
      'Locker',
      'Shop',
      `<div class="tabs" data-id="tabs"></div><div class="wall" data-id="items"></div>
       <div class="halves" data-id="halves">${HALVES.map((h) => `
        <section class="${h.id}"><h2>${h.name}</h2><p>${h.about}</p>
          ${h.id === 'card' ? `<canvas class="card-view" data-id="card2" width="${CARD_W + 8}" height="${CARD_H + 8}"></canvas>` : '<div class="stage"><canvas data-id="body"></canvas></div>'}
          <div class="slots" data-id="slots-${h.id}"></div></section>`).join('')}
       </div>`,
      actions,
    );
    this.body = new Stage(this.el('body'), 60, 54, 4);
    this.body.floor = '#d6d7d4';
  }

  open(classId: string): void {
    this.slot = null;
    super.open(classId);
  }

  protected goBack(): boolean {
    if (!this.slot) return false;
    this.slot = this.picked = null;
    this.say('');
    this.refresh();
    return true;
  }

  protected animate(): void {
    if (this.slot) return super.animate();
    const now = performance.now() / 1000;
    this.body.draw(now);
    this.showCard(this.el('card2'), now);
    this.small.forEach((s) => s.draw(now));
  }

  private go(slot: Slot | 'face'): void {
    playSound('ui_click');
    this.slot = slot;
    this.half = slot === 'face' ? 'card' : slotOf(slot).half;
    this.picked = slot === 'face' ? null : (itemOf(profile()?.look[slot]) ?? null); // show what they have on
    this.refresh();
  }

  /** A slot in the overview: what's in it now. */
  private slotButton(slot: Slot | 'face'): HTMLElement {
    const look = profile()?.look;
    const b = this.words('button', '', 'slot');
    const i = slot === 'face' ? undefined : itemOf(look?.[slot]);
    if (slot === 'face') {
      const c = Object.assign(document.createElement('canvas'), { width: 50, height: 40 });
      drawAvatar(c.getContext('2d')!, undefined, 5, 0, 40, 1, 0, faceOf(look, this.classId));
      b.append(c);
    } else if (i && slot !== 'title') {
      const s = thumbnail(i, slotOf(slot).half === 'card' ? faceOf(look, this.classId) : this.classId, DARK);
      this.small.push(s);
      b.append(s.canvas);
    } else b.append(this.words('q', slot === 'title' && i ? 'Aa' : '+'));
    if (i) b.style.setProperty('--rarity', RARITIES[i.rarity].color);
    const d = this.words('div', '');
    d.append(this.words('b', slot === 'face' ? 'Fighter' : slotOf(slot).name), this.words('span', slot === 'face' ? (getClass(faceOf(look, this.classId))?.name ?? '') : (i?.name ?? 'Nothing')));
    b.append(d);
    b.addEventListener('click', () => this.go(slot));
    return b;
  }

  protected fill(): HTMLElement[] {
    const me = profile();
    this.el('note').textContent = me ? `${ITEMS.filter(mine).length} of ${ITEMS.length} collected` : '';
    this.root.classList.toggle('overview', !this.slot);
    if (!this.slot) {
      this.body.classId = this.classId;
      this.body.look = { ...me?.look };
      this.body.restart();
      this.el('slots-character').replaceChildren(...SLOTS.filter((s) => s.half === 'character').map((s) => this.slotButton(s.id)));
      this.el('slots-card').replaceChildren(this.slotButton('face'), ...SLOTS.filter((s) => s.half === 'card').map((s) => this.slotButton(s.id)));
      return [];
    }
    const all = this.all ?? ITEMS.filter(mine).length < 12;
    const tab = (label: string, on: boolean, go: () => void) => {
      const b = this.words('button', label, on ? 'selected' : '');
      b.addEventListener('click', go);
      return b;
    };
    this.el('tabs').replaceChildren(
      ...(this.half === 'card' ? [tab('Fighter', this.slot === 'face', () => this.go('face'))] : []),
      ...SLOTS.filter((s) => s.half === this.half).map((s) => tab(s.name, s.id === this.slot, () => this.go(s.id))),
    );
    if (this.slot === 'face') return CLASS_ORDER.map((id) => this.faceTile(id));
    this.el('tabs').append(tab(all ? 'Only mine' : 'Show all', false, () => {
      playSound('ui_click');
      this.all = !all;
      this.refresh();
    }));
    const now = shopNow();
    const items = ITEMS.filter((i) => i.slot === this.slot && (all || mine(i))).sort((a, b) => Number(mine(b)) - Number(mine(a)) || ORDER[a.rarity] - ORDER[b.rarity]);
    if (!items.length) return [this.words('p', all ? '' : 'Nothing here yet. Look in the shop, or press Show all to see everything there is.')];
    return items.map((i) => this.tile(i, me?.look[i.slot] === i.id ? 'Wearing' : mine(i) ? 'Yours' : i.rank ? `Reach ${i.rank}` : priceIn(now, i) !== null ? 'In the shop now' : 'Not in shop'));
  }

  /** The fighter on their card. */
  private faceTile(id: string): HTMLElement {
    const me = profile();
    const on = faceOf(me?.look, this.classId) === id;
    const b = this.words('button', '', `item ${on ? 'selected owned' : ''}`);
    const c = Object.assign(document.createElement('canvas'), { width: 50, height: 40 });
    const g = c.getContext('2d')!;
    g.fillStyle = DARK;
    g.fillRect(0, 0, 50, 40);
    drawAvatar(g, me?.look?.paint ? { paint: me.look.paint } : undefined, 5, 0, 40, 1, 0, id);
    b.append(c, this.words('b', getClass(id)?.name ?? id), this.words('span', on ? 'On your card' : 'Put on card'));
    b.style.setProperty('--rarity', on ? 'var(--blue)' : 'transparent');
    b.addEventListener('click', () => {
      playSound('ui_click');
      if (!me) return this.say('Log in to make a card of your own.', true);
      void this.send({ face: id }).then(() => this.refresh());
    });
    return b;
  }

  protected verb(i: Item): string {
    if (mine(i)) return profile()!.look[i.slot] === i.id ? 'Take off' : 'Wear it';
    const price = priceIn(shopNow(), i);
    return price === null ? '' : `Buy for ${price}`;
  }
}
