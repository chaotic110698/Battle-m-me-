// Ce que les écrans à plusieurs gardent dans le navigateur. Stockage plein ou interdit : cela dure le temps de la page.
// `ou` : 'localStorage' garde tout ; 'sessionStorage', jusqu'à ce qu'on ferme l'onglet ou l'application.

// Dans 'sessionStorage' : ce que fait cet appareil dans un tournoi en réseau, pour y retourner si sa page se relit. Il le
// gère ({ regie: true }), ou lui sert de poste ({ cle, salon }).
export const TACHE = 'battle-meme-tache';

export function lire(cle, ou = 'localStorage') {
  try {
    return JSON.parse(globalThis[ou].getItem(cle));
  } catch {
    return null;
  }
}

export function ecrire(cle, valeur, ou = 'localStorage') {
  try {
    if (valeur === null) globalThis[ou].removeItem(cle);
    else globalThis[ou].setItem(cle, JSON.stringify(valeur));
  } catch {
    // Rien à faire de plus.
  }
}
