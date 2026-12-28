// Ce qu'un bot prévoit : où seront les corps dans quelques images. Les calculs sont ceux du jeu lui-même.
import { COMBAT, IMAGES_PAR_SECONDE, PHYSIQUE } from '../data/config.js';
import { deplacer } from '../sim/physique.js';
import { intentionsVides } from '../sim/intentions.js';

const DT = 1 / IMAGES_PAR_SECONDE;
const rapprocher = (v, cible, pas) => (v < cible ? Math.min(v + pas, cible) : Math.max(v - pas, cible));

// Positions successives d'un corps : [{ x, y, sol }], l'image 0 étant maintenant.
// `elan` : images pendant lesquelles il continue de courir ; `geste` : le coup en cours, qui le déplace, depuis l'image `k`.
export function trajectoire(c, monde, images, { elan = 0, geste = null, k = 0 } = {}) {
  const { arene, regles } = monde;
  const temps = c.temps ?? 1; // là où il est, le temps passe peut-être moins vite
  const [principale] = arene.plateformes;
  const bout = principale.largeur / 2;
  const corps = {
    x: c.x, y: c.y, xPrecedent: c.x, yPrecedent: c.y, vx: c.vx, vy: c.vy, sol: c.sol, plateformeIgnoree: null, etourdissement: c.etourdissement, chuteRapide: false,
  };
  const chemin = [{ x: c.x, y: c.y, sol: c.sol }];
  let arret = c.arretImpact + (c.captif?.reste ?? 0); // au centre d'un trou noir, il ne bouge plus
  for (let i = 1; i <= images; i += 1) {
    corps.xPrecedent = corps.x;
    corps.yPrecedent = corps.y;
    const porte = geste && !geste.libre && k + i < geste.dx.length;
    if (arret > 0) arret -= 1;
    else if (porte) {
      corps.x = c.x + c.sens * (geste.dx[k + i] - geste.dx[k]) * temps;
      corps.y = Math.max(c.sol ? c.y : -Infinity, c.y + (geste.dy[k + i] - geste.dy[k]) * temps);
      corps.vx = 0;
      corps.vy = 0;
    } else {
      if (corps.etourdissement > 0) {
        corps.etourdissement -= 1;
        corps.vx = rapprocher(corps.vx, 0, COMBAT.freinAirEjection * DT);
      } else if (corps.sol && i > elan) corps.vx = rapprocher(corps.vx, 0, PHYSIQUE.frictionSol * DT);
      const surLeGrandSol = corps.sol === principale;
      deplacer(corps, arene, DT * temps, regles.gravite);
      // Quelqu'un qui court s'arrête en général au bord.
      if (surLeGrandSol && Math.abs(corps.x - principale.x) > bout) {
        corps.x = principale.x + Math.sign(corps.x - principale.x) * bout;
        corps.y = principale.y;
        corps.vx = 0;
        corps.sol = principale;
      }
    }
    chemin.push({ x: corps.x, y: corps.y, sol: corps.sol });
  }
  return chemin;
}

// Un coup reçu ici ferait-il sortir la cible du terrain avant qu'elle puisse se reprendre ?
export function sortirait(attaque, sens, cible, monde, puissance = 1) {
  const { regles, arene: { limites, plateformes } } = monde;
  const demiSol = plateformes[0].largeur / 2;
  const degats = attaque.degats * puissance;
  if (regles.mode === 'pv') return cible.pvRestants <= degats;
  const { angle, base, croissance } = attaque.ejection;
  const force = ((base + croissance * (cible.pourcentage + degats)) * puissance * regles.ratio) / (cible.physique?.poids ?? 1);
  const radians = (angle * Math.PI) / 180;
  let { x, y } = cible;
  let vx = Math.cos(radians) * force * sens;
  let vy = Math.sin(radians) * force;
  if (cible.sol && vy < 0) vy = -vy;
  const duree = Math.max(Math.round(force * COMBAT.imagesEtourdissementParForce), attaque.etourdissement ?? 0) + 8;
  for (let i = 0; i < duree; i += 1) {
    vx = rapprocher(vx, 0, COMBAT.freinAirEjection * DT);
    vy -= PHYSIQUE.gravite * regles.gravite * DT;
    x += vx * DT;
    y += vy * DT;
    if (x < limites.gauche || x > limites.droite || y > limites.haut || y < limites.bas) return true;
    if (vy < 0 && y < 0 && Math.abs(x) < demiSol) return false;
  }
  return false;
}

// Joue une suite de commandes sur un double du combattant. `script(t, double)` donne les commandes de l'image t.
// Renvoie true s'il finit par retrouver un appui : le sol ou le rebord.
export function atterrirait(c, monde, script, images = 110) {
  const double = c.copie();
  const { bas, gauche, droite, haut } = monde.arene.limites;
  for (let t = 0; t < images; t += 1) {
    double.avancer({ ...intentionsVides(), ...script(t, double) }, monde.arene, []);
    if (double.sol || double.rebord) return true;
    if (double.y < bas || double.y > haut || double.x < gauche || double.x > droite) return false;
  }
  return false;
}
