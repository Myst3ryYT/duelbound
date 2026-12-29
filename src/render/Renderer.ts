/**
 * Draws the game. Reads the World, never changes it.
 *
 * The simulation runs at a fixed 60 ticks per second. To look smooth on fast
 * monitors, moving things are drawn part-way between their last two tick
 * positions, and the local player's facing and placement previews follow the
 * mouse every frame instead of every tick.
 *
 * Anything that belongs to the OTHER side (them, their shots, structures, objects, beams)
 * has a bright red outline, so you can always tell at a glance what can hurt you.
 *
 * Related files: juice.ts (particles, shake, numbers), railway.ts (tracks and trains),
 * hud.ts (the side panels), backdrop.ts (the menu background), pixels.ts (drawing helpers).
 */
import { COMFORT } from '../platform/comfort.ts';
import { BLUE, PINK } from '../config/palette.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, GameEvent, PhysObject, Placeable, Projectile, World, Zone } from '../sim/types.ts';
import { abilityNow, buildPreview, type PlacementPreview } from '../sim/abilities.ts';
import { getClass } from '../sim/classes/registry.ts';
import { traceRay } from '../sim/classes/refractor/ray.ts';
import { ART_PIXEL, type SpriteId } from '../config/assets.ts';
import { itemOf, type Look } from '../config/cosmetics.ts';
import { dressed, sheetOf, trailColor } from './cosmetics.ts';
import { drawBitten, drawDigging, drawHole, drawShifter, drawShifterFloor, drawWave, leapHeight } from './shifter.ts';
import { findSprite, getSprite, outlineOf, washed, type Facings, type Sprite } from './sprites.ts';
import { SCREEN_H, View } from './view.ts';
import { drawBigText, drawHud, type HudInfo } from './hud.ts';
import { drawIntro, type Intro } from './intro.ts';
import { drawRails, drawSparks, drawTrack, drawTrain, trainNose } from './railway.ts';
import { pixelBar, pixelDisc, pixelRing, snap, text } from './pixels.ts';
import { flingable } from '../sim/classes/builder/hammer.ts';
import { Juice } from './juice.ts';
import { Post } from './post.ts';
import { drawCurves, drawGlove, drawHeldBall } from './baseball.ts';
import { drawLane, drawRiposte, drawThrust } from './fencing.ts';
import { stuckAces } from './cards.ts';
import { FLOOR_CARD } from '../sim/classes/dealer/aces.ts';
import { HOLE_CARD } from '../sim/classes/dealer/holeCard.ts';
import { BAMBOO, HOLE, SKIN, WAVE, animalOf, greyHealth, PANDA } from '../sim/classes/shifter/names.ts';
import { drawBlade, drawSickle, drawSmokeSpot, LIME } from './shinobi.ts';
import { drawBoxer, drawLocked, drawRing, drawRingFront, drawSpring } from './boxer.ts';
import { drawArrow, drawGuard, drawPillar, drawStageZone } from './stage.ts';
import { PILLAR } from '../sim/stage.ts';
import { setEars } from '../audio/sfx.ts';
import { RING } from '../sim/classes/boxer/ring.ts';
import { isPhased } from '../sim/placeables.ts';
import { Backdrop } from './backdrop.ts';
import { petFlies } from './shapes.ts';
import { auraFx, drawPet, entranceFx, paintGlow, trailFx, winFx, type Pose } from './vfx.ts';

/** A fading line left behind a fast projectile (looks only). */
interface Trail {
  points: { x: number; y: number; t: number }[];
  life: number; // seconds each point stays visible
  color: string;
  alive: boolean; // the projectile still exists
}

/** Per-fighter visual state that the simulation doesn't care about. */
interface FighterFx {
  trailHp: number; // the white "recent damage" part of the HP bar
  trailHold: number; // seconds before the trail starts shrinking
}

/** What the renderer needs to know about the local player, beyond the World. */
export interface LocalView {
  playerId: number;
  aim: { x: number; y: number } | null; // crosshair position in world units, this frame
  preview: PlacementPreview | null; // ghost of a structure being placed
  parry: { t: number; total: number; now: boolean; key: string } | null; // something to parry arrives in t seconds; now = kick!
}

type Pos = { x: number; y: number };
const P = ART_PIXEL;
const ENEMY = '#ff2a1a';
const INK = '#0b0b0e'; // outline of everything that's ours
const ENEMY_WASH = 'rgba(255,40,40,0.28)';

/** The colour of the short streak behind a shot, by kind. */
const STREAK: Record<string, string> = {
  sheriff_bullet: '#ff8a00',
  refractor_pellet: '#1aa8d0',
  conductor_ember: '#ff5a1f',
  slugger_return: '#ffffff',
  fencer_edge: '#2fbf5b',
  fencer_dagger: '#ffffff',
  dealer_ace: '#ffffff',
  shinobi_shuriken: LIME,
  shifter_dart: '#58b848',
  boxer_spring: '#16c7c0',
  frog_belch: '#a8d05a',
  frog_glob: '#7ad05a',
};

export class Renderer {
  readonly juice = new Juice();
  /** What everyone is wearing, by fighter id (config/cosmetics.ts). */
  looks: Record<number, Look> = {};
  /** Ranked: the two cards shown before the first countdown. */
  intro: Intro | null = null;
  private ctx: CanvasRenderingContext2D;
  private post: Post; // shader effects
  private backdrop = new Backdrop();
  private born = new Map<number, number>(); // when each structure / object was first drawn, for its build animation
  private trails = new Map<number, Trail>();
  private fx = new Map<number, FighterFx>();
  // Cosmetics
  private dashes = new Map<number, { x: number; y: number; n: number }>(); // where each dash trail got to
  private pets = new Map<number, { x: number; y: number; right: boolean }>();
  private hidden = new Map<number, number>(); // fighters still making their entrance: until when (clock)
  private thrown = new Map<number, number>(); // Sheriffs falling off their horse: since when (clock)
  private lastPhase = '';
  private wonAt = 0;
  private dt = 0;
  private clock = 0; // seconds, for animations
  private lastMenuFrame = 0;
  private localId = 0; // the local player's fighter id
  private team = new Set<number>(); // fighter ids on our side, us included (what anyone else owns is "enemy")
  private vis: Tuning['visuals'] | null = null; // copied from tuning every frame (the juice settings)

  constructor(
    canvas: HTMLCanvasElement,
    readonly view: View,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!; // (nothing shows through: less work for the browser)
    this.post = new Post(canvas);
  }

  /** React to simulation events with visual effects. */
  onEvent(e: GameEvent, world: World): void {
    if (!this.vis) return;
    this.juice.looks = this.looks;
    this.juice.onEvent(e, world, this.localId, this.vis);
    if (e.type === 'damage') {
      const fx = this.fx.get(e.targetId);
      if (fx) fx.trailHold = 0;
    } else if (e.type === 'sound' && e.sound === 'horse_throw') this.throwOff(e.x, e.y, world);
    else if (e.type === 'bounce') this.trails.get(e.projectileId)?.points.push({ x: e.x, y: e.y, t: this.clock });
  }

  /** Behind the menus: a moving poster. */
  drawMenuBackground(): void {
    const now = performance.now() / 1000;
    const dt = Math.min(0.1, now - this.lastMenuFrame);
    this.lastMenuFrame = now;
    this.view.fit();
    this.post.hide(); // (it's for the fights)
    this.backdrop.draw(this.ctx, dt);
  }

  /** Forget visual state (e.g. when a new match starts). */
  reset(): void {
    this.juice.reset();
    this.trails.clear();
    this.fx.clear();
    this.born.clear();
    this.dashes.clear();
    this.pets.clear();
    this.hidden.clear();
    this.lastPhase = '';
  }

  /**
   * Draw one frame.
   * @param prev   positions from the previous tick, to smooth motion between ticks
   * @param alpha  how far we are between the previous tick (0) and the current one (1)
   */
  render(
    world: World,
    tuning: Tuning,
    prev: Map<number, Pos>,
    alpha: number,
    dt: number,
    local: LocalView,
    hud: HudInfo,
    crosshair: Pos | null,
  ): void {
    const { ctx, view, juice } = this;
    this.clock += dt;
    this.dt = dt;
    this.localId = local.playerId;
    const mySide = world.fighters.find((f) => f.id === this.localId)?.side;
    this.team = new Set(world.fighters.filter((f) => f.side === mySide).map((f) => f.id));
    this.vis = tuning.visuals;
    view.arenaSize = tuning.world.arenaSize;
    view.fit(true, this.post.ready);
    const size = view.arenaSize;
    this.moveCamera(world, prev, alpha, dt, crosshair);

    // Clear the whole window, then switch to 1920x1080 screen units.
    const { dpr } = view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0b0e';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(view.scale * dpr, 0, 0, view.scale * dpr, view.offsetX * dpr, view.offsetY * dpr);
    ctx.imageSmoothingEnabled = false; // chunky pixels

    const pos = (id: number, x: number, y: number): Pos => {
      const p = prev.get(id);
      return p ? { x: p.x + (x - p.x) * alpha, y: p.y + (y - p.y) * alpha } : { x, y };
    };
    const at = new Map<number, Pos>();
    // Fighters move by whole screen pixels, not whole art pixels: on the art grid, x and y jump at different
    // moments, which makes anyone walking diagonally jitter.
    for (const f of world.fighters) {
      const was = prev.get(f.id);
      const p = was && Math.hypot(f.x - was.x, f.y - was.y) > 150 ? f : pos(f.id, f.x, f.y); // (jumped there: nothing in between)
      at.set(f.id, { x: view.snap(p.x), y: view.snap(p.y) });
    }

    // The cards are on screen as long as there's more left than the countdown.
    const showing = world.match?.phase === 'countdown' ? world.match.phaseT - tuning.match.countdown : 0;
    this.watchPhase(world, showing > 0);
    juice.count(world, dt);

    // ---- World space (arena) ----
    const shift = juice.update(dt, tuning.visuals);
    juice.ambient(world, dt);
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.windowX, 0, view.shown, SCREEN_H); // nothing spills over the HUD panels
    ctx.clip();
    ctx.translate(view.snap(view.arenaX + shift.x), view.snap(view.arenaY + shift.y));
    const floor = getSprite(size > SCREEN_H ? 'arena_floor_team' : 'arena_floor');
    ctx.drawImage(floor.image, 0, 0, size, size);
    juice.drawFloor(ctx, size);

    for (const z of world.zones) {
      if (z.kind === 'conductor_track') drawTrack(ctx, z, tuning, this.isEnemy(z.ownerId), this.clock);
      else if (z.kind === FLOOR_CARD || z.kind === HOLE_CARD) this.drawCard(z, tuning);
      else if (z.kind === WAVE) drawWave(ctx, z, tuning, this.isEnemy(z.ownerId) ? ENEMY : INK);
      else if (z.kind === HOLE) drawHole(ctx, z, this.isEnemy(z.ownerId) ? ENEMY : '#9be84a', this.clock);
      else if (z.kind === RING) drawRing(ctx, z, tuning, this.isEnemy(z.ownerId) ? ENEMY : BLUE);
      else if (!z.ownerId) drawStageZone(ctx, z, tuning, this.clock);
      else this.drawPuddle(z);
      if (z.vars?.sparkX) drawSparks(ctx, z, this.clock);
    }
    for (const p of world.placeables) this.drawPlaceable(p, tuning, isPhased(world, p));
    for (const o of world.objects) {
      const op = pos(o.id, o.x, o.y);
      this.drawObject(o, op.x, op.y, tuning);
    }
    // What the other player is about to build, live.
    for (const f of world.fighters) {
      const pv = this.isEnemy(f.id) && f.kind === 'player' ? buildPreview(world, tuning, f, getClass(f.classId), f.aimX, f.aimY) : null;
      if (pv?.sprite) this.drawPreview(pv, true);
    }
    this.drawRopes(world, at, pos);
    juice.fx.draw(ctx, dt, true);
    for (const f of world.fighters) this.drawPet(f, at.get(f.id)!, dt);
    juice.drawParryBurst(ctx);
    for (const f of world.fighters) if (f.vars.hamT > 0 || f.vars.strikeT > 0) this.drawHammerArea(world, f, at.get(f.id)!, f.id === local.playerId && local.aim ? local.aim : null, tuning);
    for (const f of world.fighters) if (f.vars.lungeT > 0 && !(f.vars.lungeFake > 0)) drawLane(ctx, world, tuning, f, at.get(f.id)!, f.id === local.playerId ? local.aim : null, this.isEnemy(f.id) ? ENEMY : INK, this.clock);
    for (const f of world.fighters) if (f.vars.leapT > 0 || f.vars.clapT > 0) drawShifterFloor(ctx, f, at.get(f.id)!, f.id === local.playerId ? local.aim : null, tuning, this.isEnemy(f.id) ? ENEMY : INK, this.clock);
    // Whoever stands lower on the screen is in front.
    for (const f of [...world.fighters].sort((a, b) => a.y - b.y)) {
      const fp = at.get(f.id)!;
      // The local player faces the crosshair every frame, not just every tick.
      const angle = f.id === local.playerId && local.aim ? Math.atan2(local.aim.y - fp.y, local.aim.x - fp.x) : f.aimAngle;
      this.drawFighter(world, f, fp.x, fp.y, angle, tuning);
    }
    for (const f of world.fighters) if (f.vars.kamaT > 0 || f.vars.hookId > 0) drawSickle(ctx, f, at.get(f.id)!, tuning, this.isEnemy(f.id) ? ENEMY : LIME, at.get(f.vars.hookId));
    for (const z of world.zones) if (z.kind === RING) drawRingFront(ctx, z, tuning, this.isEnemy(z.ownerId) ? ENEMY : BLUE);
    this.updateTrails(world);
    this.drawTrails();
    for (const p of world.projectiles) {
      // Trail shots are too fast to blend between ticks (they may have bounced in between).
      const pp = p.trail > 0 ? { x: p.x, y: p.y } : pos(p.id, p.x, p.y);
      if (p.kind === 'boxer_spring') drawSpring(ctx, p, pp, at.get(p.ownerId), this.isEnemy(p.ownerId) ? ENEMY : '#d0cec6');
      this.drawProjectile(p, pp.x, pp.y);
    }
    for (const f of world.fighters) drawLocked(ctx, f, at.get(f.id)!, this.clock);
    for (const z of world.zones) {
      if (z.kind !== 'conductor_track') continue;
      drawTrain(ctx, z, tuning, this.isEnemy(z.ownerId));
      const nose = trainNose(z, tuning);
      if (nose) juice.trainFx(nose.x, nose.y, nose.angle, dt);
    }
    if (local.preview) this.drawPreview(local.preview);
    const you = world.fighters.find((f) => f.id === local.playerId);
    if (you && you.vars.hand > 0) drawCurves(ctx, at.get(you.id)!, local.aim ?? { x: you.aimX, y: you.aimY }, tuning, this.clock);
    if (you && you.vars.vanishT > 0) drawSmokeSpot(ctx, you, tuning, local.aim ?? { x: you.aimX, y: you.aimY }, this.clock);
    else if (you && you.hp > 0) this.drawReadiness(you, at.get(you.id)!, tuning);
    if (local.parry) this.drawParryCue(at.get(local.playerId)!, local.parry);
    juice.drawParticles(ctx, dt);
    ctx.save();
    ctx.translate(view.snap(view.camX), view.snap(view.camY));
    this.drawHurtEdge(view.shown);
    ctx.restore();
    juice.drawNumbers(ctx, dt, tuning.visuals);
    juice.drawParryText(ctx, view.camX);
    if (size > view.shown) for (const f of world.fighters) if (f.hp > 0 && f.id !== this.localId) drawArrow(ctx, at.get(f.id)!, { x: view.camX, y: view.camY, size: view.shown }, f.name, this.isEnemy(f.id) ? ENEMY : BLUE);
    ctx.restore();

    // ---- Screen space (HUD) ----
    this.updateHpTrails(world, tuning, dt);
    drawHud(ctx, world, hud, { trailHp: (id) => this.fx.get(id)?.trailHp ?? 0, juice, clock: this.clock, localId: this.localId, looks: this.looks, cam: { x: view.camX, y: view.camY } });
    if (showing <= 0) drawBigText(ctx, world, hud, juice);
    else if (this.intro && drawIntro(ctx, this.intro, tuning.match.intro - showing, this.clock, tuning.match.intro, { x: view.offsetX / view.scale, y: view.offsetY / view.scale })) juice.shake(16);

    if (crosshair) {
      const me = world.fighters.find((f) => f.id === local.playerId);
      if (me?.placing) this.drawPlacingCrosshair(me, crosshair);
      else this.drawCrosshair(crosshair);
      this.drawCrosshairBar(world, tuning, local, crosshair, alpha);
    }
    this.post.draw(view, juice, tuning.visuals);
  }

  /** A big arena (2v2): the camera follows you, or your teammate when you're out. During the countdown it shows everyone. */
  private moveCamera(world: World, prev: Map<number, Pos>, alpha: number, dt: number, crosshair: Pos | null): void {
    const { view } = this;
    const me = world.fighters.find((f) => f.id === this.localId);
    const who = me && me.hp <= 0 ? (world.fighters.find((f) => f.side === me.side && f.hp > 0) ?? me) : me;
    const was = who && prev.get(who.id);
    const all = !who || world.match?.phase === 'countdown';
    const mid = view.arenaSize / 2;
    const x = all ? mid : was ? was.x + (who.x - was.x) * alpha : who.x;
    const y = all ? mid : was ? was.y + (who.y - was.y) * alpha : who.y;
    view.follow(x, y, all || who !== me ? null : crosshair, dt);
    setEars(view.camX + view.shown / 2);
  }

  // ----------------------------------------------------------- cosmetics ----

  /** A round begins: entrances. The match is won: remember when. */
  private watchPhase(world: World, intro: boolean): void {
    const phase = intro ? 'intro' : (world.match?.phase ?? '');
    if (phase === this.lastPhase) return;
    this.lastPhase = phase;
    if (phase === 'countdown')
      for (const f of world.fighters) {
        this.pets.delete(f.id);
        this.hidden.set(f.id, this.clock + entranceFx(this.juice.fx, f.x, f.y, itemOf(this.looks[f.id]?.entrance)));
      }
    if (phase === 'fight') this.hidden.clear(); // (however slow the computer: nobody is invisible in a fight)
    if (phase === 'roundOver') this.wonAt = this.clock + 0.35;
  }

  /** Trots (or floats) after its owner. */
  private drawPet(f: Fighter, at: Pos, dt: number): void {
    if (f.vars.vanishT > 0 || f.vars.digT > 0) return; // (it hides in the smoke too)
    const name = f.kind === 'player' ? itemOf(this.looks[f.id]?.pet)?.shape : undefined;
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
    drawPet(this.ctx, name, this.view.snap(p.x), this.view.snap(p.y), this.clock + f.side, p.right, far > 12);
  }

  /** The dash trail: an effect every few units of the way. */
  private drawDashTrail(f: Fighter, x: number, y: number, dx: number, dy: number): void {
    const item = itemOf(this.looks[f.id]?.trail);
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

  // ------------------------------------------------------------ fighters ----

  private drawFighter(world: World, f: Fighter, x: number, y: number, angle: number, tuning: Tuning): void {
    if (this.clock < (this.hidden.get(f.id) ?? 0)) return; // still making an entrance
    if (f.vars.vanishT > 0) return; // gone up in smoke
    if (f.vars.digT > 0) return drawDigging(this.ctx, f, { x, y }, tuning, this.clock, this.isEnemy(f.id) ? ENEMY : INK); // (the Cobra, under the floor)
    const { ctx } = this;
    const enemy = this.isEnemy(f.id);
    const feet = y + 36;
    const v = f.vars;

    // Falling into a pit: spinning down into the dark, then gone until they climb out.
    if (v.fallT > 0) {
      const k = 1 - v.fallT / Math.max(0.01, tuning.stage.fallTime);
      const dirs = dressed(f.classId, this.looks[f.id], this.clock, sheetOf(f));
      if (k < 0.5 && dirs) this.drawCharacter(dirs, f, x, y + k * 50, angle, k * 9, 1 - k * 2, false, k > 0.25 ? INK : null);
      return;
    }

    // Knocked out: lying on the floor.
    const down = f.hp <= 0 && f.kind === 'player';
    ctx.save();
    ctx.translate(x, y); // (drawn around the fighter, so it all moves as one piece with the body)
    pixelDisc(ctx, 0, down ? 24 : 36, down ? 38 : v.mountT > 0 ? 46 : 26, down ? 14 : 10, 'rgba(11,11,14,0.3)');

    // Whose is whose: a coloured ring on the floor.
    if (!down && f.kind === 'player') pixelRing(ctx, 0, 32, 26, enemy ? ENEMY : f.id === this.localId ? 'rgba(11,11,14,0.6)' : BLUE, 1, 3);
    // 2v2: who is who.
    if (!down && world.fighters.length > 2 && f.id !== this.localId) text(ctx, f.name, 0, v.mountT > 0 ? -98 : -62, 16, enemy ? ENEMY : BLUE, 'center', INK);
    ctx.restore();

    // Frog hop: drawn higher up during the hop (an arc), so it reads as a jump.
    if (f.classId === 'frog' && v.airT > 0) y -= Math.sin(Math.PI * (1 - v.airT / Math.max(0.001, tuning.frog.hop.duration))) * tuning.frog.hop.height;

    y -= leapHeight(f, tuning); // (the Gorilla)

    if (v.mountT > 0) {
      this.drawHorse(f, x, y);
      y -= 34; // sitting in the saddle
    }
    if (v.rayOn) this.drawBeam(world, tuning, f, angle, enemy);

    drawThrust(ctx, f, { x, y }, enemy ? ENEMY : '#2fbf5b');
    drawRiposte(ctx, f, { x, y }, this.clock);
    if (v.lungeGo > 0 || v.lungeBack > 0) angle = Math.atan2(v.lungeDY, v.lungeDX); // facing the way he went
    if (v.pinnedT > 0) pixelRing(ctx, x, y + 20, f.radius + 6, '#ffffff', 2, 2); // held by the Dealer's card
    this.drawAces(f, x, y, enemy, tuning, false);
    let alpha = 1;
    // Marked by Frog slime
    if ((v.markUntil ?? 0) > world.time) pixelRing(ctx, x, y, f.radius + 8, '#7ad05a', 1, 2);

    // Sheriff roll: tumble once over the roll. Untouchable = flickering.
    let spin = 0;
    if (v.rollT > 0) spin = (1 - v.rollT / Math.max(0.001, tuning.sheriff.roll.duration)) * Math.PI * 2 * (v.rollDX < 0 ? -1 : 1);
    const fell = (this.clock - (this.thrown.get(f.id) ?? -9)) / 0.35;
    if (fell < 1) {
      spin = (1 - fell) * Math.PI * -2 * (v.mountDX < 0 ? -1 : 1);
      y -= 34 * (1 - fell) + Math.sin(fell * Math.PI) * 26; // out of the saddle, over, and down
    }
    if (down) spin = Math.PI / 2;
    if (f.invulnT > 0) alpha *= Math.floor(this.clock * 24) % 2 ? 0.45 : 0.8;

    const stunned = f.hitstunT > 0;
    const white = stunned || (this.juice.flash.get(f.id) ?? 0) > 0;
    const jx = stunned ? (Math.random() < 0.5 ? -P : P) : 0; // rattled
    const moving = Math.hypot(f.vx, f.vy) > 20 && !(v.mountT > 0);
    const sprite = f.kind === 'dummy' ? 'dummy' : sheetOf(f);
    const dirs = f.kind === 'dummy' ? undefined : dressed(f.classId, this.looks[f.id], this.clock, sprite);
    // Cosmetics behind the fighter
    const aura = f.kind === 'player' && !down ? itemOf(this.looks[f.id]?.aura) : undefined;
    if (!down && f.kind === 'player') paintGlow(ctx, this.looks[f.id]?.paint, x, y, this.clock);
    auraFx(aura)?.(ctx, this.juice.fx, x, y, this.clock, this.dt, false, aura!);
    const party = world.match?.matchWinner === f.side && !down && this.clock > this.wonAt ? itemOf(this.looks[f.id]?.win) : undefined;
    const pose: Pose | void = winFx(party)?.(ctx, this.juice.fx, x, y, this.clock - this.wonAt, this.dt, false, party!);
    if (pose) angle = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][pose.face];

    if (v.rollingT > 0) {
      // The Panda, rolled up: a ball with a trail behind it.
      const ball = getSprite('shifter_ball');
      const turn = this.clock * 13 * (v.rollX < 0 ? -1 : 1);
      for (let i = 3; i >= 1; i--) this.drawSprite(ball, x - v.rollX * i * 20, y + 8 - v.rollY * i * 20, turn - i * 0.5, 0.35 / i, enemy, true, undefined, INK);
      this.drawSprite(ball, x + jx, y + 8 - Math.abs(Math.sin(this.clock * 13)) * 6, turn, alpha, enemy, white, undefined, INK);
    } else if (dirs) {
      // Dash: solid-colour after-images behind.
      const rush = v.rollT > 0 ? [v.rollDX, v.rollDY] : v.dashT > 0 ? [v.dashDX, v.dashDY] : v.stepT > 0 ? [v.stepDX, v.stepDY] : v.dartT > 0 ? [v.dartDX, v.dartDY] : v.lungeGo > 0 ? [v.lungeDX, v.lungeDY] : v.coilT > 0 && v.coilT <= tuning.shifter.cobra.coil.distance / tuning.shifter.cobra.coil.speed ? [v.coilX, v.coilY] : v.rushT > 0 && moving ? [f.vx / Math.hypot(f.vx, f.vy), f.vy / Math.hypot(f.vx, f.vy)] : null;
      if (rush) {
        const [vx, vy] = rush;
        for (let i = 3; i >= 1; i--) this.drawCharacter(dirs, f, x - (vx || 0) * i * 24, y - (vy || 0) * i * 24, angle, spin, 0.4 / i, false, trailColor(this.looks[f.id], i, this.clock) ?? (enemy ? ENEMY : INK));
        this.drawDashTrail(f, x, y, vx || 0, vy || 0);
      } else this.dashes.delete(f.id);
      if (!pose?.hidden) this.drawCharacter(dirs, f, x + jx, y - (pose ? pose.up : 0), angle, spin, alpha, moving, white ? '#ffffff' : null, enemy, tuning, down);
    } else {
      const s = findSprite(sprite) ?? getSprite('fighter_default');
      this.drawSprite(s, x + jx, y, f.kind === 'dummy' ? 0 : angle + spin, alpha, enemy, white);
    }

    auraFx(aura)?.(ctx, this.juice.fx, x, y, this.clock, this.dt, true, aura!);
    winFx(party)?.(ctx, this.juice.fx, x, y, this.clock - this.wonAt, this.dt, true, party!);
    if (f.classId === 'frog') this.drawFrogExtras(f, x, y, angle, tuning);
    if (v.swingT > 0) this.drawSwing('held_hammer', f, x, y, tuning.builder.hammer, v.swingT, v.swingAngle, enemy);
    else if (v.hamT > 0) this.drawRaised('held_hammer', x, y, angle, v.hamT / tuning.builder.hammer.windup);
    if (v.batSwingT > 0) this.drawSwing('held_slugger', f, x, y, tuning.slugger.bat, v.batSwingT, v.batAngle, enemy);
    else if (v.batT > 0) this.drawRaised('held_slugger', x, y, angle, v.batT / tuning.slugger.bat.holdTime);
    if (v.cutT > 0) this.drawSwing('held_fencer', f, x, y, tuning.fencer.cut, v.cutT, v.cutAngle, enemy);
    drawBlade(ctx, f, { x, y }, angle, tuning, this.clock, enemy ? ENEMY : LIME);
    if (f.classId === 'shifter' && !down) drawShifter(ctx, f, { x, y }, angle, tuning, this.clock, enemy ? ENEMY : INK);
    if (f.classId === 'boxer' && !down) drawBoxer(ctx, f, { x, y }, angle, tuning, this.clock, enemy ? ENEMY : BLUE);
    drawBitten(ctx, f, { x, y }, this.clock);
    this.drawAces(f, x, y, enemy, tuning, true);
    if (v.daggerT > 0 && (v.daggerT > 0.8 || Math.floor(this.clock * 14) % 2)) this.drawSprite(getSprite('fencer_dagger'), x + 14, y - 8, 2.4, 1, false, false, undefined, enemy ? INK : ENEMY); // stuck in them
    if (v.gloveT > 0 || v.gloveThrowT > 0) drawGlove(ctx, f, x, y, angle, tuning, this.clock, enemy ? ENEMY : INK, this.juice.recoil.get(f.id) ?? 0);
    if (v.hand > 0) drawHeldBall(ctx, f, x, y, angle, enemy ? ENEMY : INK);
    if (!down) drawGuard(ctx, f, { x, y }, angle, tuning, this.clock, enemy);
    if (v.parryT > 0) pixelRing(ctx, x, y, f.radius + 16, '#ffffff', 1); // braced: thrown things bounce off now
    if (v.tiedT > 0) this.drawChains(x, y);
    if (tuning.kick.cooldown - f.kickCd < 0.14 && f.kickCd > 0) this.drawArc(x, y, f.radius + tuning.kick.range, f.aimAngle, (tuning.kick.arcDegrees * Math.PI) / 360, (tuning.kick.cooldown - f.kickCd) / 0.14, enemy ? ENEMY : INK);

    // Stunned, or dizzy after a lunge that missed: little stars circling over the head.
    if (f.stunT > 0 || v.dizzyT > 0) {
      ctx.fillStyle = INK;
      for (let i = 0; i < 3; i++) {
        const a = this.clock * 6 + (i * Math.PI * 2) / 3;
        const sx = snap(x + Math.cos(a) * 26);
        const sy = snap(y - 48 + Math.sin(a) * 8);
        ctx.fillRect(sx - P, sy, P * 3, P);
        ctx.fillRect(sx, sy - P, P, P * 3);
      }
    }

    // A small health bar under the feet, so you never have to look away from the fight.
    ctx.save();
    ctx.translate(x, feet);
    if (f.kind === 'player' && !down) pixelBar(ctx, 0, 12, 56, f.hp / f.maxHp, enemy ? ENEMY : f.hp < f.maxHp * 0.3 ? '#ff8a00' : BLUE, P, greyHealth(f) / f.maxHp);
    if (v.mountT > 0) pixelBar(ctx, 0, 24, 56, (v.absorbHp ?? 0) / tuning.sheriff.horse.hp, '#ffffff');
    ctx.restore();
  }

  /**
   * A sprite-sheet character: the body follows the aim direction (front / side / back, side flipped for left)
   * and the weapon is drawn on top, pointing exactly where you aim. `wash` = draw it in one flat colour.
   */
  private drawCharacter(d: Facings, f: Fighter, x: number, y: number, aim: number, spin: number, alpha: number, walking: boolean, wash: string | null, enemy = false, tuning?: Tuning, down = false): void {
    const { ctx } = this;
    const deg = (aim * 180) / Math.PI; // screen coordinates: +90 is down
    const front = down || (deg > 45 && deg < 135);
    const back = !front && deg < -45 && deg > -135;
    const left = Math.abs(deg) > 90;
    const set = front ? d.front : back ? d.back : d.side;
    const step = Math.floor(this.clock * 9) % 2;
    // Standing still: idle frame. Walking: swap between the two walk frames, bobbing up a pixel.
    const frame = walking ? set[1 + step] : set[0];
    const px = x;
    const py = y - (walking && step ? P : 0);

    const weapon = () => {
      const s = findSprite('held_' + f.classId);
      if (!s || !tuning || down || f.vars.swingT > 0 || f.vars.hamT > 0 || f.vars.rollT > 0 || f.vars.cutT > 0) return;
      if (f.classId === 'shifter' && animalOf(f) !== PANDA) return; // (only the Panda has a blowpipe)
      if (f.vars.bladeT > 0 || f.vars.kamaT > 0 || f.vars.hookId > 0) return; // (the Shinobi has something else in his hand)
      if (f.vars.batId || f.vars.batT > 0 || f.vars.batSwingT > 0 || f.vars.gloveT > 0 || f.vars.gloveThrowT > 0) return; // (the bat is busy)
      // Recoil: guns jump back, the shovel jabs forward.
      const rc = this.juice.recoil.get(f.id) ?? 0;
      // The rapier: drawn back while a lunge charges, stretched out during it.
      const { lungeT = 0, lungeGo = 0, lungeBack = 0, lungeFake = 0 } = f.vars;
      const stretch = lungeGo > 0 || lungeBack > 0 || lungeFake > 0 ? 18 : lungeT > 0 ? -24 * Math.min(1, lungeT / tuning.fencer.lunge.chargeTime) : 0;
      const reach = 6 + stretch + (f.classId === 'conductor' ? rc * 18 - 6 : -rc * 12);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(px, py + 10);
      ctx.rotate(aim + (f.classId === 'conductor' ? 0 : (left ? 1 : -1) * rc * 0.25)); // the barrel kicks up
      if (left) ctx.scale(1, -1); // never upside down
      const h = s.size * s.aspect;
      ctx.drawImage(wash ? washed(s.image, wash) : s.image, reach, -h / 2, s.size, h);
      ctx.restore();
    };
    if (back) weapon(); // aiming up: the weapon is in front of the body, so it's drawn first
    ctx.save();
    ctx.translate(px, py + (down ? 14 : 0));
    if (spin) ctx.rotate(spin);
    if (left && !front && !back) ctx.scale(-1, 1);
    ctx.globalAlpha = alpha;
    const w = frame.size;
    const h = frame.size * frame.aspect;
    if (tuning) ctx.drawImage(outlineOf(frame.image, enemy ? ENEMY : INK), -w / 2 - P, -h / 2 - P, w + P * 2, h + P * 2);
    ctx.drawImage(wash ? washed(frame.image, wash) : frame.image, -w / 2, -h / 2, w, h);
    ctx.restore();
    if (!back) weapon();
  }

  /** The Sheriff's horse: two gallop frames, leaning the way it runs. */
  /** Thrown off: he tumbles to the floor, and the horse gallops on without him. */
  private throwOff(x: number, y: number, world: World): void {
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
    const o = outlineOf(sheet, this.isEnemy(f.id) ? ENEMY : INK);
    ctx.drawImage(o, frame * fw + (frame ? 1 : 0), 0, fw + 1, fh + 2, (-fw / 2) * P - (frame ? 0 : P), (-fh / 2) * P - P, (fw + 1) * P, (fh + 2) * P);
    ctx.drawImage(sheet, frame * fw, 0, fw, fh, (-fw / 2) * P, (-fh / 2) * P, fw * P, fh * P);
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
    this.drawArc(x, y, f.radius + h.range, angle, half, k, enemy ? ENEMY : INK);
    const s = getSprite(sprite);
    ctx.save();
    ctx.translate(x, y + 8);
    ctx.rotate(angle - half + 2 * half * Math.min(1, k * 1.6));
    const sh = s.size * s.aspect;
    ctx.drawImage(s.image, 26, -sh / 2, s.size, sh);
    ctx.restore();
  }

  /** The hammer or bat held up behind the shoulder: it shakes, and flashes once it's ready. */
  private drawRaised(sprite: SpriteId, x: number, y: number, angle: number, k: number): void {
    const { ctx } = this;
    const s = getSprite(sprite);
    const ready = k >= 1;
    const back = angle - 1.1 - Math.min(1, k) * 0.9 + (ready ? Math.sin(this.clock * 50) * 0.05 : 0);
    const h = s.size * s.aspect;
    ctx.save();
    ctx.translate(x, y + 4);
    ctx.rotate(back);
    ctx.drawImage(outlineOf(s.image, ready ? PINK : INK), 20 - P, -h / 2 - P, s.size + P * 2, h + P * 2);
    ctx.drawImage(ready && Math.floor(this.clock * 16) % 2 ? washed(s.image, '#ffffff') : s.image, 20, -h / 2, s.size, h);
    ctx.restore();
  }

  /** What a raised hammer will hit: a patch on the floor that fills up, and where our furniture would fly. */
  private drawHammerArea(world: World, f: Fighter, at: Pos, aim: Pos | null, tuning: Tuning): void {
    const { ctx } = this;
    const h = tuning.builder.hammer;
    const v = f.vars;
    const angle = v.strikeT > 0 ? v.swingAngle : aim ? Math.atan2(aim.y - at.y, aim.x - at.x) : f.aimAngle;
    const half = (h.arcDegrees * Math.PI) / 360;
    const reach = f.radius + h.range;
    const k = v.strikeT > 0 ? 1 : Math.min(1, v.hamT / h.windup);
    ctx.fillStyle = this.isEnemy(f.id) ? ENEMY : INK;
    ctx.globalAlpha = v.strikeT > 0 ? 0.8 : k >= 1 ? 0.45 + 0.2 * (Math.floor(this.clock * 12) % 2) : 0.35;
    for (let r = f.radius + P; r <= reach; r += P * 2) {
      const steps = Math.ceil((2 * half * r) / (P * 2));
      const filled = r <= f.radius + h.range * k;
      for (let i = 0; i <= steps; i++) {
        if (!filled && i > 0 && i < steps && r < reach - P * 2) continue; // not charged that far yet: just the edge
        const a = angle - half + (2 * half * i) / steps;
        ctx.fillRect(snap(at.x + Math.cos(a) * r), snap(at.y + Math.sin(a) * r), P, P);
      }
    }
    for (const o of flingable(world, tuning, f, angle, true))
      for (let r = o.radius + 12; r < 460; r += P * 5) ctx.fillRect(snap(o.x + Math.cos(angle) * r) - P, snap(o.y + Math.sin(angle) * r) - P, P * 2, P * 2);
    ctx.globalAlpha = 1;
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

  /** Under your own feet: a little dash bar and kick bar. Over your head: abilities that just came back. */
  private drawReadiness(f: Fighter, at: Pos, tuning: Tuning): void {
    const { ctx } = this;
    const y = snap(at.y + (f.vars.mountT > 0 ? 70 : 58));
    const bar = (x: number, left: number, total: number) => {
      const fill = left <= 0 ? 1 : 1 - Math.min(1, left / Math.max(0.01, total));
      ctx.fillStyle = INK;
      ctx.fillRect(snap(x) - P / 2, y - P / 2, 24 + P, P * 2);
      ctx.fillStyle = fill >= 1 ? '#ffffff' : '#85858f';
      ctx.fillRect(snap(x), y, Math.round((24 * fill) / P) * P, P);
    };
    bar(at.x - 28, f.cooldowns.mobility, f.cooldownTotals.mobility);
    bar(at.x + 4, f.kickCd, tuning.kick.cooldown);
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

  /** Something is about to hit you that a kick could send back: four corners snap shut around you. Pink = kick now. */
  private drawParryCue(at: Pos, cue: NonNullable<LocalView['parry']>): void {
    const { ctx } = this;
    const r = snap(44 + Math.max(0, cue.t / cue.total) * 28);
    const color = cue.now ? PINK : '#ffffff';
    const x = snap(at.x);
    const y = snap(at.y);
    for (const [c, pad] of [[INK, P / 2], [color, 0]] as const) {
      ctx.fillStyle = c;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.fillRect(Math.min(x + sx * r, x + sx * (r - 12)) - pad, y + sy * r - pad, 12 + P + pad * 2, P + pad * 2);
        ctx.fillRect(x + sx * r - pad, Math.min(y + sy * r, y + sy * (r - 12)) - pad, P + pad * 2, 12 + P + pad * 2);
      }
    }
    if (cue.now) text(ctx, cue.key, at.x + r + 18, at.y - r - 4, 16, color, 'center', INK);
  }

  /** A chunky slash that sweeps round, for melee hits. `k` = 0..1 through the swing. */
  private drawArc(x: number, y: number, reach: number, angle: number, half: number, k: number, color: string): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    const head = Math.min(1, k * 1.6);
    const tail = Math.max(0, k * 1.6 - 0.75);
    for (let r = reach * 0.55; r <= reach; r += P) {
      const thin = 1 - (r / reach - 0.55) / 0.45; // the outside edge is longest
      const steps = Math.ceil((2 * half * r) / P);
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        if (t > head || t < tail + thin * 0.5 * head) continue;
        const a = angle - half + 2 * half * t;
        ctx.fillRect(snap(x + Math.cos(a) * r), snap(y + Math.sin(a) * r), P, P);
      }
    }
  }

  /** Lasso ropes and chains: from the thrower to the flying loop, or to whoever is being dragged. */
  private drawRopes(world: World, at: Map<number, Pos>, pos: (id: number, x: number, y: number) => Pos): void {
    const { ctx } = this;
    const rope = (a: Pos, b: Pos, slack: number, chain: boolean) => {
      const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / P));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const sag = Math.sin(t * Math.PI) * slack * Math.sin(this.clock * 26 + t * 9);
        ctx.fillStyle = Math.floor(i / 2) % 2 ? (chain ? '#ffffff' : '#e8cc90') : chain ? '#4a5470' : '#a87c40';
        ctx.fillRect(snap(a.x + (b.x - a.x) * t), snap(a.y + 10 + (b.y - a.y - 10) * t + sag), P, P);
      }
    };
    for (const p of world.projectiles) {
      if (p.behavior !== 'lasso' && p.behavior !== 'tie') continue;
      const owner = at.get(p.ownerId);
      if (owner) rope(owner, pos(p.id, p.x, p.y), 10, p.behavior === 'tie');
    }
    for (const f of world.fighters) {
      const a = f.pullById ? at.get(f.pullById) : undefined;
      if (a) rope(a, at.get(f.id)!, 0, f.vars.pullHold > 0);
    }
  }

  // ------------------------------------------------- shots and structures ----

  private drawProjectile(p: Projectile, x: number, y: number): void {
    const { ctx } = this;
    const enemy = this.isEnemy(p.ownerId);
    const speed = Math.hypot(p.vx, p.vy) || 1;

    // A short streak behind fast shots.
    const loop = p.behavior === 'lasso' || p.behavior === 'tie';
    if (!loop && speed > 300) {
      const trail = Math.min(p.traveled, speed * 0.045);
      ctx.fillStyle = enemy ? ENEMY : (STREAK[p.kind] ?? INK);
      for (let i = 1; i <= 5; i++) {
        const k = i / 5;
        const s = Math.max(P, snap(p.radius * (1.3 - k)));
        ctx.globalAlpha = 0.5 * (1 - k) + 0.08;
        ctx.fillRect(snap(x - (p.vx / speed) * (trail * k + p.radius) - s / 2), snap(y - (p.vy / speed) * (trail * k + p.radius) - s / 2), s, s);
      }
      ctx.globalAlpha = 1;
    }

    const sprite = findSprite(p.kind);
    // Code-drawn placeholders are scaled to the hitbox; real art keeps its own size.
    const scale = sprite && sprite.size === 0 ? p.radius * 2.5 : undefined;
    const turn = loop ? this.clock * 14 : p.kind === 'builder_brick' || p.kind === 'conductor_coal' || p.kind === 'dealer_ace' || p.kind === 'shinobi_shuriken' ? this.clock * 16 + p.id : Math.atan2(p.vy, p.vx);
    if (sprite) this.drawSprite(sprite, x, y, turn, 1, enemy, false, scale, INK);

    // Frog belch: a few flies buzzing around it.
    if (p.kind === 'frog_belch') {
      ctx.fillStyle = '#111';
      for (let i = 0; i < 3; i++) {
        const a = this.clock * 9 + i * 2.1 + p.id;
        ctx.fillRect(x + Math.cos(a) * (p.radius + 8) - 2, y + Math.sin(a) * (p.radius + 8) - 2, P, P);
      }
    }
  }

  private drawObject(o: PhysObject, x: number, y: number, tuning: Tuning): void {
    const { ctx } = this;
    const enemy = this.isEnemy(o.ownerId);
    const speed = Math.hypot(o.vx, o.vy);
    pixelDisc(ctx, x, y + o.radius * 0.75, o.radius * 0.9, o.radius * 0.35, 'rgba(11,11,14,0.3)');
    const sprite = findSprite(o.kind);
    if (!sprite) return;
    const scale = sprite.size === 0 ? o.radius * 2 : undefined;
    const sport = o.kind.startsWith('slugger_');
    const built = sport ? 1 : this.buildProgress(o.id, tuning);
    if (built < 1) {
      this.drawUnbuilt(sprite, x, y, built, enemy, scale);
      return;
    }
    // A popped ball is up in the air.
    y -= o.air * 44;
    const turn = o.kind === 'slugger_bat' ? this.clock * 26 : o.spin;

    // Flung furniture: after-images behind it.
    if (o.armed && speed > 200) {
      const ball = o.kind === 'slugger_ball';
      const hot = (ball ? speed > 1000 : o.power > 1) ? (enemy ? ENEMY : ball ? '#ffffff' : PINK) : ''; // parried, or a really fast ball: a bright comet tail
      for (let i = ball ? Math.min(8, Math.floor(speed / 220)) : hot ? 5 : 3; i >= 1; i--) this.drawSprite(sprite, x - (o.vx / speed) * i * 26, y - (o.vy / speed) * i * 26, turn - i * 0.4, (hot ? 0.75 : 0.3) / i, enemy, !!hot, scale, hot);
    }
    const blink = o.life < 1.5 && Math.floor(o.life * 10) % 2; // about to fall apart
    // Rolling things turn; standing furniture stays square to the arena.
    this.drawSprite(sprite, x, y - (o.kind === 'sheriff_bramble' ? Math.abs(Math.sin(o.spin * 1.5)) * Math.min(12, speed * 0.03) : 0), turn, blink ? 0.45 : 1, enemy, false, scale, sport ? INK : '');
    if (o.maxHp > 0 && o.hp < o.maxHp) pixelBar(ctx, x, y - o.radius - 14, 48, o.hp / o.maxHp, enemy ? ENEMY : BLUE);
  }

  /** A card on the floor: an ace that missed (it lies there any old way), or the face-down one you don't want to step on. */
  /** See-through, so it's plain that they lie on the floor and you can walk over them. */
  private drawCard(z: Zone, tuning: Tuning): void {
    const enemy = this.isEnemy(z.ownerId);
    const hole = z.kind === HOLE_CARD;
    const settling = hole && z.maxLife - z.life < tuning.dealer.hole.settle;
    const blink = (z.life < 1.2 || settling) && Math.floor(z.life * 12) % 2;
    this.drawSprite(getSprite(hole ? 'dealer_hole' : 'dealer_ace'), z.x, z.y, hole ? 0 : z.id * 2.4, blink ? 0.25 : 0.55, enemy);
    if (hole && !settling) pixelRing(this.ctx, z.x, z.y, z.radius + 8, enemy ? ENEMY : INK, 1, 2);
  }

  /** The aces stuck in this fighter: the ones behind them first, the ones in front later. */
  private drawAces(f: Fighter, x: number, y: number, enemy: boolean, tuning: Tuning, front: boolean): void {
    if (!(f.vars.aces > 0)) return;
    const white = f.vars.flushT > 0 && Math.floor(this.clock * 20) % 2 > 0;
    for (const c of stuckAces(f, { x, y }, this.clock, tuning.dealer.flush.fuse, front)) this.drawSprite(getSprite('dealer_ace'), c.x, c.y, c.turn, 1, !enemy, white);
  }

  /** 0..1: how far along something's build animation is (it starts when we first see it). */
  private buildProgress(id: number, tuning: Tuning): number {
    let t = this.born.get(id);
    if (t === undefined) this.born.set(id, (t = this.clock));
    return Math.min(1, (this.clock - t) / Math.max(0.001, tuning.build.time));
  }

  /** Something being put together: a faint outline that gets filled in from the ground up. */
  private drawUnbuilt(s: Sprite, x: number, y: number, k: number, enemy: boolean, width = s.size): void {
    const { ctx } = this;
    const w = width;
    const h = w * s.aspect;
    const line = snap(y + h / 2 - h * k);
    ctx.globalAlpha = 0.45;
    ctx.drawImage(outlineOf(s.image, enemy ? ENEMY : INK), x - w / 2 - P, y - h / 2 - P, w + P * 2, h + P * 2);
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - w, line, w * 2, h * 2);
    ctx.clip();
    this.drawSprite(s, x, y, 0, 1, enemy, false, width);
    ctx.restore();
    ctx.fillStyle = enemy ? ENEMY : BLUE;
    ctx.fillRect(x - w / 2 - P * 2, line, w + P * 4, P);
  }

  /** A wall or mirror: its picture cut to length (both ends kept, the middle taken out). */
  private drawSegment(s: Sprite, x1: number, y1: number, x2: number, y2: number, alpha: number, outline: string | null, scaledThickness: number): void {
    const { ctx } = this;
    const len = Math.hypot(x2 - x1, y2 - y1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x1, y1);
    ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
    if (s.size === 0) ctx.drawImage(s.image, 0, -scaledThickness / 2, len, scaledThickness);
    else {
      const iw = s.size / P;
      const ih = iw * s.aspect;
      const n = Math.max(2, Math.min(iw, Math.round(len / P)));
      const a = Math.ceil(n / 2);
      const top = (-ih * P) / 2;
      if (outline) {
        ctx.fillStyle = outline;
        ctx.fillRect(-P, top - P, n * P + P * 2, ih * P + P * 2);
      }
      ctx.drawImage(s.image, 0, 0, a, ih, 0, top, a * P, ih * P);
      ctx.drawImage(s.image, iw - (n - a), 0, n - a, ih, a * P, top, (n - a) * P, ih * P);
    }
    ctx.restore();
  }

  /** A mirror that lets shots through: a faint, flickering pane, and only its frame stays solid. */
  private drawPhased(p: Placeable, enemy: boolean): void {
    const { ctx } = this;
    const sprite = findSprite(p.kind);
    if (sprite) this.drawSegment(sprite, p.x1, p.y1, p.x2, p.y2, 0.28 + (Math.floor(this.clock * 6 + p.id) % 2) * 0.08, enemy ? ENEMY : INK, p.radius * 2.8);
    ctx.fillStyle = enemy ? ENEMY : INK;
    for (const [x, y] of [[p.x1, p.y1], [p.x2, p.y2]]) ctx.fillRect(snap(x) - P * 2, snap(y) - P * 2, P * 4, P * 4);
    ctx.fillStyle = '#bfe8ff';
    for (const [x, y] of [[p.x1, p.y1], [p.x2, p.y2]]) ctx.fillRect(snap(x) - P, snap(y) - P, P * 2, P * 2);
  }

  private drawPlaceable(p: Placeable, tuning: Tuning, phased: boolean): void {
    const { ctx } = this;
    const sprite = findSprite(p.kind);
    const enemy = this.isEnemy(p.ownerId);
    if (phased) return this.drawPhased(p, enemy);
    if (p.kind === PILLAR) return drawPillar(ctx, p, this.clock);
    const built = Math.min(1, p.age / Math.max(0.001, tuning.build.time));
    if (p.shape === 'segment' && built < 1) {
      // Going up: the outline first, filled in from one end to the other.
      const ex = p.x1 + (p.x2 - p.x1) * built;
      const ey = p.y1 + (p.y2 - p.y1) * built;
      const color = enemy ? ENEMY : INK;
      if (sprite) {
        this.drawSegment(sprite, p.x1, p.y1, p.x2, p.y2, 0.35, color, p.radius * 2.8);
        this.drawSegment(sprite, p.x1, p.y1, ex, ey, 1, color, p.radius * 2.8);
      }
      ctx.fillStyle = enemy ? ENEMY : BLUE;
      ctx.fillRect(snap(ex) - P * 2, snap(ey) - P * 2, P * 4, P * 4);
      return;
    }
    if (p.shape === 'segment') {
      if (sprite) this.drawSegment(sprite, p.x1, p.y1, p.x2, p.y2, 1, enemy ? ENEMY : INK, p.radius * 2.8);
      const flash = (p.breakT >= 0 && p.breakT < 1 && Math.floor(this.clock * 14) % 2); // about to break
      if (flash) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = p.radius * 2;
        ctx.beginPath();
        ctx.moveTo(p.x1, p.y1);
        ctx.lineTo(p.x2, p.y2);
        ctx.stroke();
      }
      if (p.reflective && !flash) {
        // A gleam sliding along the glass.
        const k = (this.clock * 0.7 + p.id * 0.37) % 1.6;
        ctx.fillStyle = '#ffffff';
        if (k < 1) ctx.fillRect(snap(p.x1 + (p.x2 - p.x1) * k) - P, snap(p.y1 + (p.y2 - p.y1) * k) - P, P * 2, P * 2);
      }
      if (p.hp < p.maxHp) pixelBar(ctx, p.x, p.y - 26, 48, p.hp / p.maxHp, enemy ? ENEMY : BLUE);
      return;
    }
    if (p.kind === BAMBOO || p.kind === SKIN) {
      // Standing on the floor, its foot where it blocks.
      if (!sprite) return;
      pixelDisc(ctx, p.x, p.y + p.radius * 0.8, p.radius * 1.2, 9, 'rgba(11,11,14,0.3)');
      const top = snap(p.y + p.radius - (sprite.size * sprite.aspect) / 2);
      if (built < 1) this.drawUnbuilt(sprite, p.x, top, built, enemy);
      else this.drawSprite(sprite, p.x, top, 0, p.breakT < 1.5 && Math.floor(p.breakT * 10) % 2 ? 0.45 : 1, enemy, false, undefined, INK);
      if (p.hp < p.maxHp) pixelBar(ctx, p.x, top - (sprite.size * sprite.aspect) / 2 - 12, 48, p.hp / p.maxHp, enemy ? ENEMY : BLUE);
      return;
    }
    // A crystal: it hovers a little over its shadow, and blinks before it goes.
    pixelDisc(ctx, p.x, p.y + 28, p.radius * 0.9, 8, 'rgba(11,11,14,0.3)');
    const y = p.y - 6 - (Math.floor(this.clock * 2 + p.id) % 2) * P;
    if (sprite && built < 1) this.drawUnbuilt(sprite, p.x, y, built, enemy);
    else if (sprite) this.drawSprite(sprite, p.x, y, p.angle, p.breakT >= 0 && p.breakT < 1.5 && Math.floor(p.breakT * 10) % 2 ? 0.45 : 1, enemy, false, undefined, INK);
    if (p.hp < p.maxHp) pixelBar(ctx, p.x, p.y - p.radius - 24, 56, p.hp / p.maxHp, enemy ? ENEMY : BLUE);
  }

  /**
   * Ghost of something about to be built. Ours: solid if it fits, red if not. Theirs: always red and
   * see-through, blinking, so you can tell it isn't there yet.
   */
  private drawPreview(pv: PlacementPreview, enemy = false): void {
    if (enemy && !pv.valid) return;
    const sprite = findSprite(pv.sprite);
    const color = enemy || !pv.valid ? ENEMY : INK;
    const alpha = enemy ? 0.35 + 0.15 * (Math.floor(this.clock * 6) % 2) : 0.6;
    if (pv.sprite === 'track') {
      drawRails(this.ctx, pv, enemy ? ENEMY : '#2446cc', alpha);
      return;
    }
    if (pv.x2 !== undefined && pv.y2 !== undefined) {
      if (sprite) this.drawSegment(sprite, pv.x, pv.y, pv.x2, pv.y2, alpha, color, pv.radius * 2.8);
      return;
    }
    if (sprite) this.drawSprite(sprite, pv.x, pv.y, pv.angle, alpha, enemy, false, sprite.size === 0 ? pv.radius * 2 : undefined);
    pixelRing(this.ctx, pv.x, pv.y, sprite ? pv.radius + 8 : 12, color, 1, 2);
  }

  /** Record the head of every trail-leaving projectile, and let finished trails fade. */
  private updateTrails(world: World): void {
    for (const t of this.trails.values()) t.alive = false;
    for (const p of world.projectiles) {
      if (p.trail <= 0) continue;
      let t = this.trails.get(p.id);
      if (!t) this.trails.set(p.id, (t = { points: [], life: p.trail, color: this.isEnemy(p.ownerId) ? ENEMY : INK, alive: true }));
      t.alive = true;
      t.points.push({ x: p.x, y: p.y, t: this.clock });
    }
    for (const [id, t] of this.trails) {
      t.points = t.points.filter((pt) => this.clock - pt.t < t.life);
      if (!t.alive && t.points.length === 0) this.trails.delete(id);
    }
  }

  private drawTrails(): void {
    const { ctx } = this;
    for (const t of this.trails.values()) {
      ctx.strokeStyle = t.color;
      for (let i = 1; i < t.points.length; i++) {
        const fade = 1 - (this.clock - t.points[i - 1].t) / t.life;
        ctx.globalAlpha = Math.max(0, fade);
        ctx.lineWidth = fade > 0.5 ? P * 2 : P;
        ctx.beginPath();
        ctx.moveTo(t.points[i - 1].x, t.points[i - 1].y);
        ctx.lineTo(t.points[i].x, t.points[i].y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Draw a sprite centred on (x, y), rotated by `angle` radians, with an outline in its team's colour.
   * `width` overrides the drawn width (only for code-drawn placeholders). `ours` = outline colour when it's not the enemy's.
   */
  private drawSprite(s: Sprite, x: number, y: number, angle: number, alpha = 1, enemy = false, white = false, width = s.size, ours = ''): void {
    const { ctx } = this;
    const w = width;
    const h = w * s.aspect;
    const px = w / ((s.image as HTMLImageElement).naturalWidth || s.image.width); // size of one of its pixels
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (enemy || ours) ctx.drawImage(outlineOf(s.image, enemy ? ENEMY : ours), -w / 2 - px, -h / 2 - px, w + px * 2, h + px * 2);
    ctx.drawImage(white ? washed(s.image, '#ffffff') : enemy && w < 60 ? washed(s.image, ENEMY_WASH) : s.image, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  /** Red teeth closing in from the arena's edge when we get hurt (and a slow pulse when nearly dead). */
  private drawHurtEdge(size: number): void {
    const k = this.juice.hurt;
    if (k <= 0.02) return;
    const { ctx } = this;
    ctx.fillStyle = ENEMY;
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = k * 0.35 * (1 - i / 5);
      const d = i * P * 2;
      ctx.fillRect(d, d, size - d * 2, P * 2);
      ctx.fillRect(d, size - d - P * 2, size - d * 2, P * 2);
      ctx.fillRect(d, d, P * 2, size - d * 2);
      ctx.fillRect(size - d - P * 2, d, P * 2, size - d * 2);
    }
    ctx.globalAlpha = 1;
  }

  // ----------------------------------------------------------------- frog ----

  /** A slime puddle: flat, fading out at the end. Enemy puddles get a red rim. */
  private drawPuddle(z: Zone): void {
    this.ctx.globalAlpha = 0.45 * Math.min(1, z.life / 0.6);
    pixelDisc(this.ctx, z.x, z.y, z.radius, z.radius, '#6ac04a');
    if (this.isEnemy(z.ownerId)) pixelRing(this.ctx, z.x, z.y, z.radius, ENEMY);
    this.ctx.globalAlpha = 1;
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

  /** Does this belong to the other side? */
  private isEnemy(ownerId: number): boolean {
    return ownerId !== 0 && !this.team.has(ownerId); // (0 = the arena's own)
  }

  // ------------------------------------------------------------ crosshair ----

  /** The crosshair jumps apart when you fire and shows an X when you hit something. */
  private drawCrosshair(at: Pos): void {
    const { ctx } = this;
    const img = getSprite('crosshair').image;
    const u = COMFORT.crosshair; // screen pixels per crosshair pixel
    const k = Math.round((this.juice.recoil.get(this.localId) ?? 0) * 3) * u;
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    // The picture is four arms and a dot (13 x 13): draw them apart.
    const part = (sx: number, sy: number, w: number, h: number, dx: number, dy: number) => ctx.drawImage(img, sx, sy, w, h, x + (sx - 6.5) * u + dx, y + (sy - 6.5) * u + dy, w * u, h * u);
    part(5, 0, 3, 5, 0, -k);
    part(5, 8, 3, 5, 0, k);
    part(0, 5, 5, 3, -k, 0);
    part(8, 5, 5, 3, k, 0);
    part(6, 6, 1, 1, 0, 0);
    if (this.juice.hitMarker > 0) {
      const d = 5 + Math.round(this.juice.hitMarker * 2);
      for (const color of [INK, ENEMY])
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
          for (let i = 0; i < 3; i++) {
            const pad = color === ENEMY ? 0 : 1;
            ctx.fillStyle = color;
            ctx.fillRect(x + sx * (d + i) * u - u / 2 - pad, y + sy * (d + i) * u - u / 2 - pad, u + pad * 2, u + pad * 2);
          }
    }
  }

  /** Small bars around the crosshair for the local player's class (ammo, charges, a resource...). */
  private drawCrosshairBar(world: World, tuning: Tuning, local: LocalView, at: Pos, alpha: number): void {
    const { ctx } = this;
    const me = world.fighters.find((f) => f.id === local.playerId);
    const cls = me && getClass(me.classId);
    if (!me || !cls) return;
    const pip = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = INK;
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };

    // Ammo, just under the crosshair: bullets you can count, or a bar if there are lots.
    const ammo = cls.ammo?.(me, tuning);
    if (ammo) {
      const total = me.cooldownTotals.primary || 1;
      const reload = ammo.reloading ? 1 - me.cooldowns.primary / total : 0;
      if (ammo.max > 12) {
        pip(at.x - 30, at.y + 42, 60, 6, '#4a4a55');
        ctx.fillStyle = ammo.reloading ? '#8a8a96' : BLUE;
        ctx.fillRect(at.x - 30, at.y + 42, 60 * (ammo.reloading ? reload : ammo.current / ammo.max), 6);
      } else {
        for (let i = 0; i < ammo.max; i++) {
          const x = at.x - (ammo.max * 12 - 6) / 2 + i * 12;
          const full = ammo.reloading ? i < reload * ammo.max : i < ammo.current;
          pip(x, at.y + 38, 6, 12, full ? (ammo.reloading ? '#8a8a96' : BLUE) : '#4a4a55');
        }
      }
    }

    // Stored uses of one ability (e.g. mirrors, tracks), above the crosshair.
    const slot = cls.crosshairCharges;
    if (slot && me.chargeMax[slot] > 0) {
      const max = me.chargeMax[slot];
      const back = me.cooldownTotals[slot] > 0 ? 1 - me.cooldowns[slot] / me.cooldownTotals[slot] : 0;
      for (let i = 0; i < max; i++) {
        const x = at.x - (max * 18 - 6) / 2 + i * 18;
        pip(x, at.y - 46, 12, 9, i < me.charges[slot] ? '#ffffff' : '#4a4a55');
        if (i === me.charges[slot] && back > 0) {
          ctx.fillStyle = '#8a8a96';
          ctx.fillRect(x, at.y - 46, 12 * back, 9);
        }
      }
    }

    const bar = cls.crosshairBar?.(me, tuning);
    if (!bar) return;
    // Grow the bar smoothly between ticks.
    const fill = Math.max(0, Math.min(1, bar.fill + (bar.rate ?? 0) * (alpha / tuning.world.tickRate)));
    pip(at.x - 30, at.y + 28, 60, 6, '#4a4a55');
    ctx.fillStyle = bar.color;
    ctx.fillRect(at.x - 30, at.y + 28, 60 * fill, 6);
  }

  /**
   * Crosshair while in placing mode (mirrors, walls...): a corner-bracket "build" reticle
   * with the ability's icon, so it's obvious you won't shoot.
   */
  private drawPlacingCrosshair(me: Fighter, at: Pos): void {
    const { ctx } = this;
    const r = 18 + (Math.floor(this.clock * 4) % 2) * 3;
    for (const [color, w] of [[INK, 9], [BLUE, 3]] as const) {
      ctx.fillStyle = color;
      const o = w / 2;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.fillRect(Math.min(at.x + sx * r, at.x + sx * (r - 9)) - o, at.y + sy * r - o, 9 + w, w);
        ctx.fillRect(at.x + sx * r - o, Math.min(at.y + sy * r, at.y + sy * (r - 9)) - o, w, 9 + w);
      }
      ctx.fillRect(at.x - o, at.y - o, w, w);
    }
    const icon = me.placing ? findSprite(abilityNow(getClass(me.classId)!, me, me.placing).icon) : undefined;
    if (icon) ctx.drawImage(icon.image, at.x + r + 8, at.y - r - 34, 40, 40);
  }

  /** The white chunk on an HP bar waits briefly, then shrinks down to the real HP. */
  private updateHpTrails(world: World, tuning: Tuning, dt: number): void {
    for (const f of world.fighters) {
      let fx = this.fx.get(f.id);
      if (!fx) this.fx.set(f.id, (fx = { trailHp: f.hp, trailHold: 0 }));
      if (f.hp >= fx.trailHp) {
        fx.trailHp = f.hp; // healed: no trail
        continue;
      }
      fx.trailHold += dt;
      if (fx.trailHold >= tuning.visuals.hpTrailDelay) fx.trailHp = Math.max(f.hp, fx.trailHp - tuning.visuals.hpTrailSpeed * dt);
    }
  }
}

