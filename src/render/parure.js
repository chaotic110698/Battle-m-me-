// Ce qui habille une arène sans compter dans le combat : pierres ou neige semées au bord du sol, nappes de brume derrière
// la scène. Chaque sorte est un seul objet instancié, donc un seul dessin, quel que soit le nombre.
// Rien ne ressemble à une plateforme ni ne passe devant un combattant ; tout bouge dans la carte graphique.
import * as THREE from 'three';
import { hasard } from './air.js';
import { translucide } from './matiere.js';

const FOND = [-2.02, -1.3]; // bande du fond du sol où l'on sème, en z
const DEVANT = [1.28, 1.5]; // et celle de devant, plus clairsemée, sous les pieds des combattants
const NAPPES = 7;

// Un caillou anguleux, large de 1, posé sur y = 0. Son pied est plus sombre : le creux où il touche le sol reçoit peu de lumière.
function caillou(graine, doux) {
  const alea = hasard(graine);
  const geometrie = new THREE.IcosahedronGeometry(0.5, 1).deleteAttribute('uv');
  const { position } = geometrie.attributes;
  const ecarts = new Map(); // les sommets confondus bougent ensemble
  const teintes = [];
  for (let i = 0; i < position.count; i += 1) {
    let [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const cle = [x, y, z].map((v) => v.toFixed(3)).join();
    if (!ecarts.has(cle)) ecarts.set(cle, (doux ? 0.9 : 0.74) + alea() * (doux ? 0.16 : 0.42));
    const r = ecarts.get(cle);
    [x, y, z] = [x * r, y * r, z * r];
    y = Math.max(-0.1, y * 0.72);
    position.setXYZ(i, x, y, z);
    const clair = 0.42 + 0.58 * THREE.MathUtils.smoothstep(y, -0.1, 0.16);
    teintes.push(clair, clair, clair);
  }
  geometrie.setAttribute('color', new THREE.Float32BufferAttribute(teintes, 3));
  geometrie.computeVertexNormals();
  if (!doux) return geometrie;
  // La neige est ronde : sa normale suit la boule, pas ses facettes.
  const { normal } = geometrie.attributes;
  const n = new THREE.Vector3();
  for (let i = 0; i < normal.count; i += 1) normal.setXYZ(i, ...n.fromBufferAttribute(position, i).setY(position.getY(i) * 1.6 + 0.12).normalize().toArray());
  return geometrie;
}

// Ajoute à une matière son grain, calculé sur place : ni sa couleur ni son poli ne sont uniformes.
function granuler(materiau, echelle) {
  materiau.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGrain = position * ${echelle.toFixed(1)} + instanceMatrix[3].xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGrain;
        float grainDe(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float bruitDe(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          vec2 e = vec2(0.0, 1.0);
          return mix(mix(mix(grainDe(i), grainDe(i + e.yxx), f.x), mix(grainDe(i + e.xyx), grainDe(i + e.yyx), f.x), f.y),
            mix(mix(grainDe(i + e.xxy), grainDe(i + e.yxy), f.x), mix(grainDe(i + e.xyy), grainDe(i + e.yyy), f.x), f.y), f.z);
        }`)
      .replace('#include <roughnessmap_fragment>', `
        float veine = bruitDe(vGrain * 3.0) * 0.65 + bruitDe(vGrain * 9.0) * 0.35;
        diffuseColor.rgb *= 0.7 + 0.6 * veine;
        float roughnessFactor = clamp(roughness + (veine - 0.5) * 0.3, 0.05, 1.0);`);
  };
  materiau.customProgramCacheKey = () => `pierre-${echelle}`;
  return materiau;
}

const POSITION = new THREE.Vector3();
const TOURNE = new THREE.Quaternion();
const PENCHE = new THREE.Euler();
const ECHELLE = new THREE.Vector3();
const M = new THREE.Matrix4();

function semer({ teintes, nombre, taille, neige = false }, sol, part) {
  const alea = hasard(5171);
  const total = Math.round(nombre * part);
  const materiau = granuler(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: !neige, roughness: neige ? 0.7 : 0.88 }), neige ? 1.5 : 3);
  if (neige) translucide(materiau, { teinte: [0.75, 0.92, 1.15], force: 0.55 }); // le jour traverse une neige légère, et bleuit
  const maille = new THREE.InstancedMesh(caillou(neige ? 88 : 31, neige), materiau, total);
  const couleurs = teintes.map((t) => new THREE.Color(t));
  const teinte = new THREE.Color();
  const tas = Math.round(sol.largeur * 0.5); // par petits tas, pas en semis régulier
  for (let i = 0; i < total; i += 1) {
    const devant = alea() < 0.24;
    const [pres, loin] = devant ? DEVANT : FOND;
    const centre = (Math.floor(alea() * tas) + 0.5) / tas - 0.5;
    const x = THREE.MathUtils.clamp(centre * sol.largeur + (alea() - 0.5) * 2.2, -sol.largeur / 2 + 0.15, sol.largeur / 2 - 0.15);
    const grand = taille[0] + (taille[1] - taille[0]) * alea() ** 2.4; // beaucoup de petits, peu de gros
    const t = devant ? Math.min(grand, 0.09) : grand;
    POSITION.set(sol.x + x, sol.y, pres + (loin - pres) * alea());
    TOURNE.setFromEuler(PENCHE.set((alea() - 0.5) * 0.3, alea() * Math.PI * 2, (alea() - 0.5) * 0.3));
    maille.setMatrixAt(i, M.compose(POSITION, TOURNE, ECHELLE.set(t * (1 + alea() * 0.7), t * (0.7 + alea() * 0.5), t)));
    maille.setColorAt(i, teinte.lerpColors(...couleurs, alea()));
  }
  maille.receiveShadow = true;
  return maille;
}

// Larges voiles d'air clair, derrière la scène : ils séparent le sol du lointain. Toujours plus loin que les combattants.
function embrumer({ couleur, nappes }, heure) {
  const alea = hasard(677);
  const geometrie = new THREE.PlaneGeometry(1, 1);
  const materiau = new THREE.ShaderMaterial({
    uniforms: { temps: heure, air: { value: new THREE.Vector3(...couleur) }, force: { value: nappes } },
    vertexShader: `
      uniform float temps; varying vec2 vUv; varying float vGraine;
      void main() {
        vUv = uv;
        vec4 lieu = instanceMatrix * vec4(position, 1.0);
        vGraine = instanceMatrix[3].x;
        lieu.x += 2.4 * sin(temps * 0.045 + vGraine);
        gl_Position = projectionMatrix * modelViewMatrix * lieu;
      }`,
    fragmentShader: `
      uniform float temps; uniform vec3 air; uniform float force; varying vec2 vUv; varying float vGraine;
      float alea(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float bruit(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(alea(i), alea(i + vec2(1, 0)), f.x), mix(alea(i + vec2(0, 1)), alea(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 q = abs(vUv - 0.5) * 2.0;
        float bord = (1.0 - q.x * q.x) * (1.0 - q.y * q.y);
        vec2 p = vec2(vUv.x * 6.0 + temps * 0.03 + vGraine, vUv.y * 2.2 - temps * 0.012);
        gl_FragColor = vec4(air, force * bord * smoothstep(0.25, 0.85, bruit(p) * 0.65 + bruit(p * 2.3 + 7.0) * 0.35));
      }`,
    transparent: true, depthWrite: false,
  });
  const maille = new THREE.InstancedMesh(geometrie, materiau, NAPPES);
  for (let i = 0; i < NAPPES; i += 1) {
    POSITION.set(((i + 0.5) / NAPPES - 0.5) * 52 + (alea() - 0.5) * 4, -1.9 + alea() * 1.9, -5 - alea() * 6);
    maille.setMatrixAt(i, M.compose(POSITION, TOURNE.identity(), ECHELLE.set(17 + alea() * 8, 3.6 + alea() * 1.8, 1)));
  }
  maille.frustumCulled = false;
  maille.renderOrder = -5; // avant toute autre transparence
  return maille;
}

// Renvoie { objets, maj(temps), detruire() }. Un téléphone se passe des nappes : de grandes surfaces transparentes lui coûtent cher.
export function creerParure({ parure = {}, brume }, sol, { niveau, leger }) {
  const heure = { value: 0 };
  const objets = [];
  if (parure.semis) objets.push(semer(parure.semis, sol, niveau.particules));
  if (brume?.nappes && !leger && niveau.halo) objets.push(embrumer(brume, heure));
  return {
    objets,
    maj(temps) {
      heure.value = temps;
    },
    detruire() {
      for (const o of objets) {
        o.geometry.dispose();
        o.material.dispose();
        o.dispose();
      }
    },
  };
}
