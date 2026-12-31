/** Drawing everything in the arena that isn't a fighter: shots, ropes, furniture, walls, mirrors, cards, and ghosts of what's about to be built. */
import type { Tuning } from '../config/tuning.ts';
import type { PhysObject, Placeable, Projectile, World, Zone } from '../sim/types.ts';
import { BLUE, PINK } from '../config/palette.ts';
import type { PlacementPreview } from '../sim/abilities.ts';
import { HOLE_CARD } from '../sim/classes/dealer/holeCard.ts';
import { BAMBOO, SKIN } from '../sim/classes/shifter/names.ts';
import { PILLAR } from '../sim/stage.ts';
import { drawGauge } from './tech.ts';
import { ENEMY, INK, P, Painter, type Pos } from './painter.ts';
import { pixelDisc, pixelRing, snap } from './pixels.ts';
import { drawRails } from './railway.ts';
import { LIME } from './shinobi.ts';
import { findSprite, getSprite, outlineOf, type Sprite } from './sprites.ts';
import { drawPillar } from './stage.ts';

/** A fading line left behind a fast projectile (looks only). */
interface Trail {
  points: { x: number; y: number; t: number }[];
  life: number; // seconds each point stays visible
  color: string;
  alive: boolean; // the projectile still exists
}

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
  frog_belch: '#a8d05a',
  frog_glob: '#7ad05a',
};

export class ThingPainter extends Painter {
  private born = new Map<number, number>(); // when each structure / object was first drawn, for its build animation
  private trails = new Map<number, Trail>();

  reset(): void {
    this.born.clear();
    this.trails.clear();
  }

  /** A shot bounced: its trail gets a corner. */
  bounced(id: number, x: number, y: number): void {
    this.trails.get(id)?.points.push({ x, y, t: this.clock });
  }

  /** The lines behind the fastest shots. */
  drawTrailsOf(world: World): void {
    this.updateTrails(world);
    this.drawTrails();
  }

  /** Lasso ropes and chains: from the thrower to the flying loop, or to whoever is being dragged. */
  drawRopes(world: World, at: Map<number, Pos>, pos: (id: number, x: number, y: number) => Pos): void {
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

  drawProjectile(p: Projectile, x: number, y: number): void {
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

  drawObject(o: PhysObject, x: number, y: number, tuning: Tuning): void {
    const { ctx } = this;
    const enemy = o.ownerId > 0 && this.isEnemy(o.ownerId);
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
      const hot = (ball ? speed > 1000 : o.power > 1) ? (enemy ? ENEMY : ball ? '#ffffff' : PINK) : ''; // kicked back, or a really fast ball: a bright comet tail
      for (let i = ball ? Math.min(8, Math.floor(speed / 220)) : hot ? 5 : 3; i >= 1; i--) this.drawSprite(sprite, x - (o.vx / speed) * i * 26, y - (o.vy / speed) * i * 26, turn - i * 0.4, (hot ? 0.75 : 0.3) / i, enemy, !!hot, scale, hot);
    }
    const blink = o.life < 1.5 && Math.floor(o.life * 10) % 2; // about to fall apart
    // Rolling things turn; standing furniture stays square to the arena.
    this.drawSprite(sprite, x, y - (o.kind === 'sheriff_bramble' ? Math.abs(Math.sin(o.spin * 1.5)) * Math.min(12, speed * 0.03) : 0), turn, blink ? 0.45 : 1, enemy, false, scale, sport ? INK : '');
    if (o.maxHp > 0 && o.hp < o.maxHp) drawGauge(ctx, x, y - o.radius - 9, o.hp / o.maxHp, enemy ? ENEMY : BLUE);
  }

  /**
   * A card on the floor: an ace that missed (it lies there any old way), or the face-down one you don't want to step on.
   * See-through, so it's plain that they lie on the floor and you can walk over them.
   */
  drawCard(z: Zone, tuning: Tuning): void {
    const enemy = this.isEnemy(z.ownerId);
    const hole = z.kind === HOLE_CARD;
    const settling = hole && z.maxLife - z.life < tuning.dealer.hole.settle;
    const blink = (z.life < 1.2 || settling) && Math.floor(z.life * 12) % 2;
    this.drawSprite(getSprite(hole ? 'dealer_hole' : 'dealer_ace'), z.x, z.y, hole ? 0 : z.id * 2.4, blink ? 0.25 : 0.55, enemy);
    if (hole && !settling) pixelRing(this.ctx, z.x, z.y, z.radius + 8, enemy ? ENEMY : INK, 1, 2);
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

  drawPlaceable(p: Placeable, tuning: Tuning, phased: boolean): void {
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
      if (p.hp < p.maxHp) drawGauge(ctx, p.x, p.y - 21, p.hp / p.maxHp, enemy ? ENEMY : BLUE);
      return;
    }
    if (p.kind === BAMBOO || p.kind === SKIN) {
      // Standing on the floor, its foot where it blocks.
      if (!sprite) return;
      pixelDisc(ctx, p.x, p.y + p.radius * 0.8, p.radius * 1.2, 9, 'rgba(11,11,14,0.3)');
      const top = snap(p.y + p.radius - (sprite.size * sprite.aspect) / 2);
      if (built < 1) this.drawUnbuilt(sprite, p.x, top, built, enemy);
      else this.drawSprite(sprite, p.x, top, 0, p.breakT < 1.5 && Math.floor(p.breakT * 10) % 2 ? 0.45 : 1, enemy, false, undefined, INK);
      if (p.hp < p.maxHp) drawGauge(ctx, p.x, top - (sprite.size * sprite.aspect) / 2 - 7, p.hp / p.maxHp, enemy ? ENEMY : BLUE);
      return;
    }
    // A crystal: it hovers a little over its shadow, and blinks before it goes.
    pixelDisc(ctx, p.x, p.y + 28, p.radius * 0.9, 8, 'rgba(11,11,14,0.3)');
    const y = p.y - 6 - (Math.floor(this.clock * 2 + p.id) % 2) * P;
    if (sprite && built < 1) this.drawUnbuilt(sprite, p.x, y, built, enemy);
    else if (sprite) this.drawSprite(sprite, p.x, y, p.angle, p.breakT >= 0 && p.breakT < 1.5 && Math.floor(p.breakT * 10) % 2 ? 0.45 : 1, enemy, false, undefined, INK);
    if (p.hp < p.maxHp) drawGauge(ctx, p.x, p.y - p.radius - 19, p.hp / p.maxHp, enemy ? ENEMY : BLUE);
  }

  /**
   * Ghost of something about to be built. Ours: solid if it fits, red if not. Theirs: always red and
   * see-through, blinking, so you can tell it isn't there yet.
   */
  drawPreview(pv: PlacementPreview, enemy = false): void {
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

  /** A slime puddle: flat, fading out at the end. Enemy puddles get a red rim. */
  drawPuddle(z: Zone): void {
    this.ctx.globalAlpha = 0.45 * Math.min(1, z.life / 0.6);
    pixelDisc(this.ctx, z.x, z.y, z.radius, z.radius, '#6ac04a');
    if (this.isEnemy(z.ownerId)) pixelRing(this.ctx, z.x, z.y, z.radius, ENEMY);
    this.ctx.globalAlpha = 1;
  }
}
