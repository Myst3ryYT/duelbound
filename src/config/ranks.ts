/** Ranks, by Duel Points (DP). Used by the game and the server. */
export const RANKS = [
  { name: 'Bronze', from: 0, color: '#c07a3e' },
  { name: 'Silver', from: 300, color: '#aeb4c0' },
  { name: 'Gold', from: 600, color: '#ffc81e' },
  { name: 'Platinum', from: 1000, color: '#4fe0c8' },
  { name: 'Diamond', from: 1500, color: '#4f9dff' },
  { name: 'Duelist', from: 2100, color: '#c8ff00' },
];

export const rankOf = (dp: number) => RANKS.reduce((best, r) => (dp >= r.from ? r : best));

/** DP for beating someone: about 20, more if they were ranked above you. */
export const winGain = (mine: number, theirs: number) => clamp(Math.round(20 + (theirs - mine) / 25), 8, 32);

/** DP for losing to someone: about 16, less if they were ranked above you. Beginners (under 100) lose half. */
export function lossCost(mine: number, theirs: number): number {
  const cost = clamp(Math.round(16 + (mine - theirs) / 25), 5, 26);
  return Math.min(mine, mine < 100 ? Math.ceil(cost / 2) : cost);
}

/** Matches for points against the same person in 24 hours. After that they're just for fun (stops friends feeding points). */
export const SAME_OPPONENT_LIMIT = 3;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
