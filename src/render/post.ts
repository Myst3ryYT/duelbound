/**
 * Shader effects over the finished picture (WebGL): the brightest, most colourful things glow a little, the biggest hits
 * send a ripple through the arena, and pull the colours apart for a moment. On purpose there isn't more than that:
 * the fight has to stay easy to read, and the pixels stay sharp (nothing is blurred, the glow is only added on top).
 *
 * The game is still drawn on its own canvas; this one lies exactly on top of it and shows a copy with the effects.
 * It also enlarges the picture to the size of the window, if the game was drawn smaller (view.ts).
 * No WebGL: it's hidden, and the game looks the way it always did. Switched off in Settings: it only enlarges.
 * How strong: bloom, ripple and split in tuning.visuals.
 */
import type { Tuning } from '../config/tuning.ts';
import { COMFORT } from '../platform/comfort.ts';
import type { Juice } from './juice.ts';
import type { View } from './view.ts';

const SMALL = 4; // the glow is made on a picture this many times smaller
const RIPPLES = 3; // the most at once (the shader has room for this many)

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0, 1); }`; // one big triangle

const HEAD = `#version 300 es
precision highp float;
uniform sampler2D pic;
uniform vec2 size; // of pic, in pixels (all places here are in those, from the top left)
out vec4 o;
`;

/** What glows: strong colours, and pure white a little. The grey floor and dark things don't. */
const BRIGHT = `${HEAD}
vec3 glow(vec2 p) {
  vec3 c = texture(pic, p / size).rgb;
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  return c * (smoothstep(0.5, 0.85, hi - lo) * smoothstep(0.6, 0.95, hi) + 0.4 * smoothstep(0.94, 1.0, lo));
}
void main() {
  vec2 p = gl_FragCoord.xy * ${SMALL}.0;
  o = vec4((glow(p + vec2(1, 1)) + glow(p + vec2(-1, 1)) + glow(p + vec2(1, -1)) + glow(p + vec2(-1, -1))) / 4.0, 1);
}`;

const BLUR = `${HEAD}
uniform vec2 dir;
void main() {
  vec3 c = vec3(0);
  float sum = 0.0;
  for (float i = -6.0; i <= 6.0; i++) {
    float w = exp(-i * i / 14.0);
    c += texture(pic, (gl_FragCoord.xy + dir * i) / size).rgb * w;
    sum += w;
  }
  o = vec4(c / sum, 1);
}`;

const MIX = `${HEAD}
uniform sampler2D soft;
uniform vec2 screen; // how big this canvas is
uniform vec4 arena; // left, top, right, bottom
uniform float bloom, split;
uniform vec4 ripples[${RIPPLES}]; // x, y, how far it is, how strong
uniform float wide; // how thick a ripple is
/** Enlarged with hard edges: only the screen pixels right on the line between two pixels are a mix of both. */
vec3 at(vec2 p) {
  vec2 more = max(screen / size, 1.0), room = 0.5 - 0.5 / more, d = fract(p) - 0.5;
  return texture(pic, (floor(p) + 0.5 + (d - clamp(d, -room, room)) * more) / size).rgb;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, screen.y - gl_FragCoord.y) * size / screen, start = p;
  bool inside = p.x > arena.x && p.x < arena.z && p.y > arena.y && p.y < arena.w;
  if (inside) {
    vec2 push = vec2(0);
    for (int i = 0; i < ${RIPPLES}; i++) {
      vec4 r = ripples[i];
      vec2 d = start - r.xy;
      float far = length(d), k = (far - r.z) / wide;
      if (r.w > 0.0 && far > 1.0 && abs(k) < 1.0) push += d / far * r.w * sin(k * 3.14159) * (1.0 - abs(k));
    }
    p = clamp(p + push, arena.xy + 1.0, arena.zw - 1.0);
  }
  vec3 c = at(p);
  if (inside && split > 0.4) {
    vec2 mid = (arena.xy + arena.zw) / 2.0;
    vec2 off = (p - mid) / (arena.z - mid.x) * split; // (nothing in the middle, most at the edges)
    vec2 lo = arena.xy + 3.0, hi = arena.zw - 3.0; // (not from outside the arena)
    c = vec3(at(clamp(p + off, lo, hi)).r, c.g, at(clamp(p - off, lo, hi)).b);
  }
  o = vec4(c + texture(soft, p / size).rgb * bloom * (inside ? 1.0 : 0.35), 1);
}`;

interface Program {
  use(): void;
  at(name: string): WebGLUniformLocation | null;
}

export class Post {
  private canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext | null = null;
  private bright!: Program;
  private blur!: Program;
  private mix!: Program;
  private scene!: WebGLTexture;
  private from = ''; // the size and place of the picture last time
  private small: { tex: WebGLTexture; to: WebGLFramebuffer }[] = [];

  constructor(private game: HTMLCanvasElement) {
    this.canvas.className = 'post';
    this.canvas.hidden = true;
    game.after(this.canvas);
    // (Not on computers that would have to do this without a graphics card.)
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
    if (!gl) return;
    try {
      [this.bright, this.blur, this.mix] = [BRIGHT, BLUR, MIX].map((code) => program(gl, code));
    } catch (err) {
      console.warn('No shader effects:', err);
      return;
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); // (that's how a canvas keeps its colours: nothing to convert)
    gl.bindVertexArray(gl.createVertexArray());
    this.scene = texture(gl);
    this.small = [0, 1].map(() => {
      const tex = texture(gl);
      const to = gl.createFramebuffer()!;
      return { tex, to };
    });
    this.gl = gl;
    this.canvas.addEventListener('webglcontextlost', () => {
      this.gl = null;
      this.hide();
    });
  }

  /** Can it enlarge the picture? */
  get ready(): boolean {
    return !!this.gl;
  }

  hide(): void {
    if (this.canvas.hidden) return;
    this.canvas.hidden = true;
    this.game.style.opacity = '';
  }

  /** Call when the game's canvas is finished. */
  draw(view: View, juice: Juice, vis: Tuning['visuals']): void {
    const { gl, canvas, game } = this;
    const on = COMFORT.effects;
    const [w, h] = [game.width, game.height];
    const { outW, outH } = view;
    if (!gl || (!on && w === outW && h === outH)) return this.hide(); // (nothing to do)
    const [sw, sh] = [Math.ceil(w / SMALL), Math.ceil(h / SMALL)];
    const real = window.devicePixelRatio || 1;
    const from = [w, h, view.left, view.top, real].join();
    if (canvas.width !== outW || canvas.height !== outH || this.from !== from || canvas.hidden) {
      this.from = from;
      canvas.width = outW;
      canvas.height = outH;
      canvas.style.left = `${view.left}px`;
      canvas.style.top = `${view.top}px`;
      canvas.style.width = `${outW / real}px`;
      canvas.style.height = `${outH / real}px`;
      for (const s of this.small) {
        gl.bindTexture(gl.TEXTURE_2D, s.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, s.to);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.tex, 0);
      }
      canvas.hidden = false;
      game.style.opacity = '0'; // covered completely: the browser needn't show it as well (it still gets the mouse)
    }

    const pass = (p: Program, from: WebGLTexture, fw: number, fh: number, to: WebGLFramebuffer | null) => {
      p.use();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform2f(p.at('size'), fw, fh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, to);
      gl.viewport(0, 0, to ? sw : outW, to ? sh : outH);
    };
    const go = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, game);

    const [a, b] = this.small;
    if (on) {
      pass(this.bright, this.scene, w, h, a.to);
      go();
      pass(this.blur, a.tex, sw, sh, b.to);
      gl.uniform2f(this.blur.at('dir'), 1, 0);
      go();
      pass(this.blur, b.tex, sw, sh, a.to);
      gl.uniform2f(this.blur.at('dir'), 0, 1);
      go();
    }

    // The shader counts in pixels of the game's canvas.
    const { dpr } = view;
    const k = view.scale * dpr;
    const x = (wx: number) => view.offsetX * dpr + (view.arenaX + wx) * k;
    const y = (wy: number) => view.offsetY * dpr + (view.arenaY + wy) * k;
    const [left, top, size] = [view.camX, view.camY, view.shown]; // (the part of the arena you see)
    pass(this.mix, this.scene, w, h, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, a.tex);
    gl.uniform1i(this.mix.at('soft'), 1);
    gl.uniform2f(this.mix.at('screen'), outW, outH);
    gl.uniform4f(this.mix.at('arena'), x(left), Math.max(0, y(top)), x(left + size), Math.min(h, y(top + size)));
    gl.uniform1f(this.mix.at('bloom'), on ? vis.bloom : 0);
    // (Both move the picture, so they listen to the shaking slider.)
    gl.uniform1f(this.mix.at('split'), on ? juice.split * vis.split * COMFORT.shake * k : 0);
    gl.uniform1f(this.mix.at('wide'), 70 * k);
    const list = new Float32Array(RIPPLES * 4);
    if (on) juice.ripples.slice(-RIPPLES).forEach((r, i) => {
      const t = r.age / r.time;
      list.set([x(r.x), y(r.y), r.radius * (1 - (1 - t) ** 2) * k, r.power * (1 - t) * vis.ripple * COMFORT.shake * k], i * 4);
    });
    gl.uniform4fv(this.mix.at('ripples'), list);
    go();
  }
}

function texture(gl: WebGL2RenderingContext): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

function program(gl: WebGL2RenderingContext, fragment: string): Program {
  const p = gl.createProgram()!;
  for (const [kind, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    use: () => gl.useProgram(p),
    at(name) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(p, name));
      return places.get(name)!;
    },
  };
}
