/*
 * Tout le contenu du site est ici.
 *
 * Ce qui est marqué « PLACEHOLDER » est générique : remplace-le par tes vraies infos.
 * Le texte accepte <em>…</em> pour les passages en serif italique.
 *
 * Images : dépose-les dans `public/img/` et indique le chemin sous la forme '/img/mon-image.webp'.
 * Tant qu'une image n'est pas renseignée, un cadre « à venir » la remplace.
 */

/* ===================================================================== site */

export const site = {
  firstName: 'Gabriel',
  lastName: 'Dunogué',
  initials: 'GD',
  role: 'Développeur de logiciels',
  /** Logo (facultatif) : sinon, les initiales dans un carré. */
  logo: '' as string,
  /** Photo (facultative) : sinon, un cadre « photo à venir ». */
  photo: '' as string,
  intro: [
    'Passionné d’informatique et de sciences, je suis étudiant en BUT Informatique et développeur en alternance. Curieux de nature, j’aime explorer de nouvelles technologies, comprendre les systèmes dans leur profondeur et transformer des idées en <em>projets concrets.</em>',
    'Du développement logiciel aux systèmes bas niveau, en passant par le web et les réseaux, je prends plaisir à apprendre, expérimenter et relever de nouveaux défis techniques.',
  ],
  /** Quelques repères affichés sous la présentation. PLACEHOLDER */
  facts: [
    { label: 'Formation', value: 'BUT Informatique' },
    { label: 'Rythme', value: 'Alternance' },
    { label: 'Basé à', value: 'Ville, France' },
  ],
  // PLACEHOLDER
  email: 'prenom.nom@exemple.fr',
  /** Ce que tu cherches (page Contact). PLACEHOLDER */
  seeking: 'Poste de développeur à l’issue de l’alternance',
  links: [
    // PLACEHOLDER
    { label: 'GitHub', handle: '@pseudo', href: 'https://github.com/' },
    { label: 'LinkedIn', handle: '/in/pseudo', href: 'https://www.linkedin.com/' },
    { label: 'CV', handle: 'PDF · 1 page', href: '/cv.pdf' },
  ],
};

/* ================================================================= projets */

export interface DiagramNode {
  id: string;
  label: string;
  sub?: string;
  col: number;
  row: number;
  kind?: 'client' | 'service' | 'store' | 'core';
}

export interface DiagramEdge {
  from: string;
  to: string;
}

export interface Diagram {
  cols: number;
  rows: number;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export type CodeLang = 'c' | 'ts' | 'python' | 'java' | 'go' | 'rust' | 'kotlin';

export interface Link {
  label: string;
  href: string;
}

export interface Project {
  slug: string;
  name: string;
  /** Type de projet, en quelques mots. */
  kind: string;
  /** « ia » : réalisé avec l’aide d’une IA · « main » : fait à la main. */
  made: 'ia' | 'main';
  /** Description courte (page Projets). */
  short: string;
  /** Description plus complète (en tête de la page du projet). */
  description: string;
  image?: string;
  year: string;
  duration: string;
  team: string;
  role: string;
  /** École, entreprise, perso… */
  frame: string;
  stack: string[];
  /** Démo, code source… (facultatif) */
  links?: Link[];

  /* --- preuve de compétences : chaque bloc est facultatif, à adapter au cas par cas --- */
  context?: string[];
  /** Les grandes étapes : conception, architecture, programmation, tests, déploiement… */
  phases?: { name: string; text: string }[];
  problems?: { problem: string; solution: string }[];
  architecture?: { intro: string; diagram: Diagram; notes?: string[] };
  code?: { file: string; lang: CodeLang; caption: string; source: string };
  demo?: { text: string; image?: string; video?: string; links?: Link[] };
  /** Comment l’IA a été utilisée (ou pourquoi elle ne l’a pas été). */
  ai: { summary: string; uses?: { label: string; text: string }[] };
  retro?: string;
}

export const projects: Project[] = [
  // PLACEHOLDER — projet d'exemple
  {
    slug: 'mini-shell',
    name: 'Mini-shell',
    kind: 'Interpréteur de commandes Unix',
    made: 'main',
    short: 'Un shell en C qui gère pipes, redirections et processus en arrière-plan, écrit sans bibliothèque externe.',
    description:
      'Un interpréteur de commandes écrit en C, au plus près du système : lecture de la ligne, découpage, création des processus, branchement des tubes et des redirections. L’objectif : comprendre <em>ce qui se passe vraiment</em> quand on tape une commande.',
    year: '2025',
    duration: '6 semaines',
    team: 'Seul',
    role: 'Conception & développement',
    frame: 'Projet universitaire',
    stack: ['C', 'POSIX', 'Make', 'Valgrind'],
    links: [{ label: 'Code source', href: 'https://github.com/' }],
    context: [
      'Projet du module « Systèmes » de BUT Informatique. Le sujet imposait un shell capable d’exécuter des commandes simples ; je l’ai étendu aux pipes multiples, aux redirections et aux tâches en arrière-plan.',
      'Contrainte : n’utiliser que les appels système POSIX, et aucune fuite mémoire à la fin de l’exécution.',
    ],
    phases: [
      { name: 'Conception', text: 'Grammaire minimale des commandes, découpage en jetons, structure de données d’une ligne (commandes, tubes, redirections).' },
      { name: 'Programmation', text: 'Analyseur, puis exécution : fork / execvp, dup2 pour les redirections, une paire de descripteurs par tube.' },
      { name: 'Tests', text: 'Scripts comparant la sortie du mini-shell à celle de bash sur une cinquantaine de commandes ; Valgrind à chaque étape.' },
    ],
    problems: [
      {
        problem: 'Avec plusieurs pipes, certaines commandes ne se terminaient jamais.',
        solution: 'Des descripteurs restaient ouverts dans le processus parent : le lecteur n’atteignait jamais la fin du flux. Fermeture systématique de chaque extrémité inutile après chaque fork.',
      },
      {
        problem: 'Les processus en arrière-plan devenaient des zombies.',
        solution: 'Un gestionnaire de SIGCHLD qui récupère les enfants terminés avec waitpid(-1, …, WNOHANG).',
      },
    ],
    code: {
      file: 'src/exec.c',
      lang: 'c',
      caption: 'Brancher les tubes : chaque commande lit le précédent et écrit dans le suivant.',
      source: `// Exécute une suite de commandes reliées par des tubes.
int run_pipeline(struct cmd *cmds, int n) {
    int prev = -1;
    for (int i = 0; i < n; i++) {
        int fd[2];
        if (i < n - 1 && pipe(fd) < 0) return -1;

        pid_t pid = fork();
        if (pid == 0) {
            if (prev != -1) { dup2(prev, STDIN_FILENO); close(prev); }
            if (i < n - 1) { dup2(fd[1], STDOUT_FILENO); close(fd[0]); close(fd[1]); }
            apply_redirections(&cmds[i]);
            execvp(cmds[i].argv[0], cmds[i].argv);
            perror(cmds[i].argv[0]);
            _exit(127);
        }
        if (prev != -1) close(prev);
        if (i < n - 1) { close(fd[1]); prev = fd[0]; }
    }
    while (wait(NULL) > 0) {}
    return 0;
}`,
    },
    ai: {
      summary: 'Aucune IA : le but du projet était justement de tout comprendre et de tout écrire soi-même.',
    },
    retro: 'J’ai appris davantage sur Unix en six semaines de bugs de descripteurs <em>qu’en un an de cours.</em>',
  },

  // PLACEHOLDER — projet d'exemple
  {
    slug: 'planning',
    name: 'Planning',
    kind: 'Application web de gestion d’équipe',
    made: 'ia',
    short: 'Une application web pour organiser les plannings d’une équipe : API REST, base de données, interface et déploiement Docker.',
    description:
      'Une application complète, de la base de données à l’interface : création des créneaux, disponibilités de chacun, détection des conflits et export. Réalisée en équipe, <em>avec une vraie démarche projet.</em>',
    year: '2025',
    duration: '3 mois',
    team: '4 étudiants',
    role: 'Back-end & déploiement',
    frame: 'SAÉ — BUT Informatique',
    stack: ['TypeScript', 'Node.js', 'PostgreSQL', 'Docker', 'Vue'],
    links: [
      { label: 'Démo en ligne', href: 'https://exemple.fr/' },
      { label: 'Code source', href: 'https://github.com/' },
    ],
    context: [
      'Situation d’apprentissage et d’évaluation de deuxième année : répondre au besoin d’une association qui gérait ses plannings dans un tableur partagé, avec beaucoup d’erreurs et de doublons.',
      'Équipe de quatre, méthode agile en sprints de deux semaines, revue avec le « client » à chaque fin de sprint.',
    ],
    phases: [
      { name: 'Conception', text: 'Entretiens avec l’association, cas d’utilisation, maquettes, modèle conceptuel des données.' },
      { name: 'Architecture', text: 'API REST en Node.js / TypeScript, base PostgreSQL, interface Vue servie séparément.' },
      { name: 'Programmation', text: 'Endpoints, validation des données, détection des conflits de créneaux côté serveur.' },
      { name: 'Déploiement', text: 'Conteneurs Docker, docker compose, intégration continue qui lance les tests à chaque push.' },
    ],
    problems: [
      {
        problem: 'Deux personnes pouvaient réserver le même créneau au même moment.',
        solution: 'Contrainte d’exclusion côté base de données plutôt qu’une simple vérification dans le code : la base refuse les chevauchements.',
      },
      {
        problem: 'Les temps de réponse se dégradaient avec l’historique.',
        solution: 'Analyse des requêtes avec EXPLAIN, ajout d’index sur les dates et pagination de l’historique.',
      },
    ],
    architecture: {
      intro: 'L’interface parle à une API REST sans état ; toutes les règles de gestion vivent côté serveur, et la base garantit la cohérence.',
      diagram: {
        cols: 4,
        rows: 3,
        nodes: [
          { id: 'ui', label: 'Interface', sub: 'Vue', col: 0, row: 1, kind: 'client' },
          { id: 'api', label: 'API REST', sub: 'Node · TS', col: 1, row: 1, kind: 'core' },
          { id: 'auth', label: 'Auth', sub: 'JWT', col: 2, row: 0 },
          { id: 'db', label: 'PostgreSQL', sub: 'données', col: 2, row: 1, kind: 'store' },
          { id: 'ci', label: 'CI', sub: 'tests · build', col: 2, row: 2 },
          { id: 'docker', label: 'Docker', sub: 'compose', col: 3, row: 1 },
        ],
        edges: [
          { from: 'ui', to: 'api' },
          { from: 'api', to: 'auth' },
          { from: 'api', to: 'db' },
          { from: 'api', to: 'ci' },
          { from: 'db', to: 'docker' },
        ],
      },
      notes: ['Les règles de gestion sont testées unitairement.', 'Une seule commande lance tout l’environnement.'],
    },
    demo: {
      text: 'Une démonstration est en ligne avec des données fictives.',
      links: [{ label: 'Ouvrir la démo', href: 'https://exemple.fr/' }],
    },
    ai: {
      summary: 'IA utilisée comme assistant, jamais pour écrire une fonctionnalité de bout en bout.',
      uses: [
        { label: 'Où', text: 'Génération de jeux de données de test, relecture des requêtes SQL, explications sur la configuration Docker.' },
        { label: 'Comment', text: 'Chaque proposition est relue, testée et réécrite si besoin ; rien n’est intégré sans être compris.' },
        { label: 'Limites', text: 'Plusieurs suggestions étaient fausses (index inutiles, syntaxe obsolète) : la vérification reste indispensable.' },
      ],
    },
    retro: 'Le plus formateur n’a pas été le code, mais <em>la discussion avec le client</em> pour comprendre son vrai besoin.',
  },

  // PLACEHOLDER — projet d'exemple
  {
    slug: 'outil-interne',
    name: 'Outil interne',
    kind: 'Logiciel métier — alternance',
    made: 'ia',
    short: 'Un outil développé en entreprise pour automatiser une tâche répétitive de l’équipe, du besoin jusqu’à la mise en production.',
    description:
      'Un logiciel conçu pendant l’alternance pour remplacer une procédure manuelle longue et sujette aux erreurs. De l’analyse du besoin à la mise en production, <em>dans un vrai contexte d’entreprise.</em>',
    year: '2026',
    duration: 'En cours',
    team: 'Équipe de 6',
    role: 'Développeur alternant',
    frame: 'Alternance',
    stack: ['C#', '.NET', 'SQL Server', 'Git'],
    context: [
      'L’équipe passait plusieurs heures par semaine sur une tâche manuelle de préparation de données. Mon rôle : proposer et développer un outil pour l’automatiser.',
      'Contraintes : s’intégrer à l’existant, respecter les conventions de l’équipe et passer par la revue de code.',
    ],
    phases: [
      { name: 'Analyse', text: 'Observation de la procédure actuelle, recueil des cas particuliers, rédaction d’un cahier des charges court.' },
      { name: 'Programmation', text: 'Développement par petites itérations, chacune relue par un développeur de l’équipe.' },
      { name: 'Tests', text: 'Tests unitaires sur les règles de transformation, recette avec les utilisateurs.' },
      { name: 'Déploiement', text: 'Mise en production progressive, documentation et passation.' },
    ],
    problems: [
      {
        problem: 'Les données d’entrée variaient d’un fichier à l’autre.',
        solution: 'Une étape de validation qui détecte et signale les anomalies au lieu de les corriger en silence.',
      },
    ],
    ai: {
      summary: 'IA utilisée ponctuellement, dans le respect des règles de l’entreprise.',
      uses: [
        { label: 'Où', text: 'Explication de parties du code existant, aide à la rédaction de tests.' },
        { label: 'Limites', text: 'Aucune donnée ni aucun code confidentiel transmis à un outil externe.' },
      ],
    },
  },
];

/* ============================================================= compétences */

/** Renvoie vers un passage d’un projet : `section` est l’un des blocs de la page du projet. */
export interface Proof {
  project: string;
  section?: ProjectSection;
}

export type ProjectSection = 'contexte' | 'demarche' | 'problemes' | 'architecture' | 'code' | 'demo' | 'ia' | 'bilan';

export interface Skill {
  name: string;
  text: string;
  proofs?: Proof[];
}

// PLACEHOLDER — à ajuster
export const skills: { hard: { group: string; items: Skill[] }[]; soft: Skill[] } = {
  hard: [
    {
      group: 'Langages',
      items: [
        { name: 'C', text: 'Programmation système, gestion de la mémoire, appels POSIX.', proofs: [{ project: 'mini-shell', section: 'code' }] },
        { name: 'TypeScript', text: 'API Node.js et interfaces web typées.', proofs: [{ project: 'planning', section: 'architecture' }] },
        { name: 'C# / .NET', text: 'Applications métier en entreprise.', proofs: [{ project: 'outil-interne', section: 'demarche' }] },
        { name: 'Python · Java', text: 'Scripts, algorithmique et programmation objet.' },
      ],
    },
    {
      group: 'Web & données',
      items: [
        { name: 'API REST', text: 'Conception d’endpoints, validation, authentification.', proofs: [{ project: 'planning', section: 'architecture' }] },
        { name: 'SQL', text: 'Modélisation, contraintes, optimisation de requêtes.', proofs: [{ project: 'planning', section: 'problemes' }] },
      ],
    },
    {
      group: 'Systèmes & réseaux',
      items: [
        { name: 'Unix / Linux', text: 'Processus, signaux, descripteurs de fichiers, shell.', proofs: [{ project: 'mini-shell', section: 'problemes' }] },
        { name: 'Réseaux', text: 'Modèle TCP/IP, sockets, configuration de base.' },
      ],
    },
    {
      group: 'Outils & méthodes',
      items: [
        { name: 'Git', text: 'Branches, revue de code, travail en équipe.', proofs: [{ project: 'outil-interne', section: 'demarche' }] },
        { name: 'Docker · CI', text: 'Conteneurisation et intégration continue.', proofs: [{ project: 'planning', section: 'demarche' }] },
        { name: 'Tests', text: 'Tests unitaires, tests de non-régression, Valgrind.', proofs: [{ project: 'mini-shell', section: 'demarche' }] },
      ],
    },
  ],
  soft: [
    { name: 'Curiosité', text: 'Aller voir comment les choses fonctionnent en dessous.', proofs: [{ project: 'mini-shell', section: 'contexte' }] },
    { name: 'Travail en équipe', text: 'Sprints, revues, communication avec un client.', proofs: [{ project: 'planning', section: 'contexte' }] },
    { name: 'Autonomie', text: 'Mener un sujet de l’analyse à la mise en production.', proofs: [{ project: 'outil-interne', section: 'contexte' }] },
    { name: 'Esprit critique', text: 'Vérifier, tester, ne pas croire une IA sur parole.', proofs: [{ project: 'planning', section: 'ia' }] },
  ],
};

/* ================================================================ parcours */

export type StepType = 'formation' | 'alternance' | 'projet' | 'diplome';

export interface Step {
  type: StepType;
  /** 'AAAA' ou 'AAAA-MM' */
  start: string;
  /** Fin de la période ; `null` = en cours. Absent pour un événement ponctuel. */
  end?: string | null;
  title: string;
  place?: string;
  text?: string;
  /** Lien vers la page d’un projet. */
  project?: string;
}

// PLACEHOLDER — dates et lieux à remplacer
export const timeline: Step[] = [
  { type: 'formation', start: '2021-09', end: '2024-06', title: 'Baccalauréat général', place: 'Lycée — Ville', text: 'Spécialités mathématiques et NSI.' },
  { type: 'diplome', start: '2024-07', title: 'Baccalauréat', text: 'Mention à préciser.' },
  { type: 'formation', start: '2024-09', end: null, title: 'BUT Informatique', place: 'IUT — Ville', text: 'Parcours « Réalisation d’applications : conception, développement, validation ».' },
  { type: 'projet', start: '2025-03', title: 'Mini-shell', text: 'Premier vrai projet système, en C.', project: 'mini-shell' },
  { type: 'projet', start: '2025-06', title: 'Planning', text: 'Application web en équipe de quatre.', project: 'planning' },
  { type: 'alternance', start: '2025-09', end: null, title: 'Développeur en alternance', place: 'Entreprise — Ville', text: 'Développement de logiciels métier au sein d’une équipe de six.' },
  { type: 'projet', start: '2026-02', title: 'Outil interne', text: 'Projet mené pendant l’alternance.', project: 'outil-interne' },
  { type: 'diplome', start: '2027-06', title: 'Diplôme du BUT Informatique', text: 'Prévu.' },
];
