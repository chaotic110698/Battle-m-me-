// Réglages généraux. Distances en mètres, vitesses en m/s, durées en images (60 par seconde).

export const IMAGES_PAR_SECONDE = 60;

export const PHYSIQUE = {
  gravite: 32,
  chuteMax: 18,
  vitesseCourse: 8.1,
  vitesseSprint: 12.6,
  demiTour: 7, // un coup de stick vers l'arrière plus bref que cela retourne sur place, sans avancer
  delaiDoubleImpulsion: 15, // images maximum entre les deux impulsions du sprint
  accelerationSol: 110,
  frictionSol: 80,
  // En l'air on se dirige presque comme au sol : freiner, repartir dans l'autre sens, viser une plateforme.
  accelerationAir: 105,
  frictionAir: 42,
  // Projeté par un coup, on lutte contre l'élan sans pouvoir l'annuler d'un geste.
  accelerationProjete: 35,
  frictionProjete: 8,
  vitesseSaut: 12.5,
  vitesseDoubleSaut: 11.5,
  nombreSauts: 2, // saut + double saut
  poids: 1, // plus lourd : les coups reçus envoient d'autant moins loin
  imagesDescente: 18, // temps pendant lequel on ignore la plateforme quittée
  memoireCommande: 6, // un appui un peu trop tôt reste valable ce temps-là
};

export const BOUCLIER = {
  coups: 3, // coups encaissés avant de se briser
  degats: 0.1, // part des dégâts qui passe
  recharge: 300, // images sans bouclier pour récupérer un coup
  etourdi: 180, // images sans défense après la brisure
  recul: 3,
};

// Roulade d'esquive : bouclier maintenu + une direction. Durées en images.
export const ROULADE = {
  preparation: 3,
  deplacement: 17,
  recuperation: 10,
  intangible: { debut: 4, duree: 12 }, // les coups passent à travers pendant ces images
  distance: 1.4, // mètres, soit deux largeurs de corps
};

export const SAISIE = {
  duree: 150, // images avant que la victime se libère d'elle-même
  parSecousse: 14, // images gagnées à chaque changement gauche/droite du joystick
};
export const CHARGE = { max: 90, bonus: 0.4 }; // charge complète : +40 % de dégâts et de force
// Spéciale qu'on oriente en gardant ✕ : degrés par image, et élan ajouté par une charge complète.
export const VISEE = { rotation: 14, elan: 0.3 };
// Pris au centre d'un trou noir : il fait mal à chaque battement ; se débattre raccourcit l'attente (images gagnées à
// chaque changement gauche/droite), et on est ensuite à l'abri d'une nouvelle capture pendant le `repit`.
export const CAPTIVITE = { battement: 8, parSecousse: 3, repit: 120 };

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
    haut: ['KeyW'],
    bas: ['KeyS'],
    saut: ['Space'],
    rapide: ['KeyJ'],
    puissante: ['KeyK'],
    speciale: ['KeyU'],
    saut2: ['KeyN'],
    marcher: ['ShiftLeft'], // incline le « stick » à moitié
    bouclier: ['KeyL'],
    sprint: ['KeyE'],
    saisie: ['KeyI'],
    // Les flèches remplacent le joystick droit (smash et projections).
    smashGauche: ['ArrowLeft'],
    smashDroite: ['ArrowRight'],
    smashHaut: ['ArrowUp'],
    smashBas: ['ArrowDown'],
  },
  // joueur2 : à remplir le jour où le 2e joueur sera développé.
  generales: {
    reinitialiser: ['KeyR'],
    zones: ['KeyH'],
  },
};

// Boutons de la disposition standard de la Gamepad API, désignés par leur place : noms PS5 en commentaire, les autres
// dans src/data/manettes.js. Le joystick droit (axes 2 et 3) sert aux smash et aux projections.
export const MANETTE = {
  rapide: [1], // Rond, à droite : attaque normale
  speciale: [0], // Croix, en bas : attaque spéciale
  saut: [2], // Carré, à gauche
  saut2: [3], // Triangle, en haut
  saisie: [4], // L1
  puissante: [5], // R1 : coups de pied
  bouclier: [6, 7], // L2, R2
  sprint: [10], // L3 : le stick gauche, enfoncé
  reinitialiser: [8], // Create
  // Menus et pause : boutons fixes, voir src/ui/navigation.js.
  haut: [12],
  gauche: [14],
  droite: [15],
  bas: [13],
  zoneMorte: 0.25,
  seuilBas: 0.6,
  seuilSmash: 0.55,
};
