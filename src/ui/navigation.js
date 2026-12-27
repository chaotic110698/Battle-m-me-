// Navigation des menus à la manette, au clavier et à la souris, avec un curseur bien visible.
// Les éléments atteignables ont la classe `nav`. Ceux qui ont une valeur à faire défiler
// reçoivent `element.changer(±1)`.
import { manettes } from '../input/manette.js';

const DIRECTIONS = { haut: [0, -1], bas: [0, 1], gauche: [-1, 0], droite: [1, 0] };
const TOUCHES = {
  ArrowUp: 'haut', KeyW: 'haut', ArrowDown: 'bas', KeyS: 'bas',
  ArrowLeft: 'gauche', KeyA: 'gauche', ArrowRight: 'droite', KeyD: 'droite',
  Enter: 'valider', NumpadEnter: 'valider', Space: 'valider', Escape: 'retour', Backspace: 'retour',
};
const DELAI_REPETITION = 380;
const RYTHME_REPETITION = 130;

// Indice du rectangle le plus proche dans la direction voulue ; boucle au bout.
export function voisin(rects, depart, direction) {
  const [dx, dy] = DIRECTIONS[direction];
  const centre = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  const [ox, oy] = centre(rects[depart]);
  let meilleur = null;
  let oppose = null;
  rects.forEach((rect, i) => {
    if (i === depart) return;
    const [x, y] = centre(rect);
    const avant = (x - ox) * dx + (y - oy) * dy;
    const cote = Math.abs((x - ox) * dy) + Math.abs((y - oy) * dx);
    if (avant > 4) {
      const note = avant + cote * 2.5;
      if (!meilleur || note < meilleur.note) meilleur = { i, note };
    } else if (avant < -4) {
      const note = avant + cote * 2.5;
      if (!oppose || note < oppose.note) oppose = { i, note };
    }
  });
  return (meilleur ?? oppose)?.i ?? depart;
}

export class Navigation {
  constructor({ surRetour, surPause }) {
    this.surRetour = surRetour;
    this.surPause = surPause;
    this.racine = null; // écran affiché ; null pendant un combat
    this.element = null;
    this.capture = null; // attribution d'une touche ou d'un bouton en cours
    this.maintenu = new Map();
    this.curseur = document.querySelector('#curseur');

    window.addEventListener('keydown', (e) => this.touche(e), true);
    window.addEventListener('mousemove', (e) => {
      this.mode('souris');
      const cible = e.target.closest?.('.nav');
      if (cible && this.racine?.contains(cible)) this.choisir(cible);
    });
    window.addEventListener('mousedown', () => this.mode('souris'));
    window.addEventListener('gamepadconnected', () => this.mode('manette'));
  }

  mode(mode) {
    document.body.dataset.entree = mode;
  }

  elements() {
    return this.racine ? [...this.racine.querySelectorAll('.nav')] : [];
  }

  ouvrir(racine, prefere) {
    this.racine = racine;
    this.capture = null;
    this.choisir(racine ? (prefere && racine.querySelector(prefere)) || this.elements()[0] : null);
  }

  choisir(element) {
    if (element === this.element) return;
    this.element?.classList.remove('choisi');
    this.element = element ?? null;
    this.element?.classList.add('choisi');
  }

  agir(commande) {
    if (commande === 'pause') return this.surPause();
    if (!this.racine) return;
    if (commande === 'retour') return this.surRetour();
    const liste = this.elements();
    if (!liste.includes(this.element)) return this.choisir(liste[0]);
    if (commande === 'valider') return this.element.click();
    if (this.element.changer && (commande === 'gauche' || commande === 'droite')) {
      return this.element.changer(commande === 'droite' ? 1 : -1);
    }
    const rects = liste.map((e) => e.getBoundingClientRect());
    this.choisir(liste[voisin(rects, liste.indexOf(this.element), commande)]);
    this.element.scrollIntoView({ block: 'nearest' });
  }

  touche(e) {
    if (e.ctrlKey || e.metaKey || e.altKey && !this.capture) return;
    if (this.capture?.type === 'clavier') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) this.terminerCapture(e.code === 'Escape' ? null : e.code);
      return;
    }
    if (this.capture) {
      e.preventDefault();
      if (e.code === 'Escape') this.terminerCapture(null);
      return;
    }
    if (!this.racine) {
      if (e.code === 'Escape' && !e.repeat) this.surPause();
      return;
    }
    const commande = TOUCHES[e.code];
    if (!commande) return;
    e.preventDefault();
    this.mode('clavier');
    if (!e.repeat || commande in DIRECTIONS) this.agir(commande);
  }

  // Attend une touche (`clavier`) ou un bouton (`manette`), puis appelle `fin(valeur | null)`.
  capturer(type, fin) {
    this.capture = { type, fin, relache: false, limite: performance.now() + 6000 };
  }

  terminerCapture(valeur) {
    const { fin } = this.capture;
    this.capture = null;
    fin(valeur);
  }

  lireCapture(pads, maintenant) {
    if (maintenant > this.capture.limite) return this.terminerCapture(null);
    if (this.capture.type !== 'manette') return;
    const bouton = pads.flatMap((p) => p.buttons.map((b, i) => (b.pressed ? i : -1))).find((i) => i >= 0);
    // On attend d'abord que le bouton qui a ouvert la saisie soit relâché.
    if (bouton === undefined) this.capture.relache = true;
    else if (this.capture.relache) {
      this.maintenu.set('valider', Infinity);
      this.maintenu.set('retour', Infinity);
      this.maintenu.set('pause', Infinity);
      this.terminerCapture(bouton);
    }
  }

  // À appeler à chaque image affichée.
  maj(maintenant) {
    const pads = manettes();
    if (this.capture) {
      this.lireCapture(pads, maintenant);
    } else {
      this.lireManettes(pads, maintenant);
    }
    this.placerCurseur();
  }

  lireManettes(pads, maintenant) {
    const actives = new Set();
    for (const p of pads) {
      const b = (i) => p.buttons[i]?.pressed;
      const [x = 0, y = 0] = p.axes;
      if (b(12) || y < -0.55) actives.add('haut');
      if (b(13) || y > 0.55) actives.add('bas');
      if (b(14) || x < -0.55) actives.add('gauche');
      if (b(15) || x > 0.55) actives.add('droite');
      if (b(0)) actives.add('valider');
      if (b(1)) actives.add('retour');
      if (b(9)) actives.add('pause');
    }
    for (const commande of this.maintenu.keys()) {
      if (!actives.has(commande)) this.maintenu.delete(commande);
    }
    for (const commande of actives) {
      const suivant = this.maintenu.get(commande);
      if (suivant !== undefined && (maintenant < suivant || !(commande in DIRECTIONS))) continue;
      this.maintenu.set(commande, maintenant + (suivant === undefined ? DELAI_REPETITION : RYTHME_REPETITION));
      // En combat, seule la pause est écoutée ici.
      if (this.racine || commande === 'pause') {
        this.mode('manette');
        this.agir(commande);
      }
    }
  }

  placerCurseur() {
    const visible = this.element?.isConnected && this.racine;
    this.curseur.hidden = !visible;
    if (!visible) return;
    const r = this.element.getBoundingClientRect();
    Object.assign(this.curseur.style, {
      transform: `translate(${r.left - 7}px, ${r.top - 7}px)`,
      width: `${r.width + 14}px`,
      height: `${r.height + 14}px`,
    });
  }
}
