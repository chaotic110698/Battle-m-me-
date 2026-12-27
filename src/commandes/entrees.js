// InputManager : suit les appuis, relâchements, durées et gestes des sticks, image par image.
// Il ne lit aucun périphérique : on lui donne un « état brut », ce qui permet de le tester.
import { PARAMETRES } from './parametres.js';

export const etatBrut = (boutons = [], gauche = {}, droit = {}) => ({
  boutons: new Set(boutons),
  gauche: { x: 0, y: 0, ...gauche }, // y positif vers le haut
  droit: { x: 0, y: 0, ...droit },
});

export function directionDe({ x, y }, zoneMorte) {
  if (Math.hypot(x, y) <= zoneMorte) return null;
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? 'droite' : 'gauche';
  return y > 0 ? 'haut' : 'bas';
}

const OPPOSE = { gauche: 'droite', droite: 'gauche', haut: 'bas', bas: 'haut' };

export class InputManager {
  constructor(parametres = PARAMETRES) {
    this.parametres = parametres;
    this.reinitialiser();
  }

  reinitialiser() {
    this.image = 0;
    this.tenus = new Map(); // bouton -> image de l'appui
    this.appuis = new Set();
    this.relaches = new Map(); // bouton -> durée de l'appui
    this.sticks = {};
    for (const nom of ['gauche', 'droit']) {
      this.sticks[nom] = { x: 0, y: 0, direction: null, nouvelle: null, rapide: null, reposA: 0, fort: null, dernierRapide: null, precedentRapide: null };
    }
    this.dernierAppuiA = null;
    this.ecartAppuis = null; // images entre les deux derniers appuis
  }

  maj(brut) {
    this.image += 1;
    this.appuis = new Set();
    this.relaches = new Map();
    for (const bouton of brut.boutons) {
      if (this.tenus.has(bouton)) continue;
      this.tenus.set(bouton, this.image);
      this.appuis.add(bouton);
    }
    for (const [bouton, debut] of this.tenus) {
      if (brut.boutons.has(bouton)) continue;
      this.relaches.set(bouton, this.image - debut);
      this.tenus.delete(bouton);
    }
    if (this.appuis.size) {
      if (this.dernierAppuiA !== null) this.ecartAppuis = this.image - this.dernierAppuiA;
      this.dernierAppuiA = this.image;
    }
    this.majStick(this.sticks.gauche, brut.gauche);
    this.majStick(this.sticks.droit, brut.droit);
    return this;
  }

  majStick(stick, { x, y }) {
    const p = this.parametres;
    const force = Math.hypot(x, y);
    const direction = directionDe({ x, y }, p.zoneMorte);
    stick.nouvelle = direction !== stick.direction ? direction : null;
    Object.assign(stick, { x, y, direction });
    stick.rapide = null;
    if (force < p.seuilNeutre) {
      stick.reposA = this.image;
      stick.fort = null;
    } else if (force >= p.seuilDash && direction !== stick.fort) {
      // Geste rapide : parti du repos récemment, ou renversé d'un coup.
      const parti = this.image - stick.reposA <= p.fenetreDash;
      const renverse = stick.fort && OPPOSE[stick.fort] === direction;
      if (parti || renverse) {
        stick.rapide = direction;
        stick.precedentRapide = stick.dernierRapide;
        stick.dernierRapide = { direction, image: this.image };
      }
      stick.fort = direction;
    }
  }

  estTenu(...boutons) {
    return boutons.some((b) => this.tenus.has(b));
  }

  estAppuye(...boutons) {
    return boutons.some((b) => this.appuis.has(b));
  }

  dureeAppui(bouton) {
    return this.tenus.has(bouton) ? this.image - this.tenus.get(bouton) + 1 : 0;
  }

  // Images écoulées depuis le dernier geste rapide dans l'une de ces directions.
  depuisRapide(directions, nom = 'gauche') {
    const dernier = this.sticks[nom].dernierRapide;
    return dernier && directions.includes(dernier.direction) ? this.image - dernier.image : Infinity;
  }
}
