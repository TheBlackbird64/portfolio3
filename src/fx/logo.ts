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

/* Scan bands that sweep the screen while the square turns: [top (vh), height (vmin), delay].
   They are white with a « difference » blend, so they invert whatever they cross. */
const BANDS: [number, number, number][] = [
  [21, 0.25, 0.1],
  [43.5, 13, 0],
  [49.6, 0.8, 0.14],
  [56, 4, 0.06],
  [64, 0.25, 0.2],
  [78, 1.6, 0.12],
];

/* Blocks that land around the monogram as it splits: [x, y (vmin from the centre), size (vmin)].
   Each is drawn like the page's corners: a wide faint block, a middle one, a small solid one. */
const BLOCKS: [number, number, number][] = [
  [-21, -15, 5],
  [19, 13, 6],
  [-31, 11, 3.5],
  [29, -10, 4],
];

/**
 * Plays the opening: construction lines, the square drawn from two corners, its turn under
 * the scan bands, the split into G and D among the blocks, then the cover leaves in columns.
 * `onReveal` fires as the columns start to move (the page should appear then), `onDone`
 * once the cover is gone. Any key or click skips ahead to the exit.
 */
export function playIntro(host: HTMLElement, name: string, onReveal: () => void, onDone?: () => void) {
  const cols = Math.round(Math.min(12, Math.max(5, window.innerWidth / 150)));
  const el = document.createElement('div');
  el.className = 'intro';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <div class="intro__cols">${'<i></i>'.repeat(cols)}</div>
    <div class="intro__guides"><i class="intro__guide intro__guide--h"></i><i class="intro__guide intro__guide--v"></i></div>
    <div class="intro__frame">
      <svg class="intro__logo" viewBox="-115 -115 230 230">
        <g class="intro__rot">${letter('intro__g', G_PATH)}${letter('intro__d', D_PATH)}</g>
      </svg>
      <p class="intro__name">${name}</p>
    </div>
    <div class="intro__fx">
      ${BANDS.map(([top, h]) => `<i class="intro__band" style="top:${top}vh;height:max(1px,${h}vmin)"></i>`).join('')}
      ${BLOCKS.map(
        ([x, y, s]) =>
          `<span class="intro__block" style="left:calc(50% + ${x}vmin);top:calc(50% + ${y}vmin);--s:${s}vmin"><i></i><i></i><i></i></span>`,
      ).join('')}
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
  const frame = el.querySelector<HTMLElement>('.intro__frame')!;
  const label = el.querySelector<HTMLElement>('.intro__name')!;
  const [guideH, guideV] = q('.intro__guide');
  const bands = q('.intro__band');
  const blocks = q('.intro__block');
  const columns = q('.intro__cols > i');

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

  gsap.set([guideH, ...bands], { scaleX: 0 });
  gsap.set(guideV, { scaleY: 0 });
  gsap.set(blocks, { scale: 0 });

  const tl = gsap.timeline({ onUpdate: render });

  // construction lines through the centre
  tl.to(guideH, { scaleX: 1, duration: 0.5, ease: 'expo.out' }, 0)
    .to(guideV, { scaleY: 1, duration: 0.5, ease: 'expo.out' }, 0.05);

  // the square, from two opposite corners
  tl.to(st, { head: 1, duration: 0.22, ease: 'back.out(2.4)' }, 0.05)
    .to(st, { p: 1, duration: 0.55, ease: 'power2.inOut' }, 0.15)
    .to(st, { head: 0, duration: 0.18, ease: 'power2.in' }, 0.66);

  // the turn, under the scan bands (they sweep in from one side and out by the other)
  tl.to(st, { rot: 0, duration: 0.45, ease: 'power3.inOut' }, 0.7);
  bands.forEach((b, i) => {
    const [, , d] = BANDS[i];
    const ltr = i % 2 === 0;
    const t = 0.6 + d;
    tl.set(b, { transformOrigin: ltr ? '0% 50%' : '100% 50%' }, t)
      .to(b, { scaleX: 1, duration: 0.22, ease: 'power3.in' }, t)
      .set(b, { transformOrigin: ltr ? '100% 50%' : '0% 50%' }, t + 0.22)
      .to(b, { scaleX: 0, duration: 0.26, ease: 'power3.out' }, t + 0.22);
  });

  // the split into G and D, with the blocks landing around in hard steps
  tl.to(st, { dx: DX, duration: 0.38, ease: 'power3.out' }, 1.05)
    .to(st, { q: 1, duration: 0.32, ease: 'power2.out' }, 1.15)
    .to(blocks, { scale: 1, duration: 0.24, ease: 'steps(3)', stagger: 0.06 }, 1.05)
    .to(blocks, { scaleY: 0, duration: 0.2, ease: 'steps(2)', stagger: 0.05 }, 1.6)
    .fromTo(label, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 1.3);

  // the exit: the lines pull back and the cover leaves in columns, from the centre out
  tl.addLabel('out', 2.05)
    .call(onReveal, [], 'out')
    .to(guideH, { scaleX: 0, duration: 0.35, ease: 'power3.in' }, 'out')
    .to(guideV, { scaleY: 0, duration: 0.35, ease: 'power3.in' }, 'out')
    .to(frame, { scale: 0.92, opacity: 0, duration: 0.35, ease: 'power2.in' }, 'out')
    .to(
      columns,
      {
        yPercent: (i: number) => (i % 2 ? 101 : -101),
        duration: 0.6,
        ease: 'power4.inOut',
        stagger: { each: 0.035, from: 'center' },
      },
      'out',
    )
    .call(() => {
      el.remove();
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
      onDone?.();
    });

  function skip() {
    // without suppressing events, so the reveal call at the label still fires
    if (tl.time() < tl.labels.out) tl.seek('out', false);
  }
  window.addEventListener('keydown', skip);
  window.addEventListener('pointerdown', skip);
}
