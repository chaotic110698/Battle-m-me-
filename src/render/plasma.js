// L'électricité en volume : sphères de plasma, dôme protecteur, cercle au ras du sol. Les éclairs, eux, sont dans foudre.js.
import * as THREE from 'three';

const REGLAGES = { transparent: true, premultipliedAlpha: true, depthWrite: false };
const DEBORD = 1.8; // le halo d'une sphère va jusqu'à cette part de son rayon

// De fines lignes qui courent dans tout l'espace : là où un bruit passe par sa valeur moyenne.
const FILAMENTS = `
float alea3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float bruit3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  const vec2 u = vec2(0.0, 1.0);
  return mix(
    mix(mix(alea3(i), alea3(i + u.yxx), f.x), mix(alea3(i + u.xyx), alea3(i + u.yyx), f.x), f.y),
    mix(mix(alea3(i + u.xxy), alea3(i + u.yxy), f.x), mix(alea3(i + u.xyy), alea3(i + u.yyy), f.x), f.y), f.z);
}
float filaments(vec3 p) {
  float n = bruit3(p) * 0.66 + bruit3(p * 2.3 + 11.0) * 0.34;
  return pow(1.0 - min(1.0, abs(n - 0.5) * 2.4), 10.0);
}`;

// Des sphères de plasma, toutes dessinées d'un seul appel. À remplir de nouveau à chaque image.
export class Plasmas {
  constructor(max = 24) {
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
          vue.z += lieu.w * 0.5;
          gl_Position = projectionMatrix * vue;
        }`,
      fragmentShader: `
        uniform float temps; varying vec2 vPlan; varying vec3 vEtat; varying vec3 vTeinte;
        ${FILAMENTS}
        vec3 tourner(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
        void main() {
          float force = vEtat.x, violence = vEtat.y, graine = vEtat.z;
          vec2 sens = vPlan / max(length(vPlan), 0.001);
          float r = length(vPlan) / (1.0 + 0.10 * (bruit3(vec3(sens * 2.4, temps * 8.0 + graine)) - 0.5));
          vec3 lumiere = vec3(0.0);
          float opaque = 0.0;
          if (r < 1.0) {
            float z = sqrt(1.0 - r * r);
            float devant = filaments(tourner(vec3(vPlan, z), temps * 2.6) * 1.8 + vec3(graine, temps * 1.7, 0.0));
            float derriere = filaments(tourner(vec3(vPlan, -z), -temps * 2.0) * 1.8 + vec3(graine + 9.0, 0.0, temps * 1.4));
            float bord = pow(r, 5.0), net = 1.0 - smoothstep(0.95, 1.0, r);
            lumiere = (mix(vTeinte, vec3(1.0), 0.6) * (devant * (1.7 + 1.5 * violence) + derriere * 0.6) + vTeinte * vTeinte * 0.55 + vTeinte * bord * 1.5) * net;
            opaque = clamp(0.60 + 0.24 * bord + 0.4 * devant, 0.0, 0.94) * net; // assez dense pour rester bleue devant un ciel clair
          }
          float coeur = exp(-r * r * mix(15.0, 9.0, violence));
          lumiere += mix(vTeinte, vec3(1.0), 0.75) * coeur * mix(3.0, 4.2, violence);
          float halo = smoothstep(0.8, 1.0, r) * exp(-max(r - 0.95, 0.0) * 5.0) * (1.0 - smoothstep(1.3, ${DEBORD.toFixed(1)}, r));
          lumiere += vTeinte * halo * (0.9 + 0.7 * violence);
          opaque = max(opaque, max(coeur, halo * 0.22));
          gl_FragColor = vec4(lumiere * force, opaque * min(force, 1.0));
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

  // `violence` : de 0, une petite boule d'étincelles, à 1, une sphère blanche qui éblouit.
  poser({ x, y, z = 0 }, rayon, couleur, { force = 1, violence = 0.3, graine = 0 } = {}) {
    if (this.pris >= this.max || rayon < 0.004 || force < 0.01) return;
    const { lieu, etat, teinte } = this.champs;
    lieu.setXYZW(this.pris, x, y, z, rayon);
    etat.setXYZ(this.pris, force, violence, graine);
    teinte.setXYZ(this.pris, couleur.r, couleur.g, couleur.b);
    this.pris += 1;
  }

  finir(visible = true) {
    this.maille.visible = visible && this.pris > 0;
    if (!this.maille.visible) return;
    this.maille.geometry.instanceCount = this.pris;
    for (const c of Object.values(this.champs)) c.needsUpdate = true;
  }
}

// Le dôme : presque invisible de face, vif sur son pourtour et là où il touche le sol, parcouru de filaments.
// `impact` : d'où vient le coup qu'il avale ; `choc`, de 1 à 0 : l'onde qui en part ; `sol` : hauteur où il s'arrête.
export function creerDome() {
  const materiau = new THREE.ShaderMaterial({
    uniforms: {
      couleur: { value: new THREE.Color() }, temps: { value: 0 }, force: { value: 0 }, choc: { value: 0 }, impact: { value: new THREE.Vector3(1, 0, 0) }, sol: { value: -100 },
    },
    vertexShader: `
      uniform float sol; varying vec3 vLieu; varying float vFace; varying float vHaut;
      void main() {
        vec4 monde = modelMatrix * vec4(position, 1.0);
        vec4 vue = viewMatrix * monde;
        vFace = abs(dot(normalize(normalMatrix * normal), normalize(vue.xyz)));
        vLieu = normal;
        vHaut = monde.y - sol;
        gl_Position = projectionMatrix * vue;
      }`,
    fragmentShader: `
      uniform vec3 couleur; uniform float temps; uniform float force; uniform float choc; uniform vec3 impact;
      varying vec3 vLieu; varying float vFace; varying float vHaut;
      ${FILAMENTS}
      void main() {
        vec3 n = normalize(vLieu);
        float bord = pow(clamp(1.0 - vFace, 0.0, 1.0), 2.2);
        float v = filaments(n * 2.3 + vec3(0.0, temps * 1.1, temps * 0.6)) + 0.55 * filaments(n * 4.6 - vec3(temps * 1.5, 0.0, temps));
        float d = acos(clamp(dot(n, impact), -1.0, 1.0));
        float k = (d - (1.0 - choc) * 3.2) / 0.13;
        float onde = choc * (exp(-k * k) + choc * exp(-d * d * 6.0));
        float pied = exp(-max(vHaut, 0.0) * 11.0);
        vec3 lumiere = couleur * (bord * 1.7 + v * (0.55 + 1.3 * bord) + pied * 1.5 + 0.05) + mix(couleur, vec3(1.0), 0.5) * onde * 2.1;
        float opaque = clamp(0.07 + bord * 0.34 + v * 0.26 + onde * 0.5 + pied * 0.2, 0.0, 0.75);
        gl_FragColor = vec4(lumiere, opaque) * force * smoothstep(0.0, 0.03, vHaut);
      }`,
    ...REGLAGES,
  });
  const maille = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), materiau);
  Object.assign(maille, { renderOrder: 7, visible: false });
  return maille;
}

const RAYON_TRAIT = 0.86; // du trait principal, dans le carré qui porte le dessin

// Le cercle d'un champ magnétique : un trait vif, une couronne graduée qui tourne, et un rideau de lumière qui s'en élève.
export class Cercle {
  constructor(couleur) {
    this.uniforms = { couleur: { value: couleur }, temps: { value: 0 }, force: { value: 0 }, rideau: { value: 0 } };
    const matiere = (vertexShader, fragmentShader, side) => new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader, side, ...REGLAGES, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      fragmentShader: `uniform vec3 couleur; uniform float temps; uniform float force; uniform float rideau; varying vec3 vLieu;\n${FILAMENTS}\n${fragmentShader}`,
    });
    const sommets = 'varying vec3 vLieu; void main() { vLieu = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    const plat = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), matiere(sommets, `
      void main() {
        float r = length(vLieu.xz);
        if (r > 1.0) discard;
        float k = (r - ${RAYON_TRAIT}) / 0.02, large = (r - ${RAYON_TRAIT}) / 0.085;
        float trait = exp(-k * k) * 2.6 + exp(-large * large) * 0.55;
        float tour = atan(vLieu.z, vLieu.x) / 6.2831853;
        float couronne = (r - 0.74) / 0.018;
        float grades = exp(-couronne * couronne) * smoothstep(0.35, 0.5, abs(fract(tour * 48.0 + temps * 2.0) - 0.5)) * 1.2;
        float v = filaments(vec3(vLieu.xz * 3.6, temps * 1.9)) * smoothstep(0.92, 0.55, r) * smoothstep(0.06, 0.4, r);
        float fond = 0.12 * smoothstep(1.0, 0.2, r);
        float total = trait + grades + v * 1.5 + fond;
        gl_FragColor = vec4((couleur + vec3(0.7) * exp(-k * k) + vec3(0.35) * v) * total, min(total * 0.4, 0.65)) * force;
      }`, THREE.DoubleSide));
    const voile = new THREE.Mesh(new THREE.CylinderGeometry(RAYON_TRAIT, RAYON_TRAIT, 1, 56, 1, true).translate(0, 0.5, 0), matiere(sommets, `
      void main() {
        float stries = 0.35 + 1.4 * filaments(vec3(vLieu.xz * 3.2, vLieu.y * 0.9 - temps * 2.2));
        float monte = pow(1.0 - vLieu.y, 2.4);
        gl_FragColor = vec4(couleur * stries * monte * 1.5, monte * 0.16) * force * rideau;
      }`, THREE.DoubleSide));
    this.objet = new THREE.Group(); // à placer directement dans la scène
    this.objet.add(plat, voile);
    this.voile = voile;
    for (const maille of [plat, voile]) maille.renderOrder = 4;
    this.objet.visible = false;
  }

  // `rayon` : celui du trait, en mètres ; `rideau` : force du voile de lumière ; `haut` : sa hauteur ; `plat` : 1 rond, moins : écrasé vers la caméra.
  poser({ x, y, z = 0, rayon, force = 1, rideau = 0.6, haut = 0.7, plat = 1 }, h) {
    const { temps, force: f, rideau: r } = this.uniforms;
    temps.value = (temps.value + h) % 600;
    this.objet.visible = force > 0.01 && rayon > 0.02;
    if (!this.objet.visible) return;
    f.value = force;
    r.value = rideau;
    this.voile.visible = rideau > 0.01;
    const large = rayon / RAYON_TRAIT;
    this.objet.position.set(x, y + 0.015, z);
    this.objet.scale.set(large, haut, large * plat);
  }
}
