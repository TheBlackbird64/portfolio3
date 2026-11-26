import type { Geometry } from '../core/geometry';
import { currentTheme, type Palette } from '../core/theme';
import { rng, smoothstep, type Cam } from '../core/util';
import type { Hue, SheetDef } from '../sheets/registry';

/*
 * Neural network field: neurons and synapses spread over several far planes, everywhere
 * in the background. A low-frequency noise thins them out, so some areas are dense, others
 * sparse or empty. Neurons drift; synapses are fine hairlines that fade when their ends move
 * apart. Every now and then a signal runs along a synapse and the neuron it reaches lights up.
 */

/** Global strength of the network. Raise it to make it more visible. */
export const NET_ALPHA = 1;

/**
 * Planes, from far to near. `spacing`: mean distance between two neurons (px at zoom 1).
 * Near planes are looser, with bigger neurons, crisper links and stronger colour.
 */
const PLANES = [
  { d: 0.2, spacing: 120, seed: 707 },
  { d: 0.38, spacing: 170, seed: 808 },
  { d: 0.6, spacing: 240, seed: 909 },
];

/** Size of the dense / empty patches (px at zoom 1). */
const PATCH = 900;

/** Share of the synapses that ever carry a signal. */
const FIRING = 0.42;
/** Part of its period a signal spends travelling, then lighting up its target. */
const TRAVEL = 0.16;
const FLASH = 0.09;

/** Colour index: 0 = neutral, then one per hue. */
const HUES: Hue[] = ['orange', 'violet', 'blue', 'red'];
const COLORS = HUES.length + 1;
const LEVELS = 4;
const TAU = Math.PI * 2;

interface Plane {
  d: number;
  /** Nearness, 0 (farthest plane) to 1 (nearest). */
  q: number;
  n: number;
  x: Float32Array;
  y: Float32Array;
  ax: Float32Array;
  ay: Float32Array;
  phase: Float32Array;
  speed: Float32Array;
  color: Uint8Array;
  /** Drawn bigger, with a halo and a ring. */
  hub: Uint8Array;
  /** Flat list of node pairs, oriented: signals run from the first to the second. */
  edges: Uint32Array;
  /** Signal schedule of each edge: period in seconds (0 = never fires) and phase. */
  period: Float32Array;
  offset: Float32Array;
  /** Links longer than this (plane units) fade out completely. */
  reach: number;
  /** Largest node drift, for culling. */
  amp: number;
  /** Slow sway of the whole plane. */
  flow: { ax: number; ay: number; phase: number };
  sx: Float32Array;
  sy: Float32Array;
  vis: Uint8Array;
  /** How lit each neuron is this frame, 0 to 1. */
  lit: Float32Array;
  /** Scale and link reach of the last slow pass, which the fast pass follows. */
  view?: { zS: number; depth: number; r0: number; r1: number };
}

function hash(ix: number, iy: number, seed: number) {
  let h = (Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ Math.imul(seed, 0x9e3779b9)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1]. */
function noise(x: number, y: number, seed: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

const fbm = (x: number, y: number, seed: number) => noise(x, y, seed) * 0.65 + noise(x * 2.3 + 17.1, y * 2.3 - 4.7, seed + 1) * 0.35;

function rgba(color: string, a: number) {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Pre-rendered soft halos, one per colour: much cheaper than a radial gradient per neuron. */
const GLOW = 64;
const glows = new Map<string, HTMLCanvasElement>();
function glow(color: string) {
  let c = glows.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = GLOW;
  const g = c.getContext('2d')!;
  const r = GLOW / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, rgba(color, 1));
  grad.addColorStop(0.18, rgba(color, 0.55));
  grad.addColorStop(0.45, rgba(color, 0.16));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, GLOW, GLOW);
  glows.set(color, c);
  return c;
}

export class NetworkField {
  private planes: Plane[] = [];
  /** Neurons and synapses are drawn a bit finer on phones. */
  private size = 1;
  /** Edges grouped by strength level and colour, so they can be stroked in a few batches. */
  private buckets: number[][] = Array.from({ length: LEVELS * COLORS }, () => []);

  build(geo: Geometry, sheets: SheetDef[], s: number) {
    const { sw, sh, bounds: b } = geo;
    this.size = geo.compact ? 0.8 : 1;
    // the spacing barely shrinks with the screen: a phone shows as many neurons per area as a desktop
    const spread = Math.max(s * (geo.compact ? 0.7 : 1), 0.85);
    const anchors = sheets.map((def) => ({ hue: def.hue, ...geo.get(def.id).anchor }));
    const nearestHue = (x: number, y: number) => {
      let best = anchors[0];
      let bd = Infinity;
      for (const a of anchors) {
        const dd = (a.x - x) ** 2 + (a.y - y) ** 2;
        if (dd < bd) {
          bd = dd;
          best = a;
        }
      }
      return best.hue;
    };

    this.planes = PLANES.map((P, pi) => {
      const rnd = rng(P.seed);
      const R = (a: number, c: number) => a + (c - a) * rnd();
      const q = pi / (PLANES.length - 1);
      const sp = P.spacing * spread;
      const reach = sp * 1.35;
      // the camera only sweeps `bounds * d` of this plane, plus one screen and a half around it
      const x0 = b.x * P.d - sw * 1.5;
      const y0 = b.y * P.d - sh * 1.5;
      const cols = Math.ceil(((b.x + b.w) * P.d + sw * 1.5 - x0) / sp);
      const rows = Math.ceil(((b.y + b.h) * P.d + sh * 1.5 - y0) / sp);
      const patch = PATCH * spread * (1 + 0.6 * q);

      // jittered grid, thinned by the noise
      const grid = new Int32Array(cols * rows).fill(-1);
      const xs: number[] = [];
      const ys: number[] = [];
      const cells: number[] = [];
      const colors: number[] = [];
      for (let gy = 0; gy < rows; gy++)
        for (let gx = 0; gx < cols; gx++) {
          const px = x0 + (gx + 0.5 + R(-0.45, 0.45)) * sp;
          const py = y0 + (gy + 0.5 + R(-0.45, 0.45)) * sp;
          const keep = 0.04 + 0.92 * smoothstep(0.28, 0.62, fbm(px / patch, py / patch, P.seed));
          if (rnd() > keep) continue;
          grid[gy * cols + gx] = xs.length;
          xs.push(px);
          ys.push(py);
          cells.push(gx, gy);
          // colour comes in clusters, taking the hue of the section the plane sits behind
          const colored = noise(px / (sp * 4), py / (sp * 4), P.seed + 99) > 0.62 - 0.12 * q || rnd() < 0.05;
          colors.push(colored ? HUES.indexOf(nearestHue(px / P.d, py / P.d)) + 1 : 0);
        }

      const n = xs.length;
      const L: Plane = {
        d: P.d,
        q,
        n,
        x: Float32Array.from(xs),
        y: Float32Array.from(ys),
        ax: new Float32Array(n),
        ay: new Float32Array(n),
        phase: new Float32Array(n),
        speed: new Float32Array(n),
        color: Uint8Array.from(colors),
        hub: new Uint8Array(n),
        edges: new Uint32Array(0),
        period: new Float32Array(0),
        offset: new Float32Array(0),
        reach,
        amp: sp * 0.18,
        flow: { ax: R(20, 40) * s * (0.5 + q), ay: R(14, 30) * s * (0.5 + q), phase: R(0, 6.28) },
        sx: new Float32Array(n),
        sy: new Float32Array(n),
        vis: new Uint8Array(n),
        lit: new Float32Array(n),
      };
      for (let i = 0; i < n; i++) {
        L.ax[i] = sp * R(0.05, 0.18);
        L.ay[i] = sp * R(0.05, 0.18);
        L.phase[i] = R(0, 6.28);
        L.speed[i] = R(0.08, 0.2);
        L.hub[i] = rnd() < 0.1 ? 1 : 0;
      }

      // synapses: every neuron reaches for its 2 to 4 nearest neighbours (hubs for a few more)
      const seen = new Set<number>();
      const edges: number[] = [];
      const near: { j: number; dd: number }[] = [];
      for (let i = 0; i < n; i++) {
        const cx = cells[i * 2];
        const cy = cells[i * 2 + 1];
        near.length = 0;
        for (let gy = cy - 2; gy <= cy + 2; gy++)
          for (let gx = cx - 2; gx <= cx + 2; gx++) {
            if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
            const j = grid[gy * cols + gx];
            if (j < 0 || j === i) continue;
            const dd = (xs[i] - xs[j]) ** 2 + (ys[i] - ys[j]) ** 2;
            if (dd < (reach * 1.05) ** 2) near.push({ j, dd });
          }
        near.sort((a, c) => a.dd - c.dd);
        const want = 2 + Math.floor(rnd() * 3) + (L.hub[i] ? 2 : 0);
        for (let m = 0; m < Math.min(want, near.length); m++) {
          const j = near[m].j;
          const key = Math.min(i, j) * n + Math.max(i, j);
          if (seen.has(key) || rnd() < 0.1) continue;
          seen.add(key);
          if (rnd() < 0.5) edges.push(i, j);
          else edges.push(j, i);
        }
      }
      L.edges = Uint32Array.from(edges);
      const m = edges.length / 2;
      L.period = new Float32Array(m);
      L.offset = new Float32Array(m);
      for (let e = 0; e < m; e++) {
        L.period[e] = rnd() < FIRING ? R(5, 14) : 0;
        L.offset[e] = rnd();
      }
      return L;
    });
  }

  /**
   * Slow layer, far plane first: synapses, neurons and the hubs' halos. The synapses are by
   * far the costliest thing on the page for the GPU (many fine anti-aliased lines), and the
   * neurons drift very slowly, so the caller redraws this layer only a few times a second
   * while the camera is still (and on every frame when it moves). Also places the neurons,
   * which the signals (fast layer) then follow.
   */
  drawSlow(ctx: CanvasRenderingContext2D, w: number, h: number, cam: Cam, P: Palette, t: number, alpha: number) {
    const z = cam.z;
    const dark = currentTheme() === 'dark';
    // halos are light on black; on paper they are coloured ink, multiplied (grey ones
    // would only smudge it, so neutral neurons get none)
    const neutralGlow = dark ? 0.6 : 0;
    // on paper, coloured synapses need more ink to read as colour rather than pastel
    const colorK = dark ? 1 : 1.5;
    const neutral = P.deco;
    const colorOf = (c: number) => (c ? P.hues[HUES[c - 1]] : neutral);

    for (const L of this.planes) {
      const { q, x, y, ax, ay, phase, speed, sx, sy, vis, color, hub, edges } = L;
      const zE = Math.pow(z, L.d);
      const zS = zE * this.size;
      const ox = w / 2 - cam.x * z * L.d + L.flow.ax * Math.sin(t * 0.05 + L.flow.phase) * zE;
      const oy = h / 2 - cam.y * z * L.d + L.flow.ay * Math.cos(t * 0.04 + L.flow.phase * 1.7) * zE;
      // far planes are dimmer, as if seen through haze
      const depth = 0.45 + 0.55 * q;

      // neuron positions, only around the screen (a link can't be longer than `reach`)
      const m = (L.reach + L.amp) * zE + 12;
      for (let i = 0; i < L.n; i++) {
        const bx = ox + x[i] * zE;
        const by = oy + y[i] * zE;
        if (bx < -m || bx > w + m || by < -m || by > h + m) {
          vis[i] = 0;
          continue;
        }
        vis[i] = 1;
        sx[i] = bx + ax[i] * Math.sin(t * speed[i] + phase[i]) * zE;
        sy[i] = by + ay[i] * Math.cos(t * speed[i] * 0.87 + phase[i] * 1.3) * zE;
      }

      // synapses fade out as their neurons drift apart, and come back when they get closer
      for (const bk of this.buckets) bk.length = 0;
      const r0 = L.reach * 0.45 * zE;
      const r1 = L.reach * zE;
      L.view = { zS, depth, r0, r1 };
      ctx.globalCompositeOperation = 'source-over';
      for (let e = 0; e < edges.length; e += 2) {
        const i = edges[e];
        const j = edges[e + 1];
        if (!vis[i] || !vis[j]) continue;
        const f = 1 - smoothstep(r0, r1, Math.hypot(sx[j] - sx[i], sy[j] - sy[i]));
        if (f < 0.05) continue;
        const lvl = Math.min(LEVELS - 1, (f * LEVELS) | 0);
        this.buckets[lvl * COLORS + (color[i] || color[j])].push(i, j);
      }
      ctx.lineWidth = Math.max(0.5, (0.6 + 0.6 * q) * zS);
      ctx.lineCap = 'round';
      for (let lvl = 0; lvl < LEVELS; lvl++) {
        const la = ((lvl + 1) / LEVELS) ** 1.4;
        for (let c = 0; c < COLORS; c++) {
          const bk = this.buckets[lvl * COLORS + c];
          if (!bk.length) continue;
          ctx.beginPath();
          for (let e = 0; e < bk.length; e += 2) {
            ctx.moveTo(sx[bk[e]], sy[bk[e]]);
            ctx.lineTo(sx[bk[e + 1]], sy[bk[e + 1]]);
          }
          ctx.strokeStyle = colorOf(c);
          ctx.globalAlpha = Math.min(1, (c ? (0.22 + 0.06 * q) * colorK : 0.11 + 0.03 * q) * la * alpha);
          ctx.stroke();
        }
      }

      // the hubs' halos
      {
        ctx.globalCompositeOperation = dark ? 'lighter' : 'multiply';
        const r = (12 + 12 * q) * zS * 1.3;
        for (let i = 0; i < L.n; i++) {
          if (!vis[i] || !hub[i]) continue;
          ctx.globalAlpha = Math.min(1, (0.16 + 0.12 * q) * alpha * depth * (color[i] ? 1 : neutralGlow));
          ctx.drawImage(glow(colorOf(color[i])), sx[i] - r, sy[i] - r, r * 2, r * 2);
        }
      }

      // neurons: crisp cores (one batched path per colour and size), rings around the hubs
      ctx.globalCompositeOperation = 'source-over';
      const dot = Math.max(1, (1.4 + 1.2 * q) * zS);
      const core = Math.max(1.8, (2.6 + 1.8 * q) * zS);
      const ring = Math.max(4, (6.5 + 4 * q) * zS);
      ctx.lineWidth = Math.max(0.6, 0.8 * zS);
      for (let c = 0; c < COLORS; c++) {
        const col = colorOf(c);
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        for (const big of [0, 1]) {
          const r = big ? core : dot;
          ctx.beginPath();
          for (let i = 0; i < L.n; i++) {
            if (!vis[i] || color[i] !== c || hub[i] !== big) continue;
            ctx.moveTo(sx[i] + r, sy[i]);
            ctx.arc(sx[i], sy[i], r, 0, TAU);
          }
          ctx.globalAlpha = Math.min(1, (c ? 0.5 + 0.35 * q : 0.28 + 0.22 * q) * alpha);
          ctx.fill();
        }
        ctx.beginPath();
        for (let i = 0; i < L.n; i++) {
          if (!vis[i] || color[i] !== c || !hub[i]) continue;
          ctx.moveTo(sx[i] + ring, sy[i]);
          ctx.arc(sx[i], sy[i], ring, 0, TAU);
        }
        ctx.globalAlpha = Math.min(1, (c ? 0.32 + 0.2 * q : 0.16 + 0.1 * q) * alpha);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'butt';
  }

  /**
   * Fast layer, drawn on every frame over the slow one: the signals running along the
   * synapses, and the neurons they light up. Cheap, and the only fast motion of the network.
   */
  drawFast(ctx: CanvasRenderingContext2D, P: Palette, t: number, alpha: number) {
    const dark = currentTheme() === 'dark';
    // light adds up on a dark background; on paper, colour is multiplied like ink
    const blend: GlobalCompositeOperation = dark ? 'lighter' : 'multiply';
    const neutralGlow = dark ? 0.6 : 0;
    const neutral = P.deco;
    const colorOf = (c: number) => (c ? P.hues[HUES[c - 1]] : neutral);

    for (const L of this.planes) {
      const { q, sx, sy, vis, lit, color, hub, edges, period, offset } = L;
      if (!L.view) continue;
      const { zS, depth, r0, r1 } = L.view;
      lit.fill(0);

      // signals: a short comet running along the synapse, then its target neuron lights up
      ctx.globalCompositeOperation = blend;
      const sw = Math.max(0.8, (1 + 0.9 * q) * zS);
      const headR = (7 + 7 * q) * zS;
      for (let e = 0, k = 0; e < edges.length; e += 2, k++) {
        const pe = period[k];
        if (!pe) continue;
        const i = edges[e];
        const j = edges[e + 1];
        if (!vis[i] || !vis[j]) continue;
        const u = (t / pe + offset[k]) % 1;
        if (u >= TRAVEL + FLASH) continue;
        const dx = sx[j] - sx[i];
        const dy = sy[j] - sy[i];
        const f = 1 - smoothstep(r0, r1, Math.hypot(dx, dy));
        if (f < 0.35) continue;
        if (u >= TRAVEL) {
          const fl = 1 - (u - TRAVEL) / FLASH;
          if (fl * f > lit[j]) lit[j] = fl * f;
          continue;
        }
        const p = u / TRAVEL;
        // ease in and out, so the signal seems to leave and land
        const s1 = p * p * (3 - 2 * p);
        const s0 = Math.max(0, s1 - 0.32);
        const hx = sx[i] + dx * s1;
        const hy = sy[i] + dy * s1;
        const tx = sx[i] + dx * s0;
        const ty = sy[i] + dy * s0;
        const col = colorOf(color[i] || color[j]);
        const env = Math.sin(Math.PI * p) ** 0.5 * f * alpha * depth;
        const g = ctx.createLinearGradient(tx, ty, hx, hy);
        g.addColorStop(0, rgba(col, 0));
        g.addColorStop(1, rgba(col, color[i] || color[j] ? 0.85 : 0.55));
        ctx.globalAlpha = Math.min(1, env);
        ctx.strokeStyle = g;
        ctx.lineWidth = sw;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        ctx.globalAlpha = Math.min(1, env * 0.7 * (dark || color[i] || color[j] ? 1 : 0));
        ctx.drawImage(glow(col), hx - headR, hy - headR, headR * 2, headR * 2);
      }

      // the neurons a signal just reached: a halo, and the core flaring up for a moment
      const halo = (12 + 12 * q) * zS;
      const dot = Math.max(1, (1.4 + 1.2 * q) * zS);
      const core = Math.max(1.8, (2.6 + 1.8 * q) * zS);
      for (let i = 0; i < L.n; i++) {
        if (!vis[i] || lit[i] < 0.02) continue;
        if (color[i] || dark) {
          const r = halo * (hub[i] ? 1.3 : 1) * (1 + 0.5 * lit[i]);
          ctx.globalCompositeOperation = blend;
          ctx.globalAlpha = Math.min(1, lit[i] * 0.75 * alpha * depth * (color[i] ? 1 : neutralGlow));
          ctx.drawImage(glow(colorOf(color[i])), sx[i] - r, sy[i] - r, r * 2, r * 2);
        }
        if (lit[i] < 0.05) continue;
        const r = (hub[i] ? core : dot) * (1 + 0.6 * lit[i]);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, lit[i] * 0.9 * alpha);
        ctx.fillStyle = dark ? '#ffffff' : colorOf(color[i]);
        ctx.beginPath();
        ctx.arc(sx[i], sy[i], r * 0.7, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
