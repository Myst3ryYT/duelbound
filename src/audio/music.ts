/**
 * The music, written out as notes below and played live. Fast broken beats, a growling bass and
 * cold synth stabs, like a racing game from 1999.
 *   'menu'  the same tune at half speed, mostly pads
 *   'fight' everything
 * Its volume is separate from the sound effects (pause menu).
 */
import { audio } from './sfx.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';

export type Song = 'menu' | 'fight' | null;

const STEPS = 128; // 8 bars of 16 sixteenth-notes
const BPM = { menu: 86, fight: 172 };

/** One chord per bar: bass note + the chord's notes (as piano-key numbers, 57 = A below middle C). */
const CHORDS: [number, number[]][] = [
  [29, [56, 60, 63, 67]], // Fm9
  [29, [56, 60, 63, 67]],
  [25, [56, 60, 61, 65]], // Dbmaj7
  [25, [56, 60, 61, 65]],
  [32, [55, 60, 63, 68]], // Ab
  [27, [55, 58, 62, 65]], // Eb
  [24, [55, 58, 60, 64]], // C7
  [24, [55, 58, 60, 64]],
];

/** Drums, one letter per sixteenth, two bars: K = kick, S = snare, s = soft snare. */
const BREAK_A = 'K.K.S..s.sK.S..s' + 'K.K.S..s.sKKS.s.';
const BREAK_B = 'K..KS..s.KK.S.s.' + 'K.K.S.sK..KsS.SS';
/** When the bass moves, and where to (steps above the bar's note). */
const BASS: [number, number, number][] = [[0, 0, 3], [3, 0, 2], [6, 12, 1], [8, 0, 3], [11, 7, 2], [14, 10, 2]];
/** The hook: [step, note, length]. Comes in every other time round. */
const LEAD: [number, number, number][] = [
  [0, 72, 2], [3, 75, 2], [6, 79, 4], [12, 77, 2], [14, 75, 2], [16, 72, 6], [24, 70, 2], [27, 72, 4],
  [32, 72, 2], [35, 75, 2], [38, 80, 4], [44, 79, 2], [46, 75, 2], [48, 77, 8],
  [64, 72, 2], [67, 75, 2], [70, 79, 4], [76, 82, 2], [78, 79, 2], [80, 77, 6], [88, 75, 2], [91, 74, 4],
  [96, 76, 3], [99, 79, 3], [102, 82, 4], [108, 79, 3], [112, 76, 2], [114, 79, 2], [116, 82, 2], [118, 84, 8],
];

let song: Song = null;
let step = 0;
let nextTime = 0;
let bus: GainNode | null = null;
let timer = 0;
let volume = loadSetting('music', 0.5);

const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Silent while the tab is hidden: browsers slow it down then, and the music would stutter. */
const loudness = (): number => (document.hidden ? 0 : volume * 0.4);
document.addEventListener('visibilitychange', () => bus && (bus.gain.value = loudness()));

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
  bus.gain.value = loudness();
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
    playStep(ac, song, step, nextTime, len);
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
    const hit = (Math.floor(i / 32) % 4 === 3 ? BREAK_B : BREAK_A)[i % 32];
    if (hit === 'K') drum(ac, 170, 44, 0.12, 0.85, t);
    if (hit === 'S') crack(ac, 1700, 0.13, 0.5, t);
    if (hit === 's') crack(ac, 2300, 0.05, 0.16, t);
    if (beat % 2 === 0) crack(ac, 8500, 0.025, beat % 4 === 2 ? 0.16 : 0.09, t);
    for (const [at, up, l] of BASS) if (at === beat) growl(ac, bass + up, l * len * 0.95, 0.34, t);
    if (beat === 3 || beat === 10) for (const c of chord) note(ac, 'square', c, len * 0.8, 0.035, t); // stabs
    if (round > 0 && beat === 0) for (const c of chord) note(ac, 'triangle', c, len * 15, 0.05, t);
    if (round % 2) for (const [at, key, l] of LEAD) if (at === i) note(ac, 'square', key, l * len, 0.085, t, true);
  } else {
    if (beat === 0) {
      note(ac, 'triangle', bass + 12, len * 15, 0.32, t);
      for (const c of chord) note(ac, 'triangle', c, len * 15, 0.09, t);
    }
    note(ac, 'sine', chord[(i * 3) % 4] + (beat % 4 === 3 ? 24 : 12), len * 1.6, 0.05, t); // arpeggio
    if (round > 0 && beat === 0) drum(ac, 130, 44, 0.16, 0.5, t);
    if (round > 0 && beat === 8) crack(ac, 1700, 0.1, 0.18, t);
    if (round > 0 && beat % 4 === 2) crack(ac, 8500, 0.025, 0.07, t);
    if (round === 3) for (const [at, key, l] of LEAD) if (at === i) note(ac, 'sine', key, l * len, 0.13, t, true);
  }
}

/** The bass: two slightly out-of-tune saws through a filter that opens and shuts. */
function growl(ac: AudioContext, key: number, dur: number, vol: number, t: number): void {
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 6;
  filter.frequency.setValueAtTime(180, t);
  filter.frequency.linearRampToValueAtTime(900, t + dur * 0.35);
  filter.frequency.linearRampToValueAtTime(220, t + dur);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.setValueAtTime(vol, t + dur * 0.85);
  gain.gain.linearRampToValueAtTime(0.0001, t + dur);
  filter.connect(gain).connect(bus!);
  for (const off of [-9, 9]) {
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = hz(key);
    osc.detune.value = off;
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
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
  if (bus) bus.gain.value = loudness();
}
