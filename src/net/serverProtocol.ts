/** What the game and the server (server/hub.ts) say to each other over the WebSocket. */
import type { PlayerCard } from './protocol.ts';
import type { Look } from '../config/cosmetics.ts';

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
  | { t: 'quit'; id: string; mine: boolean } // mine = I'm walking out (false = we couldn't get it going)
  | { t: 'relay'; id: string; d: string } // for the other player (when no direct connection works)
  | { t: 'busy'; on: boolean } // in a match (friends see that)
  | { t: 'invite'; to: string; code: string; team?: boolean } // ask a friend into your room
  | { t: 'uninvite' }; // the room is gone or full: take back my invites

/** Someone's ranked record, for the cards before a match. */
export interface Record {
  wins: number;
  losses: number;
  streak: number; // wins in a row right now
  best: number; // most DP this season (-1 = still doing placements)
}
/** What a match is about: who has done what, and how many points you'd win or lose. */
export interface Stakes {
  mine: Record;
  theirs: Record;
  win: number;
  loss: number; // (0 or less)
}

export type FromServer =
  | { t: 'me'; card: PlayerCard }
  | { t: 'denied'; why: string } // not logged in, or playing in another window
  | { t: 'queue'; searching: number } // how many people are looking for a match
  | { t: 'match'; id: string; side: 0 | 1; code: string; them: PlayerCard; ping: number; stakes: Stakes } // ping = a guess from the distance
  | { t: 'claim'; id: string } // the other player says it's over: what do you say?
  | { t: 'result'; id: string; outcome: 'win' | 'loss' | 'void'; change: number; coins: number; dp: number; why: string; notes: string[] } // notes = why it was that many points
  | { t: 'locked'; seconds: number } // no ranked for this long (left too many matches)
  | { t: 'relay'; id: string; d: string }
  | { t: 'friends' } // something about your friends changed: ask for the list again
  | { t: 'profile' } // something about your account changed (coins, admin): look it up again
  | { t: 'invite'; from: PlayerCard; code: string; team?: boolean }
  | { t: 'uninvite'; name: string } // that invite is off
  | { t: 'notice'; text: string }; // from an admin, to everyone

/** Answer of /api/ranked: your last matches, newest first. */
export interface PastMatch {
  foe: string;
  won: number;
  change: number;
  at: number;
}
export type FriendState = 'online' | 'busy' | 'offline';
/** Answer of /api/friends. */
export interface FriendList {
  friends: { name: string; dp: number; look: Look; state: FriendState }[];
  asks: string[]; // people who want to be your friend
  sent: string[]; // people you asked, who haven't answered
}
/** Answer of /api/admin. */
export interface AdminView {
  players: AdminPlayer[];
  total: number;
  online: number;
  matches: number; // ranked matches in the last 24 hours
  inbox: Letter[]; // newest first
  season: number;
  history: AdminMatch[]; // ranked matches of whoever fits the search, newest first
  flags: string[]; // suspicious things, in words
  log: { who: string; what: string; at: number }[]; // what admins did, newest first
}
export interface AdminPlayer {
  name: string;
  dp: number;
  skill: number; // the hidden rating
  games: number; // this season
  streak: number;
  coins: number;
  wins: number;
  losses: number;
  created: number;
  locked: number; // ms until they may play ranked again
  role: Role;
  banned: boolean;
  online: boolean;
}
export interface AdminMatch {
  id: string;
  names: [string, string];
  winner: -1 | 0 | 1;
  change: [number, number]; // DP
  at: number;
  seconds: number; // how long the fight took (0 = unknown)
  undone: boolean;
  canUndo: boolean;
}
/** Something a player (or a crash) told us. */
export interface Letter {
  id: number;
  kind: ReportKind;
  who: string; // who sent it ('' = not logged in)
  about: string; // player reports: who it's about
  text: string;
  at: number;
  n: number; // crashes: how often
}
export type ReportKind = 'player' | 'bug' | 'crash';
export type Role = '' | 'admin' | 'owner'; // the owner can also make people admin
