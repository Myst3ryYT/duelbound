"""
Everybody's poses, and the puppet that puts them together: a head and a torso written out as letters (characters.py), and
arms and legs drawn here, bent at the elbow and the knee so that hands and feet end up where a pose wants them.

A pose is a dict. Places are pixels from the spot between the feet: x to the right, y upwards is negative (standing, the hip
is at -9, the shoulders at -16, the top of the head at -29). `near` = the hand that holds the weapon / the leg closer to us.
    hip (x, y)     how far the body has moved from standing     lean   how far the shoulders are ahead of the hip
    head (x, y)    the head, on top of that                     hands  (near, far)      feet  (near, far)
    weapon         which way the weapon points, in degrees (0 = right, -90 = up). Left out: wherever the player is aiming.
    toes           (near, far): which way each foot points, in degrees. Left out: flat on the floor.
    sole           front view: this foot comes at us (0 = near, 1 = far)      shut: eyes closed
The sheet: one row for each view (front, side facing right, back), one column for each frame, in the order of POSES.
"""
import math
from PIL import Image, ImageDraw

FW, FH = 45, 41                # a frame. Its middle is the middle of the fighter
FLOOR = 34                     # the soles, from the top of the frame
CX = 22.5
K = 8                          # limbs are drawn this many times too big, then every pixel is either in or out: no blur

def merge(base, **k): return {**base, **k}

# ---- side view, facing right -------------------------------------------------------------------------------------------
STAND = dict(hands=((1, -9), (-1, -9.4)), feet=((1.2, 0), (-1.6, 0)))
READY = dict(hands=((6.4, -12), (4.6, -11.4)), feet=((2.6, 0), (-3, 0)), lean=.6)
def steps(arms):
    """Four frames of walking: reach out, pass, reach out with the other leg, pass."""
    out = []
    for i, (near, far, y) in enumerate((((5.4, 0), (-5, -1.6), .6), ((1, 0), (-1.6, -3.4), -.4), ((-5, -1.6), (5.4, 0), .6), ((-1.6, -3.4), (1, 0), -.4))):
        sw = (-4, -.6, 4, .6)[i]
        hands = ((sw + .6, -10 - abs(sw) * .2), (-sw + .2, -10 - abs(sw) * .2)) if arms == 'swing' else ((6.4, -12), (4.4 - sw * .2, -11.2))
        out.append(dict(feet=(near, far), hip=(0, y), lean=1.2, hands=hands, toes=(-0 if near[1] == 0 else 40, 0 if far[1] == 0 else 40)))
    return out
SIDE = {
    'stand': [STAND, merge(STAND, head=(0, 1), hands=((1, -8.6), (-1, -9)))],
    'walk': steps('swing'),
    'ready': [READY, merge(READY, head=(0, 1), hands=((6.4, -11.4), (4.6, -10.8)))],
    'run': steps('hold'),
    'dash': [dict(hip=(1, 2), lean=5, head=(1.5, 1), feet=((8, -1), (-9, -2.6)), hands=((-5, -13), (-6, -10)), toes=(-15, 50)),
             dict(hip=(0, 3), lean=4, head=(1, 1), feet=((8.6, 0), (-8, 0)), hands=((-6, -12), (-4, -8)), toes=(0, 30))],
    'kick': [dict(hip=(-1, .6), lean=-2, head=(-.6, .4), feet=((4.4, -7.4), (-1.6, 0)), hands=((-5, -12.4), (4.4, -15)), toes=(-20, 0)),
             dict(hip=(2.4, 0), lean=-5, head=(-1, 1), feet=((17.4, -11.4), (-.4, 0)), hands=((-9, -11), (3.6, -13.4)), toes=(-78, 0)),
             dict(hip=(2, 1), lean=-1, feet=((9.6, -4), (-1.4, 0)), hands=((-5, -11), (5, -12)), toes=(-30, 0))],
    'raise': [dict(hip=(-.6, 1), lean=-1, feet=((3.6, 0), (-3.6, 0)), hands=((-2, -21), (0, -20)), weapon=-105),
              dict(hip=(-1.6, 2), lean=-2.4, head=(-.4, .6), feet=((4.8, 0), (-4.8, 0)), hands=((-6, -24), (-3.6, -23)), weapon=-135),
              dict(hip=(-2.6, 3), lean=-3.6, head=(-.6, 1), feet=((5.6, 0), (-6, 0)), hands=((-9.4, -22), (-6.4, -22.4)), weapon=-160)],
    'swing': [dict(hip=(2.6, 2), lean=4, head=(1.4, .4), feet=((8.6, 0), (-6.4, 0)), hands=((11, -17), (9.4, -14)), toes=(0, 25)),
              dict(hip=(3, 3.4), lean=5, head=(1.6, 1.4), feet=((9, 0), (-7, 0)), hands=((11.4, -7), (9, -8)), toes=(0, 35))],
    'pull': [dict(hip=(-1, 1), lean=-.6, feet=((4.6, 0), (-3.6, 0)), hands=((-1, -13), (6, -15)), weapon='aim'),
             dict(hip=(-2.4, 2.4), lean=-1.6, head=(0, .6), feet=((6.4, 0), (-5.6, 0)), hands=((-6, -14.4), (6.4, -14.6)), weapon='aim'),
             dict(hip=(-3.6, 4), lean=-2.4, head=(.4, 1), feet=((7.6, 0), (-7.6, 0)), hands=((-10.4, -14), (5.6, -13.4)), weapon='aim')],
    'lunge': [dict(hip=(3, 4.4), lean=6, head=(2, 1.6), feet=((12, 0), (-11, 0)), hands=((17.6, -13), (-6, -13.6)), toes=(0, 40), weapon='aim')],
    'cast': [dict(hip=(-.6, 1.6), lean=1, head=(.4, .6), feet=((4, 0), (-4, 0)), hands=((7.4, -9.6), (7, -14.6)), weapon=None),
             dict(hip=(-.6, 2.2), lean=1.4, head=(.6, .8), feet=((4, 0), (-4, 0)), hands=((8, -13.6), (6.4, -9)), weapon=None)],
    'throw': [dict(hip=(-1.4, 1), lean=-2.4, feet=((4.6, -1), (-3.6, 0)), hands=((-8.4, -18), (6, -14)), toes=(-20, 0), weapon=None),
              dict(hip=(2, 1.6), lean=4, head=(1, .6), feet=((6.6, 0), (-6, 0)), hands=((13.6, -15.4), (-4.6, -11)), toes=(0, 35), weapon=None)],
    'hurt': [dict(hip=(-1.6, 1), lean=-4.4, head=(-2, .6), feet=((4.6, -1), (-2.4, 0)), hands=((3.6, -18.4), (6, -16)), toes=(-25, 0), weapon=None, shut=1)],
    'stun': [dict(hip=(0, 2), lean=2, head=(2.4, 2.6), feet=((3, 0), (-3, 0)), hands=((5, -7), (3, -6.6)), weapon=None, shut=1),
             dict(hip=(-.6, 2), lean=.6, head=(.6, 2.6), feet=((3, 0), (-3, 0)), hands=((2.6, -6.6), (1, -7)), weapon=None, shut=1)],
    'tuck': [dict(hip=(-2, 4.4), lean=5, head=(1, 5), feet=((4.6, -5), (2, -4)), hands=((7, -8), (6, -7.4)), toes=(-10, 0), weapon=None)],
    'ride': [dict(hip=(0, 1), lean=2, head=(1, .4), feet=((5, -3.4), (1, -3)), hands=((7, -12), (6, -10.6)), toes=(10, 10))],
    'down': [dict(hip=(0, 0), feet=((2.4, 0), (-2.6, 0)), hands=((5.6, -17), (-5, -16)), weapon=None, shut=1)],
    'cheer': [dict(hip=(0, 1), feet=((2.4, 0), (-2.4, 0)), hands=((4, -15), (-3, -15)), weapon=None), dict(hip=(0, -2), feet=((2.4, -2.6), (-2.6, -3)), hands=((4.6, -26), (-3.6, -26)), toes=(25, 25), weapon=None)],
    'spread': [dict(hip=(-.6, 1), lean=-1, feet=((3.6, 0), (-3.6, 0)), hands=((-3, -19), (6, -19)), weapon=None),
               dict(hip=(-1, 1.6), lean=-2.4, feet=((4.4, 0), (-4.4, 0)), hands=((-8, -21), (6, -23)), weapon=None),
               dict(hip=(-1.6, 2), lean=-4, head=(-.6, 0), feet=((5, 0), (-5, 0)), hands=((-11.6, -21), (4, -26)), weapon=None)],
    'clap': [dict(hip=(2, 2), lean=4, head=(1, .6), feet=((7, 0), (-6, 0)), hands=((11.6, -15), (11, -14)), toes=(0, 30), weapon=None)],
}
# ---- front view: aiming down, towards us ---------------------------------------------------------------------------------
F_STAND = dict(hands=((6.6, -8.6), (-6.6, -8.6)), feet=((2.6, 0), (-2.6, 0)))
F_READY = dict(hands=((2.6, -10.4), (-2.4, -9.8)), feet=((3.2, 0), (-3.2, 0)))
def f_steps(arms):
    out = []
    for i in range(4):
        a, c = ((0, -2.6), (-1, -1), (-2.6, 0), (-1, -1))[i]                            # how high each foot is
        y = (.6, -.4, .6, -.4)[i]
        hands = ((6.4, -8.6 - (2.4, 1, 0, 1)[i]), (-6.4, -8.6 - (0, 1, 2.4, 1)[i])) if arms == 'swing' else ((2.6, -10.4 - y), (-2.4, -9.8 - y))
        out.append(dict(feet=((2.6, a), (-2.6, c)), hip=((.4, 0, -.4, 0)[i], y), hands=hands))
    return out
FRONT = {
    'stand': [F_STAND, merge(F_STAND, head=(0, 1), hands=((6.6, -8), (-6.6, -8)))],
    'walk': f_steps('swing'),
    'ready': [F_READY, merge(F_READY, head=(0, 1), hands=((2.6, -9.8), (-2.4, -9.2)))],
    'run': f_steps('hold'),
    'dash': [dict(hip=(0, 3), head=(0, 3), feet=((4, 1), (-3.4, -4.6)), hands=((9, -14), (-9, -13))), dict(hip=(0, 3.4), head=(0, 2), feet=((5, .6), (-5, -1))  , hands=((9, -12), (-9, -12)))],
    'kick': [dict(hip=(-.6, 0), head=(-.4, 0), feet=((3, -6), (-2.4, 0)), hands=((8, -14), (-7.6, -14))),
             dict(hip=(-1.6, 0), head=(-1, -1), feet=((3.4, 3), (-2.6, -1)), hands=((9.6, -14.6), (-9.6, -14)), sole=0),
             dict(hip=(-.6, .6), feet=((3.4, -2.6), (-2.6, 0)), hands=((7.6, -12), (-7.6, -12)))],
    'raise': [dict(hip=(0, 1), feet=((3.8, 0), (-3.8, 0)), hands=((3, -22), (-1, -22)), weapon=-70),
              dict(hip=(0, 2), head=(0, .6), feet=((4.6, 0), (-4.6, 0)), hands=((3.6, -27), (.4, -27)), weapon=-80),
              dict(hip=(0, 3), head=(0, 1), feet=((5.4, 0), (-5.4, 0)), hands=((3, -28), (-.6, -28)), weapon=-95)],
    'swing': [dict(hip=(0, 2.4), head=(0, 1.4), feet=((5, 1), (-5, -1)), hands=((2, -9), (-2, -9))), dict(hip=(0, 3.4), head=(0, 3), feet=((5.4, 1), (-5.4, -1)), hands=((2, -5), (-2, -5)))],
    'pull': [dict(hip=(0, 1), feet=((4, -1), (-4, .6)), hands=((6.4, -13), (-2, -10)), weapon='aim'),
             dict(hip=(.6, 2.4), head=(0, .6), feet=((5, -1.6), (-5, 1)), hands=((8.4, -14.6), (-1.6, -9)), weapon='aim'),
             dict(hip=(1, 4), head=(0, 1), feet=((6.4, -2), (-6, 1)), hands=((9.6, -16), (-1.4, -8)), weapon='aim')],
    'lunge': [dict(hip=(0, 5), head=(0, 3.4), feet=((3, 4), (-6, -5)), hands=((2, -2), (-9, -15)), weapon='aim')],
    'cast': [dict(hip=(0, 1.6), head=(0, .8), feet=((4, 0), (-4, 0)), hands=((3.6, -11), (-3.6, -8.6)), weapon=None), dict(hip=(0, 2.2), head=(0, 1), feet=((4, 0), (-4, 0)), hands=((3.6, -8.6), (-3.6, -11)), weapon=None)],
    'throw': [dict(hip=(0, 1), feet=((4, -1), (-4, .6)), hands=((9, -20), (-3, -11)), weapon=None), dict(hip=(0, 2.4), head=(0, 1.6), feet=((4.4, 1), (-4.4, -1)), hands=((2.4, -5), (-7.6, -11)), weapon=None)],
    'hurt': [dict(hip=(0, .6), head=(0, -1.4), feet=((3.6, 1), (-3.6, -1)), hands=((8.6, -17), (-8.6, -17)), weapon=None, shut=1)],
    'stun': [dict(hip=(0, 2), head=(1, 2.6), feet=((3.2, 0), (-3.2, 0)), hands=((5.4, -6.6), (-5.4, -6.6)), weapon=None, shut=1), dict(hip=(0, 2), head=(-1, 2.6), feet=((3.2, 0), (-3.2, 0)), hands=((5.4, -6.6), (-5.4, -6.6)), weapon=None, shut=1)],
    'tuck': [dict(hip=(0, 4), head=(0, 6), feet=((2.6, -4), (-2.6, -4)), hands=((3, -8), (-3, -8)), weapon=None)],
    'ride': [dict(hip=(0, 1), feet=((5.4, -2), (-5.4, -2)), hands=((2.6, -10), (-2.4, -9.6)))],
    'down': [dict(feet=((2.8, 0), (-3, 0)), hands=((9, -14), (-9, -13)), weapon=None, shut=1)],
    'cheer': [dict(hip=(0, 1), feet=((3, 0), (-3, 0)), hands=((7, -16), (-7, -16)), weapon=None), dict(hip=(0, -2), feet=((3, -2.6), (-3, -2.6)), hands=((7.4, -26), (-7.4, -26)), weapon=None)],
    'spread': [dict(hip=(0, .6), feet=((3.6, 0), (-3.6, 0)), hands=((11, -15), (-11, -15)), weapon=None), dict(hip=(0, 1.2), feet=((4.4, 0), (-4.4, 0)), hands=((12.4, -19), (-12.4, -19)), weapon=None),
               dict(hip=(0, 1.6), feet=((5, 0), (-5, 0)), hands=((12, -23), (-12, -23)), weapon=None)],
    'clap': [dict(hip=(0, 2), head=(0, 1), feet=((4.6, 0), (-4.6, 0)), hands=((1.4, -11), (-1.4, -11)), weapon=None)],
}
# ---- back view: aiming up, away from us. What the front view does towards us happens behind the body here ------------------------
B_READY = dict(gun=1, hands=((8.8, -18), (4, -17)), feet=((3.2, 0), (-3.2, 0)))
BACK = {**FRONT,
    'ready': [B_READY, merge(B_READY, head=(0, 1), hands=((8.8, -17.4), (4, -16.4)))],
    'run': [merge(p, gun=1, hands=((8.8, -18 - p['hip'][1]), (4, -17 - p['hip'][1]))) for p in f_steps('hold')],
    'kick': [dict(hip=(-.6, 0), feet=((4.4, -5), (-2.4, 0)), hands=((8, -14), (-7.6, -14))),
             dict(hip=(-1.6, .6), head=(-1, 1), feet=((8.6, -14), (-2.6, 0)), hands=((9, -10), (-9.6, -12)), toes=(-60, 0)),
             dict(hip=(-.6, .6), feet=((4.6, -5), (-2.6, 0)), hands=((7.6, -12), (-7.6, -12)))],
    'dash': [dict(hip=(0, 2), head=(0, -1), feet=((3.6, 0), (-3.6, -4)), hands=((8.6, -7), (-8.6, -8))), dict(hip=(0, 3), feet=((5, 0), (-5, -1)), hands=((8.6, -7), (-8.6, -8)))],
    'swing': [dict(hip=(0, 1), head=(0, -1), feet=((4.4, -1), (-4.4, .6)), hands=((3, -19), (-3, -19))), dict(hip=(0, 2), head=(0, 0), feet=((5, -1.4), (-5, 1)), hands=((3, -15), (-3, -15)))],
    'lunge': [dict(hip=(0, 3), head=(0, -2), feet=((3, -5), (-6, 1.6)), hands=((3, -25), (-9, -10)), weapon='aim')],
    'pull': [dict(hip=(0, 1), feet=((4, .6), (-4, -1)), hands=((6.4, -9), (-3, -16)), weapon='aim'),
             dict(hip=(.6, 2.4), head=(0, .6), feet=((5, 1), (-5, -1.6)), hands=((8.4, -7.6), (-3, -17)), weapon='aim'),
             dict(hip=(1, 4), head=(0, 1), feet=((6, 1), (-6.4, -2)), hands=((9.6, -5.6), (-3, -16)), weapon='aim')],
    'throw': [dict(hip=(0, 1), feet=((4, .6), (-4, -1)), hands=((8.4, -8), (-4, -17)), weapon=None), dict(hip=(0, 1), head=(0, -1), feet=((4.4, -1), (-4.4, 1)), hands=((4, -24), (-7.6, -11)), weapon=None)],
}
NAMES = list(SIDE)
VIEWS = (FRONT, SIDE, BACK)
FRAMES = [(n, i) for n in NAMES for i in range(len(SIDE[n]))]

# ---- the puppet ------------------------------------------------------------------------------------------------------------
def bend(a, b, l1, l2, side):
    """The elbow or knee between a and b. side: which way it sticks out."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = max(.01, math.hypot(dx, dy)); reach = min(d, l1 + l2 - .01)
    k = max(-1, min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)))
    t = math.atan2(dy, dx) + side * math.acos(k); s = l1 * max(1, d / (l1 + l2))
    return a[0] + math.cos(t) * s, a[1] + math.sin(t) * s

class Layer:
    """Fat lines and ovals on a frame, one colour at a time."""
    def __init__(s, w=FW, h=FH): s.im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); s.w, s.h = w, h
    def _fill(s, draw, c, need=.5):
        big = Image.new('L', (s.w * K, s.h * K), 0); draw(ImageDraw.Draw(big))
        mask = big.resize((s.w, s.h), Image.BOX).point(lambda v: 255 if v >= need * 255 else 0)
        s.im.paste(Image.new('RGBA', (s.w, s.h), c), (0, 0), mask); return s
    def line(s, pts, t, c, need=.5):
        def go(d):
            q = [(x * K, y * K) for x, y in pts]; r = t * K / 2
            for a, b in zip(q, q[1:]): d.line([a, b], fill=255, width=round(t * K))
            for x, y in q: d.ellipse([x - r, y - r, x + r, y + r], fill=255)
        return s._fill(go, c, need)
    def oval(s, x, y, rx, ry, c): return s._fill(lambda d: d.ellipse([(x - rx) * K, (y - ry) * K, (x + rx) * K, (y + ry) * K], fill=255), c)
    def poly(s, pts, c): return s._fill(lambda d: d.polygon([(x * K, y * K) for x, y in pts], fill=255), c)

def limb(s, pts, t, dark, mid, light):
    """Rounded, lit from the right."""
    s.line(pts, t, dark).line([(x + .35, y - .15) for x, y in pts], t - 1.1, mid)
    s.line([(x + t * .3, y - .2) for x, y in pts], 1, light, .55)

def human(Px, rgb, art, view, p):
    """One frame. art: see characters.py. Returns the picture and where the weapon hand is."""
    pal, side = art['pal'], view == 1
    c = lambda k: rgb(pal[k]) if isinstance(pal[k], str) else pal[k]
    arm = {**pal, **art.get('bare', {})}; ac = lambda k: rgb(arm[k])
    hx, hy = p.get('hip', (0, 0)); lean = p.get('lean', 0) if side else 0
    at = lambda q: (CX + q[0], FLOOR + q[1])
    hip = at((hx, hy - 9)); top = at((hx + lean, hy - 18)); out = Px(FW, FH)
    put = lambda layer: out.im.alpha_composite(layer.im)

    def leg(i):
        near = i == 0
        foot = at(p['feet'][i]); toe = p.get('toes', (0, 0))[i]
        h = (hip[0] + ((.8 if near else -.9) if side else (2.3 if near else -2.3)), hip[1] + .4)
        if side: a = math.radians(toe); ankle = (foot[0] - math.sin(-a) * -1.4 - .4, foot[1] - math.cos(a) * 1.6)
        else: ankle = (foot[0], foot[1] - 1.6)
        knee = bend(h, ankle, 4.6, 4.6, -1 if side else (-.35 if near else .35)); s = Layer()
        tones = ('1', '2', '3') if near or not side else ('1', '1', '2')
        if p.get('sole') == i and view == 0:                                                  # straight at us: hardly any leg, and a big sole
            limb(s, [h, (ankle[0], ankle[1] - 3)], 4, *map(c, tones))
            s.oval(foot[0], foot[1] - 1.4, 3.7, 3.7, c('4')).oval(foot[0] + .3, foot[1] - 1.7, 2.6, 2.6, c('5')).line([(foot[0] - 1.6, foot[1] - 1.4), (foot[0] + 2, foot[1] - 1.4)], 1, c('4'))
            return put(s)
        limb(s, [h, knee, ankle], 3.7 if side else 3.9, *map(c, tones))
        if art.get('shin'): lo = [(knee[0] * .35 + ankle[0] * .65, knee[1] * .35 + ankle[1] * .65), ankle]; limb(s, lo, 3.7, *map(c, art['shin']))
        if side:
            a = math.radians(toe); ux, uy = math.cos(a), math.sin(a)
            heel = (ankle[0] - ux * .4, ankle[1] - uy * .4 + .5); tip = (ankle[0] + ux * 2.7, ankle[1] + uy * 2.7 + .5)
            s.line([heel, tip], 2.7, c('4')).line([(heel[0] + uy * .5, heel[1] - ux * .5), (tip[0] + uy * .5, tip[1] - ux * .5)], 1.6, c('5' if near else '4'))
        else:
            put(s); x, y = math.floor(ankle[0] + (.5 if near else -.5)), round(foot[1]) - 3
            return out.art(x - 2, y, ['.455.', '44555', '44444'], pal)
        put(s)

    def hand(i):
        near = i == 0
        sh = (top[0] + ((-.3 if near else .5) if side else (5.6 if near else -5.6)), top[1] + 2)
        h = at(p['hands'][i]); el = bend(sh, h, 4.3, 4.3, 1 if side else (1 if near else -1) * (1 if h[1] > sh[1] else -1)); s = Layer()
        tones = ('a', 'c', 'd') if near else ('a', 'b', 'c')
        if side and near: s.line([sh, el, h], 4.4, ac('a'))
        limb(s, [sh, el, h], 3.3, ac('a') if side else ac('b'), ac(tones[1]), ac(tones[2]))
        s.oval(h[0], h[1], 1.75, 1.75, ac('H') if 'H' in arm and 'h' not in art.get('bare', {}) else ac('h')).oval(h[0] + .3, h[1] - .3, 1.3, 1.3, ac('h'))
        put(s)

    def torso():
        rows = art['torsos'][view]
        if not side: rows = ['.' + r[2:11] + '.' for r in rows]
        n = len(rows); w = len(rows[0])
        for j, r in enumerate(rows):                                                          # leaning: every row a little further than the one below
            out.art(round(hip[0] + lean * (1 - j / (n - 1)) - w / 2), round(hip[1]) - 9 + j, [r], pal)

    def head():
        q = {**pal, **({'q': pal['o']} if p.get('shut') else {})}
        dx, dy = p.get('head', (0, 0))
        out.art(round(top[0] + dx - 10.5), round(top[1] + (dy if side else max(0, dy))) - 11, art['heads'][view], q)

    def tails():
        if art.get('tails'):
            rows = art['tails'][1 if side else 0]; out.art(round(hip[0] - len(rows[0]) / 2), round(hip[1]), rows, pal)

    held = lambda i: abs(p['hands'][i][0]) < 7 and p['hands'][i][1] > -20 or p.get('gun')                       # back view: in front of him, so behind him for us
    if side: leg(1); hand(1); leg(0); tails(); torso(); head(); hand(0)
    elif view == 0:
        first = p.get('sole', 9)
        for i in (1, 0):
            if i != first: leg(i)
        tails(); torso()
        head()
        for i in (1, 0): hand(i)
        if first < 9: leg(first)
    else:
        for i in (1, 0):
            if held(i): hand(i)                               # held in front of him: we only see the elbows
        if p['feet'][0][1] < -9: leg(0); leg(1)
        else: leg(1); leg(0)
        tails(); torso()
        for i in (1, 0):
            if not held(i): hand(i)
        head()
    if art.get('over'): art['over'](out, view, round(hip[0] - 10.5), round(hip[1]) - 20, pal)
    return out, p['hands'][0]

def export(path):
    """The names of the frames, and where the weapon hand is in each of them, for the game."""
    first, rows = 0, []
    for n in NAMES: rows.append(f'  {n}: [{first}, {len(SIDE[n])}],'); first += len(SIDE[n])
    def hand(p):
        x, y = p['hands'][0]; w = p.get('weapon', 'aim')
        return f"[{x:g}, {y:g}, {'NaN' if w == 'aim' else 'null' if w is None else format(w, 'g')}]"
    hands = '\n'.join('  [' + ', '.join(hand(view[n][i]) for n, i in FRAMES) + '],' for view in VIEWS)
    open(path, 'w', encoding='utf8').write(f"""/** Made by tools/art/rig.py: don't change it here. What is where on a character sheet: one row for each view, one column for each frame. */
export const FRAME_W = {FW};
export const FRAME_H = {FH};
export const FLOOR = {FLOOR}; // where the soles are, in pixels from the top of a frame

/** Each pose: its first column, and how many frames it has. */
export const POSES = {{
{chr(10).join(rows)}
}} as const satisfies Record<string, readonly [number, number]>;
export type PoseName = keyof typeof POSES;

/**
 * The hand that holds the weapon, for each view (front, side, back) and frame: x and y in pixels from the spot between the feet,
 * and which way the weapon points in degrees (NaN = where you aim, null = that hand is busy: no weapon).
 */
export const HANDS: readonly (readonly (readonly [number, number, number | null])[])[] = [
{hands}
];
""")

def sheet(Px, rgb, name, frame):
    """Save <name>_sheet.png. frame(view, name of the pose, number, pose) draws one."""
    out = Px(FW * len(FRAMES), FH * 3)
    for view in range(3):
        for x, (n, i) in enumerate(FRAMES): out.im.alpha_composite(frame(view, n, i, VIEWS[view][n][i]).im, (x * FW, view * FH))
    out.save(name + '_sheet'); return out
