/**
 * ============================================================================
 *  DUELBOUND - THE SHOP
 * ============================================================================
 *  Everything you can buy with coins. It only changes how things look, never how anything plays.
 *  To add something: add a line. The id must stay the same forever (it's written on people's accounts).
 *  Coins come from ranked matches and gauntlet wins (COINS below); there is no real money anywhere.
 *  The server uses this file too, so prices can't be faked.
 */
export type Slot = 'paint' | 'trail' | 'ko' | 'title';

export interface Item {
  id: string;
  slot: Slot;
  name: string;
  price: number;
  colors?: string[]; // paint: dark to light. trail / ko: the colours it cycles through
}

export const SLOTS: { id: Slot; name: string; about: string }[] = [
  { id: 'paint', name: 'Paint', about: 'Dyes the clothes of every fighter you play.' },
  { id: 'trail', name: 'Dash trail', about: 'What you leave behind when you dash.' },
  { id: 'ko', name: 'Knock-out', about: 'What happens when you finish someone.' },
  { id: 'title', name: 'Title', about: 'Shown under your name in every match.' },
];

export const ITEMS: Item[] = [
  { id: 'paint.blackout', slot: 'paint', name: 'Blackout', price: 150, colors: ['#0b0b0e', '#24242c', '#3c3c48', '#6a6a78'] },
  { id: 'paint.bubblegum', slot: 'paint', name: 'Bubblegum', price: 150, colors: ['#6a1a48', '#d0408c', '#ff5fb0', '#ffc0de'] },
  { id: 'paint.blueprint', slot: 'paint', name: 'Blueprint', price: 150, colors: ['#0c2a52', '#1c62b0', '#43b4ff', '#c8ecff'] },
  { id: 'paint.hotwire', slot: 'paint', name: 'Hotwire', price: 200, colors: ['#3a0808', '#a81408', '#ff2a1a', '#ff9a6a'] },
  { id: 'paint.toxic', slot: 'paint', name: 'Toxic', price: 200, colors: ['#12240a', '#3c7a14', '#8ae01c', '#e8ffa0'] },
  { id: 'paint.bone', slot: 'paint', name: 'Bone', price: 250, colors: ['#66655f', '#a8a69e', '#e9e7df', '#ffffff'] },
  { id: 'paint.gold', slot: 'paint', name: 'Solid gold', price: 600, colors: ['#5a3408', '#b87814', '#ffc82a', '#fff6b0'] },
  { id: 'trail.pink', slot: 'trail', name: 'Pink slip', price: 80, colors: ['#ff5fb0'] },
  { id: 'trail.blue', slot: 'trail', name: 'Blue shift', price: 80, colors: ['#43b4ff'] },
  { id: 'trail.fire', slot: 'trail', name: 'Burning rubber', price: 180, colors: ['#ff2a1a', '#ff8a00', '#ffd800'] },
  { id: 'trail.glitch', slot: 'trail', name: 'Signal loss', price: 250, colors: ['#ff5fb0', '#43b4ff', '#ffffff'] },
  { id: 'trail.gold', slot: 'trail', name: 'Gold rush', price: 350, colors: ['#ffc82a', '#fff6b0'] },
  { id: 'ko.confetti', slot: 'ko', name: 'Party', price: 150, colors: ['#ff5fb0', '#43b4ff', '#ffd800', '#ffffff'] },
  { id: 'ko.ink', slot: 'ko', name: 'Ink bomb', price: 200, colors: ['#0b0b0e', '#24242c'] },
  { id: 'ko.coins', slot: 'ko', name: 'Payday', price: 300, colors: ['#ffc82a', '#b87814', '#fff6b0'] },
  { id: 'title.nobody', slot: 'title', name: 'Nobody special', price: 30 },
  { id: 'title.menace', slot: 'title', name: 'Menace', price: 80 },
  { id: 'title.couch', slot: 'title', name: 'Killed by a couch', price: 100 },
  { id: 'title.lag', slot: 'title', name: 'It was lag', price: 100 },
  { id: 'title.nice', slot: 'title', name: 'Actually very nice', price: 100 },
  { id: 'title.problem', slot: 'title', name: 'Certified problem', price: 150 },
  { id: 'title.boss', slot: 'title', name: 'Final boss', price: 400 },
];

export const COINS = {
  rankedWin: 30,
  rankedLoss: 10,
  gauntlet: { easy: 10, normal: 20, hard: 30, expert: 50, insane: 80 } as Record<string, number>, // the first time you beat each fighter on it
};

/** What someone is wearing: an item id per slot. */
export type Look = Partial<Record<Slot, string>>;

export const itemOf = (id: string | undefined): Item | undefined => ITEMS.find((i) => i.id === id);

/** Keep only real items in the right slot (looks arrive from other people's computers). */
export function cleanLook(look: unknown): Look {
  const out: Look = {};
  for (const { id } of SLOTS) {
    const item = itemOf((look as Look | null | undefined)?.[id]);
    if (item?.slot === id) out[id] = item.id;
  }
  return out;
}
