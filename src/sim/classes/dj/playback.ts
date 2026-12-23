/**
 * DJ - V - Playback (instant, misc)
 * Your last few throws were recorded. Every speaker now plays them back, in the exact rhythm you
 * threw them, aimed wherever your crosshair is while it plays. More speakers = more records.
 * Needs a speaker, and something to play back (otherwise it fizzles and costs nothing).
 * How it's stored: rec0.. = when you threw your last records, play0.. = when each one plays back.
 * Numbers: tuning.dj.playback
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { isBuilt } from '../../placeables.ts';
import { emitSound } from '../../events.ts';
import { blast } from './vinyl.ts';
import { ownSpeakers } from './speaker.ts';

export const playback: AbilityDef = {
  id: 'dj_playback',
  name: 'Playback',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_dj_playback',
  cooldown: (t) => t.dj.playback.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    const p = tuning.dj.playback;
    const speakers = ownSpeakers(world, f.id).filter((s) => isBuilt(s, tuning));

    // Playing: is it time for the next record?
    for (let i = 0; i < p.records; i++) {
      const at = f.vars['play' + i];
      if (!at || world.time < at) continue;
      f.vars['play' + i] = 0;
      for (const s of speakers) {
        blast(world, tuning, f.id, s, f.aimX, f.aimY, tuning.dj.vinyl.damage * p.damageMult);
        s.timer = 0.15;
      }
      if (speakers.length) emitSound(world, 'record_amp', speakers[0].x, speakers[0].y);
    }

    if (!pressed || !isReady(f, slot)) return;
    const throws: number[] = []; // oldest first
    for (let i = p.records - 1; i >= 0; i--) if (f.vars['rec' + i] > 0) throws.push(f.vars['rec' + i]);
    if (!speakers.length || !throws.length) {
      emitSound(world, 'fizzle', f.x, f.y);
      return;
    }
    let at = world.time + p.delay;
    throws.forEach((time, i) => {
      if (i > 0) at += Math.min(p.maxGap, time - throws[i - 1]); // long silences are cut short
      f.vars['play' + i] = at;
    });
    f.vars.playUntil = at;
    startCooldown(world, f, slot, p.cooldown);
    emitSound(world, 'playback', f.x, f.y);
  },
};
