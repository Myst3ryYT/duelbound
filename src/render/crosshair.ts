/** The crosshair, and what's around it: ammo, charges, and the brackets while you're placing something. */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter } from '../sim/types.ts';
import { BLUE } from '../config/palette.ts';
import { stepTime } from '../sim/math.ts';
import { abilityNow } from '../sim/abilities.ts';
import { getClass } from '../sim/classes/registry.ts';
import { COMFORT } from '../platform/comfort.ts';
import { ENEMY, INK, Painter, type Pos } from './painter.ts';
import { findSprite, getSprite } from './sprites.ts';
import { drawDial } from './tech.ts';

export class CrosshairPainter extends Painter {
  /** The crosshair jumps apart when you fire and shows an X when you hit something. */
  draw(at: Pos): void {
    const { ctx } = this;
    const img = getSprite('crosshair').image;
    const u = COMFORT.crosshair; // screen pixels per crosshair pixel
    const k = Math.round((this.juice.recoil.get(this.scene.localId) ?? 0) * 3) * u;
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

  /** Around the crosshair, for the local player's class: ammo at the bottom, stored uses at the top, what's charging up at the right. */
  drawBars(tuning: Tuning, me: Fighter | undefined, at: Pos, alpha: number): void {
    const { ctx } = this;
    const cls = me && getClass(me.classId);
    if (!me || !cls) return;
    const r = 22 + COMFORT.crosshair * 6; // (clear of the crosshair, whatever size that is)
    ctx.save();
    ctx.translate(at.x, at.y);

    // Ammo: bullets you can count, or one line if there are lots. It runs out from right to left.
    const ammo = cls.ammo?.(me, tuning);
    if (ammo) {
      const have = ammo.reloading ? 1 - me.cooldowns.primary / (me.cooldownTotals.primary || 1) : ammo.current / ammo.max;
      const parts = ammo.max > 12 ? 1 : ammo.max;
      ctx.save();
      ctx.scale(-1, 1); // (angles go clockwise: this makes it start at the left)
      drawDial(ctx, r, Math.PI / 2, 0.95, parts, have * parts, ammo.reloading ? '#a8a8b4' : ammo.current / ammo.max <= 0.2 ? ENEMY : BLUE);
      ctx.restore();
    }

    // Stored uses of one ability (mirrors, tracks...), and the next one coming back.
    const slot = cls.crosshairCharges;
    if (slot && me.chargeMax[slot] > 0) {
      const max = me.chargeMax[slot];
      const have = me.charges[slot];
      const back = have < max && me.cooldownTotals[slot] > 0 ? 1 - me.cooldowns[slot] / me.cooldownTotals[slot] : 0;
      const half = 0.3 * max;
      drawDial(ctx, r, -Math.PI / 2, half, max, have + back, '#a8a8b4');
      if (have > 0) drawDial(ctx, r, -Math.PI / 2, half, max, have, '#ffffff');
    }

    // Charging up. (It grows smoothly between ticks.)
    const bar = cls.crosshairBar?.(me, tuning);
    if (bar) drawDial(ctx, r + 9, 0, 0.8, 1, bar.fill + (bar.rate ?? 0) * alpha * stepTime(tuning), bar.color);
    ctx.restore();
  }

  /**
   * Crosshair while in placing mode (mirrors, walls...): a corner-bracket "build" reticle
   * with the ability's icon, so it's obvious you won't shoot.
   */
  drawPlacing(me: Fighter, at: Pos): void {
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
}
