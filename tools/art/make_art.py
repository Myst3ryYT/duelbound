"""
Draws Duelbound's pixel art into public/art/.   Run:  python tools/art/make_art.py

Everything is based on the Sheriff's sheet (public/art/sheriff_sheet.png, drawn by hand, never
overwritten): the other characters reuse his body and walk with their own clothes and heads, and
every colour comes from the same dusty palette. 1 pixel here = 4 world units in the game.
To replace any picture with your own, just save over the PNG (and don't run this script again,
or delete its line at the bottom).
"""
import math, os, random
from PIL import Image

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'art')

def rgb(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in range(0, len(c), 2)) + ((255,) if len(c) == 6 else ())

class Px:
    """A tiny pixel canvas."""
    def __init__(s, w, h, bg=None):
        s.w, s.h = w, h
        s.im = Image.new('RGBA', (w, h), rgb(bg) if bg else (0, 0, 0, 0))
    def p(s, x, y, c):
        x, y = int(math.floor(x)), int(math.floor(y))
        if c and 0 <= x < s.w and 0 <= y < s.h: s.im.putpixel((x, y), rgb(c) if isinstance(c, str) else c)
    def get(s, x, y): return s.im.getpixel((x, y)) if 0 <= x < s.w and 0 <= y < s.h else (0, 0, 0, 0)
    def rect(s, x, y, w, h, c):
        for j in range(h):
            for i in range(w): s.p(x + i, y + j, c)
    def line(s, x0, y0, x1, y1, c, thick=1):
        n = int(max(abs(x1 - x0), abs(y1 - y0), 1))
        for i in range(n + 1):
            s.rect(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), thick, thick, c)
    def disc(s, cx, cy, r, c):
        for y in range(s.h):
            for x in range(s.w):
                if (x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r: s.p(x, y, c)
    def ball(s, cx, cy, r, dark, mid, light, shine=None):
        """A round thing lit from the top left."""
        s.disc(cx, cy, r, dark); s.disc(cx - r * .12, cy - r * .12, r * .82, mid); s.disc(cx - r * .28, cy - r * .28, r * .45, light)
        if shine: s.p(cx - r * .4, cy - r * .4, shine)
    def ring(s, cx, cy, r, t, c):
        for y in range(s.h):
            for x in range(s.w):
                if r - t < math.hypot(x + .5 - cx, y + .5 - cy) <= r: s.p(x, y, c)
    def art(s, x, y, rows, pal):
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch in pal: s.p(x + i, y + j, pal[ch])
        return s
    def outline(s, c):
        """Dark edge around everything drawn so far (inside the canvas)."""
        src = s.im.copy()
        for y in range(s.h):
            for x in range(s.w):
                if src.getpixel((x, y))[3]: continue
                if any(0 <= x + a < s.w and 0 <= y + b < s.h and src.getpixel((x + a, y + b))[3] > 200 for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))): s.p(x, y, c)
        return s
    def save(s, name): s.im.save(os.path.join(ART, name + '.png')); return s

def noise2(seed, w, h, cell):
    """Smooth random blobs, 0..1 (wraps around)."""
    r = random.Random(seed)
    gw, gh = max(1, w // cell), max(1, h // cell)
    grid = [[r.random() for _ in range(gw)] for _ in range(gh)]
    def at(x, y):
        fx, fy = x / cell, y / cell
        x0, y0 = int(fx), int(fy); tx, ty = fx - x0, fy - y0
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        a = grid[y0 % gh][x0 % gw] * (1 - tx) + grid[y0 % gh][(x0 + 1) % gw] * tx
        b = grid[(y0 + 1) % gh][x0 % gw] * (1 - tx) + grid[(y0 + 1) % gh][(x0 + 1) % gw] * tx
        return a * (1 - ty) + b * ty
    return at

# ----------------------------------------------------------------- characters ----
SHERIFF = Image.open(os.path.join(ART, 'sheriff_sheet.png')).convert('RGBA')
# The Sheriff's colours by role
ROLE = {'d9a066': 'skin', 'c37f52': 'skin2', '6d4334': 'coat', '8f563b': 'coat2', '4d1f25': 'line', '14521c': 'shirt', '4b692f': 'shirt2',
        '392132': 'belt', 'fba050': 'buckle', '100f20': 'pants0', '222034': 'pants1', '222953': 'pants2', '6a2335': 'tie0', 'ac3232': 'tie',
        '663931': 'coat', '3c1410': 'back', '5c322a': 'back', '45283c': 'line'}

def character(name, colors, heads, extra=None):
    out = Px(144, 20)
    for f in range(9):
        facing = f // 3
        head = heads[facing]
        for y in range(20):
            for x in range(16):
                r, g, b, a = SHERIFF.getpixel((f * 16 + x, y))
                if not a or y < 8: continue
                key = '%02x%02x%02x' % (r, g, b)
                role = ROLE.get(key, 'line')
                if y >= 16 and role in ('line', 'coat', 'coat2', 'skin2') and key in ('4d1f25', '663931', '8f563b'):
                    role = {'4d1f25': 'shoe0', '663931': 'shoe1', '8f563b': 'shoe2'}[key]
                out.p(f * 16 + x, y, colors[role])
        if extra: extra(out, f, facing)
        out.art(f * 16, 0, head, colors['head'])
    out.save(name)

SKIN = dict(skin='#d9a066', skin2='#c37f52')
def pick(**k): return k

# Conductor: navy coat, brass buttons, peaked cap, big white moustache.
C_HEAD = {'O': '#141a38', 'N': '#26346a', 'n': '#3d529c', 'G': '#d8962c', 'g': '#ffe27a', 'B': '#0d0c18', 'S': '#d9a066', 'H': '#c37f52', 'i': '#241a2c', 'W': '#f0ece0', 'w': '#b8b0a8', 'b': '#5a7ad0'}
def conductor_buttons(px, f, facing):
    if facing == 0:
        for y in (10, 12): px.p(f * 16 + 5, y, '#ffd34d'); px.p(f * 16 + 10, y, '#ffd34d')
    if facing == 2: px.rect(f * 16 + 7, 9, 2, 5, '#1c2750')
character('conductor_sheet', pick(**SKIN, coat='#26346a', coat2='#364a8e', line='#141a38', shirt='#e4dcc8', shirt2='#b8b0a0', belt='#141a38', buckle='#ffd34d',
          pants0='#0f1022', pants1='#191b36', pants2='#262b52', tie0='#8a2430', tie='#d0403c', back='#26346a', shoe0='#0d0c18', shoe1='#1c1a2a', shoe2='#332f48', head=C_HEAD), [
    ['....ONbbbbNO....', '...ONnnGGnnNO...', '...ONnnGgnnNO...', '...OGGGgGGGGO...', '..BBBBBBBBBBBB..', '...HSiSSSSiSH...', '...HSSSHHSSSH...', '...wWWWWWWWWw...'],
    ['.....NbbbbN.....', '....ONnnnGGNO...', '....ONnnnGgNO...', '....OGGGGGGGO...', '....ONNNBBBBBB..', '....wHSSSiSSi...', '....HHSSSSSSS...', '.....HSwWWWWW...'],
    ['....ONbbbbNO....', '...ONnnnnnnNO...', '...ONnnnnnnNO...', '...OGGGGGGGGO...', '...ONNNNNNNNO...', '...wHHHHHHHHw...', '...wwHHHHHHww...', '....wwwwwwww....']], conductor_buttons)

# Builder: hard hat with a lamp, big beard, hi-vis vest.
B_HEAD = {'D': '#a85a12', 'Y': '#f0902a', 'y': '#ffc04d', 'L': '#fff6c8', 'K': '#3b3440', 'S': '#d9a066', 'H': '#c37f52', 'i': '#241a2c', 'R': '#6e2a1c', 'r': '#a04a28'}
def hivis(px, f, facing):
    for x in range(16):
        if px.get(f * 16 + x, 11) in (rgb('#d8641c'), rgb('#f0902a')): px.p(f * 16 + x, 11, '#ffee9a')
character('builder_sheet', pick(**SKIN, coat='#d8641c', coat2='#f0902a', line='#7a3216', shirt='#34507e', shirt2='#5276a8', belt='#4a2c12', buckle='#ffd34d',
          pants0='#16213c', pants1='#22345a', pants2='#34507e', tie0='#6e2a1c', tie='#a04a28', back='#d8641c', shoe0='#4a2c12', shoe1='#7a4b22', shoe2='#a8703a', head=B_HEAD), [
    ['.....DYyyYD.....', '....DYYyyYYD....', '...DYYyLLyYYD...', '...DYYyKKyYYD...', '..DDDDDDDDDDDD..', '...HSiSSSSiSH...', '...RSSrrrrSSR...', '...RrrrRRrrrR...', '....RrrrrrrR....'],
    ['.....DYyyYD.....', '....DYYyyYYD....', '....DYyyyyYLL...', '....DYYyyYYKK...', '....DDDDDDDDDD..', '....RHSSSiSSi...', '....RrSSSrrrr...', '.....RrrrrrRr...', '.....Rrrrrrr....'],
    ['.....DYyyYD.....', '....DYYyyYYD....', '...DYYyyyyYYD...', '...DYYyyyyYYD...', '..DDDDDDDDDDDD..', '...RRrRRRRrRR...', '...RRRrRRrRRR...', '....RRRRRRRR....']], hivis)

# Refractor: hooded glass-smith with a glowing visor.
R_HEAD = {'P': '#2e123e', 'p': '#5a2a72', 'q': '#8a44a8', 'v': '#c57ae0', 'X': '#170c22', 'C': '#5ae0e8', 'c': '#dcfcff', 'e': '#2a7fa0', 'S': '#d9a066', 'H': '#c37f52'}
character('refractor_sheet', pick(**SKIN, coat='#4c2362', coat2='#6e3488', line='#26102f', shirt='#1a5a74', shirt2='#4fd0dc', belt='#26102f', buckle='#dcfcff',
          pants0='#120c1c', pants1='#1f1530', pants2='#33224c', tie0='#8a2a80', tie='#e05ad0', back='#4c2362', shoe0='#120c1c', shoe1='#26183a', shoe2='#4a3068', head=R_HEAD), [
    ['......PvqP......', '....PPqvvqPP....', '...PpqqvqqqpP...', '...PpXXXXXXpP...', '..PpXCccCCeXpP..', '..PpXeCCCCeXpP..', '..PpXXXXXXXXpP..', '...PpHSSSSHpP...'],
    ['.....PPvqP......', '....PpqvvqPP....', '...PpqqvqqqqP...', '...PpppqXXXXX...', '...PpppXCccCC...', '...PpppXeCCCe...', '...PpppXXXXXX...', '....PppHSSSS....'],
    ['......PvqP......', '....PPqvvqPP....', '...PpqqvvqqpP...', '...PppqvvqppP...', '..PpppqvvqpppP..', '..PppppqqppppP..', '..PppppppppppP..', '...PPppppppPP...']])

# Training dummy: a scarecrow gunslinger on a post.
D = {'O': '#3b2a1a', 'h': '#8a6a34', 'H': '#6b4a20', 's': '#d9b36c', 'S': '#b88a48', 'x': '#3b2a1a', 'r': '#b8322f', 'w': '#e8d9b0', 'p': '#5e3c1e', 'l': '#7a4b22'}
Px(18, 20).art(0, 0, [
    '......OOOOOO......', '.....OhhhhhhO.....', '.....OHHHHHHO.....', '...OOhhhhhhhhOO...', '....OOOOOOOOOO....', '....OsxsssSxsO....', '....OsssssSSsO....', '....OsxxxxxSsO....',
    '.....OOOOOOOO.....', '.sOOOwwrrrrwwOOOs.', 'ssspwwrrwwrrwwpsss', '.sOOwrrwrrwrrwOOs.', '....wrrwrrwrrw....', '....OwrrwwrrwO....', '....OwwrrrrwwO....', '.....OOOppOOO.....', '.......Oplo.......', '.......Oplo.......', '.....sOOploOs.....', '....ssSSppSSss....'], {**D, 'o': '#3b2a1a'}).save('dummy')

# ----------------------------------------------------------------- held weapons (point right; held at the left end) ----
K, K1, K2, K3 = '#17131f', '#3a3a4a', '#6a7088', '#a8b0c4'
WD, WM, WL = '#4a2c12', '#7a4b22', '#a8703a'
Px(11, 6).art(0, 0, ['.K.KKKKKKKK', 'KKKaabbbbcK', '.KdaaaKKKKK', '.KwwKK.....', 'KwWK.......', 'KKK........'], {'K': K, 'a': K2, 'b': K3, 'c': '#ffffff', 'd': K1, 'w': WM, 'W': WL}).save('held_sheriff')
Px(13, 6).art(0, 0, ['..KKKKKKKKKKK', '.KppvCCCCCcCK', 'KKpppKKKKKKKK', 'KwPPvCCCCCcCK', 'KwKKKKKKKKKKK', 'KK...........'], {'K': K, 'p': '#6e3488', 'P': '#4c2362', 'v': '#c57ae0', 'C': '#5ae0e8', 'c': '#ffffff', 'w': '#33224c'}).save('held_refractor')
Px(12, 7).art(0, 0, ['.KKKKKKK....', 'KyYYYYYKKKKK', 'KYYYYYYbbbcK', 'KKKYYKKKKKKK', '.KwK KaK....', '.KwK KaK....', '.KKK KKK....'], {'K': K, 'Y': '#f0902a', 'y': '#ffc04d', 'b': K2, 'c': K3, 'w': K1, 'a': '#5a5a68'}).save('held_builder')
Px(15, 7).art(0, 0, ['.........KKKK..', '.KKKKKKKKgabbK.', 'KwWwWwWwWgabbbK', 'KwWwWwWwWgabcbK', '.KKKKKKKKgabbK.', '.........KKKK..', '...............'], {'K': K, 'w': WM, 'W': WL, 'a': K1, 'b': K2, 'c': '#ff9a3a', 'g': '#d8962c'}).save('held_conductor')

Px(13, 9).art(0, 0, ['........KKKK.', '.......KbbbaK', '.......KbaaaK', 'KKKKKKKKbaaaK', 'KwWWwWWwbaaaK', 'KKKKKKKKbaaaK', '.......KbaaaK', '.......KaaaaK', '........KKKK.'], {'K': K, 'w': WM, 'W': WL, 'a': K2, 'b': K3}).save('held_hammer')

# ----------------------------------------------------------------- shots ----
Px(8, 5).art(0, 0, ['..KKKKK.', 'oOOyyyyK', 'OyyywwwK', 'oOOyyyyK', '..KKKKK.'], {'K': '#5a2c10', 'o': '#ff8a2a80', 'O': '#ffb347', 'y': '#ffd34d', 'w': '#fffbe0'}).save('sheriff_bullet')
Px(5, 3).art(0, 0, ['.vCC.', 'vCccC', '.vCC.'], {'v': '#8a44a8', 'C': '#5ae0e8', 'c': '#ffffff'}).save('refractor_pellet')
Px(7, 3).art(0, 0, ['K......', 'KabbbcC', 'K......'], {'K': K2, 'a': K2, 'b': K3, 'c': '#e8ecf5', 'C': '#ffffff'}).save('builder_nail')
Px(7, 5).art(0, 0, ['KKKKKKK', 'KbbBbbK', 'KBrrrBK', 'KrrRrrK', 'KKKKKKK'], {'K': '#4a1a12', 'b': '#d8704a', 'B': '#c0583a', 'r': '#a04030', 'R': '#8a3426'}).save('builder_brick')
Px(6, 6).art(0, 0, ['.KKKK.', 'KaabaK', 'KabbrK', 'KarRaK', 'KaaraK', '.KKKK.'], {'K': '#0f0c14', 'a': '#2c2834', 'b': '#4c4658', 'r': '#ff7a2a', 'R': '#ffd34d'}).save('conductor_coal')
Px(12, 8).art(0, 0, ['....rrrrr...', '.r.rOOOOOr..', 'r.rOOyyyyOr.', '.rOOyywwwyOr', 'r.OOyywwwyOr', '.rrOOyyyyOr.', 'r..rOOOOOr..', '....rrrrr...'], {'r': '#c83a1a', 'O': '#ff8a2a', 'y': '#ffd34d', 'w': '#fffbe0'}).save('conductor_ember')
Px(6, 6).art(0, 0, ['.KKKK.', 'KrrrrK', 'KrwwrK', 'KrwrrK', 'KrrrrK', '.KKKK.'], {'K': '#5a1418', 'r': '#e05050', 'w': '#ffe0d0'}).save('dummy_shot')
l = Px(9, 9); l.ring(4.5, 4.5, 4.5, 1.7, '#7a5224'); l.ring(4.5, 4.5, 4.1, 1, '#e8cc90'); l.save('sheriff_lasso')

# Tumbleweed: a tangle of twigs (21 px = its 42-unit radius)
def bramble():
    p = Px(21, 21); r = random.Random(5)
    p.disc(10.5, 10.5, 9.6, '#4a2e14')
    for i in range(34):
        a = r.random() * 6.28; b = a + 1.6 + r.random() * 2
        c = ['#6b4a20', '#8a6430', '#a8803e', '#caa25a'][min(3, i // 9)]
        ra, rb = 6 + r.random() * 4, 5 + r.random() * 5
        p.line(10 + math.cos(a) * ra, 10 + math.sin(a) * ra, 10 + math.cos(b) * rb, 10 + math.sin(b) * rb, c)
    for i in range(12):
        a = i * .53; p.p(10.5 + math.cos(a) * 10, 10.5 + math.sin(a) * 10, '#8a6430')
    for _ in range(26):
        a, d = r.random() * 6.28, r.random() * 8; p.p(10.5 + math.cos(a) * d, 10.5 + math.sin(a) * d, r.choice(['#2c1a0c', '#e8c880', '#2c1a0c']))
    p.save('sheriff_bramble')
bramble()

# ----------------------------------------------------------------- horse (faces right): 2 gallop frames ----
H = {'K': '#24120c', 'B': '#7a4326', 'b': '#9c5c34', 'l': '#bf7c48', 'm': '#33181a', 'w': '#f0e4d0', 'e': '#120a0c', 's': '#8a2a2a', 'S': '#c04a3a', 'h': '#17100e', 'g': '#d8962c'}
BODY = ['.....................KmK....', '....................KmbKK...', '...................KmbblbK..', '..................KmBbbebbK.', '.................KmmBbbbbwwK', '..KK......KKKKK.KmmBBbbKwwwK', '.KmmKKKKKKsSSSsKKmBBbbK.KKK.', 'KmmKbbbbblSgggSlbbBBbbK.....', 'KmKBbbbbbllSSSllbbbbbbK.....', 'KmKBBbbbbbbsssbbbbbbbK......', 'KmKBBBbbbbbbbbbbbbbbBK......', '.KKBBBBBBbbbbbbbBBBBK.......', '..KBBBKKBBBBBBBKKBBBK.......']
LEGS = [['.KBBK...KKKKKKK...KBBKK.....', 'KBBK...............KKBBK....', 'KBK..................KBBK...', 'hhK...................Khh...'],
        ['..KBBK..KKKKKKK..KBBK.......', '...KBBK.........KBBK........', '....KBBK.......KBBK.........', '.....Khh.......hhK..........']]
hs = Px(56, 17)
for i in (0, 1): hs.art(i * 28, 0, BODY + LEGS[i], H)
hs.save('horse')

# ----------------------------------------------------------------- structures ----
w = Px(50, 7, '#3c1812')                                     # brick wall (200 units long at most)
for y0, off in ((1, 0), (4, 4)):
    for x in range(-off, 50, 8):
        c = random.Random(x * 7 + y0).choice([('#b04a32', '#d8704a'), ('#a04030', '#c0583a'), ('#984028', '#b85034')])
        w.rect(x, y0, 7, 2, c[0]); w.rect(x, y0, 7, 1, c[1])
w.rect(0, 0, 50, 1, '#5a2418'); w.save('builder_wall')
m = Px(55, 5)                                                # mirror (220 units long at most)
m.rect(0, 0, 55, 5, '#3a2450'); m.rect(1, 1, 53, 3, '#4fb0d0'); m.rect(1, 1, 53, 1, '#c8f4ff')
for x in range(4, 52, 9): m.rect(x, 1, 3, 1, '#ffffff'); m.p(x + 1, 2, '#e8fcff'); m.p(x - 1, 3, '#8a5ad0'); m.p(x + 3, 3, '#2a7fa0')
m.rect(0, 0, 2, 5, '#c57ae0'); m.rect(53, 0, 2, 5, '#c57ae0'); m.save('refractor_mirror')

def furniture():
    o = '#2e1a0c'
    c = Px(20, 20); c.rect(3, 3, 14, 14, WD); c.rect(4, 4, 12, 12, WM); c.rect(5, 6, 10, 9, '#a04030'); c.rect(5, 6, 10, 2, '#c8604a'); c.rect(6, 9, 8, 5, '#b04a38')
    c.rect(3, 2, 14, 3, WL); c.rect(3, 2, 14, 1, '#c8904e')
    for x in (3, 15): c.rect(x, 15, 2, 3, WD)
    c.outline(o).save('builder_chair')
    t = Px(20, 20); t.disc(10, 10, 9, WD); t.disc(10, 10, 8, WM)
    for y in range(3, 18, 3): t.line(3, y, 16, y, WL) if 4 < y < 16 else None
    t.ring(10, 10, 8.4, 1.2, WL); t.rect(6, 6, 3, 4, '#5a8a4a'); t.p(7, 5, '#c8e0a0'); t.ball(13, 11, 2, '#8a8f9c', '#c8ccd8', '#ffffff'); t.rect(8, 13, 4, 1, '#f0e4d0'); t.outline(o).save('builder_table')
    s = Px(22, 20); s.rect(1, 4, 20, 14, '#5a2430'); s.rect(2, 5, 18, 3, '#a04858'); s.rect(4, 9, 7, 7, '#b85a68'); s.rect(11, 9, 7, 7, '#a84c5c'); s.rect(4, 9, 7, 1, '#d88a90'); s.rect(11, 9, 7, 1, '#c87880')
    s.rect(1, 8, 3, 9, '#8a3a48'); s.rect(18, 8, 3, 9, '#8a3a48'); s.p(7, 12, '#7a2c3a'); s.p(14, 12, '#7a2c3a'); s.outline('#2a1018').save('builder_couch')
furniture()

# ----------------------------------------------------------------- the railway ----
def rails():
    t = Px(8, 17)
    t.rect(1, 0, 4, 17, '#33200f'); t.rect(1, 0, 4, 16, '#5e3c1e'); t.rect(1, 0, 4, 1, '#7a5028'); t.p(2, 6, '#4a2c12'); t.p(3, 11, '#7a5028')
    for y in (3, 12): t.rect(0, y, 8, 2, '#4a4e60'); t.rect(0, y, 8, 1, '#aab2c8'); t.p(2, y + 1, '#17131f')
    t.save('track')
    # Locomotive, seen from above, going right (30 x 23)
    e = Px(32, 23); k = '#0f0c16'
    e.rect(0, 2, 10, 19, k); e.rect(1, 3, 8, 17, '#8a2430'); e.rect(2, 4, 6, 15, '#b83a3c'); e.rect(2, 4, 6, 2, '#d86a58'); e.rect(4, 7, 3, 9, '#6a1a26')  # cab
    e.rect(10, 4, 17, 15, k); e.rect(10, 5, 16, 13, '#232c50'); e.rect(10, 6, 16, 4, '#364a8e'); e.rect(10, 7, 16, 1, '#5a7ad0'); e.rect(10, 15, 16, 2, '#171d38')  # boiler
    for x in (13, 21): e.rect(x, 5, 1, 13, '#d8962c'); e.p(x, 7, '#ffe27a')
    e.ball(17.5, 11.5, 2.6, '#7a4a10', '#d8962c', '#ffe27a'); e.disc(24, 11.5, 2.6, k); e.disc(24, 11.5, 1.6, '#3a3444')   # dome, chimney
    for i in range(5): e.line(26, 3 + i, 31, 9 + i // 2, '#c04a3a'); e.line(26, 19 - i, 31, 13 - i // 2, '#8a2430')   # cowcatcher
    e.rect(27, 9, 4, 5, '#d8962c'); e.rect(28, 10, 3, 3, '#fff6c8')                                                          # lamp
    e.save('train_engine')
    c = Px(25, 23); c.rect(0, 2, 24, 19, k); c.rect(1, 3, 22, 17, '#4a2c12'); c.rect(2, 4, 20, 15, '#241c2c')
    r = random.Random(2)
    for _ in range(46):
        x, y = r.randint(3, 19), r.randint(5, 16); c.rect(x, y, 2, 2, r.choice(['#17131f', '#3a3444', '#2c2834', '#4c4658']))
    for _ in range(5): c.p(r.randint(4, 19), r.randint(6, 16), '#ff7a2a')
    c.rect(1, 3, 22, 1, '#a8703a'); c.rect(1, 19, 22, 1, '#33200f'); c.rect(23, 10, 2, 3, K1); c.save('train_car')
rails()

# ----------------------------------------------------------------- arena floor (the whole 270 x 270 arena in one picture) ----
def floor():
    S = 270; p = Px(S, S); r = random.Random(11)
    n1, n2, n3 = noise2(1, S, S, 45), noise2(2, S, S, 15), noise2(3, S, S, 6)
    tones = ['#453744', '#4c3d4a', '#534350', '#5b4a55']           # dusk sand: calm, so fighters and shots stand out
    for y in range(S):
        for x in range(S):
            v = n1(x, y) * .5 + n2(x, y) * .32 + n3(x, y) * .18 + (.035 if (x + y) % 2 else -.035)  # checker dither between tones
            p.p(x, y, tones[0] if v < .38 else tones[1] if v < .5 else tones[2] if v < .63 else tones[3])
    # the painted duel ring in the middle, worn away in places
    cx = cy = 135
    for y in range(S):
        for x in range(S):
            d = math.hypot(x + .5 - cx, y + .5 - cy); worn = n2(x + 40, y) * .6 + n3(x, y) * .4
            a = math.degrees(math.atan2(y - cy, x - cx)) % 360
            if (57 < d < 60 or 63 < d < 64.2) and worn < .62: p.p(x, y, '#7a6466')
            k = 5; star = 15 / math.cos(math.radians(((a + 90) % (360 / k)) - 180 / k)) * .62           # sheriff's star
            if d < star * (1 + .9 * abs(((a + 90) % 72) - 36) / 36) * .8 and worn < .66: p.p(x, y, '#6e5a5e')
            if 20 < d < 22 and worn < .6: p.p(x, y, '#6e5a5e')
    for x in range(S):                                              # half-way line
        if abs(x - cx) > 66 and x % 12 < 8 and n3(x, 50) < .7: p.rect(cx - 1, x, 2, 1, '#6a5659')
    for _ in range(26):                                             # cracks
        x, y, a = r.randint(8, 262), r.randint(8, 262), r.random() * 6.28
        for _ in range(r.randint(6, 18)):
            p.p(x, y, '#382c3a'); a += r.uniform(-.7, .7); x += math.cos(a); y += math.sin(a)
    for _ in range(90):                                             # pebbles
        x, y = r.randint(6, 262), r.randint(6, 262); p.rect(x, y, 2, 1, '#77666c'); p.rect(x, y + 1, 2, 1, '#3a2e3b')
    for _ in range(34):                                             # dry grass near the edges
        x, y = r.randint(8, 260), r.randint(8, 260)
        if min(x, y, 270 - x, 270 - y) > 46: continue
        for dx, h in ((0, 3), (1, 5), (2, 4), (3, 2)): p.rect(x + dx, y - h, 1, h, r.choice(['#7a7048', '#5f5a40', '#928450']))
        p.rect(x, y, 4, 1, '#382c3a')
    # wooden edge, so you can see where the wall is all the way round
    for i in range(S):
        for d, c in ((0, '#1c1218'), (1, '#6b4530'), (2, '#855a3c'), (3, '#4e3024'), (4, '#2c1e28')):
            if i < d or i >= S - d: continue
            cc = '#2c1a18' if d in (1, 2, 3) and i % 27 == 0 else c
            for x, y in ((i, d), (i, S - 1 - d), (d, i), (S - 1 - d, i)): p.p(x, y, cc)
    for i in range(13, S, 27):
        for x, y in ((i, 2), (i, S - 3), (2, i), (S - 3, i)): p.p(x, y, '#c8a070')
    for x, y in ((3, 3), (S - 10, 3), (3, S - 10), (S - 10, S - 10)):   # corner posts
        p.rect(x, y, 7, 7, '#1c1218'); p.rect(x + 1, y + 1, 5, 5, '#855a3c'); p.rect(x + 1, y + 1, 5, 1, '#b08058'); p.p(x + 3, y + 3, '#ffd34d')
    p.save('arena_floor')
floor()

# ----------------------------------------------------------------- side panels behind the HUD (105 x 270 each) ----
def panel():
    p = Px(105, 270); r = random.Random(4)
    for i in range(7):
        x = i * 15; base = r.choice([('#241822', '#2c1e28', '#1c121c'), ('#271a24', '#30212b', '#1c121c'), ('#221621', '#2a1c26', '#1a1019')])
        p.rect(x, 0, 15, 270, base[0]); p.rect(x, 0, 1, 270, base[2]); p.rect(x + 1, 0, 1, 270, base[1])
        for _ in range(12):
            gx, gy, l = x + r.randint(3, 13), r.randint(0, 260), r.randint(6, 26); p.rect(gx, gy, 1, l, r.choice([base[1], base[2]]))
        kx, ky = x + 7, r.randint(20, 250); p.ring(kx, ky, 3, 1, base[2])
    for y in (0, 128, 264): p.rect(0, y, 105, 6, '#3a2630'); p.rect(0, y, 105, 1, '#573a40'); p.rect(0, y + 5, 105, 1, '#140c14')
    for y in (2, 130, 266):
        for x in range(7, 105, 15): p.rect(x, y, 2, 2, '#8a7a70'); p.p(x + 1, y + 1, '#140c14')
    p.rect(103, 0, 2, 270, '#140c14'); p.rect(102, 0, 1, 270, '#573a40'); p.save('hud_panel')
panel()

# ----------------------------------------------------------------- menu frames (stretched by CSS border-image) ----
def frames():
    def frame(name, face, light, dark, edge='#140c14', rivet=None, size=24):
        p = Px(size, size, edge); s = size
        for x, y in ((0, 0), (s - 1, 0), (0, s - 1), (s - 1, s - 1)): p.im.putpixel((x, y), (0, 0, 0, 0))
        p.rect(1, 1, s - 2, s - 2, light); p.rect(2, 2, s - 3, s - 3, dark); p.rect(2, 2, s - 4, s - 4, face)
        if rivet:
            for x, y in ((3, 3), (s - 5, 3), (3, s - 5), (s - 5, s - 5)): p.rect(x, y, 2, 2, rivet); p.p(x + 1, y + 1, edge)
        p.save(name)
    frame('ui_panel', '#2a1c28', '#8a5c40', '#5a3a30', rivet='#ffd34d')
    frame('ui_button', '#6b4530', '#b08058', '#40281f', size=12)
    frame('ui_button_hot', '#c8862c', '#ffe27a', '#7a4a10', size=12)
    frame('ui_button_on', '#8a2f30', '#e0705a', '#4a141c', size=12)
frames()
Px(13, 13).art(0, 0, ['.....KKK.....', '.....KWK.....', '.....KWK.....', '.....KWK.....', '.....KKK.....', 'KKKKK...KKKKK', 'KWWWK.r.KWWWK', 'KKKKK...KKKKK', '.....KKK.....', '.....KWK.....', '.....KWK.....', '.....KWK.....', '.....KKK.....'], {'K': '#100c18', 'W': '#fff6dc', 'r': '#ff4a3a'}).save('crosshair')

# ----------------------------------------------------------------- title logo ----
def logo():
    from PIL import ImageDraw, ImageFont
    f = ImageFont.truetype(os.path.join(ART, '..', 'fonts', 'duelbound.ttf'), 8)
    t = Image.new('L', (90, 9), 0); d = ImageDraw.Draw(t); d.fontmode = '1'; d.text((1, 0), 'DUELBOUND', font=f, fill=255)
    # The two Ds (first and last letter) get little feet on the left, so they don't read as Os.
    for left in (1, 49):
        for y in range(7):
            row = '#####.' if y in (0, 6) else '.#...#'
            for x in range(6): t.putpixel((left - 1 + x, y + 1), 255 if row[x] == '#' else 0)
    box = t.getbbox(); t = t.crop(box); k = 4; W, Hh = t.width * k, t.height * k
    p = Px(W + 8, Hh + 10)
    on = lambda x, y: 0 <= x < W and 0 <= y < Hh and t.getpixel((x // k, y // k)) > 100
    grad = ['#fff0b0', '#ffe27a', '#ffd34d', '#ffb83a', '#f0902a', '#d8641c', '#b83a24']
    for y in range(Hh + 10):
        for x in range(W + 8):
            X, Y = x - 3, y - 3
            if any(on(X + a, Y + b) for a in (-2, -1, 0, 1, 2) for b in (-5, -4, -3, -2, -1, 0, 1, 2)): p.p(x, y, '#1a0c18')
    for y in range(Hh):
        for x in range(W):
            if on(x, y - 3): p.p(x + 3, y + 3, '#6a1a26')
    for y in range(Hh):
        for x in range(W):
            if not on(x, y): continue
            c = grad[min(6, y * 7 // Hh)]
            if not on(x, y - 1) or not on(x - 1, y): c = '#fffbe0'
            elif (x * 7 + y * 13) % 41 == 0: c = '#a83a20'
            p.p(x + 3, y + 3, c)
    for hx, hy in ((W * .31, 8), (W * .74, 18)):                       # bullet holes
        p.disc(hx, hy, 2.6, '#8a2a1c'); p.disc(hx, hy, 1.7, '#140810')
    p.save('logo'); print('logo', p.w, p.h)
logo()

# ----------------------------------------------------------------- ability icons (20 x 20) ----
def icons():
    THEME = {'sheriff': ('#3c2018', '#5c3222', '#7a4630'), 'refractor': ('#25113a', '#3c1e58', '#57307a'), 'builder': ('#3c2210', '#5e3616', '#80501e'), 'conductor': ('#141c3e', '#22305e', '#344884'), 'all': ('#2a2432', '#403648', '#5a4c62')}
    def base(cls):
        a, b, c = THEME[cls]; p = Px(20, 20, a)
        for y in range(20):
            for x in range(20):
                d = math.hypot(x - 9.5, y - 9.5) + ((x + y) % 2) * .8
                if d < 5.5: p.p(x, y, c)
                elif d < 9: p.p(x, y, b)
        return p
    def put(name, cls, fn):
        over = Px(20, 20); fn(over); over.outline('#0d0a12'); p = base(cls); p.im.alpha_composite(over.im); p.save('icon_' + name)
    def blit(o, file, x, y, flip=False):
        im = Image.open(os.path.join(ART, file + '.png')).convert('RGBA'); o.im.alpha_composite(im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im, (x, y))
    def scaled(o, file, k, x, y, crop=None):
        im = Image.open(os.path.join(ART, file + '.png')).convert('RGBA'); im = im.crop(crop) if crop else im
        im = im.resize((im.width * k, im.height * k), 0); o.im.alpha_composite(im.crop((0, 0, min(im.width, 20 - x), min(im.height, 20 - y))), (x, y))

    def gun(o): blit(o, 'held_sheriff', 3, 8); o.rect(15, 8, 2, 1, '#ffd34d'); o.p(17, 9, '#fff6c8'); o.p(16, 6, '#ff8a2a'); o.p(16, 11, '#ff8a2a')
    def lasso(o): o.ring(11.5, 7, 5.6, 1.7, '#e8cc90'); o.line(3, 17, 7, 11, '#e8cc90'); o.line(4, 17, 8, 11, '#a87c40')
    def bram(o):
        im = Image.open(os.path.join(ART, 'sheriff_bramble.png')).convert('RGBA').crop((3, 3, 18, 18)); o.im.alpha_composite(im, (3, 2)); o.rect(1, 17, 5, 1, '#a8803e')
    def horse(o): o.im.alpha_composite(Image.open(os.path.join(ART, 'horse.png')).convert('RGBA').crop((13, 0, 28, 13)), (3, 3))
    def roll(o): o.ring(11, 10, 6, 2, '#d8a468'); o.rect(12, 3, 6, 6, (0, 0, 0, 0)); o.art(11, 1, ['w...', 'www.', 'wwww', 'www.', 'w...'], {'w': '#ffe0a0'}); [o.rect(1, y, 4, 1, '#c8b8a8') for y in (6, 10, 14)]
    def shotgun(o): blit(o, 'held_refractor', 1, 7); [o.p(x, y, '#dcfcff') for x, y in ((16, 6), (17, 8), (17, 10), (16, 12), (18, 9))]
    def ray(o): o.rect(6, 8, 14, 4, '#c57ae0'); o.rect(6, 9, 14, 2, '#ffffff'); o.ball(5, 10, 4, '#57307a', '#c57ae0', '#f4dcff', '#ffffff')
    def mirror(o):
        o.line(5, 16, 14, 4, '#3a7fa0', 3); o.line(5, 15, 14, 3, '#c8f4ff', 2); o.line(1, 5, 8, 9, '#ffd34d'); o.line(8, 9, 3, 13, '#ffd34d')
    def shatter(o):
        for i in range(8):
            a = i * .785 + .3; o.line(10 + math.cos(a) * 3, 10 + math.sin(a) * 3, 10 + math.cos(a) * (8 if i % 2 else 6), 10 + math.sin(a) * (8 if i % 2 else 6), ['#c8f4ff', '#5ae0e8'][i % 2], 2)
        o.disc(10, 10, 2, '#ffffff')
    def dash(col, hi):
        def fn(o):
            o.art(8, 4, ['aa.....', 'baa....', '.baaa..', '..baaa.', '...baaa', '..baaa.', '.baaa..', 'baa....', 'aa.....'], {'a': hi, 'b': col}); [o.rect(x, y, w, 1, hi) for x, y, w in ((2, 6, 5), (1, 9, 7), (2, 12, 5))]
        return fn
    def nail(o): blit(o, 'held_builder', 2, 6); o.rect(15, 8, 4, 1, '#e8ecf5')
    def hammer(o): o.line(5, 16, 12, 7, WM, 2); o.line(5, 15, 12, 6, WL); o.art(8, 2, ['..KKK....', '.KbbaK...', 'KbbaaaK..', '.KaaaaaK.', '..KaaaaaK', '...KaaaK.', '....KKK..'], {'K': '#23202c', 'b': '#d0d6e4', 'a': '#7c849c'})
    def wall(o):
        for y in range(4): [o.rect(2 + (0 if y % 2 else -2) + x * 6, 4 + y * 3, 5, 2, ['#c0583a', '#a84a30'][(x + y) % 2]) for x in range(4)]
        for y in range(20): o.im.putpixel((0, y), (0, 0, 0, 0)); o.im.putpixel((19, y), (0, 0, 0, 0)); o.im.putpixel((18, y), (0, 0, 0, 0))
    def build(o): o.rect(4, 3, 3, 13, WL); o.rect(4, 9, 11, 3, WM); o.rect(4, 9, 11, 1, '#c8904e'); o.rect(12, 11, 3, 6, WL); o.rect(4, 15, 3, 2, WD); o.rect(13, 2, 1, 5, '#ffe27a'); o.rect(11, 4, 5, 1, '#ffe27a')
    def coal(o): scaled(o, 'conductor_coal', 2, 6, 5); o.p(4, 8, '#ff7a2a'); o.p(3, 11, '#ffb347'); o.p(5, 14, '#ff7a2a'); o.p(2, 14, '#ff7a2a')
    def steam(o): o.rect(1, 8, 5, 4, '#d8962c'); o.rect(1, 8, 5, 1, '#ffe27a'); o.ball(9, 10, 3, '#a8b0c4', '#dfe6ee', '#ffffff'); o.ball(13, 7, 3.6, '#a8b0c4', '#dfe6ee', '#ffffff'); o.ball(14, 13, 3.6, '#a8b0c4', '#dfe6ee', '#ffffff')
    def trk(o):
        for i in range(5): o.line(5 - i * .6, 3 + i * 3.4, 14 + i * .6, 3 + i * 3.4, '#8a5a2c', 2)
        o.line(7, 1, 4, 18, '#c8d0e0', 1); o.line(12, 1, 15, 18, '#c8d0e0', 1)
    def trn(o):
        o.rect(4, 3, 12, 11, '#26346a'); o.rect(5, 4, 10, 9, '#3d529c'); o.disc(10, 8.5, 3.4, '#d8962c'); o.disc(10, 8.5, 2.2, '#fff6c8'); o.rect(8, 1, 4, 2, '#3a3444')
        for i in range(4): o.line(3 + i, 17, 6 + i, 14, '#c04a3a'); o.line(16 - i, 17, 13 - i, 14, '#e0705a')
    def grind(o): o.line(1, 16, 18, 12, '#c8d0e0', 2); o.art(4, 3, ['.....KK...', '....bbbb..', '.....SS...', '...bbbb...', '..b.bb.b..', '....bbb...', '...b...b..', '..b....b..'], {'K': '#0d0c18', 'b': '#5a7ad0', 'S': '#d9a066'}); [o.p(x, y, '#ffd34d') for x, y in ((3, 13), (2, 11), (5, 12), (1, 13))]
    def kick(o): o.art(3, 3, ['.bbb.........', '.bBb.........', '.bBb.........', '.bBBb........', '.bBBBbbb.....', '.wBBBBBBbb...', '.wwwwwwwwww..', '.kk....kkkk..'], {'b': WL, 'B': WM, 'w': WD, 'k': '#17131f'}); [o.p(x, y, '#ffe27a') for x, y in ((16, 5), (17, 8), (16, 12), (15, 3), (18, 10))]
    for n, c, f in (('sheriff_gun', 'sheriff', gun), ('sheriff_lasso', 'sheriff', lasso), ('sheriff_bramble', 'sheriff', bram), ('sheriff_horse', 'sheriff', horse), ('sheriff_roll', 'sheriff', roll),
                    ('refractor_shotgun', 'refractor', shotgun), ('refractor_ray', 'refractor', ray), ('refractor_mirror', 'refractor', mirror), ('refractor_dash', 'refractor', dash('#8a44a8', '#e0a8f4')), ('refractor_shatter', 'refractor', shatter),
                    ('builder_nailgun', 'builder', nail), ('builder_hammer', 'builder', hammer), ('builder_wall', 'builder', wall), ('builder_construction', 'builder', build), ('builder_dash', 'builder', dash('#a85a12', '#ffc04d')),
                    ('conductor_coal', 'conductor', coal), ('conductor_steam', 'conductor', steam), ('conductor_track', 'conductor', trk), ('conductor_train', 'conductor', trn), ('conductor_grind', 'conductor', grind), ('kick', 'all', kick)):
        put(n, c, f)
icons()

if __name__ == '__main__':
    print('art written to', os.path.normpath(ART))
