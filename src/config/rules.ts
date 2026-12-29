/**
 * ============================================================================
 *  DUELBOUND - MATCH RULES (friendly matches, and the admins' test lab)
 * ============================================================================
 *  A set of rules is just a list of changed numbers from tuning.ts: { 'player.maxHp': 750, ... }.
 *  The host's rules travel to the other player along with the rest of the numbers, so any number
 *  in tuning.ts can become a rule: add it to OPTIONS.
 */
import { TUNING, type Tuning } from './tuning.ts';
import { CLASS_IDS } from './classIds.ts';

export type Rules = Record<string, number>;

/** One row of the rules panel. The first choice that matches tuning.ts is the normal game. */
export interface Option {
  path: string;
  name: string;
  choices: [value: number, label: string][];
}

const times = (...values: number[]): [number, string][] => values.map((v) => [v, `${v}x`]);
const onOff: [number, string][] = [[1, 'On'], [0, 'Off']];

export const OPTIONS: Option[] = [
  { path: 'match.roundsToWin', name: 'Rounds to win', choices: [[1, '1'], [2, '2'], [3, '3'], [5, '5']] },
  { path: 'match.roundTime', name: 'Round time', choices: [[30, '30 s'], [60, '60 s'], [90, '90 s'], [180, '3 min']] },
  { path: 'player.maxHp', name: 'Health', choices: [[1, '1 hp'], [250, '250'], [500, '500'], [750, '750'], [1000, '1000']] },
  { path: 'rules.damage', name: 'Damage', choices: times(0.5, 1, 1.5, 2, 3) },
  { path: 'rules.cooldowns', name: 'Cooldowns', choices: times(0.25, 0.5, 1, 1.5, 2) },
  { path: 'player.moveSpeed', name: 'Walking', choices: [[210, 'Slow'], [300, 'Normal'], [390, 'Fast'], [480, 'Silly']] },
  { path: 'player.dashCooldown', name: 'Dash every', choices: [[0.4, '0.4 s'], [0.8, '0.8 s'], [1.5, '1.5 s'], [3, '3 s'], [6, '6 s']] },
  { path: 'rules.kick', name: 'Kick', choices: onOff },
  { path: 'rules.parry', name: 'Parry', choices: onOff },
  { path: 'rules.stage', name: 'Map events', choices: onOff },
  { path: 'rules.props', name: 'Crates and barrels', choices: onOff },
];

export const ABILITY_SLOTS = ['primary', 'secondary', 'ability1', 'ability2', 'mobility'] as const;
export type AbilitySlot = (typeof ABILITY_SLOTS)[number];
export const allowPath = (classId: string, slot: AbilitySlot): string => `allow.${classId}.${slot}`;

/** Switch these abilities off. */
const without = (off: Partial<Record<(typeof CLASS_IDS)[number], AbilitySlot[]>>): Rules =>
  Object.fromEntries(Object.entries(off).flatMap(([id, slots]) => slots!.map((s) => [allowPath(id, s), 0])));
const everyone = (...slots: AbilitySlot[]): Rules => without(Object.fromEntries(CLASS_IDS.map((id) => [id, slots])));

export const PRESETS: { name: string; about: string; rules: Rules }[] = [
  { name: 'Normal', about: 'The game as it is.', rules: {} },
  {
    name: 'One fewer',
    about: 'Everyone loses the ability that overlaps most with the rest of their kit.',
    rules: without({ sheriff: ['ability1'], refractor: ['ability2'], builder: ['ability1'], conductor: ['secondary'], slugger: ['ability1'], fencer: ['ability1'], dealer: ['secondary'], shinobi: ['ability1'], shifter: ['ability1'] }),
  },
  { name: 'Weapons only', about: 'Left click, dash, kick and parry. That is all.', rules: everyone('secondary', 'ability1', 'ability2') },
  { name: 'Glass cannon', about: 'Everything hurts three times as much.', rules: { 'rules.damage': 3, 'match.roundsToWin': 3 } },
  { name: 'Overclocked', about: 'Abilities come back four times as fast.', rules: { 'rules.cooldowns': 0.25, 'player.maxHp': 1000 } },
  { name: 'One hit', about: 'One health. First to five.', rules: { 'player.maxHp': 1, 'match.roundsToWin': 5 } },
];

function numberAt(obj: object, path: string): number | undefined {
  let o: unknown = obj;
  for (const k of path.split('.')) o = (o as Record<string, unknown> | undefined)?.[k];
  return typeof o === 'number' ? o : undefined;
}

/** The value of something under these rules. */
export const ruleValue = (rules: Rules, path: string): number => rules[path] ?? numberAt(TUNING, path) ?? 0;

/** The same rules with one number changed (back to normal = no longer in the list). */
export function withRule(rules: Rules, path: string, value: number): Rules {
  const { [path]: _, ...rest } = rules;
  return value === numberAt(TUNING, path) ? rest : { ...rest, [path]: value };
}

export const sameRules = (a: Rules, b: Rules): boolean => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);

/** Write the rules into a set of numbers. Returns the values they replaced, so they can be put back. */
export function applyRules(tuning: Tuning, rules: Rules): Rules {
  const old: Rules = {};
  for (const [path, value] of Object.entries(rules)) {
    const was = numberAt(tuning, path);
    if (was === undefined || !Number.isFinite(value)) continue; // (not a number of ours)
    const keys = path.split('.');
    const last = keys.pop()!;
    let o = tuning as unknown as Record<string, unknown>;
    for (const k of keys) o = o[k] as Record<string, unknown>;
    o[last] = value;
    old[path] = was;
  }
  return old;
}

/** Keep only real rules with sensible values (they may come from someone else, or an old save). */
export function cleanRules(rules: unknown): Rules {
  const out: Rules = {};
  for (const o of OPTIONS) {
    const v = (rules as Rules | null)?.[o.path];
    if (o.choices.some(([c]) => c === v) && v !== numberAt(TUNING, o.path)) out[o.path] = v!;
  }
  for (const id of CLASS_IDS) for (const s of ABILITY_SLOTS) if ((rules as Rules | null)?.[allowPath(id, s)] === 0) out[allowPath(id, s)] = 0;
  return out;
}

/** In words, for the lobby: "Damage 2x", "3 abilities off". Empty = the normal game. */
export function ruleWords(rules: Rules): string[] {
  const preset = PRESETS.find((p) => sameRules(p.rules, rules));
  if (preset) return Object.keys(rules).length ? [preset.name] : [];
  const words = OPTIONS.filter((o) => o.path in rules).map((o) => `${o.name} ${o.choices.find(([v]) => v === rules[o.path])?.[1] ?? rules[o.path]}`);
  const off = Object.keys(rules).filter((k) => k.startsWith('allow.')).length;
  if (off) words.push(`${off} ${off === 1 ? 'ability' : 'abilities'} off`);
  return words;
}
