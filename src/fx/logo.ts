import { gsap } from 'gsap';

/*
 * The GD monogram.
 *
 * A square, drawn from two opposite corners, is two L shapes. Turned by 45° they become
 * two chevrons, « < » and « > ». Pulled apart, each one takes a vertical bar as long as
 * the square's side, laid from one of its tips: « < » + a bar rising from its lower tip
 * reads G, « > » + a bar hanging from its upper tip reads D. G is D turned half a turn.
 *
 * Each letter is a single path, in the frame of the finished logo, its tips on x = 0:
 *   bar end → tip → outer corner → other tip
 * so the chevron is the stretch [S, 3S] of the path and the bar the stretch [0, S].
 */

const S = 100; // side of the square
const H = S / Math.SQRT2; // half its diagonal: the chevron's reach
const W = 9; // stroke width
const DX = 17; // how far each letter moves off the vertical axis

const D_PATH = `M0 ${(S - H).toFixed(2)}L0 ${-H.toFixed(2)}L${H.toFixed(2)} 0L0 ${H.toFixed(2)}`;
const G_PATH = `M0 ${(H - S).toFixed(2)}L0 ${H.toFixed(2)}L${-H.toFixed(2)} 0L0 ${-H.toFixed(2)}`;

/* miter at the square corners (ratio 1.41), bevel where the bar meets a tip (ratio 2.61) */
const STROKE = `fill="none" stroke="currentColor" stroke-width="${W}" stroke-linecap="square" stroke-miterlimit="2"`;

/** The finished logo, in the text colour. */
export function logoSvg(cls = 'logo') {
  const pad = W;
  const x = DX + H + pad;
  const y = H + pad;
  return `<svg class="${cls}" viewBox="${-x} ${-y} ${2 * x} ${2 * y}" aria-hidden="true">
    <path d="${G_PATH}" transform="translate(${-DX} 0)" ${STROKE}/>
    <path d="${D_PATH}" transform="translate(${DX} 0)" ${STROKE}/>
  </svg>`;
}

const HEAD = W * 1.7;
const HALO = W * 3.4;

function letter(cls: string, d: string) {
  return `<g class="${cls}">
    <path d="${d}" ${STROKE}/>
    <g class="intro__head">
      <rect x="${-HALO / 2}" y="${-HALO / 2}" width="${HALO}" height="${HALO}" fill="currentColor" opacity="0.18"/>
      <rect x="${-HEAD / 2}" y="${-HEAD / 2}" width="${HEAD}" height="${HEAD}" fill="currentColor"/>
    </g>
  </g>`;
}

export interface IntroOptions {
  /** Name shown under the monogram while it builds. */
  name: string;
  /**
   * Where things will be once the page is shown: the blocks of the interface, in screen
   * pixels (traced as a blueprint), and the element the monogram lands on (its own copy
   * of the logo on the home page, or the brand mark of the bar).
   */
  measure: () => { boxes: DOMRect[]; target: Element | null };
  /** The page starts to appear (and its own reveals to play) over its blueprint. */
  onReveal: () => void;
  /** The monogram has landed and the cover is gone. */
  onDone?: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** When the blueprint starts to trace itself (s). */
const BLUEPRINT_AT = 0.3;

/** One box of the blueprint: drawn like the logo's square, from two opposite corners. */
function blueprintBox(svg: SVGSVGElement, r: DOMRect, i: number) {
  const g = document.createElementNS(SVG_NS, 'g');
  const { left: x, top: y, right: x2, bottom: y2 } = r;
  const halves = [`M${x} ${y}H${x2}V${y2}`, `M${x2} ${y2}H${x}V${y}`].map((d) => {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('pathLength', '1');
    p.setAttribute('class', 'intro__bp-line');
    g.appendChild(p);
    return p;
  });
  // the corner of the page's blocks, in miniature, and the block's size, like a design tool
  const corner = document.createElementNS(SVG_NS, 'rect');
  corner.setAttribute('x', String(x - 3));
  corner.setAttribute('y', String(y - 3));
  corner.setAttribute('width', '6');
  corner.setAttribute('height', '6');
  corner.setAttribute('class', 'intro__bp-corner');
  const label = document.createElementNS(SVG_NS, 'text');
  label.setAttribute('x', String(x + 8));
  label.setAttribute('y', String(y - 7));
  label.setAttribute('class', 'intro__bp-label');
  label.textContent = `${String(i + 1).padStart(2, '0')} · ${Math.round(r.width)}×${Math.round(r.height)}`;
  g.append(corner, label);
  svg.appendChild(g);
  return { g, halves, corner, label };
}

/**
 * Plays the opening. The monogram builds in the middle of the screen: the square drawn from
 * two opposite corners, its turn, the split into G and D. Meanwhile the blueprint of the page
 * traces itself around it, each block drawn the same way as the square. Then the page shows
 * up over its blueprint and the monogram flies to its own place in it. Any key or click
 * skips ahead to the reveal.
 */
export function playIntro(host: HTMLElement, opts: IntroOptions) {
  const el = document.createElement('div');
  el.className = 'intro';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <div class="intro__cover"></div>
    <div class="intro__guides"><i class="intro__guide intro__guide--h"></i><i class="intro__guide intro__guide--v"></i></div>
    <svg class="intro__bp"></svg>
    <div class="intro__frame">
      <svg class="intro__logo" viewBox="-115 -115 230 230">
        <g class="intro__rot">${letter('intro__g', G_PATH)}${letter('intro__d', D_PATH)}</g>
      </svg>
      <p class="intro__name">${opts.name}</p>
    </div>`;
  host.appendChild(el);

  const q = <T extends Element = HTMLElement>(sel: string) => Array.from(el.querySelectorAll<T>(sel));
  const rot = el.querySelector<SVGGElement>('.intro__rot')!;
  const parts = (['g', 'd'] as const).map((k) => {
    const g = el.querySelector<SVGGElement>(`.intro__${k}`)!;
    const path = g.querySelector<SVGPathElement>('path')!;
    const head = g.querySelector<SVGGElement>('.intro__head')!;
    return { g, path, head, side: k === 'g' ? -1 : 1 };
  });
  const cover = el.querySelector<HTMLElement>('.intro__cover')!;
  const bp = el.querySelector<SVGSVGElement>('.intro__bp')!;
  const frame = el.querySelector<HTMLElement>('.intro__frame')!;
  const logo = el.querySelector<SVGSVGElement>('.intro__logo')!;
  const label = el.querySelector<HTMLElement>('.intro__name')!;
  const [guideH, guideV] = q('.intro__guide');

  /* p: square drawn · head: corner squares · rot: turn · dx: split · q: bars */
  const st = { p: 0, head: 0, rot: -45, dx: 0, q: 0 };
  const total = 3 * S;

  const render = () => {
    rot.setAttribute('transform', `rotate(${st.rot})`);
    for (const { g, path, head, side } of parts) {
      g.setAttribute('transform', `translate(${side * st.dx} 0)`);
      const from = S - S * st.q;
      const to = S + 2 * S * st.p;
      // one dash, shifted to start at `from` (a leading zero-length dash would leave a dot)
      path.setAttribute('stroke-dasharray', `${Math.max(to - from, 0.001)} ${total * 2}`);
      path.setAttribute('stroke-dashoffset', String(-from));
      path.style.visibility = to - from < 0.5 ? 'hidden' : '';
      const tip = path.getPointAtLength(to);
      // the heads keep square to the screen while the square is still upright
      head.setAttribute('transform', `translate(${tip.x} ${tip.y}) rotate(${-st.rot}) scale(${st.head})`);
      head.style.opacity = String(Math.min(st.head, 1));
    }
  };
  render();

  gsap.set(guideH, { scaleX: 0 });
  gsap.set(guideV, { scaleY: 0 });

  const tl = gsap.timeline({ onUpdate: render });

  // construction lines through the centre, slow to settle
  tl.to(guideH, { scaleX: 1, duration: 0.9, ease: 'power3.inOut' }, 0)
    .to(guideV, { scaleY: 1, duration: 0.9, ease: 'power3.inOut' }, 0.08);

  // the monogram
  tl.to(st, { head: 1, duration: 0.22, ease: 'back.out(2.4)' }, 0.05)
    .to(st, { p: 1, duration: 0.5, ease: 'power2.inOut' }, 0.12)
    .to(st, { head: 0, duration: 0.16, ease: 'power2.in' }, 0.58)
    .to(st, { rot: 0, duration: 0.42, ease: 'power3.inOut' }, 0.6)
    .to(st, { dx: DX, duration: 0.38, ease: 'power3.out' }, 0.98)
    .to(st, { q: 1, duration: 0.3, ease: 'power2.out' }, 1.06)
    .fromTo(label, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, 1.1);

  // the blueprint: measured once the layout has settled, then traced around the monogram
  tl.call(
    () => {
      const { boxes, target } = opts.measure();
      bp.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
      const t0 = BLUEPRINT_AT; // not tl.time(): a seek reports where it is going
      // nearest the centre first: the interface grows outwards from the monogram
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const sorted = [...boxes].sort(
        (a, b) => Math.hypot(a.x + a.width / 2 - cx, a.y + a.height / 2 - cy) - Math.hypot(b.x + b.width / 2 - cx, b.y + b.height / 2 - cy),
      );
      const items = sorted.map((r, i) => blueprintBox(bp, r, i));
      items.forEach(({ halves, corner, label: txt }, i) => {
        const t = t0 + i * 0.06;
        gsap.set(halves, { strokeDasharray: '1 1', strokeDashoffset: 1 });
        gsap.set([corner, txt], { opacity: 0 });
        tl.to(halves, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, t)
          .to(corner, { opacity: 1, duration: 0.01 }, t)
          .to(txt, { opacity: 1, duration: 0.3 }, t + 0.35);
      });
      // when the page shows up, the blueprint fades into it, block after block
      tl.to(items.map((it) => it.g), { opacity: 0, duration: 0.5, ease: 'power1.in', stagger: 0.04 }, 'reveal+=0.25');
      flight(target);
    },
    [],
    BLUEPRINT_AT,
  );

  tl.addLabel('reveal', 1.55)
    .call(opts.onReveal, [], 'reveal')
    .to(cover, { opacity: 0, duration: 0.6, ease: 'power2.inOut' }, 'reveal')
    .to(label, { opacity: 0, duration: 0.2 }, 'reveal')
    .to(guideH, { scaleX: 0, duration: 0.5, ease: 'power3.in' }, 'reveal')
    .to(guideV, { scaleY: 0, duration: 0.5, ease: 'power3.in' }, 'reveal');

  /* the monogram lands on its own copy in the page: same geometry, so match the scale of
     the two viewBoxes and the centres. A target without that geometry (the bar's mark)
     only gets the monogram shrinking onto it and fading out. */
  function flight(target: Element | null) {
    const from = logo.getBoundingClientRect();
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    if (!target) {
      tl.to(frame, { opacity: 0, scale: 0.9, duration: 0.4, ease: 'power2.in' }, 'reveal');
      return;
    }
    const to = target.getBoundingClientRect();
    const vb = (target as SVGSVGElement).viewBox?.baseVal;
    const scale = vb && vb.width ? to.width / vb.width / (from.width / 230) : to.width / from.width;
    tl.to(
      frame,
      {
        x: to.left + to.width / 2 - fx,
        y: to.top + to.height / 2 - fy,
        scale,
        duration: 0.85,
        ease: 'expo.inOut',
      },
      'reveal+=0.05',
    );
    if (!vb || !vb.width) tl.to(frame, { opacity: 0, duration: 0.2 }, '>-0.15');
  }

  tl.call(
    () => {
      el.remove();
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
      opts.onDone?.();
    },
    [],
    'reveal+=1.1',
  );

  function skip() {
    // without suppressing events, so the calls on the way still fire
    if (tl.time() < tl.labels.reveal) tl.seek('reveal', false);
  }
  window.addEventListener('keydown', skip);
  window.addEventListener('pointerdown', skip);
}
