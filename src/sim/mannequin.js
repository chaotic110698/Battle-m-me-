// Comportements du mannequin à l'entraînement.
import { intentionsVides } from './intentions.js';

export const COMPORTEMENTS = [
  { id: 'immobile', nom: 'Immobile' },
  { id: 'bouclier', nom: 'Bouclier levé' },
  { id: 'riposte', nom: 'Riposte' },
];

export function intentionsMannequin(comportement, mannequin, joueur, image) {
  const intentions = intentionsVides();
  if (comportement === 'bouclier') intentions.bouclier = true;
  if (comportement === 'riposte' && Math.abs(joueur.x - mannequin.x) < 2.2 && image % 70 === 0) {
    intentions.axeX = 0.01 * (Math.sign(joueur.x - mannequin.x) || 1); // se tourner sans avancer
    intentions.rapide = true;
  }
  return intentions;
}
