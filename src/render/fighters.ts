/**
 * Drawing the fighters: the frame they're in (animation.ts says which), what they hold, their horse, their pet, and the
 * swings and blades that belong to a class. Under everyone is a ring that also shows whether they have their kick.
 */
import { BLUE, PINK } from '../config/palette.ts';
import type { Tuning } from '../config/tuning.ts';
import { itemOf } from '../config/cosmetics.ts';
import type { SpriteId } from '../config/assets.ts';
import type { Fighter, World } from '../sim/types.ts';
import { winding } from '../sim/heavy.ts';
import { animalOf, PANDA } from '../sim/classes/shifter/names.ts';
import { traceRay } from '../sim/classes/refractor/ray.ts';
import { columnOf, facingOf, frameOf, GRIPS, handOf, upright, type Frame } from './animation.ts';
import { drawGlove, drawHeldBall } from './baseball.ts';
import { stuckAces } from './cards.ts';
import { drawConjure, drawGlint, drawWarmup } from './charging.ts';
import { dressed, sheetOf, trailColor } from './cosmetics.ts';
import { drawThrust } from './fencing.ts';
import { ENEMY, INK, P, Painter, type Pos, type Scene } from './painter.ts';
import { keep, pixelBar, pixelDisc, pixelRing, slash, snap, text } from './pixels.ts';
import { petFlies } from './shapes.ts';
import { drawBitten, drawDigging, drawShifter, leapHeight } from './shifter.ts';
import { drawBlade, stuckStars } from './shinobi.ts';
import { BACK, findSprite, FRONT, getSprite, inked, SIDE, washed, type Sheet } from './sprites.ts';
import { drawStun, isStunned } from './stun.ts';
import { auraFx, paintGlow } from './fx/auras.ts';
import { entranceFx } from './fx/entrances.ts';
import { drawPet } from './fx/pets.ts';
import { trailFx } from './fx/trails.ts';
import { winFx, type Pose } from './fx/wins.ts';

const GLINT = 0.24; // seconds the glint lasts

/** What we remember about each fighter from one frame to the next. */
interface Memory {
  steps: number; // frames walked
  readyAt: number; // when what they're winding up was ready (clock; -9 = it isn't)
  hadKick: boolean;
  kickAt: number; // when their kick came back
}

export class FighterPainter extends Painter {
  private memory = new Map<number, Memory>();
  private thrown = new Map<number, number>(); // Sheriffs falling off their horse: since when (clock)
  // Cosmetics
  private dashes = new Map<number, { x: number; y: number; n: number }>(); // where each dash trail got to
  private pets = new Map<number, { x: number; y: number; right: boolean }>();
  private hidden = new Map<number, number>(); // fighters still making their entrance: until when (clock)
  private wonAt = 0;

  /** `snapFine`: to the nearest whole canvas pixel (view.ts). */
  constructor(scene: Scene, private snapFine: (v: number) => number) {
    super(scene);
  }

  reset(): void {
    for (const m of [this.memory, this.thrown, this.dashes, this.pets, this.hidden]) m.clear();
  }

  /** A round begins: entrances. */
  enter(world: World): void {
    for (const f of world.fighters) {
      this.pets.delete(f.id);
      this.hidden.set(f.id, this.clock + entranceFx(this.juice.fx, f.x, f.y, itemOf(this.scene.looks[f.id]?.entrance)));
    }
  }
  /** Everyone is there now. (However slow the computer: nobody is invisible in a fight.) */
  begin(): void {
    this.hidden.clear();
  }
  /** Someone won: they start their pose in a moment. */
  won(): void {
    this.wonAt = this.clock + 0.35;
  }

  /** One fighter, with everything that belongs to them. `angle` = where they aim, `at` = where everyone is on the screen. */
  draw(world: World, f: Fighter, at: Pos, angle: number, tuning: Tuning): void {
    if (this.clock < (this.hidden.get(f.id) ?? 0)) return; // still making an entrance
    if (f.vars.vanishT > 0) return; // gone up in smoke
    const { ctx, juice } = this;
    const { looks } = this.scene;
    const enemy = this.isEnemy(f.id);
    const color = enemy ? ENEMY : INK;
    if (f.vars.digT > 0) return drawDigging(ctx, f, at, tuning, this.clock, color); // (the Cobra, under the floor)
    const v = f.vars;
    let { x, y } = at;
    const feet = y + 36;
    const person = f.kind === 'player';
    const sprite = person ? sheetOf(f) : 'dummy';
    const sheet = person ? dressed(f.classId, looks[f.id], this.clock, sprite) : undefined;

    // Falling into a pit: spinning down into the dark, then gone until they climb out.
    if (v.fallT > 0) {
      const k = 1 - v.fallT / Math.max(0.01, tuning.stage.fallTime);
      if (k < 0.5 && sheet) this.drawBody(sheet, ['hurt', 0], x, y + k * 50, angle, k * 9, 1 - k * 2, k > 0.25 ? INK : '');
      return;
    }

    const down = f.hp <= 0 && person;
    const mem = this.remember(f, tuning, angle);
    ctx.save();
    ctx.translate(x, y); // (drawn around the fighter, so it all moves as one piece with the body)
    pixelDisc(ctx, 0, down ? 24 : 36, down ? 38 : v.mountT > 0 ? 46 : 26, down ? 14 : 10, 'rgba(11,11,14,0.3)');
    if (!down && person) this.drawRing(f, enemy ? ENEMY : BLUE);
    // 2v2: who is who.
    if (!down && world.fighters.length > 2 && f.id !== this.scene.localId) text(ctx, f.name, 0, v.mountT > 0 ? -98 : -66, 16, enemy ? ENEMY : BLUE, 'center', INK);
    ctx.restore();

    // Off the ground: the Frog's hop, the Gorilla's leap, or in the saddle.
    if (f.classId === 'frog' && v.airT > 0) y -= Math.sin(Math.PI * (1 - v.airT / Math.max(0.001, tuning.frog.hop.duration))) * tuning.frog.hop.height;
    y -= leapHeight(f, tuning);
    if (v.mountT > 0) {
      this.drawHorse(f, x, y);
      y -= 34;
    }
    if (v.rayOn) this.drawBeam(world, tuning, f, angle, enemy);
    drawThrust(ctx, f, { x, y }, enemy ? ENEMY : '#2fbf5b');
    if (v.lungeGo > 0 || v.lungeBack > 0) angle = Math.atan2(v.lungeDY, v.lungeDX); // facing the way he went
    if (v.pinnedT > 0) pixelRing(ctx, x, y + 20, f.radius + 6, '#ffffff', 2, 2); // held by the Dealer's card
    this.drawAces(f, x, y, enemy, tuning, false);
    if ((v.markUntil ?? 0) > world.time) pixelRing(ctx, x, y, f.radius + 8, '#7ad05a', 1, 2); // marked by Frog slime

    // The Sheriff's roll: tumble once over the whole roll. Or out of the saddle, over, and down.
    let spin = 0;
    if (v.rollT > 0) spin = (1 - v.rollT / Math.max(0.001, tuning.sheriff.roll.duration)) * Math.PI * 2 * (v.rollDX < 0 ? -1 : 1);
    const fell = (this.clock - (this.thrown.get(f.id) ?? -9)) / 0.35;
    if (fell < 1) {
      spin = (1 - fell) * Math.PI * -2 * (v.mountDX < 0 ? -1 : 1);
      y -= 34 * (1 - fell) + Math.sin(fell * Math.PI) * 26;
    }
    if (down) spin = Math.PI / 2; // lying on the floor
    const alpha = f.invulnT > 0 ? (Math.floor(this.clock * 24) % 2 ? 0.45 : 0.8) : 1; // untouchable: flickering

    const flash = (juice.flash.get(f.id) ?? 0) > 0;
    const wind = down ? 0 : winding(tuning, f);
    const jx = f.hitstunT > 0 ? (Math.random() < 0.5 ? -P : P) : wind >= 1 && Math.floor(this.clock * 24) % 2 ? P : isStunned(f) ? this.sway(f) : 0; // rattled, bursting to go, or stunned

    // Cosmetics behind the fighter
    const aura = person && !down ? itemOf(looks[f.id]?.aura) : undefined;
    if (!down && person) paintGlow(ctx, looks[f.id]?.paint, x, y, this.clock);
    auraFx(aura)?.(ctx, juice.fx, x, y, this.clock, this.scene.dt, false, aura!);
    const party = world.match?.matchWinner === f.side && !down && this.clock > this.wonAt ? itemOf(looks[f.id]?.win) : undefined;
    const pose: Pose | void = winFx(party)?.(ctx, juice.fx, x, y, this.clock - this.wonAt, this.scene.dt, false, party!);
    if (pose) angle = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][pose.face];

    const frame = frameOf(tuning, f, { clock: this.clock, steps: mem.steps, recoil: juice.recoil.get(f.id) ?? 0, tumbling: fell < 1 });
    const held = () => this.drawHeld(f, frame, x + jx, y, angle, alpha, wind, mem);
    if (v.rollingT > 0) {
      // The Panda, rolled up: a ball with a trail behind it.
      const ball = getSprite('shifter_ball');
      const turn = this.clock * 13 * (v.rollX < 0 ? -1 : 1);
      for (let i = 3; i >= 1; i--) this.drawSprite(ball, x - v.rollX * i * 20, y + 8 - v.rollY * i * 20, turn - i * 0.5, 0.35 / i, enemy, true, undefined, INK);
      this.drawSprite(ball, x + jx, y + 8 - Math.abs(Math.sin(this.clock * 13)) * 6, turn, alpha, enemy, flash, undefined, INK);
    } else if (sheet) {
      // Going fast: solid-colour after-images behind.
      const rush = this.rush(f, tuning);
      if (rush) {
        const wash = (i: number) => trailColor(looks[f.id], i, this.clock) ?? color;
        for (let i = 3; i >= 1; i--) this.drawBody(sheet, frame, x - rush.x * i * 24, y - rush.y * i * 24, angle, spin, 0.4 / i, wash(i));
        this.drawDashTrail(f, x, y, rush.x, rush.y);
      } else this.dashes.delete(f.id);
      if (!pose?.hidden) {
        const { facing } = facingOf(angle);
        const winds = frame[0] === 'raise';
        const behind = down || (facing === FRONT ? winds : facing === BACK && !winds); // is what they hold on the far side of them?
        if (behind) held();
        this.drawBody(sheet, frame, x + jx, y - (pose ? pose.up : 0) + (down ? 14 : 0), angle, spin, alpha, flash ? '#ffffff' : '', color);
        if (!behind) held();
      }
    } else {
      const s = findSprite(sprite) ?? getSprite('fighter_default');
      this.drawSprite(s, x + jx, y, person ? angle + spin : 0, alpha, enemy, flash);
      held();
    }

    auraFx(aura)?.(ctx, juice.fx, x, y, this.clock, this.scene.dt, true, aura!);
    winFx(party)?.(ctx, juice.fx, x, y, this.clock - this.wonAt, this.scene.dt, true, party!);
    this.drawMoves(f, x, y, angle, frame, tuning, color, down);
    if (!down) this.drawGlints(f, x, y, angle, frame, mem, tuning, wind, color);

    // A small health bar under the feet, so you never have to look away from the fight.
    ctx.save();
    ctx.translate(x, feet);
    if (person && !down) pixelBar(ctx, 0, 12, 56, f.hp / f.maxHp, enemy ? ENEMY : f.hp < f.maxHp * 0.3 ? '#ff8a00' : BLUE);
    if (v.mountT > 0) pixelBar(ctx, 0, 24, 56, (v.absorbHp ?? 0) / tuning.sheriff.horse.hp, '#ffffff');
    ctx.restore();
  }

  /** Under your own feet: a little dash bar. Over your head: abilities that just came back. */
  drawReadiness(f: Fighter, at: Pos): void {
    const { ctx } = this;
    const dash = f.cooldowns.mobility;
    if (dash > 0 && f.hp > 0) pixelBar(ctx, at.x, at.y + (f.vars.mountT > 0 ? 70 : 58), 36, 1 - dash / Math.max(0.01, f.cooldownTotals.mobility), '#ffffff');
    this.juice.icons.forEach((icon, i) => {
      const s = findSprite(icon.id);
      if (!s || (icon.age > 0.7 && Math.floor(icon.age * 30) % 2)) return;
      const size = 48;
      const x = snap(at.x + (i - (this.juice.icons.length - 1) / 2) * 52) - size / 2;
      const y = snap(at.y - 92 - Math.min(1, icon.age * 8) * 12);
      ctx.fillStyle = icon.age < 0.08 ? '#ffffff' : PINK;
      ctx.fillRect(x - 6, y - 6, size + 12, size + 12);
      ctx.fillStyle = INK;
      ctx.fillRect(x - 3, y - 3, size + 6, size + 6);
      ctx.drawImage(s.image, x, y, size, size);
    });
  }

  /** Steps walked (backwards when they walk away from where they aim), and when a move or the kick was ready. */
  private remember(f: Fighter, tuning: Tuning, angle: number): Memory {
    let m = this.memory.get(f.id);
    if (!m) this.memory.set(f.id, (m = { steps: 0, readyAt: -9, hadKick: true, kickAt: -9 }));
    const speed = Math.hypot(f.vx, f.vy);
    const ahead = f.vx * Math.cos(angle) + f.vy * Math.sin(angle) >= -speed * 0.4;
    m.steps += ((speed * this.scene.dt) / 34) * (ahead ? 1 : -1);
    if (winding(tuning, f) < 1) m.readyAt = -9;
    else if (m.readyAt < 0) m.readyAt = this.clock;
    const kick = f.kickCd <= 0;
    if (kick && !m.hadKick) m.kickAt = this.clock;
    m.hadKick = kick;
    return m;
  }

  /**
   * On the floor: whose fighter it is, and whether they can kick. All the way round = they can. Once they've kicked it's gone,
   * and comes back round like a clock.
   */
  private drawRing(f: Fighter, color: string): void {
    const n = 24;
    const have = f.kickCd <= 0 ? n : Math.floor(n * (1 - Math.min(1, f.kickCd / Math.max(0.01, f.vars.kickTotal || 1))));
    keep(this.ctx, `ring ${color} ${have}`, 0, 32, 36, (g) => {
      for (let i = 0; i < n; i++) {
        // From the front of the ring (the side you can see), clockwise.
        const a = Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2;
        const [x, y] = [snap(Math.cos(a) * 27), snap(Math.sin(a) * 27)];
        g.fillStyle = i < have ? color : 'rgba(11,11,14,0.28)';
        const s = i < have ? P * 2 : P;
        g.fillRect(x - s / 2, y - s / 2, s, s);
      }
    });
  }

  /** The body itself. `wash` = in one flat colour, `outline` = with a line around it. */
  private drawBody(sheet: Sheet, frame: Frame, x: number, y: number, aim: number, spin: number, alpha: number, wash: string, outline = ''): void {
    const { ctx } = this;
    const { facing, left } = facingOf(aim);
    const lying = frame[0] === 'down';
    const s = sheet.frame(lying ? FRONT : facing, columnOf(frame));
    const w = s.size;
    const h = w * s.aspect;
    ctx.save();
    ctx.translate(x, y);
    if (spin) ctx.rotate(spin);
    if (left && facing === SIDE && !lying) ctx.scale(-1, 1);
    ctx.globalAlpha = alpha;
    if (outline) ctx.drawImage(inked(s.image, outline, wash), -w / 2 - P, -h / 2 - P, w + P * 2, h + P * 2);
    else ctx.drawImage(wash ? washed(s.image, wash) : s.image, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  /** What's in their hand right now, if anything. */
  private inHand(f: Fighter): SpriteId | null {
    const v = f.vars;
    if (v.swingT > 0 || v.batSwingT > 0 || v.cutT > 0) return null; // (swinging: see drawSwing)
    if (v.hamT > 0 || v.strikeT > 0) return 'held_hammer';
    if (f.kind !== 'player' || f.hp <= 0) return null;
    if (v.batId || v.gloveT > 0 || v.gloveThrowT > 0) return null; // (the bat is out there, or put away)
    if (v.bladeT > 0 || v.kamaT > 0 || v.hookId > 0) return null; // (the Shinobi has something else in his hand)
    if (f.classId === 'shifter' && animalOf(f) !== PANDA) return null; // (only the Panda has a blowpipe)
    const id = ('held_' + f.classId) as SpriteId;
    return findSprite(id) ? id : null;
  }

  private drawHeld(f: Fighter, frame: Frame, x: number, y: number, aim: number, alpha: number, wind: number, mem: Memory): void {
    const id = this.inHand(f);
    const hand = handOf(frame, aim, id ?? '');
    if (!id || hand.busy) return;
    const { ctx } = this;
    const s = getSprite(id);
    const left = Math.cos(hand.angle) < 0;
    // Recoil: guns jump back and the barrel kicks up, the shovel jabs forward.
    const rc = frame[0] === 'raise' ? 0 : (this.juice.recoil.get(f.id) ?? 0);
    const jab = f.classId === 'conductor';
    const [gx, low] = GRIPS[id] ?? [2, 2];
    const gy = upright(frame) ? (s.size * s.aspect) / P / 2 : low;
    const fresh = this.clock - mem.readyAt < 0.09 || (f.vars.riposteT > 0 && Math.floor(this.clock * 12) % 2 > 0); // just ready (or a lunge that's charged already): it gleams
    const shake = wind >= 1 ? Math.sin(this.clock * 50) * 0.05 : 0;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x + hand.x, y + hand.y);
    ctx.rotate(hand.angle + shake + (jab ? 0 : (left ? 1 : -1) * rc * 0.25));
    if (left) ctx.scale(1, -1); // never upside down
    const h = s.size * s.aspect;
    const ink = id === 'held_hammer' || id === 'held_slugger' ? P : 0; // (the big ones get an outline: they're what you need to see)
    const wash = fresh ? '#ffffff' : '';
    ctx.drawImage(ink ? inked(s.image, this.isEnemy(f.id) ? ENEMY : INK, wash) : wash ? washed(s.image, wash) : s.image, -gx * P + (jab ? rc * 18 : -rc * 12) - ink, -gy * P - ink, s.size + ink * 2, h + ink * 2);
    ctx.restore();
  }

  /** Which way they're rushing, if they are (dash, roll, lunge...). */
  private rush(f: Fighter, tuning: Tuning): Pos | null {
    const v = f.vars;
    const coil = tuning.shifter.cobra.coil;
    if (v.rollT > 0) return { x: v.rollDX || 0, y: v.rollDY || 0 };
    if (v.dashT > 0) return { x: v.dashDX || 0, y: v.dashDY || 0 };
    if (v.stepT > 0) return { x: v.stepDX || 0, y: v.stepDY || 0 };
    if (v.lungeGo > 0) return { x: v.lungeDX || 0, y: v.lungeDY || 0 };
    if (v.coilT > 0 && v.coilT <= coil.distance / coil.speed) return { x: v.coilX || 0, y: v.coilY || 0 };
    const speed = Math.hypot(f.vx, f.vy);
    return v.rushT > 0 && speed > 20 ? { x: f.vx / speed, y: f.vy / speed } : null;
  }

  /** Stunned: rattled by a small one, swaying on their feet after a big one. */
  private sway(f: Fighter): number {
    return f.vars.stunBig ? snap(Math.sin(this.clock * 7) * P * 1.6) : Math.floor(this.clock * 20) % 2 ? P : -P;
  }

  /** What belongs to a move, over the body: slashes, blades, fists, balls and cards. */
  private drawMoves(f: Fighter, x: number, y: number, angle: number, frame: Frame, tuning: Tuning, color: string, down: boolean): void {
    const { ctx, juice } = this;
    const v = f.vars;
    const enemy = color === ENEMY;
    const at = { x, y };
    if (f.classId === 'frog') this.drawFrogExtras(f, x, y, angle, tuning);
    if (v.swingT > 0) this.drawSwing('held_hammer', f, x, y, tuning.builder.hammer, v.swingT, v.swingAngle, enemy);
    if (v.batSwingT > 0) this.drawSwing('held_slugger', f, x, y, tuning.slugger.bat, v.batSwingT, v.batAngle, enemy);
    if (v.cutT > 0) this.drawSwing('held_fencer', f, x, y, tuning.fencer.cut, v.cutT, v.cutAngle, enemy);
    drawBlade(ctx, f, at, angle, this.clock);
    if (f.classId === 'shifter' && !down) drawShifter(ctx, f, at, angle, tuning, color);
    drawBitten(ctx, f, at, this.clock);
    this.drawAces(f, x, y, enemy, tuning, true);
    if (v.daggerT > 0 && (v.daggerT > 0.8 || Math.floor(this.clock * 14) % 2)) this.drawSprite(getSprite('fencer_dagger'), x + 14, y - 8, 2.4, 1, false, false, undefined, enemy ? INK : ENEMY); // stuck in them
    if (v.gloveT > 0 || v.gloveThrowT > 0) drawGlove(ctx, f, x, y, angle, tuning, this.clock, color, juice.recoil.get(f.id) ?? 0);
    if (v.hand > 0) drawHeldBall(ctx, f, x, y, angle, color);
    if (Math.hypot(v.slideX || 0, v.slideY || 0) > 110 && Math.floor(this.clock * 30) !== Math.floor((this.clock - this.scene.dt) * 30)) juice.puffs(x, y + 24, 1, ['#b9b7ae', '#8f8d88'], 30, 0.35); // skidding
    if (v.conjT > 0) drawConjure(ctx, f, at, angle, tuning, this.clock);
    for (const s of stuckStars(f)) this.drawSprite(getSprite('shinobi_shuriken'), x + s.x, y + s.y, s.turn, 1, false, false);
    if (v.burning && !down) juice.flames(x, y, this.scene.dt);
    if (v.tiedT > 0) this.drawChains(x, y);
    if (frame[0] === 'kick' && frame[1] === 1) this.drawGust(x, y, f.radius + tuning.kick.range, f.aimAngle, (tuning.kick.arcDegrees * Math.PI) / 360, (v.kickAgo - tuning.kick.windup) / 0.18, color);
    if (isStunned(f)) drawStun(ctx, f, x, y, this.clock);
  }

  /** The only marks there are: a glint on what's ready to come down, and one on the boot when their kick is back. */
  private drawGlints(f: Fighter, x: number, y: number, angle: number, frame: Frame, mem: Memory, tuning: Tuning, wind: number, color: string): void {
    const { ctx } = this;
    if (f.vars.rayWarm > 0 && !f.vars.rayOn) drawWarmup(ctx, { x, y }, angle, wind, this.clock, color === ENEMY ? ENEMY : '#a34dff');
    const ready = (this.clock - mem.readyAt) / GLINT;
    if (ready < 1 && !(f.vars.rayWarm > 0)) {
      const id = this.inHand(f);
      const hand = handOf(frame, angle, id ?? '');
      const long = id && !hand.busy ? getSprite(id).size - 12 : 0; // at its tip
      drawGlint(ctx, x + hand.x + Math.cos(hand.angle) * long, y + hand.y + Math.sin(hand.angle) * long, ready);
    }
    const back = (this.clock - mem.kickAt) / GLINT;
    if (back < 1 && tuning.rules.kick) drawGlint(ctx, x + 9, y + 36, back, 0.6);
  }

  /** Trots (or floats) after its owner. */
  drawPet(f: Fighter, at: Pos, dt: number): void {
    if (f.vars.vanishT > 0 || f.vars.digT > 0) return; // (it hides in the smoke too)
    const name = f.kind === 'player' ? itemOf(this.scene.looks[f.id]?.pet)?.shape : undefined;
    if (!name || this.clock < (this.hidden.get(f.id) ?? 0)) return;
    const side = f.side ? 1 : -1;
    const flies = petFlies(name);
    const home = { x: at.x + side * 52, y: at.y + (flies ? -18 : 24) };
    const p = this.pets.get(f.id) ?? { ...home, right: side < 0 };
    this.pets.set(f.id, p);
    const [dx, dy] = [home.x - p.x, home.y - p.y];
    const far = Math.hypot(dx, dy);
    if (far > 6) {
      const k = 1 - Math.exp(-dt * 4.5);
      p.x += dx * k;
      p.y += dy * k;
      if (Math.abs(dx) > 10) p.right = dx > 0;
    } else p.right = at.x > p.x;
    drawPet(this.ctx, name, this.snapFine(p.x), this.snapFine(p.y), this.clock + f.side, p.right, far > 12);
  }

  /** The dash trail: an effect every few units of the way. */
  private drawDashTrail(f: Fighter, x: number, y: number, dx: number, dy: number): void {
    const item = itemOf(this.scene.looks[f.id]?.trail);
    const go = trailFx(item);
    if (!go) return;
    let d = this.dashes.get(f.id);
    if (!d) this.dashes.set(f.id, (d = { x, y, n: 0 }));
    const [vx, vy] = [x - d.x, y - d.y];
    const far = Math.hypot(vx, vy);
    if (far > 220) return void Object.assign(d, { x, y }); // (jumped there)
    for (let s = 9; s <= far; s += 9) {
      d.x += (vx / far) * 9;
      d.y += (vy / far) * 9;
      go(this.juice.fx, d.x, d.y, dx, dy, d.n++, item!);
    }
  }

  /** Thrown off: he tumbles to the floor, and the horse gallops on without him. */
  throwOff(x: number, y: number, world: World): void {
    const f = world.fighters.find((o) => o.classId === 'sheriff' && Math.hypot(o.x - x, o.y - y) < 40);
    if (!f) return;
    this.thrown.set(f.id, this.clock);
    const { mountDX: dx, mountDY: dy } = f.vars;
    this.juice.fx.act(0.9, (_g, age, k) => {
      if (k > 0.6 && Math.floor(age * 24) % 2) return; // (flickers away)
      const at = { x: snap(x + dx * age * 620), y: snap(y + dy * age * 620) };
      this.drawHorse(f, at.x, at.y, dx, dy);
      if (Math.random() < 0.4) this.juice.fx.puffs(at.x, at.y + 34, 1, ['#d6d7d4', '#a9aba9'], 40, 0.4);
    }, true);
  }

  /** The Sheriff's horse: two gallop frames, leaning the way it runs. */
  private drawHorse(f: Fighter, x: number, y: number, dx = f.vars.mountDX, dy = f.vars.mountDY): void {
    const { ctx } = this;
    const s = getSprite('horse');
    const sheet = s.image as HTMLImageElement;
    if (!sheet.naturalWidth) return;
    const fw = sheet.naturalWidth / 2;
    const fh = sheet.naturalHeight;
    const frame = Math.floor(this.clock * 11) % 2;
    ctx.save();
    ctx.translate(x, y + 6 - frame * P);
    if (dx < 0) ctx.scale(-1, 1);
    ctx.rotate(Math.atan2(dy, Math.abs(dx) + 0.6) * 0.45);
    const o = inked(sheet, this.isEnemy(f.id) ? ENEMY : INK); // (both frames in one picture, with one pixel around them)
    ctx.drawImage(o, frame * fw + (frame ? 1 : 0), 0, fw + 1, fh + 2, (-fw / 2) * P - (frame ? 0 : P), (-fh / 2) * P - P, (fw + 1) * P, (fh + 2) * P);
    ctx.restore();
  }

  /** Refractor Mind Ray. */
  private drawBeam(world: World, tuning: Tuning, f: Fighter, angle: number, enemy: boolean): void {
    const { ctx } = this;
    const beam = traceRay(world, tuning, f, angle);
    const w = tuning.refractor.ray.width + (Math.floor(this.clock * 30) % 2) * P;
    for (const [color, width] of [
      [INK, w * 1.9],
      [enemy ? ENEMY : '#a34dff', w * 1.2],
      ['#ffffff', w * 0.4],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      beam.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    const end = beam.points[beam.points.length - 1];
    if (this.clock % 0.05 < 0.02) this.juice.spray(end.x, end.y, 2, ['#ffffff', '#a34dff'], 260, 0.25);
  }

  /** The sledge hammer or the bat sweeping round, with a slash behind it. `left` = seconds of the swing left. */
  private drawSwing(sprite: SpriteId, f: Fighter, x: number, y: number, h: { arcDegrees: number; range: number; swingTime: number }, left: number, angle: number, enemy: boolean): void {
    const { ctx } = this;
    const k = 1 - left / Math.max(0.001, h.swingTime); // 0 -> 1 over the swing
    const half = (h.arcDegrees * Math.PI) / 360;
    slash(ctx, x, y, f.radius + h.range, angle, half, k, enemy ? ENEMY : INK);
    const s = getSprite(sprite);
    ctx.save();
    ctx.translate(x, y + 8);
    ctx.rotate(angle - half + 2 * half * Math.min(1, k * 1.6));
    const sh = s.size * s.aspect;
    ctx.drawImage(s.image, 26, -sh / 2, s.size, sh);
    ctx.restore();
  }

  /** Wrapped in the Conductor's chain. */
  private drawChains(x: number, y: number): void {
    const { ctx } = this;
    for (let row = 0; row < 3; row++)
      for (let i = -5; i <= 5; i++) {
        ctx.fillStyle = INK;
        ctx.fillRect(snap(x + i * P * 2) - P / 2, snap(y - 4 + row * 14 + i) - P / 2, P * 2, P * 2);
        ctx.fillStyle = (i + row) % 2 ? '#a8b4cc' : '#ffffff';
        ctx.fillRect(snap(x + i * P * 2), snap(y - 4 + row * 14 + i), P, P);
      }
  }

  /** The air a kick pushes ahead of it: a crescent going out from the foot, as far as the kick reaches. `k` = 0..1 of the way. */
  private drawGust(x: number, y: number, reach: number, angle: number, half: number, k: number, color: string): void {
    const { ctx } = this;
    const stage = Math.min(5, Math.floor(k * 6));
    const out = 1 - (1 - (stage + 1) / 6) ** 2;
    const r = 56 + (reach - 56) * out;
    const thick = (1 - stage / 6) * 21 + P;
    ctx.save();
    ctx.translate(x, y + 6);
    ctx.rotate(angle);
    keep(ctx, `gust ${reach} ${stage} ${color}`, 0, 0, reach + P * 2, (g) => {
      g.fillStyle = color;
      for (let py = -snap(r); py <= r; py += P)
        for (let px = 0; px <= r; px += P) {
          const side = Math.abs(Math.atan2(py, px)) / (half * 0.8);
          const far = r - Math.hypot(px, py);
          if (side < 1 && far >= 0 && far < thick * (1 - side * side)) g.fillRect(px, py, P, P);
        }
    });
    ctx.restore();
  }

  /** The aces stuck in this fighter: the ones behind them first, the ones in front later. */
  private drawAces(f: Fighter, x: number, y: number, enemy: boolean, tuning: Tuning, front: boolean): void {
    if (!(f.vars.aces > 0)) return;
    const white = f.vars.flushT > 0 && Math.floor(this.clock * 20) % 2 > 0;
    for (const c of stuckAces(f, { x, y }, this.clock, tuning.dealer.flush.fuse, front)) this.drawSprite(getSprite('dealer_ace'), c.x, c.y, c.turn, 1, !enemy, white);
  }

  /** Frog: the tongue lash, the open mouth (swallow cone), a stored glob, and a belch building up. */
  private drawFrogExtras(f: Fighter, x: number, y: number, angle: number, tuning: Tuning): void {
    const { ctx } = this;
    const fr = tuning.frog;
    const v = f.vars;
    if (v.tongueT > 0) {
      const k = 1 - v.tongueT / Math.max(0.001, fr.tongue.time); // 0 -> 1
      const reach = (f.radius + fr.tongue.range) * (k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65); // fast out, slower back
      ctx.strokeStyle = '#e07a9a';
      ctx.lineWidth = fr.tongue.width * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(v.tongueAngle) * reach, y + Math.sin(v.tongueAngle) * reach);
      ctx.stroke();
    }
    if (v.mouthT > 0) {
      const half = (fr.swallow.coneDegrees * Math.PI) / 360;
      ctx.fillStyle = 'rgba(122,208,90,0.22)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, f.radius + fr.swallow.range, angle - half, angle + half);
      ctx.fill();
    }
    const bubble = (r: number, out: number, color: string) => pixelDisc(ctx, x + Math.cos(angle) * out, y + Math.sin(angle) * out, r, r, color);
    if (v.stored > 0) bubble(6 + (9 * v.stored) / Math.max(1, fr.swallow.maxStored), f.radius, '#7ad05a');
    if (v.belchOn) {
      const r = fr.belch.minSize + ((fr.belch.maxSize - fr.belch.minSize) * v.belchT) / Math.max(0.001, fr.belch.maxCharge);
      bubble(r, f.radius + r, 'rgba(190,220,90,0.6)');
    }
  }
}
