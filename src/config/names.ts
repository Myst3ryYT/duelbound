/** Rules for player names, and words that aren't welcome (in names and chat). Used by the game and the server. */
export const NAME_RULE = /^[A-Za-z0-9_-]{3,14}$/;
export const NAME_HELP = '3 to 14 letters, numbers, - or _';

/** Starred out in chat, refused in names. */
export const RUDE = /n[i1]gg|f[a@]gg?[o0]t|\bfag\b|\bk[i1]ke|\bsp[i1]c\b|\bch[i1]nk\b|tr[a@]nny|ret[a@]rd|\bcunt|\brape|\bkys\b|kill yourself|hitler|\bnazi/gi;
/** Names that sound like they're from us. */
export const RESERVED = /^[_-]*(the[_-]?)?(real[_-]?)?(duel[_-]?bound|admin|administrator|moderator|mod|staff|support|official|owner|system|server|developer|dev)([_-].*|\d*)$/i;
export const isRude = (s: string) => s.search(RUDE) >= 0;
