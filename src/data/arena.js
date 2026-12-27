// `y` est la hauteur du dessus de la plateforme, `x` son centre.
// type 'solide' : bloque de tous les côtés. type 'traversable' : on passe à travers par en dessous.
// Le décor 3D (forge/arenes.py) est fabriqué d'après ces mêmes mesures : tout changement se fait des deux côtés.
const LARGEUR = 34;
const traversables = (largeur, y, ...centres) => centres.map((x) => ({ x, y, largeur, epaisseur: 0.22, type: 'traversable' }));

export const ARENE = {
  id: 'trois',
  nom: 'Champ des ruines',
  // Ambiance : haut du ciel, horizon, herbe et lueur des pierres.
  ciel: 0x1d3a78,
  horizon: 0xe59a7a,
  sol: 0x6dbb4f,
  lueur: 0x6fe8ff,
  plateformes: [
    { x: 0, y: 0, largeur: LARGEUR, epaisseur: 1.2, type: 'solide' },
    ...traversables(3.4, 2.2, -12.75, -4.25, 4.25, 12.75),
    ...traversables(3, 4.2, -8.5, 0, 8.5),
  ],
  // Un combattant qui sort de ce rectangle est éjecté.
  limites: { gauche: -LARGEUR / 2 - 10, droite: LARGEUR / 2 + 10, bas: -9, haut: 13 },
  // Un emplacement par combattant.
  emplacements: [
    { depart: { x: -3.5, y: 0, sens: 1 }, reapparition: { x: -2.5, y: 7, sens: 1 } },
    { depart: { x: 3.5, y: 0, sens: -1 }, reapparition: { x: 2.5, y: 7, sens: -1 } },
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
      ...traversables(4.2, 2.4, -12.75, -4.25, 4.25, 12.75),
      ...traversables(4.2, 4.7, -8.5, 8.5),
    ],
  },
];
