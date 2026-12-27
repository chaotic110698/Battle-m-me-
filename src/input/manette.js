import { MANETTE } from '../data/config.js';
import { ACTIONS } from '../reglages.js';

export function manettes() {
  return [...(navigator.getGamepads?.() ?? [])].filter(Boolean);
}

// `rang` : 0 = première manette branchée, 1 = deuxième (futur 2e joueur).
export class Manette {
  constructor(reglages, rang = 0) {
    this.reglages = reglages;
    this.rang = rang;
    this.nom = null;
    this.axeX = 0;
    this.enfoncees = new Set();
    this.appuis = new Set();
  }

  // À appeler à chaque image affichée : la Gamepad API n'envoie pas d'événements de boutons.
  lire() {
    const manette = manettes()[this.rang];
    const { manette: boutons, zoneMorte, sautStick } = this.reglages;
    const actives = new Set();
    this.nom = manette?.id ?? null;
    this.axeX = 0;

    if (manette) {
      const presse = (indices) => indices.some((i) => manette.buttons[i]?.pressed);
      for (const { id } of ACTIONS) {
        if (presse(boutons[id])) actives.add(id);
      }
      const [x = 0, y = 0] = manette.axes;
      if (y > MANETTE.seuilBas) actives.add('bas');
      if (sautStick && y < -MANETTE.seuilBas) actives.add('saut');
      if (Math.abs(x) > zoneMorte) {
        this.axeX = Math.sign(x) * Math.min(1, (Math.abs(x) - zoneMorte) / (1 - zoneMorte));
      }
      if (actives.has('gauche')) this.axeX = -1;
      if (actives.has('droite')) this.axeX = 1;
    }

    for (const action of actives) {
      if (!this.enfoncees.has(action)) this.appuis.add(action);
    }
    this.enfoncees = actives;
  }

  vider() {
    this.appuis.clear();
  }
}
