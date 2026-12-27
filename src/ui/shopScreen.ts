/**
 * The shop (a different handful every day) and the locker (everything there is, and what you're wearing).
 * All of it only changes how you look, and it's paid with coins you earn by playing: config/cosmetics.ts.
 */
import { ITEMS, itemOf, owns, RARITIES, shopOn, SLOTS, today, untilTomorrow, type Item, type Slot } from '../config/cosmetics.ts';
import { profile, shop } from '../net/account.ts';
import { playSound } from '../audio/sfx.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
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
const DARK = '#24242c';
const ORDER = { common: 0, rare: 1, epic: 2, legendary: 3 };

/** Is it theirs? */
export const mine = (i: Item): boolean => {
  const me = profile();
  return !!me && owns(i, me.owned, me.best);
};

/** What both screens share: a big stage on the left, a wall of items on the right. */
abstract class Wardrobe extends Screen {
  protected picked: Item | null = null;
  private classId = CLASS_ORDER[0];
  private stage: Stage;
  private small: Stage[] = [];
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
        <div class="stage"><canvas data-id="stage"></canvas><button data-id="prev" title="Another fighter">&lt;</button><button data-id="next" title="Another fighter">&gt;</button></div>
        <div class="about"><b data-id="name"></b><i data-id="rarity"></i><p data-id="about"></p></div>
        <button class="big" data-id="act"></button>
        <div class="status" data-id="status"></div>
      </aside>
      <main>${middle}</main>`,
      'full-screen wardrobe',
    );
    this.stage = new Stage(this.el('stage'), 60, 54);
    this.stage.floor = '#d6d7d4';
    this.onClick('back', actions.back);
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

  private frame = 0;
  protected animate(): void {
    const now = performance.now() / 1000;
    this.stage.draw(now);
    // The little ones take turns, half of them every frame, and only while you can see them.
    this.frame++;
    const view = this.el('items').getBoundingClientRect();
    this.small.forEach((s, i) => {
      if ((i + this.frame) % 2) return;
      const r = s.canvas.getBoundingClientRect();
      if (r.bottom > view.top && r.top < view.bottom) s.draw(now);
    });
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
    s.look = { ...me?.look, ...(i ? { [i.slot]: i.id } : {}) };
    s.slot = i?.slot ?? null;
    s.restart();
    this.el('name').textContent = i?.name ?? getClass(this.classId)?.name ?? '';
    const kind = i && SLOTS.find((x) => x.id === i.slot)!;
    this.el('rarity').textContent = i ? `${RARITIES[i.rarity].name} ${kind!.name.toLowerCase()}` : 'What you are wearing';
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

  /** The big button: buy it, wear it, or take it off. */
  protected async act(): Promise<void> {
    const i = this.picked;
    if (!i || this.busy) return;
    const had = mine(i);
    this.busy = true;
    try {
      await shop(!had ? { buy: i.id } : profile()!.look[i.slot] === i.id ? { off: i.slot } : { wear: i.id });
      if (!had) playSound('match_win');
      this.say(had ? '' : `${i.name} is yours, and you're wearing it.`);
    } catch (err) {
      this.say((err as Error).message, true);
    }
    this.busy = false;
    this.refresh();
  }

  /** One item on the wall. */
  protected tile(i: Item, note: string, big = false): HTMLElement {
    const b = document.createElement('button');
    b.className = `item ${big ? 'featured' : ''} ${i === this.picked ? 'selected' : ''} ${mine(i) ? 'owned' : ''}`;
    b.style.setProperty('--rarity', RARITIES[i.rarity].color);
    if (i.slot === 'title') b.append(this.words('q', i.name));
    else {
      const s = thumbnail(i, this.classId, DARK, big);
      this.small.push(s);
      b.append(s.canvas);
    }
    b.append(this.words('b', i.slot === 'title' ? 'Title' : i.name), this.words('span', note));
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

  protected words(tag: string, words: string): HTMLElement {
    return Object.assign(document.createElement(tag), { textContent: words });
  }
}

export class ShopScreen extends Wardrobe {
  private day = 0;

  constructor(parent: HTMLElement, actions: WardrobeActions) {
    super(parent, 'Shop', 'Locker', '<div class="wall" data-id="items"></div>', actions);
  }

  protected animate(): void {
    super.animate();
    if (this.day !== today()) this.refresh(); // midnight: new things
    const s = Math.floor(untilTomorrow() / 1000);
    this.el('note').textContent = `New items in ${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  protected fill(): HTMLElement[] {
    this.day = today();
    const { featured, daily } = shopOn(this.day);
    if (this.picked && ![...featured, ...daily].includes(this.picked)) this.picked = null;
    const note = (i: Item) => (mine(i) ? 'Yours' : `${i.price} coins`);
    return [...featured.map((i) => this.tile(i, note(i), true)), ...daily.map((i) => this.tile(i, note(i)))];
  }

  protected verb(i: Item): string {
    if (mine(i)) return profile()!.look[i.slot] === i.id ? 'Take off' : 'Wear it';
    return `Buy for ${i.price}`;
  }
}

export class LockerScreen extends Wardrobe {
  private slot: Slot = 'paint';
  private all: boolean | null = null; // show what isn't theirs too? (null = not chosen: yes, until they own a few)

  constructor(parent: HTMLElement, actions: WardrobeActions) {
    super(parent, 'Locker', 'Shop', '<div class="tabs" data-id="tabs"></div><div class="wall" data-id="items"></div>', actions);
  }

  protected fill(): HTMLElement[] {
    const me = profile();
    const all = this.all ?? ITEMS.filter(mine).length < 12;
    this.el('note').textContent = me ? `${ITEMS.filter(mine).length} of ${ITEMS.length} collected` : '';
    const tab = (label: string, on: boolean, go: () => void) => {
      const b = this.words('button', label);
      b.className = on ? 'selected' : '';
      b.addEventListener('click', () => {
        playSound('ui_click');
        go();
        this.refresh();
      });
      return b;
    };
    this.el('tabs').replaceChildren(
      ...SLOTS.map((s) => tab(s.name, s.id === this.slot, () => {
        this.slot = s.id;
        this.picked = itemOf(me?.look[s.id]) ?? null; // show what they have on
      })),
      tab(all ? 'Only mine' : 'Show all', false, () => (this.all = !all)),
    );
    const { featured, daily } = shopOn(today());
    const items = ITEMS.filter((i) => i.slot === this.slot && (all || mine(i))).sort((a, b) => Number(mine(b)) - Number(mine(a)) || ORDER[a.rarity] - ORDER[b.rarity]);
    if (!items.length) return [this.words('p', all ? '' : 'Nothing here yet. Look in the shop, or press Show all to see everything there is.')];
    return items.map((i) => this.tile(i, me?.look[i.slot] === i.id ? 'Wearing' : mine(i) ? 'Yours' : i.rank ? `Reach ${i.rank}` : [...featured, ...daily].includes(i) ? 'In the shop today' : 'Not in the shop today'));
  }

  protected verb(i: Item): string {
    if (mine(i)) return profile()!.look[i.slot] === i.id ? 'Take off' : 'Wear it';
    const { featured, daily } = shopOn(today());
    return [...featured, ...daily].includes(i) ? `Buy for ${i.price}` : '';
  }
}
