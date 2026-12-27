// `y` est la hauteur du dessus de la plateforme, `x` son centre.
// type 'solide' : bloque de tous les côtés. type 'traversable' : on passe à travers par en dessous.
export const ARENE = {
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
