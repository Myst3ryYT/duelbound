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
import type { BotDifficulty } from '../sim/bot.ts';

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

// ---- 2v2 (game/TeamGame.ts): the same ideas, but everyone only talks to the host ----

export interface RoomSeat {
  name: string;
  dp: number | null;
  look?: Look;
  classId: string;
  ready: boolean;
  again: boolean; // wants a rematch
  bot: boolean;
  away: boolean; // their connection dropped
}

/** Everything there is to know about a 2v2 room. */
export interface RoomState {
  phase: 'room' | 'pick' | 'match';
  seats: (RoomSeat | null)[]; // 0 and 1 against 2 and 3
  skill: BotDifficulty; // how good the bots are
  rules: Rules;
  n: number; // version of the rules
  tweaked: boolean;
}

export type TeamMsg =
  | { t: 'hello'; v: string; card: PlayerCard; team?: true; key?: string }
  | { t: 'no'; why: string } // host: you can't come in (or: you have to go)
  | { t: 'room'; room: RoomState; you: number } // host: how things are now, and which seat is yours
  | { t: 'seat'; seat: number } // guest: I'd like to sit there
  | { t: 'pick'; classId: string; ready: boolean; rules: number }
  | { t: 'start'; m: number; seat: number; tuning: unknown; classes: string[]; names: string[] }
  | InputPacket
  | { t: 'sync'; m: number; world: World }
  | { t: 'ping'; at: number }
  | { t: 'pong'; at: number }
  | { t: 'rematch' }
  | { t: 'chat'; from?: string; text: string } // the host passes it on with a name (none = news about the room)
  | { t: 'leave' };
