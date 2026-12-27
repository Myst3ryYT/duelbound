/**
 * DEALER - C - Reshuffle (instant, projectile)
 * Every ace lying on the floor flies back to him, and sticks in anyone in between. So a miss is never
 * wasted: get them between you and your cards. Without any cards on the floor nothing happens.
 * Numbers: tuning.dealer.reshuffle
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';
import { FLOOR_CARD } from './aces.ts';

export const reshuffle: AbilityDef = {
  id: 'dealer_reshuffle',
  name: 'Reshuffle',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_dealer_reshuffle',
  cooldown: (t) => t.dealer.reshuffle.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot)) return;
    const r = tuning.dealer.reshuffle;
    const cards = world.zones.filter((z) => z.kind === FLOOR_CARD && z.ownerId === f.id);
    if (!cards.length) return emitSound(world, 'fizzle', f.x, f.y);
    world.zones = world.zones.filter((z) => !cards.includes(z));
    for (const z of cards)
      spawnProjectile(world, tuning, {
        ownerId: f.id,
        kind: 'dealer_ace',
        behavior: 'aceBack', // (they home in on him: updateAces)
        x: z.x,
        y: z.y,
        angle: DMath.atan2(f.y - z.y, f.x - z.x),
        speed: r.speed,
        radius: tuning.dealer.ace.size,
        damage: r.damage,
        life: 2.5,
        physics: tuning.dealer.ace.physics,
      });
    startCooldown(world, f, slot, r.cooldown);
    emitSound(world, 'card_shuffle', f.x, f.y);
  },
};
