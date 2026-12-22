"""
Builds Duelbound's own pixel font: public/fonts/duelbound.ttf
Run:  python tools/art/make_font.py

Each letter is drawn below as 7 rows of 5 (or fewer) pixels, '#' = filled. Lowercase letters use
the capitals. The script writes a real TrueType file by hand, so no font tools are needed.
Use it at sizes that are a multiple of 8 px (8, 16, 24, 32...) to keep the pixels crisp.
"""
import struct, os

G = {}
def g(ch, art): G[ch] = art.split('/')
g('A', '.###./#...#/#...#/#####/#...#/#...#/#...#')
g('B', '####./#...#/#...#/####./#...#/#...#/####.')
g('C', '.####/#..../#..../#..../#..../#..../.####')
g('D', '####./#...#/#...#/#...#/#...#/#...#/####.')
g('E', '#####/#..../#..../####./#..../#..../#####')
g('F', '#####/#..../#..../####./#..../#..../#....')
g('G', '.####/#..../#..../#..##/#...#/#...#/.####')
g('H', '#...#/#...#/#...#/#####/#...#/#...#/#...#')
g('I', '###/.#./.#./.#./.#./.#./###')
g('J', '..###/...#./...#./...#./...#./#..#./.##..')
g('K', '#...#/#..#./#.#../##.../#.#../#..#./#...#')
g('L', '#..../#..../#..../#..../#..../#..../#####')
g('M', '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#')
g('N', '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#')
g('O', '.###./#...#/#...#/#...#/#...#/#...#/.###.')
g('P', '####./#...#/#...#/####./#..../#..../#....')
g('Q', '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#')
g('R', '####./#...#/#...#/####./#.#../#..#./#...#')
g('S', '.####/#..../#..../.###./....#/....#/####.')
g('T', '#####/..#../..#../..#../..#../..#../..#..')
g('U', '#...#/#...#/#...#/#...#/#...#/#...#/.###.')
g('V', '#...#/#...#/#...#/#...#/#...#/.#.#./..#..')
g('W', '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#')
g('X', '#...#/#...#/.#.#./..#../.#.#./#...#/#...#')
g('Y', '#...#/#...#/.#.#./..#../..#../..#../..#..')
g('Z', '#####/....#/...#./..#../.#.../#..../#####')
g('0', '.###./#...#/#..##/#.#.#/##..#/#...#/.###.')
g('1', '.#./##./.#./.#./.#./.#./###')
g('2', '.###./#...#/....#/..##./.#.../#..../#####')
g('3', '####./....#/....#/.###./....#/....#/####.')
g('4', '#..#./#..#./#..#./#####/...#./...#./...#.')
g('5', '#####/#..../####./....#/....#/#...#/.###.')
g('6', '.###./#..../#..../####./#...#/#...#/.###.')
g('7', '#####/....#/...#./...#./..#../..#../..#..')
g('8', '.###./#...#/#...#/.###./#...#/#...#/.###.')
g('9', '.###./#...#/#...#/.####/....#/....#/.###.')
g(' ', '.../.../.../.../.../.../...')
g('.', './././././#/#'.replace('./././././#/#', './././././#/#'))
g(',', '../../../../../.#/#.')
g('!', '#/#/#/#/#/./#')
g('?', '.###./#...#/....#/..##./..#../...../..#..')
g(':', './#/#/./#/#/.')
g(';', '../.#/.#/../.#/.#/#.')
g("'", '#/#/./././././.'[:13])
g('"', '#.#/#.#/.../.../.../.../...')
g('-', '.../.../.../###/.../.../...')
g('+', '...../..#../..#../#####/..#../..#../.....')
g('=', '..../..../####/..../####/..../....')
g('_', '...../...../...../...../...../...../#####')
g('/', '....#/....#/...#./..#../.#.../#..../#....')
g('\\', '#..../#..../.#.../..#../...#./....#/....#')
g('(', '.#/#./#./#./#./#./.#')
g(')', '#./.#/.#/.#/.#/.#/#.')
g('[', '##/#./#./#./#./#./##')
g(']', '##/.#/.#/.#/.#/.#/##')
g('<', '...#/..#./.#../#.../.#../..#./...#')
g('>', '#.../.#../..#./...#/..#./.#../#...')
g('%', '##..#/##..#/...#./..#../.#.../#..##/#..##')
g('*', '...../#.#.#/.###./#####/.###./#.#.#/.....')
g('#', '.#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.')
g('&', '.##../#..#./#..#./.##../#.#.#/#..#./.##.#')
g('@', '.###./#...#/#.###/#.#.#/#.###/#..../.####')
g('|', '#/#/#/#/#/#/#')
g('`', '#./.#/../../../../..')
g('~', '...../...../.#..#/#.#.#/#..#./...../.....')
g('\u2605', '...#.../..###../#######/.#####./..###../.##.##./.#...#.')  # star
g('\u25ba', '#..../###../#####/#####/#####/###../#....')               # arrow right
g('\u00b7', '././././#/./.'[:13])
g('\u2019', '#/#/./././././.'[:13])
g('\u2026', '...../...../...../...../...../...../#.#.#')
G['\u2013'] = G['\u2014'] = G['-']

PX = 128           # font units per pixel
EM = 8 * PX        # 8 pixels = 1 em
ASC, DESC = 7 * PX, -1 * PX

def glyph(rows):
    """One rectangle per horizontal run of filled pixels."""
    w = max((len(r) for r in rows), default=0)
    rects = []
    for y, r in enumerate(rows):
        x = 0
        while x < len(r):
            if r[x] != '#': x += 1; continue
            x2 = x
            while x2 < len(r) and r[x2] == '#': x2 += 1
            rects.append((x * PX, (6 - y) * PX, x2 * PX, (7 - y) * PX))
            x = x2
    if not rects: return b'', (w + 1) * PX
    pts = [p for (x0, y0, x1, y1) in rects for p in ((x0, y0), (x0, y1), (x1, y1), (x1, y0))]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    d = struct.pack('>hhhhh', len(rects), min(xs), min(ys), max(xs), max(ys))
    d += b''.join(struct.pack('>H', i * 4 + 3) for i in range(len(rects))) + struct.pack('>H', 0)
    d += b'\x01' * len(pts)
    for vals in (xs, ys):
        prev = 0
        for v in vals: d += struct.pack('>h', v - prev); prev = v
    return d + b'\0' * (-len(d) % 4), (w + 1) * PX

chars = dict(G)
for c in 'abcdefghijklmnopqrstuvwxyz': chars[c] = G[c.upper()]
for c, r in chars.items(): assert len(r) == 7, (c, r)
order = sorted(chars)
glyphs = [glyph(['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#####'])] + [glyph(chars[c]) for c in order]
gid = {c: i + 1 for i, c in enumerate(order)}

glyf, loca = b'', [0]
for d, _ in glyphs: glyf += d; loca.append(len(glyf))
hmtx = b''.join(struct.pack('>Hh', adv, 0) for _, adv in glyphs)
n = len(glyphs)

codes = [ord(c) for c in order]
segs = [(c, c, (gid[chr(c)] - c) & 0xFFFF) for c in codes] + [(0xFFFF, 0xFFFF, 1)]
sc = len(segs); p2 = 1
while p2 * 2 <= sc: p2 *= 2
import math
sub = struct.pack('>HHHH', sc * 2, p2 * 2, int(math.log2(p2)), sc * 2 - p2 * 2)
sub += b''.join(struct.pack('>H', s[1]) for s in segs) + b'\0\0' + b''.join(struct.pack('>H', s[0]) for s in segs)
sub += b''.join(struct.pack('>H', s[2]) for s in segs) + b'\0\0' * sc
cmap = struct.pack('>HHHHI', 0, 1, 3, 1, 12) + struct.pack('>HHH', 4, len(sub) + 6, 0) + sub

names = {1: 'Duelbound', 2: 'Regular', 3: 'Duelbound Regular', 4: 'Duelbound', 5: 'Version 1.0', 6: 'Duelbound-Regular'}
recs, store = b'', b''
for i, s in names.items():
    e = s.encode('utf-16-be'); recs += struct.pack('>HHHHHH', 3, 1, 0x409, i, len(e), len(store)); store += e
name = struct.pack('>HHH', 0, len(names), 6 + len(recs)) + recs + store

maxw = max(a for _, a in glyphs)
os2 = struct.pack('>HhHHH', 4, 5 * PX, 400, 5, 0) + struct.pack('>10h', *([PX * 4] * 10)) + struct.pack('>h', 0) + b'\0' * 10 + b'\0' * 16
os2 += b'DUEL' + struct.pack('>HHH', 0x40, min(codes), max(codes)) + struct.pack('>hhhHH', ASC, DESC, 0, ASC, -DESC)
os2 += struct.pack('>II', 1, 0) + struct.pack('>hhHHH', 5 * PX, 7 * PX, 0, 32, 1)
tables = {
    'OS/2': os2, 'cmap': cmap, 'glyf': glyf,
    'head': struct.pack('>IIIIHHQQhhhhHHhhh', 0x10000, 0x10000, 0, 0x5F0F3CF5, 3, EM, 0, 0, 0, DESC, maxw, ASC, 0, 8, 2, 1, 0),
    'hhea': struct.pack('>IhhhHhhhhhhhhhhhH', 0x10000, ASC, DESC, 0, maxw, 0, 0, maxw, 1, 0, 0, 0, 0, 0, 0, 0, n),
    'hmtx': hmtx, 'loca': b''.join(struct.pack('>I', o) for o in loca),
    'maxp': struct.pack('>IHHHHHHHHHHHHHH', 0x10000, n, 140, 35, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
    'name': name, 'post': struct.pack('>IIhhIIIII', 0x30000, 0, -PX, PX // 2, 0, 0, 0, 0, 0),
}
def csum(b):
    b += b'\0' * (-len(b) % 4)
    return sum(struct.unpack('>%dI' % (len(b) // 4), b)) & 0xFFFFFFFF
nt = len(tables); p2 = 1
while p2 * 2 <= nt: p2 *= 2
head = struct.pack('>IHHHH', 0x10000, nt, p2 * 16, int(math.log2(p2)), nt * 16 - p2 * 16)
off = 12 + 16 * nt; rec = b''; body = b''; head_at = 0
for tag in sorted(tables):
    d = tables[tag]
    if tag == 'head': head_at = off + len(body)
    rec += tag.encode() + struct.pack('>III', csum(d), off + len(body), len(d))
    body += d + b'\0' * (-len(d) % 4)
font = bytearray(head + rec + body)
struct.pack_into('>I', font, head_at + 8, (0xB1B0AFBA - csum(bytes(font))) & 0xFFFFFFFF)
out = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'fonts', 'duelbound.ttf')
open(out, 'wb').write(font)
print('wrote', os.path.normpath(out), len(font), 'bytes,', n, 'glyphs')
