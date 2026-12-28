// Manette virtuelle tactile. Elle imite une manette standard (mêmes boutons, mêmes axes) :
// tout le reste du jeu la traite comme une manette branchée. Les doigts sont suivis dans doigts.js.
import { Doigts } from './doigts.js';

const BOUTONS = [
  { i: 0, texte: '✕', classe: 'croix' },
  { i: 1, texte: '○', classe: 'rond' },
  { i: 2, texte: '□', classe: 'carre' },
  { i: 3, texte: '△', classe: 'triangle' },
  { i: 4, texte: 'L1', classe: 'l1' },
  { i: 6, texte: 'L2', classe: 'l2' },
  { i: 5, texte: 'R1', classe: 'r1' },
  { i: 7, texte: 'R2', classe: 'r2' },
  { i: 10, texte: 'L3', classe: 'l3' },
  { i: 8, texte: '↺', classe: 'create' },
];
const STICKS = ['gauche', 'droit'];
const DEPLACEMENT = 44; // pixels : course du dessin d'un stick
const SOURIS = 'souris'; // la souris compte comme un doigt, pour essayer sans écran tactile

export class ManetteVirtuelle {
  constructor(parent = document.body) {
    this.doigts = new Doigts(STICKS);
    this.souris = null;
    this.element = document.createElement('div');
    this.element.className = 'virtuelle';
    this.element.hidden = true;
    this.element.addEventListener('contextmenu', (e) => e.preventDefault());
    this.tetes = STICKS.map((nom) => this.stick(nom));
    this.boutons = new Map(BOUTONS.map((bouton) => [String(bouton.i), this.bouton(bouton)]));
    parent.append(this.element);
    this.ecouter();
  }

  bouton({ i, texte, classe }) {
    const element = document.createElement('div');
    element.className = `v-bouton v-${classe}`;
    element.textContent = texte;
    element.dataset.bouton = i;
    element.dataset.commande = i;
    this.element.append(element);
    return element;
  }

  stick(nom) {
    const base = document.createElement('div');
    base.className = `v-stick v-stick-${nom}`;
    base.dataset.commande = nom;
    base.innerHTML = `<i></i><span>${nom === 'droit' ? 'SMASH' : ''}</span>`;
    this.element.append(base);
    return base.firstChild;
  }

  // On écoute toute la page : un doigt posé ailleurs renseigne aussi sur ceux qui n'y sont plus.
  ecouter() {
    const relire = (e) => {
      if (this.element.hidden) return;
      const change = Array.from(e.changedTouches, (t) => t.identifier);
      this.lireDoigts(e.touches, { neufs: e.type === 'touchstart' ? change : [], mobiles: e.type === 'touchmove' ? change : [] });
    };
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) window.addEventListener(type, relire, { capture: true, passive: true });
    const cliquer = (e) => {
      if (e.pointerType !== 'mouse' || this.element.hidden || (!this.souris && e.type !== 'pointerdown')) return;
      const neuf = e.type === 'pointerdown';
      if (neuf) e.target.closest?.('.virtuelle') && e.preventDefault();
      this.souris = e.type === 'pointerup' || e.type === 'pointercancel' ? null : { identifier: SOURIS, target: neuf ? e.target : this.souris.target, clientX: e.clientX, clientY: e.clientY };
      this.lireDoigts([], { [neuf ? 'neufs' : 'mobiles']: [SOURIS] });
    };
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) window.addEventListener(type, cliquer, true);
    // L'application passe derrière une autre : aucun doigt n'est plus sur le jeu.
    for (const [cible, type] of [[window, 'blur'], [window, 'pagehide'], [document, 'visibilitychange']]) cible.addEventListener(type, () => this.relacher());
  }

  lireDoigts(touches, gestes) {
    const poses = [...Array.from(touches), ...(this.souris ? [this.souris] : [])].map((t) => ({
      id: t.identifier, x: t.clientX, y: t.clientY, sur: t.target.closest?.('[data-commande]')?.dataset.commande ?? null,
    }));
    this.doigts.lire(poses, gestes);
    this.montrerGestes();
  }

  relacher() {
    this.souris = null;
    this.doigts.relacher();
    this.montrerGestes();
  }

  montrerGestes() {
    STICKS.forEach((nom, i) => {
      const [x, y] = this.doigts.inclinaison(nom);
      this.tetes[i].style.transform = `translate(${x * DEPLACEMENT}px, ${y * DEPLACEMENT}px)`;
    });
    for (const [i, element] of this.boutons) element.classList.toggle('appui', this.doigts.tenus.has(i));
  }

  montrer(visible) {
    if (this.element.hidden === !visible) return;
    this.element.hidden = !visible;
    document.body.classList.toggle('avec-virtuelle', visible);
    if (!visible) this.relacher();
  }

  // Même forme qu'un objet Gamepad ; null quand elle est masquée.
  lire() {
    if (this.element.hidden) return null;
    const { tenus, brefs } = this.doigts;
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: tenus.has(String(i)) || brefs.has(String(i)) }));
    brefs.clear();
    return { id: 'Manette virtuelle', axes: STICKS.flatMap((nom) => this.doigts.inclinaison(nom)), buttons };
  }
}

// Additionne une vraie manette et la virtuelle : l'une ou l'autre suffit.
export function reunir(physique, virtuelle) {
  if (!virtuelle) return physique;
  if (!physique) return virtuelle;
  const axes = [0, 1, 2, 3].map((i) => virtuelle.axes[i] || physique.axes[i] || 0);
  const buttons = virtuelle.buttons.map((b, i) => ({ pressed: b.pressed || Boolean(physique.buttons[i]?.pressed) }));
  return { id: physique.id, axes, buttons };
}
