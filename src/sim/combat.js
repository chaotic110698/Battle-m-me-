// Détection et résolution des coups.
import { CORPS } from '../data/config.js';
import { phaseAttaque } from './moveset.js';

export function zoneActive(combattant) {
  const attaque = combattant.attaqueEnCours;
  if (!attaque || phaseAttaque(attaque, combattant.action.image) !== 'active') return null;
  return {
    x: combattant.x + attaque.zone.x * combattant.sens,
    y: combattant.y + attaque.zone.y,
    rayon: attaque.zone.rayon,
  };
}

// Cercle contre capsule verticale.
export function touche(zone, cible) {
  const basY = cible.y + CORPS.rayon;
  const hautY = cible.y + CORPS.hauteur - CORPS.rayon;
  const procheY = Math.min(Math.max(zone.y, basY), hautY);
  return Math.hypot(zone.x - cible.x, zone.y - procheY) <= zone.rayon + CORPS.rayon;
}

export function resoudreCoups(combattants, evenements) {
  // On relève d'abord tous les contacts : deux coups simultanés s'échangent.
  const coups = [];
  for (const attaquant of combattants) {
    if (attaquant.estKO) continue;
    const zone = zoneActive(attaquant);
    if (!zone) continue;
    for (const cible of combattants) {
      if (cible === attaquant || cible.estKO || cible.invincibilite > 0) continue;
      if (attaquant.action.touches.has(cible.id) || !touche(zone, cible)) continue;
      attaquant.action.touches.add(cible.id);
      coups.push({ attaquant, cible, zone, attaque: attaquant.attaqueEnCours, sens: attaquant.sens });
    }
  }

  for (const { attaquant, cible, zone, attaque, sens } of coups) {
    const force = cible.subirCoup(attaque, sens, attaquant.id);
    attaquant.arretImpact = attaque.arretImpact;
    cible.arretImpact = attaque.arretImpact;
    evenements.push({
      type: 'coup',
      id: cible.id,
      x: (zone.x + cible.x) / 2,
      y: zone.y,
      sens,
      force,
      secousse: attaque.secousse,
      arretImpact: attaque.arretImpact,
    });
  }
}
