// Ce que tiennent les mains dans certaines poses : une montre, un livre, une craie… (`tient` dans src/data/figures.js).
// L'objet suit la main, et n'apparaît que le temps de la pose.
import * as THREE from 'three';
import { FIGURES, TENUES } from '../data/figures.js';
import { Objet } from './objets.js';

const DEG = Math.PI / 180;
const TAILLE = new THREE.Vector3(1, 1, 1);

// Repère de la paume, vu de l'os de la main : y vers les doigts, z hors de la paume.
function paumeDe({ axe, dos }) {
  const y = new THREE.Vector3().fromArray(axe).normalize();
  const z = new THREE.Vector3().fromArray(dos).negate();
  z.addScaledVector(y, -z.dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z);
}

export class Accessoires {
  // `noms` : les objets de son apparence. Ceux qui n'ont pas de tenue servent ailleurs (la bobine : electricite.js).
  constructor(vue, noms = []) {
    this.vue = vue;
    this.paumes = vue.modele?.os.bassin.userData.mains;
    this.tenus = noms.filter((nom) => TENUES[nom] && this.paumes).map((nom) => ({ nom, objet: new Objet(nom), part: 0, cote: 'D', tenue: new THREE.Matrix4() }));
    for (const { objet } of this.tenus) objet.objet.matrixAutoUpdate = false;
    this.objets = this.tenus.map(({ objet }) => objet.objet); // à placer dans la scène
    if (this.paumes) this.paumes = { G: paumeDe(this.paumes.G), D: paumeDe(this.paumes.D) };
  }

  // Après le calcul de la pose : les os sont à leur place dans le monde.
  maj(sens, h) {
    const { figure, modele, objet: corps } = this.vue;
    const tient = figure.part > 0.5 ? FIGURES[figure.nom]?.tient : null;
    for (const tenu of this.tenus) {
      const { nom, objet, tenue } = tenu;
      const main = tient?.[nom];
      if (main && tenu.part < 0.02) {
        // La main qui mène change de côté avec le regard ; un objet déjà en main n'en change pas.
        tenu.cote = (main === 'A') === (sens > 0) ? 'G' : 'D';
        const { place, tourne = [0, 0, 0] } = TENUES[nom];
        const miroir = tenu.cote === 'G' ? 1 : -1; // le pouce est de l'autre côté
        tenue.compose(new THREE.Vector3(place[0] * miroir, place[1], place[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(tourne[0] * DEG, tourne[1] * miroir * DEG, tourne[2] * miroir * DEG)), TAILLE);
        tenue.premultiply(this.paumes[tenu.cote]);
      }
      tenu.part = THREE.MathUtils.damp(tenu.part, main ? 1 : 0, main ? 11 : 16, h);
      if (!main && tenu.part < 0.02) tenu.part = 0;
      objet.objet.visible = tenu.part > 0 && corps.visible;
      if (!objet.objet.visible) continue;
      objet.objet.matrix.multiplyMatrices(modele.os[`main${tenu.cote}`].matrixWorld, tenue).scale(new THREE.Vector3().setScalar(tenu.part));
      objet.objet.matrixWorldNeedsUpdate = true;
      this.regler(nom, objet);
    }
  }

  // Une montre donne l'heure.
  regler(nom, { parties: { heures, minutes } }) {
    if (!heures) return;
    const maintenant = new Date();
    const m = maintenant.getMinutes() + maintenant.getSeconds() / 60;
    minutes.rotation.z = (-m / 60) * Math.PI * 2;
    heures.rotation.z = (-((maintenant.getHours() % 12) + m / 60) / 12) * Math.PI * 2;
  }

  detruire() {
    for (const { objet } of this.tenus) objet.detruire();
  }
}
