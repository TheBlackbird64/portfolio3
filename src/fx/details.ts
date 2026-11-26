/* -------------------------------------------------------------------- copy */

export function bindCopy(root: ParentNode) {
  root.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
    const label = btn.textContent;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy!);
        btn.textContent = 'Adresse copiée ✓';
      } catch {
        btn.textContent = btn.dataset.copy!;
      }
      btn.classList.add('is-done');
      window.setTimeout(() => {
        btn.textContent = label;
        btn.classList.remove('is-done');
      }, 1800);
    });
  });
}

/* ------------------------------------------------------------ outline trace */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Text boxes: two lines run round the box in opposite directions, the second a little
 * further out. Over one cycle the head goes all the way round, speeding up then slowing
 * down; the tail sets off after it (same easing) before the head is home, so the line
 * erases itself from behind. Driven from JS so it behaves the same in every browser.
 */
const LOOPED = '.home__intro, .code, .ia, .slide__card';
/** Buttons: the outline draws itself while hovered (or focused). */
const ON_HOVER = '.btn';

/** Share of the cycle the head takes to go round. */
const HEAD_END = 0.62;
/** When the tail sets off (share of the cycle): before the head is home. */
const TAIL_START = 0.28;

/** Slow start, fast middle, slow end (≈ cubic-bezier(0.65, 0, 0.35, 1)). */
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

interface Loop {
  rect: SVGRectElement;
  /** On screen (IntersectionObserver): only those are animated. */
  box: Box;
  /** +1: clockwise, -1: the other way round. */
  dir: 1 | -1;
  dur: number;
  phase: number;
}

interface Box {
  visible: boolean;
  /** The project selector stacks its slides: only the active one is seen. */
  slide: HTMLElement | null;
}

const loops: Loop[] = [];
let running = false;

const shown = (b: Box) => b.visible && (!b.slide || b.slide.classList.contains('is-active'));

/** Starts or stops the frame loop: nothing runs while no looping box is on screen. */
function wake() {
  if (!running && loops.some((l) => shown(l.box))) {
    running = true;
    requestAnimationFrame(tick);
  }
}

const observer =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver((entries) => {
        for (const e of entries) {
          const box = boxes.get(e.target);
          if (box) box.visible = e.isIntersecting;
        }
        wake();
      });
const boxes = new WeakMap<Element, Box>();

/** The lines move at 24 fps, like the background: every frame they change makes the
    browser recompose the whole window, which is what costs, not the maths. */
const LOOP_FRAME = 1000 / 24;
let nextAt = 0;

function tick(now: number) {
  const s = now / 1000;
  // skip this screen refresh; the carried-over remainder keeps 24 fps on average
  const draw = now >= nextAt;
  if (draw) {
    nextAt += LOOP_FRAME;
    // fell behind (first frame, or the tab was hidden): start again from now
    if (nextAt < now) nextAt = now + LOOP_FRAME;
  }
  let any = false;
  for (const l of loops) {
    if (!shown(l.box)) continue;
    any = true;
    if (!draw) continue;
    const t = ((s + l.phase) % l.dur) / l.dur;
    const head = easeInOut(clamp01(t / HEAD_END));
    const tail = easeInOut(clamp01((t - TAIL_START) / HEAD_END));
    l.rect.style.strokeDasharray = `${Math.max(head - tail, 0).toFixed(4)} 2`;
    l.rect.style.strokeDashoffset = (l.dir > 0 ? -tail : head - 1).toFixed(4);
  }
  // keep going while a box is on screen, even an inactive slide (it may become the
  // active one at any moment); with none on screen, stop until the observer wakes us
  if (any || loops.some((l) => l.box.visible)) requestAnimationFrame(tick);
  else running = false;
}

function traceSvg(cls: string) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const rect = document.createElementNS(SVG_NS, 'rect');
  for (const [k, v] of Object.entries({ x: '0', y: '0', width: '100%', height: '100%', pathLength: '1' })) rect.setAttribute(k, v);
  svg.append(rect);
  return svg;
}

function addTrace(el: HTMLElement, hover: boolean) {
  if (el.classList.contains('has-trace')) return;
  el.classList.add('has-trace', hover ? 'has-trace--hover' : 'has-trace--loop');
  if (hover) {
    el.append(traceSvg('trace'));
    return;
  }
  const inner = traceSvg('trace');
  const outer = traceSvg('trace trace--out');
  el.append(inner, outer);
  const box: Box = { visible: !observer, slide: el.closest<HTMLElement>('.slide') };
  boxes.set(el, box);
  observer?.observe(el);
  // every line has its own random pace and delay: the two lines of a box run out of step,
  // and no two boxes pulse together (the outer one runs the other way round)
  for (const [svg, dir] of [[inner, 1], [outer, -1]] as const) {
    const dur = 4.5 + Math.random() * 1.5;
    loops.push({ rect: svg.firstElementChild as SVGRectElement, box, dir, dur, phase: Math.random() * dur });
  }
}

/** Blocks without the moving lines: a small composition sits on their top-left corner. */
const CORNERED = '.home__photo, .home__logo, .skill-group, .soft .skill, .tl__card, .problems li';

function addCorner(el: HTMLElement) {
  if (el.querySelector(':scope > .corner')) return;
  const c = document.createElement('span');
  c.className = 'corner';
  c.setAttribute('aria-hidden', 'true');
  c.innerHTML = '<i></i><i></i><i></i>';
  el.append(c);
}

/* ----------------------------------------------------- looping css motion */

/** Small CSS animations that loop forever: paused while off screen. */
const PULSING = '.live__dot, .picker__hint-arrow';

const pulseObserver =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver((entries) => {
        for (const e of entries) e.target.classList.toggle('is-offscreen', !e.isIntersecting);
      });

export function addTraces(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLElement>(PULSING)) pulseObserver?.observe(el);
  for (const el of root.querySelectorAll<HTMLElement>(CORNERED)) addCorner(el);
  for (const el of root.querySelectorAll<HTMLElement>(LOOPED)) addTrace(el, false);
  for (const el of root.querySelectorAll<HTMLElement>(ON_HOVER)) addTrace(el, true);
  wake();
}
