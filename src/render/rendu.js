// Image finale : la scène est dessinée en lumière réelle (sans limite de blanc), puis reçoit un halo
// autour des sources vives, une courbe de film, un étalonnage par arène et un léger grain.
// La finesse s'adapte à la machine pour garder un jeu fluide.
import * as THREE from 'three';
import { ecran } from '../ecran.js';
import { finesse } from './matiere.js';

// `pixels` : surface maximale dessinée ; `textures` : côté maximal des images (0 : taille d'origine).
const NIVEAUX = {
  basse: { nom: 'basse', pixels: 0.95e6, ratio: 1, lissage: 0, ombre: 1024, halo: 0, textures: { persos: 1024, decors: 1024 }, particules: 0.45 },
  moyenne: { nom: 'moyenne', pixels: 2.1e6, ratio: 1.25, lissage: 4, ombre: 1536, halo: 4, textures: { persos: 1024, decors: 0 }, particules: 0.7 },
  haute: { nom: 'haute', pixels: 3.7e6, ratio: 2, lissage: 4, ombre: 2048, halo: 5, textures: { persos: 0, decors: 0 }, particules: 1 },
};
export const QUALITES = [['auto', 'Automatique'], ['basse', 'Basse'], ['moyenne', 'Moyenne'], ['haute', 'Haute']];
const ECHELLE_MIN = 0.6;
// Un téléphone ferme sans prévenir une page qui prend trop de mémoire : ses images sont limitées à toutes les qualités.
const TEXTURES_LEGERES = { persos: 1536, decors: 1536, lointain: 2048 };

const SOMMETS = 'attribute vec3 position;\nvarying vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const passe = (uniforms, fragmentShader, options) => new THREE.RawShaderMaterial({
  uniforms, vertexShader: SOMMETS, fragmentShader: `precision highp float;\nvarying vec2 vUv;\n${fragmentShader}`, depthTest: false, depthWrite: false, ...options,
});

// Un pixel mal calculé (« NaN ») deviendrait une grande tache en passant dans le halo : on l'éteint.
const NET = 'vec3 net(vec3 c) { return c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 ? min(c, vec3(30.0)) : vec3(0.0); }';

// Réduction de moitié sur 13 points : pas de scintillement, même autour d'une étincelle.
const REDUIRE = `
uniform sampler2D carte; uniform vec2 pas; uniform float seuil;
${NET}
vec3 lire(float x, float y) {
  vec3 c = net(texture2D(carte, vUv + vec2(x, y) * pas).rgb);
  float fort = max(c.r, max(c.g, c.b));
  float genou = clamp(fort - seuil + 0.4, 0.0, 0.8);
  return seuil > 0.0 ? c * max(genou * genou / 1.6, fort - seuil) / max(fort, 1e-4) / (1.0 + fort * 0.06) : c;
}
void main() {
  vec3 c = lire(0.0, 0.0) * 0.125;
  c += (lire(-1.0, 1.0) + lire(1.0, 1.0) + lire(-1.0, -1.0) + lire(1.0, -1.0)) * 0.125;
  c += (lire(0.0, 2.0) + lire(-2.0, 0.0) + lire(2.0, 0.0) + lire(0.0, -2.0)) * 0.0625;
  c += (lire(-2.0, 2.0) + lire(2.0, 2.0) + lire(-2.0, -2.0) + lire(2.0, -2.0)) * 0.03125;
  gl_FragColor = vec4(c, 1.0);
}`;

const AGRANDIR = `
uniform sampler2D carte; uniform vec2 pas; uniform float force;
vec3 lire(float x, float y) { return texture2D(carte, vUv + vec2(x, y) * pas).rgb; }
void main() {
  vec3 c = lire(0.0, 0.0) * 4.0 + (lire(1.0, 0.0) + lire(-1.0, 0.0) + lire(0.0, 1.0) + lire(0.0, -1.0)) * 2.0;
  c += lire(1.0, 1.0) + lire(-1.0, 1.0) + lire(1.0, -1.0) + lire(-1.0, -1.0);
  gl_FragColor = vec4(c / 16.0 * force, 1.0);
}`;

// L'image devient un vieux tirage : noir et blanc chaud, papier jauni, griffures, et une marge claire tout autour.
// `photo` : part, éclair du flash, et de quoi rendre chaque tirage différent.
const TIRAGE = `
float hasard(float n) { return fract(sin(n * 91.345 + photo.z) * 47453.5453); }
vec3 tirage(vec3 c, float grain) {
  float gris = dot(c, vec3(0.02, 0.62, 0.36)); // les vieilles pellicules ne voyaient presque pas le rouge
  gris = clamp(mix(gris, gris * gris * (3.0 - 2.0 * gris), 0.8) * 1.12 + grain * 0.07, 0.0, 1.0);
  vec2 centre = (vUv - 0.5) * vec2(aspect, 1.0);
  vec2 demi = vec2(aspect, 1.0) * 0.5 - 0.034;
  // Quelques griffures presque droites, et des taches pâles.
  for (int i = 0; i < 5; i++) {
    float n = float(i);
    float x = (hasard(n) - 0.5) * aspect + 0.02 * sin(vUv.y * (3.0 + 5.0 * hasard(n + 7.0)) + n);
    float griffe = smoothstep(0.0, 0.1, vUv.y - hasard(n + 3.0) * 0.7) * (1.0 - smoothstep(0.0, 0.2, vUv.y - 0.25 - hasard(n + 5.0) * 0.8));
    gris += 0.30 * griffe * (1.0 - smoothstep(0.0, 0.0014, abs(centre.x - x)));
  }
  gris = mix(gris, 0.62, 0.22 * smoothstep(0.25, 0.9, dot(centre, centre) * 1.1)); // les bords ont pâli
  vec3 papier = mix(vec3(0.095, 0.070, 0.052), vec3(0.965, 0.905, 0.780), clamp(gris, 0.0, 1.0));
  float ondule = 0.0025 * sin(vUv.x * 71.0 + photo.z) + 0.002 * sin(vUv.y * 53.0 + photo.z * 2.0);
  vec2 hors = abs(centre) - demi;
  float marge = smoothstep(-0.0015, 0.0015, max(hors.x, hors.y) + ondule);
  papier = mix(papier, vec3(0.93, 0.89, 0.79) + grain * 0.05, marge);
  return mix(c, papier, photo.x) + photo.y;
}`;

const FINIR = `
uniform sampler2D carte; uniform sampler2D halo;
uniform float forceHalo; uniform float retenue; uniform float saturation; uniform float contraste; uniform float vignette; uniform float temps; uniform float aspect;
uniform vec3 ombres; uniform vec3 moyens; uniform vec3 clartes; uniform vec3 choc; uniform vec4 ondes[3]; uniform vec4 lentilles[3]; uniform vec4 bulles[3]; uniform vec3 photo;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
${TIRAGE}
void main() {
  vec3 c;
  // Ondes de choc : un anneau d'air qui dévie ce que l'on voit au travers.
  vec2 uv = vUv;
  for (int i = 0; i < 3; i++) {
    if (ondes[i].w <= 0.0) continue;
    vec2 d = (vUv - ondes[i].xy) * vec2(aspect, 1.0);
    float r = length(d);
    float k = (r - ondes[i].z) / (0.012 + ondes[i].z * 0.24);
    uv -= d / max(r, 1e-4) * exp(-k * k) * ondes[i].w * vec2(1.0 / aspect, 1.0);
  }
  // Trous noirs : la lumière du décor se courbe autour d'eux. Rien n'est dévié sur le disque lui-même, et rien n'est montré deux fois.
  for (int i = 0; i < 3; i++) {
    if (lentilles[i].w <= 0.0) continue;
    vec2 d = (vUv - lentilles[i].xy) * vec2(aspect, 1.0);
    float r = length(d), bord = lentilles[i].z;
    float loin = r / bord;
    if (loin <= 1.0 || loin > 5.0) continue;
    // Au bord, un grand morceau de décor est serré dans un mince croissant ; l'effet s'éteint peu à peu.
    float dehors = (loin - 1.0) / 4.0;
    uv -= d / r * bord * lentilles[i].w * 1.5 * dehors * pow(1.0 - dehors, 3.0) * 2.4 * vec2(1.0 / aspect, 1.0);
  }
  // Loupes et puits : à l'intérieur d'un cercle, l'image grossit (force > 0) ou se pince (force < 0), sans jamais se replier sur elle-même.
  for (int i = 0; i < 3; i++) {
    if (bulles[i].w == 0.0) continue;
    vec2 d = (vUv - bulles[i].xy) * vec2(aspect, 1.0);
    float k = 1.0 - dot(d, d) / (bulles[i].z * bulles[i].z);
    if (k > 0.0) uv -= d * bulles[i].w * k * k * vec2(1.0 / aspect, 1.0);
  }
  if (choc.z > 0.002) {
    // Choc violent : l'image file vers le point d'impact et ses couleurs se séparent un instant.
    vec2 vers = (choc.xy - uv) * choc.z;
    c = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float t = float(i) / 5.0;
      vec2 u = uv + vers * t * 0.042; // à peine : les corps doivent rester lisibles
      c += vec3(texture2D(carte, u + vers * 0.012).r, texture2D(carte, u).g, texture2D(carte, u - vers * 0.012).b);
    }
    c /= 6.0;
  } else c = texture2D(carte, uv).rgb;
  // Le halo est borné : il entoure les sources vives sans jamais recouvrir ce qui est à côté. À l'image d'un impact
  // (retenue), il se fait plus petit encore : on doit voir qui frappe qui.
  vec3 lueur = texture2D(halo, vUv).rgb * forceHalo;
  c += lueur / (1.0 + max(lueur.r, max(lueur.g, lueur.b)) * (0.22 + 1.5 * retenue));
  vec2 bord = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.35), 1.0);
  c *= 1.0 - vignette * smoothstep(0.12, 0.95, dot(bord, bord) * 2.0);
  c = ACESFilmicToneMapping(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Les couleurs ternes s'avivent, les vives ne bougent presque pas : les teintes des joueurs restent justes dans toutes les arènes.
  float vif = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(l), c, 1.0 + (saturation - 1.0) * (1.0 - 0.75 * vif));
  c *= mix(ombres, clartes, smoothstep(0.0, 0.75, l)) * mix(vec3(1.0), moyens, clamp(4.0 * l * (1.0 - l), 0.0, 1.0));
  c = sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), 1.0)).rgb;
  c = mix(c, c * c * (3.0 - 2.0 * c), contraste);
  float grain = fract(sin(dot(gl_FragCoord.xy + fract(temps) * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  if (photo.x > 0.0) c = tirage(c, grain);
  gl_FragColor = vec4(c + grain * (0.010 + 0.014 * (1.0 - l)), 1.0);
}`;

const NEUTRE = { exposition: 1, saturation: 1, contraste: 0.2, vignette: 0.3, halo: 0.5, ombres: [1, 1, 1], moyens: [1, 1, 1], clartes: [1, 1, 1] };

// Libère ce qu'une scène a créé pour elle seule ; modèles et textures partagés restent en mémoire.
export function liberer(scene) {
  scene.traverse((o) => {
    if (!o.userData.partage && !o.isSkinnedMesh) {
      o.geometry?.dispose();
      o.material?.dispose();
    }
    o.shadow?.dispose();
  });
}

// Premier choix avant toute mesure : d'après la puce graphique et l'écran.
function deviner(gl) {
  const infos = gl.getExtension('WEBGL_debug_renderer_info');
  const puce = String(gl.getParameter(infos ? infos.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|basic render|software/i.test(puce)) return 'basse';
  if (/mali|adreno|powervr|videocore/i.test(puce) || window.matchMedia?.('(pointer: coarse)').matches) return 'moyenne';
  if (/intel/i.test(puce) && !/arc/i.test(puce)) return 'moyenne';
  return 'haute';
}

export class Rendu {
  constructor(parent, reglages) {
    this.reglages = reglages;
    this.leger = Boolean(window.matchMedia?.('(pointer: coarse)').matches); // téléphone ou tablette
    const moteur = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.moteur = moteur;
    moteur.shadowMap.enabled = true;
    moteur.info.autoReset = false;
    this.domElement = moteur.domElement;
    parent.append(this.domElement);
    // Un appareil modeste peut refuser le tampon de nombres à virgule : on revient alors à 8 bits.
    this.type = moteur.extensions.has('EXT_color_buffer_float') || moteur.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
    this.quad.frustumCulled = false;
    this.plan = new THREE.Camera();
    this.noir = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    this.noir.needsUpdate = true;
    this.reduire = passe({ carte: { value: null }, pas: { value: new THREE.Vector2() }, seuil: { value: 0 } }, REDUIRE);
    this.agrandir = passe({ carte: { value: null }, pas: { value: new THREE.Vector2() }, force: { value: 1 } }, AGRANDIR, { blending: THREE.AdditiveBlending, transparent: true });
    this.finir = passe({
      carte: { value: null }, halo: { value: null }, toneMappingExposure: { value: 1 }, forceHalo: { value: 0 }, saturation: { value: 1 }, contraste: { value: 0 },
      vignette: { value: 0 }, temps: { value: 0 }, aspect: { value: 1 }, ombres: { value: new THREE.Vector3(1, 1, 1) }, moyens: { value: new THREE.Vector3(1, 1, 1) }, retenue: { value: 0 }, clartes: { value: new THREE.Vector3(1, 1, 1) },
      choc: { value: new THREE.Vector3() }, ondes: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },
      lentilles: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) }, bulles: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },
      photo: { value: new THREE.Vector3() },
    }, FINIR);
    this.ondes = Array.from({ length: 3 }, () => ({ lieu: new THREE.Vector3(), age: 1, duree: 1, force: 0, rayon: 0 }));
    this.lieuChoc = new THREE.Vector3();
    this.etages = [];
    this.etalonner();

    this.devine = deviner(moteur.getContext());
    this.echelle = 1; // finesse dynamique, de 0,6 à 1
    this.plafond = 1;
    this.duree = 1 / 60; // durée moyenne d'une image
    this.attente = 3;
    this.changerQualite();
  }

  // Côté maximal des images à charger (0 : taille d'origine).
  get textures() {
    const voulues = { lointain: 0, ...this.niveau.textures };
    if (!this.leger) return voulues;
    return Object.fromEntries(Object.entries(TEXTURES_LEGERES).map(([cle, max]) => [cle, Math.min(voulues[cle] || max, max)]));
  }

  // iOS peut reprendre la carte graphique à une page restée en arrière-plan, puis la lui rendre : tout ce qu'elle contenait est perdu.
  surveiller(perte, retour) {
    this.domElement.addEventListener('webglcontextlost', perte);
    this.domElement.addEventListener('webglcontextrestored', retour);
  }

  // À appeler quand le réglage « Qualité graphique » change.
  changerQualite() {
    const { qualite = 'auto' } = this.reglages;
    this.niveau = NIVEAUX[qualite === 'auto' ? this.devine : qualite] ?? NIVEAUX.moyenne;
    finesse.vernis = !this.leger && this.niveau !== NIVEAUX.basse; // pris en compte au prochain combat
    this.echelle = 1;
    this.plafond = 1;
    this.redimensionner();
  }

  redimensionner() {
    const { largeur: l, hauteur: h } = ecran;
    const { niveau, moteur } = this;
    this.taille = [l, h];
    const ratio = Math.min(window.devicePixelRatio, niveau.ratio, Math.sqrt(niveau.pixels / (l * h)));
    moteur.setPixelRatio(ratio);
    moteur.setSize(l, h);
    this.finir.uniforms.aspect.value = l / h;
    const [x, y] = [l, h].map((v) => Math.max(2, Math.round(v * ratio * this.echelle)));
    this.cible?.dispose();
    for (const e of this.etages) e.dispose();
    this.cible = new THREE.WebGLRenderTarget(x, y, { type: this.type, samples: niveau.lissage });
    this.etages = Array.from({ length: niveau.halo }, (_, i) => (
      new THREE.WebGLRenderTarget(Math.max(2, x >> (i + 1)), Math.max(2, y >> (i + 1)), { type: this.type, depthBuffer: false })
    ));
  }

  // Couleurs propres à une arène ; sans argument, réglage neutre.
  etalonner(reglage = {}) {
    const r = { ...NEUTRE, ...reglage };
    const { uniforms: u } = this.finir;
    u.toneMappingExposure.value = r.exposition;
    for (const cle of ['saturation', 'contraste', 'vignette']) u[cle].value = r[cle];
    u.forceHalo.value = r.halo;
    u.ombres.value.fromArray(r.ombres);
    u.moyens.value.fromArray(r.moyens);
    u.retenue.value = 0;
    u.clartes.value.fromArray(r.clartes);
  }

  // Coup décisif au point (x, y) du monde : l'image entière accuse le choc.
  choc(x, y, force) {
    const { value } = this.finir.uniforms.choc;
    if (force < value.z) return;
    value.z = force;
    this.lieuChoc.set(x, y, 0);
  }

  // Un coup vient de porter : le halo se retient un instant. `force` : de 0 à 1.
  retenir(force) {
    const { retenue } = this.finir.uniforms;
    retenue.value = Math.max(retenue.value, force);
  }

  // Onde de choc qui s'étend jusqu'à `rayon` mètres et déforme l'air. `force` : de 0 à 1.
  onde(x, y, force, rayon, duree) {
    const place = this.ondes.reduce((a, b) => (a.age / a.duree > b.age / b.duree ? a : b));
    place.lieu.set(x, y, 0);
    Object.assign(place, { age: 0, force, rayon, duree });
  }

  // L'image devient une photographie ancienne. `part` et `flash` : de 0 à 1.
  tirer(part, flash) {
    const { value } = this.finir.uniforms.photo;
    if (part > 0 && value.x === 0) value.z = Math.random() * 50;
    value.x = part;
    value.y = flash;
  }

  // Place les déformations dans l'image, d'après la caméra du moment.
  situer(camera, dt, trous, bulles) {
    const { choc, ondes, lentilles, bulles: loupes } = this.finir.uniforms;
    const point = new THREE.Vector3();
    const demi = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    this.ondes.forEach((o, i) => {
      o.age += dt;
      const t = o.age / o.duree;
      if (t >= 1) {
        ondes.value[i].w = 0;
        return;
      }
      const loin = -point.copy(o.lieu).applyMatrix4(camera.matrixWorldInverse).z;
      point.copy(o.lieu).project(camera);
      const ouvert = 1 - (1 - t) ** 3;
      ondes.value[i].set(point.x / 2 + 0.5, point.y / 2 + 0.5, (o.rayon * ouvert) / (2 * demi * Math.max(loin, 0.1)), 0.032 * o.force * (1 - t) ** 1.5);
    });
    const placer = (places, liste, taille) => places.forEach((l, i) => {
      l.w = 0;
      if (!liste[i]) return;
      const loin = -point.copy(liste[i]).applyMatrix4(camera.matrixWorldInverse).z;
      point.copy(liste[i]).project(camera);
      l.set(point.x / 2 + 0.5, point.y / 2 + 0.5, (liste[i].rayon * taille) / (2 * demi * Math.max(loin, 0.1)), liste[i].force);
    });
    placer(lentilles.value, trous.toSorted((a, b) => b.rayon - a.rayon), 0.72);
    placer(loupes.value, bulles.toSorted((a, b) => Math.abs(b.force * b.rayon) - Math.abs(a.force * a.rayon)), 1);
    if (choc.value.z > 0) {
      point.copy(this.lieuChoc).project(camera);
      choc.value.x = point.x / 2 + 0.5;
      choc.value.y = point.y / 2 + 0.5;
      choc.value.z = dt > 0 ? choc.value.z * Math.exp(-dt * 9) : choc.value.z;
      if (choc.value.z < 0.002) choc.value.z = 0;
    }
  }

  dessiner(materiau, cible) {
    this.quad.material = materiau;
    this.moteur.setRenderTarget(cible);
    this.moteur.render(this.quad, this.plan);
  }

  // `dt` : durée réelle de cette image, en secondes (0 en pause) ; `vues` : les combattants à l'écran ;
  // `trous` : les trous noirs lancés dans l'arène (trous.js), en plus de ceux que tiennent les combattants ; `bulles` : ce qui
  // grossit ou pince l'image (lumiere.js, phenomenes.js), { x, y, z, rayon, force }.
  render(scene, camera, dt = 0, vues = [], { trous = [], bulles = [] } = {}) {
    if (this.moteur.getContext().isContextLost()) return;
    if (this.taille[0] !== ecran.largeur || this.taille[1] !== ecran.hauteur) this.redimensionner();
    const { moteur, etages, reduire, agrandir, finir, cible } = this;
    moteur.info.reset();
    for (const { aura } of vues) aura?.dessiner(moteur, camera);
    moteur.setRenderTarget(cible);
    moteur.clear();
    moteur.render(scene, camera);
    moteur.autoClear = false;
    let source = cible;
    etages.forEach((etage, i) => {
      reduire.uniforms.carte.value = source.texture;
      reduire.uniforms.pas.value.set(1 / source.width, 1 / source.height);
      reduire.uniforms.seuil.value = i ? 0 : 1.15;
      this.dessiner(reduire, etage);
      source = etage;
    });
    for (let i = etages.length - 1; i > 0; i -= 1) {
      agrandir.uniforms.carte.value = etages[i].texture;
      agrandir.uniforms.pas.value.set(1 / etages[i].width, 1 / etages[i].height);
      agrandir.uniforms.force.value = 0.72;
      this.dessiner(agrandir, etages[i - 1]);
    }
    const { uniforms: u } = finir;
    u.carte.value = cible.texture;
    u.halo.value = etages.length ? etages[0].texture : this.noir;
    u.temps.value = (u.temps.value + dt) % 100;
    u.retenue.value *= Math.exp(-dt * 7);
    this.situer(camera, dt, [...trous, ...vues.flatMap((vue) => vue.lentilles ?? [])], [...bulles, ...vues.flatMap((vue) => vue.bulles ?? [])]);
    this.dessiner(finir, null);
    moteur.autoClear = true;
    this.mesurer(dt);
  }

  // En qualité automatique : dessine moins fin quand la machine peine, plus fin si elle a de la marge.
  mesurer(dt) {
    if ((this.reglages.qualite ?? 'auto') !== 'auto' || dt <= 0 || dt > 0.12) return;
    this.duree += (dt - this.duree) * 0.04;
    this.attente -= dt;
    if (this.attente > 0) return;
    if (this.duree > 1 / 51) {
      if (this.echelle > ECHELLE_MIN + 0.01) {
        this.plafond = this.echelle - 0.05;
        this.echelle = Math.max(ECHELLE_MIN, this.echelle - 0.14);
      } else if (this.niveau !== NIVEAUX.basse) {
        this.niveau = this.niveau === NIVEAUX.haute ? NIVEAUX.moyenne : NIVEAUX.basse;
        this.devine = this.niveau.nom;
        this.echelle = 0.85;
        this.plafond = 1;
      } else return;
      this.attente = 1.6;
    } else if (this.duree < 1 / 58 && this.echelle < this.plafond - 0.04) {
      this.echelle = Math.min(this.plafond, this.echelle + 0.07);
      this.attente = 7;
    } else return;
    this.redimensionner();
  }

  // Éclairage d'ambiance et reflets à partir d'une vue à 360° (voir arene.js).
  environnement(texture) {
    const generateur = new THREE.PMREMGenerator(this.moteur);
    const cible = generateur.fromEquirectangular(texture);
    generateur.dispose();
    return cible;
  }

  // Prépare matières et textures avant le premier affichage : pas d'à-coup au début du combat.
  async preparer(scene, camera, vues = []) {
    const { moteur } = this;
    for (const { aura } of vues) aura?.dessiner(moteur, camera, true);
    moteur.setRenderTarget(this.cible);
    try {
      await moteur.compileAsync(scene, camera);
    } catch {
      // Sans compilation à l'avance, le premier affichage sera seulement un peu plus long.
    }
    scene.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (m) for (const v of Object.values(m)) if (v?.isTexture && v.image) moteur.initTexture(v);
      }
    });
  }

  effacer() {
    this.moteur.setRenderTarget(null);
    this.moteur.clear();
  }

  setAnimationLoop(boucle) {
    this.moteur.setAnimationLoop(boucle);
  }
}
