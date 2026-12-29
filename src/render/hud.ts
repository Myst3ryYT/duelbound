/**
 * The HUD, in 1920x1080 screen units. The arena fills the middle, so everything sits on the black
 * panels either side of it:
 *   left:   you (portrait, health, rounds won) and your abilities
 *   right:  them, and their file card (with how tough the bot is)
 *   2v2:    each team on its own side, and both enemies' cards on the right
 *   middle: the clock, and the big "3, 2, 1, DUEL!" / "K.O." text over the arena
 */
import { BLUE, PINK } from '../config/palette.ts';
import type { Fighter, World } from '../sim/types.ts';
import { getClass } from '../sim/classes/registry.ts';
import { greyHealth } from '../sim/classes/shifter/names.ts';
import { classInfo } from '../ui/classInfo.ts';
import { itemOf, type Look } from '../config/cosmetics.ts';
import { ART_PIXEL } from '../config/assets.ts';
import { cardFx } from './vfx.ts';
import { dressed, sheetOf } from './cosmetics.ts';
import { findSprite, getSprite, outlineOf, washed } from './sprites.ts';
import { barcode, text, textWidth, title } from './pixels.ts';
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
  basic?: boolean; // the dash, kick and block, which every class has: shown in their own row
}

/** Extra things the game screen wants shown. */
export interface HudInfo {
  helpLines: string[]; // shown bottom-left, under the abilities
  abilities: HudAbility[];
  roundTimeTotal: number; // full round clock (for the "DUEL!" flash)
  roundsToWin: number; // number of round-win squares next to each portrait
  threat: { label: string; level: number }; // on the opponent's file card: words, and 0 to 5 red blocks
  mySide: number; // which side you are (0 = left, 1 = right)
  rivalName: string; // on their name strip
  banner?: string | null; // a notice across the screen (e.g. opponent disconnected)
}

interface HudState {
  trailHp: (id: number) => number;
  juice: Juice;
  clock: number;
  localId: number;
  looks: Record<number, Look>; // what everyone is wearing, by fighter id
  cam: { x: number; y: number }; // the top left corner of what you see of the arena
}

const PANEL = 420; // width of each side panel
const PAD = 28;
const INK = '#0b0b0e';
const PAPER = '#e9e7df';
const HOT = '#ff2a1a';
const DIM = '#85858f';
const DARK = '#2c2c34';

export function drawHud(ctx: Ctx, world: World, info: HudInfo, st: HudState): void {
  const boards = getSprite('hud_panel').image;
  ctx.drawImage(boards, 0, 0, PANEL, SCREEN_H);
  ctx.save(); // the right side is the left one mirrored
  ctx.translate(SCREEN_W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(boards, 0, 0, PANEL, SCREEN_H);
  ctx.restore();

  const teams = world.fighters.length > 2;
  if (teams) for (const side of [0, 1]) world.fighters.filter((f) => f.side === side).forEach((f, i) => drawTeamCard(ctx, world, f, info, st, side ? SCREEN_W - PANEL : 0, i));
  else for (const f of world.fighters) drawFighterCard(ctx, world, f, info, st, f.side === 0 ? 0 : SCREEN_W - PANEL);
  drawAbilities(ctx, info.abilities.filter((a) => !a.basic));
  drawBasics(ctx, info.abilities.filter((a) => a.basic));
  info.helpLines.forEach((line, i) => text(ctx, line, PAD, 1056 - (info.helpLines.length - i) * 22, 16, DIM));
  const foes = world.fighters.filter((f) => f.side !== info.mySide);
  const x = SCREEN_W - PANEL + 66; // (on the right, whichever side they're on)
  if (teams) foes.forEach((f, i) => drawSmallFile(ctx, f, st, x, 556 + i * 212));
  else if (foes.length) drawFile(ctx, foes[0], info, st, x, 556);
  drawCombo(ctx, st.juice);
  drawClock(ctx, world, st.cam);
}

/** Portrait, name, health and rounds won. */
function drawFighterCard(ctx: Ctx, world: World, f: Fighter, info: HudInfo, st: HudState, panelX: number): void {
  const me = f.id === st.localId;
  const x = panelX + PAD;
  const w = PANEL - PAD * 2;
  const team = me ? BLUE : HOT;
  const accent = f.kind === 'dummy' ? '#ffd800' : classInfo(f.classId).color;
  const hurt = (st.juice.flash.get(f.id) ?? 0) > 0;
  const rattle = hurt ? (Math.random() < 0.5 ? -4 : 4) : 0;

  // Tag strip
  ctx.fillStyle = team;
  ctx.fillRect(x, 28, w, 24);
  text(ctx, me ? 'YOU' : f.kind === 'dummy' ? 'TARGET' : info.rivalName.toUpperCase(), x + 8, 33, 16, INK);
  barcode(ctx, x + w - 132, 28, 124, 24, INK, f.side + 4);

  // Portrait: head and shoulders on a slab of their colour
  portrait(ctx, f, x + rattle, 64, 128, 120, 6, accent, !me, st, hurt);

  // Rounds won, as big squares
  const tx = x + 144;
  if (world.match)
    for (let i = 0; i < info.roundsToWin; i++) {
      ctx.fillStyle = i < world.match.wins[f.side] ? team : DARK;
      ctx.fillRect(tx + i * 48, 64, 40, 40);
    }
  const worn = f.kind === 'player' ? itemOf(st.looks[f.id]?.title) : undefined;
  if (worn) text(ctx, worn.name.toUpperCase(), tx, 122, 16, PINK);
  // What's wrong with them right now
  drawState(ctx, f, tx, 156);
  title(ctx, f.kind === 'dummy' ? 'Dummy' : (getClass(f.classId)?.name ?? ''), x, 200, 32, PAPER);

  const y = 244;
  const low = healthBar(ctx, f, st, x, y, w, 32, team);
  title(ctx, String(Math.ceil(f.hp)), x, y + 44, 40, low ? '#ff8a00' : PAPER);
  text(ctx, `HP / ${f.maxHp}`, x + w, y + 64, 16, DIM, 'right');
}

/** A word for what's wrong with them right now. */
function drawState(ctx: Ctx, f: Fighter, x: number, y: number): void {
  const state = f.hp <= 0 ? 'KNOCKED OUT' : f.stunT > 0 ? 'STUNNED' : f.pullById ? 'ROPED' : f.vars.silenced > 0 ? 'NO MOVES' : f.vars.reloading > 0 ? 'RELOADING' : f.vars.mountT > 0 ? 'RIDING' : f.invulnT > 0 ? 'UNTOUCHABLE' : '';
  if (!state) return;
  ctx.fillStyle = f.stunT > 0 || f.pullById || f.vars.silenced > 0 ? HOT : PAPER;
  ctx.fillRect(x, y, textWidth(ctx, state, 16) + 14, 28);
  text(ctx, state, x + 8, y + 7, 16, INK);
}

/** Health: one flat bar in ten blocks, with the recent damage in white behind it, and in grey what a Shifter can still get back. Returns whether it's low. */
function healthBar(ctx: Ctx, f: Fighter, st: HudState, x: number, y: number, w: number, h: number, team: string): boolean {
  const frac = Math.max(0, f.hp / f.maxHp);
  const trail = Math.max(frac, Math.min(1, st.trailHp(f.id) / f.maxHp));
  const low = frac <= 0.3 && frac > 0;
  ctx.fillStyle = DARK;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, Math.round((w * trail) / 4) * 4, h);
  ctx.fillStyle = '#85858f';
  ctx.fillRect(x, y, Math.round((w * Math.min(1, frac + (f.hp > 0 ? greyHealth(f) / f.maxHp : 0))) / 4) * 4, h);
  ctx.fillStyle = low && Math.floor(st.clock * 6) % 2 ? '#ff8a00' : team;
  ctx.fillRect(x, y, Math.round((w * frac) / 4) * 4, h);
  ctx.fillStyle = INK;
  for (let i = 1; i < 10; i++) ctx.fillRect(x + Math.round((w * i) / 40) * 4 - 2, y, 4, h);
  return low;
}

/** 2v2: a smaller card, two under each other. The upper one also shows the rounds their team has won. */
function drawTeamCard(ctx: Ctx, world: World, f: Fighter, info: HudInfo, st: HudState, panelX: number, row: number): void {
  const me = f.id === st.localId;
  const x = panelX + PAD;
  const y = 28 + row * 160;
  const w = PANEL - PAD * 2;
  const team = f.side === info.mySide ? BLUE : HOT;
  const hurt = (st.juice.flash.get(f.id) ?? 0) > 0;
  ctx.fillStyle = team;
  ctx.fillRect(x, y, w, 24);
  text(ctx, me ? 'YOU' : f.name.toUpperCase(), x + 8, y + 5, 16, INK);
  if (row === 0 && world.match)
    for (let i = 0; i < info.roundsToWin; i++) {
      ctx.fillStyle = INK;
      ctx.fillRect(x + w - 28 - i * 28, y + 4, 24, 16);
      ctx.fillStyle = i < world.match.wins[f.side] ? PAPER : DARK;
      ctx.fillRect(x + w - 24 - i * 28, y + 8, 16, 8);
    }
  portrait(ctx, f, x + (hurt ? (Math.random() < 0.5 ? -4 : 4) : 0), y + 32, 104, 100, 4, classInfo(f.classId).color, team === HOT, st, hurt);
  const tx = x + 116;
  title(ctx, getClass(f.classId)?.name ?? '', tx, y + 36, 24, PAPER);
  const low = healthBar(ctx, f, st, tx, y + 68, w - 116, 24, team);
  title(ctx, String(Math.ceil(f.hp)), x + w, y + 104, 24, low ? '#ff8a00' : PAPER, 'right');
  drawState(ctx, f, tx, y + 102);
}

/** A fighter standing on a two-tone colour slab, or their card's background. (No card frame: this small it only covers them up.) `u` = size of one of their pixels. */
function portrait(ctx: Ctx, f: Fighter, x: number, y: number, w: number, h: number, u: number, color: string, flip: boolean, st: HudState, hurt = false): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = hurt ? '#ffffff' : color;
  ctx.fillRect(x, y, w, h);
  const card = f.kind === 'player' && !hurt ? itemOf(st.looks[f.id]?.card) : undefined;
  cardFx(card)?.(ctx, x, y, w, h, u, st.clock, card!);
  ctx.fillStyle = 'rgba(11,11,14,0.18)';
  if (!card) for (let i = 0; i < h; i += 4) ctx.fillRect(x + w - Math.max(0, i - h * 0.3), y + i, w, 4); // without a card: a darker corner, cut on the diagonal
  const s = f.kind === 'dummy' ? findSprite('dummy') : (dressed(f.classId, st.looks[f.id], st.clock, sheetOf(f))?.front[0] ?? findSprite(sheetOf(f)));
  if (s) {
    const bob = f.hp > 0 && Math.floor(st.clock * 2 + f.side) % 2 ? 0 : u;
    const pw = (s.size / ART_PIXEL) * u;
    const ph = pw * s.aspect;
    const left = x + (w - pw) / 2;
    if (flip) {
      ctx.translate(x * 2 + w, 0); // they look at you
      ctx.scale(-1, 1);
    }
    ctx.drawImage(outlineOf(s.image, INK), left - u, y + u + bob - u, pw + u * 2, ph + u * 2);
    ctx.drawImage(f.hp <= 0 ? washed(s.image, 'rgba(11,11,14,0.7)') : s.image, left, y + u + bob, pw, ph);
  }
  ctx.restore();
}

/** The combo counter, jumping with every hit you land. */
function drawCombo(ctx: Ctx, j: Juice): void {
  const c = j.combo;
  if (c.hits < 2 || c.age > 1.6) return;
  const x = PAD;
  const y = 368 - (c.pop > 0.5 ? 8 : 0);
  const color = c.hits >= 12 ? HOT : c.hits >= 6 ? '#ff8a00' : PINK;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 364, 72);
  title(ctx, String(c.hits), x + 12, y + 12, 56, INK);
  const right = x + 352;
  text(ctx, 'HIT COMBO', right, y + 12, 16, INK, 'right');
  text(ctx, `${Math.round(c.damage)} DMG`, right, y + 38, 24, INK, 'right');
  ctx.fillRect(x, 448, Math.round((364 * Math.max(0, 1 - c.age / 1.6)) / 4) * 4, 8);
  const word = c.damage >= 200 ? 'UNSTOPPABLE' : c.damage >= 140 ? 'BRUTAL' : c.damage >= 90 ? 'NICE' : '';
  if (word) title(ctx, word, x, 468, 24, color);
}

/**
 * Your class's four abilities. (Dash, kick and block are the same for everyone, so they're in their
 * own row underneath, see drawBasics.) At a glance:
 *  - ready:        full colour with a bright frame
 *  - cooling down: dark, filling back up from the bottom, big seconds number
 *  - charges:      pips along the bottom; a small timer while one is coming back
 */
const flashes = new Map<string, number>(); // ability name -> frames left of its "ready again" flash
const wasReady = new Map<string, boolean>();
function drawAbilities(ctx: Ctx, abilities: HudAbility[]): void {
  const S = 96;
  const U = S / 24; // size of one icon pixel
  abilities.forEach((a, i) => {
    const x = PAD + 32 + (i % 2) * 188;
    const y = 556 + Math.floor(i / 2) * 164;
    const cooling = !a.ready && !a.disabled;
    if (a.ready && wasReady.get(a.name) === false) flashes.set(a.name, 12);
    wasReady.set(a.name, a.ready);
    const flash = flashes.get(a.name) ?? 0;
    if (flash > 0) flashes.set(a.name, flash - 1);

    ctx.fillStyle = flash > 0 ? '#ffffff' : a.active ? BLUE : cooling || a.disabled ? DARK : PAPER;
    const edge = flash > 0 || a.active ? 8 : 4;
    ctx.fillRect(x - edge, y - edge, S + edge * 2, S + edge * 2);
    ctx.fillStyle = '#17171c';
    ctx.fillRect(x, y, S, S);
    const sprite = findSprite(a.icon);
    if (sprite) {
      ctx.drawImage(sprite.image, x, y, S, S);
      if (cooling || a.disabled) {
        ctx.drawImage(washed(sprite.image, '#33333d'), x, y, S, S);
        // The part that has come back is brighter, rising like a gauge.
        const done = a.total > 0 && !a.disabled ? Math.round((1 - Math.min(1, a.cooldown / a.total)) * 24) : 0;
        const src = washed(sprite.image, '#85858f');
        const px = src.width / 24;
        if (done > 0) {
          ctx.drawImage(src, 0, (24 - done) * px, src.width, done * px, x, y + (24 - done) * U, S, done * U);
          ctx.fillStyle = BLUE;
          ctx.fillRect(x, y + (24 - done) * U, S, 4);
        }
      }
    }
    if (flash > 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(x, y, S, S);
    }
    const secs = (s: number) => (s >= 1 ? String(Math.ceil(s)) : s.toFixed(1));
    if (a.disabled) text(ctx, 'OFF', x + S / 2, y + 38, 24, DIM, 'center');
    else if (cooling && a.cooldown > 0) title(ctx, secs(a.cooldown), x + S / 2, y + 30, 40, '#ffffff', 'center', INK);
    else if (a.cooldown > 0 && a.chargeMax) text(ctx, secs(a.cooldown), x + S - 4, y + 6, 16, '#ffffff', 'right', INK);

    if (a.chargeMax) {
      const total = a.chargeMax * 16 - 4;
      for (let k = 0; k < a.chargeMax; k++) {
        const cx = x + S / 2 - total / 2 + k * 16;
        ctx.fillStyle = INK;
        ctx.fillRect(cx - 4, y + S - 16, 20, 16);
        ctx.fillStyle = k < (a.charges ?? 0) ? '#ffffff' : '#4a4a55';
        ctx.fillRect(cx, y + S - 12, 12, 8);
      }
    }
    if (a.count !== undefined) text(ctx, String(a.count), x + S - 4, y + S - 28, 24, '#ffffff', 'right', INK);

    // Key, on a tab over the corner; name underneath (on two lines if it's long).
    const kw = Math.max(28, textWidth(ctx, a.key, 16) + 12);
    ctx.fillStyle = INK;
    ctx.fillRect(x - 16, y - 16, kw + 8, 32);
    ctx.fillStyle = cooling || a.disabled ? DIM : BLUE;
    ctx.fillRect(x - 12, y - 12, kw, 24);
    text(ctx, a.key, x - 12 + kw / 2 + 1, y - 7, 16, INK, 'center');
    const words = a.name.split(' ');
    const lines = textWidth(ctx, a.name, 16) > 176 && words.length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : [a.name];
    lines.forEach((l, k) => text(ctx, l, x + S / 2, y + S + 14 + k * 22, 16, cooling || a.disabled ? DIM : PAPER, 'center'));
  });
}

/** Dash, kick and block: small bars that fill back up. Blue = ready. (Also shown under your feet.) */
function drawBasics(ctx: Ctx, basics: HudAbility[]): void {
  basics.forEach((a, i) => {
    const w = 116;
    const x = PAD + i * 124;
    const y = 880;
    const fill = a.disabled ? 0 : a.ready || a.total <= 0 ? 1 : 1 - Math.min(1, a.cooldown / a.total);
    ctx.fillStyle = DARK;
    ctx.fillRect(x, y, w, 48);
    ctx.fillStyle = a.ready ? BLUE : DIM;
    ctx.fillRect(x, y, Math.round((w * fill) / 4) * 4, 48);
    text(ctx, a.name, x + 8, y + 7, 16, a.disabled ? DIM : INK);
    text(ctx, a.disabled ? 'OFF' : a.key, x + 8, y + 27, 16, a.ready ? INK : PAPER);
  });
}

/** The opponent's file card. The red blocks show how tough the bot is. */
function drawFile(ctx: Ctx, f: Fighter, info: HudInfo, st: HudState, x: number, y: number): void {
  const w = 288;
  const h = 416;
  ctx.fillStyle = PAPER;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = INK;
  ctx.fillRect(x + 12, y + 12, w - 24, 24);
  text(ctx, 'TARGET', x + 20, y + 17, 16, PAPER);
  text(ctx, f.hp > 0 ? 'ACTIVE' : 'DELETED', x + w - 20, y + 17, 16, f.hp > 0 ? BLUE : HOT, 'right');
  portrait(ctx, f, x + 12, y + 44, w - 24, 200, 9, f.kind === 'dummy' ? '#ffd800' : classInfo(f.classId).color, true, st);
  if (f.hp <= 0) {
    ctx.fillStyle = HOT;
    ctx.fillRect(x - 12, y + 120, w + 24, 56);
    title(ctx, 'Deleted', x + w / 2, y + 132, 32, INK, 'center');
  }
  title(ctx, f.kind === 'dummy' ? 'Dummy' : (getClass(f.classId)?.name ?? 'Unknown'), x + 12, y + 260, 24, INK);
  text(ctx, info.threat.label.toUpperCase(), x + 12, y + 296, 16, INK);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < info.threat.level ? HOT : '#c9c7be';
    ctx.fillRect(x + 12 + i * 54, y + 324, 48, 20);
  }
  barcode(ctx, x + 12, y + 360, w - 24, 44, INK, f.classId.length + 9);
}

/** 2v2: half as high, one for each enemy. */
function drawSmallFile(ctx: Ctx, f: Fighter, st: HudState, x: number, y: number): void {
  const w = 288;
  ctx.fillStyle = PAPER;
  ctx.fillRect(x, y, w, 200);
  ctx.fillStyle = INK;
  ctx.fillRect(x + 12, y + 12, w - 24, 24);
  text(ctx, f.name.toUpperCase(), x + 20, y + 17, 16, PAPER);
  portrait(ctx, f, x + 12, y + 44, w - 24, 108, 5, classInfo(f.classId).color, true, st);
  if (f.hp <= 0) {
    ctx.fillStyle = HOT;
    ctx.fillRect(x - 12, y + 76, w + 24, 48);
    title(ctx, 'Deleted', x + w / 2, y + 86, 24, INK, 'center');
  }
  title(ctx, getClass(f.classId)?.name ?? '', x + 12, y + 164, 24, INK);
}

/** The round clock, in a black tab hanging over the arena. */
function drawClock(ctx: Ctx, world: World, cam: { x: number; y: number }): void {
  const m = world.match;
  if (!m) return;
  const secs = Math.ceil(m.roundTime);
  const late = secs <= 10 && m.phase === 'fight';
  ctx.globalAlpha = world.fighters.some((f) => f.y - cam.y < 130 && Math.abs(f.x - cam.x - 540) < 120) ? 0.4 : 1; // see-through if someone's behind it
  ctx.fillStyle = late && m.roundTime % 1 > 0.5 ? HOT : INK;
  ctx.fillRect(SCREEN_W / 2 - 56, 0, 112, 52);
  title(ctx, String(secs), SCREEN_W / 2, 10, 32, PAPER, 'center');
  ctx.globalAlpha = 1;
}

/** Big words over the arena: the countdown, DUEL!, K.O. and who won. */
export function drawBigText(ctx: Ctx, world: World, info: HudInfo, juice: Juice): void {
  const cx = SCREEN_W / 2;
  const cy = SCREEN_H / 2;
  if (info.banner) {
    band(ctx, 120, 64, HOT);
    text(ctx, info.banner, cx, 140, 24, INK, 'center');
  }
  const m = world.match;
  if (!m) return;
  const cls = (side: number) => (getClass(world.fighters.find((f) => f.side === side)?.classId ?? '')?.name ?? 'RIVAL').toUpperCase();
  const mine = (side: number) => side === info.mySide;
  const teams = world.fighters.length > 2;
  const wins = (side: number) => (teams ? (mine(side) ? 'YOUR TEAM WINS' : 'THEY WIN') : mine(side) ? 'YOU WIN' : `${cls(side)} WINS`);
  /** Top of a slab `h` high, on the half of the arena where this side's fighter isn't: don't cover the show. */
  const beside = (side: number, h: number) => ((world.fighters.find((f) => f.side === side)?.y ?? SCREEN_H) < cy ? SCREEN_H - 120 - h : 120);
  const high = teams ? 184 : 262; // above the fighters, so you can see their entrances
  /** 1 -> 0 quickly, for slamming text in. */
  const slam = (t: number) => Math.max(0, 1 - Math.min(1, t / 0.14));

  if (m.phase === 'countdown') {
    const n = Math.ceil(m.phaseT);
    const into = n - m.phaseT;
    band(ctx, high - 116, 232, PINK);
    ctx.fillStyle = INK;
    ctx.fillRect(PANEL, high - 116, 340, 232);
    title(ctx, 'Round', PANEL + 32, high - 84, 40, PAPER);
    title(ctx, String(m.round), PANEL + 32, high - 28, 104, PINK);
    if (n > 0) title(ctx, String(n), cx + 170, high - 84 - slam(into) * 40, 128 + Math.round(slam(into) * 8) * 8, INK, 'center');
    text(ctx, teams ? '2 VS 2' : `${cls(0)} VS ${cls(1)}`, cx + 170, high + 68, 24, INK, 'center');
  } else if (m.phase === 'fight' && info.roundTimeTotal - m.roundTime < 0.75) {
    const t = info.roundTimeTotal - m.roundTime;
    if (t < 0.55 || Math.floor(t * 30) % 2) title(ctx, 'Duel!', cx, cy - 72 - slam(t) * 60, 144 + Math.round(slam(t) * 8) * 8, PINK, 'center', INK);
  } else if (m.phase === 'roundOver' || m.phase === 'matchOver') {
    const t = juice.koAge;
    if (t < 1.1) {
      // K.O.: one white frame, then a red slab slams across.
      if (t < 0.07) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(PANEL, 0, SCREEN_W - PANEL * 2, SCREEN_H);
      }
      const h = Math.round(Math.min(1, t / 0.1) * 62) * 4;
      const ko = beside(1 - m.roundWinner, 248) + 124;
      band(ctx, ko - h / 2, h, HOT);
      title(ctx, 'K.O.', cx + (t < 0.35 ? Math.round((Math.random() - 0.5) * 6) * 4 : 0), ko - 92 - slam(t) * 80, 184 + Math.round(slam(t) * 8) * 8, INK, 'center');
    } else if (m.phase === 'roundOver' && m.matchWinner < 0) {
      const y = beside(m.roundWinner, 160);
      band(ctx, y, 160, mine(m.roundWinner) ? BLUE : HOT);
      title(ctx, wins(m.roundWinner), cx, y + 36, 56, INK, 'center');
      text(ctx, `ROUND ${m.round}`, cx, y + 112, 24, INK, 'center');
    } else if (m.matchWinner >= 0) {
      const won = mine(m.matchWinner);
      const y = beside(m.matchWinner, 184);
      band(ctx, y, 184, won ? BLUE : HOT);
      title(ctx, won ? 'Victory' : 'Defeat', cx, y + 28, 96, INK, 'center');
      text(ctx, wins(m.matchWinner) + ' THE MATCH', cx, y + 144, 16, INK, 'center');
    }
  } else if (m.phase === 'tie') {
    band(ctx, cy - 80, 160, PAPER);
    title(ctx, 'Tie', cx, cy - 56, 72, INK, 'center');
    text(ctx, `REPLAYING ROUND ${m.round}`, cx, cy + 32, 24, INK, 'center');
  }
}

/** A flat slab of colour across the arena, behind big text, with a barcode at the end. */
function band(ctx: Ctx, y: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(PANEL, y, SCREEN_W - PANEL * 2, h);
  ctx.fillStyle = INK;
  ctx.fillRect(PANEL, y - 8, SCREEN_W - PANEL * 2, 8);
  ctx.fillRect(PANEL, y + h, SCREEN_W - PANEL * 2, 8);
  if (h > 100) barcode(ctx, SCREEN_W - PANEL - 52, y + 12, 40, h - 24, INK, 7);
}
