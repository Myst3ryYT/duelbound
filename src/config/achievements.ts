/**
 * ============================================================================
 *  DUELBOUND - ACHIEVEMENTS
 * ============================================================================
 *  Each one watches a single number (`stat`) and is done once that reaches `goal`. The numbers come from
 *    - the game (src/game/feats.ts): counted in ranked, bot and gauntlet matches, saved with your progress
 *    - your gauntlet wins, worked out below
 *    - the server: ranked, friends, what you're wearing
 *  To add one: add a line. If it needs a new number, count it in feats.ts, or call emitFeat() in the
 *  ability it's about. The id must stay the same forever (accounts remember which ones were paid).
 */
import { CLASS_IDS } from './classIds.ts';
import { COINS } from './coins.ts';

export interface Achievement {
  id: string;
  name: string;
  about: string;
  icon: string; // public/art/icon_<icon>.png
  stat: string;
  goal: number;
  coins: number;
}
const a = (id: string, name: string, about: string, icon: string, stat: string, goal: number, coins: number): Achievement => ({ id, name, about, icon, stat, goal, coins });

export const ACHIEVEMENTS: Achievement[] = [
  // ---- Getting started ----
  a('lesson', 'Good student', 'Do every lesson of the tutorial.', 'medal', 'lesson', 1, 50),
  a('first', 'First blood', 'Win a match.', 'sword', 'wins', 1, 50),
  a('ten', 'Getting the hang of it', 'Win 10 matches.', 'sword', 'wins', 10, 100),
  a('hundred', 'Duelbound', 'Win 100 matches.', 'crown', 'wins', 100, 500),
  a('roster', 'Know them all', 'Win a match with every fighter.', 'people', 'roster', CLASS_IDS.length, 250),
  a('friend', 'Plus one', 'Add a friend.', 'people', 'friends', 1, 50),
  a('dressed', 'Dressed to duel', 'Wear three cosmetics at once.', 'shirt', 'worn', 3, 50),
  // ---- Playing well ----
  a('untouched', 'Untouched', 'Win a round without getting hurt.', 'shield', 'untouched', 1, 100),
  a('close', 'By a thread', 'Win a round with 25 HP or less.', 'heart', 'close', 1, 75),
  a('quick', 'Blink and you miss it', 'Win a round in under 8 seconds.', 'clock', 'quick', 1, 100),
  a('comeback', 'Not done yet', 'Lose the first round, win the match.', 'up', 'comeback', 1, 50),
  a('combo', 'On a roll', 'Land 15 hits in one combo.', 'burst', 'combo', 1, 75),
  a('heavy', 'Hardly a fair fight', 'Deal 400 damage in one combo.', 'burst', 'heavy', 1, 150),
  a('boot', 'The boot', 'Finish someone with a kick.', 'kick', 'boot', 1, 75),
  a('parry', 'Return to sender', 'Kick back something big that was thrown at you.', 'kick', 'parry', 1, 50),
  a('volley', 'Couch tennis', 'Kick back something that was already kicked back.', 'kick', 'volley', 1, 150),
  // ---- One for every fighter: the thing their whole kit is about ----
  a('sheriff', 'Hogtied', 'Sheriff: hit someone with Bramble or the Horse while your lasso has them.', 'sheriff_lasso', 'hogtied', 1, 50),
  a('refractor', 'Did you see that?', 'Refractor: hit someone with a pellet that doubled off a mirror, while your mirrors are phased.', 'refractor_phase', 'glazing', 1, 50),
  a('builder', 'Special delivery', 'Builder: hit someone with flung furniture.', 'builder_construction', 'delivery', 1, 50),
  a('conductor', 'Right on time', 'Conductor: run the train over someone who is tied to the tracks.', 'conductor_train', 'ontime', 1, 50),
  a('slugger', 'Out of the park', 'Slugger: hit someone with a ball that was batted 4 times in a row.', 'slugger_bat', 'homerun', 1, 50),
  a('boxer', 'Against the ropes', 'Boxer: knock someone into the ropes 3 times in one ring.', 'boxer_ring', 'ropes', 1, 50),
  a('fencer', 'Give that back', 'Fencer: lunge at someone who has your dagger stuck in them.', 'fencer_dagger', 'giveback', 1, 50),
  a('dealer', 'Full house', 'Dealer: land a flush.', 'dealer_deal', 'flush', 1, 50),
  a('shinobi', 'I believe this is yours', 'Shinobi: hit someone with their own shot.', 'shinobi_blade', 'returned', 1, 50),
  a('shifter', 'The whole zoo', 'Shifter: hurt someone as all three animals within 8 seconds.', 'shifter_swap', 'menagerie', 1, 50),
  // ---- Gauntlet and ranked ----
  a('insane', 'You are the bot', 'Beat an Insane bot.', 'skull', 'insane', 1, 200),
  a('cups', 'Full shelf', 'Win all five gauntlet trophies.', 'cup', 'trophies', 5, 400),
  a('stars', 'Not a scratch', 'Get every star in the gauntlet.', 'star', 'stars', 5, 500),
  a('placed', 'On the map', 'Finish your ranked placements.', 'medal', 'placed', 1, 100),
  a('streak', 'Hot streak', 'Win 3 ranked matches in a row.', 'burst', 'streak', 3, 100),
  a('ranked25', 'Regular', 'Win 25 ranked matches.', 'medal', 'ranked', 25, 250),
];

/** Numbers by name. */
export type Tally = Record<string, number>;

/** What the browser saves (game/gauntlet.ts). Anything could be in here: it comes from someone's computer. */
interface Saved {
  wins?: Record<string, unknown>;
  stats?: Record<string, unknown>;
}

/** The trophies in a save, and which of them have all their stars. */
export function trophies(save: Saved): { id: string; stars: boolean }[] {
  const won = (d: string, c: string) => save.wins?.[`${c}.${d}`];
  return Object.keys(COINS.trophy)
    .filter((d) => CLASS_IDS.every((c) => won(d, c)))
    .map((id) => ({ id, stars: CLASS_IDS.every((c) => won(id, c) === 'flawless') }));
}

/** Every number the achievements look at. `server` = the ones only the server knows. */
export function tally(save: Saved, server: Tally = {}): Tally {
  const out: Tally = {};
  for (const [k, v] of Object.entries(save.stats ?? {})) if (typeof v === 'number' && v > 0) out[k] = v;
  const cups = trophies(save);
  return { ...out, roster: CLASS_IDS.filter((c) => out[`with.${c}`]).length, trophies: cups.length, stars: cups.filter((c) => c.stars).length, ranked: 0, placed: 0, streak: 0, worn: 0, friends: 0, ...server };
}

export const isDone = (x: Achievement, t: Tally): boolean => (t[x.stat] ?? 0) >= x.goal;
