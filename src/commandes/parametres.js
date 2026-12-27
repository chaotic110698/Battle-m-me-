// Réglages de la reconnaissance. Ce sont des valeurs de départ raisonnables, à ajuster :
// elles ne prétendent pas reproduire celles de SSBU. Durées en images (60 = 1 s).
export const PARAMETRES = {
  zoneMorte: 0.25, // en dessous, le stick est considéré au repos
  seuilCourse: 0.75, // au-delà : course ; en dessous : marche
  seuilDash: 0.8, // inclinaison à atteindre pour un geste « rapide »
  seuilNeutre: 0.35, // point de départ d'un geste rapide
  fenetreDash: 4, // images maximum entre le repos et le seuil de dash
  fenetreSmash: 6, // geste rapide puis □ : smash
  dureeDash: 14, // après le geste rapide, on « dashe » ; ensuite on court
  fenetreDashDance: 16, // entre deux dashs alternés ou répétés
  appuiCourt: 5, // saut relâché avant : petit saut
  fenetreCombinaison: 3, // deux appuis « simultanés »
  fenetreDoubleSaut: 8, // double saut immédiat
  fenetreRepetition: 24, // entre deux □ pour compter des coups répétés
  buffer: 6, // durée de mémorisation d'une commande impossible à exécuter
  fenetreTech: 12, // avant la collision
  fenetreBReverse: 5,
  techniquesAvancees: true,
  // Quand plusieurs actions sont possibles à la même image, la plus prioritaire gagne.
  priorites: { prise: 80, speciale: 70, attaque: 60, aerienne: 60, rebord: 55, releve: 55, defense: 50, saut: 40, deplacement: 10, avancee: 5 },
};
