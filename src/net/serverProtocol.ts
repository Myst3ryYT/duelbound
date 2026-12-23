/** What the game and the server (server/hub.ts) say to each other over the WebSocket. */
import type { PlayerCard } from './protocol.ts';

/** How a ranked match went, as one player saw it. */
export interface MatchReport {
  winner: -1 | 0 | 1; // side that won (-1 = "as far as I know it's still going")
  sum: string; // summary of the final state: both must have the same
  clean: boolean; // the checksums always agreed
  left: boolean; // the other player left, or never came back
}

export type ToServer =
  | { t: 'hello'; token: string; v: string } // v = game version
  | { t: 'queue' }
  | { t: 'cancel' }
  | { t: 'started'; id: string } // the fight has begun: from now on, leaving is losing
  | { t: 'report'; id: string; r: MatchReport }
  | { t: 'quit'; id: string } // giving up on purpose
  | { t: 'relay'; id: string; d: string }; // for the other player (when no direct connection works)

export type FromServer =
  | { t: 'me'; card: PlayerCard }
  | { t: 'denied'; why: string } // not logged in, or playing in another window
  | { t: 'queue'; searching: number } // how many people are looking for a match
  | { t: 'match'; id: string; side: 0 | 1; code: string; them: PlayerCard; ping: number } // ping = a guess from the distance
  | { t: 'claim'; id: string } // the other player says it's over: what do you say?
  | { t: 'result'; id: string; outcome: 'win' | 'loss' | 'void'; change: number; dp: number; why: string }
  | { t: 'relay'; id: string; d: string };
