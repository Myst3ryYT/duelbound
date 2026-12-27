"""
The Shifter's three animals (21 x 27 a frame, the same nine frames as everyone in characters.py) and their bits
and pieces: the Panda rolled up, the Gorilla's fist, the Cobra's bite, bamboo, darts and a shed skin.
Drawn with shapes instead of letters (Big in make_art.py). All three wear the same coral scarf: it's the same person.
"""
import math

W, H = 21, 27
S1, S2, S3 = '#b03a34', '#ff7a5a', '#ffc0a0'            # the scarf

def scarf(b, x, y, w):
    b.path([(x - w, y), (x, y + .9), (x + w, y)], 2.3, S2).path([(x - w, y + .9), (x - w * .3, y + 1.7)], .9, S1).path([(x + w * .3, y), (x + w, y - .6)], .8, S3)

def gorilla(b, face, step):
    D, M, L, X = '#17171f', '#2b2b38', '#454557', '#6b6b80'
    skin, dark, lite = '#7d7384', '#544c5e', '#a299a8'
    a, c = (0, 0) if step == 0 else ((2, -.6) if step == 1 else (-.6, 2))      # which arm / leg is up
    if face == 1:
        sw = (0, 2.6, -2.6)[step]
        b.path([(6 - sw, 19), (5.4 - sw, 24.4)], 4.4, D).oval(6.4 - sw, 25.4, 2.8, 1.5, dark)                           # far leg
        b.path([(12 - sw * .7, 13), (13 - sw, 22)], 4, D).oval(13.4 - sw, 23.6, 2.2, 2, dark)                           # far arm
        b.oval(8, 14.6, 6.6, 6.6, D).oval(8.4, 14, 6.2, 5.8, M).oval(7, 11, 4, 2.2, L)
        b.path([(7 + sw * .8, 20), (7 + sw, 24.2)], 4.8, M).oval(8 + sw, 25.4, 3, 1.6, skin)
        b.oval(13.4, 7, 4.6, 5, D).oval(13.6, 6.6, 4.2, 4.4, M).oval(12.4, 3.6, 2.4, 1.6, L)
        b.oval(16, 7.8, 2.6, 2.8, skin).oval(17.2, 10, 2.8, 2, lite).rect(14.6, 5.2, 4.2, 1.2, D).rect(16, 6.4, 1.2, 1.4, '#ffffff').rect(18.6, 8.8, .9, .9, D).rect(16, 10.8, 3.4, .7, dark)
        scarf(b, 13.6, 12.4, 1.8)
        b.path([(10.4, 13.6), (11.8 + sw * .6, 18), (12.4 + sw, 22)], 4.8, M).path([(11.4, 13.4), (12.8 + sw * .6, 18)], 1.6, L).oval(12.8 + sw, 23.4, 2.6, 2.4, skin)
        return
    b.path([(7.6, 20), (6.8, 24.6 - a)], 4.4, D).path([(13.4, 20), (14.2, 24.6 - c)], 4.4, M).oval(6.6, 25.5 - a, 2.6, 1.5, dark).oval(14.4, 25.5 - c, 2.6, 1.5, skin)
    b.oval(10.5, 15, 8, 6.6, D).oval(11, 14.6, 7.4, 6, M)
    if face == 0:
        b.oval(8.2, 15.4, 2.9, 2.5, dark).oval(12.8, 15.4, 2.9, 2.5, skin).oval(10.6, 19, 3, 1.8, dark)
    else: b.oval(10.8, 15.6, 5, 4.6, X).oval(10, 15.8, 4, 3.8, L).rect(10.2, 12, .9, 8, M)                              # silverback
    for x, up, m, l, f in ((2.8, c, D, M, dark), (18.2, a, M, L, skin)):
        s = 1 if x > 10 else -1
        b.path([(x - s * 1.4, 12.6), (x, 17 - up * .5), (x - s * .2, 21.4 - up)], 4.8, m).path([(x - s * .8 + .7, 12.4), (x + .8, 16.6 - up * .5)], 1.5, l).oval(x - s * .2, 23 - up, 2.5, 2.2, f)
    b.oval(10.5, 6, 5, 5.6, D).oval(10.9, 5.6, 4.6, 5, M).oval(11.4, 2.6, 2.4, 1.5, L)
    if face == 0:
        b.oval(5.4, 7, 1.3, 1.6, dark).oval(15.6, 7, 1.3, 1.6, skin)
        b.oval(10.5, 7.2, 3.8, 2.6, skin).oval(10.5, 9.6, 3.4, 2.3, lite)
    scarf(b, 10.5, 12, 4.4)

def panda(b, face, step):
    K, k, g = '#1a1a24', '#34344a', '#4c4c66'
    w, s, d = '#ffffff', '#d8dae6', '#a9adc4'
    a, c = (0, 0) if step == 0 else ((1.8, -.4) if step == 1 else (-.4, 1.8))
    if face == 1:
        sw = (0, 2.2, -2.2)[step]
        b.path([(8 - sw, 20), (7.6 - sw, 24.6)], 4.4, K)
        b.oval(9.6, 17, 6.4, 6.4, d).oval(10, 16.6, 6, 6, s).oval(11, 17.6, 4.6, 4.6, w).oval(3.6, 18.8, 1.5, 1.5, s)
        b.path([(9.6 + sw * .8, 21), (10 + sw, 24.4)], 4.8, k).oval(11 + sw, 25.4, 2.8, 1.5, K)
        b.oval(7, 2.8, 2.2, 2.2, K).oval(6.8, 2.6, 1.2, 1.2, g)
        b.oval(11, 7.4, 6, 5.8, d).oval(11.4, 7, 5.7, 5.4, s).oval(12.4, 6.4, 4.6, 4.2, w).oval(16.6, 9.4, 2.4, 1.9, w).rect(17.6, 7.8, 1.8, 1.3, K).rect(15.6, 10.4, 2.6, .8, d)
        b.oval(13.8, 7, 1.8, 2.1, K).rect(13.8, 6.2, 1.2, 1.2, w)
        scarf(b, 11, 12.8, 4)
        b.path([(9.4, 14.6), (10.8 + sw * .6, 18.4), (12 + sw, 20.6)], 4, K).path([(10, 14.4), (11.2 + sw * .6, 17.6)], 1.3, g)
        return
    b.path([(7.2, 21), (6.6, 24.6 - a)], 4.8, K).path([(13.8, 21), (14.4, 24.6 - c)], 4.8, k).oval(6.4, 25.5 - a, 2.7, 1.5, K).oval(14.6, 25.5 - c, 2.7, 1.5, g)
    b.oval(10.5, 17, 6.8, 6.2, d).oval(10.9, 16.8, 6.2, 5.7, s).oval(11.4, 17.6, 4.8, 4.4, w)
    b.path([(5, 14), (10.5, 13.4), (16, 14)], 2.6, K)
    for x, up, m in ((3.8, c, K), (17.2, a, k)): b.path([(x + (1 if x < 10 else -1), 14.2), (x, 17.6 - up * .5), (x + (.8 if x < 10 else -.8), 20.4 - up)], 4, m)
    b.path([(16.8, 14.2), (18, 17 - a * .5)], 1.2, g)
    b.oval(4.8, 2.8, 2.4, 2.4, K).oval(16.2, 2.8, 2.4, 2.4, k).oval(16.4, 2.8, 1.2, 1.2, g)
    b.oval(10.5, 7.2, 7.2, 5.8, d).oval(10.9, 6.9, 6.7, 5.4, s).oval(11.4, 6.6, 5.8, 4.6, w)
    if face == 0:
        pass
    else: b.oval(10.5, 22, 1.8, 1.4, s)
    scarf(b, 10.5, 12.6, 4.8)

def cobra(b, face, step):
    D, M, L, X = '#1c5a34', '#2f9a4c', '#6fd05a', '#b8f078'
    B, b2, K = '#f4e2a0', '#c8a860', '#12281c'
    sway = (0, 1, -1)[step]
    # the coil on the floor, and the tail
    b.path([(16 + sway, 25), (19 - sway * .5, 23.6), (19.6, 21.4)], 1.7, M)
    b.oval(10.5, 23.8, 7.6, 3, D).oval(10.9, 23.3, 7, 2.5, M).oval(11.4, 22.6, 5.4, 1.4, L)
    b.oval(10.5 + sway * .3, 21, 5.4, 2.5, D).oval(10.9 + sway * .3, 20.6, 4.9, 2.1, M).oval(11.4 + sway * .3, 20, 3.4, 1.1, L)
    x = 10.5 + sway
    if face == 1:
        b.path([(9.6, 20), (8 + sway * .4, 15), (9.6 + sway * .5, 9), (12 + sway * .5, 6)], 4.8, D).path([(10.2, 20), (8.8 + sway * .4, 15), (10.4 + sway * .5, 9.4), (12.6 + sway * .5, 6)], 3.8, M).path([(11.8, 19.6), (10.6 + sway * .4, 15), (12 + sway * .5, 10.4)], 1.7, B)
        b.oval(8 + sway * .5, 9.4, 2.6, 5, D).oval(8.4 + sway * .5, 9, 2.2, 4.4, M).oval(7.8 + sway * .5, 7.6, 1, 2, L)
        x = 13 + sway * .5
        b.oval(x, 4.8, 4.2, 2.9, D).oval(x + .3, 4.5, 3.9, 2.5, M).oval(x + 3, 5.2, 3, 1.9, M).oval(x, 3, 2.6, 1, L).rect(x + 1.4, 3.8, 1.6, 1.5, '#ffe14a').rect(x + 2.2, 3.8, .8, 1.5, K).rect(x + 1.4, 6.2, 4.4, .8, B)
        if step != 1: b.path([(x + 5.6, 6.8), (x + 7, 7.4)], .8, '#ff2a4a')
        scarf(b, 10.4 + sway * .4, 13.6, 2.6)
        return
    b.path([(10.5, 20.6), (x, 13)], 5.6, D).path([(10.9, 20.6), (x + .4, 13)], 4.6, M)
    b.poly([(x - 3, 3.6), (x + 3, 3.6), (x + 7.4, 7), (x + 7, 11), (x + 3, 15), (x - 3, 15), (x - 7, 11), (x - 7.4, 7)], D)
    b.poly([(x - 2.4, 3.8), (x + 3, 3.8), (x + 6.8, 7.2), (x + 6.4, 10.8), (x + 2.8, 14.4), (x - 2, 14.4), (x - 5.8, 10.6), (x - 6.2, 7.2)], M).path([(x + 4.8, 6.4), (x + 5.6, 9.4), (x + 3.6, 12.6)], 1.2, L)
    if face == 0:
        for i, y in enumerate((9.6, 11.2, 12.8, 14.4, 16, 17.6)): b.rect(x - 2.2 + (.4 if i > 2 else 0) - (x - 10.5) * i * .15, y, 4.4 - (.8 if i > 2 else 0), 1.6, B if i % 2 else b2)
        b.oval(x, 5, 3.9, 3.7, D).oval(x + .3, 4.7, 3.5, 3.3, M).oval(x + .6, 2.8, 2, 1.1, L).oval(x, 7, 2.6, 1.5, B)
        if step != 2: b.path([(x, 8.2), (x, 9.8)], .9, '#ff2a4a')
    else:
        b.oval(x, 4.6, 3.9, 3.6, D).oval(x + .3, 4.3, 3.5, 3.2, M).oval(x + .8, 3, 2, 1.4, L)
    scarf(b, x, 15.6, 2.7)

def faces(px, name, face, step):
    """The eyes, pixel by pixel: shapes are too blunt for those."""
    dots = lambda c, *at: [px.p(x, y, c) for x, y in at]
    if name == 'shifter' and face == 0:
        dots('#17171f', *[(x, 5) for x in range(7, 14)], (9, 9), (11, 9)); dots('#7d7384', *[(x, y) for x in range(7, 14) for y in (6, 7)])
        dots('#ffffff', (8, 6), (12, 6), (8, 7), (12, 7)); dots('#17171f', (9, 6), (11, 6), (9, 7), (11, 7)); dots('#544c5e', *[(x, 11) for x in range(8, 13)])
    if name == 'shifter' and face == 1: dots('#17171f', (16, 6), (16, 7)); dots('#ffffff', (15, 6), (15, 7))
    if name == 'panda' and face == 0:
        dots('#1a1a24', *[(x, y) for x in (6, 7, 8, 12, 13, 14) for y in (6, 7, 8)], (5, 8), (15, 8), (6, 9), (14, 9), (9, 9), (10, 9), (11, 9), (10, 10)); dots('#ffffff', (7, 7), (13, 7), (9, 8), (11, 8))
    if name == 'cobra' and face != 1:
        x = 10 + (0, 1, -1)[step]
        if face == 0: dots('#ffe14a', (x - 2, 4), (x - 2, 5), (x + 2, 4), (x + 2, 5)); dots('#12281c', (x - 1, 4), (x - 1, 5), (x + 1, 4), (x + 1, 5)); dots('#2f9a4c', (x, 4), (x, 5), (x - 3, 4), (x + 3, 4), (x - 3, 5), (x + 3, 5))
        else: dots('#b8f078', *[(x + s, y) for s in (-4, -3, -2, 2, 3, 4) for y in (8, 9, 10)]); dots('#12281c', (x - 3, 8), (x - 3, 9), (x + 3, 8), (x + 3, 9))

def draw_all(Px, Big, drawn):
    for name, animal in (('shifter', gorilla), ('panda', panda), ('cobra', cobra)):
        out = Px(W * 9, H)
        for f in range(9):
            b = Big(W, H); animal(b, f // 3, f % 3); p = b.px(); faces(p, name, f // 3, f % 3)
            out.im.alpha_composite(p.im, (f * W, 0))
        out.save(name + '_sheet')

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
    b = Big(W, H); cobra(b, 0, 0); p = b.px()
    for y in range(H):
        for x in range(W):
            r, g, bl, a = p.get(x, y)
            if a: v = (r * 2 + g * 3 + bl) / 6; p.p(x, y, '#fff6dc' if v > 150 else '#d8ccac' if v > 95 else '#a89c80')
    p.save('shifter_skin')
