// Ce que les écrans à plusieurs gardent dans le navigateur. Stockage plein ou interdit : cela dure le temps de la page.
export function lire(cle) {
  try {
    return JSON.parse(localStorage.getItem(cle));
  } catch {
    return null;
  }
}

export function ecrire(cle, valeur) {
  try {
    if (valeur === null) localStorage.removeItem(cle);
    else localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    // Rien à faire de plus.
  }
}
