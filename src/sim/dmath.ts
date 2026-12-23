/**
 * Maths that gives EXACTLY the same answer on every computer and in every browser.
 *
 * Online, both players' computers run the whole game themselves, so they have to agree to the last
 * decimal. + - * / and Math.sqrt are always exact, but browsers may round Math.sin, Math.atan2 and
 * friends slightly differently. So inside src/sim (except the bots) use these instead: DMath.sin(...)
 * The formulas are the classic ones from the "fdlibm" maths library.
 */
const PIO2_HI = 1.57079632673412561417;
const PIO2_LO = 6.07710050650619224932e-11;

const kSin = (x: number): number => {
  const z = x * x;
  return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)))));
};
const kCos = (x: number): number => {
  const z = x * x;
  return 1 - (z / 2 - z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11))))));
};

/** sin, or cos when `quarter` is 1 (cos is sin a quarter turn later). */
function wave(x: number, quarter: number): number {
  const n = Math.round(x / (PIO2_HI + PIO2_LO));
  const r = x - n * PIO2_HI - n * PIO2_LO;
  const q = (((n + quarter) % 4) + 4) % 4;
  return q === 0 ? kSin(r) : q === 1 ? kCos(r) : q === 2 ? -kSin(r) : -kCos(r);
}

const AT = [3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1, 9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2];

function atan(v: number): number {
  const x = Math.abs(v);
  let base = 0;
  let t = x;
  if (x >= 2.4375) {
    base = Math.PI / 2;
    t = -1 / x;
  } else if (x >= 1.1875) {
    base = 0.98279372324732906799; // atan(1.5)
    t = (x - 1.5) / (1 + 1.5 * x);
  } else if (x >= 0.6875) {
    base = Math.PI / 4;
    t = (x - 1) / (x + 1);
  } else if (x >= 0.4375) {
    base = 0.46364760900080611621; // atan(0.5)
    t = (2 * x - 1) / (2 + x);
  }
  const z = t * t;
  let s = 0;
  for (let i = AT.length - 1; i >= 0; i--) s = AT[i] + z * s;
  const r = base + (t - t * z * s);
  return v < 0 ? -r : r;
}

export const DMath = {
  sin: (x: number): number => wave(x, 0),
  cos: (x: number): number => wave(x, 1),
  tan: (x: number): number => wave(x, 0) / wave(x, 1),
  hypot: (x: number, y: number): number => Math.sqrt(x * x + y * y),

  atan2(y: number, x: number): number {
    if (x === 0) return y > 0 ? Math.PI / 2 : y < 0 ? -Math.PI / 2 : 0;
    const a = atan(y / x);
    return x > 0 ? a : y >= 0 ? a + Math.PI : a - Math.PI;
  },

  exp(x: number): number {
    const k = Math.round(x / Math.LN2);
    const r = x - k * Math.LN2;
    let sum = 1;
    for (let i = 14; i > 0; i--) sum = 1 + (r * sum) / i;
    for (let i = 0; i < Math.abs(k) && sum > 0; i++) sum = k > 0 ? sum * 2 : sum / 2;
    return sum;
  },
};
