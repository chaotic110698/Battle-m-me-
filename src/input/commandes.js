// Fusionne clavier et manette en « intentions » pour un joueur.
import { intentionsVides } from '../sim/intentions.js';
import { etatBrut } from '../commandes/entrees.js';

const SMASH = { gauche: 'smashGauche', droite: 'smashDroite', haut: 'smashHaut', bas: 'smashBas' };

export class CommandesJoueur {
  constructor(clavier, reglages, manette) {
    this.clavier = clavier;
    this.reglages = reglages;
    this.manette = manette;
  }

  // Ce qui est physiquement actionné, pour la reconnaissance des commandes.
  brut() {
    const { clavier, manette } = this;
    const touches = this.reglages.clavier;
    const actif = (action) => Boolean(touches[action]) && (clavier.tenue(touches[action]) || clavier.appuyee(touches[action]));
    const boutons = ['saut', 'saut2', 'rapide', 'speciale', 'puissante', 'saisie', 'bouclier', 'sprint', 'reinitialiser', 'marcher']
      .filter((a) => actif(a) || manette.enfoncees.has(a) || manette.appuis.has(a));
    const force = actif('marcher') ? 0.5 : 1;
    const axe = (moins, plus) => (actif(plus) ? 1 : 0) - (actif(moins) ? 1 : 0);
    const stick = (moins, plus, bas, haut, repli, facteur = 1) => {
      const x = axe(moins, plus) * facteur;
      const y = axe(bas, haut) * facteur;
      if (x || y) return { x, y };
      return repli;
    };
    // La croix directionnelle agit comme le stick gauche.
    const croix = (moins, plus) => (manette.enfoncees.has(plus) ? 1 : 0) - (manette.enfoncees.has(moins) ? 1 : 0);
    const dx = croix('gauche', 'droite');
    const dy = croix('bas', 'haut');
    const gauche = dx || (manette.enfoncees.has('haut')) ? { x: dx, y: dy } : manette.stickGauche;
    return etatBrut(
      boutons,
      stick('gauche', 'droite', 'bas', 'haut', gauche, force),
      stick('smashGauche', 'smashDroite', 'smashBas', 'smashHaut', manette.stickDroit),
    );
  }

  intentions() {
    const { clavier, manette } = this;
    const touches = this.reglages.clavier;
    const resultat = intentionsVides();
    const axe = (moins, plus) => (clavier.tenue(touches[plus]) ? 1 : 0) - (clavier.tenue(touches[moins]) ? 1 : 0);
    const force = clavier.tenue(touches.marcher) ? 0.5 : 1;
    resultat.axeX = axe('gauche', 'droite') * force || manette.axeX;
    resultat.axeY = axe('bas', 'haut') * force || manette.axeY;
    const { x, y } = manette.stickGauche;
    const auStick = Math.hypot(x, y) > this.reglages.zoneMorte && !axe('gauche', 'droite') && !axe('bas', 'haut');
    if (auStick) Object.assign(resultat, { versX: x, versY: y });
    for (const action of ['saut', 'bas', 'rapide', 'puissante', 'saisie']) {
      resultat[action] = clavier.appuyee(touches[action]) || manette.appuis.has(action);
    }
    resultat.saut ||= clavier.appuyee(touches.saut2) || manette.appuis.has('saut2');
    const tenu = (action) => clavier.tenue(touches[action]) || manette.enfoncees.has(action);
    resultat.speciale = clavier.appuyee(touches.speciale) || manette.appuis.has('speciale');
    resultat.specialeTenu = tenu('speciale');
    resultat.rapideTenu = tenu('rapide');
    resultat.sautTenu = tenu('saut') || tenu('saut2');
    const visee = (clavier.tenue(touches.smashHaut) ? 1 : 0) - (clavier.tenue(touches.smashBas) ? 1 : 0);
    resultat.viseeY = visee || manette.stickDroit.y || resultat.axeY;
    // Option « sauter vers le haut » au clavier (la manette la gère elle-même).
    if (this.reglages.sautStick && clavier.appuyee(touches.haut)) resultat.saut = true;
    resultat.bouclier = tenu('bouclier');
    resultat.sprint = tenu('sprint') || clavier.appuyee(touches.sprint) || manette.appuis.has('sprint');
    const directions = Object.keys(SMASH);
    resultat.smashAppui = directions.find((d) => clavier.appuyee(touches[SMASH[d]])) ?? manette.smashAppui;
    resultat.smashTenu = directions.find((d) => clavier.tenue(touches[SMASH[d]])) ?? manette.smash;
    return resultat;
  }
}
