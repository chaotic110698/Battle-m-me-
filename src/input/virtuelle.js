// Manette virtuelle tactile. Elle imite une manette standard (mêmes boutons, mêmes axes) :
// tout le reste du jeu la traite comme une manette branchée.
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
const COURSE_STICK = 44; // pixels entre le centre et l'inclinaison maximale

export class ManetteVirtuelle {
  constructor(parent = document.body) {
    this.tenus = new Set();
    this.brefs = new Set(); // appuis pas encore lus : un tapotement ne doit pas se perdre
    this.axes = [0, 0, 0, 0];
    this.doigts = []; // fonctions qui relâchent tout
    this.element = document.createElement('div');
    this.element.className = 'virtuelle';
    this.element.hidden = true;
    this.element.addEventListener('contextmenu', (e) => e.preventDefault());
    this.stick('gauche', 0);
    this.stick('droit', 2);
    for (const bouton of BOUTONS) this.bouton(bouton);
    parent.append(this.element);
  }

  bouton({ i, texte, classe }) {
    const element = document.createElement('div');
    element.className = `v-bouton v-${classe}`;
    element.textContent = texte;
    element.dataset.bouton = i;
    const doigts = new Set();
    const relacher = (id) => {
      doigts.delete(id);
      if (doigts.size) return;
      this.tenus.delete(i);
      element.classList.remove('appui');
    };
    element.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      element.setPointerCapture?.(e.pointerId);
      doigts.add(e.pointerId);
      this.tenus.add(i);
      this.brefs.add(i);
      element.classList.add('appui');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, (e) => relacher(e.pointerId));
    this.doigts.push(() => {
      for (const id of [...doigts]) relacher(id);
    });
    this.element.append(element);
  }

  // Le stick part du point touché : pas besoin de viser son centre.
  stick(nom, axe) {
    const base = document.createElement('div');
    base.className = `v-stick v-stick-${nom}`;
    base.innerHTML = `<i></i><span>${nom === 'droit' ? 'SMASH' : ''}</span>`;
    const tete = base.firstChild;
    let doigt = null;
    let origine = null;
    const placer = (x, y) => {
      this.axes[axe] = x;
      this.axes[axe + 1] = y;
      tete.style.transform = `translate(${x * COURSE_STICK}px, ${y * COURSE_STICK}px)`;
    };
    const relacher = () => {
      doigt = null;
      placer(0, 0);
    };
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (doigt !== null) return;
      base.setPointerCapture?.(e.pointerId);
      doigt = e.pointerId;
      origine = { x: e.clientX, y: e.clientY };
    });
    base.addEventListener('pointermove', (e) => {
      if (e.pointerId !== doigt) return;
      const x = (e.clientX - origine.x) / COURSE_STICK;
      const y = (e.clientY - origine.y) / COURSE_STICK;
      const longueur = Math.max(1, Math.hypot(x, y));
      placer(x / longueur, y / longueur);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      base.addEventListener(type, (e) => e.pointerId === doigt && relacher());
    }
    this.doigts.push(relacher);
    this.element.append(base);
  }

  montrer(visible) {
    if (this.element.hidden === !visible) return;
    this.element.hidden = !visible;
    document.body.classList.toggle('avec-virtuelle', visible);
    if (!visible) {
      for (const relacher of this.doigts) relacher();
      this.brefs.clear();
    }
  }

  // Même forme qu'un objet Gamepad ; null quand elle est masquée.
  lire() {
    if (this.element.hidden) return null;
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: this.tenus.has(i) || this.brefs.has(i) }));
    this.brefs.clear();
    return { id: 'Manette virtuelle', axes: [...this.axes], buttons };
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
