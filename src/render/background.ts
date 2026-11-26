import type { Geometry } from '../core/geometry';
import { currentTheme, FONT_MONO, getPalette } from '../core/theme';
import { clamp, pad, rng, smoothstep, type Cam } from '../core/util';
import type { Hue, SheetDef } from '../sheets/registry';
import { NET_ALPHA, NetworkField } from './network';

/*
 * Abstract background: a neural network spread over several far planes, plus slowly
 * static rectangles gathered in two opposite corners of every sheet (in that sheet's
 * colour) and along its margins. Every shape lives at its own depth, so camera moves
 * produce parallax.
 */

const enum Kind {
  Stroke,
  Fill,
  Solid,
  Gradient,
  Dots,
  Glow,
}

interface Deco {
  /** Sheet the shape belongs to (coordinates are relative to its anchor), or null for absolute world coordinates. */
  home: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Depth: < 1 behind (slower), > 1 in front (faster). */
  d: number;
  kind: Kind;
  hue: Hue | null;
  alpha: number;
  /**
   * Scroll (from the sheet's top) at which the shape sits exactly where it was laid out:
   * depth only shifts it as the camera moves away from there. Without it, far shapes at
   * the bottom of a tall sheet drift off screen by the time the reader gets there.
   */
  pivot: number;
  /** Direction pointing away from the cluster corner (for gradients). */
  ix: number;
  iy: number;
}

export interface DrawState {
  cam: Cam;
  geo: Geometry;
  sheets: SheetDef[];
  overview: boolean;
  hoverId: string | null;
  time: number;
  /** 0 when reduced motion is requested. */
  motion: number;
}

const snap8 = (v: number) => Math.round(v / 8) * 8;

function rgba(color: string, a: number) {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Blend of two #rrggbb colours (t = 0: a, 1: b). */
function mixHex(a: string, b: string, t: number) {
  const pa = a.match(/^#([0-9a-f]{6})$/i);
  const pb = b.match(/^#([0-9a-f]{6})$/i);
  if (!pa || !pb || t >= 1) return b;
  const na = parseInt(pa[1], 16);
  const nb = parseInt(pb[1], 16);
  const c = (s: number) => Math.round(((na >> s) & 255) + (((nb >> s) & 255) - ((na >> s) & 255)) * t);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}

/** Interval between two redraws of the network's slow layer while the camera is still (ms). */
const SLOW_LAYER_MS = 1000 / 10;

/** How long a sheet's shapes take to fade into a new colour (ms). */
const HUE_FADE = 600;

export class Background {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private dpr = 1;
  private w = 1;
  private h = 1;
  private decos: Deco[] = [];
  private field = new NetworkField();
  /** The network's slow layer (synapses, neurons), redrawn only when needed: see draw(). */
  private layer = document.createElement('canvas');
  private lctx = this.layer.getContext('2d')!;
  /** What the slow layer was last drawn with, to tell when it must be redrawn. */
  private layerKey = '';
  private layerAt = -Infinity;
  /** Global fade used by the intro. */
  intro = 0;
  /** The neural network can be switched off (button in the bar): it is the heaviest part. */
  network = true;
  /** Sheets whose shapes have taken another colour than their own (the project picker). */
  private hueSwap = new Map<string, { from: Hue; to: Hue; t0: number }>();

  constructor() {
    this.canvas.className = 'bg-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.layer.width = this.canvas.width;
    this.layer.height = this.canvas.height;
    this.layerKey = '';
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  /** Whether anything in the background moves on its own (else it needs no redraw while idle). */
  get animating() {
    if (this.network || this.intro < 1) return true;
    const now = performance.now();
    for (const sw of this.hueSwap.values()) if (now - sw.t0 < HUE_FADE) return true;
    return false;
  }

  /** Recolours a sheet's coloured shapes, fading from the colour they show now. */
  setHue(sheetId: string, hue: Hue, own: Hue) {
    const cur = this.hueSwap.get(sheetId);
    const from = cur ? cur.to : own;
    if (from === hue) return;
    this.hueSwap.set(sheetId, { from, to: hue, t0: performance.now() });
  }

  /* ------------------------------------------------------------ composition */

  build(geo: Geometry, sheets: SheetDef[]) {
    const out: Deco[] = [];
    const { sw, sh } = geo;
    const s = clamp(Math.min(sw / 1440, sh / 900), 0.5, 1.25);

    for (const def of sheets) {
      const g = geo.get(def.id);
      const rnd = rng(9173 + def.num * 7919);
      const top = -sh / 2;
      const bottom = g.maxScroll + sh / 2;
      // alternate the diagonal from one sheet to the next; pulled in a little from the
      // screen's very corners so the compositions are seen whole
      const cx = sw / 2 - Math.min(geo.margin * 0.35, 28);
      const corners: [number, number][] =
        def.num % 2 === 0
          ? [
              [cx, top + 12],
              [-cx, bottom - 12],
            ]
          : [
              [-cx, top + 12],
              [cx, bottom - 12],
            ];
      const band = { x: geo.margin, top: geo.insetTop, bottom: geo.insetBottom };
      for (const [cx, cy] of corners) this.cluster(out, def, cx, cy, -Math.sign(cx), cy < 0 ? 1 : -1, rnd, s, geo.compact, band, cy < 0 ? 0 : g.maxScroll);

      // tall sheets: a few small shapes in the side margins, so scrolling has depth too
      // (sparser on phones, whose sheets are much taller and margins much thinner)
      const stride = sh * (geo.compact ? 1.6 : 0.8);
      const steps = Math.floor(g.maxScroll / stride);
      for (let k = 1; k <= steps; k++) {
        const side = k % 2 ? 1 : -1;
        const y = top + k * stride + (rnd() - 0.5) * 160;
        const x = side * (sw / 2 - geo.margin * (0.3 + rnd() * 0.3));
        const base = { home: def.id, ix: -side, iy: 1, pivot: clamp(y, 0, g.maxScroll) };
        const sz = snap8(14 + rnd() * 18) || 8;
        out.push({ ...base, x: x - sz / 2, y, w: sz, h: sz, d: 1.25 + rnd() * 0.15, kind: Kind.Stroke, hue: null, alpha: 0.3 });
        out.push({ ...base, x: x + side * -18, y: y + sz + 14, w: 5, h: 5, d: 1.38, kind: Kind.Solid, hue: def.hue, alpha: 0.9 });
        if (rnd() < 0.5) out.push({ ...base, x: x + side * 10, y: y - 120, w: 1, h: snap8(60 + rnd() * 100), d: 1.12, kind: Kind.Fill, hue: null, alpha: 0.22 });
      }
    }

    this.field.build(geo, sheets, s);
    this.layerKey = '';

    // draw far shapes first
    this.decos = out.sort((a, b) => a.d - b.d);
  }

  private cluster(
    out: Deco[],
    def: SheetDef,
    cx: number,
    cy: number,
    ix: number,
    iy: number,
    rnd: () => number,
    s: number,
    compact: boolean,
    band: { x: number; top: number; bottom: number },
    pivot: number,
  ) {
    const R = (a: number, b: number) => a + (b - a) * rnd();
    const k = compact ? 0.6 : 1;
    const bandY = iy > 0 ? band.top : band.bottom;
    /**
     * px, py: distance of the rect's near corner from the cluster corner, measured inward.
     * `edge` shapes are kept inside the margins so they never sit on top of the text.
     */
    const add = (px: number, py: number, w: number, h: number, d: number, kind: Kind, hue: Hue | null, alpha: number, edge = false) => {
      const W = Math.max(1, snap8(w * s * k) || w);
      const H = Math.max(1, snap8(h * s * k) || h);
      let qx = px * s * k;
      let qy = py * s * k;
      if (edge && qx + W > band.x - 6 && qy + H > bandY - 6) {
        if (rnd() < 0.5) qx = R(-W * 0.3, Math.max(0, band.x - W - 10));
        else qy = R(-H * 0.3, Math.max(0, bandY - H - 10));
      }
      const nx = cx + ix * qx;
      const ny = cy + iy * qy;
      out.push({
        home: def.id,
        x: ix > 0 ? snap8(nx) : snap8(nx) - W,
        y: iy > 0 ? snap8(ny) : snap8(ny) - H,
        w: W,
        h: H,
        d,
        kind,
        hue,
        alpha,
        pivot,
        ix,
        iy,
      });
    };

    out.push({ home: def.id, x: cx, y: cy, w: R(340, 480) * s * k, h: 0, d: 0.7, kind: Kind.Glow, hue: def.hue, alpha: 0.14, pivot, ix, iy });
    // soft, large pieces may run under the content
    add(R(-90, -20), R(-90, -30), R(340, 460), R(190, 270), 0.78, Kind.Gradient, def.hue, R(0.3, 0.4));
    add(R(20, 70), R(30, 90), R(150, 240), R(110, 190), 0.88, Kind.Stroke, null, 0.22);
    add(R(-30, 30), R(120, 200), R(70, 140), R(50, 90), 0.95, Kind.Fill, def.hue, 0.22);
    // crisp pieces stay in the margins
    add(R(120, 260), R(10, 60), R(60, 110), R(40, 70), 1.0, Kind.Stroke, def.hue, 0.75, true);
    add(R(10, 50), R(150, 240), 64, 40, 1.06, Kind.Dots, null, 0.6, true);
    const sq = R(16, 34);
    add(R(30, 160), R(30, 160), sq, sq, 1.18, Kind.Solid, def.hue, 0.95, true);
    // small specks: fewer on phones, where the cluster is squeezed into a much smaller area
    const specks = compact ? 1 : 3;
    for (let i = 0; i < specks; i++) {
      const sz = R(10, 22);
      add(R(20, 280), R(20, 280), sz, sz, R(1.1, 1.3), Kind.Stroke, null, 0.5, true);
    }
    for (let i = 0; i < specks; i++) add(R(20, 300), R(20, 300), 5, 5, R(1.15, 1.4), Kind.Solid, rnd() < 0.5 ? def.hue : null, 0.85, true);
  }

  /* ----------------------------------------------------------------- draw */

  draw(st: DrawState) {
    const { ctx, w, h, dpr } = this;
    const P = getPalette();
    // Light theme = « paper »: glows, gradients and translucent colour fills are light
    // effects; drawn normally on white they turn into salmon stains. There they are
    // multiplied, like coloured ink, and a bit softer, so the paper keeps its colours.
    const light = currentTheme() === 'light';
    // on paper a pale tint reads as a stain: colour is laid on thicker, glows most of all
    const wash = light ? 1.5 : 1;
    const glowWash = light ? 2.4 : 1;
    const { cam, geo } = st;
    const z = cam.z;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pf = smoothstep(0.22, 0.75, z) * st.motion;
    const t = st.time * st.motion;
    const fade = this.intro * (st.overview ? 0.55 : 1);
    // the network planes only cover what the camera sees near zoom 1: hide them when zoomed far out
    const deepFade = smoothstep(0.3, 0.6, z);
    const anchors = new Map<string, { x: number; y: number }>();
    // colours of the sheets whose shapes are being (or have been) recoloured
    const now = performance.now();
    const swapped = new Map<string, string>();
    for (const [id, sw] of this.hueSwap) {
      const k = st.motion ? clamp((now - sw.t0) / HUE_FADE, 0, 1) : 1;
      swapped.set(id, mixHex(P.hues[sw.from], P.hues[sw.to], k * k * (3 - 2 * k)));
    }
    const slots = new Map<string, { x: number; y: number; w: number; h: number }>();
    for (const [id, g] of geo.map) {
      anchors.set(id, g.anchor);
      slots.set(id, g.slot);
    }

    // the network fills the background; rectangles only frame the sheets' corners and margins
    const netAlpha = fade * deepFade * NET_ALPHA * (light ? 1.3 : 1);
    if (netAlpha > 0.01 && this.network) {
      // The synapses are the heaviest thing to draw, and the neurons barely move: while the
      // camera holds still, their layer is redrawn 10 times a second only (every frame as
      // soon as anything else changes); the signals running along them stay smooth.
      const key = `${cam.x}|${cam.y}|${z}|${netAlpha.toFixed(3)}|${currentTheme()}`;
      const now = performance.now();
      if (key !== this.layerKey || now - this.layerAt >= SLOW_LAYER_MS) {
        this.layerKey = key;
        this.layerAt = now;
        const l = this.lctx;
        l.setTransform(dpr, 0, 0, dpr, 0, 0);
        l.clearRect(0, 0, w, h);
        this.field.drawSlow(l, w, h, cam, P, t, netAlpha);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.layer, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.field.drawFast(ctx, P, t, netAlpha);
    }
    for (const r of this.decos) {
      const d = 1 + (r.d - 1) * pf;
      const zE = Math.pow(z, d);
      let ox: number;
      let oy: number;
      let away = 0;
      if (r.home) {
        const A = anchors.get(r.home)!;
        ox = (A.x - cam.x) * z * d;
        oy = (A.y + r.pivot - cam.y) * z * d - r.pivot * zE;
        // a shape belongs to its own sheet: depth makes far shapes lag behind the camera,
        // which would drag a neighbour's shapes onto this screen, so they fade out there
        const slot = slots.get(r.home)!;
        const gx = Math.max(0, Math.abs(cam.x - (slot.x + slot.w / 2)) - slot.w / 2) / geo.sw;
        const gy = Math.max(0, slot.y - cam.y, cam.y - (slot.y + slot.h)) / geo.sh;
        away = smoothstep(0.05, 0.35, Math.max(gx, gy)) * pf;
      } else {
        ox = -cam.x * z * d;
        oy = -cam.y * z * d;
      }
      const x = w / 2 + ox + r.x * zE;
      const y = h / 2 + oy + r.y * zE;
      const color = r.hue ? ((r.home && swapped.get(r.home)) ?? P.hues[r.hue]) : P.deco;
      const soft = !r.hue ? 1 : r.kind === Kind.Glow ? glowWash : r.kind === Kind.Gradient || r.kind === Kind.Fill ? wash : 1;
      const a = Math.min(1, r.alpha * soft * fade * (1 - away));
      if (a < 0.004) continue;
      ctx.globalCompositeOperation = light && soft !== 1 ? 'multiply' : 'source-over';

      if (r.kind === Kind.Glow) {
        const rad = r.w * zE;
        if (x + rad < 0 || x - rad > w || y + rad < 0 || y - rad > h) continue;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, rgba(color, a));
        // on paper a linear fade leaves a visible edge: ease it out
        if (light) g.addColorStop(0.45, rgba(color, a * 0.4));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        continue;
      }

      const rw = Math.max(r.w * zE, r.w === 1 ? 1 : 0.5);
      const rh = Math.max(r.h * zE, r.h === 1 ? 1 : 0.5);
      if (x > w || y > h || x + rw < 0 || y + rh < 0) continue;

      switch (r.kind) {
        case Kind.Stroke: {
          ctx.globalAlpha = a;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(rw), Math.round(rh));
          break;
        }
        case Kind.Fill:
        case Kind.Solid: {
          ctx.globalAlpha = a;
          ctx.fillStyle = color;
          ctx.fillRect(x, y, rw, rh);
          break;
        }
        case Kind.Gradient: {
          const sx = r.ix > 0 ? x : x + rw;
          const sy = r.iy > 0 ? y : y + rh;
          const g = ctx.createLinearGradient(sx, sy, sx + r.ix * rw, sy + r.iy * rh);
          g.addColorStop(0, rgba(color, a));
          if (light) g.addColorStop(0.4, rgba(color, a * 0.45));
          g.addColorStop(1, rgba(color, 0));
          ctx.globalAlpha = 1;
          ctx.fillStyle = g;
          ctx.fillRect(x, y, rw, rh);
          break;
        }
        case Kind.Dots: {
          ctx.globalAlpha = a;
          ctx.fillStyle = color;
          const step = 12 * zE;
          if (step < 3) break;
          const ds = Math.max(1, 2 * zE);
          for (let i = 0; i * step <= rw; i++) for (let j = 0; j * step <= rh; j++) ctx.fillRect(x + i * step, y + j * step, ds, ds);
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // sheet outlines and names, only once zoomed out enough to need them
    const ov = 1 - smoothstep(0.32, 0.72, z);
    if (ov > 0.01) {
      const ox = w / 2 - cam.x * z;
      const oy = h / 2 - cam.y * z;
      ctx.font = `500 11px ${FONT_MONO}`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      for (const def of st.sheets) {
        const f = geo.get(def.id).frame;
        const x = Math.round(f.x * z + ox) + 0.5;
        const y = Math.round(f.y * z + oy) + 0.5;
        const fw = Math.round(f.w * z);
        const fh = Math.round(f.h * z);
        if (x > w || y > h || x + fw < 0 || y + fh < 0) continue;
        const hover = def.id === st.hoverId;
        const hue = P.hues[def.hue];
        ctx.globalAlpha = ov * this.intro;
        ctx.strokeStyle = hover ? hue : P.line3;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, fw, fh);
        if (hover) {
          ctx.fillStyle = rgba(hue, 0.08);
          ctx.fillRect(x, y, fw, fh);
        }
        ctx.fillStyle = hue;
        ctx.fillRect(x - 0.5, y - 0.5, 6, 6);
        ctx.fillStyle = hover ? P.ink : P.ink3;
        ctx.fillText(`${pad(def.num)}  ${def.title.toUpperCase()}`, x, y - 10);
      }
      ctx.globalAlpha = 1;
    }
  }
}
