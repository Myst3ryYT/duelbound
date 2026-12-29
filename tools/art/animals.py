"""
The Shifter's three animals, in every pose of rig.py, and their bits and pieces: the Panda rolled up, the Gorilla's fist,
the Cobra's bite, bamboo, darts and a shed skin. Drawn with shapes instead of letters (Big in make_art.py). All three wear
the same coral scarf: it's the same person. Places are pixels from the spot between the feet, like in rig.py.
"""
import math
import rig

S1, S2, S3 = '#b03a34', '#ff7a5a', '#ffc0a0'            # the scarf

class Beast:
    """A frame to draw on, with (0, 0) between the feet."""
    def __init__(s, Big): s.b = Big(rig.FW, rig.FH)
    def at(s, pts): return [(x + rig.CX, y + rig.FLOOR) for x, y in pts]
    def path(s, pts, t, c): s.b.path(s.at(pts), t, c); return s
    def poly(s, pts, c): s.b.poly(s.at(pts), c); return s
    def oval(s, x, y, rx, ry, c): s.b.oval(x + rig.CX, y + rig.FLOOR, rx, ry, c); return s
    def rect(s, x, y, w, h, c): s.b.rect(x + rig.CX, y + rig.FLOOR, w, h, c); return s

def scarf(b, x, y, w):
    b.path([(x - w, y), (x, y + .9), (x + w, y)], 2.3, S2).path([(x - w, y + .9), (x - w * .3, y + 1.7)], .9, S1).path([(x + w * .3, y), (x + w, y - .6)], .8, S3)

def limbs(p, side, shoulder, arm, leg, hip):
    """The pose's hands and feet, for a body with other proportions: [(joint, bend, end) for near arm, far arm, near leg, far leg]."""
    out = []
    lean = p.get('lean', 0) if side else 0; hx, hy = p.get('hip', (0, 0))
    for i in (0, 1):
        s = -1 if i else 1
        human = (hx + lean, hy - 16) if side else (s * 5.6 + hx, hy - 16)
        mine = (hx + lean * 1.1 + (.6 if not i else 1.4), hy + shoulder[1]) if side else (s * shoulder[0] + hx, hy + shoulder[1])
        end = (mine[0] + (p['hands'][i][0] - human[0]) * arm, mine[1] + (p['hands'][i][1] - human[1]) * arm)
        out.append((mine, rig.bend(mine, end, 4.3 * arm, 4.3 * arm, 1 if side else s), (end[0], min(end[1], -2))))
    for i in (0, 1):
        s = -1 if i else 1; f = p['feet'][i]
        h = (hx + (.8 * s if side else s * hip[0]), hy + hip[1]); e = (f[0] * (1.06 if side else leg), f[1] - 2)
        out.append((h, rig.bend(h, e, 4, 4, -1 if side else -.4 * s), e))
    return out, hx, hy, lean

def dots(px, x, y, c, *at):
    """The eyes, pixel by pixel: shapes are too blunt for those. (x, y) = the middle of the head."""
    for i, j in at: px.p(math.floor(x + rig.CX) + i, round(y + rig.FLOOR) + j, c)

def gorilla(Big, view, p):
    D, M, L, X = '#17171f', '#2b2b38', '#454557', '#6b6b80'
    skin, dark, lite = '#7d7384', '#544c5e', '#a299a8'
    side = view == 1; b = Beast(Big)
    (near, far, leg, leg2), hx, hy, lean = limbs(p, side, (7.6, -16.4), 1.35, 1.45, (3.4, -7))
    hd = p.get('head', (0, 0)); shut = p.get('shut')
    def arm(q, m, l, f, front=True):
        b.path(q, 4.9, m).path([(x + .8, y - .3) for x, y in q[:2]], 1.5, l).oval(*q[2], 2.6, 2.4, f)
    def foot(q, m, f): b.path(q, 4.6, m).oval(q[2][0] + (1 if side else 0), q[2][1] + .7, 3, 1.6, f)
    if side:
        foot(leg2, D, dark); arm(far, D, M, dark)
        bx, by = hx + lean * .5 - 2, hy - 12.6
        b.oval(bx, by, 6.8, 6.8, D).oval(bx + .4, by - .6, 6.3, 6, M).oval(bx - .8, by - 3.6, 4, 2.2, L)
        foot(leg, M, skin)
        x, y = hx + lean + 3.4 + hd[0], hy - 21 + hd[1]
        b.oval(x, y, 4.8, 5.1, D).oval(x + .2, y - .4, 4.4, 4.6, M).oval(x - 1, y - 3.6, 2.4, 1.6, L)
        b.oval(x + 2.6, y + .8, 2.7, 2.9, skin).oval(x + 3.9, y + 3, 2.9, 2.1, lite).rect(x + 1.2, y - 1.9, 4.4, 1.3, D).rect(x + 5.2, y + 1.8, .9, .9, D).rect(x + 2.6, y + 3.9, 3.4, .8, dark)
        scarf(b, x - .4, y + 5.6, 2)
        arm(near, M, L, skin); px = b.b.px()
        dots(px, x, y, D, (3, -1), (3, 0)); dots(px, x, y, skin if shut else '#ffffff', (2, -1), (2, 0)); return px
    behind = view == 2
    foot(leg2, D, dark); foot(leg, M, skin)
    if not behind and p.get('sole') == 0: b.oval(leg[2][0], leg[2][1], 4, 4, dark).oval(leg[2][0] + .3, leg[2][1] - .3, 3, 3, skin)
    b.oval(hx, hy - 12.2, 8.4, 6.9, D).oval(hx + .5, hy - 12.6, 7.8, 6.3, M)
    if behind: b.oval(hx + .3, hy - 11.6, 5.2, 4.8, X).oval(hx - .5, hy - 11.4, 4.2, 4, L).rect(hx - .3, hy - 15.4, .9, 8, M)      # silverback
    else: b.oval(hx - 2.4, hy - 11.8, 3, 2.6, dark).oval(hx + 2.4, hy - 11.8, 3, 2.6, skin).oval(hx + .1, hy - 8, 3.2, 1.9, dark)
    x, y = hx + hd[0], hy - 21.4 + max(-1, hd[1])
    up = [q[2][1] < hy - 19 for q in (near, far)]
    if not up[1]: arm(far, D, M, dark)
    if not up[0]: arm(near, M, L, skin)
    b.oval(x, y, 5.2, 5.8, D).oval(x + .4, y - .4, 4.8, 5.2, M).oval(x + .9, y - 3.6, 2.5, 1.6, L)
    if not behind:
        b.oval(x - 5.2, y + 1, 1.4, 1.7, dark).oval(x + 5.2, y + 1, 1.4, 1.7, skin).oval(x, y + 1.2, 4, 2.8, skin).oval(x, y + 3.7, 3.6, 2.4, lite)
    scarf(b, x, y + 6, 4.6)
    if up[1]: arm(far, D, M, dark)
    if up[0]: arm(near, M, L, skin)
    px = b.b.px()
    if not behind:
        dots(px, x, y, D, *[(i, -1) for i in range(-3, 4)], (-1, 3), (1, 3)); dots(px, x, y, skin, *[(i, j) for i in range(-3, 4) for j in (0, 1)])
        dots(px, x, y, skin if shut else '#ffffff', (-2, 0), (2, 0), (-2, 1), (2, 1)); dots(px, x, y, D, (-1, 1), (1, 1), *([] if shut else [(-1, 0), (1, 0)])); dots(px, x, y, dark, *[(i, 5) for i in range(-2, 3)])
    return px

def panda(Big, view, p):
    K, k, g = '#1a1a24', '#34344a', '#4c4c66'
    w, s, d = '#ffffff', '#d8dae6', '#a9adc4'
    side = view == 1; b = Beast(Big)
    (near, far, leg, leg2), hx, hy, lean = limbs(p, side, (5.8, -14.6), 1.05, 1.35, (3.2, -6))
    hd = p.get('head', (0, 0)); shut = p.get('shut')
    def arm(q, m, l): b.path(q, 4.2, m).path([(x + .7, y - .3) for x, y in q[:2]], 1.2, l)
    def foot(q, m, f): b.path(q, 4.8, m).oval(q[2][0] + (1 if side else 0), q[2][1] + .7, 2.9, 1.6, f)
    if side:
        foot(leg2, K, K); arm(far, K, K)
        bx, by = hx + lean * .5 - .6, hy - 10.4
        b.oval(bx, by, 6.6, 6.6, d).oval(bx + .4, by - .4, 6.2, 6.2, s).oval(bx + 1.4, by + .6, 4.7, 4.7, w).oval(bx - 6.2, by + 2, 1.6, 1.6, s)
        foot(leg, k, K)
        x, y = hx + lean + 1.2 + hd[0], hy - 20.4 + hd[1]
        b.oval(x - 4.2, y - 4.6, 2.3, 2.3, K).oval(x - 4.4, y - 4.8, 1.2, 1.2, g)
        b.oval(x, y, 6.2, 6, d).oval(x + .4, y - .4, 5.9, 5.6, s).oval(x + 1.4, y - 1, 4.8, 4.4, w).oval(x + 5.6, y + 2, 2.5, 2, w).rect(x + 6.6, y + .4, 1.9, 1.4, K).rect(x + 4.6, y + 3, 2.7, .8, d)
        b.oval(x + 2.8, y - .4, 1.9, 2.2, K)
        if not shut: b.rect(x + 2.9, y - 1.2, 1.2, 1.2, w)
        scarf(b, x - .2, y + 5.6, 4)
        arm(near, K, g); return b.b.px()
    behind = view == 2
    foot(leg2, K, K); foot(leg, k, g)
    if not behind and p.get('sole') == 0: b.oval(leg[2][0], leg[2][1], 3.9, 3.9, K).oval(leg[2][0], leg[2][1] + .4, 2.2, 1.8, g)
    b.oval(hx, hy - 10, 7.1, 6.5, d).oval(hx + .4, hy - 10.2, 6.5, 6, s).oval(hx + .9, hy - 9.4, 5, 4.6, w)
    b.path([(hx - 5.6, hy - 13.4), (hx, hy - 14), (hx + 5.6, hy - 13.4)], 2.6, K)
    if behind: b.oval(hx, hy - 4.6, 1.9, 1.5, s)
    x, y = hx + hd[0], hy - 20.6 + max(-1, hd[1])
    up = [q[2][1] < hy - 18 for q in (near, far)]
    if not up[1]: arm(far, K, K)
    if not up[0]: arm(near, k, g)
    b.oval(x - 5.7, y - 4.5, 2.5, 2.5, K).oval(x + 5.7, y - 4.5, 2.5, 2.5, k).oval(x + 5.9, y - 4.5, 1.2, 1.2, g)
    b.oval(x, y, 7.4, 6, d).oval(x + .4, y - .3, 6.9, 5.6, s).oval(x + .9, y - .6, 6, 4.8, w)
    scarf(b, x, y + 5.6, 4.9)
    if up[1]: arm(far, K, K)
    if up[0]: arm(near, k, g)
    px = b.b.px()
    if not behind:
        dots(px, x, y, K, *[(i, j) for i in (-4, -3, -2, 2, 3, 4) for j in (-1, 0, 1)], (-5, 1), (5, 1), (-4, 2), (4, 2), (-1, 2), (0, 2), (1, 2), (0, 3))
        if not shut: dots(px, x, y, w, (-3, 0), (3, 0), (-1, 1), (1, 1))
    return px

# The Cobra has no arms or legs. What he does instead: where his head goes from standing up, how far his neck bows back, how the
# coil lies and what his tail does (x, y of its tip). `flat` = the hood is folded away. One entry for each frame.
COBRA = {
    'stand': [dict(), dict(head=(0, 1))], 'walk': [dict(sway=s, head=(s, abs(s) * .5)) for s in (1, 0, -1, 0)],
    'ready': [dict(head=(1, 0)), dict(head=(1, 1))], 'run': [dict(sway=s, head=(s + 1, abs(s) * .5)) for s in (1, 0, -1, 0)],
    'dash': [dict(head=(6, 11), bow=1, tail=(-14, -3), flat=1, long=5), dict(head=(4, 8), bow=2, tail=(-13, -2), flat=1, long=3)],
    'kick': [dict(head=(-3, 1), bow=4, tail=(9, -8)), dict(head=(-5, 4), bow=4, tail=(18, -11), thick=1), dict(head=(-2, 1), bow=3, tail=(12, -4))],
    'raise': [dict(head=(-1, -2), bow=3), dict(head=(-3, -4), bow=4), dict(head=(-5, -5), bow=6)],
    'swing': [dict(head=(7, 5), bow=-1), dict(head=(9, 9), bow=-2, flat=1)],
    'pull': [dict(head=(-3, 2), bow=4), dict(head=(-6, 5), bow=6, wide=1), dict(head=(-8, 8), bow=7, wide=2)],
    'lunge': [dict(head=(9, 9), bow=-2, tail=(-16, -3), flat=1, long=4)],
    'cast': [dict(head=(1, -1), bow=2), dict(head=(2, 0), bow=2)], 'throw': [dict(head=(-4, 0), bow=5), dict(head=(8, 4), bow=-1)],
    'hurt': [dict(head=(-6, 2), bow=5, shut=1)], 'stun': [dict(head=(4, 7), bow=1, shut=1), dict(head=(-2, 7), bow=3, shut=1)],
    'tuck': [dict(head=(0, 13), wide=2, flat=1)], 'ride': [dict()], 'down': [dict(head=(2, 6), shut=1, flat=1)], 'cheer': [dict(head=(0, 1)), dict(head=(0, -3))],
    'spread': [dict(head=(0, -1), bow=2), dict(head=(0, -2), bow=3), dict(head=(-1, -3), bow=4)], 'clap': [dict(head=(4, 2))],
}
def cobra(Big, view, p):
    D, M, L, X = '#1c5a34', '#2f9a4c', '#6fd05a', '#b8f078'
    B, b2, K = '#f4e2a0', '#c8a860', '#12281c'
    side = view == 1; b = Beast(Big)
    sway, (hx, hy), bow, wide, long = p.get('sway', 0), p.get('head', (0, 0)), p.get('bow', 1.6), p.get('wide', 0), p.get('long', 0)
    if not side: hx, hy = (hx * .25 if view == 0 else -hx * .25), hy + (hx * .5 if view == 0 else -hx * .35)            # forwards = down the screen, or up it
    # the coil on the floor, and the tail
    tx, ty = p.get('tail', (9.2 - sway * .5, -6))
    if 'tail' not in p: b.path([(5.6 + sway, -2), (8.6 - sway * .5, -3.4), (tx, ty)], 1.8, M)
    b.oval(-long * .4, -3.3, 7.8 + wide + long, 3.2, D).oval(-long * .4 + .4, -3.8, 7.2 + wide + long, 2.7, M).oval(.9 - long * .4, -4.6, 5.6 + wide, 1.5, L)
    b.oval(sway * .3, -6.2, 5.6 + wide * .5, 2.7, D).oval(sway * .3 + .4, -6.6, 5.1 + wide * .5, 2.3, M).oval(sway * .3 + .9, -7.2, 3.6, 1.2, L)
    if 'tail' in p:                                                                                     # the kick: he turns and his tail comes round
        a = 1 if side else (.42 if view == 0 else .7); end = (tx * a, (ty if side else (ty * .1 + 2.6 if view == 0 and tx > 0 else ty * 1.1)))
        t = 3.4 if p.get('thick') else 2.6
        b.path([(math.copysign(4, tx) * a, -4.4), ((end[0]) * .62, end[1] * .62 - 1.6), end], t + 1, D).path([(math.copysign(4, tx) * a, -4.8), (end[0] * .62, end[1] * .62 - 2), (end[0], end[1] - .4)], t, M).path([(end[0] * .8, end[1] * .8 - 1.4), (end[0], end[1] - .8)], 1.2, L)
    if side:
        x, y = 3 + hx, -24.6 + hy
        mid = ((x - 2) * .5 - bow, (y - 7) * .5 - 1); n0, n1 = (-.6, -8), (x - 1, y + 1.4)
        b.path([n0, mid, n1], 4.9, D).path([(n0[0] + .6, n0[1]), (mid[0] + .7, mid[1]), (n1[0] + .6, n1[1])], 3.9, M).path([(n0[0] + 2, n0[1]), (mid[0] + 2.4, mid[1]), ((n1[0] + mid[0]) / 2 + 2, (n1[1] + mid[1]) / 2)], 1.7, B)
        if not p.get('flat'):
            q = (n1[0] * .62 + mid[0] * .38 - 1.6, n1[1] * .62 + mid[1] * .38)
            b.oval(*q, 2.7, 5.2, D).oval(q[0] + .4, q[1] - .4, 2.3, 4.6, M).oval(q[0] - .2, q[1] - 1.8, 1, 2, L)
        b.oval(x, y, 4.4, 3, D).oval(x + .3, y - .3, 4.1, 2.6, M).oval(x + 3, y + .4, 3.2, 2, M).oval(x, y - 1.8, 2.7, 1, L).rect(x + 1.4, y - 1, 1.6, 1.5, L if p.get('shut') else '#ffe14a')
        if not p.get('shut'): b.rect(x + 2.2, y - 1, .8, 1.5, K)
        b.rect(x + 1.4, y + 1.4, 4.6, .8, B)
        if sway >= 0 and not p.get('shut'): b.path([(x + 5.6, y + 2), (x + 7.2, y + 2.6)], .8, '#ff2a4a')
        scarf(b, mid[0] * .6 + n0[0] * .4 + .6, mid[1] * .55 + n0[1] * .45, 2.7); return b.b.px()
    x, y = hx, -24.4 + hy; low = y + 10
    b.path([(0, -7.4), (x, low - 1)], 5.8, D).path([(.4, -7.4), (x + .4, low - 1)], 4.8, M)
    h = .6 if p.get('flat') else 1
    b.poly([(x - 3, y - 1.4), (x + 3, y - 1.4), (x + 7.6 * h, y + 2), (x + 7.2 * h, y + 6), (x + 3, low), (x - 3, low), (x - 7.2 * h, y + 6), (x - 7.6 * h, y + 2)], D)
    b.poly([(x - 2.4, y - 1.2), (x + 3, y - 1.2), (x + 7 * h, y + 2.2), (x + 6.6 * h, y + 5.8), (x + 2.8, low - .6), (x - 2, low - .6), (x - 6 * h, y + 5.6), (x - 6.4 * h, y + 2.2)], M)
    if h == 1: b.path([(x + 5, y + 1.4), (x + 5.8, y + 4.4), (x + 3.8, y + 7.6)], 1.2, L)
    if view == 0:
        n = max(2, int((-8 - (y + 4.6)) / 1.6) + 1)
        for i in range(n): f = i / n; b.rect(x * (1 - f) - 2.2 + (.4 if i > 2 else 0), y + 4.6 + i * 1.6, 4.4 - (.8 if i > 2 else 0), 1.6, B if i % 2 else b2)
        b.oval(x, y, 4, 3.8, D).oval(x + .3, y - .3, 3.6, 3.4, M).oval(x + .6, y - 2.2, 2, 1.1, L).oval(x, y + 2, 2.7, 1.5, B)
        if sway >= 0 and not p.get('shut'): b.path([(x, y + 3.2), (x, y + 4.8)], .9, '#ff2a4a')
    else: b.oval(x, y - .4, 4, 3.7, D).oval(x + .3, y - .7, 3.6, 3.3, M).oval(x + .8, y - 2, 2, 1.4, L)
    scarf(b, x * .6, min(-9.6, low + .6), 2.8); px = b.b.px()
    if view == 0:
        e = '#1c5a34' if p.get('shut') else '#ffe14a'
        dots(px, x, y, e, (-2, -1), (-2, 0), (2, -1), (2, 0)); dots(px, x, y, K, (-1, -1), (-1, 0), (1, -1), (1, 0)); dots(px, x, y, M, (0, -1), (0, 0), (-3, -1), (3, -1), (-3, 0), (3, 0))
    elif h == 1: dots(px, x, y, X, *[(i, j) for i in (-4, -3, -2, 2, 3, 4) for j in (3, 4, 5)]); dots(px, x, y, K, (-3, 3), (-3, 4), (3, 3), (3, 4))
    return px

def draw_all(Px, Big, drawn):
    for name, animal in (('shifter', gorilla), ('panda', panda)): rig.sheet(Px, None, name, lambda view, n, i, p: animal(Big, view, p))
    rig.sheet(Px, None, 'cobra', lambda view, n, i, p: cobra(Big, view, COBRA[n][i]))

    # The Panda, rolled up.
    b = Big(21, 21)
    b.oval(10.5, 10.5, 9.6, 9.6, '#a9adc4').oval(10.9, 10.1, 9, 9, '#d8dae6').oval(11.6, 9.4, 7.2, 7.2, '#ffffff')
    b.arc(10.5, 10.5, 7.8, 4, 40, 170, '#1a1a24').path([(6, 5), (10, 10)], 4, '#34344a').oval(15.6, 4.6, 2.4, 2.4, '#1a1a24').oval(15, 9.4, 1.9, 2.1, '#1a1a24').rect(15, 8.6, 1.2, 1.2, '#ffffff').path([(3, 11), (9, 14), (14, 15)], 2.2, S2)
    b.px().save('shifter_ball')
    # The Gorilla's fist, coming from the left.
    b = Big(17, 13)
    b.path([(0, 6.5), (8, 6.5)], 6.4, '#17171f').path([(0, 6), (8, 6)], 4.6, '#2b2b38').path([(0, 4.4), (7, 4.4)], 1.4, '#454557').oval(11, 6.5, 4.8, 5.2, '#544c5e').oval(11.4, 6, 4.2, 4.4, '#7d7384')
    for y in (3, 5.6, 8.2): b.oval(14.2, y + .8, 1.8, 1.3, '#a299a8')
    b.px().outline('#0b0b0e').save('shifter_fist')
    # The Cobra's head, mouth wide open, striking to the right.
    b = Big(20, 13)
    b.path([(0, 6.5), (8, 6.5)], 4.4, '#1c5a34').path([(0, 6), (8, 6)], 3, '#2f9a4c')
    b.poly([(6, 4), (11, 1), (18, 2.6), (18.4, 5), (11, 6)], '#2f9a4c').poly([(6, 8.6), (11, 11.6), (17, 11.4), (17.6, 9.6), (11, 7.4)], '#1c5a34').poly([(9, 5.4), (17.6, 5), (16.8, 9.6), (9, 7.8)], '#b03a54').path([(9, 2.8), (14, 2.4)], 1.1, '#6fd05a').rect(12, 2.6, 1.7, 1.4, '#ffe14a')
    b.poly([(15, 4.8), (17, 4.8), (16, 8)], '#ffffff').poly([(14.4, 10), (16, 10), (15.2, 8)], '#ffffff')
    b.px().outline('#0b0b0e').save('shifter_fangs')
    # A clump of bamboo.
    b = Big(17, 25); g1, g2, g3 = '#2a7a34', '#58b848', '#b0e868'
    for x, top in ((4, 6), (12.6, 3.6), (8.4, 1)):
        b.rect(x - 1.8, top, 3.8, 24.6 - top, g1).rect(x - 1, top, 3, 24.6 - top, g2).rect(x + .9, top, 1.1, 24.6 - top, g3)
        for y in range(int(top) + 5, 25, 6): b.rect(x - 2.2, y, 4.6, 1.2, g1)
    b.poly([(8, 7), (1, 3), (5, 8.6)], g2).poly([(9, 4), (16.6, 1), (13, 6)], g3).poly([(12, 12), (17, 8.6), (15.6, 13.6)], g2).poly([(4, 13), (0, 10), (.6, 14.6)], g3)
    b.px().save('shifter_bamboo')
    drawn('held_shifter', ['KKKKKKKKKKKKKKK', 'KGggKGgggKGgggK', 'KDGGKDGGGKDGGGK', 'KKKKKKKKKKKKKKK'], {'K': '#12281c', 'g': '#b0e868', 'G': '#58b848', 'D': '#2a7a34'})
    drawn('shifter_dart', ['KKK......', 'KGgKKKKK.', '.KgWWWWWK', 'KGgKKKKK.', 'KKK......'], {'K': '#12281c', 'g': '#b0e868', 'G': '#58b848', 'W': '#ffffff'})
    # What the Cobra leaves behind: himself, pale and empty.
    p = cobra(Big, 0, {}); p.im = p.im.crop((12, 6, 33, 34)); p.w, p.h = p.im.size
    for y in range(p.h):
        for x in range(p.w):
            r, g, bl, a = p.get(x, y)
            if a: v = (r * 2 + g * 3 + bl) / 6; p.p(x, y, '#fff6dc' if v > 150 else '#d8ccac' if v > 95 else '#a89c80')
    p.save('shifter_skin')
