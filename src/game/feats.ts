/**
 * Counts what you do in a match, for the achievements (config/achievements.ts). Only in matches that
 * count: ranked, bots and the gauntlet. It only watches; it never changes anything in the fight.
 */
import type { Tuning } from '../config/tuning.ts';
import type { Tally } from '../config/achievements.ts';
import type { Fighter, GameEvent, World } from '../sim/types.ts';
import { addStats } from './gauntlet.ts';

const COMBO_HITS = 15;
const COMBO_DAMAGE = 400;
const CLOSE_HP = 25;
const QUICK_TIME = 8; // seconds
const SETTLE = 30; // ticks to wait after a round, so an online correction can't change who won

export class Feats {
  private got: Tally = {}; // since the last save
  private hurt = false; // this round
  private combo = { hits: 0, damage: 0, at: -99 };
  private rounds = 0; // rounds we've looked at
  private lostFirst = false;
  private over = false;
  private wait = 0;
  private tuning: Tuning;
  private insane: boolean;

  /** `insane` = against the hardest bot. */
  constructor(tuning: Tuning, insane: boolean) {
    this.tuning = tuning;
    this.insane = insane;
  }

  private add(stat: string): void {
    this.got[stat] = (this.got[stat] ?? 0) + 1;
  }

  /** Everything that happened this tick. */
  see(events: GameEvent[], world: World, me: Fighter): void {
    for (const e of events) {
      if (e.type === 'feat' && e.fighterId === me.id) this.add(e.feat);
      if (e.type === 'counter' && e.fighterId === me.id) this.add(e.power > this.tuning.kick.backDamage * 1.01 ? 'volley' : 'parry');
      if (e.type !== 'damage') continue;
      if (e.targetId === me.id) this.hurt = true;
      else if (e.sourceId === me.id) {
        const c = this.combo;
        if (world.time - c.at > this.tuning.visuals.comboWindow) c.hits = c.damage = 0;
        c.at = world.time;
        const before = c.damage;
        c.damage += e.amount;
        if (++c.hits === COMBO_HITS) this.add('combo');
        if (before < COMBO_DAMAGE && c.damage >= COMBO_DAMAGE) this.add('heavy');
      }
    }
  }

  /** Every tick: is a round or the match over? */
  tick(world: World, me: Fighter): void {
    const m = world.match;
    if (!m || this.over) return;
    const played = m.wins[0] + m.wins[1];
    if (played === this.rounds) {
      this.wait = 0;
      if (m.phase === 'countdown') this.hurt = false;
      return;
    }
    if (++this.wait < SETTLE) return;
    this.rounds = played;
    const won = m.roundWinner === me.side;
    if (played === 1) this.lostFirst = !won;
    if (won) {
      if (!this.hurt) this.add('untouched');
      if (me.hp <= CLOSE_HP) this.add('close');
      if (this.tuning.match.roundTime - m.roundTime < QUICK_TIME) this.add('quick');
    }
    if (m.matchWinner >= 0) {
      this.over = true;
      if (m.matchWinner === me.side) {
        this.add('wins');
        this.add(`with.${me.classId}`);
        if (this.lostFirst) this.add('comeback');
        if (this.insane) this.add('insane');
      }
    }
    if (Object.keys(this.got).length) addStats(this.got);
    this.got = {};
  }
}
