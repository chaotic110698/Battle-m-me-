// Le Giga Chad : lourd, un peu lent, très difficile à faire sortir. Il frappe en posant, et son aura frappe pour lui.
// Les valeurs sont propres à ce jeu. Champs des coups : voir src/data/movesets/base.js.
// `figure` : pose de culturiste, tournée vers la caméra (src/data/figures.js), prise dès le début du geste ;
// `figures` : la même chose, mais datée, [[image, pose], …]. Les poses en degrés servent d'élan et de retour,
// et de solution de secours quand le modèle réaliste n'est pas chargé.
import { coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { ancrer, melanger, poingDe, statureDe } from '../squelette.js';

const AURA = 0xb96bff;

// ---------- animations ----------
const jambes = { hancheG: 24, genouG: 18, hancheD: -18, genouD: 12, descente: 0.03 };
const garde = { buste: 2, tete: -2, epauleG: 30, coudeG: 74, epauleD: 8, coudeD: 78, ...jambes };
const accroupi = { hancheG: 82, genouG: 124, hancheD: 4, genouD: 116, descente: 0 };
const enLAir = { hancheG: 42, genouG: 70, hancheD: 2, genouD: 52, bassin: 0 };
// Les pieds sont posés au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`).
const pose = (p = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }));
const pas = (p) => ancrer({ ...garde, ...p }, { lever: true });
const attaque = (membre, preparation, active, recuperation, options = {}) => ({
  type: 'attaque', membre, preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});
// Un coup donné en posant. `figure` : une pose, ou plusieurs, datées.
const posture = (figure, active, { preparation = { ...active }, recuperation = {} } = {}) => attaque(
  null, preparation, active, recuperation, typeof figure === 'string' ? { figure } : { figures: figure },
);
const biceps = { buste: -6, tete: -4, epauleG: 96, coudeG: 118, epauleD: 88, coudeD: 122 };
const fente = { hancheG: 50, genouG: 52, hancheD: -38, genouD: 14 };

export const ANIMATIONS_GIGACHAD = {
  ...ANIMATIONS,
  // Il attend en montrant son torse ; s'il attend longtemps, il met les poings sur les hanches.
  repos: {
    type: 'cycle', periode: 110,
    poses: [pose(), pose({ buste: -1, descente: 0.05, epauleG: 34, coudeG: 80, epauleD: 12, coudeD: 84 })],
    figures: [[0, 'aise'], [210, 'hanches'], [430, 'aise']], periodeFigures: 640,
  },
  // Il marche en roulant des épaules, sans se presser.
  marche: {
    type: 'cycle', periode: 40,
    poses: [
      pas({ hancheG: 32, genouG: 16, hancheD: -28, genouD: 20, torsion: -14, buste: -2, epauleG: -14, coudeG: 48, epauleD: 34, coudeD: 62 }),
      pas({ hancheG: 10, genouG: 12, hancheD: -2, genouD: 52, buste: -3 }),
      pas({ hancheG: -28, genouG: 20, hancheD: 32, genouD: 16, torsion: 14, buste: -2, epauleG: 34, coudeG: 62, epauleD: -14, coudeD: 48 }),
      pas({ hancheG: -2, genouG: 52, hancheD: 10, genouD: 12, buste: -3 }),
    ],
  },
  course: {
    type: 'cycle', periode: 31,
    poses: [
      { buste: 14, tete: -8, torsion: -18, epauleG: 66, coudeG: 92, epauleD: -52, coudeD: 84, hancheG: -38, genouG: 48, hancheD: 54, genouD: 26, bassin: -0.05 },
      { buste: 14, tete: -8, epauleG: 14, coudeG: 90, epauleD: 0, coudeD: 90, hancheG: 34, genouG: 112, hancheD: -5, genouD: 18, bassin: 0.05 },
      { buste: 14, tete: -8, torsion: 18, epauleG: -52, coudeG: 84, epauleD: 66, coudeD: 92, hancheG: 54, genouG: 26, hancheD: -38, genouD: 48, bassin: -0.05 },
      { buste: 14, tete: -8, epauleG: 0, coudeG: 90, epauleD: 14, coudeD: 90, hancheG: -5, genouG: 18, hancheD: 34, genouD: 112, bassin: 0.05 },
    ],
  },
  saut: { type: 'pose', pose: pose({ buste: 2, tete: -8, epauleG: 84, coudeG: 88, epauleD: -28, coudeD: 80, hancheG: 58, genouG: 86, hancheD: -10, genouD: 38, bassin: 0 }) },
  chute: { type: 'pose', pose: pose({ buste: 6, tete: 8, epauleG: 86, coudeG: 62, epauleD: -58, coudeD: 60, hancheG: 30, genouG: 44, hancheD: -14, genouD: 34, bassin: 0 }) },
  chuteRapide: { type: 'pose', pose: pose({ buste: 18, tete: 12, epauleG: 70, coudeG: 100, epauleD: 46, coudeD: 104, hancheG: 20, genouG: 40, hancheD: -14, genouD: 46, bassin: 0 }) },
  garde: { type: 'pose', pose: pose({ descente: 0.12, buste: 16, tete: 12, epauleG: 84, coudeG: 124, epauleD: 78, coudeD: 126, genouG: 46, genouD: 40 }) },
  accroupi: { type: 'pose', pose: pose({ ...accroupi, buste: 22, tete: -10, epauleG: 60, coudeG: 84, epauleD: 34, coudeD: 92 }) },
  esquive: { type: 'pose', pose: pose({ buste: -28, tete: 14, torsion: -28, avance: -0.2, genouG: 50, genouD: 54 }) },
  esquiveAir: { type: 'pose', pose: pose({ buste: 28, tete: 20, epauleG: 82, coudeG: 128, epauleD: 74, coudeD: 130, hancheG: 86, genouG: 120, hancheD: 60, genouD: 110, bassin: 0 }) },
  // Les juges sont unanimes : toutes les poses, puis le sourire.
  victoire: {
    type: 'suite', poses: [[0, pose()], [30, pose(biceps)]],
    figures: [[0, 'aise'], [16, 'crabe'], [48, 'poitrine'], [84, 'dorsaux'], [120, 'archer'], [158, 'doubleBiceps']],
  },

  // Poings : une main sur la hanche, l'autre cogne.
  jab1: attaque('gantG', { torsion: 18, buste: -2, epauleG: -20, coudeG: 118 },
    { torsion: -26, buste: 10, avance: 0.16, epauleG: 94, coudeG: 0, epauleD: 16, coudeD: 88 }, { torsion: -8, epauleG: 50, coudeG: 80 }, { figures: [[4, 'directA']] }),
  jab2: attaque('gantD', { torsion: -26, buste: 2, epauleD: -34, coudeD: 104 },
    { torsion: 34, buste: 12, avance: 0.2, epauleD: 100, coudeD: 26, epauleG: 16, coudeG: 96 }, { torsion: 12, epauleD: 60, coudeD: 84 }, { figures: [[4, 'crochetB']] }),
  jab3: attaque('gantD', { torsion: -44, buste: -10, tete: -6, epauleD: -58, coudeD: 98, ...fente, hancheG: 20 },
    { torsion: 42, buste: 24, avance: 0.4, epauleD: 116, coudeD: 0, epauleG: -20, coudeG: 90, ...fente }, { torsion: 14, buste: 6, epauleD: 60, coudeD: 60 }),

  // Côté + ○ : trois poses, et l'aura qui s'en échappe.
  crabe: posture('crabe', { buste: 26, tete: -18, epauleG: 34, coudeG: 78, epauleD: 30, coudeD: 80, descente: 0.08 }),
  triceps: posture('triceps', { buste: -4, epauleG: -18, coudeG: 6, epauleD: -26, coudeD: 34, genouD: 30 }),
  abdos: posture('abdos', { buste: 10, tete: 8, epauleG: 128, coudeG: 142, epauleD: 124, coudeD: 144, hancheG: 34, genouG: 26 }),

  // Il se propulse ou tombe en gardant la pose, gonflé à bloc.
  doubleBiceps: posture([[3, 'doubleBicepsVol']], { ...biceps, hancheG: 10, genouG: 14, hancheD: -10, genouD: 24, bassin: 0 }, {
    preparation: { ...accroupi, buste: 22, epauleG: 30, coudeG: 90, epauleD: 20, coudeD: 96 }, recuperation: { ...enLAir, ...biceps },
  }),
  grandEcart: posture('grandEcart', { ...biceps, buste: 2, hancheG: 88, genouG: 0, hancheD: -84, genouD: 4, bassin: -0.76 }, {
    preparation: { ...biceps, hancheG: 60, genouG: 30, hancheD: -50, genouD: 30 }, recuperation: { ...accroupi, buste: 20 },
  }),
  epaule: attaque(null, { buste: 26, torsion: 20, epauleG: 60, coudeG: 110, epauleD: 0, coudeD: 100, ...fente },
    { buste: 40, tete: -22, torsion: -38, avance: 0.36, epauleG: 44, coudeG: 126, epauleD: -30, coudeD: 80, hancheG: 60, genouG: 60, hancheD: -46, genouD: 12 },
    { buste: 18, epauleG: 50, coudeG: 90 }),

  smashDirect: attaque('gantD', { torsion: -56, buste: -14, tete: -6, avance: -0.1, epauleD: -76, coudeD: 96, epauleG: 70, coudeG: 40, hancheG: 26, genouG: 22, hancheD: -20, genouD: 46 },
    { torsion: 48, buste: 30, avance: 0.5, epauleD: 120, coudeD: 0, epauleG: -40, coudeG: 80, hancheG: 58, genouG: 58, hancheD: -44, genouD: 8 },
    { torsion: 22, buste: 14, avance: 0.2, epauleD: 80, coudeD: 40 }),
  smashUppercut: attaque('gantD', { ...accroupi, torsion: -42, buste: 38, tete: -14, epauleD: -10, coudeD: 74 },
    { descente: 0, torsion: 40, buste: -14, tete: -26, avance: 0.2, epauleD: 160, coudeD: 16, epauleG: -30, coudeG: 90, hancheG: 24, genouG: 30, hancheD: -20, genouD: 4 },
    { torsion: 14, epauleD: 130, coudeD: 70 }, { progressif: true }),
  smashDorsaux: posture([[11, 'dorsaux']], { buste: -5, epauleG: -10, coudeG: 100, epauleD: -16, coudeD: 104 }, {
    preparation: { ...accroupi, buste: 34, tete: 10, epauleG: 60, coudeG: 110, epauleD: 54, coudeD: 112 },
  }),

  // En l'air.
  lariat: attaque('gantD', { ...enLAir, torsion: -40, epauleD: 40, coudeD: 60, epauleG: 20, coudeG: 60 },
    { ...enLAir, buste: 2, torsion: 30, epauleD: 92, coudeD: 4, epauleG: -88, coudeG: 4, hancheG: 10, genouG: 24, hancheD: -10, genouD: 30 }, { ...enLAir }, { tour: 720 }),
  marteauDeux: attaque('gantD', { ...enLAir, buste: -24, tete: -12, epauleG: 172, coudeG: 48, epauleD: 178, coudeD: 44 },
    { ...enLAir, buste: 38, avance: 0.1, epauleG: 78, coudeG: 4, epauleD: 82, coudeD: 0, hancheG: 60, genouG: 70 }, { ...enLAir, buste: 18, epauleG: 40, coudeG: 40, epauleD: 44, coudeD: 40 }),
  retroBiceps: posture([[4, 'retroBiceps']], { ...enLAir, ...biceps, torsion: -30, epauleD: -84, coudeD: 90 }, { preparation: { ...enLAir, buste: 20, epauleG: 40, coudeG: 100 }, recuperation: enLAir }),
  bicepsAir: posture([[3, 'doubleBicepsVol']], { ...enLAir, ...biceps, epauleG: 150, coudeG: 60, epauleD: 146, coudeD: 64 }, { preparation: { ...enLAir, buste: 24, epauleG: 20, coudeG: 90 }, recuperation: enLAir }),
  ecartPlonge: posture([[8, 'grandEcartVol']], { ...biceps, buste: 4, hancheG: 88, genouG: 0, hancheD: -84, genouD: 4, bassin: 0 }, {
    preparation: { ...enLAir, buste: 34, hancheG: 100, genouG: 130, hancheD: 92, genouD: 128, epauleG: 60, coudeG: 110 }, recuperation: enLAir,
  }),

  // Spéciales ✕.
  arnold: posture('arnold', { buste: 22, tete: 4, epauleG: 128, coudeG: 84, epauleD: -120, coudeD: 100, ...fente, descente: 0.12 }),
  ondeAura: posture([[0, 'arnold'], [3, 'doubleBiceps']], { ...biceps, buste: -14, tete: -14 }),
  poitrine: posture('poitrine', { buste: -8, tete: 2, epauleG: 30, coudeG: 92, epauleD: 10, coudeD: 90, genouD: 30 }),
  archer: posture('archer', { ...enLAir, buste: -4, tete: -14, epauleG: 140, coudeG: 0, epauleD: 88, coudeD: 122, hancheG: 8, genouG: 10, hancheD: -10, genouD: 20 }, {
    preparation: { buste: -4, epauleG: 130, coudeG: 0, epauleD: 88, coudeD: 122 }, recuperation: { ...enLAir, epauleG: 110, coudeG: 30 },
  }),
  menton: posture('menton', { buste: -6, tete: -8, epauleG: 24, coudeG: 92, epauleD: 48, coudeD: 138 }),

  // Smash Final : toutes les poses défilent, puis la dernière.
  galerie: posture([[0, 'dorsaux'], [18, 'crabe'], [32, 'triceps'], [46, 'poitrine'], [60, 'abdos'], [74, 'arnold'], [88, 'archer']], biceps),
  verdict: posture([[0, 'crabe'], [12, 'doubleBiceps']], biceps),

  // Projections.
  bombement: posture('poitrine', { buste: -14, avance: 0.24, epauleG: 20, coudeG: 90, epauleD: 0, coudeD: 90, ...fente }),
  parDessus: attaque('gantD', { buste: -10, epauleG: 90, coudeG: 30, epauleD: 90, coudeD: 30 }, { buste: 26, torsion: 20, epauleG: 110, coudeG: 20, epauleD: 112, coudeD: 10 }, { epauleD: 50, coudeD: 70 }, { tour: 180 }),
  developpe: attaque('gantD', { ...accroupi, buste: 12, epauleG: 60, coudeG: 128, epauleD: 60, coudeD: 128 }, { descente: 0, buste: -8, tete: -24, epauleG: 172, coudeG: 4, epauleD: 174, coudeD: 2, genouG: 12, genouD: 8 }, { ...biceps }),
  plaquage: attaque('gantD', { buste: -20, epauleG: 168, coudeG: 40, epauleD: 170, coudeD: 40 }, { ...accroupi, buste: 46, epauleG: 50, coudeG: 10, epauleD: 52, coudeD: 6 }, { ...accroupi, buste: 24 }),
};

// ---------- coups ----------
// La zone de frappe est posée sur le poing, calculée depuis la pose : elle suit donc l'animation.
const gant = (p, cote, rayon) => {
  const { x, y } = poingDe(p, cote);
  return { x: x + Math.sign(x) * 0.08, y, rayon };
};
const corps = (p) => ({ avance: p.avance, stature: statureDe(p) });

function poing(nom, animation, duree, degats, rayon, ejection, options = {}) {
  const a = ANIMATIONS_GIGACHAD[animation];
  const cote = (a.membre ?? 'gantD').at(-1);
  const debut = a.progressif ? melanger(a.preparation, a.active, 0.4) : a.active; // même départ que le geste affiché
  const fin = a.progressif ? { zoneFin: gant(a.active, cote, rayon) } : {};
  const { x, y } = gant(debut, cote, rayon);
  return { ...coup(nom, animation, duree, degats, [x, y, rayon], ejection), ...corps(a.active), ...fin, ...options };
}
// Son double d'aura (`stand`) prend la même pose que lui et glisse avec la zone de frappe.
const aura = (nom, animation, duree, degats, [x, y, rayon], [xFin, yFin, rayonFin], ejection, options = {}) => coup(nom, animation, duree, degats, [x, y, rayon], ejection, {
  zoneFin: { x: xFin, y: yFin, rayon: rayonFin }, couleur: AURA, ...options,
  stand: { echelle: 0.5, ...options.stand },
});

const COUPS = {
  // ○ ○ ○ : trois coups de poing, l'autre main sur la hanche.
  jab1: poing('Direct du patron', 'jab1', [5, 3, 13], 4, 0.46, [64, 2.4, 0.004], { suite: 'jab2', elan: 4, etourdissement: 17, niveau: 'faible' }),
  jab2: poing('Crochet du patron', 'jab2', [5, 3, 14], 4.5, 0.48, [64, 2.4, 0.004], { suite: 'jab3', elan: 5, etourdissement: 20, niveau: 'faible' }),
  jab3: poing('Coup de massue', 'jab3', [9, 4, 22], 8, 0.56, [42, 7, 0.078], { elan: 8, niveau: 'moyen', secousse: 0.2 }),

  // Côté + ○, puis ○ ○ : chaque pose projette une petite aura.
  crabe: aura('Crab pose', 'crabe', [7, 8, 14], 5, [0.75, 1.05, 0.44], [1.5, 1.05, 0.46], [66, 2.2, 0.004], { suite: 'triceps', elan: 4, etourdissement: 21 }),
  triceps: aura('Side triceps', 'triceps', [6, 8, 14], 5, [0.75, 1.05, 0.44], [1.65, 1.05, 0.46], [66, 2.2, 0.004], { suite: 'abdos', elan: 5, etourdissement: 23 }),
  abdos: aura('Abdominals & thigh', 'abdos', [8, 10, 22], 8, [0.75, 1.1, 0.5], [1.9, 1.1, 0.6], [40, 7, 0.082], { elan: 5, niveau: 'moyen', stand: { echelle: 0.62 } }),

  // Haut + ○ : l'aura le soulève de sa propre hauteur. Bas + ○ : il touche des deux côtés à la fois.
  doubleBiceps: coup('Front double biceps', 'doubleBiceps', [5, 10, 20], 9, [0.05, 2.1, 0.66], [88, 7, 0.062], {
    trajet: { debut: 5, duree: 10, vx: 0, vy: 10.8, vyFin: 2 }, ascendant: true, couleur: AURA, niveau: 'moyen', stand: { socle: true, echelle: 1 },
  }),
  grandEcart: coup('Grand écart', 'grandEcart', [3, 5, 22], 7, [0.78, 0.22, 0.46], [72, 5.4, 0.045], { miroir: true, rasant: true, stature: 1.1, couleur: AURA }),
  epaule: poing('Épaule d’acier', 'epaule', [7, 10, 22], 10, 0.6, [44, 6.5, 0.07], { zone: { x: 0.75, y: 1.15, rayon: 0.58 }, elan: 13, armure: [4, 14], niveau: 'moyen' }),

  // Smash : longs à préparer, dévastateurs.
  smashDirect: poing('Droite légendaire', 'smashDirect', [15, 5, 30], 20, 0.62, [37, 8.5, 0.122], { charge: true, elan: 7, armure: [9, 18], secousse: 0.45 }),
  smashUppercut: poing('Uppercut céleste', 'smashUppercut', [13, 6, 30], 18, 0.66, [88, 8.5, 0.116], { charge: true, armure: [8, 16], secousse: 0.4, ascendant: true }),
  smashDorsaux: coup('Dorsaux déployés', 'smashDorsaux', [12, 8, 28], 16, [0.75, 1.05, 0.72], [32, 7.5, 0.1], { charge: true, miroir: true, couleur: AURA, secousse: 0.35 }),

  // En l'air.
  lariat: coup('Moulinet', 'lariat', [6, 14, 14], 7, [0.6, 1.3, 0.5], [50, 5, 0.055], { miroir: true, etourdissement: 14 }),
  marteauDeux: poing('Marteau-pilon', 'marteauDeux', [12, 5, 20], 12, 0.6, [-48, 6, 0.065], { niveau: 'moyen', secousse: 0.25 }),
  retroBiceps: coup('Rear double biceps', 'retroBiceps', [9, 5, 18], 11, [-0.85, 1.25, 0.62], [140, 6.5, 0.088], { couleur: AURA, niveau: 'moyen' }),
  bicepsAir: coup('Double biceps aérien', 'bicepsAir', [7, 7, 18], 9, [0.05, 2.05, 0.66], [87, 6, 0.074], { couleur: AURA, ascendant: true, niveau: 'moyen' }),
  ecartPlonge: coup('Grand écart plongeant', 'ecartPlonge', [13, 8, 22], 12, [0.45, 0.1, 0.55], [-68, 6, 0.066], { miroir: true, couleur: AURA, niveau: 'moyen', stature: 1.1 }),

  // ✕ seul : parade. Touché, il répond par une vague d'aura qui balaie tout devant lui.
  arnold: coup('Arnold', 'arnold', [5, 26, 20], 0, [0, 0, 0.1], [0, 0, 0], { contre: { debut: 5, fin: 31, riposte: 'ondeAura', facteur: 1.1 }, sansZone: true, persiste: true }),
  ondeAura: coup('Vague d’aura', 'ondeAura', [4, 14, 20], 6, [0.8, 1.05, 0.85], [38, 12, 0.045], {
    zoneFin: { x: 2.5, y: 1.1, rayon: 1.3 }, onde: true, stand: { echelle: 0.9, echelleFin: 1.5 }, aura: true, bonusCharge: 0.8, intangible: [0, 14], persiste: true, couleur: AURA, niveau: 'fort', secousse: 0.3,
  }),
  // ✕ + côté : plus la charge est longue, plus l'aura est claire, forte, et va loin.
  poitrine: aura('Side chest', 'poitrine', [14, 18, 22], 9, [0.8, 1.05, 0.55], [2.7, 1.05, 0.6], [40, 6.5, 0.07], {
    charge: true, chargeTouche: 'speciale', bonusCharge: 1, zoneCharge: { x: 1.1, y: 0.05, rayon: 0.25 }, aura: true, persiste: true, niveau: 'fort', secousse: 0.25, stand: { echelle: 0.86 },
  }),
  // ✕ + haut : on garde ✕ pour orienter le bras, puis il s'envole dans cette direction.
  archer: coup('Archer', 'archer', [10, 16, 18], 9, [0, 0, 0.6], [0, 6.5, 0.066], {
    vise: { max: 50, angle: 68, portee: 0.72 }, trajet: { debut: 10, vitesse: 15.5, duree: 16 }, chargeTouche: 'speciale', bonusCharge: 0.5, aura: true,
    uneFois: true, chuteLibre: true, persiste: true, couleur: AURA, niveau: 'moyen',
  }),
  // ✕ + bas : les doigts sous le menton, il laisse monter son aura.
  menton: coup('Aura farming', 'menton', [12, 8, 12], 0, [0, 0, 0.1], [0, 0, 0], { recolte: 0.55, chargeTouche: 'speciale', sansZone: true, persiste: true }),

  // Smash Final : s'il touche, toutes les poses y passent, en géant.
  elanAura: coup('Aura absolue', 'epaule', [18, 16, 30], 5, [0.8, 1.15, 0.7], [50, 4, 0], {
    trajet: { debut: 18, duree: 16, vx: 15, vy: 0 }, armure: [0, 34], persiste: true, declenche: 'galerie', distanceUltime: 1.9, ultime: true, niveau: 'fort', concentration: true, avance: 0.36,
  }),
  galerie: coup('Aura absolue', 'galerie', [16, 84, 0], 1.5, [1.4, 1.2, 1.1], [80, 1, 0], {
    rehit: 6, fige: true, geant: true, intangible: [0, 100], persiste: true, enchaine: 'verdict', ultime: true, cinema: true, secousse: 0.09, couleur: AURA,
  }),
  verdict: coup('Aura absolue', 'verdict', [14, 6, 34], 22, [1.3, 1.2, 1.3], [44, 12, 0.13], {
    geant: true, intangible: [0, 20], persiste: true, ultime: true, cinema: true, secousse: 0.9, ralenti: 45, niveau: 'ko', couleur: AURA,
  }),
};

const projection = (nom, animation, degats, ejection) => coup(nom, animation, [0, 2, 22], degats, [0, 0, 0], ejection, { sansZone: true });
const aerien = { neutre: 'lariat', avant: 'marteauDeux', arriere: 'retroBiceps', haut: 'bicepsAir', bas: 'ecartPlonge' };

export const MOVESET_GIGACHAD = {
  animations: ANIMATIONS_GIGACHAD,
  effets: true, // impacts et élans détaillés
  physique: {
    vitesseCourse: 7.2, vitesseSprint: 11.2, accelerationSol: 92, frictionSol: 80,
    vitesseSaut: 11.9, vitesseDoubleSaut: 10.8, accelerationAir: 90, frictionAir: 38, accelerationProjete: 32, frictionProjete: 9, poids: 1.22,
  },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  // Ne monte qu'en gardant ✕ + bas. Pleine, elle se dépense en trois spéciales à pleine puissance, sans charge.
  jauge: { genre: 'aura', nom: 'Jauge d’aura', parts: 3 },
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'jab1', avant: 'crabe', haut: 'doubleBiceps', bas: 'grandEcart' },
      // R1 : les mêmes poses sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'crabe', haut: 'doubleBiceps', bas: 'grandEcart' },
    },
    course: 'epaule',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'smashDirect', haut: 'smashUppercut', bas: 'smashDorsaux' },
    speciale: { neutre: 'arnold', cote: 'poitrine', haut: 'archer', bas: 'menton', final: 'elanAura' },
    releve: 'grandEcart', // en se relevant ou en quittant le rebord
  },
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 8, active: 4, recuperation: 26 }, zone: { x: 0.85, y: 1.2, rayon: 0.42 } },
  coupSaisie: { nom: 'Coup en saisie', degats: 2, delai: 15 },
  projections: {
    avant: projection('Coup de pectoraux', 'bombement', 10, [40, 7.5, 0.068]),
    arriere: projection('Par-dessus l’épaule', 'parDessus', 11, [42, 7.5, 0.07]),
    haut: projection('Développé militaire', 'developpe', 9, [88, 8, 0.064]),
    bas: projection('Plaquage', 'plaquage', 8, [70, 6, 0.045]),
  },
};
