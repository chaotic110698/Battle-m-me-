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

// L'air fendu par la lame : fines stries concentriques, tranchant presque blanc.
const ARC = {
  vertexShader: `
    attribute vec4 teinte; attribute float rayon; varying vec4 vTeinte; varying float vRayon;
    void main() { vTeinte = teinte; vRayon = rayon; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    varying vec4 vTeinte; varying float vRayon;
    float alea(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() {
      float r = vRayon * 21.0;
      float f = fract(r);
      float strie = mix(alea(floor(r)), alea(floor(r) + 1.0), f * f * (3.0 - 2.0 * f));
      float fil = smoothstep(0.84, 0.97, vRayon) * (1.0 - smoothstep(0.98, 1.0, vRayon));
      float a = vTeinte.a * smoothstep(0.0, 0.55, vRayon) * (1.0 - smoothstep(0.97, 1.0, vRayon));
      gl_FragColor = vec4((vTeinte.rgb * (0.35 + 1.3 * strie * strie) + (vTeinte.rgb + 0.6) * fil * 2.2) * a, a * (0.16 + 0.3 * strie));
    }`,
};
const TRAIT = {
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform vec3 couleur; uniform float force; varying vec2 vUv;
    void main() {
      float large = sin(3.1416 * pow(clamp(vUv.x, 0.0, 1.0), 1.6)) + 0.001;
      float v = (vUv.y * 2.0 - 1.0) / large;
      float a = exp(-v * v * 3.0) * smoothstep(0.0, 0.35, vUv.x) * force;
      gl_FragColor = vec4((couleur * 1.5 + 3.0 * exp(-v * v * 30.0)) * a, a * 0.25);
    }`,
};
const REGLAGES = { transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide, depthWrite: false };

export class Sillage {
  constructor() {
    this.objet = new THREE.Group();
    this.points = []; // du plus ancien au plus récent : { x, y, sens, angle, age, couleur, epais, debut }
    this.geste = null; // frappe en cours de tracé…
    this.jusqua = 0; // … et part du geste déjà tracée

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NOMBRE * 9), 3));
    geometrie.setAttribute('teinte', new THREE.BufferAttribute(new Float32Array(NOMBRE * 12), 4));
    geometrie.setAttribute('rayon', new THREE.Float32BufferAttribute(Array.from({ length: NOMBRE * 3 }, (_, i) => [0, 0.6, 1][i % 3]), 1));
    const index = [];
    for (let i = 0; i < NOMBRE - 1; i += 1) {
      for (const j of [0, 1]) {
        const a = i * 3 + j;
        index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
    }
    geometrie.setIndex(index);
    this.arc = new THREE.Mesh(geometrie, new THREE.ShaderMaterial({ ...ARC, ...REGLAGES }));
    this.arc.frustumCulled = false;
    this.arc.renderOrder = 6;
    this.arc.visible = false;
    this.objet.add(this.arc);

    const forme = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
    this.traits = [0, 1, 2].map(() => {
      const trait = new THREE.Mesh(forme, new THREE.ShaderMaterial({ uniforms: { couleur: { value: new THREE.Color() }, force: { value: 0 } }, ...TRAIT, ...REGLAGES }));
      trait.renderOrder = 6;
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
      trait.scale.set(BOUT + 0.25 + t * 0.5, trait.largeur * (1 - t * 0.6), 1);
      trait.material.uniforms.force.value = (1 - t) ** 1.3;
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
      Object.assign(trait, { age: 0, monde: centreA(1), largeur: fort ? 0.62 : 0.36 });
      trait.rotation.z = sens > 0 ? lame.estoc * RAD : Math.PI - lame.estoc * RAD;
      trait.material.uniforms.couleur.value.copy(couleur);
      return;
    }
    const [debut, fin] = [angleLame(lame, de), angleLame(lame, a)];
    const n = Math.max(1, Math.ceil(Math.abs(fin - debut) / PAS));
    for (let i = de === 0 ? 0 : 1; i <= n; i += 1) {
      this.points.push({ ...centreA(i / n), sens, angle: debut + ((fin - debut) * i) / n, age: Math.max(0, 1 - i / n) * Math.max(1, images), couleur, epais: fort ? 1 : 0.55, debut: de === 0 && i === 0 });
    }
    if (this.points.length > NOMBRE) this.points.splice(0, this.points.length - NOMBRE);
  }

  dessiner(origine) {
    const { points } = this;
    this.arc.visible = points.length > 1;
    if (!this.arc.visible) return;
    const { position, teinte } = this.arc.geometry.attributes;
    for (let i = 0; i < NOMBRE; i += 1) {
      const p = points[Math.min(i, points.length - 1)];
      const t = p.age / DUREE;
      // Le croissant s'affine vers son tranchant en vieillissant.
      const interieur = THREE.MathUtils.lerp(BOUT - (BOUT - EPEE.prise) * p.epais, BOUT, t ** 0.6);
      // Deux gestes successifs ne se rejoignent pas.
      const alpha = p.debut || points[i + 1]?.debut ? 0 : (1 - t) ** 1.4;
      const [cos, sin] = [p.sens * Math.cos(p.angle * RAD), Math.sin(p.angle * RAD)];
      [interieur, interieur + (BOUT - interieur) * 0.6, BOUT + 0.04].forEach((rayon, j) => {
        position.setXYZ(i * 3 + j, p.x + cos * rayon - origine.x, p.y + sin * rayon - origine.y, 0.2);
        teinte.setXYZW(i * 3 + j, p.couleur.r, p.couleur.g, p.couleur.b, alpha);
      });
    }
    position.needsUpdate = true;
    teinte.needsUpdate = true;
  }
}
