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

/** Text boxes: the outline draws itself, holds, then erases, in a loop. */
const LOOPED = '.home__intro, .code, .ia, .skill-group';
/** Buttons: same animation, but only while hovered (or focused). */
const ON_HOVER = '.btn';

function addTrace(el: HTMLElement, hover: boolean) {
  if (el.classList.contains('has-trace')) return;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'trace');
  svg.setAttribute('aria-hidden', 'true');
  const rect = document.createElementNS(SVG_NS, 'rect');
  for (const [k, v] of Object.entries({ x: '0', y: '0', width: '100%', height: '100%', pathLength: '1' })) rect.setAttribute(k, v);
  svg.append(rect);
  if (!hover) {
    // each box has its own pace and phase so they never pulse together
    const dur = 3.5 + Math.random() * 1.5;
    svg.style.setProperty('--trace-dur', `${dur.toFixed(2)}s`);
    svg.style.setProperty('--trace-delay', `${(-Math.random() * dur).toFixed(2)}s`);
  }
  el.classList.add('has-trace', hover ? 'has-trace--hover' : 'has-trace--loop');
  el.append(svg);
}

export function addTraces(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLElement>(LOOPED)) addTrace(el, false);
  for (const el of root.querySelectorAll<HTMLElement>(ON_HOVER)) addTrace(el, true);
}
