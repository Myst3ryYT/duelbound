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

  /** Small bars around the crosshair for the local player's class (ammo, charges, a resource...). */
  drawBars(tuning: Tuning, me: Fighter | undefined, at: Pos, alpha: number): void {
    const { ctx } = this;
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
    const fill = Math.max(0, Math.min(1, bar.fill + (bar.rate ?? 0) * alpha * stepTime(tuning)));
    pip(at.x - 30, at.y + 28, 60, 6, '#4a4a55');
    ctx.fillStyle = bar.color;
    ctx.fillRect(at.x - 30, at.y + 28, 60 * fill, 6);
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
