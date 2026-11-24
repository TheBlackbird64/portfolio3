import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { reducedMotion } from '../core/util';

gsap.registerPlugin(SplitText);

function drawSvg(el: HTMLElement, delay: number) {
  gsap.set(el, { opacity: 1 });
  const strokes = Array.from(el.querySelectorAll<SVGGeometryElement>('[data-draw]'));
  const boxes = strokes.filter((s) => s.tagName === 'rect');
  const edges = strokes.filter((s) => s.tagName === 'path');
  for (const s of strokes) {
    const len = s.getTotalLength();
    s.style.strokeDasharray = `${len}`;
    s.style.strokeDashoffset = `${len}`;
  }
  const tl = gsap.timeline({ delay });
  tl.to(boxes, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut', stagger: 0.06, clearProps: 'strokeDasharray,strokeDashoffset' });
  tl.from(el.querySelectorAll('.dg-node text, .dg-store, .dg-core-mark'), { opacity: 0, duration: 0.5, stagger: 0.02 }, 0.35);
  tl.to(edges, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut', stagger: 0.08, clearProps: 'strokeDasharray,strokeDashoffset' }, 0.5);
  tl.from(el.querySelectorAll('.dg-pkt, .dg-arrow'), { opacity: 0, duration: 0.6 }, '-=0.3');
}

function lines(el: HTMLElement, delay: number) {
  gsap.set(el, { opacity: 1 });
  const split = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'split-line' });
  gsap.from(split.lines, {
    yPercent: 110,
    duration: 1.1,
    ease: 'expo.out',
    stagger: 0.09,
    delay,
    onComplete: () => split.revert(),
  });
}

/** Reveals one element according to its data-reveal flavour. Idempotent. */
export function reveal(el: HTMLElement, delay = 0) {
  if (el.classList.contains('is-in')) return;
  el.classList.add('is-in');
  if (reducedMotion.matches) return;
  switch (el.dataset.reveal) {
    case 'lines':
      lines(el, delay);
      break;
    case 'draw':
      drawSvg(el, delay);
      break;
    default:
      gsap.fromTo(el, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', delay, clearProps: 'transform,opacity' });
  }
}

export function revealHeroName(el: HTMLElement, delay = 0) {
  if (el.classList.contains('is-in')) return;
  el.classList.add('is-in');
  if (reducedMotion.matches) return;
  gsap.fromTo(
    el.querySelectorAll('.ch'),
    { yPercent: 160 },
    { yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: 0.045, delay },
  );
}
