// Poses en volume, tournées vers la caméra : celles d'un culturiste, d'un gentleman, d'un vieux professeur. Elles s'ajoutent
// à la pose du jeu (src/render/posture.js) et ne changent rien aux coups : la physique et les zones de frappe les ignorent.
//
// Une pose est écrite pour un combattant qui regarde à droite ; tourné à gauche, elle est vue dans un miroir.
// A = le côté qui mène (à droite de l'image), B = l'autre. Mètres et degrés.
// tourne  : 0 = de profil, 90 = face à la caméra, −90 = de dos.
// bassin  : [vers l'avant de l'image, descente, vers la caméra], par rapport à la position debout.
// hanches, tronc, tete : [penché en avant, penché vers A, tourné vers A] ; la tête compte depuis le tronc.
// bras    : positions et directions comptées depuis l'épaule, dans le repère du tronc : [avant, haut, dehors].
//           `poing` : où il va ; `coude` : vers où il pointe ; `pouce` ; `main` : où pointe la main (sinon, dans
//           le prolongement de l'avant-bras) ; `epaule` : [avancée, haussée] en degrés ; `doigts` : voir DOIGTS.
//           `vise` : le bras se tend dans la direction choisie par le joueur.
// tient   : { tenue: 'A' ou 'B' }, ce que porte une main (voir TENUES).
// trace   : la main, A ou B, qui suit ce que la craie écrit (src/render/phenomenes.js).
// mimique : ce que montre son visage, de 0 à 1 : { sourcil, langue… } (déformations du modèle, src/render/modele.js).
// vitesse : plus petite que 24, la pose se prend plus lentement ; rebours : sa montre remonte le temps.
// jambes  : `pied` : [vers l'avant de l'image, hauteur, vers la caméra] sous le bassin ; `vers` : 0 = les orteils
//           pointent vers l'avant, 90 = vers la caméra ; `pointe` : degrés, positif = orteils levés ; `genou` : direction.

// Formes des mains : noms des déformations du modèle (forge/). Sans elles, le poing reste fermé.
// index : il montre du doigt ; menton : pouce et index écartés ; ouverte : doigts tendus ; pince : pouce contre index.
export const DOIGTS = ['index', 'menton', 'ouverte', 'pince'];

// Place d'un objet dans la paume, en mètres depuis le poignet : [vers le pouce, vers le bout des doigts, hors de la paume],
// puis `tourne`, en degrés autour de ces trois axes. Ou `prise` : façon de le tenir calculée par src/render/accessoires.js.
// `ouvert` : un livre posé à plat sur la paume, ouvert de tant de degrés de chaque côté.
// `echelle` : agrandi d'autant ; `objet` et `partie` : son fichier et sa pièce, s'ils ne portent pas le nom de la tenue ; `vite` : il sort plus vite ;
// `passage` : secondes pour y venir d'une autre tenue.
// Les objets : forge/objets.py.
export const TENUES = {
  montre: { place: [0.004, 0.098, 0.030], tourne: [-6, 0, 0] },
  // Le livre : fermé dans une main, il cogne ; entre les deux, il s'ouvre quand elles s'écartent.
  livre: { place: [-0.074, 0.178, 0.030], tourne: [0, 0, 0], vite: 26 },
  livreOuvert: { objet: 'livre', prise: 'deuxMains', vite: 26 },
  craie: { objet: 'tableau', partie: 'craie', place: [0.040, 0.150, 0.036], tourne: [38, 0, -24] },
  // Le violon, sur l'épaule, et l'archet, sur les cordes ; ou tous deux baissés, pour saluer.
  violon: { objet: 'violon', partie: 'violon', prise: 'epaule' },
  archet: { objet: 'violon', partie: 'archet', prise: 'cordes' },
  violonBaisse: { objet: 'violon', partie: 'violon', place: [0.02, 0.085, 0.012], tourne: [0, 0, -90] },
  // Le carnet de Darwin : fermé ou ouvert comme le livre ; ou à plat sur une paume, pendant que l'autre main écrit.
  carnet: { place: [-0.074, 0.178, 0.030], tourne: [0, 0, 0], vite: 26 },
  carnetOuvert: { objet: 'carnet', prise: 'deuxMains', vite: 26 },
  carnetPaume: { objet: 'carnet', place: [0, 0.105, 0.024], tourne: [0, 0, 0], ouvert: 84, vite: 16 },
  // Ce qu'il tire de sa sacoche.
  loupe: { objet: 'naturaliste', partie: 'loupe', place: [0.052, 0.092, 0.030], tourne: [0, 0, -90] },
  longuevue: { objet: 'naturaliste', partie: 'longuevue', place: [0.085, 0.092, 0.032], tourne: [0, 0, -90], vite: 26 },
  longuevueOeil: { objet: 'naturaliste', partie: 'longuevue', place: [0.030, 0.092, 0.032], tourne: [0, 0, 90] },
  fossile: { objet: 'naturaliste', partie: 'fossile', place: [0.010, 0.142, 0.052], tourne: [0, 0, 0], vite: 26 },
  sifflet: { objet: 'naturaliste', partie: 'sifflet', place: [0.050, 0.150, 0.040], tourne: [0, 0, -70], vite: 26 },
  feuille: { objet: 'naturaliste', partie: 'feuille', place: [0.042, 0.172, 0.036], tourne: [0, 0, 0] },
  lorgnon: { objet: 'naturaliste', partie: 'lorgnon', place: [0.040, 0.165, 0.040], tourne: [0, 0, 0] },
  // La canne de Newton : à la promenade ; tenue par le bas, pommeau en avant ; ou droite devant lui, la paume sur le pommeau.
  canne: { place: [-0.071, 0.021, 0.030], tourne: [0, 0, 135], echelle: 1.13, vite: 26, passage: 0.1 },
  canneArmee: { objet: 'canne', place: [0.25, 0.64, 0.030], tourne: [0, 0, -25], echelle: 1.13, vite: 26, passage: 0.1 },
  canneAppui: { objet: 'canne', place: [0, 0.092, 0.040], tourne: [-90, 0, 0], echelle: 1.13, vite: 16, passage: 0.2 },
  pomme: { place: [0.004, 0.100, 0.056], tourne: [0, 0, 0], vite: 60 },
  prisme: { place: [0.030, 0.165, 0.046], tourne: [0, 0, -90], vite: 20 },
  archetBaisse: { objet: 'violon', partie: 'archet', place: [0.030, 0.105, 0.030], tourne: [0, 0, 80] },
};

const deuxBras = (bras) => ({ A: bras, B: bras });

const BICEPS = { poing: [0.04, 0.35, 0.17], coude: [0.05, -0.42, 0.92], pouce: [-0.45, 0.1, 0.9], main: [0.05, 0.75, -0.6], epaule: [0, 16] };
const DEBOUT = {
  A: { pied: [0.20, 0, 0.07], vers: 58, genou: [0.45, 0, 1] },
  B: { pied: [-0.18, 0, -0.03], vers: 116, genou: [-0.35, 0, 1] },
};
// Jambes tendues vers le bas, une pointe plus haute que l'autre.
const EN_L_AIR = {
  A: { pied: [0.07, 0.03, 0.04], vers: 60, pointe: -52, genou: [0.4, 0, 1] },
  B: { pied: [-0.05, 0.17, -0.06], vers: 100, pointe: -58, genou: [-0.1, 0, 1] },
};

const SUR_LA_HANCHE = { poing: [0.03, -0.42, 0.01], coude: [0.05, 0.05, 1], pouce: [-0.9, 0.3, 0.2], main: [0.45, -0.4, -0.75], epaule: [-4, 3] };
// Un homme du monde, bien droit. DERRIERE : la main dans le dos.
const POSE = { A: { pied: [0.12, 0, 0.04], vers: 42, genou: [0.7, 0, 0.7] }, B: { pied: [-0.11, 0, -0.03], vers: 88, genou: [0, 0, 1] } };
const DERRIERE = { poing: [-0.17, -0.46, -0.19], coude: [-0.55, 0.05, 1], pouce: [0.1, 0.9, 0.1], main: [0, 0.1, -1], epaule: [-10, 0] };

// Un vieux professeur : un peu voûté, jamais tout à fait d'aplomb. POCHE : une main dans la poche de la veste.
const PROF = { A: { pied: [0.12, 0, 0.05], vers: 46, genou: [0.7, 0, 0.75] }, B: { pied: [-0.10, 0, -0.03], vers: 88, genou: [0.05, 0, 1] } };
const POCHE = { poing: [0.045, -0.50, -0.045], coude: [-0.85, 0.1, 0.85], pouce: [0.95, 0.25, 0.1], main: [0.28, -0.95, -0.16], epaule: [2, 3] };
const MANCHE = { poing: [0.38, 0.02, 0.2], coude: [0.1, -1, 0.1], pouce: [-0.8, 0.3, 0.2], main: [-0.1, 0.75, -0.6], epaule: [8, 6], doigts: 'pince' };
const APPUIS = { A: { pied: [0.3, 0, 0.04], vers: 20, genou: [1, 0, 0.3] }, B: { pied: [-0.28, 0, -0.02], vers: 72, genou: [0.3, 0, 0.95] } };

// Le naturaliste. SACOCHE : une main posée sur elle ; CARNET : la paume qui le porte ; `ecrit` : la main qui y court, d'un bord à l'autre.
const SACOCHE = { poing: [0.04, -0.47, 0.13], coude: [-0.85, 0.1, 0.8], pouce: [0.85, 0.2, -0.3], main: [0.4, -0.85, 0.05], epaule: [0, 2], doigts: 'ouverte' };
const CARNET = { poing: [0.27, -0.20, -0.10], coude: [-0.35, -0.8, 0.65], pouce: [-0.1, 0.25, 0.95], main: [0.90, 0.12, -0.30], epaule: [6, 1], doigts: 'ouverte' };
const ecrit = (course, bas = 0) => ({ poing: [0.28 + course, -0.10 + bas, -0.10 - course * 0.5], coude: [-0.35, -0.5, 0.95], pouce: [-0.2, 0.75, -0.5], main: [0.72, -0.45, -0.5], epaule: [8, 6], doigts: 'pince' });
// Assis, les pieds au sol.
const SUR_LE_GENOU = { poing: [0.30, -0.42, 0.02], coude: [-0.3, 0.2, 1], pouce: [0.3, 0.3, -0.9], main: [0.8, -0.5, -0.2], epaule: [4, 0], doigts: 'ouverte' };
const SUR_LE_BUREAU = { poing: [0.42, -0.17, 0.0], coude: [-0.3, -0.3, 1], pouce: [0.1, 0.3, -0.9], main: [0.85, -0.2, -0.45], epaule: [8, 4], doigts: 'ouverte' };
const assis = (tourne, tete, penche = 9) => ({
  tourne, bassin: [0, 0.37, 0], tronc: [penche, 0, 0], tete,
  jambes: { A: { pied: [0.40, 0, 0.14], vers: tourne - 6, genou: [0.9, 0.5, 0.5] }, B: { pied: [0.30, 0, -0.10], vers: tourne + 14, genou: [0.7, 0.5, 0.6] } },
});

// Isaac Newton : la paume sur le pommeau, la canne bien droite devant lui.
const A_LA_CANNE = { poing: [0.23, -0.495, 0.04], coude: [-0.5, 0.0, 1], pouce: [-0.1, 0.1, -1], main: [0.95, -0.15, -0.1], epaule: [2, 0] };

const ECART = { tourne: 34, hanches: [6, 0, 6], tronc: [-4, 0, -8], tete: [-2, 0, -10], bras: deuxBras(BICEPS) };

export const FIGURES = {
  // Décontracté : le torse en avant, les bras écartés par les dorsaux.
  aise: {
    tourne: 54, tronc: [-6, 0, -4], tete: [2, 0, -26],
    bras: deuxBras({ poing: [0.09, -0.54, 0.15], coude: [-0.55, 0, 1], pouce: [0.85, 0, -0.5], epaule: [2, 6] }),
    jambes: { A: { pied: [0.17, 0, 0.03], vers: 40, genou: [0.7, 0, 0.7] }, B: { pied: [-0.18, 0, -0.04], vers: 98, genou: [-0.1, 0, 1] } },
  },

  // Deux coups de poing, l'autre main sur la hanche.
  directA: {
    tourne: 40, bassin: [0.05, 0.07, 0], tronc: [2, 6, -20], tete: [2, -4, -4],
    bras: { A: { poing: [0.34, 0.04, 0.53], coude: [-0.2, -1, 0.1], pouce: [0.9, 0.2, -0.5], epaule: [0, 8] }, B: SUR_LA_HANCHE },
    jambes: { A: { pied: [0.36, 0, 0.03], vers: 14, genou: [1, 0, 0.25] }, B: { pied: [-0.33, 0.03, 0], vers: 62, pointe: -16, genou: [0.5, 0, 0.9] } },
  },
  crochetB: {
    tourne: 26, bassin: [0.07, 0.09, 0], hanches: [4, 0, 8], tronc: [6, 4, 26], tete: [2, -4, -22],
    bras: { A: SUR_LA_HANCHE, B: { poing: [0.46, 0.06, -0.10], coude: [0.1, 0.12, 1], pouce: [0, 1, 0.1], epaule: [18, 6] } },
    jambes: { A: { pied: [0.36, 0, 0.03], vers: 12, genou: [1, 0, 0.2] }, B: { pied: [-0.33, 0.06, 0.02], vers: 30, pointe: -30, genou: [0.9, 0, 0.5] } },
  },

  // « Front double biceps » : bras levés, coudes à hauteur d'épaule.
  doubleBiceps: { tourne: 80, tronc: [-7, 0, 0], tete: [-4, 4, 16], bras: deuxBras(BICEPS), jambes: DEBOUT },
  doubleBicepsVol: { tourne: 80, tronc: [-9, 0, 0], tete: [-14, 0, 6], bras: deuxBras(BICEPS), jambes: EN_L_AIR },

  // « Front lat spread » : poings à la taille, dorsaux déployés.
  dorsaux: {
    tourne: 82, tronc: [-6, 0, 0], tete: [2, 0, 0], jambes: DEBOUT,
    bras: deuxBras({ poing: [0.05, -0.37, -0.02], coude: [0.32, 0.05, 1], pouce: [-0.9, 0.2, 0.2], main: [0.25, -0.35, -0.9], epaule: [16, 9] }),
  },

  // « Side chest » : de trois quarts, une main serre l'autre poignet, poitrine gonflée.
  poitrine: {
    tourne: 46, bassin: [0, 0.05, 0], tronc: [-9, 0, 4], tete: [2, 0, -8],
    bras: {
      A: { poing: [0.24, -0.24, -0.25], coude: [0.35, -0.45, 1], pouce: [0.3, 0.9, 0], epaule: [14, 2] },
      B: { poing: [0.25, -0.29, -0.11], coude: [-1, -0.45, 0.35], pouce: [0.2, 0.25, 1], epaule: [-6, 4] },
    },
    jambes: {
      A: { pied: [-0.09, 0, -0.12], vers: 24, genou: [1, 0, 0.15] },
      B: { pied: [0.10, 0.07, 0.16], vers: 22, pointe: -36, genou: [1, 0, 0.45] },
    },
  },

  // « Side triceps » : bras tendu le long du corps, retenu derrière le dos par l'autre main.
  triceps: {
    tourne: 52, bassin: [0, 0.04, 0], tronc: [-5, -3, 2], tete: [-2, 0, -12],
    bras: {
      A: { poing: [-0.19, -0.45, -0.20], coude: [-0.45, 0.1, 1], pouce: [0.2, -0.9, 0], epaule: [-16, 0] },
      B: { poing: [-0.13, -0.60, 0.06], coude: [-1, 0, 0.3], pouce: [1, 0, 0.1], epaule: [-14, -4] },
    },
    jambes: {
      A: { pied: [-0.14, 0, -0.10], vers: 30, genou: [1, 0, 0.2] },
      B: { pied: [0.17, 0.05, 0.14], vers: 26, pointe: -26, genou: [1, 0, 0.4] },
    },
  },

  // « Abdominals & thigh » : mains derrière la tête, une cuisse en avant.
  abdos: {
    tourne: 82, bassin: [-0.03, 0.03, 0], tronc: [9, -3, 0], tete: [8, 0, 0],
    bras: deuxBras({ poing: [-0.05, 0.25, -0.10], coude: [0.25, 0.5, 1], pouce: [-0.2, -0.9, 0.2], main: [-0.3, 0.25, -0.9], epaule: [4, 24] }),
    jambes: {
      A: { pied: [0.16, 0.03, 0.24], vers: 66, pointe: -14, genou: [0.35, 0, 1] },
      B: { pied: [-0.13, 0, -0.05], vers: 112, genou: [-0.3, 0, 1] },
    },
  },

  // « Crab » : penché en avant, poings joints devant le ventre, trapèzes gonflés.
  crabe: {
    tourne: 72, bassin: [0, 0.08, 0], tronc: [26, 0, 0], tete: [-20, 0, 0],
    bras: deuxBras({ poing: [0.27, -0.33, -0.13], coude: [0.05, 0.45, 1], pouce: [0.5, 0.8, 0], main: [0.35, -0.55, -0.75], epaule: [22, 14] }),
    jambes: {
      A: { pied: [0.25, 0, 0.13], vers: 52, genou: [0.5, 0, 1] },
      B: { pied: [-0.21, 0, -0.07], vers: 112, genou: [-0.35, 0, 1] },
    },
  },

  // « Arnold » : fente basse, un poing levé devant soi, l'autre bras plié au-dessus de la tête.
  arnold: {
    tourne: 40, bassin: [-0.02, 0.27, 0], hanches: [8, 0, 0], tronc: [24, 0, 10], tete: [6, 0, 6],
    bras: {
      A: { poing: [0.27, 0.27, 0.10], coude: [0.75, -0.65, 0.25], pouce: [-0.4, 0, 0.9], main: [-0.3, 0.9, -0.1], epaule: [14, 10] },
      B: { poing: [-0.10, 0.35, 0.13], coude: [-0.55, -0.25, 0.9], pouce: [-0.6, 0.1, 0.7], main: [0.3, 0.6, -0.7], epaule: [-14, 20] },
    },
    jambes: {
      A: { pied: [0.50, 0, -0.05], vers: 12, genou: [1, 0.1, 0.2] },
      B: { pied: [-0.56, 0.08, 0.06], vers: 30, pointe: -46, genou: [0.6, -0.4, 0.7] },
    },
  },

  // « Archer » : un bras tendu montre la direction, l'autre bande le biceps.
  archer: {
    tourne: 74, tronc: [-5, -9, 0], tete: [-10, 4, 46],
    bras: {
      A: { vise: true, poing: [0.02, 0.36, 0.45], coude: [-0.2, -0.8, -0.4], pouce: [0.2, 0.9, -0.3], epaule: [0, 14], doigts: 'index' },
      B: BICEPS,
    },
    jambes: {
      A: { pied: [0.33, 0, 0.03], vers: 40, genou: [0.7, 0, 0.8] },
      B: { pied: [-0.36, 0, -0.02], vers: 122, genou: [-0.5, 0, 1] },
    },
  },
  archerVol: {
    tourne: 74, tronc: [-5, 4, 0], tete: [-10, 4, 46], jambes: EN_L_AIR,
    bras: { A: { vise: true, poing: [0.02, 0.36, 0.45], coude: [-0.2, -0.8, -0.4], pouce: [0.2, 0.9, -0.3], epaule: [0, 14], doigts: 'index' }, B: BICEPS },
  },

  // Le menton entre le pouce et l'index, le coude posé sur l'autre poing : il laisse monter son aura.
  menton: {
    tourne: 70, bassin: [-0.02, 0.02, 0], hanches: [0, -4, 0], tronc: [-7, 3, 0], tete: [-9, -5, 14],
    bras: {
      A: { poing: [0.24, -0.30, -0.33], coude: [0.2, -0.5, 1], pouce: [0.3, 0.95, 0.1], epaule: [12, 0] },
      B: { poing: [0.12, -0.01, -0.20], coude: [1, -1, -0.5], pouce: [0.1, 0.7, 0.7], main: [0.05, 0.7, -0.7], epaule: [12, 2], doigts: 'menton' },
    },
    jambes: {
      A: { pied: [0.17, 0, 0.11], vers: 52, genou: [0.5, 0, 1] },
      B: { pied: [-0.15, 0, -0.02], vers: 108, genou: [-0.25, 0, 1] },
    },
  },

  // Grand écart : le bassin au ras du sol, une jambe de chaque côté.
  grandEcart: {
    ...ECART, bassin: [0, 0.78, 0],
    jambes: {
      A: { pied: [0.86, 0.01, -0.02], vers: 4, pointe: 62, genou: [0, 1, 0.25] },
      B: { pied: [-0.86, 0.03, 0.04], vers: 14, pointe: -164, genou: [0, -1, 0.35] },
    },
  },
  grandEcartVol: {
    ...ECART,
    jambes: {
      A: { pied: [0.86, 0.74, -0.02], vers: 4, pointe: 62, genou: [0, 1, 0.25] },
      B: { pied: [-0.86, 0.76, 0.04], vers: 14, pointe: -164, genou: [0, -1, 0.35] },
    },
  },

  // « Rear double biceps » : le dos à la caméra.
  retroBiceps: { tourne: -72, tronc: [-6, 0, 0], tete: [-4, 0, -40], bras: deuxBras(BICEPS), jambes: EN_L_AIR },

  // ---------- Nikola Tesla ----------
  // Une main derrière le dos, l'autre à hauteur de taille, prête.
  prestance: {
    tourne: 40, tronc: [-3, 0, -2], tete: [2, 0, -22], jambes: POSE,
    bras: { A: { poing: [0.27, -0.33, -0.03], coude: [-0.5, -0.7, 0.55], pouce: [0.1, 0.9, 0.35], main: [0.95, 0.2, -0.2], epaule: [2, 0], doigts: 'pince' }, B: DERRIERE },
  },
  // Une étincelle entre le pouce et l'index : il la regarde danser.
  etincelle: {
    tourne: 44, tronc: [-2, 0, 0], tete: [10, 3, -4], jambes: POSE,
    bras: { A: { poing: [0.28, -0.07, -0.05], coude: [-0.25, -0.95, 0.4], pouce: [-0.55, 0.45, 0.4], main: [0.25, 0.95, -0.1], epaule: [6, 2], doigts: 'pince' }, B: DERRIERE },
  },
  // Sa montre à gousset : il la tire de son gilet (ou l'y range), et la consulte.
  gousset: {
    tourne: 46, tronc: [1, 0, 0], tete: [24, 3, 0], jambes: POSE, tient: { montre: 'A' },
    bras: { A: { poing: [0.17, -0.32, -0.09], coude: [-0.35, -0.5, 0.85], pouce: [0.3, 0.85, 0.2], main: [0.35, -0.2, -0.9], epaule: [4, 0], doigts: 'pince' }, B: DERRIERE },
  },
  montre: {
    tourne: 46, tronc: [1, 0, 0], tete: [25, 4, 0], jambes: POSE, tient: { montre: 'A' },
    bras: { A: { poing: [0.27, -0.17, -0.1], coude: [-0.2, -0.85, 0.65], pouce: [-0.15, 0.66, 0.72], main: [0.92, 0.12, 0.12], epaule: [6, 0], doigts: 'ouverte' }, B: DERRIERE },
  },
  mainsDansLeDos: { tourne: 74, tronc: [-4, 0, 0], tete: [-2, 0, 8], jambes: POSE, bras: { A: { ...DERRIERE, poing: [-0.18, -0.42, -0.2] }, B: DERRIERE } },
  // Il rajuste sa veste, puis ses gants.
  veste: {
    tourne: 58, tronc: [-3, 0, 0], tete: [10, 0, 0], jambes: POSE,
    bras: deuxBras({ poing: [0.17, -0.17, -0.09], coude: [0.05, -0.55, 1], pouce: [0.2, 0.9, -0.1], main: [-0.2, 0.35, -0.8], epaule: [6, 4] }),
  },
  gants: {
    tourne: 48, tronc: [2, 0, 0], tete: [24, 0, 0], jambes: POSE,
    bras: deuxBras({ poing: [0.34, -0.2, -0.05], coude: [-0.35, -0.85, 0.5], pouce: [0, 0.15, 1], main: [0.9, 0.3, 0.05], epaule: [6, 0], doigts: 'ouverte' }),
  },
  // Une sphère au-dessus de la paume : il la contemple, puis referme les doigts.
  spherePaume: {
    tourne: 56, tronc: [-4, 0, 4], tete: [-2, -4, 8], jambes: POSE,
    bras: { A: { poing: [0.3, 0.02, 0.2], coude: [-0.2, -0.95, 0.35], pouce: [-0.5, 0.1, 0.85], main: [0.8, 0.45, 0.35], epaule: [6, 4], doigts: 'ouverte' }, B: DERRIERE },
  },
  sphereFermee: {
    tourne: 58, tronc: [-3, 0, 2], tete: [2, -2, 6], jambes: POSE,
    bras: { A: { poing: [0.29, -0.03, 0.14], coude: [-0.2, -0.95, 0.4], pouce: [-0.6, 0.2, 0.75], main: [0.6, 0.75, 0.1], epaule: [4, 2] }, B: DERRIERE },
  },
  // Les mains autour de la petite bobine, paumes face à face.
  bobine: {
    tourne: 22, bassin: [0, 0.03, 0], tronc: [3, 0, 0], tete: [6, 0, -6],
    bras: deuxBras({ poing: [0.43, -0.13, 0.0], coude: [-0.2, -0.75, 0.9], pouce: [-0.1, 0.95, 0.15], main: [0.95, 0.1, -0.12], epaule: [8, 0], doigts: 'ouverte' }),
    jambes: { A: { pied: [0.2, 0, 0.02], vers: 22, genou: [1, 0, 0.3] }, B: { pied: [-0.2, 0, -0.02], vers: 66, genou: [0.4, 0, 0.9] } },
  },
  // Les paumes repoussent tout : le dôme se referme sur lui.
  dome: {
    tourne: 52, bassin: [0, 0.06, 0], tronc: [-2, 0, 0], tete: [2, 0, -14],
    bras: {
      A: { poing: [0.26, 0.12, 0.42], coude: [-0.1, -0.7, 0.7], pouce: [-0.1, 0.75, -0.6], main: [0.2, 0.75, 0.6], epaule: [6, 6], doigts: 'ouverte' },
      B: { poing: [0.18, 0.02, 0.46], coude: [-0.2, -0.75, 0.6], pouce: [0.1, 0.75, -0.6], main: [0.1, 0.7, 0.7], epaule: [2, 4], doigts: 'ouverte' },
    },
    jambes: { A: { pied: [0.25, 0, 0.05], vers: 34, genou: [0.8, 0, 0.6] }, B: { pied: [-0.24, 0, -0.03], vers: 104, genou: [-0.2, 0, 1] } },
  },
  mainsJointes: {
    tourne: 58, tronc: [2, 0, 0], tete: [12, 0, 0], jambes: POSE,
    bras: deuxBras({ poing: [0.27, -0.13, -0.17], coude: [-0.05, -0.6, 1], pouce: [-0.9, 0.35, 0.1], main: [0.35, 0.95, -0.05], epaule: [10, 2], doigts: 'ouverte' }),
  },
  // Il appelle la foudre.
  orage: {
    tourne: 64, tronc: [-9, 0, 0], tete: [-14, 0, 4],
    bras: deuxBras({ poing: [0.08, 0.5, 0.32], coude: [0.35, -0.5, 0.85], pouce: [-0.7, 0.2, 0.4], main: [0.15, 0.95, 0.25], epaule: [0, 18], doigts: 'ouverte' }),
    jambes: { A: { pied: [0.22, 0, 0.07], vers: 52, genou: [0.5, 0, 1] }, B: { pied: [-0.2, 0, -0.03], vers: 112, genou: [-0.35, 0, 1] } },
  },

  // ---------- Albert Einstein ----------
  // Il explique : une main dans la poche, l'autre cherche le mot juste.
  savant: {
    tourne: 46, tronc: [6, 0, -2], tete: [-2, 3, -20], jambes: PROF,
    bras: { A: { poing: [0.3, -0.24, 0.05], coude: [-0.4, -0.85, 0.55], pouce: [-0.2, 0.85, 0.5], main: [0.85, 0.4, 0.1], epaule: [4, 3], doigts: 'ouverte' }, B: POCHE },
  },
  // Il se gratte la tête, les yeux au ciel.
  cheveux: {
    tourne: 56, tronc: [2, -3, 0], tete: [-15, 6, 4], jambes: PROF,
    bras: { A: { poing: [-0.13, 0.33, 0.05], coude: [0.35, 0.25, 1], pouce: [-0.7, -0.4, -0.2], main: [-0.08, 0.36, -0.93], epaule: [4, 18], doigts: 'ouverte' }, B: POCHE },
  },
  cheveuxBis: {
    tourne: 56, tronc: [2, -3, 0], tete: [-16, 4, 2], jambes: PROF,
    bras: { A: { poing: [-0.16, 0.37, 0.05], coude: [0.3, 0.32, 1], pouce: [-0.7, -0.4, -0.2], main: [-0.2, 0.24, -0.95], epaule: [4, 20], doigts: 'ouverte' }, B: POCHE },
  },
  // Une idée !
  eureka: {
    tourne: 60, tronc: [-1, 0, 0], tete: [-12, 0, 2], jambes: PROF,
    bras: { A: { poing: [0.18, 0.2, 0.2], coude: [0, -0.8, 0.75], pouce: [-0.4, 0.2, -0.9], main: [0.05, 1, 0.02], epaule: [4, 8], doigts: 'index' }, B: POCHE },
  },
  // Sa montre à gousset : il la sort de sa poche, ou l'y range ; il la consulte ; il en presse le mécanisme.
  poche: {
    tourne: 48, tronc: [6, 0, 0], tete: [20, 3, 0], jambes: PROF, tient: { montre: 'A' },
    bras: { A: { poing: [0.13, -0.4, -0.04], coude: [-0.55, -0.35, 0.85], pouce: [0.3, 0.85, 0.2], main: [0.2, -0.55, -0.75], epaule: [4, 0], doigts: 'pince' }, B: POCHE },
  },
  heure: {
    tourne: 50, tronc: [7, 0, 0], tete: [20, 4, 0], jambes: PROF, tient: { montre: 'A' }, rebours: true,
    bras: { A: { poing: [0.27, -0.15, -0.1], coude: [-0.2, -0.85, 0.65], pouce: [-0.15, 0.66, 0.72], main: [0.92, 0.12, 0.12], epaule: [6, 0], doigts: 'ouverte' }, B: POCHE },
  },
  // Les aiguilles tournent à l'envers : il hausse un sourcil.
  heureSurpris: {
    tourne: 50, tronc: [7, 0, 0], tete: [6, 5, -8], jambes: PROF, tient: { montre: 'A' }, rebours: true, mimique: { sourcil: 1 },
    bras: { A: { poing: [0.27, -0.15, -0.1], coude: [-0.2, -0.85, 0.65], pouce: [-0.15, 0.66, 0.72], main: [0.92, 0.12, 0.12], epaule: [6, 0], doigts: 'ouverte' }, B: POCHE },
  },
  mecanisme: {
    tourne: 42, bassin: [0, 0.03, 0], tronc: [4, 0, 0], tete: [4, 0, -8], jambes: APPUIS, tient: { montre: 'A' },
    bras: {
      A: { poing: [0.36, 0.0, 0.06], coude: [-0.2, -0.9, 0.5], pouce: [-0.35, 0.75, 0.55], main: [0.8, 0.5, 0.0], epaule: [8, 6], doigts: 'pince' },
      B: { poing: [0.02, -0.24, 0.42], coude: [-0.6, -0.5, 0.7], pouce: [0.7, 0.4, 0.2], main: [0.25, -0.15, 0.95], epaule: [0, 4], doigts: 'ouverte' },
    },
  },
  // Le livre : fermé entre ses mains, puis grand ouvert devant lui.
  livreFerme: {
    tourne: 28, bassin: [-0.03, 0.03, 0], tronc: [6, 0, 0], tete: [8, 0, 0], jambes: APPUIS, tient: { livreOuvert: 'A' },
    bras: deuxBras({ poing: [0.28, -0.14, -0.1], coude: [-0.25, -0.75, 0.9], pouce: [0.1, 0.9, 0.2], main: [0.8, 0.35, -0.4], epaule: [6, 2], doigts: 'ouverte' }),
  },
  livreOuvert: {
    tourne: 22, bassin: [0.08, 0.05, 0], tronc: [12, 0, 0], tete: [-6, 0, 0], jambes: APPUIS, tient: { livreOuvert: 'A' },
    bras: deuxBras({ poing: [0.5, -0.06, -0.04], coude: [-0.2, -0.75, 0.9], pouce: [0.1, 0.95, 0.2], main: [0.95, 0.2, -0.1], epaule: [14, 4], doigts: 'ouverte' }),
  },
  // Un doigt vers le ciel : l'ascenseur monte.
  index: {
    tourne: 44, tronc: [-3, 0, 0], tete: [-20, 0, -8],
    bras: {
      A: { poing: [0.09, 0.57, 0.13], coude: [0.35, -0.5, 0.85], pouce: [-0.6, 0.1, -0.7], main: [0.02, 1, 0], epaule: [2, 20], doigts: 'index' },
      B: { poing: [0.02, -0.5, 0.14], coude: [-0.8, 0.1, 0.8], pouce: [0.8, 0.1, -0.4], main: [0.3, -0.8, 0.4], epaule: [0, 0], doigts: 'ouverte' },
    },
    jambes: { A: { pied: [0.14, 0.02, 0.05], vers: 44, pointe: -14, genou: [0.7, 0, 0.75] }, B: { pied: [-0.12, 0.02, -0.03], vers: 84, pointe: -14, genou: [0.05, 0, 1] } },
  },
  // Un peu de lumière entre ses paumes.
  lumiere: {
    tourne: 26, bassin: [0, 0.03, 0], tronc: [8, 0, 0], tete: [6, 0, -8], jambes: APPUIS,
    bras: deuxBras({ poing: [0.42, -0.13, 0.03], coude: [-0.2, -0.75, 0.9], pouce: [-0.1, 0.95, 0.15], main: [0.95, 0.12, -0.1], epaule: [8, 2], doigts: 'ouverte' }),
  },
  // Smash Final : la craie sort de la poche (et y retourne), elle écrit dans l'air, puis les mains portent la sphère.
  rangeCraie: {
    tourne: 46, tronc: [6, 2, 0], tete: [16, 4, 4], jambes: PROF, tient: { craie: 'A' },
    bras: { A: { poing: [0.09, -0.44, 0.03], coude: [-0.6, -0.1, 0.9], pouce: [0.5, 0.6, -0.1], main: [0.1, -0.85, -0.45], epaule: [4, 0], doigts: 'pince' }, B: POCHE },
  },
  ecrit: {
    tourne: 34, tronc: [4, 0, 0], tete: [-4, 0, -8], jambes: PROF, tient: { craie: 'A' }, trace: 'A',
    bras: { A: { poing: [0.38, 0.1, 0.06], coude: [-0.15, -0.9, 0.6], pouce: [-0.2, 0.8, 0.5], main: [0.75, 0.6, 0], epaule: [10, 8], doigts: 'pince' }, B: POCHE },
  },
  conversion: {
    tourne: 30, bassin: [-0.05, 0.08, 0], tronc: [6, 0, 0], tete: [0, 0, -8],
    bras: {
      A: { poing: [0.48, 0.12, 0.14], coude: [-0.1, -0.75, 0.8], pouce: [-0.1, 0.8, -0.5], main: [0.55, 0.8, 0.1], epaule: [12, 6], doigts: 'ouverte' },
      B: { poing: [0.46, -0.02, 0.18], coude: [-0.15, -0.75, 0.75], pouce: [-0.1, 0.8, -0.5], main: [0.55, 0.8, 0.1], epaule: [12, 4], doigts: 'ouverte' },
    },
    jambes: { A: { pied: [0.32, 0, 0.05], vers: 22, genou: [1, 0, 0.35] }, B: { pied: [-0.36, 0, -0.02], vers: 70, genou: [0.3, 0, 0.95] } },
  },
  // Il hausse les épaules : après tout, ce n'est que de la physique.
  hausse: {
    tourne: 68, tronc: [2, 0, 0], tete: [0, 9, 8], jambes: PROF,
    bras: deuxBras({ poing: [0.24, -0.2, 0.25], coude: [-0.4, -0.85, 0.35], pouce: [-0.75, 0.2, 0.6], main: [0.55, 0.12, 0.8], epaule: [2, 24], doigts: 'ouverte' }),
  },
  // Son arrivée : il trébuche, se rattrape, regarde des deux côtés, puis tire sur son pull.
  trebuche: {
    tourne: 40, bassin: [0.08, 0.08, 0], hanches: [10, 0, 0], tronc: [24, 8, 0], tete: [-14, -6, -10],
    bras: {
      A: { poing: [0.4, 0.16, 0.38], coude: [-0.2, -0.7, 0.7], pouce: [-0.3, 0.8, -0.3], main: [0.6, 0.35, 0.7], epaule: [6, 10], doigts: 'ouverte' },
      B: { poing: [-0.12, 0.1, 0.54], coude: [-0.7, -0.6, 0.3], pouce: [0.4, 0.8, 0], main: [-0.1, 0.35, 0.95], epaule: [-4, 12], doigts: 'ouverte' },
    },
    jambes: { A: { pied: [0.34, 0, 0.06], vers: 18, genou: [1, 0, 0.3] }, B: { pied: [-0.42, 0.24, 0], vers: 40, pointe: -34, genou: [0.7, -0.4, 0.6] } },
  },
  rattrape: {
    tourne: 46, bassin: [0.02, 0.05, 0], tronc: [10, -5, 0], tete: [4, 4, -6],
    bras: deuxBras({ poing: [0.24, -0.16, 0.4], coude: [-0.4, -0.75, 0.5], pouce: [0.1, 0.8, -0.5], main: [0.5, -0.05, 0.85], epaule: [2, 10], doigts: 'ouverte' }),
    jambes: { A: { pied: [0.24, 0, 0.06], vers: 30, genou: [0.9, 0, 0.5] }, B: { pied: [-0.22, 0, -0.03], vers: 92, genou: [0, 0, 1] } },
  },
  regardeB: {
    tourne: 52, tronc: [5, 0, -12], tete: [-3, 2, -52], jambes: PROF,
    bras: { A: { poing: [0.2, -0.36, 0.12], coude: [-0.5, -0.6, 0.7], pouce: [0.4, 0.8, 0], main: [0.7, -0.2, 0.3], epaule: [2, 4], doigts: 'ouverte' }, B: { poing: [0.06, -0.54, 0.1], coude: [-0.9, 0, 0.6], pouce: [0.9, 0, -0.3], epaule: [0, 0] } },
  },
  regardeA: {
    tourne: 52, tronc: [5, 0, 10], tete: [-6, -3, 40], jambes: PROF,
    bras: { A: { poing: [0.16, -0.42, 0.12], coude: [-0.6, -0.5, 0.7], pouce: [0.4, 0.8, 0], main: [0.6, -0.4, 0.3], epaule: [2, 4], doigts: 'ouverte' }, B: { poing: [0.06, -0.54, 0.1], coude: [-0.9, 0, 0.6], pouce: [0.9, 0, -0.3], epaule: [0, 0] } },
  },
  pull: {
    tourne: 60, tronc: [5, 0, 0], tete: [24, 0, 0], jambes: PROF,
    bras: deuxBras({ poing: [0.16, -0.44, -0.07], coude: [-0.5, -0.2, 1], pouce: [0.2, 0.3, -0.9], main: [0.05, -0.75, -0.55], epaule: [6, 2] }),
  },
  pullBas: {
    tourne: 60, tronc: [2, 0, 0], tete: [4, 0, -4], jambes: PROF,
    bras: deuxBras({ poing: [0.15, -0.52, -0.06], coude: [-0.5, -0.2, 1], pouce: [0.2, 0.3, -0.9], main: [0.05, -0.8, -0.5], epaule: [4, -2] }),
  },
  // Éprouvé : une main au creux des reins, plus voûté ; il s'éponge le front du dos de la main.
  las: {
    tourne: 50, bassin: [0.03, 0.03, 0], hanches: [4, 0, 0], tronc: [12, -3, 0], tete: [-6, 3, -16], jambes: PROF,
    bras: {
      A: { poing: [0.08, -0.49, 0.14], coude: [-0.8, 0, 0.8], pouce: [0.8, 0.2, -0.3], main: [0.3, -0.9, 0.1], epaule: [2, -2], doigts: 'ouverte' },
      B: { poing: [-0.16, -0.40, -0.07], coude: [-0.6, 0, 1], pouce: [0.1, 0.9, 0.1], main: [-0.1, -0.15, -1], epaule: [-6, 0], doigts: 'ouverte' },
    },
  },
  front: {
    tourne: 54, bassin: [0.02, 0.03, 0], hanches: [3, 0, 0], tronc: [9, -2, 0], tete: [4, 6, -4], jambes: PROF,
    bras: { A: { poing: [0.15, 0.30, -0.09], coude: [0.35, -0.35, 1], pouce: [0.1, -0.9, -0.2], main: [-0.1, 0.3, -0.95], epaule: [6, 14], doigts: 'ouverte' }, B: POCHE },
  },
  // Essoufflé, une main sur la poitrine ; le regard, lui, ne faiblit pas.
  souffle: {
    tourne: 52, bassin: [0, 0.06, 0], hanches: [9, 0, 0], tronc: [19, -2, 0], tete: [-14, 0, -13],
    bras: {
      A: { poing: [0.17, -0.17, -0.11], coude: [-0.1, -0.8, 0.9], pouce: [-0.3, 0.9, 0], main: [0.05, 0.3, -0.95], epaule: [6, 12], doigts: 'ouverte' },
      B: { poing: [0.16, -0.46, 0], coude: [-0.7, 0, 0.9], pouce: [-0.2, 0.2, -0.95], main: [0.3, -0.9, -0.1], epaule: [6, 8], doigts: 'ouverte' },
    },
    jambes: { A: { pied: [0.2, 0, 0.1], vers: 40, genou: [0.8, 0, 0.7] }, B: { pied: [-0.16, 0, -0.03], vers: 96, genou: [0, 0, 1] } },
  },
  // Le tableau noir est derrière lui : il écrit le dos tourné, puis fait face, la craie à la main.
  tableau: {
    tourne: -62, tronc: [2, 0, 0], tete: [-6, 0, 6], jambes: PROF, tient: { craie: 'B' }, trace: 'B',
    bras: { A: POCHE, B: { poing: [0.4, 0.16, 0.04], coude: [-0.15, -0.8, 0.75], pouce: [-0.3, 0.8, 0.3], main: [0.75, 0.6, 0], epaule: [10, 10], doigts: 'pince' } },
  },
  satisfait: {
    tourne: 78, tronc: [2, 0, 0], tete: [-4, 4, 6], jambes: PROF, tient: { craie: 'B' },
    bras: { A: POCHE, B: { poing: [0.25, -0.2, 0.02], coude: [-0.35, -0.85, 0.6], pouce: [-0.4, 0.7, 0.4], main: [0.5, 0.8, 0], epaule: [2, 2], doigts: 'pince' } },
  },
  // Le violon au menton : l'archet va et vient, d'un bout à l'autre du crin.
  violon: {
    tourne: 74, tronc: [2, 0, 0], tete: [10, 10, 16], jambes: PROF, tient: { violon: 'A', archet: 'B' }, vitesse: 5,
    bras: { A: MANCHE, B: { poing: [0.34, -0.04, -0.10], coude: [-0.1, -0.5, 0.95], pouce: [0.3, -0.3, -0.9], main: [0.75, -0.35, -0.55], epaule: [10, 4], doigts: 'pince' } },
  },
  violonTire: {
    tourne: 74, tronc: [3, 0, 2], tete: [11, 12, 16], jambes: PROF, tient: { violon: 'A', archet: 'B' }, vitesse: 5,
    bras: { A: MANCHE, B: { poing: [0.36, -0.30, 0.24], coude: [-0.3, -0.6, 0.8], pouce: [0.2, 0.1, -0.95], main: [0.85, -0.35, 0.1], epaule: [6, 0], doigts: 'pince' } },
  },
  violonSalut: {
    tourne: 78, tronc: [16, 0, 0], tete: [18, 0, 6], jambes: PROF, tient: { violonBaisse: 'A', archetBaisse: 'B' }, vitesse: 7,
    bras: {
      A: { poing: [0.06, -0.52, 0.16], coude: [-0.7, -0.1, 0.7], pouce: [0.8, 0.3, 0], main: [0.35, -0.9, 0.2], epaule: [2, 0], doigts: 'pince' },
      B: { poing: [0.02, -0.5, 0.2], coude: [-0.7, 0, 0.7], pouce: [0.8, 0.2, -0.3], main: [0.4, -0.8, 0.3], epaule: [0, 0], doigts: 'pince' },
    },
  },
  // Face à l'objectif.
  portrait: { tourne: 90, tronc: [5, 0, 0], tete: [-3, 0, 0], jambes: PROF, bras: deuxBras(POCHE) },
  langue: { tourne: 90, tronc: [8, 0, 0], tete: [-6, 8, 0], jambes: PROF, bras: deuxBras(POCHE), mimique: { langue: 1, sourcil: 1 } },

  // ---------- Charles Darwin ----------
  // Un peu voûté, une main sur la sacoche, l'autre en suspens : il regarde.
  naturaliste: {
    tourne: 44, tronc: [8, 0, -2], tete: [-2, 3, -18], jambes: PROF,
    bras: { A: { poing: [0.26, -0.27, 0.0], coude: [-0.45, -0.8, 0.6], pouce: [-0.1, 0.9, 0.35], main: [0.85, 0.3, -0.25], epaule: [4, 2], doigts: 'pince' }, B: SACOCHE },
  },
  // Un papillon se pose sur ses doigts.
  papillon: {
    tourne: 50, tronc: [5, 0, 0], tete: [4, 3, -6], jambes: PROF, vitesse: 7,
    bras: { A: { poing: [0.33, 0.0, 0.06], coude: [-0.2, -0.95, 0.45], pouce: [-0.45, 0.75, 0.3], main: [0.9, 0.35, 0.1], epaule: [6, 4], doigts: 'index' }, B: SACOCHE },
  },
  // Le carnet sur une paume, il écrit de l'autre main. `noteBis` : la main est au bout de la ligne.
  note: {
    tourne: 46, tronc: [9, 0, 0], tete: [22, 3, 0], jambes: PROF, tient: { carnetPaume: 'A' },
    bras: { A: CARNET, B: ecrit(0) },
  },
  noteBis: {
    tourne: 46, tronc: [9, 0, 0], tete: [22, 3, 4], jambes: PROF, tient: { carnetPaume: 'A' }, vitesse: 12,
    bras: { A: CARNET, B: ecrit(0.07) },
  },
  // Une feuille entre deux doigts, la loupe de l'autre main ; puis il se penche dessus.
  loupe: {
    tourne: 48, tronc: [8, 0, 0], tete: [14, 2, 0], jambes: PROF, tient: { feuille: 'A', loupe: 'B' },
    bras: {
      A: { poing: [0.30, -0.14, -0.10], coude: [-0.25, -0.85, 0.6], pouce: [-0.5, 0.5, 0.6], main: [0.45, 0.85, -0.1], epaule: [6, 2], doigts: 'pince' },
      B: { poing: [0.22, -0.16, -0.02], coude: [-0.3, -0.8, 0.8], pouce: [0.2, 0.95, 0.0], main: [0.7, 0.1, -0.7], epaule: [6, 2] },
    },
  },
  loupePres: {
    tourne: 48, tronc: [14, 0, 0], tete: [18, 0, 4], jambes: PROF, tient: { feuille: 'A', loupe: 'B' }, vitesse: 7, mimique: { sourcil: 0.5 },
    bras: {
      A: { poing: [0.31, -0.07, -0.10], coude: [-0.25, -0.85, 0.6], pouce: [-0.5, 0.5, 0.6], main: [0.45, 0.85, -0.1], epaule: [6, 4], doigts: 'pince' },
      B: { poing: [0.24, -0.07, -0.05], coude: [-0.3, -0.8, 0.8], pouce: [0.2, 0.95, 0.0], main: [0.7, 0.1, -0.7], epaule: [6, 4] },
    },
  },
  // Il range ce qu'il tenait dans la sacoche.
  rangeSac: {
    tourne: 50, tronc: [10, -5, 0], tete: [16, -4, 8], jambes: PROF,
    bras: {
      A: { poing: [0.20, -0.34, -0.06], coude: [-0.5, -0.6, 0.7], pouce: [0.2, 0.9, 0.2], main: [0.5, -0.4, -0.7], epaule: [4, 0], doigts: 'ouverte' },
      B: { poing: [0.05, -0.42, 0.13], coude: [-0.75, 0.15, 0.8], pouce: [0.75, 0.2, -0.5], main: [0.25, -0.92, 0.1], epaule: [2, 6], doigts: 'pince' },
    },
  },
  carnetFerme: {
    tourne: 30, bassin: [-0.02, 0.02, 0], tronc: [8, 0, 0], tete: [9, 0, 0], jambes: APPUIS, tient: { carnetOuvert: 'A' },
    bras: deuxBras({ poing: [0.28, -0.14, -0.1], coude: [-0.25, -0.75, 0.9], pouce: [0.1, 0.9, 0.2], main: [0.8, 0.35, -0.4], epaule: [6, 2], doigts: 'ouverte' }),
  },
  // Il le referme, d'une main sur l'autre.
  carnetClos: {
    tourne: 34, bassin: [-0.02, 0.02, 0], tronc: [6, 0, 0], tete: [12, 0, 0], jambes: APPUIS, tient: { carnet: 'B' },
    bras: deuxBras({ poing: [0.27, -0.16, -0.16], coude: [-0.25, -0.75, 0.9], pouce: [0.1, 0.9, 0.2], main: [0.8, 0.3, -0.5], epaule: [6, 2], doigts: 'ouverte' }),
  },
  carnetOuvert: {
    tourne: 24, bassin: [0.06, 0.04, 0], tronc: [12, 0, 0], tete: [-4, 0, 0], jambes: APPUIS, tient: { carnetOuvert: 'A' },
    bras: deuxBras({ poing: [0.47, -0.08, -0.04], coude: [-0.2, -0.75, 0.9], pouce: [0.1, 0.95, 0.2], main: [0.95, 0.2, -0.1], epaule: [12, 4], doigts: 'ouverte' }),
  },
  // Le grand livre, ouvert devant lui : les pages tournent toutes seules.
  livreGrand: {
    tourne: 34, bassin: [0.03, 0.03, 0], tronc: [4, 0, 0], tete: [6, 0, 0], jambes: APPUIS, tient: { carnetOuvert: 'A' }, vitesse: 9,
    bras: deuxBras({ poing: [0.44, 0.02, -0.02], coude: [-0.2, -0.8, 0.8], pouce: [0.1, 0.95, 0.25], main: [0.9, 0.35, -0.05], epaule: [10, 4], doigts: 'ouverte' }),
  },
  // Le sifflet aux lèvres, puis la main qui montre le chemin.
  siffle: {
    tourne: 36, tronc: [5, 0, 0], tete: [0, 0, -4], jambes: APPUIS, tient: { sifflet: 'B' },
    bras: {
      A: { poing: [0.20, -0.40, 0.06], coude: [-0.6, -0.4, 0.8], pouce: [0.3, 0.8, 0.1], main: [0.6, -0.6, -0.3], epaule: [2, 0], doigts: 'ouverte' },
      B: { poing: [0.19, 0.10, -0.17], coude: [0.15, -0.7, 0.9], pouce: [-0.7, 0.55, 0.1], main: [-0.15, 0.5, -0.85], epaule: [8, 8], doigts: 'pince' },
    },
  },
  envoie: {
    tourne: 32, bassin: [0.04, 0.03, 0], tronc: [10, 0, 0], tete: [-2, 0, -6], jambes: APPUIS, tient: { sifflet: 'B' },
    bras: {
      A: { poing: [0.56, -0.10, 0.08], coude: [-0.1, -0.9, 0.5], pouce: [-0.1, 0.95, 0.2], main: [0.97, -0.15, 0], epaule: [14, 2], doigts: 'index' },
      B: { poing: [0.17, -0.16, -0.08], coude: [-0.3, -0.7, 0.9], pouce: [-0.3, 0.9, 0.1], main: [0.3, 0.5, -0.75], epaule: [4, 2], doigts: 'pince' },
    },
  },
  longuevue: {
    tourne: 40, tronc: [1, 0, 0], tete: [-3, 0, -16], jambes: PROF, tient: { longuevueOeil: 'A' },
    bras: { A: { poing: [0.25, 0.225, -0.19], coude: [0.1, -0.9, 0.5], pouce: [-0.97, 0.05, 0.1], main: [0.05, 0.75, -0.65], epaule: [10, 8] }, B: SACOCHE },
  },
  // Un lorgnon, le temps d'une dernière ligne.
  lorgnon: {
    tourne: 54, tronc: [7, 0, 0], tete: [10, 0, 2], jambes: PROF, tient: { lorgnon: 'A', carnet: 'B' },
    bras: { A: { poing: [0.17, 0.12, -0.06], coude: [0.2, -0.75, 0.8], pouce: [-0.75, 0.3, -0.4], main: [-0.1, 0.9, -0.45], epaule: [6, 8], doigts: 'pince' }, B: SACOCHE },
  },
  // Assis sur un rocher : il écrit ; un pinson se pose sur sa main, et s'envole ; il referme son carnet.
  assisNote: { ...assis(52, [22, 2, 0]), tient: { carnetPaume: 'A' }, bras: { A: { ...CARNET, poing: [0.30, -0.24, -0.12] }, B: ecrit(0, -0.06) } },
  assisNoteBis: { ...assis(52, [22, 2, 4]), tient: { carnetPaume: 'A' }, vitesse: 12, bras: { A: { ...CARNET, poing: [0.30, -0.24, -0.12] }, B: ecrit(0.07, -0.06) } },
  assisPinson: {
    ...assis(58, [-6, 2, 4]), vitesse: 8,
    bras: { A: { poing: [0.34, 0.06, 0.10], coude: [-0.2, -0.95, 0.45], pouce: [-0.45, 0.75, 0.3], main: [0.9, 0.35, 0.1], epaule: [6, 6], doigts: 'index' }, B: SUR_LE_GENOU },
  },
  assisFerme: { ...assis(72, [0, 2, 8]), tient: { carnet: 'A' }, bras: { A: { poing: [0.30, -0.26, 0.0], coude: [-0.3, -0.7, 0.9], pouce: [-0.2, 0.9, 0.3], main: [0.75, 0.1, -0.6], epaule: [4, 2] }, B: SUR_LE_GENOU } },
  // Une main sur la carapace, à sa droite ; un sourire discret.
  carapace: {
    tourne: 66, tronc: [7, 9, 0], tete: [0, 2, 10], jambes: PROF, vitesse: 9,
    bras: { A: { poing: [0.16, -0.46, 0.28], coude: [-0.4, 0.1, 1], pouce: [-0.3, 0.2, -0.9], main: [0.55, -0.45, 0.65], epaule: [4, -4], doigts: 'ouverte' }, B: DERRIERE },
  },
  // À son bureau : il finit sa page, relève la tête, referme le grand livre et pose la main dessus.
  bureauEcrit: { ...assis(44, [24, 0, 0], 14), bras: { A: SUR_LE_BUREAU, B: { ...SUR_LE_BUREAU, poing: [0.46, -0.16, -0.18], doigts: 'pince' } } },
  bureauEcritBis: { ...assis(44, [24, 0, 4], 14), vitesse: 12, bras: { A: SUR_LE_BUREAU, B: { ...SUR_LE_BUREAU, poing: [0.48, -0.16, -0.10], doigts: 'pince' } } },
  bureauLit: { ...assis(50, [10, 0, 0], 8), vitesse: 9, bras: { A: SUR_LE_BUREAU, B: { ...SUR_LE_BUREAU, poing: [0.44, -0.16, -0.20] } } },
  bureauFerme: { ...assis(66, [-2, 2, 4], 4), vitesse: 9, bras: { A: { ...SUR_LE_BUREAU, poing: [0.36, -0.17, 0.03] }, B: { ...SUR_LE_BUREAU, poing: [0.34, -0.17, -0.26] } } },

  // ---------- Isaac Newton ----------
  // Droit, le menton haut, une main sur la canne, l'autre dans le dos.
  savantDroit: {
    tourne: 46, tronc: [-1, 0, -2], tete: [-5, 0, -14], jambes: POSE, tient: { canneAppui: 'B' },
    bras: { A: DERRIERE, B: A_LA_CANNE },
  },
  // Une pomme dans la main ; il la lance (elle est alors en l'air : gravitation.js), la rattrape, et l'observe.
  pommeMain: {
    tourne: 48, tronc: [0, 0, 0], tete: [13, 2, -4], jambes: POSE, tient: { pomme: 'A', canneAppui: 'B' }, vitesse: 16,
    bras: { A: { poing: [0.29, -0.19, 0.02], coude: [-0.4, -0.85, 0.5], pouce: [-0.1, 0.1, 1], main: [0.95, 0.12, 0.0], epaule: [6, 2], doigts: 'ouverte' }, B: A_LA_CANNE },
  },
  pommeLancee: {
    tourne: 48, tronc: [-1, 0, 0], tete: [-6, 2, -4], jambes: POSE, tient: { canneAppui: 'B' }, vitesse: 16,
    bras: { A: { poing: [0.29, -0.15, 0.02], coude: [-0.4, -0.85, 0.5], pouce: [-0.1, 0.1, 1], main: [0.9, 0.22, 0.0], epaule: [6, 4], doigts: 'ouverte' }, B: A_LA_CANNE },
  },
  pommeObserve: {
    tourne: 52, tronc: [0, 0, 0], tete: [2, 4, -6], jambes: POSE, tient: { pomme: 'A', canneAppui: 'B' }, vitesse: 10,
    bras: { A: { poing: [0.31, 0.06, 0.0], coude: [-0.15, -0.95, 0.4], pouce: [-0.6, 0.4, 0.6], main: [0.35, 0.9, 0.05], epaule: [6, 4] }, B: A_LA_CANNE },
  },
  // Un pendule à cinq sphères au bout des doigts (gravitation.js) ; de l'autre main, il écarte la première.
  penduleTient: {
    tourne: 50, tronc: [1, 0, 0], tete: [8, 2, 2], jambes: POSE,
    bras: { A: { poing: [0.34, 0.08, -0.06], coude: [-0.1, -0.9, 0.5], pouce: [-0.5, 0.1, 0.85], main: [0.85, -0.25, -0.35], epaule: [8, 6], doigts: 'pince' }, B: DERRIERE },
  },
  penduleLance: {
    tourne: 50, tronc: [3, 0, 0], tete: [10, 0, 4], jambes: POSE, vitesse: 14,
    bras: {
      A: { poing: [0.34, 0.08, -0.06], coude: [-0.1, -0.9, 0.5], pouce: [-0.5, 0.1, 0.85], main: [0.85, -0.25, -0.35], epaule: [8, 6], doigts: 'pince' },
      B: { poing: [0.33, -0.16, -0.06], coude: [-0.3, -0.7, 0.9], pouce: [0.1, 0.95, 0.1], main: [0.9, 0.1, -0.4], epaule: [8, 4], doigts: 'pince' },
    },
  },
  // Il resserre sa cravate d'une main.
  cravate: {
    tourne: 54, tronc: [1, 0, 0], tete: [-4, 4, -2], jambes: POSE, tient: { canneAppui: 'B' },
    bras: { A: { poing: [0.17, -0.02, -0.16], coude: [0.1, -0.8, 0.8], pouce: [-0.3, 0.9, 0.1], main: [-0.3, 0.45, -0.85], epaule: [6, 4], doigts: 'pince' }, B: A_LA_CANNE },
  },
  // Plus bas, appuyé des deux mains sur sa canne ; puis à bout de souffle.
  surLaCanne: {
    tourne: 48, bassin: [0.02, 0.02, 0], tronc: [13, 0, 0], tete: [-10, 2, -8], jambes: PROF, tient: { canneAppui: 'B' },
    bras: { A: { ...A_LA_CANNE, poing: [0.31, -0.39, -0.16] }, B: { ...A_LA_CANNE, poing: [0.30, -0.44, -0.14] } },
  },
  aBout: {
    tourne: 46, bassin: [0.02, 0.05, 0], tronc: [26, 0, 0], tete: [12, 3, -4], jambes: PROF, tient: { canneAppui: 'B' }, vitesse: 8,
    bras: { A: { ...A_LA_CANNE, poing: [0.34, -0.39, -0.16] }, B: { ...A_LA_CANNE, poing: [0.33, -0.42, -0.14] } },
  },
  // Assis au pied du pommier : il pense, regarde la pomme tombée, la ramasse, écrit ; il en sourit.
  assisPense: {
    ...assis(58, [8, 4, -8], 6), vitesse: 9,
    bras: { A: { poing: [0.21, -0.10, -0.12], coude: [0.3, -0.9, 0.4], pouce: [-0.5, 0.75, -0.1], main: [-0.35, 0.8, -0.45], epaule: [8, 2], doigts: 'menton' }, B: SUR_LE_GENOU },
  },
  assisRegarde: { ...assis(58, [22, 8, 20], 10), vitesse: 18, bras: { A: { ...SUR_LE_GENOU, poing: [0.34, -0.34, 0.06] }, B: SUR_LE_GENOU } },
  assisPomme: {
    ...assis(56, [10, 2, -2], 6), tient: { pomme: 'A' },
    bras: { A: { poing: [0.31, -0.06, 0.0], coude: [-0.2, -0.9, 0.5], pouce: [-0.5, 0.4, 0.7], main: [0.5, 0.8, 0.0], epaule: [6, 4] }, B: SUR_LE_GENOU },
  },
  assisEcrit: { ...assis(54, [22, 2, 0]), tient: { carnetPaume: 'A' }, bras: { A: { ...CARNET, poing: [0.30, -0.24, -0.12] }, B: ecrit(0, -0.06) } },
  assisEcritBis: { ...assis(54, [22, 2, 4]), tient: { carnetPaume: 'A' }, vitesse: 12, bras: { A: { ...CARNET, poing: [0.30, -0.24, -0.12] }, B: ecrit(0.07, -0.06) } },
  assisContent: { ...assis(74, [-3, 2, 6], 4), tient: { pomme: 'A' }, vitesse: 9, bras: { A: { poing: [0.30, -0.14, 0.04], coude: [-0.3, -0.8, 0.7], pouce: [-0.4, 0.3, 0.8], main: [0.6, 0.7, 0.1], epaule: [4, 2] }, B: SUR_LE_GENOU } },
  // Le prisme à bout de bras, droit devant ; puis levé dans la lumière.
  prismeTend: {
    tourne: 22, bassin: [0.03, 0.03, 0], tronc: [2, 0, 0], tete: [0, 0, 4], jambes: APPUIS, tient: { prisme: 'A' }, vitesse: 20,
    bras: { A: { poing: [0.56, 0.03, 0.02], coude: [-0.1, -0.9, 0.5], pouce: [-0.1, 0.95, 0.2], main: [0.98, 0.05, 0], epaule: [14, 4], doigts: 'pince' }, B: DERRIERE },
  },
  prismeLeve: {
    tourne: 62, tronc: [-3, 0, 0], tete: [-9, 4, -10], jambes: POSE, tient: { prisme: 'A', canneAppui: 'B' }, vitesse: 8,
    bras: { A: { poing: [0.34, 0.30, 0.14], coude: [0.0, -0.8, 0.7], pouce: [-0.6, 0.3, 0.6], main: [0.2, 0.97, 0.1], epaule: [8, 12], doigts: 'pince' }, B: A_LA_CANNE },
  },
  // La main levée, il fait tourner le monde ; il la referme, et tout retombe.
  orbiteLeve: {
    tourne: 58, tronc: [-5, 0, 0], tete: [-12, 2, -6], jambes: APPUIS, tient: { canneAppui: 'B' }, vitesse: 9,
    bras: { A: { poing: [0.26, 0.46, 0.18], coude: [-0.2, -0.3, 1], pouce: [-0.7, 0.1, -0.6], main: [0.1, 0.95, 0.25], epaule: [6, 18], doigts: 'ouverte' }, B: A_LA_CANNE },
  },
  orbiteLache: {
    tourne: 62, tronc: [1, 0, 0], tete: [-2, 2, -2], jambes: APPUIS, tient: { canneAppui: 'B' }, vitesse: 20,
    bras: { A: { poing: [0.27, 0.02, 0.10], coude: [-0.3, -0.8, 0.8], pouce: [-0.7, 0.6, 0.1], main: [0.1, 0.9, -0.3], epaule: [4, 4] }, B: A_LA_CANNE },
  },
  pommeTendue: {
    tourne: 30, bassin: [0.02, 0.02, 0], tronc: [0, 0, 0], tete: [4, 0, 0], jambes: APPUIS, tient: { pomme: 'A', canneAppui: 'B' },
    bras: { A: { poing: [0.52, 0.0, 0.02], coude: [-0.1, -0.9, 0.5], pouce: [-0.1, 0.1, 1], main: [0.97, 0.05, 0], epaule: [12, 2] }, B: A_LA_CANNE },
  },
  pommeLachee: {
    tourne: 30, bassin: [0.02, 0.02, 0], tronc: [2, 0, 0], tete: [16, 0, 0], jambes: APPUIS, tient: { canneAppui: 'B' }, vitesse: 26,
    bras: { A: { poing: [0.52, 0.03, 0.02], coude: [-0.1, -0.9, 0.5], pouce: [-0.1, 0.1, 1], main: [0.9, 0.2, 0], epaule: [12, 2], doigts: 'ouverte' }, B: A_LA_CANNE },
  },

  // « Hands on hips » : bien campé, les poings sur les hanches.
  hanches: {
    tourne: 70, tronc: [-6, 0, 0], tete: [-4, 0, 8],
    bras: deuxBras(SUR_LA_HANCHE),
    jambes: { A: { pied: [0.26, 0, 0.05], vers: 50, genou: [0.5, 0, 1] }, B: { pied: [-0.24, 0, -0.03], vers: 122, genou: [-0.4, 0, 1] } },
  },
};
