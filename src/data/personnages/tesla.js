// Nikola Tesla, en hommage à l'ingénieur et inventeur. Des gants électromagnétiques aux poignets, une grande bobine
// portée comme un sac à dos : il tient ses adversaires à distance, et ses poings seuls ne pèsent pas lourd.
// Les valeurs sont propres à ce jeu. Champs des coups et des tirs : voir src/data/movesets/base.js.
//
// `mainG`, `mainD` : 0 le poing fermé, 1 la main ouverte ; `paumeG`, `paumeD` : la paume relevée vers l'avant, en degrés.
// `foudre` : les éclairs que montre un coup pendant qu'il frappe (src/render/foudre.js). Ils ne décident de rien :
// c'est la zone, un cercle ou le trait (x, y) → (x2, y2), qui touche.
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { PAS_DE_COURSE, PAS_DE_SPRINT, ancrer, foulee, melanger, poingDe, statureDe } from '../squelette.js';

const ARC = 0x8cc8ff; // bleu-blanc

// ---------- animations ----------
// Il se tient droit. Entre deux coups, une main veille devant lui et l'autre reste en retrait.
const jambes = { hancheG: 15, genouG: 9, hancheD: -13, genouD: 8, descente: 0.012 };
const garde = { buste: 0, tete: 0, epauleG: 34, coudeG: 80, epauleD: -20, coudeD: 42, ...jambes };
const accroupi = { hancheG: 82, genouG: 124, hancheD: 4, genouD: 116, descente: 0 };
const enLAir = { hancheG: 38, genouG: 62, hancheD: -2, genouD: 44, bassin: 0 };
const fente = { hancheG: 40, genouG: 40, hancheD: -32, genouD: 8 };
const ouvertes = { mainG: 1, mainD: 1 };
const dansLeDos = { epauleG: -44, coudeG: 52 }; // la main qui ne travaille pas
// Les pieds sont posés au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`).
const pose = (p = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }));
const pas = (p) => ancrer({ ...garde, ...p }, { lever: true });
const attaque = (membre, preparation, active, recuperation = {}, options = {}) => ({
  type: 'attaque', membre, preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});

export const ANIMATIONS_TESLA = {
  ...ANIMATIONS,
  // Une main derrière le dos ; de l'autre, il joue avec une étincelle, puis consulte sa montre à gousset.
  repos: {
    type: 'cycle', periode: 140,
    poses: [pose(), pose({ buste: 1, epauleG: 37, coudeG: 84, epauleD: -18, descente: 0.02 })],
    figures: [[0, 'prestance'], [150, 'etincelle'], [330, 'prestance'], [460, 'gousset'], [486, 'montre'], [620, 'gousset'], [644, 'prestance']], periodeFigures: 760,
  },
  marche: {
    type: 'cycle', periode: 42,
    poses: [
      pas({ hancheG: 27, genouG: 8, hancheD: -24, genouD: 14, torsion: -7, epauleG: -16, coudeG: 24, epauleD: 22, coudeD: 34 }),
      pas({ hancheG: 8, genouG: 6, hancheD: 2, genouD: 46, epauleG: 2, coudeG: 26, epauleD: 2, coudeD: 28 }),
      pas({ hancheG: -24, genouG: 14, hancheD: 27, genouD: 8, torsion: 7, epauleG: 22, coudeG: 34, epauleD: -16, coudeD: 24 }),
      pas({ hancheG: 2, genouG: 46, hancheD: 8, genouD: 6, epauleG: 2, coudeG: 28, epauleD: 2, coudeD: 26 }),
    ],
  },
  course: {
    type: 'cycle', periode: 27,
    poses: foulee(PAS_DE_COURSE, 0.03, (bras) => ({ buste: 9, tete: -6, torsion: 9 * bras, epauleD: 2 + 38 * bras, coudeD: 84 + 12 * bras, epauleG: 2 - 38 * bras, coudeG: 84 - 12 * bras })),
  },
  sprint: {
    type: 'cycle', periode: 21,
    poses: foulee(PAS_DE_SPRINT, 0.05, (bras) => ({ buste: 22, tete: -14, torsion: 13 * bras, epauleD: 4 + 56 * bras, coudeD: 90 + 14 * bras, epauleG: 4 - 56 * bras, coudeG: 90 - 14 * bras, ...ouvertes })),
  },
  saut: { type: 'pose', pose: pose({ ...enLAir, buste: 3, tete: -8, epauleG: 52, coudeG: 46, epauleD: -42, coudeD: 36, hancheG: 50, genouG: 80, ...ouvertes }) },
  chute: { type: 'pose', pose: pose({ ...enLAir, buste: 2, tete: 8, epauleG: 74, coudeG: 26, epauleD: -66, coudeD: 24, hancheG: 24, genouG: 36, hancheD: -10, genouD: 28, ...ouvertes }) },
  chuteRapide: { type: 'pose', pose: pose({ ...enLAir, buste: 12, tete: 12, epauleG: -28, coudeG: 18, epauleD: -40, coudeD: 18, hancheG: 12, genouG: 22, hancheD: -8, genouD: 30 }) },
  garde: { type: 'pose', pose: pose({ descente: 0.05, buste: 6, tete: 6, epauleG: 82, coudeG: 78, epauleD: 70, coudeD: 98, ...ouvertes, paumeG: 60, paumeD: 60 }) },
  accroupi: { type: 'pose', pose: pose({ ...accroupi, buste: 16, tete: -8, epauleG: 52, coudeG: 74, epauleD: -24, coudeD: 60 }) },
  esquive: { type: 'pose', pose: pose({ buste: -24, tete: 12, torsion: -26, avance: -0.2, genouG: 42, genouD: 46, epauleG: 52, coudeG: 70, epauleD: -34, coudeD: 40 }) },
  esquiveAir: { type: 'pose', pose: pose({ ...enLAir, buste: 20, tete: 16, epauleG: 70, coudeG: 110, epauleD: 60, coudeD: 112, hancheG: 76, genouG: 112, hancheD: 48, genouD: 100 }) },
  porte: { type: 'pose', pose: pose({ buste: 4, epauleG: 86, coudeG: 14, epauleD: 78, coudeD: 24, ...ouvertes, ...fente }) },
  // Une main tient, l'autre décharge.
  coupEnSaisie: {
    type: 'pose', pose: pose({ buste: 9, torsion: 20, epauleG: 86, coudeG: 14, epauleD: 88, coudeD: 6, ...ouvertes, paumeD: 60, ...fente }),
    elan: pose({ buste: 0, torsion: -20, epauleG: 86, coudeG: 14, epauleD: -30, coudeD: 100, mainG: 1, ...fente }),
  },
  // Un cercle s'allume au sol, la foudre tombe, et il est là : il rajuste sa veste, vérifie ses gants, et se met en garde.
  entree: {
    type: 'suite', poses: [[0, pose()]], figures: [[0, 'prestance'], [52, 'veste'], [86, 'gants'], [126, 'prestance']],
    apparait: 33, foudre: 'apparition', sourire: 0, sons: [[1, 'champ'], [16, 'crepite'], [24, 'crepite'], [32, 'foudre'], [92, 'crepite'], [108, 'crepite']],
  },
  // Trois façons de saluer la fin du combat, tirées au sort. Une sphère naît au-dessus de sa paume : il la contemple, puis la referme.
  victoire: {
    type: 'suite', poses: [[0, pose()], [30, pose({ epauleG: 70, coudeG: 96, mainG: 1 })]], figures: [[0, 'prestance'], [16, 'spherePaume'], [170, 'sphereFermee'], [214, 'mainsDansLeDos']],
    sourire: 0.35, sons: [[30, 'charge'], [90, 'crepite'], [172, 'crepite']],
  },
  // Une grande bobine se dresse derrière lui et se déchaîne. Lui ne bouge pas.
  victoireOrage: {
    type: 'suite', poses: [[0, pose()]], figures: [[0, 'prestance'], [12, 'mainsDansLeDos']],
    foudre: 'triomphe', sourire: 0.2, sons: [[8, 'charge'], [58, 'tonnerre'], [130, 'foudre'], [215, 'foudre'], [300, 'tonnerre'], [420, 'foudre'], [560, 'foudre']],
  },
  // Il rajuste son costume, consulte sa montre, la range, puis se tourne vers la caméra.
  victoireMontre: {
    type: 'suite', poses: [[0, pose()]], figures: [[0, 'prestance'], [10, 'veste'], [78, 'gousset'], [104, 'montre'], [206, 'gousset'], [232, 'mainsDansLeDos']],
    tourne: [[0, 34], [232, 82]], sourire: 0.3,
  },

  // □ □ □ : un poing, une petite décharge, puis les deux mains se rapprochent et repoussent.
  direct: attaque('gantD', { torsion: -22, buste: -2, epauleD: -36, coudeD: 112, epauleG: 46, coudeG: 88 },
    { torsion: 30, buste: 9, avance: 0.16, epauleD: 100, coudeD: 0, epauleG: 16, coudeG: 94, hancheG: 28, genouG: 24, hancheD: -24, genouD: 8 }, { torsion: 10, epauleD: 50, coudeD: 76 }),
  decharge: attaque('gantG', { torsion: 26, buste: 1, epauleG: -20, coudeG: 108, mainG: 1 },
    { torsion: -28, buste: 9, avance: 0.18, epauleG: 97, coudeG: 4, epauleD: -12, coudeD: 72, mainG: 1, paumeG: 62, hancheG: 30, genouG: 26, hancheD: -26, genouD: 8 }, { torsion: -8, epauleG: 52, coudeG: 72, mainG: 0.6 }),
  impulsion: attaque('gantD', { buste: -7, epauleG: 34, coudeG: 112, epauleD: 30, coudeD: 114, descente: 0.05, ...ouvertes },
    { buste: 12, avance: 0.22, epauleG: 97, coudeG: 12, epauleD: 95, coudeD: 12, ...ouvertes, paumeG: 72, paumeD: 72, ...fente }, { epauleG: 60, coudeG: 52, epauleD: 52, coudeD: 58, ...ouvertes }, { membre2: 'gantG' }),

  // Côté + □ : le bras se tend, l'éclair part. Bas + □ : une main au sol. Haut + □ : les deux bras levés d'un coup.
  arc: attaque('gantD', { torsion: -24, buste: -3, epauleD: 16, coudeD: 124, mainD: 0.6, ...dansLeDos },
    { torsion: 36, buste: 4, avance: 0.12, epauleD: 94, coudeD: 0, mainD: 1, ...dansLeDos, hancheG: 26, genouG: 20, hancheD: -24, genouD: 4 }, { torsion: 14, epauleD: 60, coudeD: 50, mainD: 0.8, ...dansLeDos }),
  champ: attaque('gantD', { ...accroupi, buste: 14, tete: -4, epauleD: 104, coudeD: 62, mainD: 1, ...dansLeDos },
    { ...accroupi, buste: 54, tete: -40, epauleD: 54, coudeD: 2, mainD: 1, paumeD: 78, ...dansLeDos }, { ...accroupi, buste: 24, epauleD: 30, coudeD: 50, mainD: 0.6, ...dansLeDos }),
  verticale: attaque('gantD', { descente: 0.12, buste: 13, tete: 2, epauleG: 14, coudeG: 34, epauleD: -26, coudeD: 34, ...ouvertes },
    { descente: 0, buste: -6, tete: -24, epauleG: 156, coudeG: 14, epauleD: 172, coudeD: 8, ...ouvertes, hancheG: 12, genouG: 4, hancheD: -12, genouD: 4 }, { epauleG: 84, coudeG: 66, epauleD: 80, coudeD: 68, ...ouvertes }, { membre2: 'gantG' }),
  courtCircuit: attaque('gantD', { buste: 22, tete: -12, torsion: -32, epauleD: -40, coudeD: 74, epauleG: 56, coudeG: 80, mainD: 1, ...fente },
    { buste: 20, tete: -16, torsion: 36, avance: 0.32, epauleD: 106, coudeD: 4, epauleG: -58, coudeG: 26, ...ouvertes, paumeD: 74, hancheG: 58, genouG: 60, hancheD: -46, genouD: 10 }, { buste: 10, torsion: 12, epauleD: 60, coudeD: 60 }),

  // Smash : le courant monte entre ses mains pendant la charge.
  hauteTension: attaque('gantD', { torsion: -38, buste: -8, tete: -2, avance: -0.1, epauleD: 14, coudeD: 100, epauleG: 40, coudeG: 92, ...ouvertes, hancheG: 22, genouG: 22, hancheD: -24, genouD: 44 },
    { torsion: 12, buste: 19, tete: -10, avance: 0.32, epauleD: 109, coudeD: 2, epauleG: 105, coudeG: 4, ...ouvertes, paumeG: 58, paumeD: 58, hancheG: 56, genouG: 56, hancheD: -44, genouD: 6 }, { buste: 10, avance: 0.12, epauleD: 62, coudeD: 48, epauleG: 58, coudeG: 52, ...ouvertes }, { membre2: 'gantG' }),
  orageAscendant: attaque('gantD', { ...accroupi, buste: 30, tete: 6, epauleG: 40, coudeG: 92, epauleD: 14, coudeD: 84, ...ouvertes },
    { descente: 0, buste: -8, tete: -28, epauleD: 178, coudeD: 0, epauleG: -34, coudeG: 26, ...ouvertes, hancheG: 14, genouG: 6, hancheD: -14, genouD: 4 }, { epauleD: 120, coudeD: 60, epauleG: -10, coudeG: 40, mainD: 1 }),
  champTournant: attaque(null, { ...accroupi, buste: 24, tete: 6, epauleG: 58, coudeG: 116, epauleD: 48, coudeD: 118 },
    { descente: 0.16, buste: 4, tete: -6, epauleG: 94, coudeG: 0, epauleD: -88, coudeD: 2, ...ouvertes, paumeG: 60, paumeD: 60, hancheG: 40, genouG: 52, hancheD: -38, genouD: 44 }, { epauleG: 60, coudeG: 50, epauleD: -50, coudeD: 30, ...ouvertes }),

  // En l'air.
  cage: attaque(null, { ...enLAir, buste: 18, epauleG: 60, coudeG: 116, epauleD: 50, coudeD: 118, hancheG: 78, genouG: 112, hancheD: 50, genouD: 100 },
    { ...enLAir, buste: -4, tete: -8, epauleG: 98, coudeG: 4, epauleD: -92, coudeD: 6, ...ouvertes, hancheG: 26, genouG: 44, hancheD: -16, genouD: 34 }, enLAir),
  arcPlongeant: attaque('gantD', { ...enLAir, torsion: -34, buste: -16, tete: -4, epauleD: 170, coudeD: 40, epauleG: 60, coudeG: 60, mainD: 1 },
    { ...enLAir, torsion: 34, buste: 20, tete: -8, avance: 0.1, epauleD: 78, coudeD: 0, epauleG: -40, coudeG: 40, mainD: 1, hancheG: 52, genouG: 60, hancheD: -14, genouD: 30 }, { ...enLAir, buste: 8, epauleD: 50, coudeD: 40 }),
  retour: attaque('gantD', { ...enLAir, torsion: 24, buste: 12, epauleD: 40, coudeD: 104, epauleG: 60, coudeG: 80, mainD: 1 },
    { ...enLAir, torsion: -36, buste: 10, tete: 14, epauleD: -96, coudeD: 0, epauleG: 78, coudeG: 30, ...ouvertes, hancheG: 36, genouG: 40, hancheD: -22, genouD: 22 }, { ...enLAir, epauleD: -50, coudeD: 30 }),
  paratonnerre: attaque('gantD', { ...enLAir, buste: 14, epauleG: 10, coudeG: 40, epauleD: 0, coudeD: 50, ...ouvertes, hancheG: 66, genouG: 90, hancheD: 30, genouD: 84 },
    { ...enLAir, buste: -4, tete: -24, epauleG: 150, coudeG: 24, epauleD: 174, coudeD: 6, ...ouvertes, hancheG: 12, genouG: 20, hancheD: -10, genouD: 22 }, { ...enLAir, epauleD: 90, coudeD: 60, epauleG: 80, coudeG: 60 }, { membre2: 'gantG' }),
  miseALaTerre: attaque('gantD', { ...enLAir, buste: 10, tete: 8, epauleG: 150, coudeG: 70, epauleD: 154, coudeD: 68, ...ouvertes, hancheG: 82, genouG: 116, hancheD: 60, genouD: 108 },
    { ...enLAir, buste: 26, tete: 14, epauleG: 34, coudeG: 4, epauleD: 28, coudeD: 4, ...ouvertes, paumeG: 70, paumeD: 70, hancheG: 70, genouG: 96, hancheD: 44, genouD: 92 }, { ...enLAir, buste: 14 }, { membre2: 'gantG' }),

  redresse: attaque('gantD', { ...accroupi, buste: 44, tete: -16, epauleG: 60, coudeG: 30, epauleD: 60, coudeD: 20, ...ouvertes },
    { ...accroupi, buste: 40, tete: -28, epauleG: 86, coudeG: 4, epauleD: -60, coudeD: 6, ...ouvertes, paumeG: 60, paumeD: 60 }, {}),

  // Spéciales △.
  bobine: attaque('gantD', { buste: -2, epauleG: 62, coudeG: 48, epauleD: 48, coudeD: 62, ...ouvertes },
    { torsion: 18, buste: 12, avance: 0.18, epauleG: 82, coudeG: 26, epauleD: 104, coudeD: 2, ...ouvertes, paumeD: 74, ...fente }, { epauleD: 62, coudeD: 44, mainD: 1, ...dansLeDos }, { figures: [[2, 'bobine'], [14, null]] }),
  impulsions: attaque('gantD', { torsion: 16, buste: 0, epauleD: 88, coudeD: 24, mainD: 1, ...dansLeDos }, {}, {}, {
    actives: [{ torsion: 34, buste: 3, avance: 0.1, epauleD: 93, coudeD: 2 }, { torsion: 28, buste: 1, avance: 0.07, epauleD: 95, coudeD: 14 }]
      .map((p) => pose({ ...p, mainD: 1, paumeD: 24, ...dansLeDos, hancheG: 26, genouG: 20, hancheD: -24, genouD: 4 })),
    alterne: 4,
  }),
  finImpulsions: attaque(null, { torsion: 24, epauleD: 90, coudeD: 14, mainD: 1, ...dansLeDos }, { torsion: 20, epauleD: 84, coudeD: 30, mainD: 1, ...dansLeDos }, { epauleD: 40, coudeD: 60, ...dansLeDos }),
  dome: attaque(null, { buste: 4, epauleG: 60, coudeG: 100, epauleD: 50, coudeD: 104 }, { buste: -3, epauleG: 98, coudeG: 30, epauleD: -70, coudeD: 24, ...ouvertes, paumeG: 70, paumeD: 60 }, {}, { figure: 'dome' }),
  ascension: attaque(null, { descente: 0.16, buste: 10, epauleG: 64, coudeG: 72, epauleD: 58, coudeD: 78, ...ouvertes },
    { ...enLAir, buste: -3, tete: -20, epauleG: -22, coudeG: 10, epauleD: -34, coudeD: 8, ...ouvertes, paumeG: 80, paumeD: 80, hancheG: 5, genouG: 6, hancheD: -4, genouD: 10 }, { ...enLAir, epauleG: 40, coudeG: 30, epauleD: -50, coudeD: 24, ...ouvertes }),

  // Smash Final : les bras vers le ciel, puis il abat la foudre.
  orage: attaque(null, { buste: 6, epauleG: 40, coudeG: 80, epauleD: 30, coudeD: 84, ...ouvertes }, { buste: -10, tete: -24, epauleG: 140, coudeG: 20, epauleD: 150, coudeD: 16, ...ouvertes }, {}, { figures: [[0, 'mainsJointes'], [26, 'orage']] }),
  foudroiement: attaque('gantD', { buste: -12, tete: -18, torsion: -20, epauleG: 150, coudeG: 20, epauleD: 184, coudeD: 24, ...ouvertes },
    { buste: 26, tete: -18, torsion: 26, avance: 0.24, epauleD: 66, coudeD: 0, epauleG: -50, coudeG: 24, ...ouvertes, hancheG: 58, genouG: 66, hancheD: -46, genouD: 14 }, { buste: 6, epauleD: 30, coudeD: 40, ...dansLeDos }),

  // Saisie et projections.
  saisie: attaque('gantD', { buste: -2, epauleG: 40, coudeG: 90, epauleD: 30, coudeD: 96, ...ouvertes }, { buste: 12, avance: 0.2, epauleG: 94, coudeG: 6, epauleD: 92, coudeD: 8, ...ouvertes, ...fente }, { epauleG: 60, coudeG: 50, epauleD: 50, coudeD: 60 }, { membre2: 'gantG' }),
  alternatif: attaque('gantD', { buste: -8, epauleG: 60, coudeG: 90, epauleD: 50, coudeD: 96, ...ouvertes }, { buste: 15, avance: 0.24, epauleG: 102, coudeG: 4, epauleD: 102, coudeD: 4, ...ouvertes, paumeG: 72, paumeD: 72, ...fente }, {}, { membre2: 'gantG' }),
  inversion: attaque('gantD', { buste: -4, epauleG: 86, coudeG: 30, epauleD: 88, coudeD: 30, ...ouvertes }, { buste: 14, torsion: 24, epauleD: 102, coudeD: 2, mainD: 1, paumeD: 70, ...dansLeDos, ...fente }, {}, { tour: 180 }),
  levitation: attaque('gantD', { buste: 12, descente: 0.12, epauleG: 40, coudeG: 40, epauleD: 34, coudeD: 44, ...ouvertes }, { descente: 0, buste: -8, tete: -26, epauleG: 158, coudeG: 10, epauleD: 164, coudeD: 8, ...ouvertes }, {}, { membre2: 'gantG' }),
  foudroyer: attaque('gantD', { buste: -10, epauleG: 60, coudeG: 60, epauleD: 168, coudeD: 40, mainD: 1 }, { ...accroupi, buste: 40, tete: -10, epauleD: 52, coudeD: 2, mainD: 1, paumeD: 74, ...dansLeDos }, { ...accroupi, buste: 20 }),
};

// ---------- coups ----------
// Un coup donné à main nue : la zone de frappe est posée sur le poing, d'après la pose.
const corps = (p) => ({ avance: p.avance, stature: statureDe(p) });
const mainDe = (p, cote) => {
  const { x, y } = poingDe(p, cote);
  return [x + Math.sign(x) * 0.08, y];
};
function main(nom, animation, duree, degats, rayon, ejection, options = {}) {
  const { active, membre } = ANIMATIONS_TESLA[animation];
  return { ...coup(nom, animation, duree, degats, [...mainDe(active, membre.at(-1)), rayon], ejection), ...corps(active), ...options };
}
// Un éclair : il frappe tout le long du trait, de (x, y) à (x2, y2).
const eclair = (nom, animation, duree, degats, [x, y], [x2, y2], rayon, ejection, options = {}) => ({
  ...coup(nom, animation, duree, degats, [x, y, rayon], ejection), zone: { x, y, x2, y2, rayon }, ...corps(ANIMATIONS_TESLA[animation].active), couleur: ARC, foudre: 'arc', ...options,
});

const COUPS = {
  direct: main('Direct du droit', 'direct', [5, 3, 11], 2.5, 0.42, [62, 2.3, 0.004], { suite: 'decharge', elan: 3, etourdissement: 16, niveau: 'faible', foudre: 'gants' }),
  decharge: main('Petite décharge', 'decharge', [5, 3, 12], 3, 0.44, [62, 2.3, 0.004], { suite: 'impulsion', elan: 3, etourdissement: 20, niveau: 'faible', couleur: ARC, foudre: 'paume', sons: [[5, 'crepite']] }),
  impulsion: coup('Impulsion électromagnétique', 'impulsion', [9, 4, 21], 6.5, [1.18, 1.26, 0.58], [38, 6.4, 0.062], {
    ...corps(ANIMATIONS_TESLA.impulsion.active), elan: 3, niveau: 'moyen', couleur: ARC, foudre: 'impulsion', sons: [[9, 'impulsion']],
  }),

  arc: eclair('Arc électrique', 'arc', [7, 4, 16], 7, [0.7, 1.34], [2.2, 1.34], 0.2, [44, 5.4, 0.056], { niveau: 'moyen', sons: [[7, 'arc']] }),
  // Une main au sol : le champ s'élargit autour de lui, et l'impulsion court à ras de terre des deux côtés.
  champ: coup('Champ magnétique', 'champ', [8, 8, 18], 7, [0.5, 0.22, 0.34], [68, 5, 0.04], {
    zoneFin: { x: 1.45, y: 0.22, rayon: 0.3 }, miroir: true, rasant: true, ...corps(ANIMATIONS_TESLA.champ.active), couleur: ARC, foudre: 'champ', sons: [[8, 'champ']],
  }),
  // Un arc part de chaque main ; ils se rejoignent au-dessus de lui.
  verticale: eclair('Décharge verticale', 'verticale', [7, 5, 18], 8, [0.05, 1.95], [0.05, 3.05], 0.34, [88, 6.6, 0.066], { ascendant: true, niveau: 'moyen', foudre: 'fusion', sons: [[7, 'arc']] }),
  courtCircuit: main('Court-circuit', 'courtCircuit', [7, 8, 20], 8.5, 0.5, [46, 6, 0.06], { elan: 14, niveau: 'moyen', couleur: ARC, foudre: 'paume', sons: [[7, 'arc']] }),

  hauteTension: eclair('Arc à haute tension', 'hauteTension', [18, 5, 30], 16, [0.75, 1.3], [2.6, 1.3], 0.28, [37, 8.4, 0.118], { charge: true, secousse: 0.36, foudre: 'hauteTension', sons: [[18, 'foudre']] }),
  orageAscendant: eclair('Orage ascendant', 'orageAscendant', [15, 6, 30], 15, [0.12, 1.9], [0.12, 3.5], 0.42, [89, 8.4, 0.112], { charge: true, ascendant: true, secousse: 0.34, foudre: 'orage', sons: [[15, 'foudre']] }),
  champTournant: coup('Champ tournant', 'champTournant', [13, 12, 27], 13, [1.02, 0.78, 0.58], [30, 7.4, 0.096], {
    charge: true, miroir: true, secousse: 0.3, ...corps(ANIMATIONS_TESLA.champTournant.active), couleur: ARC, foudre: 'tournant', sons: [[13, 'champ']],
  }),

  cage: coup('Cage de Faraday', 'cage', [6, 16, 13], 1.6, [0.55, 1.0, 0.62], [80, 1.6, 0], {
    miroir: true, etourdissement: 12, couleur: ARC, foudre: 'cage', niveau: 'faible', sons: [[6, 'champ']],
    frappes: [{ images: [0, 3] }, { images: [4, 7] }, { images: [8, 11] }, { images: [12, 16], degats: 4, ejection: { angle: 48, base: 5, croissance: 0.056 }, niveau: 'moyen' }],
  }),
  arcPlongeant: eclair('Arc plongeant', 'arcPlongeant', [10, 5, 18], 9, [0.5, 1.5], [1.75, 0.75], 0.26, [42, 5.8, 0.074], { niveau: 'moyen', sons: [[10, 'arc']] }),
  retour: eclair('Retour de courant', 'retour', [9, 5, 19], 10, [-0.6, 1.36], [-1.95, 1.36], 0.24, [140, 6.2, 0.086], { niveau: 'moyen', sons: [[9, 'arc']] }),
  paratonnerre: eclair('Paratonnerre', 'paratonnerre', [7, 6, 17], 8.5, [0.05, 1.95], [0.05, 2.9], 0.38, [87, 5.8, 0.074], { ascendant: true, niveau: 'moyen', foudre: 'fusion', sons: [[7, 'arc']] }),
  miseALaTerre: eclair('Mise à la terre', 'miseALaTerre', [14, 5, 22], 10, [0.16, 0.2], [0.16, -1.15], 0.3, [-72, 6, 0.064], { niveau: 'moyen', secousse: 0.24, sons: [[14, 'foudre']] }),
  redresse: coup('Décharge de relevé', 'redresse', [6, 10, 20], 7, [1.0, 0.5, 0.5], [50, 5.4, 0.045], { miroir: true, rasant: true, couleur: ARC, foudre: 'champ', sons: [[6, 'champ']] }),

  // △ seul : une petite bobine apparaît devant lui. Trois paliers de charge, trois sphères ; la bobine disparaît avec le tir.
  bobine: coup('Bobine de Tesla', 'bobine', [14, 4, 20], 0, [0, 0, 0.1], [0, 0, 0], {
    charge: true, chargeTouche: 'speciale', sansZone: true, persiste: true, couleur: ARC, foudre: 'bobine',
    tir: {
      genre: 'foudre', images: [14], x: 0.92, y: 1.34, rayon: 0.24, vitesse: 15, portee: 6.5, degats: 5, ejection: { angle: 48, base: 3.4, croissance: 0.02 }, niveau: 'faible', secousse: 0.08,
      paliers: [
        {},
        { des: 32, x: 1.0, y: 1.38, rayon: 0.42, vitesse: 12.5, portee: 11, degats: 11, ejection: { angle: 44, base: 5.6, croissance: 0.066 }, niveau: 'moyen', secousse: 0.18 },
        // La plus grosse électrocute un instant, là où elle touche.
        { des: 80, x: 1.12, y: 1.44, rayon: 0.7, vitesse: 11.5, portee: 16, degats: 19, ejection: { angle: 40, base: 7.4, croissance: 0.104 }, niveau: 'fort', secousse: 0.34, immobilise: 26, colle: true, chargeBouclier: 1 },
      ],
    },
  }),
  // △ + côté : la main tendue, des impulsions se suivent tant qu'on garde △.
  impulsions: coup('Transmission sans fil', 'impulsions', [8, 7, 14], 0, [0, 0, 0.1], [0, 0, 0], {
    boucle: { max: 13, sortie: 'finImpulsions' }, sansZone: true, persiste: true, couleur: ARC, foudre: 'main',
    tir: {
      genre: 'foudre', images: [9], x: 1.12, y: 1.37, ecart: -0.07, rayon: 0.13, vitesse: 19, portee: 8.5, degats: 1.4,
      ejection: { angle: 40, base: 2, croissance: 0 }, niveau: 'faible', arretImpact: 1, secousse: 0.02,
    },
  }),
  finImpulsions: coup('Transmission sans fil', 'finImpulsions', [1, 1, 15], 0, [0, 0, 0.1], [0, 0, 0], { sansZone: true, persiste: true }),
  // △ + bas : le dôme avale une attaque, puis se rompt en étincelles. Il lui faut ensuite se recharger.
  dome: coup('Dôme électromagnétique', 'dome', [5, 26, 16], 0, [0, 0, 0.1], [0, 0, 0], { absorbe: [5, 31], absorbeUne: true, recharge: 200, etiquette: 'Dôme', sansZone: true, persiste: true, couleur: ARC, foudre: 'dome' }),
  // △ + haut : un anneau magnétique naît sous ses semelles et le propulse, presque droit vers le haut.
  ascension: coup('Ascension électromagnétique', 'ascension', [9, 20, 20], 1.6, [0, 1.0, 0.72], [85, 2, 0], {
    rehit: 5, dernier: { degats: 4.5, ejection: { angle: 82, base: 6.2, croissance: 0.058 }, niveau: 'moyen' }, aspire: { x: 0, y: 0.7 },
    trajet: { debut: 9, duree: 20, vx: 0.8, vy: 14, vyFin: 4 }, uneFois: true, chuteLibre: true, persiste: true, ascendant: true, couleur: ARC, foudre: 'colonne', sons: [[4, 'champ'], [9, 'ascension']],
  }),

  // Smash Final : une bobine géante se dresse derrière lui, et la foudre ne s'arrête plus.
  orage: coup('L’orage artificiel', 'orage', [38, 84, 0], 1.9, [0, 1.5, 7.6], [80, 1, 0], {
    titre: true, rehit: 7, fige: true, intangible: [0, 122], persiste: true, enchaine: 'foudroiement', ultime: true, cinema: true, concentration: true, secousse: 0.1, couleur: ARC, foudre: 'tempete',
    trajet: { debut: 1, duree: 121, vx: 0, vy: 0 }, sons: [[2, 'charge'], [38, 'tonnerre'], [66, 'foudre'], [94, 'foudre']],
  }),
  foudroiement: coup('L’orage artificiel', 'foudroiement', [12, 6, 36], 24, [0, 1.5, 7.6], [58, 12, 0.13], {
    intangible: [0, 20], persiste: true, ultime: true, cinema: true, briseGarde: true, secousse: 0.9, ralenti: 45, niveau: 'ko', couleur: ARC, foudre: 'foudroiement',
    trajet: { debut: 1, duree: 17, vx: 0, vy: 0 }, sons: [[12, 'tonnerre']],
  }),
};

const projection = (nom, animation, degats, ejection) => coup(nom, animation, [0, 3, 22], degats, [0, 0, 0], ejection, { sansZone: true, couleur: ARC, foudre: 'paume', sons: [[1, 'arc']] });
const aerien = { neutre: 'cage', avant: 'arcPlongeant', arriere: 'retour', haut: 'paratonnerre', bas: 'miseALaTerre' };

export const MOVESET_TESLA = {
  animations: ANIMATIONS_TESLA,
  effets: true, // impacts et élans détaillés
  physique: {
    vitesseCourse: 7.7, vitesseSprint: 11.9, accelerationSol: 104, frictionSol: 78, poids: 0.97,
    vitesseSaut: 12.3, vitesseDoubleSaut: 11.3, accelerationAir: 98, frictionAir: 41, accelerationProjete: 34, frictionProjete: 8,
  },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  bruits: { absorbeActif: 'dome', absorption: 'domeRompu' },
  victoires: ['victoire', 'victoireOrage', 'victoireMontre'],
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'direct', avant: 'arc', haut: 'verticale', bas: 'champ' },
      // L1 : les mêmes coups sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'arc', haut: 'verticale', bas: 'champ' },
    },
    course: 'courtCircuit',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'hauteTension', haut: 'orageAscendant', bas: 'champTournant' },
    speciale: { neutre: 'bobine', cote: 'impulsions', haut: 'ascension', bas: 'dome', final: 'orage' },
    releve: 'redresse', // en se relevant ou en quittant le rebord
  },
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 7, active: 4, recuperation: 25 }, zone: { x: 0.85, y: 1.22, rayon: 0.4 } },
  coupSaisie: { nom: 'Décharge en saisie', degats: 1.6, delai: 14, foudre: 'paume' },
  projections: {
    avant: projection('Courant alternatif', 'alternatif', 8, [40, 7.4, 0.066]),
    arriere: projection('Inversion de phase', 'inversion', 9, [42, 7.4, 0.068]),
    haut: projection('Lévitation magnétique', 'levitation', 7, [88, 8, 0.062]),
    bas: projection('Foudroiement au sol', 'foudroyer', 7, [70, 6, 0.045]),
  },
};
