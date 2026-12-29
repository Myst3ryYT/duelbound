/** Drawing the Fencer's lunge: the streak a lunge leaves. (Rules: sim/classes/fencer/.) */
import { ART_PIXEL } from '../config/assets.ts';
import type { Fighter } from '../sim/types.ts';
import { snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;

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
