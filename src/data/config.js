// Réglages généraux. Distances en mètres, vitesses en m/s, durées en images (60 par seconde).

export const IMAGES_PAR_SECONDE = 60;

export const PHYSIQUE = {
  gravite: 32,
  chuteMax: 18,
  vitesseCourse: 7.5,
  accelerationSol: 70,
  frictionSol: 60,
  accelerationAir: 35,
  frictionAir: 8,
  vitesseSaut: 12.5,
  vitesseDoubleSaut: 11.5,
  nombreSauts: 2, // saut + double saut
  imagesDescente: 18, // temps pendant lequel on ignore la plateforme quittée
  memoireCommande: 6, // un appui un peu trop tôt reste valable ce temps-là
};

// Gabarit de la zone vulnérable d'un combattant (une capsule verticale).
export const CORPS = { hauteur: 1.8, rayon: 0.35 };

export const COMBAT = {
  imagesEtourdissementParForce: 2.2, // durée d'étourdissement = force × cette valeur
  freinAirEjection: 4, // ralentissement horizontal pendant une éjection
  imagesAvantReapparition: 45,
  imagesInvincibilite: 90,
  pourcentageMax: 999,
};

// Touches désignées par leur position physique (event.code).
// Sur un clavier AZERTY : KeyA = Q, KeyW = Z.
export const TOUCHES = {
  joueur1: {
    gauche: ['KeyA'],
    droite: ['KeyD'],
    bas: ['KeyS'],
    saut: ['Space', 'KeyW'],
    rapide: ['KeyJ'],
    puissante: ['KeyK'],
  },
  // joueur2 : à remplir le jour où le 2e joueur sera développé.
  generales: {
    reinitialiser: ['KeyR'],
    zones: ['KeyH'],
  },
};

// Boutons de la disposition standard de la Gamepad API.
export const MANETTE = {
  saut: [0], // A
  rapide: [2], // X
  puissante: [1, 3], // B, Y
  reinitialiser: [8], // Select / View
  // Menus et pause : boutons fixes, voir src/ui/navigation.js.
  gauche: [14],
  droite: [15],
  bas: [13],
  zoneMorte: 0.25,
  seuilBas: 0.6,
};
