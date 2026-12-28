// Portraits de studio des combattants, calculés à l'avance à partir des modèles du jeu (assets/portraits).
import { adresse } from './ressources.js';

const VIDE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='; // personnage sans portrait

// Renvoie { tete, corps } : deux images à fond transparent, dans sa n-ième teinte (src/data/teintes.js).
export function portrait(id, teinte = 0) {
  const suite = ['', '-cible'][teinte] ?? `-${teinte + 1}`;
  const image = (cadre) => adresse(`portraits/${id}${suite}-${cadre}.webp`) ?? adresse(`portraits/${id}-${cadre}.webp`) ?? VIDE;
  return { tete: image('tete'), corps: image('corps') };
}
