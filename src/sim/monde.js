// La partie : une arène et une liste de combattants, avancée image par image.
import { Combattant } from './combattant.js';
import { resoudreCoups } from './combat.js';
import { intentionsVides } from './intentions.js';

export class Monde {
  constructor(arene, participants) {
    this.arene = arene;
    this.combattants = participants.map(
      (p, i) => new Combattant({ id: i, emplacement: arene.emplacements[i], ...p }),
    );
  }

  // `intentions[i]` commande le combattant i ; absent = il ne fait rien (mannequin).
  avancer(intentions = []) {
    const evenements = [];
    this.combattants.forEach((c, i) => c.avancer(intentions[i] ?? intentionsVides(), this.arene, evenements));
    resoudreCoups(this.combattants, evenements);

    const { gauche, droite, bas, haut } = this.arene.limites;
    for (const c of this.combattants) {
      if (!c.estKO && (c.x < gauche || c.x > droite || c.y < bas || c.y > haut)) c.ejecter(evenements);
    }
    return evenements;
  }
}
