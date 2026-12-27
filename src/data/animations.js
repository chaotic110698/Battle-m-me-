// Poses du squelette, en degrés. Une valeur absente vaut 0.
// buste    : positif = penché en avant          tete   : positif = menton baissé
// epauleG/D, hancheG/D : positif = vers l'avant
// coudeG/D, genouG/D   : positif = plié          bassin : décalage vertical en mètres
//
// G = côté éloigné de la caméra quand le combattant regarde à droite, D = côté proche.

export const ANIMATIONS = {
  repos: {
    type: 'cycle',
    periode: 90, // images
    poses: [
      { buste: 4, epauleG: 15, coudeG: 35, epauleD: -10, coudeD: 30, hancheG: 8, genouG: 8, hancheD: -8, genouD: 6 },
      { buste: 6, epauleG: 18, coudeG: 42, epauleD: -13, coudeD: 36, hancheG: 10, genouG: 14, hancheD: -10, genouD: 12, bassin: -0.03 },
    ],
  },
  course: {
    type: 'cycle',
    periode: 30,
    poses: [
      { buste: 16, epauleG: 55, coudeG: 80, epauleD: -50, coudeD: 70, hancheG: -35, genouG: 70, hancheD: 45, genouD: 25, bassin: 0.02 },
      { buste: 16, epauleG: -50, coudeG: 70, epauleD: 55, coudeD: 80, hancheG: 45, genouG: 25, hancheD: -35, genouD: 70, bassin: 0.02 },
    ],
  },
  saut: {
    type: 'pose',
    pose: { buste: 6, tete: -10, epauleG: 130, coudeG: 30, epauleD: -35, coudeD: 40, hancheG: 55, genouG: 90, hancheD: -10, genouD: 45 },
  },
  chute: {
    type: 'pose',
    pose: { buste: 2, tete: 8, epauleG: 100, coudeG: 20, epauleD: -90, coudeD: 20, hancheG: 25, genouG: 35, hancheD: -20, genouD: 30 },
  },
  touche: {
    type: 'pose',
    pose: { buste: -28, tete: -25, epauleG: -60, coudeG: 30, epauleD: 120, coudeD: 40, hancheG: 50, genouG: 40, hancheD: 20, genouD: 60 },
  },

  // Animations d'attaque : une pose par phase.
  coupDePoing: {
    type: 'attaque',
    preparation: { buste: -4, epauleD: -45, coudeD: 110, epauleG: 40, coudeG: 90, hancheG: 20, genouG: 20, hancheD: -20, genouD: 15 },
    active: { buste: 18, epauleD: 92, coudeD: 0, epauleG: -35, coudeG: 100, hancheG: 30, genouG: 30, hancheD: -28, genouD: 10 },
    recuperation: { buste: 10, epauleD: 55, coudeD: 60, epauleG: 0, coudeG: 80, hancheG: 18, genouG: 20, hancheD: -16, genouD: 12 },
  },
  coupDePied: {
    type: 'attaque',
    preparation: { buste: 18, epauleG: 70, coudeG: 60, epauleD: -60, coudeD: 60, hancheG: 5, genouG: 30, hancheD: -45, genouD: 120, bassin: -0.08 },
    active: { buste: -30, epauleG: 45, coudeG: 30, epauleD: -85, coudeD: 25, hancheG: -12, genouG: 8, hancheD: 98, genouD: 0 },
    recuperation: { buste: -8, epauleG: 25, coudeG: 45, epauleD: -30, coudeD: 40, hancheG: 0, genouG: 15, hancheD: 40, genouD: 50 },
  },
};
