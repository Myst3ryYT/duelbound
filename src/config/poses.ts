/** Made by tools/art/rig.py: don't change it here. What is where on a character sheet: one row for each view, one column for each frame. */
export const FRAME_W = 45;
export const FRAME_H = 41;
export const FLOOR = 34; // where the soles are, in pixels from the top of a frame

/** Each pose: its first column, and how many frames it has. */
export const POSES = {
  stand: [0, 1],
  walk: [1, 2],
  dash: [3, 2],
  kick: [5, 3],
  raise: [8, 3],
  swing: [11, 2],
  pull: [13, 3],
  lunge: [16, 1],
  cast: [17, 2],
  throw: [19, 2],
  hurt: [21, 1],
  stun: [22, 2],
  tuck: [24, 1],
  ride: [25, 1],
  down: [26, 1],
  cheer: [27, 2],
  spread: [29, 3],
  clap: [32, 1],
} as const satisfies Record<string, readonly [number, number]>;
export type PoseName = keyof typeof POSES;

/**
 * The hand that holds the weapon, for each view (front, side, back) and frame: x and y in pixels from the spot between the feet,
 * and which way the weapon points in degrees (NaN = where you aim, null = that hand is busy: no weapon).
 */
export const HANDS: readonly (readonly (readonly [number, number, number | null])[])[] = [
  [[0, -10.2, NaN], [0, -10.2, NaN], [0, -11.2, NaN], [9, -14, NaN], [9, -12, NaN], [8, -14, NaN], [9.6, -14.6, NaN], [7.6, -12, NaN], [3, -22, -70], [3.6, -27, -80], [3, -28, -95], [2, -9, NaN], [2, -5, NaN], [6.4, -13, NaN], [8.4, -14.6, NaN], [9.6, -16, NaN], [2, -2, NaN], [3.6, -11, null], [3.6, -8.6, null], [9, -20, null], [2.4, -5, null], [8.6, -17, null], [5.4, -6.6, null], [5.4, -6.6, null], [3, -8, null], [2.6, -10, NaN], [9, -14, null], [7, -16, null], [7.4, -26, null], [11, -15, null], [12.4, -19, null], [12, -23, null], [1.4, -11, null]],
  [[0, -10.2, NaN], [0, -10.2, NaN], [0, -11.2, NaN], [-5, -13, NaN], [-6, -12, NaN], [-5, -12.4, NaN], [-9, -11, NaN], [-5, -11, NaN], [-2, -21, -105], [-6, -24, -135], [-9.4, -22, -160], [11, -17, NaN], [11.4, -7, NaN], [-1, -13, NaN], [-6, -14.4, NaN], [-10.4, -14, NaN], [17.6, -13, NaN], [7.4, -9.6, null], [8, -13.6, null], [-8.4, -18, null], [13.6, -15.4, null], [3.6, -18.4, null], [5, -7, null], [2.6, -6.6, null], [7, -8, null], [7, -12, NaN], [5.6, -17, null], [4, -15, null], [4.6, -26, null], [-3, -19, null], [-8, -21, null], [-11.6, -21, null], [11.6, -15, null]],
  [[0, -10.2, NaN], [0, -10.2, NaN], [0, -11.2, NaN], [8.6, -7, NaN], [8.6, -7, NaN], [8, -14, NaN], [9, -10, NaN], [7.6, -12, NaN], [3, -22, -70], [3.6, -27, -80], [3, -28, -95], [3, -19, NaN], [3, -15, NaN], [6.4, -9, NaN], [8.4, -7.6, NaN], [9.6, -5.6, NaN], [3, -25, NaN], [3.6, -11, null], [3.6, -8.6, null], [8.4, -8, null], [4, -24, null], [8.6, -17, null], [5.4, -6.6, null], [5.4, -6.6, null], [3, -8, null], [2.6, -10, NaN], [9, -14, null], [7, -16, null], [7.4, -26, null], [11, -15, null], [12.4, -19, null], [12, -23, null], [1.4, -11, null]],
];
