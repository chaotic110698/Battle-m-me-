// Ce que les écrans à plusieurs gardent dans le navigateur. Stockage plein ou interdit : cela dure le temps de la page.
// `cle` : un nom court, complété par stockage.js.
// `ou` : 'localStorage' garde tout ; 'sessionStorage', jusqu'à ce qu'on ferme l'onglet ou l'application.
import { ecrireTexte, effacer, lireTexte } from '../stockage.js';

// Dans 'sessionStorage' : ce que fait cet appareil dans un tournoi en réseau, pour y retourner si sa page se relit. Il le
// gère ({ regie: true }), ou lui sert de poste ({ cle, salon }).
export const TACHE = 'tache';

export function lire(cle, ou = 'localStorage') {
  try {
    return JSON.parse(lireTexte(globalThis[ou], cle));
  } catch {
    return null;
  }
}

export function ecrire(cle, valeur, ou = 'localStorage') {
  try {
    if (valeur === null) effacer(globalThis[ou], cle);
    else ecrireTexte(globalThis[ou], cle, JSON.stringify(valeur));
  } catch {
    // Rien à faire de plus.
  }
}
