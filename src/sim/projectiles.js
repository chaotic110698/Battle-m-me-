// Les tirs : ce qu'un combattant lance et qui vit ensuite sa propre vie dans l'arène : trous noirs, sphères électriques, lumière.
// Un coup décrit le sien dans `tir` (champs : src/data/movesets/base.js). Il file tout droit, touche une fois, puis
// s'évapore ; celui qui `immobilise` garde d'abord sa victime, en son centre ou, s'il `colle`, là où elle se trouve.
// Celui qui a une `duree` reste sur place, attire tout ce qui l'entoure, puis éclate ; celui qui `explose` éclate dès qu'il
// touche ; celui qui a des `bonds` retombe et repart de plateforme en plateforme ; celui qui `rampe` court sur le sol ;
// une `chute` tombe tout droit, au travers des plateformes que l'on traverse ; une `mine` glisse, se pose, s'arme, et attend
// qu'on passe près d'elle ; ce qui se `ramasse` reste où il tombe, et soigne qui marche dessus. Un espace courbé (`devie`) fait dévier les petits, une zone de temps ralenti (temps.js) les freine.
// Aucune dépendance au rendu, qui ne fait que lire `monde.projectiles` (src/render/trous.js, spheres.js, lumiere.js).
import { CAPTIVITE, CHARGE, CORPS, IMAGES_PAR_SECONDE } from '../data/config.js';
import { asin, cos, hypot, sin } from './calcul.js';
import { frapper, touche, zonesActives } from './combat.js';
import { atteignable, attirer, visible } from './gravite.js';
import { frappeEnCours, palierDe, tirDe } from './moveset.js';
import { seRamasse } from './reveil.js';
import { tempsEn } from './temps.js';

const DT = 1 / IMAGES_PAR_SECONDE;
// Part des dégâts d'un tir qui retient sa victime : au contact, peu à peu, puis quand il s'évapore.
const PARTS = { contact: 0.3, tenue: 0.4, fin: 0.3 };
const EGAUX = 0.06; // m : deux tirs de cette différence de rayon s'annulent
const RENFORT = { force: 1.25, duree: 1.2 }; // un champ de gravité ouvert par un tir qui a déjà rebondi
const BORD_COURBE = 0.4; // m : l'espace se courbe un peu au-delà de la zone qui frappe
const RAD = Math.PI / 180;

// Une valeur, ou deux : sans charge et à pleine charge.
const selon = (valeur, part) => (Array.isArray(valeur) ? valeur[0] + (valeur[1] - valeur[0]) * part : valeur);

// Où se tient un tir au moment de partir, depuis les pieds de son auteur : { x, y, rayon }. Sert aussi à le montrer
// qui grossit pendant la charge. `rang` : le combientième de la rafale.
export function placeDuTir({ x, y, rayon, ecart = 0 }, part = 0, rang = 0) {
  return { x: selon(x, part), y: selon(y, part) + (rang % 2 ? -ecart : ecart), rayon: selon(rayon, part) };
}

// `source` : le tir lui-même, s'il n'est pas dans `coup.tir` ; `lieu` : d'où il part, si son auteur s'en est déjà éloigné ;
// `deja` : ceux que le coup a touchés avant de continuer seul. Voir `lache` (src/data/movesets/base.js).
export function creerTir(auteur, { coup, action, rang, source = coup.tir, lieu = auteur, deja }, id) {
  const tir = source.salve ? { ...tirDe(source, action.charge), ...source.salve[rang] } : tirDe(source, action.charge);
  const part = action.charge / CHARGE.max;
  const place = placeDuTir(tir, part, rang);
  const x = lieu.x + lieu.sens * place.x;
  const y = lieu.y + place.y;
  const degats = selon(tir.degats, part);
  const vitesse = selon(tir.vitesse, part);
  return {
    id, auteur: auteur.id, action, tir, part, rang, palier: palierDe(source, action.charge),
    x, y, xPrecedent: x, yPrecedent: y, rayon: place.rayon, sens: lieu.sens,
    vx: lieu.sens * (tir.angle ? cos(tir.angle * RAD) * vitesse : vitesse),
    vy: tir.angle ? sin(tir.angle * RAD) * vitesse : (tir.bonds ?? tir.chute)?.depart ?? 0,
    ...(tir.bonds && { bonds: tir.bonds.nombre }), // rebonds qu'il lui reste
    ...(tir.mine && { posee: false, armee: false, declenchee: 0 }),
    ...(tir.ramasse && { pose: 0 }), // images depuis qu'il est par terre
    ...(tir.encaisse && { encaisse: tir.encaisse }), // petits tirs qu'il peut encore avaler
    ...(deja && { deja }),
    ...(tir.longueur && { parcouru: 0, x2: x, y2: y }), // un faisceau : (x2, y2) est l'autre bout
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

// Fin d'un trou noir qui retenait quelqu'un, d'une sphère qui attirait tout, d'une impulsion qui touche : ce qui lui reste
// d'énergie part d'un coup. `touchee` : celui qu'il vient de heurter, s'il y en a un.
function eclater(p, combattants, evenements, touchee = null) {
  const { eclatement } = p.tir;
  const attaque = eclatement ? { ...p.attaque, ...eclatement, immobilise: 0 } : { ...p.attaque, degats: p.attaque.degats * PARTS.fin, immobilise: 0 };
  const touches = combattants.filter((c) => c.id === p.captif || c === touchee || (eclatement && atteignable(c, p) && hypot(c.x - p.x, c.y + c.hauteur / 2 - p.y) < eclatement.rayon));
  evaporer(p, evenements, { eclate: true, secousse: attaque.secousse, ralenti: attaque.ralenti });
  if (p.tir.nuage) combattants[p.auteur].zones.push({ ...p.tir.nuage, x: p.x, y: p.y });
  for (const cible of touches) frapper({ ...contact(p, cible, combattants, attaque), sens: Math.sign(cible.x - p.x) || p.sens }, combattants, evenements);
}

// Là où un coup courbe l'espace, la course des petits tirs adverses se plie peu à peu vers le haut : ils passent au-dessus
// de lui et continuent, à la même vitesse. Rien n'est renvoyé.
function devier(p, combattants, evenements) {
  for (const c of combattants) {
    const { devie } = c.action?.coup ?? {};
    if (!devie || c.id === p.auteur || !p.vx || p.rayon > devie.rayon) continue;
    if (!zonesActives(c).some((z) => hypot(z.x - p.x, z.y - p.y) < z.rayon + p.rayon + BORD_COURBE)) continue;
    const vitesse = hypot(p.vx, p.vy);
    const angle = Math.min(asin(p.vy / vitesse) + devie.parImage * RAD, devie.max * RAD);
    if (!p.devie) evenements.push({ type: 'deviation', id: c.id, x: p.x, y: p.y, sens: p.sens, rayon: p.rayon, genre: p.tir.genre });
    p.devie = true;
    p.vx = Math.sign(p.vx) * cos(angle) * vitesse;
    p.vy = sin(angle) * vitesse;
  }
}

// Le dessus de la plateforme sur laquelle ce tir vient de se poser, ou null s'il est en l'air.
function appuiDe(p, arene) {
  const sous = p.vy > 0 ? [] : arene.plateformes.filter((s) => Math.abs(p.x - s.x) <= s.largeur / 2 && p.yPrecedent - p.rayon >= s.y - 0.01 && p.y - p.rayon <= s.y);
  return sous.length ? Math.max(...sous.map((s) => s.y)) : null;
}

// Un animal court sur le sol ; au bord, il tombe.
function ramper(p, arene) {
  const appui = appuiDe(p, arene);
  if (appui === null) return;
  p.y = appui + p.rayon;
  p.vy = 0;
}

// Un tir qui bondit pèse son poids : il retombe, et repart de ce qu'il touche par le dessus. Renvoie faux quand il n'a plus
// d'élan pour un bond de plus.
function bondir(p, arene, evenements) {
  const { elan } = p.tir.bonds;
  const appui = appuiDe(p, arene);
  if (appui === null) return true;
  p.y = appui + p.rayon;
  if (p.bonds <= 0) return false;
  p.bonds -= 1;
  p.vy = elan;
  evenements.push({ type: 'bond', auteur: p.auteur, x: p.x, y: p.y - p.rayon, sens: p.sens, rayon: p.rayon, genre: p.tir.genre });
  return true;
}

// Une mine glisse au ras du sol, s'y arrête, et s'arme. Dès qu'un adversaire passe près d'elle, elle attire, puis éclate : elle le
// plaque. Son temps écoulé, ou son auteur hors de combat, elle s'éteint sans rien faire.
function vivreMine(p, { combattants, arene }, dt, evenements) {
  const { mine } = p.tir;
  if (combattants[p.auteur].estKO || (p.reste <= 0 && !p.declenchee)) {
    evaporer(p, evenements);
    return;
  }
  if (p.declenchee) {
    attirer({ auteur: p.auteur, x: p.x, y: p.y, tir: { attire: mine.attire } }, combattants);
    p.declenchee += 1;
    if (p.declenchee > mine.delai) eclater(p, combattants, evenements);
    return;
  }
  if (!p.posee) {
    p.vy -= mine.gravite * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.portee -= hypot(p.vx, p.vy) * dt;
    const appui = appuiDe(p, arene);
    if (appui !== null) {
      p.y = appui + p.rayon;
      p.vy = 0;
      p.vx = Math.sign(p.vx) * Math.max(0, Math.abs(p.vx) - mine.frein * dt);
      p.posee = p.vx === 0;
    } else if (p.portee <= 0 || dansUnSolide(p, arene)) evaporer(p, evenements); // partie dans le vide
    return;
  }
  const son = (nom) => evenements.push({ type: 'son', id: p.auteur, x: p.x, y: p.y, sens: p.sens, son: nom });
  if (!p.armee) {
    p.armee = p.age >= mine.armement;
    if (p.armee) son('mineArmee');
  } else if (combattants.some((c) => atteignable(c, p) && touche({ x: p.x, y: p.y, rayon: mine.portee }, c))) {
    p.declenchee = 1;
    son('mineDeclenchee');
  }
}

// Tombé par terre, il ne frappe plus : il y reste un moment, jusqu'à ce qu'on le ramasse.
function trainer(p, combattants, evenements) {
  p.pose += 1;
  p.vx = 0;
  p.vy = 0;
  if (seRamasse(p, combattants, evenements)) p.fini = true;
  else if (p.pose >= p.tir.ramasse.duree) evaporer(p, evenements);
}

// Par terre, ou trop léger pour blesser : rien ne le heurte.
const inoffensif = (p) => p.pose > 0 || Boolean(p.tir.ramasse?.inerte);

// La plus petite distance entre deux tirs pendant cette image : les plus rapides ne se croisent pas sans se voir.
function ecartMinimal(a, b) {
  const [x, y] = [a.xPrecedent - b.xPrecedent, a.yPrecedent - b.yPrecedent];
  const [dx, dy] = [a.x - b.x - x, a.y - b.y - y];
  const t = Math.min(1, Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
  return hypot(x + dx * t, y + dy * t);
}

// Un faisceau passe au travers des petits tirs, sans les détruire ; un gros trou noir l'avale quand même.
const seTraversent = (a, b) => (a.tir.traverse ?? 0) >= b.rayon || (b.tir.traverse ?? 0) >= a.rayon;

// Une tortue géante ne résiste qu'à tant de petits tirs (`encaisse`) : le suivant l'arrête.
function encaisser(p, evenements) {
  if (p.encaisse === undefined) return;
  p.encaisse -= 1;
  if (p.encaisse < 0) evaporer(p, evenements);
}

// Le plus gros avale le plus petit ; à taille égale, ils disparaissent tous les deux.
function seRencontrer(projectiles, evenements) {
  for (const [i, a] of projectiles.entries()) {
    for (const b of projectiles.slice(i + 1)) {
      if (a.tir.mine || b.tir.mine || inoffensif(a) || inoffensif(b)) continue; // posés par terre, ils laissent passer
      if (a.fini || b.fini || a.auteur === b.auteur || a.captif !== null || b.captif !== null || seTraversent(a, b)) continue;
      if (ecartMinimal(a, b) > a.rayon + b.rayon) continue;
      const ecart = a.rayon - b.rayon;
      if (ecart < EGAUX) evaporer(a, evenements);
      else encaisser(a, evenements);
      if (ecart > -EGAUX) evaporer(b, evenements);
      else encaisser(b, evenements);
    }
  }
}

// `champ` : la zone de gravité qui naît là où il touche ; un peu plus forte s'il a rebondi avant.
function ouvrirChamp(p, auteur) {
  const { force, poids, duree, rayon } = p.tir.champ;
  const rebondi = p.bonds < p.tir.bonds?.nombre;
  const [plusFort, plusLong] = rebondi ? [RENFORT.force, RENFORT.duree] : [1, 1];
  auteur.zones.push({ genre: 'gravite', part: 1, rayon, duree: Math.round(duree * plusLong), champ: { force: force * plusFort, poids: poids * plusFort, renforce: rebondi }, x: p.x, y: p.y });
}

function toucher(p, combattants, evenements) {
  // Une charge peut fendre les petits tirs sans ralentir (`fend`).
  if (combattants.some((c) => atteignable(c, p) && p.rayon <= (c.action?.coup.fend ?? 0) && frappeEnCours(c.action) && touche(p, c))) {
    evaporer(p, evenements, { touche: true });
    return;
  }
  for (const c of combattants) if (c.intangible && visible(c, p) && touche(p, c)) c.dedoubler(evenements);
  const cible = combattants.find((c) => atteignable(c, p) && touche(p, c));
  if (!cible) return;
  if (p.tir.explose) {
    eclater(p, combattants, evenements, cible);
    return;
  }
  const { degats, immobilise } = p.attaque;
  const issue = frapper(contact(p, cible, combattants, p.attaque), combattants, evenements);
  if (issue !== 'captif') {
    // Le champ de gravité ne s'ouvre que sur un adversaire vraiment touché : ni sur un bouclier, ni sur une parade, ni par terre.
    if (p.tir.champ && (issue === 'touche' || issue === 'armure')) ouvrirChamp(p, combattants[p.auteur]);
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
  const { combattants, projectiles, zones, arene } = monde;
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
    if (p.tir.mine) {
      vivreMine(p, monde, DT * tempsEn(zones, p.x, p.y, p.auteur), evenements);
      continue;
    }
    if (p.pose > 0) {
      trainer(p, combattants, evenements);
      continue;
    }
    if (p.reste <= 0) {
      eclater(p, combattants, evenements);
      continue;
    }
    devier(p, combattants, evenements);
    const dt = DT * (p.tir.lumiere ? 1 : tempsEn(zones, p.x, p.y, p.auteur));
    const pesant = p.tir.bonds ?? p.tir.rampe ?? p.tir.chute;
    if (pesant) p.vy -= pesant.gravite * dt;
    const pas = hypot(p.vx, p.vy) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.portee -= pas;
    if (p.tir.longueur) {
      p.parcouru += pas;
      const part = pas ? (Math.min(p.tir.longueur, p.parcouru) / pas) * dt : 0;
      p.x2 = p.x - p.vx * part;
      p.y2 = p.y - p.vy * part;
    }
    if (p.tir.rampe) ramper(p, arene);
    const arrete = p.tir.bonds && !bondir(p, arene, evenements);
    if (arrete && p.tir.ramasse) {
      p.pose = 1;
      continue;
    }
    if (p.portee <= 0 || arrete || dansUnSolide(p, arene)) {
      if (p.tir.explose) eclater(p, combattants, evenements);
      else evaporer(p, evenements);
    }
  }
  // Un coup peut attirer lui aussi, tant que dure son geste.
  for (const c of combattants) {
    const { attire } = c.action?.coup ?? {};
    if (attire && !c.arretImpact && c.action.image >= attire.images[0] && c.action.image < attire.images[1]) attirer({ auteur: c.id, x: c.x + c.sens * attire.x, y: c.y + attire.y, tir: { attire } }, combattants);
  }
  for (const c of combattants) {
    for (const depart of c.tirs.splice(0)) {
      const p = creerTir(c, depart, monde.numeroTir++);
      // Une seule mine à la fois : la nouvelle éteint la précédente.
      if (p.tir.unique === 'remplace') for (const q of projectiles) if (!q.fini && q.auteur === c.id && q.tir.genre === p.tir.genre) evaporer(q, evenements);
      projectiles.push(p);
      evenements.push({ type: 'tir', id: c.id, x: p.x, y: p.y, sens: p.sens, rayon: p.rayon, part: p.part, palier: p.palier, genre: p.tir.genre, grand: Boolean(p.tir.immobilise || depart.coup.charge) });
      if (depart.coup.ultime) evenements.push({ type: 'ultime', id: c.id, x: p.x, y: p.y, sens: p.sens, secousse: 0.3, ralenti: 20 });
    }
  }
  seRencontrer(projectiles, evenements);
  for (const p of projectiles) if (!p.fini && p.captif === null && !p.tir.mine && !inoffensif(p)) toucher(p, combattants, evenements);
  const { gauche, droite, haut } = arene.limites;
  monde.projectiles = projectiles.filter((p) => !p.fini && p.x > gauche - 2 && p.x < droite + 2 && p.y < haut + 4);
  // Ceux dont il ne peut y avoir qu'un : leur auteur sait s'il est encore dehors.
  for (const c of combattants) c.sortis = monde.projectiles.filter((p) => p.auteur === c.id && p.tir.unique).map((p) => p.tir.genre);
}
