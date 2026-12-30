/** Drawing the Shinobi's extras: his sickle and chain, the sword, and where he'll step out of the smoke. (Rules: sim/classes/shinobi/.) */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter } from '../sim/types.ts';
import { smokeSpot } from '../sim/classes/shinobi/smoke.ts';
import { getSprite, type Sprite } from './sprites.ts';
import { pixelRing, snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;
const INK = '#0b0b0e';
export const LIME = '#c6f000';

/** The sickle on its chain. With someone on it (`hooked` = where they are) the chain goes to them instead. */
export function drawSickle(ctx: Ctx, f: Fighter, at: Pos, tuning: Tuning, color: string, hooked?: Pos): void {
  const v = f.vars;
  if (!(v.kamaT > 0) && !hooked) return;
  const k = tuning.shinobi.kusarigama;
  const winding = v.kamaT > k.swingTime ? (v.kamaT - k.swingTime) / Math.max(0.01, k.windup) : 0; // 1 -> 0 while it's thrown out
  // Winding up: he whirls it round, further and further out, ending where the swing starts.
  const a = hooked ? Math.atan2(hooked.y - at.y, hooked.x - at.x) : v.kamaA - v.kamaDir * winding * Math.PI * 3;
  const reach = hooked ? Math.hypot(hooked.x - at.x, hooked.y - at.y) - 8 : k.reach * (winding ? 0.25 + (1 - winding) * 0.35 : 1);
  // Where it has just been: a crescent that gets thinner.
  if (!winding) {
    ctx.fillStyle = color;
    for (let i = 0; i < 110; i++) {
      const b = a - v.kamaDir * i * 0.016;
      const thick = Math.max(1, Math.round((1 - i / 110) * 6));
      for (let r = 0; r < thick; r++) ctx.fillRect(snap(at.x + Math.cos(b) * (reach - r * P)), snap(at.y + Math.sin(b) * (reach - r * P)), P, P);
    }
  }
  for (let d = 18, i = 0; d < reach; d += P * 2, i++) {
    const [x, y] = [snap(at.x + Math.cos(a) * d), snap(at.y + 4 + Math.sin(a) * d)];
    ctx.fillStyle = INK;
    ctx.fillRect(x - P, y - P, P * 3, P * 3);
    ctx.fillStyle = i % 2 ? '#ffffff' : '#a8b4cc';
    ctx.fillRect(x, y, P, P);
  }
  turned(ctx, getSprite('shinobi_kama'), at.x + Math.cos(a) * reach, at.y + 4 + Math.sin(a) * reach, a, v.kamaDir < 0);
}

/** His stars that are stuck in someone (shuriken.ts): where, from their middle, and how each is turned. */
export function stuckStars(f: Fighter): { x: number; y: number; turn: number }[] {
  return [[-15, 9, 0.3], [14, -3, 0.8], [3, 21, 0.1], [-13, -13, 1.1], [18, 16, 0.5]].slice(0, f.vars.stars || 0).map(([x, y, turn]) => ({ x, y, turn }));
}

/** The sword: held out in front, and wherever something just hit it, a quick slash. */
export function drawBlade(ctx: Ctx, f: Fighter, at: Pos, aim: number, clock: number): void {
  const v = f.vars;
  if (!(v.bladeT > 0) || (v.bladeT < 0.35 && Math.floor(clock * 16) % 2)) return; // (it flickers when it's almost over)
  const hit = v.bladeHitT < 0.12 ? 1 - v.bladeHitT / 0.12 : 0;
  const a = aim + (hit ? 1.5 - hit * 3 : Math.sin(clock * 9) * 0.35 - 0.6);
  if (hit) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 70; i++) {
      const b = a - i * 0.03;
      const thick = Math.round((1 - i / 70) * 6);
      for (let r = 0; r < thick; r++) ctx.fillRect(snap(at.x + Math.cos(b) * (84 - r * P)), snap(at.y + Math.sin(b) * (84 - r * P)), P, P);
    }
  }
  const s = getSprite('shinobi_sword');
  const h = s.size * s.aspect;
  ctx.save();
  ctx.translate(at.x, at.y + 8);
  ctx.rotate(a);
  ctx.drawImage(s.image, 12, -h / 2, s.size, h);
  ctx.restore();
}

/** Only for the one who threw it: where the crosshair will bring him back. */
export function drawSmokeSpot(ctx: Ctx, f: Fighter, tuning: Tuning, aim: Pos, clock: number): void {
  const p = f.vars.smokeSet ? { x: f.vars.smokeX, y: f.vars.smokeY } : smokeSpot(tuning, f, aim.x, aim.y);
  pixelRing(ctx, p.x, p.y, 27 + (Math.floor(clock * 10) % 2) * P, INK, 2, 2);
  pixelRing(ctx, p.x, p.y, 27 + (Math.floor(clock * 10) % 2) * P, LIME, 1, 2);
}

function turned(ctx: Ctx, s: Sprite, x: number, y: number, a: number, flip: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  if (flip) ctx.scale(1, -1);
  ctx.drawImage(s.image, -s.size / 2, (-s.size * s.aspect) / 2, s.size, s.size * s.aspect);
  ctx.restore();
}
