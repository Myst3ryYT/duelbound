/**
 * Round flow for a real match (bot match now, online later):
 *
 *   countdown (3 s, nobody moves) -> fight (90 s clock) -> round result -> countdown ...
 *
 * A round ends when someone reaches 0 HP, or when the clock runs out (more HP
 * wins). With two on a side, a round goes on until both of a team are down, and the clock
 * counts a team's HP together. An exact tie (same HP, or both at 0 together) shows the tie screen and
 * replays the same round. First to win `roundsToWin` rounds wins the match.
 * In ranked everyone picks another fighter after each round (the 'pick' phase), and nobody gets the same one
 * twice. The picks travel as ordinary inputs (pickInput), so both computers agree on them like on everything else.
 * Numbers: tuning.match
 */
import type { Tuning } from '../config/tuning.ts';
import { emptyInput, perAction, type Fighter, type MatchState, type PlayerInput, type World } from './types.ts';
import { CLASS_IDS } from '../config/classIds.ts';
import { emitSound } from './events.ts';
import { isDown, knockOut } from './teams.ts';
import { newStage } from './stage.ts';

/** The numbers for a match with this many fighters: 2v2 has a bigger arena. */
export function forPlayers(tuning: Tuning, count: number): Tuning {
  return count > 2 ? { ...tuning, world: { ...tuning.world, arenaSize: tuning.world.teamArenaSize } } : tuning;
}

export function newMatchState(tuning: Tuning): MatchState {
  return {
    phase: 'countdown',
    phaseT: tuning.match.intro + tuning.match.countdown, // (before the first round: the players' cards, render/intro.ts)
    roundTime: tuning.match.roundTime,
    round: 1,
    wins: [0, 0],
    roundWinner: -1,
    matchWinner: -1,
    used: [],
    picks: [],
  };
}

/** Where someone starts a round: left or right, and teammates one above the other. */
function spawnPoint(world: World, tuning: Tuning, f: Fighter): { x: number; y: number } {
  const c = tuning.world.arenaSize / 2;
  const team = world.fighters.filter((o) => o.side === f.side);
  const { spawnDistance, spawnApart } = tuning.player;
  const d = spawnDistance * (team.length > 1 ? 1.35 : 1); // (more room in 2v2, but everyone on screen at the start)
  return { x: f.side === 0 ? c - d : c + d, y: c + (team.indexOf(f) - (team.length - 1) / 2) * spawnApart };
}

/** Put a fighter back to a fresh start (same id, class and name). */
export function resetFighter(world: World, f: Fighter, tuning: Tuning): void {
  const p = spawnPoint(world, tuning, f);
  Object.assign(f, {
    x: p.x,
    y: p.y,
    vx: 0,
    vy: 0,
    aimAngle: f.side === 0 ? 0 : Math.PI,
    hp: f.maxHp,
    radius: tuning.player.bodyRadius, // (a rider's bigger body goes back to normal)
    cooldowns: perAction(0),
    cooldownTotals: perAction(0),
    charges: perAction(0),
    chargeMax: perAction(0),
    placing: null,
    rootedT: 0,
    stunT: 0,
    kickCd: 0,
    kbVx: 0,
    kbVy: 0,
    hitstunT: 0,
    invulnT: 0,
    pullById: 0,
    pullT: 0,
    vars: {},
  });
}

/** Clear the arena and reset everyone for the next (or replayed) round. */
function resetRound(world: World, tuning: Tuning): void {
  world.projectiles = [];
  world.placeables = [];
  world.objects = [];
  world.zones = [];
  world.stage = newStage(tuning);
  for (const f of world.fighters) resetFighter(world, f, tuning);
}

const PICKING = -7777; // aimY of an input that's a pick (nobody can aim there)

/** What a player sends while choosing: which class they're looking at, and whether that's their final choice. */
export function pickInput(classId: string, sure: boolean): PlayerInput {
  const i = emptyInput();
  i.aimX = CLASS_IDS.indexOf(classId as (typeof CLASS_IDS)[number]);
  i.aimY = PICKING;
  i.buttons.primary = sure;
  return i;
}

/** Everyone chooses their next fighter. True once all of them have. */
function choose(m: MatchState, world: World, inputs: Map<number, PlayerInput>): boolean {
  const late = m.phaseT <= 0;
  world.fighters.forEach((f, i) => {
    if (m.picks[i]) return;
    const free = CLASS_IDS.filter((c) => !m.used[i].includes(c));
    const input = inputs.get(f.id);
    const looking = input?.aimY === PICKING ? free.find((c) => c === CLASS_IDS[input.aimX]) : undefined;
    if (looking && input!.buttons.primary) {
      m.picks[i] = looking;
      emitSound(world, 'pick_lock', 0, 0);
    } else if (late) m.picks[i] = looking ?? free[0] ?? f.classId; // out of time: whoever they were looking at
  });
  return m.picks.every(Boolean);
}

/** Clear the arena, and count down to the next round. */
function nextRound(world: World, tuning: Tuning): void {
  const m = world.match!;
  resetRound(world, tuning);
  m.phase = 'countdown';
  m.phaseT = tuning.match.countdown;
  m.roundTime = tuning.match.roundTime;
}

/**
 * Advance the round flow. Returns true if the fight is on (the rest of the
 * simulation should run this tick), false while frozen (countdown / results).
 */
export function updateMatch(world: World, tuning: Tuning, dt: number, inputs: Map<number, PlayerInput>): boolean {
  const m = world.match;
  if (!m) return true;
  switch (m.phase) {
    case 'countdown': {
      const before = Math.ceil(m.phaseT);
      m.phaseT -= dt;
      if (Math.ceil(m.phaseT) < before && m.phaseT > 0 && before <= tuning.match.countdown) emitSound(world, 'countdown', 0, 0);
      if (m.phaseT <= 0) {
        m.phase = 'fight';
        emitSound(world, 'fight_start', 0, 0);
      }
      return false;
    }
    case 'fight':
      m.roundTime = Math.max(0, m.roundTime - dt);
      return true;
    case 'roundOver':
    case 'tie':
      m.phaseT -= dt;
      if (m.phaseT > 0) return false;
      if (m.matchWinner >= 0) {
        m.phase = 'matchOver';
        return false;
      }
      if (m.phase === 'roundOver') {
        m.round++;
        if (tuning.match.newFighters) {
          m.phase = 'pick';
          m.phaseT = tuning.match.pickTime;
          m.picks = world.fighters.map(() => '');
          return false;
        }
      }
      nextRound(world, tuning);
      return false;
    case 'pick':
      m.phaseT -= dt;
      if (!choose(m, world, inputs)) return false;
      world.fighters.forEach((f, i) => {
        f.classId = m.picks[i];
        m.used[i].push(f.classId);
      });
      nextRound(world, tuning);
      return false;
    case 'matchOver':
      return false;
  }
}

/** After the fight has run for a tick: did the round just end? */
export function checkRoundEnd(world: World, tuning: Tuning): void {
  const m = world.match;
  if (!m || m.phase !== 'fight') return;
  const team = (side: 0 | 1) => world.fighters.filter((f) => f.side === side).reduce((sum, f) => sum + Math.max(0, f.hp), 0);
  const a = team(0); // HP of everyone on that side together
  const b = team(1);

  let winner: -1 | 0 | 1 | null = null; // null = round continues, -1 = tie
  if (a <= 0 && b <= 0) winner = -1;
  else if (a <= 0) winner = 1;
  else if (b <= 0) winner = 0;
  else if (m.roundTime <= 0) winner = a === b ? -1 : a > b ? 0 : 1;
  if (winner === null) {
    for (const f of world.fighters) if (f.hp <= 0 && !isDown(f)) knockOut(world, f, tuning.player.bodyRadius); // their teammate fights on
    return;
  }

  if (winner === -1) {
    m.phase = 'tie';
    m.phaseT = tuning.match.tieTime;
    m.roundWinner = -1;
    emitSound(world, 'round_tie', 0, 0);
    return;
  }
  m.wins[winner]++;
  m.roundWinner = winner;
  m.phase = 'roundOver';
  m.phaseT = tuning.match.resultTime;
  if (m.wins[winner] >= tuning.match.roundsToWin) m.matchWinner = winner;
  emitSound(world, m.matchWinner >= 0 ? 'match_win' : 'round_win', 0, 0);
}
