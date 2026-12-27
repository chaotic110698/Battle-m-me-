// Vérifie un moveset au démarrage pour signaler clairement une donnée oubliée ou mal écrite.
const CHAMPS = [
  'duree.preparation', 'duree.active', 'duree.recuperation',
  'degats', 'zone.x', 'zone.y', 'zone.rayon',
  'ejection.angle', 'ejection.base', 'ejection.croissance',
  'arretImpact', 'secousse',
];

export function verifierMoveset(moveset, animations) {
  for (const [id, attaque] of Object.entries(moveset)) {
    for (const champ of CHAMPS) {
      const valeur = champ.split('.').reduce((objet, cle) => objet?.[cle], attaque);
      if (!Number.isFinite(valeur)) {
        throw new Error(`Attaque « ${id} » : le champ « ${champ} » doit être un nombre.`);
      }
    }
    if (animations && animations[attaque.animation]?.type !== 'attaque') {
      throw new Error(`Attaque « ${id} » : animation d'attaque « ${attaque.animation} » introuvable.`);
    }
  }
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
