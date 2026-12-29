/**
 * The list of playable classes. To add a class: make a folder like ./fencer/,
 * then add it to CLASSES below, and to config/classIds.ts to put it in the menus.
 */
import type { ClassDef, LandHook, ObjectKindDef, PlaceableKindDef, ProjectileHook, ZoneKindDef } from '../abilities.ts';
import { CLASS_IDS } from '../../config/classIds.ts';
import { SHERIFF } from './sheriff/index.ts';
import { REFRACTOR } from './refractor/index.ts';
import { BUILDER } from './builder/index.ts';
import { FROG } from './frog/index.ts';
import { CONDUCTOR } from './conductor/index.ts';
import { SLUGGER } from './slugger/index.ts';
import { FENCER } from './fencer/index.ts';
import { DEALER } from './dealer/index.ts';
import { SHINOBI } from './shinobi/index.ts';
import { SHIFTER } from './shifter/index.ts';
import { PROP_KINDS } from '../props.ts';
import { pillarKind, pitZone, risingZone } from '../stage.ts';

export const CLASSES: Record<string, ClassDef> = {
  sheriff: SHERIFF,
  refractor: REFRACTOR,
  builder: BUILDER,
  conductor: CONDUCTOR,
  slugger: SLUGGER,
  fencer: FENCER,
  dealer: DEALER,
  shinobi: SHINOBI,
  shifter: SHIFTER,
  frog: FROG,
};

/** Class ids in menu order. */
export const CLASS_ORDER: string[] = [...CLASS_IDS];

export function getClass(id: string): ClassDef | undefined {
  return CLASSES[id];
}

export function getPlaceableKind(kind: string): PlaceableKindDef | undefined {
  if (kind === pillarKind.kind) return pillarKind; // (the arena's own)
  for (const c of Object.values(CLASSES)) {
    const k = c.placeables?.find((p) => p.kind === kind);
    if (k) return k;
  }
  return undefined;
}

export function getObjectKind(kind: string): ObjectKindDef | undefined {
  const own = PROP_KINDS.find((o) => o.kind === kind); // (the arena's own)
  if (own) return own;
  for (const c of Object.values(CLASSES)) {
    const k = c.objects?.find((o) => o.kind === kind);
    if (k) return k;
  }
  return undefined;
}

export function getZoneKind(kind: string): ZoneKindDef | undefined {
  if (kind === pitZone.kind) return pitZone; // (the arena's own)
  if (kind === risingZone.kind) return risingZone;
  for (const c of Object.values(CLASSES)) {
    const k = c.zones?.find((z) => z.kind === kind);
    if (k) return k;
  }
  return undefined;
}

const ZONE_KINDS = Object.values(CLASSES).flatMap((c) => c.zones ?? []);

/** Every registered zone kind (for their `always` hooks). */
export function allZoneKinds(): ZoneKindDef[] {
  return ZONE_KINDS;
}

export function getLandHook(behavior: string): LandHook | undefined {
  if (!behavior) return undefined;
  for (const c of Object.values(CLASSES)) if (c.landHooks?.[behavior]) return c.landHooks[behavior];
  return undefined;
}

export function getProjectileHook(behavior: string): ProjectileHook | undefined {
  if (!behavior) return undefined;
  for (const c of Object.values(CLASSES)) {
    const h = c.projectileHooks?.[behavior];
    if (h) return h;
  }
  return undefined;
}
