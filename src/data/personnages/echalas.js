// Échalas, le Froussard à 0,1 %. Un jeune veilleur de nuit tout en longueur, maigre et voûté : t-shirt sauge à liseré, pantalon trop
// court, tignasse en pétard et lampe frontale. Il a peur du noir, n'a pas dormi depuis trois jours, et s'endort donc debout. Il se
// défend avec ce qu'il a : ses bras qui s'allongent, son traversin, une basket, une brioche de minuit. Une oie dodue, Édredon,
// veille sur lui et mord qui s'approche par le haut.
// Maigre et léger : il touche de loin, et s'envole tôt. Presque rien au départ, redoutable une fois réveillé.
// Les valeurs sont propres à ce jeu. Champs des coups et des tirs : voir src/data/movesets/base.js.
//
// Jauge « Réveil » (src/sim/reveil.js) : retenu (0,1 %), échauffé (10 %), sérieux (50 %), Grand Réveil (100 %, pour un temps).
// `eveille` : un coup par palier ; `poussee` : ce que chaque palier ajoute au recul ; `detente` : ce qui part quand il lâche sa
// sieste ; `depense` : la part de jauge que coûte le coup ; `epuise` : il la vide, et fatigue.
//
// Son corps est dessiné par le code, traits cernés et couleurs à plat (src/render/echalas.js). Dans une animation, `etire` : les
// bras qui s'allongent jusqu'à la zone de frappe, `vise` : ceux qui la montrent seulement ; `lampe` : sa frontale part au bout de son
// élastique ; `brandit` : ce qu'il a en main ; `mine` : son visage ; `nuit` : ce qui se passe autour de lui (src/render/chambre.js) ;
// `yeux` : il les ouvre en grand.
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { PAS_DE_COURSE, PAS_DE_SPRINT, ancrer, foulee, statureDe } from '../squelette.js';

const LAINE = 0xffd9a0; // étoffes
const PLUME = 0xf4f7ff; // traversin, oie
const LUNE = 0xffe27a; // l'éveil
const MIE = 0xf0b25a; // brioche

// ---------- animations ----------
// Sa garde de combat : le dos rond, le cou tombant, les bras tendus pour tenir le danger à distance. Les coups en dépendent
// (`corps`, plus bas) : y toucher change leurs zones.
const debout = { hancheG: 12, genouG: 14, hancheD: -10, genouD: 12 };
const garde = { buste: 13, tete: 16, torsion: 4, epauleG: 92, coudeG: 12, epauleD: 78, coudeD: 20, ...debout };
const enLAir = { hancheG: 34, genouG: 46, hancheD: -14, genouD: 40, bassin: 0 };
const craintif = { epauleG: 46, coudeG: 100, epauleD: 30, coudeD: 106 };
const fente = { hancheG: 40, genouG: 40, hancheD: -32, genouD: 12 };
const tasse = { hancheG: 74, genouG: 112, hancheD: 20, genouD: 104 };
// Les pieds sont posés au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`). `lever` : un seul l'est.
const pose = ({ lever = false, ...p } = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }, { lever }));
const attaque = (membre, preparation, active, recuperation = {}, options = {}) => ({
  type: 'attaque', ...(membre && { membre }), preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});
const enSuite = (poses, options) => ({ type: 'suite', poses: poses.map(([image, p]) => [image, pose(p)]), ...options });

// Aux aguets : voûté, les mains ramenées devant la bouche, les genoux qui se cherchent ; il change sans cesse de pied.
// Les deux premières poses portent les plus grands écarts, les deux autres passent entre elles.
const GUET = [
  pose({ ...craintif, buste: 27, tete: -10, hancheG: 16, genouG: 24, hancheD: -8, genouD: 16 }), pose({ ...craintif, buste: 30, tete: -18, torsion: -12, epauleG: 34, coudeG: 112, hancheG: 5, genouG: 14, hancheD: -15, genouD: 26 }),
  pose({ ...craintif, buste: 28, tete: -8, torsion: 2, epauleD: 30, coudeD: 118, hancheG: 9, genouG: 18, hancheD: -13, genouD: 22 }), pose({ ...craintif, buste: 25, tete: -16, torsion: 14, epauleG: 42, coudeG: 104, hancheG: 14, genouG: 22 }),
];

export const ANIMATIONS_ECHALAS = {
  ...ANIMATIONS,
  // Laissé tranquille, il pique du nez et se réveille en sursaut ; plus tard, il se gratte le ventre, gêné. `mine` : datée, ici.
  repos: {
    type: 'cycle', periode: 1050, mine: [[0, 'inquiet'], [270, 'dort'], [372, 'panique'], [430, 'inquiet'], [760, 'blase'], [985, 'inquiet']],
    poses: [
      ...GUET, ...GUET,
      pose({ buste: 18, tete: 32, epauleG: 74, epauleD: 62 }), pose({ descente: 0.05, buste: 32, tete: 44, epauleG: 40, epauleD: 34 }), pose({ buste: -8, tete: -14, epauleG: 118, epauleD: 110, coudeG: 30 }), pose({ ...craintif, buste: 10, tete: -4 }),
      ...GUET, ...GUET,
      pose({ buste: 10, tete: 4, epauleG: 8, coudeG: 20, epauleD: 30, coudeD: 92 }), ...[104, 82, 104, 82, 104].map((coudeD, i) => pose({ buste: 8, tete: 6, torsion: i % 2 ? 8 : 2, epauleG: 6, coudeG: 18, epauleD: 26, coudeD })), pose({ ...craintif, buste: 14, tete: 4 }), pose({ ...craintif, buste: 17, tete: -2 }),
    ],
    // De plus en plus froissé : il se voûte, puis il halète.
    selonDegats: [{ des: 0 }, { des: 40, souffle: 1.6, voute: 3 }, { des: 80, souffle: 3.6, voute: 9 }, { des: 120, souffle: 5.2, voute: 15 }],
  },
  // Sur la pointe des pieds, les mains prêtes à le protéger.
  marche: { type: 'cycle', periode: 44, poses: [pose({ hancheG: 30, genouG: 12, hancheD: -26, genouD: 16, buste: 20, tete: -4, epauleG: 52, epauleD: 62, coudeG: 78, coudeD: 70 }), pose({ hancheG: 4, genouG: 10, hancheD: 14, genouD: 52, buste: 14, tete: 2, epauleG: 58, epauleD: 56, coudeG: 84, coudeD: 84 }), pose({ hancheG: -26, genouG: 16, hancheD: 30, genouD: 12, buste: 20, tete: -4, epauleG: 62, epauleD: 52, coudeG: 70, coudeD: 78 }), pose({ hancheG: 14, genouG: 52, hancheD: 4, genouD: 10, buste: 14, tete: 2, epauleG: 56, epauleD: 58, coudeG: 84, coudeD: 84 })] },
  // Il court penché en arrière, les jambes parties devant, les bras qui flottent derrière.
  course: { type: 'cycle', periode: 24, poses: foulee(PAS_DE_COURSE, 0.05, (bras) => ({ buste: -8, tete: 6, torsion: 12 * bras, epauleG: -58 - 22 * bras, coudeG: 26, epauleD: -58 + 22 * bras, coudeD: 26 })) },
  sprint: { type: 'cycle', periode: 18, poses: foulee(PAS_DE_SPRINT, 0.07, (bras) => ({ buste: 34, tete: -14, torsion: 10 * bras, epauleG: -96 - 14 * bras, coudeG: 8, epauleD: -96 + 14 * bras, coudeD: 8 })) },
  saut: { type: 'pose', pose: pose({ ...enLAir, buste: 2, tete: -6, epauleG: 158, coudeG: 14, epauleD: 142, coudeD: 20 }) },
  chute: {
    type: 'cycle', periode: 16,
    poses: [pose({ ...enLAir, buste: 4, tete: 10, epauleG: 128, coudeG: 30, epauleD: -118, coudeD: 24 }), pose({ ...enLAir, buste: -4, tete: 2, epauleG: 92, coudeG: 44, epauleD: -84, coudeD: 40, hancheG: 10, hancheD: 8 })],
  },
  chuteRapide: { type: 'pose', pose: pose({ ...enLAir, buste: 0, tete: 0, epauleG: 172, coudeG: 4, epauleD: 168, coudeD: 4, hancheG: 4, genouG: 6, hancheD: -2, genouD: 6 }) },
  garde: { type: 'pose', pose: pose({ descente: 0.14, buste: 20, tete: 24, epauleG: 92, coudeG: 118, epauleD: 84, coudeD: 124 }) },
  accroupi: { type: 'pose', pose: pose({ ...tasse, buste: 42, tete: 20, epauleG: 30, coudeG: 30, epauleD: 18, coudeD: 30 }) },
  esquive: { type: 'pose', pose: pose({ buste: -36, tete: -20, torsion: -18, avance: -0.16, epauleG: 30, coudeG: 20, epauleD: 10, coudeD: 26 }) },
  esquiveAir: { type: 'pose', pose: pose({ ...enLAir, buste: 36, tete: 30, epauleG: 60, coudeG: 110, epauleD: 52, coudeD: 116, hancheG: 88, genouG: 124, hancheD: 70, genouD: 118 }) },
  porte: { type: 'pose', pose: pose({ buste: 10, epauleG: 92, coudeG: 10, epauleD: 86, coudeD: 12, ...fente }) },
  coupEnSaisie: { type: 'pose', pose: pose({ buste: 26, tete: 30, epauleG: 92, coudeG: 12, epauleD: 88, coudeD: 14, ...fente }), elan: pose({ buste: -22, tete: -24, epauleG: 96, coudeG: 10, epauleD: 90, coudeD: 12, ...fente }) },

  // Il arrive en glissant sur ses semelles, dérape, s'affale sur son oie… et se relève en bâillant, à peine rassuré.
  entree: enSuite([
    [0, { buste: -26, tete: -14, epauleG: 84, epauleD: 88, coudeG: 4, coudeD: 4, hancheG: 34, genouG: 8, hancheD: 10, genouD: 20 }], [30, { buste: -30, tete: -20, epauleG: 130, epauleD: -110, hancheG: 46, genouG: 10, hancheD: 4, genouD: 40 }],
    [46, { ...tasse, buste: 58, tete: 26, epauleG: 110, epauleD: 90, coudeG: 30, coudeD: 30 }], [66, { buste: -12, tete: -24, epauleG: 158, coudeG: 30, epauleD: 150, coudeD: 36 }], [88, { buste: 20, tete: 30 }], [110, { ...craintif, buste: 18, tete: -2 }],
  ], { nuit: 'glissade', mine: [[0, 'panique'], [64, 'baille'], [84, 'dort'], [100, 'inquiet']], sons: [[2, 'froisse'], [30, 'freinage'], [46, 'couic'], [64, 'baille']] }),
  // Trois façons de fêter la victoire. Il affiche 0,1 %, et hausse les épaules.
  victoire: enSuite([
    [0, {}], [24, { buste: 2, tete: -6, epauleG: 20, coudeG: 30, epauleD: 128, coudeD: 40 }], [74, { buste: -6, tete: 14, epauleG: 52, coudeG: 92, epauleD: -42, coudeD: -78 }], [90, { buste: 0, tete: 8, epauleG: 34, coudeG: 92, epauleD: -28, coudeD: -78 }], [106, { buste: -6, tete: 14, epauleG: 52, coudeG: 92, epauleD: -42, coudeD: -78 }], [150, {}],
  ], { nuit: 'affiche', mine: [[0, 'dort'], [24, 'ouverts'], [70, 'blase'], [150, 'dort']], sons: [[26, 'reveilMatin'], [74, 'froisse']] }),
  // Un bol de lait plus grand que lui, et une oie qui attend sa part.
  victoireBol: enSuite([
    [0, {}], [26, { buste: -8, tete: -14, epauleG: 96, coudeG: 40, epauleD: 90, coudeD: 44 }], [60, { buste: -24, tete: -26, epauleG: 112, coudeG: 54, epauleD: 106, coudeD: 58 }], [130, { buste: 6, tete: 8, epauleG: 84, coudeG: 46, epauleD: 78, coudeD: 50 }], [170, { buste: 12, tete: 24, epauleG: 30, coudeG: 84, epauleD: 24, coudeD: 90 }],
  ], { nuit: 'festin', brandit: 'bol', mine: [[0, 'ouverts'], [60, 'mange'], [130, 'content']], sons: [[26, 'couic'], [62, 'boit'], [92, 'boit'], [134, 'couic']] }),
  // Un éclair blanc le soulève, les yeux grands ouverts… et il s'endort aussitôt.
  victoireEclair: enSuite([
    [0, {}], [20, { descente: 0.1, buste: 20, tete: 12, epauleG: 10, coudeG: 60, epauleD: -10, coudeD: 60 }], [40, { buste: -12, tete: -16, epauleG: -46, coudeG: 30, epauleD: -52, coudeD: 30 }], [104, { buste: -8, tete: -12, epauleG: -40, coudeG: 34, epauleD: -46, coudeD: 34 }], [128, { buste: 34, tete: 40, epauleG: 6, coudeG: 6, epauleD: 0, coudeD: 6 }], [170, { buste: 20, tete: 34 }],
  ], { nuit: 'eclair', mine: [[0, 'dort'], [36, 'eveil'], [112, 'baille'], [136, 'dort']], sons: [[36, 'grandReveil'], [112, 'baille']] }),

  // ○ ○ ○ : des claques de dormeur dérangé, puis les deux bras.
  claqueG: attaque('gantG', { torsion: -18, buste: 4, epauleG: 10, coudeG: 100, epauleD: 30 }, { torsion: 20, buste: 16, avance: 0.1, epauleG: 92, coudeG: 2, epauleD: 10, coudeD: 50 }, { epauleG: 60, coudeG: 40 }, { etire: ['G'], mine: 'panique' }),
  claqueD: attaque('gantD', { torsion: 18, buste: 4, epauleD: 0, coudeD: 110, epauleG: 30 }, { torsion: -20, buste: 17, avance: 0.12, epauleD: 92, coudeD: 2, epauleG: 10, coudeG: 50 }, { epauleD: 50, coudeD: 50 }, { etire: ['D'], mine: 'panique' }),
  deuxMains: attaque('gantG', { buste: -20, tete: -16, epauleG: 166, coudeG: 30, epauleD: 160, coudeD: 34 }, { buste: 34, tete: 4, avance: 0.16, epauleG: 98, coudeG: 2, epauleD: 92, coudeD: 4, ...fente }, { buste: 16 }, { etire: ['G', 'D'], membre2: 'gantD', mine: 'panique' }),

  // Côté : le bras se déroule comme un fouet. Bas : une basket file au ras du sol. Haut : il s'étire jusqu'au plafond.
  manche: attaque('gantD', { torsion: 30, buste: -14, tete: -6, epauleD: -118, coudeD: 40, epauleG: 60 }, { torsion: -26, buste: 30, tete: -4, avance: 0.16, epauleD: 88, coudeD: 0, epauleG: -50, coudeG: 20, ...fente }, { buste: 18, epauleD: 40, coudeD: 30 }, { etire: ['D'] }),
  pantoufle: attaque('botteD', { lever: true, buste: -6, tete: 10, hancheD: -40, genouD: 60, epauleG: 90, epauleD: -50 }, { lever: true, buste: -24, tete: -2, hancheD: 58, genouD: 2, hancheG: -6, genouG: 22, epauleG: -40, epauleD: 84, coudeD: 20 }, { buste: -4 }),
  etirement: attaque('gantG', { ...tasse, buste: 24, tete: 20, epauleG: 20, coudeG: 90, epauleD: 10, coudeD: 90 }, { buste: -8, tete: -30, epauleG: 174, coudeG: 2, epauleD: 180, coudeD: 2, hancheG: 4, genouG: 2, hancheD: -4, genouD: 2 }, { epauleG: 110, epauleD: 100 }, { etire: ['G', 'D'], membre2: 'gantD', mine: 'baille' }),
  somnambule: attaque('gantG', { buste: -14, tete: -4, epauleG: 90, epauleD: 86 }, { buste: 26, tete: 24, avance: 0.16, epauleG: 94, coudeG: 2, epauleD: 90, coudeD: 2, ...fente }, { buste: 16 }, { etire: ['G', 'D'], membre2: 'gantD' }),

  // Smash : le traversin, l'oie qui veille, la chute du lit.
  traversin: attaque('gantD', { torsion: 42, buste: -30, tete: -14, avance: -0.1, epauleG: -60, coudeG: 30, epauleD: -128, coudeD: 24 }, { torsion: -40, buste: 40, tete: -4, avance: 0.24, epauleG: 92, coudeG: 4, epauleD: 88, coudeD: 2, hancheG: 50, genouG: 46, hancheD: -40, genouD: 8 }, { torsion: -20, buste: 26, epauleG: 50, epauleD: 30 }, { brandit: 'traversin', vise: ['G', 'D'], mine: 'effort' }),
  veilleuse: attaque(null, { ...tasse, buste: 30, tete: 30, epauleG: 40, coudeG: 20, epauleD: 30, coudeD: 20 }, { descente: 0.06, buste: -10, tete: -34, epauleG: 150, coudeG: 30, epauleD: 142, coudeD: 34 }, { buste: 10, tete: 10 }, { nuit: 'oie' }),
  chuteDuLit: attaque('gantG', { bassin: 0.34, buste: -10, tete: -20, epauleG: 160, coudeG: 20, epauleD: 152, coudeD: 20, hancheG: 70, genouG: 90, hancheD: 50, genouD: 90 }, { ...tasse, descente: 0.1, buste: 70, tete: 10, epauleG: 60, coudeG: 4, epauleD: -60, coudeD: 4 }, { ...tasse, buste: 50, tete: 24 }, { membre2: 'gantD', mine: 'panique' }),

  // En l'air.
  toupie: attaque('gantG', { ...enLAir, buste: 16, epauleG: 60, coudeG: 90, epauleD: 50, coudeD: 90 }, { ...enLAir, buste: 2, tete: 4, epauleG: 92, coudeG: 2, epauleD: -92, coudeD: 2 }, enLAir, { membre2: 'gantD', tour: 720, mine: 'panique' }),
  savate: attaque('botteD', { ...enLAir, buste: 12, hancheD: 40, genouD: 120 }, { ...enLAir, buste: -28, tete: 10, avance: 0.12, hancheD: 92, genouD: 0, hancheG: -12, genouG: 60, epauleG: -40, epauleD: -60 }, { ...enLAir, hancheD: 40, genouD: 50 }),
  pompon: attaque(null, { ...enLAir, buste: -20, tete: -30, torsion: 10, epauleG: 90, epauleD: 70 }, { ...enLAir, buste: 46, tete: 34, torsion: -10, epauleG: 30, coudeG: 40, epauleD: 20, coudeD: 40, hancheG: 30, hancheD: -50 }, { ...enLAir, buste: 20 }, { lampe: true, mine: 'effort' }),
  bonnet: attaque(null, { ...enLAir, buste: 30, tete: 40, epauleG: 30, epauleD: 20 }, { ...enLAir, buste: -14, tete: -34, epauleG: -40, epauleD: -60 }, enLAir, { lampe: true, mine: 'effort' }),
  talons: attaque('botteG', { ...enLAir, buste: 20, tete: 10, hancheG: 96, genouG: 130, hancheD: 88, genouD: 130, epauleG: 120, epauleD: 112 }, { ...enLAir, buste: -4, tete: 20, hancheG: 6, genouG: 2, hancheD: -2, genouD: 2, epauleG: 166, coudeG: 10, epauleD: 160, coudeD: 10 }, enLAir, { membre2: 'botteD' }),
  brasse: attaque('gantG', { ...tasse, buste: 40, epauleG: 20, epauleD: 10 }, { descente: 0.2, buste: 30, epauleG: 80, coudeG: 2, epauleD: -80, coudeD: 2, ...fente }, {}, { etire: ['G'], membre2: 'gantD' }),

  // ✕ : sa sieste debout, une bulle au nez, puis ses quatre réveils.
  sieste: attaque(null, { descente: 0.05, buste: 22, tete: 38, epauleG: 4, coudeG: 6, epauleD: -2, coudeD: 6, hancheG: 5, genouG: 8, hancheD: -5, genouD: 8 }, {}, {}, { nuit: 'sieste', mine: 'dort' }),
  baillement: attaque('gantG', { buste: 6, tete: 10, epauleG: 110, coudeG: 110, epauleD: 90, coudeD: 110 }, { buste: -10, tete: -20, epauleG: 96, coudeG: 4, epauleD: -60, coudeD: 20 }, {}, { etire: ['G'], mine: 'baille' }),
  sursaut: attaque('gantD', { buste: -16, tete: -10, epauleD: -40, coudeD: 100, epauleG: 70 }, { torsion: -18, buste: 26, tete: -6, avance: 0.16, epauleD: 92, coudeD: 2, epauleG: -30, ...fente }, { buste: 12 }, { etire: ['D'], mine: 'ouverts', yeux: true }),
  brutal: attaque('gantD', { torsion: 24, buste: -24, tete: -10, epauleD: -90, coudeD: 90, epauleG: 80 }, { torsion: -28, buste: 38, tete: -12, avance: 0.22, epauleD: 90, coudeD: 0, epauleG: -60, hancheG: 54, genouG: 50, hancheD: -40, genouD: 8 }, { buste: 20 }, { etire: ['D'], mine: 'eveil', yeux: true }),
  comete: attaque('gantD', { descente: 0.12, buste: 30, tete: -12, epauleG: -60, coudeG: 30, epauleD: -70, coudeD: 40, ...fente }, { buste: 64, tete: -44, avance: 0.2, epauleG: -60, coudeG: 4, epauleD: 158, coudeD: 2, hancheG: 20, genouG: 20, hancheD: -46, genouD: 10 }, { buste: 30, tete: 20 }, { mine: 'eveil', yeux: true }),
  lancerBrioche: attaque('gantD', { torsion: 20, buste: -12, tete: -4, epauleD: -70, coudeD: 80 }, { torsion: -18, buste: 18, epauleD: 124, coudeD: 6, epauleG: 20 }, { epauleD: 60 }, { brandit: 'brioche', mine: 'ouverts' }),
  fringale: attaque(null, { buste: -12, tete: -18, epauleG: 92, coudeG: 92, epauleD: 86, coudeD: 96, hancheG: 8, hancheD: -8 }, { buste: 6, tete: 2, epauleG: 60, coudeG: 90, epauleD: 54, coudeD: 94 }, { buste: 14 }, { brandit: 'bol', mine: 'mange' }),
  sautDuLit: attaque(null, { ...tasse, descente: 0.1, buste: 36, tete: 16, epauleG: -40, epauleD: -50 }, { ...enLAir, buste: -4, tete: -20, epauleG: 174, coudeG: 2, epauleD: 180, coudeD: 2, hancheG: 2, genouG: 4, hancheD: -4, genouD: 4 }, { ...enLAir, epauleG: 130, epauleD: -120 }, { mine: 'panique', etire: ['G', 'D'] }),

  // Smash Final : un doigt levé, 100 %, et tout ce qu'il a retenu d'un coup.
  doigt: attaque('gantD', { buste: -4, tete: -6, epauleG: -20, coudeG: 40, epauleD: 170, coudeD: 6 }, {}, {}, {
    actives: [pose({ torsion: 26, buste: 30, tete: -16, epauleG: 92, coudeG: 2, epauleD: -60, coudeD: 60, ...fente }), pose({ torsion: -26, buste: 30, tete: -16, epauleD: 92, coudeD: 2, epauleG: -60, coudeG: 60, ...fente })], alterne: 3, mine: 'eveil', yeux: true, rafale: true,
  }),
  cent: attaque('gantD', { torsion: 34, buste: -30, tete: -14, epauleD: -120, coudeD: 50, epauleG: 90 }, { torsion: -34, buste: 44, tete: -14, avance: 0.24, epauleD: 90, coudeD: 0, epauleG: -80, hancheG: 56, genouG: 52, hancheD: -42, genouD: 6 }, { buste: 34, tete: 40, epauleG: 6, epauleD: 0, coudeG: 6, coudeD: 6 }, { etire: ['D'], mine: 'eveil', yeux: true }),

  // Saisie et projections.
  saisie: attaque('gantG', { buste: 0, epauleG: 30, coudeG: 90, epauleD: 20, coudeD: 94 }, { buste: 20, avance: 0.16, epauleG: 94, coudeG: 2, epauleD: 90, coudeD: 4, ...fente }, { epauleG: 50, epauleD: 44 }, { etire: ['G', 'D'], membre2: 'gantD' }),
  secouer: attaque('gantG', { buste: -18, tete: -10, epauleG: 110, epauleD: 104 }, { buste: 40, avance: 0.14, epauleG: 92, coudeG: 2, epauleD: 88, coudeD: 2, ...fente }, { buste: 18 }, { membre2: 'gantD' }),
  retourne: attaque('gantD', { buste: 4, epauleG: 92, epauleD: 88 }, { buste: -30, tete: -20, epauleG: 150, coudeG: 4, epauleD: 156, coudeD: 4 }, {}, { tour: 180 }),
  oreiller: attaque('gantG', { ...tasse, buste: 20, epauleG: 60, epauleD: 50 }, { buste: -6, tete: -20, epauleG: 168, coudeG: 4, epauleD: 172, coudeD: 4 }),
  border: attaque('gantG', { buste: -20, epauleG: 140, epauleD: 132 }, { ...tasse, buste: 64, tete: 10, epauleG: 50, coudeG: 4, epauleD: 40, coudeD: 4 }, { buste: 34 }, { membre2: 'gantD' }),
};

// ---------- coups ----------
const corps = (nom) => {
  const { active } = ANIMATIONS_ECHALAS[nom];
  return { avance: active.avance, stature: statureDe(active) + 0.14 };
};
const geste = (nom, animation, duree, degats, zone, ejection, options = {}) => ({
  ...coup(nom, animation, duree, degats, zone, ejection), ...corps(animation), couleur: LAINE, ...options,
});
const invisible = [[0, 0, 0.1], [0, 0, 0]]; // ni zone ni éjection : c'est le tir, ou le repas, qui agit

// Ce qu'il fait de sa sieste, selon ce qu'il a dormi : un bâillement, un sursaut, un vrai coup, ou tout d'un coup.
const reveil = (nom, animation, [preparation, active, recuperation], degats, zone, ejection, vx, options) => geste(nom, animation, [preparation, active, recuperation], degats, zone, ejection, {
  trajet: { debut: preparation, duree: active, vx, vy: 0, vxFin: vx * 0.2 }, persiste: true, couleur: LUNE, ...options,
});

const COUPS = {
  // « Encore cinq minutes ! » : deux claques, puis les deux bras ; il recule d'avoir poussé.
  claque1: geste('Claque de dormeur', 'claqueG', [4, 3, 11], 2.5, [1.16, 1.38, 0.46], [62, 2.2, 0.004], { suite: 'claque2', elan: 3, etourdissement: 18, niveau: 'faible', sons: [[4, 'froisse']] }),
  claque2: geste('Claque en retour', 'claqueD', [4, 3, 12], 3, [1.22, 1.32, 0.46], [60, 2.4, 0.005], { suite: 'claque3', elan: 3.2, etourdissement: 21, niveau: 'faible', sons: [[4, 'froisse']] }),
  claque3: geste('Laissez-moi dormir !', 'deuxMains', [6, 5, 17], 6, [1.32, 1.26, 0.54], [43, 5.2, 0.05], { reaction: 4, niveau: 'moyen', sons: [[6, 'couette']] }),

  // Le bout du bras claque plus fort que le reste.
  manche: geste('Le bras qui traîne', 'manche', [10, 4, 20], 9, [1.36, 1.2, 0.48], [37, 5.6, 0.062], {
    pointe: { zone: { x: 2.16, y: 1.16, rayon: 0.3 }, degats: 11, ejection: { angle: 33, base: 6.2, croissance: 0.072 } }, niveau: 'moyen', sons: [[9, 'couette']],
  }),
  // Une basket part au ras du sol : il faut sauter.
  pantoufle: coup('La basket perdue', 'pantoufle', [8, 3, 19], 0, ...invisible, {
    sansZone: true, rasant: true, couleur: LAINE, sons: [[8, 'froisse']],
    tir: { genre: 'pantoufle', unique: 'remplace', images: [8], x: 0.7, y: 0.2, rayon: 0.19, vitesse: 10, portee: 4.6, rampe: { gravite: 30 }, degats: 5.5, ejection: { angle: 78, base: 4.3, croissance: 0.03 }, trebuche: true, niveau: 'faible', secousse: 0.06 },
  }),
  etirement: geste('Le grand étirement', 'etirement', [6, 7, 18], 8, [0.2, 2.15, 0.52], [87, 6.1, 0.058], { zoneFin: { x: 0.08, y: 2.75, rayon: 0.48 }, ascendant: true, niveau: 'moyen', sons: [[5, 'couette']] }),
  somnambule: geste('La fuite en avant', 'somnambule', [8, 9, 21], 8, [1.1, 1.3, 0.52], [46, 5.6, 0.055], { elan: 12.5, niveau: 'moyen', sons: [[8, 'froisse']] }),

  // Plus il est éveillé, plus le traversin envoie loin.
  traversin: geste('Coup de traversin', 'traversin', [18, 5, 31], 16, [1.56, 1.12, 0.74], [36, 8.4, 0.118], { charge: true, elan: 4, poussee: [0.94, 1, 1.05, 1.12], couleur: PLUME, secousse: 0.36, plumes: true, sons: [[17, 'couette'], [18, 'traversin']] }),
  veilleuse: geste('L’oie qui veille', 'veilleuse', [14, 8, 29], 14.5, [0.1, 2.0, 0.7], [88, 8.3, 0.114], { zoneFin: { x: 0.1, y: 2.95, rayon: 0.72 }, charge: true, ascendant: true, couleur: PLUME, secousse: 0.32, plumes: true, oie: true, sons: [[13, 'cacarde']] }),
  // Il tombe du lit : qui se tient debout à côté s'enfonce dans le plancher.
  chuteDuLit: geste('La chute du lit', 'chuteDuLit', [15, 4, 30], 11.5, [0.95, 0.4, 0.62], [70, 7.2, 0.088], { charge: true, miroir: true, rasant: true, enterre: { images: 42, parPourcent: 0.35 }, secousse: 0.34, sons: [[15, 'plancher']] }),

  toupie: geste('La toupie de panique', 'toupie', [5, 16, 12], 1.8, [0.78, 1.15, 0.56], [80, 1.6, 0], {
    miroir: true, etourdissement: 14, niveau: 'faible', sons: [[5, 'froisse'], [13, 'couette']],
    frappes: [{ images: [0, 4] }, { images: [6, 10] }, { images: [12, 16], degats: 4.4, ejection: { angle: 48, base: 4.9, croissance: 0.056 }, niveau: 'moyen' }],
  }),
  savate: geste('La savate au vol', 'savate', [9, 5, 18], 9, [1.32, 0.98, 0.52], [38, 5.8, 0.076], { niveau: 'moyen', sons: [[9, 'froisse']] }),
  // Sa lampe frontale part au bout de son élastique, derrière lui ou au-dessus.
  pompon: geste('La frontale à retardement', 'pompon', [11, 4, 20], 11.5, [-1.42, 1.36, 0.52], [141, 6.6, 0.1], { niveau: 'moyen', secousse: 0.24, sons: [[10, 'pompon']] }),
  bonnet: geste('La frontale au plafond', 'bonnet', [7, 7, 17], 8, [0.05, 2.45, 0.58], [86, 5.6, 0.07], { ascendant: true, niveau: 'moyen', sons: [[7, 'pompon']] }),
  // Endormi, ses talons repoussent seulement ; dès qu'il s'échauffe, ils enfoncent.
  talons: geste('Les pieds froids', 'talons', [13, 7, 22], 8.5, [0.06, -0.04, 0.5], [52, 4.8, 0.05], { eveille: [null, 'talonsVifs', 'talonsVifs', 'talonsVifs'], niveau: 'moyen', sons: [[13, 'froisse']] }),
  talonsVifs: geste('Les pieds froids', 'talons', [13, 7, 22], 10, [0.06, -0.06, 0.5], [-74, 6, 0.068], { niveau: 'moyen', couleur: LUNE, secousse: 0.24, sons: [[13, 'plancher']] }),
  brasse: geste('La brasse du matin', 'brasse', [6, 10, 20], 6.5, [1.12, 0.5, 0.52], [50, 5.1, 0.043], { miroir: true, rasant: true, sons: [[6, 'froisse']] }),

  // ✕ seul : il s'endort debout, et la jauge monte tant que ✕ est tenu. N'importe qui peut le cueillir. Relâché, il se réveille.
  sieste: coup('Encore cinq minutes', 'sieste', [14, 2, 14], 0, ...invisible, {
    sansZone: true, recolte: 0.34, chargeTouche: 'speciale', detente: ['baillement', 'sursaut', 'brutal', 'comete'], uneFois: true, persiste: true, couleur: LUNE, sons: [[8, 'ronfle']],
  }),
  baillement: reveil('Bâillement', 'baillement', [5, 5, 19], 4, [0.95, 1.35, 0.5], [60, 3.8, 0.03], 2, { niveau: 'faible', sons: [[1, 'baille']] }),
  sursaut: reveil('Réveil en sursaut', 'sursaut', [5, 6, 20], 8.5, [1.12, 1.26, 0.56], [48, 5.6, 0.06], 9, { depense: 0.3, niveau: 'moyen', sons: [[4, 'reveilMatin']] }),
  brutal: reveil('Réveil brutal', 'brutal', [6, 7, 25], 14, [1.16, 1.2, 0.66], [41, 7.6, 0.098], 14, { depense: 0.35, secousse: 0.34, sons: [[4, 'reveilMatin'], [6, 'traversin']] }),
  // Tout d'un coup : il traverse tout le monde, et n'a plus rien.
  comete: reveil('Grand Réveil', 'comete', [8, 12, 32], 15.5, [0.6, 1.12, 0.82], [38, 9.2, 0.118], 27, { epuise: true, degatsBouclier: 2, fend: 0.4, arretImpact: 5, niveau: 'fort', secousse: 0.5, traverse: true, sons: [[2, 'grandReveil'], [8, 'comete']] }),

  // ✕ + côté : une brioche en cloche. Tombée par terre, elle est à qui la ramasse, lui compris. Une seule à la fois.
  brioche: coup('La brioche de minuit', 'lancerBrioche', [12, 3, 14], 0, ...invisible, {
    sansZone: true, couleur: MIE, sons: [[11, 'couette']],
    tir: {
      genre: 'brioche', unique: 'attend', images: [12], x: 0.7, y: 1.75, rayon: 0.21, vitesse: 9, portee: 16, bonds: { gravite: 20, depart: 3.8, elan: 3.4, nombre: 1 },
      ramasse: { duree: 420, soin: 5, portee: 0.95, delai: 24 }, degats: 6, ejection: { angle: 64, base: 4, croissance: 0.03 }, niveau: 'moyen', secousse: 0.1,
    },
  }),
  // ✕ + bas : un grand bol de lait. Long, sans défense ; frappé avant la dernière gorgée, il n'en reste qu'une miette par terre.
  fringale: coup('La fringale de minuit', 'fringale', [56, 2, 24], 0, ...invisible, {
    sansZone: true, soin: { image: 52, points: 10 }, recharge: 480, etiquette: 'Fringale', persiste: true, couleur: MIE, sons: [[8, 'boit'], [24, 'boit'], [40, 'boit'], [60, 'couic']],
    miette: { genre: 'miette', x: 0.3, y: 1.1, rayon: 0.13, vitesse: 2, portee: 20, bonds: { gravite: 24, depart: 5, elan: 2, nombre: 1 }, ramasse: { duree: 360, soin: 4, portee: 0.9, delai: 30, inerte: true }, degats: 0 },
  }),
  // ✕ + haut : droit vers le plafond. Il ne s'accroche à rien avant d'être bien retombé : il faut viser la scène.
  sautDuLit: geste('Le saut du lit', 'sautDuLit', [9, 20, 24], 8, [0.05, 2.1, 0.62], [86, 6.4, 0.06], {
    trajet: { debut: 9, duree: 20, vx: 0.6, vy: 18.5, vyFin: 3, incline: 2.2 }, sansRebord: 72, uneFois: true, chuteLibre: true, persiste: true, ascendant: true, niveau: 'moyen', sons: [[8, 'ressort']],
  }),

  // Smash Final : un doigt levé, « 100 % » écrit dans le ciel, une rafale, et tout part. Après, plus rien.
  centPourCent: coup('100 %', 'doigt', [50, 90, 0], 1.6, [0, 1.5, 7.6], [80, 1, 0], {
    cri: 'Debout !', titre: true, rehit: 6, fige: true, intangible: [0, 140], persiste: true, enchaine: 'centPourCentFin', ultime: true, cinema: true, concentration: true, secousse: 0.1, couleur: LUNE, nuit: 'cent',
    trajet: { debut: 1, duree: 139, vx: 0, vy: 0 }, sons: [[6, 'reveilMatin'], [44, 'grandReveil'], [64, 'couette'], [84, 'couette'], [104, 'couette'], [124, 'couette']],
  }),
  centPourCentFin: coup('100 %', 'cent', [16, 6, 62], 21, [0, 1.5, 7.6], [48, 12, 0.13], {
    intangible: [0, 24], persiste: true, ultime: true, cinema: true, briseGarde: true, epuise: true, secousse: 0.9, ralenti: 45, niveau: 'ko', couleur: LUNE, nuit: 'centFin',
    trajet: { debut: 1, duree: 21, vx: 0, vy: 0 }, sons: [[16, 'comete'], [52, 'baille']],
  }),
};

const projection = (nom, animation, degats, ejection, son = 'couette') => coup(nom, animation, [0, 3, 22], degats, [0, 0, 0], ejection, { sansZone: true, couleur: LAINE, sons: [[1, son]] });
const aerien = { neutre: 'toupie', avant: 'savate', arriere: 'pompon', haut: 'bonnet', bas: 'talons' };

export const MOVESET_ECHALAS = {
  animations: ANIMATIONS_ECHALAS,
  effets: true, // impacts et élans détaillés
  // À peine plus grand que les autres, et très léger : il va vite, et s'envole tôt.
  physique: {
    hauteur: 1.98, vitesseCourse: 7.9, vitesseSprint: 12, accelerationSol: 88, frictionSol: 56, poids: 0.95,
    vitesseSaut: 12.7, vitesseDoubleSaut: 11.4, accelerationAir: 74, frictionAir: 30, accelerationProjete: 30, frictionProjete: 8,
  },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  // `depart` : ce qu'il lui reste toujours ; `paliers` : où commencent échauffé, sérieux et Grand Réveil ; `vigueur` : la force de ses
  // coups à chacun, et `las` : pendant la fatigue ; `allure` : sa course, fatigué puis au Grand Réveil ; `coup` : points par % infligé ;
  // `esquive` : par coup qui le traverse ; après `patience` images sans rien, il perd `baisse` par image ; `pleine` : durée du Grand
  // Réveil ; `fatigue` : celle qui suit ; `garde` : la part qu'il conserve d'une vie à l'autre.
  jauge: {
    genre: 'reveil', nom: 'Jauge de Réveil', noms: ['Retenu', 'Échauffé', 'Sérieux', 'Réveillé'], depart: 0.1, paliers: [10, 50, 100], vigueur: [0.92, 1, 1.1, 1.2], las: 0.85, allure: [0.72, 1.12],
    coup: 1.2, esquive: 14, patience: 200, baisse: 0.07, pleine: 480, fatigue: 100, garde: 0.25,
  },
  bruits: { pas: 'froisse', rechargeEnCours: 'froisse', rechargePrete: 'couic', recolte: 'ronfle', rendort: 'baille' },
  victoires: ['victoire', 'victoireBol', 'victoireEclair'],
  accueil: 'victoire',
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'claque1', avant: 'manche', haut: 'etirement', bas: 'pantoufle' },
      // R1 : les mêmes coups sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'manche', haut: 'etirement', bas: 'pantoufle' },
    },
    course: 'somnambule',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'traversin', haut: 'veilleuse', bas: 'chuteDuLit' },
    speciale: { neutre: 'sieste', cote: 'brioche', haut: 'sautDuLit', bas: 'fringale', final: 'centPourCent' },
    releve: 'brasse', // en se relevant ou en quittant le rebord
  },
  // Ses longs bras attrapent de loin.
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 7, active: 4, recuperation: 27 }, zone: { x: 1.14, y: 1.25, rayon: 0.46 }, tenue: { x: 0.95, y: 0 } },
  coupSaisie: { nom: 'Coup de tête assoupi', degats: 1.5, delai: 15 },
  projections: {
    avant: projection('Secouer la couette', 'secouer', 8, [38, 7.3, 0.066]),
    arriere: projection('Se retourner dans son lit', 'retourne', 9, [42, 7.4, 0.068]),
    haut: projection('Bataille d’oreillers', 'oreiller', 7, [88, 8, 0.062], 'traversin'),
    bas: projection('Border', 'border', 6.5, [72, 5.8, 0.044]),
  },
};
