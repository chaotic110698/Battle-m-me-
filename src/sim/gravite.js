// Ce qui attire : trous noirs, sphères, gestes, et les champs de gravité d'Isaac Newton.
// Un champ est une zone (temps.js) qui porte `champ` { force, poids } : il tire vers son centre tous les adversaires qui s'y
// trouvent, et alourdit ceux qui sont en l'air. Il ne fait aucun dégât et n'interrompt rien : on peut toujours agir et en sortir.
import { CORPS, IMAGES_PAR_SECONDE, PHYSIQUE } from '../data/config.js';
import { hypot } from './calcul.js';

const DT = 1 / IMAGES_PAR_SECONDE;

export const visible = (c, p) => c.id !== p.auteur && !c.estKO && !(c.invincibilite > 0) && c.tenuPar === null && !p.deja?.includes(c.id);
export const atteignable = (c, p) => visible(c, p) && !c.intangible;

// Tout ce qui est à portée glisse vers lui, au sol comme en l'air ; courir à fond permet tout juste de résister de loin.
export function attirer(p, combattants) {
  const { portee, force } = p.tir.attire;
  for (const c of combattants) {
    if (!atteignable(c, p) || c.captif) continue;
    const [dx, dy] = [p.x - c.x, p.y - (c.y + c.hauteur / 2)];
    const loin = hypot(dx, dy);
    if (loin > portee || loin < 0.01) continue;
    const pas = (force * (0.35 + 0.65 * (1 - loin / portee)) * DT) / loin;
    c.x += dx * pas;
    if (!c.sol) c.y += dy * pas;
  }
}

// Une image de la vie des champs. Une fois contre le centre, on n'est plus tiré : on ne le traverse pas d'un côté à l'autre.
export function vivreChamps({ zones, combattants }) {
  for (const { auteur, x, y, rayon, champ } of zones) {
    if (!champ) continue;
    for (const c of combattants) {
      if (!atteignable(c, { auteur }) || c.captif || c.rebord) continue;
      const [dx, dy] = [x - c.x, y - (c.y + c.hauteur / 2)];
      const loin = hypot(dx, dy);
      if (loin > rayon + CORPS.rayon) continue;
      const pas = champ.force * DT;
      c.x += Math.sign(dx) * Math.min(Math.abs(dx), pas * (0.4 + 0.6 * Math.min(1, Math.abs(dx))));
      if (!c.sol) c.vy = Math.max(c.vy - champ.poids * DT, -PHYSIQUE.chuteMax);
    }
  }
}
