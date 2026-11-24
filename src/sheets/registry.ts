import { projects, type Project } from '../content';

export type SheetKind = 'index' | 'projects' | 'project' | 'skills' | 'path' | 'contact';

/** Each region of the canvas has its own colour. */
export type Hue = 'orange' | 'blue' | 'violet' | 'red';

export interface SheetDef {
  id: string;
  num: number;
  path: string;
  kind: SheetKind;
  hue: Hue;
  /** Label used in the HUD, markers and the map. */
  title: string;
  /** Short descriptor shown next to the title. */
  sub: string;
  /**
   * Position of the sheet's slot on the canvas, in stage units
   * (1 = one stage width / height). Angles are intentionally irregular.
   */
  gx: number;
  gy: number;
  /** Neighbours: drawn as routes on the canvas and offered as edge markers. */
  links: string[];
  project?: Project;
}

const [p1, p2, p3] = projects;
const PROJECT_HUES: Hue[] = ['violet', 'blue', 'red'];

/*
 * The project selector sits right of the index. The project pages hang on either side
 * of it, one right, one left, and so on, going down in the selector's order.
 */
export const SHEETS: SheetDef[] = [
  { id: 'index', num: 0, path: '/', kind: 'index', hue: 'orange', title: 'Accueil', sub: 'Qui je suis', gx: 0, gy: 0, links: ['projets', 'parcours', 'competences'] },
  { id: 'projets', num: 1, path: '/projets', kind: 'projects', hue: 'violet', title: 'Projets', sub: 'Choisir un projet', gx: 2.9, gy: -0.1, links: ['index', p1.slug, p2.slug, p3.slug, 'contact'] },
  { id: p1.slug, num: 2, path: `/projets/${p1.slug}`, kind: 'project', hue: PROJECT_HUES[0], title: p1.name, sub: p1.kind, gx: 4.35, gy: -1.0, links: ['projets', p2.slug], project: p1 },
  { id: p2.slug, num: 3, path: `/projets/${p2.slug}`, kind: 'project', hue: PROJECT_HUES[1], title: p2.name, sub: p2.kind, gx: 1.45, gy: 0.8, links: ['projets', p3.slug], project: p2 },
  { id: p3.slug, num: 4, path: `/projets/${p3.slug}`, kind: 'project', hue: PROJECT_HUES[2], title: p3.name, sub: p3.kind, gx: 4.35, gy: 1.0, links: ['projets', 'contact'], project: p3 },
  { id: 'competences', num: 5, path: '/competences', kind: 'skills', hue: 'blue', title: 'Compétences', sub: 'Ce que je sais faire', gx: -1.42, gy: 1.36, links: ['index', 'parcours'] },
  { id: 'parcours', num: 6, path: '/parcours', kind: 'path', hue: 'red', title: 'Parcours', sub: 'Formation, alternance', gx: -1.56, gy: -1.3, links: ['index', 'competences'] },
  { id: 'contact', num: 7, path: '/contact', kind: 'contact', hue: 'orange', title: 'Contact', sub: 'M’écrire', gx: 5.8, gy: 0.3, links: ['projets', p3.slug] },
];

/** Sheets listed in the navigation (project pages are reached through the selector). */
export const NAV_SHEETS = SHEETS.filter((s) => s.kind !== 'project');
export const PROJECT_SHEETS = SHEETS.filter((s) => s.kind === 'project');

export const LAST_NUM = SHEETS.length - 1;

export const OVERVIEW_PATH = '/carte';

export function sheetFromPath(path: string): SheetDef | undefined {
  const clean = path.split('#')[0].replace(/\/+$/, '') || '/';
  return SHEETS.find((s) => s.path === clean);
}

export const sheetOfProject = (slug: string) => SHEETS.find((s) => s.kind === 'project' && s.id === slug);
