// Fusionne clavier et manette en « intentions » pour un joueur.
import { intentionsVides } from '../sim/intentions.js';

export class CommandesJoueur {
  constructor(clavier, reglages, manette) {
    this.clavier = clavier;
    this.reglages = reglages;
    this.manette = manette;
  }

  intentions() {
    const { clavier, manette } = this;
    const touches = this.reglages.clavier;
    const resultat = intentionsVides();
    const axeClavier = (clavier.tenue(touches.droite) ? 1 : 0) - (clavier.tenue(touches.gauche) ? 1 : 0);
    resultat.axeX = axeClavier || manette.axeX;
    for (const action of ['saut', 'bas', 'rapide', 'puissante']) {
      resultat[action] = clavier.appuyee(touches[action]) || manette.appuis.has(action);
    }
    return resultat;
  }
}
