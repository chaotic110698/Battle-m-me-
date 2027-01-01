// Quenouille, le Totem Velouté du Marécage Intergalactique. Une plante : une tige souple, un long épi qui lui sert de massue,
// des racines et deux feuilles-fouets qui partent de ses pieds. Deux yeux, pas de bouche : elle ne communique que par la
// pensée. Mi-lourde, grande et fine : elle tient l'espace devant elle, tend des pièges, et laisse monter son marais.
// Les valeurs sont propres à ce jeu. Champs des coups et des tirs : voir src/data/movesets/base.js.
//
// Jauge « Marais Vivant » (src/sim/marais.js) : calme, agitation, éclosion.
// `duvet` : à partir de l'agitation, ce coup porte 15 % plus loin. `marais` : ce qu'il rapporte quand il touche (les feuilles).
// `sature` : le coup qui le remplace à partir de l'agitation ; `eclosion` : celui qui le remplace, marais éclos.
//
// Son corps est dessiné par le code (src/render/quenouille.js). Dans une animation, `membre` : la feuille qui s'allonge
// jusqu'à la zone de frappe, `epi` : l'épi s'étire jusqu'à elle, `racines` : elles tournoient au ras du sol, `yeux` : elle
// les écarquille. Dans une mise en scène, `marais` : ce qui l'entoure (src/render/marecage.js).
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { ancrer, statureDe } from '../squelette.js';

const ROSEAU = 0x8fdc5a; // feuilles
const BOURRE = 0xfff0cf; // duvet
const VASE = 0xb98a52; // eau brune

// ---------- animations ----------
// Ni genoux ni hanches : sa base glisse. Les jambes du squelette commun bougent à peine, c'est la tige qui plie.
const base = { hancheG: 7, genouG: 6, hancheD: -6, genouD: 6 };
const garde = { buste: 5, tete: -2, epauleG: 46, coudeG: 34, epauleD: -30, coudeD: 46, ...base };
const enLAir = { hancheG: 14, genouG: 26, hancheD: -10, genouD: 22, bassin: 0 };
const tasse = { hancheG: 62, genouG: 104, hancheD: 34, genouD: 104 }; // repliée sur ses racines
const fente = { hancheG: 20, genouG: 20, hancheD: -18, genouD: 8 };
// Les racines sont posées au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`).
const pose = (p = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }));
const attaque = (membre, preparation, active, recuperation = {}, options = {}) => ({
  type: 'attaque', ...(membre && { membre }), preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});
// Elle se dandine : la tige penche d'un côté puis de l'autre, les feuilles suivent en retard.
const dandine = (periode, buste, ampleur, bras, bassin = 0.02) => ({
  type: 'cycle', periode,
  poses: [0, 1, 2, 3].map((i) => {
    const [a, b] = [[0, 1], [1, 0], [0, -1], [-1, 0]][i];
    const p = pose({ buste: buste + ampleur * a, torsion: 16 * b, tete: -buste * 0.5 - ampleur * 0.8 * a, epauleG: bras + 16 * b, coudeG: 30 + 10 * a, epauleD: bras - 16 * b, coudeD: 30 - 10 * a, hancheG: 8 + 8 * b, hancheD: -8 - 8 * b });
    return { ...p, bassin: p.bassin + (i % 2 ? bassin : 0) };
  }),
});

export const ANIMATIONS_QUENOUILLE = {
  ...ANIMATIONS,
  // Le vent la balance doucement. Ses yeux clignent : voir Plante.majVisage (src/render/quenouille.js).
  repos: {
    type: 'cycle', periode: 170,
    poses: [pose({ buste: 6, epauleG: 48, epauleD: -28 }), pose({ buste: -1, tete: -5, epauleG: 41, epauleD: -35 }), pose({ buste: 1, tete: -3, epauleG: 43, epauleD: -33 }), pose({ buste: 4, tete: 0, epauleG: 46, epauleD: -30 })],
    // Passé 80 % de dégâts, la tige courbe et elle halète.
    selonDegats: [{ des: 0 }, { des: 80, souffle: 3.4, voute: 9 }, { des: 120, souffle: 5, voute: 15 }],
  },
  marche: dandine(46, 6, 5, 4),
  course: dandine(28, 15, 8, -18, 0.05),
  sprint: dandine(20, 29, 10, -46, 0.07),
  saut: { type: 'pose', pose: pose({ ...enLAir, buste: 2, tete: -6, epauleG: 20, coudeG: 14, epauleD: -24, coudeD: 14 }) },
  // En l'air elle panique un peu : les feuilles battent.
  chute: {
    type: 'cycle', periode: 18,
    poses: [
      pose({ ...enLAir, buste: 5, tete: 5, epauleG: 128, coudeG: 24, epauleD: -112, coudeD: 24 }),
      pose({ ...enLAir, buste: -3, tete: -4, epauleG: 98, coudeG: 38, epauleD: -82, coudeD: 38, hancheG: 4, hancheD: 4 }),
    ],
  },
  chuteRapide: { type: 'pose', pose: pose({ ...enLAir, buste: 2, tete: 0, epauleG: 166, coudeG: 8, epauleD: -166, coudeD: 8, hancheG: 2, genouG: 6, hancheD: -2, genouD: 6 }) },
  garde: { type: 'pose', pose: pose({ descente: 0.06, buste: 12, tete: 16, epauleG: 84, coudeG: 96, epauleD: 70, coudeD: 104 }) },
  accroupi: { type: 'pose', pose: pose({ ...tasse, buste: 30, tete: 18, epauleG: 40, coudeG: 50, epauleD: -30, coudeD: 40 }) },
  esquive: { type: 'pose', pose: pose({ buste: -32, tete: -22, torsion: -14, avance: -0.12, epauleG: 92, coudeG: 30, epauleD: 50, coudeD: 40 }) },
  esquiveAir: { type: 'pose', pose: pose({ ...enLAir, buste: 30, tete: 34, epauleG: 70, coudeG: 100, epauleD: 60, coudeD: 104 }) },
  porte: { type: 'pose', pose: pose({ buste: 8, epauleG: 102, coudeG: 16, epauleD: 94, coudeD: 22, ...fente }) },
  coupEnSaisie: { type: 'pose', pose: pose({ buste: 34, tete: 30, epauleG: 98, coudeG: 18, epauleD: 92, coudeD: 22, ...fente }), elan: pose({ buste: -18, tete: -18, epauleG: 102, coudeG: 16, epauleD: 94, coudeD: 22, ...fente }) },

  // Une flaque de vase se referme sur des roseaux, et elle en surgit.
  entree: {
    type: 'suite', marais: 'flaque', jaillit: [34, 58], yeux: [[74, 112]], sons: [[4, 'vase'], [34, 'geyser'], [62, 'froisse'], [78, 'croa']],
    poses: [[0, pose({ ...tasse, buste: 10, epauleG: 8, epauleD: -8 })], [34, pose({ buste: 0, tete: 0, epauleG: 172, coudeG: 4, epauleD: -172, coudeD: 4 })], [56, pose({ buste: -8, tete: -10, epauleG: 150, coudeG: 14, epauleD: -140, coudeD: 14 })], [72, pose({ buste: 14, tete: 8 })], [86, pose({ buste: 1, tete: -4 })], [100, pose()]],
  },
  // Trois façons de fêter la victoire, tirées au sort. Elle se dresse, nimbée de pollen.
  victoire: {
    type: 'suite', marais: 'pollen', yeux: [[70, 400]], sons: [[22, 'eclosion'], [84, 'croa']],
    poses: [[0, pose()], [22, pose({ buste: 20, tete: 16, descente: 0.1 })], [46, pose({ buste: -4, tete: -6, epauleG: 118, coudeG: 24, epauleD: -128, coudeD: 12 })], [90, pose({ buste: 0, tete: -4, epauleG: 104, coudeG: 30, epauleD: -112, coudeD: 24 })]],
  },
  // De petites grenouilles sortent de la vase et dansent autour d'elle.
  victoireRonde: {
    type: 'suite', marais: 'ronde', yeux: [[30, 400]], sons: [[14, 'vase'], [30, 'croa'], [58, 'croa'], [90, 'croa'], [126, 'croa'], [166, 'croa']],
    poses: [[0, pose()], ...Array.from({ length: 9 }, (_, i) => [24 + i * 22, pose({ buste: i % 2 ? 13 : -9, tete: i % 2 ? 9 : -9, torsion: i % 2 ? 18 : -18, epauleG: i % 2 ? 128 : 60, coudeG: 30, epauleD: i % 2 ? -50 : -120, coudeD: 30 })]), [226, pose()]],
  },
  // L'épi gonfle, gonfle… puis se vide d'un coup sec. Une plume retombe.
  victoirePlume: {
    type: 'suite', marais: 'plume', gonfle: [18, 92, 100], yeux: [[140, 400]], sons: [[20, 'gonfle'], [96, 'bourre'], [150, 'croa']],
    poses: [[0, pose()], [20, pose({ buste: 8, tete: 4 })], [90, pose({ buste: -12, tete: -12, epauleG: 92, coudeG: 30, epauleD: -84, coudeD: 30 })], [102, pose({ buste: 40, tete: 36, epauleG: 24, coudeG: 20, epauleD: 4, coudeD: 20, descente: 0.08 })], [128, pose({ buste: 26, tete: 30, epauleG: 14, epauleD: -8 })], [156, pose()]],
  },

  // ○ ○ ○ : deux feuilles qui claquent, puis l'épi.
  roseauG: attaque('gantG', { torsion: -14, buste: -4, epauleG: 20, coudeG: 80, epauleD: -40 }, { torsion: 16, buste: 12, avance: 0.1, epauleG: 92, coudeG: 2, epauleD: -46 }, { epauleG: 66, coudeG: 30 }),
  roseauD: attaque('gantD', { torsion: 14, buste: 4, epauleD: -60, coudeD: 60, epauleG: 60 }, { torsion: -16, buste: 15, avance: 0.14, epauleD: 86, coudeD: 2, epauleG: 24 }, { epauleD: 50, coudeD: 40 }),
  coupDEpi: attaque(null, { buste: -26, tete: -26, avance: -0.06, epauleG: 30, epauleD: -60 }, { buste: 58, tete: 30, avance: 0.16, epauleG: -20, coudeG: 30, epauleD: -62, coudeD: 24, ...fente }, { buste: 22, tete: 10 }, { epi: true }),
  // Gardé : elle se secoue, et la bourre s'envole tout autour.
  bourre: attaque(null, { buste: 30, tete: 26, epauleG: 40, coudeG: 60, epauleD: 10, coudeD: 60 }, {}, {}, { actives: [pose({ buste: 14, tete: 20, torsion: 20, epauleG: 110, epauleD: -90 }), pose({ buste: -10, tete: -18, torsion: -20, epauleG: 80, epauleD: -120 })], alterne: 3 }),

  // Côté : l'épi penché à 45°, deux longues feuilles. Bas : les racines tournoient. Haut : la tige se détend d'un coup.
  fouet: attaque('gantD', { torsion: -26, buste: -12, tete: -8, epauleD: -96, coudeD: 24, epauleG: -60, coudeG: 30 }, { torsion: 18, buste: 42, tete: -6, avance: 0.12, epauleD: 88, coudeD: 0, epauleG: 78, coudeG: 0, ...fente }, { buste: 22, epauleD: 50, epauleG: 46 }, { membre2: 'gantG', yeux: true }),
  balayage: attaque(null, { ...tasse, buste: 16, tete: 10, epauleG: 60, epauleD: -60 }, { buste: -4, tete: -4, descente: 0.14, epauleG: 112, coudeG: 20, epauleD: -112, coudeD: 20 }, { descente: 0.05 }, { racines: true }),
  bourgeon: attaque(null, { ...tasse, buste: 8, tete: 0, epauleG: 10, coudeG: 20, epauleD: -10, coudeD: 20 }, { buste: 0, tete: 0, epauleG: -6, coudeG: 4, epauleD: 6, coudeD: 4 }, { buste: 4 }, { epi: true, yeux: true }),
  glissade: attaque(null, { buste: -16, tete: -10, epauleG: -40, epauleD: -60 }, { buste: 62, tete: 6, avance: 0.18, epauleG: -70, coudeG: 10, epauleD: -84, coudeD: 10, ...fente }, { buste: 20 }, { epi: true }),

  // Smash : la massue, le grand typha, la marée.
  massue: attaque(null, { buste: -52, tete: -44, avance: -0.12, torsion: -10, epauleG: 60, epauleD: 20 }, { buste: 84, tete: 26, avance: 0.24, epauleG: -60, coudeG: 20, epauleD: -84, coudeD: 20, hancheG: 30, genouG: 34, hancheD: -24, genouD: 10 }, { buste: 46, tete: 18, avance: 0.1 }, { epi: true, yeux: true }),
  typha: attaque('gantD', { ...tasse, buste: 14, tete: 10, epauleG: 20, coudeG: 30, epauleD: -20, coudeD: 30 }, { buste: -2, tete: -2, epauleG: 168, coudeG: 2, epauleD: 176, coudeD: 2 }, { epauleG: 110, epauleD: 80 }, { epi: true, membre2: 'gantG', yeux: true }),
  maree: attaque('gantD', { descente: 0.08, buste: -12, tete: -10, epauleG: 150, coudeG: 14, epauleD: -150, coudeD: 14 }, { descente: 0.12, buste: 10, tete: 14, epauleG: 62, coudeG: 2, epauleD: -62, coudeD: 2 }, { epauleG: 40, epauleD: -40 }, { membre2: 'gantG', racines: true }),

  // En l'air.
  tournis: attaque('gantD', { ...enLAir, buste: 14, epauleG: 60, coudeG: 70, epauleD: 40, coudeD: 70 }, { ...enLAir, buste: 2, epauleG: 92, coudeG: 2, epauleD: -92, coudeD: 2 }, enLAir, { membre2: 'gantG', tour: 720 }),
  plongeant: attaque(null, { ...enLAir, buste: -46, tete: -36, epauleG: 40, epauleD: -50 }, { ...enLAir, buste: 92, tete: 18, epauleG: -40, epauleD: -70, hancheG: -20, hancheD: -30 }, { ...enLAir, buste: 40 }, { epi: true }),
  revers: attaque('gantD', { ...enLAir, torsion: 20, buste: 16, epauleD: 70, coudeD: 50 }, { ...enLAir, torsion: -24, buste: 10, epauleD: -94, coudeD: 0, epauleG: 60 }, { ...enLAir, epauleD: -50 }),
  plumeau: attaque(null, { ...enLAir, buste: 30, tete: 30, epauleG: 10, epauleD: -10 }, { ...enLAir, buste: -6, tete: -10, epauleG: -30, epauleD: -60 }, enLAir, { epi: true }),
  pilon: attaque(null, { ...enLAir, buste: 20, hancheG: 70, genouG: 110, hancheD: 50, genouD: 110, epauleG: 130, epauleD: -130 }, { ...enLAir, buste: 0, tete: 4, hancheG: 3, genouG: 2, hancheD: -3, genouD: 2, epauleG: 168, coudeG: 8, epauleD: -168, coudeD: 8 }, { ...enLAir }, { racines: true }),
  repousse: attaque('gantD', { ...tasse, buste: 30, epauleG: 20, epauleD: -20 }, { descente: 0.1, buste: 4, epauleG: 84, coudeG: 2, epauleD: -84, coudeD: 2 }, {}, { membre2: 'gantG' }),

  // Spéciales ✕.
  amphibi: attaque('gantD', { buste: -10, tete: -8, epauleG: 76, coudeG: 52, epauleD: 62, coudeD: 64 }, { buste: 26, tete: 10, avance: 0.1, epauleG: 96, coudeG: 4, epauleD: 88, coudeD: 4, ...fente }, { buste: 12 }, { yeux: true, courte: true }),
  barriere: attaque(null, { buste: -14, tete: -10, epauleG: 130, coudeG: 30, epauleD: 120, coudeD: 30 }, { descente: 0.14, buste: 32, tete: 14, epauleG: 44, coudeG: 6, epauleD: 30, coudeD: 6 }, { buste: 6 }),
  renversant: attaque('gantD', { descente: 0.16, buste: 10, tete: 4, epauleG: 20, epauleD: -20 }, { buste: -8, tete: -8, epauleG: 124, coudeG: 2, epauleD: -124, coudeD: 2 }, { buste: 4 }, { membre2: 'gantG', yeux: true }),
  maremoto: attaque(null, { descente: 0.1, buste: -24, tete: -12, epauleG: -30, epauleD: -60 }, { descente: 0.05, buste: 36, tete: -16, avance: 0.08, epauleG: 100, coudeG: 20, epauleD: -76, coudeD: 16, hancheG: 16, hancheD: -14 }, { buste: -14, tete: -6, epauleG: 80, epauleD: -60 }, { yeux: true }),
  tourbillon: attaque('gantD', { ...tasse, buste: 16, epauleG: 30, epauleD: -30 }, { ...enLAir, buste: 6, tete: 4, epauleG: 112, coudeG: 10, epauleD: -112, coudeD: 10, hancheG: 3, genouG: 8, hancheD: -3, genouD: 8 }, enLAir, { membre2: 'gantG', tour: 1440 }),

  // Smash Final : elle appelle les autres. Ils sont là.
  appel: attaque(null, { buste: 24, tete: 26, epauleG: 30, coudeG: 30, epauleD: -20, coudeD: 30 }, { buste: -10, tete: -14, epauleG: 152, coudeG: 12, epauleD: -152, coudeD: 12 }, {}, { yeux: true }),
  impactSpores: attaque(null, { buste: -26, tete: -24, epauleG: 164, coudeG: 10, epauleD: -164, coudeD: 10 }, { descente: 0.12, buste: 30, tete: 22, epauleG: 60, coudeG: 6, epauleD: -60, coudeD: 6 }, { buste: 8 }, { yeux: true, gonfle: true }),

  // Saisie et projections.
  saisie: attaque('gantD', { buste: 0, epauleG: 40, coudeG: 80, epauleD: 30, coudeD: 84 }, { buste: 16, avance: 0.14, epauleG: 94, coudeG: 4, epauleD: 90, coudeD: 6, ...fente }, { epauleG: 60, epauleD: 50 }, { membre2: 'gantG', courte: true }),
  tourbe: attaque(null, { buste: -20, tete: -18, epauleG: 96, coudeG: 14, epauleD: 90, coudeD: 14 }, { buste: 52, tete: 24, avance: 0.14, epauleG: 40, epauleD: 20, ...fente }, { buste: 16 }, { epi: false }),
  volte: attaque('gantD', { buste: 4, epauleG: 90, coudeG: 14, epauleD: 90, coudeD: 14 }, { buste: 14, torsion: 20, epauleD: 102, coudeD: 2, epauleG: 92, coudeG: 4, ...fente }, {}, { tour: 180 }),
  pollen: attaque(null, { ...tasse, buste: 10, epauleG: 60, epauleD: 50 }, { buste: -4, tete: -6, epauleG: 166, coudeG: 4, epauleD: 170, coudeD: 4 }),
  enracine: attaque(null, { buste: -40, tete: -34, epauleG: 110, epauleD: 100 }, { descente: 0.16, buste: 76, tete: 30, epauleG: 30, epauleD: 10 }, { buste: 24 }, { racines: true }),
};

// ---------- coups ----------
const corps = (nom) => {
  const { active } = ANIMATIONS_QUENOUILLE[nom];
  return { avance: active.avance, stature: statureDe(active) };
};
// Un coup classique : gonflé de duvet, il porte plus loin dès que le marais s'agite.
const plante = (nom, animation, duree, degats, zone, ejection, options = {}) => ({
  ...coup(nom, animation, duree, degats, zone, ejection), ...corps(animation), couleur: ROSEAU, duvet: true, ...options,
});
const invisible = [[0, 0, 0.1], [0, 0, 0]]; // ni zone ni éjection : c'est le tir, ou le tapis, qui agit

// Le nuage de bourre : il ne blesse pas, il englue.
const nuage = (rayon, duree, part) => ({ rayon, duree, part, genre: 'bourre' });
// Une grenouille du palier de charge atteint. `bonds` : un plus grand nombre quand le marais est éclos.
const grenouilles = (eclos) => ({
  genre: 'grenouille', images: [11], x: 0.75, y: 0.8, rayon: 0.2, vitesse: 9.5, portee: 7.5, degats: 6, ejection: { angle: 54, base: 3, croissance: 0.022 }, niveau: 'faible', arretImpact: 3, secousse: 0.05,
  paliers: [
    // Un petit bond au ras du sol.
    { bonds: { gravite: 24, depart: 2, elan: 3.2, nombre: eclos ? 6 : 4 }, ...(eclos && { rayon: 0.24, portee: 9.5, explose: true, eclatement: { rayon: 1 }, nuage: nuage(1.6, 80, 0.6) }) },
    // Un crapaud qui rebondit deux fois, et avale les petits tirs.
    { des: 28, rayon: 0.34, vitesse: 8, portee: eclos ? 16.5 : 10.5, degats: 12, bonds: { gravite: 24, depart: 4.6, elan: 7, nombre: eclos ? 3 : 2 }, ejection: { angle: 44, base: 5.6, croissance: 0.062 }, niveau: 'moyen', arretImpact: 6, secousse: 0.16, ...(eclos && { explose: true, eclatement: { rayon: 1.4 }, nuage: nuage(2.2, 100, 0.55) }) },
    // La grenouille-canon : elle éclate en un nuage de graines.
    { des: 74, rayon: 0.46, vitesse: 9, portee: eclos ? 15 : 12, degats: 18, bonds: { gravite: 21, depart: 6, elan: 6.2, nombre: eclos ? 2 : 1 }, explose: true, eclatement: { rayon: eclos ? 2.5 : 1.9 }, nuage: eclos ? nuage(3.4, 150, 0.5) : nuage(2.4, 110, 0.55), ejection: { angle: 46, base: 7.4, croissance: 0.11 }, niveau: 'fort', arretImpact: 8, secousse: 0.34, chargeBouclier: 1 },
  ],
});
const amphibi = (eclos, options) => coup('Éclosion Amphibi-Spore', 'amphibi', [11, 3, 16], 0, ...invisible, {
  charge: true, chargeTouche: 'speciale', sansZone: true, persiste: true, couleur: ROSEAU, sons: [[2, 'gonfle']], tir: grenouilles(eclos), ...options,
});

// Le tapis de roseaux : deux secondes au sol, puis quatre de repos. `mot` s'écrit en grand quand il rend un coup.
const barriere = (rayon, duree, riposte, options) => coup('Barrière d’Importation', 'barriere', [10, 3, 14], 0, ...invisible, {
  tapis: { image: 10, rayon, duree, contre: { riposte, facteur: 1.1, mot: 'REN-VER-SANT !', secousse: 0.6 } }, recharge: 360, etiquette: 'Tapis', sansZone: true, persiste: true, couleur: VASE, sons: [[4, 'froisse']], ...options,
});
const renversant = (degats, rayon) => coup('Ren-ver-sant !', 'renversant', [5, 7, 20], degats, [0, 0.95, rayon], [66, 7.4, 0.07], {
  ...corps('renversant'), intangible: [0, 12], persiste: true, ascendant: true, couleur: ROSEAU, niveau: 'fort', secousse: 0.5, sons: [[5, 'geyser']],
});

// Elle peut sauter de la vague, qui continue alors sans elle, aussi forte : `portee`, le chemin qu'il lui reste.
const maremoto = (duree, degats, portee, options) => coup('Charge du Marécage', 'maremoto', [12, duree, 25], degats, [0.55, 0.72, 0.66], [27, 7.6, 0.082], {
  ...corps('maremoto'), trajet: { debut: 12, duree, vx: 15, vy: 0, vxFin: 5 }, fend: 0.3, uneFois: true, persiste: true, rasant: true, couleur: VASE, niveau: 'fort', secousse: 0.3, sons: [[6, 'vase'], [12, 'surf']],
  lache: { genre: 'vague', x: 0.55, y: 0.72, rayon: 0.6, vitesse: 13, portee, degats }, ...options,
});
// Une spirale de graines : le stick l'incline. Rien ne la protège.
const tourbillon = (duree, vy, dernier, options) => coup('Tourbillon de Duvet', 'tourbillon', [7, duree, 18], 1.1, [0, 1.0, 0.74], [84, 2, 0], {
  rehit: 6, dernier: { degats: dernier, ejection: { angle: 74, base: 5.8, croissance: 0.05 }, niveau: 'moyen' }, aspire: { x: 0.2, y: 0.7 }, niveau: 'faible',
  trajet: { debut: 7, duree, vx: 2.6, vy, vyFin: 3.4, incline: 3.4 }, uneFois: true, chuteLibre: true, persiste: true, ascendant: true, couleur: BOURRE, sons: [[7, 'duvet']], ...options,
});

const COUPS = {
  // « Rafale de Roseaux » : deux feuilles, puis l'épi. Gardé appuyé, un nuage de bourre s'en échappe.
  rafale1: plante('Rafale de Roseaux', 'roseauG', [4, 3, 11], 3, [1.02, 1.24, 0.46], [62, 2.2, 0.004], { suite: 'rafale2', elan: 3, etourdissement: 18, niveau: 'faible', marais: 3, sons: [[4, 'roseau']] }),
  rafale2: plante('Roseau en retour', 'roseauD', [5, 3, 12], 4, [1.1, 1.16, 0.48], [58, 2.4, 0.006], { suite: 'rafale3', elan: 3.4, etourdissement: 22, niveau: 'faible', marais: 4, sons: [[5, 'roseau']] }),
  rafale3: plante('Coup d’épi', 'coupDEpi', [7, 5, 18], 7, [1.16, 1.02, 0.54], [42, 5.4, 0.054], { maintien: 'bourre', elan: 3, niveau: 'moyen', sons: [[7, 'epi']] }),
  bourre: plante('Nuage de bourre', 'bourre', [6, 9, 18], 2, [0.5, 1.15, 0.85], [64, 3.4, 0.012], { ralentit: { image: 7, ...nuage(1.7, 66, 0.62) }, miroir: true, couleur: BOURRE, niveau: 'faible', marais: 5, sons: [[6, 'bourre']] }),

  // La pointe des feuilles fait plus mal que leur milieu, et fait trébucher.
  fouet: plante('Fouet du Marais', 'fouet', [9, 4, 18], 10, [1.3, 0.96, 0.52], [38, 5.8, 0.066], {
    pointe: { zone: { x: 1.98, y: 0.86, rayon: 0.3 }, degats: 12, ejection: { angle: 32, base: 6.2, croissance: 0.074 }, trebuche: true, marais: 13 }, marais: 9, niveau: 'moyen', sons: [[7, 'roseau'], [9, 'eclabousse']],
  }),
  balayage: plante('Balayage de Tourbe', 'balayage', [7, 9, 17], 7, [0.72, 0.28, 0.44], [80, 5, 0.034], { miroir: true, rasant: true, couleur: VASE, niveau: 'moyen', sons: [[7, 'eclabousse']] }),
  bourgeon: plante('Bourgeon Fusée', 'bourgeon', [7, 6, 20], 11, [0.05, 1.9, 0.44], [89, 6.4, 0.08], { zoneFin: { x: 0.05, y: 2.75, rayon: 0.42 }, sature: 'bourgeonSature', ascendant: true, couleur: BOURRE, niveau: 'moyen', sons: [[7, 'pop']] }),
  bourgeonSature: plante('Bourgeon Fusée', 'bourgeon', [7, 10, 20], 4, [0.05, 2.1, 0.5], [88, 2.4, 0], {
    ascendant: true, couleur: BOURRE, sons: [[7, 'pop'], [13, 'pop']],
    frappes: [{ images: [0, 4], aspire: { x: 0.05, y: 1.9 }, etourdissement: 14, niveau: 'faible' }, { images: [6, 10], degats: 9, zone: { x: 0.05, y: 2.7, rayon: 0.5 }, ejection: { angle: 89, base: 6.8, croissance: 0.084 }, niveau: 'moyen' }],
  }),
  glissade: plante('Glissade d’étang', 'glissade', [7, 9, 21], 8.5, [0.86, 0.92, 0.56], [44, 5.8, 0.058], { elan: 12.5, niveau: 'moyen', sons: [[7, 'vase']] }),

  massue: plante('Massue de l’étang', 'massue', [17, 5, 30], 16.5, [1.36, 0.72, 0.72], [37, 8.6, 0.126], { charge: true, secousse: 0.36, sons: [[17, 'epi'], [18, 'eclabousse']] }),
  typha: plante('Grand Typha', 'typha', [14, 7, 29], 15, [0.08, 2.35, 0.76], [89, 8.6, 0.12], { charge: true, ascendant: true, secousse: 0.32, sons: [[14, 'pop']] }),
  maree: plante('Marée de roseaux', 'maree', [13, 9, 27], 13, [1.2, 0.42, 0.52], [30, 7.5, 0.104], { charge: true, miroir: true, rasant: true, marais: 12, secousse: 0.3, sons: [[12, 'roseau'], [13, 'eclabousse']] }),

  tournis: plante('Tournis de feuilles', 'tournis', [6, 17, 11], 1.8, [0.7, 1.05, 0.56], [80, 1.6, 0], {
    miroir: true, etourdissement: 14, niveau: 'faible', marais: 2, sons: [[6, 'roseau'], [14, 'roseau']],
    frappes: [{ images: [0, 4] }, { images: [6, 10] }, { images: [12, 17], degats: 4.5, ejection: { angle: 48, base: 5, croissance: 0.056 }, niveau: 'moyen', marais: 4 }],
  }),
  plongeant: plante('Épi plongeant', 'plongeant', [11, 5, 19], 10.5, [1.06, 0.95, 0.58], [34, 5.9, 0.08], { niveau: 'moyen', sons: [[11, 'epi']] }),
  revers: plante('Fouet arrière', 'revers', [9, 4, 19], 9.5, [-1.34, 1.16, 0.54], [141, 6.2, 0.09], { niveau: 'moyen', marais: 9, sons: [[8, 'roseau']] }),
  plumeau: plante('Plumeau', 'plumeau', [7, 7, 17], 8.5, [0.08, 2.3, 0.56], [86, 5.7, 0.072], { ascendant: true, couleur: BOURRE, niveau: 'moyen', sons: [[7, 'pop']] }),
  pilon: plante('Pilon de racines', 'pilon', [14, 7, 22], 10.5, [0.02, -0.06, 0.5], [-74, 6, 0.068], { couleur: VASE, niveau: 'moyen', secousse: 0.22, sons: [[14, 'eclabousse']] }),
  repousse: plante('Repousse', 'repousse', [6, 10, 20], 6.5, [1.05, 0.5, 0.5], [50, 5.2, 0.044], { miroir: true, rasant: true, marais: 5, sons: [[6, 'roseau']] }),

  // ✕ seul : ce qui sort de l'épi dépend de la charge.
  amphibi: amphibi(false, { eclosion: 'amphibiEclos' }),
  amphibiEclos: amphibi(true),
  // ✕ + bas : qui la frappe sur son tapis le regrette. Les tirs, eux, nourrissent le marais.
  barriere: barriere(1.15, 120, 'renversant', { eclosion: 'barriereEclose' }),
  barriereEclose: barriere(1.9, 180, 'renversantEclos'),
  renversant: renversant(9, 1.75),
  renversantEclos: renversant(13, 2.3),
  // ✕ + côté : une vague de vase, droit devant.
  maremoto: maremoto(15, 13, 6, { eclosion: 'maremotoEclos' }),
  maremotoEclos: maremoto(21, 15, 9, { fend: 0.45 }),
  // ✕ + haut : elle monte en diagonale dans ses propres graines.
  tourbillon: tourbillon(24, 12.6, 3.4, { eclosion: 'tourbillonEclos' }),
  tourbillonEclos: tourbillon(30, 13, 3.6),

  // Smash Final : le ciel du marais tombe, des géantes s'y dressent, et les épis pleuvent ; puis tout éclate.
  planete: coup('Planète G / Planète C', 'appel', [42, 88, 0], 1.8, [0, 1.5, 7.6], [80, 1, 0], {
    cri: 'Ils sont là !', titre: true, rehit: 8, fige: true, intangible: [0, 130], persiste: true, enchaine: 'planeteChoc', ultime: true, cinema: true, concentration: true, secousse: 0.12, couleur: BOURRE, marecage: 'pluie',
    trajet: { debut: 1, duree: 129, vx: 0, vy: 0 }, sons: [[3, 'ilsSontLa'], [42, 'geyser'], [60, 'croa'], [74, 'eclabousse'], [98, 'geyser'], [112, 'croa']],
  }),
  planeteChoc: coup('Planète G / Planète C', 'impactSpores', [14, 6, 42], 23, [0, 1.5, 7.6], [58, 12, 0.13], {
    intangible: [0, 22], persiste: true, ultime: true, cinema: true, briseGarde: true, secousse: 0.9, ralenti: 45, niveau: 'ko', couleur: BOURRE, marecage: 'choc',
    trajet: { debut: 1, duree: 19, vx: 0, vy: 0 }, sons: [[14, 'eclosion'], [52, 'pop']],
  }),
};

const projection = (nom, animation, degats, ejection) => coup(nom, animation, [0, 3, 22], degats, [0, 0, 0], ejection, { sansZone: true, couleur: ROSEAU, sons: [[1, 'roseau']] });
const aerien = { neutre: 'tournis', avant: 'plongeant', arriere: 'revers', haut: 'plumeau', bas: 'pilon' };

export const MOVESET_QUENOUILLE = {
  animations: ANIMATIONS_QUENOUILLE,
  effets: true, // impacts et élans détaillés
  // Grande et fine ; en l'air, le vent décide beaucoup pour elle.
  physique: {
    hauteur: 1.92, vitesseCourse: 7.1, vitesseSprint: 10.8, accelerationSol: 92, frictionSol: 66, poids: 1.03,
    vitesseSaut: 12.3, vitesseDoubleSaut: 11.2, accelerationAir: 58, frictionAir: 23, accelerationProjete: 30, frictionProjete: 8,
  },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  // `agitation` : où commence le deuxième palier ; `allonge` : portée des coups gonflés de duvet ; `rive` : m du vide où l'eau
  // la nourrit, de `eau` par image ; `tir` : ce que rapporte un tir bu par le tapis, en plus de deux fois ses dégâts ;
  // `loin` : m de l'adversaire au-delà desquels, après `patience` images, elle perd `perte` par image.
  jauge: { genre: 'marais', nom: 'Jauge Marais Vivant', agitation: 50, allonge: 1.15, rive: 5, eau: 0.05, tir: 4, loin: 11, patience: 60, perte: 0.08 },
  bruits: { pas: 'froisse', palier: 'croa', rechargePrete: 'roseau', rechargeEnCours: 'froisse', contre: 'renversant', absorption: 'boit' },
  victoires: ['victoire', 'victoireRonde', 'victoirePlume'],
  accueil: 'victoireRonde',
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'rafale1', avant: 'fouet', haut: 'bourgeon', bas: 'balayage' },
      // R1 : les mêmes coups sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'fouet', haut: 'bourgeon', bas: 'balayage' },
    },
    course: 'glissade',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'massue', haut: 'typha', bas: 'maree' },
    speciale: { neutre: 'amphibi', cote: 'maremoto', haut: 'tourbillon', bas: 'barriere', final: 'planete' },
    releve: 'repousse', // en se relevant ou en quittant le rebord
  },
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 7, active: 4, recuperation: 25 }, zone: { x: 0.92, y: 1.2, rayon: 0.42 } },
  coupSaisie: { nom: 'Coup d’épi en saisie', degats: 1.5, delai: 15 },
  projections: {
    avant: projection('Lancer de tourbe', 'tourbe', 8, [38, 7.3, 0.066]),
    arriere: projection('Volte-tige', 'volte', 9, [42, 7.4, 0.067]),
    haut: projection('Jet de pollen', 'pollen', 7, [88, 8, 0.062]),
    bas: projection('Enracinement', 'enracine', 6.5, [72, 5.8, 0.044]),
  },
};
