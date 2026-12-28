// Scène vivante derrière les menus : une arène et une troupe de combattants, filmés lentement.
import * as THREE from 'three';
import { ecran } from '../ecran.js';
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
// Jusqu'à cinq, un seul rang en pointe vers la caméra. Au-delà, deux rangs, chaque tête du fond entre deux de devant : le groupe
// tient alors entre les plateformes. `ecart` : m entre deux voisins, `recul` : combien la caméra s'éloigne pour chacun en plus de
// trois, et `menu` combien de plus à côté d'une liste ; `balance` : combien elle tourne autour d'eux.
const RANGS = {
  un: { ecart: 1.14, recul: 0.12, menu: 1, balance: 0.17, profondeur: (cote) => 0.55 - 0.66 * Math.abs(cote) },
  deux: { ecart: 0.72, recul: 0.05, menu: 1.24, balance: 0.1, profondeur: (cote) => (Math.round(cote) % 2 ? -0.7 : 0.75) },
};
const rangsPour = (nombre) => (nombre > 5 ? RANGS.deux : RANGS.un);
const DISTANCE = 6.7; // de la caméra au groupe : au fond, on s'écarte un peu plus pour rester visible entre ceux de devant
// Une place par combattant : le premier au milieu, les autres de part et d'autre. x, profondeur, direction du regard (un peu vers le milieu).
function placer(nombre) {
  const { ecart, profondeur } = rangsPour(nombre);
  return Array.from({ length: nombre }, (_, rang) => {
    const cote = (rang % 2 ? -1 : 1) * Math.ceil(rang / 2) + (nombre % 2 ? 0 : 0.5);
    const z = profondeur(cote);
    const x = cote * ecart * (nombre > 5 ? 1 - z / DISTANCE : 1);
    return [x, z, -1.38 - 0.32 * x];
  });
}
// La place de chacun. Au bout du dernier rang, les bras robotiques d'un fauteuil ne cachent aucun visage.
function repartir(troupe) {
  const places = placer(troupe.length);
  const assis = troupe.findIndex(({ apparence }, i) => i && apparence.fauteuil);
  if (assis > 0) [places[assis], places[places.length - 1]] = [places.at(-1), places[assis]];
  return places;
}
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

  // `troupe` : les personnages à montrer, le préféré du joueur en premier. Leurs fichiers et ceux de l'arène doivent déjà être chargés.
  async ouvrir(arene, troupe) {
    this.fermer();
    const essai = this.essai;
    const scene = new THREE.Scene();
    const decor = creerDecor(scene, arene, this.rendu, troupe.length);
    const places = repartir(troupe);
    const acteurs = troupe.map(({ moveset }, id) => {
      const [x, profondeur, regard] = places[id];
      const c = new Combattant({ id, nom: '', moveset, emplacement: { depart: { x, y: 0, sens: 1 } } });
      return Object.assign(c, { sol: arene.plateformes[0], profondeur, regard, celebre: false });
    });
    const vues = troupe.map(({ apparence }) => new CombattantVue(apparence));
    for (const vue of vues) scene.add(...vue.objets);
    this.rangs = rangsPour(troupe.length);
    this.large = 1 + this.rangs.recul * Math.max(0, troupe.length - 3); // la caméra recule quand le groupe s'élargit
    this.temps = 0;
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
      c.celebre = tour > 0 && (tour - 1) % acteurs.length === i && depuis < DUREE_POSE && (c.moveset.accueil ?? true);
      c.imageEtat = c.celebre ? depuis * 60 : this.temps * 60 + i * 25;
      vues[i].maj(c, 1, dt);
    });
    decor.maj(dt, acteurs);
    decor.flou(1.7);
  }

  filmer(dt) {
    const { camera, plan } = this;
    const suivre = 1 - Math.exp(-dt * 2.6);
    const { recul: distance, ...but } = CADRES[this.cadre];
    but.recul = distance * (this.rangs[this.cadre] ?? 1);
    for (const cle of Object.keys(plan)) plan[cle] += (but[cle] - plan[cle]) * suivre;
    camera.aspect = ecran.largeur / ecran.hauteur;
    const recul = plan.recul * this.large * Math.max(1, 1.6 / camera.aspect);
    const angle = this.rangs.balance * Math.sin(this.temps * 0.17);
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
