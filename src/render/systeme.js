// Le Smash Final d'Isaac Newton : le décor s'efface, un ciel d'encre s'ouvre, et le système solaire se met à tourner autour d'une
// pomme. Puis tout converge en un point, et repart. Un grand plan peint par un shader, des planètes, et leurs orbites.
import * as THREE from 'three';
import { sort } from './animaux.js';
import { portion } from './mouvement.js';

const { lerp } = THREE.MathUtils;
const TOUR = Math.PI * 2;
// Rayon de l'orbite (m), taille, couleur, tours par image, anneau. De Mercure à Saturne : celles qu'il connaissait.
const PLANETES = [
  [1.7, 0.16, 0xa89a8a, 0.024], [2.6, 0.26, 0xe6c27a, 0.018], [3.6, 0.28, 0x4f86c6, 0.0145], [4.5, 0.21, 0xc8553a, 0.0118], [6.0, 0.62, 0xd9a877, 0.0075], [7.6, 0.50, 0xe3cf9a, 0.0056, 1.75],
];
const PENCHE = 0.17; // les orbites sont vues un peu d'en haut
const PLOMB = 0.05; // m : ce que devient une orbite quand tout s'effondre

const ciel = () => new THREE.ShaderMaterial({
  uniforms: { force: { value: 0 }, temps: { value: 0 }, pince: { value: 0 }, centre: { value: new THREE.Vector2(0.5, 0.5) } },
  vertexShader: 'varying vec2 vLieu; void main() { vLieu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float force; uniform float temps; uniform float pince; uniform vec2 centre; varying vec2 vLieu;
    float hasard(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float grain(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hasard(i), hasard(i + vec2(1.0, 0.0)), f.x), mix(hasard(i + vec2(0.0, 1.0)), hasard(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float etoiles(vec2 p, float seuil) {
      vec2 i = floor(p); float h = hasard(i);
      vec2 o = vec2(hasard(i + 3.1), hasard(i + 7.7)) * 0.7 + 0.15;
      float d = length(fract(p) - o);
      return step(seuil, h) * exp(-d * d * 260.0) * (0.55 + 0.45 * sin(temps * (1.0 + 3.0 * hasard(i + 1.3)) + h * 40.0));
    }
    void main() {
      // L'espace se courbe autour de la pomme : les étoiles s'y enroulent.
      vec2 p = (vLieu - centre) * vec2(2.2, 1.0);
      float d = length(p);
      float a = (0.10 + pince * 1.3) / (0.14 + d * 3.0) + temps * 0.010;
      p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p * (1.0 + pince * 0.45 / (0.10 + d));
      float voie = exp(-pow((p.y + p.x * 0.34) * 5.0, 2.0)) * (0.35 + 0.65 * grain(p * 7.0) * grain(p * 17.0 + 4.0) * 2.0);
      vec3 c = mix(vec3(0.002, 0.004, 0.014), vec3(0.008, 0.012, 0.036), grain(p * 2.3 + 2.0));
      c += vec3(0.045, 0.050, 0.095) * voie + vec3(0.03, 0.015, 0.025) * voie * grain(p * 4.0 + 9.0);
      c += vec3(0.95, 0.93, 1.0) * (etoiles(p * 34.0, 0.80) + 0.6 * etoiles(p * 70.0 + 5.0, 0.84) + 1.4 * etoiles(p * 15.0 + 2.0, 0.93));
      c += vec3(1.0, 0.72, 0.42) * (0.014 + 0.13 * pince * pince) / (0.10 + d * d * 30.0);
      gl_FragColor = vec4(c * force, force);
    }`,
  transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false,
});

export class Systeme {
  constructor() {
    this.ciel = new THREE.Mesh(new THREE.PlaneGeometry(120, 54), ciel());
    this.ciel.renderOrder = -3;
    const globe = new THREE.SphereGeometry(1, 28, 18);
    const fil = new THREE.RingGeometry(0.994, 1, 110);
    this.planetes = PLANETES.map(([rayon, taille, teinte, vitesse, anneau], i) => {
      const planete = new THREE.Mesh(globe, new THREE.MeshStandardMaterial({ color: teinte, roughness: 0.75, emissive: teinte, emissiveIntensity: 0.16 }));
      const orbite = new THREE.Mesh(fil, new THREE.MeshBasicMaterial({ color: 0xa9c2ff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      if (anneau) {
        const cercle = new THREE.Mesh(new THREE.RingGeometry(1.3, anneau + 0.25, 48), new THREE.MeshBasicMaterial({ color: 0xcdb888, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
        cercle.rotation.set(-1.15, 0.2, 0);
        planete.add(cercle);
      }
      return { planete, orbite, rayon, taille, vitesse, depart: sort(i, 4) * TOUR };
    });
    this.objets = [this.ciel, ...this.planetes.flatMap(({ planete, orbite }) => [planete, orbite])]; // à placer dans la scène
    for (const o of this.objets) Object.assign(o, { frustumCulled: false, visible: false });
  }

  // `acte` : 'systeme' pendant que tout tourne, 'effondrement' pour la fin ; rien le reste du temps. `p` : l'image où le coup porte.
  maj(acte, image, p, { x, y, z }, temps, scene, sens) {
    for (const o of this.objets) o.visible = false;
    if (acte !== 'systeme' && acte !== 'effondrement') {
      this.age = 0;
      return;
    }
    const fin = acte === 'effondrement';
    // Lâchée, la pomme tombe à ses pieds ; l'onde part, puis la pomme monte au centre de tout.
    const tombe = portion(image, 25, 33) ** 2;
    const monte = portion(image, 36, p);
    const centre = { x: x + sens * (fin ? 0.9 : 0.72 + 0.18 * monte), y: y + (fin ? 2.3 : lerp(lerp(1.25, 0.09, tombe), 2.3, monte)), z: z - 0.2 };
    const revient = fin ? portion(image, p + 20, p + 36) : 0; // à la fin, elle lui revient dans la main
    const main = revient > 0 && scene.paume(sens > 0 ? 'G' : 'D', 0.06);
    if (main) for (const k of ['x', 'y', 'z']) centre[k] = lerp(centre[k], main[k], revient);
    if ((fin || image > 25) && revient < 1) scene.pommes.poser(centre.x, centre.y, centre.z, fin ? lerp(0.16, 0.045, revient) : lerp(0.05, 0.16, monte), [0.2, image * 0.05, 0.2]);

    const force = fin ? 1 - portion(image, p + 8, p + 40) : portion(image, 26, 54);
    const serre = fin ? portion(image, 0, p) ** 2 : 0; // tout tombe vers le centre
    const explose = fin ? portion(image, p, p + 12) : 0;
    this.age = fin ? this.age + 0.0001 : image;
    const { uniforms } = this.ciel.material;
    this.ciel.visible = force > 0;
    this.ciel.position.set(x * 0.35, y + 8, -27);
    uniforms.centre.value.set(0.5 + (centre.x - x * 0.35) * 0.0125, 0.5 + (2.3 - 8) * 0.029);
    uniforms.force.value = force;
    uniforms.temps.value = temps;
    uniforms.pince.value = fin ? serre * (1 - explose) : 0.16 * portion(image, 26, p);
    if (!fin && image > 30) scene.anneau(centre.x, y + 1.3, -0.5, 7.4 * portion(image, 30, p), 0.16 * force, { rythme: 0.7 });
    if (fin && !explose) scene.anneau(centre.x, centre.y, -0.3, lerp(6, 0.9, serre), 0.4 + 0.9 * serre, { rythme: 3.2, plein: serre, serre: 0.6 });

    this.planetes.forEach(({ planete, orbite, rayon, taille, vitesse, depart }, i) => {
      const la = fin ? 1 - explose : portion(image, 36 + i * 5, 62 + i * 5);
      if (la <= 0) return;
      const r = lerp(rayon * lerp(0.4, 1, la), PLOMB, serre);
      const a = depart + ((fin ? 208 + image * (1 + serre * 9) : image) * vitesse * 3.1) * sens;
      planete.visible = true;
      planete.position.set(centre.x + Math.cos(a) * r, centre.y + Math.sin(a) * r * PENCHE - 0.3 * (1 - serre), centre.z + Math.sin(a) * -r * 0.62 - 0.5);
      planete.scale.setScalar(taille * la * lerp(1, 0.25, serre));
      planete.rotation.y = temps * 0.8;
      orbite.visible = true;
      orbite.position.set(centre.x, centre.y - 0.3 * (1 - serre), centre.z - 0.5);
      orbite.rotation.x = -(Math.PI / 2 - Math.atan2(PENCHE, 0.62));
      orbite.scale.setScalar(r * 0.995);
      orbite.scale.y = r * Math.hypot(PENCHE, 0.62);
      orbite.material.opacity = 0.34 * la * force;
    });
  }

  detruire() {
    const vus = new Set();
    for (const o of this.objets) o.traverse(({ geometry, material }) => vus.add(geometry).add(material));
    for (const ressource of vus) ressource.dispose();
  }
}
