import { MANETTE } from '../data/config.js';

// `rang` : 0 = première manette branchée, 1 = deuxième (futur 2e joueur).
export class Manette {
  constructor(rang = 0) {
    this.rang = rang;
    this.nom = null;
    this.axeX = 0;
    this.enfoncees = new Set();
    this.appuis = new Set();
  }

  // À appeler à chaque image affichée : la Gamepad API n'envoie pas d'événements de boutons.
  lire() {
    const manette = [...(navigator.getGamepads?.() ?? [])].filter(Boolean)[this.rang];
    const actives = new Set();
    this.nom = manette?.id ?? null;
    this.axeX = 0;

    if (manette) {
      const presse = (indices) => indices.some((i) => manette.buttons[i]?.pressed);
      for (const action of ['saut', 'rapide', 'puissante', 'reinitialiser', 'gauche', 'droite', 'bas']) {
        if (presse(MANETTE[action])) actives.add(action);
      }
      const [x = 0, y = 0] = manette.axes;
      if (y > MANETTE.seuilBas) actives.add('bas');
      if (Math.abs(x) > MANETTE.zoneMorte) {
        this.axeX = Math.sign(x) * Math.min(1, (Math.abs(x) - MANETTE.zoneMorte) / (1 - MANETTE.zoneMorte));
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
