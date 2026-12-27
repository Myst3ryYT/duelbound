/**
 * ============================================================================
 *  DUELBOUND - COINS
 * ============================================================================
 *  Every way there is to get coins, and how many. The server uses this file to pay them, and the
 *  Achievements screen uses it to tell people. Friendly matches, bot matches and single gauntlet
 *  fights pay nothing. Coins only buy looks (cosmetics.ts), and can't be bought with real money.
 */
export const COINS = {
  start: 200, // a new account's pocket money
  gift: { least: 40, most: 120 }, // once a day, for opening the game: a random amount
  rankedWin: 40,
  rankUp: 100, // the first time you ever reach each division (Bronze II, Bronze I, Silver III...)
  trophy: { easy: 50, normal: 100, hard: 200, expert: 350, insane: 600 } as Record<string, number>, // beating everyone in the gauntlet on it
  // ...and the same again for a star on every fight of that trophy
};

/** Something you just got coins for. The server says what and why, so the game never has to guess. */
export interface News {
  kind: 'coins' | 'gift' | 'achievement';
  title: string;
  text: string;
  coins: number;
}

/** The list on the Achievements screen. */
export const WAYS: { icon: string; name: string; pays: string; about: string }[] = [
  { icon: 'gift', name: 'Daily gift', pays: `${COINS.gift.least}-${COINS.gift.most}`, about: 'A random amount, the first time you play each day.' },
  { icon: 'sword', name: 'Win a ranked match', pays: `${COINS.rankedWin}`, about: 'Every one.' },
  { icon: 'up', name: 'Rank up', pays: `${COINS.rankUp}`, about: 'The first time you reach each division.' },
  { icon: 'cup', name: 'Gauntlet trophy', pays: `${COINS.trophy.easy}-${COINS.trophy.insane}`, about: 'Beat everyone on a difficulty.' },
  { icon: 'star', name: 'All its stars', pays: `${COINS.trophy.easy}-${COINS.trophy.insane}`, about: 'Beat them all without losing a round.' },
  { icon: 'medal', name: 'Achievements', pays: '50-500', about: 'Everything on the right.' },
];
