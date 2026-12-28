// Poses du squelette, en degrés. Une valeur absente vaut 0.
// buste    : positif = penché en avant          tete   : positif = menton baissé
// epauleG/D, hancheG/D : positif = vers l'avant
// coudeG/D, genouG/D   : positif = plié          bassin : décalage vertical en mètres
// torsion : épaules tournées (positif = côté D en avant)
// poignet : angle d'une arme par rapport à l'avant-bras (0 = dans le prolongement)
// membre : extrémité qui laisse une traînée (gantG, gantD, botteG, botteD)
// avance : bassin porté vers l'avant (m)         bascule : tout le corps penche (salto)
// mainG/D : 0 = poing fermé, 1 = main ouverte     paumeG/D : paume relevée vers l'avant
// Une animation d'attaque peut aussi faire `tour` (toupie) ou `salto` degrés en frappant.
// `victoire` : suite de poses datées, [image, pose], jouée par le gagnant à la fin du combat ; un moveset peut en proposer
// plusieurs (`victoires`, une liste de noms), tirées au sort. `entree`, s'il y en a une : la même chose pendant le décompte.
// Ces mises en scène ont aussi, au choix : `sons` [[image, nom], …] ; `apparait` : image avant laquelle on ne le voit pas ;
// `tourne` [[image, degrés], …] : 0 = de profil, 90 = face à la caméra ; `sourire`, de 0 à 1 ; `foudre` (src/render/electricite.js) ;
// `phenomene` (src/render/phenomenes.js) ; `photo` [image, durée] : tout se fige, comme une photographie ; `plan` : la caméra
// s'approche pendant `avance` et repart pendant `recule` ([de, à]), à `distance` m et en visant `hauteur` m ; son `cote` laisse voir
// un décor à droite du gagnant.
// Toute animation peut montrer une pose en volume (src/data/figures.js) : `figure` la garde du début à la fin,
// `figures` les date, [[image, nom], …], et recommence au bout de `periodeFigures` images.
// `actives` : plusieurs poses de frappe, une toutes les `alterne` images. `tient` : ce qu'il a en main, { tenue: 'G' ou 'D' }.
// `selonDegats` : ce qui change dans son attente ou sa marche quand il fatigue, [{ des: pourcentage, figures, souffle, voute }].
//
// G = côté éloigné de la caméra quand le combattant regarde à droite, D = côté proche.

import { ancrer } from './squelette.js';

// Un corps projeté n'a pas de pose : il est emporté (src/render/souplesse.js). Voici ce qui le guide.
// Coup reçu : le corps se plie autour de l'endroit touché. Le combattant fait face à celui qui le frappe.
export const REACTIONS = {
  tete: { buste: -26, tete: -40, torsion: -16, avance: -0.05, epauleG: 34, coudeG: 62, epauleD: -20, coudeD: 50, hancheG: 26, genouG: 30, hancheD: -12, genouD: 34, poignet: 20 },
  ventre: { buste: 44, tete: 26, avance: -0.16, epauleG: 96, coudeG: 34, epauleD: 76, coudeD: 42, hancheG: 58, genouG: 46, hancheD: 40, genouD: 38, poignet: 20 },
  jambes: { buste: 32, tete: -16, epauleG: 108, coudeG: 30, epauleD: 66, coudeD: 44, hancheG: -24, genouG: 60, hancheD: -38, genouD: 40, poignet: 20 },
};
// Sans force, dans les airs ; étendu au sol, sur le dos ou sur le ventre ; puis ramassé sur soi pour se relever.
export const RELACHE = { buste: 6, tete: 4, epauleG: 40, coudeG: 32, epauleD: 14, coudeD: 24, hancheG: 26, genouG: 38, hancheD: 8, genouD: 22, poignet: 10 };
export const COUCHE = {
  dos: { buste: 2, tete: 10, torsion: 8, epauleG: 96, coudeG: 26, epauleD: 34, coudeD: 48, hancheG: 44, genouG: 82, hancheD: 6, genouD: 12, poignet: 0 },
  ventre: { buste: 2, tete: -4, torsion: 10, epauleG: 70, coudeG: 40, epauleD: 8, coudeD: 16, hancheG: 24, genouG: 30, hancheD: 2, genouD: 8, poignet: 0 },
};
export const GROUPE = { buste: 48, tete: 14, epauleG: 34, coudeG: 58, epauleD: 48, coudeD: 66, hancheG: 114, genouG: 124, hancheD: 90, genouD: 126, poignet: 30 };

export const ANIMATIONS = {
  repos: {
    type: 'cycle',
    periode: 72, // images
    poses: [
      { buste: 8, epauleG: 35, coudeG: 85, epauleD: 15, coudeD: 100, hancheG: 22, genouG: 30, hancheD: -16, genouD: 18, bassin: -0.04 },
      { buste: 11, tete: -3, torsion: 4, epauleG: 38, coudeG: 94, epauleD: 12, coudeD: 110, hancheG: 27, genouG: 42, hancheD: -19, genouD: 30, bassin: -0.09 },
    ],
  },
  course: {
    type: 'cycle',
    periode: 32,
    poses: [
      { buste: 16, tete: -8, torsion: -14, epauleG: 60, coudeG: 85, epauleD: -60, coudeD: 60, hancheG: -40, genouG: 45, hancheD: 50, genouD: 20, bassin: -0.05 },
      { buste: 16, tete: -8, torsion: 0, epauleG: 10, coudeG: 80, epauleD: -5, coudeD: 80, hancheG: 30, genouG: 120, hancheD: -5, genouD: 15, bassin: 0.07 },
      { buste: 16, tete: -8, torsion: 14, epauleG: -60, coudeG: 60, epauleD: 60, coudeD: 85, hancheG: 50, genouG: 20, hancheD: -40, genouD: 45, bassin: -0.05 },
      { buste: 16, tete: -8, torsion: 0, epauleG: -5, coudeG: 80, epauleD: 10, coudeD: 80, hancheG: -5, genouG: 15, hancheD: 30, genouD: 120, bassin: 0.07 },
    ],
  },
  sprint: {
    type: 'cycle',
    periode: 24,
    poses: [
      { buste: 36, tete: -18, torsion: -14, epauleG: 95, coudeG: 85, epauleD: -95, coudeD: 60, hancheG: -62, genouG: 45, hancheD: 72, genouD: 20, bassin: -0.05 },
      { buste: 36, tete: -18, torsion: 0, epauleG: 10, coudeG: 80, epauleD: -5, coudeD: 80, hancheG: 30, genouG: 120, hancheD: -5, genouD: 15, bassin: 0.07 },
      { buste: 36, tete: -18, torsion: 14, epauleG: -95, coudeG: 60, epauleD: 95, coudeD: 85, hancheG: 72, genouG: 20, hancheD: -62, genouD: 45, bassin: -0.05 },
      { buste: 36, tete: -18, torsion: 0, epauleG: -5, coudeG: 80, epauleD: 10, coudeD: 80, hancheG: -5, genouG: 15, hancheD: 30, genouD: 120, bassin: 0.07 },
    ],
  },
  saut: {
    type: 'pose',
    pose: { buste: 6, tete: -10, epauleG: 130, coudeG: 30, epauleD: -35, coudeD: 40, hancheG: 55, genouG: 90, hancheD: -10, genouD: 45 },
  },
  // `touche`, `culbute` et `aterre` n'ont pas de pose : le corps est emporté (voir plus haut).
  chute: {
    type: 'pose',
    pose: { buste: 2, tete: 8, epauleG: 100, coudeG: 20, epauleD: -90, coudeD: 20, hancheG: 25, genouG: 35, hancheD: -20, genouD: 30 },
  },
  garde: {
    type: 'pose',
    pose: { buste: 12, tete: 10, epauleG: 70, coudeG: 110, epauleD: 60, coudeD: 120, hancheG: 30, genouG: 40, hancheD: -20, genouD: 35, bassin: -0.1 },
  },
  // Roulade : flexion vers l'avant, puis corps groupé en boule.
  rouladeElan: {
    type: 'pose',
    pose: { buste: 38, tete: 10, epauleG: 45, coudeG: 80, epauleD: 30, coudeD: 90, hancheG: 55, genouG: 85, hancheD: -5, genouD: 75, bassin: -0.26 },
  },
  rouladeBoule: {
    type: 'pose',
    pose: { buste: 75, tete: 35, epauleG: 75, coudeG: 105, epauleD: 65, coudeD: 115, hancheG: 115, genouG: 140, hancheD: 100, genouD: 135 },
  },
  porte: {
    type: 'pose',
    pose: { buste: 8, epauleG: 80, coudeG: 25, epauleD: 95, coudeD: 15, hancheG: 25, genouG: 25, hancheD: -25, genouD: 15 },
  },
  // Un bras tient, l'autre frappe.
  coupEnSaisie: {
    type: 'pose',
    pose: { buste: 24, torsion: 22, epauleG: 85, coudeG: 25, epauleD: 95, coudeD: 0, hancheG: 25, genouG: 25, hancheD: -28, genouD: 12 },
  },
  tenu: {
    type: 'pose',
    pose: { buste: -15, tete: -15, epauleG: -25, coudeG: 20, epauleD: -35, coudeD: 15, hancheG: 15, genouG: 30, hancheD: -5, genouD: 45, bassin: 0.12 },
  },
  // Pris au centre d'un trou noir : il flotte, bras et jambes à l'abandon.
  captif: {
    type: 'cycle',
    periode: 62,
    poses: [
      { bascule: -16, buste: -20, tete: -22, torsion: -12, epauleG: 142, coudeG: 30, epauleD: -58, coudeD: 40, hancheG: 52, genouG: 74, hancheD: 4, genouD: 52 },
      { bascule: 12, buste: 14, tete: 10, torsion: 14, epauleG: 84, coudeG: 52, epauleD: 62, coudeD: 34, hancheG: 12, genouG: 46, hancheD: 44, genouD: 80 },
    ],
  },
  // Électrocuté : tous les muscles se crispent, et il tremble.
  electrise: {
    type: 'cycle',
    periode: 7,
    poses: [
      { buste: -14, tete: -26, torsion: -7, epauleG: 62, coudeG: 84, epauleD: -26, coudeD: 74, hancheG: 20, genouG: 22, hancheD: -14, genouD: 20, bassin: 0 },
      { buste: -6, tete: -14, torsion: 7, epauleG: 48, coudeG: 104, epauleD: -12, coudeD: 96, hancheG: 26, genouG: 34, hancheD: -20, genouD: 32, bassin: 0 },
    ],
  },
  etourdi: {
    type: 'cycle',
    periode: 50,
    poses: [
      { buste: 22, tete: 20, epauleG: 5, epauleD: -5, hancheG: 10, genouG: 30, hancheD: -10, genouD: 30, bassin: -0.08 },
      { buste: -12, tete: -15, epauleG: -15, epauleD: 15, hancheG: 10, genouG: 30, hancheD: -10, genouD: 30, bassin: -0.08 },
    ],
  },

  // Mécaniques facultatives : accroupi, esquives, rebord, mise au sol, chute libre.
  // hauteur : décale tout le corps verticalement, sans plier les jambes.
  accroupi: {
    type: 'pose',
    pose: { buste: 26, tete: -8, epauleG: 45, coudeG: 80, epauleD: 30, coudeD: 90, hancheG: 82, genouG: 124, hancheD: 4, genouD: 116, bassin: -0.44 },
  },
  esquive: {
    type: 'pose',
    pose: { buste: -30, tete: 16, torsion: -30, avance: -0.2, epauleG: 60, coudeG: 90, epauleD: 40, coudeD: 100, hancheG: 26, genouG: 50, hancheD: -20, genouD: 52, bassin: -0.16 },
  },
  esquiveAir: {
    type: 'pose',
    pose: { buste: 28, tete: 20, epauleG: 80, coudeG: 125, epauleD: 70, coudeD: 128, hancheG: 85, genouG: 120, hancheD: 60, genouD: 110 },
  },
  rebord: {
    type: 'pose',
    pose: { buste: 4, tete: -22, epauleG: 172, coudeG: 6, epauleD: 166, coudeD: 10, hancheG: 12, genouG: 34, hancheD: -4, genouD: 22 },
  },
  monteeRebord: {
    type: 'pose',
    pose: { buste: 34, tete: -20, epauleG: 60, coudeG: 50, epauleD: 50, coudeD: 60, hancheG: 96, genouG: 118, hancheD: 10, genouD: 60 },
  },
  // Réception d'une grande hauteur : un genou près du sol, une main par terre, l'autre bras lancé en arrière.
  reception: {
    type: 'pose',
    pose: { buste: 60, tete: -40, torsion: 8, epauleG: -58, coudeG: 26, epauleD: 72, coudeD: 5, hancheG: 101, genouG: 121, hancheD: -40, genouD: 40, bassin: -0.48 },
  },
  chuteLibre: {
    type: 'pose',
    pose: { buste: -8, tete: 16, epauleG: 130, coudeG: 24, epauleD: -120, coudeD: 24, hancheG: 24, genouG: 40, hancheD: 2, genouD: 52 },
  },

  // Deux directs dans le vide, puis le poing vers le ciel, l'autre sur la hanche.
  victoire: {
    type: 'suite',
    poses: [
      [0, ancrer({ buste: 10, epauleG: 40, coudeG: 96, epauleD: 14, coudeD: 108, hancheG: 24, genouG: 34, hancheD: -18, genouD: 22 })],
      [10, ancrer({ torsion: -30, buste: 16, avance: 0.1, epauleG: 92, coudeG: 0, epauleD: 10, coudeD: 118, hancheG: 34, genouG: 38, hancheD: -24, genouD: 14 })],
      [22, ancrer({ torsion: 32, buste: 18, avance: 0.12, epauleG: 24, coudeG: 116, epauleD: 92, coudeD: 0, hancheG: 34, genouG: 38, hancheD: -24, genouD: 14 })],
      [38, ancrer({ torsion: -16, buste: 34, tete: 12, descente: 0.2, epauleG: 20, coudeG: 90, epauleD: -34, coudeD: 92, hancheG: 34, genouG: 40, hancheD: -22, genouD: 40 })],
      [52, ancrer({ torsion: 20, buste: -9, tete: -12, epauleG: -34, coudeG: 84, epauleD: 174, coudeD: 6, hancheG: 13, genouG: 4, hancheD: -13, genouD: 5 })],
    ],
  },

  // Animations d'attaque : une pose par phase.
  directDroit: {
    type: 'attaque',
    membre: 'gantD',
    preparation: { torsion: -28, buste: -4, epauleD: -45, coudeD: 115, epauleG: 45, coudeG: 100, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
    active: { torsion: 34, buste: 22, avance: 0.3, epauleD: 90, coudeD: 0, epauleG: 20, coudeG: 120, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
    recuperation: { torsion: 15, buste: 10, avance: 0.1, epauleD: 55, coudeD: 70, epauleG: 30, coudeG: 100, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
  },
  directGauche: {
    type: 'attaque',
    membre: 'gantG',
    preparation: { torsion: 28, buste: 8, epauleG: -45, coudeG: 115, epauleD: 45, coudeD: 100, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
    active: { torsion: -34, buste: 24, avance: 0.32, epauleG: 90, coudeG: 0, epauleD: 15, coudeD: 120, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
    recuperation: { torsion: -15, buste: 10, avance: 0.1, epauleG: 55, coudeG: 70, epauleD: 30, coudeD: 100, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
  },
  uppercut: {
    type: 'attaque',
    membre: 'gantD',
    preparation: { torsion: -30, buste: 30, bassin: -0.28, epauleD: -30, coudeD: 70, epauleG: 40, coudeG: 100, hancheG: 55, genouG: 80, hancheD: -20, genouD: 70 },
    active: { torsion: 32, buste: -14, tete: -15, avance: 0.25, bassin: 0.18, epauleD: 160, coudeD: 25, epauleG: -30, coudeG: 90, hancheG: 20, genouG: 10, hancheD: -20, genouD: 20 },
    recuperation: { torsion: 12, buste: -4, epauleD: 120, coudeD: 60, epauleG: 10, coudeG: 80, hancheG: 25, genouG: 30, hancheD: -10, genouD: 20 },
  },
  piedDroit: {
    type: 'attaque',
    membre: 'botteD',
    preparation: { torsion: -20, buste: 5, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 45, genouD: 110, genouG: 15, bassin: -0.04 },
    active: { torsion: 26, buste: -22, avance: 0.18, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 90, genouD: 0, hancheG: -12, genouG: 8 },
    recuperation: { buste: -8, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 45, genouD: 60 },
  },
  piedGauche: {
    type: 'attaque',
    membre: 'botteG',
    preparation: { torsion: 20, buste: 5, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheG: 45, genouG: 110, genouD: 15, bassin: -0.04 },
    active: { torsion: -26, buste: -28, avance: 0.18, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheG: 102, genouG: 0, hancheD: -12, genouD: 8 },
    recuperation: { buste: -8, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheG: 45, genouG: 60 },
  },
  piedRetourne: {
    type: 'attaque',
    membre: 'botteD',
    tour: 360,
    preparation: { torsion: -25, buste: 12, epauleG: 80, coudeG: 60, epauleD: 40, coudeD: 80, hancheD: 20, genouD: 90, genouG: 30, bassin: -0.1 },
    active: { torsion: 20, buste: -40, avance: 0.15, bassin: 0.12, epauleG: 90, coudeG: 30, epauleD: -90, coudeD: 20, hancheD: 110, genouD: 0, hancheG: -10, genouG: 10 },
    recuperation: { buste: -10, epauleG: 40, coudeG: 50, epauleD: -40, coudeD: 40, hancheD: 40, genouD: 40, genouG: 15 },
  },
  poingHaut: {
    type: 'attaque',
    membre: 'gantD',
    preparation: { torsion: -15, buste: 10, bassin: -0.12, epauleD: 30, coudeD: 130, epauleG: 30, coudeG: 90, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
    active: { torsion: 18, buste: -8, tete: -20, epauleD: 178, coudeD: 0, epauleG: -20, coudeG: 80, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
    recuperation: { epauleD: 120, coudeD: 60, epauleG: 20, coudeG: 80, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
  },
  poingBas: {
    type: 'attaque',
    membre: 'gantD',
    preparation: { torsion: -22, buste: 30, epauleD: -30, coudeD: 110, epauleG: 40, coudeG: 90, hancheG: 80, genouG: 130, hancheD: -10, genouD: 120, bassin: -0.45 },
    active: { torsion: 28, buste: 45, avance: 0.3, epauleD: 70, coudeD: 0, epauleG: -20, coudeG: 90, hancheG: 80, genouG: 130, hancheD: -10, genouD: 120, bassin: -0.45 },
    recuperation: { buste: 30, epauleD: 40, coudeD: 60, epauleG: 20, coudeG: 80, hancheG: 80, genouG: 130, hancheD: -10, genouD: 120, bassin: -0.45 },
  },
  piedHaut: {
    type: 'attaque',
    membre: 'botteD',
    preparation: { torsion: -15, buste: 15, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 30, genouD: 100, genouG: 30, bassin: -0.1 },
    active: { torsion: 18, buste: -50, tete: 20, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 165, genouD: 0, hancheG: -5, genouG: 5 },
    recuperation: { buste: -20, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 80, genouD: 40 },
  },
  balayage: {
    type: 'attaque',
    membre: 'botteD',
    preparation: { torsion: -25, buste: 25, epauleG: 40, coudeG: 40, epauleD: -40, coudeD: 40, hancheG: 90, genouG: 140, hancheD: -20, genouD: 110, bassin: -0.4 },
    active: { torsion: 30, buste: -10, epauleG: -50, coudeG: 20, epauleD: -60, coudeD: 20, hancheG: 100, genouG: 140, hancheD: 80, genouD: 0, bassin: -0.55 },
    recuperation: { buste: 15, epauleG: 20, coudeG: 40, epauleD: -30, coudeD: 40, hancheG: 80, genouG: 130, hancheD: 30, genouD: 60, bassin: -0.4 },
  },
  marteau: {
    type: 'attaque',
    membre: 'gantD',
    preparation: { buste: -20, tete: -10, epauleG: 165, coudeG: 30, epauleD: 170, coudeD: 30, hancheG: 30, genouG: 60, hancheD: -10, genouD: 50 },
    active: { buste: 40, epauleG: 25, coudeG: 5, epauleD: 30, coudeD: 0, hancheG: 50, genouG: 70, hancheD: 10, genouD: 60 },
    recuperation: { buste: 20, epauleG: 30, coudeG: 40, epauleD: 35, coudeD: 40, hancheG: 30, genouG: 40, genouD: 40 },
  },
  piedSaute: {
    type: 'attaque',
    membre: 'botteD',
    preparation: { torsion: -12, buste: 10, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 50, genouD: 120, hancheG: 20, genouG: 90 },
    active: { torsion: 20, buste: -28, avance: 0.15, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 88, genouD: 0, hancheG: 30, genouG: 110 },
    recuperation: { buste: -8, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 40, genouD: 50, hancheG: 20, genouG: 60 },
  },
  piedArriere: {
    type: 'attaque',
    membre: 'botteD',
    preparation: { torsion: 20, buste: -5, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheG: 30, genouG: 90, hancheD: 30, genouD: 120 },
    active: { torsion: -30, buste: 50, tete: -30, epauleG: 90, coudeG: 40, epauleD: 70, coudeD: 40, hancheD: -95, genouD: 0, hancheG: 40, genouG: 100 },
    recuperation: { buste: 20, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: -40, genouD: 50, hancheG: 25, genouG: 60 },
  },
  salto: {
    type: 'attaque',
    membre: 'botteD',
    salto: 360,
    preparation: { buste: 30, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheG: 80, genouG: 110, hancheD: 80, genouD: 110 },
    active: { buste: -20, epauleG: -30, epauleD: -40, hancheD: 120, genouD: 0, hancheG: 40, genouG: 90 },
    recuperation: { buste: 5, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 40, genouD: 50, hancheG: 20, genouG: 60 },
  },
  piedPlongeant: {
    type: 'attaque',
    membre: 'botteD',
    preparation: { buste: 20, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheG: 90, genouG: 130, hancheD: 90, genouD: 130, bassin: 0.1 },
    active: { buste: -15, tete: 20, epauleG: 150, coudeG: 20, epauleD: 140, coudeD: 20, hancheD: 20, genouD: 0, hancheG: 70, genouG: 130 },
    recuperation: { buste: 5, epauleG: 50, coudeG: 60, epauleD: -55, coudeD: 40, hancheD: 20, genouD: 30, hancheG: 30, genouG: 50 },
  },
  smashPied: {
    type: 'attaque',
    membre: 'botteD',
    preparation: { torsion: -35, buste: 22, epauleG: 80, coudeG: 60, epauleD: -75, coudeD: 60, hancheG: 10, genouG: 40, hancheD: -55, genouD: 125, bassin: -0.14 },
    active: { torsion: 30, buste: -34, avance: 0.3, epauleG: 45, coudeG: 30, epauleD: -90, coudeD: 25, hancheG: -16, genouG: 8, hancheD: 96, genouD: 0 },
    recuperation: { torsion: 12, buste: -8, avance: 0.1, epauleG: 25, coudeG: 45, epauleD: -30, coudeD: 40, hancheD: 40, genouD: 50, genouG: 15 },
  },
  smashUppercut: {
    type: 'attaque',
    membre: 'gantD',
    preparation: { torsion: -40, buste: 42, tete: -20, bassin: -0.4, epauleD: -50, coudeD: 60, epauleG: 50, coudeG: 100, hancheG: 75, genouG: 110, hancheD: -15, genouD: 100 },
    active: { torsion: 38, buste: -18, tete: -25, avance: 0.2, bassin: 0.4, epauleD: 172, coudeD: 8, epauleG: -45, coudeG: 80, hancheG: 45, genouG: 80, hancheD: -20, genouD: 15 },
    recuperation: { torsion: 15, buste: -4, epauleD: 130, coudeD: 40, epauleG: 0, coudeG: 80, hancheG: 25, genouG: 30, hancheD: -10, genouD: 20 },
  },
  saisie: {
    type: 'attaque',
    preparation: { buste: 0, epauleG: -20, coudeG: 90, epauleD: -25, coudeD: 90, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
    active: { buste: 22, avance: 0.2, epauleG: 85, coudeG: 10, epauleD: 95, coudeD: 5, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
    recuperation: { buste: 8, epauleG: 40, coudeG: 60, epauleD: 45, coudeD: 60, hancheG: 25, genouG: 25, hancheD: -22, genouD: 12 },
  },
};
