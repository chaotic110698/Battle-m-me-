// Ce que tiennent les mains : une montre, un livre, une craie, un violon… (`tient` d'une pose en volume, src/data/figures.js,
// ou d'une animation). L'objet suit les mains, et n'apparaît que le temps du geste.
import * as THREE from 'three';
import { FIGURES, TENUES } from '../data/figures.js';
import { animationDe } from './mouvement.js';
import { Objet } from './objets.js';

const { clamp, damp, smoothstep } = THREE.MathUtils;
const DEG = Math.PI / 180;
const Y = new THREE.Vector3(0, 1, 0);
const vec = () => new THREE.Vector3();
const [p, q, r, x, y, z, taille] = Array.from({ length: 7 }, vec);
const [tour, autre] = [new THREE.Quaternion(), new THREE.Quaternion()];
const PASSAGE = 0.32; // s : d'une tenue à l'autre
// Dans le repère de la paume, en mètres depuis le poignet : son milieu, et le creux entre le pouce et l'index.
const PAUME = [0, 0.092, 0.018];
const FOURCHE = [0.046, 0.092, 0.018];
const PINCE = [0.038, 0.142, 0.036];
// Livre (forge/objets.py) : du dos à l'endroit où s'appuient les paumes ; demi-épaisseur, main comprise.
const APPUI = 0.092;
const EPAISSEUR = 0.026;
// Violon : où il se cale, depuis la clavicule [avant, haut, dehors] ; de combien il penche vers l'archet ; où passe le crin.
const EPAULE = [0.050, 0.052, 0.055];
const PENCHE = 34 * DEG;
const CORDES = [0, 0.207, 0.0655];
const CRIN = 0.0166; // m : de la baguette au crin
const CRAIE = 0.036; // m : du milieu d'un bâton de craie à son bout

// Repère de la paume, vu de l'os de la main : y vers les doigts, z hors de la paume.
function paumeDe({ axe, dos }) {
  const doigts = vec().fromArray(axe).normalize();
  const dehors = vec().fromArray(dos).negate();
  dehors.addScaledVector(doigts, -dehors.dot(doigts)).normalize();
  return new THREE.Matrix4().makeBasis(vec().crossVectors(doigts, dehors), doigts, dehors);
}

const cle = ({ objet, partie }) => `${objet}/${partie ?? ''}`;

export class Accessoires {
  // `noms` : les objets de son apparence. Ceux qui n'ont pas de tenue servent ailleurs (la bobine : electricite.js).
  constructor(vue, noms = []) {
    this.vue = vue;
    this.recul = 0; // minutes : une montre d'Einstein peut remonter le temps
    const mains = vue.modele?.os.bassin.userData.mains;
    this.paumes = mains && { G: paumeDe(mains.G), D: paumeDe(mains.D) };
    this.tenus = new Map(); // fermé ou ouvert, un livre reste le même livre
    for (const [nom, tenue] of mains ? Object.entries(TENUES) : []) {
      const objet = tenue.objet ?? nom;
      if (!noms.includes(objet)) continue;
      const rang = cle({ ...tenue, objet });
      if (!this.tenus.has(rang)) this.tenus.set(rang, { objet: new Objet(objet, tenue.partie && [tenue.partie]), noms: [], nom: null, cote: 'D', part: 0, passage: 0, avant: new THREE.Matrix4(), place: new THREE.Matrix4() });
      this.tenus.get(rang).noms.push(nom);
    }
    for (const { objet } of this.tenus.values()) objet.objet.matrixAutoUpdate = false;
    this.objets = [...this.tenus.values()].map(({ objet }) => objet.objet); // à placer dans la scène
  }

  // Ce qu'il tient à cet instant : { nom de la tenue : main du modèle, 'G' ou 'D' }.
  tientDe(c) {
    const { figure } = this.vue;
    const pose = figure.part > 0.5 && FIGURES[figure.nom]?.tient;
    if (!pose) return (figure.part < 0.5 && animationDe(c)?.tient) || {};
    // La main qui mène change de côté avec le regard.
    return Object.fromEntries(Object.entries(pose).map(([nom, main]) => [nom, (main === 'A') === (c.sens > 0) ? 'G' : 'D']));
  }

  // Après le calcul de la pose : les os sont à leur place dans le monde.
  maj(c, h) {
    const tient = this.tientDe(c);
    const poses = this.vue.figure.part > 0.5 ? FIGURES[this.vue.figure.nom] : null;
    this.recul = poses?.rebours ? this.recul + h * 90 : damp(this.recul, 0, 3, h);
    for (const tenu of this.tenus.values()) {
      const { objet: { objet, parties }, noms, place } = tenu;
      const nom = noms.find((n) => tient[n]);
      const nouveau = nom && (nom !== tenu.nom || tient[nom] !== tenu.cote);
      if (nouveau) {
        tenu.passage = tenu.part > 0.05 ? 1 : 0; // déjà en main, il glisse d'une tenue à l'autre
        tenu.avant.copy(place);
        Object.assign(tenu, { nom, cote: tient[nom] });
      }
      tenu.part = damp(tenu.part, nom ? 1 : 0, nom ? TENUES[nom].vite ?? 11 : 16, h);
      if (!nom && tenu.part < 0.02) tenu.part = 0;
      objet.visible = tenu.part > 0 && this.vue.objet.visible;
      if (!objet.visible) continue;
      this.placer(tenu, c.sens);
      if (tenu.passage > 0) {
        tenu.passage = Math.max(0, tenu.passage - h / (TENUES[tenu.nom].passage ?? PASSAGE));
        melanger(place, tenu.avant, smoothstep(tenu.passage, 0, 1));
      }
      objet.matrix.copy(place).scale(p.setScalar(Math.max(0.001, tenu.part)));
      objet.matrixWorldNeedsUpdate = true;
      if (parties.heures) this.regler(parties);
    }
  }

  // Le bout de craie qui dépasse de sa main, dans le monde ; rien s'il n'en tient pas.
  pointeDeCraie() {
    const craie = this.tenus.get('tableau/craie');
    if (!craie?.nom || craie.part < 0.5) return null;
    const { matrixWorld } = this.vue.modele.os[`main${craie.cote}`];
    p.setFromMatrixPosition(matrixWorld);
    const [a, b] = [-CRAIE, CRAIE].map((bout, i) => [q, r][i].set(0, bout, 0).applyMatrix4(craie.place));
    return p.distanceToSquared(a) > p.distanceToSquared(b) ? a : b;
  }

  // Un point du repère de la paume, dans le monde.
  point(cote, lieu, cible) {
    return cible.fromArray(lieu).applyMatrix4(this.paumes[cote]).applyMatrix4(this.vue.modele.os[`main${cote}`].matrixWorld);
  }

  placer(tenu, sens) {
    const { cote, objet: { parties }, place } = tenu;
    const { prise, place: lieu = [0, 0, 0], tourne = [0, 0, 0], ouvert = 0, echelle: grandeur = 1 } = TENUES[tenu.nom];
    const { os } = this.vue.modele;
    if (prise) {
      const echelle = this.vue.taille.valeur;
      if (prise === 'deuxMains') this.entreMains(parties, echelle);
      else if (prise === 'epaule') this.surEpaule(cote);
      else this.surCordes(cote);
      place.makeBasis(x, y, z).scale(taille.setScalar(echelle)).setPosition(p);
      return;
    }
    const miroir = cote === 'G' ? 1 : -1; // le pouce est de l'autre côté
    p.set(lieu[0] * miroir, lieu[1], lieu[2]);
    tour.setFromEuler(new THREE.Euler(tourne[0] * DEG, tourne[1] * miroir * DEG, tourne[2] * miroir * DEG));
    if (ouvert) tour.multiply(autre.setFromAxisAngle(Y, -Math.PI / 2)); // à plat : les pages tournent le dos à la paume
    place.compose(p, tour, taille.setScalar(grandeur)).premultiply(this.paumes[cote]).premultiply(os[`main${cote}`].matrixWorld);
    if (parties.gauche) ouvrir(parties, ouvert * DEG);
  }

  // Un livre entre les paumes : elles tiennent chacune un plat, et il s'ouvre quand elles s'écartent. Les pages font face à ce qu'il vise.
  entreMains(parties, echelle) {
    this.point('G', PAUME, p);
    this.point('D', PAUME, q);
    z.subVectors(q, p);
    const ecart = z.length() / echelle;
    x.crossVectors(Y, z).normalize();
    y.crossVectors(z.normalize(), x);
    const angle = Math.asin(clamp((ecart / 2 - EPAISSEUR) / APPUI, 0, 0.985));
    ouvrir(parties, angle);
    p.add(q).multiplyScalar(0.5).addScaledVector(x, (-APPUI * Math.cos(angle) + EPAISSEUR * Math.sin(angle)) * echelle);
  }

  // Un violon, du creux de l'épaule à la main qui tient le manche.
  surEpaule(cote) {
    const { os } = this.vue.modele;
    p.fromArray(EPAULE);
    p.z *= cote === 'G' ? -1 : 1;
    p.applyMatrix4(os[`clavicule${cote}`].matrixWorld);
    this.point(cote, FOURCHE, q);
    y.subVectors(q, p).normalize();
    os[`bras${cote === 'G' ? 'D' : 'G'}`].getWorldPosition(r).sub(os[`bras${cote}`].getWorldPosition(q)).normalize();
    z.copy(Y).multiplyScalar(Math.cos(PENCHE)).addScaledVector(r, Math.sin(PENCHE));
    z.addScaledVector(y, -z.dot(y)).normalize();
    x.crossVectors(y, z);
  }

  // Un archet : tenu à la hausse, il passe toujours par les cordes.
  surCordes(cote) {
    const violon = [...this.tenus.values()].find(({ noms }) => noms.includes('violon'));
    this.point(cote, PINCE, p);
    r.setFromMatrixColumn(violon.place, 2).normalize();
    q.fromArray(CORDES).applyMatrix4(violon.place).addScaledVector(r, CRIN * this.vue.taille.valeur);
    y.subVectors(q, p).normalize();
    z.copy(r).addScaledVector(y, -r.dot(y)).normalize();
    x.crossVectors(y, z);
  }

  // Une montre donne l'heure ; `recul` : de combien de minutes elle a remonté le temps.
  regler({ heures, minutes }) {
    const maintenant = new Date();
    const m = maintenant.getHours() * 60 + maintenant.getMinutes() + maintenant.getSeconds() / 60 - this.recul;
    minutes.rotation.z = (-m / 60) * Math.PI * 2;
    heures.rotation.z = (-m / 720) * Math.PI * 2;
  }

  detruire() {
    for (const { objet } of this.tenus.values()) objet.detruire();
  }
}

// Les deux moitiés d'un livre tournent autour de son dos, qui recule à mesure.
function ouvrir({ gauche, droite, dos }, angle) {
  gauche.rotation.y = -angle;
  droite.rotation.y = angle;
  dos.position.x = -0.017 * Math.sin(angle);
}

// Ramène `place` vers `avant`, d'une `part` de 0 à 1.
function melanger(place, avant, part) {
  avant.decompose(q, autre, r);
  place.decompose(p, tour, taille);
  place.compose(p.lerp(q, part), tour.slerp(autre, part), taille);
}
