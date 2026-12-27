// Scène vivante derrière les menus : une arène et tous les combattants, filmés lentement.
import * as THREE from 'three';
import { PERSONNAGES } from '../data/personnages.js';
import { Combattant } from '../sim/combattant.js';
import { creerDecor } from './arene.js';
import { CombattantVue } from './combattant.js';
import { liberer } from './rendu.js';

// Selon l'écran : hauteur visée, recul, et décalage du groupe vers la droite (part de la largeur en 16/9).
const CADRES = {
  accueil: { vise: 0.98, recul: 5.6, cote: 0 },
  menu: { vise: 1.12, recul: 5.3, cote: 0.19 },
  fond: { vise: 1.5, recul: 7.5, cote: 0 },
};
const ECART = 1.14; // m entre deux voisins
// Une place par combattant, en pointe vers la caméra : le préféré du joueur au milieu, les autres de part et d'autre.
// x, profondeur, direction du regard (un peu vers le milieu).
const PLACES = PERSONNAGES.map((_, rang) => {
  const cote = (rang % 2 ? -1 : 1) * Math.ceil(rang / 2);
  const x = (cote + (PERSONNAGES.length % 2 ? 0 : 0.5)) * ECART;
  return [x, 0.55 - 0.66 * Math.abs(x / ECART), -1.38 - 0.32 * x];
});
const LARGE = 1 + 0.12 * (PERSONNAGES.length - 3); // la caméra recule quand le groupe s'élargit
const TOUR = 6.5; // s entre deux démonstrations
const DUREE_POSE = 3.2;

export class Vitrine {
  constructor(rendu) {
    this.rendu = rendu;
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    this.plan = { ...CADRES.accueil };
    this.cadre = 'accueil';
    this.scene = null;
    this.essai = 0; // une ouverture plus récente annule la précédente
  }

  get active() {
    return Boolean(this.scene);
  }

  // Les fichiers de l'arène et des combattants doivent déjà être chargés.
  async ouvrir(arene, prefere) {
    this.fermer();
    const essai = this.essai;
    const scene = new THREE.Scene();
    const decor = creerDecor(scene, arene, this.rendu, PLACES.length);
    const ordre = [...PERSONNAGES].sort((a, b) => (b.id === prefere) - (a.id === prefere));
    const acteurs = ordre.map(({ moveset }, id) => {
      const [x, profondeur, regard] = PLACES[id];
      const c = new Combattant({ id, nom: '', moveset, emplacement: { depart: { x, y: 0, sens: 1 } } });
      return Object.assign(c, { sol: arene.plateformes[0], profondeur, regard, celebre: false });
    });
    const vues = ordre.map(({ apparence }) => new CombattantVue(apparence));
    for (const vue of vues) scene.add(...vue.objets);
    Object.assign(this, { temps: 0 });
    const monte = { scene, decor, acteurs, vues };
    this.animer(monte, 1 / 60);
    this.filmer(0);
    await this.rendu.preparer(scene, this.camera, vues);
    if (essai !== this.essai) this.demonter(monte);
    else Object.assign(this, monte);
  }

  animer({ decor, acteurs, vues }, dt) {
    // Chacun son tour, un combattant montre sa pose de victoire ; les autres restent en garde.
    const tour = Math.floor(this.temps / TOUR);
    const depuis = this.temps - tour * TOUR;
    acteurs.forEach((c, i) => {
      c.celebre = tour > 0 && (tour - 1) % acteurs.length === i && depuis < DUREE_POSE;
      c.imageEtat = c.celebre ? depuis * 60 : this.temps * 60 + i * 25;
      vues[i].maj(c, 1, dt);
    });
    decor.maj(dt, acteurs);
    decor.flou(1.7);
  }

  filmer(dt) {
    const { camera, plan } = this;
    const suivre = 1 - Math.exp(-dt * 2.6);
    for (const cle of Object.keys(plan)) plan[cle] += (CADRES[this.cadre][cle] - plan[cle]) * suivre;
    camera.aspect = window.innerWidth / window.innerHeight;
    const recul = plan.recul * LARGE * Math.max(1, 1.6 / camera.aspect);
    const angle = 0.17 * Math.sin(this.temps * 0.17);
    camera.position.set(Math.sin(angle) * recul, 1.2 + 0.1 * Math.sin(this.temps * 0.23), Math.cos(angle) * recul);
    camera.lookAt(0, plan.vise, 0);
    const large = 1000 * camera.aspect;
    // Écran large : plus de place à droite de la liste.
    const cote = plan.cote * Math.min(1.3, camera.aspect / 1.78);
    camera.setViewOffset(large, 1000, -large * cote, 0, large, 1000);
  }

  maj(dt) {
    this.temps += dt;
    this.animer(this, dt);
    this.filmer(dt);
    this.rendu.render(this.scene, this.camera, dt, this.vues);
  }

  demonter({ scene, decor, vues }) {
    for (const vue of vues) vue.detruire();
    decor.detruire();
    liberer(scene);
  }

  fermer() {
    this.essai += 1;
    if (this.scene) this.demonter(this);
    this.scene = null;
  }
}
