// `y` est la hauteur du dessus de la plateforme, `x` son centre.
// type 'solide' : bloque de tous les côtés. type 'traversable' : on passe à travers par en dessous.
export const ARENE = {
  id: 'trois',
  nom: 'Champ des ruines',
  // Ambiance : haut du ciel, horizon, herbe et lueur des pierres.
  ciel: 0x1d3a78,
  horizon: 0xe59a7a,
  sol: 0x6dbb4f,
  lueur: 0x6fe8ff,
  plateformes: [
    { x: 0, y: 0, largeur: 16, epaisseur: 1.2, type: 'solide' },
    { x: -4.3, y: 2.2, largeur: 3.4, epaisseur: 0.22, type: 'traversable' },
    { x: 4.3, y: 2.2, largeur: 3.4, epaisseur: 0.22, type: 'traversable' },
    { x: 0, y: 4.2, largeur: 3, epaisseur: 0.22, type: 'traversable' },
  ],
  // Un combattant qui sort de ce rectangle est éjecté.
  limites: { gauche: -17, droite: 17, bas: -9, haut: 13 },
  // Un emplacement par combattant.
  emplacements: [
    { depart: { x: -2.5, y: 0, sens: 1 }, reapparition: { x: 0, y: 7, sens: 1 } },
    { depart: { x: 2, y: 0, sens: -1 }, reapparition: { x: 2, y: 0, sens: -1 } },
  ],
};

// Variantes : mêmes limites et mêmes emplacements, plateformes différentes.
const [principale] = ARENE.plateformes;

export const ARENES = [
  ARENE,
  { ...ARENE, id: 'plate', nom: 'Terrain nu', ciel: 0x1c1038, horizon: 0xb8486f, sol: 0x8a7fd0, lueur: 0xff7ad0, plateformes: [principale] },
  {
    ...ARENE,
    id: 'duo',
    nom: 'Double pont',
    ciel: 0x0b2436,
    horizon: 0x4fae9e,
    sol: 0xd9a441,
    lueur: 0xffd36b,
    plateformes: [
      principale,
      { x: -3.6, y: 2.4, largeur: 4.2, epaisseur: 0.22, type: 'traversable' },
      { x: 3.6, y: 2.4, largeur: 4.2, epaisseur: 0.22, type: 'traversable' },
    ],
  },
];
