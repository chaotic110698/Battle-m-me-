// La quantité de mouvement d'Isaac Newton : sa jauge d'élan, et ce qu'elle ajoute à ses coups.
// Jauge `genre: 'elan'` (src/data/personnages/newton.js), de 0 à 100, en trois paliers : faible, moyen, maximal. Elle monte tant
// qu'il court, qu'il roule ou qu'il esquive dans une direction ; elle redescend dès qu'il s'arrête, et perd une part à chaque
// coup reçu. En l'air et pendant ses propres gestes, rien ne la nourrit ni ne la freine : elle se conserve.
// Ses tirs, ses spéciales et sa mine n'en profitent jamais. Aucun autre personnage n'est concerné.
// Aucune dépendance au rendu, qui ne fait que lire `jauge`.

const REPIT = 10; // images d'arrêt avant qu'elle ne commence à redescendre : le temps d'un demi-tour
const PROJETTE = 4; // m/s : en dessous, un coup ne fait qu'ouvrir la suite, et ne dépense pas l'élan maximal
const LANCE = 0.55; // part de sa vitesse de course à partir de laquelle il court vraiment

const elance = ({ moveset: { jauge } }) => jauge?.genre === 'elan';

// Le palier de la jauge : 0 faible, 1 moyen, 2 maximal.
export function palierElan(c) {
  if (!elance(c)) return 0;
  const [moyen, maximal] = c.moveset.jauge.paliers;
  return c.jauge >= maximal ? 2 : c.jauge >= moyen ? 1 : 0;
}

// Se déplace-t-il de lui-même ? Être projeté, tiré ou retenu ne compte pas.
function seDeplace({ roulade, esquive, sol, enGarde, projete, vx, physique: { vitesseCourse } }) {
  if (roulade) return Math.abs(vx) > 0;
  if (esquive) return Boolean(esquive.dx || esquive.dy);
  return Boolean(sol) && !enGarde && !projete && Math.abs(vx) > vitesseCourse * LANCE;
}

// Une image : plus il va vite, plus elle monte.
export function vivreElan({ combattants }) {
  for (const c of combattants) {
    if (!elance(c) || c.estKO || c.action || c.rebord || c.arretImpact > 0 || c.etourdissement > 0 || c.captif || c.tenuPar !== null) continue;
    const { monte, baisse } = c.moveset.jauge;
    if (seDeplace(c)) {
      const avant = palierElan(c);
      c.jauge = Math.min(100, c.jauge + monte * Math.max(1, Math.abs(c.vx) / c.physique.vitesseCourse));
      c.arret = 0;
      if (palierElan(c) > avant) c.signaux.push(palierElan(c) === 2 ? 'elanMaximal' : 'elanMoyen');
    } else if (c.sol) {
      c.arret += 1;
      if (c.arret > REPIT) c.jauge = Math.max(0, c.jauge - baisse);
    }
  }
}

// Un coup reçu lui fait perdre de l'élan, d'autant plus qu'il est fort.
export function perdreElan(c, degats) {
  if (elance(c)) c.jauge = Math.max(0, c.jauge - degats * c.moveset.jauge.perte);
}

// Ce que l'élan ajoute au recul d'un coup : { recul, plein }. Au maximum, le premier coup classique qui projette
// vraiment emporte tout le bonus et vide la jauge (`plein`). Les dégâts ne changent pas.
export function elanDe(c, attaque, action, tir) {
  const palier = palierElan(c);
  if (!palier || tir || attaque.ultime || action.bouton === 'speciale') return { recul: 1, plein: false };
  const { recul } = c.moveset.jauge;
  if (palier < 2 || attaque.ejection.base < PROJETTE) return { recul: recul[1], plein: false };
  c.jauge = 0;
  return { recul: recul[2], plein: true };
}
