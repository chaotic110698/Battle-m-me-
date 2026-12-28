// Les tirs : ce qu'un combattant lance et qui vit ensuite sa propre vie dans l'arène : trous noirs, sphères électriques.
// Un coup décrit le sien dans `tir` (champs : src/data/movesets/base.js). Il file tout droit, touche une fois, puis
// s'évapore ; celui qui `immobilise` garde d'abord sa victime, en son centre ou, s'il `colle`, là où elle se trouve.
// Celui qui a une `duree` reste sur place, attire tout ce qui l'entoure, puis éclate.
// Aucune dépendance au rendu, qui ne fait que lire `monde.projectiles` (src/render/trous.js, src/render/spheres.js).
import { CAPTIVITE, CHARGE, CORPS, IMAGES_PAR_SECONDE } from '../data/config.js';
import { frapper, touche } from './combat.js';
import { palierDe, tirDe } from './moveset.js';

const DT = 1 / IMAGES_PAR_SECONDE;
// Part des dégâts d'un tir qui retient sa victime : au contact, peu à peu, puis quand il s'évapore.
const PARTS = { contact: 0.3, tenue: 0.4, fin: 0.3 };
const EGAUX = 0.06; // m : deux tirs de cette différence de rayon s'annulent

// Une valeur, ou deux : sans charge et à pleine charge.
const selon = (valeur, part) => (Array.isArray(valeur) ? valeur[0] + (valeur[1] - valeur[0]) * part : valeur);

// Où se tient un tir au moment de partir, depuis les pieds de son auteur : { x, y, rayon }. Sert aussi à le montrer
// qui grossit pendant la charge. `rang` : le combientième de la rafale.
export function placeDuTir({ x, y, rayon, ecart = 0 }, part = 0, rang = 0) {
  return { x: selon(x, part), y: selon(y, part) + (rang % 2 ? -ecart : ecart), rayon: selon(rayon, part) };
}

export function creerTir(auteur, { coup, action, rang }, id) {
  const tir = tirDe(coup.tir, action.charge);
  const part = action.charge / CHARGE.max;
  const place = placeDuTir(tir, part, rang);
  const x = auteur.x + auteur.sens * place.x;
  const y = auteur.y + place.y;
  const degats = selon(tir.degats, part);
  return {
    id, auteur: auteur.id, action, tir, part, rang, palier: palierDe(coup.tir, action.charge),
    x, y, xPrecedent: x, yPrecedent: y, rayon: place.rayon, sens: auteur.sens,
    vx: auteur.sens * selon(tir.vitesse, part),
    portee: tir.portee === undefined ? Infinity : selon(tir.portee, part), // mètres qu'il peut encore parcourir
    age: 0,
    reste: tir.duree ?? Infinity, // images, pour celui qui reste sur place
    attaque: { ...coup, ...tir, degats, arretImpact: tir.arretImpact ?? Math.round(2 + degats * 0.3), immobilise: selon(tir.immobilise ?? 0, part) },
    captif: null, // identifiant de celui qu'il retient
    tenue: 0, // images depuis qu'il le retient
    fini: false,
  };
}

const evaporer = (p, evenements, donnees) => {
  p.fini = true;
  evenements.push({ type: 'evaporation', auteur: p.auteur, x: p.x, y: p.y, sens: p.sens, rayon: p.rayon, genre: p.tir.genre, grand: Boolean(p.tir.immobilise || p.palier), ...donnees });
};

const dansUnSolide = ({ x, y }, arene) => arene.plateformes.some((s) => s.type === 'solide' && Math.abs(x - s.x) < s.largeur / 2 && y < s.y && y > s.y - s.epaisseur);

// Hauteur sous laquelle un corps retenu ne descend pas : il n'est jamais tiré dans le sol.
function plancher(cible, arene) {
  const sous = arene.plateformes.filter((s) => s.type === 'solide' && Math.abs(cible.x - s.x) < s.largeur / 2 + CORPS.rayon && cible.y >= s.y - 0.01);
  return Math.max(-Infinity, ...sous.map((s) => s.y));
}

const atteignable = (c, p) => c.id !== p.auteur && !c.estKO && !(c.invincibilite > 0) && !c.intangible && c.tenuPar === null;

// Le coup que donne un tir, vu par les règles de contact (combat.js).
const contact = (p, cible, combattants, attaque) => ({
  attaquant: combattants[p.auteur], cible, zone: p, attaque, action: p.action, tir: p, puissance: 1,
  sens: p.vx ? p.sens : Math.sign(cible.x - p.x) || p.sens,
});

// Il retient sa victime et la broie peu à peu, jusqu'à ce qu'il s'évapore ou qu'un autre coup l'en sorte.
function retenir(p, combattants, arene, evenements) {
  const cible = combattants[p.captif];
  if (cible.captif?.trou !== p.id) {
    evaporer(p, evenements);
    return;
  }
  p.tenue += 1;
  if (p.tir.colle) {
    p.x += (cible.x - p.x) * 0.35;
    p.y += (cible.y + cible.hauteur / 2 - p.y) * 0.35;
  } else {
    cible.x += (p.x - cible.x) * 0.2;
    cible.y = Math.max(cible.y + (p.y - cible.hauteur / 2 - cible.y) * 0.2, plancher(cible, arene));
  }
  if (p.tenue % CAPTIVITE.battement === 0) {
    const degats = (p.attaque.degats * PARTS.tenue * CAPTIVITE.battement) / p.attaque.immobilise;
    cible.encaisserEnSaisie(degats, p.auteur);
    combattants[p.auteur].gagnerJauge(degats, false);
    evenements.push({ type: 'battement', id: cible.id, x: p.x, y: p.y, sens: p.sens, rayon: p.rayon, genre: p.tir.genre, force: degats });
  }
  if (cible.captif.reste <= 0) eclater(p, combattants, evenements);
}

// Fin d'un trou noir qui retenait quelqu'un, ou qui attirait tout : ce qui lui reste d'énergie part d'un coup.
function eclater(p, combattants, evenements) {
  const { eclatement } = p.tir;
  const attaque = eclatement ? { ...p.attaque, ...eclatement, immobilise: 0 } : { ...p.attaque, degats: p.attaque.degats * PARTS.fin, immobilise: 0 };
  const touches = combattants.filter((c) => c.id === p.captif || (eclatement && atteignable(c, p) && Math.hypot(c.x - p.x, c.y + c.hauteur / 2 - p.y) < eclatement.rayon));
  evaporer(p, evenements, { eclate: true, secousse: attaque.secousse, ralenti: attaque.ralenti });
  for (const cible of touches) frapper({ ...contact(p, cible, combattants, attaque), sens: Math.sign(cible.x - p.x) || p.sens }, combattants, evenements);
}

// Tout ce qui est à portée glisse vers lui, au sol comme en l'air ; courir à fond permet tout juste de résister de loin.
function attirer(p, combattants) {
  const { portee, force } = p.tir.attire;
  for (const c of combattants) {
    if (!atteignable(c, p) || c.captif) continue;
    const [dx, dy] = [p.x - c.x, p.y - (c.y + c.hauteur / 2)];
    const loin = Math.hypot(dx, dy);
    if (loin > portee || loin < 0.01) continue;
    const pas = (force * (0.35 + 0.65 * (1 - loin / portee)) * DT) / loin;
    c.x += dx * pas;
    if (!c.sol) c.y += dy * pas;
  }
}

// Le plus gros avale le plus petit ; à taille égale, ils disparaissent tous les deux.
function seRencontrer(projectiles, evenements) {
  for (const [i, a] of projectiles.entries()) {
    for (const b of projectiles.slice(i + 1)) {
      if (a.fini || b.fini || a.auteur === b.auteur || a.captif !== null || b.captif !== null) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) > a.rayon + b.rayon) continue;
      const ecart = a.rayon - b.rayon;
      if (ecart < EGAUX) evaporer(a, evenements);
      if (ecart > -EGAUX) evaporer(b, evenements);
    }
  }
}

function toucher(p, combattants, evenements) {
  const cible = combattants.find((c) => atteignable(c, p) && touche(p, c));
  if (!cible) return;
  const { degats, immobilise } = p.attaque;
  const issue = frapper(contact(p, cible, combattants, p.attaque), combattants, evenements);
  if (issue !== 'captif') {
    evaporer(p, evenements, { touche: true });
    return;
  }
  p.captif = cible.id;
  p.vx = 0;
  // Sur place jusqu'au bout, ou le temps que donne sa charge.
  const surPlace = p.reste !== Infinity;
  cible.capturer(p.id, surPlace ? p.reste : immobilise, { ferme: surPlace, genre: p.tir.genre });
  cible.encaisserEnSaisie(degats * PARTS.contact, p.auteur);
  combattants[p.auteur].gagnerJauge(degats * PARTS.contact, false);
}

// Une image de la vie de tous les tirs, puis départ de ceux que les combattants viennent de lancer.
export function avancerProjectiles(monde, evenements) {
  const { combattants, projectiles, arene } = monde;
  for (const p of projectiles) {
    p.xPrecedent = p.x;
    p.yPrecedent = p.y;
    p.age += 1;
    p.reste -= 1;
    if (p.tir.attire) attirer(p, combattants);
    if (p.captif !== null) {
      retenir(p, combattants, arene, evenements);
      continue;
    }
    if (p.reste <= 0) {
      eclater(p, combattants, evenements);
      continue;
    }
    p.x += p.vx * DT;
    p.portee -= Math.abs(p.vx) * DT;
    if (p.portee <= 0 || dansUnSolide(p, arene)) evaporer(p, evenements);
  }
  for (const c of combattants) {
    for (const depart of c.tirs.splice(0)) {
      const p = creerTir(c, depart, monde.numeroTir++);
      projectiles.push(p);
      evenements.push({ type: 'tir', id: c.id, x: p.x, y: p.y, sens: p.sens, rayon: p.rayon, part: p.part, palier: p.palier, genre: p.tir.genre, grand: Boolean(p.tir.immobilise || depart.coup.charge) });
      if (depart.coup.ultime) evenements.push({ type: 'ultime', id: c.id, x: p.x, y: p.y, sens: p.sens, secousse: 0.3, ralenti: 20 });
    }
  }
  seRencontrer(projectiles, evenements);
  for (const p of projectiles) if (!p.fini && p.captif === null) toucher(p, combattants, evenements);
  const { gauche, droite } = arene.limites;
  monde.projectiles = projectiles.filter((p) => !p.fini && p.x > gauche - 2 && p.x < droite + 2);
}
