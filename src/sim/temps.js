// Les zones où le temps ralentit. Un coup qui en ouvre une (`ralentit`, src/data/movesets/base.js) la pose autour de son
// auteur ; elle reste là où elle est née. Dedans, l'adversaire court, saute, tombe et tire moins vite, mais ses gestes gardent
// leur cadence : il peut frapper, se protéger, et sortir. La lumière, elle, va toujours à la même vitesse (`tir.lumiere`).
// Aucune dépendance au rendu, qui ne fait que lire `monde.zones` (src/render/phenomenes.js).
import { hypot } from './calcul.js';

// Part de sa vitesse que garde ce qui se trouve en (x, y). `id` : à qui il appartient ; nul n'est ralenti par sa propre zone.
export function tempsEn(zones, x, y, id) {
  let part = 1;
  for (const z of zones) if (z.auteur !== id && hypot(x - z.x, y - z.y) <= z.rayon) part = Math.min(part, z.part);
  return part;
}

// Avant de faire avancer les combattants : à quelle vitesse le temps passe-t-il pour chacun ?
export function ralentir({ combattants, zones }) {
  for (const c of combattants) c.temps = zones.length ? tempsEn(zones, c.x, c.y + c.hauteur / 2, c.id) : 1;
}

// Une image de la vie des zones, puis ouverture de celles que les combattants viennent de demander.
export function avancerZones(monde, evenements) {
  for (const z of monde.zones) z.reste -= 1;
  // Mis hors de combat, son auteur l'emporte avec lui.
  monde.zones = monde.zones.filter((z) => z.reste > 0 && !monde.combattants[z.auteur].estKO);
  for (const c of monde.combattants) {
    // Autour de lui, ou là où l'un de ses tirs vient d'éclater. `genre` : un nuage de bourre freine aussi, sans toucher au temps.
    // `champ` : la zone ne freine rien, elle attire et alourdit (gravite.js).
    for (const { rayon, duree, part, genre, champ, x = c.x, y = c.y + c.hauteur / 2 } of c.zones.splice(0)) {
      const zone = { id: monde.numeroTir++, auteur: c.id, x, y, pied: c.y, rayon, part, duree, reste: duree, ...(genre && { genre }), ...(champ && { champ }) };
      monde.zones.push(zone);
      evenements.push({ type: champ ? 'champ' : genre ? 'nuage' : 'tempsRalenti', id: c.id, x: zone.x, y: zone.y, rayon, duree, ...(genre && { genre }) });
    }
  }
}
