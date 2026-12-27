/**
 * The player's account: a name and a password, nothing else. Logged in, your gauntlet progress is
 * kept on the server too, so it's there on every computer.
 * The password never leaves this browser: only a scrambled key made from it is sent.
 */
import { combine, getProgress, onProgress, setProgress, type Progress } from '../game/gauntlet.ts';
import { cleanLook, type Look } from '../config/cosmetics.ts';
import type { News } from '../config/coins.ts';
import type { Tally } from '../config/achievements.ts';
import type { AdminView, FriendList, PastMatch, ReportKind, Role } from './serverProtocol.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';

export interface Profile {
  name: string;
  dp: number;
  wins: number;
  losses: number;
  place: number; // on this season's leaderboard
  best: number; // most DP ever: decides which rank rewards are yours (-1 = placements not done yet)
  season: number;
  games: number; // this season
  seasonWins: number;
  streak: number; // ranked wins in a row
  locked: number; // seconds until they may play ranked again (after leaving matches)
  role: Role; // '' = an ordinary player
  coins: number;
  owned: string[]; // shop items
  look: Look; // the ones they're wearing
  news: News[]; // coins they just got, and why (each is only sent once)
  tally: Tally; // achievement numbers only the server knows
  done: string[]; // achievements that are done and paid
}
export interface BoardRow {
  name: string;
  dp: number;
  streak: number;
}

let token = loadSetting('token', '');
let me: Profile | null = null;
let saveTimer = 0;

/** Who's logged in (null = nobody). */
export const profile = (): Profile | null => me;
export const sessionToken = (): string => token;
/** May this player use the admin tools? (The server checks again.) */
export const isAdmin = (): boolean => !!me?.role;

let changed: () => void = () => {};
/** Called whenever the profile changes (logged in or out, coins, looks). */
export function onProfile(fn: () => void): void {
  changed = fn;
}

export async function login(name: string, password: string): Promise<void> {
  accept(await call('POST', '/api/login', { name, key: await keyFrom(name, password) }));
}

export async function signup(name: string, password: string): Promise<void> {
  if (password.length < 6) throw new Error('Use at least 6 characters for the password');
  accept(await call('POST', '/api/signup', { name, key: await keyFrom(name, password) }));
}

export async function logout(): Promise<void> {
  clearTimeout(saveTimer);
  await pushProgress().catch(() => {});
  await call('POST', '/api/logout').catch(() => {});
  forget();
  setProgress({ wins: {}, stats: {} }); // it's safe on the server; the next person starts fresh
}

/** Look up the logged-in player again (after a match, or when the game opens). */
export async function refreshProfile(): Promise<void> {
  if (!token) return;
  try {
    accept(await call('GET', '/api/me'));
  } catch (err) {
    if ((err as { status?: number }).status === 401) forget();
  }
}

// ---- Friends, shop, admin (server/hub.ts) ----
export const friends = async (): Promise<FriendList> => (await call('GET', '/api/friends')) as unknown as FriendList;
export const changeFriend = async (what: { add: string } | { remove: string }): Promise<FriendList> => (await call('POST', '/api/friends', what)) as unknown as FriendList;
export async function shop(what: { buy: string } | { wear: string } | { off: string } | { face: string }): Promise<void> {
  accept(await call('POST', '/api/shop', what));
}
export const sendReport = async (kind: ReportKind, text: string, about = ''): Promise<void> => void (await call('POST', '/api/report', { kind, text, about }));
export const adminView = async (find = ''): Promise<AdminView> => (await call('GET', `/api/admin?find=${encodeURIComponent(find)}`)) as unknown as AdminView;
export const adminDo = async (what: { do: string; name?: string; n?: number; text?: string }): Promise<void> => void (await call('POST', '/api/admin', what));

/** Delete the account and everything the server knows about it. Asks for the password again. */
export async function deleteAccount(password: string): Promise<void> {
  if (!me) return;
  clearTimeout(saveTimer);
  await call('POST', '/api/delete', { name: me.name, key: await keyFrom(me.name, password) });
  forget();
}
/** A new password. Logs out every other computer. */
export async function changePassword(old: string, next: string): Promise<void> {
  if (!me) return;
  if (next.length < 6) throw new Error('Use at least 6 characters for the password');
  accept(await call('POST', '/api/password', { name: me.name, key: await keyFrom(me.name, old), next: await keyFrom(me.name, next) }));
}

export const pastMatches = async (): Promise<PastMatch[]> => (await call('GET', '/api/ranked')).past as PastMatch[];
export async function leaderboard(): Promise<BoardRow[]> {
  return (await call('GET', '/api/leaderboard')).top as BoardRow[];
}

function accept(answer: Record<string, unknown>): void {
  if (typeof answer.token === 'string') {
    token = answer.token;
    saveSetting('token', token);
  }
  const { save, ...rest } = answer.me as Profile & { save: Partial<Progress> };
  me = { ...rest, look: cleanLook(rest.look) };
  mergeProgress(save);
  changed();
}

function forget(): void {
  token = '';
  me = null;
  saveSetting('token', '');
  changed();
}

/** Put the server's progress and this browser's together: every win counts. */
function mergeProgress(theirs: Partial<Progress>): void {
  const merged = combine(theirs, getProgress());
  setProgress(merged);
  if (JSON.stringify(merged) !== JSON.stringify(theirs)) queueSave();
}

function queueSave(): void {
  if (!token) return;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void pushProgress().catch(() => {}), 1500);
}
async function pushProgress(): Promise<void> {
  const answer = await call('PUT', '/api/save', getProgress());
  if (me) accept(answer); // (it may have paid something)
}
onProgress(queueSave);

/** Talk to the server. Throws an Error with a readable message. */
async function call(method: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
  let r: Response;
  let answer: Record<string, unknown> | null = null;
  try {
    r = await fetch(path, { method, headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
    answer = (await r.json()) as Record<string, unknown>;
  } catch {
    throw new Error("Can't reach the server right now");
  }
  if (!r.ok) throw Object.assign(new Error(String(answer.error ?? 'Something went wrong')), { status: r.status });
  return answer;
}

/** Turn name + password into a key (slow on purpose, so guessing passwords is slow too). */
async function keyFrom(name: string, password: string): Promise<string> {
  const text = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode('duelbound:' + name.trim().toLowerCase()), iterations: 300_000 }, base, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
