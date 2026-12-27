// Commandes qu'un moveset sait réellement exécuter, déduites de ses données.
// Elles complètent `etat` du catalogue, qui décrit le personnage de base.
const SPECIALES = { neutre: 'NEUTRAL_SPECIAL', cote: 'SIDE_SPECIAL', haut: 'UP_SPECIAL', bas: 'DOWN_SPECIAL', final: 'FINAL_SMASH' };
const MECANIQUES = {
  accroupi: ['CROUCH'],
  petitSaut: ['SHORT_HOP', 'AUTO_SHORT_HOP', 'SHORT_HOP_ATTACK'],
  chuteRapide: ['FAST_FALL'],
  esquives: ['SPOT_DODGE', 'NEUTRAL_AIR_DODGE', 'DIRECTIONAL_AIR_DODGE'],
  rebord: ['LEDGE_GRAB', 'LEDGE_GETUP', 'LEDGE_ATTACK', 'LEDGE_ROLL', 'LEDGE_JUMP', 'LEDGE_DROP'],
  miseAuSol: ['TECH', 'TECH_ROLL', 'GETUP', 'FORWARD_GETUP_ROLL', 'BACKWARD_GETUP_ROLL', 'GETUP_ATTACK'],
};

export function capacitesDe({ mecaniques = {}, commandes, coups, effets }) {
  const { sol, air, course, speciale = {} } = commandes;
  const enchaine = coups[sol.rapide.neutre].maintien;
  return [
    ...Object.entries(MECANIQUES).filter(([cle]) => mecaniques[cle]).flatMap(([, ids]) => ids),
    ...Object.entries(SPECIALES).filter(([cle]) => speciale[cle]).map(([, id]) => id),
    ...(effets ? ['SKID'] : []),
    ...(course ? ['DASH_ATTACK'] : []),
    ...(sol.rapide.avant ? ['FORWARD_TILT'] : []),
    ...(enchaine ? ['RAPID_JAB'] : []),
    ...(air.rapide.avant !== air.rapide.neutre ? ['FORWARD_AIR'] : []),
    ...(air.rapide.arriere !== air.rapide.neutre ? ['BACK_AIR'] : []),
  ];
}
