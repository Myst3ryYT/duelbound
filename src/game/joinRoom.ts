/** Join a friend's room by its code. Whether it's a 1v1 or a 2v2 shows in the first thing the host says. */
import { NET_STATS } from '../net/netDebug.ts';
import type { TeamMsg } from '../net/protocol.ts';
import { GuestPeer, type NetLink } from '../platform/peer.ts';
import { OnlineGame, type OnlineDeps } from './OnlineGame.ts';
import { TeamGame, type TeamDeps } from './TeamGame.ts';

const DIRECT_TIME = 6000; // ms to try a direct connection before going through the server

/** Rejects with a readable error if it doesn't work. */
export async function joinRoom(code: string, deps: OnlineDeps, teamDeps: TeamDeps): Promise<OnlineGame | TeamGame> {
  const peer = new GuestPeer();
  try {
    const { link, said } = await connect(peer, code);
    const [first] = said;
    if (first.t === 'no') throw new Error(String(first.why).slice(0, 100));
    let game: OnlineGame | TeamGame;
    if (first.t === 'hello' && first.team) {
      game = new TeamGame(teamDeps, { peer, code });
      game.enter(link);
    } else game = OnlineGame.joined(code, deps, peer, link);
    for (const m of said) link.onMessage(m, false); // (now that someone is listening)
    return game;
  } catch (err) {
    peer.close();
    throw err;
  }
}

/** Directly if we can. Some networks don't allow that: then through the server. */
async function connect(peer: GuestPeer, code: string): Promise<{ link: NetLink; said: TeamMsg[] }> {
  const go = async () => {
    const said: TeamMsg[] = [];
    const link = await peer.join(code, DIRECT_TIME);
    try {
      await firstWords(link, said);
    } catch (err) {
      link.close();
      throw err;
    }
    return { link, said };
  };
  NET_STATS.relayed = peer.viaServer;
  if (peer.viaServer) return go();
  try {
    return await go();
  } catch {
    peer.viaServer = NET_STATS.relayed = true;
    return await go();
  }
}

/** Wait for the host's hello. Everything heard until the game takes over is kept in `said`. */
function firstWords(link: NetLink, said: TeamMsg[]): Promise<TeamMsg> {
  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error("That room doesn't answer. Try again.")), 5000);
    link.onClose = () => {
      clearTimeout(timer);
      fail(new Error('That room is full.'));
    };
    link.onMessage = (m, fast) => {
      if (fast || !m || typeof m !== 'object') return;
      said.push(m as TeamMsg);
      if (said.length > 1) return;
      clearTimeout(timer);
      done(said[0]);
    };
  });
}
