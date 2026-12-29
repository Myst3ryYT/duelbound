/**
 * Sound effects. Each sound in config/assets.ts plays public/sfx/<file> if that file exists.
 * Otherwise it's made on the spot from the recipe below: a few layered tones and bursts of noise.
 * Every play is pitched slightly differently, so repeated shots don't sound robotic, and comes from the
 * left or right depending on where in the arena it happened.
 */
import { SOUNDS, type SoundId } from '../config/assets.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';

/** One layer of a sound. Tone: a wave sliding between two pitches. Noise: hiss through a sliding filter. */
type Layer = { wave: OscillatorType | 'noise' | 'rumble'; from: number; to: number; dur: number; vol: number; at: number };

const tone = (wave: OscillatorType, from: number, to: number, dur: number, vol: number, at = 0): Layer => ({ wave, from, to, dur, vol, at });
const noise = (from: number, to: number, dur: number, vol: number, at = 0): Layer => ({ wave: 'noise', from, to, dur, vol, at }); // hiss, crack
const rumble = (from: number, to: number, dur: number, vol: number, at = 0): Layer => ({ wave: 'rumble', from, to, dur, vol, at }); // low thud, boom
const tune = (wave: OscillatorType, notes: number[], step: number, vol: number): Layer[] => notes.map((n, i) => tone(wave, n, n, step * 1.6, vol, i * step));

/** Recipes. from/to = pitch in Hz, dur = seconds, vol = 0..1, at = starts this much later. */
const RECIPES: Record<SoundId, Layer[]> = {
  // hits
  hit: [tone('square', 420, 110, 0.07, 0.22), noise(3200, 700, 0.06, 0.28)],
  big_hit: [rumble(420, 60, 0.26, 0.9), tone('square', 190, 45, 0.18, 0.35), noise(5000, 500, 0.12, 0.4)],
  ko: [rumble(700, 40, 0.9, 1), tone('sawtooth', 320, 30, 0.7, 0.4), noise(7000, 200, 0.5, 0.5), tone('square', 90, 40, 0.5, 0.4, 0.12)],
  rail_spark: [noise(8600, 3000, 0.28, 0.42), tone('sawtooth', 1900, 500, 0.2, 0.12)],
  rail_zap: [noise(6200, 1400, 0.16, 0.6), tone('sawtooth', 700, 90, 0.18, 0.26), rumble(400, 80, 0.12, 0.6)],
  bounce: [tone('square', 1500, 900, 0.04, 0.12)],
  structure_destroyed: [rumble(500, 80, 0.25, 0.6), noise(2400, 300, 0.22, 0.4), tone('square', 180, 60, 0.12, 0.2)],
  // the block
  guard_up: [noise(900, 2600, 0.07, 0.16), tone('triangle', 300, 520, 0.07, 0.14)],
  guard_hit: [tone('triangle', 760, 420, 0.1, 0.34), noise(5200, 1800, 0.05, 0.34), rumble(260, 90, 0.09, 0.4)],
  guard_break: [noise(7600, 500, 0.32, 0.6), rumble(520, 45, 0.4, 0.9), tone('triangle', 1500, 190, 0.32, 0.3), tone('square', 240, 60, 0.2, 0.2)],
  guard_back: [tone('triangle', 520, 520, 0.05, 0.1), tone('triangle', 780, 780, 0.08, 0.12, 0.05)],
  // pits and pillars
  stage_warning: [tone('square', 330, 330, 0.12, 0.12), tone('square', 330, 330, 0.12, 0.12, 0.24), rumble(120, 60, 0.8, 0.5)],
  pit_open: [rumble(300, 35, 0.6, 1), noise(900, 150, 0.4, 0.4)],
  pit_fall: [tone('triangle', 900, 120, 0.45, 0.28), rumble(240, 40, 0.3, 0.8, 0.4)],
  pit_out: [noise(700, 2200, 0.12, 0.3), tone('triangle', 240, 480, 0.1, 0.16)],
  pillar_up: [rumble(420, 50, 0.4, 0.9), noise(1500, 300, 0.25, 0.4)],
  fizzle: [tone('sawtooth', 150, 95, 0.12, 0.16), tone('sawtooth', 120, 80, 0.12, 0.16, 0.09)],
  // rounds and menus
  reset: tune('triangle', [440, 660, 880], 0.06, 0.25),
  ability_ready: [tone('triangle', 880, 880, 0.05, 0.13), tone('triangle', 1320, 1320, 0.09, 0.15, 0.05)],
  coins: [tone('square', 988, 988, 0.07, 0.13), tone('square', 1319, 1319, 0.3, 0.14, 0.07), tone('triangle', 2637, 2637, 0.2, 0.08, 0.07)],
  ui_click: [tone('square', 520, 780, 0.05, 0.14), rumble(500, 200, 0.05, 0.4)],
  ui_hover: [tone('square', 880, 880, 0.02, 0.05)],
  card_in: [noise(500, 6000, 0.32, 0.4), tone('sawtooth', 110, 440, 0.32, 0.12), rumble(300, 90, 0.12, 0.7, 0.4)],
  card_big: [rumble(900, 35, 0.6, 1), noise(7000, 700, 0.3, 0.45), ...[523, 659, 784, 1046].map((n) => tone('square', n, n, 0.55, 0.08)), tone('triangle', 131, 130, 0.8, 0.4), ...tune('triangle', [2093, 2637, 3136, 4186], 0.06, 0.1).map((l) => ({ ...l, at: l.at + 0.12 }))],
  card_big_lost: [rumble(500, 30, 0.8, 1), noise(1600, 200, 0.4, 0.3), tone('sawtooth', 196, 98, 0.7, 0.14), tone('triangle', 233, 116, 0.8, 0.26), tone('triangle', 98, 49, 0.9, 0.4)],
  card_over: [noise(5000, 700, 0.28, 0.32), rumble(420, 90, 0.1, 0.7, 0.26), tone('square', 330, 330, 0.05, 0.1, 0.27)],
  sheet_line: [noise(2600, 5200, 0.05, 0.22), tone('square', 660, 660, 0.03, 0.07)],
  count_tick: [tone('square', 880, 880, 0.025, 0.07)],
  count_done: [rumble(600, 120, 0.1, 0.7), tone('square', 1046, 1046, 0.09, 0.13), tone('square', 1568, 1568, 0.22, 0.13, 0.07), tone('triangle', 3136, 3136, 0.3, 0.08, 0.07)],
  countdown: [tone('square', 392, 392, 0.12, 0.22), rumble(300, 80, 0.12, 0.6)],
  fight_start: [...tune('square', [523, 659, 784], 0.045, 0.2), tone('square', 1046, 1040, 0.32, 0.24, 0.14), rumble(500, 50, 0.4, 0.8, 0.14)],
  round_win: tune('square', [523, 659, 784, 1046], 0.09, 0.2),
  pick_lock: tune('square', [523, 784], 0.05, 0.22),
  round_tie: tune('triangle', [440, 392, 440, 392], 0.13, 0.3),
  match_win: [...tune('square', [523, 523, 523, 659, 784, 659, 784, 1046], 0.11, 0.18), ...tune('triangle', [262, 262, 262, 330, 392, 330, 392, 523], 0.11, 0.3)],
  // parry: a crack, a bell that rings on, and a little fanfare
  parry: [noise(9000, 2500, 0.1, 0.7), rumble(900, 40, 0.4, 1), tone('triangle', 2640, 2600, 0.7, 0.34), tone('triangle', 3960, 3900, 0.5, 0.16), tone('square', 1320, 1310, 0.12, 0.2), ...tune('square', [784, 1175, 1568], 0.045, 0.16)],
  // sheriff
  gun_fire: [noise(6500, 900, 0.09, 0.6), rumble(700, 70, 0.14, 0.75), tone('square', 520, 70, 0.07, 0.2)],
  lasso_throw: [noise(900, 2600, 0.18, 0.25), tone('triangle', 260, 520, 0.16, 0.14)],
  lasso_hit: [noise(4500, 1200, 0.05, 0.5), tone('triangle', 240, 520, 0.14, 0.3)],
  bramble_spawn: [noise(1600, 900, 0.09, 0.25), noise(2100, 1100, 0.09, 0.22, 0.08)],
  bramble_hit: [noise(3200, 500, 0.24, 0.5), rumble(400, 80, 0.2, 0.6), tone('sawtooth', 320, 70, 0.16, 0.16)],
  horse_call: [tone('sawtooth', 700, 1150, 0.13, 0.13), tone('sawtooth', 1150, 520, 0.36, 0.14, 0.12), rumble(260, 90, 0.07, 0.6, 0.1), rumble(260, 90, 0.07, 0.6, 0.22), rumble(260, 90, 0.07, 0.6, 0.31)],
  horse_leave: [rumble(260, 90, 0.07, 0.5), rumble(240, 90, 0.07, 0.4, 0.1), noise(1200, 500, 0.15, 0.18)],
  horse_throw: [tone('sawtooth', 700, 260, 0.26, 0.16), rumble(700, 60, 0.2, 0.9, 0.08)],
  roll: [noise(700, 1500, 0.1, 0.22), rumble(300, 90, 0.12, 0.4, 0.08)],
  reload_start: [noise(3000, 2000, 0.025, 0.4), tone('square', 420, 300, 0.03, 0.12)],
  reload_done: [noise(2600, 2600, 0.02, 0.35), tone('square', 700, 700, 0.025, 0.14), noise(4200, 3600, 0.025, 0.4, 0.07), tone('square', 1050, 1050, 0.03, 0.14, 0.07)],
  // refractor
  shotgun_fire: [noise(5200, 600, 0.15, 0.55), rumble(600, 60, 0.2, 0.7), tone('triangle', 1900, 500, 0.12, 0.2)],
  ray_start: [tone('sawtooth', 300, 1300, 0.16, 0.12), tone('sine', 600, 2200, 0.2, 0.2)],
  mirror_place: [tone('triangle', 1200, 1800, 0.1, 0.22), tone('triangle', 2400, 2600, 0.16, 0.12, 0.06)],
  mirror_bounce: [tone('triangle', 1800, 2500, 0.05, 0.13)],
  mirror_split: [tone('triangle', 2100, 1500, 0.08, 0.2), tone('triangle', 2700, 2100, 0.1, 0.14, 0.03)],
  mirror_break: [noise(8000, 3000, 0.2, 0.4), tone('triangle', 2600, 900, 0.12, 0.2), tone('triangle', 3300, 1700, 0.1, 0.14, 0.06)],
  mirrors_fade: [...tune('triangle', [2400, 2000, 1600, 1250, 950, 700], 0.09, 0.13), noise(6000, 1200, 0.7, 0.14)],
  mirrors_solid: [tone('triangle', 1400, 2100, 0.1, 0.22), noise(6500, 3000, 0.06, 0.26)],
  dash: [noise(800, 3600, 0.13, 0.32), tone('sine', 300, 760, 0.1, 0.14)],
  // builder
  nail_fire: [noise(4600, 1800, 0.035, 0.32), tone('square', 900, 320, 0.03, 0.12)],
  hammer_charge: [tone('sawtooth', 70, 210, 0.26, 0.16), noise(300, 1500, 0.26, 0.2)],
  hammer_ready: [tone('triangle', 1700, 1690, 0.14, 0.24), tone('square', 850, 850, 0.04, 0.1)],
  hammer_swing: [noise(400, 1700, 0.15, 0.38)],
  hammer_hit: [rumble(600, 45, 0.24, 0.95), tone('square', 210, 60, 0.12, 0.3), tone('triangle', 1250, 1180, 0.16, 0.12)],
  wall_place: [rumble(420, 120, 0.09, 0.6), rumble(380, 110, 0.09, 0.5, 0.08), noise(1800, 700, 0.08, 0.18)],
  wall_break: [rumble(700, 60, 0.36, 0.95), noise(2600, 300, 0.34, 0.5), noise(1800, 400, 0.18, 0.3, 0.1)],
  furniture_build: [rumble(600, 260, 0.05, 0.5), rumble(600, 260, 0.05, 0.5, 0.08), rumble(800, 300, 0.06, 0.6, 0.16)],
  furniture_hit: [rumble(620, 50, 0.32, 1), noise(2200, 260, 0.24, 0.5), tone('square', 240, 50, 0.16, 0.26)],
  // conductor
  coal_fire: [noise(1600, 500, 0.1, 0.35), rumble(360, 120, 0.08, 0.4)],
  coal_ignite: [noise(900, 3600, 0.18, 0.3), tone('sawtooth', 160, 420, 0.12, 0.08)],
  tie_throw: [noise(2600, 5200, 0.16, 0.25), tone('square', 420, 700, 0.12, 0.1), tone('square', 520, 860, 0.1, 0.08, 0.06)],
  tie_hit: [noise(6000, 1500, 0.07, 0.5), ...tune('square', [880, 740, 990, 660], 0.035, 0.14), rumble(400, 90, 0.16, 0.6)],
  track_lay: [tone('square', 660, 640, 0.05, 0.13), rumble(500, 150, 0.08, 0.6), tone('square', 880, 860, 0.05, 0.13, 0.07), rumble(500, 150, 0.08, 0.6, 0.07), tone('square', 990, 970, 0.08, 0.13, 0.14)],
  train_whistle: [tone('square', 587, 600, 0.55, 0.09), tone('square', 740, 756, 0.55, 0.09), tone('square', 880, 900, 0.55, 0.09), noise(3200, 3000, 0.55, 0.1)],
  train_pass: [rumble(260, 160, 0.9, 1), ...[0, 0.13, 0.3, 0.43, 0.6, 0.73].map((at) => rumble(700, 200, 0.07, 0.7, at)), noise(1200, 500, 0.8, 0.2)],
  train_hit: [rumble(900, 35, 0.6, 1), noise(5000, 300, 0.4, 0.6), tone('sawtooth', 260, 35, 0.4, 0.35), tone('triangle', 1500, 1300, 0.3, 0.14)],
  // slugger
  bat_swing: [noise(500, 2400, 0.11, 0.34)],
  bat_hit: [rumble(700, 90, 0.14, 0.8), tone('triangle', 620, 380, 0.08, 0.3), noise(2600, 700, 0.06, 0.35)],
  bat_crack: [noise(7000, 2600, 0.035, 0.8), tone('triangle', 1250, 760, 0.13, 0.5), tone('square', 2100, 1300, 0.03, 0.16), rumble(900, 160, 0.09, 0.6)],
  bat_throw: [noise(500, 1500, 0.09, 0.3), noise(500, 1500, 0.09, 0.26, 0.1), noise(500, 1500, 0.09, 0.2, 0.2)],
  bat_catch: [noise(2400, 1100, 0.04, 0.4), tone('triangle', 420, 340, 0.05, 0.22)],
  ball_pop: [tone('sine', 380, 1150, 0.16, 0.3), noise(1800, 3200, 0.04, 0.18)],
  ball_hit: [rumble(800, 70, 0.2, 0.95), noise(3600, 500, 0.09, 0.5), tone('triangle', 520, 150, 0.12, 0.3)],
  pitch: [noise(900, 4200, 0.2, 0.36), tone('sine', 500, 900, 0.18, 0.14)],
  glove_open: [rumble(420, 200, 0.07, 0.6), noise(1100, 700, 0.07, 0.26)],
  glove_catch: [noise(1900, 500, 0.07, 0.65), rumble(700, 130, 0.09, 0.8)],
  glove_throw: [noise(1200, 5200, 0.22, 0.5), rumble(500, 60, 0.26, 0.9), tone('sawtooth', 220, 700, 0.14, 0.14)],
  // training dummy
  dummy_fire: [tone('square', 500, 300, 0.06, 0.12)],
  // boxer
  jab: [noise(700, 2600, 0.06, 0.32)],
  jab_hit: [rumble(900, 140, 0.07, 0.9), noise(2600, 700, 0.04, 0.45)],
  cross_hit: [rumble(900, 60, 0.15, 1), noise(3200, 500, 0.07, 0.6), tone('square', 240, 70, 0.08, 0.24)],
  step_in: [noise(500, 4200, 0.12, 0.4), rumble(420, 160, 0.06, 0.5)],
  step_out: [noise(4200, 600, 0.12, 0.38), rumble(300, 160, 0.06, 0.4)],
  body_shot: [rumble(700, 50, 0.16, 1), noise(1400, 300, 0.07, 0.5)],
  spring_shot: [tone('triangle', 260, 980, 0.1, 0.3), tone('sine', 700, 1500, 0.07, 0.12), noise(900, 3200, 0.05, 0.3)],
  spring_hit: [rumble(800, 120, 0.08, 0.85), tone('triangle', 900, 380, 0.1, 0.2), noise(2400, 700, 0.04, 0.4)],
  haymaker_wind: [tone('sawtooth', 70, 210, 0.5, 0.13), noise(200, 900, 0.5, 0.14)],
  haymaker_full: [tone('triangle', 1320, 1320, 0.08, 0.24), noise(5000, 7000, 0.05, 0.2)],
  haymaker_hit: [rumble(1100, 30, 0.45, 1), noise(5200, 300, 0.16, 0.85), tone('square', 200, 40, 0.2, 0.36)],
  haymaker_miss: [noise(300, 2200, 0.2, 0.5), rumble(260, 100, 0.12, 0.4)],
  ring_up: [0, 0.07, 0.14, 0.21].map((at, i) => rumble(300 + i * 90, 90, 0.08, 0.8, at)),
  ring_break: [...[0, 0.06, 0.13].map((at, i) => rumble(500 - i * 110, 80, 0.12, 0.7, at)), tone('sawtooth', 300, 90, 0.3, 0.14)],
  ring_bell: [0, 0.16].flatMap((at) => [tone('triangle', 1175, 1170, 0.7, 0.3, at), tone('triangle', 1760, 1750, 0.5, 0.14, at), tone('square', 2350, 2340, 0.12, 0.06, at)]),
  rope_hit: [tone('sawtooth', 90, 260, 0.2, 0.3), tone('triangle', 180, 420, 0.24, 0.28), rumble(600, 80, 0.14, 0.9)],
  rope_sling: [tone('triangle', 200, 760, 0.18, 0.3), noise(600, 4000, 0.14, 0.34)],
  rope_soft: [tone('triangle', 140, 220, 0.1, 0.2), rumble(300, 140, 0.05, 0.4)],
  wall_slam: [rumble(1000, 30, 0.4, 1), noise(2200, 200, 0.24, 0.75), tone('square', 120, 40, 0.18, 0.3)],
  // fencer
  blade_cut: [noise(2600, 7500, 0.09, 0.3), tone('triangle', 2400, 3300, 0.05, 0.07)],
  blade_hit: [noise(8000, 2200, 0.07, 0.5), tone('triangle', 2900, 2100, 0.12, 0.2), rumble(600, 120, 0.08, 0.5)],
  lunge_charge: [tone('triangle', 500, 1500, 0.4, 0.1), noise(1500, 4500, 0.35, 0.1)],
  lunge_go: [noise(1200, 8500, 0.17, 0.55), tone('sawtooth', 240, 1300, 0.12, 0.12), rumble(500, 90, 0.12, 0.6)],
  lunge_hit: [noise(9000, 1800, 0.16, 0.7), tone('triangle', 3300, 3200, 0.4, 0.24), rumble(800, 45, 0.26, 1), tone('square', 420, 90, 0.1, 0.25)],
  lunge_miss: [noise(2600, 500, 0.22, 0.3), tone('sine', 700, 190, 0.45, 0.24), tone('sine', 560, 150, 0.4, 0.16, 0.1)],
  sidestep: [noise(1200, 4200, 0.08, 0.3), tone('sine', 520, 900, 0.07, 0.14)],
  riposte: [tone('triangle', 1760, 1755, 0.24, 0.26), tone('triangle', 2640, 2630, 0.32, 0.2, 0.05), noise(7000, 4000, 0.05, 0.24)],
  dagger_throw: [noise(2200, 7000, 0.12, 0.34), tone('triangle', 1400, 2300, 0.1, 0.12)],
  dagger_hit: [noise(6000, 1200, 0.06, 0.6), rumble(700, 120, 0.09, 0.7), tone('triangle', 2100, 2060, 0.22, 0.18)],
  // dealer
  card_throw: [noise(3600, 8200, 0.05, 0.36), noise(1500, 900, 0.03, 0.3)],
  card_stick: [noise(5000, 1600, 0.035, 0.5), tone('square', 990, 740, 0.04, 0.12)],
  card_shuffle: [0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18].map((at) => noise(3200, 5600, 0.025, 0.36, at)),
  card_place: [noise(1400, 3000, 0.14, 0.24), rumble(420, 180, 0.05, 0.5, 0.12)],
  card_flip: [noise(5200, 1200, 0.07, 0.5), tone('square', 330, 165, 0.2, 0.18), tone('square', 392, 196, 0.2, 0.14), rumble(400, 80, 0.16, 0.6)],
  flush_deal: [...tune('square', [262, 311, 392, 523, 622], 0.07, 0.17), noise(400, 7000, 0.42, 0.24)],
  flush: [rumble(900, 30, 0.8, 1), noise(9000, 300, 0.5, 0.8), tone('sawtooth', 130, 33, 0.7, 0.42), tone('square', 65, 40, 0.6, 0.35), ...[1047, 1245, 1568].map((n) => tone('triangle', n, n * 0.98, 0.7, 0.13, 0.05))],
  // shinobi
  shuriken_throw: [noise(3000, 9000, 0.06, 0.34), tone('triangle', 2600, 3600, 0.05, 0.09), noise(3600, 9000, 0.05, 0.22, 0.025)],
  kama_swing: [noise(700, 3200, 0.34, 0.34), ...[0.05, 0.12, 0.19, 0.26].map((at) => tone('square', 1900, 1500, 0.02, 0.06, at)), rumble(400, 160, 0.1, 0.35)],
  kama_hook: [noise(7000, 1600, 0.08, 0.6), tone('triangle', 1700, 1500, 0.2, 0.22), rumble(700, 90, 0.12, 0.8)],
  kama_fling: [noise(900, 5200, 0.2, 0.45), rumble(600, 60, 0.22, 0.9), tone('sawtooth', 200, 700, 0.12, 0.12)],
  smoke_out: [rumble(700, 60, 0.2, 0.9), noise(2600, 500, 0.45, 0.45), noise(6000, 2500, 0.06, 0.3)],
  smoke_in: [rumble(500, 60, 0.18, 0.75), noise(500, 2200, 0.4, 0.4)],
  blade_draw: [noise(3500, 9500, 0.22, 0.3), tone('triangle', 2100, 3500, 0.3, 0.18), tone('triangle', 3140, 3500, 0.34, 0.1, 0.06)],
  blade_deflect: [noise(9000, 4000, 0.05, 0.5), tone('triangle', 3000, 2900, 0.22, 0.24), tone('triangle', 4400, 4300, 0.14, 0.12)],
  // shifter
  shift_gorilla: [rumble(500, 60, 0.3, 0.95), tone('sawtooth', 150, 70, 0.28, 0.24), ...[0.08, 0.2].map((at) => rumble(300, 90, 0.07, 0.8, at))],
  shift_panda: [tone('sine', 300, 620, 0.12, 0.3), tone('sine', 620, 420, 0.12, 0.26, 0.1), rumble(420, 120, 0.12, 0.6)],
  shift_cobra: [noise(5200, 8800, 0.32, 0.32), tone('triangle', 900, 1500, 0.12, 0.1)],
  gorilla_swing: [noise(380, 1500, 0.13, 0.4), rumble(240, 120, 0.08, 0.35)],
  gorilla_hit: [rumble(700, 55, 0.2, 1), noise(2400, 500, 0.07, 0.4), tone('square', 190, 60, 0.1, 0.26)],
  clap_charge: [tone('sawtooth', 60, 190, 0.45, 0.16), noise(200, 1100, 0.45, 0.2)],
  clap: [noise(9000, 700, 0.09, 0.95), rumble(900, 32, 0.6, 1), tone('sawtooth', 120, 32, 0.5, 0.4), noise(1600, 200, 0.5, 0.4, 0.05)],
  leap: [rumble(420, 90, 0.16, 0.85), noise(400, 3200, 0.4, 0.3), tone('sine', 160, 420, 0.3, 0.16)],
  leap_land: [rumble(1000, 30, 0.55, 1), noise(2600, 180, 0.4, 0.6), tone('square', 130, 36, 0.24, 0.32)],
  blowdart: [noise(1400, 5200, 0.05, 0.42), tone('sine', 640, 280, 0.05, 0.24)],
  panda_roll: [rumble(500, 160, 0.2, 0.7), noise(500, 1500, 0.24, 0.26)],
  panda_bounce: [rumble(520, 90, 0.11, 0.7), tone('sine', 210, 420, 0.09, 0.24)],
  panda_ram: [rumble(700, 50, 0.24, 1), noise(1800, 300, 0.12, 0.45), tone('sine', 300, 90, 0.16, 0.3)],
  bamboo_grow: [0, 0.05, 0.1, 0.15].map((at, i) => tone('triangle', 420 + i * 130, 470 + i * 130, 0.05, 0.26, at)),
  bamboo_eat: [...[0, 0.07, 0.14].map((at) => noise(3600, 900, 0.045, 0.55, at)), tone('sine', 520, 1040, 0.2, 0.24, 0.16)],
  bamboo_break: [noise(6500, 1400, 0.12, 0.7), ...[900, 1300, 700].map((n, i) => tone('triangle', n, n * 0.8, 0.07, 0.24, i * 0.03)), rumble(700, 90, 0.14, 0.7)],
  cobra_snap: [noise(3200, 7500, 0.06, 0.3)],
  cobra_bite: [noise(8000, 1600, 0.05, 0.6), tone('square', 900, 260, 0.06, 0.16), rumble(600, 140, 0.07, 0.6)],
  cobra_hiss: [noise(6200, 9500, 0.26, 0.4)],
  cobra_coil: [rumble(420, 60, 0.32, 0.9), noise(3000, 700, 0.3, 0.36), tone('sawtooth', 180, 80, 0.26, 0.18)],
  cobra_dig: [rumble(500, 90, 0.3, 0.8), noise(1400, 400, 0.3, 0.35), noise(6200, 8000, 0.12, 0.2)],
  cobra_burst: [rumble(900, 50, 0.32, 1), noise(3000, 300, 0.22, 0.5), noise(6200, 9500, 0.14, 0.4)],
  venom_pop: [tone('sine', 220, 900, 0.09, 0.4), rumble(900, 60, 0.26, 0.9), noise(7000, 900, 0.2, 0.55)],
  cobra_shed: [noise(1500, 7500, 0.22, 0.36), tone('triangle', 700, 1500, 0.14, 0.12)],
  // parked: frog
  frog_tongue: [tone('triangle', 900, 300, 0.1, 0.25)],
  frog_tongue_hit: [tone('square', 400, 120, 0.15, 0.35)],
  frog_belch: [tone('sawtooth', 140, 60, 0.3, 0.4)],
  frog_goop: [tone('sine', 300, 180, 0.15, 0.25)],
  frog_mouth: [tone('sine', 250, 500, 0.12, 0.25)],
  frog_swallow: [tone('sine', 600, 150, 0.12, 0.3)],
  frog_spit: [tone('square', 200, 700, 0.2, 0.35)],
  frog_hop: [tone('sine', 300, 700, 0.12, 0.25)],
  frog_splash: [tone('sawtooth', 300, 80, 0.3, 0.35)],
};

/** Always exactly on pitch (melodies and menu sounds). */
const STEADY = new Set<SoundId>(['reset', 'ui_click', 'coins', 'ui_hover', 'countdown', 'fight_start', 'round_win', 'pick_lock', 'round_tie', 'match_win', 'card_big', 'card_big_lost', 'sheet_line', 'count_tick', 'count_done']);

let ears = 540; // the middle of what you see, in the arena
export const setEars = (x: number): void => void (ears = x);

export interface PlayOptions {
  x?: number; // where in the arena: panned left / right
  vol?: number; // times the normal loudness
  pitch?: number; // times the normal pitch
}

/** Play a sound by name if it exists (the simulation reports sounds by name). */
export function playSoundByName(name: string, opt?: PlayOptions): void {
  if (name in SOUNDS) playSound(name as SoundId, opt);
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let hiss: AudioBuffer | null = null;
const buffers = new Map<SoundId, AudioBuffer>();
const lastPlayed = new Map<SoundId, number>();
let volume = loadSetting('volume', 0.6);
let muted = loadSetting('muted', false);

/** Browsers only allow sound after the first click/key, so this starts lazily. */
export function audio(): { ac: AudioContext; out: GainNode } {
  if (!ctx || !master) {
    ctx = new AudioContext();
    master = ctx.createGain();
    // Squash the loudest moments, so ten things at once don't crackle.
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -14;
    squash.ratio.value = 6;
    master.connect(squash).connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    // Held for a few samples at a time: crunchy, like an old console's noise channel.
    for (let i = 0; i < data.length; i++) data[i] = i % 3 ? data[i - 1] : Math.random() * 2 - 1;
    applyVolume();
    loadFiles(ctx);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ac: ctx, out: master };
}

function loadFiles(ac: AudioContext): void {
  for (const id of Object.keys(SOUNDS) as SoundId[]) {
    if (!__SOUND_FILES__.includes(SOUNDS[id].file)) continue; // (don't ask the server for what isn't there)
    fetch(`${import.meta.env.BASE_URL}sfx/${SOUNDS[id].file}`)
      .then((r) => (r.ok && !(r.headers.get('content-type') ?? '').includes('text/html') ? r.arrayBuffer() : Promise.reject()))
      .then((data) => ac.decodeAudioData(data))
      .then((buf) => buffers.set(id, buf))
      .catch(() => {}); // no custom sound: use the recipe
  }
}

function applyVolume(): void {
  if (master) master.gain.value = muted ? 0 : volume;
}

export function playSound(id: SoundId, opt: PlayOptions = {}): void {
  // Nothing has been clicked yet: the browser would refuse (and complain).
  if (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  const { ac, out } = audio();
  const now = ac.currentTime;
  if (now - (lastPlayed.get(id) ?? -1) < 0.03) return; // the same sound several times at once is just loud
  lastPlayed.set(id, now);

  const pitch = (opt.pitch ?? 1) * (STEADY.has(id) ? 1 : 0.93 + Math.random() * 0.14);
  const bus = ac.createGain();
  bus.gain.value = opt.vol ?? 1;
  if (opt.x !== undefined) {
    const pan = ac.createStereoPanner();
    pan.pan.value = Math.max(-0.6, Math.min(0.6, ((opt.x - ears) / 540) * 0.6));
    bus.connect(pan).connect(out);
  } else bus.connect(out);

  const buf = buffers.get(id);
  if (buf) {
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = pitch;
    src.connect(bus);
    src.start();
    return;
  }
  for (const l of RECIPES[id]) playLayer(ac, bus, l, now + l.at, pitch);
}

/** The "you could parry this" sound: a short, quiet tone that climbs for `seconds` and peaks when you should kick. */
export function playRise(seconds: number, x: number): void {
  if (!ctx) return; // (nothing has made a sound yet)
  const { ac, out } = audio();
  const t = ac.currentTime;
  const s = Math.max(0.06, seconds);
  const pan = ac.createStereoPanner();
  pan.pan.value = Math.max(-0.6, Math.min(0.6, ((x - ears) / 540) * 0.6));
  pan.connect(out);
  for (const [wave, from, to, vol] of [['triangle', 520, 1180, 0.13]] as const) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + s);
    gain.gain.setValueAtTime(vol * 0.15, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + s); // louder and louder...
    gain.gain.exponentialRampToValueAtTime(0.001, t + s + 0.06); // ...then gone
    osc.connect(gain).connect(pan);
    osc.start(t);
    osc.stop(t + s + 0.08);
  }
}

function playLayer(ac: AudioContext, out: AudioNode, l: Layer, t: number, pitch: number): void {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(l.vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + l.dur);
  gain.connect(out);
  const slide = (p: AudioParam) => {
    p.setValueAtTime(l.from * pitch, t);
    p.exponentialRampToValueAtTime(Math.max(1, l.to * pitch), t + l.dur);
  };
  if (l.wave === 'noise' || l.wave === 'rumble') {
    const src = ac.createBufferSource();
    src.buffer = hiss;
    src.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = l.wave === 'noise' ? 'bandpass' : 'lowpass';
    filter.Q.value = l.wave === 'noise' ? 0.7 : 1;
    slide(filter.frequency);
    src.connect(filter).connect(gain);
    src.start(t, Math.random() * 0.9);
    src.stop(t + l.dur + 0.02);
  } else {
    const osc = ac.createOscillator();
    osc.type = l.wave;
    slide(osc.frequency);
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + l.dur + 0.02);
  }
}

export function getVolume(): number {
  return volume;
}
export function setVolume(v: number): void {
  volume = v;
  saveSetting('volume', v);
  applyVolume();
}
export function isMuted(): boolean {
  return muted;
}
export function setMuted(m: boolean): void {
  muted = m;
  saveSetting('muted', m);
  applyVolume();
}
