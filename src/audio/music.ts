/**
 * The music: a little western chiptune, written out as notes below and played live.
 *   'menu'  slow and sparse
 *   'fight' the full band: galloping bass, drums and a whistled lead
 * Its volume is separate from the sound effects (pause menu).
 */
import { audio } from './sfx.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';

export type Song = 'menu' | 'fight' | null;

const STEPS = 128; // 8 bars of 16 sixteenth-notes
const BPM = { menu: 84, fight: 138 };

/** One chord per bar: bass note + the chord's notes (as piano-key numbers, 57 = A below middle C). */
const CHORDS: [number, number[]][] = [
  [33, [57, 60, 64]], // Am
  [33, [57, 60, 64]],
  [31, [55, 59, 62]], // G
  [31, [55, 59, 62]],
  [29, [53, 57, 60]], // F
  [36, [55, 60, 64]], // C
  [28, [56, 59, 64]], // E
  [28, [56, 59, 62]], // E7
];

/** The tune: [step it starts on, note, length in steps]. Two verses so it doesn't wear out. */
const LEAD_A: [number, number, number][] = [
  [0, 69, 3], [3, 72, 1], [4, 76, 8], [14, 74, 1], [15, 72, 1], [16, 74, 3], [19, 72, 1], [20, 69, 10],
  [32, 71, 3], [35, 74, 1], [36, 79, 8], [46, 78, 1], [47, 76, 1], [48, 74, 6], [54, 71, 2], [56, 67, 7],
  [64, 69, 3], [67, 72, 1], [68, 77, 6], [74, 76, 2], [76, 74, 3], [80, 76, 4], [84, 72, 4], [88, 67, 6],
  [96, 68, 3], [99, 71, 1], [100, 76, 6], [106, 74, 2], [108, 71, 4], [112, 68, 4], [116, 71, 4], [120, 76, 7],
];
const LEAD_B: [number, number, number][] = [
  [0, 81, 2], [2, 79, 2], [4, 76, 4], [10, 76, 1], [11, 79, 1], [12, 76, 3], [16, 72, 2], [18, 74, 2], [20, 76, 10],
  [32, 79, 2], [34, 78, 2], [36, 74, 4], [42, 74, 1], [43, 78, 1], [44, 74, 3], [48, 71, 2], [50, 72, 2], [52, 74, 10],
  [64, 72, 2], [66, 74, 2], [68, 77, 6], [76, 77, 1], [77, 76, 1], [78, 74, 2], [80, 76, 6], [86, 74, 2], [88, 72, 6],
  [96, 71, 4], [100, 74, 4], [104, 71, 4], [108, 68, 4], [112, 76, 12],
];

let song: Song = null;
let step = 0;
let nextTime = 0;
let bus: GainNode | null = null;
let timer = 0;
let volume = loadSetting('music', 0.5);

const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Switch songs (null = silence). Safe to call every frame. */
export function setSong(s: Song): void {
  if (s === song) return;
  if (s && navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // no sound before the first click
  song = s;
  step = 0;
  if (!s) return;
  const { ac, out } = audio();
  bus?.disconnect(); // cuts off notes already lined up
  bus = ac.createGain();
  bus.gain.value = volume * 0.4;
  bus.connect(out);
  nextTime = ac.currentTime + 0.12;
  if (!timer) timer = window.setInterval(schedule, 60);
}

/** Line up the next moment of music (a bit ahead, so a busy frame never makes it stutter). */
function schedule(): void {
  if (!song || !bus) return;
  const { ac } = audio();
  if (nextTime < ac.currentTime - 0.5) nextTime = ac.currentTime + 0.05; // the tab was asleep
  const len = 60 / BPM[song] / 4;
  while (nextTime < ac.currentTime + 0.25) {
    playStep(ac, song, step, nextTime + (step % 2 ? len * 0.12 : 0), len); // a touch of swing
    nextTime += len;
    step++;
  }
}

function playStep(ac: AudioContext, s: 'menu' | 'fight', n: number, t: number, len: number): void {
  const i = n % STEPS;
  const beat = i % 16;
  const [bass, chord] = CHORDS[Math.floor(i / 16)];
  const round = Math.floor(n / STEPS) % 4;
  if (s === 'fight') {
    // galloping bass: dum, da-da dum, da-da
    if (beat % 4 === 0) note(ac, 'triangle', bass, len * 2.4, 0.5, t);
    if (beat % 4 >= 2) note(ac, 'triangle', bass + (beat % 8 === 7 ? 7 : 12), len * 0.9, 0.36, t);
    if (beat % 8 === 0) drum(ac, 150, 42, 0.13, 0.75, t);
    if (beat % 8 === 4) crack(ac, 1900, 0.11, 0.34, t);
    if (beat % 2 === 0) crack(ac, 7500, 0.03, beat % 4 === 2 ? 0.16 : 0.08, t);
    if (beat % 4 === 2) for (const c of chord) note(ac, 'square', c, len * 0.7, 0.05, t); // off-beat strum
    if (i >= 124 && round % 2) crack(ac, 1900, 0.06, 0.24, t); // drum fill
    if (round > 0) for (const [at, key, l] of round % 2 ? LEAD_A : LEAD_B) if (at === i) note(ac, 'square', key, l * len, 0.13, t, true);
  } else {
    if (beat === 0) note(ac, 'triangle', bass, len * 10, 0.42, t);
    if (beat === 10) note(ac, 'triangle', bass + 7, len * 4, 0.26, t);
    if (beat % 4 === 0) note(ac, 'triangle', chord[(beat / 4) % 3] + 12, len * 5, 0.13, t); // picked guitar
    if (round % 2) for (const [at, key, l] of LEAD_A) if (at === i) note(ac, 'sine', key, l * len, 0.2, t, true);
  }
}

function note(ac: AudioContext, wave: OscillatorType, key: number, dur: number, vol: number, t: number, vibrato = false): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(hz(key), t);
  if (vibrato && dur > 0.35) for (let k = 0; k < (dur - 0.2) / 0.07; k++) osc.frequency.linearRampToValueAtTime(hz(key + (k % 2 ? -0.15 : 0.15)), t + 0.2 + k * 0.07);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(vol * 0.4, t + dur * 0.7);
  gain.gain.linearRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(bus!);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function drum(ac: AudioContext, from: number, to: number, dur: number, vol: number, t: number): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(bus!);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

let hiss: AudioBuffer | null = null;
function crack(ac: AudioContext, freq: number, dur: number, vol: number, t: number): void {
  if (!hiss) {
    hiss = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = hiss;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(bus!);
  src.start(t, Math.random() * 0.3);
  src.stop(t + dur + 0.02);
}

export function getMusicVolume(): number {
  return volume;
}
export function setMusicVolume(v: number): void {
  volume = v;
  saveSetting('music', v);
  if (bus) bus.gain.value = v * 0.4;
}
