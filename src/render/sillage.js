// Traînée d'une épée : un croissant sur la zone réellement balayée, ou un trait pour un estoc.
import * as THREE from 'three';
import { EPEE, angleLame } from '../sim/lame.js';
import { frappeEnCours } from '../sim/moveset.js';

const NOMBRE = 80; // échantillons du croissant
const PAS = 4; // degrés entre deux échantillons
const DUREE = 10; // images avant de disparaître
const DUREE_TRAIT = 8;
const BOUT = EPEE.prise + EPEE.longueur;
const COULEUR = 0xa8dcff;
const RAD = Math.PI / 180;

function losange() {
  const forme = new THREE.Shape([[0, 0], [0.62, 0.5], [1, 0], [0.62, -0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(forme);
}

export class Sillage {
  constructor() {
    this.objet = new THREE.Group();
    this.points = []; // du plus ancien au plus récent : { x, y, sens, angle, age, couleur, epais }
    this.geste = null; // frappe en cours de tracé…
    this.jusqua = 0; // … et part du geste déjà tracée

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NOMBRE * 9), 3));
    geometrie.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NOMBRE * 12), 4));
    const index = [];
    for (let i = 0; i < NOMBRE - 1; i += 1) {
      for (const j of [0, 1]) {
        const a = i * 3 + j;
        index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
    }
    geometrie.setIndex(index);
    this.arc = new THREE.Mesh(geometrie, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    this.arc.frustumCulled = false;
    this.arc.visible = false;
    this.objet.add(this.arc);

    const forme = losange();
    this.traits = [0, 1, 2].map(() => {
      const trait = new THREE.Mesh(forme, new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      trait.visible = false;
      trait.age = DUREE_TRAIT;
      this.objet.add(trait);
      return trait;
    });
  }

  maj(c, attaque, h, origine) {
    const images = h * 60;
    for (const p of this.points) p.age += images;
    this.points = this.points.filter((p) => p.age < DUREE);
    const frappe = attaque && frappeEnCours(c.action);
    if (frappe?.detail.lame) {
      // Reprend où le tracé s'est arrêté : aucun trou, même si l'affichage saute une image.
      const geste = `${attaque.nom}:${frappe.detail.images?.[0]}`;
      const de = geste === this.geste ? this.jusqua : 0;
      if (frappe.a > de) this.tracer(c, { ...frappe, de }, images);
      this.geste = geste;
      this.jusqua = frappe.a;
    } else {
      this.geste = null;
    }
    this.dessiner(origine);
    for (const trait of this.traits) {
      trait.age += images;
      trait.visible = trait.age < DUREE_TRAIT;
      if (!trait.visible) continue;
      const t = trait.age / DUREE_TRAIT;
      trait.position.set(trait.monde.x - origine.x, trait.monde.y - origine.y, 0.25);
      trait.scale.set(BOUT + 0.1 + t * 0.35, trait.largeur * (1 - t), 1);
      trait.material.opacity = 0.9 * (1 - t);
    }
  }

  tracer(c, { detail, de, a }, images) {
    const { lame } = detail;
    const sens = c.sens * (detail.dos ? -1 : 1);
    const couleur = new THREE.Color(lame.couleur ?? COULEUR);
    const fort = detail.degats >= 8 || detail.ultime;
    // Le personnage avance pendant le geste : le centre de l'arc avance avec lui.
    const centreA = (t) => ({
      x: THREE.MathUtils.lerp(c.xPrecedent, c.x, t) + sens * lame.pivot.x,
      y: THREE.MathUtils.lerp(c.yPrecedent, c.y, t) + lame.pivot.y,
    });
    if (lame.estoc !== undefined) {
      if (de > 0) return;
      const trait = this.traits.reduce((x, y) => (x.age > y.age ? x : y));
      Object.assign(trait, { age: 0, monde: centreA(1), largeur: fort ? 0.42 : 0.26 });
      trait.rotation.z = sens > 0 ? lame.estoc * RAD : Math.PI - lame.estoc * RAD;
      trait.material.color.copy(couleur).lerp(new THREE.Color(0xffffff), 0.35);
      return;
    }
    const [debut, fin] = [angleLame(lame, de), angleLame(lame, a)];
    const n = Math.max(1, Math.ceil(Math.abs(fin - debut) / PAS));
    for (let i = de === 0 ? 0 : 1; i <= n; i += 1) {
      this.points.push({ ...centreA(i / n), sens, angle: debut + ((fin - debut) * i) / n, age: Math.max(0, 1 - i / n) * Math.max(1, images), couleur, vif: Boolean(lame.couleur), epais: fort ? 1 : 0.55, debut: de === 0 && i === 0 });
    }
    if (this.points.length > NOMBRE) this.points.splice(0, this.points.length - NOMBRE);
  }

  dessiner(origine) {
    const { points } = this;
    this.arc.visible = points.length > 1;
    if (!this.arc.visible) return;
    const { position, color } = this.arc.geometry.attributes;
    for (let i = 0; i < NOMBRE; i += 1) {
      const p = points[Math.min(i, points.length - 1)];
      const suivant = points[i + 1];
      const t = p.age / DUREE;
      // Le croissant s'affine vers sa pointe extérieure en vieillissant.
      const interieur = THREE.MathUtils.lerp(BOUT - (BOUT - EPEE.prise) * p.epais, BOUT, t ** 0.6);
      const milieu = interieur + (BOUT - interieur) * 0.55;
      // Deux gestes successifs ne se rejoignent pas.
      const coupe = p.debut || suivant?.debut;
      const alpha = coupe ? 0 : 1 - t;
      const clair = p.vif ? 0.4 : 0.8;
      [[interieur, 0, 0], [milieu, 0.6, clair * 0.3], [BOUT + 0.03, 0.95, clair]].forEach(([rayon, opacite, blanc], j) => {
        const k = i * 3 + j;
        position.setXYZ(k, p.x + p.sens * Math.cos(p.angle * RAD) * rayon - origine.x, p.y + Math.sin(p.angle * RAD) * rayon - origine.y, 0.2);
        const { r, g, b } = p.couleur;
        color.setXYZW(k, r + (1 - r) * blanc, g + (1 - g) * blanc, b + (1 - b) * blanc, alpha * opacite);
      });
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
  }
}
