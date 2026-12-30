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
 * This file decides what is drawn when. The drawing itself: fighters.ts, things.ts (shots, structures, objects), crosshair.ts,
 * juice.ts (particles, shake, numbers), railway.ts (tracks and trains), hud.ts (the side panels), stage.ts (pits and pillars),
 * backdrop.ts (the menu background), pixels.ts (drawing helpers).
 */
import { COMFORT } from '../platform/comfort.ts';
import { BLUE } from '../config/palette.ts';
import type { Tuning } from '../config/tuning.ts';
import type { GameEvent, World } from '../sim/types.ts';
import { buildPreview, type PlacementPreview } from '../sim/abilities.ts';
import { getClass } from '../sim/classes/registry.ts';
import type { Look } from '../config/cosmetics.ts';
import { drawHole, drawImpactShadow, drawWave } from './shifter.ts';
import { getSprite } from './sprites.ts';
import { SCREEN_H, SCREEN_W, View } from './view.ts';
import { drawBigText, drawHud, type HudInfo } from './hud.ts';
import { drawIntro, type Intro } from './intro.ts';
import { drawTrack, drawTrain, trainNose } from './railway.ts';
import { CrosshairPainter } from './crosshair.ts';
import { FighterPainter } from './fighters.ts';
import { ThingPainter } from './things.ts';
import { ENEMY, INK, P, type Ctx, type Pos, type Scene } from './painter.ts';
import { Juice } from './juice.ts';
import { Post } from './post.ts';
import { drawCurves } from './baseball.ts';
import { FLOOR_CARD } from '../sim/classes/dealer/aces.ts';
import { HOLE_CARD } from '../sim/classes/dealer/holeCard.ts';
import { HOLE, WAVE } from '../sim/classes/shifter/names.ts';
import { drawSickle, drawSmokeSpot, LIME } from './shinobi.ts';
import { drawArrow, drawStageZone } from './stage.ts';
import { drawStunEdge, isStunned } from './stun.ts';
import { setEars } from '../audio/sfx.ts';
import { isPhased } from '../sim/placeables.ts';
import { Backdrop } from './backdrop.ts';

/** What the renderer needs to know about the local player, beyond the World. */
export interface LocalView {
  playerId: number;
  aim: { x: number; y: number } | null; // crosshair position in world units, this frame
  preview: PlacementPreview | null; // ghost of a structure being placed
}

export class Renderer implements Scene {
  readonly juice = new Juice();
  looks: Record<number, Look> = {};
  /** Ranked: the two cards shown before the first countdown. */
  intro: Intro | null = null;
  readonly ctx: Ctx;
  clock = 0;
  dt = 0;
  localId = 0;
  private team = new Set<number>(); // fighter ids on our side, us included (what anyone else owns is "enemy")
  // The painters
  private fighters: FighterPainter;
  private things = new ThingPainter(this);
  private crosshair = new CrosshairPainter(this);
  private backdrop = new Backdrop();
  private post: Post; // shader effects
  private hpTrails = new Map<number, { hp: number; hold: number }>(); // the white "recent damage" part of each HP bar, and seconds before it shrinks
  private lastPhase = '';
  private lastMenuFrame = 0;
  private vis: Tuning['visuals'] | null = null; // copied from tuning every frame (the juice settings)

  constructor(
    canvas: HTMLCanvasElement,
    readonly view: View,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!; // (nothing shows through: less work for the browser)
    this.post = new Post(canvas);
    this.fighters = new FighterPainter(this, view.snap.bind(view));
  }

  /** React to simulation events with visual effects. */
  onEvent(e: GameEvent, world: World): void {
    if (!this.vis) return;
    this.juice.looks = this.looks;
    this.juice.onEvent(e, world, this.localId, this.vis);
    if (e.type === 'damage') {
      const trail = this.hpTrails.get(e.targetId);
      if (trail) trail.hold = 0;
    } else if (e.type === 'sound' && e.sound === 'horse_throw') this.fighters.throwOff(e.x, e.y, world);
    else if (e.type === 'bounce') this.things.bounced(e.projectileId, e.x, e.y);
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
    this.things.reset();
    this.fighters.reset();
    this.hpTrails.clear();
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
    view.fit(true, this.post.ready, COMFORT.effects);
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
      else if (z.kind === FLOOR_CARD || z.kind === HOLE_CARD) this.things.drawCard(z, tuning);
      else if (z.kind === WAVE) drawWave(ctx, z, tuning, this.isEnemy(z.ownerId) ? ENEMY : INK);
      else if (z.kind === HOLE) drawHole(ctx, z, this.isEnemy(z.ownerId) ? ENEMY : '#9be84a', this.clock);
      else if (!z.ownerId) drawStageZone(ctx, z, tuning, this.clock);
      else this.things.drawPuddle(z);
    }
    for (const p of world.placeables) this.things.drawPlaceable(p, tuning, isPhased(world, p));
    for (const o of world.objects) {
      const op = pos(o.id, o.x, o.y);
      this.things.drawObject(o, op.x, op.y, tuning);
    }
    // What the other player is about to build, live.
    for (const f of world.fighters) {
      const pv = this.isEnemy(f.id) && f.kind === 'player' ? buildPreview(world, tuning, f, getClass(f.classId), f.aimX, f.aimY) : null;
      if (pv?.sprite) this.things.drawPreview(pv, true);
    }
    this.things.drawRopes(world, at, pos);
    juice.fx.draw(ctx, dt, true);
    for (const f of world.fighters) this.fighters.drawPet(f, at.get(f.id)!, dt);
    juice.drawCounterBurst(ctx);
    const { leap } = tuning.shifter.gorilla;
    for (const f of world.fighters) if (f.vars.leapT > 0) drawImpactShadow(ctx, f.vars.leapX, f.vars.leapY, leap.radius, 1 - f.vars.leapT / Math.max(0.01, leap.time));
    // Whoever stands lower on the screen is in front.
    for (const f of [...world.fighters].sort((a, b) => a.y - b.y)) {
      const fp = at.get(f.id)!;
      // The local player faces the crosshair every frame, not just every tick.
      const angle = f.id === local.playerId && local.aim ? Math.atan2(local.aim.y - fp.y, local.aim.x - fp.x) : f.aimAngle;
      this.fighters.draw(world, f, fp, angle, tuning);
    }
    for (const f of world.fighters) if (f.vars.kamaT > 0 || f.vars.hookId > 0) drawSickle(ctx, f, at.get(f.id)!, tuning, this.isEnemy(f.id) ? ENEMY : LIME, at.get(f.vars.hookId));
    this.things.drawTrailsOf(world);
    for (const p of world.projectiles) {
      // Trail shots are too fast to blend between ticks (they may have bounced in between).
      const pp = p.trail > 0 ? { x: p.x, y: p.y } : pos(p.id, p.x, p.y);
      this.things.drawProjectile(p, pp.x, pp.y);
    }
    for (const z of world.zones) {
      if (z.kind !== 'conductor_track') continue;
      drawTrain(ctx, z, tuning, this.isEnemy(z.ownerId));
      const nose = trainNose(z, tuning);
      if (nose) juice.trainFx(nose.x, nose.y, nose.angle, dt);
    }
    if (local.preview) this.things.drawPreview(local.preview);
    const you = world.fighters.find((f) => f.id === local.playerId);
    if (you && you.vars.hand > 0) drawCurves(ctx, at.get(you.id)!, local.aim ?? { x: you.aimX, y: you.aimY }, tuning, this.clock);
    if (you && you.vars.vanishT > 0) drawSmokeSpot(ctx, you, tuning, local.aim ?? { x: you.aimX, y: you.aimY }, this.clock);
    else if (you && you.hp > 0) this.fighters.drawReadiness(at.get(you.id)!);
    juice.drawParticles(ctx, dt);
    ctx.save();
    ctx.translate(view.snap(view.camX), view.snap(view.camY));
    this.drawHurtEdge(view.shown);
    ctx.restore();
    juice.drawNumbers(ctx, dt, tuning.visuals);
    juice.drawRally(ctx, view.camX);
    if (size > view.shown) for (const f of world.fighters) if (f.hp > 0 && f.id !== this.localId) drawArrow(ctx, at.get(f.id)!, { x: view.camX, y: view.camY, size: view.shown }, f.name, this.isEnemy(f.id) ? ENEMY : BLUE);
    ctx.restore();

    // ---- Screen space (HUD) ----
    this.updateHpTrails(world, tuning, dt);
    drawHud(ctx, world, hud, { trailHp: (id) => this.hpWas(id), juice, clock: this.clock, localId: this.localId, looks: this.looks, cam: { x: view.camX, y: view.camY } });
    if (you && isStunned(you)) drawStunEdge(ctx, you, -view.offsetX / view.scale, -view.offsetY / view.scale, SCREEN_W + (2 * view.offsetX) / view.scale, SCREEN_H + (2 * view.offsetY) / view.scale, this.clock);
    if (showing <= 0) drawBigText(ctx, world, hud, juice);
    else if (this.intro && drawIntro(ctx, this.intro, tuning.match.intro - showing, this.clock, tuning.match.intro, { x: view.offsetX / view.scale, y: view.offsetY / view.scale })) juice.shake(16);

    if (crosshair) {
      if (you?.placing) this.crosshair.drawPlacing(you, crosshair);
      else this.crosshair.draw(crosshair);
      this.crosshair.drawBars(tuning, you, crosshair, alpha);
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

  /** A round begins: entrances. The match is won: remember when. */
  private watchPhase(world: World, intro: boolean): void {
    const phase = intro ? 'intro' : (world.match?.phase ?? '');
    if (phase === this.lastPhase) return;
    this.lastPhase = phase;
    if (phase === 'countdown') this.fighters.enter(world);
    if (phase === 'fight') this.fighters.begin();
    if (phase === 'roundOver') this.fighters.won();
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

  /** Does this belong to the other side? */
  isEnemy(ownerId: number): boolean {
    return ownerId !== 0 && !this.team.has(ownerId); // (0 = the arena's own)
  }

  hpWas(id: number): number {
    return this.hpTrails.get(id)?.hp ?? 0;
  }
  get top(): number {
    return this.view.camY;
  }

  /** The white chunk on an HP bar waits briefly, then shrinks down to the real HP. */
  private updateHpTrails(world: World, tuning: Tuning, dt: number): void {
    for (const f of world.fighters) {
      let trail = this.hpTrails.get(f.id);
      if (!trail) this.hpTrails.set(f.id, (trail = { hp: f.hp, hold: 0 }));
      if (f.hp >= trail.hp) {
        trail.hp = f.hp; // healed: no trail
        continue;
      }
      trail.hold += dt;
      if (trail.hold >= tuning.visuals.hpTrailDelay) trail.hp = Math.max(f.hp, trail.hp - tuning.visuals.hpTrailSpeed * dt);
    }
  }
}
