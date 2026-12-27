"""
Draws Duelbound's pixel art into public/art/.   Run:  python tools/art/make_art.py

The fighters are in characters.py, everything else is here. The places and interface are flat and graphic:
concrete, black, bone white, blue, pink, hot red. 1 pixel here = 3 world units in the game (ART_PIXEL in
src/config/assets.ts), so the arena is 360 pixels wide and a fighter is 21 x 27.
To replace any picture with your own, just save over the PNG (and don't run this script again,
or delete its line here).
"""
import math, os, random, sys
from collections import Counter
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import animals, characters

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

class Big:
    """Shapes drawn eight times too large and then squeezed: every pixel takes the colour that fills most of it. No blur."""
    K = 8
    def __init__(s, w, h):
        s.w, s.h = w, h; s.im = Image.new('RGBA', (w * s.K, h * s.K), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im)
    def _c(s, c): return rgb(c) if c else (0, 0, 0, 0)          # None = cut a hole
    def poly(s, pts, c): s.d.polygon([(x * s.K, y * s.K) for x, y in pts], fill=s._c(c)); return s
    def oval(s, cx, cy, rx, ry, c): s.d.ellipse([(cx - rx) * s.K, (cy - ry) * s.K, (cx + rx) * s.K - 1, (cy + ry) * s.K - 1], fill=s._c(c)); return s
    def rect(s, x, y, w, h, c): s.d.rectangle([x * s.K, y * s.K, (x + w) * s.K - 1, (y + h) * s.K - 1], fill=s._c(c)); return s
    def path(s, pts, t, c):
        """A thick line with round joints."""
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]): s.d.line([x0 * s.K, y0 * s.K, x1 * s.K, y1 * s.K], fill=s._c(c), width=round(t * s.K))
        for x, y in pts: s.oval(x, y, t / 2, t / 2, c)
        return s
    def arc(s, cx, cy, r, t, a0, a1, c, ry=None):
        n = max(4, int(abs(a1 - a0) / 6))
        return s.path([(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, cy + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * (ry or r)) for i in range(n + 1)], t, c)
    def px(s):
        out = Px(s.w, s.h); src = s.im.load()
        for y in range(s.h):
            for x in range(s.w):
                c = Counter(src[x * s.K + i, y * s.K + j] for j in range(s.K) for i in range(s.K)).most_common(1)[0][0]
                if c[3]: out.im.putpixel((x, y), c)
        return out

# ----------------------------------------------------------------- characters ----
characters.draw_all(Px)

# Training dummy: a crash-test dummy on a stand.
def dummy():
    d = Px(24, 27); Y, H, y, k, W = '#ffd800', '#ffee7a', '#c8a000', '#0b0b0e', '#ffffff'
    d.disc(12, 7, 6, k)
    for j in range(1, 13):
        for i in range(6, 18):
            if (i + .5 - 12) ** 2 + (j + .5 - 7) ** 2 <= 27: d.p(i, j, k if (i < 12) != (j < 7) else (H if i > 14 and j < 5 else Y))
    d.disc(12, 7, 1.6, W)
    d.rect(6, 13, 12, 9, Y); d.rect(15, 13, 3, 9, H); d.rect(6, 19, 12, 3, y); d.rect(2, 13, 3, 7, y); d.rect(19, 13, 3, 7, Y); d.rect(2, 20, 3, 1, k); d.rect(19, 20, 3, 1, k)
    for i in range(12): d.p(6 + i, 16 + (i // 2) % 2, k); d.p(6 + i, 17 + (i // 2) % 2, k)
    d.rect(11, 22, 2, 3, '#74748a'); d.rect(6, 24, 12, 2, '#3a3a44'); d.rect(6, 24, 12, 1, '#74748a'); d.outline(k).save('dummy')
dummy()

# ----------------------------------------------------------------- held weapons (point right; held at the left end) ----
K, K1, K2, K3 = '#17131f', '#3a3a4a', '#6a7088', '#a8b0c4'
WD, WM, WL = '#4a2c12', '#7a4b22', '#a8703a'
def drawn(name, rows, pal):
    assert len({len(r) for r in rows}) == 1, (name, [len(r) for r in rows])
    return Px(len(rows[0]), len(rows)).art(0, 0, rows, pal).save(name)
animals.draw_all(Px, Big, drawn)
drawn('held_sheriff', ['.KK..KKKKKKKKKK', 'KdaKKabbbbbbbcK', 'KaaabKaaaaaaadK', 'KdaaKbKKKKKKKKK', '.KaaabKK.......', '.KwwKKK........', 'KwWwK..........', 'KWwK...........', '.KK............'],
      {'K': K, 'a': K2, 'b': K3, 'c': '#ffffff', 'd': K1, 'w': WM, 'W': WL})
drawn('held_refractor', ['..KKKKKKKKKKKKKKK', '.KpvvCCCCCCCCCcxK', 'KppppKKKKKKKKKKKK', 'KpPPpvCCCCCCCCcxK', 'KwPPpKKKKKKKKKKKK', 'KwwKKPpKKK.......', 'KwwK.KKK.........', '.KK..............'],
      {'K': K, 'p': '#6e3488', 'P': '#4c2362', 'v': '#c57ae0', 'C': '#5ae0e8', 'c': '#a8f4f8', 'x': '#ffffff', 'w': '#33224c'})
drawn('held_builder', ['.KKKKKKKKK......', 'KyyYYYYYYYKKKKK.', 'KyYYYYYYYYbbbbcK', 'KDYYYDDDYYaaaacK', 'KKKDYYKKKKKKKKK.', '..KwwK.KaaK.....', '..KwWK.KabK.....', '..KwWK.KabK.....', '..KKKK.KKKK.....'],
      {'K': K, 'Y': '#f0902a', 'y': '#ffc04d', 'D': '#b8601a', 'b': K3, 'c': '#ffffff', 'w': K1, 'W': '#5a5a68', 'a': K2})
drawn('held_conductor', ['............KKKKKK..', '............KbbbaaK.', 'KKK.KKKKKKKKgbbaaadK', 'KwKKWwWwWwWwgbaaaacK', 'KwKKdwwwwwwwgbaaaacK', 'KKK.KKKKKKKKgbbaaadK', '............KbbbaaK.', '............KKKKKK..'],
      {'K': K, 'w': WM, 'W': WL, 'd': WD, 'a': K1, 'b': K2, 'c': '#ff9a3a', 'g': '#d8962c'})
drawn('held_hammer', ['..........KKKKKK.', '.........KbbbbaaK', '.........KbbaaaaK', '.........KbaaaaaK', 'KKKKKKKKKKbaaaaaK', 'KwWWwWWwWWbaaaadK', 'KddwwwwwwwbaaaadK', 'KKKKKKKKKKbaaaadK', '.........KbaaaadK', '.........KaaaaddK', '.........KaaadddK', '..........KKKKKK.'],
      {'K': K, 'w': WM, 'W': WL, 'd': K1, 'a': K2, 'b': K3})
drawn('held_slugger', ['KK.........KKKKKKKKKK..', 'KDKKKKKKKKKWWWWWWWWWWK.', 'KDGgGgGwwwwWwwwwwwwwwwK', 'KDGgGgGbbbbwwwwwwwwwwbK', 'KDKKKKKKKKKbbbbbbbbbbK.', 'KK.........KKKKKKKKKK..'],
      {'K': K, 'D': '#8a1024', 'G': '#8a1024', 'g': '#ff7080', 'w': '#d8a468', 'W': '#f4d0a0', 'b': '#a8703a'})
TEAL = {'K': '#0b2a30', 'g': '#d8c890', 'w': '#5a4a6a', 'W': '#8a78a0', 'd': '#0c8a90', 'c': '#16c7c0', 'C': '#a8fbf0', 'x': '#ffffff'}
drawn('held_mage', ['.............KKKK....', '............KgggKKK..', 'KKKKKKKKKKKKKKKgKCcK.', 'KwWwWwWwWwWwggKcCxCcK', 'KwwwwwwwwwwwggKdcCccK', 'KKKKKKKKKKKKKKKgKdcK.', '............KgggKKK..', '.............KKKK....'], TEAL)

STEEL = {'K': '#101820', 'W': '#ffffff', 'w': '#c4ccd8', 's': '#8a94a4', 'D': '#14713a', 'G': '#2fbf5b', 'g': '#7ae89a', 'y': '#e8b83a', 'Y': '#fff0a0'}
drawn('held_fencer', ['..KKK.....................', '.KyYyK....................', 'KKyKyKKKKKKKKKKKKKKKKKKKK.', 'DGgKYWWWWWWWWWWWWWWWWWWWWK', 'KKyKyKKKKKKKKKKKKKKKKKKKK.', '.KyyyK....................', '..KKK.....................'], STEEL)
drawn('fencer_dagger', ['.....KKK........', 'KKKKKKyKKKKKKK..', 'KDGgGgYWWWWWWWKK', 'KKKKKKywwwwwwK..', '.....KKKKKKKK...'], STEEL)
def edge():
    b = Big(12, 23); b.oval(-1.6, 11.5, 12.6, 10.8, '#2fbf5b').oval(-3.4, 11.5, 12.6, 10.8, '#ffffff').oval(-7, 11.5, 12.6, 11.6, None)
    b.px().outline('#101820').save('fencer_edge')
edge()
BW = {'K': '#0b0b0e', 'W': '#ffffff', 'w': '#cfcdc6', 'v': '#918f8b'}
drawn('dealer_ace', ['KKKKKKKKK', 'KWWWWWWWK', 'KWWWKWWWK', 'KWWKKKWWK', 'KWKKKKKWK', 'KWKKKKKWK', 'KWWWKWWWK', 'KWWKKKWWK', 'KwwwwwwwK', 'KKKKKKKKK'], BW)
def hole():
    p = Px(19, 25, '#0b0b0e'); p.rect(1, 1, 17, 23, '#ffffff'); p.rect(2, 2, 15, 21, '#0b0b0e')
    for y in range(3, 22):
        for x in range(3, 16):
            if (x + y) % 4 == 0 or (x - y) % 4 == 0: p.p(x, y, '#cfcdc6')
    p.rect(6, 8, 7, 9, '#0b0b0e'); p.art(7, 9, ['..W..', '.WWW.', 'WWWWW', 'WWWWW', 'W.W.W', '..W..', '.WWW.'], BW)
    [p.p(x, y, (0, 0, 0, 0)) or p.im.putpixel((x, y), (0, 0, 0, 0)) for x in (0, 18) for y in (0, 24)]; p.save('dealer_hole')
hole()
def hand():
    b = Big(17, 17)
    for a, c in ((-40, '#cfcdc6'), (40, '#cfcdc6'), (0, '#ffffff')):
        co, si = math.cos(math.radians(a)), math.sin(math.radians(a)); at = lambda x, y: (1.5 + x * co - y * si, 8.5 + x * si + y * co)
        b.poly([at(2, -4.4), at(14.4, -4.4), at(14.4, 4.4), at(2, 4.4)], '#0b0b0e').poly([at(3, -3.4), at(13.4, -3.4), at(13.4, 3.4), at(3, 3.4)], c)
    p = b.px(); p.art(8, 6, ['..K..', '.KKKK', 'KKK..', '.KKKK', '..K..'], BW); p.save('held_dealer')
hand()

def shinobi():
    PAL = {'K': '#10131c', 'W': '#ffffff', 'w': '#c4ccd8', 's': '#8a94a4', 'D': '#7a9400', 'G': '#c6f000', 'g': '#ecff7a', 'b': '#2c3446', 'c': '#56637e'}
    star = ['....KK...', '....KWK..', 'KK.KwWK..', 'KWWwwwK..', '.KwwKwwK.', '..KwwwWWK', '..KWwK.KK', '..KWK....', '...KK....']
    drawn('shinobi_shuriken', star, PAL)
    drawn('held_shinobi', ['.' * 7 + r for r in star], PAL)
    drawn('shinobi_sword', ['......KK....................', 'KKKKKKKGKKKKKKKKKKKKKKKKKK..', 'KbGbGbGgWWWWWWWWWWWWWWWWWWK.', 'KbGbGbGgwwwwwwwwwwwwwwwwwwwK', 'KKKKKKKGKKKKKKKKKKKKKKKKKKK.', '......KK....................'], PAL)
    drawn('shinobi_kama', ['.....KKKKK....', '...KKWWWWWKK..', '..KWWWwwwwWWK.', '.KWWwKKKKKwWWK', '.KwwK....KKwWK', 'KKbbKK.....KwK', 'KGbbGK......KK', 'KKbbKK........', '.KbbK.........', '.KGGK.........', '.KbbK.........', '..KK..........'], PAL)
shinobi()

# ----------------------------------------------------------------- shots ----
def bolt(name, w, h, tail, dark, mid, light, shine='#ffffff'):
    """A round shot with a tail, flying right."""
    b = Big(w, h); r = h / 2 - 1
    b.poly([(0.5, h / 2 - .8), (w - h / 2, h / 2 - r), (w - h / 2, h / 2 + r), (0.5, h / 2 + .8)], tail).oval(w - 1 - r, h / 2, r, r, mid).oval(w - 1.2 - r, h / 2, r * .62, r * .62, light)
    p = b.px(); p.rect(w - 2 - r, h // 2 - (h % 2 == 0), 2, 1 + (h % 2 == 0), shine); p.outline(dark).save(name)
bolt('mage_bolt', 13, 7, '#0c8a90', '#0b2a30', '#16c7c0', '#a8fbf0')
bolt('sheriff_bullet', 12, 7, '#ff8a2a', '#5a2c10', '#ffb347', '#ffe27a', '#fffbe0')
bolt('refractor_pellet', 8, 5, '#8a44a8', '#24303c', '#5ae0e8', '#dcfcff')
drawn('mage_shard', ['.KKKKKK.', 'KdcCCxCK', 'KdccCCcK', '.KKKKKK.'], TEAL)
def banish():
    p = Px(15, 15); p.ring(7.5, 7.5, 7.5, 7.5 - 3.6, '#0b2a30'); p.ring(7.5, 7.5, 6.6, 2, '#16c7c0')
    for i in range(3):
        a = i * 2.094; p.disc(7.5 + math.cos(a) * 5.6, 7.5 + math.sin(a) * 5.6, 1.5, '#a8fbf0')
    p.art(5, 5, ['..K..', '.KCK.', 'KCxCK', '.KCK.', '..K..'], TEAL); p.save('mage_banish')
banish()
def crystal():
    b = Big(16, 20); b.poly([(8, .6), (12.6, 7), (11, 16), (5, 16), (3.4, 7)], '#16c7c0').poly([(8, .6), (3.4, 7), (5, 16), (7, 16), (6.4, 7)], '#a8fbf0').poly([(12.6, 7), (11, 16), (9.4, 16), (10.2, 7)], '#0c8a90')
    b.poly([(8, .6), (10.2, 7), (6.4, 7)], '#dcfffa').rect(2, 15, 12, 3, '#5a4a6a').rect(3, 15, 10, 1, '#8a78a0').rect(1, 17, 14, 2, '#3c3048')
    p = b.px(); p.rect(6, 4, 1, 5, '#ffffff'); p.p(4, 15, '#d8c890'); p.p(11, 15, '#d8c890'); p.outline('#0b2a30').save('mage_crystal')
crystal()
def ball():
    p = Px(11, 11); p.disc(5.5, 5.5, 5.5, '#0b0b0e'); p.disc(5.5, 5.5, 4.6, '#c8c6be'); p.disc(5.9, 5.1, 3.9, '#ffffff')
    p.art(1, 2, ['r.......r', '.r.....r.', '.r.....r.', '..r...r..', '.r.....r.', '.r.....r.', 'r.......r'], {'r': '#e0203c'}); p.save('slugger_ball')
ball()
def glove():
    b = Big(15, 15); b.oval(8, 8.6, 6.2, 5.6, '#a05a2c')
    for i, (x, y) in enumerate(((3.6, 3.6), (6.6, 2.4), (9.8, 2.6), (12.4, 4.6))): b.path([(x, y), (8, 9)], 2.6, '#c07a44' if i % 2 else '#a05a2c')
    b.oval(7.6, 9, 3.6, 3.2, '#6e3818').path([(2.4, 11), (4.6, 12.4)], 2.4, '#c07a44')
    p = b.px(); [p.p(x, y, '#e8a868') for x, y in ((3, 3), (6, 2), (9, 2), (12, 4), (10, 12), (11, 11))]; p.outline('#2e160a').save('slugger_glove')
glove()
def thrown():
    b = Big(20, 15)
    for y, x, c in ((2.4, 3, '#ff7080'), (5, .6, '#e0203c'), (7.5, 2, '#ffffff'), (10, .6, '#e0203c'), (12.6, 3, '#ff7080')): b.path([(x, y), (12, 7.5 + (y - 7.5) * .9)], 1.2, c)
    b.oval(13, 7.5, 6.6, 6.6, '#ff7080').oval(13, 7.5, 5.8, 5.8, '#ffffff'); p = b.px()
    p.im.alpha_composite(Image.open(os.path.join(ART, 'slugger_ball.png')), (8, 2)); p.save('slugger_return')
thrown()
drawn('builder_nail', ['KK.......', 'KabbbbbcC', 'KK.......'], {'K': K2, 'a': K2, 'b': K3, 'c': '#e8ecf5', 'C': '#ffffff'})
drawn('builder_brick', ['KKKKKKKKK', 'KbbbbbbBK', 'KbBBrBBrK', 'KBBrBBrrK', 'KBrBBrrRK', 'KrrrrrRRK', 'KKKKKKKKK'], {'K': '#4a1a12', 'b': '#e08058', 'B': '#c0583a', 'r': '#a04030', 'R': '#8a3426'})
drawn('conductor_coal', ['..KKKK..', '.KabbaK.', 'KabccbaK', 'KabbarbK', 'KaarRraK', 'KabarabK', '.KaabaK.', '..KKKK..'], {'K': '#0f0c14', 'a': '#2c2834', 'b': '#4c4658', 'c': '#747088', 'r': '#ff7a2a', 'R': '#ffd34d'})
def ember():
    b = Big(16, 11)
    for y, x in ((1.6, 5), (4, 1), (6.6, 2.4), (9.2, 5.4)): b.path([(x, y), (11, 5.5)], 1.6, '#c83a1a')
    b.oval(10.6, 5.5, 5.2, 5.2, '#c83a1a').oval(10.8, 5.5, 4.2, 4.2, '#ff8a2a').oval(11.2, 5.5, 3, 3, '#ffd34d').oval(11.6, 5.5, 1.6, 1.6, '#fffbe0'); b.px().save('conductor_ember')
ember()
drawn('dummy_shot', ['..KKKK..', '.KrrrrK.', 'KrrrwwrK', 'KrrrwwrK', 'KRrrrrrK', 'KRRrrrrK', '.KRRRrK.', '..KKKK..'], {'K': '#5a1418', 'r': '#e05050', 'R': '#b03038', 'w': '#ffe0d0'})
l = Px(12, 12); l.ring(6, 6, 6, 2.2, '#7a5224'); l.ring(6, 6, 5.5, 1.3, '#e8cc90'); [l.p(x, y, '#fff0c8') for x, y in ((6, 0), (10, 3), (3, 1))]; l.save('sheriff_lasso')
l = Px(12, 12); l.ring(6, 6, 6, 2.2, '#2c3448'); l.ring(6, 6, 5.4, 1.2, '#a8b4cc'); [l.p(x, y, '#ffffff') for x, y in ((6, 0), (10, 2), (11, 6), (9, 10), (5, 11), (1, 9), (0, 5), (2, 1))]; l.save('conductor_tie')

# Tumbleweed: a tangle of twigs (28 px = its 42-unit radius)
def bramble():
    p = Px(28, 28); r = random.Random(5)
    p.disc(14, 14, 12.4, '#4a2e14')
    for i in range(52):
        a = r.random() * 6.28; b = a + 1.4 + r.random() * 2.2
        c = ['#5a3c18', '#7a5626', '#a8803e', '#caa25a'][min(3, i // 13)]
        ra, rb = 8 + r.random() * 5, 6 + r.random() * 7
        p.line(14 + math.cos(a) * ra, 14 + math.sin(a) * ra, 14 + math.cos(b) * rb, 14 + math.sin(b) * rb, c)
    for i in range(16):
        a = i * .4; p.p(14 + math.cos(a) * 13.4, 14 + math.sin(a) * 13.4, '#8a6430')
    for _ in range(38):
        a, d = r.random() * 6.28, r.random() * 10.5; p.p(14 + math.cos(a) * d, 14 + math.sin(a) * d, r.choice(['#2c1a0c', '#e8c880', '#2c1a0c']))
    p.save('sheriff_bramble')
bramble()

# ----------------------------------------------------------------- horse (faces right): 2 gallop frames ----
def horse():
    out = Px(74, 23); B, b, L, m, k = '#7a4326', '#9c5c34', '#c58350', '#33181a', '#17100e'
    LEGS = [([(9, 14), (4.5, 17), (1.6, 20.6)], [(11, 14.6), (8, 18), (4, 20.4)], [(23, 14), (28, 16.4), (31.4, 19.6)], [(21.6, 14.6), (26, 18), (28.6, 21.4)]),
            ([(9, 14), (11, 18), (15, 20.6)], [(11, 14.6), (13, 17.6), (17, 19.4)], [(23, 14), (21.4, 18), (17.6, 21)], [(21.6, 14.6), (24, 18), (21, 21.6)])]
    for f, legs in enumerate(LEGS):
        g = Big(37, 23)
        for i in (1, 3): g.path(legs[i], 1.9, '#5a2f1c')                                      # far legs
        g.path([(7, 9), (3, 10 - f), (1.4, 14 - f * 3)], 2.4, m)                              # tail
        g.oval(16, 11.4, 10.4, 5, b).oval(9.6, 11, 4.6, 4.8, b).oval(16, 14, 9, 2.6, B).oval(14, 8.4, 7, 1.5, L)
        g.poly([(20, 7.4), (27, 1.4), (31, 3.6), (26.4, 13), (21, 13)], b).poly([(27, 1.6), (30.4, 1.6), (36, 6.6), (35, 9.4), (31.6, 9), (27, 6.6)], b)
        g.poly([(33.2, 5.4), (36, 6.6), (35, 9.4), (32, 8.8)], '#f0e4d0').poly([(27.6, .2), (29.4, 2), (27.2, 2.4)], B).path([(27, 1.6), (23, 4.4), (20.4, 8.2)], 2, m)
        for i in (0, 2): g.path(legs[i], 2.2, B)
        for l in legs: g.oval(l[-1][0], l[-1][1], 1.5, 1.2, k)
        g.poly([(12.4, 6.6), (19.6, 6.6), (20, 12.4), (13, 12.4)], '#8a2a2a').rect(12.6, 6, 7.4, 1.6, '#d8962c').rect(12, 5, 2, 1.6, '#5c2a18').rect(18.6, 4.8, 2, 1.8, '#5c2a18')
        q = g.px(); q.p(30, 4, k); q.p(31, 4, '#ffffff'); q.p(35, 7, k); q.line(28, 6, 33, 6, '#5c2a18'); out.im.alpha_composite(q.im, (f * 37, 0))
    out.save('horse')
horse()

# ----------------------------------------------------------------- structures ----
w = Px(67, 9, '#3c1812')                                     # brick wall (200 units long at most)
for y0, off in ((1, 0), (5, 5)):
    for x in range(-off, 67, 10):
        c = random.Random(x * 7 + y0).choice([('#b04a32', '#d8704a', '#8a3426'), ('#a04030', '#c0583a', '#7a2c20'), ('#984028', '#b85034', '#742a1c')])
        w.rect(x, y0, 9, 3, c[0]); w.rect(x, y0, 9, 1, c[1]); w.rect(x + 5, y0 + 2, 4, 1, c[2])
w.rect(0, 0, 67, 1, '#5a2418'); w.save('builder_wall')
m = Px(73, 7)                                                # mirror (220 units long at most)
m.rect(0, 0, 73, 7, '#3a2450'); m.rect(1, 1, 71, 5, '#4fb0d0'); m.rect(1, 1, 71, 1, '#c8f4ff'); m.rect(1, 5, 71, 1, '#2a7fa0')
for x in range(5, 68, 12): m.rect(x + 2, 1, 3, 1, '#ffffff'); m.rect(x + 1, 2, 3, 1, '#ffffff'); m.rect(x, 3, 3, 1, '#e8fcff'); m.p(x - 1, 4, '#e8fcff'); m.p(x + 6, 4, '#8a5ad0'); m.p(x + 7, 3, '#8a5ad0')
for x in (0, 70): m.rect(x, 0, 3, 7, '#8a44a8'); m.rect(x + 1, 1, 1, 5, '#e0a8f4')
m.save('refractor_mirror')

def furniture():
    o = '#2e1a0c'
    c = Px(27, 27); c.rect(4, 4, 19, 19, WD); c.rect(5, 5, 17, 17, WM); c.rect(7, 8, 13, 12, '#8a3426'); c.rect(7, 8, 13, 11, '#b04a38'); c.rect(8, 9, 11, 2, '#d8705a'); c.rect(8, 11, 1, 6, '#c8604a'); c.p(13, 14, '#8a3426')
    c.rect(4, 2, 19, 5, WL); c.rect(4, 2, 19, 1, '#c8904e'); c.rect(4, 6, 19, 1, WD); [c.rect(x, 3, 1, 3, WM) for x in (9, 13, 17)]
    for x in (4, 20): c.rect(x, 20, 3, 4, WD); c.rect(x, 20, 1, 4, WM)
    c.outline(o).save('builder_chair')
    t = Px(27, 27); t.disc(13.5, 13.5, 12.4, WD); t.disc(13.5, 13.5, 11.2, WM)
    for y in range(4, 24, 4): t.line(4 + abs(13 - y) // 3, y, 22 - abs(13 - y) // 3, y, '#8a5a2c')
    t.ring(13.5, 13.5, 11.6, 1.3, WL); t.rect(7, 7, 5, 6, '#3a6a3a'); t.rect(7, 7, 4, 5, '#5a8a4a'); t.rect(8, 8, 2, 1, '#c8e0a0'); t.ball(17.5, 14.5, 3, '#8a8f9c', '#c8ccd8', '#ffffff'); t.rect(16, 14, 2, 1, WD); t.rect(9, 18, 6, 2, '#f0e4d0'); t.rect(10, 18, 3, 1, '#c8b8a0'); t.outline(o).save('builder_table')
    s = Px(29, 27); s.rect(1, 4, 27, 20, '#5a2430'); s.rect(3, 5, 23, 5, '#8a3a48'); s.rect(3, 5, 23, 1, '#c06878')
    for x, a, b in ((5, '#b85a68', '#e0989c'), (15, '#a84c5c', '#d08890')): s.rect(x, 11, 9, 11, a); s.rect(x, 11, 9, 1, b); s.rect(x, 12, 1, 9, b); s.p(x + 4, 16, '#7a2c3a'); s.rect(x, 21, 9, 1, '#8a3a48')
    for x in (1, 25): s.rect(x, 9, 3, 14, '#9a4454'); s.rect(x, 9, 3, 1, '#d08890'); s.rect(x, 22, 3, 1, '#6a2836')
    s.outline('#2a1018').save('builder_couch')
furniture()

# ----------------------------------------------------------------- the railway ----
def rails():
    # Locomotive, seen from above, going right
    k = '#0f0c16'; g = Big(43, 31)
    g.poly([(33, 3), (43, 12.5), (43, 18.5), (33, 28)], '#8a2430')
    for i in range(4): g.path([(34, 5 + i * 2.6), (41.6, 13 + i * .7)], .9, '#e06a5a')
    for i in range(4): g.path([(34, 26 - i * 2.6), (41.6, 18 - i * .7)], .9, '#c04a3a')
    e = g.px(); e.outline(k)
    e.rect(0, 2, 14, 27, k); e.rect(1, 3, 12, 25, '#8a2430'); e.rect(2, 4, 10, 23, '#b83a3c'); e.rect(2, 4, 10, 2, '#e07a64'); e.rect(4, 8, 6, 15, '#6a1a26'); e.rect(5, 9, 4, 13, '#8a2430'); e.rect(2, 24, 10, 2, '#8a2430')   # cab
    e.rect(13, 5, 23, 21, k); e.rect(13, 6, 22, 19, '#1d2648'); e.rect(13, 7, 22, 14, '#2c3d7c'); e.rect(13, 8, 22, 7, '#3d529c'); e.rect(13, 9, 22, 2, '#7a96e0')   # boiler
    for x in (17, 28): e.rect(x, 6, 2, 19, '#d8962c'); e.rect(x, 9, 2, 2, '#ffe27a'); e.rect(x, 21, 2, 4, '#8a5a18')
    e.ball(23.5, 15.5, 3.5, '#7a4a10', '#d8962c', '#ffe27a', '#ffffff'); e.disc(32, 15.5, 3.4, k); e.disc(32, 15.5, 2.3, '#3a3444'); e.disc(32, 15.5, 1.2, '#17131f')   # dome, chimney
    e.rect(36, 12, 6, 7, k); e.rect(37, 13, 4, 5, '#d8962c'); e.rect(38, 14, 3, 3, '#fff6c8')                                                                       # lamp
    e.save('train_engine')
    c = Px(33, 31); c.rect(0, 2, 32, 27, k); c.rect(1, 3, 30, 25, '#4a2c12'); c.rect(3, 5, 26, 21, '#1c1624')
    r = random.Random(2)
    for _ in range(90):
        x, y = r.randint(4, 26), r.randint(6, 23); q = r.choice(['#2c2834', '#3a3444', '#4c4658', '#241f2c']); c.rect(x, y, 3, 2, q); c.p(x, y, '#5e5870' if q == '#4c4658' else q)
    for _ in range(9): c.p(r.randint(5, 26), r.randint(7, 22), r.choice(['#ff7a2a', '#ffd34d']))
    c.rect(1, 3, 30, 1, '#c8904e'); c.rect(1, 4, 30, 1, WL); c.rect(1, 26, 30, 2, '#33200f'); c.rect(31, 13, 2, 5, K1)
    for x in (2, 15, 29): c.p(x, 4, '#ffe27a'); c.p(x, 26, '#8a5a18')
    c.save('train_car')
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

# ----------------------------------------------------------------- arena floor (the whole 360 x 360 arena in one picture) ----
def floor():
    # Poured concrete with print on it. Low contrast on purpose: the only strong colours in the arena are things that matter.
    S = 360; p = Px(S, S); r = random.Random(11); n1, n2 = noise2(1, S, S, 60), noise2(2, S, S, 12)
    base, joint, ink = ['#a9aba9', '#adafad', '#b1b3b1'], '#9b9d9c', '#8f9191'
    for y in range(S):
        for x in range(S):
            v = n1(x, y) * .7 + n2(x, y) * .3
            p.p(x, y, base[0] if v < .42 else base[1] if v < .58 else base[2])
    for _ in range(760): p.p(r.randint(0, S - 1), r.randint(0, S - 1), r.choice(['#9fa1a0', '#b8bab8']))
    for _ in range(7):                                                   # hairline cracks
        x, y, a = r.randint(30, 330), r.randint(30, 330), r.random() * 6.28
        for _ in range(r.randint(14, 34)): p.p(x, y, '#9a9c9b'); a += (r.random() - .5) * 1.1; x += math.cos(a); y += math.sin(a)
    lettering(p, 32, 133, '1V1', '#a1a3a2', 96)                          # giant print, one shade darker than the slab
    for i in range(60, S, 60): p.rect(i, 0, 1, S, joint); p.rect(0, i, S, 1, joint); p.rect(i + 1, 0, 1, S, '#b5b7b5'); p.rect(0, i + 1, S, 1, '#b5b7b5')
    for y in range(S):                                                   # duel ring
        for x in range(S):
            d = math.hypot(x + .5 - 180, y + .5 - 180); a = math.degrees(math.atan2(y - 180, x - 180)) % 30
            if 79 < d < 80.2 or (83 < d < 87 and a < 3): p.p(x, y, ink)
    for i in range(60, S, 60):
        for j in range(60, S, 60): cross(p, i, j, '#6e7070', 3)
    for x, y in ((16, 16), (296, 16), (16, 334), (296, 334)): barcode(p, x, y, 48, 8, ink, x + y)
    lettering(p, 16, 28, 'SECTOR 01', ink, 8, 'duelbound'); lettering(p, 282, 322, 'DUELBOUND', ink, 8, 'duelbound')
    for i in range(6): p.rect(16 + i * 7, 175, 4, 10, ink); p.rect(306 + i * 7, 175, 4, 10, ink)
    for i in range(S):                                                   # the edge: black, with ruler marks
        for d in range(4):
            for x, y in ((i, d), (i, S - 1 - d), (d, i), (S - 1 - d, i)): p.p(x, y, '#0b0b0e')
        if i % 12 == 0:
            for d in range(4, 9 if i % 60 == 0 else 6):
                for x, y in ((i, d), (i, S - 1 - d), (d, i), (S - 1 - d, i)): p.p(x, y, '#3a3b3d')
    p.save('arena_floor')
floor()

# ----------------------------------------------------------------- side panels behind the HUD (140 x 360 each) ----
def panel():
    p = Px(140, 360, '#0b0b0e')
    for y in range(5, 360, 9):
        for x in range(5, 136, 9): p.p(x, y, '#1e1e24')
    p.rect(136, 0, 1, 360, '#2c2c34')
    for y in range(0, 360, 12): p.rect(130 if y % 60 == 0 else 133, y, 7 if y % 60 == 0 else 4, 1, '#3c3c46')
    p.rect(9, 175, 121, 1, '#3c3c46'); cross(p, 9, 175, '#e9e7df', 3); cross(p, 130, 175, '#e9e7df', 3)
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

# ----------------------------------------------------------------- ability icons (24 x 24, white; whoever draws them puts a dark tile behind) ----
def icons():
    w = '#ffffff'
    def ico(name, fn): b = Big(24, 24); fn(b); b.px().save('icon_' + name)
    # ---- Sheriff ----
    def gun(b): b.poly([(2, 7), (22, 7), (22, 11), (12, 11), (11, 14), (8, 14), (6.6, 20), (2, 20), (4, 13), (2, 11)], w).rect(20, 5, 2, 2, w).oval(9.6, 11.9, 1, 1, None).rect(12, 8.6, 8, 1, None)
    def lasso(b): b.arc(14, 9, 7, 2, 0, 360, w, 6).path([(9, 14), (6, 17), (7, 20), (3, 22)], 2, w)
    def weed(b):
        b.arc(12, 12, 9.4, 1.8, 20, 335, w); b.arc(12, 12, 5.8, 1.6, 200, 505, w); b.arc(12, 12, 2.2, 1.6, 0, 300, w)
    def steed(b): b.poly([(8, 22), (8, 14), (5, 15), (2, 12.6), (4, 9.4), (10, 4), (11, 1), (13, 4), (18, 7), (21, 13), (21, 22)], w).oval(10, 8.4, 1.1, 1.1, None).path([(16, 9.6), (18, 14), (18, 22)], 1.2, None)
    def roll(b): b.arc(12, 12, 8, 2.6, -40, 230, w).poly([(12.6, 1.6), (21.4, 3), (16, 10)], w).oval(12, 12, 2.4, 2.4, w)
    # ---- Refractor ----
    def pump(b):
        for a in (-28, 0, 28):
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            for r0, r1 in ((5, 11), (14, 20)): b.path([(2 + c * r0, 12 + s * r0), (2 + c * r1, 12 + s * r1)], 2.2, w)
        b.oval(3.6, 12, 2.6, 2.6, w)
    def ray(b): b.oval(6, 12, 4.6, 4.6, w).oval(6, 12, 2, 2, None).rect(10, 10.4, 13, 3.2, w).rect(13, 6.4, 7, 1.4, w).rect(13, 16.2, 7, 1.4, w)
    def mirror(b): b.poly([(14, 2), (18, 2), (12, 22), (8, 22)], w).path([(2, 6), (9.4, 10.6)], 1.8, w).path([(8.4, 13), (3, 18)], 1.8, w).poly([(1, 15), (1, 20.4), (6.6, 20)], w).path([(20, 8), (18, 15)], 1.4, w)
    def fading(b): # a mirror whose top half has already come apart
        b.poly([(9.6, 12), (15, 12), (12, 22.4), (6.6, 22.4)], w)
        for x, y, r in ((11, 8.4, 2.4), (15.4, 7.4, 2), (13, 4, 1.8), (17.6, 3.2, 1.6), (9.4, 3.4, 1.1), (20.6, 7, 1.1)): b.rect(x - r / 2, y - r / 2, r, r, w)
        b.path([(1.6, 13), (4.6, 13)], 1.6, w).path([(3.1, 11.4), (3.1, 14.6)], 1.6, w).path([(18.2, 17), (22.2, 17)], 1.6, w).path([(20.2, 15), (20.2, 19)], 1.6, w)
    # ---- Builder ----
    def nail(b): b.rect(2, 6.6, 3, 10.8, w).poly([(5, 10), (18, 10), (23, 12), (18, 14), (5, 14)], w).rect(9, 5, 7, 1.6, w).rect(11, 17.4, 7, 1.6, w)
    def hammer(b): b.path([(3.4, 20.6), (13.4, 10.6)], 3, w).poly([(8, 6), (13, 1), (22.6, 10.6), (17.6, 15.6)], w).path([(12, 4), (19.4, 11.6)], .9, None)
    def wall(b):
        for y in range(4):
            for x in range(-1, 4): b.rect(max(2, x * 7 + (3.5 if y % 2 else 0) + 2), 3 + y * 4.75, min(6, 22 - max(2, x * 7 + (3.5 if y % 2 else 0) + 2)), 3.75, w) if x * 7 + (3.5 if y % 2 else 0) + 2 < 21 and x * 7 + (3.5 if y % 2 else 0) + 8 > 3 else None
        b.rect(22, 0, 2, 24, None).rect(0, 0, 2, 24, None)
    def chair(b): b.rect(5, 2, 3, 20, w).rect(5, 11, 13, 4, w).rect(15, 14, 3, 8, w).rect(9, 4, 1, 6, None).path([(18, 2), (18, 8)], 1.8, w).path([(15, 5), (21, 5)], 1.8, w)
    # ---- Conductor ----
    def coal(b): b.poly([(12, 1), (17, 8), (19.6, 14), (17, 20), (12, 22.6), (7, 20), (4.4, 14), (7, 9), (9, 11)], w).poly([(12.4, 11), (15.4, 16), (12, 20), (8.8, 16.6)], None)
    def chain(b):
        for i in (0, 1, 2): b.arc(5.6 + i * 6.4, 18 - i * 6.2, 3.8, 1.9, 0, 360, w)
    def rail(b): b.poly([(9, 2), (11, 2), (7, 22), (4, 22)], w).poly([(13, 2), (15, 2), (20, 22), (17, 22)], w).rect(7, 5, 10, 1.6, w).rect(5.6, 10, 12.8, 2, w).rect(3.6, 16, 16.8, 2.4, w)
    def train(b): b.poly([(6, 4), (18, 4), (20, 7), (20, 17), (4, 17), (4, 7)], w).rect(9.6, 1, 4.8, 3.6, w).oval(12, 11, 3.4, 3.4, None).oval(12, 11, 1.7, 1.7, w).poly([(4, 18.4), (20, 18.4), (23, 23), (1, 23)], w).rect(8, 18, 1.2, 5, None).rect(11.4, 18, 1.2, 5, None).rect(14.8, 18, 1.2, 5, None)
    # ---- Slugger ----
    def bat(b): b.path([(2.6, 21.4), (8, 16)], 2, w).poly([(7, 15), (17, 3), (21, 3), (21, 7), (9, 17)], w).oval(18.6, 5.4, 3, 3, w).path([(1.8, 19.4), (4.6, 22.2)], 1.8, w).oval(6, 6, 3, 3, w)
    def stitched(b, x, y, r):
        b.oval(x, y, r, r, w).arc(x - r * 1.25, y, r * .85, r * .22, -50, 50, None).arc(x + r * 1.25, y, r * .85, r * .22, 130, 230, None)
    def setdown(b): stitched(b, 12, 8, 6.6); b.rect(3, 20, 18, 2, w); b.poly([(8.6, 16), (15.4, 16), (12, 19.4)], w)
    def mitt(b):
        for x0, y0 in ((5.4, 6), (9.4, 3.6), (13.8, 3.6), (18, 6)): b.path([(x0, y0), (12, 14)], 3, w)
        b.oval(12.4, 14.6, 8, 7, w).path([(3, 14), (6, 18)], 3.4, w).oval(12, 13.6, 3.6, 3.6, None).oval(12, 13.6, 2.2, 2.2, w)
    def curve(b):
        for a in range(180, 330, 22): b.arc(12, 18, 9.6, 2.2, a, a + 11, w, 14)
        stitched(b, 19, 17, 4.4)
    # ---- Mage ----
    def staff(b): b.poly([(15, 1), (17, 6.6), (22.6, 8.6), (17, 10.6), (15, 16.2), (13, 10.6), (7.4, 8.6), (13, 6.6)], w).path([(2.6, 21.4), (9.4, 14.4)], 2.4, w)
    def gem(b, x, y, r, c=w): b.poly([(x, y - r * 1.35), (x + r, y), (x, y + r * 1.35), (x - r, y)], c)
    def ley(b): b.path([(4.6, 18.4), (12, 5), (19.4, 18.4), (4.6, 18.4)], 1.4, w); [b.oval(x, y, 4.4, 4.8, None) for x, y in ((4.6, 18.4), (12, 5), (19.4, 18.4))]; [gem(b, x, y, 3.2) for x, y in ((4.6, 18.4), (12, 5), (19.4, 18.4))]
    def cryst(b): b.poly([(12, 1), (18, 8), (15.4, 20), (8.6, 20), (6, 8)], w).path([(12, 3), (10.6, 9), (11.4, 19)], 1, None).path([(6.6, 8.6), (17.6, 8.6)], .9, None).rect(4, 21, 16, 2, w)
    def banish(b):
        for i in range(3): b.arc(12, 12, 9, 2.2, i * 120 + 10, i * 120 + 80, w); a = math.radians(i * 120 + 92); b.poly([(12 + math.cos(a + .22) * 9, 12 + math.sin(a + .22) * 9), (12 + math.cos(a - .2) * 12, 12 + math.sin(a - .2) * 12), (12 + math.cos(a - .2) * 6, 12 + math.sin(a - .2) * 6)], w)
        gem(b, 12, 12, 2.8)
    def blink(b): gem(b, 17, 12, 5.4); gem(b, 17, 12, 2.2, None); [b.rect(x, y, n, 1.8, w) for x, y, n in ((3, 5.4, 7), (1, 11.1, 8), (3, 16.8, 7))]
    # ---- Fencer ----
    def slash(b): b.arc(6, 18, 15, 3.4, -88, 2, w).arc(6, 18, 10, 1.6, -80, -8, w).path([(3, 21), (10, 14)], 2, w)
    def thrust(b): b.rect(8, 11, 13, 2.2, w).poly([(19, 9.4), (24, 12.1), (19, 14.8)], w).rect(6, 7, 2.2, 10.2, w).rect(1, 10.8, 5, 2.6, w).path([(10, 5), (17, 5)], 1.6, w).path([(10, 19.2), (17, 19.2)], 1.6, w)
    def hop(b): [b.rect(x, y, 2, 2, w) for x, y in ((2, 16), (5, 11.6), (9, 9))]; b.arc(11, 17, 8, 2.4, -100, -20, w).poly([(14.6, 13), (23, 13), (18.8, 20)], w).rect(2, 20.6, 7, 1.8, w)
    def knife(b): b.poly([(23, 1), (21.4, 8), (11.6, 17), (7, 12.4), (16, 2.6)], w).path([(4.4, 9.8), (14.2, 19.6)], 2.4, w).path([(8, 16), (3, 21)], 3, w).path([(20, 4), (11.4, 12.6)], .9, None)
    # ---- Dealer ----
    def spade(b, x, y, r, c): b.poly([(x, y - r * 1.2), (x + r, y + r * .1), (x - r, y + r * .1)], c).oval(x - r * .5, y + r * .2, r * .52, r * .5, c).oval(x + r * .5, y + r * .2, r * .52, r * .5, c).poly([(x, y), (x + r * .5, y + r * 1.1), (x - r * .5, y + r * 1.1)], c)
    def card(b, x, y, a, c=w, m=1):
        co, si = math.cos(math.radians(a)), math.sin(math.radians(a)); at = lambda u, v: (x + (u * co - v * si) * m, y + (u * si + v * co) * m)
        b.poly([at(-4, -6), at(4, -6), at(4, 6), at(-4, 6)], c)
    def one(b): b.rect(4.6, 1, 14.8, 22, w); spade(b, 12, 11.6, 5.4, None)
    def four(b):
        for i, a in enumerate((-33, -11, 11, 33)): x = 12 + math.sin(math.radians(a)) * 13; y = 23 - math.cos(math.radians(a)) * 13; card(b, x, y, a, None, 1.22); card(b, x, y, a)
    def back(b): card(b, 12, 12, 0, w, .86); b.arc(12, 12, 10, 2, 200, 340, w).arc(12, 12, 10, 2, 20, 160, w).poly([(23.8, 5), (22.6, 11.4), (17.6, 8)], w).poly([(.2, 19), (1.4, 12.6), (6.4, 16)], w)
    def facedown(b):
        b.poly([(7, 6), (23, 6), (17, 19), (1, 19)], w).poly([(9, 8.4), (19.4, 8.4), (15.2, 16.8), (4.6, 16.8)], None); b.poly([(12, 9.4), (16.4, 12.6), (12, 15.8), (7.6, 12.6)], w)
    # ---- Shinobi ----
    def star4(b, x=12, y=12, r=11, t=0):
        b.poly([(x + math.sin(math.pi * i / 4 + t) * (r * .36 if i % 2 else r), y - math.cos(math.pi * i / 4 + t) * (r * .36 if i % 2 else r)) for i in range(8)], w).oval(x, y, r * .17, r * .17, None)
    def stars3(b): star4(b, 7, 15.4, 7.4, .3); star4(b, 17.4, 16, 5.6, .7); star4(b, 15.6, 5.6, 5.2, .1)
    def sickle(b): b.poly([(8, 2.6), (15, 1.4), (20.6, 4.4), (23, 11), (18.4, 7.6), (13, 6.6), (8.4, 7.6)], w).path([(8, 5), (8, 14)], 2.8, w); [b.arc(x, y, 2.3, 1.1, 0, 360, w) for x, y in ((8, 18.4), (12, 20.4), (16.2, 19.4), (19.6, 16.4))]
    def puff(b): [b.oval(x, y, r, r, w) for x, y, r in ((7, 15, 5.4), (16.6, 15.4, 5.8), (12, 9, 6), (12, 17, 5))]; b.poly([(7.6, 9.4), (11, 11), (7.6, 12.2)], None).poly([(16.4, 9.4), (13, 11), (16.4, 12.2)], None).rect(3, 21.4, 18, 1.6, w)
    def deflect(b): b.poly([(8.4, 13.6), (19, 2), (22.6, 1), (21.6, 4.6), (10.4, 15.6)], w).path([(5.6, 12.6), (11.4, 18.4)], 2.2, w).path([(7.4, 16.6), (2.8, 21.2)], 3, w).path([(2, 7.4), (9.4, 7.4)], 1.8, w).poly([(4.6, 3), (4.6, 11.8), (.4, 7.4)], w).path([(16.6, 14.6), (16.6, 21)], 1.8, w).poly([(12.2, 19), (21, 19), (16.6, 23.6)], w)
    # ---- Shifter ----
    def shift(b): b.arc(12, 12, 8.6, 2.6, 200, 330, w).arc(12, 12, 8.6, 2.6, 20, 150, w).poly([(15.6, 8.6), (23.6, 8.6), (20.4, 2)], w).poly([(8.4, 15.4), (.4, 15.4), (3.6, 22)], w).oval(12, 13.4, 2.6, 2, w); [b.oval(x, y, 1.2, 1.4, w) for x, y in ((8.8, 11), (12, 9.4), (15.2, 11))]
    def ape(b): b.oval(12, 9, 8, 8, w).oval(3.6, 11, 2.4, 3, w).oval(20.4, 11, 2.4, 3, w).oval(12, 16, 7.4, 6.4, w).rect(5.6, 8, 12.8, 1.8, None).rect(7.4, 10.8, 2.6, 2.4, None).rect(14, 10.8, 2.6, 2.4, None).rect(9.6, 14.6, 1.6, 1.4, None).rect(12.8, 14.6, 1.6, 1.4, None).rect(8, 18.6, 8, 1.3, None)
    def bear(b): b.oval(4.6, 5, 3.8, 3.8, w).oval(19.4, 5, 3.8, 3.8, w).oval(12, 13, 10.4, 9.4, w).oval(7.4, 12, 2.6, 3.2, None).oval(16.6, 12, 2.6, 3.2, None).oval(8, 11.4, 1, 1, w).oval(16, 11.4, 1, 1, w).poly([(9.8, 15), (14.2, 15), (12, 17.6)], None).path([(9, 19), (12, 19.8), (15, 19)], 1, None)
    def snake(b): b.poly([(9, 2), (15, 2), (22, 8), (20, 14), (15, 19), (15, 23), (9, 23), (9, 19), (4, 14), (2, 8)], w).poly([(8, 7), (11, 9), (8, 10)], None).poly([(16, 7), (13, 9), (16, 10)], None).path([(12, 12), (12, 15)], 1.2, None).path([(12, 15), (10.6, 17)], 1, None).path([(12, 15), (13.4, 17)], 1, None)
    def fist(b): b.rect(7, 6, 15, 12, w).rect(2, 8, 5, 8, w); [b.rect(13, y, 9, 1, None) for y in (8.6, 11.6, 14.6)]; b.path([(9, 6), (13, 6)], 3, w).path([(3, 3), (9, 2)], 1.6, w).path([(3, 21), (9, 22)], 1.6, w)
    def thunder(b): b.poly([(4, 3), (8, 3), (11, 11), (9, 15), (5, 13)], w).poly([(20, 3), (16, 3), (13, 11), (15, 15), (19, 13)], w); [b.arc(12, 8, r, 1.8, 50, 130, w) for r in (10, 14)]; b.path([(1.6, 8), (1.6, 12)], 1.6, w).path([(22.4, 8), (22.4, 12)], 1.6, w)
    def jump(b): [b.arc(11, 17, 9, 2.6, a, a + 16, w, 14) for a in range(185, 330, 26)]; b.poly([(14.6, 13), (23.6, 13), (19.2, 20)], w).rect(1, 21, 22, 2, w)
    def pipe(b): b.path([(2, 19), (15, 9)], 3.4, w).path([(6, 13.6), (8.4, 17)], 1.1, None).path([(10.6, 10), (13, 13.4)], 1.1, None).path([(17.6, 7), (23, 2.8)], 1.6, w).poly([(23.4, 1), (23.4, 6), (18.6, 2)], w)
    def tumble(b): b.oval(13, 12, 8.6, 8.6, w).arc(13, 12, 4.6, 1.5, 0, 260, None).oval(13, 12, 1.4, 1.4, None); [b.rect(x, y, n, 1.8, w) for x, y, n in ((1, 6, 4), (0, 11, 3), (1, 16, 4))]; b.rect(3, 21.4, 19, 1.6, w)
    def cane(b): [b.rect(x, y, 4, 23 - y, w) for x, y in ((4, 7), (10, 1), (16, 5))]; [b.rect(x - .5, y, 5, 1, None) for x, y in ((4, 12), (4, 18), (10, 6), (10, 12), (10, 18), (16, 10), (16, 16))]; b.poly([(14, 4), (22, 0), (19, 6)], w).poly([(4, 10), (0, 4), (0, 9)], w)
    def fangs(b): b.poly([(2, 3), (22, 3), (22, 8), (2, 8)], w).poly([(4, 8), (9, 8), (7, 18)], w).poly([(15, 8), (20, 8), (17, 18)], w).poly([(7, 19), (8.6, 21.6), (7, 23.4), (5.4, 21.6)], w).poly([(17, 19), (18.6, 21.6), (17, 23.4), (15.4, 21.6)], w)
    def coils(b): [b.path([(4, y + 2.4), (12, y + 3.4), (20, y)], 3, w) for y in (7.6, 12.6, 17.6)]; b.path([(5, 6), (12, 4)], 3, w).oval(15, 4, 4, 2.8, w).rect(15.6, 2.8, 1.4, 1.4, None)
    def molt(b): b.poly([(5, 2), (9, 2), (13, 6), (12, 11), (9, 14), (9, 22), (5, 22), (5, 14), (2, 11), (1, 6)], w).poly([(5.6, 4), (8.4, 4), (11, 7), (10, 10), (7.6, 12), (7.6, 20.6), (6.4, 20.6), (6.4, 12), (4, 10), (3, 7)], None); [b.path([(x, 6), (x + 4, 12), (x, 18)], 2.4, w) for x in (13.6, 18.4)]
    # ---- Everyone ----
    def kick(b): b.poly([(3, 2), (10, 2), (10, 11), (15, 12.6), (18, 15), (18, 19), (3, 19)], w).rect(3, 20.2, 15, 1.9, w).path([(19, 7), (22, 4.6)], 1.7, w).path([(20.4, 11), (23, 11)], 1.7, w).path([(15, 5.6), (16, 2)], 1.7, w).rect(3, 5, 7, 1, None)
    def dash(b): [b.path([(x, 4), (x + 7, 12), (x, 20)], 3.4, w) for x in (5, 13)]
    # ---- Coins and achievements ----
    def coin(b): b.oval(12, 12, 10, 10, w).arc(12, 12, 7.2, 1.3, 0, 360, None).poly([(12, 7), (17, 12), (12, 17), (7, 12)], None)
    def gift(b): b.rect(2, 7.6, 20, 5, w).rect(3.6, 14, 16.8, 8, w).rect(10.6, 7.6, 2.8, 15, None).path([(12, 7), (7.4, 2.4), (5, 5.4), (12, 7)], 1.7, w).path([(12, 7), (16.6, 2.4), (19, 5.4), (12, 7)], 1.7, w)
    def sword(b): b.poly([(22, 2), (22, 6.4), (10.4, 17), (7, 13.6), (17.6, 2)], w).path([(4, 12.4), (11.6, 20)], 2.4, w).path([(7, 17), (3, 21)], 2.8, w)
    def crown(b): b.poly([(2, 6), (7.4, 11), (12, 3.4), (16.6, 11), (22, 6), (20, 17), (4, 17)], w).rect(4, 18.6, 16, 2.6, w)
    def people(b): [b.oval(x, y, r, r, w).poly([(x - 4.6, 21), (x - 3.4, y + r + 1.6), (x + 3.4, y + r + 1.6), (x + 4.6, 21)], w) for x, y, r in ((6, 8, 3.4), (18, 8, 3.4))]
    def shirt(b): b.poly([(8, 3), (16, 3), (23, 7.4), (20, 12), (17.4, 10.6), (17.4, 21.4), (6.6, 21.4), (6.6, 10.6), (4, 12), (1, 7.4)], w).oval(12, 2.6, 2.8, 2.4, None)
    def shield(b): b.poly([(12, 1.6), (21, 5), (20, 14), (12, 22.4), (4, 14), (3, 5)], w).poly([(12, 5), (12, 18), (6.6, 12.6), (6, 7.2)], None)
    def heart(b): b.oval(7.4, 8.4, 5.2, 5.2, w).oval(16.6, 8.4, 5.2, 5.2, w).poly([(2.8, 10.8), (21.2, 10.8), (12, 21.6)], w).path([(12.6, 4), (10, 9), (14, 12), (11.4, 17)], 1.4, None)
    def clock(b): b.arc(12, 12.6, 9.4, 2.4, 0, 360, w).path([(12, 7), (12, 13), (16, 15)], 2, w).rect(9.4, 0.6, 5.2, 2, w)
    def up(b): b.poly([(12, 1.6), (21.6, 11.4), (16, 11.4), (16, 15), (8, 15), (8, 11.4), (2.4, 11.4)], w).rect(8, 17, 8, 2, w).rect(8, 20.6, 8, 1.8, w)
    def burst(b): b.poly([(14, 1), (4, 13.4), (10.6, 13.4), (8, 23), (20, 9.6), (13, 9.6), (17.4, 1)], w)
    def cup(b): b.poly([(6, 2), (18, 2), (17, 11), (13.6, 14), (13.6, 18), (17.6, 21.6), (6.4, 21.6), (10.4, 18), (10.4, 14), (7, 11)], w).arc(5.4, 6.6, 3.6, 1.7, 80, 280, w).arc(18.6, 6.6, 3.6, 1.7, -100, 100, w)
    def star(b): b.poly([(12 + math.sin(math.pi * i / 5) * (4.6 if i % 2 else 11), 12.8 - math.cos(math.pi * i / 5) * (4.6 if i % 2 else 11)) for i in range(10)], w)
    def medal(b): b.poly([(4, 1), (9.4, 1), (12, 6), (14.6, 1), (20, 1), (15.6, 10), (8.4, 10)], w).oval(12, 15.4, 7, 7, w).oval(12, 15.4, 3, 3, None)
    def skull(b): b.oval(12, 9.6, 9.4, 8.4, w).rect(7, 15, 10, 6.6, w).oval(8.2, 10.4, 2.4, 2.6, None).oval(15.8, 10.4, 2.4, 2.6, None).poly([(12, 13), (13.6, 16), (10.4, 16)], None).rect(9.6, 18, 1.2, 4, None).rect(13.2, 18, 1.2, 4, None)
    for n, f in (('coin', coin), ('gift', gift), ('sword', sword), ('crown', crown), ('people', people), ('shirt', shirt), ('shield', shield), ('heart', heart), ('clock', clock), ('up', up), ('burst', burst), ('cup', cup), ('star', star), ('medal', medal), ('skull', skull)): ico(n, f)
    for n, f in (('sheriff_gun', gun), ('sheriff_lasso', lasso), ('sheriff_bramble', weed), ('sheriff_horse', steed), ('sheriff_roll', roll), ('refractor_shotgun', pump), ('refractor_ray', ray), ('refractor_mirror', mirror), ('refractor_dash', dash),
                 ('refractor_vanish', fading), ('builder_nailgun', nail), ('builder_hammer', hammer), ('builder_wall', wall), ('builder_construction', chair), ('builder_dash', dash), ('conductor_coal', coal), ('conductor_tie', chain), ('conductor_track', rail),
                 ('conductor_train', train), ('conductor_dash', dash), ('kick', kick), ('slugger_bat', bat), ('slugger_pop', setdown), ('slugger_glove', mitt), ('slugger_curveball', curve), ('slugger_dash', dash),
                 ('mage_staff', staff), ('mage_ley', ley), ('mage_crystal', cryst), ('mage_banish', banish), ('mage_blink', blink),
                 ('fencer_cut', slash), ('fencer_lunge', thrust), ('fencer_step', hop), ('fencer_dagger', knife), ('fencer_dash', dash), ('dealer_ace', one), ('dealer_deal', four), ('dealer_reshuffle', back), ('dealer_hole', facedown), ('dealer_dash', dash),
                 ('shinobi_shuriken', stars3), ('shinobi_kusarigama', sickle), ('shinobi_smoke', puff), ('shinobi_blade', deflect), ('shinobi_dash', dash),
                 ('shifter_swap', shift), ('shifter_gorilla', ape), ('shifter_panda', bear), ('shifter_cobra', snake), ('shifter_swing', fist), ('shifter_clap', thunder), ('shifter_leap', jump), ('shifter_blowdart', pipe),
                 ('shifter_roll', tumble), ('shifter_bamboo', cane), ('shifter_bite', fangs), ('shifter_coil', coils), ('shifter_shed', molt), ('shifter_dash', dash)): ico(n, f)
icons()

# ----------------------------------------------------------------- the browser tab's icon, and the picture for shared links ----
def share():
    root = os.path.join(ART, '..')
    def front(name): return Image.open(os.path.join(ART, name + '_sheet.png')).convert('RGBA').crop((0, 0, 21, 27))
    fav = Px(21, 21, '#ff5fae'); fav.im.alpha_composite(front('sheriff').crop((0, 0, 21, 19)), (0, 2)); fav.im.resize((84, 84), 0).save(os.path.join(root, 'favicon.png'))
    o = Px(400, 210, '#e8e6df')
    for i, (n, c) in enumerate((('sheriff', '#ff8a00'), ('refractor', '#a34dff'), ('builder', '#ffd000'), ('conductor', '#3d6bff'), ('slugger', '#e0203c'), ('mage', '#16c7c0'), ('fencer', '#2fbf5b'), ('dealer', '#f4f1e8'), ('shinobi', '#c6f000'), ('shifter', '#ff7a5a'))):
        o.rect(i * 40, 112, 40, 98, c); o.im.alpha_composite(front(n).resize((42, 54), 0).crop((1, 0, 41, 54)), (i * 40, 156))
    logo = Image.open(os.path.join(ART, 'logo.png')).convert('RGBA'); logo = logo.crop(logo.getbbox())
    o.im.alpha_composite(logo, ((400 - logo.width) // 2, (112 - logo.height) // 2))
    o.im.convert('RGB').resize((1200, 630), 0).save(os.path.join(root, 'share.png'), optimize=True)
share()

if __name__ == '__main__':
    print('art written to', os.path.normpath(ART))
