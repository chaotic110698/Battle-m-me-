// Ce qui vit dans l'air d'une arène : poussières, neige, braises, herbe au vent et flammes.
// Tout bouge dans les cartes graphiques : le processeur ne fait qu'avancer l'heure.
import * as THREE from 'three';
import { translucide } from './matiere.js';

// Volume d'air autour de la caméra, qu'il suit ; ce qui en sort d'un côté revient de l'autre.
const COIN = new THREE.Vector3(-21, -5, -7);
const BOITE = new THREE.Vector3(42, 17, 13);

// Hasard reproductible : le décor est le même à chaque partie.
export function hasard(graine) {
  let n = graine;
  return () => {
    n = (n * 16807) % 2147483647;
    return (n - 1) / 2147483646;
  };
}

const GENRES = {
  pollen: { nombre: 360, taille: 0.034, vent: [0.34, 0.05, 0.02], ondule: 0.55, eclat: 2.2, scintille: 1 },
  neige: { nombre: 1250, taille: 0.05, vent: [-0.75, -1.05, 0.1], ondule: 0.35, eclat: 0.95, scintille: 0 },
  braises: { nombre: 210, taille: 0.03, vent: [0.22, 0.62, 0], ondule: 0.7, eclat: 5, scintille: 1 },
};

function particules(genre, couleur, part) {
  const g = GENRES[genre];
  const alea = hasard(4211);
  const nombre = Math.round(g.nombre * part);
  const positions = new Float32Array(nombre * 3);
  const graines = new Float32Array(nombre * 4);
  for (let i = 0; i < nombre; i += 1) {
    positions.set([COIN.x + alea() * BOITE.x, COIN.y + alea() * BOITE.y, COIN.z + alea() * BOITE.z], i * 3);
    graines.set([alea(), alea(), alea(), alea()], i * 4);
  }
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometrie.setAttribute('graine', new THREE.BufferAttribute(graines, 4));
  const materiau = new THREE.ShaderMaterial({
    uniforms: {
      temps: { value: 0 }, coin: { value: COIN.clone() }, boite: { value: BOITE }, vent: { value: new THREE.Vector3(...g.vent) },
      ondule: { value: g.ondule }, taille: { value: g.taille }, scintille: { value: g.scintille }, hauteur: { value: 900 },
      teinte: { value: new THREE.Color(couleur).multiplyScalar(g.eclat) },
    },
    vertexShader: `
      attribute vec4 graine;
      uniform float temps; uniform vec3 coin; uniform vec3 boite; uniform vec3 vent; uniform float ondule; uniform float taille; uniform float scintille; uniform float hauteur;
      varying float vForce;
      void main() {
        vec3 p = position + vent * temps * (0.6 + 0.8 * graine.x);
        float phase = graine.y * 6.283 + temps * (0.4 + graine.z * 0.8);
        p += vec3(sin(phase), 0.5 * sin(phase * 0.73 + 1.0), 0.6 * cos(phase * 0.9)) * ondule;
        p = coin + mod(p - coin, boite);
        vec4 vue = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * vue;
        float r = taille * (0.45 + graine.w * 1.1) * hauteur / -vue.z;
        gl_PointSize = max(r, 1.6);
        // Trop petit pour être vu : on pâlit plutôt que de scintiller. Près des bords, on s'efface.
        vec3 bord = min(p - coin, coin + boite - p);
        vForce = min(1.0, r / 1.6) * smoothstep(0.0, 1.2, min(bord.x, min(bord.y, bord.z)));
        // Trop près de l'objectif, un flocon deviendrait une tache.
        vForce *= smoothstep(1.5, 4.5, -vue.z);
        vForce *= mix(1.0, 0.35 + 0.65 * pow(0.5 + 0.5 * sin(temps * (1.0 + graine.z * 3.0) + graine.x * 40.0), 2.0), scintille);
      }`,
    fragmentShader: `
      uniform vec3 teinte; varying float vForce;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(teinte, (1.0 - smoothstep(0.15, 1.0, d)) * vForce);
      }`,
    transparent: true, depthWrite: false, blending: genre === 'neige' ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometrie, materiau);
  points.frustumCulled = false;
  points.renderOrder = 6;
  // La taille des points dépend de la hauteur réelle de l'image.
  const place = new THREE.Vector2();
  points.onBeforeRender = (moteur, scene, camera) => {
    const cible = moteur.getRenderTarget();
    const h = cible ? cible.height : moteur.getDrawingBufferSize(place).y;
    materiau.uniforms.hauteur.value = h / 2 * camera.projectionMatrix.elements[5];
    materiau.uniforms.coin.value.x = camera.position.x + COIN.x;
  };
  return points;
}

// Touffes d'herbe folle au fond de la grande plateforme, couchées par le vent.
function herbes(plateforme, part) {
  const alea = hasard(907);
  const sommets = [];
  const couleurs = [];
  const index = [];
  const bas = new THREE.Color(0x2c3312);
  const haut = new THREE.Color(0x9aa24a);
  const c = new THREE.Color();
  // Une touffe : neuf brins recourbés, chacun en trois segments.
  for (let b = 0; b < 9; b += 1) {
    const angle = alea() * Math.PI * 2;
    const [ux, uz] = [Math.cos(angle), Math.sin(angle)];
    const h = 0.55 + alea() * 0.45;
    const courbe = 0.15 + alea() * 0.4;
    const depart = alea() * 0.12;
    const base = sommets.length / 3;
    for (let k = 0; k <= 3; k += 1) {
      const t = k / 3;
      const recul = depart + courbe * t * t;
      const demi = 0.022 * (1 - t * 0.92);
      for (const cote of [-1, 1]) {
        sommets.push(ux * recul - uz * demi * cote, h * t * (1 - courbe * t * 0.35), uz * recul + ux * demi * cote);
        c.copy(bas).lerp(haut, t * t);
        couleurs.push(c.r, c.g, c.b);
      }
      if (k < 3) index.push(base + k * 2, base + k * 2 + 1, base + k * 2 + 2, base + k * 2 + 1, base + k * 2 + 3, base + k * 2 + 2);
    }
  }
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(sommets, 3));
  geometrie.setAttribute('color', new THREE.Float32BufferAttribute(couleurs, 3));
  // Des brins si fins s'éclairent comme le sol : la normale pointe vers le haut.
  geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(sommets.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometrie.setIndex(index);
  const heure = { value: 0 };
  const materiau = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 });
  materiau.onBeforeCompile = (shader) => {
    shader.uniforms.temps = heure;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float temps;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 lieu = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float souffle = sin(temps * 1.6 + lieu.x * 0.9) * 0.10 + sin(temps * 3.7 + lieu.x * 2.3 + lieu.z * 3.0) * 0.05 + 0.10;
        transformed.x += souffle * position.y * position.y;`)
      // Les deux faces d'un brin gardent la même lumière.
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  translucide(materiau, { teinte: [1.3, 1.15, 0.5], force: 0.9, brin: true });
  const bouquets = Math.round(plateforme.largeur * 1.06);
  const nombre = Math.round(12 * plateforme.largeur * part);
  const maille = new THREE.InstancedMesh(geometrie, materiau, nombre);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const axe = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nombre; i += 1) {
    // Par bouquets, surtout au bord du fond.
    const bouquet = (Math.floor(alea() * bouquets) + 0.5 + (alea() - 0.5) * 1.3) / bouquets;
    const x = plateforme.x + (bouquet - 0.5) * plateforme.largeur * 0.98;
    const z = -2.02 + alea() ** 2 * 0.55;
    const h = 0.16 + alea() * 0.3;
    q.setFromAxisAngle(axe, alea() * 6.28);
    m.compose(new THREE.Vector3(THREE.MathUtils.clamp(x, plateforme.x - plateforme.largeur / 2 + 0.05, plateforme.x + plateforme.largeur / 2 - 0.05), plateforme.y - 0.02, z), q, new THREE.Vector3(h * 1.1, h, h * 1.1));
    maille.setMatrixAt(i, m);
    maille.setColorAt(i, c.setHSL(0.13 + alea() * 0.07, 0.25 + alea() * 0.2, 0.62 + alea() * 0.25));
  }
  maille.receiveShadow = true;
  maille.userData.heure = heure;
  return maille;
}

// Une flamme : un plan face à la caméra où monte un bruit qui se déchire.
function feu([x, y, z]) {
  const materiau = new THREE.ShaderMaterial({
    uniforms: { temps: { value: 0 }, graine: { value: x * 3.7 } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float temps; uniform float graine; varying vec2 vUv;
      float alea(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float bruit(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(alea(i), alea(i + vec2(1, 0)), f.x), mix(alea(i + vec2(0, 1)), alea(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
        float t = temps * 1.9;
        float n = bruit(vec2(p.x * 2.2 + graine, p.y * 2.4 - t)) * 0.55 + bruit(vec2(p.x * 5.0 - graine, p.y * 5.0 - t * 1.7)) * 0.3 + bruit(vec2(p.x * 11.0, p.y * 9.0 - t * 2.6)) * 0.15;
        p.x += (n - 0.5) * 0.75 * p.y + sin(temps * 2.3 + graine) * 0.06 * p.y;
        float large = 0.62 * pow(clamp(1.0 - p.y, 0.0, 1.0), 0.7) * smoothstep(0.0, 0.12, p.y + 0.03);
        float f = (1.0 - abs(p.x) / max(large, 0.001)) * 0.9 + (n - 0.55) * 1.5 - p.y * 0.35;
        f = clamp(f, 0.0, 1.0);
        vec3 c = mix(vec3(1.0, 0.13, 0.02), vec3(1.0, 0.45, 0.08), smoothstep(0.0, 0.45, f));
        c = mix(c, vec3(1.0, 0.86, 0.5), smoothstep(0.4, 1.0, f));
        gl_FragColor = vec4(c * (1.5 + f * 4.5), smoothstep(0.02, 0.35, f));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const flamme = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.7).translate(0, 0.78, 0), materiau);
  flamme.position.set(x, y, z);
  flamme.renderOrder = 4;
  return flamme;
}

// Lumière vacillante des feux. Chaque lampe coûte cher : deux suffisent, qui passent d'un feu à l'autre en suivant
// la caméra, et sont éteintes au moment du passage.
const FORCE_FEU = 22;
function lampes(feux) {
  const pas = feux.length > 2 ? Math.abs(feux[1][0] - feux[0][0]) : Infinity;
  return [0, 1].slice(0, feux.length).map((rang) => {
    const siens = feux.filter((_, i) => i % 2 === rang);
    const lumiere = new THREE.PointLight(0xff8a3c, FORCE_FEU, 9, 1.6);
    const maj = (temps, centre) => {
      const [x, y, z] = siens.reduce((pres, f) => (Math.abs(f[0] - centre) < Math.abs(pres[0] - centre) ? f : pres));
      const proche = pas === Infinity ? 1 : 1 - THREE.MathUtils.smoothstep(Math.abs(x - centre), pas * 0.7, pas * 0.98);
      lumiere.position.set(x, y + 0.7, z + 0.5);
      lumiere.intensity = FORCE_FEU * proche * (0.82 + 0.12 * Math.sin(temps * 11 + x) + 0.09 * Math.sin(temps * 23.7 + x * 2) + 0.05 * Math.sin(temps * 5.1));
    };
    return { lumiere, maj };
  });
}

// Renvoie { objets, maj(dt, temps, centre), detruire() } ; `centre` : abscisse que vise la caméra.
export function creerAir(air, arene, niveau) {
  const objets = [];
  const heures = [];
  for (const genre of Object.keys(GENRES)) {
    if (!air[genre]) continue;
    const points = particules(genre, air[genre], niveau.particules);
    objets.push(points);
    heures.push(points.material.uniforms.temps);
  }
  if (air.herbe) {
    const maille = herbes(arene.plateformes[0], niveau.particules);
    objets.push(maille);
    heures.push(maille.userData.heure);
  }
  const feux = air.feux ?? [];
  for (const flamme of feux.map(feu)) {
    objets.push(flamme);
    heures.push(flamme.material.uniforms.temps);
  }
  const lueurs = lampes(feux);
  objets.push(...lueurs.map((l) => l.lumiere));
  return {
    objets,
    maj(dt, temps, centre = 0) {
      for (const heure of heures) heure.value = temps;
      for (const lampe of lueurs) lampe.maj(temps, centre);
    },
    detruire() {
      for (const o of objets) {
        o.geometry?.dispose();
        o.material?.dispose();
        o.dispose?.();
      }
    },
  };
}
