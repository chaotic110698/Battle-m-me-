// Ce qu'un pouvoir visible doit savoir de celui qui l'exerce : où sont ses mains, où en est son coup, quelle pose il prend,
// quelle scène il joue. Base commune à l'électricité (electricite.js) et aux lois de la physique (phenomenes.js).
import * as THREE from 'three';
import { CHARGE } from '../data/config.js';
import { zoneDe } from '../sim/moveset.js';
import { portion } from './mouvement.js';

const { clamp, lerp } = THREE.MathUtils;
export const COTES = ['G', 'D'];
export const TOUR = Math.PI * 2;
const RELACHE = 6; // images que met un dessin à s'éteindre après la frappe
export const PROFONDEUR = { solide: 1.45, traversable: 0.8 }; // m : du milieu d'une plateforme à son bord

export const vec = () => new THREE.Vector3();
export const alea = (min, max) => min + Math.random() * (max - min);
export const entre = (a, b, t = 0.5) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
export const angle = (de, a) => Math.atan2(a.y - de.y, a.x - de.x);
export const decaler = ({ x, y, z = 0 }, dx, dy = 0, dz = 0) => ({ x: x + dx, y: y + dy, z: z + dz });

export class Pouvoir {
  // `vue` : le combattant tel qu'on le voit (combattant.js) ; `eclat` : la couleur de son énergie.
  constructor(vue, eclat) {
    this.vue = vue;
    this.couleur = new THREE.Color(eclat);
    this.sol = () => -100; // hauteur du sol sous un point ; donnée par le combat
    this.temps = 0;
    this.h = 0;
    this.contact = null; // là où son coup vient de toucher
    this.foyer = null; // où se trouve ce qu'il charge entre ses mains : { x, y, z, rayon }
    this.pose = { nom: null, depuis: 0 }; // pose en volume du moment
    this.scene = { nom: null, image: 0 }; // mise en scène du moment
    const infos = vue.modele?.os.bassin.userData;
    for (const cote of COTES) {
      // pince : là où le pouce et l'index se touchent.
      this[cote] = { cote, paume: vec(), doigts: vec(), pince: vec(), coude: vec(), vers: 0 };
      if (!infos?.mains) continue;
      const [axe, dos, pouce] = [infos.mains[cote].axe, infos.mains[cote].dos, infos.mains[cote].pouce].map((v) => vec().fromArray(v));
      Object.assign(this[cote], {
        versPaume: axe.clone().multiplyScalar(0.085).addScaledVector(dos, -0.03), versDoigts: axe.clone().multiplyScalar(0.17),
        versPince: axe.clone().multiplyScalar(0.145).addScaledVector(pouce, 0.04).addScaledVector(dos, -0.035),
      });
    }
  }

  // À chaque image, avant de dessiner. `h` : secondes écoulées, même pendant un arrêt à l'impact ; `coup` : l'attaque en cours.
  suivre(c, coup, h) {
    this.h = h;
    this.sens = c.sens;
    this.temps += h;
    this.foyer = null;
    for (const cote of COTES) this.suivreMain(this[cote]);
    if (this.contact && (this.contact.reste -= h) <= 0) this.contact = null;
    if (coup === this.coup && (!coup || c.action === this.action)) return; // le même coup deux fois de suite recommence tout
    Object.assign(this, { coup, action: c.action });
    this.contact = null;
    this.commencerCoup(coup);
  }

  commencerCoup() {}

  suivreMain(main) {
    const { os } = this.vue.modele ?? {};
    const { cote, paume, doigts, pince, coude } = main;
    if (main.versPaume) {
      const { matrixWorld } = os[`main${cote}`];
      paume.copy(main.versPaume).applyMatrix4(matrixWorld);
      doigts.copy(main.versDoigts).applyMatrix4(matrixWorld);
      pince.copy(main.versPince).applyMatrix4(matrixWorld);
      os[`avant${cote}`].getWorldPosition(coude);
    } else {
      this.vue.extremites[`gant${cote}`].getWorldPosition(paume);
      doigts.copy(paume);
      pince.copy(paume);
      this.vue[`coude${cote}`].getWorldPosition(coude);
    }
    main.vers = angle(coude, paume);
  }

  // La main qui mène une pose en volume (« A », figures.js).
  get meneuse() {
    return this[this.sens > 0 ? 'G' : 'D'];
  }

  // Tout ce qu'un dessin a besoin de savoir de cet instant.
  // avant : de 0 à 1 pendant la préparation ; t : de 0 à 1 pendant la frappe ; force : 1 pendant la frappe, puis s'éteint.
  lire(c, coup, alpha) {
    const { x, y } = this.vue.objet.position;
    const { preparation, active } = coup.duree;
    const fige = c.arretImpact > 0 || (c.action.charge > 0 && c.action.image < preparation); // un coup qui se charge attend
    const image = Math.max(0, c.action.image - 1 + (fige ? 1 : alpha));
    const lieu = (dx, dy, z = 0) => ({ x: x + dx * c.sens, y: y + dy, z });
    const zone = coup.zone && zoneDe(coup, { ...c.action, image });
    const { membre, membre2 } = c.moveset.animations[coup.animation];
    const sol = this.sol(x, y + 0.1);
    const but = this.contact ?? (zone && lieu(zone.x2 ?? zone.x, zone.y2 ?? zone.y));
    // Rien ne traverse le sol.
    if (but && zone?.y2 < 0 && but.y < sol) but.y = sol;
    return {
      c, coup, x, y, sens: c.sens, image, lieu, zone, but, sol, G: this.G, D: this.D,
      mains: [membre ?? 'gantD', membre2].filter(Boolean).map((m) => this[this.vue.coteVu(m, c.sens)]),
      avant: portion(image, 0, preparation), t: clamp((image - preparation) / Math.max(1, active), 0, 1), charge: c.action.charge / CHARGE.max,
      force: image < preparation - 0.5 ? 0 : clamp(1 - (image - preparation - active) / RELACHE, 0, 1),
    };
  }

  // La pose en volume du moment, si elle figure parmi `connues` ; elle compte ses secondes.
  suivrePose(coup, connues) {
    const { figure, objet } = this.vue;
    const nom = !coup && objet.visible && figure.part > 0.5 && figure.nom in connues ? figure.nom : null;
    this.pose = { nom, depuis: nom === this.pose.nom ? this.pose.depuis + this.h : 0 };
    return nom;
  }

  // L'instant d'une mise en scène, entrée ou victoire. Elle peut commencer avant qu'on ne le voie.
  // `image` : depuis le début ; `passe(n)` : vrai à l'image `n` seulement.
  suivreScene(c, nom) {
    if (!nom) {
      this.scene = { nom: null, image: 0 };
      return null;
    }
    const avant = this.scene.nom === nom ? this.scene.image : -1;
    const image = c.imageEtat;
    this.scene = { nom, image };
    const { x, y } = this.vue.objet.position;
    const sol = this.sol(x, y + 0.1);
    return { image, passe: (n) => avant < n && image >= n, x, y, sens: c.sens, sol: sol > -50 ? sol : y };
  }

  // Jusqu'où le sol continue autour de `x`, à la même hauteur, sur `rayon` mètres : [gauche, droite].
  etendue(x, sol, rayon) {
    const pas = 0.12;
    const [gauche, droite] = [-1, 1].map((cote) => {
      let loin = 0;
      while (loin < rayon && Math.abs(this.sol(x + cote * (loin + pas), sol + 0.1) - sol) < 0.02) loin += pas;
      return x + cote * (loin < rayon ? loin - 0.1 : rayon + 1);
    });
    return new THREE.Vector2(gauche, droite);
  }

  // De combien écraser un cercle posé au sol pour qu'il ne déborde pas de sa plateforme.
  aplatir(c, rayon) {
    return Math.min(1, (PROFONDEUR[c.sol?.type] ?? PROFONDEUR.solide) / rayon);
  }
}
