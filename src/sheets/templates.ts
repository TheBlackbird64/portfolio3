import { projects, site, skills, timeline, type Link, type Project, type ProjectSection, type Proof, type Skill, type Step, type StepType } from '../content';
import { ARROW, pad } from '../core/util';
import { diagramSvg } from './diagram';
import { highlight } from './highlight';
import { sheetOfProject, SHEETS, type Hue, type SheetDef } from './registry';

const head = (def: SheetDef, right = '') => `
<header class="sheet-head">
  <span class="sheet-head__num">${pad(def.num)}</span>
  <span class="sheet-head__title">${def.kind === 'project' ? `Projet — ${def.title}` : def.title}</span>
  <span class="sheet-head__right">${right}</span>
</header>`;

const live = (label: string) => `<span class="live"><span class="live__dot" aria-hidden="true"></span>${label}</span>`;

const nameLine = (word: string) =>
  `<span class="hero-name__line" aria-hidden="true"><span class="hero-name__mask">${[...word]
    .map((c) => `<span class="ch">${c}</span>`)
    .join('')}</span></span>`;

const sheetOf = (kind: SheetDef['kind']) => SHEETS.find((s) => s.kind === kind)!;

export const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const SECTION_LABELS: Record<ProjectSection, string> = {
  contexte: 'Contexte',
  demarche: 'Démarche',
  problemes: 'Problèmes & solutions',
  architecture: 'Architecture',
  code: 'Extrait de code',
  demo: 'Démo',
  ia: 'Utilisation de l’IA',
  bilan: 'Bilan',
};

/** « Fait à la main » / « Utilisation de l’IA » */
const madeTag = (p: Project) =>
  p.made === 'ia'
    ? `<span class="tag tag--ia" title="Une IA a servi d’assistant sur ce projet"><i aria-hidden="true"></i>Utilisation de l’IA</span>`
    : `<span class="tag tag--main" title="Aucune IA utilisée"><i aria-hidden="true"></i>Fait à la main</span>`;

/** Image, or an empty frame until there is one. */
const shot = (src: string | undefined, alt: string, cls = '') =>
  src
    ? `<figure class="shot ${cls}"><img src="${src}" alt="${alt}" loading="lazy" decoding="async" /></figure>`
    : `<figure class="shot shot--empty ${cls}" role="img" aria-label="${alt} — image à venir"><span>Image à venir</span></figure>`;

const extLinks = (links: Link[] | undefined, cls = 'btn') =>
  (links ?? [])
    .map((l) => `<a class="${cls}" href="${l.href}"${l.href.startsWith('/') ? '' : ' target="_blank" rel="noopener"'}>${l.label} ${ARROW}</a>`)
    .join('');

/* ------------------------------------------------------------------ index */

function indexSheet(def: SheetDef) {
  const picker = sheetOf('projects');
  const contact = sheetOf('contact');
  const logo = site.logo
    ? `<img src="${site.logo}" alt="" />`
    : `<span class="home__initials">${site.initials}</span><span class="home__logo-dot" aria-hidden="true"></span>`;
  const photo = site.photo
    ? `<img src="${site.photo}" alt="Portrait de ${site.firstName} ${site.lastName}" />`
    : `<span class="home__photo-label">Photo</span>`;

  return `
  ${head(def)}
  <div class="home">
    <div class="home__logo" data-reveal aria-hidden="true">${logo}</div>
    <h1 class="hero-name" data-hero-name aria-label="${site.firstName} ${site.lastName}">
      ${nameLine(site.firstName)} ${nameLine(site.lastName)}
    </h1>
    <figure class="home__photo" data-reveal><div class="home__photo-frame">${photo}</div></figure>
    <p class="home__role" data-reveal>${site.role}</p>
    <div class="home__intro" data-reveal>
      <div class="box__head"><span>À propos</span></div>
      <div class="home__text">${site.intro.map((t) => `<p>${t}</p>`).join('')}</div>
    </div>
    <aside class="home__side" aria-label="En bref" data-reveal>
      <div class="box__head"><span>En bref</span>${live('En alternance')}</div>
      <dl class="status">${site.facts.map((f) => `<div><dt>${f.label}</dt><dd>${f.value}</dd></div>`).join('')}</dl>
      <div class="status__cta home__cta">
        <a class="btn btn--accent" href="${picker.path}">Voir mes projets ${ARROW}</a>
        <a class="btn" href="${contact.path}">Me contacter</a>
      </div>
    </aside>
  </div>`;
}

/* --------------------------------------------------------------- projects */

const OUTLINE = `<svg class="trace" aria-hidden="true"><rect x="0" y="0" width="100%" height="100%" pathLength="1"/></svg>`;

/** One project per screen: scrolling swaps them under a sweeping band (see fx/picker.ts). */
function projectsSheet(def: SheetDef) {
  const items = SHEETS.filter((s) => s.kind === 'project');
  const slides = items
    .map((s, i) => {
      const p = s.project!;
      return `
      <article class="slide${i === 0 ? ' is-active' : ''}" data-slide="${i}" data-hue="${s.hue}" style="--accent: var(--${s.hue})"${i ? ' aria-hidden="true" inert' : ''}>
        <p class="kicker slide__kicker" data-redraw><span>${pad(i + 1)}</span>${p.kind}</p>
        <h2 class="slide__title" data-redraw>${p.name}</h2>
        <p class="slide__tagline" data-redraw>${p.short}</p>
        <p class="slide__meta" data-redraw>${madeTag(p)}</p>
        <div class="slide__card" data-redraw="card">
          ${shot(p.image, p.name, 'slide__shot')}
          <dl class="status">
            <div><dt>Cadre</dt><dd>${p.frame}</dd></div>
            <div><dt>Année</dt><dd>${p.year} · ${p.duration}</dd></div>
            <div><dt>Stack</dt><dd>${p.stack.join(' · ')}</dd></div>
          </dl>
          <div class="status__cta"><a class="btn btn--accent" href="${s.path}">Voir le projet ${ARROW}</a></div>
          ${OUTLINE}
        </div>
      </article>`;
    })
    .join('');
  const index = items
    .map(
      (s, i) =>
        `<li><button type="button" data-pick="${i}" style="--accent: var(--${s.hue})"${i === 0 ? ' aria-current="true"' : ''}><span>${pad(i + 1)}</span>${s.title}</button></li>`,
    )
    .join('');

  return `
  ${head(def, `<span class="picker__hint">Défilez <span class="picker__hint-arrow" aria-hidden="true">↓</span></span><span data-picker-count>01 / ${pad(items.length)}</span>`)}
  <div class="picker" data-picker>
    <div class="picker__stage">${slides}</div>
    <div class="picker__foot">
      <ol class="picker__index" aria-label="Projets">${index}</ol>
    </div>
    <div class="picker__band" aria-hidden="true"></div>
  </div>`;
}

/* ---------------------------------------------------------------- project */

/** Skills whose proofs point to this project. */
const skillsOf = (slug: string) =>
  [...skills.hard.flatMap((g) => g.items), ...skills.soft].filter((s) => s.proofs?.some((p) => p.project === slug));

function projectSheet(def: SheetDef) {
  const p = def.project!;
  const picker = sheetOf('projects');
  const skillsPage = sheetOf('skills');
  const after = SHEETS[def.num + 1];
  const next = after?.kind === 'project' ? after : sheetOf('contact');

  const blocks: [ProjectSection, string, string?][] = [];

  if (p.context?.length) blocks.push(['contexte', p.context.map((t) => `<p data-reveal>${t}</p>`).join('')]);

  if (p.phases?.length)
    blocks.push([
      'demarche',
      `<ol class="phases" style="--n: ${p.phases.length}">${p.phases
        .map((ph, i) => `<li data-reveal><span class="phases__n">${pad(i + 1)}</span><h4>${ph.name}</h4><p>${ph.text}</p></li>`)
        .join('')}</ol>`,
    ]);

  if (p.problems?.length)
    blocks.push([
      'problemes',
      `<ol class="problems">${p.problems
        .map(
          (pb, i) => `
          <li data-reveal>
            <div class="problems__col"><span class="problems__tag">Problème ${pad(i + 1)}</span><p>${pb.problem}</p></div>
            <span class="problems__arrow" aria-hidden="true">${ARROW}</span>
            <div class="problems__col problems__col--fix"><span class="problems__tag">Résolution</span><p>${pb.solution}</p></div>
          </li>`,
        )
        .join('')}</ol>`,
    ]);

  if (p.architecture) {
    const a = p.architecture;
    blocks.push([
      'architecture',
      `<p data-reveal>${a.intro}</p>
       <figure class="diagram" data-hscroll data-reveal="draw">${diagramSvg(a.diagram, def.id)}</figure>
       ${a.notes?.length ? `<ol class="notes">${a.notes.map((n, i) => `<li data-reveal><span>${i + 1}</span>${n}</li>`).join('')}</ol>` : ''}`,
    ]);
  }

  if (p.code)
    blocks.push([
      'code',
      `<figure class="code" data-reveal>
         <figcaption class="code__head"><span class="code__file">${p.code.file}</span><span class="code__lang">${p.code.lang}</span></figcaption>
         <pre class="code__pre" data-hscroll><code>${highlight(p.code.source, p.code.lang)}</code></pre>
       </figure>
       <p class="code__caption" data-reveal>${p.code.caption}</p>`,
    ]);

  if (p.demo) {
    const d = p.demo;
    const media = d.video
      ? `<figure class="shot"><video src="${d.video}" controls preload="metadata" playsinline></video></figure>`
      : d.image
        ? shot(d.image, `Démo — ${p.name}`)
        : '';
    blocks.push([
      'demo',
      `<p data-reveal>${d.text}</p>${media ? `<div data-reveal>${media}</div>` : ''}${d.links?.length ? `<div class="case__links" data-reveal>${extLinks(d.links, 'btn btn--accent')}</div>` : ''}`,
    ]);
  }

  blocks.push([
    'ia',
    `<div class="ia" data-reveal>
       <div class="box__head"><span>Transparence</span>${madeTag(p)}</div>
       <p class="ia__summary">${p.ai.summary}</p>
       ${p.ai.uses?.length ? `<dl class="ia__uses">${p.ai.uses.map((u) => `<div><dt>${u.label}</dt><dd>${u.text}</dd></div>`).join('')}</dl>` : ''}
     </div>`,
  ]);

  if (p.retro) blocks.push(['bilan', `<p class="retro" data-reveal="lines">${p.retro}</p>`]);

  const used = skillsOf(p.slug);

  return `
  ${head(def, `${p.year} · ${p.duration}`)}
  <div class="proj-hero">
    <p class="kicker" data-reveal>${p.kind}</p>
    <h2 class="proj-title">${p.name}</h2>
    <div class="proj-hero__main">
      <div class="proj-hero__tags" data-reveal>${madeTag(p)}<span class="chip">${p.frame}</span></div>
      <p class="proj-tagline" data-reveal="lines">${p.description}</p>
      ${p.links?.length ? `<div class="proj-hero__links" data-reveal>${extLinks(p.links)}</div>` : ''}
    </div>
    <div class="proj-hero__side" data-reveal>${shot(p.image, p.name)}</div>
  </div>
  <dl class="specs" data-reveal>
    <div><dt>Rôle</dt><dd>${p.role}</dd></div>
    <div><dt>Année</dt><dd>${p.year}</dd></div>
    <div><dt>Durée</dt><dd>${p.duration}</dd></div>
    <div><dt>Équipe</dt><dd>${p.team}</dd></div>
    <div class="specs__wide"><dt>Stack</dt><dd>${p.stack.map((s) => `<span class="chip">${s}</span>`).join('')}</dd></div>
    ${
      used.length
        ? `<div class="specs__wide"><dt>Compétences</dt><dd>${used
            .map((s) => `<a class="chip chip--link" href="${skillsPage.path}#${skillAnchor(s)}">${s.name}</a>`)
            .join('')}</dd></div>`
        : ''
    }
  </dl>

  ${blocks
    .map(
      ([id, body], i) => `
  <section class="case" data-anchor="${id}">
    <h3 class="case__label" data-reveal><span>${pad(i + 1)}</span>${SECTION_LABELS[id]}</h3>
    <div class="case__body">${body}</div>
  </section>`,
    )
    .join('')}

  <div class="next" data-reveal>
    <a class="btn" href="${picker.path}">Tous les projets</a>
    <a class="btn btn--accent" href="${next.path}" style="--accent: var(--${next.hue})">${next.kind === 'project' ? 'Projet suivant' : 'Ensuite'} : ${next.title} ${ARROW}</a>
  </div>`;
}

/* ----------------------------------------------------------------- skills */

const skillAnchor = (s: Skill) => `skill-${slugify(s.name)}`;

function proofLink(pr: Proof) {
  const def = sheetOfProject(pr.project);
  const p = projects.find((x) => x.slug === pr.project);
  if (!def || !p) return '';
  const href = pr.section ? `${def.path}#${pr.section}` : def.path;
  return `<a class="proof" href="${href}" style="--accent: var(--${def.hue})"><b>${p.name}</b>${pr.section ? `<span>${SECTION_LABELS[pr.section]}</span>` : ''}${ARROW}</a>`;
}

const skillItem = (s: Skill, attrs = '') => `
  <li class="skill" data-anchor="${skillAnchor(s)}"${attrs}>
    <h4 class="skill__name">${s.name}</h4>
    <p class="skill__text">${s.text}</p>
    ${s.proofs?.length ? `<div class="skill__proofs">${s.proofs.map(proofLink).join('')}</div>` : ''}
  </li>`;

function skillsSheet(def: SheetDef) {
  const groups = skills.hard
    .map(
      (g) => `
      <section class="skill-group" data-reveal>
        <div class="box__head"><span>${g.group}</span><span>${pad(g.items.length)}</span></div>
        <ul>${g.items.map((s) => skillItem(s)).join('')}</ul>
      </section>`,
    )
    .join('');

  return `
  ${head(def)}
  <div class="skills-page">
    <div class="page-intro">
      <h2 class="display">Compétences</h2>
      <p class="statement" data-reveal="lines">Chaque compétence renvoie <em>au projet qui la prouve.</em></p>
    </div>
    <div class="page-label" data-reveal><span>A</span>Compétences techniques</div>
    <div class="skill-groups">${groups}</div>
    <div class="page-label" data-reveal><span>B</span>Compétences humaines</div>
    <ul class="soft">${skills.soft.map((s) => skillItem(s, ' data-reveal')).join('')}</ul>
  </div>`;
}

/* ------------------------------------------------------------------- path */

const TYPES: Record<StepType, { label: string; hue: Hue }> = {
  formation: { label: 'Formation', hue: 'blue' },
  alternance: { label: 'Alternance', hue: 'orange' },
  projet: { label: 'Projet', hue: 'violet' },
  diplome: { label: 'Diplôme', hue: 'red' },
};

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const ym = (d: string) => {
  const [y, m] = d.split('-').map(Number);
  return { y, m: m || 1, hasMonth: !!m };
};

const fmtDate = (d: string) => {
  const { y, m, hasMonth } = ym(d);
  return hasMonth ? `${MONTHS[m - 1]} ${y}` : String(y);
};

/** « 2 ans 9 mois » */
function span(start: string, end: string | null) {
  const a = ym(start);
  const now = new Date();
  const b = end ? ym(end) : { y: now.getFullYear(), m: now.getMonth() + 1 };
  const months = Math.max(1, (b.y - a.y) * 12 + (b.m - a.m) + (end ? 1 : 0));
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} an${y > 1 ? 's' : ''}` : '', m ? `${m} mois` : ''].filter(Boolean).join(' ');
}

const isFuture = (d: string) => {
  const { y, m } = ym(d);
  const now = new Date();
  return y > now.getFullYear() || (y === now.getFullYear() && m > now.getMonth() + 1);
};

function stepItem(s: Step) {
  const t = TYPES[s.type];
  const ranged = s.end !== undefined;
  const ongoing = s.end === null;
  const future = isFuture(s.start);
  const proj = s.project ? sheetOfProject(s.project) : undefined;
  return `
  <li class="tl__item${future ? ' tl__item--future' : ''}" data-reveal style="--tc: var(--${t.hue})">
    <div class="tl__date">
      <span>${fmtDate(s.start)}</span>
      ${ranged ? `<span class="tl__end">→ ${ongoing ? 'aujourd’hui' : fmtDate(s.end!)}</span><span class="tl__span">${span(s.start, s.end ?? null)}</span>` : ''}
    </div>
    <div class="tl__mark" aria-hidden="true"><i></i><b></b></div>
    <article class="tl__card${ranged ? ' tl__card--range' : ''}">
      <p class="tl__type"><span>${t.label}</span>${ongoing ? live('En cours') : future ? '<span class="tl__soon">À venir</span>' : ''}</p>
      <h3>${s.title}</h3>
      ${s.place ? `<p class="tl__place">${s.place}</p>` : ''}
      ${s.text ? `<p class="tl__text">${s.text}</p>` : ''}
      ${proj ? `<a class="proof" href="${proj.path}" style="--accent: var(--${proj.hue})"><b>Voir le projet</b>${ARROW}</a>` : ''}
    </article>
  </li>`;
}

function pathSheet(def: SheetDef) {
  const steps = [...timeline].sort((a, b) => a.start.localeCompare(b.start));
  const legend = (Object.keys(TYPES) as StepType[])
    .map((k) => `<li style="--tc: var(--${TYPES[k].hue})"><i aria-hidden="true"></i>${TYPES[k].label}</li>`)
    .join('');
  return `
  ${head(def)}
  <div class="path">
    <div class="page-intro">
      <h2 class="display">Parcours</h2>
      <p class="statement" data-reveal="lines">Formation, alternance, projets : <em>le chemin jusqu’ici.</em></p>
      <ul class="tl-legend" data-reveal>${legend}</ul>
    </div>
    <ol class="tl">${steps.map(stepItem).join('')}</ol>
  </div>`;
}

/* ---------------------------------------------------------------- contact */

function contactSheet(def: SheetDef) {
  return `
  ${head(def)}
  <div class="contact">
    <h2 class="display display--xl">Contact</h2>
    <p class="statement" data-reveal="lines">Une question, un projet, une opportunité ? <em>Écrivez-moi.</em></p>
    <div class="contact__grid">
      <div class="contact__col" data-reveal>
        <div class="label">Écrire</div>
        <a class="mail" href="mailto:${site.email}">${site.email}</a>
        <button type="button" class="btn btn--ghost btn--sm" data-copy="${site.email}">Copier l’adresse</button>
      </div>
      <div class="contact__col" data-reveal>
        <div class="label">Ailleurs</div>
        <ul class="links">${site.links
          .map((l) => `<li><a href="${l.href}" target="_blank" rel="noopener"><span>${l.label}</span><span class="links__handle">${l.handle}</span>${ARROW}</a></li>`)
          .join('')}</ul>
      </div>
      <div class="contact__col" data-reveal>
        <div class="label">Recherche</div>
        <p class="avail">${live('En alternance')}</p>
        <p class="avail__meta">${site.seeking}</p>
        <a class="back" href="/"><span class="back__arrow">${ARROW}</span>Retour à l’accueil</a>
      </div>
    </div>
  </div>`;
}

const BUILDERS = { index: indexSheet, projects: projectsSheet, project: projectSheet, skills: skillsSheet, path: pathSheet, contact: contactSheet };

export function buildSheet(def: SheetDef): HTMLElement {
  const el = document.createElement('section');
  el.className = `sheet sheet--${def.kind}`;
  el.id = `sheet-${def.id}`;
  el.dataset.sheet = def.id;
  el.style.setProperty('--accent', `var(--${def.hue})`);
  el.setAttribute('aria-label', `${pad(def.num)} — ${def.title}`);
  el.innerHTML = `<div class="sheet__inner">${BUILDERS[def.kind](def)}</div>`;
  return el;
}
