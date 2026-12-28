// L'espace et le temps, rendus visibles : une nappe quadrillée qui se creuse et ondule, un astre qui en cache un autre,
// une cabine de verre, le cadran d'une horloge posé au sol. Chacun se place à chaque image, et s'éteint si on l'oublie.
// La déformation de l'image elle-même est faite par rendu.js (`bulles`).
import * as THREE from 'three';

const REGLAGES = { transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide };
// Toujours tourné vers la caméra.
const FACE = 'varying vec2 vLieu; void main() { vLieu = position.xy; vec4 vue = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vue.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * vue; }';
const TOUR = Math.PI * 2;

const BRUIT = `
  float alea(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float bruit(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(alea(i), alea(i + vec2(1.0, 0.0)), f.x), mix(alea(i + vec2(0.0, 1.0)), alea(i + vec2(1.0, 1.0)), f.x), f.y);
  }`;

// Posé au sol, un dessin s'arrête au bord de sa plateforme (`bords` : où elle commence et où elle finit, en x).
const PARTOUT = new THREE.Vector2(-1e4, 1e4);
const AU_BORD = 'float auBord(float x, vec2 bords) { return smoothstep(bords.x, bords.x + 0.06, x) * (1.0 - smoothstep(bords.y - 0.06, bords.y, x)); }';

// Ce qui se pose pour une image seulement : invisible dès qu'on cesse de le demander.
class Ephemere {
  constructor(objet, ordre) {
    this.objet = objet; // à placer directement dans la scène
    this.objet.traverse((o) => Object.assign(o, { frustumCulled: false, renderOrder: ordre }));
    this.objet.visible = false;
  }

  oublier() {
    this.objet.visible = false;
  }

  // Écrit les réglages connus du dessin parmi `valeurs`.
  regler(uniforms, valeurs) {
    for (const [cle, valeur] of Object.entries(valeurs)) if (cle in uniforms) uniforms[cle].value = valeur;
  }
}

// ---------- la nappe ----------
// Le quadrillage de l'espace. À plat, il est carré ; une masse le creuse (`puits`), une lentille le bombe (`bosse`),
// une onde le parcourt (`onde`, en mètres ; `phase`, en longueurs d'onde ; `lignes` : longueurs d'onde dans son rayon).
// `perce` : creusé sous le sol, il se voit au travers. Ses points restent où ils sont à l'écran, mais à la profondeur du sol.
const RELIEF = `
  uniform float puits; uniform float bosse; uniform float onde; uniform float phase; uniform float lignes; uniform float front;
  float relief(float r) {
    float bord = 1.0 - smoothstep(0.55, 1.0, r);
    float vague = sin((r * lignes - phase) * ${TOUR.toFixed(5)}) * smoothstep(0.0, 0.12, r) * smoothstep(front + 0.02, front - 0.12, r);
    return -puits / (1.0 + r * r * 14.0) * (1.0 - smoothstep(0.3, 1.0, r)) + bosse * exp(-r * r * 9.0) + onde * vague * bord;
  }`;

export class Nappe extends Ephemere {
  constructor(couleur) {
    const uniforms = {
      couleur: { value: couleur }, force: { value: 1 }, mailles: { value: 7 }, serre: { value: 0 }, creux: { value: 0 },
      puits: { value: 0 }, bosse: { value: 0 }, onde: { value: 0 }, phase: { value: 0 }, lignes: { value: 3 }, front: { value: 2 },
      perce: { value: 0 }, bords: { value: PARTOUT },
    };
    const materiau = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        uniform float perce; varying vec2 vLieu; varying float vCrete; varying float vX;
        ${RELIEF}
        void main() {
          vLieu = position.xy;
          float r = length(position.xy);
          float z = relief(r);
          vCrete = clamp(abs(z - relief(r + 0.03)) * 9.0, 0.0, 1.0);
          vec4 monde = modelMatrix * vec4(position.xy, z, 1.0);
          vX = monde.x;
          gl_Position = projectionMatrix * viewMatrix * monde;
          float haut = modelMatrix[3].y;
          if (perce > 0.5 && monde.y < haut && cameraPosition.y > haut + 0.05) {
            vec3 sol = cameraPosition + (monde.xyz - cameraPosition) * (cameraPosition.y - haut) / (cameraPosition.y - monde.y);
            vec4 q = projectionMatrix * viewMatrix * vec4(sol, 1.0);
            gl_Position.z = q.z / q.w * gl_Position.w;
          }
        }`,
      fragmentShader: `
        uniform vec3 couleur; uniform float force; uniform float mailles; uniform float serre; uniform float creux; uniform vec2 bords;
        varying vec2 vLieu; varying float vCrete; varying float vX;
        ${AU_BORD}
        void main() {
          float r = length(vLieu);
          if (r > 1.0) discard;
          vec2 g = vLieu * mailles * (1.0 + serre * exp(-r * r * 7.0)); // les lignes se resserrent, ou s'écartent, vers le centre
          vec2 large = max(fwidth(g), vec2(0.012));
          vec2 d = abs(fract(g - 0.5) - 0.5) / large;
          float trait = 1.0 - smoothstep(0.35, 1.6, min(d.x, d.y));
          float voile = exp(-min(d.x, d.y) * 0.32) * 0.22;
          float bord = pow(1.0 - smoothstep(0.35, 1.0, r), 1.2) * mix(1.0, smoothstep(0.0, 0.45, r), creux);
          float total = (trait + voile) * bord * (0.5 + 1.5 * vCrete) * auBord(vX, bords);
          gl_FragColor = vec4(mix(couleur, vec3(1.0), 0.25 * trait) * total * 1.35, min(0.55, total * 0.4)) * force;
        }`,
      ...REGLAGES, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    super(new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 56, 56), materiau), 4);
    this.uniforms = uniforms;
  }

  // `couchee` : posée au sol, `plat` : écrasée vers la caméra pour ne pas déborder d'une plateforme ; sinon, face à elle, penchée de `penche`.
  poser({ x, y, z = 0, rayon, couchee = false, plat = 1, penche = 0, force = 1, puits = 0, bosse = 0, onde = 0, phase = 0, front = 2, ...reste }) {
    const { objet, uniforms } = this;
    objet.visible = force > 0.01 && rayon > 0.02;
    if (!objet.visible) return;
    this.regler(uniforms, { force, puits, bosse, onde, phase, front, mailles: 7, serre: 0, creux: 0, lignes: 3, perce: couchee ? 1 : 0, bords: PARTOUT, ...reste });
    objet.position.set(x, y, z);
    objet.rotation.set(couchee ? -Math.PI / 2 : penche, 0, 0);
    objet.scale.set(rayon, rayon * plat, 1);
  }
}

// ---------- l'éclipse ----------
// Un disque noir devant un astre : couronne et rayons, et un dernier grain de lumière sur son bord.
export class Eclipse extends Ephemere {
  constructor(couleur) {
    const uniforms = { couleur: { value: couleur }, force: { value: 1 }, cache: { value: 1 }, temps: { value: 0 }, diamant: { value: 0 } };
    super(new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({
      uniforms, vertexShader: FACE,
      fragmentShader: `
        uniform vec3 couleur; uniform float force; uniform float cache; uniform float temps; uniform float diamant; varying vec2 vLieu;
        ${BRUIT}
        void main() {
          float r = length(vLieu);
          float a = atan(vLieu.y, vLieu.x);
          // Le disque noir vient couvrir l'astre.
          vec2 decale = vLieu - vec2(0.72, 0.5) * (1.0 - cache) * 2.4;
          float lune = 1.0 - smoothstep(0.985, 1.015, length(decale));
          float astre = 1.0 - smoothstep(0.95, 0.985, r);
          float rayons = 0.55 * bruit(vec2(a * 4.0 + 20.0, temps * 0.6)) + 0.45 * bruit(vec2(a * 13.0 + 60.0, r * 1.5 - temps));
          float dehors = max(r - 0.97, 0.0);
          float couronne = (exp(-dehors * 6.0) * 1.7 + exp(-dehors * 2.1) * rayons * rayons * 1.5) * step(0.97, r) * (1.0 - smoothstep(2.0, 3.0, r));
          float anneau = exp(-pow((r - 1.0) / 0.035, 2.0)) * 2.2;
          vec2 bout = vec2(0.80, 0.60) * 0.99;
          float eclat = length(vLieu - bout);
          float grain = diamant * (exp(-eclat * eclat * 26.0) * 6.0 + exp(-eclat * 3.2) * 0.8 + exp(-abs(vLieu.y - bout.y) * 34.0) * exp(-abs(vLieu.x - bout.x) * 1.8) * 1.6);
          vec3 lumiere = mix(couleur, vec3(1.0), 0.55) * (couronne + anneau) + vec3(1.0, 0.96, 0.88) * astre * 3.0;
          float opaque = max(astre, min(0.5, couronne * 0.3));
          lumiere *= 1.0 - lune;
          opaque = max(opaque * (1.0 - lune), lune * 0.96);
          lumiere += mix(couleur, vec3(1.0), 0.8) * grain;
          gl_FragColor = vec4(lumiere, opaque) * force;
        }`,
      ...REGLAGES,
    })), 6);
    this.uniforms = uniforms;
  }

  // `cache` : de 0, l'astre brille, à 1, l'éclipse est totale ; `diamant` : éclat du dernier rayon.
  poser({ x, y, z = 0, rayon, force = 1, ...reste }) {
    this.objet.visible = rayon > 0.01 && force > 0.01;
    this.objet.position.set(x, y, z);
    this.objet.scale.setScalar(rayon);
    this.regler(this.uniforms, { force, ...reste });
  }
}

// ---------- l'ascenseur ----------
const CABINE = [0.96, 1.18, 0.86]; // m
export class Cabine extends Ephemere {
  constructor(couleur) {
    const uniforms = { couleur: { value: couleur }, force: { value: 1 }, temps: { value: 0 } };
    const matiere = (pixels) => new THREE.ShaderMaterial({
      uniforms: { ...uniforms, taille: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vVue; void main() { vUv = uv; vec4 vue = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vVue = vue.xyz; gl_Position = projectionMatrix * vue; }',
      fragmentShader: `uniform vec3 couleur; uniform float force; uniform float temps; uniform vec2 taille; varying vec2 vUv; varying vec3 vN; varying vec3 vVue;\n${pixels}`, ...REGLAGES,
    });
    const [l, h, p] = CABINE;
    // Des montants de lumière, et du verre à peine visible, avec le reflet oblique d'une vitre.
    const verre = matiere(`
      void main() {
        vec2 m = min(vUv, 1.0 - vUv) * taille;
        float arete = 1.0 - smoothstep(0.008, 0.022, min(m.x, m.y));
        float lueur = exp(-min(m.x, m.y) * 26.0) * 0.4;
        float traverse = (1.0 - smoothstep(0.004, 0.011, abs(vUv.y - 0.42) * taille.y)) * 0.55;
        float reflet = smoothstep(0.42, 0.5, fract(vUv.x * 0.8 - vUv.y * 0.55 + 0.2)) * smoothstep(0.72, 0.6, fract(vUv.x * 0.8 - vUv.y * 0.55 + 0.2)) * 0.13;
        float rase = pow(1.0 - abs(dot(normalize(vN), normalize(vVue))), 2.0) * 0.16;
        float total = arete * 1.9 + lueur + traverse + reflet + rase;
        gl_FragColor = vec4(mix(couleur, vec3(1.0), arete * 0.5) * total, min(0.5, arete * 0.5 + 0.05 + reflet)) * force;
      }`);
    const dalle = matiere(`
      void main() {
        vec2 g = abs(fract(vUv * 5.0) - 0.5);
        float trait = smoothstep(0.42, 0.5, max(g.x, g.y));
        gl_FragColor = vec4(mix(couleur, vec3(1.0), 0.4) * (0.7 + 1.3 * trait), 0.55) * force;
      }`);
    const objet = new THREE.Group();
    const boite = new THREE.Group();
    for (const [large, haut, x, z, tour] of [[l, h, 0, p / 2, 0], [l, h, 0, -p / 2, 0], [p, h, l / 2, 0, Math.PI / 2], [p, h, -l / 2, 0, Math.PI / 2]]) {
      const m = verre.clone();
      Object.assign(m.uniforms, uniforms);
      m.uniforms.taille = { value: new THREE.Vector2(large, haut) };
      const face = new THREE.Mesh(new THREE.PlaneGeometry(large, haut), m);
      face.position.set(x, h / 2, z);
      face.rotation.y = tour;
      boite.add(face);
    }
    const sol = new THREE.Mesh(new THREE.BoxGeometry(l * 1.06, 0.035, p * 1.06), dalle);
    const toit = sol.clone();
    toit.position.y = h;
    boite.add(sol, toit);
    objet.add(boite);
    super(objet, 6);
    verre.dispose();
    Object.assign(this, { uniforms, boite });
  }

  // (x, y) : le milieu de sa plateforme.
  poser({ x, y, z = 0, part = 1, force = 1, tourne = 0 }, h) {
    this.objet.visible = part > 0.02 && force > 0.01;
    if (!this.objet.visible) return;
    this.uniforms.force.value = force;
    this.uniforms.temps.value = (this.uniforms.temps.value + h) % 600;
    this.objet.position.set(x, y, z);
    this.objet.rotation.y = tourne;
    this.boite.scale.set(1, Math.max(0.02, part), 1);
  }
}

// ---------- le cadran ----------
// La zone où le temps ralentit : un cadran transparent au sol, dont les aiguilles tournent à contrecœur, et sa limite,
// une mince paroi de lumière qui dit jusqu'où elle s'étend.
export class Cadran extends Ephemere {
  constructor(couleur) {
    const uniforms = { couleur: { value: couleur }, force: { value: 1 }, temps: { value: 0 }, reste: { value: 1 }, bords: { value: PARTOUT } };
    const cadran = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms, vertexShader: 'varying vec2 vLieu; varying float vX; void main() { vLieu = vec2(position.x, -position.z); vX = (modelMatrix * vec4(position, 1.0)).x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 couleur; uniform float force; uniform float temps; uniform float reste; uniform vec2 bords; varying vec2 vLieu; varying float vX;
        ${AU_BORD}
        float cercle(float r, float ou, float large) { return 1.0 - smoothstep(large, large + max(fwidth(r) * 1.4, 0.003), abs(r - ou)); }
        // Une graduation : \`n\` traits autour du centre, de \`de\` à \`a\`.
        float graduation(float tour, float r, float n, float de, float a, float large) {
          float d = abs(fract(tour * n + 0.5) - 0.5) / n * 6.2831853 * r;
          return (1.0 - smoothstep(large, large + max(fwidth(d) * 1.2, 0.003), d)) * step(de, r) * step(r, a);
        }
        float aiguille(vec2 p, float angle, float longueur, float large) {
          vec2 axe = vec2(sin(angle), cos(angle));
          float le = dot(p, axe), de = abs(dot(p, vec2(axe.y, -axe.x)));
          float l = large * (1.0 - smoothstep(longueur * 0.55, longueur, le));
          return (1.0 - smoothstep(l, l + max(fwidth(de) * 1.4, 0.004), de)) * step(-0.09, le) * step(le, longueur);
        }
        void main() {
          float r = length(vLieu);
          if (r > 1.0) discard;
          float tour = atan(vLieu.x, vLieu.y) / 6.2831853;
          float trait = cercle(r, 0.975, 0.007) * 1.5 + cercle(r, 0.80, 0.003) * 0.8 + cercle(r, 0.30, 0.003) * 0.7;
          trait += graduation(tour, r, 60.0, 0.90, 0.955, 0.0035) * 0.8 + graduation(tour, r, 12.0, 0.84, 0.955, 0.009) * 1.3;
          // Un anneau de quantièmes tourne lentement en dedans.
          trait += graduation(tour + temps * 0.012, r, 24.0, 0.32, 0.36, 0.004) * 0.7;
          float aiguilles = aiguille(vLieu, 1.0 + temps * 0.05, 0.50, 0.020) + aiguille(vLieu, -0.6 + temps * 0.42, 0.76, 0.013) + aiguille(vLieu, floor(temps * 3.0) * 0.105, 0.86, 0.004) * 0.8;
          trait += min(1.0, aiguilles) * 1.7 + (1.0 - smoothstep(0.022, 0.034, r)) * 1.6;
          // Le temps qu'il lui reste : la couronne se vide.
          float passe = fract(0.5 - tour + 0.5);
          float couronne = smoothstep(0.80, 0.81, r) * (1.0 - smoothstep(0.835, 0.845, r)) * step(passe, reste) * 0.75;
          float fond = 0.055 + 0.075 * smoothstep(0.3, 1.0, r);
          float total = trait + couronne;
          gl_FragColor = vec4(mix(couleur, vec3(1.0), 0.3 * min(trait, 1.0)) * (total * 0.95 + fond), min(0.6, total * 0.42 + fond * 1.4)) * force * auBord(vX, bords);
        }`,
      ...REGLAGES, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    // La limite de la zone, vue par la tranche : plus vive en bas, elle se perd en montant.
    const paroi = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying float vFace; varying vec3 vN; void main() { vec4 vue = modelViewMatrix * vec4(position, 1.0); vN = normal; vFace = abs(dot(normalize(normalMatrix * normal), normalize(vue.xyz))); gl_Position = projectionMatrix * vue; }',
      fragmentShader: `
        uniform vec3 couleur; uniform float force; uniform float temps; varying float vFace; varying vec3 vN;
        void main() {
          float bord = pow(1.0 - vFace, 7.0);
          float cran = 0.75 + 0.25 * step(0.5, fract(atan(vN.y, vN.x) * 9.5493 + temps * 0.4));
          float a = bord * cran * 0.85 + pow(1.0 - vFace, 2.5) * 0.05;
          gl_FragColor = vec4(couleur * a, a * 0.25) * force;
        }`,
      ...REGLAGES, side: THREE.FrontSide,
    }));
    const objet = new THREE.Group();
    objet.add(cadran, paroi);
    super(objet, 3);
    Object.assign(this, { uniforms, cadran, paroi });
    paroi.renderOrder = 7;
  }

  // (x, y) : le milieu de la zone ; `sol` : hauteur où poser le cadran, ou rien ; `plat` : écrasé vers la caméra ; `ouvert` : de 0 à 1.
  poser({ x, y, rayon, sol = null, plat = 1, bords = PARTOUT, ouvert = 1, reste = 1, force = 1 }, h) {
    this.objet.visible = force > 0.01 && ouvert > 0.01;
    if (!this.objet.visible) return;
    const { uniforms, cadran, paroi } = this;
    uniforms.temps.value += h;
    uniforms.force.value = force;
    uniforms.reste.value = reste;
    uniforms.bords.value = bords;
    this.objet.position.set(x, y, 0);
    paroi.scale.setScalar(rayon * ouvert);
    cadran.visible = sol !== null;
    if (!cadran.visible) return;
    // Au sol, la zone n'est pas plus large que là où elle le coupe.
    const large = Math.sqrt(Math.max(0.2, rayon ** 2 - (y - sol) ** 2)) * ouvert;
    cadran.position.y = sol - y + 0.02;
    cadran.scale.set(large, 1, large * plat);
  }
}
