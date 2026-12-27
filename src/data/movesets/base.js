// Attaques de test. Ce fichier ne contient que des données : modifiez-le librement.
//
// duree       : en images (60 = 1 seconde). La zone ne frappe que pendant `active`.
// degats      : pourcentage ajouté à la cible.
// zone        : cercle de frappe. x = devant le combattant, y = au-dessus de ses pieds.
// ejection    : angle en degrés (0 = vers l'avant, 90 = vers le haut) ;
//               force en m/s = base + croissance × pourcentage de la cible après le coup.
// arretImpact : images de gel à l'impact, pour les deux combattants.
// secousse    : amplitude de la secousse de caméra.
// animation   : nom d'une animation de src/data/animations.js.

export const MOVESET_BASE = {
  rapide: {
    nom: 'Coup rapide',
    animation: 'coupDePoing',
    duree: { preparation: 4, active: 3, recuperation: 9 },
    degats: 4,
    zone: { x: 0.9, y: 1.2, rayon: 0.45 },
    ejection: { angle: 40, base: 4, croissance: 0.08 },
    arretImpact: 4,
    secousse: 0.08,
  },
  puissante: {
    nom: 'Coup puissant',
    animation: 'coupDePied',
    duree: { preparation: 14, active: 4, recuperation: 24 },
    degats: 15,
    zone: { x: 1.0, y: 1.0, rayon: 0.6 },
    ejection: { angle: 40, base: 7, croissance: 0.09 },
    arretImpact: 10,
    secousse: 0.35,
  },
};
