// Détection et résolution des coups, saisies et projections.
import { CORPS, CHARGE, PHYSIQUE, SAISIE } from '../data/config.js';
import { atan2, hypot } from './calcul.js';
import { aEffets, frappeEnCours, zoneDe } from './moveset.js';
import { zonesLame, distanceAuCorps } from './lame.js';
import { reponseDuTapis, userTapis } from './marais.js';
import { analyser, apprendre, coupAmorti, vigueur } from './evolution.js';
import { elanDe } from './elan.js';
import { pousseeReveil, vigueurReveil } from './reveil.js';

const RECUL_SAISIE = 4; // m/s : chacun s'écarte quand une prise se défait

// Zones qui frappent à cette image : des cercles, ou des segments (x, y) → (x2, y2) pour une lame ou un éclair.
// La première de la liste qui touche une cible l'emporte.
export function zonesActives(combattant) {
  const frappe = combattant.action && frappeEnCours(combattant.action);
  if (!frappe) return [];
  const { detail, numero } = frappe;
  const regard = combattant.sens * (detail.dos ? -1 : 1);
  const cercle = ({ x, y, rayon, x2, y2 }, donnees, cote = 1) => ({
    x: combattant.x + x * cote * regard,
    y: combattant.y + y,
    rayon,
    // Un éclair frappe tout le long de son trait.
    ...(x2 !== undefined && { x2: combattant.x + x2 * cote * regard, y2: combattant.y + y2 }),
    numero,
    detail: donnees,
    // Un coup dans le dos (zone derrière soi) envoie vers l'arrière.
    sens: detail.miroir || x < 0 ? 0 : regard,
  });
  if (detail.lame) {
    // `corps` : cercles d'appoint autour du personnage, en général moins puissants que la lame.
    const appoint = (detail.corps ?? []).map((zone) => cercle(zone, { ...detail, degats: detail.degats * (zone.facteur ?? 0.7) }));
    return [...zonesLame(combattant, frappe), ...appoint];
  }
  // Le bout d'un long coup peut frapper autrement que le reste : il passe en premier.
  if (detail.pointe?.zone) {
    const { zone: bout, ...propre } = detail.pointe;
    return [cercle(zoneDe({ ...detail, zone: bout, zoneFin: null }, combattant.action), { ...detail, ...propre }), cercle(zoneDe(detail, combattant.action), detail)];
  }
  const zone = zoneDe(detail, combattant.action);
  // Bras tendu vers une direction choisie : la cible part de ce côté-là.
  if (detail.vise) return [cercle({ ...zone, x: Math.max(zone.x, 0) }, { ...detail, ejection: { ...detail.ejection, angle: combattant.action.angle } })];
  return detail.miroir ? [cercle(zone, detail), cercle(zone, detail, -1)] : [cercle(zone, detail)];
}

// Cercle ou segment épais contre capsule verticale.
export function touche(zone, cible) {
  const basY = cible.y + CORPS.rayon;
  const hautY = cible.y + Math.max((cible.hauteur ?? CORPS.hauteur) - CORPS.rayon, CORPS.rayon);
  const portee = zone.rayon + CORPS.rayon;
  const x = cible.x + (cible.decalage ?? 0);
  if (zone.x2 !== undefined) return distanceAuCorps(zone, x, basY, hautY) <= portee;
  const procheY = Math.min(Math.max(zone.y, basY), hautY);
  return hypot(zone.x - x, zone.y - procheY) <= portee;
}

function releverContacts(combattants, evenements) {
  const contacts = [];
  for (const attaquant of combattants) {
    if (attaquant.estKO) continue;
    const zones = zonesActives(attaquant);
    for (const zone of zones) {
      for (const cible of combattants) {
        if (cible === attaquant || cible.estKO || cible.invincibilite > 0 || cible.tenuPar !== null) continue;
        const cle = `${cible.id}:${zone.numero}`;
        if (attaquant.action.touches.has(cle) || !touche(zone, cible)) continue;
        if (cible.intangible) {
          cible.dedoubler(evenements);
          continue;
        }
        attaquant.action.touches.add(cle);
        const { action } = attaquant;
        const attaque = zone.detail;
        const sens = zone.sens || Math.sign(cible.x - attaquant.x) || attaquant.sens;
        const bonus = attaque.bonusCharge ?? CHARGE.bonus;
        const { prolonge } = action.coup;
        const elan = prolonge ? 1 + ((prolonge.puissance ?? 0) * action.prolonge) / prolonge.max : 1; // plus vite, plus fort
        const puissance = (action.puissance ?? 1) * (1 + (bonus * action.charge) / CHARGE.max) * elan;
        // Une lame balaie plusieurs positions par image : l'impact se dessine sur la dernière, celle qu'on voit.
        const vue = zone.x2 === undefined ? zone : zones.findLast((z) => z.detail.partie === attaque.partie && touche(z, cible));
        // Sa vitesse au contact : s'il est touché à la même image, elle aura changé quand on en aura besoin.
        const { vx, vy } = attaquant;
        contacts.push({ attaquant, cible, zone: vue, attaque, sens, puissance, action, saisie: action.saisie, vx, vy });
      }
    }
  }
  return contacts;
}

const niveauDe = (attaque) => attaque.niveau ?? (attaque.degats >= 13 ? 'fort' : attaque.degats >= 6 ? 'moyen' : 'faible');

// Où dessiner l'impact : au bout de la zone, du côté de la cible.
function pointImpact(zone, cible) {
  if (zone.x2 === undefined) return { x: (zone.x + cible.x) / 2, y: zone.y };
  const t = zone.x2 === zone.x ? 1 : Math.min(1, Math.max(0, (cible.x - zone.x) / (zone.x2 - zone.x)));
  const y = zone.y + (zone.y2 - zone.y) * t;
  return { x: zone.x + (zone.x2 - zone.x) * t, y: Math.min(Math.max(y, cible.y + 0.2), cible.y + CORPS.hauteur) };
}

// `contre` : { riposte, facteur, mot, secousse }, celui du geste en cours ou du tapis sous ses pieds.
function contrer({ attaquant, cible, attaque, puissance, tir }, contre, position, evenements) {
  const riposte = cible.moveset.coups[contre.riposte];
  const degats = attaque.degats * puissance * contre.facteur;
  cible.sens = Math.sign(attaquant.x - cible.x) || cible.sens;
  // La riposte grandit avec la force du coup contré, sans dépasser 2,5 fois sa valeur.
  cible.lancer(riposte, { puissance: Math.min(2.5, Math.max(1, degats / riposte.degats)) });
  if (!tir) attaquant.arretImpact = 10;
  cible.arretImpact = 6;
  evenements.push({ type: 'contre', ...position, y: cible.y + 1.3, mot: contre.mot, secousse: contre.secousse ?? 0.15, ralenti: 24 });
}

// Ce que devient un contact. Renvoie son issue : 'contre', 'analyse', 'absorbe', 'fige', 'garde', 'ultime', 'captif', 'armure' ou 'touche'.
// `contact.tir` : le tir qui touche (projectiles.js), s'il ne s'agit pas d'un geste ; son auteur est loin, rien ne l'arrête.
export function frapper(contact, combattants, evenements) {
  const { attaquant, cible, zone, attaque, sens, action, tir } = contact;
  const puissance = contact.puissance * vigueur(attaquant, attaque) * vigueurReveil(attaquant, attaque, action);
  const position = { id: cible.id, ...pointImpact(zone, cible), sens };
  const degats = attaque.degats * puissance;

  const fenetre = cible.action?.coup.contre;
  if (fenetre && cible.action.image >= fenetre.debut && cible.action.image < fenetre.fin && !attaque.briseGarde && !attaque.fige) {
    contrer(contact, fenetre, position, evenements);
    return 'contre';
  }
  // Debout sur son tapis de roseaux : il rend un coup, et boit les tirs.
  const reponse = reponseDuTapis(cible, attaque, tir);
  if (reponse === 'contre') {
    const { contre } = cible.tapis.coup.tapis;
    userTapis(cible);
    contrer(contact, contre, position, evenements);
    return 'contre';
  }
  if (reponse === 'absorbe') {
    cible.nourrir(cible.moveset.jauge.tir + 2 * degats);
    evenements.push({ type: 'absorption', ...position, force: degats, secousse: 0.05 });
    return 'absorbe';
  }
  if (!tir) attaquant.arretImpact = attaque.arretImpact;
  const categorie = analyser(cible, contact, degats);
  if (categorie) {
    cible.arretImpact = Math.min(attaque.arretImpact, 4);
    evenements.push({ type: 'analyse', ...position, categorie, secousse: 0.05 });
    return 'analyse';
  }
  // Le coup disparaît dans un trou noir ou sur un dôme électrique : ni dégâts, ni recul, ni riposte.
  if (cible.absorbe(action) && !attaque.briseGarde && !attaque.fige) {
    const rompu = cible.avaler(action, degats);
    evenements.push({ type: 'absorption', ...position, force: degats, rompu, secousse: rompu ? 0.12 : 0.04 });
    return 'absorbe';
  }
  cible.arretImpact = attaque.arretImpact;
  attaquant.gagnerJauge(degats, false);
  // Action, réaction : ce qu'il pousse le repousse un peu, bouclier compris.
  if (attaque.reaction && !tir) attaquant.vx = -attaque.reaction * attaquant.sens;

  // Attaque ultime en cours : la cible reste immobile, seuls les dégâts comptent.
  if (attaque.fige) {
    cible.encaisserEnSaisie(degats, attaquant.id);
    cible.figer(14);
    evenements.push({ type: 'coup', ...position, y: cible.y + 0.5 + ((zone.numero * 7) % 10) / 9, force: 4, niveau: 'moyen', foudre: attaque.foudre, secousse: attaque.secousse });
    return 'fige';
  }

  // Être frappé fait lâcher prise.
  if (cible.tient !== null && !cible.enArmure) cible.relacher(combattants[cible.tient]);

  // Les angles « arrière » (> 90°) sont déjà tournés vers l'arrière : on part du sens du porteur.
  const direction = attaque.ejection.angle > 90 ? attaquant.sens : sens;
  if (cible.enGarde && !attaque.briseGarde) {
    // Les coups multiples d'une même attaque n'usent le bouclier qu'une fois.
    const deja = action.usure?.has(cible.id);
    (action.usure ??= new Set()).add(cible.id);
    let points = attaque.degatsBouclier ?? 1;
    if (attaque.chargeBouclier && action.charge >= CHARGE.max / 2) points += attaque.chargeBouclier;
    const brise = cible.bloquer(attaque, sens, attaquant.id, puissance, deja ? 0 : points);
    const perce = !brise && points > 1;
    evenements.push({ type: brise ? 'brisure' : 'bouclier', ...position, perce, secousse: brise ? 0.4 : perce ? 0.15 : 0.05 });
    return 'garde';
  }

  // L'élan de l'attaque ultime a touché : la séquence commence.
  if (attaque.declenche && !cible.enArmure && attaquant.action === action) {
    const suite = attaquant.moveset.coups[attaque.declenche];
    cible.encaisserEnSaisie(degats, attaquant.id);
    cible.figer(suite.duree.preparation + 20);
    cible.x = cible.xPrecedent = attaquant.x + attaquant.sens * (attaque.distanceUltime ?? 1.1);
    cible.sens = -attaquant.sens;
    attaquant.vx = 0;
    attaquant.vy = 0;
    attaquant.lancer(suite);
    evenements.push({ type: 'ultime', id: attaquant.id, x: attaquant.x, y: attaquant.y + 1.2, sens: attaquant.sens, secousse: 0.3, ralenti: 20 });
    return 'ultime';
  }

  // Un tir qui immobilise : la suite se passe dans projectiles.js.
  if (tir && attaque.immobilise && !cible.enArmure && !cible.captif && !cible.repit) {
    apprendre(attaquant, attaque, action);
    evenements.push({ type: 'capture', ...position, x: tir.x, y: tir.y, rayon: tir.rayon, genre: tir.tir.genre, secousse: attaque.secousse });
    return 'captif';
  }

  const elan = elanDe(attaquant, attaque, action, tir);
  const { ejection } = attaque;
  const recul = elan.recul * pousseeReveil(attaque, action);
  const lancee = recul === 1 ? attaque : { ...attaque, ejection: { ...ejection, base: ejection.base * recul, croissance: ejection.croissance * recul } };
  // Un coup qui enterre demande un vrai sol, et quelqu'un debout dessus, pas déjà enfoncé.
  const terrier = attaque.enterre && !cible.enfoui && cible.sol?.type === 'solide' ? cible.sol : null;
  const force = cible.subirCoup(coupAmorti(cible, lancee, tir, direction), direction, attaquant.id, puissance);
  apprendre(attaquant, attaque, action);
  if (!force) {
    evenements.push({ type: 'armure', ...position, secousse: 0.05 });
    return 'armure';
  }
  if (terrier) cible.enterrer(terrier, Math.round(attaque.enterre.images + attaque.enterre.parPourcent * cible.pourcentage));
  if (attaque.aspire) {
    // Coup intermédiaire : la cible reste à portée de la suite, ou suit la zone qui la porte.
    const { x, y, porte } = attaque.aspire;
    const { vx, vy } = tir ? attaquant : contact;
    cible.vx = vx + ((porte ? zone.x : attaquant.x) + attaquant.sens * x - cible.x) * 8;
    cible.vy = vy + ((porte ? zone.y : attaquant.y) + y - cible.y) * 8;
  }
  if (attaque.marais) attaquant.nourrir(attaque.marais);
  const niveau = niveauDe(attaque);
  evenements.push({
    type: 'coup', ...position, force, niveau, partie: attaque.partie, couleur: attaque.couleur ?? attaque.lame?.couleur, critique: attaque.critique,
    angle: atan2(cible.vy, cible.vx), // direction de l'éjection
    echelle: 1 + (0.45 * action.charge) / CHARGE.max, // un coup chargé éclate plus fort
    // Les coups sans effets propres gardent l'impact d'origine.
    simple: !aEffets({ moveset: attaquant.moveset, action }),
    eclat: Boolean(tir), genre: tir?.tir.genre, // une petite explosion, là où le tir a touché
    foudre: attaque.foudre, // un éclair relie celui qui frappe à sa cible
    phenomene: attaque.phenomene, // quelques symboles s'échappent de l'impact
    ...(elan.plein && { elan: true }), // tout l'élan accumulé est passé dans ce coup
    ...(terrier && { enterre: true }),
    secousse: attaque.secousse * puissance,
    ralenti: attaque.ralenti ?? 0,
  });
  return 'touche';
}

function gererSaisies(combattants, evenements) {
  for (const porteur of combattants) {
    if (porteur.tient === null) continue;
    const victime = combattants[porteur.tient];
    if (porteur.estKO || victime.estKO || victime.tenuPar !== porteur.id) {
      porteur.relacher(victime);
      continue;
    }
    const { x: devant, y: haut } = porteur.moveset.saisie.tenue ?? { x: 0.75, y: 0 }; // où il tient sa victime
    victime.x = porteur.x + porteur.sens * devant;
    victime.y = porteur.y + haut;
    victime.sens = -porteur.sens;

    porteur.imagesSaisie -= victime.secousses * SAISIE.parSecousse;
    victime.secousses = 0;
    const simple = !porteur.moveset.effets;

    if (porteur.coupDonne) {
      porteur.coupDonne = false;
      const { degats, foudre } = porteur.moveset.coupSaisie;
      victime.encaisserEnSaisie(degats, porteur.id);
      porteur.gagnerJauge(degats, false);
      evenements.push({ type: 'coup', id: victime.id, x: victime.x, y: victime.y + 1.2, sens: porteur.sens, force: 2, niveau: 'faible', simple, foudre, secousse: 0.05 });
    }

    const visee = porteur.projection;
    if (visee) {
      const cote = visee === 'gauche' || visee === 'droite';
      const sensVise = visee === 'droite' ? 1 : -1;
      const nom = cote ? (sensVise === porteur.sens ? 'avant' : 'arriere') : visee;
      const projection = porteur.moveset.projections[nom];
      porteur.relacher(victime);
      porteur.gagnerJauge(projection.degats, false);
      if (cote) porteur.sens = sensVise;
      porteur.lancer(projection);
      porteur.action.touches.add(`${victime.id}:0`);
      victime.sol = null;
      const sens = cote ? sensVise : porteur.sens;
      const force = victime.subirCoup(projection, sens, porteur.id);
      evenements.push({
        type: 'coup', id: victime.id, x: victime.x, y: victime.y + 1, sens, force, niveau: 'moyen', simple, foudre: projection.foudre, secousse: projection.secousse,
        // Plaquage : un peu de poussière au sol.
        plaquage: nom === 'bas' && !simple,
      });
    } else if (porteur.arretImpact === 0 && (porteur.imagesSaisie -= 1) <= 0) {
      porteur.relacher(victime);
      victime.vx = porteur.sens * RECUL_SAISIE;
      porteur.vx = -porteur.sens * RECUL_SAISIE;
    }
  }
}

// Un coup qui pèse (`pesanteur`) fait tomber plus vite ceux qui sont en l'air autour de lui, qu'il les touche ou non.
function peser(combattants) {
  for (const c of combattants) {
    const { pesanteur } = c.action?.coup ?? {};
    if (!pesanteur || c.estKO || c.arretImpact > 0 || !frappeEnCours(c.action)) continue;
    for (const cible of combattants) {
      if (cible === c || cible.sol || cible.estKO || cible.invincibilite > 0 || cible.intangible || cible.captif || cible.tenuPar !== null) continue;
      if (hypot(cible.x - c.x, (cible.y - c.y) * 0.7) > pesanteur.portee) continue; // il porte plus haut que loin
      cible.vy = Math.max(cible.vy - pesanteur.force, -PHYSIQUE.chuteMax * 1.2);
    }
  }
}

export function resoudreCoups(combattants, evenements) {
  peser(combattants);
  // On relève d'abord tous les contacts : deux coups simultanés s'échangent.
  const contacts = releverContacts(combattants, evenements);
  for (const contact of contacts.filter((c) => !c.saisie)) frapper(contact, combattants, evenements);
  // Un coup qui arrive en même temps qu'une saisie l'emporte.
  const saisies = contacts.filter(({ attaquant, saisie }) => saisie && !attaquant.etourdissement);
  for (const { attaquant, cible } of saisies) {
    if (cible.tient !== null || cible.tenuPar !== null || attaquant.tenuPar !== null) continue;
    if (saisies.some((s) => s.attaquant === cible && s.cible === attaquant)) {
      // Tous les deux à la même image : aucune prise ne tient, chacun recule.
      attaquant.action = null;
      attaquant.vx = -attaquant.sens * RECUL_SAISIE;
      evenements.push({ type: 'armure', id: attaquant.id, x: (attaquant.x + cible.x) / 2, y: attaquant.y + 1.1, sens: attaquant.sens, secousse: 0.05 });
      continue;
    }
    attaquant.saisir(cible);
    evenements.push({ type: 'saisie', id: cible.id, x: cible.x, y: cible.y + 1.1 });
  }
  gererSaisies(combattants, evenements);
}
