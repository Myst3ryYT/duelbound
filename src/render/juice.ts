/**
 * JUICE: everything that makes a hit feel like a hit and doesn't change the game.
 * Particles, floating damage numbers, shockwaves, scorch marks on the floor, screen shake, hit-stop
 * (a split-second freeze on heavy hits), weapon recoil, white flashes, combo counting and the K.O.
 *
 * It listens to the simulation's events (Renderer.onEvent) and never touches the World.
 * How strong it all is: tuning.visuals
 */
import { BLUE, PINK } from '../config/palette.ts';
import { ART_PIXEL } from '../config/assets.ts';
import { itemOf, type Look } from '../config/cosmetics.ts';
import { sheetOf } from './cosmetics.ts';
import { COMFORT } from '../platform/comfort.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, GameEvent, World } from '../sim/types.ts';
import { flushFx } from './cards.ts';
import { Particles, pick, rand } from './particles.ts';
import { findSprite } from './sprites.ts';
import { muffle } from '../audio/sfx.ts';
import { STUN } from './stun.ts';
import { koFx } from './fx/knockouts.ts';
import { pixelRing, snap, title } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
const P = ART_PIXEL;
const TAU = Math.PI * 2;
const FLOOR = 1080 / P; // a duel's arena in art pixels (2v2 has a bigger one: see drawFloor)

interface FloatingNumber {
  targetId: number;
  amount: number;
  x: number;
  y: number;
  vx: number;
  age: number;
  pop: number; // 1 right after a hit, fades to 0 (makes it jump)
  mine: boolean; // damage we dealt
}

interface Wave {
  x: number;
  y: number;
  color: string;
  radius: number;
  duration: number;
  age: number;
  thick: number;
}

const SPARK = ['#ffffff', '#ffd800', '#ff5a1f', '#0b0b0e'] as const;
const CORALS = ['#ffffff', '#ff7a5a', '#b03a34'];
const BAMBOO = ['#b0e868', '#58b848', '#2a7a34'];
const LIMES = ['#ffffff', '#c6f000', '#7a9400'];
const CARDS = ['#ffffff', '#0b0b0e'];
const EMBER = ['#ffd800', '#ff7a1f', '#d8281a', '#0b0b0e'] as const;
const FLAME = ['#fff3a0', '#ffd800', '#ff8a00', '#ff5a1f', '#7a1a10'];
const DUST = ['#d6d7d4', '#c4c6c3', '#98999a'] as const;
const STEAM = ['#ffffff', '#dfe6ee', '#a8b0c4', '#7a8098'] as const;
const SMOKE = ['#4a4a52', '#66676c', '#86888a'] as const;
const GLASS = ['#ffffff', '#5ae0e8', '#1aa8d0', '#7a2ad0'] as const;
const BRICK = ['#d8704a', '#b04a32', '#6e2a1c'] as const;
const WOOD = ['#c8904e', '#8a5a2c', '#4a2c12'] as const;
const TWIG = ['#e8c880', '#a8803e', '#5a3c18'] as const;

/** Sounds that shake the screen: how hard. */
/** Sounds of the few moves that are heavy enough to send a ripple through the arena (post.ts), and how strong. */
const RIPPLES: Record<string, number> = { leap_land: 1, clap: 0.7, train_hit: 1, };
const SHAKES: Record<string, number> = { hammer_hit: 5, wall_break: 7, furniture_hit: 8, tie_hit: 5, train_hit: 14, structure_destroyed: 4, shotgun_fire: 2.5, gun_fire: 1.6, horse_call: 3, bramble_hit: 4, track_lay: 1.5, bat_hit: 3, bat_crack: 3.5, ball_hit: 6, glove_catch: 3, glove_throw: 5, kama_hook: 4, kama_fling: 6, blade_deflect: 1.5, gorilla_hit: 3.5, clap: 11, leap: 3, leap_land: 12, panda_ram: 6, panda_bounce: 2, bamboo_break: 4, cobra_coil: 4, cross_hit: 4, body_shot: 4, haymaker_hit: 13, rope_hit: 7, ring_bell: 5, wall_slam: 11, horse_throw: 5 };

/** What the end screen shows. */
export interface MatchStats {
  dealt: number;
  taken: number;
  hits: number;
  bestCombo: number;
  bestHit: number;
  counters: number;
  time: number; // seconds of fighting
  rounds: { winner: number; classes: string[] }[]; // who won each round, and who everyone was
}
const noStats = (): MatchStats => ({ dealt: 0, taken: 0, hits: 0, bestCombo: 0, bestHit: 0, counters: 0, time: 0, rounds: [] });

export class Juice {
  /** Seconds the whole game should freeze for (offline only; the App counts it down). */
  hitstop = 0;
  /** Recoil per fighter: 1 = just fired, fades to 0. */
  readonly recoil = new Map<number, number>();
  /** White flash per fighter: seconds left. */
  readonly flash = new Map<number, number>();
  /** Red flash of the arena edge when we get hurt (0..1). */
  hurt = 0;
  /** Crosshair: 1 = just landed a hit. */
  hitMarker = 0;
  /** Seconds since the last K.O. (large = none), and where. */
  koAge = 99;
  koAt = { x: 540, y: 540 };
  /** Seconds since a kick last stopped something, where it was, which way the thing went and how strong the rally is. */
  counterAge = 99;
  counter = { x: 0, y: 0, angle: 0, power: 1, mine: true };
  /** Icons of abilities that just came back, popping up over your head. */
  icons: { id: string; age: number }[] = [];
  /** The local player's running combo. */
  combo = { hits: 0, damage: 0, age: 99, pop: 0 };

  /** Totals for the end screen (since the match started). */
  stats = noStats();

  /** What everyone is wearing, by fighter id (set by the Renderer). */
  looks: Record<number, Look> = {};
  private koId = 0; // who that was

  private localId = 0;
  private vis: Tuning['visuals'] | null = null;
  /** Everything flying around (particles.ts); the cosmetics' effects use it too. */
  readonly fx = new Particles();
  private numbers: FloatingNumber[] = [];
  private waves: Wave[] = [];
  /** For the shaders (post.ts): ripples through the arena, and how far the colours are pulled apart (0 to 1). */
  ripples: { x: number; y: number; radius: number; power: number; time: number; age: number }[] = [];
  split = 0;
  private shakeAmp = 0;
  private kickX = 0; // directional camera kick
  private kickY = 0;
  private decals: HTMLCanvasElement;
  private dg: CanvasRenderingContext2D;

  constructor() {
    this.decals = document.createElement('canvas');
    this.decals.width = this.decals.height = FLOOR;
    this.dg = this.decals.getContext('2d')!;
  }

  reset(): void {
    this.fx.clear();
    this.numbers = [];
    this.waves = [];
    this.ripples = [];
    this.split = 0;
    this.recoil.clear();
    this.flash.clear();
    this.shakeAmp = this.hurt = this.hitMarker = this.hitstop = this.kickX = this.kickY = 0;
    this.koAge = this.counterAge = 99;
    this.icons = [];
    this.combo = { hits: 0, damage: 0, age: 99, pop: 0 };
    this.stats = noStats();
    this.clearFloor();
  }

  clearFloor(): void {
    this.dg.clearRect(0, 0, this.decals.width, this.decals.height);
  }

  /** Every frame, for the end screen: how long the fighting took, and how the rounds went. */
  count(world: World, dt: number): void {
    const m = world.match;
    if (m?.phase === 'fight') this.stats.time += dt;
    else if (m && m.roundWinner >= 0 && (m.phase === 'roundOver' || m.phase === 'matchOver')) this.stats.rounds[m.round - 1] = { winner: m.roundWinner, classes: world.fighters.map((f) => f.classId) };
  }

  // ------------------------------------------------------------- events ----

  onEvent(e: GameEvent, world: World, localId: number, v: Tuning['visuals']): void {
    this.vis = v;
    this.localId = localId;
    if (e.type === 'damage') this.hit(e, world, localId, v);
    else if (e.type === 'counter') this.countered(e, v);
    else if (e.type === 'fx') {
      if (e.fx === 'ring') this.waves.push({ x: e.x, y: e.y, color: e.color, radius: e.radius, duration: e.duration, age: 0, thick: 1 });
      this.spray(e.x, e.y, e.fx === 'burst' ? 6 : 4, [e.color, '#ffffff', e.color], e.radius * 4 + 60, 0.35);
    } else if (e.type === 'bounce') this.spray(e.x, e.y, 5, SPARK, 260, 0.25);
    else if (e.type === 'sound') this.soundFx(e.sound, e.x, e.y, world);
  }

  private ripple(x: number, y: number, power: number, radius: number, time: number): void {
    this.ripples.push({ x, y, radius, power, time, age: 0 });
  }

  private hit(e: Extract<GameEvent, { type: 'damage' }>, world: World, localId: number, v: Tuning['visuals']): void {
    const target = world.fighters.find((f) => f.id === e.targetId);
    const source = world.fighters.find((f) => f.id === e.sourceId);
    const others = world.fighters.length > 2 && e.sourceId !== localId && e.targetId !== localId; // 2v2: between the others
    const mine = e.targetId !== localId && !others;
    const friend = target?.side === world.fighters.find((f) => f.id === localId)?.side;
    const big = e.amount >= v.shakeMinDamage;

    // Number: quick hits on the same target add up into one.
    const old = this.numbers.find((n) => n.targetId === e.targetId && n.age < v.damageNumberMerge);
    if (old) {
      old.amount += e.amount;
      old.age = 0;
      old.pop = 1;
      old.x = e.x;
      old.y = e.y - 60;
    } else this.numbers.push({ targetId: e.targetId, amount: e.amount, x: e.x + rand(-14, 14), y: e.y - 60, vx: rand(-26, 26), age: 0, pop: 1, mine: !friend });

    // Which way the hit came from.
    let dx = 0;
    let dy = 0;
    if (source && target) {
      const d = Math.hypot(target.x - source.x, target.y - source.y) || 1;
      dx = (target.x - source.x) / d;
      dy = (target.y - source.y) / d;
    }
    const a = Math.atan2(dy, dx);
    if (e.amount >= v.flashMinDamage) {
      this.flash.set(e.targetId, v.flashTime);
      this.spray(e.x, e.y, 5 + e.amount / 9, SPARK, 200 + e.amount * 5, 0.4, a, 0.9);
    } else this.spray(e.x, e.y, 2, SPARK, 180, 0.25, a, 1.2);
    if (big) {
      this.shake(v.shakeBase + e.amount * v.shakePerDamage, dx, dy);
      this.waves.push({ x: e.x, y: e.y, color: '#0b0b0e', radius: 40 + e.amount * 0.5, duration: 0.22, age: 0, thick: 2 });
      if (e.amount >= 70) this.split = Math.max(this.split, Math.min(0.7, e.amount / 160));
      this.hitstop = Math.max(this.hitstop, Math.min(v.hitstopMax, e.amount * v.hitstopPerDamage));
      this.blot(e.x, e.y, 7, 'rgba(40,20,34,0.5)');
    }
    if (mine) {
      this.hitMarker = 1;
      const c = this.combo;
      if (c.age > v.comboWindow) c.hits = c.damage = 0;
      c.hits++;
      c.damage += e.amount;
      c.age = 0;
      c.pop = 1;
      const s = this.stats;
      s.dealt += e.amount;
      s.hits++;
      s.bestCombo = Math.max(s.bestCombo, c.hits);
      s.bestHit = Math.max(s.bestHit, e.amount);
    } else if (!others) this.hurt = Math.max(this.hurt, Math.min(1, 0.25 + e.amount / 70));

    if (e.targetId === localId) this.stats.taken += e.amount;
    if (target && target.hp <= 0 && target.kind === 'player' && (this.koAge > 1 || this.koId !== target.id)) this.knockout(target, a, e.sourceId);
  }

  /** A kick stopped something. Freeze, flash, a burst of lines, a shower of sparks the way it went. */
  private countered(e: Extract<GameEvent, { type: 'counter' }>, v: Tuning['visuals']): void {
    const mine = e.fighterId === this.localId;
    if (mine) this.stats.counters++;
    const color = mine ? PINK : '#ff2a1a';
    this.counterAge = 0;
    this.ripple(e.x, e.y, 0.8, 300, 0.4);
    this.split = Math.max(this.split, 0.6);
    this.counter = { x: e.x, y: e.y, angle: e.angle, power: e.power, mine };
    this.hitstop = Math.max(this.hitstop, v.counterStop);
    this.shake(9 + e.power * 3, Math.cos(e.angle), Math.sin(e.angle));
    this.flash.set(e.fighterId, 0.16);
    for (const [r, t, c] of [[90, 0.2, '#ffffff'], [170, 0.32, color], [260, 0.45, '#0b0b0e']] as const) this.waves.push({ x: e.x, y: e.y, color: c, radius: r, duration: t, age: 0, thick: 2 });
    this.spray(e.x, e.y, 34, ['#ffffff', color, '#ffd800'], 1300, 0.5, e.angle, 1.1); // forwards
    this.spray(e.x, e.y, 14, ['#ffffff', color], 520, 0.35); // all round
    this.puffs(e.x, e.y + 20, 8, DUST, 200, 0.5);
  }

  /** Someone's HP hit zero: the biggest moment in the game. */
  private knockout(f: Fighter, a: number, by: number): void {
    this.koAge = 0;
    this.koId = f.id;
    this.koAt = { x: f.x, y: f.y };
    this.ripple(f.x, f.y, 1.4, 620, 0.8);
    this.split = 1;
    this.shake(18, Math.cos(a), Math.sin(a));
    for (const [r, t] of [[130, 0.35], [260, 0.55], [420, 0.8]]) this.waves.push({ x: f.x, y: f.y, color: t < 0.5 ? '#0b0b0e' : '#ff2a1a', radius: r, duration: t, age: 0, thick: 2 });
    this.spray(f.x, f.y, 46, SPARK, 620, 0.9);
    this.puffs(f.x, f.y, 18, DUST, 200, 0.9);
    this.blot(f.x, f.y, 21, 'rgba(30,14,28,0.5)');
    // The knock-out effect of whoever did it, from the shop.
    koFx(this.fx, f.x, f.y, itemOf(this.looks[by]?.ko), { mark: (x, y, r, c) => this.blot(x, y, r, c), shake: (n) => this.shake(n) });
    // Their hat (or hood, or helmet) flies off.
    const front = findSprite(sheetOf(f));
    if (front) {
      const c = document.createElement('canvas');
      c.width = 21;
      c.height = 7;
      c.getContext('2d')!.drawImage(front.image, 0, 0);
      this.fx.add({ x: f.x, y: f.y, z: 40, colors: SPARK, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, vz: 420, gravity: 760, drag: 0.6, life: 2.4, image: { sprite: c, w: 21, h: 7, spin: 9 } });
    }
  }

  /** Effects that go with a sound the simulation made (a gun firing, a wall breaking...). */
  private soundFx(name: string, x: number, y: number, world: World): void {
    if (SHAKES[name]) this.shake(SHAKES[name]);
    if (RIPPLES[name]) this.ripple(x, y, RIPPLES[name], 260, 0.4);
    const who = world.fighters.find((f) => Math.hypot(f.x - x, f.y - y) < 4);
    const muzzle = (dist: number) => ({ x: x + Math.cos(who!.aimAngle) * dist, y: y + 8 + Math.sin(who!.aimAngle) * dist });
    const fired = (colors: readonly string[], n: number, spread: number, kick: number, reach = 52) => {
      if (!who) return;
      this.recoil.set(who.id, 1);
      const m = muzzle(reach);
      this.spray(m.x, m.y, n, colors, 420, 0.18, who.aimAngle, spread);
      this.kickX -= Math.cos(who.aimAngle) * kick * COMFORT.shake;
      this.kickY -= Math.sin(who.aimAngle) * kick * COMFORT.shake;
    };
    switch (name) {
      case 'gun_fire': {
        fired(SPARK, 8, 0.5, 3);
        if (who) {
          this.puffs(muzzle(50).x, muzzle(50).y, 2, SMOKE, 30, 0.4);
          // an empty shell hops out sideways
          const s = who.aimAngle + Math.PI / 2;
          this.fx.add({ x, y, z: 26, vx: Math.cos(s) * rand(50, 90), vy: Math.sin(s) * rand(50, 90), vz: 150, gravity: 640, drag: 1, life: 1.1, colors: ['#ffd34d', '#d8962c'] });
        }
        break;
      }
      case 'shotgun_fire': fired(GLASS, 12, 0.7, 5); break;
      case 'nail_fire': fired(['#ffffff', '#ffd34d'], 2, 0.3, 0.8, 48); break;
      case 'coal_fire': fired(EMBER, 5, 0.6, 1.5, 58); break;
      case 'coal_ignite': this.spray(x, y, 10, EMBER, 240, 0.4); break;
      case 'hammer_ready': this.spray(x, y - 30, 8, ['#ffffff', PINK], 260, 0.25); break;
      case 'tie_throw': if (who) this.recoil.set(who.id, 1); break;
      case 'tie_hit': this.spray(x, y, 14, ['#ffffff', '#a8b4cc', '#3d6bff'], 380, 0.35); break;
      case 'hammer_hit': this.puffs(x, y, 8, DUST, 150, 0.45); break;
      case 'wall_break': this.debris(x, y, 26, BRICK, 420); this.puffs(x, y, 10, DUST, 120, 0.7); break;
      case 'structure_destroyed': this.debris(x, y, 16, WOOD, 320); this.puffs(x, y, 6, DUST, 90, 0.5); break;
      case 'furniture_hit': this.debris(x, y, 22, WOOD, 460); break;
      case 'furniture_build': case 'wall_place': this.puffs(x, y, 9, DUST, 130, 0.5); this.debris(x, y, 6, WOOD, 180); break;
      case 'mirror_break': this.debris(x, y, 18, GLASS, 360); break;
      case 'mirrors_fade': this.spray(x, y, 14, ['#ffffff', '#bfe8ff', '#a34dff'], 260, 0.5); break;
      case 'bramble_hit': this.debris(x, y, 20, TWIG, 340); break;
      case 'horse_call': case 'horse_leave': this.puffs(x, y, 16, DUST, 190, 0.7); break;
      case 'slide': this.puffs(x, y + 24, 4, DUST, 60, 0.35); break;
      case 'roll': case 'dash': this.puffs(x, y + 24, 7, DUST, 90, 0.45); break;
      case 'bat_crack': this.spray(x, y, 12, ['#ffffff', '#e0203c', '#0b0b0e'], 520, 0.25); this.waves.push({ x, y, color: '#ffffff', radius: 44, duration: 0.16, age: 0, thick: 2 }); break;
      case 'ball_pop': this.puffs(x, y + 8, 6, DUST, 110, 0.4); break;
      case 'bat_catch': case 'pitch': if (who) this.recoil.set(who.id, 1); break;
      case 'glove_catch': case 'glove_throw': if (who) { this.recoil.set(who.id, 1); this.puffs(muzzle(46).x, muzzle(46).y, 7, DUST, 160, 0.4); } break;
      case 'blade_hit': this.spray(x, y, 9, ['#ffffff', '#2fbf5b'], 420, 0.25); break;
      case 'lunge_go': this.puffs(x, y + 24, 12, DUST, 200, 0.5); break;
      case 'lunge_hit': this.spray(x, y, 26, ['#ffffff', '#2fbf5b', '#ffffff'], 900, 0.35); this.waves.push({ x, y, color: '#ffffff', radius: 90, duration: 0.25, age: 0, thick: 2 }); break;
      case 'lunge_miss': this.puffs(x, y + 24, 10, DUST, 140, 0.6); break;
      case 'flash_step': this.spray(x, y, 16, ['#ffffff', '#2fbf5b'], 520, 0.3); this.puffs(x, y + 30, 5, DUST, 130, 0.4); this.waves.push({ x, y, color: '#2fbf5b', radius: 80, duration: 0.25, age: 0, thick: 2 }); if (who?.id === this.localId) this.shake(4); break;
      case 'riposte': this.spray(x, y, 14, ['#ffffff', PINK], 420, 0.35); break;
      case 'dagger_hit': this.spray(x, y, 10, ['#ffffff', '#c4ccd8'], 380, 0.3); break;
      case 'card_throw': fired(CARDS, 3, 0.6, 0.8, 50); break;
      case 'card_stick': this.spray(x, y, 5, CARDS, 260, 0.25); break;
      case 'card_shuffle': this.spray(x, y, 14, CARDS, 420, 0.3); break;
      case 'card_flip': this.fx.toss(x, y, 4, 'card', ['#ffffff'], 200, 0.6); this.waves.push({ x, y, color: '#0b0b0e', radius: 70, duration: 0.3, age: 0, thick: 2 }); break;
      case 'flush': flushFx(this.fx, x, y); this.shake(14); this.blot(x, y, 18, 'rgba(11,11,14,0.6)'); break;
      case 'shuriken_throw': fired(LIMES, 3, 0.6, 0.8, 50); break;
      case 'kama_hook': this.spray(x, y, 14, LIMES, 480, 0.3); break;
      case 'kama_fling': this.puffs(x, y + 20, 10, DUST, 220, 0.5); this.waves.push({ x, y, color: '#ffffff', radius: 70, duration: 0.22, age: 0, thick: 2 }); break;
      case 'blade_draw': this.spray(x, y, 10, ['#ffffff', '#c4ccd8'], 380, 0.25); break;
      case 'blade_deflect': this.spray(x, y, 6, LIMES, 520, 0.2); break;
      case 'smoke_out': case 'smoke_in': // two layers: a dark cloud that spreads, and a thick white one that hides him
        this.puffs(x, y + 14, 16, SMOKE, 260, 0.9, 1.6);
        this.puffs(x, y, 22, STEAM, 170, 0.8, 2.2);
        this.spray(x, y, 8, LIMES, 420, 0.3);
        break;
      case 'wall_bounce': this.puffs(x, y, 8, DUST, 220, 0.45); this.spray(x, y, 8, ['#ffffff', '#c9c9d0'], 380, 0.25); if (who?.id === this.localId) this.shake(8); break;
      case 'wall_slam': this.debris(x, y, 20, ['#9fa1a0', '#6e7070', '#cfd1cf'], 460); this.puffs(x, y, 14, DUST, 240, 0.7); this.blot(x, y + 16, 9, 'rgba(11,11,14,0.45)'); break;
      case 'stun_small': this.spray(x, y - 24, 6, ['#ffffff', '#0b0b0e'], 260, 0.25); if (who?.id === this.localId) this.shake(3); break;
      case 'stun_big':
        this.fx.toss(x, y - 20, 6, 'dizzy', [STUN, '#ffffff'], 260, 0.7);
        this.waves.push({ x, y, color: STUN, radius: 80, duration: 0.3, age: 0, thick: 2 });
        if (who?.id !== this.localId) break;
        this.shake(9);
        muffle(who.stunT); // your ears are ringing
        break;
      case 'stars_out': this.fx.toss(x, y, 6, 'spark', ['#c6f000', '#ffffff'], 300, 0.6); this.spray(x, y, 10, LIMES, 520, 0.25); break;
      case 'burn_start': this.spray(x, y, 26, EMBER, 520, 0.5); this.puffs(x, y + 14, 6, SMOKE, 120, 0.6); this.waves.push({ x, y, color: '#ff8a00', radius: 70, duration: 0.25, age: 0, thick: 2 }); break;
      case 'burn_out': this.puffs(x, y, 12, STEAM, 150, 0.7, 1.4); break;
      case 'horse_throw': this.puffs(x, y + 10, 14, DUST, 260, 0.7); break;
      case 'mirrors_solid': this.spray(x, y, 10, ['#ffffff', '#bfe8ff'], 260, 0.3); break;
      case 'shift_gorilla': case 'shift_panda': case 'shift_cobra': this.puffs(x, y, 16, STEAM, 200, 0.45, 1.8); this.spray(x, y, 14, CORALS, 420, 0.35); break;
      case 'gorilla_hit': this.spray(x, y, 9, ['#ffffff', '#ff7a5a'], 420, 0.25); this.puffs(x, y + 16, 4, DUST, 140, 0.4); break;
      case 'clap': if (who) { const m = muzzle(44); this.spray(m.x, m.y, 26, ['#ffffff', '#ffc0a0', '#ffffff'], 900, 0.3, who.aimAngle, 1.2); this.puffs(m.x, m.y, 10, DUST, 260, 0.5); } break;
      case 'leap': this.puffs(x, y + 24, 14, DUST, 200, 0.6); this.blot(x, y + 20, 7, 'rgba(11,11,14,0.35)'); break;
      case 'leap_land': this.puffs(x, y + 16, 26, DUST, 340, 0.8, 1.6); this.debris(x, y + 10, 16, ['#9fa1a0', '#6e7070', '#cfd1cf'], 420); this.blot(x, y + 16, 15, 'rgba(11,11,14,0.5)'); break;
      case 'blowdart': fired(['#ffffff', '#b0e868'], 4, 0.4, 0.8, 58); break;
      case 'panda_roll': case 'panda_bounce': this.puffs(x, y + 20, 8, DUST, 160, 0.45); break;
      case 'panda_ram': this.spray(x, y, 16, ['#ffffff', '#ff7a5a'], 480, 0.3); break;
      case 'bamboo_grow': this.debris(x, y + 14, 10, BAMBOO, 200); break;
      case 'bamboo_eat': this.debris(x, y, 16, BAMBOO, 300); this.spray(x, y - 10, 10, ['#7ae89a', '#ffffff'], 220, 0.6); break;
      case 'bamboo_break': this.debris(x, y, 24, BAMBOO, 460); break;
      case 'cobra_bite': this.spray(x, y, 6, ['#9be84a', '#ffffff'], 300, 0.25); break;
      case 'cobra_coil': this.spray(x, y, 14, ['#6fd05a', '#ffffff'], 380, 0.3); break;
      case 'cobra_dig': this.puffs(x, y + 14, 10, DUST, 200, 0.5); this.debris(x, y + 10, 8, ['#9fa1a0', '#6e7070', '#cfd1cf'], 300); break;
      case 'cobra_burst': this.puffs(x, y + 14, 18, DUST, 300, 0.7, 1.4); this.debris(x, y + 10, 18, ['#9fa1a0', '#6e7070', '#cfd1cf'], 460); this.blot(x, y + 16, 9, 'rgba(11,11,14,0.45)'); break;
      case 'venom_pop': this.spray(x, y, 30, ['#9be84a', '#ffffff', '#6fd05a'], 760, 0.45); break;
      case 'cobra_shed': this.puffs(x, y + 10, 8, STEAM, 160, 0.4); break;
      case 'track_lay': this.puffs(x, y, 10, DUST, 160, 0.5); break;
      case 'train_hit': this.debris(x, y, 24, EMBER, 620); this.puffs(x, y, 14, STEAM, 260, 0.8); break;
      case 'match_win': if (world.fighters.find((f) => f.id === this.localId)?.side === world.match?.matchWinner) this.confetti(); break;
      case 'fight_start': this.clearFloor(); this.koAge = 99; this.shake(6); break;
    }
  }

  // ------------------------------------------------------------ emitters ----

  /** Someone who's on fire (the Conductor): flames licking up all over them. Every frame. */
  flames(x: number, y: number, dt: number): void {
    for (let i = this.fx.many(130 * dt); i > 0; i--) {
      const under = Math.random() < 0.6; // (most of them behind, so you can still see who it is)
      this.fx.add({ x: x + rand(-24, 24), y: y + (under ? rand(-26, 36) : rand(16, 38)), vz: rand(70, 190), sway: 3, drag: 1, life: rand(0.25, 0.5), size: pick([2, 2, 3, 4]), light: Math.random() < 0.15 ? 30 : 0, under, colors: FLAME });
    }
  }

  shake(amount: number, dx = 0, dy = 0): void {
    const v = this.vis;
    if (!v) return;
    amount *= COMFORT.shake;
    this.shakeAmp = Math.min(v.shakeMax, Math.max(this.shakeAmp, amount * v.shakeScale));
    this.kickX += dx * amount * v.shakeScale;
    this.kickY += dy * amount * v.shakeScale;
  }

  /** Quick sparks, all round or in a cone around `angle`. */
  spray(...a: Parameters<Particles['spray']>): void {
    this.fx.spray(...a);
  }
  /** Slow puffs of dust or smoke. */
  puffs(...a: Parameters<Particles['puffs']>): void {
    this.fx.puffs(...a);
  }

  /** Chunks that jump up, fall down and leave a speck on the floor. */
  private debris(x: number, y: number, n: number, colors: readonly string[], speed: number): void {
    for (let i = 0; i < this.fx.many(n); i++) {
      const a = Math.random() * TAU;
      const s = speed * rand(0.2, 1);
      const c = pick(colors);
      this.fx.add({ x: x + rand(-16, 16), y: y + rand(-16, 16), z: 6, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(90, 280), gravity: 720, drag: 2.4, life: rand(0.5, 0.95), size: pick([1, 2, 2]), colors: [c] });
      if (i % 3 === 0) this.speck(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.3, c);
    }
  }

  /** You won the match! */
  private confetti(): void {
    for (let i = 0; i < 160; i++) {
      const left = i % 2 === 0;
      this.fx.add({ x: left ? 20 : 1060, y: 1060, vx: rand(80, 900) * (left ? 1 : -1), vy: rand(-1500, -300), z: 0, vz: rand(200, 500), gravity: 260, drag: 1.5, life: rand(2, 4), size: pick([1, 2, 2]), colors: [pick([BLUE, '#ff2a1a', '#0b0b0e', '#3d6bff', '#ff3d9a', '#ffffff'])] });
    }
  }

  /** A stain or scorch mark on the floor (stays until the round ends). `r` in art pixels. */
  private blot(x: number, y: number, r: number, color: string): void {
    this.dg.fillStyle = color;
    for (let i = 0; i < r * r * 1.4; i++) {
      const a = Math.random() * TAU;
      const d = Math.random() ** 0.7 * r;
      this.dg.fillRect(Math.round(x / P + Math.cos(a) * d), Math.round(y / P + Math.sin(a) * d), 1, 1);
    }
  }
  private speck(x: number, y: number, color: string): void {
    this.dg.globalAlpha = 0.5;
    this.dg.fillStyle = color;
    this.dg.fillRect(Math.round(x / P), Math.round(y / P), 1, 1);
    this.dg.globalAlpha = 1;
  }

  /** Little continuous things: footsteps, horse dust, embers, train smoke. Called every frame. */
  ambient(world: World, dt: number): void {
    if (dt <= 0) return;
    const often = (perSecond: number) => Math.random() < perSecond * dt;
    for (const f of world.fighters) {
      const speed = Math.hypot(f.vx, f.vy);
      if (speed > 60 && often(f.vars.mountT > 0 ? 45 : 7)) this.puffs(f.x, f.y + 34, 1, DUST, 30, 0.4);
      if (Math.hypot(f.kbVx, f.kbVy) > 350 && often(60)) this.puffs(f.x, f.y + 30, 1, DUST, 40, 0.5); // skidding
      if (f.hp > 0 && f.hp < f.maxHp * 0.25 && often(5)) this.puffs(f.x, f.y - 20, 1, SMOKE, 20, 0.6);
    }
    for (const p of world.projectiles) {
      if (p.kind === 'conductor_ember' && often(60)) this.fx.add({ x: p.x + rand(-8, 8), y: p.y + rand(-8, 8), vx: rand(-20, 20), vy: rand(-20, 20), life: rand(0.2, 0.45), size: pick([1, 2]), colors: EMBER });
      if (p.kind === 'conductor_coal' && often(18)) this.fx.add({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.35, size: 1, grow: 2, colors: SMOKE });
    }
    for (const o of world.objects) if (o.power > 1 && o.armed && o.kind !== 'slugger_ball' && often(90)) this.spray(o.x, o.y, 1, ['#ffffff', o.ownerId === this.localId ? PINK : '#ff2a1a'], 160, 0.4); // a parried thing leaves sparks
    for (const o of world.objects) if (Math.hypot(o.vx, o.vy) > 240 && often(30)) this.puffs(o.x, o.y + o.radius * 0.7, 1, DUST, 30, 0.45);
  }

  /** A running train: chimney smoke, sparks off the wheels, a deep rumble. */
  trainFx(x: number, y: number, angle: number, dt: number): void {
    if (dt <= 0) return;
    this.shakeAmp = Math.max(this.shakeAmp, 5 * (this.vis?.shakeScale ?? 1));
    this.puffs(x - Math.cos(angle) * 34, y - Math.sin(angle) * 34 - 10, 2, STEAM, 60, 0.9);
    for (const side of [-1, 1]) this.spray(x - Math.sin(angle) * side * 40, y + Math.cos(angle) * side * 40, 1, SPARK, 300, 0.3, angle + Math.PI, 1.2);
  }

  // ------------------------------------------------------------- drawing ----

  /** Count everything down. Returns how far to shift the arena this frame. */
  update(dt: number, v: Tuning['visuals']): { x: number; y: number } {
    this.vis = v;
    this.fx.amount = v.particles;
    for (const m of [this.recoil, this.flash]) for (const [id, t] of m) (m === this.recoil ? t - dt * 7 : t - dt) <= 0 ? m.delete(id) : m.set(id, m === this.recoil ? t - dt * 7 : t - dt);
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    this.hitMarker = Math.max(0, this.hitMarker - dt * 6);
    this.koAge += dt;
    this.counterAge += dt;
    for (const i of this.icons) i.age += dt;
    this.icons = this.icons.filter((i) => i.age < 0.9);
    this.split = Math.max(0, this.split - dt * 4);
    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < r.time);
    this.combo.age += dt;
    this.combo.pop = Math.max(0, this.combo.pop - dt * 7);
    this.shakeAmp = Math.max(0, this.shakeAmp - (this.shakeAmp * 7 + 6) * dt);
    const back = Math.exp(-16 * dt);
    this.kickX *= back;
    this.kickY *= back;
    return { x: snapHalf(this.kickX + rand(-1, 1) * this.shakeAmp), y: snapHalf(this.kickY + rand(-1, 1) * this.shakeAmp) };
  }

  /** Marks on the floor (under everyone). */
  drawFloor(ctx: Ctx, size: number): void {
    if (this.decals.width !== size / P) this.decals.width = this.decals.height = size / P; // (another arena; this wipes it too)
    ctx.drawImage(this.decals, 0, 0, size, size);
  }

  drawParticles(ctx: Ctx, dt: number): void {
    this.fx.draw(ctx, dt, false);

    for (const w of this.waves) {
      w.age += dt;
      const k = Math.min(1, w.age / w.duration);
      ctx.globalAlpha = k < 0.6 ? 1 : (1 - k) / 0.4;
      pixelRing(ctx, w.x, w.y, w.radius * (1 - (1 - k) ** 3), w.color, k < 0.4 ? w.thick + 1 : w.thick);
    }
    ctx.globalAlpha = 1;
    this.waves = this.waves.filter((w) => w.age < w.duration);
  }

  popIcon(id: string): void {
    this.icons = this.icons.filter((i) => i.id !== id);
    this.icons.push({ id, age: 0 });
  }

  /** The burst of lines behind it (drawn under the fighters). */
  drawCounterBurst(ctx: Ctx): void {
    const k = this.counterAge / 0.28;
    if (k >= 1) return;
    const { x, y, mine } = this.counter;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + (i % 3) * 0.09;
      const from = 46 + k * 190 + (i % 2) * 24;
      const to = from + (90 + (i % 3) * 60) * (1 - k);
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? (mine ? PINK : '#ff2a1a') : '#0b0b0e';
      for (let r = from; r < to; r += P) ctx.fillRect(snap(x + Math.cos(a) * r), snap(y + Math.sin(a) * r), P * (r < from + 30 ? 2 : 1), P * (r < from + 30 ? 2 : 1));
    }
  }

  /** Something big going back and forth: "RALLY!" over the spot. */
  drawRally(ctx: Ctx, left: number): void {
    const t = this.counterAge;
    const { x, y, mine, power } = this.counter;
    if (power < 1.3 || t > 0.75 || (t > 0.6 && Math.floor(t * 30) % 2)) return;
    const size = t < 0.05 ? 56 : t < 0.1 ? 48 : 40;
    const cx = Math.max(left + 150, Math.min(left + 930, x));
    const top = Math.max(20, y - 130 - Math.min(1, t * 5) * 14);
    title(ctx, power > 1.9 ? 'RALLY!!' : 'RALLY!', cx, top, size, t < 0.05 ? '#ffffff' : mine ? PINK : '#ff2a1a', 'center', '#0b0b0e');
  }

  drawNumbers(ctx: Ctx, dt: number, v: Tuning['visuals']): void {
    for (const n of this.numbers) {
      n.age += dt;
      n.pop = Math.max(0, n.pop - dt * 8);
      const t = Math.min(1, n.age / v.damageNumberLife);
      const rise = v.damageNumberRise * (1 - (1 - t) ** 3);
      const size = (n.amount >= 100 ? 32 : n.amount >= 40 ? 24 : 16) + (n.pop > 0.55 ? 8 : 0);
      const color = n.pop > 0.7 ? '#ffffff' : !n.mine ? '#ff4a3a' : n.amount >= 100 ? '#ff8a00' : n.amount >= 40 ? PINK : '#ffffff';
      if (t > 0.8 && Math.floor(n.age * 24) % 2) continue; // blinks out instead of fading
      title(ctx, String(Math.round(n.amount)), n.x + n.vx * t, n.y - rise - size / 2, size, color, 'center', '#0b0b0e');
    }
    this.numbers = this.numbers.filter((n) => n.age < v.damageNumberLife);
  }
}

/** Shake in half art pixels: smooth enough to feel, chunky enough to match. */
function snapHalf(v: number): number {
  return Math.round(v / 2) * 2;
}
