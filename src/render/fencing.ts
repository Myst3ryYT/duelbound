/** Drawing the Fencer's extras: the lane of a lunge, the streak it leaves, and the dagger stuck in someone. (Rules: sim/classes/fencer/.) */
import { ART_PIXEL } from '../config/assets.ts';
import { PINK } from '../config/palette.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, World } from '../sim/types.ts';
import { lungePlan } from '../sim/classes/fencer/lunge.ts';
import { pixelRing, snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;

/** He's drawing back: chevrons down the lane he'll come through, as far as he'd get right now. Solid once it's full. */
export function drawLane(ctx: Ctx, world: World, tuning: Tuning, f: Fighter, at: Pos, aim: Pos | null, color: string, clock: number): void {
  const plan = lungePlan(world, tuning, f, aim ? Math.atan2(aim.y - at.y, aim.x - at.x) : f.aimAngle);
  const full = f.vars.lungeT >= tuning.fencer.lunge.chargeTime;
  const [dx, dy] = [Math.cos(plan.angle), Math.sin(plan.angle)];
  ctx.fillStyle = color;
  ctx.globalAlpha = full ? 0.95 : 0.7;
  const dot = (along: number, across: number, s: number) => ctx.fillRect(snap(at.x + dx * along - dy * across) - s / 2, snap(at.y + dy * along + dx * across) - s / 2, s, s);
  for (let d = f.radius + 10; d < plan.reach; d += P * 3) {
    dot(d, f.radius, P);
    dot(d, -f.radius, P);
  }
  for (let d = f.radius + 14 + ((clock * (full ? 420 : 200)) % 48); d < plan.reach; d += 48) for (let i = -3; i <= 3; i++) dot(d - Math.abs(i) * 5, i * 5, full ? P * 2 : P);
  for (let i = -5; i <= 5; i++) dot(plan.reach - Math.abs(i) * 3, i * 5, P * 2); // where he'd end up
  ctx.globalAlpha = 1;
}

/** On his way there or back: a straight white cut through the air, with his colour along both sides. */
export function drawThrust(ctx: Ctx, f: Fighter, at: Pos, color: string): void {
  const v = f.vars;
  const back = v.lungeBack > 0;
  if (!back && !(v.lungeGo > 0) && !(v.lungeFake > 0)) return; // (a feint looks the same)
  const from = { x: v.lungeX, y: v.lungeY };
  const to = back ? { x: v.lungeBX, y: v.lungeBY } : at;
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const [dx, dy] = [(to.x - from.x) / len, (to.y - from.y) / len];
  for (const [c, extra] of [[color, P * 2], ['#ffffff', 0]] as const) {
    ctx.fillStyle = c;
    for (let d = 0; d < len; d += P) {
      const w = Math.ceil((d / len) * (back ? 2 : 4)) * P + extra; // it gets wider towards him
      ctx.fillRect(snap(from.x + dx * d) - w / 2, snap(from.y + dy * d) - w / 2, w, w);
    }
  }
}

/** His next lunge is charged already (after a perfect sidestep). */
export function drawRiposte(ctx: Ctx, f: Fighter, at: Pos, clock: number): void {
  if (f.vars.riposteT > 0) pixelRing(ctx, at.x, at.y, f.radius + 14 + (Math.floor(clock * 10) % 2) * P, PINK, 1, 2);
}
