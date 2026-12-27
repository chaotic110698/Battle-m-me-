// L'Épéiste : longue portée, élégant et précis. Ses coups sont bien plus forts avec la pointe.
// Les valeurs sont propres à ce jeu : ce ne sont pas les statistiques d'un autre jeu.
// Champs des coups : voir src/data/movesets/base.js. La lame : voir src/sim/lame.js.
import { coup } from '../movesets/base.js';
import { ANIMATIONS, GROUPE } from '../animations.js';
import { ancrer, epauleEpee, statureDe } from '../squelette.js';

const ROUGE = 0xff5d5d;
const BLEU = 0x5ab8ff;
const VERT = 0x55f09a;

// ---------- postures ----------
// Bras droit : l'épée. Pendant une attaque, il suit la lame (voir src/render/mouvement.js) ;
// les poses ne décrivent alors que les jambes, le buste et le bras libre.
const jambes = { hancheD: 28, genouD: 32, hancheG: -14, genouG: 14, descente: 0.03 };
const garde = { buste: 4, torsion: 14, tete: 2, epauleD: 34, coudeD: 52, poignet: 24, epauleG: -46, coudeG: 64, ...jambes };
const fente = { buste: 16, torsion: 24, avance: 0.28, hancheD: 56, genouD: 56, hancheG: -38, genouG: 4, epauleG: -84, coudeG: 24 };
const appui = { buste: -4, torsion: -16, avance: -0.08, hancheD: 24, genouD: 42, hancheG: -14, genouG: 28, epauleG: 44, coudeG: 54 };
const basse = { descente: 0, buste: 24, torsion: 18, hancheD: 84, genouD: 122, hancheG: 2, genouG: 116, epauleG: -36, coudeG: 44 };
const droit = { descente: 0, buste: -4, torsion: 16, tete: -14, hancheD: 14, genouD: 10, hancheG: -14, genouG: 6, epauleG: -40, coudeG: 40 };
const enLAir = { buste: 6, torsion: 18, hancheD: 48, genouD: 78, hancheG: -8, genouG: 56, bassin: 0, epauleG: -60, coudeG: 40 };
// Les pieds sont posés au sol, sauf pour une pose aérienne (`...enLAir`, qui fixe `bassin`).
const pose = (...morceaux) => {
  const p = Object.assign({}, garde, ...morceaux);
  return 'bassin' in p ? p : ancrer(p);
};
const marche = (p) => ancrer({ ...garde, ...p }, { lever: true });

// Une foulée en huit temps : [hanche, genou] de la jambe droite, du contact au retour ; la gauche suit d'une demi-foulée.
// Le pied touche devant, pousse loin derrière, puis le talon remonte sous la cuisse et le genou part haut.
const PAS_DE_COURSE = [[27, 16], [6, 30], [-16, 18], [-27, 26], [-16, 78], [20, 108], [56, 84], [50, 36]];
const PAS_DE_SPRINT = [[31, 18], [5, 33], [-21, 18], [-35, 24], [-22, 90], [25, 128], [73, 98], [67, 42]];
function foulee(jambe, corps, { balance, coude, torsion, envol }) {
  return jambe.map(([hancheD, genouD], i) => {
    const [hancheG, genouG] = jambe[(i + 4) % 8];
    // 1 quand la jambe droite finit de pousser : le bras droit et l'épaule sont alors en avant.
    const bras = Math.cos((i / 8 - 0.3) * Math.PI * 2);
    const p = ancrer({ ...corps, torsion: torsion * bras, epauleG: -14 - 5 * bras, coudeG: 62, epauleD: 9 + balance * bras, coudeD: coude + 13 * bras, poignet: 0, hancheD, genouD, hancheG, genouG }, { lever: true });
    return { ...p, bassin: p.bassin + envol * [0, 0, 0.35, 1][i % 4] }; // entre deux appuis, il ne touche plus terre
  });
}

export const ANIMATIONS_EPEISTE = {
  ...ANIMATIONS,
  repos: {
    type: 'cycle', periode: 96,
    poses: [
      pose(),
      pose({ buste: 6, descente: 0.07, epauleD: 37, coudeD: 55, poignet: 20, epauleG: -42 }),
      pose({ buste: 3, epauleD: 35, coudeD: 50, poignet: 30, epauleG: -48 }),
      pose({ buste: 5, descente: 0.06, epauleD: 32, coudeD: 54, poignet: 26, epauleG: -44 }),
    ],
  },
  marche: {
    type: 'cycle', periode: 36,
    poses: [
      marche({ hancheD: 34, genouD: 24, hancheG: -28, genouG: 16 }),
      marche({ hancheD: 14, genouD: 18, hancheG: -4, genouG: 46 }),
      marche({ hancheD: -2, genouD: 14, hancheG: 24, genouG: 28 }),
      marche({ hancheD: 26, genouD: 52, hancheG: -14, genouG: 10 }),
    ],
  },
  // Il court l'épée au fourreau (src/render/fourreau.js) : la main gauche la tient à la hanche, le bras droit rythme la foulée.
  // `tenue` : bras droit tant que la lame n'est pas rangée, pointée vers l'adversaire.
  course: { type: 'cycle', periode: 26, poses: foulee(PAS_DE_COURSE, { buste: 15, tete: -8 }, { balance: 42, coude: 86, torsion: 11, envol: 0.03 }), tenue: { epauleD: 28, coudeD: 60, poignet: 34 } },
  sprint: { type: 'cycle', periode: 21, poses: foulee(PAS_DE_SPRINT, { buste: 27, tete: -16 }, { balance: 58, coude: 94, torsion: 16, envol: 0.05 }), tenue: { epauleD: 34, coudeD: 60, poignet: 40 } },
  saut: { type: 'pose', pose: pose({ buste: 6, tete: -10, epauleD: 26, coudeD: 84, poignet: 30, epauleG: -70, coudeG: 30, hancheD: 58, genouD: 92, hancheG: -14, genouG: 40, bassin: 0 }) },
  chute: { type: 'pose', pose: pose({ buste: 8, tete: 10, epauleD: 48, coudeD: 40, poignet: 20, epauleG: -96, coudeG: 20, hancheD: 30, genouD: 44, hancheG: -16, genouG: 30, bassin: 0 }) },
  chuteRapide: { type: 'pose', pose: pose({ buste: 30, tete: 16, epauleD: 24, coudeD: 24, poignet: -6, epauleG: -124, coudeG: 14, hancheD: 22, genouD: 50, hancheG: -20, genouG: 64, bassin: 0 }) },
  chuteLibre: { type: 'pose', pose: pose({ buste: -6, tete: 14, epauleD: 120, coudeD: 20, poignet: 10, epauleG: -110, coudeG: 16, hancheD: 20, genouD: 40, hancheG: 4, genouG: 52, bassin: 0 }) },
  // Il se reçoit sur la main libre, la lame déjà pointée vers l'adversaire ; il la garde haute en se relevant.
  reception: { type: 'pose', pose: { ...ANIMATIONS.reception.pose, epauleG: 72, coudeG: 5, epauleD: 126, coudeD: 18, poignet: 8, hancheG: -40, genouG: 40, hancheD: 101, genouD: 121 } },
  groupe: { type: 'pose', pose: { ...GROUPE, epauleD: 112, coudeD: 34, poignet: 10 } },
  groupeVentre: { type: 'pose', pose: { ...GROUPE, epauleD: -34, coudeD: 14, poignet: -6 } },
  garde: { type: 'pose', pose: pose({ descente: 0.1, buste: 10, tete: 10, epauleD: 52, coudeD: 74, poignet: 52, epauleG: 58, coudeG: 104, genouD: 48, genouG: 34 }) },
  // Un moulinet, une taille dans le vide, puis le salut : la lame droite devant le visage.
  victoire: {
    type: 'suite',
    poses: [
      [0, pose({ epauleD: 52, coudeD: 40, poignet: 24 })],
      [30, pose({ epauleD: 74, coudeD: 34, poignet: 384, torsion: 4, epauleG: -60 })],
      [36, pose({ epauleD: 74, coudeD: 34, poignet: 384, torsion: 4, epauleG: -60 })],
      [46, pose({ buste: 12, torsion: 26, avance: 0.1, epauleD: 38, coudeD: 6, poignet: 350, epauleG: -84, coudeG: 24 })],
      [76, pose({ buste: -4, torsion: 14, tete: -4, descente: 0, epauleD: 26, coudeD: 128, poignet: 386, epauleG: -26, coudeG: 24, hancheD: 11, genouD: 5, hancheG: -11, genouG: 5 })],
    ],
  },
  accroupi: { type: 'pose', pose: pose(basse, { buste: 20, tete: -8, epauleD: 48, coudeD: 60, poignet: 10 }) },
  esquive: { type: 'pose', pose: pose({ buste: -26, tete: 16, torsion: -44, avance: -0.2, genouD: 50, genouG: 44, epauleD: -10, coudeD: 70, poignet: 40 }) },
  esquiveAir: { type: 'pose', pose: pose(enLAir, { buste: 26, tete: 20, epauleD: 40, coudeD: 110, poignet: 60, epauleG: 70, coudeG: 110, hancheD: 78, genouD: 118, hancheG: 50, genouG: 110 }) },
  rebord: { type: 'pose', pose: { ...ANIMATIONS.rebord.pose, epauleD: -14, coudeD: 14, poignet: 0 } },
  etourdi: { type: 'cycle', periode: 50, poses: ANIMATIONS.etourdi.poses.map((p) => ({ ...p, poignet: 20 })) },
  // La main libre saisit, l'épée reste en retrait.
  porte: { type: 'pose', pose: pose({ buste: 8, torsion: -20, epauleG: 92, coudeG: 14, epauleD: -30, coudeD: 60, poignet: 40 }) },
  coupEnSaisie: { type: 'pose', pose: pose({ buste: 14, torsion: 10, epauleG: 92, coudeG: 14, epauleD: 70, coudeD: 60, poignet: -90, hancheD: 50, genouD: 80 }) },
  tenu: { type: 'pose', pose: { ...ANIMATIONS.tenu.pose, poignet: 10 } },
  rouladeElan: { type: 'pose', pose: { ...ANIMATIONS.rouladeElan.pose, poignet: 60 } },
  rouladeBoule: { type: 'pose', pose: { ...ANIMATIONS.rouladeBoule.pose, epauleD: 95, coudeD: 70, poignet: 70 } },
};

// ---------- coups ----------
const ejection = ([angle, base, croissance]) => ({ angle, base, croissance });
const avecPivot = (lame, posture) => {
  const { x, y } = epauleEpee(posture);
  return { ...lame, pivot: { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 } };
};
// degats et projections : [lame, pointe]. Sans pointe, toute la lame vaut pareil.
function tranchant(lame, [degatsLame, degatsPointe], [projLame, projPointe], posture) {
  const pointe = degatsPointe && {
    degats: degatsPointe,
    ejection: ejection(projPointe),
    arretImpact: Math.round(5 + degatsPointe * 0.6),
    secousse: Math.round(degatsPointe * 3) / 100,
    niveau: 'pointe',
  };
  return { lame: avecPivot(lame, posture), degats: degatsLame, ejection: ejection(projLame), avance: posture.avance, stature: statureDe(posture), ...(pointe && { pointe }) };
}

const COUPS = {};
// Un coup d'épée : ses données de combat, et son animation du même nom.
function epee(id, nom, duree, lame, degats, projections, [preparation, active, recuperation = {}], options = {}) {
  const posture = pose(active);
  const animation = { type: 'attaque', membre: null, preparation: pose(preparation), active: posture, recuperation: pose(recuperation) };
  if (options.frappes) animation.actives = options.frappes.map((f) => pose(f.posture ?? active));
  ANIMATIONS_EPEISTE[id] = animation;
  COUPS[id] = {
    ...coup(nom, id, duree, degats[0], [0, 0, 0], projections[0]),
    ...tranchant(lame, degats, projections, posture),
    ...options,
    ...(options.frappes && { frappes: options.frappes.map(({ images, lame: l, degats: d, projections: p, posture: q, ...reste }) => ({ images, ...tranchant(l, d, p, pose(q ?? active)), ...reste })) }),
  };
}

// Attaques normales.
epee('taille1', 'Taille montante', [4, 4, 14], { de: -38, a: 58 }, [3, 4.5], [[72, 2, 0.004], [66, 3, 0.01]],
  [{ ...appui, avance: 0 }, { buste: 10, torsion: 22, avance: 0.14, hancheD: 38, genouD: 40, hancheG: -30, genouG: 10 }],
  { suite: 'taille2', elan: 3, etourdissement: 15 });
epee('taille2', 'Taille descendante', [4, 4, 18], { de: 78, a: -36 }, [3.5, 6], [[50, 5, 0.045], [46, 6, 0.065]],
  [{ buste: -2, torsion: -6 }, { ...fente, avance: 0.2, hancheD: 46, genouD: 46, hancheG: -34 }], { elan: 4 });

epee('coteTilt', 'Grande taille', [7, 4, 20], { de: 98, a: -34 }, [8, 12], [[40, 5.5, 0.07], [38, 7, 0.095]], [appui, fente], { elan: 5 });
epee('hautTilt', 'Taille haute', [5, 7, 18], { de: 12, a: 190 }, [5.5, 8.5], [[88, 6, 0.05], [88, 6.5, 0.07]],
  [{ buste: 12, hancheD: 40, genouD: 62, genouG: 44 }, droit], { ascendant: true });
epee('basTilt', 'Estoc bas', [5, 3, 13], { estoc: -10 }, [7, 9], [[64, 4.5, 0.03], [54, 5, 0.045]],
  [{ ...basse, avance: -0.06 }, { ...basse, avance: 0.18, buste: 30 }, basse], { etourdissement: 14, rasant: true });
epee('courseTaille', 'Taille lancée', [8, 5, 24], { de: 112, a: -28 }, [8, 11], [[58, 6, 0.06], [62, 7, 0.07]],
  [{ ...appui, buste: 18 }, { ...fente, buste: 26, avance: 0.34 }], { elan: 12 });

// Smash.
epee('smashCote', 'Smash foudroyant', [11, 4, 32], { de: 148, a: -31 }, [13, 19], [[38, 7, 0.09], [36, 8.5, 0.13]],
  [{ ...appui, buste: -14, avance: -0.14, epauleG: 62 }, { ...fente, buste: 28, avance: 0.36, hancheD: 66, genouD: 72, hancheG: -44 }, { ...fente, hancheD: 60, genouD: 68 }],
  { charge: true, elan: 5, secousse: 0.3 });
epee('smashHaut', 'Smash au zénith', [11, 6, 30], { estoc: 90 }, [12, 17], [[89, 7.5, 0.095], [89, 8.5, 0.12]],
  [{ ...basse, buste: 6, hancheD: 60, genouD: 92, hancheG: -6, genouG: 78 }, droit, { bassin: -0.1 }],
  { charge: true, secousse: 0.28, ascendant: true, corps: [{ x: 0.5, y: 0.7, rayon: 0.42 }, { x: -0.5, y: 0.7, rayon: 0.42 }] });
epee('smashBas', 'Smash croisé', [7, 14, 26], { de: 24, a: -24 }, [9, 12.5], [[30, 6.5, 0.08], [30, 7.5, 0.1]], [{ ...basse, torsion: -14 }, basse, basse], {
  charge: true, secousse: 0.25, rasant: true, frappes: [
    { images: [0, 4], lame: { de: 24, a: -24 }, degats: [9, 12.5], projections: [[30, 6.5, 0.08], [30, 7.5, 0.1]], posture: basse },
    { images: [9, 14], dos: true, lame: { de: 28, a: -24 }, degats: [11, 15.5], projections: [[30, 7, 0.085], [30, 8, 0.11]], posture: basse },
  ],
});

// En l'air.
epee('airNeutre', 'Double taille aérienne', [5, 13, 14], { de: 62, a: -44 }, [3, 4], [[70, 2.5, 0.004], [70, 3, 0.004]], [enLAir, enLAir, enLAir], {
  frappes: [
    { images: [0, 4], lame: { de: 62, a: -44 }, degats: [3, 4], projections: [[75, 2.5, 0.004], [75, 3, 0.004]], etourdissement: 15 },
    { images: [8, 13], lame: { de: -48, a: 74 }, degats: [6, 8.5], projections: [[48, 5, 0.06], [44, 6, 0.08]] },
  ],
});
epee('airAvant', 'Taille aérienne', [6, 4, 18], { de: 118, a: -58 }, [8, 12], [[46, 5.5, 0.065], [42, 6.5, 0.09]],
  [{ ...enLAir, buste: -10, torsion: -10 }, { ...enLAir, buste: 20, hancheD: 60, genouD: 90 }, enLAir]);
epee('airArriere', 'Volte aérienne', [7, 5, 18], { de: -62, a: 88 }, [9, 13], [[44, 5.5, 0.075], [40, 6.8, 0.1]],
  [{ ...enLAir, torsion: -20, buste: 16 }, { ...enLAir, buste: 2 }, enLAir], { dos: true, retournement: true });
epee('airHaut', 'Croissant de lune', [5, 5, 18], { de: 4, a: 172 }, [8, 12], [[84, 5.5, 0.065], [88, 6.2, 0.09]],
  [{ ...enLAir, buste: 14 }, { ...enLAir, buste: -12, tete: -20 }, enLAir], { ascendant: true });
epee('airBas', 'Faux plongeante', [7, 5, 28], { de: 8, a: -172 }, [10, 13], [[55, 5.5, 0.07], [60, 6, 0.08]],
  [{ ...enLAir, buste: 10 }, { ...enLAir, buste: 22, tete: 20, hancheD: 88, genouD: 130, hancheG: 40, genouG: 120 }, enLAir]);
// Pointe juste sous les pieds : la cible est rabattue vers le bas.
COUPS.airBas.pointe.meteore = { entre: [-125, -55], ejection: ejection([-86, 6.5, 0.085]) };

// Spéciales.
epee('perce', 'Perce-bouclier', [16, 4, 30], { estoc: 0 }, [9, 12], [[40, 6, 0.07], [38, 7, 0.09]],
  [{ ...appui, torsion: -30, avance: -0.16, hancheD: 40, genouD: 62, genouG: 44, epauleG: 78, coudeG: 14 }, { ...fente, avance: 0.42, torsion: 34 }],
  { charge: true, chargeTouche: 'speciale', bonusCharge: 1.2, degatsBouclier: 2, chargeBouclier: 1, trajet: { debut: 16, duree: 6, vx: 11 }, persiste: true, niveau: 'fort', secousse: 0.2 });

// Danse des lames : quatre pas, chacun orientable (stick haut ou bas en appuyant sur △).
const pas = (couleur, suivants) => ({ bouton: 'speciale', suite: suivants, elan: 4, etourdissement: 20, suspend: 1.5, persiste: true, couleur, ascendant: couleur === BLEU, rasant: couleur === VERT });
const danse = (id, nom, duree, lame, degats, projections, postures, { couleur, bouton, ...options }) => (
  epee(id, nom, duree, { ...lame, couleur }, degats, projections, postures, options)
);
const leger = [[72, 2, 0.003], [68, 2.6, 0.006]];
danse('danse1', 'Danse des lames', [5, 4, 20], { de: 84, a: -34 }, [3, 4], leger, [{ ...appui, avance: 0 }, { ...fente, avance: 0.18, hancheD: 44, genouD: 44, hancheG: -32 }],
  pas(ROUGE, { neutre: 'danse2', haut: 'danse2h', bas: 'danse2' }));
danse('danse2', 'Danse · retour', [4, 4, 20], { de: -36, a: 64 }, [3, 4], leger, [{ buste: 8 }, { buste: 6, torsion: 26, avance: 0.16, hancheD: 40, genouD: 42, hancheG: -30, genouG: 8 }],
  pas(ROUGE, { neutre: 'danse3', haut: 'danse3h', bas: 'danse3b' }));
danse('danse2h', 'Danse · envol', [4, 4, 20], { de: -40, a: 112 }, [3.2, 4.5], leger, [{ buste: 12, genouD: 56, genouG: 40 }, { ...droit, avance: 0.1 }],
  pas(BLEU, { neutre: 'danse3', haut: 'danse3h', bas: 'danse3b' }));
danse('danse3', 'Danse · revers', [4, 4, 21], { de: 104, a: -24 }, [3.5, 5], leger, [{ ...appui, avance: 0 }, { ...fente, avance: 0.22 }],
  pas(ROUGE, { neutre: 'danse4', haut: 'danse4h', bas: 'danse4b' }));
danse('danse3h', 'Danse · aile haute', [4, 5, 21], { de: -44, a: 132 }, [4, 5], leger, [{ buste: 14, genouD: 60, genouG: 44 }, { ...droit, avance: 0.12 }],
  pas(BLEU, { neutre: 'danse4', haut: 'danse4h', bas: 'danse4b' }));
danse('danse3b', 'Danse · faux basse', [4, 4, 21], { de: 38, a: -24 }, [4, 5], leger, [basse, { ...basse, avance: 0.16 }, basse],
  pas(VERT, { neutre: 'danse4', haut: 'danse4h', bas: 'danse4b' }));
danse('danse4', 'Danse · final', [7, 4, 28], { de: 142, a: -33 }, [6.5, 9], [[38, 7, 0.08], [36, 8, 0.105]], [{ ...appui, buste: -10 }, { ...fente, buste: 24, avance: 0.32 }],
  { ...pas(ROUGE), etourdissement: 0, niveau: 'moyen' });
danse('danse4h', 'Danse · final ascendant', [7, 5, 28], { de: -42, a: 138 }, [7, 9], [[87, 7.5, 0.075], [88, 8.4, 0.095]], [{ ...basse, hancheD: 60, genouD: 88, genouG: 74 }, { ...droit, avance: 0.14 }],
  { ...pas(BLEU), etourdissement: 0, niveau: 'moyen' });
const petitEstoc = (debut, angle) => ({
  images: [debut, debut + 2], lame: { estoc: angle, couleur: VERT }, degats: [1.4, 1.8], projections: [[80, 1, 0], [80, 1, 0]], posture: { ...basse, avance: 0.18 }, aspire: { x: 1.5, y: 0.05 }, etourdissement: 14,
});
danse('danse4b', 'Danse · final en estocs', [6, 22, 26], { estoc: -14 }, [1.4, 1.8], [[80, 1, 0], [80, 1, 0]], [basse, { ...basse, avance: 0.18 }, basse], {
  ...pas(VERT), etourdissement: 14, niveau: 'moyen', frappes: [
    petitEstoc(0, -6), petitEstoc(5, -22), petitEstoc(10, -4), petitEstoc(15, -20),
    { images: [19, 22], lame: { estoc: -10, couleur: VERT }, degats: [4, 6], projections: [[45, 6.5, 0.07], [40, 7.5, 0.09]], posture: { ...basse, avance: 0.32 }, etourdissement: 0 },
  ],
});

// Sert aussi à revenir sur la plateforme. Le premier contact est le plus fort.
epee('envolee', 'Envolée tranchante', [5, 10, 18], { de: -30, a: 82 }, [11], [[74, 7.5, 0.065]],
  [{ ...basse, buste: 14 }, { buste: -8, tete: -22, torsion: 20, hancheD: 60, genouD: 92, hancheG: -12, genouG: 22, bassin: 0.06, epauleG: -70, coudeG: 20 }, enLAir], {
    unique: true, trajet: { debut: 5, duree: 9, vx: 3, vy: 22, vyFin: 8 }, intangible: [2, 7], uneFois: true, chuteLibre: true, niveau: 'fort', ascendant: true, frappes: [
      { images: [0, 3], lame: { de: -30, a: 80 }, degats: [11], projections: [[74, 7.5, 0.065]] },
      { images: [3, 10], lame: { de: 80, a: 96 }, degats: [7], projections: [[80, 6, 0.045]] },
    ],
  });

epee('parade', 'Parade et riposte', [5, 22, 24], { estoc: 78 }, [0], [[0, 0, 0]],
  [{ buste: 2 }, { buste: -4, torsion: 26, tete: 6, hancheD: 32, genouD: 46, genouG: 34, epauleG: 52, coudeG: 96 }],
  { contre: { debut: 5, fin: 27, riposte: 'riposte', facteur: 1.2 }, sansZone: true, persiste: true });
epee('riposte', 'Riposte', [4, 5, 24], { de: 128, a: -34 }, [9], [[42, 7, 0.08]], [appui, { ...fente, avance: 0.34 }],
  { elan: 11, intangible: [0, 9], persiste: true, niveau: 'fort', secousse: 0.3 });

// Smash Final : une charge fulgurante, puis un seul coup décisif.
epee('elanCritique', 'Coup décisif', [20, 14, 34], { estoc: 0 }, [5], [[50, 4, 0]],
  [{ ...appui, hancheD: 40, genouD: 66, genouG: 50, epauleG: 60, coudeG: 90 }, { ...fente, avance: 0.4, buste: 24 }],
  { trajet: { debut: 20, duree: 14, vx: 24, vy: 0 }, armure: [0, 34], persiste: true, declenche: 'coupCritique', distanceUltime: 1.5, corps: [{ x: 0.5, y: 0.9, rayon: 0.6, facteur: 1 }], ultime: true, niveau: 'fort', concentration: true });
epee('coupCritique', 'Coup décisif', [28, 5, 50], { de: 152, a: -31 }, [42], [[40, 15, 0.12]],
  [{ ...appui, buste: -16, avance: -0.16, epauleG: 70, coudeG: 20 }, { ...fente, buste: 28, avance: 0.4, hancheD: 66, genouD: 72, hancheG: -44 }, { ...droit, buste: -8, torsion: 12, epauleG: -52, coudeG: 96 }],
  { salut: 72, corps: [{ x: 1.3, y: 0.9, rayon: 0.8, facteur: 1 }], intangible: [0, 40], persiste: true, ultime: true, cinema: true, critique: true, secousse: 1, ralenti: 60, niveau: 'ko' });

// Se relever ou quitter le rebord en frappant.
epee('releve', 'Taille de relevé', [6, 5, 20], { de: 70, a: -25 }, [7], [[42, 6, 0.05]], [basse, { ...basse, avance: 0.16 }, basse]);

// Prises : la main libre.
const prise = (preparation, active) => ({ type: 'attaque', membre: 'gantG', preparation: pose(preparation), active: pose(active), recuperation: pose({ epauleG: 20, coudeG: 60 }) });
Object.assign(ANIMATIONS_EPEISTE, {
  saisie: prise({ torsion: 24, epauleG: -20, coudeG: 90, epauleD: -20, coudeD: 60, poignet: 30 }, { buste: 20, torsion: -26, avance: 0.24, epauleG: 108, coudeG: 0, epauleD: -40, coudeD: 40, poignet: 30, hancheD: 42, genouD: 46, hancheG: -34 }),
  lancerAvant: prise({ torsion: 10, epauleG: 70, coudeG: 60 }, { ...fente, torsion: -20, epauleG: 116, coudeG: 0, epauleD: -30, coudeD: 40, poignet: 30 }),
  lancerArriere: { ...prise({ epauleG: 80, coudeG: 30 }, { ...fente, torsion: -20, epauleG: 100, coudeG: 10, epauleD: -30, coudeD: 40, poignet: 30 }), tour: 180 },
  lancerHaut: prise({ ...basse, epauleG: 60, coudeG: 60 }, { ...droit, epauleG: 172, coudeG: 4, epauleD: -20, coudeD: 40, poignet: 30 }),
  lancerBas: prise({ epauleG: 130, coudeG: 30 }, { ...basse, buste: 40, epauleG: 60, coudeG: 0, epauleD: -30, coudeD: 40, poignet: 40 }),
});
const projection = (nom, animation, degats, valeurs) => coup(nom, animation, [0, 2, 22], degats, [0, 0, 0], valeurs, { sansZone: true });
const aerien = { neutre: 'airNeutre', avant: 'airAvant', arriere: 'airArriere', haut: 'airHaut', bas: 'airBas' };

export const MOVESET_EPEISTE = {
  animations: ANIMATIONS_EPEISTE,
  arme: 'epee',
  effets: true,
  physique: { vitesseCourse: 8.6, vitesseSprint: 12.6, accelerationSol: 140, vitesseSaut: 12.6, vitesseDoubleSaut: 11.8, accelerationAir: 115, frictionAir: 46, accelerationProjete: 40 },
  mecaniques: { marche: true, accroupi: true, esquives: true, rebord: true, miseAuSol: true, chuteRapide: true, petitSaut: true, regardAerien: true },
  coups: COUPS,
  commandes: {
    sol: {
      rapide: { neutre: 'taille1', avant: 'coteTilt', haut: 'hautTilt', bas: 'basTilt' },
      // L1 : les mêmes coups sans avoir à doser l'inclinaison du stick.
      puissante: { neutre: 'coteTilt', haut: 'hautTilt', bas: 'basTilt' },
    },
    course: 'courseTaille',
    air: { rapide: aerien, puissante: aerien },
    smash: { cote: 'smashCote', haut: 'smashHaut', bas: 'smashBas' },
    speciale: { neutre: 'perce', cote: 'danse1', haut: 'envolee', bas: 'parade', final: 'elanCritique' },
    releve: 'releve',
  },
  saisie: { nom: 'Saisie', animation: 'saisie', duree: { preparation: 7, active: 3, recuperation: 24 }, zone: { x: 0.95, y: 1.2, rayon: 0.4 } },
  coupSaisie: { nom: 'Coup de pommeau', degats: 1.4, delai: 15 },
  projections: {
    avant: projection('Projection avant', 'lancerAvant', 5, [48, 6.5, 0.04]),
    arriere: projection('Projection arrière', 'lancerArriere', 5, [46, 6.5, 0.04]),
    haut: projection('Projection haute', 'lancerHaut', 6, [89, 7.5, 0.055]),
    bas: projection('Projection au sol', 'lancerBas', 5.5, [70, 5.5, 0.035]),
  },
};
