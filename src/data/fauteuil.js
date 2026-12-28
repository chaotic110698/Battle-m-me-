// Dimensions du fauteuil de Stephen Hawking et de ses deux bras robotiques, en mètres : x vers l'avant, y vers le haut,
// z vers l'extérieur du côté du bras. Partagées par les coups, le rendu (src/render/fauteuil.js) et la forge (forge/hawking.py).
export const BRAS_ROBOT = {
  epaule: [-0.36, 1.0, 0.25], // la tourelle, à l'arrière du dossier
  haut: 0.7, // de l'épaule au coude
  avant: 0.7, // du coude au poignet, vérins rentrés
  pince: 0.17, // du poignet au creux de la pince
  rallonge: 1.1, // ce qu'ajoutent les deux étages du bras télescopique
};

// Jusqu'où va une pince posée en (x, y, z), l'épaule restant en place. Au-delà, le coup promettrait une portée impossible.
export const PORTEE_ROBOT = BRAS_ROBOT.haut + BRAS_ROBOT.avant + BRAS_ROBOT.pince + BRAS_ROBOT.rallonge;
export const distanceEpaule = (x, y, z = BRAS_ROBOT.epaule[2]) => Math.hypot(x - BRAS_ROBOT.epaule[0], y - BRAS_ROBOT.epaule[1], z - BRAS_ROBOT.epaule[2]);
