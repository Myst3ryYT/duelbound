/**
 * The HUD, in 1920x1080 screen units. The arena fills the middle, so everything sits on the wooden
 * boards either side of it:
 *   left:   you (portrait, health, rounds won) and your abilities
 *   right:  them, and their WANTED poster
 *   middle: the clock, and the big "3, 2, 1, DUEL!" / "K.O." text over the arena
 */
import type { Fighter, World } from '../sim/types.ts';
import { getClass } from '../sim/classes/registry.ts';
import { classInfo } from '../ui/classInfo.ts';
import { findSprite, getSprite, washed } from './sprites.ts';
import { text, textWidth } from './pixels.ts';
import type { Juice } from './juice.ts';
import { SCREEN_H, SCREEN_W } from './view.ts';

type Ctx = CanvasRenderingContext2D;

/** One ability slot on the HUD. */
export interface HudAbility {
  icon: string; // sprite id
  name: string;
  key: string; // key label, e.g. "C"
  cooldown: number; // seconds left
  total: number; // full cooldown length
  active: boolean; // highlighted (e.g. currently placing it)
  count?: number; // ammo, shown in the corner
  charges?: number; // stored uses (abilities with charges)
  chargeMax?: number;
  ready: boolean; // can be used right now
  disabled?: boolean; // switched off: drawn greyed out
}

/** Extra things the game screen wants shown. */
export interface HudInfo {
  helpLines: string[]; // shown bottom-left, under the abilities
  abilities: HudAbility[];
  roundTimeTotal: number; // full round clock (for the "DUEL!" flash)
  roundsToWin: number; // number of round-win stars under each HP bar
  reward: string; // printed on the opponent's WANTED poster (e.g. "$5,000")
  banner?: string | null; // a notice across the screen (e.g. opponent disconnected)
}

interface HudState {
  trailHp: (id: number) => number;
  juice: Juice;
  clock: number;
  localId: number;
}

const PANEL = 420; // width of each side panel
const PAD = 28;
const INK = '#140c14';
const CREAM = '#fff0d0';
const GOLD = '#ffd34d';
const DIM = '#9a8088';

export function drawHud(ctx: Ctx, world: World, info: HudInfo, st: HudState): void {
  const boards = getSprite('hud_panel').image;
  ctx.drawImage(boards, 0, 0, PANEL, SCREEN_H);
  ctx.save(); // the right side is the left one mirrored
  ctx.translate(SCREEN_W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(boards, 0, 0, PANEL, SCREEN_H);
  ctx.restore();

  for (const f of world.fighters) drawFighterCard(ctx, world, f, info, st, f.side === 0 ? 0 : SCREEN_W - PANEL);
  drawAbilities(ctx, info.abilities);
  info.helpLines.forEach((line, i) => text(ctx, line, PAD, 1056 - (info.helpLines.length - i) * 22, 16, DIM));
  const them = world.fighters.find((f) => f.id !== st.localId);
  const posterX = them?.side === 0 ? 0 : SCREEN_W - PANEL;
  if (them && posterX > 0) drawPoster(ctx, them, info, posterX + 66, 552);
  if (them && posterX === 0) drawPoster(ctx, them, info, SCREEN_W - PANEL + 66, 552); // online guest: still on the right
  drawCombo(ctx, st.juice);
  drawClock(ctx, world);
}

/** Portrait, name, health and rounds won. */
function drawFighterCard(ctx: Ctx, world: World, f: Fighter, info: HudInfo, st: HudState, panelX: number): void {
  const me = f.id === st.localId;
  const x = panelX + PAD;
  const w = PANEL - PAD * 2;
  const accent = f.kind === 'dummy' ? '#d9b36c' : classInfo(f.classId).color;
  const hurt = (st.juice.flash.get(f.id) ?? 0) > 0;
  const rattle = hurt ? (Math.random() < 0.5 ? -4 : 4) : 0;

  // Portrait: head and shoulders, twice the size of the fighter in the arena
  const px = x + rattle;
  const py = 52;
  box(ctx, px, py, 144, 120, me ? GOLD : '#d8483e');
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, 144, 120);
  ctx.clip();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = ['#3a2440', '#5a2c48', '#8a3c48', '#b85a44', '#d8843c', '#f0b050'][i]; // sunset behind them
    ctx.fillRect(px, py + i * 20, 144, 20);
  }
  const s = findSprite(f.kind === 'dummy' ? 'dummy' : (getClass(f.classId)?.sprite ?? 'fighter_default'));
  if (s) {
    const bob = f.hp > 0 && Math.floor(st.clock * 2 + f.side) % 2 ? 0 : 8;
    const pw = (s.size / 4) * 8;
    const img = hurt ? washed(s.image, '#ffffff') : f.hp <= 0 ? washed(s.image, 'rgba(20,12,24,0.75)') : s.image;
    if (!me) {
      ctx.translate(px * 2 + 144, 0); // they look at you
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, px + (144 - pw) / 2, py + 8 + bob, pw, pw * s.aspect);
  }
  ctx.restore();

  const tx = x + 164;
  text(ctx, me ? 'YOU' : f.kind === 'dummy' ? 'TARGET' : 'RIVAL', tx, 56, 16, me ? GOLD : '#ff7a6a');
  text(ctx, f.kind === 'dummy' ? 'Dummy' : (getClass(f.classId)?.name ?? ''), tx, 82, 24, accent);
  // Rounds won, as sheriff's stars
  if (world.match) for (let i = 0; i < info.roundsToWin; i++) text(ctx, '★', tx + i * 44, 124, 40, i < world.match.wins[f.side] ? GOLD : '#4a3440');

  // Health: ten notched blocks, with the recent damage in white behind it
  const y = 196;
  const h = 32;
  const frac = Math.max(0, f.hp / f.maxHp);
  const trail = Math.max(frac, Math.min(1, st.trailHp(f.id) / f.maxHp));
  const low = frac <= 0.3 && frac > 0;
  box(ctx, x, y, w, h, low && Math.floor(st.clock * 5) % 2 ? '#ff5a4a' : '#8a5c40');
  ctx.fillStyle = '#3a1820';
  ctx.fillRect(x, y, w, h);
  const bar = (k: number, color: string, top = 0, tall = h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y + top, Math.round((w * k) / 4) * 4, tall);
  };
  const [hi, mid, lo] = low ? ['#ffd34d', '#f0902a', '#b85a1c'] : me ? ['#a8e87a', '#5cb84c', '#38803c'] : ['#ff9a7a', '#d8483e', '#92283a'];
  bar(trail, '#fff6e0');
  bar(frac, mid);
  bar(frac, hi, 0, 8);
  bar(frac, lo, h - 8, 8);
  ctx.fillStyle = INK;
  for (let i = 1; i < 10; i++) ctx.fillRect(x + Math.round((w * i) / 40) * 4 - 2, y, 4, i === 5 ? h : 12);
  text(ctx, String(Math.ceil(f.hp)), x + w, y + 44, 32, low ? GOLD : CREAM, 'right');
  text(ctx, 'HP', x, y + 48, 24, DIM);

  // What's wrong with them right now
  const state = f.hp <= 0 ? 'KNOCKED OUT' : f.stunT > 0 ? 'STUNNED!' : f.pullById ? 'ROPED!' : f.vars.reloading > 0 ? 'RELOADING' : f.vars.mountT > 0 ? 'RIDING' : f.invulnT > 0 ? 'UNTOUCHABLE' : '';
  if (state) text(ctx, state, x + 60, y + 52, 16, f.stunT > 0 || f.pullById ? '#ff7a6a' : GOLD);
}

/** The combo counter, jumping with every hit you land. */
function drawCombo(ctx: Ctx, j: Juice): void {
  const c = j.combo;
  if (c.hits < 2 || c.age > 1.6) return;
  const big = c.pop > 0.5 ? 8 : 0;
  const color = c.hits >= 12 ? '#ff5a4a' : c.hits >= 6 ? '#ff9a3a' : GOLD;
  const x = PANEL / 2;
  text(ctx, `${c.hits} HITS`, x, 330 - big, 40 + big, color, 'center');
  text(ctx, `${Math.round(c.damage)} DAMAGE`, x, 384, 24, CREAM, 'center');
  const word = c.damage >= 200 ? 'UNSTOPPABLE!' : c.damage >= 140 ? 'BRUTAL!' : c.damage >= 90 ? 'NICE!' : '';
  if (word) text(ctx, word, x, 424, 24, color, 'center');
  ctx.fillStyle = INK;
  ctx.fillRect(x - 84, 464, 168, 12);
  ctx.fillStyle = color;
  ctx.fillRect(x - 80, 468, Math.round((160 * Math.max(0, 1 - c.age / 1.6)) / 4) * 4, 4);
}

/**
 * Ability icons. At a glance:
 *  - ready:        full colour with a bright frame
 *  - cooling down: dark, filling back up from the bottom, big seconds number
 *  - charges:      pips along the bottom; a small timer while one is coming back
 */
const flashes = new Map<string, number>(); // ability name -> frames left of its "ready again" flash
const wasReady = new Map<string, boolean>();
function drawAbilities(ctx: Ctx, abilities: HudAbility[]): void {
  const S = 80;
  abilities.forEach((a, i) => {
    const x = PAD + 10 + (i % 3) * 124;
    const y = 566 + Math.floor(i / 3) * 206;
    const cooling = !a.ready && !a.disabled;
    if (a.ready && wasReady.get(a.name) === false) flashes.set(a.name, 12);
    wasReady.set(a.name, a.ready);
    const flash = flashes.get(a.name) ?? 0;
    if (flash > 0) flashes.set(a.name, flash - 1);

    box(ctx, x, y, S, S, flash > 0 ? '#ffffff' : a.active ? '#6ce07a' : cooling || a.disabled ? '#4a3440' : '#c8904e', flash > 0 ? 8 : 4);
    const sprite = findSprite(a.icon);
    if (sprite) {
      ctx.drawImage(sprite.image, x, y, S, S);
      if (cooling || a.disabled) {
        ctx.drawImage(washed(sprite.image, 'rgba(18,10,20,0.78)'), x, y, S, S);
        // The part that has come back is brighter, rising like a gauge.
        const done = a.total > 0 && !a.disabled ? Math.round((1 - Math.min(1, a.cooldown / a.total)) * 20) : 0;
        const src = washed(sprite.image, 'rgba(18,10,20,0.45)');
        const px = src.width / 20;
        if (done > 0) {
          ctx.drawImage(src, 0, (20 - done) * px, src.width, done * px, x, y + (20 - done) * 4, S, done * 4);
          ctx.fillStyle = GOLD;
          ctx.fillRect(x, y + (20 - done) * 4, S, 4);
        }
      }
    }
    if (flash > 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(x, y, S, S);
    }
    const secs = (s: number) => (s >= 1 ? String(Math.ceil(s)) : s.toFixed(1));
    if (a.disabled) text(ctx, 'OFF', x + S / 2, y + 28, 24, DIM, 'center');
    else if (cooling && a.cooldown > 0) text(ctx, secs(a.cooldown), x + S / 2, y + 24, 32, '#ffffff', 'center');
    else if (a.cooldown > 0 && a.chargeMax) text(ctx, secs(a.cooldown), x + S - 4, y + 6, 16, CREAM, 'right');

    if (a.chargeMax) {
      const total = a.chargeMax * 16 - 4;
      for (let k = 0; k < a.chargeMax; k++) {
        const cx = x + S / 2 - total / 2 + k * 16;
        ctx.fillStyle = INK;
        ctx.fillRect(cx - 4, y + S - 16, 20, 16);
        ctx.fillStyle = k < (a.charges ?? 0) ? '#8ad8f0' : '#4a3440';
        ctx.fillRect(cx, y + S - 12, 12, 8);
      }
    }
    if (a.count !== undefined) text(ctx, String(a.count), x + S - 4, y + S - 28, 24, GOLD, 'right');

    // Key, as a little keycap over the corner; name underneath (on two lines if it's long).
    const kw = Math.max(28, textWidth(ctx, a.key, 16) + 12);
    ctx.fillStyle = INK;
    ctx.fillRect(x - 14, y - 14, kw + 4, 32);
    ctx.fillStyle = '#8a7a70';
    ctx.fillRect(x - 12, y - 12, kw, 28);
    ctx.fillStyle = CREAM;
    ctx.fillRect(x - 12, y - 12, kw, 22);
    text(ctx, a.key, x - 12 + kw / 2 + 1, y - 9, 16, INK, 'center', '');
    const words = a.name.split(' ');
    const lines = textWidth(ctx, a.name, 16) > 118 && words.length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : [a.name];
    lines.forEach((l, k) => text(ctx, l, x + S / 2, y + S + 14 + k * 22, 16, cooling || a.disabled ? DIM : CREAM, 'center'));
  });
}

/** WANTED: the opponent. The reward goes up with the bot's difficulty. */
function drawPoster(ctx: Ctx, f: Fighter, info: HudInfo, x: number, y: number): void {
  const w = 288;
  const h = 400;
  ctx.fillStyle = 'rgba(10,4,10,0.6)';
  ctx.fillRect(x + 12, y + 12, w, h);
  ctx.fillStyle = '#c8a878';
  ctx.fillRect(x, y + 4, w, h - 8);
  ctx.fillRect(x + 4, y, w - 8, h);
  ctx.fillStyle = '#e0c494';
  ctx.fillRect(x + 8, y + 8, w - 16, h - 16);
  ctx.fillStyle = '#b89464'; // stains and torn corners
  for (const [a, b, c, d] of [[20, 330, 28, 8], [232, 40, 24, 12], [240, 52, 28, 4], [16, 116, 12, 20]]) ctx.fillRect(x + a, y + b, c, d);
  ctx.fillStyle = '#241822';
  ctx.fillRect(x + w - 16, y, 16, 8);
  ctx.fillRect(x + w - 8, y + 8, 8, 8);
  ctx.fillStyle = '#d8483e'; // the nail
  ctx.fillRect(x + w / 2 - 6, y + 4, 12, 12);
  const dark = '#4a2418';
  text(ctx, 'WANTED', x + w / 2, y + 28, 48, dark, 'center', '');
  text(ctx, f.hp > 0 ? 'DEAD OR ALIVE' : 'CASE CLOSED', x + w / 2, y + 82, 16, dark, 'center', '');
  ctx.fillStyle = dark;
  ctx.fillRect(x + 44, y + 108, 200, 176);
  ctx.fillStyle = '#d8b880';
  ctx.fillRect(x + 48, y + 112, 192, 168);
  const s = findSprite(f.kind === 'dummy' ? 'dummy' : (getClass(f.classId)?.sprite ?? 'fighter_default'));
  if (s) {
    const pw = (s.size / 4) * 12;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 48, y + 112, 192, 168);
    ctx.clip();
    ctx.drawImage(washed(s.image, 'rgba(140,88,44,0.5)'), x + w / 2 - pw / 2, y + 124, pw, pw * s.aspect); // sepia
    ctx.restore();
  }
  if (f.hp <= 0) {
    ctx.save();
    ctx.translate(x + w / 2, y + 200);
    ctx.rotate(-0.25);
    ctx.fillStyle = '#c8283a';
    ctx.fillRect(-116, -30, 232, 60);
    ctx.fillStyle = '#e0c494';
    ctx.fillRect(-110, -24, 220, 48);
    text(ctx, 'CAUGHT', 0, -16, 32, '#c8283a', 'center', '');
    ctx.restore();
  }
  text(ctx, (f.kind === 'dummy' ? 'The Dummy' : `The ${getClass(f.classId)?.name ?? 'Stranger'}`).toUpperCase(), x + w / 2, y + 300, 24, dark, 'center', '');
  text(ctx, info.reward, x + w / 2, y + 340, 32, '#8a2430', 'center', '');
}

/** The round clock, on a little sign hanging over the arena. */
function drawClock(ctx: Ctx, world: World): void {
  const m = world.match;
  if (!m) return;
  const secs = Math.ceil(m.roundTime);
  const late = secs <= 10 && m.phase === 'fight';
  const x = SCREEN_W / 2 - 50;
  ctx.globalAlpha = world.fighters.some((f) => f.y < 130 && Math.abs(f.x - 540) < 120) ? 0.35 : 0.92; // see-through if someone's behind it
  box(ctx, x, 8, 100, 48, late ? '#ff5a4a' : '#8a5c40');
  ctx.fillStyle = '#2a1c28';
  ctx.fillRect(x, 8, 100, 48);
  text(ctx, String(secs), SCREEN_W / 2, 16, 32, late && m.roundTime % 1 > 0.5 ? '#ff5a4a' : CREAM, 'center');
  ctx.globalAlpha = 1;
}

/** Big words over the arena: the countdown, DUEL!, K.O. and who won. */
export function drawBigText(ctx: Ctx, world: World, info: HudInfo, juice: Juice): void {
  const cx = SCREEN_W / 2;
  const cy = SCREEN_H / 2;
  if (info.banner) {
    band(ctx, 120, 72, 1);
    text(ctx, info.banner, cx, 144, 24, '#ff9a6a', 'center');
  }
  const m = world.match;
  if (!m) return;
  const name = (side: number) => world.fighters.find((f) => f.side === side)?.name ?? '';
  const wins = (side: number) => (name(side) === 'You' ? 'YOU WIN' : `${getClass(world.fighters.find((f) => f.side === side)?.classId ?? '')?.name ?? 'RIVAL'} WINS`);
  /** 0 -> 1 quickly, for slamming text in. */
  const slam = (t: number) => Math.max(0, 1 - Math.min(1, t / 0.14));

  if (m.phase === 'countdown') {
    const n = Math.ceil(m.phaseT);
    const into = n - m.phaseT;
    const a = world.fighters.find((f) => f.side === 0);
    const b = world.fighters.find((f) => f.side === 1);
    band(ctx, cy - 150, 300, 0.75);
    text(ctx, `ROUND ${m.round}`, cx, cy - 126, 48, GOLD, 'center');
    const cls = (f?: Fighter) => (getClass(f?.classId ?? '')?.name ?? '').toUpperCase();
    text(ctx, `${cls(a)} VS ${cls(b)}`, cx, cy + 104, 24, CREAM, 'center');
    if (n > 0) text(ctx, String(n), cx, cy - 56 - slam(into) * 40, 128 + Math.round(slam(into) * 10) * 8, '#ffffff', 'center');
  } else if (m.phase === 'fight' && info.roundTimeTotal - m.roundTime < 0.75) {
    const t = info.roundTimeTotal - m.roundTime;
    if (t < 0.55 || Math.floor(t * 30) % 2) text(ctx, 'DUEL!', cx, cy - 80 - slam(t) * 60, 160 + Math.round(slam(t) * 10) * 8, GOLD, 'center');
  } else if (m.phase === 'roundOver' || m.phase === 'matchOver') {
    const t = juice.koAge;
    if (t < 1.1) {
      // K.O.: a white frame, then letters slamming in between black bars.
      if (t < 0.07) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(PANEL, 0, SCREEN_W - PANEL * 2, SCREEN_H);
      }
      ctx.fillStyle = INK;
      const bars = Math.round(Math.min(1, t / 0.12) * 25) * 4;
      ctx.fillRect(PANEL, 0, SCREEN_W - PANEL * 2, bars);
      ctx.fillRect(PANEL, SCREEN_H - bars, SCREEN_W - PANEL * 2, bars);
      text(ctx, 'K.O.', cx + (t < 0.35 ? Math.round((Math.random() - 0.5) * 6) * 4 : 0), cy - 110 - slam(t) * 80, 216 + Math.round(slam(t) * 10) * 8, '#ff4a3a', 'center');
    } else if (m.phase === 'roundOver' && m.matchWinner < 0) {
      band(ctx, cy - 90, 180, 0.8);
      text(ctx, wins(m.roundWinner), cx, cy - 60, 64, GOLD, 'center');
      text(ctx, `ROUND ${m.round}`, cx, cy + 30, 24, CREAM, 'center');
    } else if (m.matchWinner >= 0) {
      band(ctx, 150, 170, 0.85);
      text(ctx, name(m.matchWinner) === 'You' ? 'VICTORY' : 'DEFEAT', cx, 172, 96, name(m.matchWinner) === 'You' ? GOLD : '#ff5a4a', 'center');
      text(ctx, wins(m.matchWinner) + ' THE MATCH', cx, 280, 16, CREAM, 'center');
    }
  } else if (m.phase === 'tie') {
    band(ctx, cy - 90, 180, 0.8);
    text(ctx, 'TIE!', cx, cy - 64, 80, '#8ab0ff', 'center');
    text(ctx, `REPLAYING ROUND ${m.round}`, cx, cy + 34, 24, CREAM, 'center');
  }
}

/** A dark strip across the arena, with gold edges, behind big text. */
function band(ctx: Ctx, y: number, h: number, alpha: number): void {
  ctx.fillStyle = `rgba(20,12,20,${alpha})`;
  ctx.fillRect(PANEL, y, SCREEN_W - PANEL * 2, h);
  ctx.fillStyle = '#c8862c';
  ctx.fillRect(PANEL, y, SCREEN_W - PANEL * 2, 4);
  ctx.fillRect(PANEL, y + h - 4, SCREEN_W - PANEL * 2, 4);
}

/** A dark-edged frame around a rectangle. */
function box(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, thick = 4): void {
  ctx.fillStyle = INK;
  ctx.fillRect(x - thick - 4, y - thick - 4, w + thick * 2 + 8, h + thick * 2 + 8);
  ctx.fillStyle = color;
  ctx.fillRect(x - thick, y - thick, w + thick * 2, h + thick * 2);
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
}
