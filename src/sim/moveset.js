// Vérifie un moveset au démarrage pour signaler clairement une donnée oubliée ou mal écrite.
const CHAMPS_DUREE = ['duree.preparation', 'duree.active', 'duree.recuperation', 'zone.x', 'zone.y', 'zone.rayon'];
const CHAMPS_COUP = [...CHAMPS_DUREE, 'degats', 'ejection.angle', 'ejection.base', 'ejection.croissance', 'arretImpact', 'secousse'];

function verifier(id, attaque, champs, animations) {
  if (!attaque) throw new Error(`Attaque « ${id} » introuvable.`);
  for (const champ of champs) {
    const valeur = champ.split('.').reduce((objet, cle) => objet?.[cle], attaque);
    if (!Number.isFinite(valeur)) throw new Error(`Attaque « ${id} » : le champ « ${champ} » doit être un nombre.`);
  }
  if (animations && animations[attaque.animation]?.type !== 'attaque') {
    throw new Error(`Attaque « ${id} » : animation d'attaque « ${attaque.animation} » introuvable.`);
  }
}

export function verifierMoveset(moveset, animations) {
  const { coups, commandes, saisie, projections } = moveset;
  for (const [id, attaque] of Object.entries(coups)) {
    verifier(id, attaque, CHAMPS_COUP, animations);
    if (attaque.suite && !coups[attaque.suite]) throw new Error(`Attaque « ${id} » : suite « ${attaque.suite} » introuvable.`);
  }
  const references = [commandes.sol, commandes.air].flatMap((t) => Object.values(t).flatMap(Object.values))
    .concat(Object.values(commandes.smash));
  for (const id of references) if (!coups[id]) throw new Error(`Commande : attaque « ${id} » introuvable.`);
  verifier('saisie', saisie, CHAMPS_DUREE, animations);
  verifier('coup en saisie', moveset.coupSaisie, ['degats', 'delai']);
  for (const nom of ['avant', 'arriere', 'haut', 'bas']) verifier(`projection ${nom}`, projections[nom], CHAMPS_COUP, animations);
  return moveset;
}

export function dureeTotale(attaque) {
  const { preparation, active, recuperation } = attaque.duree;
  return preparation + active + recuperation;
}

export function phaseAttaque(attaque, image) {
  const { preparation, active } = attaque.duree;
  if (image < preparation) return 'preparation';
  if (image < preparation + active) return 'active';
  return 'recuperation';
}
