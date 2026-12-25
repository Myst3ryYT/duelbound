/**
 * ============================================================================
 *  DUELBOUND - RANKED
 * ============================================================================
 *  Used by the game and the server. Two numbers per player:
 *    skill  hidden. Goes up and down like a chess rating and decides who you're matched with.
 *    DP     Duel Points: what everyone sees, and what your rank is made of.
 *  DP slowly follow skill: if you're better than your rank says, wins give more and losses cost less, and
 *  the other way round. So everyone ends up where they belong, however they got there.
 */
export const RANKS = [
  { name: 'Bronze', from: 0, color: '#c07a3e', season: 50 }, // season = coins at the end of a season for having been this rank
  { name: 'Silver', from: 300, color: '#aeb4c0', season: 100 },
  { name: 'Gold', from: 600, color: '#ffc81e', season: 200 },
  { name: 'Platinum', from: 1000, color: '#4fe0c8', season: 350 },
  { name: 'Diamond', from: 1500, color: '#4f9dff', season: 500 },
  { name: 'Duelist', from: 2100, color: '#ff5fb0', season: 800 },
];
export type Rank = (typeof RANKS)[number];

/** One step of the ladder: "Gold II". Every rank but the last has three. */
export interface Tier {
  rank: Rank;
  name: string;
  division: number; // 3, 2, 1 (0 = the rank has none)
  from: number;
  to: number; // where the next one starts (Infinity at the top)
}
export const TIERS: Tier[] = RANKS.flatMap((rank, i) => {
  const next = RANKS[i + 1]?.from;
  if (!next) return [{ rank, name: rank.name, division: 0, from: rank.from, to: Infinity }];
  const at = (k: number) => rank.from + Math.round(((next - rank.from) * k) / 3 / 10) * 10;
  return [3, 2, 1].map((division, k) => ({ rank, name: `${rank.name} ${'I'.repeat(division)}`, division, from: at(k), to: k < 2 ? at(k + 1) : next }));
});
export const tierOf = (dp: number): Tier => TIERS.reduce((best, t) => (dp >= t.from ? t : best));
export const rankOf = (dp: number): Rank => tierOf(dp).rank;

export const PLACEMENTS = 5; // your first matches of a season: wins count double, losses cost nothing
export const NEW_SKILL = 1000;
export const LEAVE_COST = 10; // DP on top of the loss, for leaving in the middle of a fight
/** Minutes without ranked after leaving: once, twice... in the same day. */
export const LEAVE_LOCK = [2, 5, 15, 30, 60];
/** Leaving while picking a fighter costs no DP, but three of those count as leaving once. */
export const DODGE = 1 / 3;
/** Matches for points against the same person in 24 hours. After that they're just for fun (stops friends feeding points). */
export const SAME_OPPONENT_LIMIT = 3;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Chance (0..1) that someone with skill `mine` beats someone with skill `theirs`. */
export const chance = (mine: number, theirs: number): number => 1 / (1 + 10 ** ((theirs - mine) / 400));

/** What a match does to your skill. New players move faster. */
export const skillChange = (won: boolean, mine: number, theirs: number, played: number): number => Math.round((played < 10 ? 48 : 28) * ((won ? 1 : 0) - chance(mine, theirs)));

/** How many DP someone with this skill should have in the end. (1000 = Silver, 1300 = Platinum, 1850 = Duelist) */
export const belongsAt = (skill: number): number => Math.max(0, (skill - 800) * 2);

/** What a match does to your DP, and why. `games` = matches this season before this one, `streak` = wins in a row before this one. */
export function dpChange(won: boolean, dp: number, skill: number, theirs: number, games: number, streak: number): { change: number; notes: string[] } {
  const surprise = 20 * (0.5 - chance(skill, theirs)); // beating someone better is worth more
  const pull = clamp((belongsAt(skill) - dp) / 50, -8, 8);
  const placing = games < PLACEMENTS;
  const notes: string[] = [];
  if (won) {
    let gain = clamp(Math.round(22 + surprise + pull), 8, 38);
    const run = Math.min(6, Math.max(0, streak - 1) * 2); // from the third win in a row
    if (run) notes.push(`${streak + 1} wins in a row: +${run}`);
    gain += run;
    if (placing) notes.push(`Placement ${games + 1} of ${PLACEMENTS}: counts double`);
    return { change: placing ? gain * 2 : gain, notes };
  }
  if (placing) return { change: 0, notes: [`Placement ${games + 1} of ${PLACEMENTS}: losing costs nothing`] };
  let cost = clamp(Math.round(16 - surprise - pull), 5, 34);
  if (dp < RANKS[1].from) cost = Math.ceil(cost / 2); // Bronze: half
  // The bottom of a rank catches you once. Only a loss from right there takes you out of it.
  const floor = rankOf(dp).from;
  if (dp > floor && dp - cost < floor) {
    notes.push(floor ? `Caught at the bottom of ${rankOf(dp).name}` : '');
    cost = dp - floor;
  }
  return { change: -Math.min(dp, cost), notes: notes.filter(Boolean) };
}

// ----------------------------------------------------------------- seasons ----

const FIRST = { year: 2026, month: 11 }; // December 2026 (months count from 0)
const MONTHS = 3;
/** Season 1, 2, 3... A new one starts every three months. */
export function seasonOf(now = Date.now()): number {
  const d = new Date(now);
  return 1 + Math.max(0, Math.floor(((d.getUTCFullYear() - FIRST.year) * 12 + d.getUTCMonth() - FIRST.month) / MONTHS));
}
export const seasonEnd = (season: number): number => Date.UTC(FIRST.year, FIRST.month + season * MONTHS, 1);
/** A new season: everyone moves part of the way back down, and does their placements again. */
export const newSeasonDp = (dp: number): number => Math.round(dp * 0.6);
export const newSeasonSkill = (skill: number): number => Math.round(NEW_SKILL + (skill - NEW_SKILL) * 0.8);
