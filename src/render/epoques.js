// Le Smash Final de Charles Darwin : les pages de la vie se tournent derrière l'arène, de l'océan ancien aux Galápagos, puis
// l'arbre du vivant se dresse. Un seul grand plan peint par un shader, des silhouettes découpées, et un arbre de lumière.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { portion } from './mouvement.js';
import { Tiges, courbe } from './vegetal.js';
import { sort } from './animaux.js';

const { clamp, lerp } = THREE.MathUtils;
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Océan, forêt ancienne, plaine, désert, île volcanique, Galápagos : l'image où chaque page se tourne.
const PAGES = [30, 82, 108, 134, 160, 186];
const TOURNE = 12; // images pour tourner une page

const CIEL = `
  uniform float force; uniform float temps; uniform float page; uniform float tourne; varying vec2 vLieu;
  float hasard(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float grain(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hasard(i), hasard(i + vec2(1.0, 0.0)), f.x), mix(hasard(i + vec2(0.0, 1.0)), hasard(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float nuage(vec2 p) { return grain(p) * 0.55 + grain(p * 2.1 + 7.0) * 0.28 + grain(p * 4.3 + 3.0) * 0.17; }
  // Une crête : 1 dessous, 0 dessus.
  float crete(float y, float h) { return 1.0 - smoothstep(h - 0.004, h + 0.004, y); }

  vec3 ocean(vec2 p) {
    vec3 c = mix(vec3(0.0, 0.05, 0.10), vec3(0.06, 0.36, 0.46), smoothstep(0.1, 1.0, p.y));
    float rais = pow(0.5 + 0.5 * sin((p.x + (p.y - 1.0) * 0.28) * 34.0 + sin(temps * 0.5) + grain(vec2(p.x * 9.0, temps * 0.4)) * 3.0), 3.0);
    c += vec3(0.16, 0.34, 0.32) * rais * smoothstep(0.25, 1.0, p.y) * 0.6;
    float algue = crete(p.y, 0.26 + 0.07 * nuage(vec2(p.x * 9.0, 1.0)) + 0.09 * pow(abs(sin(p.x * 61.0 + sin(temps + p.x * 20.0) * p.y * 1.6)), 9.0));
    return mix(c, vec3(0.005, 0.05, 0.07), algue);
  }
  vec3 foret(vec2 p) {
    vec3 c = mix(vec3(0.34, 0.45, 0.22), vec3(0.05, 0.13, 0.06), smoothstep(0.3, 0.95, p.y));
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float x = p.x * (9.0 + k * 6.0) + k * 5.3 + 0.18 * sin(p.y * 7.0 + k);
      float tronc = smoothstep(0.17, 0.13, abs(fract(x) - 0.5 + 0.12 * (hasard(vec2(floor(x), k)) - 0.5)) + 0.05 * (1.0 - smoothstep(0.2, 0.34, p.y)) * -1.0) * step(0.3, hasard(vec2(floor(x), k + 4.0)));
      c = mix(c, mix(vec3(0.012, 0.03, 0.014), c, 0.55 - k * 0.22), tronc);
    }
    float feuilles = smoothstep(0.52, 0.6, nuage(p * vec2(22.0, 11.0)) + (p.y - 0.78) * 1.3);
    float fougere = crete(p.y, 0.24 + 0.1 * abs(sin(p.x * 38.0)) * nuage(vec2(p.x * 16.0, 2.0)) + 0.02 * sin(p.x * 260.0));
    c += vec3(0.5, 0.55, 0.2) * pow(max(0.0, 1.0 - abs(p.x - 0.55 + (p.y - 0.5) * 0.3) * 5.0), 2.0) * 0.45;
    return mix(c, vec3(0.008, 0.026, 0.01), max(feuilles, fougere));
  }
  vec3 plaine(vec2 p) {
    vec3 c = mix(vec3(0.86, 0.70, 0.42), vec3(0.20, 0.38, 0.55), smoothstep(0.3, 0.9, p.y));
    c = mix(c, vec3(0.95, 0.86, 0.68), 0.6 * smoothstep(0.5, 0.75, nuage(vec2(p.x * 6.0 + temps * 0.04, p.y * 15.0))) * smoothstep(0.35, 0.55, p.y));
    c = mix(c, vec3(0.30, 0.38, 0.34), crete(p.y, 0.36 + 0.10 * nuage(vec2(p.x * 7.0, 3.0))));
    c = mix(c, vec3(0.34, 0.33, 0.10), crete(p.y, 0.31 + 0.03 * sin(p.x * 11.0)));
    return mix(c, vec3(0.13, 0.13, 0.035), crete(p.y, 0.235 + 0.02 * sin(p.x * 17.0 + 1.0) + 0.018 * grain(vec2(p.x * 420.0 + sin(temps * 2.0), 1.0))));
  }
  vec3 desert(vec2 p) {
    vec3 c = mix(vec3(0.95, 0.52, 0.20), vec3(0.42, 0.16, 0.16), smoothstep(0.3, 0.95, p.y));
    c += vec3(1.0, 0.75, 0.35) * smoothstep(0.05, 0.046, length((p - vec2(0.59, 0.45)) * vec2(2.2, 1.0)));
    c = mix(c, vec3(0.52, 0.24, 0.13), crete(p.y, 0.33 + 0.12 * smoothstep(0.5, 0.53, grain(vec2(p.x * 8.0, 9.0)))));
    float d = 0.29 + 0.04 * sin(p.x * 9.0) + 0.02 * sin(p.x * 23.0 + 1.0);
    c = mix(c, mix(vec3(0.72, 0.38, 0.15), vec3(0.30, 0.13, 0.07), smoothstep(-0.2, 0.4, cos(p.x * 9.0))), crete(p.y, d));
    return mix(c, vec3(0.20, 0.085, 0.04), crete(p.y, 0.21 + 0.035 * sin(p.x * 13.0 + 2.0)));
  }
  vec3 volcan(vec2 p) {
    p = vec2(0.42 + (p.x - 0.46) * 1.45, 0.2 + (p.y - 0.2) * 1.55);
    vec3 c = mix(vec3(0.46, 0.12, 0.04), vec3(0.035, 0.022, 0.035), smoothstep(0.25, 0.85, p.y));
    float fume = nuage(vec2((p.x - 0.42) * 9.0, p.y * 5.0 - temps * 0.5)) * smoothstep(0.34, 0.1, abs(p.x - 0.42 - (p.y - 0.6) * 0.25) / (0.3 + p.y));
    c = mix(c, vec3(0.10, 0.055, 0.05), smoothstep(0.3, 0.6, fume) * smoothstep(0.5, 0.7, p.y));
    float h = 0.24 + 0.40 * pow(max(0.0, 1.0 - abs(p.x - 0.42) * 3.1), 1.35) + 0.014 * grain(vec2(p.x * 60.0, 0.0));
    h = min(h, 0.585 + 0.012 * sin(p.x * 130.0));
    float cone = crete(p.y, h);
    float gerbe = smoothstep(0.10, 0.0, abs(p.x - 0.42) - 0.012 - (p.y - 0.58) * 0.14 * grain(vec2(p.x * 90.0, p.y * 30.0 - temps * 9.0))) * smoothstep(0.84, 0.56, p.y) * step(0.56, p.y);
    c += vec3(2.0, 0.62, 0.12) * gerbe * (0.5 + grain(vec2(p.x * 160.0, p.y * 40.0 - temps * 12.0)));
    c = mix(c, vec3(0.03, 0.018, 0.018), cone);
    float coulee = smoothstep(0.010, 0.002, abs(p.x - 0.42 - 0.035 * sin(p.y * 24.0) * (0.6 - p.y) * 4.0)) + smoothstep(0.008, 0.002, abs(p.x - 0.455 - 0.05 * sin(p.y * 17.0 + 1.0) * (0.6 - p.y) * 4.0));
    return c + vec3(1.9, 0.5, 0.08) * cone * coulee * (0.6 + 0.4 * sin(p.y * 60.0 + temps * 4.0));
  }
  vec3 galapagos(vec2 p) {
    vec3 c = mix(vec3(1.0, 0.78, 0.44), vec3(0.16, 0.46, 0.62), smoothstep(0.34, 0.88, p.y));
    c = mix(c, vec3(1.0, 0.93, 0.8), 0.7 * smoothstep(0.52, 0.78, nuage(vec2(p.x * 5.0 + temps * 0.05, p.y * 12.0 + 4.0))) * smoothstep(0.38, 0.6, p.y));
    c = mix(c, vec3(0.16, 0.22, 0.18), crete(p.y, 0.345 + 0.10 * pow(max(0.0, 1.0 - abs(p.x - 0.28) * 5.0), 0.8) + 0.07 * pow(max(0.0, 1.0 - abs(p.x - 0.74) * 6.0), 0.7) + 0.01 * grain(vec2(p.x * 80.0, 2.0))));
    vec3 mer = mix(vec3(0.02, 0.24, 0.30), vec3(0.12, 0.55, 0.55), smoothstep(0.16, 0.34, p.y));
    mer += vec3(1.0, 0.8, 0.5) * smoothstep(0.72, 0.9, grain(vec2(p.x * 70.0, p.y * 260.0 + temps * 2.0))) * 0.6;
    c = mix(c, mer, crete(p.y, 0.342));
    return mix(c, vec3(0.05, 0.045, 0.035), crete(p.y, 0.215 + 0.03 * nuage(vec2(p.x * 13.0, 6.0))));
  }
  vec3 peindre(float n, vec2 p) { return n < 0.5 ? ocean(p) : n < 1.5 ? foret(p) : n < 2.5 ? plaine(p) : n < 3.5 ? desert(p) : n < 4.5 ? volcan(p) : galapagos(p); }

  void main() {
    // La page qui s'en va se soulève et s'enroule de droite à gauche ; la suivante est dessous.
    float bord = mix(1.06, -0.1, tourne) + 0.02 * sin(vLieu.y * 3.0);
    vec3 c = tourne <= 0.0 ? peindre(page, vLieu) : vLieu.x < bord ? peindre(page, vLieu) : peindre(page + 1.0, vLieu);
    if (tourne > 0.0) {
      float d = vLieu.x - bord;
      vec3 papier = vec3(0.93, 0.83, 0.62) * (0.72 + 0.28 * sin(clamp(-d / 0.07, 0.0, 1.0) * 3.14));
      c = mix(c, papier, smoothstep(-0.072, -0.068, d) * (1.0 - smoothstep(-0.002, 0.002, d)));
      c *= 1.0 - 0.55 * smoothstep(0.05, 0.0, d) * step(0.0, d);
    }
    float cadre = smoothstep(0.0, 0.14, vLieu.x) * smoothstep(1.0, 0.86, vLieu.x) * smoothstep(1.0, 0.86, vLieu.y);
    gl_FragColor = vec4(c * 0.82, force * cadre);
  }`;

const peindre = () => new THREE.ShaderMaterial({
  uniforms: { force: { value: 0 }, temps: { value: 0 }, page: { value: 0 }, tourne: { value: 0 } },
  vertexShader: 'varying vec2 vLieu; void main() { vLieu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: CIEL, transparent: true, depthWrite: false,
});

// ---------- silhouettes d'un autre âge ----------
// Un contour fermé et souple ; environ 1 de long, tourné vers +x.
const decoupe = (points) => new THREE.ShapeGeometry(new THREE.Shape(new THREE.CatmullRomCurve3(points.map(([x, y]) => vec(x, y)), true, 'catmullrom', 0.5).getPoints(points.length * 6).map(({ x, y }) => new THREE.Vector2(x, y))));
const SILHOUETTES = {
  plesiosaure: () => mergeGeometries([
    decoupe([[0.95, 0.27], [0.83, 0.32], [0.72, 0.26], [0.5, 0.13], [0.28, 0.1], [0.0, 0.14], [-0.3, 0.08], [-0.72, 0.0], [-0.34, -0.05], [0.0, -0.11], [0.26, -0.04], [0.52, 0.05], [0.74, 0.19], [0.86, 0.23]]),
    decoupe([[0.2, 0.0], [0.08, -0.05], [-0.08, -0.34], [-0.02, -0.36], [0.16, -0.16]]), decoupe([[-0.16, 0.0], [-0.28, -0.03], [-0.44, -0.27], [-0.38, -0.29], [-0.22, -0.13]]),
  ]),
  ammonite: () => mergeGeometries([new THREE.RingGeometry(0.06, 0.3, 30), decoupe([[0.02, 0.3], [0.3, 0.2], [0.44, 0.02], [0.5, -0.2], [0.3, -0.16], [0.24, 0.0], [0.1, 0.14]]), ...[0, 1, 2, 3].map((i) => decoupe([[0.44, -0.12], [0.62 + i * 0.05, -0.34 + i * 0.07], [0.78 + i * 0.03, -0.42 + i * 0.1], [0.6 + i * 0.05, -0.28 + i * 0.07], [0.47, -0.06]]))]),
  ichtyosaure: () => mergeGeometries([
    decoupe([[0.9, 0.0], [0.62, 0.04], [0.5, 0.12], [0.2, 0.2], [0.05, 0.38], [-0.06, 0.18], [-0.4, 0.08], [-0.66, 0.03], [-0.86, 0.26], [-0.8, 0.0], [-0.9, -0.3], [-0.64, -0.06], [-0.3, -0.1], [0.1, -0.14], [0.06, -0.3], [0.3, -0.14], [0.56, -0.05]]),
  ]),
  sauropode: () => mergeGeometries([
    decoupe([[0.98, 0.72], [0.9, 0.78], [0.8, 0.74], [0.62, 0.42], [0.36, 0.2], [0.05, 0.24], [-0.24, 0.16], [-0.6, -0.02], [-1.0, -0.1], [-0.6, -0.1], [-0.28, -0.04], [0.0, -0.06], [0.3, -0.02], [0.52, 0.16], [0.74, 0.46], [0.86, 0.68]]),
    ...[[-0.24, 0], [-0.12, 1], [0.2, 0], [0.3, 1]].map(([x]) => decoupe([[x - 0.06, 0.06], [x + 0.06, 0.06], [x + 0.045, -0.2], [x + 0.06, -0.44], [x - 0.05, -0.44], [x - 0.04, -0.2]])),
  ]),
  mammouth: () => mergeGeometries([
    decoupe([[0.5, 0.36], [0.36, 0.44], [0.22, 0.34], [0.0, 0.36], [-0.3, 0.24], [-0.42, 0.0], [-0.38, -0.16], [0.0, -0.2], [0.3, -0.14], [0.46, 0.02], [0.52, -0.1], [0.5, -0.32], [0.58, -0.38], [0.62, -0.1], [0.58, 0.18]]),
    decoupe([[0.5, 0.04], [0.66, -0.16], [0.86, -0.12], [0.9, 0.06], [0.84, -0.08], [0.68, -0.1], [0.54, 0.08]]),
    ...[-0.32, -0.18, 0.12, 0.26].map((x) => decoupe([[x - 0.07, -0.06], [x + 0.07, -0.06], [x + 0.055, -0.3], [x + 0.06, -0.46], [x - 0.06, -0.46], [x - 0.055, -0.3]])),
  ]),
  pterosaure: () => decoupe([[0.5, 0.06], [0.22, 0.05], [0.12, 0.16], [-0.02, 0.4], [0.06, 0.74], [-0.14, 0.46], [-0.2, 0.14], [-0.34, 0.02], [-0.2, -0.05], [-0.22, -0.3], [-0.12, -0.52], [-0.02, -0.26], [0.1, -0.03], [0.26, -0.01]]),
};
// [silhouette, page, x de départ, hauteur, taille, vitesse (m/image), ondule]
const PASSANTS = [
  ['plesiosaure', 0, -13, 7, 7.5, 0.16, 1], ['ichtyosaure', 0, 14, 4.4, 4, -0.24, 1], ['ammonite', 0, 7.5, 9.6, 2.4, -0.05, 1], ['ammonite', 0, -5, 3, 1.5, 0.06, 1], ['ichtyosaure', 0, 17, 10.6, 2.6, -0.2, 1],
  ['sauropode', 1, -9, 3.4, 9, 0.05, 0], ['pterosaure', 1, 11, 11, 2.6, -0.17, 1],
  ['mammouth', 2, 9, 1.6, 4.6, -0.07, 0], ['mammouth', 2, 14.5, 1.2, 3.2, -0.07, 0], ['sauropode', 2, -14, 4.6, 7, 0.05, 0],
  ['pterosaure', 3, -11, 10.4, 3.4, 0.2, 1], ['mammouth', 3, -8, 1, 3, 0.06, 0],
  ['pterosaure', 4, 13, 9.6, 4, -0.22, 1], ['pterosaure', 4, 16, 12, 2.4, -0.2, 1],
];

// ---------- l'arbre du vivant ----------
const BRANCHES = 46;
function ramifier() {
  const branches = [];
  const pousser = (de, angle, longueur, rayon, age) => {
    if (branches.length >= BRANCHES || age > 4) return;
    const i = branches.length;
    const plie = (sort(i) - 0.5) * 0.5;
    const milieu = de.clone().add(vec(Math.cos(angle) * longueur * 0.5, Math.sin(angle) * longueur * 0.5, (sort(i, 1) - 0.5) * 0.5));
    const bout = milieu.clone().add(vec(Math.cos(angle + plie) * longueur * 0.5, Math.sin(angle + plie) * longueur * 0.5, (sort(i, 2) - 0.5) * 0.5));
    branches.push({ points: [de, milieu, bout], rayon, age });
    const fourches = age === 0 ? [-0.62, -0.1, 0.52] : [-0.46, 0.4];
    for (const f of fourches) pousser(bout.clone(), angle + plie + f * (0.85 + 0.5 * sort(i, f)), longueur * (0.68 + 0.16 * sort(i, 3)), rayon * 0.62, age + 1);
  };
  pousser(vec(0, -0.4, 0), Math.PI / 2, 3, 0.36, 0);
  return branches.sort((a, b) => a.age - b.age);
}

export class Epoques {
  constructor() {
    this.ciel = new THREE.Mesh(new THREE.PlaneGeometry(110, 50), peindre());
    this.ciel.renderOrder = -3;
    this.ombre = new THREE.MeshBasicMaterial({ color: 0x02070a, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const formes = Object.fromEntries(Object.entries(SILHOUETTES).map(([nom, dessiner]) => [nom, dessiner()]));
    this.passants = PASSANTS.map(([nom, page, x, y, taille, vitesse, ondule]) => {
      const maille = new THREE.Mesh(formes[nom], this.ombre);
      maille.renderOrder = -2;
      return { maille, page, x, y, taille, vitesse, ondule };
    });
    this.lueur = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf0b248).multiplyScalar(1.15), transparent: true });
    this.branches = ramifier();
    this.arbre = new Tiges(this.branches.length, 8, 6, this.lueur);
    this.arbre.maille.castShadow = false;
    this.objets = [this.ciel, this.arbre.maille, ...this.passants.map(({ maille }) => maille)]; // à placer dans la scène
    for (const o of this.objets) Object.assign(o, { frustumCulled: false, visible: false });
    this.pousse = -1;
  }

  // La page ouverte à cette image, et où en est celle qui se tourne : [numéro, part].
  page(image) {
    const n = Math.max(0, PAGES.findLastIndex((debut) => image >= debut));
    const suivante = PAGES[n + 1];
    return [n, suivante === undefined ? 0 : portion(image, suivante - TOURNE, suivante)];
  }

  // `acte` : 'epoques' pendant que les pages tournent, 'arbre' pour la fin ; rien le reste du temps.
  maj(acte, image, fin, { x, y }, temps) {
    for (const o of this.objets) o.visible = false;
    if (!acte) return;
    const force = acte === 'epoques' ? portion(image, 16, 50) : 1 - portion(image, fin + 4, fin + 34);
    if (force <= 0) return;
    const [page, tourne] = acte === 'epoques' ? this.page(image) : [5, 0];
    const { uniforms } = this.ciel.material;
    uniforms.force.value = force * 0.96;
    uniforms.temps.value = temps;
    uniforms.page.value = page;
    uniforms.tourne.value = tourne;
    this.ciel.visible = true;
    this.ciel.position.set(x * 0.3, y + 9, -26);
    this.ombre.opacity = force * 0.86 * (1 - tourne);
    if (acte === 'epoques') this.defiler(page, image, x, y, temps);
    else this.pousser(image, force, x, y);
  }

  defiler(page, image, x, y, temps) {
    this.passants.forEach(({ maille, page: sienne, x: depart, y: haut, taille, vitesse, ondule }, i) => {
      if (sienne !== page) return;
      const depuis = image - PAGES[page];
      maille.visible = true;
      maille.position.set(x * 0.4 + depart + vitesse * depuis, y + haut + ondule * 0.4 * Math.sin(temps * 2 + i) - 1, -22 + i * 0.05);
      maille.rotation.z = ondule * 0.09 * Math.sin(temps * 2.4 + i) * Math.sign(vitesse);
      maille.scale.set(taille * Math.sign(vitesse), taille * (ondule ? 1 + 0.06 * Math.sin(temps * 5 + i) : 1), 1);
    });
  }

  // Il pousse du sol, branche après branche, puis s'efface avec le ciel.
  pousser(image, force, x, y) {
    const { maille } = this.arbre;
    const part = clamp(image / 18, 0, 1);
    maille.visible = true;
    maille.position.set(x, y, -3.2);
    this.lueur.opacity = force;
    if (part === this.pousse) return;
    this.pousse = part;
    this.branches.forEach(({ points, rayon, age }, n) => {
      const bout = age === 4 ? 0.02 : 0.62; // les derniers rameaux finissent en pointe
      const la = clamp(part * 5.6 - age, 0, 1);
      const trace = la > 0.02 ? courbe(points, 8, 0, la) : Array(8).fill(points[0]);
      this.arbre.poser(n, trace, (t) => (la > 0.02 ? rayon * lerp(1, bout, t) * la : 0), vec(0, 0, 1));
    });
  }

  detruire() {
    const vus = new Set();
    for (const { geometry, material } of this.objets) vus.add(geometry).add(material);
    for (const ressource of vus) ressource.dispose();
  }
}
