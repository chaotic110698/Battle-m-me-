// Stephen Hawking, en hommage à l'astrophysicien. Il ne quitte jamais son fauteuil : deux bras robotiques, à l'arrière
// du dossier, frappent pour lui ; un petit propulseur, sous le siège, le fait sauter ; et il manie les trous noirs.
// Les valeurs sont propres à ce jeu. Champs des coups et des tirs : voir src/data/movesets/base.js.
//
// Ses poses ne sont pas des angles mais des positions, en mètres depuis le sol sous lui (x vers l'avant, y vers le haut) :
// gx, gy, gz / dx, dy, dz : où est chaque pince, z comptant vers l'extérieur ; gp, dp : 0 ouverte, 1 serrée ;
// hauteur : le fauteuil soulevé ; bascule : penché vers l'avant (degrés) ; assise : le siège monte ou descend ;
// pousse, jets : flamme du propulseur, et de ses deux tuyères de côté ; lie : 1 si les bras suivent le fauteuil qui culbute.
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { melanger } from '../squelette.js';

const DISQUE = 0xff8a3c; // la lumière du disque d'accrétion

// ---------- animations ----------
const g = (x, y, z = 0.42, p = 1) => ({ gx: x, gy: y, gz: z, gp: p });
const d = (x, y, z = 0.42, p = 1) => ({ dx: x, dy: y, dz: z, dp: p });
// En garde, les bras se dressent derrière lui et les pinces veillent au-dessus de ses épaules : son visage reste dégagé.
const garde = { ...g(-0.06, 1.88, 0.44, 0.35), ...d(0.1, 1.72, 0.52, 0.35) };
const pose = (p = {}) => ({ ...garde, ...p });
const attaque = (membre, preparation, active, recuperation, options = {}) => ({
  type: 'attaque', membre, preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});
// Les deux pinces tiennent un trou noir entre elles, l'une au-dessus, l'autre au-dessous ; elles s'écartent quand il grossit.
const tenirTrou = (x, y, r = 0.22) => ({ ...g(x, y + r + 0.12, 0.1, 0.1), ...d(x, y - r - 0.12, 0.1, 0.1) });

export const ANIMATIONS_HAWKING = {
  ...ANIMATIONS,
  repos: {
    type: 'cycle', periode: 150,
    poses: [pose(), pose({ ...g(-0.12, 1.8, 0.46, 0.2), ...d(0.16, 1.8, 0.48, 0.5) }), pose({ ...g(-0.02, 1.84, 0.4, 0.5), ...d(0.08, 1.75, 0.54, 0.2) })],
  },
  marche: {
    type: 'cycle', periode: 52,
    poses: [pose({ ...g(-0.14, 1.84, 0.44, 0.4), ...d(0.02, 1.68, 0.52, 0.4) }), pose({ ...g(-0.1, 1.87, 0.44, 0.4), ...d(0.06, 1.71, 0.52, 0.4) })],
  },
  course: {
    type: 'cycle', periode: 34,
    poses: [pose({ ...g(-0.36, 1.74, 0.42, 0.7), ...d(-0.22, 1.6, 0.5, 0.7), pousse: 0.12 }), pose({ ...g(-0.31, 1.78, 0.42, 0.7), ...d(-0.17, 1.64, 0.5, 0.7), pousse: 0.18 })],
  },
  // À fond : le propulseur pousse, les bras se couchent dans le vent.
  sprint: {
    type: 'cycle', periode: 20,
    poses: [pose({ ...g(-0.98, 1.5, 0.34, 1), ...d(-0.9, 1.36, 0.4, 1), bascule: -5, pousse: 0.85 }), pose({ ...g(-0.95, 1.53, 0.34, 1), ...d(-0.87, 1.39, 0.4, 1), bascule: -5, pousse: 1 })],
  },
  saut: { type: 'pose', pose: pose({ ...g(-0.3, 1.46, 0.62, 0.1), ...d(-0.12, 1.3, 0.68, 0.1), bascule: -4, pousse: 1 }) },
  chute: { type: 'pose', pose: pose({ ...g(-0.34, 2.06, 0.56, 0.05), ...d(-0.1, 1.98, 0.62, 0.05), bascule: 2, pousse: 0.22 }) },
  chuteRapide: { type: 'pose', pose: pose({ ...g(-0.44, 2.3, 0.34, 0.8), ...d(-0.3, 2.24, 0.38, 0.8), bascule: 4 }) },
  chuteLibre: { type: 'pose', pose: pose({ ...g(-0.7, 1.7, 0.6, 0), ...d(-0.5, 1.62, 0.66, 0), bascule: 6 }) },
  // Bouclier : les avant-bras se croisent devant lui.
  garde: { type: 'pose', pose: pose({ ...g(0.74, 1.42, 0.02, 0.2), ...d(0.78, 1.02, 0.02, 0.2), bascule: 2 }) },
  accroupi: { type: 'pose', pose: pose({ ...g(0.1, 1.3, 0.5, 0.6), ...d(0.24, 1.16, 0.56, 0.6), assise: -0.2 }) },
  esquive: { type: 'pose', pose: pose({ ...g(-0.5, 1.6, 0.5, 0.6), ...d(-0.36, 1.46, 0.56, 0.6), bascule: -13 }) },
  esquiveAir: { type: 'pose', pose: pose({ ...g(-0.1, 1.44, 0.34, 1), ...d(0.04, 1.3, 0.38, 1), assise: -0.08, pousse: 0.6 }) },
  // Roulade : les bras se replient et le fauteuil file en tournant sur ses roues.
  rouladeElan: { type: 'pose', pose: pose({ ...g(-0.2, 1.4, 0.4, 0.8), ...d(-0.06, 1.28, 0.44, 0.8), assise: -0.08 }) },
  rouladeBoule: { type: 'pose', pose: pose({ ...g(-0.36, 1.34, 0.3, 1), ...d(-0.24, 1.24, 0.32, 1), assise: -0.12 }) },
  porte: { type: 'pose', pose: pose({ ...g(1.02, 1.42, 0.12, 0.6), ...d(1.0, 1.06, 0.14, 0.6) }) },
  coupEnSaisie: {
    type: 'pose', pose: pose({ ...g(1.04, 1.38, 0.1, 0.9), ...d(1.0, 1.08, 0.1, 1), bascule: 3 }),
    elan: pose({ ...g(1.0, 1.44, 0.12, 0.7), ...d(0.42, 1.36, 0.46, 1), bascule: -2 }),
  },
  // Il s'accroche au rebord par les pinces, le fauteuil suspendu dessous.
  rebord: { type: 'pose', pose: pose({ ...g(0.44, 1.94, 0.3, 0.9), ...d(0.46, 1.94, 0.32, 0.9), bascule: -9 }) },
  monteeRebord: { type: 'pose', pose: pose({ ...g(0.62, 0.42, 0.46, 0.8), ...d(0.64, 0.4, 0.5, 0.8), bascule: -14, pousse: 0.8 }) },
  // Emporté par un coup, ou pris dans un trou noir : les bras battent l'air avec le fauteuil.
  touche: { type: 'pose', pose: pose({ ...g(-0.6, 1.86, 0.7, 0), ...d(-0.3, 1.94, 0.74, 0), lie: 1 }) },
  culbute: { type: 'pose', pose: pose({ ...g(-0.7, 1.7, 0.74, 0), ...d(0.3, 1.9, 0.76, 0), lie: 1 }) },
  captif: {
    type: 'cycle', periode: 44,
    poses: [pose({ ...g(-0.3, 1.9, 0.8, 0), ...d(0.5, 1.5, 0.8, 0), lie: 1 }), pose({ ...g(0.2, 2.0, 0.76, 0.3), ...d(-0.1, 1.8, 0.84, 0.3), lie: 1 })],
  },
  // Électrocuté : les deux bras se bloquent, et toute la machine tremble.
  electrise: {
    type: 'cycle', periode: 7,
    poses: [pose({ ...g(-0.3, 1.94, 0.66, 0), ...d(0.24, 1.8, 0.7, 1), bascule: -3 }), pose({ ...g(-0.12, 2.04, 0.6, 1), ...d(0.4, 1.68, 0.76, 0), bascule: 3 })],
  },
  // Renversé sur le dossier : les bras, plantés derrière lui, l'empêchent de toucher le sol.
  aterre: { type: 'pose', pose: pose({ ...g(-1.06, 0.08, 0.52, 0), ...d(-0.98, 0.08, 0.58, 0), bascule: -46 }) },
  etourdi: {
    type: 'cycle', periode: 64,
    poses: [pose({ ...g(-0.2, 1.1, 0.66, 0), ...d(0.2, 0.9, 0.7, 0), bascule: 3 }), pose({ ...g(0.0, 1.0, 0.7, 0), ...d(0.05, 1.0, 0.66, 0), bascule: -3 })],
  },
  tenu: { type: 'pose', pose: pose({ ...g(-0.5, 1.5, 0.66, 0), ...d(-0.3, 1.36, 0.7, 0), bascule: -8 }) },
  // Il fait naître un trou noir au-dessus de lui, et sourit.
  victoire: {
    type: 'suite',
    poses: [
      [0, pose()],
      [18, pose({ ...g(-0.4, 1.2, 0.6, 0), ...d(0.4, 1.1, 0.6, 0), assise: -0.05 })],
      [46, pose({ ...g(-0.42, 1.96, 0.14, 0.05), ...d(0.44, 1.96, 0.14, 0.05), assise: 0.06 })],
    ],
    trou: { x: 0.02, y: 1.98, rayon: 0.24, de: 26, a: 70 },
  },

  // □ □ □ : une pince, l'autre, puis les deux.
  bras1: attaque('gantD', d(-0.3, 1.52, 0.52), d(1.2, 1.24, 0.2), d(0.5, 1.5, 0.46)),
  bras2: attaque('gantG', { ...g(-0.34, 1.56, 0.5), ...d(0.4, 1.46, 0.48) }, { ...g(1.24, 1.2, 0.16), ...d(0.3, 1.5, 0.5), bascule: 2 }, g(0.5, 1.5, 0.42)),
  etau: attaque('gantD', { ...g(-0.5, 1.98, 0.36, 0.1), ...d(-0.42, 1.9, 0.4, 0.1), bascule: -5 }, { ...g(1.28, 1.3, 0.12), ...d(1.3, 0.96, 0.14), bascule: 6 },
    { ...g(0.6, 1.5, 0.4, 0.6), ...d(0.7, 1.3, 0.44, 0.6) }, { membre2: 'gantG' }),

  // Côté + □ : l'avant-bras s'allonge, étage après étage.
  allonge1: attaque('gantD', { ...d(0.36, 1.26, 0.42), bascule: -3 }, { ...d(2.0, 1.22, 0.16), bascule: 3 }, d(0.8, 1.36, 0.42, 0.6), { progressif: true }),
  allonge2: attaque('gantG', { ...g(0.3, 1.3, 0.4), ...d(0.5, 1.4, 0.48, 0.6), bascule: -4 }, { ...g(2.18, 1.2, 0.12), ...d(-0.2, 1.5, 0.5), bascule: 5 }, g(0.8, 1.4, 0.4, 0.6), { progressif: true }),

  // Bas + □ : les bras le soulèvent, le propulseur crache une flamme de chaque côté.
  decollage: attaque(null, { ...g(-0.5, 0.5, 0.62, 0), ...d(0.5, 0.5, 0.62, 0), assise: -0.08 }, { ...g(-0.62, 0.07, 0.6, 0), ...d(0.62, 0.07, 0.62, 0), hauteur: 0.55, jets: 1 },
    { ...g(-0.5, 0.4, 0.6, 0), ...d(0.5, 0.4, 0.6, 0) }),
  // Haut + □ : un bras part de chaque côté, et ils se rejoignent au-dessus de lui.
  crunch: attaque('gantD', { ...g(-1.3, 0.62, 0.2, 0), ...d(1.3, 0.62, 0.2, 0), assise: -0.06 }, { ...g(-0.09, 2.42, 0.06, 0.9), ...d(0.09, 2.42, 0.06, 0.9), assise: 0.05 },
    { ...g(-0.3, 2.1, 0.36, 0.4), ...d(0.32, 2.0, 0.4, 0.4) }, { membre2: 'gantG', progressif: true }),
  belier: attaque(null, { ...g(-0.7, 1.5, 0.4), ...d(-0.6, 1.4, 0.44), bascule: -8, pousse: 0.6 }, { ...g(0.92, 0.98, 0.3), ...d(0.96, 0.84, 0.34), bascule: 5, pousse: 1.2 }, { bascule: -3 }),

  // Smash : tous vérins sortis.
  pistons: attaque('gantD', { ...g(-0.72, 1.42, 0.44), ...d(-0.66, 1.2, 0.48), bascule: -9 }, { ...g(2.18, 1.32, 0.14), ...d(2.24, 1.04, 0.16), bascule: 7 },
    { ...g(0.9, 1.5, 0.36, 0.5), ...d(1.0, 1.3, 0.4, 0.5) }, { membre2: 'gantG', progressif: true }),
  bigBang: attaque('gantD', { ...g(-0.46, 0.62, 0.5), ...d(0.46, 0.56, 0.52), assise: -0.16 }, { ...g(-0.1, 2.92, 0.06, 0), ...d(0.1, 2.92, 0.06, 0), assise: 0.08 },
    { ...g(-0.3, 2.2, 0.36, 0.2), ...d(0.3, 2.1, 0.4, 0.2) }, { membre2: 'gantG', progressif: true }),
  toupie: attaque('gantD', { ...g(-0.8, 0.9, 0.3, 0.6), ...d(0.8, 0.8, 0.3, 0.6), assise: -0.12 }, { ...g(-1.34, 0.52, 0.04), ...d(1.34, 0.52, 0.04), assise: -0.12 }, { ...g(-0.5, 1.2, 0.5, 0.5), ...d(0.5, 1.1, 0.5, 0.5) }, { membre2: 'gantG', tour: 720 }),

  // En l'air.
  toupieAir: attaque('gantD', { ...g(-0.7, 1.3, 0.3, 0.6), ...d(0.7, 1.2, 0.3, 0.6) }, { ...g(-1.24, 1.02, 0.04), ...d(1.24, 1.02, 0.04), pousse: 0.3 }, { ...g(-0.5, 1.5, 0.5, 0.4), ...d(0.5, 1.4, 0.5, 0.4) }, { membre2: 'gantG', tour: 1080 }),
  corps: attaque('gantD', { ...g(-0.34, 2.3, 0.3), ...d(-0.28, 2.26, 0.34), bascule: -10 }, { ...g(1.3, 0.8, 0.14), ...d(1.34, 0.62, 0.16), bascule: 12 }, { ...g(0.6, 1.3, 0.4, 0.5), ...d(0.7, 1.2, 0.44, 0.5) }, { membre2: 'gantG', progressif: true }),
  recul: attaque('gantD', { ...g(0.3, 1.5, 0.44), ...d(0.4, 1.3, 0.48), bascule: 6 }, { ...g(-1.98, 1.3, 0.16), ...d(-2.02, 1.08, 0.2), bascule: -8 }, { ...g(-0.8, 1.6, 0.4, 0.5), ...d(-0.7, 1.5, 0.44, 0.5) }, { membre2: 'gantG', progressif: true }),
  zenith: attaque('gantD', { ...g(-0.8, 1.5, 0.4, 0), ...d(0.8, 1.4, 0.4, 0) }, { ...g(-0.1, 2.36, 0.06, 0.9), ...d(0.1, 2.36, 0.06, 0.9), pousse: 0.4 }, { ...g(-0.3, 2.0, 0.4, 0.3), ...d(0.3, 1.9, 0.42, 0.3) }, { membre2: 'gantG' }),
  tuyere: attaque(null, { ...g(-0.5, 1.7, 0.6, 0.3), ...d(0.4, 1.6, 0.6, 0.3), assise: -0.1 }, { ...g(-0.56, 1.96, 0.6, 0), ...d(0.4, 1.92, 0.62, 0), pousse: 1.7 }, { pousse: 0.3 }),

  // Relevé : les bras poussent sur le sol et balaient tout autour.
  redresse: attaque('gantD', { ...g(-0.9, 0.2, 0.4, 0.4), ...d(0.6, 0.2, 0.5, 0.4), bascule: -18, hauteur: 0.06 }, { ...g(-1.2, 0.5, 0.06), ...d(1.2, 0.5, 0.06) }, {}, { membre2: 'gantG', tour: 360 }),

  // Spéciales △ : les trous noirs.
  trouNoir: attaque(null, tenirTrou(0.98, 1.36), { ...g(1.4, 1.62, 0.12, 0), ...d(1.42, 1.2, 0.14, 0), bascule: 5 }, { ...g(0.7, 1.7, 0.36, 0.2), ...d(0.8, 1.5, 0.4, 0.2) }),
  rafale: attaque(null, { ...g(0.9, 1.46, 0.22, 0), ...d(0.96, 1.16, 0.24, 0) }, {}, {}, {
    actives: [{ ...g(0.92, 1.44, 0.2, 0.2), ...d(1.24, 1.14, 0.18, 0) }, { ...g(1.2, 1.4, 0.16, 0), ...d(0.96, 1.18, 0.22, 0.2) }].map(pose), alterne: 8,
  }),
  finRafale: attaque(null, { ...g(1.1, 1.42, 0.2, 0.1), ...d(1.1, 1.18, 0.2, 0.1) }, { ...g(1.0, 1.44, 0.24, 0.2), ...d(1.0, 1.2, 0.26, 0.2) }, { ...g(0.5, 1.66, 0.38, 0.3), ...d(0.6, 1.5, 0.44, 0.3) }),
  horizon: attaque(null, tenirTrou(0.86, 1.04, 0.42), tenirTrou(0.86, 1.04, 0.42), { ...g(0.6, 1.6, 0.36, 0.2), ...d(0.7, 1.1, 0.44, 0.2) }),
  propulsion: attaque(null, { ...g(-0.5, 0.9, 0.56), ...d(-0.3, 0.8, 0.6), assise: -0.16, pousse: 0.3 }, { ...g(-0.1, 2.02, 0.12), ...d(0.12, 2.02, 0.14), bascule: -5, pousse: 1.9 }, { ...g(-0.4, 1.7, 0.5, 0.2), ...d(-0.2, 1.6, 0.54, 0.2), pousse: 0.2 }),
  // Smash Final : il ouvre les bras, et l'espace se referme.
  singularite: attaque(null, { ...g(-0.3, 1.1, 0.6, 0.6), ...d(0.3, 0.9, 0.6, 0.6), assise: -0.1 }, { ...g(-0.5, 2.3, 0.7, 0), ...d(0.62, 2.2, 0.72, 0), assise: 0.08, hauteur: 0.12, jets: 0.25 },
    { ...g(-0.2, 1.8, 0.5, 0.2), ...d(0.3, 1.7, 0.5, 0.2) }),

  // Saisie et projections.
  saisie: attaque('gantD', { ...g(0.1, 1.6, 0.4, 0), ...d(0.2, 1.36, 0.44, 0) }, { ...g(1.1, 1.44, 0.1, 0.2), ...d(1.24, 1.12, 0.12, 0.2), bascule: 4 }, { ...g(0.7, 1.5, 0.36, 0.4), ...d(0.8, 1.3, 0.4, 0.4) }, { membre2: 'gantG' }),
  fronde: attaque('gantD', { ...g(-0.5, 1.8, 0.3, 0.6), ...d(-0.4, 1.6, 0.34, 0.6), bascule: -8 }, { ...g(1.4, 1.5, 0.12, 0), ...d(1.5, 1.2, 0.14, 0), bascule: 8 }, {}, { membre2: 'gantG' }),
  parDessus: attaque('gantD', { ...g(0.6, 2.1, 0.2, 0.6), ...d(0.66, 2.0, 0.22, 0.6) }, { ...g(-1.3, 1.5, 0.16, 0), ...d(-1.36, 1.3, 0.18, 0), bascule: -8 }, {}, { membre2: 'gantG' }),
  orbite: attaque('gantD', { ...g(0.7, 0.8, 0.2, 0.7), ...d(0.76, 0.7, 0.22, 0.7), assise: -0.12 }, { ...g(0.28, 2.5, 0.1, 0), ...d(0.36, 2.5, 0.12, 0), assise: 0.06 }, {}, { membre2: 'gantG' }),
  effondrement: attaque('gantD', { ...g(0.6, 2.2, 0.2, 0.7), ...d(0.66, 2.1, 0.22, 0.7) }, { ...g(0.96, 0.3, 0.14, 0.6), ...d(1.0, 0.24, 0.16, 0.6), bascule: 9 }, {}, { membre2: 'gantG' }),
};

// ---------- coups ----------
// La zone de frappe est posée sur la pince, d'après la pose : elle suit donc le bras, même quand il s'allonge.
const pinceDe = (p, cote, rayon) => ({ x: p[`${cote}x`] + 0.08 * Math.sign(p[`${cote}x`]), y: p[`${cote}y`], rayon });

function pince(nom, animation, duree, degats, rayon, ejection, options = {}) {
  const a = ANIMATIONS_HAWKING[animation];
  const cote = a.membre.at(-1).toLowerCase();
  const debut = a.progressif ? melanger(a.preparation, a.active, 0.4) : a.active; // même départ que le geste affiché
  const { x, y } = pinceDe(debut, cote, rayon);
  const fin = a.progressif ? { zoneFin: pinceDe(a.active, cote, rayon) } : {};
  return { ...coup(nom, animation, duree, degats, [x, y, rayon], ejection), ...fin, ...options };
}

const COUPS = {
  bras1: pince('Pince droite', 'bras1', [5, 3, 13], 3.5, 0.44, [64, 2.4, 0.004], { suite: 'bras2', elan: 3, etourdissement: 17, niveau: 'faible', sons: [[3, 'verin']] }),
  bras2: pince('Pince gauche', 'bras2', [5, 3, 14], 3.5, 0.44, [64, 2.4, 0.004], { suite: 'etau', elan: 3.5, etourdissement: 20, niveau: 'faible', sons: [[3, 'verin']] }),
  etau: pince('Étau', 'etau', [9, 4, 22], 7.5, 0.54, [42, 7, 0.078], { elan: 5, niveau: 'moyen', secousse: 0.2, sons: [[6, 'verin']] }),

  // Le bras s'allonge : on touche de loin, mais on revient lentement.
  allonge1: pince('Premier étage', 'allonge1', [8, 6, 16], 6, 0.36, [52, 3.4, 0.02], { suite: 'allonge2', elan: 2, etourdissement: 20, niveau: 'faible', sons: [[7, 'telescope']] }),
  allonge2: pince('Second étage', 'allonge2', [8, 6, 23], 7.5, 0.4, [38, 6.6, 0.072], { elan: 2.5, niveau: 'moyen', sons: [[7, 'telescope']] }),

  // Soulevé par ses bras, il brûle ce qui est au sol, devant comme derrière.
  decollage: coup('Décollage', 'decollage', [6, 18, 16], 2, [0.95, 0.4, 0.56], [80, 1.8, 0], {
    miroir: true, etourdissement: 12, couleur: DISQUE, sons: [[5, 'propulseur']],
    frappes: [{ images: [0, 4] }, { images: [5, 9] }, { images: [10, 14] }, { images: [15, 18], degats: 4, ejection: { angle: 48, base: 6, croissance: 0.056 }, niveau: 'moyen' }],
  }),
  crunch: pince('Big Crunch', 'crunch', [6, 8, 18], 9, 0.42, [87, 7, 0.064], { miroir: true, ascendant: true, niveau: 'moyen', sons: [[4, 'verin']] }),
  belier: coup('Bélier', 'belier', [6, 12, 20], 10, [0.72, 0.62, 0.55], [44, 6.2, 0.068], { elan: 14, niveau: 'moyen', sons: [[4, 'propulseur']] }),

  // Smash : la vitesse de libération est celle qu'il faut pour ne jamais retomber.
  pistons: pince('Vitesse de libération', 'pistons', [16, 6, 28], 18, 0.5, [36, 8.2, 0.115], { charge: true, elan: 4, secousse: 0.4, sons: [[15, 'telescope']] }),
  bigBang: pince('Big Bang', 'bigBang', [13, 8, 28], 16, 0.6, [89, 8.4, 0.108], { charge: true, secousse: 0.36, ascendant: true, sons: [[12, 'telescope']] }),
  toupie: coup('Moment cinétique', 'toupie', [11, 14, 24], 14, [1.3, 0.55, 0.56], [30, 7.4, 0.094], { charge: true, miroir: true, rasant: true, secousse: 0.3, sons: [[10, 'verin']] }),

  toupieAir: coup('Précession', 'toupieAir', [6, 16, 14], 8, [1.16, 1.02, 0.5], [45, 5, 0.06], { miroir: true, etourdissement: 14, niveau: 'moyen', sons: [[5, 'verin']] }),
  corps: pince('Chute des corps', 'corps', [10, 6, 18], 11, 0.52, [40, 6, 0.076], { niveau: 'moyen', secousse: 0.22, sons: [[8, 'verin']] }),
  recul: pince('Action, réaction', 'recul', [9, 6, 19], 11, 0.44, [140, 6.4, 0.086], { niveau: 'moyen', sons: [[8, 'telescope']] }),
  zenith: pince('Zénith', 'zenith', [6, 7, 17], 9, 0.56, [87, 6, 0.074], { ascendant: true, niveau: 'moyen', sons: [[5, 'verin']] }),
  // La flamme retient un peu sa chute ; la dernière poussée renvoie vers le bas.
  tuyere: coup('Tuyère', 'tuyere', [9, 17, 20], 1.8, [0.1, -0.32, 0.5], [80, 1.5, 0], {
    suspend: 3.4, etourdissement: 12, couleur: DISQUE, sons: [[8, 'propulseur']],
    frappes: [{ images: [0, 4] }, { images: [5, 9] }, { images: [10, 13] }, { images: [14, 17], degats: 6, ejection: { angle: -72, base: 5.6, croissance: 0.06 }, niveau: 'moyen' }],
  }),
  redresse: coup('Redressement', 'redresse', [6, 10, 20], 7, [1.12, 0.5, 0.5], [50, 5.6, 0.045], { miroir: true, rasant: true, sons: [[4, 'verin']] }),

  // △ seul : plus la charge est longue, plus le trou noir est gros, va loin, fait mal et retient longtemps.
  trouNoir: coup('Trou noir', 'trouNoir', [16, 4, 20], 0, [0, 0, 0.1], [0, 0, 0], {
    charge: true, chargeTouche: 'speciale', sansZone: true, persiste: true, couleur: DISQUE,
    tir: {
      images: [16], x: [0.98, 1.3], y: [1.36, 1.5], rayon: [0.2, 0.72], vitesse: [9.5, 11.5], portee: [4, 15], degats: [4, 18], immobilise: [20, 60],
      ejection: { angle: 62, base: 4.2, croissance: 0.03 }, chargeBouclier: 1, secousse: 0.12,
    },
  }),
  // △ + côté : tant qu'on garde △, de tout petits trous noirs partent l'un après l'autre et explosent au contact.
  rafale: coup('Micro-trous noirs', 'rafale', [9, 8, 14], 0, [0, 0, 0.1], [0, 0, 0], {
    boucle: { max: 11, sortie: 'finRafale' }, sansZone: true, persiste: true, couleur: DISQUE,
    tir: {
      images: [10], x: 1.3, y: 1.27, ecart: -0.13, rayon: 0.15, vitesse: 17, portee: 7.4, degats: 1.3,
      ejection: { angle: 50, base: 2.3, croissance: 0.002 }, niveau: 'faible', arretImpact: 1, secousse: 0.03,
    },
  }),
  finRafale: coup('Micro-trous noirs', 'finRafale', [1, 1, 15], 0, [0, 0, 0.1], [0, 0, 0], { sansZone: true, persiste: true }),
  // △ + bas : tout ce qui le frappe disparaît dans le trou noir, sans dégâts ; rien n'est renvoyé.
  horizon: coup('Horizon des événements', 'horizon', [6, 8, 15], 0, [0, 0, 0.1], [0, 0, 0], { absorbe: [4, 14], tient: 90, chargeTouche: 'speciale', sansZone: true, persiste: true, couleur: DISQUE }),
  // △ + haut : le propulseur l'emporte, pinces en avant.
  propulsion: coup('Mise à feu', 'propulsion', [7, 22, 20], 1.8, [0.04, 1.95, 0.7], [85, 2, 0], {
    rehit: 5, dernier: { degats: 5, ejection: { angle: 80, base: 6.5, croissance: 0.06 }, niveau: 'moyen' }, aspire: { x: 0.1, y: 1.7 },
    trajet: { debut: 7, duree: 22, vx: 2, vy: 12.4, vyFin: 4 }, uneFois: true, chuteLibre: true, persiste: true, ascendant: true, couleur: DISQUE, sons: [[6, 'propulseur']],
  }),

  // Smash Final : une étoile s'effondre devant lui. Tout ce qui est proche y tombe, puis le trou noir s'évapore d'un coup.
  singularite: coup('Singularité', 'singularite', [34, 104, 26], 0, [0, 0, 0.1], [0, 0, 0], {
    sansZone: true, persiste: true, ultime: true, cinema: true, concentration: true, intangible: [0, 164], niveau: 'ko', couleur: DISQUE,
    trajet: { debut: 1, duree: 138, vx: 0, vy: 0 },
    tir: {
      images: [34], x: 3.3, y: 2.1, rayon: 0.95, vitesse: 0, degats: 26, duree: 98, immobilise: 98, ejection: { angle: 48, base: 12, croissance: 0.13 }, briseGarde: true,
      attire: { portee: 9.5, force: 11 }, eclatement: { rayon: 2.4, degats: 22, secousse: 0.9, ralenti: 45, niveau: 'ko' }, secousse: 0.2,
    },
  }),
};

const projection = (nom, animation, degats, ejection) => coup(nom, animation, [0, 3, 22], degats, [0, 0, 0], ejection, { sansZone: true, sons: [[1, 'verin']] });
const aerien = { neutre: 'toupieAir', avant: 'corps', arriere: 'recul', haut: 'zenith', bas: 'tuyere' };

export const MOVESET_HAWKING = {
  animations: ANIMATIONS_HAWKING,
  effets: true, // impacts et élans détaillés
  bruits: { pas: 'roule', saut: 'poussee', doubleSaut: 'poussee' }, // ce que l'on entend à la place des sons habituels
  physique: {
    hauteur: 1.45, // assis, il est plus difficile à toucher en hauteur
    vitesseCourse: 7.6, vitesseSprint: 12.3, accelerationSol: 88, frictionSol: 70, poids: 1.03,
    vitesseSaut: 12.2, vitesseDoubleSaut: 11.3, accelerationAir: 92, frictionAir: 40, accelerationProjete: 33, frictionProjete: 8,
  },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'bras1', avant: 'allonge1', haut: 'crunch', bas: 'decollage' },
      // L1 : les mêmes coups sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'allonge1', haut: 'crunch', bas: 'decollage' },
    },
    course: 'belier',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'pistons', haut: 'bigBang', bas: 'toupie' },
    speciale: { neutre: 'trouNoir', cote: 'rafale', haut: 'propulsion', bas: 'horizon', final: 'singularite' },
    releve: 'redresse', // en se relevant ou en quittant le rebord
  },
  // Il tient sa victime au bout de ses pinces, un peu au-dessus du sol.
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 9, active: 4, recuperation: 27 }, zone: { x: 1.16, y: 1.2, rayon: 0.44 }, tenue: { x: 1.16, y: 0.28 } },
  coupSaisie: { nom: 'Coup en saisie', degats: 2, delai: 15 },
  projections: {
    avant: projection('Fronde gravitationnelle', 'fronde', 9, [38, 7.6, 0.068]),
    arriere: projection('Par-dessus l’horizon', 'parDessus', 10, [42, 7.4, 0.068]),
    haut: projection('Mise en orbite', 'orbite', 8, [88, 8, 0.062]),
    bas: projection('Effondrement', 'effondrement', 8, [68, 6, 0.045]),
  },
};
