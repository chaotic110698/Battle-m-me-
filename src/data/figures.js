// Poses en volume, tournées vers la caméra : celles d'un culturiste. Elles s'ajoutent à la pose du jeu
// (src/render/posture.js) et ne changent rien aux coups : la physique et les zones de frappe les ignorent.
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
// jambes  : `pied` : [vers l'avant de l'image, hauteur, vers la caméra] sous le bassin ; `vers` : 0 = les orteils
//           pointent vers l'avant, 90 = vers la caméra ; `pointe` : degrés, positif = orteils levés ; `genou` : direction.

// Formes des mains : noms des déformations du modèle (forge/gigachad.py). Sans elles, le poing reste fermé.
export const DOIGTS = ['index', 'menton'];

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

  // « Hands on hips » : bien campé, les poings sur les hanches.
  hanches: {
    tourne: 70, tronc: [-6, 0, 0], tete: [-4, 0, 8],
    bras: deuxBras(SUR_LA_HANCHE),
    jambes: { A: { pied: [0.26, 0, 0.05], vers: 50, genou: [0.5, 0, 1] }, B: { pied: [-0.24, 0, -0.03], vers: 122, genou: [-0.4, 0, 1] } },
  },
};
