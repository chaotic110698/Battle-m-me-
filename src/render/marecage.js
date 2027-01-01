// Ce que Quenouille fait sortir de son marais : grenouilles, tapis de roseaux, vague de vase, flaques, et le ciel de son
// Smash Final. Rien ici ne décide : tout suit la simulation (projectiles, `tapis`, coup en cours) ou sa mise en scène.
// Les particules sont dans spores.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { portion, sceneDe } from './mouvement.js';

const { clamp, lerp } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const GRENOUILLES = 20;
const ROSEAUX = 34;
const EPIS = 22;
const sort = (i, k = 0) => { const s = Math.sin(i * 91.7 + k * 213.3) * 24634.6345; return s - Math.floor(s); };

// La pluie d'épis-météores : images entre deux, durée d'une chute, et d'où ils viennent.
const PLUIE = { debut: 44, ecart: 4, chute: 15, reste: 16, large: 6.9, haut: 10.5, biais: 4 };
const GEANTES = [[-8.6, 1, 0], [8.4, 1.15, 0], [-3.9, 0.9, 1], [4.3, 1.05, 1], [0.2, 1.3, 1]]; // x, taille, et 1 pour un typha

function teindre(geometrie, couleur) {
  const c = new THREE.Color(couleur);
  const n = geometrie.attributes.position.count;
  geometrie.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return geometrie;
}
const bille = (couleur, [x, y, z], [sx, sy, sz], fin = 12) => teindre(new THREE.SphereGeometry(1, fin, fin - 3).scale(sx, sy, sz).translate(x, y, z), couleur);

// Une grenouille de rayon 1, tournée vers +x, trapue, avec de gros yeux jaunes.
function grenouille(peau, ventre) {
  const pattes = [-1, 1].flatMap((z) => [
    bille(peau, [-0.45, -0.42, z * 0.72], [0.52, 0.34, 0.26]),
    bille(peau, [-0.1, -0.78, z * 0.86], [0.5, 0.1, 0.2], 8),
    bille(peau, [0.5, -0.5, z * 0.52], [0.16, 0.38, 0.15], 8),
    bille(peau, [0.66, -0.8, z * 0.58], [0.26, 0.08, 0.18], 8),
    bille(peau, [0.34, 0.5, z * 0.4], [0.3, 0.3, 0.28]),
    bille(0xffd528, [0.42, 0.56, z * 0.46], [0.24, 0.24, 0.24]),
    bille(0x0d0a05, [0.6, 0.57, z * 0.53], [0.09, 0.07, 0.15], 8),
  ]);
  return mergeGeometries([bille(peau, [0, 0, 0], [1, 0.72, 0.82], 16), bille(ventre, [0.16, -0.16, 0], [0.9, 0.6, 0.74], 14), ...pattes]);
}

// Un typha entier, pour les silhouettes et les épis qui tombent.
const epi = (rayon, longueur) => new THREE.CapsuleGeometry(rayon, longueur, 5, 12);
const typha = () => mergeGeometries([
  teindre(new THREE.CylinderGeometry(0.06, 0.1, 2.2, 7).translate(0, 1.1, 0), 0xffffff), teindre(epi(0.27, 1.1).translate(0, 2.9, 0), 0xffffff), teindre(new THREE.ConeGeometry(0.05, 0.6, 6).translate(0, 4, 0), 0xffffff),
  ...[-1, 1].map((s) => teindre(new THREE.ConeGeometry(0.11, 2.1, 4).translate(0, 1.05, 0).rotateZ(-s * 0.5), 0xffffff)),
]);

// Le crépuscule du marais : rose et or à l'horizon, violet plus haut, et deux lunes.
function crepuscule() {
  return new THREE.ShaderMaterial({
    uniforms: { force: { value: 0 }, temps: { value: 0 } },
    vertexShader: 'varying vec2 vLieu; void main() { vLieu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float force; uniform float temps; varying vec2 vLieu;
      float disque(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(r - 0.006, r, length((p - c) * vec2(2.2, 1.0))); }
      void main() {
        vec3 ciel = mix(vec3(0.55, 0.24, 0.05), vec3(0.36, 0.08, 0.14), smoothstep(0.22, 0.46, vLieu.y));
        ciel = mix(ciel, vec3(0.05, 0.03, 0.12), smoothstep(0.42, 0.85, vLieu.y));
        ciel = mix(vec3(0.03, 0.05, 0.015), ciel, smoothstep(0.16, 0.28, vLieu.y + 0.012 * sin(vLieu.x * 60.0 + temps)));
        ciel += vec3(0.5, 0.75, 0.2) * disque(vLieu, vec2(0.33, 0.66), 0.075) + vec3(0.25, 0.6, 0.6) * disque(vLieu, vec2(0.68, 0.72), 0.05);
        float bord = smoothstep(0.0, 0.16, vLieu.x) * smoothstep(1.0, 0.84, vLieu.x) * smoothstep(1.0, 0.86, vLieu.y);
        gl_FragColor = vec4(ciel, force * bord);
      }`,
    transparent: true, depthWrite: false,
  });
}

export class Marecage {
  constructor(apparence) {
    const peau = new THREE.Color(apparence.accent).lerp(new THREE.Color(0x4f9a2a), 0.35);
    this.eclat = apparence.eclat;
    this.temps = 0;
    this.chocs = []; // épis qui viennent de s'écraser, pour spores.js
    this.flaques = { part: 0 };
    this.tapis = null;
    // Ce que lui prête le combat en cours (partie.js) ; dans une vitrine, il n'y a rien.
    this.tirs = () => [];
    this.nuages = () => [];
    this.sol = () => 0;

    const serie = (geometrie, materiau, nombre) => {
      const m = new THREE.InstancedMesh(geometrie, materiau, nombre);
      m.frustumCulled = false;
      m.castShadow = true;
      m.count = 0;
      return m;
    };
    const peint = (options) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, ...options });
    this.grenouilles = serie(grenouille(peau, new THREE.Color(apparence.duvet)), peint({ emissive: peau.clone().multiplyScalar(0.12) }), GRENOUILLES);
    this.roseaux = serie(new THREE.CylinderGeometry(0.5, 1, 1, 5), new THREE.MeshStandardMaterial({ roughness: 0.7 }), ROSEAUX);
    for (let i = 0; i < ROSEAUX; i += 1) this.roseaux.setColorAt(i, new THREE.Color(apparence.accent).lerp(new THREE.Color(0xc9ab62), sort(i) * 0.8));
    this.epis = serie(epi(0.2, 0.75), new THREE.MeshStandardMaterial({ color: apparence.couleur, emissive: 0xff7a1e, emissiveIntensity: 0.35, roughness: 0.9 }), EPIS);
    this.vase = new THREE.MeshStandardMaterial({ color: 0x3a2c14, roughness: 0.34 });
    this.mare = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.06, 0.05, 36), this.vase);
    this.mare.receiveShadow = true;
    // Un rouleau de vase, plus haut devant que derrière.
    const rouleau = new THREE.SphereGeometry(1, 40, 24);
    const [nue, ecume, teintes] = [new THREE.Color(0x3a2c14), new THREE.Color(0xb9b48c), []];
    const { position } = rouleau.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const [x, y, z] = [position.getX(i), Math.max(0, position.getY(i)), position.getZ(i)];
      const ride = 1 + 0.12 * Math.sin(x * 9 + z * 5) + 0.09 * Math.sin(z * 13 - x * 4);
      const monte = y * (0.3 + 0.62 * THREE.MathUtils.smoothstep(x, -0.7, 0.55)) * ride;
      position.setXY(i, x * 0.86 + monte * monte * 0.7, monte);
      // De la vase sombre, et de l'écume sur la crête.
      teintes.push(...nue.clone().lerp(ecume, THREE.MathUtils.smoothstep(monte + 0.1 * Math.sin(z * 17 + x * 8), 0.5, 0.85)).toArray());
    }
    rouleau.setAttribute('color', new THREE.Float32BufferAttribute(teintes, 3));
    rouleau.computeVertexNormals();
    this.vague = new THREE.Mesh(rouleau, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide }));
    this.seules = [0, 1].map(() => new THREE.Mesh(rouleau, this.vague.material)); // celles dont elle a sauté
    for (const m of [this.mare, this.vague, ...this.seules]) m.frustumCulled = false;

    this.ciel = new THREE.Mesh(new THREE.PlaneGeometry(110, 50), crepuscule());
    this.ciel.renderOrder = -2;
    this.ombre = new THREE.MeshBasicMaterial({ color: 0x0b0d05, transparent: true, depthWrite: false });
    this.regards = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd21f).multiplyScalar(2), transparent: true, depthWrite: false });
    const [formes, oeil] = [[grenouille(0xffffff, 0xffffff), typha()], new THREE.SphereGeometry(0.09, 12, 9)];
    this.geantes = GEANTES.map(([x, taille, plante]) => {
      const g = new THREE.Group();
      const corps = new THREE.Mesh(formes[plante], this.ombre);
      if (!plante) corps.rotation.y = x < 0 ? -0.7 : Math.PI + 0.7;
      corps.scale.setScalar(plante ? 2 : 2.9);
      corps.position.y = plante ? 0 : 2.3;
      g.add(corps);
      for (const cote of [-1, 1]) {
        const o = new THREE.Mesh(oeil, this.regards);
        o.scale.set(1.9, 1.5, 0.5);
        o.position.set((plante ? 0 : Math.sign(-x) * 0.9) + cote * (plante ? 0.24 : 0.85), plante ? 6.1 : 4, 1.5);
        g.add(o);
      }
      Object.assign(g.userData, { x, taille });
      return g;
    });
    this.objets = [this.grenouilles, this.roseaux, this.epis, this.mare, this.vague, ...this.seules, this.ciel, ...this.geantes];
    for (const o of this.objets) o.visible = false;
    // Repris d'une image à l'autre.
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.p = new THREE.Vector3();
    this.t = new THREE.Vector3();
  }

  placer(serie, x, y, z, [rx, ry, rz], [sx, sy, sz]) {
    if (serie.count >= serie.instanceMatrix.count) return;
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.t.set(sx, sy, sz));
    serie.setMatrixAt(serie.count, this.m);
    serie.count += 1;
  }

  // `etire` : au-dessus de 1, elle bondit ; en dessous, elle se tasse.
  poserGrenouille(x, y, z, rayon, lacet, etire = 1, monte = 0) {
    this.placer(this.grenouilles, x, y, z, [0, lacet, monte], [rayon / Math.sqrt(etire), rayon * etire, rayon / Math.sqrt(etire)]);
  }

  // `lieu` : où la vue dessine le combattant ; `h` : secondes écoulées.
  maj(c, attaque, lieu, visible, alpha, h) {
    this.temps += h;
    for (const serie of [this.grenouilles, this.roseaux, this.epis]) serie.count = 0;
    for (const o of this.objets) o.visible = false;
    const scene = sceneDe(c);
    const image = attaque ? Math.max(0, c.action.image - 1 + alpha) : 0;
    this.majTirs(c, alpha);
    if (!scene && c.tapis && !c.estKO) this.etendre(c.tapis, alpha);
    if (visible && scene) this.jouer(scene, c.imageEtat, lieu);
    this.majVague(c, attaque, image, lieu, visible);
    this.majFinal(c, attaque, image, lieu);
    for (const serie of [this.grenouilles, this.roseaux, this.epis]) {
      serie.visible = serie.count > 0;
      serie.instanceMatrix.needsUpdate = true;
    }
  }

  majTirs(c, alpha) {
    const vagues = this.tirs().filter((p) => p.tir.genre === 'vague');
    this.seules.forEach((vague, i) => { if (vagues[i]) this.rouler(vague, vagues[i], alpha); });
    for (const p of this.tirs()) {
      if (p.tir.genre !== 'grenouille' || p.captif !== null) continue;
      const [x, y] = [lerp(p.xPrecedent, p.x, alpha), lerp(p.yPrecedent, p.y, alpha)];
      const etire = clamp(1 + (Math.abs(p.vy) - 3) * 0.045, 0.78, 1.32); // tassée au sommet, étirée en vol
      this.poserGrenouille(x, y, 0.05, p.rayon * 1.18 * clamp((p.age + alpha) / 3, 0.3, 1), p.sens > 0 ? -0.4 : Math.PI + 0.4, etire, clamp(Math.atan2(p.vy, Math.abs(p.vx)) * 0.6, -0.7, 0.7));
    }
  }

  // La vague qui continue sans elle : la même, qui retombe au bout de sa course.
  rouler(vague, p, alpha) {
    const reste = clamp((p.portee - Math.abs(p.vx) * alpha / 60) / 1.6, 0, 1);
    vague.visible = true;
    vague.position.set(lerp(p.xPrecedent, p.x, alpha) - p.sens * (p.tir.x - 0.25), lerp(p.yPrecedent, p.y, alpha) - p.tir.y - 0.04, 0.05);
    vague.scale.set(1.15 * (0.6 + 0.4 * reste) * p.sens, (0.95 + 0.06 * Math.sin(this.temps * 34)) * (0.15 + 0.85 * reste), 0.72);
  }

  // Un tapis se déroule, tient, puis s'enfonce ; s'il a servi, il claque.
  etendre({ x, y, rayon, duree, reste, rendu }, alpha) {
    const age = duree - reste + alpha;
    const ouvert = rendu ? 1 : portion(age, 0, 9);
    const fond = portion(reste, 0, 20);
    this.mare.visible = true;
    this.mare.position.set(x, y + 0.012 * fond - 0.02, 0.1);
    this.mare.scale.set(rayon * 1.05 * ouvert, 1, 0.75 * ouvert);
    const n = 20;
    for (let i = 0; i < n; i += 1) {
      const part = (i + 0.5) / n;
      if (part > ouvert) continue;
      const bond = rendu ? 0.25 * Math.sin(Math.min(1, (24 - reste) / 14) * Math.PI) : 0.012 * Math.sin(this.temps * 5 + i);
      this.placer(this.roseaux, x + (part * 2 - 1) * rayon, y + 0.05 * fond + bond, 0.1, [Math.PI / 2, 0, (sort(i, 1) - 0.5) * 0.3], [0.045, 1.25 + 0.35 * sort(i), 0.045]);
    }
  }

  majVague(c, attaque, image, lieu, visible) {
    if (!visible || !attaque?.fend) return;
    const { preparation, active } = attaque.duree;
    const part = portion(image, preparation - 5, preparation + 2) * (1 - portion(image, preparation + active, preparation + active + 14));
    if (part <= 0) return;
    this.vague.visible = true;
    this.vague.position.set(lieu.x + c.sens * 0.25, lieu.y - 0.04, 0.05);
    this.vague.scale.set(1.15 * (0.6 + 0.4 * part) * c.sens, (0.95 + 0.06 * Math.sin(this.temps * 34)) * part, 0.72);
  }

  // Entrée et victoires.
  jouer({ marais }, image, { x, y }) {
    if (marais === 'flaque') {
      const ouverte = portion(image, 0, 14) * (1 - portion(image, 92, 118));
      this.flaque(x, y, 0.85 * ouverte);
      // Les roseaux poussent autour, puis se referment sur elle.
      for (let i = 0; i < 26; i += 1) {
        const a = (i / 26) * TOUR;
        const haut = (0.9 + 0.7 * sort(i)) * portion(image, 6 + 10 * sort(i, 1), 26 + 6 * sort(i, 1)) * (1 - portion(image, 84 + 12 * sort(i, 2), 112));
        if (haut < 0.02) continue;
        const ferme = lerp(0.5, 0.1, portion(image, 30, 46)) - 0.5 * portion(image, 48, 66);
        const [cx, cz] = [Math.cos(a), Math.sin(a)];
        const loin = 0.72;
        this.placer(this.roseaux, x + cx * (loin - 0.5 * haut * (0.5 - ferme)), y + haut / 2, cz * (loin - 0.5 * haut * (0.5 - ferme)), [-cz * (ferme - 0.5) * 0.9, 0, cx * (0.5 - ferme) * 0.9], [0.028, haut, 0.028]);
      }
    }
    if (marais === 'ronde') {
      const la = portion(image, 14, 40);
      this.flaque(x, y, 1.1 * la);
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * TOUR + this.temps * 1.1;
        const saut = Math.abs(Math.sin(this.temps * 4.4 + i * 1.3));
        const r = 0.15 * portion(image, 22 + i * 5, 36 + i * 5);
        if (r > 0.01) this.poserGrenouille(x + Math.cos(a) * 1.05, y + r * 0.8 + saut * 0.34, Math.sin(a) * 1.05, r, -a - Math.PI / 2, 0.86 + saut * 0.3, 0.3 * Math.cos(this.temps * 8.8 + i * 2.6));
      }
    }
  }

  flaque(x, y, rayon) {
    this.mare.visible = rayon > 0.01;
    this.mare.position.set(x, y - 0.012, 0);
    this.mare.scale.set(rayon, 1, rayon * 0.8);
  }

  // Le ciel bascule, les géantes se dressent, les épis pleuvent ; puis tout éclate et se retire.
  majFinal(c, attaque, image, { x, y }) {
    const acte = attaque?.marecage;
    const fin = attaque ? attaque.duree.preparation + attaque.duree.active : 0;
    const ciel = acte === 'pluie' ? portion(image, 6, 36) : acte === 'choc' ? 1 - portion(image, fin + 6, fin + 36) : 0;
    this.ciel.material.uniforms.force.value = ciel * 0.94;
    this.ciel.material.uniforms.temps.value = this.temps;
    if (ciel <= 0) {
      this.tombes = 0;
      return;
    }
    this.ciel.visible = true;
    this.ciel.position.set(x * 0.3, y + 9, -26);
    const debout = acte === 'pluie' ? portion(image, 16, 58) : ciel;
    this.ombre.opacity = Math.min(1, ciel * 1.1);
    this.regards.opacity = debout * (this.temps % 1.7 < 0.1 ? 0.1 : 1);
    this.geantes.forEach((g, i) => {
      const { x: ou, taille } = g.userData;
      g.visible = true;
      g.scale.setScalar(taille * 1.15);
      g.position.set(x * 0.4 + ou * 1.5, y - 3.5 - (1 - debout) * 11 + Math.sin(this.temps * 1.6 + i) * 0.22, -17);
      g.rotation.z = Math.sin(this.temps * 1.2 + i * 2) * 0.05;
    });
    if (acte !== 'pluie') return;
    for (let i = 0; i < EPIS; i += 1) {
      const depart = PLUIE.debut + i * PLUIE.ecart - PLUIE.chute;
      const t = (image - depart) / PLUIE.chute;
      if (t < 0 || image > depart + PLUIE.chute + PLUIE.reste) continue;
      // Ils balaient toute la largeur, sans ordre.
      const px = x + (((i * 7) % EPIS) / (EPIS - 1) * 2 - 1) * PLUIE.large + (sort(i) - 0.5);
      const sol = Math.max(this.sol(px, y + 6), y - 3);
      const biais = (i % 2 ? 1 : -1) * PLUIE.biais;
      const z = (sort(i, 3) - 0.5) * 1.8;
      const chute = Math.min(1, t);
      const fond = t > 1 ? portion(image, depart + PLUIE.chute + 5, depart + PLUIE.chute + PLUIE.reste) : 0;
      this.placer(this.epis, px + biais * (1 - chute), sol + 0.35 + (PLUIE.haut) * (1 - chute) - fond * 1.3, z, [0, 0, -Math.atan2(biais, PLUIE.haut)], [1, 1, 1]);
      if (t >= 1 && i >= (this.tombes ?? 0)) {
        this.tombes = i + 1;
        this.chocs.push({ x: px, y: sol });
      }
    }
  }

  detruire() {
    const vus = new Set();
    for (const o of this.objets) {
      o.traverse(({ geometry, material }) => { if (geometry) vus.add(geometry).add(material); });
      if (o.isInstancedMesh) o.dispose();
    }
    for (const ressource of vus) ressource.dispose();
  }
}
