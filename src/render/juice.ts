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
import { COMFORT } from '../platform/comfort.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, GameEvent, World } from '../sim/types.ts';
import { findSprite } from './sprites.ts';
import { getClass } from '../sim/classes/registry.ts';
import { pixelRing, snap, title } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
const P = ART_PIXEL;
const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

interface Particle {
  x: number;
  y: number;
  z: number; // height above the floor
  vx: number;
  vy: number;
  vz: number;
  gravity: number; // 0 = floats
  drag: number; // how quickly it slows down
  age: number;
  life: number;
  size: number; // art pixels
  grow: number; // art pixels per second (smoke puffs up)
  colors: readonly string[]; // changes through these over its life
  image?: { sprite: CanvasImageSource; w: number; h: number; spin: number }; // a flying hat
}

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
const TEALS = ['#ffffff', '#16c7c0', '#a8fbf0'];
const EMBER = ['#ffd800', '#ff7a1f', '#d8281a', '#0b0b0e'] as const;
const DUST = ['#d6d7d4', '#c4c6c3', '#98999a'] as const;
const STEAM = ['#ffffff', '#dfe6ee', '#a8b0c4', '#7a8098'] as const;
const SMOKE = ['#4a4a52', '#66676c', '#86888a'] as const;
const GLASS = ['#ffffff', '#5ae0e8', '#1aa8d0', '#7a2ad0'] as const;
const BRICK = ['#d8704a', '#b04a32', '#6e2a1c'] as const;
const WOOD = ['#c8904e', '#8a5a2c', '#4a2c12'] as const;
const TWIG = ['#e8c880', '#a8803e', '#5a3c18'] as const;

/** Sounds that shake the screen: how hard. */
const SHAKES: Record<string, number> = { hammer_hit: 5, wall_break: 7, shatter: 9, furniture_hit: 8, tie_hit: 5, train_hit: 14, structure_destroyed: 4, shotgun_fire: 2.5, gun_fire: 1.6, horse_call: 3, bramble_hit: 4, track_lay: 1.5, bat_hit: 3, bat_crack: 3.5, ball_hit: 6, glove_catch: 3, glove_throw: 5 };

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
  /** Seconds since the last parry, where it was, which way the thing went and how strong the rally is. */
  parryAge = 99;
  parry = { x: 0, y: 0, angle: 0, power: 1, mine: true };
  /** Icons of abilities that just came back, popping up over your head. */
  icons: { id: string; age: number }[] = [];
  /** The local player's running combo. */
  combo = { hits: 0, damage: 0, age: 99, pop: 0 };

  /** Totals for the end screen (since the match started). */
  stats = { dealt: 0, taken: 0, hits: 0, bestCombo: 0, bestHit: 0 };

  /** What each side is wearing (set by the Renderer). */
  looks: [Look, Look] = [{}, {}];

  private localId = 0;
  private vis: Tuning['visuals'] | null = null;
  private particles: Particle[] = [];
  private numbers: FloatingNumber[] = [];
  private waves: Wave[] = [];
  private shakeAmp = 0;
  private kickX = 0; // directional camera kick
  private kickY = 0;
  private decals: HTMLCanvasElement;
  private dg: CanvasRenderingContext2D;

  constructor() {
    this.decals = document.createElement('canvas');
    this.decals.width = this.decals.height = 270;
    this.dg = this.decals.getContext('2d')!;
  }

  reset(): void {
    this.particles = [];
    this.numbers = [];
    this.waves = [];
    this.recoil.clear();
    this.flash.clear();
    this.shakeAmp = this.hurt = this.hitMarker = this.hitstop = this.kickX = this.kickY = 0;
    this.koAge = this.parryAge = 99;
    this.icons = [];
    this.combo = { hits: 0, damage: 0, age: 99, pop: 0 };
    this.stats = { dealt: 0, taken: 0, hits: 0, bestCombo: 0, bestHit: 0 };
    this.clearFloor();
  }

  clearFloor(): void {
    this.dg.clearRect(0, 0, 270, 270);
  }

  // ------------------------------------------------------------- events ----

  onEvent(e: GameEvent, world: World, localId: number, v: Tuning['visuals']): void {
    this.vis = v;
    this.localId = localId;
    if (e.type === 'damage') this.hit(e, world, localId, v);
    else if (e.type === 'parry') this.parried(e, v);
    else if (e.type === 'fx') {
      if (e.fx === 'ring') this.waves.push({ x: e.x, y: e.y, color: e.color, radius: e.radius, duration: e.duration, age: 0, thick: 1 });
      this.spray(e.x, e.y, e.fx === 'burst' ? 6 : 4, [e.color, '#ffffff', e.color], e.radius * 4 + 60, 0.35);
    } else if (e.type === 'bounce') this.spray(e.x, e.y, 5, SPARK, 260, 0.25);
    else if (e.type === 'sound') this.soundFx(e.sound, e.x, e.y, world);
  }

  private hit(e: Extract<GameEvent, { type: 'damage' }>, world: World, localId: number, v: Tuning['visuals']): void {
    const target = world.fighters.find((f) => f.id === e.targetId);
    const source = world.fighters.find((f) => f.id === e.sourceId);
    const mine = e.targetId !== localId;
    const big = e.amount >= v.shakeMinDamage;

    // Number: quick hits on the same target add up into one.
    const old = this.numbers.find((n) => n.targetId === e.targetId && n.age < v.damageNumberMerge);
    if (old) {
      old.amount += e.amount;
      old.age = 0;
      old.pop = 1;
      old.x = e.x;
      old.y = e.y - 60;
    } else this.numbers.push({ targetId: e.targetId, amount: e.amount, x: e.x + rand(-14, 14), y: e.y - 60, vx: rand(-26, 26), age: 0, pop: 1, mine });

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
      this.hitstop = Math.max(this.hitstop, Math.min(v.hitstopMax, e.amount * v.hitstopPerDamage));
      this.blot(e.x, e.y, 5, 'rgba(40,20,34,0.5)');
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
    } else this.hurt = Math.max(this.hurt, Math.min(1, 0.25 + e.amount / 70));

    if (!mine) this.stats.taken += e.amount;
    if (target && target.hp <= 0 && target.kind === 'player' && this.koAge > 1) this.knockout(target, a);
  }

  /** PARRY! Freeze, flash, a burst of lines, a shower of sparks the way it went. */
  private parried(e: Extract<GameEvent, { type: 'parry' }>, v: Tuning['visuals']): void {
    const mine = e.fighterId === this.localId;
    const color = mine ? PINK : '#ff2a1a';
    this.parryAge = 0;
    this.parry = { x: e.x, y: e.y, angle: e.angle, power: e.power, mine };
    this.hitstop = Math.max(this.hitstop, v.parryStop);
    this.shake(9 + e.power * 3, Math.cos(e.angle), Math.sin(e.angle));
    this.flash.set(e.fighterId, 0.16);
    for (const [r, t, c] of [[90, 0.2, '#ffffff'], [170, 0.32, color], [260, 0.45, '#0b0b0e']] as const) this.waves.push({ x: e.x, y: e.y, color: c, radius: r, duration: t, age: 0, thick: 2 });
    this.spray(e.x, e.y, 34, ['#ffffff', color, '#ffd800'], 1300, 0.5, e.angle, 1.1); // forwards
    this.spray(e.x, e.y, 14, ['#ffffff', color], 520, 0.35); // all round
    this.puffs(e.x, e.y + 20, 8, DUST, 200, 0.5);
  }

  /** Someone's HP hit zero: the biggest moment in the game. */
  private knockout(f: Fighter, a: number): void {
    this.koAge = 0;
    this.koAt = { x: f.x, y: f.y };
    this.shake(18, Math.cos(a), Math.sin(a));
    for (const [r, t] of [[130, 0.35], [260, 0.55], [420, 0.8]]) this.waves.push({ x: f.x, y: f.y, color: t < 0.5 ? '#0b0b0e' : '#ff2a1a', radius: r, duration: t, age: 0, thick: 2 });
    this.spray(f.x, f.y, 46, SPARK, 620, 0.9);
    this.puffs(f.x, f.y, 18, DUST, 200, 0.9);
    this.blot(f.x, f.y, 16, 'rgba(30,14,28,0.5)');
    // The winner's own knock-out effect, from the shop.
    const ko = itemOf(this.looks[1 - f.side]?.ko);
    if (ko?.colors) {
      this.spray(f.x, f.y, 70, ko.colors, 760, 1.1);
      this.debris(f.x, f.y, 60, ko.colors, 520);
      if (ko.id === 'ko.ink') for (let i = 0; i < 9; i++) this.blot(f.x + rand(-150, 150), f.y + rand(-120, 120), rand(8, 22), 'rgba(11,11,14,0.85)');
    }
    // Their hat (or hood, or helmet) flies off.
    const front = findSprite(getClass(f.classId)?.sprite ?? '');
    if (front) {
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 5;
      c.getContext('2d')!.drawImage(front.image, 0, 0, 16, 5, 0, 0, 16, 5);
      this.add({ x: f.x, y: f.y, z: 40, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, vz: 420, gravity: 760, drag: 0.6, life: 2.4, image: { sprite: c, w: 16, h: 5, spin: 9 } });
    }
  }

  /** Effects that go with a sound the simulation made (a gun firing, a wall breaking...). */
  private soundFx(name: string, x: number, y: number, world: World): void {
    if (SHAKES[name]) this.shake(SHAKES[name]);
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
          this.add({ x, y, z: 26, vx: Math.cos(s) * rand(50, 90), vy: Math.sin(s) * rand(50, 90), vz: 150, gravity: 640, drag: 1, life: 1.1, colors: ['#ffd34d', '#d8962c'] });
        }
        break;
      }
      case 'shotgun_fire': fired(GLASS, 12, 0.7, 5); break;
      case 'nail_fire': fired(['#ffffff', '#ffd34d'], 2, 0.3, 0.8, 48); break;
      case 'coal_fire': fired(EMBER, 5, 0.6, 1.5, 58); break;
      case 'coal_ignite': this.spray(x, y, 10, EMBER, 240, 0.4); break;
      case 'staff_fire': fired(TEALS, 5, 0.7, 1.2, 60); break;
      case 'crystal_place': this.debris(x, y, 8, TEALS, 200); this.waves.push({ x, y, color: TEALS[1], radius: 50, duration: 0.25, age: 0, thick: 1 }); break;
      case 'ley_fire': case 'ley_hit': this.spray(x, y, 12, TEALS, 420, 0.3); break;
      case 'banish_fire': fired(TEALS, 10, 0.9, 4, 60); break;
      case 'banish_hit': this.spray(x, y, 26, TEALS, 560, 0.4); break;
      case 'blink': case 'blink_land': this.spray(x, y, 16, TEALS, 380, 0.3); break;
      case 'hammer_ready': this.spray(x, y - 30, 8, ['#ffffff', PINK], 260, 0.25); break;
      case 'tie_throw': if (who) this.recoil.set(who.id, 1); break;
      case 'tie_hit': this.spray(x, y, 14, ['#ffffff', '#a8b4cc', '#3d6bff'], 380, 0.35); break;
      case 'hammer_hit': this.puffs(x, y, 8, DUST, 150, 0.45); break;
      case 'wall_break': this.debris(x, y, 26, BRICK, 420); this.puffs(x, y, 10, DUST, 120, 0.7); break;
      case 'structure_destroyed': this.debris(x, y, 16, WOOD, 320); this.puffs(x, y, 6, DUST, 90, 0.5); break;
      case 'furniture_hit': this.debris(x, y, 22, WOOD, 460); break;
      case 'furniture_build': case 'wall_place': this.puffs(x, y, 9, DUST, 130, 0.5); this.debris(x, y, 6, WOOD, 180); break;
      case 'mirror_break': this.debris(x, y, 18, GLASS, 360); break;
      case 'shatter': this.hurt = Math.max(this.hurt, 0.01); break;
      case 'bramble_hit': this.debris(x, y, 20, TWIG, 340); break;
      case 'horse_call': case 'horse_leave': this.puffs(x, y, 16, DUST, 190, 0.7); break;
      case 'roll': case 'dash': this.puffs(x, y + 24, 7, DUST, 90, 0.45); break;
      case 'bat_crack': this.spray(x, y, 12, ['#ffffff', '#e0203c', '#0b0b0e'], 520, 0.25); this.waves.push({ x, y, color: '#ffffff', radius: 44, duration: 0.16, age: 0, thick: 2 }); break;
      case 'ball_pop': this.puffs(x, y + 8, 6, DUST, 110, 0.4); break;
      case 'bat_catch': case 'pitch': if (who) this.recoil.set(who.id, 1); break;
      case 'glove_catch': case 'glove_throw': if (who) { this.recoil.set(who.id, 1); this.puffs(muzzle(46).x, muzzle(46).y, 7, DUST, 160, 0.4); } break;
      case 'track_lay': this.puffs(x, y, 10, DUST, 160, 0.5); break;
      case 'train_hit': this.debris(x, y, 24, EMBER, 620); this.puffs(x, y, 14, STEAM, 260, 0.8); break;
      case 'match_win': if (world.fighters.find((f) => f.id === this.localId)?.side === world.match?.matchWinner) this.confetti(); break;
      case 'fight_start': this.clearFloor(); this.koAge = 99; this.shake(6); break;
    }
  }

  // ------------------------------------------------------------ emitters ----

  shake(amount: number, dx = 0, dy = 0): void {
    const v = this.vis;
    if (!v) return;
    amount *= COMFORT.shake;
    this.shakeAmp = Math.min(v.shakeMax, Math.max(this.shakeAmp, amount * v.shakeScale));
    this.kickX += dx * amount * v.shakeScale;
    this.kickY += dy * amount * v.shakeScale;
  }

  private add(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'vx' | 'vy' | 'life'>): void {
    this.particles.push({ z: 0, vz: 0, gravity: 0, drag: 2, age: 0, size: 1, grow: 0, colors: SPARK, ...p });
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
  }

  private many(n: number): number {
    return Math.round(n * (this.vis?.particles ?? 1));
  }

  /** Quick sparks, all round or in a cone around `angle`. */
  spray(x: number, y: number, n: number, colors: readonly string[], speed: number, life: number, angle?: number, spread = TAU): void {
    for (let i = 0; i < this.many(n); i++) {
      const a = angle === undefined ? Math.random() * TAU : angle + rand(-spread, spread) * 0.5;
      const s = speed * rand(0.25, 1);
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 5, life: life * rand(0.5, 1.2), size: Math.random() < 0.3 ? 2 : 1, colors });
    }
  }

  /** Slow puffs of dust or smoke. */
  puffs(x: number, y: number, n: number, colors: readonly string[], speed: number, life: number): void {
    for (let i = 0; i < this.many(n); i++) {
      const a = Math.random() * TAU;
      const s = speed * rand(0.2, 1);
      this.add({ x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 6, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: rand(4, 26), drag: 4, life: life * rand(0.6, 1.2), size: rand(1.5, 3.5), grow: 2, colors });
    }
  }

  /** Chunks that jump up, fall down and leave a speck on the floor. */
  private debris(x: number, y: number, n: number, colors: readonly string[], speed: number): void {
    for (let i = 0; i < this.many(n); i++) {
      const a = Math.random() * TAU;
      const s = speed * rand(0.2, 1);
      const c = pick(colors);
      this.add({ x: x + rand(-16, 16), y: y + rand(-16, 16), z: 6, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(90, 280), gravity: 720, drag: 2.4, life: rand(0.5, 0.95), size: pick([1, 2, 2]), colors: [c] });
      if (i % 3 === 0) this.speck(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.3, c);
    }
  }

  /** You won the match! */
  private confetti(): void {
    for (let i = 0; i < 160; i++) {
      const left = i % 2 === 0;
      this.add({ x: left ? 20 : 1060, y: 1060, vx: rand(80, 900) * (left ? 1 : -1), vy: rand(-1500, -300), z: 0, vz: rand(200, 500), gravity: 260, drag: 1.5, life: rand(2, 4), size: pick([1, 2, 2]), colors: [pick([BLUE, '#ff2a1a', '#0b0b0e', '#3d6bff', '#ff3d9a', '#ffffff'])] });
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
      if (p.kind === 'conductor_ember' && often(60)) this.add({ x: p.x + rand(-8, 8), y: p.y + rand(-8, 8), vx: rand(-20, 20), vy: rand(-20, 20), life: rand(0.2, 0.45), size: pick([1, 2]), colors: EMBER });
      if (p.kind === 'conductor_coal' && often(18)) this.add({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.35, size: 1, grow: 2, colors: SMOKE });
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
    for (const m of [this.recoil, this.flash]) for (const [id, t] of m) (m === this.recoil ? t - dt * 7 : t - dt) <= 0 ? m.delete(id) : m.set(id, m === this.recoil ? t - dt * 7 : t - dt);
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    this.hitMarker = Math.max(0, this.hitMarker - dt * 6);
    this.koAge += dt;
    this.parryAge += dt;
    for (const i of this.icons) i.age += dt;
    this.icons = this.icons.filter((i) => i.age < 0.9);
    this.combo.age += dt;
    this.combo.pop = Math.max(0, this.combo.pop - dt * 7);
    this.shakeAmp = Math.max(0, this.shakeAmp - (this.shakeAmp * 7 + 6) * dt);
    const back = Math.exp(-16 * dt);
    this.kickX *= back;
    this.kickY *= back;
    return { x: snapHalf(this.kickX + rand(-1, 1) * this.shakeAmp), y: snapHalf(this.kickY + rand(-1, 1) * this.shakeAmp) };
  }

  /** Marks on the floor (under everyone). */
  drawFloor(ctx: Ctx): void {
    ctx.drawImage(this.decals, 0, 0, 1080, 1080);
  }

  drawParticles(ctx: Ctx, dt: number): void {
    for (const p of this.particles) {
      p.age += dt;
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= p.gravity * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz = p.gravity ? -p.vz * 0.35 : 0;
        p.vx *= 0.5;
        p.vy *= 0.5;
      }
      const k = Math.min(1, p.age / p.life);
      if (p.image) {
        ctx.save();
        ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
        ctx.translate(p.x, p.y - p.z);
        ctx.rotate(p.z > 1 ? p.age * p.image.spin : 0);
        ctx.drawImage(p.image.sprite, (-p.image.w * P) / 2, (-p.image.h * P) / 2, p.image.w * P, p.image.h * P);
        ctx.restore();
        continue;
      }
      // Pixels don't fade out: they shrink away, stepping through their colours.
      const s = Math.max(1, Math.round((p.size + p.grow * p.age) * (k > 0.6 ? (1 - k) / 0.4 : 1))) * P;
      ctx.fillStyle = p.colors[Math.min(p.colors.length - 1, Math.floor(k * p.colors.length))];
      ctx.fillRect(snap(p.x - s / 2), snap(p.y - p.z - s / 2), s, s);
    }
    this.particles = this.particles.filter((p) => p.age < p.life);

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

  /** The burst of lines behind a parry (drawn under the fighters). */
  drawParryBurst(ctx: Ctx): void {
    const k = this.parryAge / 0.28;
    if (k >= 1) return;
    const { x, y, mine } = this.parry;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + (i % 3) * 0.09;
      const from = 46 + k * 190 + (i % 2) * 24;
      const to = from + (90 + (i % 3) * 60) * (1 - k);
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? (mine ? PINK : '#ff2a1a') : '#0b0b0e';
      for (let r = from; r < to; r += P) ctx.fillRect(snap(x + Math.cos(a) * r), snap(y + Math.sin(a) * r), P * (r < from + 30 ? 2 : 1), P * (r < from + 30 ? 2 : 1));
    }
  }

  /** "PARRY!" over the spot, with a count when it's a rally. */
  drawParryText(ctx: Ctx): void {
    const t = this.parryAge;
    if (t > 0.75 || (t > 0.6 && Math.floor(t * 30) % 2)) return;
    const { x, y, mine, power } = this.parry;
    const size = t < 0.05 ? 56 : t < 0.1 ? 48 : 40;
    const cx = Math.max(150, Math.min(930, x));
    const top = Math.max(20, y - 130 - Math.min(1, t * 5) * 14);
    title(ctx, power > 1.9 ? 'RALLY!!' : power > 1.3 ? 'PARRY!!' : 'PARRY!', cx, top, size, t < 0.05 ? '#ffffff' : mine ? PINK : '#ff2a1a', 'center', '#0b0b0e');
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
