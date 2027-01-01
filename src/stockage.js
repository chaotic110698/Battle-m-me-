// Les noms sous lesquels le jeu garde ses données dans le navigateur, et la reprise de celles d'avant son changement de nom.
// Le jeu s'appelait autrement : ses données commençaient par « battle-meme- ». On lit donc d'abord le nouveau nom, puis
// l'ancien, et l'on écrit toujours sous le nouveau. L'ancienne copie reste en place : une version précédente du jeu, encore
// ouverte ou remise en ligne, retrouve la sienne.
const PREFIXE = 'lmao-';
const ANCIEN = 'battle-meme-';

// `stockage` : localStorage ou sessionStorage. Comme eux, ces fonctions échouent si le navigateur les interdit.
export const lireTexte = (stockage, nom) => stockage.getItem(PREFIXE + nom) ?? stockage.getItem(ANCIEN + nom);

export const ecrireTexte = (stockage, nom, texte) => stockage.setItem(PREFIXE + nom, texte);

// Efface aussi l'ancienne copie : sans cela, ce qu'on vient d'oublier reviendrait à la lecture suivante.
export function effacer(stockage, nom) {
  stockage.removeItem(PREFIXE + nom);
  stockage.removeItem(ANCIEN + nom);
}
