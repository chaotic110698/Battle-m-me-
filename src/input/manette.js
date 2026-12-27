import { MANETTE } from '../data/config.js';
import { ACTIONS_MANETTE } from '../reglages.js';
import { reunir } from './virtuelle.js';

export function manettes() {
  return [...(navigator.getGamepads?.() ?? [])].filter(Boolean);
}

// `rang` : 0 = première manette branchée, 1 = deuxième (futur 2e joueur).
export class Manette {
  constructor(reglages, rang = 0, virtuelle = null) {
    this.virtuelle = virtuelle;
    this.reglages = reglages;
    this.rang = rang;
    this.nom = null;
    this.axeX = 0;
    this.axeY = 0;
    this.smash = null; // direction du joystick droit
    this.stickGauche = { x: 0, y: 0 }; // valeurs brutes, y vers le haut
    this.stickDroit = { x: 0, y: 0 };
    this.smashAppui = null;
    this.enfoncees = new Set();
    this.appuis = new Set();
  }

  // À appeler à chaque image affichée : la Gamepad API n'envoie pas d'événements de boutons.
  lire() {
    const manette = reunir(manettes()[this.rang], this.virtuelle?.lire());
    const { manette: boutons, zoneMorte, sautStick } = this.reglages;
    const actives = new Set();
    this.nom = manette?.id ?? null;
    this.axeX = 0;
    this.axeY = 0;
    let smash = null;
    this.stickGauche = { x: 0, y: 0 };
    this.stickDroit = { x: 0, y: 0 };

    if (manette) {
      const presse = (indices) => indices.some((i) => manette.buttons[i]?.pressed);
      for (const { id } of ACTIONS_MANETTE) {
        if (presse(boutons[id])) actives.add(id);
      }
      const [x = 0, y = 0, dx = 0, dy = 0] = manette.axes;
      this.stickGauche = { x, y: -y };
      this.stickDroit = { x: dx, y: -dy };
      if (Math.abs(y) > zoneMorte) this.axeY = -y;
      if (Math.hypot(dx, dy) > MANETTE.seuilSmash) {
        if (Math.abs(dx) > Math.abs(dy)) smash = dx > 0 ? 'droite' : 'gauche';
        else smash = dy > 0 ? 'bas' : 'haut';
      }
      if (y > MANETTE.seuilBas) actives.add('bas');
      if (sautStick && y < -MANETTE.seuilBas) actives.add('saut');
      if (Math.abs(x) > zoneMorte) {
        this.axeX = Math.sign(x) * Math.min(1, (Math.abs(x) - zoneMorte) / (1 - zoneMorte));
      }
      if (actives.has('gauche')) this.axeX = -1;
      if (actives.has('droite')) this.axeX = 1;
      if (actives.has('haut')) this.axeY = 1;
      if (actives.has('bas') && this.axeY > -MANETTE.seuilBas) this.axeY = -1;
    }

    if (smash && smash !== this.smash) this.smashAppui = smash;
    this.smash = smash;

    for (const action of actives) {
      if (!this.enfoncees.has(action)) this.appuis.add(action);
    }
    this.enfoncees = actives;
  }

  vider() {
    this.appuis.clear();
    this.smashAppui = null;
  }
}
