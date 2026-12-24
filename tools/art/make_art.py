"""
Draws Duelbound's pixel art into public/art/.   Run:  python tools/art/make_art.py

Everything is based on the Sheriff's sheet (public/art/sheriff_sheet.png, drawn by hand, never
overwritten): the other characters reuse his body and walk with their own clothes and heads.
The places and interface are flat and graphic: concrete, black, bone white, blue, pink, hot red. 1 pixel here = 4 world units in the game.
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
R_HEAD = {'P': '#2e123e', 'p': '#5a2a72', 'q': '#8a44a8', 'v': '#c57ae0', 'X': '#3b1c50', 'C': '#5ae0e8', 'c': '#dcfcff', 'e': '#2a7fa0', 'S': '#d9a066', 'H': '#c37f52'}
character('refractor_sheet', pick(**SKIN, coat='#4c2362', coat2='#6e3488', line='#26102f', shirt='#1a5a74', shirt2='#4fd0dc', belt='#26102f', buckle='#dcfcff',
          pants0='#120c1c', pants1='#1f1530', pants2='#33224c', tie0='#8a2a80', tie='#e05ad0', back='#4c2362', shoe0='#120c1c', shoe1='#26183a', shoe2='#4a3068', head=R_HEAD), [
    ['......PvqP......', '....PPqvvqPP....', '...PpqqvqqqpP...', '...PpXXXXXXpP...', '..PpXCccCCeXpP..', '..PpXeCCCCeXpP..', '..PpXXXXXXXXpP..', '...PpHSSSSHpP...'],
    ['.....PPvqP......', '....PpqvvqPP....', '...PpqqvqqqqP...', '...PpppqXXXXX...', '...PpppXCccCC...', '...PpppXeCCCe...', '...PpppXXXXXX...', '....PppHSSSS....'],
    ['......PvqP......', '....PPqvvqPP....', '...PpqqvvqqpP...', '...PppqvvqppP...', '..PpppqvvqpppP..', '..PppppqqppppP..', '..PppppppppppP..', '...PPppppppPP...']])

# Slugger: red cap, white jersey with red pinstripes, eye black, chewing gum.
S_HEAD = {'D': '#8a1024', 'G': '#e0203c', 'g': '#ff7080', 'W': '#ffffff', 'S': '#d9a066', 'H': '#c37f52', 'i': '#241a2c', 'k': '#1a1420', 'r': '#4a2418', 'P': '#ff7ab0', 'p': '#ffc0da'}
def pinstripes(px, f, facing):
    for x in range(1, 16, 3):
        for y in range(9, 16):
            if px.get(f * 16 + x, y) in (rgb('#e4e2da'), rgb('#ffffff')): px.p(f * 16 + x, y, '#f08a94')
    if facing == 2: px.rect(f * 16 + 7, 10, 2, 4, '#e0203c'); px.p(f * 16 + 6, 10, '#e0203c')     # number 1 on the back
character('slugger_sheet', pick(**SKIN, coat='#e4e2da', coat2='#ffffff', line='#a8a89c', shirt='#e0203c', shirt2='#ff7080', belt='#8a1024', buckle='#ffffff',
          pants0='#a8a89c', pants1='#cfcdc4', pants2='#e9e7df', tie0='#8a1024', tie='#ff7080', back='#e4e2da', shoe0='#8a1024', shoe1='#e0203c', shoe2='#ff7080', head=S_HEAD), [
    ['.....DGggGD.....', '....DGGggGGD....', '...DGGGWWGGGD...', '...DGGGWWGGGD...', '..DDDDDDDDDDDD..', '...HSiSSSSiSH...', '...HSkSSSSkSH...', '....HSSPpSSH....'],
    ['.....DGggGD.....', '....DGGggGGD....', '...DGGGggGWWD...', '...DGGGGGGWWG...', '...DDDDDDDDDDDD.', '...rrHSSSiSSi...', '...rHSSSSkSSS...', '....HHSSSSPPp...'],
    ['.....DGggGD.....', '....DGGggGGD....', '...DGGGggGGGD...', '...DGGGGGGGGD...', '...DDDHHHHDDD...', '...rrrrrrrrrr...', '...HrrrrrrrrH...', '....HHHHHHHH....']], pinstripes)

# Mage: pointed hat with a teal band, long pink hair, teal robe down to the floor.
M_HEAD = {'K': '#0e1a24', 't': '#1b3644', 'T': '#2c5866', 'c': '#16c7c0', 'C': '#a8fbf0', 'W': '#e85a94', 'w': '#9c2f62', 'S': '#d9a066', 'H': '#c37f52', 'i': '#241a2c', 'B': '#e0785a', 'r': '#a82840'}
def robe(px, f, facing):
    if facing == 0: px.rect(f * 16 + 7, 9, 2, 2, '#a8fbf0'); px.rect(f * 16 + 7, 11, 2, 5, '#0e3a44')     # a clasp, and the robe's fold
    for y in range(15, 19):                                                                                # down to the floor, with a teal hem
        for x in range(3, 13):
            px.p(f * 16 + x, y, '#16c7c0' if y == 18 else '#14525c' if (x * 3 + f) % 5 == 0 or x in (3, 12) else '#1a6a72')
    for x in (3, 12): px.p(f * 16 + x, 15, None)
character('mage_sheet', pick(**SKIN, coat='#1a6a72', coat2='#2a9298', line='#0e3a44', shirt='#1a6a72', shirt2='#2a9298', belt='#0e3a44', buckle='#a8fbf0',
          pants0='#0e3a44', pants1='#14525c', pants2='#1a6a72', tie0='#0e3a44', tie='#14525c', back='#1a6a72', shoe0='#0e1a24', shoe1='#1b3644', shoe2='#2c5866', head=M_HEAD), [
    ['......KKKK......', '.....KTTtKKK....', '....KTTTTtK.....', '....KcCCcccK....', '.KKTTTTTTTTttKK.', '..wWWWWSSWWWww..', '..wWSiSSSSiSWw..', '..wWSiSSSSiSWw..', '..wWBSSrrSSBWw..', '..wWwHSSSSHwWw..', '...wW......Ww...', '...Ww......wW...'],
    ['....KKK.........', '...KTTTKK.......', '....KTTTTtK.....', '....KccCCccK....', '..KKTTTTTTTttKK.', '..wWWWWWWWSSS...', '..wWWWWSSiSSi...', '..wWWWWHSiSSi...', '..wWWwWWHBSSr...', '...wWWwWw.......', '....wWWw........'],
    ['......KKKK......', '....KKKtTTK.....', '.....KtTTTTK....', '....KccccccK....', '.KKttTTTTTTTTKK.', '..wWWWWWWWWWWw..', '..wWwWWWWWWwWw..', '..wWwWWwWWWwWw..', '..wWwWWwWWWwWw..', '...wWwWwWWwWw...', '...wWwWwWWwWw...', '....wWwwWWWw....', '.....w.wW.w.....']], robe)

# Training dummy: a crash-test dummy on a stand.
def dummy():
    d = Px(18, 20); Y, y, k, W = '#ffd800', '#c8a000', '#0b0b0e', '#ffffff'
    d.disc(9, 5, 4.6, Y); d.rect(9, 1, 4, 4, k); d.rect(5, 5, 4, 4, k); d.disc(9, 5, 1.3, W)
    d.rect(4, 10, 10, 6, Y); d.rect(4, 14, 10, 2, y); d.rect(1, 10, 3, 5, y); d.rect(14, 10, 3, 5, y)
    for i in range(5): d.p(5 + i * 2, 12, k); d.p(6 + i * 2, 13, k)
    d.rect(8, 16, 2, 3, '#74748a'); d.rect(4, 18, 10, 2, k); d.outline(k).save('dummy')
dummy()

# ----------------------------------------------------------------- held weapons (point right; held at the left end) ----
K, K1, K2, K3 = '#17131f', '#3a3a4a', '#6a7088', '#a8b0c4'
WD, WM, WL = '#4a2c12', '#7a4b22', '#a8703a'
Px(11, 6).art(0, 0, ['.K.KKKKKKKK', 'KKKaabbbbcK', '.KdaaaKKKKK', '.KwwKK.....', 'KwWK.......', 'KKK........'], {'K': K, 'a': K2, 'b': K3, 'c': '#ffffff', 'd': K1, 'w': WM, 'W': WL}).save('held_sheriff')
Px(13, 6).art(0, 0, ['..KKKKKKKKKKK', '.KppvCCCCCcCK', 'KKpppKKKKKKKK', 'KwPPvCCCCCcCK', 'KwKKKKKKKKKKK', 'KK...........'], {'K': K, 'p': '#6e3488', 'P': '#4c2362', 'v': '#c57ae0', 'C': '#5ae0e8', 'c': '#ffffff', 'w': '#33224c'}).save('held_refractor')
Px(12, 7).art(0, 0, ['.KKKKKKK....', 'KyYYYYYKKKKK', 'KYYYYYYbbbcK', 'KKKYYKKKKKKK', '.KwK KaK....', '.KwK KaK....', '.KKK KKK....'], {'K': K, 'Y': '#f0902a', 'y': '#ffc04d', 'b': K2, 'c': K3, 'w': K1, 'a': '#5a5a68'}).save('held_builder')
Px(15, 7).art(0, 0, ['.........KKKK..', '.KKKKKKKKgabbK.', 'KwWwWwWwWgabbbK', 'KwWwWwWwWgabcbK', '.KKKKKKKKgabbK.', '.........KKKK..', '...............'], {'K': K, 'w': WM, 'W': WL, 'a': K1, 'b': K2, 'c': '#ff9a3a', 'g': '#d8962c'}).save('held_conductor')

Px(13, 9).art(0, 0, ['........KKKK.', '.......KbbbaK', '.......KbaaaK', 'KKKKKKKKbaaaK', 'KwWWwWWwbaaaK', 'KKKKKKKKbaaaK', '.......KbaaaK', '.......KaaaaK', '........KKKK.'], {'K': K, 'w': WM, 'W': WL, 'a': K2, 'b': K3}).save('held_hammer')

Px(17, 5).art(0, 0, ['K.......KKKKKKKK.', 'KKKKKKKKWwwwwwwwK', 'KGgGgwwWWWWWwwwbK', 'KKKKKKKKbbbbbbbbK', 'K.......KKKKKKKK.'], {'K': K, 'G': '#8a1024', 'g': '#ff7080', 'w': '#d8a468', 'W': '#f4d0a0', 'b': '#a8703a'}).save('held_slugger')
Px(11, 11).art(0, 0, ['..KKKKKKK..', '.KlKlKlmmK.', 'KlmKmKmmKmK', 'KlmKmKmKmmK', 'KmmmmmKmmmK', 'KmmddddmmKK', 'KmdddddmKmK', 'KmdddddmmmK', '.KmdddmmmK.', '..KmmmmmK..', '...KKKKK...'], {'K': '#2e160a', 'l': '#d08a50', 'm': '#a05a2c', 'd': '#6e3818'}).save('slugger_glove')

TEAL = {'K': '#0b2a30', 'g': '#d8c890', 'w': '#5a4a6a', 'W': '#8a78a0', 'd': '#0c8a90', 'c': '#16c7c0', 'C': '#a8fbf0', 'x': '#ffffff'}
Px(16, 7).art(0, 0, ['...........KKK..', '..........KcCcK.', 'KKKKKKKKKKKcxCcK', 'KwWwWwWgggKccCcK', 'KKKKKKKKKKKdccdK', '..........KdccK.', '...........KKK..'], TEAL).save('held_mage')

# ----------------------------------------------------------------- shots ----
Px(9, 5).art(0, 0, ['...KKKKK.', '.dKcCCCcK', 'dcKCxxxCK', '.dKcCCCcK', '...KKKKK.'], TEAL).save('mage_bolt')
Px(6, 3).art(0, 0, ['.KKKK.', 'KcCxCK', '.KKKK.'], TEAL).save('mage_shard')
Px(11, 11).art(0, 0, ['....KKK....', '..KKcCcKK..', '.KcCKKKCcK.', '.KCK...KCK.', 'KcK..C..KcK', 'KCK.CxC.KCK', 'KcK..C..KcK', '.KCK...KCK.', '.KcCKKKCcK.', '..KKcCcKK..', '....KKK....'], TEAL).save('mage_banish')
Px(12, 15).art(0, 0, ['.....KK.....', '....KCcK....', '...KCCccK...', '...KCxccK...', '..KCCxccdK..', '..KCCcccdK..', '..KCxcccdK..', '..KCCcccdK..', '..KCCccddK..', '..KcCccddK..', '...KCcddK...', '.KKKccdKKKK.', 'KwWWKKKWwWwK', 'KKwwwwwwwwKK', '..KKKKKKKK..'], TEAL).save('mage_crystal')
Px(8, 8).art(0, 0, ['..KKKK..', '.KwwwwK.', 'KrwwwwrK', 'KwrwwrwK', 'KwrwwrwK', 'KrwwwwrK', '.KgwwgK.', '..KKKK..'], {'K': '#0b0b0e', 'w': '#ffffff', 'g': '#c8c6be', 'r': '#e0203c'}).save('slugger_ball')
Px(15, 11).art(0, 0, ['.....gggGGG....', '..g.gGGGLLLLG..', '.g.gGLLKKKKLLG.', 'g.gGLLKwwwwKLG.', '..GLLKrwwwwrKLG', '.gGLLKwrwwrwKLG', '..GLLKrwwwwrKLG', 'g.gGLLKwwwwKLG.', '.g.gGLLKKKKLLG.', '..g.gGGGLLLLG..', '.....gggGGG....'], {'K': '#0b0b0e', 'w': '#ffffff', 'r': '#e0203c', 'L': '#ffffff', 'G': '#ff7080', 'g': '#e0203c'}).save('slugger_return')
Px(8, 5).art(0, 0, ['..KKKKK.', 'oOOyyyyK', 'OyyywwwK', 'oOOyyyyK', '..KKKKK.'], {'K': '#5a2c10', 'o': '#ff8a2a80', 'O': '#ffb347', 'y': '#ffd34d', 'w': '#fffbe0'}).save('sheriff_bullet')
Px(5, 3).art(0, 0, ['.vCC.', 'vCccC', '.vCC.'], {'v': '#8a44a8', 'C': '#5ae0e8', 'c': '#ffffff'}).save('refractor_pellet')
Px(7, 3).art(0, 0, ['K......', 'KabbbcC', 'K......'], {'K': K2, 'a': K2, 'b': K3, 'c': '#e8ecf5', 'C': '#ffffff'}).save('builder_nail')
Px(7, 5).art(0, 0, ['KKKKKKK', 'KbbBbbK', 'KBrrrBK', 'KrrRrrK', 'KKKKKKK'], {'K': '#4a1a12', 'b': '#d8704a', 'B': '#c0583a', 'r': '#a04030', 'R': '#8a3426'}).save('builder_brick')
Px(6, 6).art(0, 0, ['.KKKK.', 'KaabaK', 'KabbrK', 'KarRaK', 'KaaraK', '.KKKK.'], {'K': '#0f0c14', 'a': '#2c2834', 'b': '#4c4658', 'r': '#ff7a2a', 'R': '#ffd34d'}).save('conductor_coal')
Px(12, 8).art(0, 0, ['....rrrrr...', '.r.rOOOOOr..', 'r.rOOyyyyOr.', '.rOOyywwwyOr', 'r.OOyywwwyOr', '.rrOOyyyyOr.', 'r..rOOOOOr..', '....rrrrr...'], {'r': '#c83a1a', 'O': '#ff8a2a', 'y': '#ffd34d', 'w': '#fffbe0'}).save('conductor_ember')
Px(6, 6).art(0, 0, ['.KKKK.', 'KrrrrK', 'KrwwrK', 'KrwrrK', 'KrrrrK', '.KKKK.'], {'K': '#5a1418', 'r': '#e05050', 'w': '#ffe0d0'}).save('dummy_shot')
l = Px(9, 9); l.ring(4.5, 4.5, 4.5, 1.7, '#7a5224'); l.ring(4.5, 4.5, 4.1, 1, '#e8cc90'); l.save('sheriff_lasso')
l = Px(9, 9); l.ring(4.5, 4.5, 4.5, 1.7, '#2c3448'); l.ring(4.5, 4.5, 4.1, 1, '#a8b4cc'); [l.p(x, y, '#ffffff') for x, y in ((4, 0), (8, 4), (4, 8), (0, 4), (1, 1), (7, 7))]; l.save('conductor_tie')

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

# ----------------------------------------------------------------- lettering, printed on things ----
from PIL import ImageDraw, ImageFont
def lettering(px, x, y, word, c, size=8, font='duelbound-wide'):
    f = ImageFont.truetype(os.path.join(ART, '..', 'fonts', font + '.ttf'), size)
    m = Image.new('L', (px.w, px.h), 0); d = ImageDraw.Draw(m); d.fontmode = '1'; d.text((x, y), word, font=f, fill=255, anchor='lt')
    for j in range(px.h):
        for i in range(px.w):
            if m.getpixel((i, j)) > 100: px.p(i, j, c)
def barcode(px, x, y, w, h, c, seed=1):
    r = random.Random(seed); i = 0
    while i < w:
        t = r.choice([1, 1, 2, 3]); px.rect(x + i, y, min(t, w - i), h, c); i += t + r.choice([1, 1, 2])
def cross(px, x, y, c, r=2): px.rect(x - r, y, r * 2 + 1, 1, c); px.rect(x, y - r, 1, r * 2 + 1, c)

# ----------------------------------------------------------------- arena floor (the whole 270 x 270 arena in one picture) ----
def floor():
    # Poured concrete with print on it. Low contrast on purpose: the only strong colours in the arena are things that matter.
    S = 270; p = Px(S, S); r = random.Random(11); n1, n2 = noise2(1, S, S, 45), noise2(2, S, S, 10)
    base, joint, ink = ['#a9aba9', '#adafad', '#b1b3b1'], '#9b9d9c', '#8f9191'
    for y in range(S):
        for x in range(S):
            v = n1(x, y) * .7 + n2(x, y) * .3
            p.p(x, y, base[0] if v < .42 else base[1] if v < .58 else base[2])
    for _ in range(420): p.p(r.randint(0, 269), r.randint(0, 269), r.choice(['#9fa1a0', '#b8bab8']))
    lettering(p, 24, 100, '1V1', '#a1a3a2', 72)                         # giant print, one shade darker than the slab
    for i in range(45, S, 45): p.rect(i, 0, 1, S, joint); p.rect(0, i, S, 1, joint)
    for y in range(S):                                                   # duel ring
        for x in range(S):
            d = math.hypot(x + .5 - 135, y + .5 - 135); a = math.degrees(math.atan2(y - 135, x - 135)) % 30
            if 59 < d < 60.2 or (62 < d < 65 and a < 3): p.p(x, y, ink)
    for i in range(45, S, 45):
        for j in range(45, S, 45): cross(p, i, j, '#6e7070')
    for x, y, fl in ((12, 12, 0), (222, 12, 0), (12, 250, 0), (222, 250, 0)): barcode(p, x, y, 36, 6, ink, x + y)
    lettering(p, 12, 22, 'SECTOR 01', ink, 8, 'duelbound'); lettering(p, 205, 240, 'DUELBOUND', ink, 8, 'duelbound')
    for i in range(6): p.rect(12 + i * 5, 131, 3, 8, ink); p.rect(231 + i * 5, 131, 3, 8, ink)
    for i in range(S):                                                   # the edge: black, with ruler marks
        for d in range(3):
            for x, y in ((i, d), (i, S - 1 - d), (d, i), (S - 1 - d, i)): p.p(x, y, '#0b0b0e')
        if i % 9 == 0 or i % 45 == 0:
            for d in range(3, 7 if i % 45 == 0 else 5):
                for x, y in ((i, d), (i, S - 1 - d), (d, i), (S - 1 - d, i)): p.p(x, y, '#3a3b3d')
    p.save('arena_floor')
floor()

# ----------------------------------------------------------------- side panels behind the HUD (105 x 270 each) ----
def panel():
    p = Px(105, 270, '#0b0b0e')
    for y in range(4, 270, 7):
        for x in range(4, 102, 7): p.p(x, y, '#1e1e24')
    p.rect(102, 0, 1, 270, '#2c2c34')
    for y in range(0, 270, 9): p.rect(98 if y % 45 == 0 else 100, y, 5 if y % 45 == 0 else 3, 1, '#3c3c46')
    p.rect(7, 131, 91, 1, '#3c3c46'); cross(p, 7, 131, '#e9e7df'); cross(p, 97, 131, '#e9e7df')
    p.save('hud_panel')
panel()

Px(13, 13).art(0, 0, ['.....KKK.....', '.....KWK.....', '.....KWK.....', '.....KWK.....', '.....KKK.....', 'KKKKK...KKKKK', 'KWWWK.r.KWWWK', 'KKKKK...KKKKK', '.....KKK.....', '.....KWK.....', '.....KWK.....', '.....KWK.....', '.....KKK.....'], {'K': '#100c18', 'W': '#fff6dc', 'r': '#ff4a3a'}).save('crosshair')

# ----------------------------------------------------------------- film grain over the menus (one speck = one interface pixel) ----
def grain():
    p = Px(128, 128); r = random.Random(9)
    for y in range(128):
        for x in range(128):
            v = r.gauss(0, 1)
            p.im.putpixel((x, y), (255, 255, 255, min(120, int(v * 26))) if v > 0 else (0, 0, 0, min(120, int(-v * 26))))
    p.save('grain')
grain()

# ----------------------------------------------------------------- title logo ----
def logo():
    # Two slabs of heavy type, cut through by a slash: DUEL on black, BOUND on pink.
    p = Px(232, 84); k = 5; ink, pink, blue, paper = '#0b0b0e', '#ff5fb0', '#43b4ff', '#e9e7df'
    def big(word, x, y, c, scale):
        t = Px(len(word) * 11, 8); lettering(t, 0, 0, word, c)
        for j in range(t.h):
            for i in range(t.w):
                if t.get(i, j)[3]: p.rect(x + i * scale, y + j * scale, scale, scale, c)
    p.rect(0, 0, 188, 41, ink); big('DUEL', 5, 3, paper, k)
    p.rect(0, 41, 232, 43, pink); big('BOUND', 5, 45, ink, k)
    for i in range(41): p.rect(196 + (40 - i) // 3, i, 7, 1, blue); p.rect(207 + (40 - i) // 3, i, 3, 1, ink)
    p.save('logo'); print('logo', p.w, p.h)
logo()

# ----------------------------------------------------------------- trophies (12 x 12), one per difficulty ----
for name, dark, mid, light in (('easy', '#565668', '#8a8aa0', '#d0d0dc'), ('normal', '#8a4a1c', '#d07a34', '#ffc890'), ('hard', '#1c2ac0', '#3d5bff', '#a8b8ff'), ('expert', '#a81560', '#ff3d9a', '#ffc0de'), ('insane', '#a01020', '#ff2a1a', '#ffd0c8')):
    Px(12, 12).art(0, 0, ['.KKKKKKKKKK.', 'KmmmlmmmdmdK', 'KmKmlmmmdKdK', 'KmKmlmmmdKdK', 'KmmmlmmmdmdK', '.KKKmlmdKKK.', '...KKmdKK...', '....KmdK....', '....KmdK....', '..KKKmdKKK..', '..KmmmmmdK..', '..KKKKKKKK..'], {'K': '#0b0b0e', 'd': dark, 'm': mid, 'l': light}).save('trophy_' + name)

# ----------------------------------------------------------------- ability icons (20 x 20) ----
def icons():
    # Flat two-colour blocks: the class colour with a darker slab cut across the corner.
    THEME = {'sheriff': ('#ff8a00', '#d86a00'), 'refractor': ('#a34dff', '#7a2ad0'), 'builder': ('#ffd000', '#e0a800'), 'conductor': ('#3d6bff', '#2446cc'), 'slugger': ('#e0203c', '#a81028'), 'mage': ('#16c7c0', '#0c8a90'), 'all': ('#d0cec6', '#a8a69e')}
    def base(cls):
        a, b = THEME[cls]; p = Px(20, 20, a)
        for y in range(20):
            for x in range(20):
                if x + y > 25: p.p(x, y, b)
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
    def tie(o): o.ring(13, 6.5, 5.6, 1.6, '#c8d0e0'); [o.rect(x, y, 3, 2, c) for x, y, c in ((8, 11, '#8a94a8'), (6, 13, '#e8ecf5'), (3, 14, '#8a94a8'), (1, 16, '#e8ecf5'))]; o.line(9, 17, 18, 13, '#ffd34d')
    def trk(o):
        for i in range(5): o.line(5 - i * .6, 3 + i * 3.4, 14 + i * .6, 3 + i * 3.4, '#8a5a2c', 2)
        o.line(7, 1, 4, 18, '#c8d0e0', 1); o.line(12, 1, 15, 18, '#c8d0e0', 1)
    def trn(o):
        o.rect(4, 3, 12, 11, '#26346a'); o.rect(5, 4, 10, 9, '#3d529c'); o.disc(10, 8.5, 3.4, '#d8962c'); o.disc(10, 8.5, 2.2, '#fff6c8'); o.rect(8, 1, 4, 2, '#3a3444')
        for i in range(4): o.line(3 + i, 17, 6 + i, 14, '#c04a3a'); o.line(16 - i, 17, 13 - i, 14, '#e0705a')
    def bbat(o): o.line(3, 16, 7, 12, WM, 2); o.line(7, 12, 14, 4, '#a8703a', 4); o.line(7, 11, 14, 3, '#f4d0a0', 3); o.line(3, 16, 5, 14, '#ffffff', 2)
    def popup(o): blit(o, 'slugger_ball', 6, 2); o.rect(9, 12, 2, 5, '#ffffff'); o.rect(5, 14, 1, 3, '#ffffff'); o.rect(14, 14, 1, 3, '#ffffff')
    def mitt(o): blit(o, 'slugger_glove', 5, 5); [o.rect(x, y, 3, 1, '#ffffff') for x, y in ((1, 4), (0, 8), (1, 12))]
    def curve(o):
        for i in range(24):
            a = math.pi - i * .125; o.rect(9 + math.cos(a) * 7, 16 - math.sin(a) * 12, 2, 2, '#ffffff' if i % 5 < 3 else '#8a1024')
        blit(o, 'slugger_ball', 11, 10)
    def mstaff(o): blit(o, 'held_mage', 1, 7); [o.p(x, y, '#ffffff') for x, y in ((17, 4), (18, 8), (17, 14), (11, 4))]
    def ley(o):
        for a, b in (((4, 15), (9, 3)), ((9, 3), (16, 13)), ((4, 15), (16, 13))): o.line(*a, *b, '#ffffff')
        for x, y in ((4, 15), (9, 3), (16, 13)): o.art(x - 1, y - 2, ['.C.', 'CcC', 'CcC', '.d.'], TEAL)
    def cryst(o): blit(o, 'mage_crystal', 4, 2)
    def ban(o): blit(o, 'mage_banish', 7, 2); o.line(2, 17, 6, 13, '#ffffff'); o.line(2, 13, 4, 11, '#a8fbf0'); o.line(6, 17, 8, 15, '#a8fbf0')
    def blk(o): blit(o, 'mage_crystal', 8, 2); [o.rect(x, y, w, 1, '#ffffff') for x, y, w in ((1, 6, 6), (3, 9, 4), (0, 12, 7))]
    def kick(o): o.art(3, 3, ['.bbb.........', '.bBb.........', '.bBb.........', '.bBBb........', '.bBBBbbb.....', '.wBBBBBBbb...', '.wwwwwwwwww..', '.kk....kkkk..'], {'b': WL, 'B': WM, 'w': WD, 'k': '#17131f'}); [o.p(x, y, '#ffe27a') for x, y in ((16, 5), (17, 8), (16, 12), (15, 3), (18, 10))]
    for n, c, f in (('sheriff_gun', 'sheriff', gun), ('sheriff_lasso', 'sheriff', lasso), ('sheriff_bramble', 'sheriff', bram), ('sheriff_horse', 'sheriff', horse), ('sheriff_roll', 'sheriff', roll),
                    ('refractor_shotgun', 'refractor', shotgun), ('refractor_ray', 'refractor', ray), ('refractor_mirror', 'refractor', mirror), ('refractor_dash', 'refractor', dash('#8a44a8', '#e0a8f4')), ('refractor_shatter', 'refractor', shatter),
                    ('builder_nailgun', 'builder', nail), ('builder_hammer', 'builder', hammer), ('builder_wall', 'builder', wall), ('builder_construction', 'builder', build), ('builder_dash', 'builder', dash('#a85a12', '#ffc04d')),
                    ('conductor_coal', 'conductor', coal), ('conductor_tie', 'conductor', tie), ('conductor_track', 'conductor', trk), ('conductor_train', 'conductor', trn), ('conductor_dash', 'conductor', dash('#2c4fc0', '#a8c0ff')), ('kick', 'all', kick),
                    ('slugger_bat', 'slugger', bbat), ('slugger_pop', 'slugger', popup), ('slugger_glove', 'slugger', mitt), ('slugger_curveball', 'slugger', curve), ('slugger_dash', 'slugger', dash('#8a1024', '#ffffff')),
                    ('mage_staff', 'mage', mstaff), ('mage_ley', 'mage', ley), ('mage_crystal', 'mage', cryst), ('mage_banish', 'mage', ban), ('mage_blink', 'mage', blk)):
        put(n, c, f)
icons()

# ----------------------------------------------------------------- the browser tab's icon, and the picture for shared links ----
def share():
    root = os.path.join(ART, '..')
    def front(name): return Image.open(os.path.join(ART, name + '_sheet.png')).convert('RGBA').crop((0, 0, 16, 20))
    fav = Px(16, 16, '#ff5fae'); fav.im.alpha_composite(front('sheriff').crop((0, 0, 16, 16)))
    fav.im.resize((64, 64), 0).save(os.path.join(root, 'favicon.png'))
    o = Px(400, 210, '#e8e6df')
    for i, (n, c) in enumerate((('sheriff', '#ff8a00'), ('refractor', '#a34dff'), ('builder', '#ffd000'), ('conductor', '#3d6bff'), ('slugger', '#e0203c'), ('mage', '#16c7c0'))):
        o.rect(i * 67, 112, 67, 98, c); o.im.alpha_composite(front(n).resize((64, 80), 0), (i * 67 + 1, 124))
    logo = Image.open(os.path.join(ART, 'logo.png')).convert('RGBA'); logo = logo.crop(logo.getbbox())
    o.im.alpha_composite(logo, ((400 - logo.width) // 2, (112 - logo.height) // 2))
    o.im.convert('RGB').resize((1200, 630), 0).save(os.path.join(root, 'share.png'), optimize=True)
share()

if __name__ == '__main__':
    print('art written to', os.path.normpath(ART))
