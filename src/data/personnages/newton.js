// Isaac Newton, en hommage au savant. Il ne court pas après son adversaire : il choisit où tombent les choses.
// Une pomme qui pèse sur celui qu'elle touche, une mine qui attend, sept rayons, et une canne pour qui s'approche trop.
// Les valeurs sont propres à ce jeu. Champs des coups et des tirs : voir src/data/movesets/base.js.
//
// Jauge « Quantité de mouvement » (src/sim/elan.js) : elle monte tant qu'il se déplace, et pousse plus fort ses coups classiques.
//
// Dans une animation, `tient` : ce qu'une main porte (src/data/figures.js) ; `gravite` : ce qui l'accompagne, ou la scène qui
// l'entoure (src/render/gravitation.js). Il ne décide de rien : c'est la zone, ou le tir, qui touche.
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { PAS_DE_COURSE, PAS_DE_SPRINT, ancrer, foulee, statureDe } from '../squelette.js';

const IVOIRE = 0xf4f1e6; // vecteurs et craie
const POMME = 0xd8342c;
const AZUR = 0x9db8ff; // la gravité
const LAITON = 0xe3b96a; // pommeau et sphères

// ---------- animations ----------
// Droit, mesuré, un peu hautain : pas un geste de trop. La canne reste dans la main droite.
const jambes = { hancheG: 11, genouG: 9, hancheD: -9, genouD: 8, descente: 0.004 };
const garde = { buste: 2, tete: -3, epauleG: 14, coudeG: 52, epauleD: 6, coudeD: 70, mainG: 0.6, mainD: 0, ...jambes };
const accroupi = { hancheG: 82, genouG: 124, hancheD: 4, genouD: 116, descente: 0 };
const enLAir = { hancheG: 30, genouG: 48, hancheD: -6, genouD: 38, bassin: 0 };
const fente = { hancheG: 34, genouG: 34, hancheD: -30, genouD: 8 };
// Les pieds sont posés au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`).
const pose = (p = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }));
const pas = (p) => ancrer({ ...garde, ...p }, { lever: true });
const CANNE = { canne: 'D' }; // à la main, comme à la promenade
const ARMEE = { canneArmee: 'D' }; // tenue par le bas : c'est le pommeau qui frappe
const attaque = (membre, preparation, active, recuperation = {}, options = {}) => ({
  type: 'attaque', membre, preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), tient: ARMEE, ...options,
});
const simple = (p, options) => ({ type: 'pose', tient: CANNE, pose: pose(p), ...options });

// Très abîmé, il se tient moins droit (degrés ajoutés au buste).
const PEINE = [{ des: 80, voute: 6 }, { des: 120, voute: 12 }];

export const ANIMATIONS_NEWTON = {
  ...ANIMATIONS,
  // Il fait sauter une pomme dans sa main et la regarde retomber ; plus tard, il lance un pendule et en suit le balancement.
  repos: {
    type: 'cycle', periode: 150, tient: CANNE,
    poses: [pose(), pose({ buste: 3, epauleG: 16, coudeG: 54, epauleD: 7, descente: 0.010 })],
    figures: [[0, 'savantDroit'], [190, 'pommeMain'], [226, 'pommeLancee'], [262, 'pommeMain'], [286, 'pommeLancee'], [322, 'pommeMain'], [352, 'pommeObserve'], [450, 'savantDroit'], [620, 'penduleTient'], [652, 'penduleLance'], [676, 'penduleTient'], [850, 'savantDroit']], periodeFigures: 1010,
    // Plus il encaisse, plus il s'appuie sur sa canne ; il redresse sa cravate, puis reprend son souffle. L'esprit, lui, reste clair.
    selonDegats: [
      { des: 40, figures: [[0, 'savantDroit'], [180, 'cravate'], [250, 'savantDroit'], [380, 'pommeMain'], [416, 'pommeLancee'], [452, 'pommeObserve'], [530, 'savantDroit']], periodeFigures: 700 },
      { des: 80, souffle: 1.6, figures: [[0, 'surLaCanne'], [170, 'cravate'], [236, 'surLaCanne'], [400, 'pommeObserve'], [480, 'surLaCanne']], periodeFigures: 590 },
      { des: 120, souffle: 2.7, figures: [[0, 'surLaCanne'], [190, 'aBout'], [330, 'surLaCanne']], periodeFigures: 470 },
    ],
  },
  marche: {
    type: 'cycle', periode: 48, tient: CANNE, selonDegats: PEINE,
    poses: [
      pas({ hancheG: 22, genouG: 6, hancheD: -19, genouD: 12, torsion: -4, buste: 2, epauleG: -12, coudeG: 22, epauleD: 24, coudeD: 30 }),
      pas({ hancheG: 7, genouG: 8, hancheD: 2, genouD: 38, buste: 2, epauleG: 2, coudeG: 24, epauleD: 14, coudeD: 32 }),
      pas({ hancheG: -19, genouG: 12, hancheD: 22, genouD: 6, torsion: 4, buste: 2, epauleG: 18, coudeG: 30, epauleD: 2, coudeD: 30 }),
      pas({ hancheG: 2, genouG: 38, hancheD: 7, genouD: 8, buste: 2, epauleG: 2, coudeG: 26, epauleD: 14, coudeD: 32 }),
    ],
  },
  course: {
    type: 'cycle', periode: 27, tient: CANNE, selonDegats: PEINE,
    poses: foulee(PAS_DE_COURSE, 0.028, (bras) => ({ buste: 9, tete: -5, torsion: 8 * bras, epauleD: 14 + 20 * bras, coudeD: 62 + 8 * bras, epauleG: 10 - 32 * bras, coudeG: 72 - 14 * bras, mainG: 0.6 })),
  },
  sprint: {
    type: 'cycle', periode: 21, tient: CANNE, selonDegats: PEINE,
    poses: foulee(PAS_DE_SPRINT, 0.045, (bras) => ({ buste: 20, tete: -12, torsion: 12 * bras, epauleD: 8 + 34 * bras, coudeD: 64 + 14 * bras, epauleG: 14 - 54 * bras, coudeG: 74 - 24 * bras, mainG: 0.8 })),
  },
  saut: simple({ ...enLAir, buste: 3, tete: -8, epauleG: 96, coudeG: 34, epauleD: 30, coudeD: 46, hancheG: 48, genouG: 74, hancheD: -10, genouD: 46, mainG: 1 }),
  chute: {
    type: 'cycle', periode: 52, tient: CANNE,
    poses: [
      pose({ ...enLAir, buste: 3, tete: 9, epauleG: 110, coudeG: 24, epauleD: -38, coudeD: 30, hancheG: 26, genouG: 36, hancheD: -10, genouD: 30, mainG: 1 }),
      pose({ ...enLAir, buste: 0, tete: 7, epauleG: 76, coudeG: 32, epauleD: -18, coudeD: 40, hancheG: 18, genouG: 42, hancheD: 0, genouD: 26, mainG: 1 }),
    ],
  },
  chuteRapide: simple({ ...enLAir, buste: 8, tete: 12, epauleG: 142, coudeG: 18, epauleD: 30, coudeD: 30, hancheG: 12, genouG: 18, hancheD: -4, genouD: 22, mainG: 1 }),
  // La canne en travers, à deux mains.
  garde: simple({ descente: 0.06, buste: 8, tete: 8, epauleG: 78, coudeG: 84, epauleD: 70, coudeD: 92 }, { tient: ARMEE }),
  accroupi: simple({ ...accroupi, buste: 18, tete: -8, epauleG: 50, coudeG: 56, epauleD: 40, coudeD: 50 }),
  esquive: simple({ buste: -16, tete: 10, torsion: -20, avance: -0.18, genouG: 40, genouD: 44, epauleG: 82, coudeG: 60, epauleD: -34, coudeD: 44, mainG: 1 }),
  esquiveAir: simple({ ...enLAir, buste: 18, tete: 14, epauleG: 66, coudeG: 100, epauleD: 50, coudeD: 96, hancheG: 72, genouG: 106, hancheD: 44, genouD: 94 }),
  porte: simple({ buste: 4, epauleG: 98, coudeG: 16, epauleD: 90, coudeD: 26, mainG: 1, ...fente }, { tient: {} }),
  coupEnSaisie: {
    type: 'pose', tient: ARMEE, pose: pose({ buste: 8, torsion: 14, epauleG: 100, coudeG: 16, epauleD: 92, coudeD: 14, mainG: 1, ...fente }),
    elan: pose({ buste: 0, torsion: -14, epauleG: 102, coudeG: 16, epauleD: 134, coudeD: 76, mainG: 1, ...fente }),
  },

  // `tombe` : l'image où la pomme touche le sol. Assis sous un pommier, il pense. Une pomme tombe à côté de lui : il la regarde, la ramasse, et se relève, décidé.
  entree: {
    type: 'suite', gravite: 'pommier', tombe: 44, sons: [[22, 'feuillage'], [44, 'pommeSol'], [92, 'pas'], [124, 'canne']], sourire: 0.1,
    poses: [[0, pose()]],
    figures: [[0, 'assisPense'], [46, 'assisRegarde'], [70, 'assisPomme'], [92, 'pommeObserve'], [132, 'savantDroit']],
  },
  // Trois façons de fêter la victoire, tirées au sort. Retour au pommier : il note la chute de la dernière pomme.
  victoire: {
    type: 'suite', gravite: 'pommier', tombe: 40, poses: [[0, pose()]], figures: [[0, 'savantDroit'], [16, 'assisRegarde'], [56, 'assisEcrit'], [74, 'assisEcritBis'], [92, 'assisEcrit'], [110, 'assisEcritBis'], [140, 'assisPomme'], [200, 'assisContent']],
    sourire: 0.35, sons: [[40, 'pommeSol'], [60, 'plume'], [94, 'plume'], [202, 'carnet']],
  },
  // Le prisme levé devant lui : un rayon blanc entre, l'arc-en-ciel en sort.
  victoirePrisme: {
    type: 'suite', gravite: 'arcEnCiel', poses: [[0, pose()]], figures: [[0, 'savantDroit'], [30, 'prismeLeve']], sourire: 0.4, sons: [[36, 'prisme'], [58, 'rayons']],
  },
  // Il lève la main : pommes, livres et sphères se mettent en orbite. Il la referme, et tout retombe autour de lui.
  victoireOrbites: {
    type: 'suite', gravite: 'orbites', poses: [[0, pose()]], figures: [[0, 'savantDroit'], [24, 'orbiteLeve'], [176, 'orbiteLache']], sourire: 0.3, sons: [[28, 'gravite'], [180, 'pommeSol'], [188, 'canne']],
  },

  // ○ ○ ○ : les trois lois du mouvement. Inertie, accélération, action et réaction.
  loi1: attaque('gantD', { torsion: -14, buste: 0, epauleD: 62, coudeD: 84, epauleG: 20, coudeG: 60 },
    { torsion: 14, buste: 6, tete: -4, avance: 0.10, epauleD: 82, coudeD: 6, epauleG: -14, coudeG: 50, hancheG: 24, genouG: 22, hancheD: -20, genouD: 8 }, { torsion: 4, epauleD: 52, coudeD: 52 }),
  loi2: attaque('gantD', { torsion: 20, buste: 4, epauleD: 20, coudeD: 96, epauleG: 40, coudeG: 54 },
    { torsion: -16, buste: 10, tete: -2, avance: 0.18, epauleD: 102, coudeD: 2, epauleG: -24, coudeG: 44, ...fente }, { torsion: -4, epauleD: 62, coudeD: 44 }),
  // Le pommeau en avant, à deux mains : la canne le repousse autant qu'elle pousse.
  loi3: attaque('gantD', { torsion: -18, buste: -6, tete: 0, avance: -0.06, epauleD: 12, coudeD: 112, epauleG: 40, coudeG: 96 },
    { torsion: 12, buste: 12, tete: -6, avance: 0.20, epauleD: 78, coudeD: 2, epauleG: 78, coudeG: 24, hancheG: 40, genouG: 38, hancheD: -34, genouD: 6 }, { torsion: 0, buste: -4, avance: -0.06, epauleD: 40, coudeD: 60 }, { membre2: 'gantG' }),

  // Côté + ○ : il écarte la première sphère d'un pendule, et la lâche. Bas + ○ : la canne frappe le sol. Haut + ○ : l'index levé.
  pendule: attaque(null, { buste: 0, torsion: -8, epauleG: 92, coudeG: 10, epauleD: 52, coudeD: 84 }, { buste: 4, tete: 0, torsion: 6, epauleG: 90, coudeG: 10, epauleD: 56, coudeD: 40, mainD: 1 }, { epauleG: 50, coudeG: 40, epauleD: 30, coudeD: 44 }, { tient: {}, gravite: 'pendule' }),
  centre: attaque('gantD', { buste: -4, tete: 4, epauleD: 116, coudeD: 54, epauleG: 40, coudeG: 60 },
    { descente: 0.10, buste: 16, tete: 6, epauleD: 62, coudeD: 2, epauleG: -24, coudeG: 30, mainG: 1, ...fente }, { buste: 6, epauleD: 44, coudeD: 34 }, { tient: CANNE }),
  chutes: attaque(null, { buste: 0, tete: -4, epauleG: 40, coudeG: 100, epauleD: 16, coudeD: 40 }, { buste: -4, tete: -26, epauleG: 166, coudeG: 8, mainG: 1, epauleD: 14, coudeD: 34 }, { epauleG: 70, coudeG: 60 }, { tient: CANNE }),
  // Lancé, il ne s'arrête pas tout de suite : la canne part la première.
  lancee: attaque('gantD', { buste: 12, tete: -8, epauleD: 30, coudeD: 84, epauleG: -36, coudeG: 30, ...fente },
    { buste: 24, tete: -18, torsion: 14, avance: 0.3, epauleD: 86, coudeD: 2, epauleG: -60, coudeG: 24, hancheG: 40, genouG: 54, hancheD: -52, genouD: 30 }, { buste: 16, tete: -6, ...fente }),

  // Smash : un levier, une orbite au-dessus de la tête, une marée des deux côtés.
  levier: attaque('gantD', { torsion: -34, buste: -8, tete: -2, avance: -0.10, epauleD: -64, coudeD: 40, epauleG: 30, coudeG: 90, hancheG: 20, genouG: 20, hancheD: -24, genouD: 38 },
    { torsion: 30, buste: 20, tete: -8, avance: 0.20, epauleD: 86, coudeD: 0, epauleG: 70, coudeG: 36, hancheG: 46, genouG: 46, hancheD: -40, genouD: 6 }, { buste: 10, epauleD: 52, coudeD: 44 }),
  orbite: attaque('gantD', { ...accroupi, buste: 20, tete: 0, epauleG: 34, coudeG: 70, epauleD: 26, coudeD: 80 },
    { descente: 0, buste: -6, tete: -24, epauleD: 170, coudeD: 6, epauleG: 40, coudeG: 40, hancheG: 11, genouG: 4, hancheD: -11, genouD: 4 }, { epauleD: 88, coudeD: 60 }, { gravite: 'orbite' }),
  marees: attaque(null, { descente: 0.02, buste: -6, tete: 2, epauleG: 120, coudeG: 60, epauleD: 118, coudeD: 60 },
    { descente: 0.16, buste: 26, tete: 2, epauleG: 52, coudeG: 4, epauleD: 54, coudeD: 4, ...fente }, { buste: 10, epauleG: 30, coudeG: 40 }, { tient: CANNE }),

  // En l'air.
  revolution: attaque('gantD', { ...enLAir, buste: 8, epauleG: 50, coudeG: 80, epauleD: 36, coudeD: 90 }, { ...enLAir, buste: 2, epauleG: 92, coudeG: 8, epauleD: -90, coudeD: 2, mainG: 1 }, enLAir, { tour: 720 }),
  tangente: attaque('gantD', { ...enLAir, torsion: -26, buste: -10, tete: -2, epauleD: 158, coudeD: 60, epauleG: 110, coudeG: 50 },
    { ...enLAir, torsion: 22, buste: 20, tete: -10, avance: 0.1, epauleD: 72, coudeD: 0, epauleG: 30, coudeG: 40, hancheG: 46, genouG: 54, hancheD: -14, genouD: 30 }, { ...enLAir, buste: 8, epauleD: 44, coudeD: 40 }),
  contrepoids: attaque('gantD', { ...enLAir, torsion: 22, buste: 10, epauleD: 50, coudeD: 92, epauleG: 56, coudeG: 72 },
    { ...enLAir, torsion: -32, buste: 10, tete: 12, epauleD: -94, coudeD: 2, epauleG: 66, coudeG: 36, hancheG: 34, genouG: 38, hancheD: -22, genouD: 22 }, { ...enLAir, epauleD: -44, coudeD: 34 }),
  comete: attaque('gantD', { ...enLAir, buste: 10, epauleD: -6, coudeD: 60, epauleG: 40, coudeG: 60, hancheG: 58, genouG: 84, hancheD: 26, genouD: 78 },
    { ...enLAir, buste: -6, tete: -24, epauleD: 174, coudeD: 6, epauleG: -16, coudeG: 32, mainG: 1, hancheG: 12, genouG: 22, hancheD: -10, genouD: 22 }, { ...enLAir, epauleD: 84, coudeD: 60 }, { gravite: 'comete' }),
  pesanteur: attaque('gantD', { ...enLAir, buste: 8, tete: 10, epauleG: 96, coudeG: 60, epauleD: 128, coudeD: 64, hancheG: 78, genouG: 106, hancheD: 64, genouD: 104 },
    { ...enLAir, buste: 20, tete: 14, epauleD: 34, coudeD: 2, epauleG: 30, coudeG: 20, hancheG: 26, genouG: 56, hancheD: -12, genouD: 56 }, { ...enLAir, buste: 10 }, { tient: CANNE, membre2: 'gantG' }),
  redresse: attaque('gantD', { ...accroupi, buste: 34, tete: -12, epauleG: 52, coudeG: 30, epauleD: 46, coudeD: 30 },
    { ...accroupi, buste: 26, tete: -18, epauleG: 82, coudeG: 10, epauleD: -60, coudeD: 4, mainG: 1 }),

  // Spéciales ✕. La pomme, lancée de la main gauche ; la mine, poussée du pommeau ; le prisme, tenu à bout de bras.
  grenade: attaque('gantG', { torsion: 26, buste: -4, tete: -2, epauleG: -40, coudeG: 52, epauleD: 30, coudeD: 44 },
    { torsion: -22, buste: 10, tete: -6, avance: 0.10, epauleG: 92, coudeG: 8, mainG: 1, epauleD: -10, coudeD: 40, ...fente }, { torsion: -6, epauleG: 50, coudeG: 44 }, { tient: { canne: 'D', pomme: 'G' }, gravite: 'grenade' }),
  puits: attaque('gantD', { torsion: -22, buste: 10, tete: 6, epauleD: -52, coudeD: 20, epauleG: 40, coudeG: 60 },
    { descente: 0.06, torsion: 16, buste: 18, tete: 2, avance: 0.08, epauleD: 52, coudeD: 0, epauleG: -24, coudeG: 44, ...fente }, { buste: 8, epauleD: 36, coudeD: 40 }),
  prisme: attaque(null, { buste: 2, epauleG: 60, coudeG: 60, epauleD: 50, coudeD: 80 }, { buste: 0, epauleG: 88, coudeG: 6, epauleD: 30, coudeD: 60 }, {}, { figures: [[0, 'prismeTend'], [46, null]] }),
  // Il s'accroche à une sphère céleste, tourne avec elle, et la lâche.
  fronde: attaque(null, { ...enLAir, buste: 4, tete: -10, epauleG: 150, coudeG: 14, epauleD: 140, coudeD: 20, mainG: 1, hancheG: 30, genouG: 50, hancheD: -4, genouD: 40 },
    { ...enLAir, buste: 18, tete: -20, epauleG: 150, coudeG: 8, epauleD: -20, coudeD: 20, mainG: 1, hancheG: 6, genouG: 14, hancheD: -18, genouD: 20 }, { ...enLAir, epauleG: 96, coudeG: 30, epauleD: -30, coudeD: 30, mainG: 1 }, { tient: CANNE, gravite: 'fronde' }),

  // Smash Final : il tend la pomme, la lâche ; à la fin, elle lui revient dans la main.
  gravitation: attaque(null, { epauleG: 88, coudeG: 10, epauleD: 20, coudeD: 40 }, { buste: -2, tete: -6, epauleG: 96, coudeG: 8, mainG: 1, epauleD: 20, coudeD: 40, ...fente }, {}, { tient: CANNE, figures: [[0, 'pommeTendue'], [26, 'pommeLachee'], [70, 'orbiteLeve']], jusquAuBout: true }),
  convergence: attaque(null, { epauleG: 150, coudeG: 10, mainG: 1, epauleD: 20, coudeD: 40 }, { buste: 6, tete: 0, epauleG: 90, coudeG: 30, mainG: 0, epauleD: 20, coudeD: 40, ...fente }, {}, { tient: CANNE, figures: [[0, 'orbiteLeve'], [10, 'orbiteLache'], [52, 'pommeMain'], [96, null]], jusquAuBout: true }),

  // Saisie et projections.
  saisie: attaque('gantG', { buste: 0, epauleG: 40, coudeG: 90, epauleD: 30, coudeD: 60, mainG: 1 }, { buste: 11, avance: 0.18, epauleG: 92, coudeG: 6, epauleD: 70, coudeD: 30, mainG: 1, ...fente }, { epauleG: 54, coudeG: 52 }, { tient: CANNE }),
  poussee: attaque('gantD', { buste: -4, epauleG: 60, coudeG: 90, epauleD: 30, coudeD: 104 }, { buste: 14, avance: 0.22, epauleG: 96, coudeG: 6, epauleD: 82, coudeD: 2, mainG: 1, ...fente }, {}, { membre2: 'gantG' }),
  centrifuge: attaque('gantG', { buste: 0, epauleG: 88, coudeG: 26, epauleD: 70, coudeD: 40, mainG: 1 }, { buste: 12, torsion: 18, epauleG: 100, coudeG: 4, epauleD: 30, coudeD: 40, mainG: 1, ...fente }, {}, { tour: 180, tient: CANNE }),
  liberation: attaque('gantG', { buste: 10, descente: 0.10, epauleG: 40, coudeG: 40, epauleD: 26, coudeD: 44, mainG: 1 }, { descente: 0, buste: -4, tete: -26, epauleG: 162, coudeG: 8, epauleD: 20, coudeD: 40, mainG: 1 }, {}, { tient: CANNE }),
  attraction: attaque('gantD', { buste: -2, epauleG: 90, coudeG: 30, epauleD: 130, coudeD: 60, mainG: 1 }, { descente: 0.14, buste: 28, tete: -8, epauleD: 52, coudeD: 2, epauleG: 44, coudeG: 10 }, { buste: 12 }),
};

// ---------- coups ----------
const corps = (nom) => {
  const { active } = ANIMATIONS_NEWTON[nom];
  return { avance: active.avance, stature: statureDe(active) };
};
const geste = (nom, animation, duree, degats, zone, ejection, options = {}) => ({ ...coup(nom, animation, duree, degats, zone, ejection), ...corps(animation), couleur: IVOIRE, ...options });
const invisible = [[0, 0, 0.1], [0, 0, 0]]; // ni zone ni éjection : c'est le tir qui agit
const IMMOBILE = { vx: 0, vy: 0 };

// Une des trois pommes : où elle tombe, devant lui ou derrière, et ce qu'elle a de particulier.
const fruit = (x, propre = {}) => ({ x, ...propre });
// Les sept couleurs du spectre, du rouge, en haut, au violet. Les rayons se croisent à un bras de lui : de près ils frappent
// ensemble, de loin ils se dispersent.
const SPECTRE = [0xff4a3a, 0xff963a, 0xffe34a, 0x58e06a, 0x4ac8ff, 0x5a6cff, 0xb25aff];
const CROISEMENT = 0.82; // m, depuis le prisme
const RAYONS = SPECTRE.map((couleur, i) => {
  const ecart = (i - 3) * 0.085; // m, au départ du prisme
  return { couleur, y: 1.3 - ecart, angle: Math.round((Math.atan2(ecart, CROISEMENT) * 1800) / Math.PI) / 10 };
});

const COUPS = {
  // « Les trois lois du mouvement ».
  loi1: geste('Première loi : l’inertie', 'loi1', [4, 3, 9], 2.5, [1.12, 1.22, 0.44], [60, 2.1, 0.004], { suite: 'loi2', elan: 2.6, etourdissement: 18, niveau: 'faible', sons: [[3, 'canne']] }),
  loi2: geste('Deuxième loi : l’accélération', 'loi2', [6, 4, 12], 4, [1.26, 1.24, 0.47], [56, 2.6, 0.006], { suite: 'loi3', elan: 2.6, accelere: { elan: 6.4, puissance: 1.35 }, etourdissement: 24, niveau: 'faible', sons: [[5, 'canne']] }),
  loi3: geste('Troisième loi : action et réaction', 'loi3', [9, 4, 22], 7.5, [1.34, 1.14, 0.54], [38, 5.8, 0.06], { elan: 3, reaction: 4.6, gravite: 'reaction', niveau: 'moyen', sons: [[9, 'pommeau']] }),

  // Le pendule : la dernière sphère s'échappe. ○ gardé un instant : elle part plus vite, et pousse plus fort.
  pendule: coup('Le pendule de Newton', 'pendule', [13, 3, 13], 0, ...invisible, {
    sansZone: true, charge: true, chargeTouche: 'rapide', chargeEn: 30, couleur: LAITON, sons: [[1, 'pendule'], [13, 'choc']],
    tir: { genre: 'pendule', images: [13], x: 1.02, y: 1.16, rayon: 0.16, vitesse: [13.5, 21], portee: [4.4, 6], degats: [6, 9.5], ejection: { angle: 36, base: 5.2, croissance: 0.05 }, niveau: 'moyen', secousse: 0.1 },
  }),
  // Une onde courte, des deux côtés : elle couche ceux qui ont les pieds au sol, et fait tomber ceux qui sautent.
  centre: geste('Le centre de gravité', 'centre', [12, 5, 21], 7.5, [0.95, 0.34, 0.62], [74, 4.2, 0.034], {
    miroir: true, rasant: true, trebuche: true, pesanteur: { portee: 2.3, force: 0.9 }, gravite: 'onde', niveau: 'moyen', secousse: 0.18, couleur: AZUR, sons: [[12, 'canneSol'], [13, 'gravite']],
  }),
  // Trois pommes tombent, l'une après l'autre ; la dernière est la plus lourde.
  chutes: coup('La chute des corps', 'chutes', [7, 18, 15], 0, ...invisible, {
    sansZone: true, couleur: POMME, sons: [[6, 'feuillage'], [26, 'pommeSol']],
    tir: {
      genre: 'fruit', images: [8, 14, 21], salve: [fruit(0.42), fruit(-0.34), fruit(0.08, { rayon: 0.24, degats: 5.5, ejection: { angle: 80, base: 6, croissance: 0.062 }, niveau: 'moyen', secousse: 0.14 })],
      y: 3.25, rayon: 0.19, vitesse: 0, portee: 3.1, chute: { gravite: 34, depart: -1.5 }, degats: 2.6, ejection: { angle: 86, base: 3.2, croissance: 0.01 }, etourdissement: 16, niveau: 'faible', secousse: 0.05,
    },
  }),
  lancee: geste('La force d’inertie', 'lancee', [8, 9, 22], 7.5, [0.98, 1.0, 0.52], [44, 5.6, 0.054], { elan: 11.5, niveau: 'moyen', sons: [[8, 'canne']] }),

  levier: geste('Le levier', 'levier', [16, 5, 27], 15.5, [1.42, 1.04, 0.70], [37, 8.3, 0.12], { charge: true, elan: 4, secousse: 0.34, couleur: LAITON, sons: [[14, 'canneLourde']] }),
  orbite: geste('L’orbite', 'orbite', [13, 10, 25], 14, [0.1, 2.42, 0.82], [89, 8.4, 0.116], { charge: true, ascendant: true, secousse: 0.3, couleur: LAITON, sons: [[12, 'gravite']] }),
  marees: geste('Les marées', 'marees', [14, 7, 26], 13, [1.05, 0.42, 0.62], [32, 7.3, 0.1], { zoneFin: { x: 1.5, y: 0.42, rayon: 0.6 }, charge: true, miroir: true, rasant: true, gravite: 'maree', couleur: AZUR, secousse: 0.3, sons: [[14, 'canneSol'], [14, 'gravite']] }),

  revolution: geste('La révolution', 'revolution', [7, 16, 13], 1.8, [0.74, 1.06, 0.55], [80, 1.6, 0], {
    miroir: true, etourdissement: 14, niveau: 'faible', sons: [[7, 'canne'], [15, 'canne']],
    frappes: [{ images: [0, 4] }, { images: [6, 10] }, { images: [12, 16], degats: 4.4, ejection: { angle: 48, base: 4.9, croissance: 0.056 }, niveau: 'moyen' }],
  }),
  tangente: geste('La tangente', 'tangente', [11, 5, 19], 9, [1.28, 0.98, 0.52], [38, 5.8, 0.076], { niveau: 'moyen', sons: [[10, 'canne']] }),
  contrepoids: geste('Le contrepoids', 'contrepoids', [9, 5, 20], 9.5, [-1.3, 1.1, 0.54], [140, 6.1, 0.088], { niveau: 'moyen', sons: [[9, 'canne']] }),
  comete: geste('La comète', 'comete', [8, 8, 17], 8, [0.1, 2.28, 0.64], [86, 5.6, 0.07], { ascendant: true, niveau: 'moyen', couleur: LAITON, sons: [[8, 'canne']] }),
  // La canne droite sous lui ; elle alourdit tout ce qui vole autour.
  pesanteur: geste('La pesanteur', 'pesanteur', [14, 8, 22], 10, [0.16, -0.12, 0.5], [-76, 6, 0.066], { pesanteur: { portee: 1.9, force: 0.5 }, gravite: 'poids', niveau: 'moyen', secousse: 0.24, couleur: AZUR, sons: [[14, 'pommeau']] }),
  redresse: geste('Le moment cinétique', 'redresse', [6, 10, 20], 6, [1.1, 0.5, 0.52], [50, 5, 0.042], { miroir: true, rasant: true, sons: [[6, 'canne']] }),

  // ✕ seul : la pomme. Elle rebondit une fois, ou jusqu'à trois si ✕ reste tenu. Sur un adversaire, et sur lui seulement, la
  // gravité augmente un instant. Une seule à la fois.
  pomme: coup('La pomme de Newton', 'grenade', [11, 3, 12], 0, ...invisible, {
    sansZone: true, charge: true, chargeTouche: 'speciale', couleur: POMME, sons: [[10, 'lance']],
    tir: {
      genre: 'pomme', unique: 'attend', images: [11], x: 0.72, y: 1.34, rayon: 0.20, niveau: 'moyen', secousse: 0.12,
      champ: { rayon: 1.5, duree: 46, force: 3.4, poids: 30 },
      paliers: [
        { vitesse: 11, portee: 10, degats: 6.5, bonds: { gravite: 26, depart: 2, elan: 5.4, nombre: 1 }, ejection: { angle: 62, base: 3.8, croissance: 0.032 } },
        { des: 24, vitesse: 12.5, portee: 14, degats: 8.5, bonds: { gravite: 28, depart: 2, elan: 5.2, nombre: 2 }, ejection: { angle: 60, base: 4.2, croissance: 0.04 } },
        { des: 54, vitesse: 13.5, portee: 18, degats: 11, bonds: { gravite: 30, depart: 2, elan: 5, nombre: 3 }, ejection: { angle: 58, base: 4.6, croissance: 0.05 } },
      ],
    },
  }),
  // ✕ + bas : une mine, poussée au ras du sol. Elle s'arme, attend, puis attire et plaque qui s'en approche.
  puits: coup('Le puits de Newton', 'puits', [13, 3, 15], 0, ...invisible, {
    sansZone: true, rasant: true, persiste: true, couleur: AZUR, sons: [[13, 'pommeau'], [14, 'mine']],
    tir: {
      genre: 'mine', unique: 'remplace', images: [13], x: 0.95, y: 0.16, rayon: 0.16, vitesse: 7.5, portee: 14, duree: 720, degats: 9,
      mine: { armement: 36, portee: 0.95, delai: 8, attire: { portee: 2.2, force: 12 }, gravite: 30, frein: 15 },
      eclatement: { rayon: 1.6 }, trebuche: true, ejection: { angle: -78, base: 4.6, croissance: 0.03 }, etourdissement: 30, niveau: 'moyen', secousse: 0.24,
    },
  }),
  // ✕ + côté : le prisme ouvre la lumière en sept rayons. Il ne bouge pas de tout le geste.
  prisme: coup('Le prisme optique', 'prisme', [18, 4, 23], 0, ...invisible, {
    sansZone: true, uneFois: true, trajet: { debut: 1, duree: 28, ...IMMOBILE }, couleur: IVOIRE, sons: [[4, 'prisme'], [18, 'rayons']],
    tir: {
      genre: 'rayon', images: Array(7).fill(18), salve: RAYONS, x: 0.78, rayon: 0.07, vitesse: 34, portee: 7.2, longueur: 1.5, lumiere: true, traverse: 0.3,
      degats: 1.5, ejection: { angle: 40, base: 3.4, croissance: 0.034 }, niveau: 'faible', secousse: 0.03,
    },
  }),
  // ✕ + haut : il tourne autour d'une sphère céleste, puis s'élance là où le stick le montre ; sa course s'incline. Ensuite, plus rien.
  fronde: coup('La fronde gravitationnelle', 'fronde', [20, 17, 20], 7, [0, 0, 0.56], [0, 5.8, 0.056], {
    vise: { max: 26, angle: 68, portee: 0.45 }, trajet: { debut: 20, duree: 17, vitesse: 15.5, frein: 0.45, orbite: { rayon: 0.5, periode: 20 }, courbe: -1.5 },
    uneFois: true, chuteLibre: true, persiste: true, niveau: 'moyen', couleur: LAITON, secousse: 0.18, sons: [[2, 'gravite'], [20, 'fronde']],
  }),

  // Smash Final : la pomme tombe, tout se met à tourner autour d'elle, et tout s'écrase au même point.
  gravitation: coup('La gravitation universelle', 'gravitation', [58, 150, 0], 1.2, [0, 1.5, 7.6], [80, 1, 0], {
    titre: true, rehit: 10, fige: true, intangible: [0, 208], persiste: true, enchaine: 'gravitationFin', ultime: true, cinema: true, concentration: true, secousse: 0.1, couleur: AZUR, gravite: 'systeme',
    attire: { images: [30, 58], x: 1.5, y: 1.2, portee: 9, force: 11 }, trajet: { debut: 1, duree: 207, ...IMMOBILE },
    sons: [[24, 'pommeSol'], [28, 'ondeGravite'], [60, 'gravite'], [104, 'ondeGravite'], [150, 'gravite'], [186, 'ondeGravite']],
  }),
  gravitationFin: coup('La gravitation universelle', 'convergence', [16, 6, 82], 22, [0, 1.5, 7.6], [52, 12, 0.13], {
    intangible: [0, 24], persiste: true, ultime: true, cinema: true, briseGarde: true, secousse: 0.9, ralenti: 45, niveau: 'ko', couleur: LAITON, gravite: 'effondrement',
    trajet: { debut: 1, duree: 21, ...IMMOBILE }, sons: [[2, 'gravite'], [16, 'effondrement'], [58, 'pommeMain']],
  }),
};

const projection = (nom, animation, degats, ejection, son = 'canne') => coup(nom, animation, [0, 3, 22], degats, [0, 0, 0], ejection, { sansZone: true, couleur: IVOIRE, sons: [[1, son]] });
const aerien = { neutre: 'revolution', avant: 'tangente', arriere: 'contrepoids', haut: 'comete', bas: 'pesanteur' };

export const MOVESET_NEWTON = {
  animations: ANIMATIONS_NEWTON,
  effets: true, // impacts et élans détaillés
  // Mobilité moyenne, et plutôt léger : pris de vitesse, il n'a rien pour se dégager.
  physique: {
    vitesseCourse: 7.5, vitesseSprint: 11.3, accelerationSol: 90, frictionSol: 70, poids: 0.98,
    vitesseSaut: 12.3, vitesseDoubleSaut: 11.3, accelerationAir: 78, frictionAir: 32, accelerationProjete: 32, frictionProjete: 8,
  },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  // `paliers` : où commencent l'élan moyen et le maximal ; `noms` : ce qu'affiche le portrait ; `recul` : ce que chacun ajoute au
  // recul de ses coups classiques ; `monte`, `baisse` : points par image, en mouvement et à l'arrêt ; `perte` : par % encaissé.
  jauge: { genre: 'elan', nom: 'Quantité de mouvement', paliers: [40, 85], noms: ['Faible', 'Moyenne', 'Maximale'], recul: [1, 1.08, 1.3], monte: 0.62, baisse: 0.7, perte: 2.5 },
  bruits: { pas: 'pas', rechargeEnCours: 'pommeMain' },
  victoires: ['victoire', 'victoirePrisme', 'victoireOrbites'],
  accueil: 'victoirePrisme',
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'loi1', avant: 'pendule', haut: 'chutes', bas: 'centre' },
      // R1 : les mêmes coups sans avoir à doser l'inclinaison du stick ; le pendule part alors sans charge.
      puissante: { neutre: 'pendule', haut: 'chutes', bas: 'centre' },
    },
    course: 'lancee',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'levier', haut: 'orbite', bas: 'marees' },
    speciale: { neutre: 'pomme', cote: 'prisme', haut: 'fronde', bas: 'puits', final: 'gravitation' },
    releve: 'redresse', // en se relevant ou en quittant le rebord
  },
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 7, active: 4, recuperation: 26 }, zone: { x: 0.85, y: 1.2, rayon: 0.4 } },
  coupSaisie: { nom: 'Coup de pommeau en saisie', degats: 1.3, delai: 15 },
  projections: {
    avant: projection('Poussée', 'poussee', 7.5, [38, 7.1, 0.064], 'pommeau'),
    arriere: projection('Force centrifuge', 'centrifuge', 8.5, [42, 7.3, 0.067]),
    haut: projection('Vitesse de libération', 'liberation', 6.5, [88, 8, 0.06], 'gravite'),
    bas: projection('Attraction terrestre', 'attraction', 6, [72, 5.4, 0.04], 'canneSol'),
  },
};
