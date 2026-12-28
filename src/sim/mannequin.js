// Comportements du mannequin à l'entraînement. « bot » : il se bat pour de bon (voir src/ia/bot.js).
import { intentionsVides } from './intentions.js';

export const COMPORTEMENTS = [
  { id: 'immobile', nom: 'Immobile' },
  { id: 'bouclier', nom: 'Bouclier levé' },
  { id: 'riposte', nom: 'Riposte' },
  { id: 'saisie', nom: 'Saisie' }, // pour s'entraîner à se dégager
  { id: 'bot', nom: 'Combat' },
];

export function intentionsMannequin(comportement, mannequin, joueur, image) {
  const intentions = intentionsVides();
  const ecart = joueur.x - mannequin.x;
  const vers = 0.01 * (Math.sign(ecart) || 1); // se tourner sans avancer
  // Accroché au rebord, il remonte toujours : sinon il finirait par tomber.
  if (mannequin.rebord) {
    intentions.axeY = 1;
    return intentions;
  }
  if (comportement === 'immobile') return intentions;
  // Saisi, ou pris dans un trou noir, il se débat (sauf quand il est réglé sur « immobile »).
  if (mannequin.tenuPar !== null || mannequin.captif) {
    intentions.axeX = Math.floor(image / 14) % 2 ? 1 : -1;
    return intentions;
  }
  if (comportement === 'bouclier') intentions.bouclier = true;
  if (comportement === 'riposte' && Math.abs(ecart) < 2.2 && image % 70 === 0) {
    intentions.axeX = vers;
    intentions.rapide = true;
  }
  if (comportement === 'saisie') {
    if (mannequin.tient !== null) {
      intentions.rapide = image % 35 === 0;
    } else if (Math.abs(ecart) < 1.5 && image % 60 === 0) {
      intentions.axeX = vers;
      intentions.saisie = true;
    }
  }
  return intentions;
}
