// La lumière d'Einstein : des grains, des faisceaux, des impulsions, et l'énergie que libère une masse (E = mc²).
// Pas un laser : un instrument de laboratoire. Elle se comporte tantôt en grain, tantôt en onde.
// Ces tirs ne font qu'afficher ce que décide src/sim/projectiles.js.
import * as THREE from 'three';
import { Ecriture, composer } from './ecriture.js';

const { clamp, lerp } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const REGLAGES = { transparent: true, premultipliedAlpha: true, depthWrite: false };
const DEBORD = 3.2; // le halo d'un grain va jusqu'à tant de fois son rayon
const DUREE_FIN = 0.14; // s
export const BLEUTE = new THREE.Color(0x8fc4ff);

export const deLumiere = ({ tir }) => tir.genre === 'lumiere' || tir.genre === 'energie';

// ---------- des grains ----------
// Un cœur éblouissant, un halo doré, et autour les fins anneaux que laisse la lumière en passant par un trou d'épingle.
export class Grains {
  constructor(max = 20) {
    this.max = max;
    const geometrie = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2));
    const champ = (taille) => new THREE.InstancedBufferAttribute(new Float32Array(max * taille), taille).setUsage(THREE.DynamicDrawUsage);
    this.champs = { lieu: champ(4), etat: champ(3), teinte: champ(3) };
    for (const [nom, valeurs] of Object.entries(this.champs)) geometrie.setAttribute(nom, valeurs);
    const materiau = new THREE.ShaderMaterial({
      uniforms: { temps: { value: 0 } },
      vertexShader: `
        attribute vec4 lieu; attribute vec3 etat; attribute vec3 teinte;
        varying vec2 vPlan; varying vec3 vEtat; varying vec3 vTeinte;
        void main() {
          vPlan = position.xy * ${DEBORD.toFixed(1)};
          vEtat = etat;
          vTeinte = teinte;
          vec4 vue = viewMatrix * vec4(lieu.xyz, 1.0);
          vue.xy += vPlan * lieu.w;
          vue.z += 0.12 + lieu.w * 0.4;
          gl_Position = projectionMatrix * vue;
        }`,
      fragmentShader: `
        uniform float temps; varying vec2 vPlan; varying vec3 vEtat; varying vec3 vTeinte;
        void main() {
          float force = vEtat.x, anneaux = vEtat.y, graine = vEtat.z;
          float r = length(vPlan);
          float bord = 1.0 - smoothstep(${(DEBORD * 0.6).toFixed(2)}, ${DEBORD.toFixed(1)}, r);
          float coeur = exp(-r * r * 3.2);
          float halo = exp(-r * 1.9) * 0.55;
          // Diffraction : des anneaux de plus en plus pâles, bleutés vers l'extérieur.
          float onde = cos(r * 7.4 - temps * 9.0 + graine);
          float cercles = anneaux * pow(max(onde, 0.0), 3.0) * exp(-r * 1.15) * smoothstep(0.5, 1.1, r);
          float a = atan(vPlan.y, vPlan.x);
          float rais = (0.5 + 0.5 * sin(a * 6.0 + graine * 3.0 + temps * 0.7)) * (0.5 + 0.5 * sin(a * 11.0 - temps * 1.1)) * exp(-r * 1.6) * 0.45 * anneaux;
          vec3 lumiere = vec3(1.0, 0.98, 0.94) * coeur * 4.6 + vTeinte * (halo * 1.5 + rais) + mix(vTeinte, vec3(0.45, 0.68, 1.0), smoothstep(0.8, 2.2, r)) * cercles * 1.5;
          gl_FragColor = vec4(lumiere * force * bord, clamp(coeur * 0.9 + halo * 0.16 + cercles * 0.1, 0.0, 1.0) * min(force, 1.0) * bord);
        }`,
      ...REGLAGES,
    });
    this.maille = new THREE.Mesh(geometrie, materiau); // à placer directement dans la scène
    Object.assign(this.maille, { frustumCulled: false, renderOrder: 8, visible: false });
    this.pris = 0;
  }

  commencer(h) {
    this.pris = 0;
    const { temps } = this.maille.material.uniforms;
    temps.value = (temps.value + h) % 600;
  }

  // `anneaux` : force des franges autour, de 0 à 1.
  poser({ x, y, z = 0 }, rayon, couleur, { force = 1, anneaux = 0.4, graine = 0 } = {}) {
    if (this.pris >= this.max || rayon < 0.002 || force < 0.01) return;
    const { lieu, etat, teinte } = this.champs;
    lieu.setXYZW(this.pris, x, y, z, rayon);
    etat.setXYZ(this.pris, force, anneaux, graine);
    teinte.setXYZ(this.pris, couleur.r, couleur.g, couleur.b);
    this.pris += 1;
  }

  finir(visible = true) {
    this.maille.visible = visible && this.pris > 0;
    if (!this.maille.visible) return;
    this.maille.geometry.instanceCount = this.pris;
    for (const c of Object.values(this.champs)) c.needsUpdate = true;
  }

  detruire() {
    this.maille.geometry.dispose();
    this.maille.material.dispose();
  }
}

// Des électrons : des points bleutés sur leurs orbites penchées. `temps` : secondes écoulées depuis toujours.
export function tournoyer(grains, lignes, temps, centre, rayon, { force = 1, nombre = 5, graine = 0 } = {}) {
  for (let k = 0; k < nombre; k += 1) {
    const penche = graine + (k * Math.PI) / nombre;
    const grand = rayon * (1.5 + 0.16 * (k % 3));
    const lieu = (a) => {
      const [u, v] = [Math.cos(a) * grand, Math.sin(a) * grand];
      return { x: centre.x + u * Math.cos(penche) - v * 0.34 * Math.sin(penche), y: centre.y + u * Math.sin(penche) + v * 0.34 * Math.cos(penche), z: (centre.z ?? 0) + v * 0.9 };
    };
    const a = temps * (7.5 + k * 0.9) * (k % 2 ? 1 : -1) + k * 2.1;
    const derriere = (k % 2 ? -1 : 1) * 1.5;
    grains.poser(lieu(a), 0.022 + rayon * 0.05, BLEUTE, { force: force * 1.2, anneaux: 0, graine: k });
    lignes.courbe((t) => lieu(a + derriere * t), { n: 14, couleur: BLEUTE, largeur: 0.007, effile: 1, force: force * 0.8 });
  }
}

// ---------- un faisceau ----------
// Large et doux, blanc au centre, frangé de bleu et d'or comme au sortir d'un prisme ; la poussière de l'air y brille.
class Faisceau {
  constructor() {
    this.uniforms = { couleur: { value: new THREE.Color() }, force: { value: 1 }, temps: { value: 0 }, longueur: { value: 1 }, large: { value: 0.3 } };
    this.maille = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; vec4 vue = modelViewMatrix * vec4(position, 1.0); vue.z += 0.3; gl_Position = projectionMatrix * vue; }',
      fragmentShader: `
        uniform vec3 couleur; uniform float force; uniform float temps; uniform float longueur; uniform float large; varying vec2 vUv;
        float alea(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          float v = vUv.y * 2.0 - 1.0;
          float s = vUv.x * longueur; // depuis l'arrière, en mètres
          float bouts = smoothstep(0.0, longueur * 0.55, s) * (1.0 - smoothstep(longueur - 0.14, longueur, s + abs(v) * 0.1));
          float coeur = exp(-v * v * 34.0);
          float corps = exp(-v * v * 7.0);
          float frange = exp(-pow((abs(v) - 0.50) / 0.15, 2.0));
          // Le front avance par paquets serrés.
          float onde = 0.78 + 0.22 * sin(s * 26.0 - temps * 70.0);
          // Grains de poussière pris dans la lumière.
          vec2 p = vec2(s * 11.0 - temps * 3.0, v * 4.0);
          vec2 i = floor(p), f = fract(p) - 0.5;
          float grain = alea(i);
          float poussiere = step(0.80, grain) * (1.0 - smoothstep(0.05, 0.20, length(f - (vec2(alea(i + 3.1), alea(i + 7.7)) - 0.5) * 0.5))) * corps;
          vec3 bord = v > 0.0 ? vec3(0.42, 0.66, 1.0) : couleur * vec3(1.0, 0.72, 0.42);
          vec3 lumiere = vec3(1.0, 0.985, 0.95) * coeur * 4.4 + couleur * corps * 1.25 * onde + bord * frange * 0.85 + vec3(1.0, 0.95, 0.85) * poussiere * 1.8;
          gl_FragColor = vec4(lumiere * bouts, clamp(coeur * 0.85 + corps * 0.22, 0.0, 1.0) * bouts) * force;
        }`,
      ...REGLAGES, side: THREE.DoubleSide,
    }));
    Object.assign(this.maille, { frustumCulled: false, renderOrder: 8, visible: false });
  }

  poser(de, a, large, couleur, force, h) {
    const longueur = Math.hypot(a.x - de.x, a.y - de.y);
    this.maille.visible = longueur > 0.05 && force > 0.01;
    if (!this.maille.visible) return;
    const { uniforms: u } = this;
    u.couleur.value.copy(couleur);
    Object.assign(u.force, { value: force });
    u.temps.value = (u.temps.value + h) % 600;
    u.longueur.value = longueur;
    this.maille.position.set((de.x + a.x) / 2, (de.y + a.y) / 2, 0);
    this.maille.rotation.z = Math.atan2(a.y - de.y, a.x - de.x);
    this.maille.scale.set(longueur, large, 1);
  }
}

// ---------- la masse qui devient énergie ----------
// Une sphère de lumière liquide : ses courants s'enroulent vers l'intérieur, son bord éblouit.
export class Fournaise {
  constructor() {
    this.uniforms = { couleur: { value: new THREE.Color(0xffd890) }, force: { value: 1 }, temps: { value: 0 }, chaleur: { value: 0 } };
    this.maille = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: 'varying vec2 vPlan; uniform float temps; void main() { vPlan = position.xy; vec4 vue = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vue.xy += position.xy * length(modelMatrix[0].xyz); vue.z += 0.35; gl_Position = projectionMatrix * vue; }',
      fragmentShader: `
        uniform vec3 couleur; uniform float force; uniform float temps; uniform float chaleur; varying vec2 vPlan;
        float alea3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float bruit3(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          const vec2 u = vec2(0.0, 1.0);
          return mix(
            mix(mix(alea3(i), alea3(i + u.yxx), f.x), mix(alea3(i + u.xyx), alea3(i + u.yyx), f.x), f.y),
            mix(mix(alea3(i + u.xxy), alea3(i + u.yxy), f.x), mix(alea3(i + u.xyy), alea3(i + u.yyy), f.x), f.y), f.z);
        }
        void main() {
          float r = length(vPlan);
          vec3 lumiere = vec3(0.0);
          float opaque = 0.0;
          if (r < 1.0) {
            float z = sqrt(1.0 - r * r);
            vec3 n = vec3(vPlan, z);
            // Chaque latitude tourne à sa vitesse : les courants s'étirent en spirale.
            float a = temps * (1.1 + 0.9 * n.y);
            vec3 m = vec3(cos(a) * n.x + sin(a) * n.z, n.y, cos(a) * n.z - sin(a) * n.x);
            float f = bruit3(m * 3.1 + vec3(0.0, temps * 0.4, 0.0)) * 0.6 + bruit3(m * 7.3 - vec3(temps * 0.6)) * 0.3 + bruit3(m * 15.0) * 0.1;
            float veine = pow(1.0 - min(1.0, abs(f - 0.5) * 3.4), 4.0);
            float bord = pow(r, 6.0);
            vec3 fond = mix(couleur * couleur * vec3(1.0, 0.62, 0.30), couleur, smoothstep(0.32, 0.68, f));
            lumiere = fond * (0.75 + 0.7 * chaleur) + vec3(1.0, 0.95, 0.85) * veine * (1.6 + 2.2 * chaleur) + couleur * bord * 2.6 + vec3(1.0) * chaleur * chaleur * 5.0 * (1.0 - r * 0.5);
            opaque = 1.0 - smoothstep(0.96, 1.0, r);
            lumiere *= opaque;
          }
          float loin = max(r - 0.97, 0.0);
          float angle = atan(vPlan.y, vPlan.x);
          float rayon = bruit3(vec3(cos(angle) * 3.0, sin(angle) * 3.0, temps * 0.8)) * 0.7 + bruit3(vec3(cos(angle) * 9.0, sin(angle) * 9.0, temps * 1.7 + 9.0)) * 0.3;
          float halo = (exp(-loin * 5.5) * 1.3 + exp(-loin * 2.0) * rayon * rayon * 1.3) * step(0.97, r) * (1.0 - smoothstep(1.7, 2.5, r));
          lumiere += couleur * halo * (1.0 + chaleur);
          gl_FragColor = vec4(lumiere, max(opaque * 0.96, min(0.4, halo * 0.22))) * force;
        }`,
      ...REGLAGES,
    }));
    Object.assign(this.maille, { frustumCulled: false, renderOrder: 7, visible: false });
  }

  poser({ x, y, z = 0 }, rayon, couleur, { force = 1, chaleur = 0 } = {}, h = 0) {
    this.maille.visible = rayon > 0.01 && force > 0.01;
    if (!this.maille.visible) return;
    const { uniforms: u } = this;
    u.couleur.value.copy(couleur);
    u.force.value = force;
    u.chaleur.value = chaleur;
    u.temps.value = (u.temps.value + h) % 600;
    this.maille.position.set(x, y, z);
    this.maille.scale.setScalar(rayon);
  }
}

// ---------- les tirs ----------
// Autour de la sphère d'énergie tournent ses équations.
const TERMES = ['E=mc^2', 'γ', 'E^2=(mc^2)^2+(pc)^2', 'h', 'ψ', 'π'];

export class Lumieres {
  // `eclats` : la couleur de l'énergie de chaque combattant.
  constructor(eclats) {
    this.eclats = eclats;
    this.couleurs = eclats.map((c) => new THREE.Color(c));
    this.grains = new Grains(40);
    this.lignes = new Ecriture(1500, this.couleurs[0]);
    this.faisceaux = [0, 1].map(() => new Faisceau());
    this.fournaises = [0, 1].map(() => new Fournaise());
    this.objets = [this.grains.maille, this.lignes.maille, ...this.faisceaux.map((f) => f.maille), ...this.fournaises.map((f) => f.maille)]; // à placer dans la scène
    this.vivantes = new Map(); // identifiant du tir → où il en est
    this.temps = 0;
    for (const terme of TERMES) composer(terme);
  }

  // `alpha` : part écoulée entre deux images du jeu ; `h` : secondes écoulées.
  maj(projectiles, alpha, h) {
    const { grains, lignes, vivantes } = this;
    this.temps += h;
    this.h = h;
    grains.commencer(h);
    lignes.commencer(h);
    for (const maille of [...this.faisceaux, ...this.fournaises].map((f) => f.maille)) maille.visible = false;
    this.libres = { faisceaux: [...this.faisceaux], fournaises: [...this.fournaises] };
    const entre = (avant, apres) => avant + (apres - avant) * alpha;
    for (const p of projectiles.filter(deLumiere)) {
      const s = vivantes.get(p.id) ?? { id: p.id, fin: 0, couleur: this.couleurs[p.auteur], eclat: this.eclats[p.auteur], electrons: 0 };
      vivantes.set(p.id, s);
      const vitesse = Math.hypot(p.vx, p.vy);
      Object.assign(s, {
        x: entre(p.xPrecedent, p.x), y: entre(p.yPrecedent, p.y), rayon: p.rayon, palier: p.palier, sens: p.sens, tir: p.tir, age: p.age + alpha,
        dx: vitesse ? p.vx / vitesse : p.sens, dy: vitesse ? p.vy / vitesse : 0, vitesse, parcouru: ((p.age + alpha) * vitesse) / 60, vole: p.captif === null, vue: true,
      });
      if (p.tir.longueur) s.queue = Math.min(p.tir.longueur, p.parcouru);
    }
    for (const [id, s] of vivantes) {
      if (!s.vue) s.fin += h / (s.tir.genre === 'energie' ? 0.3 : DUREE_FIN);
      if (s.fin >= 1) vivantes.delete(id);
      else this.montrer(s);
      s.vue = false;
    }
    grains.finir();
    lignes.finir();
  }

  montrer(s) {
    if (s.tir.genre === 'energie') this.fournaise(s);
    else if (s.tir.longueur) this.faisceau(s);
    else if (s.palier >= 2) this.impulsion(s);
    else this.photon(s);
  }

  // Un photon : un grain suivi du paquet d'ondes qu'il est aussi.
  photon({ id, x, y, dx, dy, rayon, couleur, parcouru, fin }) {
    const force = 1 - fin;
    this.grains.poser({ x, y }, rayon * (0.9 + 1.4 * fin), couleur, { force: force * 1.25, anneaux: 0.7, graine: id * 2.3 });
    const long = Math.min(1.35, parcouru);
    if (long < 0.12) return;
    const onde = (t) => {
      const s = t * long;
      const ample = 0.105 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 1.4;
      const c = Math.sin(s * 25 - this.temps * 50) * ample;
      return { x: x - dx * s - dy * c, y: y - dy * s + dx * c, z: 0 };
    };
    this.lignes.courbe(onde, { n: 46, couleur, largeur: 0.012, effile: 0.9, force: force * 0.95 });
    this.lignes.courbe((t) => ({ x: x - dx * t * long * 1.5, y: y - dy * t * long * 1.5, z: 0 }), { n: 2, couleur: BLEUTE, largeur: 0.006, effile: 1, force: force * 0.55 });
  }

  faisceau({ id, x, y, dx, dy, rayon, couleur, queue = 0, fin }) {
    const force = 1 - fin;
    const long = queue * (1 - fin * 0.7);
    this.libres.faisceaux.pop()?.poser({ x: x - dx * long, y: y - dy * long }, { x: x + dx * 0.06, y: y + dy * 0.06 }, rayon * 3.4 * (1 - 0.5 * fin), couleur, force, this.h);
    this.grains.poser({ x, y }, rayon * 0.72, couleur, { force: force * 1.1, anneaux: 0.6, graine: id * 1.7 });
    // Il se décompose un peu derrière lui.
    if (long > 1) for (const [k, teinte] of [[1, BLEUTE], [-1, couleur]]) this.lignes.courbe((t) => { const s = t * long * 0.9; const e = k * (0.09 + 0.10 * t * t); return { x: x - dx * s - dy * e, y: y - dy * s + dx * e, z: 0 }; }, { n: 8, couleur: teinte, largeur: 0.006, effile: 1, force: force * 0.6 });
  }

  // Une impulsion : assez d'énergie pour arracher des électrons, qui tournent déjà autour d'elle.
  impulsion({ id, x, y, dx, dy, rayon, couleur, parcouru, fin }) {
    const force = 1 - fin;
    const r = rayon * (1 + 0.05 * Math.sin(this.temps * 31)) * (1 + fin * 1.4);
    this.grains.poser({ x, y }, r * 1.05, couleur, { force: force * 1.3, anneaux: 1, graine: id });
    tournoyer(this.grains, this.lignes, this.temps, { x, y }, r, { force, graine: id });
    const long = Math.min(1.5, parcouru);
    if (long > 0.2) for (const k of [-1, 0, 1]) this.lignes.courbe((t) => { const s = r * 0.7 + t * long; const e = k * r * (0.75 - 0.45 * t); return { x: x - dx * s - dy * e, y: y - dy * s + dx * e, z: 0 }; }, { n: 6, couleur: k ? BLEUTE : couleur, largeur: 0.012, effile: 1, force: force * 0.6 });
  }

  // Smash Final : la masse se change en énergie, et tout ce qui l'a décrite tourne autour.
  fournaise(s) {
    const { x, y, rayon, couleur, fin, tir, age } = s;
    const ne = 1 - (1 - clamp(age / 26, 0, 1)) ** 3;
    const mur = clamp((age - tir.duree + 26) / 26, 0, 1); // tout près d'éclater
    const bat = 1 + 0.035 * Math.sin(this.temps * (9 + 22 * mur));
    const r = rayon * ne * bat * lerp(1, 0.62, mur * mur) * (1 + fin * 1.3);
    this.libres.fournaises.pop()?.poser({ x, y, z: 0.1 }, r, couleur, { force: (1 - fin) ** 2, chaleur: Math.max(mur * mur, fin ? 1 : 0) }, this.h);
    if (fin) return;
    tournoyer(this.grains, this.lignes, this.temps, { x, y, z: 0.1 }, r * 0.95, { force: ne, nombre: 3, graine: 0.5 });
    // Ses équations filent sur un grand anneau penché, devant et derrière elle.
    const tour = this.temps * (0.9 + 2.4 * mur);
    TERMES.forEach((terme, k) => {
      const a = tour + (k * TOUR) / TERMES.length;
      const grand = r * 1.9 + 0.35;
      const devant = Math.sin(a);
      const lieu = { x: x + Math.cos(a) * grand, y: y + Math.sin(a) * grand * 0.2 + Math.cos(a) * 0.24, z: devant * grand * 0.6 };
      this.lignes.ecrire(terme, lieu, { taille: 0.17 * (1 + 0.22 * devant), force: ne * (0.62 + 0.38 * devant), couleur, axes: { droite: { x: Math.max(0.35, Math.abs(Math.sin(a))), y: -Math.sin(a) * 0.1, z: 0 }, haut: { x: 0, y: 1, z: 0 } } });
    });
  }

  // Ce que ces lumières éclairent encore (rayonnement.js).
  get actives() {
    return [...this.vivantes.values()].filter((s) => s.fin === 0);
  }

  // La sphère d'énergie plie l'image autour d'elle (rendu.js).
  get bulles() {
    return this.actives.filter(({ tir }) => tir.genre === 'energie').map(({ x, y, rayon, age }) => ({ x, y, z: 0, rayon: rayon * 3.1, force: -0.42 * clamp(age / 26, 0, 1) }));
  }

  detruire() {
    for (const { geometry, material } of this.objets) {
      geometry.dispose();
      material.dispose();
    }
  }
}
