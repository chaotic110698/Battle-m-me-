// `y` est la hauteur du dessus de la plateforme, `x` son centre.
// type 'solide' : bloque de tous les côtés. type 'traversable' : on passe à travers par en dessous.
export const ARENE = {
  id: 'trois',
  nom: 'Les trois perchoirs',
  ciel: 0x1b2140,
  sol: 0x6fd6b0,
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
  { ...ARENE, id: 'plate', nom: 'Terrain nu', ciel: 0x2a1436, sol: 0xff5fa2, plateformes: [principale] },
  {
    ...ARENE,
    id: 'duo',
    nom: 'Double pont',
    ciel: 0x0f2b33,
    sol: 0xf7b73f,
    plateformes: [
      principale,
      { x: -3.6, y: 2.4, largeur: 4.2, epaisseur: 0.22, type: 'traversable' },
      { x: 3.6, y: 2.4, largeur: 4.2, epaisseur: 0.22, type: 'traversable' },
    ],
  },
];
