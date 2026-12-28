import { MANETTE } from '../data/config.js';
import { ACTIONS_MANETTE } from '../reglages.js';
import { manettes } from './manettes.js';
import { reunir } from './virtuelle.js';

// Relâché d'un coup, un stick rebondit un instant de l'autre côté : ce n'est pas un demi-tour voulu.
const REBOND = { fort: 0.6, lectures: 5 };

// `rang` : 0 = la manette dont on se sert, 1 = la suivante. À plusieurs, chacun a la sienne : voir src/multi/appareils.js.
export class Manette {
  constructor(reglages, rang = 0, virtuelle = null) {
    this.virtuelle = virtuelle;
    this.reglages = reglages;
    this.rang = rang;
    this.nom = null;
    this.axeX = 0;
    this.axeY = 0;
    this.smash = null; // direction du joystick droit
    this.elan = { cote: 0, depuis: 0 }; // dernière inclinaison franche du stick gauche
    this.stickGauche = { x: 0, y: 0 }; // valeurs brutes, y vers le haut
    this.stickDroit = { x: 0, y: 0 };
    this.smashAppui = null;
    this.enfoncees = new Set();
    this.appuis = new Set();
  }

  // Ce qu'on lit : la manette dont on se sert, et les doigts sur l'écran.
  trouver() {
    if (this.rang === 0) manettes.lire();
    return reunir(manettes.pour(this.rang), this.virtuelle?.lire());
  }

  // À appeler à chaque image affichée.
  lire() {
    const manette = this.trouver();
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
      if (Math.abs(x) > REBOND.fort) this.elan = { cote: Math.sign(x), depuis: 0 };
      else this.elan.depuis += 1;
      const rebond = this.elan.depuis > 0 && this.elan.depuis <= REBOND.lectures && Math.sign(x) === -this.elan.cote;
      if (Math.abs(x) > zoneMorte && !rebond) {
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
