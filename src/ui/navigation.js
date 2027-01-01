// Navigation des menus à la manette, au clavier et à la souris, avec un curseur bien visible.
// Les éléments atteignables ont la classe `nav`. Ceux qui ont une valeur à faire défiler
// reçoivent `element.changer(±1)`.
// Un écran de classe `libre` remplace le cadre par une main que l'on promène partout.
import { ecran } from '../ecran.js';
import { manettes } from '../input/manettes.js';

const DIRECTIONS = { haut: [0, -1], bas: [0, 1], gauche: [-1, 0], droite: [1, 0] };
export const TOUCHES = {
  ArrowUp: 'haut', KeyW: 'haut', ArrowDown: 'bas', KeyS: 'bas',
  ArrowLeft: 'gauche', KeyA: 'gauche', ArrowRight: 'droite', KeyD: 'droite',
  Enter: 'valider', NumpadEnter: 'valider', Space: 'valider', Escape: 'retour', Backspace: 'retour',
  KeyQ: 'precedente', KeyE: 'suivante',
};
// À l'écran titre, toutes les touches démarrent, sauf celles qui servent au navigateur, au système ou au son.
const SANS_EFFET = /^(F\d+|Fn.*|(Shift|Control|Alt|Meta|OS)(Left|Right)|ContextMenu|(Caps|Num|Scroll)Lock|PrintScreen|(Audio|Volume|Media|Browser|Launch|Brightness).*|Power|Sleep|WakeUp)$/;
const DELAI_REPETITION = 380;
const RYTHME_REPETITION = 130;
export const VITESSE_MAIN = 0.8; // largeurs d'écran par seconde, stick à fond
export const REPOS_STICK = 0.18;
const HAUTEUR_PENCHEE = 130; // px : au-delà, le cadre du curseur reste droit

// Indice du rectangle le plus proche dans la direction voulue. Au bout, boucle, ou renvoie `null` si `boucler` est faux.
export function voisin(rects, depart, direction, boucler = true) {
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
  if (!boucler) return meilleur?.i ?? null;
  return (meilleur ?? oppose)?.i ?? depart;
}

export class Navigation {
  constructor({ surRetour, surPause, son = () => {} }) {
    this.surRetour = surRetour;
    this.surPause = surPause;
    this.son = son;
    this.racine = null; // écran affiché ; null pendant un combat
    this.element = null;
    this.epaules = null; // ce que font L1 et R1 sur cet écran, s'ils y servent : reçoit −1 ou 1
    this.capture = null; // attribution d'une touche ou d'un bouton en cours
    this.maintenu = new Map();
    this.curseur = document.querySelector('#curseur');
    this.main = document.querySelector('#main-curseur');
    this.libre = false;
    this.position = { x: 0, y: 0 }; // bout du doigt de la main
    this.precedent = 0;
    this.clicsDes = 0; // avant cet instant, les clics sont ignorés
    this.doigt = false;
    this.sourde = false; // la manette ne commande plus les menus : elle est en cours de configuration
    this.cedee = false; // l'écran affiché lit lui-même les appareils : à plusieurs, chacun a sa main (src/multi)
    this.frappe = null; // sur un écran où l'on écrit : reçoit chaque touche du clavier, et dit si elle lui a servi

    window.addEventListener('keydown', (e) => this.touche(e), true);
    // Un doigt déclenche aussi des évènements de souris : on retient ce qui a vraiment touché l'écran.
    window.addEventListener('pointerdown', (e) => { this.doigt = e.pointerType === 'touch'; }, true);
    window.addEventListener('pointermove', (e) => { this.doigt = e.pointerType === 'touch'; }, true);
    window.addEventListener('mousemove', (e) => {
      this.mode(this.doigt ? 'tactile' : 'souris');
      this.position = { x: e.clientX, y: e.clientY };
      if (this.cedee) return;
      const cible = e.target.closest?.('.nav');
      if (cible && this.racine?.contains(cible)) this.designer(cible);
      else if (this.libre) this.choisir(null);
    });
    // L'écran a changé de taille, un téléphone a tourné : la main reste sur ce qu'elle désigne.
    window.addEventListener('resize', () => {
      if (this.libre && this.element && document.body.dataset.entree !== 'souris') this.viser(this.element);
    });
    // Souris, clavier et manette passent tous par un clic. `data-muet` : l'écran joue son propre son.
    window.addEventListener('click', (e) => {
      // `detail` vaut 0 quand le clic vient du clavier ou de la manette (`element.click()`).
      if (e.detail && performance.now() < this.clicsDes) {
        e.stopImmediatePropagation();
        return;
      }
      const cible = e.target.closest?.('.nav:not([data-muet])');
      if (cible && this.racine?.contains(cible)) this.son(cible.changer ? 'curseur' : 'valide');
    }, true);
    window.addEventListener('mousedown', (e) => {
      this.mode(this.doigt ? 'tactile' : 'souris');
      this.position = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('gamepadconnected', () => this.mode('manette'));
  }

  mode(mode) {
    document.body.dataset.entree = mode;
  }

  elements() {
    return this.racine ? [...this.racine.querySelectorAll('.nav:not([hidden])')] : [];
  }

  ouvrir(racine, prefere) {
    this.racine = racine;
    this.epaules = null;
    this.frappe = null;
    this.cedee = false;
    this.sourde = false;
    this.capture = null;
    this.libre = Boolean(racine?.classList.contains('libre'));
    // La souris ne se déplace pas toute seule : sur un écran libre, seul compte ce qu'elle survole déjà.
    const aLaSouris = this.libre && document.body.dataset.entree === 'souris';
    if (aLaSouris) this.choisir(this.survole());
    else this.choisir(racine ? (prefere && racine.querySelector(prefere)) || this.elements()[0] : null);
    document.body.classList.toggle('main-libre', this.libre);
    this.main.hidden = !this.libre;
    if (this.libre && !aLaSouris) this.viser(this.element);
  }

  // L'écran qui vient de s'ouvrir s'occupe seul des appareils, jusqu'au prochain : ni curseur, ni main d'ici là.
  ceder() {
    this.choisir(null);
    this.cedee = true;
  }

  // Ce que la main transporte : un jeton, ou rien.
  porter(texte, classe) {
    const jeton = this.main.querySelector('.jeton');
    jeton.hidden = !texte;
    jeton.textContent = texte ?? '';
    jeton.className = `jeton jeton-${classe}`;
  }

  // Ce qui se trouve sous le doigt de la main, ou null.
  survole() {
    const cible = document.elementFromPoint(this.position.x, this.position.y)?.closest('.nav');
    return cible && this.racine.contains(cible) ? cible : null;
  }

  // Amène la main à ce point de l'écran ; elle désigne ce qu'elle y trouve.
  deplacer(x, y) {
    this.position = { x: Math.min(Math.max(x, 4), ecran.largeur - 4), y: Math.min(Math.max(y, 4), ecran.hauteur - 4) };
    this.designer(this.survole());
  }

  // Un double-clic ouvre un écran au premier clic : le second ne doit rien y toucher.
  ignorerClics(duree) {
    this.clicsDes = performance.now() + duree;
  }

  // La même chose pour un écran où tout sert à avancer : un bouton de manette encore enfoncé n'y compte pas non plus.
  ignorerAppuis(duree) {
    this.ignorerClics(duree);
    this.oublierAppuis();
  }

  viser(element) {
    const r = element.getBoundingClientRect();
    this.position = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  choisir(element) {
    if (element === this.element) return;
    this.element?.classList.remove('choisi');
    this.element = element ?? null;
    this.element?.classList.add('choisi');
  }

  // Comme `choisir`, avec un petit son quand la sélection change.
  designer(element) {
    if (element && element !== this.element) this.son('curseur');
    this.choisir(element);
  }

  agir(commande) {
    if (commande === 'pause') {
      const depart = this.racine?.querySelector('[data-depart]:not([hidden])');
      return depart ? depart.click() : this.surPause();
    }
    if (!this.racine) return;
    if (commande === 'precedente' || commande === 'suivante') return this.epaules?.(commande === 'suivante' ? 1 : -1);
    if (commande === 'retour') {
      this.son('retour');
      return this.surRetour();
    }
    const liste = this.elements();
    if (!liste.includes(this.element)) {
      if (!this.libre) return this.choisir(liste[0]);
      if (commande === 'valider') return;
      // La main est dans le vide : elle va au plus proche, de ce côté-là.
      const main = { left: this.position.x, top: this.position.y, width: 0, height: 0 };
      const proche = liste[voisin([...liste.map((e) => e.getBoundingClientRect()), main], liste.length, commande)];
      if (!proche) return;
      this.designer(proche);
      return this.viser(proche);
    }
    if (commande === 'valider') return this.element.click();
    if (this.element.changer && (commande === 'gauche' || commande === 'droite')) {
      this.son('curseur');
      return this.element.changer(commande === 'droite' ? 1 : -1);
    }
    const suivant = (parmi, boucler) => parmi[voisin(parmi.map((e) => e.getBoundingClientRect()), parmi.indexOf(this.element), commande, boucler)];
    // Dans une grille (`data-grille`), on passe d'abord par ses autres cases, même décalées d'une rangée à l'autre.
    const grille = this.element.closest('[data-grille]');
    this.designer((grille && suivant(liste.filter((e) => grille.contains(e)), false)) ?? suivant(liste));
    this.element.scrollIntoView({ block: 'nearest' });
    if (this.libre) this.viser(this.element);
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
    if (this.frappe?.(e)) return e.preventDefault();
    if (this.racine.matches('.accueil')) {
      if (e.repeat || SANS_EFFET.test(e.code)) return;
      e.preventDefault();
      this.mode('clavier');
      return this.agir('valider');
    }
    const commande = TOUCHES[e.code];
    if (!commande) return;
    e.preventDefault();
    this.mode('clavier');
    if (this.cedee) return;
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

  // Rend la main à la manette : un bouton encore enfoncé ne compte pas.
  ecouter(oui) {
    this.sourde = !oui;
    if (oui) this.oublierAppuis();
  }

  oublierAppuis() {
    for (const commande of ['valider', 'retour', 'pause']) this.maintenu.set(commande, Infinity);
  }

  lireCapture(pads, maintenant) {
    if (maintenant > this.capture.limite) return this.terminerCapture(null);
    if (this.capture.type !== 'manette') return;
    const bouton = pads.flatMap((p) => p.buttons.map((b, i) => (b.pressed ? i : -1))).find((i) => i >= 0);
    // On attend d'abord que le bouton qui a ouvert la saisie soit relâché.
    if (bouton === undefined) this.capture.relache = true;
    else if (this.capture.relache) {
      this.oublierAppuis();
      this.terminerCapture(bouton);
    }
  }

  // À appeler à chaque image affichée. `pads` : les manettes écoutées ; d'ordinaire la même que le combat, la dernière utilisée.
  maj(maintenant, pads = null) {
    pads ??= manettes.active ? [manettes.active] : [];
    if (this.capture) {
      this.lireCapture(pads, maintenant);
    } else if (this.cedee) {
      this.oublierAppuis(); // encore enfoncé, un bouton n'agira pas sur l'écran suivant
    } else if (!this.sourde) {
      this.lireManettes(pads, maintenant);
    }
    if (this.libre) this.promener(pads, Math.min((maintenant - this.precedent) / 1000, 0.05));
    this.precedent = maintenant;
    this.placerCurseur();
  }

  // Écran libre : le stick ou la croix déplace la main, qui désigne ce qu'elle survole.
  promener(pads, dt) {
    let [dx, dy] = [0, 0];
    for (const p of pads) {
      const b = (i) => (p.buttons[i]?.pressed ? 1 : 0);
      const [x = 0, y = 0] = p.axes;
      const force = Math.hypot(x, y);
      if (force > REPOS_STICK) {
        dx += (x / force) * Math.min(1, (force - REPOS_STICK) / (1 - REPOS_STICK));
        dy += (y / force) * Math.min(1, (force - REPOS_STICK) / (1 - REPOS_STICK));
      }
      dx += b(15) - b(14);
      dy += b(13) - b(12);
    }
    if (!dx && !dy) return;
    this.mode('manette');
    const vitesse = ecran.largeur * VITESSE_MAIN * dt;
    this.deplacer(this.position.x + dx * vitesse, this.position.y + dy * vitesse);
  }

  lireManettes(pads, maintenant) {
    const actives = new Set();
    const accueil = this.racine?.matches('.accueil');
    for (const p of pads) {
      const b = (i) => p.buttons[i]?.pressed;
      const [x = 0, y = 0] = this.libre ? [] : p.axes;
      const croix = (i) => !this.libre && b(i);
      if (croix(12) || y < -0.55) actives.add('haut');
      if (croix(13) || y > 0.55) actives.add('bas');
      if (croix(14) || x < -0.55) actives.add('gauche');
      if (croix(15) || x > 0.55) actives.add('droite');
      // À l'écran titre, n'importe quel bouton démarre, même ceux que le jeu n'emploie pas (pavé tactile, capture).
      if (accueil && [...p.buttons, ...(p.suivi?.brute.buttons.slice(p.buttons.length) ?? [])].some(({ pressed }) => pressed)) actives.add('valider');
      if (accueil) continue;
      if (b(0)) actives.add('valider');
      if (b(1)) actives.add('retour');
      if (b(9)) actives.add('pause');
      if (this.epaules && b(4)) actives.add('precedente');
      if (this.epaules && b(5)) actives.add('suivante');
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
        // Encore enfoncé, ce bouton ne doit pas agir aussi sur l'écran suivant.
        if (!(commande in DIRECTIONS)) this.oublierAppuis();
      }
    }
  }

  placerCurseur() {
    if (this.libre) this.main.style.transform = `translate(${this.position.x}px, ${this.position.y}px)`;
    const visible = this.element?.isConnected && this.racine && !this.libre;
    this.curseur.hidden = !visible;
    if (!visible) return;
    const r = this.element.getBoundingClientRect();
    this.curseur.classList.toggle('droit', r.height > HAUTEUR_PENCHEE || this.element.matches('[data-droit]'));
    Object.assign(this.curseur.style, {
      transform: `translate(${r.left - 7}px, ${r.top - 7}px)`,
      width: `${r.width + 14}px`,
      height: `${r.height + 14}px`,
    });
  }
}
