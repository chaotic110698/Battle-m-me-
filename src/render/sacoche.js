// La sacoche de Charles Darwin. Dans son modèle, elle est soudée à la hanche : ici, elle reçoit sa propre articulation. Elle pend, se
// balance avec sa marche, et suit son poing quand il frappe avec. Purement visuel.
import * as THREE from 'three';
import { Ressort } from './mouvement.js';

const { clamp, smoothstep } = THREE.MathUtils;
// Au repos, dans le repère du modèle (x vers l'avant, y vers le haut, z vers sa droite) : où elle se trouve, et ses anneaux.
const BOITE = new THREE.Box3(new THREE.Vector3(-0.19, 0.76, 0.19), new THREE.Vector3(0.17, 1.08, 0.36));
const ANNEAUX = new THREE.Vector3(-0.018, 1.0, 0.24);
const LONGE = 0.26; // m : du poing à la sacoche, quand il la fait tourner
const MAX = 0.7; // rad : elle ne se balance pas plus
const vec = () => new THREE.Vector3();

// Les pièces d'un maillage : pour chaque sommet, le numéro de la sienne. Une couture de texture double ses sommets sans la couper.
function pieces(points, index) {
  const chef = points.map((_, i) => i);
  const remonter = (i) => { let k = i; while (chef[k] !== k) k = chef[k] = chef[chef[k]]; return k; };
  const lieux = new Map();
  points.forEach((p, i) => {
    const cle = `${Math.round(p.x * 2e4)},${Math.round(p.y * 2e4)},${Math.round(p.z * 2e4)}`;
    if (lieux.has(cle)) chef[remonter(i)] = remonter(lieux.get(cle));
    else lieux.set(cle, i);
  });
  for (let i = 0; i < index.count; i += 3) for (const k of [1, 2]) chef[remonter(index.getX(i + k))] = remonter(index.getX(i));
  return points.map((_, i) => remonter(i));
}

// Ce qui est à elle : ce qui tient tout entier dans sa boîte, et le bas de sa bandoulière. Ni le pantalon, ni le manteau.
function siens(points, index) {
  const numeros = pieces(points, index);
  const cadres = new Map();
  numeros.forEach((n, i) => cadres.set(n, (cadres.get(n) ?? new THREE.Box3()).expandByPoint(points[i])));
  const sangle = ({ min, max }) => min.y > 0.7 && min.z > -0.32 && max.z < 0.42 && max.y > 1.2;
  return numeros.map((n, i) => BOITE.containsPoint(points[i]) && (BOITE.containsBox(cadres.get(n)) || sangle(cadres.get(n))));
}

// Donne à la sacoche d'un modèle sa propre articulation, sous le bassin. Renvoie cet os, ou rien si le modèle n'en porte pas.
// À faire sur un modèle au repos, avant que quiconque ne retienne son squelette. `maille` : le corps.
export function decrocher(maille, bassin) {
  const { geometry, skeleton } = maille;
  maille.updateWorldMatrix(true, true);
  bassin.updateWorldMatrix(true, false);
  const rang = skeleton.bones.length;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  if (geometry.userData.sacoche === undefined) { // la géométrie est partagée par tous les Darwin : une seule fois
    const points = Array.from({ length: position.count }, (_, k) => maille.localToWorld(maille.getVertexPosition(k, vec())));
    let trouves = 0;
    siens(points, geometry.index).forEach((aElle, k) => {
      if (!aElle) return;
      skinIndex.setXYZW(k, rang, 0, 0, 0);
      skinWeight.setXYZW(k, 1, 0, 0, 0);
      trouves += 1;
    });
    geometry.userData.sacoche = trouves;
  }
  if (!geometry.userData.sacoche) return null;
  const os = new THREE.Bone();
  os.name = 'sacoche';
  bassin.add(os);
  os.position.copy(bassin.worldToLocal(ANNEAUX.clone()));
  os.updateWorldMatrix(false, false);
  // Au repos, elle est exactement là où le bassin la tenait.
  const inverse = os.matrixWorld.clone().invert().multiply(bassin.matrixWorld).multiply(skeleton.boneInverses[skeleton.bones.indexOf(bassin)]);
  maille.bind(new THREE.Skeleton([...skeleton.bones, os], [...skeleton.boneInverses, inverse]), maille.bindMatrix);
  return os;
}

const [tour, droit, libre, sien] = [0, 0, 0, 0].map(() => new THREE.Quaternion());
const [poing, coude, cible, bas] = [vec(), vec(), vec(), vec()];
const BAS = new THREE.Vector3(0, -1, 0);

export class Sacoche {
  constructor(vue) {
    this.vue = vue;
    this.os = vue.modele?.os.sacoche ?? null;
    if (!this.os) return;
    this.repos = this.os.position.clone();
    this.balance = new Ressort(0);
    this.ouverte = new Ressort(0); // elle s'écarte de la hanche
    this.vx = 0;
    this.vy = 0;
  }

  // `attaque` : le coup qu'il donne avec, s'il y en a un ; `h` : secondes écoulées.
  maj(c, attaque, image, h) {
    const { os, vue } = this;
    if (!os) return;
    const bassin = os.parent;
    if (h > 0) {
      const [ax, ay] = [(c.vx - this.vx) * c.sens, c.vy - this.vy];
      Object.assign(this, { vx: c.vx, vy: c.vy });
      this.balance.vitesse += clamp(ax, -9, 9) * 0.55;
      this.ouverte.vitesse += clamp(Math.abs(ay) + Math.abs(ax) * 0.3, 0, 9) * 0.3;
      const marche = c.sol ? Math.min(1, Math.abs(c.vx) / 7) * 0.16 * Math.sin(vue.temps * 15) : 0;
      this.balance.suivre(clamp(-c.vx * c.sens * 0.016, -0.3, 0.3) + marche, 11, h, 0.32);
      this.ouverte.suivre(c.sol ? 0.02 : 0.2, 11, h, 0.35);
    }
    // Quoi que fasse la hanche, elle pend : on part du modèle droit, et on y ajoute son balancement.
    vue.modele.objet.getWorldQuaternion(droit);
    bassin.getWorldQuaternion(sien).invert();
    libre.copy(sien).multiply(droit).multiply(tour.setFromEuler(new THREE.Euler(-clamp(this.ouverte.valeur, 0, MAX), 0, clamp(this.balance.valeur, -MAX, MAX))));
    os.quaternion.slerpQuaternions(tour.identity(), libre, 0.75);
    os.position.copy(this.repos);
    const prise = attaque ? this.prise(attaque, image) : 0;
    if (prise > 0) this.brandir(c, attaque, prise);
    os.updateWorldMatrix(false, false);
  }

  // Empoignée pendant l'élan, lâchée après le coup.
  prise({ duree: { preparation, active } }, image) {
    return smoothstep(image, 0, preparation * 0.7) * (1 - smoothstep(image, preparation + active + 2, preparation + active + 10));
  }

  // Au bout de sa sangle, elle prolonge le bras qui la fait tourner.
  brandir(c, attaque, prise) {
    const { os, vue } = this;
    const main = vue.modele.os[(c.moveset.animations[attaque.animation].membre ?? 'gantD').replace('gant', 'main')];
    poing.setFromMatrixPosition(main.matrixWorld);
    coude.setFromMatrixPosition(main.parent.matrixWorld);
    bas.subVectors(poing, coude).normalize();
    cible.copy(poing).addScaledVector(bas, LONGE - 0.1);
    os.position.lerp(os.parent.worldToLocal(cible), prise);
    // Le fond de la sacoche part vers l'avant du bras.
    os.parent.getWorldQuaternion(sien).invert();
    vue.modele.objet.getWorldQuaternion(droit);
    bas.applyQuaternion(tour.copy(droit).invert());
    libre.setFromUnitVectors(BAS, bas).premultiply(droit).premultiply(sien);
    os.quaternion.slerp(libre, prise);
  }
}
