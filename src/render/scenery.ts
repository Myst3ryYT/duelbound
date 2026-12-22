/**
 * The menu background: a frontier town at dusk, drawn in code at 480 x 270 pixels and scaled up.
 * Hills drift slowly, stars twinkle, a tumbleweed rolls by, and every so often a train goes past.
 */
type Ctx = CanvasRenderingContext2D;
const W = 480;
const H = 270;

const SKY = ['#191330', '#241740', '#371d4e', '#542558', '#7a2f58', '#a63f50', '#cf5c46', '#ec8440', '#f8ae50', '#fdd078'];

function hash(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}
/** Rolling, stepped hill height that repeats every `W * 2` pixels. */
function ridge(x: number, seed: number): number {
  const t = (x / (W * 2)) * Math.PI * 2;
  return Math.sin(t * 3 + seed) * 0.5 + Math.sin(t * 7 + seed * 2.3) * 0.3 + Math.sin(t * 13 + seed * 5.1) * 0.2;
}

export class Scenery {
  private c = document.createElement('canvas');
  private g: Ctx;
  private t = 0;
  private mesaFar = this.layer((g) => this.mesas(g, 7, 168, '#5a2850', '#6e3054', 0.55));
  private mesaNear = this.layer((g) => this.mesas(g, 3, 192, '#3a1c3e', '#4a2444', 0.9));
  private town = this.layer((g) => this.drawTown(g));
  private smoke: { x: number; y: number; age: number; s: number }[] = [];

  constructor() {
    this.c.width = W;
    this.c.height = H;
    this.g = this.c.getContext('2d')!;
  }

  /** A strip twice as wide as the screen that can scroll round and round. */
  private layer(draw: (g: Ctx) => void): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = W * 2;
    c.height = H;
    draw(c.getContext('2d')!);
    return c;
  }

  private mesas(g: Ctx, seed: number, base: number, dark: string, light: string, size: number): void {
    for (let x = 0; x < W * 2; x++) {
      // Flat-topped rocks standing on low hills
      const cell = Math.floor(x / 96);
      const inCell = (x % 96) - 48;
      const half = (18 + hash(cell + seed) * 22) * size + 6;
      const tall = (26 + hash(cell * 3 + seed) * 46) * size;
      const edge = Math.max(0, Math.abs(inCell) - half);
      const rock = hash(cell * 7 + seed) > 0.3 ? tall - Math.floor(edge * 2.6) - (Math.abs(inCell) > half * 0.7 ? 4 : 0) : 0;
      const top = Math.round(base - Math.max(rock, 8 + ridge(x, seed) * 9));
      g.fillStyle = dark;
      g.fillRect(x, top, 1, H - top);
      g.fillStyle = light; // sunlit top edge and streaks
      g.fillRect(x, top, 1, 2);
      if (rock > 0 && hash(x * 3 + seed) > 0.7) g.fillRect(x, top + 5 + Math.floor(hash(x) * 8), 1, 6 + Math.floor(hash(x * 5) * 14));
    }
  }

  private drawTown(g: Ctx): void {
    const ground = 222;
    const night = '#1c1024';
    const wood = '#2a1830';
    const lamp = '#ffc860';
    const house = (x: number, w: number, h: number, sign: string, front: 'flat' | 'step' | 'roof') => {
      g.fillStyle = wood;
      g.fillRect(x, ground - h, w, h);
      g.fillStyle = night;
      if (front === 'step') g.fillRect(x + 6, ground - h - 8, w - 12, 8);
      if (front === 'roof') for (let i = 0; i < w / 2; i += 2) g.fillRect(x + i - 2, ground - h - i / 2, w - i * 2 + 4, 1);
      g.fillRect(x - 2, ground - h, w + 4, 2);
      g.fillRect(x - 3, ground - 24, w + 6, 2); // porch
      for (let i = x; i < x + w; i += 12) g.fillRect(i, ground - 24, 2, 24);
      for (let y = ground - h + 4; y < ground; y += 4) {
        g.fillStyle = '#241428';
        g.fillRect(x, y, w, 1);
      }
      for (let i = 0; i < Math.floor(w / 16); i++) {
        if (hash(x + i * 9) < 0.25) continue;
        g.fillStyle = lamp;
        g.fillRect(x + 6 + i * 16, ground - h + 12, 6, 8);
        g.fillStyle = '#b8683a';
        g.fillRect(x + 6 + i * 16, ground - h + 16, 6, 1);
        g.fillRect(x + 8 + i * 16, ground - h + 12, 1, 8);
      }
      g.fillStyle = lamp;
      g.fillRect(x + w / 2 - 4, ground - 18, 9, 18);
      if (!sign) return;
      g.fillStyle = '#6b4530';
      g.fillRect(x + w / 2 - sign.length * 3 - 3, ground - 36, sign.length * 6 + 5, 11);
      g.font = '8px Duelbound, monospace';
      g.textBaseline = 'alphabetic';
      g.fillStyle = '#ffe0a0';
      g.fillText(sign, x + w / 2 - sign.length * 3, ground - 27);
    };
    for (const off of [0, W]) {
      house(off + 8, 58, 52, 'SALOON', 'step');
      house(off + 72, 40, 40, 'BANK', 'flat');
      house(off + 372, 44, 44, 'JAIL', 'step');
      house(off + 422, 50, 56, 'HOTEL', 'flat');
      // water tower
      g.fillStyle = night;
      g.fillRect(off + 124, ground - 66, 22, 20);
      for (let i = 0; i < 7; i++) g.fillRect(off + 122 + i, ground - 67 - i, 26 - i * 2, 1);
      for (const lx of [125, 143]) g.fillRect(off + lx, ground - 46, 2, 46);
      g.fillRect(off + 125, ground - 26, 20, 1);
    }
  }

  draw(ctx: Ctx, dt: number): void {
    const { g } = this;
    this.t += dt;
    const t = this.t;

    // Sky in flat bands with a checkered edge between them
    const band = 200 / SKY.length;
    for (let i = 0; i < SKY.length; i++) {
      g.fillStyle = SKY[i];
      g.fillRect(0, Math.floor(i * band), W, Math.ceil(band) + 1);
      if (i === 0) continue;
      for (let x = i % 2; x < W; x += 2) g.fillRect(x, Math.floor(i * band) - 1, 1, 1);
      for (let x = i % 4; x < W; x += 4) g.fillRect(x, Math.floor(i * band) - 3, 1, 1);
    }
    g.fillRect(0, 200, W, H);
    for (let i = 0; i < 70; i++) {
      if (Math.sin(t * (1 + hash(i) * 2) + i) < -0.6) continue; // twinkle
      g.fillStyle = hash(i * 3) > 0.8 ? '#ffffff' : '#a890c8';
      g.fillRect(Math.floor(hash(i * 11) * W), Math.floor(hash(i * 17) ** 1.5 * 100), 1, 1);
    }
    // The sun, sliced by haze
    for (let y = -34; y <= 34; y++) {
      if (y > 2 && (y + Math.floor(t * 3)) % 8 < Math.floor(y / 9)) continue;
      const w = Math.round(Math.sqrt(34 * 34 - y * y));
      g.fillStyle = y < -10 ? '#fff6c8' : y < 12 ? '#ffe08a' : '#ffc060';
      g.fillRect(240 - w, 150 + y, w * 2, 1);
    }

    const strip = (img: HTMLCanvasElement, speed: number) => {
      const x = -Math.floor((t * speed) % W);
      g.drawImage(img, x, 0);
    };
    strip(this.mesaFar, 1.2);
    strip(this.mesaNear, 3);

    this.drawTrain(g, dt);
    g.drawImage(this.town, 0, 0);

    // Street, with a tumbleweed
    g.fillStyle = '#2c1a2e';
    g.fillRect(0, 222, W, H - 222);
    g.fillStyle = '#3a2236';
    g.fillRect(0, 222, W, 2);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = hash(i * 5) > 0.5 ? '#3f2639' : '#22132a';
      g.fillRect(Math.floor(hash(i * 7) * W), 227 + Math.floor(hash(i * 13) * 40), 3 + Math.floor(hash(i) * 8), 1);
    }
    const wx = ((t * 34) % (W + 260)) - 40;
    const wy = 246 - Math.abs(Math.sin(t * 3.2)) * 12;
    g.fillStyle = '#1a0e20';
    g.fillRect(wx - 6, 252, 13, 2);
    for (let i = 0; i < 26; i++) {
      const a = i * 0.9 + t * 5;
      const r = 3 + hash(i) * 4.5;
      g.fillStyle = i % 3 ? '#8a6430' : '#c8a060';
      g.fillRect(Math.round(wx + Math.cos(a) * r), Math.round(wy + Math.sin(a) * r), 2, 1);
    }

    // Scale it up to cover the window (whole pixels, no smoothing)
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const k = Math.max(1, Math.ceil(Math.max(cw / W, ch / H)));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.c, Math.round((cw - W * k) / 2), Math.round((ch - H * k) / 2), W * k, H * k);
  }

  /** The evening express: passes behind the town every 24 seconds. */
  private drawTrain(g: Ctx, dt: number): void {
    const y = 196;
    g.fillStyle = '#24122c'; // the embankment and rails
    g.fillRect(0, y + 14, W, 14);
    g.fillStyle = '#6a4a5a';
    g.fillRect(0, y + 13, W, 1);
    const x = ((this.t + 19) % 24) * 95 - 420;
    if (x < W + 340) {
      const r = (c: string, a: number, b: number, w: number, h: number) => {
        g.fillStyle = c;
        g.fillRect(Math.round(x + a), y + b, w, h);
      };
      r('#1a0e22', 0, -4, 34, 14); // boiler
      r('#3a2a52', 0, -4, 34, 2);
      r('#1a0e22', -16, -12, 18, 22); // cab
      r('#ffc860', -11, -8, 7, 6);
      r('#1a0e22', 24, -13, 5, 9); // chimney
      r('#1a0e22', 22, -15, 9, 3);
      r('#d8962c', 10, -7, 5, 3);
      r('#fff0b0', 34, -1, 3, 4); // lamp
      r('#8a2430', 32, 7, 7, 4);
      for (let i = 0; i < 4; i++) r(Math.floor(this.t * 12 + i) % 2 ? '#0e0614' : '#4a3450', -12 + i * 12, 9, 7, 4);
      for (let c = 0; c < 6; c++) {
        r('#1a0e22', -62 - c * 46, -10, 42, 20);
        r('#3a2a52', -62 - c * 46, -11, 42, 1);
        r('#3a2a52', -20 - c * 46, 6, 4, 2);
        for (let i = 0; i < 4; i++) r('#ffc860', -57 - c * 46 + i * 9, -6, 6, 6);
        for (const i of [6, 30]) r('#0e0614', -62 - c * 46 + i, 9, 6, 4);
      }
      if (Math.random() < dt * 24) this.smoke.push({ x: x + 26, y: y - 16, age: 0, s: 2 + Math.random() * 3 });
    }
    for (const p of this.smoke) {
      p.age += dt;
      p.y -= 9 * dt;
      p.x -= 8 * dt;
      const s = Math.round((p.s + p.age * 3) * (p.age > 1.8 ? (2.6 - p.age) / 0.8 : 1));
      g.fillStyle = p.age < 0.5 ? '#e8b8a0' : p.age < 1.3 ? '#a87a88' : '#6e4a68';
      if (s > 0) g.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
    }
    this.smoke = this.smoke.filter((p) => p.age < 2.6);
  }
}
