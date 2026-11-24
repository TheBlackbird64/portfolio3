# Portfolio

Un portfolio en une seule page où l'on ne change pas de page : la caméra **voyage sur un grand canvas**
d'une section à l'autre. Chaque région du canvas a sa couleur (orange, violet, bleu, rouge) et des
rectangles abstraits flottent en profondeur dans deux coins opposés de chaque section.

> La première version (thème « plan / cartographie », règles, mini-carte) est conservée sur la branche `v1-carte`.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvrir http://127.0.0.1:5173

## Où modifier quoi

| Quoi | Fichier |
| --- | --- |
| Textes, projets, compétences, parcours, liens | `src/content.ts` (ce qui est marqué `PLACEHOLDER` est générique) |
| Images (logo, photo, captures) | `public/img/`, puis le chemin dans `src/content.ts` (ex. `'/img/photo.webp'`) |
| Position des sections sur le canvas, leur couleur (`hue`) et leurs voisins | `src/sheets/registry.ts` (`gx`/`gy` en largeurs/hauteurs d'écran, `links`) |
| Couleurs des thèmes sombre / clair | `src/styles/tokens.css` |
| Composition des rectangles du fond | `src/render/background.ts` (`cluster()`) |
| Réseaux du fond (densité, plans, intensité `NET_ALPHA`) | `src/render/network.ts` (`PLANES`, `PATCH`) |
| Contour animé (boîtes de texte en boucle, boutons au survol) | `src/fx/details.ts` (`LOOPED`, `ON_HOVER`) ; rythme dans `src/styles/base.css` (`@keyframes trace`) |
| Sélecteur de projets (bande qui balaie l'écran au scroll) : vitesse, épaisseur, inclinaison | `src/fx/picker.ts` (`SWEEP`, `BAND`, `SLANT`) |
| Mise en page des feuilles | `src/sheets/templates.ts` + `src/styles/sheets.css` |

## Organisation du code

- `src/app.ts` — la caméra : trajets (avec léger dézoom), vue d'ensemble, URLs, clavier / molette / tactile
- `src/core/geometry.ts` — placement des sections sur le canvas
- `src/core/nav.ts` — la navigation fixe, dont les flèches pointent toujours vers leur section
- `src/render/background.ts` — le fond : rectangles animés avec parallaxe, contours de la vue d'ensemble
- `src/render/network.ts` — les réseaux (points et liens) répartis sur tout le fond, sur plusieurs plans
- `src/sheets/` — gabarits HTML, schémas d'architecture SVG, coloration syntaxique
- `src/fx/` — animations d'apparition, contours animés, sélecteur de projets

## Raccourcis

`← ↑ → ↓` aller vers la section voisine (ou défiler dans un projet ; sur « Projets », `↑ ↓` changent de projet et `← →` / `Entrée` ouvrent celui affiché) · `M` vue d'ensemble · `0`–`7` aller à une section (les liens du type `/projets/planning#ia` font défiler jusqu'au passage visé) · `Échap` quitter la vue d'ensemble · `Espace` / `Page ↓` défiler

## Mise en ligne

```bash
npm run build
```

Le site final est dans `dist/`. Comme le site utilise de vraies URLs (`/projets/mini-shell`…), l'hébergeur doit renvoyer
toutes les routes vers `index.html` (règle de réécriture sur Netlify / Vercel, ou copie de `index.html` en `404.html` sur GitHub Pages).
