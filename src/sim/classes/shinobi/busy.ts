/** His hands are full: the sword is out, the sickle is swinging, or he isn't even there. */
import type { Fighter } from '../../types.ts';

export const busy = (f: Fighter): boolean => f.vars.bladeT > 0 || f.vars.kamaT > 0 || f.vars.hookId > 0 || f.vars.vanishT > 0;
