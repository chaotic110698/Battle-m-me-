// Géométrie d'une épée : où est la lame, et quelle partie touche.
import { cos, hypot, sin } from './calcul.js';

// lame: { de, a }       coupe : la lame tourne de `de` à `a` degrés (0 = devant, 90 = au-dessus).
// lame: { estoc }       pointe tendue dans cette direction.
// lame.pivot            épaule qui porte l'épée, relative aux pieds.
// Une frappe `dos: true` est donnée en se retournant : devant devient derrière.
export const EPEE = {
  prise: 0.72, // de l'épaule au début de la lame
  longueur: 1.02,
  pointe: 0.36, // partie renforcée, au bout
  epaisseur: 0.1,
};

const RAD = Math.PI / 180;
const PAS_BALAYAGE = 6; // degrés entre deux positions testées : la lame ne saute par-dessus personne

export const angleLame = (lame, avancement) => (lame.estoc !== undefined ? lame.estoc : lame.de + (lame.a - lame.de) * avancement);

function point(lame, origine, sens, angle, distance) {
  return {
    x: origine.x + sens * (lame.pivot.x + cos(angle * RAD) * distance),
    y: origine.y + lame.pivot.y + sin(angle * RAD) * distance,
  };
}

// Zones balayées pendant une image. Ordre = priorité : la poignée et la lame passent avant la pointe,
// il faut donc toucher uniquement avec le bout pour obtenir le coup renforcé.
export function zonesLame(combattant, { detail, numero, de, a }) {
  const { lame } = detail;
  const sens = combattant.sens * (detail.dos ? -1 : 1);
  const ecart = Math.abs(angleLame(lame, a) - angleLame(lame, de));
  const pas = Math.max(1, Math.ceil(ecart / PAS_BALAYAGE));
  const { prise, longueur, pointe, epaisseur } = EPEE;
  const debutPointe = prise + longueur - pointe;
  const parties = [
    { nom: 'poignee', de: 0.35, a: prise + 0.2 },
    { nom: 'lame', de: prise + 0.2, a: debutPointe },
    { nom: 'pointe', de: debutPointe, a: prise + longueur },
  ];
  return parties.flatMap((partie) => Array.from({ length: pas + 1 }, (_, i) => {
    const t = i / pas;
    const angle = angleLame(lame, de + (a - de) * t);
    // La position de l'attaquant est interpolée aussi, pour les charges rapides.
    const origine = {
      x: combattant.xPrecedent + (combattant.x - combattant.xPrecedent) * t,
      y: combattant.yPrecedent + (combattant.y - combattant.yPrecedent) * t,
    };
    const debut = point(lame, origine, sens, angle, partie.de);
    const fin = point(lame, origine, sens, angle, partie.a);
    return { x: debut.x, y: debut.y, x2: fin.x, y2: fin.y, rayon: epaisseur, numero, sens, detail: proprietes(detail, partie.nom, angle) };
  }));
}

// Dégâts et projection selon la partie de la lame.
function proprietes(detail, partie, angle) {
  // Sans pointe renforcée, toute la lame vaut pareil.
  if (partie === 'lame' || !detail.pointe) return { ...detail, partie: 'lame' };
  if (partie === 'poignee') return { ...detail, degats: detail.degats * 0.85, partie };
  const { meteore, ...pointe } = detail.pointe;
  const enBas = meteore && angle >= meteore.entre[0] && angle <= meteore.entre[1];
  return { ...detail, ...pointe, ...(enBas ? { ejection: meteore.ejection, niveau: 'meteore' } : {}), partie };
}

// Plus courte distance entre un segment et le segment vertical x = cx, y de bas à haut.
export function distanceAuCorps({ x, y, x2, y2 }, cx, bas, haut) {
  const aPoint = (px, py) => hypot(px - cx, py - Math.min(Math.max(py, bas), haut));
  const auSegment = (px, py) => {
    const dx = x2 - x;
    const dy = y2 - y;
    const t = Math.min(1, Math.max(0, ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy || 1)));
    return hypot(px - x - dx * t, py - y - dy * t);
  };
  // Les segments se croisent : distance nulle.
  if ((x - cx) * (x2 - cx) <= 0 && x !== x2) {
    const yCroise = y + ((cx - x) / (x2 - x)) * (y2 - y);
    if (yCroise >= bas && yCroise <= haut) return 0;
  }
  return Math.min(aPoint(x, y), aPoint(x2, y2), auSegment(cx, bas), auSegment(cx, haut));
}
