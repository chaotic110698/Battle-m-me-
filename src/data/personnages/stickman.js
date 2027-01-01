// Stick Man : un dessin échappé de son cahier. Ses coups de poing et de pied restent ceux du moveset de base ;
// ses spéciales (✕) tracent, effacent et raturent. Champs des coups : voir src/data/movesets/base.js.
// `dessin` : ce que ses gants tracent pendant le coup (src/render/crayon.js). C'est purement visuel :
// seules comptent la zone, le trajet et les images du coup.
import { MOVESET_BASE, coup } from '../movesets/base.js';
import { ANIMATIONS } from '../animations.js';
import { ancrer } from '../squelette.js';

// ---------- animations ----------
const jambes = { hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 };
const garde = { buste: 10, epauleG: 40, coudeG: 95, epauleD: 14, coudeD: 105, ...jambes };
const fente = { hancheG: 52, genouG: 50, hancheD: -40, genouD: 10 };
const accroupi = { hancheG: 80, genouG: 118, hancheD: 2, genouD: 108, descente: 0 };
const pose = (p = {}) => ('bassin' in p ? { ...garde, ...p } : ancrer({ ...garde, ...p }));
const attaque = (membre, preparation, active, recuperation = {}, options = {}) => ({
  type: 'attaque', membre, preparation: pose(preparation), active: pose(active), recuperation: pose(recuperation), ...options,
});

// Folioscope : quatre images arrêtées, sans rien entre elles.
const PAGES = [
  pose({ torsion: 34, buste: 24, avance: 0.3, epauleD: 96, coudeD: 0, epauleG: -20, coudeG: 100, ...fente }),
  pose({ torsion: -36, buste: 26, avance: 0.26, epauleG: 100, coudeG: 34, epauleD: -40, coudeD: 90, hancheG: -30, genouG: 12, hancheD: 46, genouD: 52 }),
  pose({ torsion: 14, buste: -14, avance: 0.2, epauleG: 70, coudeG: 90, epauleD: -50, coudeD: 60, hancheD: 104, genouD: 128, hancheG: -14, genouG: 12, bassin: 0.04 }),
  pose({ torsion: 28, buste: -40, avance: 0.24, epauleG: 50, coudeG: 40, epauleD: -95, coudeD: 15, hancheD: 100, genouD: 0, hancheG: -16, genouG: 10, bassin: 0.02 }),
];

// Ratures : il barre l'adversaire à grands traits croisés.
const TRAITS = [
  pose({ torsion: 38, buste: 26, avance: 0.24, epauleD: 34, coudeD: 6, epauleG: -40, coudeG: 60, ...fente }),
  pose({ torsion: -34, buste: 8, avance: 0.16, epauleD: 40, coudeD: 100, epauleG: 150, coudeG: 10, ...fente }),
  pose({ torsion: -36, buste: 28, avance: 0.24, epauleG: 36, coudeG: 6, epauleD: -30, coudeD: 80, ...fente }),
  pose({ torsion: 34, buste: 6, avance: 0.16, epauleG: 40, coudeG: 100, epauleD: 156, coudeD: 8, ...fente }),
];

export const ANIMATIONS_STICKMAN = {
  ...ANIMATIONS,
  // Souple comme du papier : il s'arque en arrière pour laisser passer un coup, et en l'air se plie en deux.
  esquive: { type: 'pose', pose: pose({ buste: -56, tete: 44, torsion: -10, avance: 0.06, epauleG: 34, coudeG: 16, epauleD: -112, coudeD: 14, hancheG: 58, genouG: 92, hancheD: 6, genouD: 88 }) },
  esquiveAir: { type: 'pose', pose: pose({ buste: 34, tete: 26, epauleG: 104, coudeG: 14, epauleD: 96, coudeD: 18, hancheG: 122, genouG: 4, hancheD: 112, genouD: 8, bassin: 0 }) },
  // Il pend d'une seule main, et ses jambes se balancent.
  rebord: {
    type: 'cycle', periode: 104, poses: [
      pose({ avance: 0.1, buste: -4, tete: -16, torsion: 14, epauleD: 153, coudeD: 4, epauleG: 22, coudeG: 30, hancheG: 12, genouG: 34, hancheD: -10, genouD: 18, bassin: 0 }),
      pose({ avance: 0.11, buste: 1, tete: -21, torsion: 14, epauleD: 159, coudeD: 4, epauleG: -20, coudeG: 24, hancheG: -16, genouG: 20, hancheD: 8, genouD: 36, bassin: 0 }),
    ],
  },
  // Remonté sur la ligne, il la suit du pied d'un bout à l'autre.
  retourLigne: attaque('botteD',
    { ...accroupi, torsion: -30, buste: 40, tete: -20, epauleG: 70, coudeG: 30, epauleD: -30, coudeD: 60 },
    { ...accroupi, torsion: 26, buste: -14, tete: 14, avance: -0.12, epauleG: -64, coudeG: 14, epauleD: -40, coudeD: 40, hancheG: 66, genouG: 124, hancheD: 84, genouD: 0 },
    { ...accroupi, buste: 26, epauleG: 40, coudeG: 80 }),

  // Le bras part de loin derrière, comme pour un grand coup de pinceau.
  traitDeGenie: attaque('gantD',
    { torsion: -42, buste: 6, avance: -0.08, epauleD: -72, coudeD: 34, epauleG: 78, coudeG: 48, hancheG: 34, genouG: 48, hancheD: -20, genouD: 40 },
    { torsion: 36, buste: 20, avance: 0.28, epauleD: 104, coudeD: 0, epauleG: -52, coudeG: 34, ...fente },
    { torsion: 16, buste: 12, avance: 0.12, epauleD: 92, coudeD: 24, epauleG: -10, coudeG: 70 }),
  flipbook: attaque('botteD',
    { torsion: -26, buste: 34, avance: 0.1, epauleD: -50, coudeD: 80, epauleG: 60, coudeG: 80, hancheG: 60, genouG: 70, hancheD: -34, genouD: 60 },
    PAGES[3], { buste: 6, epauleG: 50, coudeG: 60, epauleD: -30, coudeD: 60, hancheD: 40, genouD: 50 }, { actives: PAGES, alterne: 6 }),
  // Une main vers le ciel, le corps en toupie.
  gribouillis: attaque('gantD',
    { ...accroupi, torsion: -34, buste: 28, tete: -14, epauleD: -24, coudeD: 60, epauleG: 40, coudeG: 110 },
    { torsion: 10, buste: -4, tete: -22, epauleD: 176, coudeD: 4, epauleG: 34, coudeG: 128, hancheG: 34, genouG: 74, hancheD: -4, genouD: 12, bassin: 0.1 },
    { buste: 4, epauleD: 120, coudeD: 40, epauleG: 60, coudeG: 60, hancheG: 30, genouG: 50, hancheD: 0, genouD: 40, bassin: 0 }, { tour: 1440 }),
  // Il se recroqueville en s'effaçant, puis réapparaît bras tendu.
  gomme: attaque('gantD',
    { ...accroupi, buste: 30, tete: 14, epauleG: 60, coudeG: 124, epauleD: 50, coudeD: 128 },
    { torsion: 44, buste: 18, avance: 0.32, epauleD: 98, coudeD: 14, epauleG: -34, coudeG: 90, ...fente },
    { torsion: 18, buste: 10, epauleD: 70, coudeD: 60 }),

  ruee: attaque('gantD',
    { torsion: -44, buste: 24, avance: -0.08, epauleD: -86, coudeD: 24, epauleG: 70, coudeG: 60, hancheG: 50, genouG: 72, hancheD: -24, genouD: 56 },
    { torsion: 34, buste: 34, avance: 0.4, epauleD: 108, coudeD: 0, epauleG: -60, coudeG: 30, hancheG: 62, genouG: 56, hancheD: -46, genouD: 10 },
    { torsion: 14, buste: 20, epauleD: 70, coudeD: 60 }),
  ratures: attaque('gantD', { torsion: -30, buste: 0, epauleD: 150, coudeD: 40 }, TRAITS[0], {}, { actives: TRAITS, alterne: 6 }),
  // Le point grossit au bout de son doigt levé ; il l'abat.
  point: attaque('gantD',
    { torsion: -16, buste: -12, tete: -24, epauleD: 176, coudeD: 2, epauleG: -30, coudeG: 70, hancheG: 16, genouG: 8, hancheD: -16, genouD: 8 },
    { ...fente, torsion: 40, buste: 40, avance: 0.34, descente: 0.12, epauleD: 78, coudeD: 0, epauleG: -60, coudeG: 30 },
    { torsion: 10, buste: 4, epauleD: 30, coudeD: 60 }),
};

// ---------- coups ----------
const effets = true; // impacts et élans détaillés, pour ces coups seulement
const page = (debut, degats, fin = debut + 4) => ({ images: [debut, fin], degats, ejection: { angle: 60, base: 2, croissance: 0 }, aspire: { x: 0.95, y: 0 }, etourdissement: 16, niveau: 'faible', arretImpact: 3, secousse: 0.04 });

const SPECIALES = {
  // ✕ seul : il trace une flèche, et elle part. ✕ maintenu : le trait est plus épais, plus fort et plus long.
  traitDeGenie: coup('Trait de génie', 'traitDeGenie', [13, 15, 18], 8, [0.85, 1.25, 0.34], [38, 6, 0.072], {
    effets, charge: true, chargeTouche: 'speciale', bonusCharge: 1, zoneFin: { x: 4.9, y: 1.25, rayon: 0.32 }, zoneCharge: { x: 1.3, y: 0, rayon: 0.12 },
    suspend: 2.5, persiste: true, niveau: 'moyen', dessin: 'fleche', sons: [[13, 'crayon']],
  }),
  // ✕ + côté : une page par coup.
  flipbook: coup('Flip-book', 'flipbook', [8, 24, 16], 7, [1.05, 1.1, 0.62], [42, 7.2, 0.085], {
    effets, frappes: [page(0, 2), page(6, 2), page(12, 2.5), { images: [18, 23], degats: 7, niveau: 'moyen' }],
    trajet: { debut: 8, duree: 20, vx: 9.4, vy: 0 }, uneFois: true, persiste: true, dessin: 'pages', sons: [8, 14, 20, 26].map((image) => [image, 'page']),
  }),
  // ✕ + haut : le gribouillis l'emporte et prend au passage ce qu'il touche.
  gribouillis: coup('Gribouillis', 'gribouillis', [6, 24, 16], 1.4, [0, 1.05, 0.95], [80, 3, 0], {
    effets, rehit: 4, aspire: { x: 0, y: 0.7 }, etourdissement: 14, arretImpact: 2, secousse: 0.03, niveau: 'faible',
    dernier: { degats: 5, ejection: { angle: 80, base: 7, croissance: 0.075 }, niveau: 'moyen', arretImpact: 5, secousse: 0.12 },
    trajet: { debut: 6, duree: 22, vx: 2.4, vy: 12, vyFin: 4.5 }, uneFois: true, chuteLibre: true, persiste: true, dessin: 'tornade', sons: [[6, 'gribouille']],
  }),
  // ✕ + bas : il se gomme, passe à travers l'adversaire et se redessine derrière lui.
  gomme: coup('Coup de gomme', 'gomme', [20, 4, 19], 12, [0.72, 1.2, 0.74], [44, 7.4, 0.1], {
    effets, dos: true, retournement: true, efface: [7, 16], intangible: [5, 19], trajet: { debut: 7, duree: 10, vx: 14, vy: 0, vxFin: 0 },
    uneFois: true, persiste: true, niveau: 'moyen', dessin: 'pointilles', sons: [[4, 'gomme'], [17, 'crayon']],
  }),

  // ○ au rebord : il remonte en balayant devant lui.
  retourLigne: coup('Retour à la ligne', 'retourLigne', [6, 6, 20], 7, [1.0, 0.32, 0.55], [46, 5.4, 0.045], { effets, niveau: 'moyen', rasant: true, sons: [[5, 'crayon']] }),

  // Smash Final : s'il touche, il rature l'adversaire, puis met un point à la fin de la phrase.
  finalRuee: coup('Point final', 'ruee', [18, 16, 30], 5, [0.95, 1.15, 0.72], [50, 4, 0], {
    effets, trajet: { debut: 18, duree: 16, vx: 16, vy: 0 }, armure: [0, 34], persiste: true, declenche: 'finalRatures', distanceUltime: 1.6,
    ultime: true, niveau: 'fort', concentration: true, sons: [[18, 'crayon']],
  }),
  finalRatures: coup('Point final', 'ratures', [12, 78, 0], 1.3, [1.5, 1.2, 1.1], [80, 1, 0], {
    effets, rehit: 6, fige: true, intangible: [0, 90], persiste: true, enchaine: 'finalPoint', ultime: true, cinema: true, secousse: 0.08,
    dessin: 'ratures', sons: [12, 30, 48, 66].map((image) => [image, 'gribouille']),
  }),
  finalPoint: coup('Point final', 'point', [14, 6, 36], 22, [1.6, 1.2, 1.3], [45, 12, 0.13], {
    effets, intangible: [0, 20], persiste: true, ultime: true, cinema: true, secousse: 0.9, ralenti: 45, niveau: 'ko', dessin: 'point', sons: [[14, 'encre']],
  }),
};

export const MOVESET_STICKMAN = {
  ...MOVESET_BASE,
  animations: ANIMATIONS_STICKMAN,
  coups: { ...MOVESET_BASE.coups, ...SPECIALES },
  mecaniques: { esquives: true, rebord: true, petitSaut: true },
  commandes: {
    ...MOVESET_BASE.commandes,
    speciale: { neutre: 'traitDeGenie', cote: 'flipbook', haut: 'gribouillis', bas: 'gomme', final: 'finalRuee' },
    releve: 'retourLigne', // en quittant le rebord
  },
};
