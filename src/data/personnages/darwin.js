// Charles Darwin, en hommage au naturaliste. Ni force ni foudre : il observe, siffle, et laisse le vivant faire le reste.
// Ses propres coups ne pèsent pas lourd ; ses animaux, si. Lent à se préparer, il devient plus fort à mesure qu'il apprend.
// Les valeurs sont propres à ce jeu. Champs des coups et des tirs : voir src/data/movesets/base.js.
//
// Jauge « Évolution Adaptative » (src/sim/evolution.js) : observation, adaptation, sélection naturelle.
// `evolue` : la forme que prend ce coup à chaque palier ; `observe` : ce qu'il rapporte en touchant ; `animal` : un animal le donne.
//
// Dans une animation, `tient` : l'objet qu'une main sort (src/data/figures.js) ; `faune` : l'animal, ou la scène, qui
// l'accompagne (src/render/faune.js). Il ne décide de rien : c'est la zone, ou le tir, qui touche.
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { PAS_DE_COURSE, PAS_DE_SPRINT, ancrer, foulee, statureDe } from '../squelette.js';

const PLUME = 0xf3e7cf; // plumes et papier
const FEUILLE = 0xa9cf6a; // le vivant
const TERRE = 0xc7a271; // poussière sous les pattes

// ---------- animations ----------
// Un vieux monsieur un peu voûté, posé, qui regarde avant d'agir.
const jambes = { hancheG: 15, genouG: 15, hancheD: -10, genouD: 13, descente: 0.012 };
const garde = { buste: 10, tete: -2, epauleG: 34, coudeG: 62, epauleD: 8, coudeD: 66, mainG: 0.8, mainD: 0.5, ...jambes };
const accroupi = { hancheG: 82, genouG: 124, hancheD: 4, genouD: 116, descente: 0 };
const enLAir = { hancheG: 34, genouG: 56, hancheD: -4, genouD: 44, bassin: 0 };
const fente = { hancheG: 34, genouG: 36, hancheD: -28, genouD: 10 };
const ouvertes = { mainG: 1, mainD: 1 };
// Les pieds sont posés au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`).
const pose = (p = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }));
const pas = (p) => ancrer({ ...garde, ...p }, { lever: true });
const attaque = (membre, preparation, active, recuperation = {}, options = {}) => ({
  type: 'attaque', membre, preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});

// Très abîmé, il avance plus voûté (degrés ajoutés au buste).
const PEINE = [{ des: 75, voute: 5 }, { des: 115, voute: 10 }];
// Les figures où il siffle : la main monte aux lèvres, puis montre le chemin à l'animal.
const siffler = (lacher, fin) => [[0, 'siffle'], [lacher, 'envoie'], [fin, null]];

export const ANIMATIONS_DARWIN = {
  ...ANIMATIONS,
  // Un papillon se pose sur sa main : il le note. Plus tard, il examine une feuille à la loupe, et la range.
  repos: {
    type: 'cycle', periode: 138,
    poses: [pose(), pose({ buste: 12, epauleG: 37, coudeG: 65, epauleD: 10, descente: 0.022 })],
    figures: [[0, 'naturaliste'], [150, 'papillon'], [318, 'note'], [334, 'noteBis'], [350, 'note'], [366, 'noteBis'], [382, 'note'], [420, 'naturaliste'], [560, 'loupe'], [640, 'loupePres'], [730, 'loupe'], [770, 'rangeSac'], [806, 'naturaliste']], periodeFigures: 940,
    // Plus il encaisse, moins il flâne : il s'éponge le front, puis reprend son souffle. Le regard, lui, reste curieux.
    selonDegats: [
      { des: 40, figures: [[0, 'naturaliste'], [170, 'loupe'], [250, 'loupePres'], [320, 'rangeSac'], [356, 'naturaliste'], [500, 'front'], [570, 'naturaliste']], periodeFigures: 680 },
      { des: 75, souffle: 1.6, figures: [[0, 'las'], [140, 'front'], [214, 'las'], [350, 'note'], [366, 'noteBis'], [382, 'note'], [410, 'las']], periodeFigures: 540 },
      { des: 115, souffle: 2.6, figures: [[0, 'souffle'], [180, 'las'], [260, 'front'], [330, 'naturaliste']], periodeFigures: 430 },
    ],
  },
  marche: {
    type: 'cycle', periode: 50, selonDegats: PEINE,
    poses: [
      pas({ hancheG: 23, genouG: 8, hancheD: -20, genouD: 14, torsion: -5, epauleG: -12, coudeG: 22, epauleD: 16, coudeD: 34 }),
      pas({ hancheG: 7, genouG: 9, hancheD: 2, genouD: 40, epauleG: 2, coudeG: 24, epauleD: 4, coudeD: 32 }),
      pas({ hancheG: -20, genouG: 14, hancheD: 23, genouD: 8, torsion: 5, epauleG: 18, coudeG: 30, epauleD: -6, coudeD: 30 }),
      pas({ hancheG: 2, genouG: 40, hancheD: 7, genouD: 9, epauleG: 2, coudeG: 26, epauleD: 4, coudeD: 32 }),
    ],
  },
  course: {
    type: 'cycle', periode: 28, selonDegats: PEINE,
    poses: foulee(PAS_DE_COURSE, 0.028, (bras) => ({ buste: 15, tete: -8, torsion: 9 * bras, epauleD: 12 + 24 * bras, coudeD: 74 + 10 * bras, epauleG: 10 - 32 * bras, coudeG: 74 - 14 * bras, ...ouvertes })),
  },
  // Une main retient la sacoche.
  sprint: {
    type: 'cycle', periode: 22, selonDegats: PEINE,
    poses: foulee(PAS_DE_SPRINT, 0.045, (bras) => ({ buste: 26, tete: -15, torsion: 13 * bras, epauleD: 4 + 14 * bras, coudeD: 44 + 10 * bras, epauleG: 16 - 58 * bras, coudeG: 74 - 24 * bras, ...ouvertes })),
  },
  saut: { type: 'pose', pose: pose({ ...enLAir, buste: 6, tete: -8, epauleG: 104, coudeG: 34, epauleD: 26, coudeD: 50, hancheG: 52, genouG: 80, hancheD: -10, genouD: 50, ...ouvertes }) },
  chute: {
    type: 'cycle', periode: 50,
    poses: [
      pose({ ...enLAir, buste: 6, tete: 9, epauleG: 118, coudeG: 24, epauleD: -56, coudeD: 28, hancheG: 28, genouG: 38, hancheD: -12, genouD: 32, ...ouvertes }),
      pose({ ...enLAir, buste: 1, tete: 7, epauleG: 76, coudeG: 34, epauleD: -28, coudeD: 40, hancheG: 18, genouG: 44, hancheD: 2, genouD: 26, ...ouvertes }),
    ],
  },
  chuteRapide: { type: 'pose', pose: pose({ ...enLAir, buste: 14, tete: 12, epauleG: 148, coudeG: 18, epauleD: 30, coudeD: 30, hancheG: 14, genouG: 20, hancheD: -4, genouD: 24, ...ouvertes }) },
  garde: { type: 'pose', tient: { carnet: 'G' }, pose: pose({ descente: 0.07, buste: 16, tete: 14, epauleG: 82, coudeG: 92, epauleD: 70, coudeD: 108, ...ouvertes, paumeG: 40, paumeD: 40 }) },
  accroupi: { type: 'pose', pose: pose({ ...accroupi, buste: 26, tete: -10, epauleG: 54, coudeG: 60, epauleD: 36, coudeD: 76 }) },
  esquive: { type: 'pose', pose: pose({ buste: -18, tete: 12, torsion: -22, avance: -0.18, genouG: 42, genouD: 46, epauleG: 88, coudeG: 62, epauleD: -40, coudeD: 44, ...ouvertes }) },
  esquiveAir: { type: 'pose', pose: pose({ ...enLAir, buste: 22, tete: 16, epauleG: 66, coudeG: 108, epauleD: 56, coudeD: 110, hancheG: 74, genouG: 110, hancheD: 46, genouD: 98 }) },
  porte: { type: 'pose', pose: pose({ buste: 8, epauleG: 100, coudeG: 16, epauleD: 96, coudeD: 22, ...ouvertes, ...fente }) },
  // Une main tient, l'autre tapote du carnet.
  coupEnSaisie: {
    type: 'pose', tient: { carnet: 'D' }, pose: pose({ buste: 14, torsion: 16, epauleG: 100, coudeG: 16, epauleD: 102, coudeD: 16, mainG: 1, ...fente }),
    elan: pose({ buste: 2, torsion: -14, epauleG: 103, coudeG: 16, epauleD: 146, coudeD: 76, mainG: 1, ...fente }),
  },

  // « L'expédition du Beagle » : il débarque, scrute l'horizon à la longue-vue, la range ; la barque s'efface derrière lui.
  entree: {
    type: 'suite', faune: 'barque', sons: [[2, 'vague'], [30, 'pas'], [58, 'mouette'], [118, 'sacoche']], sourire: 0.15,
    poses: [[0, pose({ hancheG: 40, genouG: 52, hancheD: -14, genouD: 20, buste: 16, hauteur: 0.34, avance: -0.55 })], [20, pose({ hancheG: 52, genouG: 40, hancheD: -20, genouD: 30, buste: 20, hauteur: 0.34, avance: -0.34 })], [36, pose({ buste: 18, descente: 0.10 })], [50, pose()]],
    figures: [[0, null], [52, 'longuevue'], [104, 'rangeSac'], [128, 'naturaliste']],
  },
  // Trois façons de fêter la victoire, tirées au sort. Assis sur un rocher, il note ; un pinson s'envole de sa main.
  victoire: {
    type: 'suite', faune: 'rocher', poses: [[0, pose()]], figures: [[0, 'naturaliste'], [16, 'assisNote'], [34, 'assisNoteBis'], [52, 'assisNote'], [70, 'assisNoteBis'], [96, 'assisPinson'], [196, 'assisFerme']],
    sourire: 0.45, sons: [[18, 'plume'], [56, 'plume'], [100, 'pinson'], [176, 'ailes'], [202, 'carnet']],
  },
  // Une tortue géante à ses côtés, la main sur sa carapace.
  victoireTortue: {
    type: 'suite', faune: 'compagne', poses: [[0, pose()]], figures: [[0, 'naturaliste'], [40, 'carapace']], sourire: 0.6, sons: [[6, 'tortue'], [44, 'tortue']],
  },
  // À son bureau, il referme son grand livre, et regarde la caméra avec satisfaction.
  victoireBureau: {
    type: 'suite', faune: 'bureau', poses: [[0, pose()]], figures: [[0, 'bureauEcrit'], [22, 'bureauEcritBis'], [44, 'bureauEcrit'], [66, 'bureauEcritBis'], [96, 'bureauLit'], [150, 'bureauFerme']],
    sourire: 0.8, sons: [[6, 'plume'], [48, 'plume'], [148, 'livre']], plan: { avance: [60, 170], distance: 3.1, hauteur: 1.25 },
  },

  // ○ ○ ○ : le carnet fermé, la sacoche, puis un fossile ; les pages s'envolent.
  carnet1: attaque('gantD', { torsion: -22, buste: 0, epauleD: 118, coudeD: 84, epauleG: 52, coudeG: 64 },
    { torsion: 22, buste: 18, tete: -6, avance: 0.14, epauleD: 88, coudeD: 8, epauleG: -18, coudeG: 50, hancheG: 28, genouG: 28, hancheD: -24, genouD: 8 }, { torsion: 6, epauleD: 56, coudeD: 60 }, { tient: { carnet: 'D' } }),
  sacoche2: attaque('gantG', { torsion: 30, buste: 6, epauleG: -36, coudeG: 40, epauleD: 20, coudeD: 60 },
    { torsion: -34, buste: 16, tete: 6, avance: 0.16, epauleG: 84, coudeG: 14, epauleD: -40, coudeD: 30, ...fente }, { torsion: -10, epauleG: 50, coudeG: 50 }, { faune: 'sacoche' }),
  fossile3: attaque('gantD', { torsion: -30, buste: -8, tete: -4, epauleD: 156, coudeD: 66, epauleG: 66, coudeG: 54 },
    { torsion: 28, buste: 26, tete: -12, avance: 0.2, epauleD: 82, coudeD: 4, epauleG: -36, coudeG: 44, hancheG: 40, genouG: 40, hancheD: -32, genouD: 8 }, { torsion: 8, buste: 16, epauleD: 56, coudeD: 50 }, { tient: { fossile: 'D' } }),

  // Côté + ○ : le carnet s'ouvre, un pinson en jaillit. Bas + ○ : un coup de sifflet. Haut + ○ : la sacoche s'ouvre d'un coup.
  pinson: attaque(null, { buste: 6, epauleG: 60, coudeG: 92, epauleD: 56, coudeD: 96 }, { buste: 15, tete: -4, avance: 0.12, epauleG: 82, coudeG: 30, epauleD: 80, coudeD: 32, ...ouvertes, ...fente }, { epauleG: 60, coudeG: 64 }, { figures: [[0, 'carnetFerme'], [7, 'carnetOuvert'], [25, null]] }),
  tortue: attaque('gantD', { buste: 4, epauleD: 88, coudeD: 128, epauleG: 40, coudeG: 70 }, { buste: 20, tete: -4, avance: 0.08, epauleD: 78, coudeD: 12, mainD: 1, epauleG: 20, coudeG: 60, ...fente }, { epauleD: 50, coudeD: 60 }, { tient: { sifflet: 'D' }, faune: 'pousse' }),
  envol: attaque(null, { descente: 0.10, buste: 24, tete: 8, torsion: -18, epauleG: 20, coudeG: 70, epauleD: -6, coudeD: 62, ...ouvertes },
    { descente: 0, buste: -6, tete: -24, epauleG: 158, coudeG: 14, epauleD: 150, coudeD: 18, ...ouvertes, hancheG: 12, genouG: 5, hancheD: -12, genouD: 5 }, { epauleG: 80, coudeG: 50, epauleD: 70, coudeD: 50, ...ouvertes }, { faune: 'envol' }),
  // Il presse le pas, et la sacoche part la première.
  precipite: attaque('gantD', { buste: 20, tete: -12, epauleG: -40, coudeG: 30, epauleD: 40, coudeD: 70, ...fente },
    { buste: 38, tete: -26, torsion: 20, avance: 0.3, epauleD: 82, coudeD: 24, epauleG: -60, coudeG: 24, hancheG: 40, genouG: 56, hancheD: -54, genouD: 32 }, { buste: 28, tete: -8, ...fente }, { faune: 'sacoche' }),

  // Smash : un iguane fouette, une frégate s'élève, deux tortues écartent tout.
  fouette: attaque('gantD', { torsion: -26, buste: -4, tete: -2, avance: -0.08, epauleD: 120, coudeD: 100, epauleG: 62, coudeG: 72, hancheG: 20, genouG: 22, hancheD: -24, genouD: 40 },
    { torsion: 14, buste: 22, tete: -8, avance: 0.16, epauleD: 88, coudeD: 6, mainD: 1, epauleG: -24, coudeG: 48, hancheG: 46, genouG: 46, hancheD: -38, genouD: 8 }, { buste: 14, epauleD: 60, coudeD: 50 }, { faune: 'queue' }),
  fregate: attaque('gantD', { ...accroupi, buste: 26, tete: 2, epauleG: 40, coudeG: 80, epauleD: 30, coudeD: 86 },
    { descente: 0, buste: -6, tete: -28, epauleD: 168, coudeD: 10, epauleG: 60, coudeG: 40, ...ouvertes, hancheG: 13, genouG: 5, hancheD: -13, genouD: 5 }, { epauleD: 96, coudeD: 60, ...ouvertes }, { faune: 'fregate' }),
  cortege: attaque(null, { descente: 0.08, buste: 20, tete: -8, epauleG: 30, coudeG: 110, epauleD: 30, coudeD: 110 },
    { descente: 0.08, buste: 8, tete: 4, epauleG: 76, coudeG: 8, epauleD: -76, coudeD: 8, ...ouvertes, paumeG: 60, paumeD: 60 }, { epauleG: 40, coudeG: 40, epauleD: -30, coudeD: 40, ...ouvertes }, { faune: 'cortege' }),

  // En l'air.
  moulinet: attaque('gantD', { ...enLAir, buste: 14, epauleG: 60, coudeG: 90, epauleD: 40, coudeD: 96 }, { ...enLAir, buste: 6, epauleG: 96, coudeG: 8, epauleD: -92, coudeD: 6, ...ouvertes }, enLAir, { tour: 720, faune: 'sacoche' }),
  longuevue: attaque('gantD', { ...enLAir, torsion: -26, buste: -12, tete: -4, epauleD: 168, coudeD: 50, epauleG: 130, coudeG: 50 },
    { ...enLAir, torsion: 24, buste: 24, tete: -10, avance: 0.1, epauleD: 78, coudeD: 4, epauleG: 40, coudeG: 40, hancheG: 50, genouG: 58, hancheD: -14, genouD: 32 }, { ...enLAir, buste: 12, epauleD: 46, coudeD: 40 }, { tient: { longuevue: 'D' } }),
  revers: attaque('gantD', { ...enLAir, torsion: 24, buste: 14, epauleD: 50, coudeD: 96, epauleG: 60, coudeG: 72 },
    { ...enLAir, torsion: -34, buste: 12, tete: 14, epauleD: -96, coudeD: 4, epauleG: 70, coudeG: 36, hancheG: 36, genouG: 40, hancheD: -22, genouD: 22 }, { ...enLAir, epauleD: -46, coudeD: 34 }, { faune: 'sacoche' }),
  nuee: attaque('gantD', { ...enLAir, buste: 14, epauleD: -10, coudeD: 60, epauleG: 40, coudeG: 60, hancheG: 62, genouG: 88, hancheD: 28, genouD: 82 },
    { ...enLAir, buste: -6, tete: -24, epauleD: 176, coudeD: 14, epauleG: -16, coudeG: 32, ...ouvertes, hancheG: 14, genouG: 24, hancheD: -10, genouD: 24 }, { ...enLAir, epauleD: 88, coudeD: 60 }, { faune: 'nuee' }),
  fossiles: attaque('gantD', { ...enLAir, buste: 18, tete: 10, epauleG: 110, coudeG: 50, epauleD: 150, coudeD: 60, hancheG: 84, genouG: 112, hancheD: 70, genouD: 110 },
    { ...enLAir, buste: 30, tete: 14, epauleD: 26, coudeD: 4, epauleG: 110, coudeG: 30, ...ouvertes, mainD: 0, hancheG: 30, genouG: 60, hancheD: -14, genouD: 60 }, { ...enLAir, buste: 14 }, { tient: { fossile: 'D' } }),
  redresse: attaque('gantD', { ...accroupi, buste: 42, tete: -14, epauleG: 56, coudeG: 30, epauleD: 50, coudeD: 30 },
    { ...accroupi, buste: 32, tete: -22, epauleG: 86, coudeG: 10, epauleD: -60, coudeD: 10, ...ouvertes }, {}, { faune: 'sacoche' }),

  // Spéciales ✕. Le sifflet appelle : l'animal sort d'un nuage de feuilles et de poussière.
  lezard: attaque(null, { buste: 8 }, { buste: 14 }, {}, { figures: siffler(10, 24) }),
  iguane: attaque(null, { buste: 8 }, { buste: 14 }, {}, { figures: siffler(15, 32) }),
  geante: attaque(null, { buste: 8 }, { buste: 14 }, {}, { figures: siffler(21, 40) }),
  // Carnet ouvert contre lui, un peu de côté ; touché, il écrit (`inscrit`).
  adaptation: attaque(null, { buste: 12, epauleG: 62, coudeG: 90, epauleD: 50, coudeD: 104 }, { descente: 0.05, buste: 16, tete: 8, epauleG: 66, coudeG: 82, epauleD: 58, coudeD: 100 }, {}, { figures: [[0, 'note'], [36, null]], inscrit: ['note', 'noteBis'] }),
  // Une poignée de graines, jetée au ras du sol.
  graines: attaque('gantD', { torsion: -24, buste: 10, epauleD: -50, coudeD: 40, epauleG: 50, coudeG: 60 },
    { descente: 0.08, torsion: 20, buste: 30, tete: -10, avance: 0.12, epauleD: 70, coudeD: 6, mainD: 1, epauleG: -20, coudeG: 44, ...fente }, { buste: 18, epauleD: 44, coudeD: 40 }),
  // Le grand oiseau le tient par les bretelles : il pend, une main sur sa sacoche.
  beagle: attaque(null, { descente: 0.12, buste: 12, tete: -14, epauleD: 92, coudeD: 120, epauleG: 30, coudeG: 50 },
    { ...enLAir, buste: 4, tete: -10, epauleG: 138, coudeG: 30, epauleD: 14, coudeD: 40, ...ouvertes, hancheG: 20, genouG: 32, hancheD: -8, genouD: 26 }, { ...enLAir, epauleG: 90, coudeG: 30, epauleD: -30, coudeD: 30, ...ouvertes }, { faune: 'beagle' }),

  // Smash Final : le livre s'ouvre ; à la fin, il le referme, ajuste son lorgnon, et le range.
  origine: attaque(null, { epauleG: 62, coudeG: 90, epauleD: 58, coudeD: 94 }, { buste: 12, tete: -6, epauleG: 86, coudeG: 24, epauleD: 84, coudeD: 26, ...ouvertes, ...fente }, {}, { figures: [[0, 'carnetFerme'], [10, 'livreGrand']] }),
  arbre: attaque(null, { buste: 6, epauleG: 86, coudeG: 24, epauleD: 84, coudeD: 26, ...ouvertes }, { buste: -4, tete: -12, epauleG: 130, coudeG: 14, epauleD: 124, coudeD: 16, ...ouvertes, ...fente }, {}, { figures: [[0, 'livreGrand'], [30, 'carnetFerme'], [38, 'carnetClos'], [50, 'lorgnon'], [76, 'rangeSac'], [93, null]], jusquAuBout: true }),

  // Saisie et projections.
  saisie: attaque('gantD', { buste: 4, epauleG: 40, coudeG: 90, epauleD: 30, coudeD: 96, ...ouvertes }, { buste: 17, avance: 0.18, epauleG: 94, coudeG: 8, epauleD: 91, coudeD: 10, ...ouvertes, ...fente }, { epauleG: 58, coudeG: 52, epauleD: 48, coudeD: 62 }, { membre2: 'gantG' }),
  derive: attaque('gantD', { buste: 0, epauleG: 60, coudeG: 90, epauleD: 50, coudeD: 96, ...ouvertes }, { buste: 20, avance: 0.22, epauleG: 100, coudeG: 6, epauleD: 100, coudeD: 6, ...ouvertes, paumeG: 70, paumeD: 70, ...fente }, {}, { membre2: 'gantG' }),
  retour: attaque('gantD', { buste: 2, epauleG: 86, coudeG: 30, epauleD: 88, coudeD: 30, ...ouvertes }, { buste: 18, torsion: 22, epauleD: 100, coudeD: 4, epauleG: 90, coudeG: 10, ...ouvertes, ...fente }, {}, { tour: 180 }),
  migration: attaque('gantD', { buste: 16, descente: 0.12, epauleG: 40, coudeG: 40, epauleD: 34, coudeD: 44, ...ouvertes }, { descente: 0, buste: -4, tete: -26, epauleG: 152, coudeG: 12, epauleD: 160, coudeD: 10, ...ouvertes }, {}, { membre2: 'gantG', faune: 'nuee' }),
  specimen: attaque('gantD', { buste: 0, epauleG: 96, coudeG: 30, epauleD: 158, coudeD: 60 }, { descente: 0.18, buste: 40, tete: -12, epauleD: 52, coudeD: 6, epauleG: 46, coudeG: 14 }, { buste: 18 }, { tient: { carnet: 'D' } }),
};

// ---------- coups ----------
const corps = (nom) => {
  const { active } = ANIMATIONS_DARWIN[nom];
  return { avance: active.avance, stature: statureDe(active) };
};
const geste = (nom, animation, duree, degats, zone, ejection, options = {}) => ({ ...coup(nom, animation, duree, degats, zone, ejection), ...corps(animation), ...options });
// Un coup donné par un animal : c'est de lui que viennent les vrais dégâts, et presque toutes ses observations.
const bete = (nom, animation, duree, degats, zone, ejection, options = {}) => geste(nom, animation, duree, degats, zone, ejection, { animal: true, observe: 6, couleur: PLUME, ...options });
const invisible = [[0, 0, 0.1], [0, 0, 0]]; // ni zone ni éjection : c'est le tir qui agit

// Le pinson : un bec fin file plus vite et plus loin, un gros bec frappe plus fort. `bec` : sa forme (src/render/faune.js).
const pinson = (bec, tir, options) => ({
  ...coup('Le bec du pinson', 'pinson', [10, 3, 15], 0, ...invisible), sansZone: true, animal: true, observe: 6, couleur: PLUME, sons: [[4, 'carnet'], [10, 'pinson']],
  tir: { genre: 'pinson', bec, images: [10], x: 0.8, y: 1.2, rayon: 0.19, ejection: { angle: 42, base: 3.6, croissance: 0.03 }, niveau: 'moyen', secousse: 0.06, ...tir }, ...options,
});
// Un animal appelé au sifflet : il court au ras du sol, frappe, et repart.
const invocation = (espece, animation, [preparation, recuperation], tir, options) => ({
  ...coup('La sélection naturelle', animation, [preparation, 3, recuperation], 0, ...invisible), sansZone: true, persiste: true, animal: true, couleur: TERRE, sons: [[3, 'sifflet'], [preparation, espece]],
  tir: { genre: espece, images: [preparation], x: 0.95, rampe: { gravite: 30 }, ...tir }, ...options,
});
// La plante : elle retient un instant celui qu'elle touche, tout le long de sa tige.
const liane = (portee, options) => ({
  ...coup('La lutte pour l’existence', 'graines', [15, 3, 22], 0, ...invisible), sansZone: true, persiste: true, observe: 7, couleur: FEUILLE, sons: [[13, 'graines'], [16, 'liane']],
  tir: { genre: 'liane', images: [15], x: 0.95, y: 0.5, rayon: 0.27, vitesse: 14, portee, longueur: 12, degats: 5, immobilise: 26, colle: true, ejection: { angle: 72, base: 2.6, croissance: 0.006 }, etourdissement: 16, niveau: 'faible', secousse: 0.05 }, ...options,
});

const COUPS = {
  // « Le naturaliste ».
  carnet1: geste('Carnet relié', 'carnet1', [4, 3, 12], 2.5, [0.98, 1.24, 0.44], [60, 2.2, 0.004], { suite: 'sacoche2', elan: 3, etourdissement: 18, niveau: 'faible', sons: [[4, 'carnet']] }),
  sacoche2: geste('Coup de sacoche', 'sacoche2', [6, 4, 13], 3.5, [1.08, 1.04, 0.48], [58, 2.4, 0.005], { suite: 'fossile3', elan: 3.2, etourdissement: 23, niveau: 'faible', sons: [[6, 'sacoche']] }),
  fossile3: geste('Le fossile', 'fossile3', [9, 4, 21], 7, [1.18, 1.16, 0.52], [38, 5.6, 0.058], { elan: 3, niveau: 'moyen', sons: [[9, 'fossile'], [10, 'papiers']] }),

  pinson: pinson('fin', { vitesse: 20, portee: 7.4, degats: 5 }, { evolue: [null, 'pinsonMoyen', 'pinsonGros'] }),
  pinsonMoyen: pinson('moyen', { vitesse: 16.5, portee: 6.6, degats: 6.5, ejection: { angle: 42, base: 4.2, croissance: 0.04 } }),
  pinsonGros: pinson('gros', { vitesse: 13, portee: 6.4, degats: 9, rayon: 0.23, ejection: { angle: 40, base: 5, croissance: 0.055 }, secousse: 0.12 }),
  // La tortue avance en poussant : devant elle, ni coup ni petit tir ne l'arrête.
  tortue: bete('La tortue des Galápagos', 'tortue', [13, 20, 20], 8, [0.9, 0.48, 0.48], [26, 6.6, 0.052], {
    zoneFin: { x: 1.95, y: 0.48, rayon: 0.52 }, carapace: { debut: 11, fin: 33, part: 0.4 }, fend: 0.3, rasant: true, couleur: TERRE, niveau: 'moyen', secousse: 0.16, sons: [[2, 'sifflet'], [13, 'tortue'], [23, 'tortue']],
  }),
  envol: bete('L’envol des espèces', 'envol', [8, 17, 19], 2.2, [0.45, 2.0, 0.5], [86, 2, 0], {
    ascendant: true, observe: 5, niveau: 'faible', etourdissement: 14, sons: [[7, 'sacoche'], [8, 'ailes'], [14, 'ailes'], [20, 'ailes']],
    frappes: [
      { images: [0, 4], aspire: { x: 0.1, y: 1.5 } }, { images: [6, 10], zone: { x: -0.25, y: 2.25, rayon: 0.52 }, aspire: { x: 0.1, y: 1.6 } },
      { images: [12, 17], degats: 4.6, zone: { x: 0.12, y: 2.6, rayon: 0.56 }, ejection: { angle: 88, base: 6.3, croissance: 0.064 }, niveau: 'moyen' },
    ],
  }),
  precipite: geste('Pas pressé', 'precipite', [8, 8, 22], 7, [0.8, 0.98, 0.54], [44, 5.5, 0.052], { elan: 12, niveau: 'moyen', sons: [[8, 'sacoche']] }),

  fouette: bete('La queue de l’iguane', 'fouette', [18, 6, 31], 15.5, [1.55, 0.72, 0.74], [37, 8.4, 0.122], { charge: true, secousse: 0.34, couleur: TERRE, sons: [[4, 'sifflet'], [18, 'queue']] }),
  fregate: bete('La frégate', 'fregate', [15, 9, 29], 14.5, [0.08, 2.4, 0.84], [89, 8.5, 0.118], { charge: true, ascendant: true, secousse: 0.32, sons: [[14, 'mouette'], [15, 'ailes']] }),
  cortege: bete('Le cortège des tortues', 'cortege', [15, 10, 28], 13, [0.9, 0.46, 0.5], [30, 7.4, 0.102], { zoneFin: { x: 1.55, y: 0.46, rayon: 0.52 }, charge: true, miroir: true, rasant: true, couleur: TERRE, secousse: 0.3, sons: [[3, 'sifflet'], [15, 'tortue']] }),

  moulinet: geste('Moulinet de sacoche', 'moulinet', [7, 16, 13], 1.8, [0.66, 1.02, 0.55], [80, 1.6, 0], {
    miroir: true, etourdissement: 14, niveau: 'faible', sons: [[7, 'sacoche'], [15, 'sacoche']],
    frappes: [{ images: [0, 4] }, { images: [6, 10] }, { images: [12, 16], degats: 4.2, ejection: { angle: 48, base: 4.8, croissance: 0.054 }, niveau: 'moyen' }],
  }),
  longuevue: geste('Coup de longue-vue', 'longuevue', [11, 5, 18], 9, [1.14, 1.0, 0.5], [38, 5.7, 0.076], { niveau: 'moyen', sons: [[11, 'laiton']] }),
  revers: geste('Revers de sacoche', 'revers', [9, 5, 20], 9, [-1.18, 1.12, 0.54], [140, 6, 0.088], { niveau: 'moyen', sons: [[9, 'sacoche']] }),
  nuee: bete('Nuée de pinsons', 'nuee', [8, 8, 17], 8, [0.08, 2.25, 0.62], [86, 5.6, 0.07], { ascendant: true, niveau: 'moyen', observe: 4, sons: [[8, 'pinson'], [9, 'ailes']] }),
  fossiles: geste('Chute de fossile', 'fossiles', [14, 7, 22], 9.5, [0.12, -0.04, 0.48], [-74, 6, 0.064], { couleur: TERRE, niveau: 'moyen', secousse: 0.22, sons: [[14, 'fossile']] }),
  redresse: geste('Sacoche en cercle', 'redresse', [6, 10, 20], 6, [1.0, 0.5, 0.5], [50, 5, 0.042], { miroir: true, rasant: true, sons: [[6, 'sacoche']] }),

  // ✕ seul : l'animal dépend de ce qu'il a appris.
  selection: invocation('lezard', 'lezard', [11, 15], { y: 0.2, rayon: 0.2, vitesse: 17, portee: 5.6, degats: 5, ejection: { angle: 50, base: 3.4, croissance: 0.022 }, niveau: 'faible', secousse: 0.05 }, { observe: 7, evolue: [null, 'selectionIguane', 'selectionTortue'] }),
  // Au bout de sa course, l'iguane fouette tout ce qui l'entoure.
  selectionIguane: invocation('iguane', 'iguane', [16, 18], {
    y: 0.28, rayon: 0.28, vitesse: 9.5, portee: 7.6, degats: 9.5, explose: true, eclatement: { rayon: 1.45 }, ejection: { angle: 42, base: 5.6, croissance: 0.066 }, niveau: 'moyen', secousse: 0.16,
  }, { observe: 8 }),
  selectionTortue: invocation('tortue', 'geante', [22, 22], { y: 0.5, rayon: 0.5, vitesse: 5, portee: 6.6, degats: 15, encaisse: 1, ejection: { angle: 40, base: 7.4, croissance: 0.104 }, niveau: 'fort', secousse: 0.32, chargeBouclier: 1 }, { observe: 9 }),
  // ✕ + bas : il note ce qui le frappe. Rien ne touche ? Il n'a rien appris.
  adaptation: coup('L’adaptation', 'adaptation', [4, 26, 15], 0, ...invisible, {
    adapte: { debut: 4, fin: 30, part: [0.5, 0.5, 0.35], observe: 14 }, recharge: 150, etiquette: 'Analyse', sansZone: true, persiste: true, couleur: PLUME, sons: [[1, 'carnet']],
  }),
  lutte: liane(5, { evolue: [null, 'lutteLongue', 'lutteLongue'] }),
  lutteLongue: liane(6.6),
  // ✕ + haut : un grand oiseau de mer le soulève. Rien ne le protège, surtout d'en haut.
  beagle: bete('L’envol du Beagle', 'beagle', [13, 35, 20], 1.4, [0, 2.15, 0.72], [40, 3.4, 0.01], {
    rehit: 12, niveau: 'faible', observe: 3, trajet: { debut: 13, duree: 35, vx: 1.5, vy: 11, vyFin: 2.4, incline: 4.2 }, abrege: { des: 24, vx: 5, vy: 5 },
    uneFois: true, chuteLibre: true, persiste: true, ascendant: true, sons: [[3, 'sifflet'], [12, 'mouette'], [14, 'grandesAiles'], [28, 'grandesAiles'], [41, 'grandesAiles']],
  }),

  // Smash Final : le livre attire, les époques défilent, puis l'arbre du vivant rejette tout.
  origine: coup('L’Origine des espèces', 'origine', [56, 150, 0], 1.2, [0, 1.5, 7.6], [80, 1, 0], {
    titre: true, rehit: 10, fige: true, intangible: [0, 206], persiste: true, enchaine: 'origineArbre', ultime: true, cinema: true, concentration: true, secousse: 0.1, couleur: PLUME, animal: true, faune: 'epoques',
    attire: { images: [14, 56], x: 1.5, y: 1.2, portee: 9, force: 9 }, trajet: { debut: 1, duree: 205, vx: 0, vy: 0 },
    sons: [[2, 'carnet'], [10, 'pagesFolles'], [56, 'vague'], [86, 'grandesAiles'], [112, 'tortue'], [136, 'volcan'], [166, 'mouette'], [184, 'pinson']],
  }),
  origineArbre: coup('L’Origine des espèces', 'arbre', [16, 6, 80], 22, [0, 1.5, 7.6], [52, 12, 0.13], {
    intangible: [0, 24], persiste: true, ultime: true, cinema: true, briseGarde: true, secousse: 0.9, ralenti: 45, niveau: 'ko', couleur: FEUILLE, animal: true, faune: 'arbre',
    trajet: { debut: 1, duree: 21, vx: 0, vy: 0 }, sons: [[2, 'arbre'], [50, 'livre'], [84, 'sacoche']],
  }),
};

const projection = (nom, animation, degats, ejection, son = 'sacoche') => coup(nom, animation, [0, 3, 22], degats, [0, 0, 0], ejection, { sansZone: true, couleur: PLUME, sons: [[1, son]] });
const aerien = { neutre: 'moulinet', avant: 'longuevue', arriere: 'revers', haut: 'nuee', bas: 'fossiles' };

export const MOVESET_DARWIN = {
  animations: ANIMATIONS_DARWIN,
  effets: true, // impacts et élans détaillés
  // Posé au sol, souple en l'air, ni lourd ni léger.
  physique: {
    vitesseCourse: 7.3, vitesseSprint: 10.9, accelerationSol: 92, frictionSol: 72, poids: 0.98,
    vitesseSaut: 12.3, vitesseDoubleSaut: 11.3, accelerationAir: 78, frictionAir: 34, accelerationProjete: 32, frictionProjete: 8,
  },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  // `paliers` : où commencent l'adaptation et la sélection naturelle ; `noms` : ce qu'affiche le portrait ; `vigueur` : force de
  // ses animaux à chaque palier ; `esquive` : ce que rapporte une esquive au dernier moment ; `garde` : la part qu'il conserve en
  // perdant une vie ; `adaptations` : ce que change chaque leçon, une seule fois (dégâts reçus, distance d'esquive, hauteur du saut).
  jauge: {
    genre: 'evolution', nom: 'Évolution Adaptative', paliers: [34, 67], noms: ['Observation', 'Adaptation', 'Sélection'], vigueur: [1, 1.05, 1.12], esquive: 11, garde: 0.7,
    adaptations: { physique: 0.7, projectile: 1.25, aerienne: 1.12 },
  },
  bruits: { pas: 'pas', rechargePrete: 'carnet', rechargeEnCours: 'papier' },
  victoires: ['victoire', 'victoireTortue', 'victoireBureau'],
  accueil: 'victoireTortue',
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'carnet1', avant: 'pinson', haut: 'envol', bas: 'tortue' },
      // R1 : les mêmes coups sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'pinson', haut: 'envol', bas: 'tortue' },
    },
    course: 'precipite',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'fouette', haut: 'fregate', bas: 'cortege' },
    speciale: { neutre: 'selection', cote: 'lutte', haut: 'beagle', bas: 'adaptation', final: 'origine' },
    releve: 'redresse', // en se relevant ou en quittant le rebord
  },
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 7, active: 4, recuperation: 26 }, zone: { x: 0.85, y: 1.2, rayon: 0.4 } },
  coupSaisie: { nom: 'Coup de carnet en saisie', degats: 1.3, delai: 15 },
  projections: {
    avant: projection('Dérive des continents', 'derive', 7.5, [38, 7.1, 0.064]),
    arriere: projection('Retour d’expédition', 'retour', 8.5, [42, 7.2, 0.066]),
    haut: projection('Migration', 'migration', 6.5, [88, 7.9, 0.06], 'ailes'),
    bas: projection('Classé au carnet', 'specimen', 6, [72, 5.4, 0.04], 'carnet'),
  },
};
