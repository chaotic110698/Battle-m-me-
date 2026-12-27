// Portraits de studio des combattants, calculés à l'avance à partir des modèles du jeu (assets/portraits).
import { adresse } from './ressources.js';

const VIDE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='; // personnage sans portrait

// Renvoie { tete, corps } : deux images à fond transparent. `cible` : tenue du mannequin.
export function portrait(id, cible = false) {
  const nom = `portraits/${id}${cible ? '-cible' : ''}`;
  return { tete: adresse(`${nom}-tete.webp`) ?? VIDE, corps: adresse(`${nom}-corps.webp`) ?? VIDE };
}
