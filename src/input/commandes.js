// Fusionne clavier et manette en « intentions » pour un joueur.
import { intentionsVides } from '../sim/intentions.js';

const SMASH = { gauche: 'smashGauche', droite: 'smashDroite', haut: 'smashHaut', bas: 'smashBas' };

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
    const axe = (moins, plus) => (clavier.tenue(touches[plus]) ? 1 : 0) - (clavier.tenue(touches[moins]) ? 1 : 0);
    resultat.axeX = axe('gauche', 'droite') || manette.axeX;
    resultat.axeY = axe('bas', 'haut') || manette.axeY;
    for (const action of ['saut', 'bas', 'rapide', 'puissante', 'saisie']) {
      resultat[action] = clavier.appuyee(touches[action]) || manette.appuis.has(action);
    }
    // Option « sauter vers le haut » au clavier (la manette la gère elle-même).
    if (this.reglages.sautStick && clavier.appuyee(touches.haut)) resultat.saut = true;
    resultat.bouclier = clavier.tenue(touches.bouclier) || manette.enfoncees.has('bouclier');
    const directions = Object.keys(SMASH);
    resultat.smashAppui = directions.find((d) => clavier.appuyee(touches[SMASH[d]])) ?? manette.smashAppui;
    resultat.smashTenu = directions.find((d) => clavier.tenue(touches[SMASH[d]])) ?? manette.smash;
    return resultat;
  }
}
