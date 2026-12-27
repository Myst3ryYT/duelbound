"""
The fighters, 21 x 27 pixels a frame. Used by make_art.py; writes public/art/<name>_sheet.png (9 frames:
front idle, walk, walk / side idle, walk, walk / back idle, walk, walk).

Everyone is put together from a head, a torso, arms and legs, written out as letters (one letter = one
pixel, the palettes say which colour). The Sheriff follows the hand-drawn one: bent hat, folded bandana,
open coat, blue jeans. Light comes from the right.  (His first, 16 x 20 sheet: sheriff_original_16x20.png)
"""
W, H = 21, 27
SKIN = {'A': '#d9a066', 'o': '#b9743f', 'q': '#2a1620', 'z': '#8f4a30', 'h': '#d9a066', 'H': '#b9743f'}

# ---- legs (rows 20-26). 1 2 3 = trousers dark to light, 4 5 = boots ----
LEGS = {
    'front': [
        ['122212233', '122312233', '1223.1233', '1223.1233', '1223.1233', '4555.4555', '4455.4455'],
        ['122212233', '122312233', '1223.1233', '1223.1223', '1223.4555', '4555.4455', '4455.....'],
        ['122212233', '122312233', '1223.1233', '1223.1233', '4555.1233', '4455.4555', '.....4455']],
    'side': [
        ['..122233..', '..122233..', '...1223...', '...1223...', '...1223...', '...4555...', '...44555..'],
        ['..122233..', '..122233..', '.1221223..', '.122.1223.', '112...223.', '455...4555', '.44...4455'],
        ['..122233..', '..122233..', '..11223...', '..11.223..', '.44..223..', '.44..4555.', '.....44555']],
}
LEGS['back'] = LEGS['front']

# ---- arms from the side (drawn over the torso; column 8, row 12 is the shoulder) ----
SIDE_ARMS = [
    (8, 12, ['.cd.', 'acda', 'acda', 'acda', 'acda', 'abca', '.hh.']),
    (8, 12, ['.cd..', 'acda.', 'acdda', '.accda', '..acch', '....hh']),
    (6, 12, ['...cd', '..acda', '.accda', 'accda', 'hcca', 'hh..'])]

def build(Px, name, pal, heads, torsos, legs=None, over=None, arms=SIDE_ARMS, bare=None):
    """heads / torsos: rows for front, side, back. over(px, x0, frame, facing): last touches."""
    pal = {**SKIN, **pal}
    out = Px(W * 9, H)
    for f in range(9):
        facing, step = f // 3, f % 3
        view = ('front', 'side', 'back')[facing]
        px = Px(W, H)
        set_ = (legs or LEGS)[view][step]
        px.art((W - len(set_[0])) // 2, H - len(set_), set_, pal)
        t = torsos[facing]
        width = len(t[0])
        body = [list(r) for r in t]
        if facing != 1 and step:                                     # one hand comes up as the other leg goes forward
            cols = (0, 1) if step == 1 else (width - 2, width - 1)
            for c in cols:
                for r in range(4, len(body) - 1): body[r][c] = body[r + 1][c]
                body[-1][c] = '.'
        px.art((W - width) // 2, 11, [''.join(r) for r in body], pal)
        if facing == 1:
            x, y, rows = arms[step]
            px.art(x, y, rows, {**pal, **(bare or {})})
        px.art(0, 0, heads[facing], pal)
        if over: over(px, step, facing, pal)
        out.im.alpha_composite(px.im, (f * W, 0))
    out.save(name + '_sheet')
    return out

def check(name, heads, torsos):
    for h in heads:
        for i, r in enumerate(h): assert len(r) == W, (name, 'head', i, len(r), r)
    for t in torsos:
        for i, r in enumerate(t): assert len(r) == len(t[0]), (name, 'torso', i, len(r), r)

def coat_tails(px, facing, pal, front, side):
    """The lower part of a long coat, over the legs."""
    px.art(6, 20, side if facing == 1 else front, pal)

def draw_all(Px):
    def make(name, pal, heads, torsos, **k):
        check(name, heads, torsos); return build(Px, name, pal, heads, torsos, **k)

    # Sheriff: bent hat with a star, folded red bandana, open coat with brass buttons, jeans.
    make('sheriff', {
        'k': '#2e1a20', 'e': '#3f2328', 'f': '#5a3028', 'g': '#744534', 'n': '#96603e', 'i': '#e0ab72', 'Y': '#ffe14a', 'W': '#ffffff', 'O': '#fba050', 'r': '#33201c', 'm': '#6b3a26',
        'a': '#381c22', 'b': '#56302a', 'c': '#6d4334', 'd': '#8f5a40', 's': '#245a1e', 'S': '#4b8030', 't': '#7a1a2a', 'T': '#a82834', 'R': '#d84848', 'B': '#2e1a20', 'G': '#fba050', 'P': '#fba050',
        '1': '#1c2650', '2': '#2a3a74', '3': '#3c5498', '4': '#2e1a14', '5': '#5a3420'}, [
        ['.......ff..gni.......', '.......ffggnni.......', '...e...ffggnnii...i..', '..ef...efggnnin..ni..', '..eeffffgYWgnnnnini..', '...eeeffefOOgfggnn...', '....kkeeeeeeeefffk...',
         '.....rroooooAorr.....', '.....rAAqAAAqAAr.....', '.....oAAAAoAAAAo.....', '......ooAmmmAoo......'],
        ['........ff.gni.......', '........ffggnni......', '.......effggnnii.....', '..e....efggnnnin...i.', '..eff..efggYWnnn..ni.', '...eeffeefgOOgnnnni..', '.....kkeeeeeeefffk...',
         '......rroooooAo......', '......rrrAAAAqA......', '......rorAAAAAAA.....', '.......ooAAAmmm......'],
        ['.......fg..nni.......', '.......fggnnni.......', '...e...ffggnnii...i..', '..ef...efggnnin..ni..', '..eeffffggnnnnnnini..', '...eeeffffgggggnnn...', '....kkeeeeeeeefffk...',
         '.....rrrrrrrrrrr.....', '.....rrrrrrrrrrr.....', '.....orrrrrrrrro.....', '......orrrrrrro......']], [
        ['.bbtTRTRTtcd.', 'bbbbtTRTRtccd', 'bcabbtTRtccad', 'bcabbstTsccad', 'bbabPsSSsPcad', 'bbabbsSSsccac', 'abababsSsPcac', 'HhabbsSSsccah', '.H.bBBGBBc.h.'],
        ['..tTRTRt.', '.bbtTRTt.', '.bbbbtTs.', '.bbbbbsS.', '.bbbbPsS.', '.bbbbbsS.', '.bbbbPsS.', '.bbbbbsS.', '.bBBBBBG.'],
        ['.bbtTTRTTtcd.', 'bbbbbtTtccccd', 'bcabbbtccccad', 'bcabbbaccccad', 'bbabbbaccccad', 'bbabbbaccccac', 'abaabbacccaac', 'Hhaabbacccahh', '.H.abbaccc.h.']])

    # Builder: hard hat with a lamp, big ginger beard, hi-vis vest, gloves.
    make('builder', {
        'D': '#a85a12', 'F': '#f0902a', 'Y': '#ffc04d', 'L': '#fff6c8', 'W': '#ffffff', 'K': '#3b3440', 'r': '#6e2a1c', 'R': '#a04a28', 'M': '#c8683c',
        'a': '#7a3216', 'b': '#d8641c', 'c': '#f0902a', 'v': '#fff09a', 'u': '#2a4066', 'U': '#3e5c8c', 'V': '#5a80b4', 'B': '#4a2c12', 'G': '#ffd34d', 'N': '#6a6a78', 'n': '#9a9aa8',
        '1': '#16213c', '2': '#22345a', '3': '#34507e', '4': '#4a2c12', '5': '#8a5a2c'}, [
        ['.......DFFYYFD.......', '......DFFFYYYFD......', '.....DFFFLLLYYFD.....', '.....DFFKLWLKYFD.....', '.....DFFFKKKFYFD.....', '....DDFFFFFFFFYYD....', '...DDDDDDDDDDDFFFD...',
         '.....rooooooooAr.....', '.....rAAqAAAqAAr.....', '.....rRAAAoAAARr.....', '.....rRRRMMMMRRr.....', '......rRRzzzMRr......', '......rRRRMMMRr......', '.......rRRMMRr.......', '........rRRRr........'],
        ['.......DFFYYD........', '......DFFFYYYD.......', '.....DFFFFYYYYKK.....', '.....DFFFFFYYFLLK....', '.....DFFFFFFYYKKK....', '....DDFFFFFFFYYFFD...', '....DDDDDDDDDDDFFFD..',
         '......rroooooAo......', '......rrRAAAAqA......', '......rRRRAAAAAA.....', '......rRRRMMMMMM.....', '......rrRRRMMzzM.....', '.......rRRRMMMMr.....', '........rRRMMMr......', '.........rRRr........'],
        ['.......DFFYYFD.......', '......DFFFYYYFD......', '.....DFFFFFYYYFD.....', '.....DFFFFFFYYFD.....', '.....DFFFFFFFYFD.....', '....DDFFFFFFFFYYD....', '...DDDDDDDDDDDFFFD...',
         '.....rrrrrrrrrrr.....', '.....rRrrRRrrRRr.....', '.....rRRrRRRrRRr.....', '......rRRRRRRRr......']], [
        ['.uubbbbbccUU.', 'uUabvbbbvcaUV', 'uUabvbbbvcaUV', 'uUavvvvvvvaUV', 'HAabvbabvcaAA', 'HAabvbabvcaAA', 'HAavvvvvvvaAA', 'NnabvbabvcanN', '.N.BGBBBGB.n.'],
        ['..bbbbbc.', '.bbvbbcc.', '.bbvbbcc.', '.vvvvvvv.', '.bbvbbcc.', '.bbvbbcc.', '.vvvvvvv.', '.bbvbbcc.', '.BGBBBGB.'],
        ['.uubbbbbccUU.', 'uUabvbbbvcaUV', 'uUabvbbbvcaUV', 'uUavvvvvvvaUV', 'HAabvbbbvcaAA', 'HAabvbbbvcaAA', 'HAavvvvvvvaAA', 'NnabvbbbvcanN', '.N.BBBBBBB.n.']],
        bare={'a': '#1e3050', 'b': '#2a4066', 'c': '#3e5c8c', 'd': '#5a80b4', 'h': '#9a9aa8'})

    # Conductor: peaked cap, brass buttons, big white moustache, long navy coat.
    def tails(px, step, facing, pal):
        coat_tails(px, facing, pal, ['bbba.accc', 'bb.....cc', 'b.......c'], ['.bbbbbcc.', '.bbb..cc.', '.bb......'])
    make('conductor', {
        'O': '#141a38', 'N': '#26346a', 'n': '#3d529c', 'V': '#5a7ad0', 'G': '#d8962c', 'g': '#ffe27a', 'K': '#0d0c18', 'W': '#f4f0e6', 'w': '#b8b0a8',
        'a': '#101630', 'b': '#1d2956', 'c': '#2c3d7c', 'd': '#4059a8', 'P': '#ffd34d', 't': '#8a2430', 'T': '#d0403c', 'B': '#0d0c18',
        '1': '#0f1022', '2': '#191b36', '3': '#2c3162', '4': '#0d0c18', '5': '#332f48'}, [
        ['........NnnnV........', '.....ONNNnnnnVVn.....', '....ONNNNngggnnVn....', '.....ONNNGgGnnnn.....', '.....GGGGGgggggG.....', '....KKKKKKKKKKKKK....', '.....KKKOOOOOKKK.....',
         '.....wooooooooAw.....', '.....wAAqAAAqAAw.....', '.....wAAAAoAAAAw.....', '.....WWWWWWWWWWW.....', '....wWWwWWWWWwWWW....', '.....ww.ozzzo.ww.....'],
        ['.......NnnnnV........', '.....ONNNnnnnVVn.....', '....ONNNNNnnngggn....', '.....ONNNNnnGgGn.....', '.....GGGGGGggggg.....', '.....ONNNNKKKKKKKK...', '......OOOOKKKKKK.....',
         '......wwwooooAo......', '......wwWAAAAqA......', '......wWoAAAAAAA.....', '......wwoAAWWWWW.....', '.......oAAWWWWWWW....', '........oozwwWw......'],
        ['........NnnnV........', '.....ONNNnnnnVVn.....', '....ONNNNnnnnnVVn....', '.....ONNNNnnnnnn.....', '.....GGGGGgggggG.....', '.....ONNNNNNnnnn.....', '.....OOOOOOOOOOO.....',
         '.....wWwWWwWWwWw.....', '.....wWWwWWWwWWw.....', '......wwwwwwwww......', '.......ooooooo.......']], [
        ['.bbbWtTtWccd.', 'bbbbbWTWccccd', 'bcabPbbbPcacd', 'bcabbbabccacd', 'bbabPbabPcacd', 'bbabbbabccacc', 'PPaBBBGBBBaPP', 'Hhabbbabccahh', '.H.bbbabcc.h.'],
        ['..bWtTW..', '.bbbbWTc.', '.bbbbPcP.', '.bbbbccc.', '.bbbbPcP.', '.bbbbccc.', '.BBBBBGB.', '.bbbbccc.', '.bbbbccc.'],
        ['.bbbbbbccccd.', 'bbbbbbbcccccd', 'bcabbbacccacd', 'bcabbbacccacd', 'bbabbbacccacd', 'bbabbbacccacc', 'PPaBBGBGBBaPP', 'Hhabbbacccahh', '.H.bbbaccc.h.']], over=tails)

    # Refractor: hooded glass-smith with a glowing visor and a seam of light down the coat.
    def cloak(px, step, facing, pal):
        coat_tails(px, facing, pal, ['bbba.accc', 'bbb...ccc', 'bbb...ccc', 'bb.....cc'], ['.bbbbbcc.', '.bbbb.cc.', '.bbb..c..', '.bb......'])
    make('refractor', {
        'P': '#2e123e', 'p': '#5a2a72', 'Q': '#8a44a8', 'v': '#c57ae0', 'X': '#3b1c50', 'C': '#5ae0e8', 'I': '#dcfcff', 'E': '#2a7fa0',
        'a': '#26102f', 'b': '#43205a', 'c': '#5f2e78', 'd': '#8244a0', 'B': '#1c0c26', 'N': '#1f1530', 'n': '#4a3068', 'h': '#4a3068',
        '1': '#120c1c', '2': '#1f1530', '3': '#33224c', '4': '#120c1c', '5': '#4a3068'}, [
        ['.........PQv.........', '.......PPpQQvv.......', '......PppQQQQvv......', '.....PppQQQQQQvv.....', '.....PpQXXXXXQQv.....', '....PppXXXXXXXQQv....', '....PpXEEEEEEEXQv....',
         '....PpXICCCCCEXQv....', '....PpXECCCCCCXQv....', '....PppXEEEEEXQQv....', '....PppXoAAAoXpQQ....', '.....PppXoooXpQQ.....', '......PppppppQQ......'],
        ['.......PQvv..........', '......PppQQvv........', '.....PppQQQQQvv......', '.....PppQQQQQQQvv....', '....PpppQQQQXXXXX....', '....PpppQQQXXXXXX....', '....PpppQQXEEEEEE....',
         '....PpppQQXICCCCCE...', '....PpppQQXECCCCCE...', '....PppppQQXEEEEE....', '.....PppppQXoAAAo....', '.....PppppppXooo.....', '......PppppppQ.......'],
        ['.........PQv.........', '.......PPpQQvv.......', '......PppQQQQvv......', '.....PppQQQQQQvv.....', '.....PppQQQQQQvv.....', '....PpppQQQQQQQvv....', '....PpppppQQQQQQv....',
         '....PpppppQQQQQQv....', '....PpppppQQQQQQv....', '....PppppppQQQQQQ....', '....PppppppQQQQQQ....', '.....PpppppQQQQQ.....', '......PpppppQQQ......']], [
        ['.bbbbbCccccd.', 'bbbbbbCcccccd', 'bcabbECEccacd', 'bcabbbCcccacd', 'bbabEbCbEcacd', 'bbabbbCcccacc', 'EEaBBBIBBBaCC', 'NnabbaCaccanN', '.N.bbaCacc.n.'],
        ['..bbbcc..', '.bbbbccC.', '.bbbbccC.', '.bbbbccC.', '.bbbbccC.', '.bbbbccC.', '.BBBBBBI.', '.bbbbccC.', '.bbbbccC.'],
        ['.bbbbbbccccd.', 'bbbbbbbcccccd', 'bcabbbEcccacd', 'bcabbECEccacd', 'bbabbbEcccacd', 'bbabbbacccacc', 'EEaBBBBBBBaCC', 'Nnabbbacccann', '.N.bbbaccc.n.']], over=cloak)

    # Slugger: red cap, white pinstriped jersey over red sleeves, eye black, a bubble of gum.
    def socks(px, step, facing, pal):
        swap = {tuple(bytes.fromhex(pal[a][1:])) + (255,): pal[b] for a, b in (('1', 'D'), ('2', 'M'), ('3', 'g'))}
        for y in range(23, 27):
            for x in range(W):
                c = swap.get(px.get(x, y))
                if c: px.p(x, y, c)
        if facing == 2: px.art(9, 13, ['.M.', 'MM.', '.M.', '.M.', 'MMM'], pal)
    make('slugger', {
        'D': '#8a1024', 'M': '#e0203c', 'g': '#ff5c70', 'W': '#ffffff', 'r': '#4a2418', 'K': '#1a1420', 'u': '#ff7ab0', 'U': '#ffd6e6',
        'a': '#9c98a0', 'b': '#d6d3cc', 'c': '#efede6', 'd': '#ffffff', 'p': '#f4a0aa', 'T': '#c01830', 'B': '#8a1024', 'G': '#ffffff',
        '1': '#a8a49c', '2': '#d6d3cc', '3': '#f4f2ec', '4': '#1a1420', '5': '#443a4c'}, [
        ['.......DMMMggM.......', '......DMMMMgggM......', '.....DMMMWWWMggM.....', '.....DMMMWMMMMgM.....', '.....DMMMWWWMMgM.....', '....DDDDDDDDDDMMM....', '...DDDDDDDDDDDDMMM...',
         '.....rooooooooAr.....', '.....rAAqAAAqAAr.....', '.....oAKKAoAKKAo.....', '......oAAAuuAAo......', '.......ooAuUAo.......'],
        ['.......DMMMgg........', '......DMMMMggg.......', '.....DMMMMMgWWg......', '.....DMMMMMMWWM......', '.....DMMMMMMMMMM.....', '.....DDMMMMMMMMMMMM..', '......DDDDDDDDDDDDD..',
         '......rroooooAo......', '......rrrAAAAqA......', '......roroAAKKAA.....', '.......oAAAAAAuuu....', '........ooAAo.uUu....'],
        ['.......DMMMggM.......', '......DMMMMgggM......', '.....DMMMMMMMggM.....', '.....DMMMMMMMMgM.....', '.....DMMMMMMMMgM.....', '.....DMMrrrrrMMM.....', '.....DDDDDDDDDDD.....',
         '.....rrrrrrrrrrr.....', '.....rrrrrrrrrrr.....', '.....orrrrrrrrro.....', '.......ooooooo.......']], [
        ['.DMcTTTTTcMg.', 'DMapcpcpcpaMg', 'DMapTTTTTpaMg', 'DMapcpcpcpaMg', 'DMapcpcpcpaMg', 'DMapcpcpcpaMg', 'DDapcpcpcpaMM', 'HhaTTTGTTTahh', '.H.bbcaccd.h.'],
        ['..cTTTT..', '.pcpcpcd.', '.pTTTTTd.', '.pcpcpcd.', '.pcpcpcd.', '.pcpcpcd.', '.pcpcpcd.', '.TTTTTGT.', '.bbccccd.'],
        ['.DMccccccdMg.', 'DMapcpcpcpaMg', 'DMapcpcpcpaMg', 'DMapcpcpcpaMg', 'DMapcpcpcpaMg', 'DMapcpcpcpaMg', 'DDapcpcpcpaMM', 'HhaTTTTTTTahh', '.H.bbcaccd.h.']],
        over=socks, bare={'a': '#8a1024', 'b': '#8a1024', 'c': '#e0203c', 'd': '#ff5c70'})

    # Mage: tall bent hat, long pink hair, teal robe down to the floor with a gold belt.
    skirt = ['.bbbccaccddd.', '.bbbccaccddd.', '.bbbccaccddd.', 'bbbbccacccddd', 'bbbbccacccddd']
    side = ['.bbcccdd..', '.bbccccdd.', 'bbbccccdd.', 'bbbcccccdd', 'bbbcccccdd']
    robe = {'front': [skirt + ['vvvvvvvvvCCCC', '..445...455..'], skirt + ['.vvvvvvvvCCCC', '..445........'], skirt + ['vvvvvvvvCCCC.', '........455..']],
            'side': [side + ['vvvvvvCCCC', '...4455...'], side + ['.vvvvvCCCC', '..445..455'], side + ['vvvvvCCCC.', '....455...']]}
    robe['back'] = robe['front']
    hat = ['...........KtT.......', '.........KtTTLK......', '........KtTTLK.......', '.......KttTTTLK......', '......KttTTTTTLK.....', '......KcccyyCCCK.....', '.KKttTTTTTTTTTTTLLKK.']
    fall = '....wWwWWWwWWPPWW....'
    make('mage', {
        'K': '#0b1c24', 't': '#143642', 'T': '#235a6a', 'L': '#3f8898', 'C': '#a8fbf0', 'y': '#dcaa3c', 'Y': '#fff0b0', 'W': '#e85a94', 'w': '#9c2f62', 'P': '#ff9cc4', 'B': '#e0785a', 'r': '#a82840',
        'a': '#0a343c', 'b': '#14525c', 'c': '#1f7a80', 'd': '#36a09e', 'v': '#16c7c0', '4': '#0b1c24', '5': '#2c4a58'}, [
        hat + ['....wwwwooooowPPW....', '....wWWooooooAPPW....', '....wWoAqAAAqAAPW....', '....wWAAqAAAqAAPW....', '....wWwoBArABBwPW....', '....wWWwoAAAowWPW....', '....wWWw.....wWPW....', '....wWW.......WPW....', '.....wW.......WP.....', '.....w.........P.....'],
        ['....KtTK.............', '....KKttTK...........', '......KttTLK.........', '......KttTTLK........', '.....KttTTTTLK.......', '.....KccccyyCCK......', '..KKttTTTTTTTTTLLKK..',
         '....wwWWPPooooo......', '....wWWWWPoAAAA......', '....wWWWWPoAAqAA.....', '....wWWWWPoAAqAA.....', '....wWwWWPWoABAr.....', '....wWwWWWPWoAo......', '....wWwWWWPW.........', '....wwWwWWPW.........', '.....wWwWWW..........', '......wWwW...........', '.......ww............'],
        hat[:5] + ['......KccccccCCK.....', hat[6], '....wWWWWWWWWWPPW....'] + [fall] * 8 + ['.....wWWwWWWwPWW.....', '......wWwWWwWPW......', '.......w.WW.WP.......']], [
        ['.bbcCCyCCcdd.', 'bbabbCCCcdacd', 'bcabbccccdadd', 'bca.bbccd.add', 'bba.bbccd.acd', 'bba.yyYyy.acd', 'vvabbcacddaCC', 'Hhabbcacddahh', '.H.bbcacdd.h.'],
        ['..bcCyC..', '.bbcccCd.', '.bbccccd.', '.bbccccd.', '..bbccd..', '..yyYYy..', '.bbbccdd.', '.bbbccdd.', '.bbbccdd.'],
        ['.bbccccccddd.', 'bbabbccccdacd', 'bcabbccccdadd', 'bca.bbccd.add', 'bba.bbccd.acd', 'bba.yyyyy.acd', 'vvabbcacddaCC', 'Hhabbcacddahh', '.H.bbcacdd.h.']], legs=robe)

    # Fencer: fencing mask, white jacket with a green sash, a dark ponytail out the back.
    make('fencer', {
        's': '#9aa0b0', 'w': '#ccd0da', 'W': '#f6f8fc', 'K': '#1a2028', 'M': '#39434e', 'm': '#566270', 'n': '#a8b8c4', 'r': '#2a1a1c', 'R': '#54322c', 'D': '#14713a', 'G': '#2fbf5b', 'g': '#7ae89a',
        'a': '#8a90a2', 'b': '#c2c7d2', 'c': '#e6e9ef', 'd': '#ffffff', 'N': '#14713a', 'h': '#2fbf5b', '1': '#9aa0b0', '2': '#ccd0da', '3': '#f6f8fc', '4': '#12301e', '5': '#2a5c3c'}, [
        ['........wwGWW........', '......swwwGWWWW......', '.....swwwwGWWWWW.....', '.....swKKKKKKKWW.....', '....swKMmMmMmMKWW....', '....swKmMmMmMnKWW....', '....swKMmMmMnMKWW....',
         '....swKmMmMnMmKWW....', '....ssKMmMnMmMKWW....', '.....swKmMmMmKWW.....', '.....sswKKKKKWWW.....', '......sDGGGGGgg......', '.......sswwWW........'],
        ['........swwWW........', '......sswwWWWKK......', '.....sswwWWWKmMK.....', '.....swwWWWKmMmMK....', '....DDGGGGGKMmMmK....', '...RsswwWWWKmMmMnK...', '..RRrswwWWWKMmMnMK...',
         '..RrrsswwWWKmMnMmK...', '..Rrr.swwWWWKmMmK....', '..rr..sswwWWWKKK.....', '..r....sswwWWWW......', '.......DGGGGgg.......'],
        ['........swwWW........', '......swwwWWWWW......', '.....swrrrRRRRWW.....', '.....srrrrRRRRRW.....', '....swrrrrRRRRRWW....', '....DDGGGGGGGGGgg....', '....swrrrRRRRRRWW....',
         '.....srrrrRRRRRW.....', '......rrrrRRRRR......', '.......rrrRRRR.......', '........rrRRR........', '.........rRR.........', '.........rRR.........', '.........rrR.........', '..........r..........']], [
        ['.bbbbcccccdd.', 'bDGGbcccccccd', 'bcDGGbcccaccd', 'bcaDGGcccaccd', 'bbabDGGccaccd', 'bbabbDGGcaccc', 'NNaDDGGGGgahh', 'NhabbbcDGgahh', '.N.bbbacDg.h.'],
        ['..bbccd..', '.DGbcccd.', '.bDGGccd.', '.bbDGGcd.', '.bbbDGGd.', '.bbbcDGd.', '.DDGGGGg.', '.DGbcccd.', '.DGbbccd.'],
        ['.bbbbcccccdd.', 'bcccccccGGgcd', 'bcabbbcDGGacd', 'bcabbbDGGcacd', 'bbabbDGGccacd', 'bbabDGGcccacc', 'NNaDDGGGGgahh', 'NhaDGbacccahh', '.N.DGbaccc.h.']],
        bare={'h': '#2fbf5b'})

    # Dealer: black and white and nothing else. Top hat with an ace in the band, a porcelain mask, tailcoat, white gloves.
    def coat(px, step, facing, pal):
        coat_tails(px, facing, pal, ['bbbw.Wccd', 'bbw...Wcd', 'bw.....Wd', 'b.......d'], ['.bbbbccd.', '.bbbw.cd.', '.bbw.....', '.bw......'])
    make('dealer', {
        'K': '#0b0b0e', 'k': '#1c1c24', 'l': '#33333f', 'm': '#5a5a6a', 'W': '#ffffff', 'w': '#cfcdc6', 'v': '#918f8b',
        'a': '#0b0b0e', 'b': '#1d1d26', 'c': '#31313d', 'd': '#525262', 'h': '#ffffff', 'H': '#cfcdc6', '1': '#5e5e6c', '2': '#8c8c9a', '3': '#b8b8c4', '4': '#0b0b0e', '5': '#33333f'}, [
        ['......kkkkkklmm......', '......kkkkkklmm......', '......kkkkWWWmm......', '......kkkkWKWmm......', '......vwwwWKWWW......', '....kkkkkkWWWlllm....', '...kkkKKKKKKKKklll...',
         '.....KvwWWWWWWK......'.replace('WWK......', 'WWWK.....'), '.....KwWKWWWKWWK.....', '.....KwWKWWKKKWK.....', '......wWWWWWKWW......', '.......vWKKKWW.......', '........wWWW.........'],
        ['.......kkkkklmm......', '.......kkkkklmm......', '.......kkkWWWmm......', '.......kkkWKWmm......', '.......vwwWKWWW......', '.....kkkkkWWWllllm...', '....kkKKKKKKKKkklll..',
         '......KKkvwWWWW......', '......KKkwWWWKW......', '......KkwwWWKKKW.....', '.......kwWWWWKWW.....', '........vwWWKKW......', '.........wWWW........'],
        ['......kkkkkklmm......', '......kkkkkklmm......', '......kkkkkklmm......', '......kkkkkklmm......', '......vwwwwwWWW......', '....kkkkkkkkklllm....', '...kkkKKKKKKKKklll...',
         '.....KKkkkkkllKK.....', '.....KKKkkkkllKK.....', '......KKkkkkllK......', '.......KkkkklK.......']], [
        ['.bbWwKKKwWcd.', 'bbbbWwKwWcccd', 'bcabbWwWccacd', 'bcabbWKWccacd', 'bbabbbWcccacd', 'bbabbcKcccacc', 'WWabbbacccaWW', 'HhabbbacccahH', '.H.bbbaccc.h.'],
        ['..bcWKW..', '.bbbcWWd.', '.bbbccWd.', '.bbbccWd.', '.bbbcccd.', '.bbbcccd.', '.bbbcccd.', '.bbbcccd.', '.bbbcccd.'],
        ['.bbbbbbcccdd.', 'bbbbbbbcccccd', 'bcabbbacccacd', 'bcabbbacccacd', 'bbabbbacccacd', 'bbabbWaWccacc', 'WWabbbacccaWW', 'HhabbbacccahH', '.H.bbbaccc.h.']], over=coat)

    # Shinobi: grey hood and mask with only the eyes showing, a steel plate on an acid yellow headband, and a long scarf.
    hood = ['.....................', '.......bccccdd.......', '......bbccccddd......', '.....bbbccccdddd.....', '.....bbbcccccddd.....']
    make('shinobi', {
        'a': '#1c2230', 'b': '#2c3446', 'c': '#3d4860', 'd': '#56637e', 'D': '#7a9400', 'G': '#c6f000', 'g': '#ecff7a', 's': '#8a94a4', 'W': '#e6ebf2',
        '1': '#1c2230', '2': '#2c3446', '3': '#3d4860', '4': '#10131c', '5': '#39404e'}, [
        hood + ['.....DGGsWWWsGGg.....', '.....DGGsWsWsGGgG....', '.....abooooooocd.Gg..', '.....abAqAAAqAcd..Gg.', '.....abbbbcccccd.....', '.....aabbbccccdd.....', '......aabbcccdd......', '.....DGGGGGGGGGg.....', '......DDGGGGGgg......'],
        ['.....................', '.......bcccdd........', '......bbccccdd.......', '.....bbbccccddd......', '.....bbbbccccdd......', '..g.GDGGGGGsWWs......', '.gGGGDGGGGGsWsW......', 'gG.G.aabbboooAo......', '..G..aabbbAAAqA......',
         '.....aabbbbbcccc.....', '.....aabbbbccccd.....', '......aabbbcccd......', '...gGGDGGGGGGgg......', '.gGGG.DDGGGGgg.......', 'gGG.G................'],
        hood + ['.....DGGGGGGGGGg.....', '.....DGGGDDGGGGg.....', '.....abbDGgbcccd.....', '.....abbDGbGgccd.....', '.....aabDbbcGgcd.....', '.....aabbbccccdd.....', '......aabbcccdd......', '.....DGGGGGGGGGg.....', '......DDGGGGGgg......', '.........DGG.........', '.........DGg.........', '..........DG.........']], [
        ['.bbbDGGgcccd.', 'bbabbaccbaccd', 'bcabbbacccadd', 'bcasbbacccadd', 'bbabsbacccacd', 'bbabbsacccacd', 'WWaDGGGGGgaWW', 'HhabbDGcccahh', '.H.bbDGccc.h.'],
        ['..bbccd..', '.bbbbccd.', '.bsbbccd.', '.bbsbccd.', '.bbbsccd.', '.bbbbccd.', '.DGGGGGg.', '.DGbbccd.', '.DGbbccd.'],
        ['.bbDGGGGccdd.', 'bbabbDGcccacd', 'bcabbbacccadd', 'bcabbbaccsadd', 'bbabbbacscacd', 'bbabbbasccacd', 'WWaDGGGGGgaWW', 'HhabbbacccahH', '.H.bbbaccc.h.']])
