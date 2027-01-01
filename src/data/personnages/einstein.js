// Albert Einstein, en hommage au physicien. Ni arme ni machine : il plie l'espace, freine le temps et se sert de la lumière.
// Mobile et imprévisible, il encaisse mal, et ses coups de coude ou de livre ne pèsent pas lourd.
// Les valeurs sont propres à ce jeu. Champs des coups et des tirs : voir src/data/movesets/base.js.
//
// `phenomene` : ce que montre un coup pendant qu'il frappe (src/render/phenomenes.js). Il ne décide de rien : c'est la zone,
// le cercle (x, y, rayon), qui touche. `tient` : l'objet qu'une main sort le temps d'un coup, 'D' ou 'G' (src/data/figures.js).
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { PAS_DE_COURSE, PAS_DE_SPRINT, ancrer, foulee, statureDe } from '../squelette.js';

const LUMIERE = 0xffe3a6; // blanc et or
const ROUGE = 0xff8a66; // une lumière qui s'éloigne

// ---------- animations ----------
// Un vieux professeur un peu voûté, jamais tout à fait en garde : une main explique, l'autre cherche.
const jambes = { hancheG: 18, genouG: 17, hancheD: -11, genouD: 14, descente: 0.015 };
const garde = { buste: 7, tete: 1, epauleG: 46, coudeG: 76, epauleD: 4, coudeD: 82, mainG: 0.9, mainD: 0.6, ...jambes };
const accroupi = { hancheG: 82, genouG: 124, hancheD: 4, genouD: 116, descente: 0 };
const enLAir = { hancheG: 40, genouG: 64, hancheD: -4, genouD: 46, bassin: 0 };
const fente = { hancheG: 38, genouG: 40, hancheD: -31, genouD: 10 };
const ouvertes = { mainG: 1, mainD: 1 };
// Les pieds sont posés au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`).
const pose = (p = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }));
const pas = (p) => ancrer({ ...garde, ...p }, { lever: true });
const attaque = (membre, preparation, active, recuperation = {}, options = {}) => ({
  type: 'attaque', membre, preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});

// La main tourne une fois sur elle-même, le bras tendu.
const cercle = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2;
  return pose({ torsion: 24, buste: 6, avance: 0.12, epauleD: 92 + 11 * Math.sin(a), coudeD: 14 + 11 * Math.cos(a), mainD: 1, paumeD: 62, epauleG: -20, coudeG: 44, hancheG: 26, genouG: 22, hancheD: -24, genouD: 6 });
});

// Très abîmé, il avance plus voûté (degrés ajoutés au buste).
const PEINE = [{ des: 75, voute: 6 }, { des: 115, voute: 11 }];

export const ANIMATIONS_EINSTEIN = {
  ...ANIMATIONS,
  // Une main dans la poche. Il se gratte la tête, une idée lui vient ; plus tard, il consulte sa montre à gousset.
  repos: {
    type: 'cycle', periode: 128,
    poses: [pose(), pose({ buste: 9, epauleG: 49, coudeG: 80, epauleD: 6, descente: 0.024 })],
    figures: [[0, 'savant'], [150, 'cheveux'], [160, 'cheveuxBis'], [170, 'cheveux'], [180, 'cheveuxBis'], [190, 'cheveux'], [236, 'eureka'], [318, 'savant'], [460, 'poche'], [488, 'heure'], [572, 'heureSurpris'], [650, 'poche'], [678, 'savant']], periodeFigures: 800,
    // Plus il encaisse, moins il rêve : il tire sur son pull, s'éponge le front, puis reprend son souffle.
    selonDegats: [
      { des: 38, figures: [[0, 'savant'], [120, 'pull'], [158, 'pullBas'], [190, 'savant'], [330, 'cheveux'], [340, 'cheveuxBis'], [350, 'cheveux'], [396, 'eureka'], [478, 'savant'], [600, 'poche'], [628, 'heure'], [712, 'heureSurpris'], [790, 'poche'], [818, 'savant']], periodeFigures: 900 },
      { des: 75, souffle: 1.6, figures: [[0, 'las'], [130, 'front'], [206, 'las'], [330, 'pull'], [368, 'pullBas'], [400, 'savant']], periodeFigures: 520 },
      { des: 115, souffle: 2.6, figures: [[0, 'souffle'], [170, 'las'], [250, 'front'], [320, 'savant']], periodeFigures: 420 },
    ],
  },
  marche: {
    type: 'cycle', periode: 44, selonDegats: PEINE,
    poses: [
      pas({ hancheG: 25, genouG: 8, hancheD: -22, genouD: 15, torsion: -6, epauleG: -14, coudeG: 22, epauleD: 20, coudeD: 30 }),
      pas({ hancheG: 8, genouG: 9, hancheD: 2, genouD: 44, epauleG: 2, coudeG: 24, epauleD: 2, coudeD: 26 }),
      pas({ hancheG: -22, genouG: 15, hancheD: 25, genouD: 8, torsion: 6, epauleG: 20, coudeG: 30, epauleD: -14, coudeD: 22 }),
      pas({ hancheG: 2, genouG: 44, hancheD: 8, genouD: 9, epauleG: 2, coudeG: 26, epauleD: 2, coudeD: 24 }),
    ],
  },
  course: {
    type: 'cycle', periode: 26, selonDegats: PEINE,
    poses: foulee(PAS_DE_COURSE, 0.035, (bras) => ({ buste: 14, tete: -7, torsion: 11 * bras, epauleD: 10 + 34 * bras, coudeD: 78 + 14 * bras, epauleG: 10 - 34 * bras, coudeG: 78 - 14 * bras, ...ouvertes })),
  },
  // Les coudes s'écartent, la veste vole : il n'a jamais couru comme un athlète.
  sprint: {
    type: 'cycle', periode: 20, selonDegats: PEINE,
    poses: foulee(PAS_DE_SPRINT, 0.055, (bras) => ({ buste: 27, tete: -15, torsion: 17 * bras, epauleD: 16 + 62 * bras, coudeD: 74 + 26 * bras, epauleG: 16 - 62 * bras, coudeG: 74 - 26 * bras, ...ouvertes })),
  },
  saut: { type: 'pose', pose: pose({ ...enLAir, buste: 4, tete: -8, epauleG: 112, coudeG: 36, epauleD: 40, coudeD: 64, hancheG: 56, genouG: 84, hancheD: -12, genouD: 52, ...ouvertes }) },
  // Il cherche son équilibre en tombant.
  chute: {
    type: 'cycle', periode: 46,
    poses: [
      pose({ ...enLAir, buste: 4, tete: 8, epauleG: 132, coudeG: 22, epauleD: -70, coudeD: 26, hancheG: 30, genouG: 40, hancheD: -14, genouD: 34, ...ouvertes }),
      pose({ ...enLAir, buste: -2, tete: 6, epauleG: 78, coudeG: 34, epauleD: -34, coudeD: 40, hancheG: 18, genouG: 46, hancheD: 2, genouD: 28, ...ouvertes }),
    ],
  },
  chuteRapide: { type: 'pose', pose: pose({ ...enLAir, buste: 12, tete: 12, epauleG: 150, coudeG: 18, epauleD: 158, coudeD: 18, hancheG: 14, genouG: 20, hancheD: -4, genouD: 24, ...ouvertes }) },
  garde: { type: 'pose', pose: pose({ descente: 0.07, buste: 13, tete: 12, epauleG: 86, coudeG: 92, epauleD: 74, coudeD: 106, ...ouvertes, paumeG: 40, paumeD: 40 }) },
  accroupi: { type: 'pose', pose: pose({ ...accroupi, buste: 24, tete: -12, epauleG: 56, coudeG: 66, epauleD: 40, coudeD: 80 }) },
  esquive: { type: 'pose', pose: pose({ buste: -22, tete: 14, torsion: -24, avance: -0.2, genouG: 42, genouD: 46, epauleG: 96, coudeG: 60, epauleD: -50, coudeD: 40, ...ouvertes }) },
  esquiveAir: { type: 'pose', pose: pose({ ...enLAir, buste: 20, tete: 16, epauleG: 70, coudeG: 110, epauleD: 60, coudeD: 112, hancheG: 76, genouG: 112, hancheD: 48, genouD: 100 }) },
  porte: { type: 'pose', pose: pose({ buste: 6, epauleG: 101, coudeG: 14, epauleD: 97, coudeD: 20, ...ouvertes, ...fente }) },
  // Une main tient, l'autre donne du livre sur la tête.
  coupEnSaisie: {
    type: 'pose', tient: { livre: 'D' }, pose: pose({ buste: 13, torsion: 18, epauleG: 100, coudeG: 14, epauleD: 104, coudeD: 14, mainG: 1, ...fente }),
    elan: pose({ buste: 0, torsion: -16, epauleG: 104, coudeG: 14, epauleD: 150, coudeD: 74, mainG: 1, ...fente }),
  },
  // Une formule s'écrit dans l'air, l'espace se plie derrière elle, et il en sort en trébuchant : il regarde où il est,
  // tire sur son pull, puis se prépare.
  entree: {
    type: 'suite', poses: [[0, pose()]], figures: [[0, 'trebuche'], [58, 'rattrape'], [72, 'regardeB'], [92, 'regardeA'], [110, 'pull'], [134, 'savant']],
    apparait: 46, phenomene: 'arrivee', sourire: 0.25, sons: [[2, 'formule'], [22, 'repli'], [46, 'deplie'], [58, 'pas']],
  },
  // Trois façons de saluer la fin du combat, tirées au sort. Un tableau noir : il le couvre d'équations, puis se retourne, satisfait.
  victoire: {
    type: 'suite', poses: [[0, pose()]], figures: [[0, 'savant'], [22, 'tableau'], [190, 'satisfait']],
    tourne: [[0, 46], [22, -62], [190, 76]], phenomene: 'tableau', sourire: 0.75, sons: [[14, 'pas'], [30, 'craie'], [70, 'craie'], [112, 'craie'], [152, 'craie']],
    plan: { cote: 0.22 },
  },
  // Quelques notes de violon, et il incline la tête.
  victoireViolon: {
    type: 'suite', poses: [[0, pose()]], figures: [[0, 'violon'], [30, 'violonTire'], [66, 'violon'], [104, 'violonTire'], [150, 'violon'], [178, 'violonTire'], [206, 'violon'], [262, 'violonSalut']],
    tourne: [[0, 74]], phenomene: 'violon', sourire: 0.35, sons: [[26, 'violon']],
  },
  // Il regarde la caméra, sourit, et tire la langue : l'image se fige, comme une photographie ancienne.
  victoirePortrait: {
    type: 'suite', poses: [[0, pose()]], figures: [[0, 'savant'], [14, 'portrait'], [62, 'langue']],
    tourne: [[0, 60], [14, 86]], phenomene: 'portrait', sourire: 0.8, sons: [[74, 'declic']], photo: [76, 96],
    plan: { avance: [16, 60], recule: [120, 210], distance: 2.3, hauteur: 1.5 },
  },

  // ○ ○ ○ : un coup de coude, un coup de livre, puis le livre s'ouvre d'un coup.
  coude: attaque('gantD', { torsion: -26, buste: 2, epauleD: -24, coudeD: 118, epauleG: 52, coudeG: 90 },
    { torsion: 40, buste: 15, avance: 0.2, epauleD: 94, coudeD: 140, mainD: 0, epauleG: 8, coudeG: 80, hancheG: 30, genouG: 28, hancheD: -25, genouD: 8 }, { torsion: 12, epauleD: 44, coudeD: 100 }),
  livre: attaque('gantD', { torsion: -26, buste: -4, epauleD: 142, coudeD: 72, epauleG: 62, coudeG: 60 },
    { torsion: 26, buste: 20, tete: -8, avance: 0.18, epauleD: 90, coudeD: 6, epauleG: -26, coudeG: 48, hancheG: 34, genouG: 32, hancheD: -28, genouD: 8 }, { torsion: 6, epauleD: 62, coudeD: 60 }, { tient: { livre: 'D' } }),
  demonstration: attaque(null, { buste: 0, epauleG: 62, coudeG: 100, epauleD: 58, coudeD: 104 },
    { buste: 13, tete: -4, avance: 0.18, epauleG: 86, coudeG: 24, epauleD: 84, coudeD: 26, ...ouvertes, ...fente }, { epauleG: 64, coudeG: 60, epauleD: 58, coudeD: 64 }, { figures: [[0, 'livreFerme'], [8, 'livreOuvert'], [24, null]] }),

  // Côté + ○ : le bras tendu, la main dessine un cercle. Bas + ○ : il tape du pied. Haut + ○ : un doigt vers le ciel.
  courbure: attaque('gantD', { torsion: -22, buste: 0, epauleD: 30, coudeD: 112, mainD: 1, epauleG: 30, coudeG: 60 }, {}, { torsion: 10, epauleD: 60, coudeD: 52, mainD: 1 }, { actives: cercle, alterne: 1 }),
  equivalence: attaque('botteD', { buste: 2, tete: 10, epauleG: 62, coudeG: 60, epauleD: -30, coudeD: 60, hancheD: 74, genouD: 92, hancheG: -6, genouG: 14 },
    { descente: 0.09, buste: 16, tete: 10, avance: 0.08, epauleG: 40, coudeG: 20, epauleD: 30, coudeD: 18, ...ouvertes, paumeG: 70, paumeD: 70, hancheD: 26, genouD: 30, hancheG: -16, genouG: 34 }, { buste: 10 }),
  ascenseur: attaque('gantD', { descente: 0.08, buste: 10, epauleD: 40, coudeD: 110 }, { descente: 0, buste: -2, tete: -20, epauleD: 170, coudeD: 6, epauleG: -16, coudeG: 30, hancheG: 12, genouG: 4, hancheD: -12, genouD: 4 }, { epauleD: 90, coudeD: 70 }, { figures: [[3, 'index'], [24, null]] }),
  // Il se prend les pieds dans son élan, et part l'épaule la première.
  elan: attaque(null, { buste: 24, tete: -14, epauleG: -50, coudeG: 30, epauleD: 60, coudeD: 70, ...ouvertes, ...fente },
    { buste: 46, tete: -30, torsion: 26, avance: 0.34, epauleG: 128, coudeG: 20, epauleD: -64, coudeD: 24, ...ouvertes, hancheG: 40, genouG: 58, hancheD: -58, genouD: 34 }, { buste: 34, tete: -10, epauleG: 60, coudeG: 30, epauleD: 50, coudeD: 34, ...ouvertes, ...fente }),

  // Smash : l'espace se tend entre ses mains pendant la charge.
  lentille: attaque('gantD', { torsion: -30, buste: -6, tete: -2, avance: -0.1, epauleD: 34, coudeD: 104, epauleG: 60, coudeG: 80, ...ouvertes, hancheG: 22, genouG: 22, hancheD: -24, genouD: 42 },
    { torsion: 8, buste: 18, tete: -10, avance: 0.3, epauleD: 106, coudeD: 6, epauleG: 98, coudeG: 10, ...ouvertes, paumeG: 70, paumeD: 70, hancheG: 54, genouG: 54, hancheD: -43, genouD: 8 }, { buste: 11, avance: 0.1, epauleD: 62, coudeD: 48, epauleG: 58, coudeG: 52, ...ouvertes }, { membre2: 'gantG' }),
  eclipse: attaque('gantD', { ...accroupi, buste: 28, tete: 0, epauleG: 44, coudeG: 84, epauleD: 34, coudeD: 88, ...ouvertes },
    { descente: 0, buste: -7, tete: -26, epauleD: 166, coudeD: 20, epauleG: 158, coudeG: 24, ...ouvertes, hancheG: 14, genouG: 6, hancheD: -14, genouD: 4 }, { epauleD: 100, coudeD: 60, epauleG: 90, coudeG: 60, ...ouvertes }, { membre2: 'gantG' }),
  ondes: attaque(null, { descente: 0.06, buste: -4, tete: -4, epauleG: 128, coudeG: 60, epauleD: 120, coudeD: 64, ...ouvertes },
    { ...accroupi, buste: 48, tete: -32, epauleG: 62, coudeG: 6, epauleD: 44, coudeD: 8, ...ouvertes, paumeG: 78, paumeD: 78 }, { ...accroupi, buste: 26, epauleG: 40, coudeG: 40, epauleD: 30, coudeD: 44, ...ouvertes }),

  // En l'air.
  brownien: attaque(null, { ...enLAir, buste: 18, epauleG: 62, coudeG: 112, epauleD: 52, coudeD: 116, hancheG: 78, genouG: 112, hancheD: 50, genouD: 100 }, {}, enLAir, {
    // Il gesticule en tous sens, comme les grains qu'il fait danser autour de lui.
    actives: [
      { buste: 6, torsion: 20, epauleG: 128, coudeG: 30, epauleD: -60, coudeD: 40, hancheG: 60, genouG: 50, hancheD: -30, genouD: 60 },
      { buste: -6, torsion: -16, epauleG: 40, coudeG: 20, epauleD: 120, coudeD: 30, hancheG: 10, genouG: 70, hancheD: 30, genouD: 40 },
      { buste: 8, torsion: 12, epauleG: 90, coudeG: 60, epauleD: -100, coudeD: 14, hancheG: 70, genouG: 90, hancheD: -10, genouD: 24 },
    ].map((p) => pose({ ...enLAir, ...p, ...ouvertes })), alterne: 4,
  }),
  volume: attaque('gantD', { ...enLAir, torsion: -30, buste: -16, tete: -4, epauleD: 178, coudeD: 44, epauleG: 150, coudeG: 60 },
    { ...enLAir, torsion: 26, buste: 26, tete: -10, avance: 0.1, epauleD: 82, coudeD: 4, epauleG: 60, coudeG: 30, hancheG: 54, genouG: 62, hancheD: -14, genouD: 32 }, { ...enLAir, buste: 12, epauleD: 50, coudeD: 40 }, { tient: { livre: 'D' } }),
  decalage: attaque('gantD', { ...enLAir, torsion: 24, buste: 12, epauleD: 46, coudeD: 104, epauleG: 66, coudeG: 72, mainD: 1 },
    { ...enLAir, torsion: -36, buste: 12, tete: 16, epauleD: -98, coudeD: 0, epauleG: 72, coudeG: 34, ...ouvertes, paumeD: -60, hancheG: 38, genouG: 40, hancheD: -24, genouD: 22 }, { ...enLAir, epauleD: -50, coudeD: 30, mainD: 1 }),
  deviee: attaque('gantD', { ...enLAir, torsion: -20, buste: 12, epauleD: -30, coudeD: 40, epauleG: 40, coudeG: 60, mainD: 1, hancheG: 66, genouG: 90, hancheD: 30, genouD: 84 },
    { ...enLAir, torsion: 10, buste: -8, tete: -26, epauleD: 182, coudeD: 14, epauleG: -20, coudeG: 30, ...ouvertes, hancheG: 14, genouG: 24, hancheD: -10, genouD: 24 }, { ...enLAir, epauleD: 90, coudeD: 60 }, { progressif: true }),
  enChute: attaque('botteD', { ...enLAir, buste: 18, tete: 8, epauleG: 130, coudeG: 50, epauleD: 124, coudeD: 54, hancheG: 88, genouG: 118, hancheD: 78, genouD: 116, ...ouvertes },
    { ...enLAir, buste: 4, tete: 16, epauleG: 158, coudeG: 10, epauleD: 150, coudeD: 12, hancheG: 12, genouG: 4, hancheD: -4, genouD: 4, ...ouvertes }, { ...enLAir, buste: 8 }, { membre2: 'botteG' }),

  redresse: attaque('gantD', { ...accroupi, buste: 44, tete: -16, epauleG: 60, coudeG: 30, epauleD: 60, coudeD: 20, ...ouvertes },
    { ...accroupi, buste: 34, tete: -24, epauleG: 90, coudeG: 4, epauleD: -64, coudeD: 6, ...ouvertes, paumeG: 60, paumeD: 60 }, {}),

  // Spéciales ✕.
  photoelectrique: attaque('gantD', { buste: 4, epauleG: 62, coudeG: 48, epauleD: 48, coudeD: 62, ...ouvertes },
    { torsion: 12, buste: 14, tete: -4, avance: 0.16, epauleG: 92, coudeG: 12, epauleD: 96, coudeD: 8, ...ouvertes, paumeG: 72, paumeD: 72, ...fente }, { epauleD: 62, coudeD: 48, epauleG: 60, coudeG: 52, ...ouvertes }, { figures: [[1, 'lumiere'], [9, null]] }),
  // La montre sort, un doigt presse le mécanisme ; il la regarde encore un instant, puis la range.
  dilatation: attaque(null, { epauleG: 60, coudeG: 90 }, { epauleG: 80, coudeG: 60 }, {}, { figures: [[0, 'poche'], [6, 'mecanisme'], [26, 'poche'], [37, null]] }),
  relativite: attaque(null, { descente: 0.12, buste: 30, tete: -18, torsion: -20, epauleG: -40, coudeG: 60, epauleD: 70, coudeD: 84, hancheG: 46, genouG: 62, hancheD: -30, genouD: 40 },
    { ...enLAir, buste: 54, tete: -40, avance: 0.1, bassin: -0.08, epauleG: 42, coudeG: 26, epauleD: -52, coudeD: 18, ...ouvertes, hancheG: 58, genouG: 66, hancheD: -56, genouD: 30 }, { buste: -10, tete: 6, avance: -0.12, epauleG: 96, coudeG: 24, epauleD: -76, coudeD: 24, ...ouvertes, hancheG: 44, genouG: 26, hancheD: -20, genouD: 40 }),
  // L'espace se plie sous ses pieds ; il réapparaît plus haut, un peu surpris lui-même.
  repli: attaque(null, { descente: 0.2, buste: 20, tete: 14, epauleG: 40, coudeG: 14, epauleD: 26, coudeD: 14, ...ouvertes, paumeG: 80, paumeD: 80 },
    { ...enLAir, buste: -4, tete: -4, epauleG: 116, coudeG: 14, epauleD: -84, coudeD: 14, ...ouvertes, hancheG: 34, genouG: 26, hancheD: -26, genouD: 34 }, { ...enLAir, epauleG: 90, coudeG: 30, epauleD: -50, coudeD: 24, ...ouvertes }),

  // Smash Final : la craie, l'équation, la sphère entre ses mains ; puis il hausse les épaules et range sa craie.
  equation: attaque(null, { epauleG: 70, coudeG: 60 }, { buste: 10, epauleG: 92, coudeG: 14, epauleD: 90, coudeD: 14, ...ouvertes, paumeG: 70, paumeD: 70, ...fente }, {}, {
    figures: [[0, 'rangeCraie'], [9, 'ecrit'], [54, 'conversion'], [160, 'hausse'], [190, 'rangeCraie'], [206, null]], sourire: [[160, 0.6], [206, 0]],
  }),

  // Saisie et projections.
  saisie: attaque('gantD', { buste: 0, epauleG: 42, coudeG: 90, epauleD: 32, coudeD: 96, ...ouvertes }, { buste: 15, avance: 0.2, epauleG: 94, coudeG: 6, epauleD: 92, coudeD: 8, ...ouvertes, ...fente }, { epauleG: 60, coudeG: 50, epauleD: 50, coudeD: 60 }, { membre2: 'gantG' }),
  galileen: attaque('gantD', { buste: -4, epauleG: 60, coudeG: 90, epauleD: 50, coudeD: 96, ...ouvertes }, { buste: 17, avance: 0.24, epauleG: 102, coudeG: 4, epauleD: 102, coudeD: 4, ...ouvertes, paumeG: 72, paumeD: 72, ...fente }, {}, { membre2: 'gantG' }),
  jumeaux: attaque('gantD', { buste: 0, epauleG: 86, coudeG: 30, epauleD: 88, coudeD: 30, ...ouvertes }, { buste: 16, torsion: 24, epauleD: 102, coudeD: 2, epauleG: 90, coudeG: 8, ...ouvertes, paumeD: 70, ...fente }, {}, { tour: 180 }),
  cosmologique: attaque('gantD', { buste: 14, descente: 0.12, epauleG: 40, coudeG: 40, epauleD: 34, coudeD: 44, ...ouvertes }, { descente: 0, buste: -6, tete: -26, epauleG: 156, coudeG: 10, epauleD: 162, coudeD: 8, ...ouvertes }, {}, { membre2: 'gantG' }),
  puits: attaque('gantD', { buste: -6, epauleG: 120, coudeG: 60, epauleD: 140, coudeD: 50, ...ouvertes }, { descente: 0.2, buste: 38, tete: -14, epauleD: 56, coudeD: 6, epauleG: 50, coudeG: 10, ...ouvertes, paumeG: 76, paumeD: 76 }, { buste: 16 }),
};

// ---------- coups ----------
const corps = (nom) => {
  const { active } = ANIMATIONS_EINSTEIN[nom];
  return { avance: active.avance, stature: statureDe(active) };
};
// Un coup, son allure et ce qu'il montre des lois de la physique.
const loi = (nom, animation, phenomene, duree, degats, zone, ejection, options = {}) => ({
  ...coup(nom, animation, duree, degats, zone, ejection), ...corps(animation), couleur: LUMIERE, phenomene, ...options,
});

const COUPS = {
  // « La démonstration » : il la mène à coups de coude, de livre, puis de pages.
  coude: coup('Coup de coude', 'coude', [4, 3, 11], 2.5, [0.8, 1.36, 0.42], [60, 2.2, 0.004], { ...corps('coude'), suite: 'livre', elan: 3.5, etourdissement: 17, niveau: 'faible' }),
  livre: coup('Coup de livre', 'livre', [6, 3, 13], 3.5, [1.12, 1.24, 0.46], [58, 2.2, 0.004], { ...corps('livre'), suite: 'demonstration', elan: 3.5, etourdissement: 22, niveau: 'faible', sons: [[6, 'livre']] }),
  demonstration: loi('La démonstration', 'demonstration', 'pages', [9, 5, 20], 6.5, [0.95, 1.28, 0.5], [40, 6.4, 0.064], { zoneFin: { x: 1.5, y: 1.3, rayon: 0.56 }, elan: 3, niveau: 'moyen', sons: [[8, 'pages']] }),

  // L'espace se bombe comme une lentille : il repousse, et fait dévier les petits tirs.
  courbure: loi('La courbure de l’espace', 'courbure', 'lentille', [9, 6, 16], 7, [1.5, 1.32, 0.62], [36, 6, 0.06], { devie: { rayon: 0.3, parImage: 13, max: 42 }, niveau: 'moyen', sons: [[9, 'courbure']] }),
  // Il tape du pied : une onde de chaque côté, et tout ce qui est en l'air à côté pèse soudain plus lourd.
  equivalence: loi('Le principe d’équivalence', 'equivalence', 'equivalence', [8, 8, 16], 5, [0.5, 0.24, 0.36], [78, 3.4, 0.012], {
    zoneFin: { x: 1.5, y: 0.24, rayon: 0.32 }, miroir: true, trebuche: true, pesanteur: { portee: 3, force: 2.2 }, etourdissement: 18, rasant: true, niveau: 'moyen', secousse: 0.12, sons: [[8, 'gravite']],
  }),
  // Une plateforme de verre monte devant lui jusqu'au-dessus de sa tête, et emporte ce qu'elle rencontre.
  ascenseur: loi('L’ascenseur', 'ascenseur', 'ascenseur', [7, 13, 18], 1, [0.5, 0.8, 0.5], [88, 2, 0], {
    zoneFin: { x: 0.42, y: 2.72, rayon: 0.56 }, rehit: 4, aspire: { x: 0, y: 0.2, porte: true }, dernier: { degats: 4.8, ejection: { angle: 87, base: 6.8, croissance: 0.066 }, niveau: 'moyen' },
    ascendant: true, niveau: 'faible', sons: [[7, 'ascenseur']],
  }),
  elan: coup('Élan maladroit', 'elan', [7, 8, 21], 7.5, [0.72, 0.98, 0.56], [44, 5.8, 0.056], { ...corps('elan'), elan: 14, niveau: 'moyen' }),

  lentille: loi('Lentille gravitationnelle', 'lentille', 'grandeLentille', [17, 5, 29], 15.5, [1.5, 1.26, 0.78], [37, 8.6, 0.126], { charge: true, secousse: 0.34, sons: [[17, 'grandeCourbure']] }),
  eclipse: loi('Éclipse', 'eclipse', 'eclipse', [15, 8, 29], 15, [0.06, 2.5, 0.84], [89, 8.7, 0.122], { charge: true, ascendant: true, secousse: 0.32, sons: [[15, 'grandeCourbure']] }),
  ondes: loi('Ondes gravitationnelles', 'ondes', 'ondes', [13, 12, 26], 13, [0.6, 0.4, 0.44], [30, 7.6, 0.106], { zoneFin: { x: 1.75, y: 0.42, rayon: 0.44 }, charge: true, miroir: true, rasant: true, secousse: 0.3, sons: [[13, 'gravite']] }),

  brownien: loi('Mouvement brownien', 'brownien', 'brownien', [6, 16, 11], 1.4, [0.5, 1.0, 0.6], [80, 1.6, 0], {
    miroir: true, etourdissement: 13, niveau: 'faible', sons: [[6, 'grains']],
    frappes: [{ images: [0, 3] }, { images: [4, 7] }, { images: [8, 11] }, { images: [12, 16], degats: 4, ejection: { angle: 52, base: 4.8, croissance: 0.054 }, niveau: 'moyen' }],
  }),
  volume: coup('Volume relié', 'volume', [11, 5, 17], 9.5, [1.08, 1.02, 0.52], [38, 5.8, 0.08], { ...corps('volume'), niveau: 'moyen', sons: [[11, 'livre']] }),
  decalage: loi('Décalage vers le rouge', 'decalage', 'rouge', [9, 5, 19], 9.5, [-1.2, 1.3, 0.54], [140, 6.2, 0.092], { couleur: ROUGE, niveau: 'moyen', sons: [[9, 'courbure']] }),
  deviee: loi('Lumière déviée', 'deviee', 'deviee', [7, 7, 16], 8.5, [0.08, 2.2, 0.66], [86, 5.8, 0.074], { ascendant: true, niveau: 'moyen', sons: [[7, 'courbure']] }),
  enChute: loi('Chute libre', 'enChute', 'chute', [13, 7, 21], 9.5, [0.06, -0.08, 0.48], [-74, 6, 0.066], { niveau: 'moyen', secousse: 0.22, sons: [[13, 'gravite']] }),
  redresse: loi('Retour à l’équilibre', 'redresse', 'equivalence', [6, 10, 20], 6.5, [1.0, 0.5, 0.5], [50, 5.2, 0.044], { miroir: true, rasant: true, sons: [[6, 'gravite']] }),

  // ✕ seul : ce que devient la lumière dépend de l'énergie reçue. Un grain, un rayon, ou une impulsion qui arrache des particules.
  photoelectrique: coup('L’effet photoélectrique', 'photoelectrique', [9, 3, 13], 0, [0, 0, 0.1], [0, 0, 0], {
    charge: true, chargeTouche: 'speciale', sansZone: true, persiste: true, couleur: LUMIERE, phenomene: 'photoelectrique',
    tir: {
      genre: 'lumiere', lumiere: true, images: [9], x: 0.86, y: 1.3, rayon: 0.13, vitesse: 30, portee: 9, degats: 4.5, ejection: { angle: 48, base: 1.6, croissance: 0 }, niveau: 'faible', arretImpact: 2, secousse: 0.04,
      paliers: [
        {},
        { des: 26, rayon: 0.17, vitesse: 42, longueur: 3.4, portee: 16, degats: 11, traverse: 0.45, ejection: { angle: 40, base: 5.2, croissance: 0.062 }, niveau: 'moyen', arretImpact: 5, secousse: 0.14 },
        { des: 72, x: 0.96, rayon: 0.32, vitesse: 16, portee: 13, degats: 18.5, explose: true, eclatement: { rayon: 1.7 }, ejection: { angle: 45, base: 7.6, croissance: 0.114 }, niveau: 'fort', arretImpact: 8, secousse: 0.32, chargeBouclier: 1 },
      ],
    },
  }),
  // ✕ + bas : la montre à gousset. Pendant deux secondes, le temps passe moins vite autour de lui, sauf pour lui.
  dilatation: coup('La dilatation du temps', 'dilatation', [14, 6, 20], 0, [0, 0, 0.1], [0, 0, 0], {
    ralentit: { image: 14, rayon: 3.2, duree: 120, part: 0.42 }, recharge: 540, etiquette: 'Temps', sansZone: true, persiste: true, couleur: LUMIERE, phenomene: 'dilatation', sons: [[3, 'montre'], [14, 'temps']],
  }),
  // ✕ + côté : plus on garde la direction, plus il va vite et loin, et plus il a du mal à s'arrêter.
  relativite: loi('La relativité restreinte', 'relativite', 'relativite', [9, 9, 22], 8.5, [0.42, 1.0, 0.58], [36, 6.8, 0.09], {
    trajet: { debut: 9, duree: 9, vx: 17, vy: 0 }, prolonge: { max: 13, gain: 0.5, puissance: 0.4 }, glisse: 58, uneFois: true, persiste: true, niveau: 'moyen', secousse: 0.2, sons: [[7, 'relativite']],
  }),
  // ✕ + haut : il disparaît, et l'espace le rend plus haut. Rien ne l'arrête entre les deux ; ensuite, il ne peut que retomber.
  repli: loi('La courbure de l’espace-temps', 'repli', 'repli', [26, 5, 22], 6, [0, 0.95, 0.95], [70, 5.4, 0.046], {
    transport: { image: 26, x: 2.6, y: 5.4 }, trajet: { debut: 1, duree: 28, vx: 0, vy: 0, vyFin: 2 }, efface: [13, 26], intangible: [13, 27], uneFois: true, chuteLibre: true, persiste: true,
    niveau: 'faible', sons: [[3, 'repli'], [26, 'deplie']],
  }),

  // Smash Final : l'équation s'écrit dans l'air, puis la sphère attire tout, et libère son énergie.
  equation: coup('E = mc²', 'equation', [58, 94, 54], 0, [0, 0, 0.1], [0, 0, 0], {
    sansZone: true, persiste: true, ultime: true, cinema: true, concentration: true, intangible: [0, 166], niveau: 'ko', couleur: LUMIERE, phenomene: 'equation',
    trajet: { debut: 1, duree: 158, vx: 0, vy: 0 }, sons: [[8, 'formule'], [12, 'craie'], [34, 'craie'], [40, 'formule']],
    tir: {
      genre: 'energie', lumiere: true, images: [58], x: 2.7, y: 1.5, rayon: 0.8, vitesse: 0, degats: 14, duree: 94, immobilise: 94, ejection: { angle: 46, base: 12, croissance: 0.13 }, briseGarde: true,
      attire: { portee: 9, force: 11 }, eclatement: { rayon: 5.8, degats: 32, secousse: 0.9, ralenti: 45, niveau: 'ko' }, secousse: 0.2,
    },
  }),
};

const projection = (nom, animation, phenomene, degats, ejection) => coup(nom, animation, [0, 3, 22], degats, [0, 0, 0], ejection, { sansZone: true, couleur: LUMIERE, phenomene, sons: [[1, 'courbure']] });
const aerien = { neutre: 'brownien', avant: 'volume', arriere: 'decalage', haut: 'deviee', bas: 'enChute' };

export const MOVESET_EINSTEIN = {
  animations: ANIMATIONS_EINSTEIN,
  effets: true, // impacts et élans détaillés
  physique: {
    vitesseCourse: 8.4, vitesseSprint: 13, accelerationSol: 112, frictionSol: 80, poids: 0.92,
    vitesseSaut: 12.7, vitesseDoubleSaut: 11.8, accelerationAir: 112, frictionAir: 43, accelerationProjete: 35, frictionProjete: 8,
  },
  // `paradoxe` : après une esquive parfaite, une image de lui reste là où il était, ce nombre d'images.
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true, paradoxe: 60 },
  victoires: ['victoire', 'victoireViolon', 'victoirePortrait'],
  accueil: 'victoireViolon', // avec son tableau noir, il cacherait les autres
  bruits: { palier: 'palierLumiere', rechargePrete: 'montre', rechargeEnCours: 'montreVide' },
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'coude', avant: 'courbure', haut: 'ascenseur', bas: 'equivalence' },
      // R1 : les mêmes coups sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'courbure', haut: 'ascenseur', bas: 'equivalence' },
    },
    course: 'elan',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'lentille', haut: 'eclipse', bas: 'ondes' },
    speciale: { neutre: 'photoelectrique', cote: 'relativite', haut: 'repli', bas: 'dilatation', final: 'equation' },
    releve: 'redresse', // en se relevant ou en quittant le rebord
  },
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 7, active: 4, recuperation: 25 }, zone: { x: 0.85, y: 1.2, rayon: 0.4 } },
  coupSaisie: { nom: 'Coup de livre en saisie', degats: 1.4, delai: 14 },
  projections: {
    avant: projection('Référentiel galiléen', 'galileen', 'lentille', 7.5, [38, 7.2, 0.064]),
    arriere: projection('Paradoxe des jumeaux', 'jumeaux', 'lentille', 8.5, [42, 7.2, 0.066]),
    haut: projection('Constante cosmologique', 'cosmologique', 'deviee', 6.5, [88, 8, 0.06]),
    bas: projection('Puits gravitationnel', 'puits', 'equivalence', 6, [72, 5.4, 0.04]),
  },
};
