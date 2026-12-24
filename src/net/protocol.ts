/**
 * Messages between the two players in an online match.
 *
 * Both computers run the whole game (see net/rollback.ts), so during a match they only send each other
 * their inputs. The rest is for getting a match started, chatting, and saying goodbye.
 * The "host" (side 0, on the left) is only special in that it opens the room and gives the starting signal.
 */
import type { World } from '../sim/types.ts';
import type { Look } from '../config/cosmetics.ts';
import type { Rules } from '../config/rules.ts';
import type { InputPacket } from './rollback.ts';

/** What the other player gets to know about someone. */
export interface PlayerCard {
  name: string;
  dp: number | null; // Duel Points (null = not logged in)
  look?: Look; // what they bought in the shop
}

export type NetMsg =
  | { t: 'hello'; v: string; card: PlayerCard; key?: string } // first message. v = game version. key (from the host) lets the guest back in after a drop
  | { t: 'pick'; classId: string; ready: boolean; rules: number } // character select. rules = which version of the rules we saw
  | { t: 'rules'; n: number; rules: Rules; tweaked: boolean } // (version n; tweaked = and they changed other numbers too). friend games: the host changed the match rules
  | { t: 'start'; m: number; tuning: unknown; classes: [string, string]; names: [string, string] } // match number m begins (both use the host's numbers)
  | InputPacket // every tick, on the fast channel
  | { t: 'sync'; m: number; world: World } // the games no longer matched: carry on from this one (friend games only)
  | { t: 'ping'; at: number }
  | { t: 'pong'; at: number }
  | { t: 'rematch' }
  | { t: 'chat'; text: string }
  | { t: 'leave' }; // leaving on purpose
