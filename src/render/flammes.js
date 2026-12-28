// Flammes d'un propulseur : un cœur bleuté, des nœuds de choc, une queue qui s'effiloche. Chaque jet part de sa tuyère,
// suit sa direction et fait face à la caméra.
import * as THREE from 'three';

// `cle` : la valeur de la pose qui l'allume. Mesures en mètres, à pleine puissance.
const JETS = [
  { nom: 'tuyere', cle: 'pousse', longueur: 0.82, large: 0.23 },
  { nom: 'avant', cle: 'jets', longueur: 1.6, large: 0.3 },
  { nom: 'arriere', cle: 'jets', longueur: 1.6, large: 0.3 },
];

export const BRUIT = `
float alea(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bruit(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(alea(i), alea(i + vec2(1.0, 0.0)), f.x), mix(alea(i + vec2(0.0, 1.0)), alea(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

const creerMatiere = (couleur, graine) => new THREE.ShaderMaterial({
  uniforms: {
    origine: { value: new THREE.Vector3() }, axe: { value: new THREE.Vector3(0, -1, 0) }, longueur: { value: 1 }, large: { value: 0.2 },
    couleur: { value: new THREE.Color(couleur) }, force: { value: 0 }, temps: { value: 0 }, graine: { value: graine },
  },
  vertexShader: `
    uniform vec3 origine; uniform vec3 axe; uniform float longueur; uniform float large; varying vec2 vPlan;
    void main() {
      vec4 vue = viewMatrix * vec4(origine, 1.0);
      vec2 a = (viewMatrix * vec4(axe, 0.0)).xy;
      float net = length(a);
      a = net > 0.001 ? a / net : vec2(0.0, -1.0);
      vPlan = vec2(position.x * 2.0, position.y + 0.5);
      vue.xy += a * ((vPlan.y * 1.06 - 0.06) * longueur * max(net, 0.35)) + vec2(a.y, -a.x) * vPlan.x * large;
      vue.z += 0.05;
      gl_Position = projectionMatrix * vue;
    }`,
  fragmentShader: `
    uniform vec3 couleur; uniform float force; uniform float temps; uniform float graine; varying vec2 vPlan;
    ${BRUIT}
    void main() {
      float y = max(0.0, vPlan.y * 1.06 - 0.06);
      float agite = bruit(vec2(vPlan.x * 2.6 + graine, y * 4.0 - temps * 13.0)) * 0.65 + bruit(vec2(vPlan.x * 6.0 - graine, y * 10.0 - temps * 21.0)) * 0.35;
      float x = vPlan.x + (agite - 0.5) * 0.7 * y;
      float r = abs(x) / (mix(0.34, 0.62, smoothstep(0.0, 0.3, y)) * (1.0 - 0.45 * y));
      float corps = exp(-r * r * 2.6) * (1.0 - smoothstep(0.30 + 0.45 * agite, 1.0, y)) * smoothstep(0.0, 0.03, vPlan.y);
      float coeur = exp(-r * r * 9.0) * exp(-y * 3.0);
      float noeuds = pow(0.5 + 0.5 * cos(y * 38.0 - 0.8), 4.0) * exp(-y * 6.5) * exp(-x * x * 55.0);
      vec3 vif = couleur * vec3(1.0, 1.35, 1.1); // plus jaune au milieu, plus rouge au bord
      vec3 lumiere = mix(couleur * couleur, vif, clamp(corps * 1.3 - 0.1, 0.0, 1.0)) * corps * (0.6 + 1.5 * agite)
        + mix(vif, vec3(1.0), 0.45) * coeur * 1.5 + vec3(0.5, 0.75, 1.9) * exp(-r * r * 5.0) * exp(-y * 13.0) * 1.6 + vec3(1.0, 1.2, 1.9) * noeuds;
      gl_FragColor = vec4(lumiere * force * (1.0 - smoothstep(0.75, 1.0, abs(vPlan.x))), 0.0);
    }`,
  transparent: true, premultipliedAlpha: true, depthWrite: false,
});

export class Flammes {
  // `couleur` : teinte de la queue de la flamme.
  constructor(couleur) {
    this.temps = 0;
    this.objets = JETS.map((_, i) => { // à placer directement dans la scène
      const maille = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), creerMatiere(couleur, i * 17.3));
      Object.assign(maille, { frustumCulled: false, renderOrder: 6, visible: false });
      return maille;
    });
    this.jets = JETS.map((jet) => ({ ...jet, force: 0, lieu: new THREE.Vector3(), direction: new THREE.Vector3() }));
  }

  // `p` : la pose du fauteuil ; `fauteuil` : d'où sortent les jets (fauteuil.js), à jour.
  maj(h, p, fauteuil, visible, echelle = 1) {
    this.temps = (this.temps + h) % 60;
    this.jets.forEach((jet, i) => {
      const { material, material: { uniforms: u } } = this.objets[i];
      jet.force = Math.max(0, p[jet.cle]);
      this.objets[i].visible = visible && jet.force > 0.03;
      if (!this.objets[i].visible) return;
      fauteuil.sortie(jet.nom, jet.lieu, jet.direction);
      const vacille = 1 + 0.09 * Math.sin(this.temps * 71 + i * 2) + 0.06 * Math.sin(this.temps * 113 + i);
      u.origine.value.copy(jet.lieu);
      u.axe.value.copy(jet.direction);
      u.longueur.value = jet.longueur * echelle * (0.28 + 0.72 * Math.min(jet.force, 1.9)) * vacille;
      u.large.value = jet.large * echelle * (0.72 + 0.28 * Math.min(jet.force, 1.9));
      u.force.value = Math.min(1, 0.25 + jet.force) * 1.25;
      u.temps.value = this.temps;
      material.uniformsNeedUpdate = true;
    });
  }

  detruire() {
    for (const { geometry, material } of this.objets) {
      geometry.dispose();
      material.dispose();
    }
  }
}
