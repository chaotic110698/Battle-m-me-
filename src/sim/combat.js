// Détection et résolution des coups, saisies et projections.
import { CORPS, CHARGE, SAISIE } from '../data/config.js';
import { phaseAttaque } from './moveset.js';

export function zonesActives(combattant) {
  const attaque = combattant.attaqueEnCours;
  if (!attaque || phaseAttaque(attaque, combattant.action.image) !== 'active') return [];
  const { x, y, rayon } = attaque.zone;
  const cotes = attaque.miroir ? [1, -1] : [1];
  return cotes.map((c) => ({ x: combattant.x + x * c * combattant.sens, y: combattant.y + y, rayon }));
}

// Cercle contre capsule verticale.
export function touche(zone, cible) {
  const basY = cible.y + CORPS.rayon;
  const hautY = cible.y + CORPS.hauteur - CORPS.rayon;
  const procheY = Math.min(Math.max(zone.y, basY), hautY);
  return Math.hypot(zone.x - cible.x, zone.y - procheY) <= zone.rayon + CORPS.rayon;
}

function releverContacts(combattants) {
  const contacts = [];
  for (const attaquant of combattants) {
    if (attaquant.estKO) continue;
    for (const zone of zonesActives(attaquant)) {
      for (const cible of combattants) {
        if (cible === attaquant || cible.estKO || cible.invincibilite > 0 || cible.intangible || cible.tenuPar !== null) continue;
        if (attaquant.action.touches.has(cible.id) || !touche(zone, cible)) continue;
        attaquant.action.touches.add(cible.id);
        const attaque = attaquant.attaqueEnCours;
        // Un coup dans le dos (zone derrière soi) envoie vers l'arrière.
        const sens = attaque.miroir || attaque.zone.x < 0 ? Math.sign(cible.x - attaquant.x) || attaquant.sens : attaquant.sens;
        const puissance = 1 + (CHARGE.bonus * attaquant.action.charge) / CHARGE.max;
        contacts.push({ attaquant, cible, zone, attaque, sens, puissance, saisie: attaquant.action.saisie });
      }
    }
  }
  return contacts;
}

function frapper({ attaquant, cible, zone, attaque, sens, puissance }, combattants, evenements) {
  const position = { id: cible.id, x: (zone.x + cible.x) / 2, y: zone.y, sens };
  attaquant.arretImpact = attaque.arretImpact;
  cible.arretImpact = attaque.arretImpact;
  // Être frappé fait lâcher prise.
  if (cible.tient !== null) cible.relacher(combattants[cible.tient]);

  // Les angles « arrière » (> 90°) sont déjà tournés vers l'arrière : on part du sens du porteur.
  const direction = attaque.ejection.angle > 90 ? attaquant.sens : sens;
  if (cible.enGarde) {
    const brise = cible.bloquer(attaque, sens, attaquant.id, puissance);
    evenements.push({ type: brise ? 'brisure' : 'bouclier', ...position, secousse: brise ? 0.4 : 0.05 });
    return;
  }
  const force = cible.subirCoup(attaque, direction, attaquant.id, puissance);
  evenements.push({ type: 'coup', ...position, force, secousse: attaque.secousse * puissance });
}

function gererSaisies(combattants, evenements) {
  for (const porteur of combattants) {
    if (porteur.tient === null) continue;
    const victime = combattants[porteur.tient];
    if (porteur.estKO || victime.estKO || victime.tenuPar !== porteur.id) {
      porteur.relacher(victime);
      continue;
    }
    victime.x = porteur.x + porteur.sens * 0.75;
    victime.y = porteur.y;
    victime.sens = -porteur.sens;

    porteur.imagesSaisie -= victime.secousses * SAISIE.parSecousse;
    victime.secousses = 0;

    if (porteur.coupDonne) {
      porteur.coupDonne = false;
      victime.encaisserEnSaisie(porteur.moveset.coupSaisie.degats, porteur.id);
      evenements.push({ type: 'coup', id: victime.id, x: victime.x, y: victime.y + 1.2, sens: porteur.sens, force: 2, secousse: 0.05 });
    }

    const visee = porteur.projection;
    if (visee) {
      const cote = visee === 'gauche' || visee === 'droite';
      const sensVise = visee === 'droite' ? 1 : -1;
      const nom = cote ? (sensVise === porteur.sens ? 'avant' : 'arriere') : visee;
      const projection = porteur.moveset.projections[nom];
      porteur.relacher(victime);
      if (cote) porteur.sens = sensVise;
      porteur.lancer(projection);
      porteur.action.touches.add(victime.id);
      victime.sol = null;
      const sens = cote ? sensVise : porteur.sens;
      const force = victime.subirCoup(projection, sens, porteur.id);
      evenements.push({ type: 'coup', id: victime.id, x: victime.x, y: victime.y + 1, sens, force, secousse: projection.secousse });
    } else if (porteur.arretImpact === 0 && (porteur.imagesSaisie -= 1) <= 0) {
      porteur.relacher(victime);
      victime.vx = porteur.sens * 4;
      porteur.vx = -porteur.sens * 4;
    }
  }
}

export function resoudreCoups(combattants, evenements) {
  // On relève d'abord tous les contacts : deux coups simultanés s'échangent.
  const contacts = releverContacts(combattants);
  for (const contact of contacts.filter((c) => !c.saisie)) frapper(contact, combattants, evenements);
  for (const { attaquant, cible, saisie } of contacts) {
    // Un coup qui arrive en même temps qu'une saisie l'emporte.
    if (!saisie || attaquant.etourdissement > 0 || cible.tient !== null || cible.tenuPar !== null || attaquant.tenuPar !== null) continue;
    attaquant.saisir(cible);
    evenements.push({ type: 'saisie', id: cible.id, x: cible.x, y: cible.y + 1.1 });
  }
  gererSaisies(combattants, evenements);
}
