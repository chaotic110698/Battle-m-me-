// Le Réveil d'Échalas : sa jauge de puissance, et ce qu'elle change à ses coups.
// Jauge `genre: 'reveil'` (src/data/personnages/echalas.js), de 0,1 à 100, en quatre paliers : retenu, échauffé, sérieux, Grand
// Réveil. Elle monte quand il touche, quand un coup le traverse pendant une esquive, et pendant sa sieste (`recolte`) ; elle
// redescend quand il ne se passe plus rien. À 100, tout va plus fort et plus vite pendant un moment, puis elle retombe à 0,1 et il
// paie sa nuit blanche : une courte fatigue. Une vie perdue en emporte la plus grande part (`garde`).
// Ici aussi : ce qui soigne, et ce qui traîne par terre et se ramasse. Aucun autre personnage n'est concerné.
// Aucune dépendance au rendu, qui ne fait que lire `jauge`, `eveille` et `fatigue`.
import { hypot } from './calcul.js';
import { dureeTotale } from './moveset.js';

const dormeur = ({ moveset: { jauge } }) => jauge?.genre === 'reveil';

// Le palier de la jauge : 0 retenu, 1 échauffé, 2 sérieux, 3 Grand Réveil.
export function palierReveil(c) {
  if (!dormeur(c)) return 0;
  return c.moveset.jauge.paliers.filter((seuil) => c.jauge >= seuil).length;
}

// La jauge ne descend jamais plus bas : il lui reste toujours 0,1 %.
export const plancherJauge = ({ moveset: { jauge } }) => jauge?.depart ?? 0;

// Des points de plus. Au plafond, rien ne bouge ; fatigué, il n'apprend rien non plus.
export function reveiller(c, points) {
  if (!dormeur(c)) return;
  c.assoupi = 0;
  if (c.eveille > 0 || c.fatigue > 0 || c.action?.coup.ultime) return;
  const avant = palierReveil(c);
  c.jauge = Math.min(100, c.jauge + points);
  if (c.jauge >= 100) grandReveil(c);
  else if (palierReveil(c) > avant) c.signaux.push('reveilMonte');
}

export function grandReveil(c) {
  c.jauge = 100;
  c.eveille = c.moveset.jauge.pleine;
  c.signaux.push('grandReveil');
}

// Tout est dépensé : retour à 0,1 %, et `images` de fatigue.
function epuiser(c, images) {
  c.jauge = plancherJauge(c);
  c.eveille = 0;
  c.fatigue = images;
}

// Un de ses gestes commence. Son palier est noté pour tout le geste, avant ce que le geste coûte.
export function eveillerAction(c, action) {
  if (!dormeur(c)) return;
  const { coup } = action;
  action.eveil = palierReveil(c);
  action.las = c.fatigue > 0;
  if (coup.epuise) epuiser(c, dureeTotale(coup) + c.moveset.jauge.fatigue);
  else if (coup.depense) c.jauge = Math.max(plancherJauge(c), c.jauge * (1 - coup.depense));
}

// La forme que prend un coup au palier atteint, ou null : lui-même.
export const formeEveillee = (c, coup) => c.moveset.coups[coup.eveille?.[palierReveil(c)]] ?? null;

// Une image : le Grand Réveil s'épuise, la fatigue passe, l'inaction rendort.
export function vivreReveil({ combattants }) {
  for (const c of combattants) {
    if (!dormeur(c) || c.estKO) continue;
    const { patience, baisse, fatigue } = c.moveset.jauge;
    if (c.fatigue > 0) c.fatigue -= 1;
    if (c.eveille > 0) {
      c.eveille -= 1;
      if (c.eveille > 0) continue;
      epuiser(c, fatigue);
      c.signaux.push('rendort');
      continue;
    }
    c.assoupi = c.action?.coup.recolte ? 0 : c.assoupi + 1;
    if (c.assoupi > patience) c.jauge = Math.max(plancherJauge(c), c.jauge - baisse);
  }
}

// Ce que le palier ajoute à la force d'un coup. L'attaque ultime a déjà la sienne.
export function vigueurReveil(c, attaque, { eveil = 0, las } = {}) {
  if (!dormeur(c) || attaque.ultime) return 1;
  const { vigueur, las: affaibli } = c.moveset.jauge;
  return las ? affaibli : vigueur[eveil];
}

// Certains coups projettent plus loin à chaque palier, sans faire plus mal.
export const pousseeReveil = (attaque, { eveil } = {}) => attaque.poussee?.[eveil] ?? 1;

// Ses jambes suivent : plus vives au Grand Réveil, lourdes quand il est fatigué.
export function allureReveil(c) {
  if (!dormeur(c)) return 1;
  return c.eveille > 0 ? c.moveset.jauge.allure[1] : c.fatigue > 0 ? c.moveset.jauge.allure[0] : 1;
}

// Rend de la santé : des pourcents en moins, ou des points de vie en plus.
export function soigner(c, points, evenements, source) {
  c.pourcentage = Math.max(0, c.pourcentage - points);
  c.pvRestants = Math.min(c.regles.pv, c.pvRestants + points);
  evenements.push({ type: 'soin', id: c.id, x: c.x, y: c.y + 1, sens: c.sens, force: points, source });
}

const peutRamasser = (c) => !c.estKO && !c.etourdissement && !c.captif && !c.enfoui && c.tenuPar === null;

// Ce qui est posé par terre attend qu'on passe dessus : n'importe qui, et le plus proche d'abord. Renvoie vrai s'il n'est plus là.
export function seRamasse(p, combattants, evenements) {
  const { portee, soin, delai } = p.tir.ramasse;
  if (p.pose < delai) return false;
  let preneur = null;
  let court = portee;
  for (const c of combattants) {
    const ecart = peutRamasser(c) ? hypot(c.x - p.x, c.y - p.y) : Infinity;
    if (ecart < court) [preneur, court] = [c, ecart];
  }
  if (!preneur) return false;
  soigner(preneur, soin, evenements, p.tir.genre);
  evenements.push({ type: 'ramasse', id: preneur.id, auteur: p.auteur, x: p.x, y: p.y, sens: preneur.sens, genre: p.tir.genre, vole: preneur.id !== p.auteur });
  return true;
}
