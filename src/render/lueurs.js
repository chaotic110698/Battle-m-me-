// Lumières portées par un combattant : traînée d'un coup, bouclier d'énergie, énergie accumulée.
import * as THREE from 'three';
import { Ruban } from './ruban.js';

const REGLAGES = { transparent: true, premultipliedAlpha: true, depthWrite: false };

// Traînée derrière le poing ou le pied : cœur vif, bords fondus, plus rien au bout.
export function creerTrainee(nombre) {
  const materiau = new THREE.ShaderMaterial({
    uniforms: { couleur: { value: new THREE.Color() }, force: { value: 1 } },
    // La bande s'affine : `vBord` diminue avec elle, puis chaque pixel le rapporte à la largeur qu'il lui reste.
    // Sans cela, un long segment serait coupé net d'un côté.
    vertexShader: `
      varying float vReste; varying float vBord;
      void main() {
        vReste = 1.0 - uv.x;
        vBord = (uv.y * 2.0 - 1.0) * vReste;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 couleur; uniform float force; varying float vReste; varying float vBord;
      void main() {
        float t = clamp(vReste, 0.0, 1.0);
        float v = min(abs(vBord) / max(t, 0.001), 1.0);
        float a = (1.0 - v * v) * t * t * (1.0 - smoothstep(0.88, 1.0, t)) * force;
        gl_FragColor = vec4((couleur * 1.5 + vec3(2.2) * exp(-v * v * 14.0) * t) * a, a * 0.2);
      }`,
    side: THREE.DoubleSide, ...REGLAGES,
  });
  const ruban = new Ruban(nombre, materiau);
  ruban.reglages = materiau.uniforms;
  ruban.maille.renderOrder = 6;
  return ruban;
}

// Bouclier : presque invisible de face, vif sur le pourtour, parcouru d'alvéoles.
export function creerBulle(rayon) {
  const materiau = new THREE.ShaderMaterial({
    uniforms: { couleur: { value: new THREE.Color() }, temps: { value: 0 }, choc: { value: 0 } },
    vertexShader: `
      varying float vFace; varying vec3 vLieu;
      void main() {
        vec4 vue = modelViewMatrix * vec4(position, 1.0);
        vFace = abs(dot(normalize(normalMatrix * normal), normalize(vue.xyz)));
        vLieu = normal;
        gl_Position = projectionMatrix * vue;
      }`,
    fragmentShader: `
      uniform vec3 couleur; uniform float temps; uniform float choc; varying float vFace; varying vec3 vLieu;
      float alveole(vec2 p) {
        const vec2 s = vec2(1.0, 1.7320508);
        vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
        vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
        vec2 g = abs(dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw);
        return max(dot(g, s * 0.5), g.x);
      }
      void main() {
        float bord = pow(clamp(1.0 - vFace, 0.0, 1.0), 2.6);
        float maille = smoothstep(0.41, 0.5, alveole(vLieu.xy / (0.55 + abs(vLieu.z)) * 5.5));
        float onde = 0.5 + 0.5 * sin(vLieu.y * 7.0 - temps * 5.0 + sin(vLieu.x * 5.0 + temps * 2.0));
        float force = bord * 2.6 + maille * (0.05 + 0.22 * onde * onde + choc) + 0.035 + choc * 0.35;
        gl_FragColor = vec4(couleur * force, clamp(bord * 0.45 + 0.05, 0.0, 0.6));
      }`,
    ...REGLAGES,
  });
  const maille = new THREE.Mesh(new THREE.SphereGeometry(rayon, 40, 28), materiau);
  maille.renderOrder = 5;
  return maille;
}

// Halo d'énergie face à la caméra : rond autour d'un gant, allongé le long d'une lame (axe y de son repère).
export function creerLueur() {
  const materiau = new THREE.ShaderMaterial({
    uniforms: { couleur: { value: new THREE.Color() }, longueur: { value: 0 }, large: { value: 0.3 } },
    vertexShader: `
      uniform float longueur; uniform float large; varying vec2 vPlan;
      void main() {
        vec4 vue = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec2 axe = (modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xy;
        float net = length(axe);
        axe = net > 0.001 ? axe / net : vec2(0.0, 1.0);
        vPlan = position.xy * vec2(large, longueur * min(net, 1.0) * 0.5 + large);
        vue.xy += vec2(axe.y, -axe.x) * vPlan.x + axe * vPlan.y;
        vue.z += 0.35;
        gl_Position = projectionMatrix * vue;
      }`,
    fragmentShader: `
      uniform vec3 couleur; uniform float longueur; uniform float large; varying vec2 vPlan;
      void main() {
        float d = length(vec2(vPlan.x, max(0.0, abs(vPlan.y) - longueur * 0.5))) / large;
        float a = (exp(-d * d * 22.0) * 1.6 + exp(-d * 4.2) * 0.55) * (1.0 - smoothstep(0.55, 1.0, d));
        gl_FragColor = vec4((couleur + vec3(0.6) * exp(-d * d * 60.0)) * a, 0.0);
      }`,
    ...REGLAGES,
  });
  const maille = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materiau);
  maille.frustumCulled = false;
  maille.renderOrder = 8;
  return maille;
}
