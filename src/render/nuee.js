// Particules calculées par la carte graphique : chacune ne reçoit qu'un départ, un élan et une durée ;
// le temps fait le reste (frottement, gravité, rebond). Créer cent étincelles ne coûte presque rien.
import * as THREE from 'three';
import { adresse, chargerTexture } from './ressources.js';

const PAS = 22; // nombres par particule
const CHAMPS = { depart: [4, 0], elan: [4, 4], forme: [4, 8], teinte: [4, 12], regle: [4, 16], etire: [2, 20] };
const FICHIERS = { eclats: 'effets/eclats.webp', fumee: 'effets/fumee.webp', feu: 'effets/feu.webp' };

// Cases de la planche d'éclats.
export const ECLAT = { halo: 0, etoile: 1, gerbe: 2, croix: 3, anneau: 4, souffle: 5, trait: 6, felure: 7, braise: -1, etincelle: -2 };

const images = {};
export async function chargerEffets() {
  await Promise.all(Object.entries(FICHIERS).map(async ([nom, fichier]) => {
    if (!images[nom] && adresse(fichier)) images[nom] = await chargerTexture(fichier, { couleur: nom === 'eclats' });
  }));
}

const couleurs = new Map();
// Couleur en lumière réelle, gardée d'un appel à l'autre.
export function teinte(hexa) {
  if (!couleurs.has(hexa)) couleurs.set(hexa, new THREE.Color(hexa));
  return couleurs.get(hexa);
}

// Trajet commun aux particules et aux débris : vitesse freinée, gravité, rebond amorti sur le sol.
const TRAJET = `
  uniform float temps;
  vec3 trajet(vec3 lieu, vec3 v0, float t, float g, float frein, float sol, out vec3 v) {
    float k = max(frein, 0.02);
    float e = exp(-k * t);
    float f = (1.0 - e) / k;
    v = vec3(v0.x * e, (v0.y + g / k) * e - g / k, v0.z * e);
    vec3 p = lieu + vec3(v0.x * f, v0.y * f + g / k * (f - t), v0.z * f);
    if (p.y < sol) {
      p.y = sol + (sol - p.y) * 0.32;
      v.y *= -0.32;
    }
    return p;
  }`;

// `flat` : la même valeur sur toute la particule. Interpolée, une image « 4 » deviendrait 3,9999 par endroits,
// et ces pixels seraient lus dans la case voisine de la planche.
const VARIABLES = 'varying vec2 vCoin; flat varying vec2 vAxe; flat varying vec4 vTeinte; flat varying float vVie; flat varying float vImage; flat varying vec3 vLieu;';

const SOMMETS = `
  attribute vec4 depart; attribute vec4 elan; attribute vec4 forme; attribute vec4 teinte; attribute vec4 regle; attribute vec2 etire;
  ${VARIABLES}
  ${TRAJET}
  void main() {
    float t = temps - depart.w;
    vVie = t / elan.w;
    if (vVie < 0.0 || vVie >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 v;
    vec3 p = trajet(depart.xyz, elan.xyz, t, regle.x, regle.y, regle.z, v);
    vec4 vue = viewMatrix * vec4(p, 1.0);
    float taille = max(0.0, forme.x + forme.y * t);
    float longueur = taille;
    vAxe = vec2(cos(forme.z + forme.w * t), sin(forme.z + forme.w * t));
    if (etire.x > 0.0) {
      // Étirée le long de sa course, comme sur une photo prise en mouvement.
      vec2 course = (viewMatrix * vec4(v, 0.0)).xy;
      float rapide = length(course);
      if (rapide > 0.001) vAxe = course / rapide;
      longueur += rapide * etire.x;
    }
    vCoin = position.xy;
    vue.xy += vAxe * position.x * longueur + vec2(-vAxe.y, vAxe.x) * position.y * taille * etire.y;
    gl_Position = projectionMatrix * vue;
    vTeinte = teinte;
    vImage = regle.w;
    vLieu = p;
  }`;

const EN_TETE = `uniform sampler2D carte;\n${VARIABLES}\n`
  + 'vec2 caseDe(float n, vec2 grille) { return (vec2(mod(n, grille.x), floor(n / grille.x)) + vec2(0.5 + vCoin.x, 0.5 - vCoin.y)) / grille; }\n';

const DESSINS = {
  // Lumières : elles s'ajoutent à l'image.
  eclats: `
    void main() {
      vec3 c = vTeinte.rgb;
      float a;
      if (vImage < 0.0) {
        // Étincelle : tête vive, queue effilée. Une braise refroidit vers le rouge.
        float u = vCoin.x + 0.5;
        float large = smoothstep(0.0, 0.85, u);
        float w = abs(vCoin.y) * 2.0 / max(0.08, large);
        a = large * (1.0 - smoothstep(0.92, 1.0, u)) * exp(-w * w * 2.6) * (1.0 - vVie * vVie);
        if (vImage > -1.5) c *= mix(vec3(1.0), vec3(1.0, 0.34, 0.09), smoothstep(0.1, 0.9, vVie));
      } else a = texture2D(carte, caseDe(vImage, vec2(4.0, 2.0))).r * pow(1.0 - vVie, 1.3);
      gl_FragColor = vec4(c * a * vTeinte.a, 0.0);
    }`,
  // Fumée et poussière : éclairées par le soleil de l'arène et par le dernier éclat.
  fumee: `
    uniform vec3 soleil; uniform vec3 versSoleil; uniform vec3 ambiance; uniform vec3 lieuEclair; uniform vec3 eclair;
    float recue(vec3 l, vec3 vers) {
      vec2 d = vec2(dot(vers.xy, vAxe), dot(vers.xy, vec2(-vAxe.y, vAxe.x)));
      return l.r * max(-d.x, 0.0) + l.b * max(d.x, 0.0) + l.g * max(d.y, 0.0) + dot(l, vec3(0.333)) * (0.35 * max(-d.y, 0.0) + 0.45 * abs(vers.z));
    }
    void main() {
      vec4 s = texture2D(carte, caseDe(vImage, vec2(4.0, 2.0)));
      // Bords fondus et relief adouci : sans cela, une petite bouffée ressemble à un caillou.
      float densite = s.a * (1.0 - 0.8 * smoothstep(0.1, 0.5, length(vCoin)));
      vec3 l = mix(vec3(dot(s.rgb, vec3(0.333))), s.rgb, 0.6) * 1.5;
      vec3 vers = lieuEclair - vLieu;
      float loin = dot(vers, vers);
      vec3 c = vTeinte.rgb * (soleil * recue(l, versSoleil) + ambiance * (0.45 + 0.55 * dot(l, vec3(0.333))) + eclair * recue(l, vers / sqrt(loin + 0.01)) / (loin + 0.6));
      // Elle se déchire en vieillissant plutôt que de pâlir d'un bloc.
      float a = smoothstep(vVie * 0.45, vVie * 0.45 + 0.8, densite) * vTeinte.a * smoothstep(0.0, 0.07, vVie) * (1.0 - vVie * vVie);
      gl_FragColor = vec4(c * a, a);
    }`,
  // Boule de feu : seize images fondues entre elles.
  feu: `
    uniform vec3 soleil; uniform vec3 ambiance;
    void main() {
      float f = vVie * 15.0;
      vec4 s = mix(texture2D(carte, caseDe(floor(f), vec2(4.0))), texture2D(carte, caseDe(min(floor(f) + 1.0, 15.0), vec2(4.0))), fract(f));
      // Là où l'image est transparente, sa couleur ne veut rien dire (elle est inventée par la compression).
      float h = s.r * smoothstep(0.02, 0.3, s.a);
      vec3 c = mix(vec3(0.7, 0.05, 0.01), vec3(1.0, 0.33, 0.05), smoothstep(0.05, 0.45, h));
      c = mix(c, vec3(1.0, 0.82, 0.45), smoothstep(0.45, 0.95, h)) * h * h * 12.0;
      gl_FragColor = vec4((c * vTeinte.rgb + vec3(0.13, 0.12, 0.12) * (soleil * s.g + ambiance) * s.a) * vTeinte.a, s.a * vTeinte.a);
    }`,
};

export class Nuee {
  // `genre` : eclats, fumee ou feu. `lumieres` : uniforms partagés (soleil, ambiance, dernier éclat).
  constructor(genre, capacite, heure, lumieres) {
    this.capacite = capacite;
    this.suivante = 0;
    this.heure = heure;
    const geometrie = new THREE.InstancedBufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geometrie.setIndex([0, 1, 2, 0, 2, 3]);
    geometrie.instanceCount = capacite;
    this.donnees = new Float32Array(capacite * PAS);
    for (let i = 0; i < capacite; i += 1) this.donnees.set([-1000, 0, 0, 0, 0.001], i * PAS + 3);
    this.tampon = new THREE.InstancedInterleavedBuffer(this.donnees, PAS, 1).setUsage(THREE.DynamicDrawUsage);
    for (const [nom, [n, decalage]] of Object.entries(CHAMPS)) geometrie.setAttribute(nom, new THREE.InterleavedBufferAttribute(this.tampon, n, decalage));
    const materiau = new THREE.ShaderMaterial({
      uniforms: { carte: { value: images[genre] ?? null }, temps: heure, ...lumieres },
      vertexShader: SOMMETS, fragmentShader: EN_TETE + DESSINS[genre],
      transparent: true, premultipliedAlpha: true, depthWrite: false,
    });
    this.maille = new THREE.Mesh(geometrie, materiau);
    this.maille.frustumCulled = false;
    this.maille.renderOrder = { fumee: 7, feu: 8, eclats: 9 }[genre];
  }

  // `file` : allongement par m/s (étincelles). `plat` : hauteur / largeur. `retard` : secondes avant d'apparaître.
  poser({
    x, y, z = 0, vx = 0, vy = 0, vz = 0, duree = 0.3, taille = 0.3, grossit = 0, angle = 0, tourne = 0,
    couleur = 0xffffff, force = 1, opacite = 1, gravite = 0, frein = 0, sol = -100, image = 0, file = 0, plat = 1, retard = 0,
  }) {
    const { r, g, b } = teinte(couleur);
    const place = this.suivante * PAS;
    this.donnees.set([
      x, y, z, this.heure.value + retard, vx, vy, vz, duree, taille, grossit, angle, tourne,
      r * force, g * force, b * force, opacite, gravite, frein, sol, image, file, plat,
    ], place);
    this.tampon.addUpdateRange(place, PAS);
    this.tampon.needsUpdate = true;
    this.suivante = (this.suivante + 1) % this.capacite;
  }

  detruire() {
    this.maille.geometry.dispose();
    this.maille.material.dispose();
  }
}

// Éclats de pierre, de bois ou de glace : de vrais petits volumes éclairés, qui tournent et rebondissent.
export class Debris {
  constructor(capacite, heure, couleur) {
    this.capacite = capacite;
    this.suivante = 0;
    this.heure = heure;
    const brut = new THREE.IcosahedronGeometry(0.5, 0);
    const p = brut.attributes.position;
    // Un caillou anguleux plutôt qu'une bille : chaque sommet est décalé selon sa place.
    for (let i = 0; i < p.count; i += 1) {
      const s = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7) * 43758.5;
      const r = 0.72 + 0.5 * (s - Math.floor(s));
      p.setXYZ(i, p.getX(i) * r * 1.25, p.getY(i) * r * 0.8, p.getZ(i) * r);
    }
    brut.computeVertexNormals();
    const geometrie = new THREE.InstancedBufferGeometry();
    geometrie.setAttribute('position', p);
    geometrie.setAttribute('normal', brut.attributes.normal);
    geometrie.instanceCount = capacite;
    this.donnees = new Float32Array(capacite * 12);
    for (let i = 0; i < capacite; i += 1) this.donnees.set([-1000, 0, 0, 0, 0.001], i * 12 + 3);
    this.tampon = new THREE.InstancedInterleavedBuffer(this.donnees, 12, 1).setUsage(THREE.DynamicDrawUsage);
    ['depart', 'elan', 'tour'].forEach((nom, i) => geometrie.setAttribute(nom, new THREE.InterleavedBufferAttribute(this.tampon, 4, i * 4)));
    const materiau = new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.92, flatShading: true });
    materiau.onBeforeCompile = (shader) => {
      shader.uniforms.temps = heure;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 depart; attribute vec4 elan; attribute vec4 tour;
          ${TRAJET}
          vec3 tourner(vec3 q, vec3 axe, float a) { return q * cos(a) + cross(axe, q) * sin(a) + axe * dot(axe, q) * (1.0 - cos(a)); }`)
        .replace('#include <beginnormal_vertex>', `
          float t = temps - depart.w;
          float vie = t / elan.w;
          vec3 axe = normalize(tour.xyz);
          float angle = length(tour.xyz) * min(t, elan.w);
          vec3 objectNormal = tourner(normal, axe, angle);`)
        .replace('#include <begin_vertex>', `
          vec3 v;
          float reste = vie < 0.0 || vie >= 1.0 ? 0.0 : tour.w * (1.0 - smoothstep(0.7, 1.0, vie));
          vec3 transformed = trajet(depart.xyz, elan.xyz, max(t, 0.0), 24.0, 0.6, -100.0, v) + tourner(position * reste, axe, angle);`);
    };
    this.maille = new THREE.Mesh(geometrie, materiau);
    this.maille.frustumCulled = false;
  }

  poser(x, y, z, vx, vy, vz, taille, duree) {
    const place = this.suivante * 12;
    const a = () => (Math.random() - 0.5) * 26;
    this.donnees.set([x, y, z, this.heure.value, vx, vy, vz, duree, a(), a(), a(), taille], place);
    this.tampon.addUpdateRange(place, 12);
    this.tampon.needsUpdate = true;
    this.suivante = (this.suivante + 1) % this.capacite;
  }

  detruire() {
    this.maille.geometry.dispose();
    this.maille.material.dispose();
  }
}
