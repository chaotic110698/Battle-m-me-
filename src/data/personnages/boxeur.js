// Le Boxeur : très rapide au sol, puissant de près, faible en l'air.
// Les valeurs sont propres à ce jeu : ce ne sont pas les statistiques d'un autre jeu.
// Champs des coups : voir src/data/movesets/base.js.
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { ancrer, melanger, poingDe, statureDe } from '../squelette.js';

const JAUNE = 0xffd34d;

// ---------- animations ----------
const jambes = { hancheG: 32, genouG: 40, hancheD: -13, genouD: 16, descente: 0.06 };
const garde = { buste: 12, tete: 8, epauleG: 62, coudeG: 118, epauleD: 45, coudeD: 128, ...jambes };
const accroupi = { hancheG: 82, genouG: 124, hancheD: 4, genouD: 116, descente: 0 };
// Les pieds sont posés au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`).
const pose = (p = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }));
const pas = (p) => ancrer({ ...garde, ...p }, { lever: true });
const attaque = (membre, preparation, active, recuperation, options = {}) => ({
  type: 'attaque', membre, preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});
// Direct d'un bras : G = bras avant, D = bras arrière.
const direct = (cote, force = 1) => {
  const s = cote === 'D' ? 1 : -1;
  const autre = cote === 'D' ? 'G' : 'D';
  return attaque(`gant${cote}`,
    { torsion: -16 * s * force, [`epaule${cote}`]: 10, [`coude${cote}`]: 130 },
    { torsion: 30 * s * force, buste: 18 + 8 * force, avance: 0.22 * force, [`epaule${cote}`]: 112, [`coude${cote}`]: 0, [`epaule${autre}`]: 40, [`coude${autre}`]: 130 },
    { torsion: 12 * s, [`epaule${cote}`]: 60, [`coude${cote}`]: 90 });
};
const gauche = direct('G');
const droite = direct('D', 1.3);
const enLAir = { hancheG: 48, genouG: 84, hancheD: 6, genouD: 66, bassin: 0 };

export const ANIMATIONS_BOXEUR = {
  ...ANIMATIONS,
  // Garde de boxe : poids qui passe d'une jambe à l'autre.
  repos: {
    type: 'cycle', periode: 52,
    poses: [
      pose({ avance: -0.02 }),
      pose({ buste: 15, torsion: 5, descente: 0.11, epauleG: 66, epauleD: 47, avance: 0.03 }),
      pose({ buste: 11, torsion: -2, descente: 0.06, avance: 0.05, epauleG: 60, epauleD: 50 }),
      pose({ buste: 14, torsion: -6, descente: 0.11, epauleG: 64, epauleD: 44, avance: 0 }),
    ],
  },
  marche: {
    type: 'cycle', periode: 30,
    poses: [
      pas({ hancheG: 36, genouG: 26, hancheD: -30, genouD: 24, torsion: -4 }),
      pas({ hancheG: 14, genouG: 30, hancheD: -6, genouD: 48 }),
      pas({ hancheG: 26, genouG: 34, hancheD: -20, genouD: 26, torsion: 4 }),
      pas({ hancheG: 40, genouG: 54, hancheD: -26, genouD: 22 }),
    ],
  },
  course: {
    type: 'cycle', periode: 23,
    poses: [
      { buste: 26, tete: -14, torsion: -12, epauleG: 78, coudeG: 112, epauleD: -8, coudeD: 112, hancheG: -38, genouG: 50, hancheD: 55, genouD: 28 },
      { buste: 26, tete: -14, epauleG: 48, coudeG: 116, epauleD: 30, coudeD: 116, hancheG: 35, genouG: 118, hancheD: -5, genouD: 18, bassin: 0.04 },
      { buste: 26, tete: -14, torsion: 12, epauleG: -8, coudeG: 112, epauleD: 78, coudeD: 112, hancheG: 55, genouG: 28, hancheD: -38, genouD: 50 },
      { buste: 26, tete: -14, epauleG: 30, coudeG: 116, epauleD: 48, coudeD: 116, hancheG: -5, genouG: 18, hancheD: 35, genouD: 118, bassin: 0.04 },
    ],
  },
  saut: { type: 'pose', pose: pose({ buste: 4, tete: -8, epauleG: 72, coudeG: 112, epauleD: 58, coudeD: 120, hancheG: 62, genouG: 96, hancheD: -12, genouD: 40, bassin: 0 }) },
  chute: { type: 'pose', pose: pose({ buste: 14, tete: 10, epauleG: 78, coudeG: 90, epauleD: 30, coudeD: 100, hancheG: 34, genouG: 46, hancheD: -14, genouD: 34, bassin: 0 }) },
  chuteRapide: { type: 'pose', pose: pose({ buste: 32, tete: 16, epauleG: 88, coudeG: 118, epauleD: 66, coudeD: 126, hancheG: 24, genouG: 64, hancheD: -20, genouD: 72, bassin: 0 }) },
  garde: { type: 'pose', pose: pose({ descente: 0.13, buste: 20, tete: 16, epauleG: 82, coudeG: 128, epauleD: 74, coudeD: 132, genouG: 54, genouD: 46 }) },
  // Trois directs éclair, puis les deux gants levés.
  victoire: {
    type: 'suite',
    poses: [
      [0, pose()],
      [7, pose({ torsion: -30, buste: 20, avance: 0.14, epauleG: 110, coudeG: 0, epauleD: 40, coudeD: 130 })],
      [14, pose({ torsion: 32, buste: 22, avance: 0.16, epauleG: 40, coudeG: 130, epauleD: 112, coudeD: 0 })],
      [21, pose({ torsion: -30, buste: 20, avance: 0.14, epauleG: 110, coudeG: 0, epauleD: 40, coudeD: 130 })],
      [38, pose({ torsion: 0, buste: 24, tete: 14, descente: 0.16, epauleG: 40, coudeG: 128, epauleD: 34, coudeD: 128 })],
      [52, pose({ torsion: 6, buste: -10, tete: -10, descente: 0, epauleG: 150, coudeG: 46, epauleD: 146, coudeD: 52, hancheG: 13, genouG: 6, hancheD: -13, genouD: 6 })],
    ],
  },
  accroupi: { type: 'pose', pose: pose({ ...accroupi, buste: 24, tete: -6, epauleG: 78, coudeG: 122, epauleD: 62, coudeD: 128 }) },
  esquive: { type: 'pose', pose: pose({ buste: -34, tete: 18, torsion: -30, avance: -0.22, genouG: 58, genouD: 60 }) },
  esquiveAir: { type: 'pose', pose: pose({ buste: 30, tete: 22, epauleG: 86, coudeG: 134, epauleD: 78, coudeD: 136, hancheG: 88, genouG: 124, hancheD: 62, genouD: 112, bassin: 0 }) },
  coupEnSaisie: { type: 'pose', pose: { buste: 22, torsion: 26, epauleG: 85, coudeG: 25, epauleD: 104, coudeD: 0, hancheG: 30, genouG: 34, hancheD: -28, genouD: 18 } },

  jab1: gauche,
  jab2: droite,
  jab3: attaque('gantD', { torsion: -40, buste: 4, epauleD: -30, coudeD: 110 },
    { torsion: 40, buste: 28, avance: 0.38, epauleD: 116, coudeD: 0, epauleG: 10, coudeG: 130, hancheG: 46, genouG: 50, hancheD: -36, genouD: 14 },
    { torsion: 18, epauleD: 65, coudeD: 70 }),
  // `actives` : une pose par frappe, ou des poses qui alternent toutes les `alterne` images.
  rafale: {
    ...gauche, alterne: 4,
    actives: [gauche.active, droite.active, pose({ buste: 24, avance: 0.2, torsion: -28, epauleG: 128, coudeG: 5 }), pose({ buste: 24, avance: 0.24, torsion: 34, epauleD: 92, coudeD: 5 })],
  },
  uneDeux: { ...gauche, membre: 'gantD', actives: [gauche.active, pose({ torsion: 42, buste: 28, avance: 0.42, epauleD: 118, coudeD: 0, epauleG: 36, coudeG: 130, hancheG: 46, genouG: 50, hancheD: -36, genouD: 14 })] },
  // `progressif` : le geste se déroule sur toute la phase active au lieu de claquer d'un coup.
  tiltHaut: attaque('gantD', { torsion: -25, buste: 24, genouG: 60, genouD: 60, epauleD: 20, coudeD: 96 },
    { descente: 0, torsion: 24, buste: -10, tete: -18, epauleD: 158, coudeD: 14, genouG: 24, genouD: 16 }, { epauleD: 120, coudeD: 80 }, { progressif: true }),
  tiltBas: attaque('gantD', { ...accroupi, buste: 26, torsion: -20, epauleD: -10, coudeD: 118 },
    { ...accroupi, buste: 40, avance: 0.24, torsion: 28, epauleD: 86, coudeD: 0 }, { ...accroupi, buste: 28, epauleD: 50, coudeD: 90 }),
  courseCoup: attaque('gantD', { buste: 32, torsion: -34, epauleD: -30, coudeD: 104, hancheG: 55, genouG: 66, hancheD: -34, genouD: 36 },
    { buste: 40, torsion: 34, avance: 0.42, epauleD: 126, coudeD: 0, hancheG: 62, genouG: 58, hancheD: -46, genouD: 10 }, { buste: 24, epauleD: 60, coudeD: 80 }),
  smashDirect: attaque('gantD', { torsion: -55, buste: 0, avance: -0.12, epauleD: -65, coudeD: 104, hancheG: 22, genouG: 30, hancheD: -22, genouD: 52 },
    { torsion: 46, buste: 32, avance: 0.5, epauleD: 120, coudeD: 0, epauleG: -10, coudeG: 120, hancheG: 58, genouG: 58, hancheD: -44, genouD: 8 },
    { torsion: 24, buste: 20, avance: 0.2, epauleD: 80, coudeD: 50 }),
  smashDirectHaut: attaque('gantD', { torsion: -50, buste: 24, epauleD: -30, coudeD: 100, genouG: 72, genouD: 72 },
    { torsion: 44, buste: 4, tete: -15, avance: 0.4, epauleD: 136, coudeD: 0, epauleG: -20, hancheG: 38, genouG: 34, hancheD: -32, genouD: 8 }, { torsion: 20, epauleD: 100, coudeD: 50 }),
  smashDirectBas: attaque('gantD', { torsion: -50, buste: -6, epauleD: 120, coudeD: 100 },
    { ...accroupi, genouD: 70, hancheD: -20, torsion: 44, buste: 42, avance: 0.42, epauleD: 100, coudeD: 0, epauleG: -20 }, { ...accroupi, buste: 30, epauleD: 50, coudeD: 60 }),
  smashUp: attaque('gantD', { ...accroupi, torsion: -40, buste: 40, tete: -15, epauleD: 10, coudeD: 70 },
    { descente: 0, torsion: 38, buste: -16, tete: -28, avance: 0.18, epauleD: 150, coudeD: 8, epauleG: -40, coudeG: 70, hancheG: 26, genouG: 44, hancheD: -20, genouD: 4 }, { torsion: 15, epauleD: 130, coudeD: 50 }, { progressif: true }),
  smashBas: {
    ...attaque('gantD', { ...accroupi, buste: 32, torsion: -30, epauleD: -20, coudeD: 104 }, { ...accroupi, buste: 42, torsion: 32, avance: 0.2, epauleD: 86, coudeD: 0 }, { ...accroupi, buste: 28 }),
    actives: [pose({ ...accroupi, buste: 42, torsion: 32, avance: 0.2, epauleD: 86, coudeD: 0 }), pose({ ...accroupi, buste: 40, torsion: -30, avance: 0.2, epauleG: 86, coudeG: 0, epauleD: 30, coudeD: 120 })],
  },

  airNeutre: attaque('gantG', { ...enLAir, epauleG: 40, coudeG: 130 }, { ...enLAir, torsion: -18, epauleG: 98, coudeG: 14 }, { ...enLAir, epauleG: 60, coudeG: 100 }),
  airAvant: attaque('gantD', { ...enLAir, torsion: -28, epauleD: -10, coudeD: 116 }, { ...enLAir, torsion: 32, buste: 18, epauleD: 108, coudeD: 0 }, { ...enLAir, epauleD: 60, coudeD: 90 }),
  airArriere: attaque('gantD', { ...enLAir, torsion: 30, epauleD: 60, coudeD: 116 }, { ...enLAir, torsion: -26, buste: -8, tete: -10, epauleD: -100, coudeD: 0 }, { ...enLAir, torsion: -10, epauleD: -40, coudeD: 80 }),
  airHaut: attaque('gantD', { ...enLAir, buste: 14, epauleD: 50, coudeD: 128 }, { ...enLAir, buste: -4, tete: -20, epauleD: 164, coudeD: 0 }, { ...enLAir, epauleD: 120, coudeD: 80 }),
  airBas: attaque('gantD', { ...enLAir, buste: -10, epauleD: 160, coudeD: 80 }, { ...enLAir, buste: 38, torsion: 20, epauleD: 52, coudeD: 0, hancheG: 70, genouG: 110, hancheD: 40, genouD: 100 }, { ...enLAir, buste: 20, epauleD: 45, coudeD: 80 }),

  ruee: attaque('gantD', { torsion: -46, buste: 20, avance: -0.1, epauleD: -60, coudeD: 112, hancheG: 36, genouG: 64, hancheD: -18, genouD: 66 },
    { torsion: 42, buste: 38, avance: 0.48, epauleD: 126, coudeD: 0, epauleG: -15, hancheG: 60, genouG: 56, hancheD: -48, genouD: 10 }, { torsion: 20, buste: 22, epauleD: 80, coudeD: 60 }),
  bondi: attaque('gantD', { torsion: -40, buste: 26, epauleD: -40, coudeD: 84, genouG: 72, genouD: 74 },
    { torsion: 38, buste: 20, avance: 0.32, epauleD: 128, coudeD: 24, hancheG: 72, genouG: 90, hancheD: -30, genouD: 60, bassin: 0 }, { torsion: 15, buste: 22, epauleD: 70, coudeD: 80 }),
  ascension: attaque('gantD', { ...accroupi, buste: 30, epauleD: -10, coudeD: 84 },
    { buste: -10, tete: -26, epauleD: 156, coudeD: 8, epauleG: 20, coudeG: 124, hancheG: 72, genouG: 104, hancheD: -8, genouD: 24, bassin: 0.1 }, { ...enLAir, epauleD: 110, coudeD: 70 }, { tour: 720 }),
  contreGarde: attaque(null, { buste: 8 }, { buste: -8, tete: 14, torsion: -14, avance: -0.08, epauleG: 86, coudeG: 134, epauleD: 72, coudeD: 138, genouG: 58, genouD: 52 }, {}),
  riposte: attaque('gantD', { buste: -26, torsion: -45, avance: -0.24, epauleD: -30, coudeD: 104 },
    { torsion: 44, buste: 30, avance: 0.46, epauleD: 118, coudeD: 0, hancheG: 56, genouG: 56, hancheD: -42, genouD: 8 }, { torsion: 18, epauleD: 70, coudeD: 70 }),
  uppercutKO: attaque('gantD', { ...accroupi, torsion: -55, buste: 48, tete: -25, epauleD: 0, coudeD: 70 },
    { descente: 0, torsion: 50, buste: -20, tete: -32, avance: 0.42, epauleD: 142, coudeD: 14, epauleG: -50, coudeG: 60, hancheG: 38, genouG: 62, hancheD: -28, genouD: 4 }, { torsion: 25, epauleD: 140, coudeD: 40 }, { progressif: true }),

  frappeAvant: attaque('gantD', { torsion: -34, epauleG: 85, coudeG: 25, epauleD: -30, coudeD: 104 }, droite.active, { epauleD: 60, coudeD: 80 }),
  frappeArriere: attaque('gantD', { torsion: 30, epauleG: 80, coudeG: 30, epauleD: 90, coudeD: 40 }, droite.active, { epauleD: 50, coudeD: 80 }, { tour: 180 }),
  frappeHaut: attaque('gantD', { ...accroupi, epauleD: 0, coudeD: 84 }, { descente: 0, buste: -12, tete: -25, epauleD: 158, coudeD: 5, genouG: 30, genouD: 10 }, { epauleD: 110, coudeD: 80 }),
  frappeBas: attaque('gantD', { buste: -12, epauleD: 165, coudeD: 60 }, { ...accroupi, buste: 48, epauleD: 48, coudeD: 0 }, { ...accroupi, buste: 30, epauleD: 50, coudeD: 80 }),
};

// ---------- coups ----------
// La zone de frappe est posée sur le gant, calculée depuis la pose : elle suit donc l'animation.
const gant = (posture, cote, rayon) => {
  const { x, y } = poingDe(posture, cote);
  return { x: x + Math.sign(x) * 0.08, y, rayon };
};
const corps = (posture) => ({ avance: posture.avance, stature: statureDe(posture) });
const DEBUT_PROGRESSIF = 0.4; // même départ que le geste affiché

function poing(nom, animation, duree, degats, rayon, ejection, options = {}) {
  const a = ANIMATIONS_BOXEUR[animation];
  const cote = (a.membre ?? 'gantD').at(-1);
  const debut = a.progressif ? melanger(a.preparation, a.active, DEBUT_PROGRESSIF) : a.active;
  const fin = a.progressif ? { zoneFin: gant(a.active, cote, rayon) } : {};
  const { x, y } = gant(debut, cote, rayon);
  return { ...coup(nom, animation, duree, degats, [x, y, rayon], ejection), ...corps(a.active), ...fin, ...options };
}
const frappe = (animation, i, cote, images, degats, rayon, [angle, base, croissance], options = {}) => {
  const posture = ANIMATIONS_BOXEUR[animation].actives[i];
  return { images, degats, zone: gant(posture, cote, rayon), ejection: { angle, base, croissance }, ...corps(posture), ...options };
};

const COUPS = {
  // Jabs : □ □ □. □ maintenu ou martelé : rafale.
  jab1: poing('Jab', 'jab1', [2, 2, 10], 1.8, 0.42, [65, 2, 0.004], { suite: 'jab2', maintien: 'rafale', elan: 3, etourdissement: 13 }),
  jab2: poing('Jab du droit', 'jab2', [2, 2, 11], 1.8, 0.42, [65, 2, 0.004], { suite: 'jab3', martele: 'rafale', elan: 4, etourdissement: 14 }),
  jab3: poing('Direct final', 'jab3', [4, 3, 18], 4.5, 0.52, [45, 6, 0.06], { elan: 6, niveau: 'moyen' }),
  rafale: poing('Rafale de jabs', 'rafale', [2, 8, 2], 0.6, 0.5, [80, 1, 0], { rehit: 4, boucle: { max: 10, sortie: 'rafaleFin' }, aspire: { x: 1.05, y: 0.05 }, etourdissement: 12, couleur: JAUNE, secousse: 0.04 }),
  rafaleFin: poing('Fin de rafale', 'jab3', [4, 4, 22], 4, 0.62, [40, 7, 0.065], { elan: 8, niveau: 'moyen' }),

  // Stick légèrement incliné + □.
  tiltCote: poing('Une-deux', 'uneDeux', [4, 11, 14], 3, 0.46, [50, 2, 0.004], {
    elan: 5, frappes: [
      frappe('uneDeux', 0, 'G', [0, 3], 3, 0.46, [70, 2, 0.004], { etourdissement: 14 }),
      frappe('uneDeux', 1, 'D', [7, 11], 6, 0.5, [38, 6, 0.065], { niveau: 'moyen' }),
    ],
  }),
  tiltHaut: poing('Crochet montant', 'tiltHaut', [4, 6, 14], 6, 0.52, [88, 6, 0.045], { ascendant: true }),
  tiltBas: poing('Coup aux jambes', 'tiltBas', [3, 3, 11], 4, 0.44, [72, 4, 0.025], { etourdissement: 14, rasant: true }),
  course: poing('Direct lancé', 'courseCoup', [5, 6, 20], 9, 0.52, [42, 6, 0.065], { elan: 13 }),

  // Smash : se chargent, et encaissent pendant le geste (super-armure).
  smashCote: poing('Smash direct', 'smashDirect', [11, 4, 28], 19, 0.56, [36, 8, 0.12], { charge: true, elan: 7, armure: [5, 15], secousse: 0.4 }),
  smashCoteHaut: poing('Smash direct montant', 'smashDirectHaut', [11, 4, 28], 18, 0.56, [55, 8, 0.115], { charge: true, elan: 6, armure: [5, 15], secousse: 0.4 }),
  smashCoteBas: poing('Smash direct plongeant', 'smashDirectBas', [11, 4, 28], 18, 0.56, [28, 8, 0.11], { charge: true, elan: 6, armure: [5, 15], secousse: 0.4 }),
  smashHaut: poing('Smash uppercut', 'smashUp', [9, 7, 28], 17, 0.62, [89, 8, 0.115], { charge: true, elan: 3, armure: [3, 13], secousse: 0.35, ascendant: true }),
  smashBas: poing('Smash pivot', 'smashBas', [8, 14, 24], 13, 0.54, [30, 7, 0.09], {
    charge: true, armure: [4, 12], secousse: 0.25, rasant: true, frappes: [
      frappe('smashBas', 0, 'D', [0, 4], 13, 0.54, [30, 7, 0.09]),
      frappe('smashBas', 1, 'G', [9, 14], 12, 0.54, [30, 7, 0.09], { dos: true }),
    ],
  }),

  // En l'air : volontairement faibles.
  airNeutre: poing('Petit coup aérien', 'airNeutre', [3, 4, 10], 2.5, 0.38, [55, 2.5, 0.015]),
  airAvant: poing('Direct aérien', 'airAvant', [6, 4, 14], 4, 0.4, [45, 3, 0.02]),
  airArriere: poing('Revers aérien', 'airArriere', [7, 4, 16], 4.5, 0.4, [135, 3, 0.022]),
  airHaut: poing('Pointe aérienne', 'airHaut', [5, 4, 14], 3.5, 0.42, [85, 3, 0.018], { ascendant: true }),
  airBas: poing('Marteau aérien', 'airBas', [8, 4, 18], 4, 0.42, [-60, 2.5, 0.015]),

  // Spéciales △.
  ruee: poing('Direct chargé', 'ruee', [14, 10, 26], 9, 0.52, [40, 6, 0.075], {
    charge: true, chargeTouche: 'speciale', bonusCharge: 1.3, trajet: { debut: 14, duree: 10, vx: 13 }, persiste: true, secousse: 0.25, niveau: 'fort',
  }),
  bondi: poing('Crochet bondissant', 'bondi', [9, 12, 24], 11, 0.56, [42, 6, 0.08], {
    trajet: { debut: 6, duree: 14, vx: 14, vy: 2.5, vyFin: 0 }, uneFois: true, persiste: true, niveau: 'fort', couleur: JAUNE,
  }),
  ascension: poing('Uppercut ascendant', 'ascension', [6, 22, 14], 1.8, 0.66, [85, 5, 0], {
    rehit: 5, dernier: { degats: 5, ejection: { angle: 80, base: 6.5, croissance: 0.06 }, niveau: 'moyen' }, aspire: { x: 0.45, y: 0.5 }, etourdissement: 14,
    trajet: { debut: 6, duree: 20, vx: 1.5, vy: 10, vyFin: 3 }, uneFois: true, chuteLibre: true, ascendant: true, vrille: true,
  }),
  esquiveContre: poing('Esquive et contre', 'contreGarde', [4, 20, 22], 0, 0.1, [0, 0, 0], {
    contre: { debut: 4, fin: 24, riposte: 'riposte', facteur: 1.3 }, sansZone: true, persiste: true,
  }),
  riposte: poing('Contre-attaque', 'riposte', [5, 5, 24], 9, 0.6, [40, 7, 0.085], { elan: 12, intangible: [0, 10], persiste: true, secousse: 0.3, niveau: 'fort' }),

  // Jauge KO pleine : remplace △ seul.
  uppercutKO: poing('Uppercut KO', 'uppercutKO', [10, 5, 36], 30, 0.7, [68, 11, 0.12], { briseGarde: true, armure: [0, 10], elan: 8, secousse: 0.7, ralenti: 34, niveau: 'ko', ascendant: true, concentration: true }),
  uppercutKOAir: poing('Uppercut KO aérien', 'uppercutKO', [10, 4, 36], 16, 0.55, [70, 8, 0.095], { persiste: true, secousse: 0.4, ralenti: 14, niveau: 'ko', ascendant: true, concentration: true }),

  // Smash Final : une charge, puis un déluge de coups si elle touche.
  elanFinal: poing('Déluge du champion', 'ruee', [16, 16, 30], 5, 0.62, [50, 4, 0], {
    trajet: { debut: 16, duree: 16, vx: 16, vy: 0 }, armure: [0, 32], persiste: true, declenche: 'deluge', distanceUltime: 1.9, ultime: true, niveau: 'fort', concentration: true,
  }),
  deluge: poing('Déluge du champion', 'rafale', [16, 80, 0], 1.4, 0.9, [80, 1, 0], {
    rehit: 5, fige: true, geant: true, intangible: [0, 96], persiste: true, enchaine: 'coupFinal', ultime: true, cinema: true, secousse: 0.08,
  }),
  coupFinal: poing('Coup du champion', 'uppercutKO', [12, 5, 30], 22, 1, [45, 12, 0.13], {
    geant: true, intangible: [0, 17], persiste: true, ultime: true, cinema: true, secousse: 0.9, ralenti: 45, niveau: 'ko', ascendant: true,
  }),
};

const projection = (nom, animation, degats, ejection) => coup(nom, animation, [0, 2, 22], degats, [0, 0, 0], ejection, { sansZone: true });
const aerien = { neutre: 'airNeutre', avant: 'airAvant', arriere: 'airArriere', haut: 'airHaut', bas: 'airBas' };

export const MOVESET_BOXEUR = {
  animations: ANIMATIONS_BOXEUR,
  effets: true, // impacts et élans détaillés
  physique: {
    vitesseCourse: 10.4, vitesseSprint: 14, accelerationSol: 220, frictionSol: 110,
    vitesseSaut: 10.6, vitesseDoubleSaut: 9, accelerationAir: 85, frictionAir: 34, accelerationProjete: 20, frictionProjete: 6,
  },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  jauge: { genre: 'ko', nom: 'Jauge KO' }, // monte en frappant et en encaissant ; pleine, elle change △
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'jab1', avant: 'tiltCote', haut: 'tiltHaut', bas: 'tiltBas' },
      // L1 : les mêmes coups sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'tiltCote', haut: 'tiltHaut', bas: 'tiltBas' },
    },
    course: 'course',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'smashCote', coteHaut: 'smashCoteHaut', coteBas: 'smashCoteBas', haut: 'smashHaut', bas: 'smashBas' },
    speciale: { neutre: 'ruee', cote: 'bondi', haut: 'ascension', bas: 'esquiveContre', ko: 'uppercutKO', koAir: 'uppercutKOAir', final: 'elanFinal' },
    releve: 'jab3', // en se relevant ou en quittant le rebord
  },
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 6, active: 3, recuperation: 24 }, zone: { x: 0.8, y: 1.15, rayon: 0.38 } },
  coupSaisie: { nom: 'Coup en saisie', degats: 1.6, delai: 13 },
  projections: {
    avant: projection('Direct de projection', 'frappeAvant', 8, [38, 7, 0.065]),
    arriere: projection('Revers de projection', 'frappeArriere', 9, [40, 7, 0.07]),
    haut: projection('Uppercut de projection', 'frappeHaut', 7, [88, 8, 0.065]),
    bas: projection('Marteau de projection', 'frappeBas', 7, [75, 6, 0.045]),
  },
};
