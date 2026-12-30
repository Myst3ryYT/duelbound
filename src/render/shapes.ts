/**
 * Tiny pictures for the cosmetics' effects, typed out as text: '#' = the effect's colour, '+' = a lighter
 * dot, '-' = dark. Pets are bigger, have two frames and their own colours. One letter = one art pixel.
 */
const SHAPES: Record<string, string> = {
  heart: '##.##/#+###/#####/.###./..#..',
  star: '..#../.###./#####/.###./#...#',
  dizzy: '....o..../...o#o.../...o#o.../.oo###oo./o#######o/.o#####o./.o##o##o./o##o.o##o/.oo...oo.',
  spark: '..#../..#../##+##/..#../..#..',
  note: '..##/..#+/..#./###./##..',
  petal: '.##/##+/##.',
  leaf: '..##/.##-/##-./#...',
  flake: '#.#.#/.###./##+##/.###./#.#.#',
  card: '####/#--#/#--#/#--#/####',
  paper: '#####/#---#/#####/#--##/#####',
  coin: '.##./#++#/#+##/#+##/.##.',
  bubble: '.###./#...#/#+..#/#...#/.###.',
  bat: '#.....#/##.#.##/#######/.##.##.',
  bat2: '.#...#./#######/#.###.#/...#...',
  butterfly: '##.##/##-##/.#-#./##.##',
  butterfly2: '.#.#./.#-#./.#-#./.#.#.',
  skull: '.####./######/#--#--/######/.#.##./.####.',
  feather: '....#/..###/.###./.##../#....',
  candy: '#.##.#/.#+##./.####./#.##.#',
  flower: '.#.#./#####/.#+#./#####/.#.#.',
  rose: '.##./#+##/.##./..#./.##.',
  bill: '#######/#..-..#/#.-+-.#/#..-..#/#######',
  crown: '#..#..#/##.#.##/#######/#+#+#+#/#######',
  planet: '..###../.#+###./#######/.#####./..###..',
};

type Pic = HTMLCanvasElement;
const made = new Map<string, Pic>();

function draw(key: string, rows: string[], color: (ch: string) => string): Pic {
  let c = made.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = Math.max(...rows.map((r) => r.length));
  c.height = rows.length;
  const g = c.getContext('2d')!;
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === '.' || ch === ' ') return;
    g.fillStyle = color(ch);
    g.fillRect(x, y, 1, 1);
  }));
  made.set(key, c);
  return c;
}

/** A little picture in this colour. Things with wings have a second frame. */
export function shape(name: string, color: string, frame = 0): Pic {
  const id = frame % 2 && SHAPES[name + '2'] ? name + '2' : name;
  return draw(`${id}|${color}`, (SHAPES[id] ?? SHAPES.spark).split('/'), (ch) => (ch === '#' ? color : ch === '+' ? '#ffffff' : '#17131f'));
}

/** Pets: two frames each, facing right. */
const PETS: Record<string, { pal: Record<string, string>; frames: [string, string]; fly?: boolean }> = {
  duck: { pal: { k: '#17131f', y: '#ffd834', o: '#ff8a00', d: '#d8a010' }, frames: ['.....kkk../....kyyyk./....kykyoo/k...kyyyk./kykkyyyyk./kyyyyydyk./.kyyddyyk./..kkkkkk../...o..o...', '.....kkk../....kyyyk./....kykyoo/k...kyyyk./kykkyyyyk./kyyyyydyk./.kyyddyyk./..kkkkkk../..o....o..'] },
  snail: { pal: { k: '#17131f', s: '#c87a4a', l: '#f0b080', b: '#e8d8a0', d: '#a85a30' }, frames: ['..........k.k/..kkkk....k.k/.ksllsk...kbk/ksldsssk.kbbk/ksdsdlsk.kbbk/kssdllskkbbbk/kbkssskbbbbk./kbbbbbbbbbbk./.kkkkkkkkkk..', '...........k.k/..kkkk.....k.k/.ksllsk....kbk/ksldsssk..kbbk/ksdsdlsk..kbbk/kssdllskkkbbbk/kbkssskbbbbbk./kbbbbbbbbbbbk./.kkkkkkkkkkk..'] },
  slime: { pal: { k: '#17401a', g: '#5ad84a', l: '#c8ffb0', d: '#2a9a2a', w: '#ffffff' }, frames: ['............/...kkkkkk.../..kgllgggk../.kglggggggk./.kggwkgwkgk./kgggkkgkkggk/kggggggggggk/kddggggggddk/.kkkkkkkkkk.', '....kkkk..../...kgllgk.../..kglggggk../..kgwkgwkk../.kggkkgkkgk./.kggggggggk./.kggggggggk./.kddggggddk./..kkkkkkkk..'] },
  cat: { pal: { k: '#17131f', b: '#3a3644', g: '#a8f02a', p: '#ff8ac0' }, frames: ['.......k...k./k......kbkbk./kk.....kbbbkk/.kk....kgbgbk/..kkkkkkbbpk./..kbbbbbbbk../..kbbbbbbk.../..kbkkkbbk.../..kk...kk....', 'k......k...k./kk.....kbkbk./.k.....kbbbkk/.kk....kgbgbk/..kkkkkkbbpk./..kbbbbbbbk../..kbbbbbbk.../..kbbkkbbk.../...kk..kk....'] },
  ghost: { pal: { k: '#6a7ab0', w: '#ffffff', l: '#d8e4ff', e: '#17131f', p: '#ffb0d0' }, fly: true, frames: ['..kkkkk../.kwwwwwk./kwwwwwwwk/kwwewewwk/kwpwwwpwk/kwwwewwwk/klwwwwwlk/klwlwlwlk/k.kk.kk.k', '..kkkkk../.kwwwwwk./kwwwwwwwk/kwwewewwk/kwpwwwpwk/kwwwewwwk/klwwwwwlk/klwlwlwlk/.kk.kk.kk'] },
  drone: { pal: { k: '#17131f', g: '#6a7088', l: '#a8b0c4', r: '#ff2a1a', w: '#ffffff' }, fly: true, frames: ['lllll.lllll/..k.....k../.kkkkkkkkk./.kgllllggk./.kglkkkggk./.kggkrkggk./..kkkkkkk../..k.....k..', '.lll...lll./..k.....k../.kkkkkkkkk./.kgllllggk./.kglkkkggk./.kggkwkggk./..kkkkkkk../..k.....k..'] },
  fish: { pal: { k: '#5a2a0a', o: '#ff8a1a', w: '#ffffff', d: '#d85a0a', e: '#17131f' }, fly: true, frames: ['.....kkk..../k...kdddk.../kk.koowook../kokooowooeok/koooowwoooo./kokooowooook/kk.koowook../k...kkkkk...', '.....kkk..../.k..kdddk.../.kkkoowook../.kkooowooeok/..ooowwoooo./.kkooowooook/.kkkoowook../.k..kkkkk...'] },
  ufo: { pal: { k: '#17131f', g: '#8a90a8', l: '#c8d0e0', b: '#a8f0ff', y: '#ffd834', r: '#ff5fb0', w: '#ffffff' }, fly: true, frames: ['....kkkkk..../...kbwbbbk.../..kbwbbbbbk../.kkkkkkkkkkk./kllllllllllgk/kgygggrgggygk/.kkkkkkkkkkk./....k...k....', '....kkkkk..../...kbwbbbk.../..kbwbbbbbk../.kkkkkkkkkkk./kllllllllllgk/kgrgggygggrgk/.kkkkkkkkkkk./....k...k....'] },
  dragon: { pal: { k: '#2a0a14', r: '#e0304a', d: '#a01830', y: '#ffd070', w: '#ffffff', o: '#ff8a2a' }, fly: true, frames: ['..kk............/.kddk......k.k../.kdddk....krkrk./..kdddk...krrrrk/...kdddkkkrwkrrk/k...kddkrrrrrrok/kk.kkrrrrrrkkkk./krkrrrryyyrk..../.krrrkkyyrrk..../..kkk..kk.kk....', '................/...........k.k../..........krkrk./..........krrrrk/....kkkkkkrwkrrk/k.kddddkrrrrrrok/kkkdddkrrrrkkkk./krkkdkryyyrk..../.krrkkkyyrrk..../..kkk..kk.kk....'] },
  sword: { pal: { k: '#17131f', s: '#c8d4e8', w: '#ffffff', g: '#ffc82a', b: '#43b4ff', h: '#7a4b22' }, fly: true, frames: ['......kkk/.....kwsk/....kwsk./...kwsk../kgkwsk.../kggbk..../.kggk..../khkgk..../kk.k.....', '......kkk/.....kwsk/....kwsk./...kwsk../kgkwsk.../kggwk..../.kggk..../khkgk..../kk.k.....'] },
};

export function petPic(name: string, frame: number): Pic | null {
  const p = PETS[name];
  return p ? draw(`pet ${name} ${frame % 2}`, p.frames[frame % 2].split('/'), (ch) => p.pal[ch] ?? '#ff00ff') : null;
}
export const petFlies = (name: string): boolean => !!PETS[name]?.fly;
