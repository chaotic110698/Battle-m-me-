// Particules calculées par la carte graphique : chacune ne reçoit qu'un départ, un élan et une durée ;
// le temps fait le reste (frottement, gravité, rebond). Créer cent étincelles ne coûte presque rien.
import * as THREE from 'three';
import { adresse, chargerTexture, rendre } from './ressources.js';

const PAS = 22; // nombres par particule
const CHAMPS = { depart: [4, 0], elan: [4, 4], forme: [4, 8], teinte: [4, 12], regle: [4, 16], etire: [2, 20] };
const FICHIERS = { eclats: 'effets/eclats.webp', fumee: 'effets/fumee.webp', feu: 'effets/feu.webp' };

// Cases de la planche d'éclats.
export const ECLAT = { halo: 0, etoile: 1, gerbe: 2, croix: 3, anneau: 4, souffle: 5, trait: 6, felure: 7, braise: -1, etincelle: -2 };

const images = {};
export async function chargerEffets() {
  await Promise.all(Object.entries(FICHIERS).map(async ([nom, fichier]) => {
    if (!images[nom] && adresse(fichier)) images[nom] = await chargerTexture(fichier, { couleur: nom === 'eclats' });
  }));
}

export function oublierEffets() {
  rendre(images);
  for (const nom of Object.keys(images)) delete images[nom];
}

const couleurs = new Map();
// Couleur en lumière réelle, gardée d'un appel à l'autre.
export function teinte(hexa) {
  if (!couleurs.has(hexa)) couleurs.set(hexa, new THREE.Color(hexa));
  return couleurs.get(hexa);
}

// Trajet commun aux particules et aux débris : vitesse freinée, gravité, rebond amorti sur le sol.
const TRAJET = `
  uniform float temps;
  vec3 trajet(vec3 lieu, vec3 v0, float t, float g, float frein, float sol, out vec3 v) {
    float k = max(frein, 0.02);
    float e = exp(-k * t);
    float f = (1.0 - e) / k;
    v = vec3(v0.x * e, (v0.y + g / k) * e - g / k, v0.z * e);
    vec3 p = lieu + vec3(v0.x * f, v0.y * f + g / k * (f - t), v0.z * f);
    if (p.y < sol) {
      p.y = sol + (sol - p.y) * 0.32;
      v.y *= -0.32;
    }
    return p;
  }`;

// `flat` : la même valeur sur toute la particule. Interpolée, une image « 4 » deviendrait 3,9999 par endroits,
// et ces pixels seraient lus dans la case voisine de la planche.
const VARIABLES = 'varying vec2 vCoin; flat varying vec2 vAxe; flat varying vec4 vTeinte; flat varying float vVie; flat varying float vImage; flat varying vec3 vLieu;';

const SOMMETS = `
  attribute vec4 depart; attribute vec4 elan; attribute vec4 forme; attribute vec4 teinte; attribute vec4 regle; attribute vec2 etire;
  ${VARIABLES}
  ${TRAJET}
  void main() {
    float t = temps - depart.w;
    vVie = t / elan.w;
    if (vVie < 0.0 || vVie >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 v;
    vec3 p = trajet(depart.xyz, elan.xyz, t, regle.x, regle.y, regle.z, v);
    vec4 vue = viewMatrix * vec4(p, 1.0);
    float taille = max(0.0, forme.x + forme.y * t);
    float longueur = taille;
    vAxe = vec2(cos(forme.z + forme.w * t), sin(forme.z + forme.w * t));
    if (etire.x > 0.0) {
      // Étirée le long de sa course, comme sur une photo prise en mouvement.
      vec2 course = (viewMatrix * vec4(v, 0.0)).xy;
      float rapide = length(course);
      if (rapide > 0.001) vAxe = course / rapide;
      longueur += rapide * etire.x;
    }
    vCoin = position.xy;
    vue.xy += vAxe * position.x * longueur + vec2(-vAxe.y, vAxe.x) * position.y * taille * etire.y;
    gl_Position = projectionMatrix * vue;
    vTeinte = teinte;
    vImage = regle.w;
    vLieu = p;
  }`;

const EN_TETE = `uniform sampler2D carte;\n${VARIABLES}\n`
  + 'vec2 caseDe(float n, vec2 grille) { return (vec2(mod(n, grille.x), floor(n / grille.x)) + vec2(0.5 + vCoin.x, 0.5 - vCoin.y)) / grille; }\n';

const DESSINS = {
  // Lumières : elles s'ajoutent à l'image.
  eclats: `
    void main() {
      vec3 c = vTeinte.rgb;
      float a;
      if (vImage < 0.0) {
        // Étincelle : tête vive, queue effilée. Une braise refroidit vers le rouge.
        float u = vCoin.x + 0.5;
        float large = smoothstep(0.0, 0.85, u);
        float w = abs(vCoin.y) * 2.0 / max(0.08, large);
        a = large * (1.0 - smoothstep(0.92, 1.0, u)) * exp(-w * w * 2.6) * (1.0 - vVie * vVie);
        if (vImage > -1.5) c *= mix(vec3(1.0), vec3(1.0, 0.34, 0.09), smoothstep(0.1, 0.9, vVie));
      } else a = texture2D(carte, caseDe(vImage, vec2(4.0, 2.0))).r * pow(1.0 - vVie, 1.3);
      gl_FragColor = vec4(c * a * vTeinte.a, 0.0);
    }`,
  // Fumée et poussière : éclairées par le soleil de l'arène et par le dernier éclat.
  fumee: `
    uniform vec3 soleil; uniform vec3 versSoleil; uniform vec3 ambiance; uniform vec3 lieuEclair; uniform vec3 eclair;
    float recue(vec3 l, vec3 vers) {
      vec2 d = vec2(dot(vers.xy, vAxe), dot(vers.xy, vec2(-vAxe.y, vAxe.x)));
      return l.r * max(-d.x, 0.0) + l.b * max(d.x, 0.0) + l.g * max(d.y, 0.0) + dot(l, vec3(0.333)) * (0.35 * max(-d.y, 0.0) + 0.45 * abs(vers.z));
    }
    void main() {
      vec4 s = texture2D(carte, caseDe(vImage, vec2(4.0, 2.0)));
      // Bords fondus et relief adouci : sans cela, une petite bouffée ressemble à un caillou.
      float densite = s.a * (1.0 - 0.8 * smoothstep(0.1, 0.5, length(vCoin)));
      vec3 l = mix(vec3(dot(s.rgb, vec3(0.333))), s.rgb, 0.6) * 1.5;
      vec3 vers = lieuEclair - vLieu;
      float loin = dot(vers, vers);
      vec3 c = vTeinte.rgb * (soleil * recue(l, versSoleil) + ambiance * (0.45 + 0.55 * dot(l, vec3(0.333))) + eclair * recue(l, vers / sqrt(loin + 0.01)) / (loin + 0.6));
      // Elle se déchire en vieillissant plutôt que de pâlir d'un bloc.
      float a = smoothstep(vVie * 0.45, vVie * 0.45 + 0.8, densite) * vTeinte.a * smoothstep(0.0, 0.07, vVie) * (1.0 - vVie * vVie);
      gl_FragColor = vec4(c * a, a);
    }`,
  // Boule de feu : seize images fondues entre elles.
  feu: `
    uniform vec3 soleil; uniform vec3 ambiance;
    void main() {
      float f = vVie * 15.0;
      vec4 s = mix(texture2D(carte, caseDe(floor(f), vec2(4.0))), texture2D(carte, caseDe(min(floor(f) + 1.0, 15.0), vec2(4.0))), fract(f));
      // Là où l'image est transparente, sa couleur ne veut rien dire (elle est inventée par la compression).
      float h = s.r * smoothstep(0.02, 0.3, s.a);
      vec3 c = mix(vec3(0.7, 0.05, 0.01), vec3(1.0, 0.33, 0.05), smoothstep(0.05, 0.45, h));
      c = mix(c, vec3(1.0, 0.82, 0.45), smoothstep(0.45, 0.95, h)) * h * h * 12.0;
      gl_FragColor = vec4((c * vTeinte.rgb + vec3(0.13, 0.12, 0.12) * (soleil * s.g + ambiance) * s.a) * vTeinte.a, s.a * vTeinte.a);
    }`,
};

export class Nuee {
  // `genre` : eclats, fumee ou feu. `lumieres` : uniforms partagés (soleil, ambiance, dernier éclat).
  constructor(genre, capacite, heure, lumieres) {
    this.capacite = capacite;
    this.suivante = 0;
    this.heure = heure;
    const geometrie = new THREE.InstancedBufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geometrie.setIndex([0, 1, 2, 0, 2, 3]);
    geometrie.instanceCount = capacite;
    this.donnees = new Float32Array(capacite * PAS);
    for (let i = 0; i < capacite; i += 1) this.donnees.set([-1000, 0, 0, 0, 0.001], i * PAS + 3);
    this.tampon = new THREE.InstancedInterleavedBuffer(this.donnees, PAS, 1).setUsage(THREE.DynamicDrawUsage);
    for (const [nom, [n, decalage]] of Object.entries(CHAMPS)) geometrie.setAttribute(nom, new THREE.InterleavedBufferAttribute(this.tampon, n, decalage));
    const materiau = new THREE.ShaderMaterial({
      uniforms: { carte: { value: images[genre] ?? null }, temps: heure, ...lumieres },
      vertexShader: SOMMETS, fragmentShader: EN_TETE + DESSINS[genre],
      transparent: true, premultipliedAlpha: true, depthWrite: false,
    });
    this.maille = new THREE.Mesh(geometrie, materiau);
    this.maille.frustumCulled = false;
    this.maille.renderOrder = { fumee: 7, feu: 8, eclats: 9 }[genre];
  }

  // `file` : allongement par m/s (étincelles). `plat` : hauteur / largeur. `retard` : secondes avant d'apparaître.
  poser({
    x, y, z = 0, vx = 0, vy = 0, vz = 0, duree = 0.3, taille = 0.3, grossit = 0, angle = 0, tourne = 0,
    couleur = 0xffffff, force = 1, opacite = 1, gravite = 0, frein = 0, sol = -100, image = 0, file = 0, plat = 1, retard = 0,
  }) {
    const { r, g, b } = teinte(couleur);
    const place = this.suivante * PAS;
    this.donnees.set([
      x, y, z, this.heure.value + retard, vx, vy, vz, duree, taille, grossit, angle, tourne,
      r * force, g * force, b * force, opacite, gravite, frein, sol, image, file, plat,
    ], place);
    this.tampon.addUpdateRange(place, PAS);
    this.tampon.needsUpdate = true;
    this.suivante = (this.suivante + 1) % this.capacite;
  }

  detruire() {
    this.maille.geometry.dispose();
    this.maille.material.dispose();
  }
}

// Tampon où chaque objet occupe `pas` nombres ; quand il est plein, le plus ancien est remplacé.
class Tampon {
  constructor(geometrie, capacite, champs, heure) {
    this.pas = champs.length * 4;
    this.capacite = capacite;
    this.suivant = 0;
    this.heure = heure;
    this.donnees = new Float32Array(capacite * this.pas);
    for (let i = 0; i < capacite; i += 1) this.donnees[i * this.pas + 3] = -1000; // né il y a longtemps : invisible
    this.tampon = new THREE.InstancedInterleavedBuffer(this.donnees, this.pas, 1).setUsage(THREE.DynamicDrawUsage);
    champs.forEach((nom, i) => geometrie.setAttribute(nom, new THREE.InterleavedBufferAttribute(this.tampon, 4, i * 4)));
    geometrie.instanceCount = capacite;
  }

  ajouter(valeurs) {
    const place = this.suivant * this.pas;
    this.donnees.set(valeurs, place);
    this.tampon.addUpdateRange(place, this.pas);
    this.tampon.needsUpdate = true;
    this.suivant = (this.suivant + 1) % this.capacite;
  }
}

// Où et quand un débris rencontre le sol, calculé une fois au départ : la carte graphique s'en sert pour le faire rebondir et se
// poser. `solSous(x, y)` : hauteur du sol sous un point. Renvoie { t, y, rebond }, ou `null` s'il tombe dans le vide.
const REBOND = 0.34;
export function chuter({ x, y, vx, vy, gravite = 24, frein = 0.6, duree, taille, plat = 0.8 }, solSous) {
  const k = Math.max(frein, 0.02);
  const place = (t) => {
    const f = (1 - Math.exp(-k * t)) / k;
    return [x + vx * f, y + vy * f + (gravite / k) * (f - t)];
  };
  const marge = Math.max(0.01, taille * 0.3 * Math.min(1, plat));
  let avant = y;
  for (let t = 1 / 40; t < duree; t += 1 / 40) {
    const [ici, haut] = place(t);
    const sol = solSous(ici, avant) + marge;
    if (haut < avant && haut <= sol) {
      const instant = t - (1 / 40) * Math.min(1, (sol - haut) / (avant - haut));
      const e = Math.exp(-k * instant);
      return { t: instant, y: sol, rebond: Math.max(0, gravite / k - (vy + gravite / k) * e) * REBOND };
    }
    avant = haut;
  }
  return null;
}

// Éclats de pierre, lambeaux, gouttes : de vrais petits volumes éclairés, qui tournent et tombent.
export class Debris {
  constructor(capacite, heure) {
    const brut = new THREE.IcosahedronGeometry(0.5, 0);
    const p = brut.attributes.position;
    // Un caillou anguleux plutôt qu'une bille : chaque sommet est décalé selon sa place.
    for (let i = 0; i < p.count; i += 1) {
      const s = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7) * 43758.5;
      const r = 0.72 + 0.5 * (s - Math.floor(s));
      p.setXYZ(i, p.getX(i) * r * 1.25, p.getY(i) * r, p.getZ(i) * r);
    }
    const geometrie = new THREE.InstancedBufferGeometry();
    geometrie.setAttribute('position', p);
    this.objets = new Tampon(geometrie, capacite, ['depart', 'elan', 'tour', 'aspect', 'regle', 'chute'], heure);
    const materiau = new THREE.MeshStandardMaterial({ flatShading: true });
    materiau.onBeforeCompile = (shader) => {
      shader.uniforms.temps = heure;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 depart; attribute vec4 elan; attribute vec4 tour; attribute vec4 aspect; attribute vec4 regle; attribute vec4 chute;
          flat varying vec4 vAspect;
          ${TRAJET}
          vec3 tourner(vec3 q, vec3 axe, float a) { return q * cos(a) + cross(axe, q) * sin(a) + axe * dot(axe, q) * (1.0 - cos(a)); }`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
          float t = temps - depart.w;
          float vie = t / max(elan.w, 0.001);
          vec3 v;
          float reste = vie < 0.0 || vie >= 1.0 ? 0.0 : tour.w * (1.0 - smoothstep(regle.w, 1.0, vie));
          // chute : quand il touche le sol, sa hauteur, et la vitesse à laquelle il rebondit. Ensuite il glisse, ralentit et se pose.
          float vol = min(max(t, 0.0), chute.x);
          float apres = max(t - chute.x, 0.0);
          vec3 lieu = trajet(depart.xyz, elan.xyz, vol, regle.y, regle.z, -100.0, v);
          float glisse = (1.0 - exp(-5.0 * apres)) / 5.0;
          lieu.xz += v.xz * 0.5 * glisse;
          if (apres > 0.0) lieu.y = chute.y + max(0.0, (chute.z - 0.5 * regle.y * apres) * apres);
          vec3 transformed = lieu + tourner(position * vec3(1.0, regle.x, 1.0) * reste, normalize(tour.xyz), length(tour.xyz) * (min(vol, elan.w) + 0.6 * glisse));
          vAspect = aspect;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nflat varying vec4 vAspect;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vAspect.rgb;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAspect.a;');
    };
    this.maille = new THREE.Mesh(geometrie, materiau);
    this.maille.frustumCulled = false;
  }

  // `plat` : épaisseur (1 : caillou, 0,06 : lambeau) ; `rugosite` : 0,1 mouillé, 0,9 mat ; `efface` : part de sa vie où il commence à rapetisser.
  // `pose` : où il rencontre le sol, { t (secondes), y, rebond (m/s) } ; sans elle, il tombe sans fin.
  poser({ x, y, z = 0, vx = 0, vy = 0, vz = 0, taille, duree, couleur, plat = 0.8, rugosite = 0.92, gravite = 24, frein = 0.6, tournoie = 26, efface = 0.7, pose = null }) {
    const { r, g, b } = teinte(couleur);
    const a = () => (Math.random() - 0.5) * tournoie + 0.01;
    this.objets.ajouter([x, y, z, this.objets.heure.value, vx, vy, vz, duree, a(), a(), a(), taille, r, g, b, rugosite, plat, gravite, frein, efface, pose?.t ?? 1e4, pose?.y ?? 0, pose?.rebond ?? 0, 0]);
  }

  detruire() {
    this.maille.geometry.dispose();
    this.maille.material.dispose();
  }
}

// Taches au sol : elles s'étalent en tombant, brillent tant qu'elles sont fraîches, puis sèchent et s'effacent.
export class Taches {
  constructor(capacite, heure) {
    const geometrie = new THREE.InstancedBufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], 3));
    geometrie.setIndex([0, 1, 2, 0, 2, 3]);
    this.objets = new Tampon(geometrie, capacite, ['depart', 'aspect', 'forme'], heure);
    const materiau = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false });
    materiau.onBeforeCompile = (shader) => {
      shader.uniforms.temps = heure;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 depart; attribute vec4 aspect; attribute vec4 forme;
          uniform float temps;
          varying vec2 vCoin; flat varying vec4 vTache; flat varying float vGraine;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
          float age = temps - depart.w;
          float vie = age / max(forme.z, 0.001);
          float cote = vie < 0.0 || vie >= 1.0 ? 0.0 : aspect.w * (0.5 + 0.5 * smoothstep(0.0, 0.16, age));
          vec2 q = position.xz * vec2(forme.y, 1.0) * cote;
          vec3 transformed = depart.xyz + vec3(q.x * cos(forme.x) - q.y * sin(forme.x), 0.0, q.x * sin(forme.x) + q.y * cos(forme.x));
          vCoin = position.xz;
          vTache = vec4(aspect.rgb * (1.0 - 0.45 * vie), vie);
          vGraine = forme.w;`)
        // Un peu plus près de l'œil : le relief des dalles ne la recouvre pas.
        .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = projectionMatrix * vec4(mvPosition.xyz * 0.996, 1.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vCoin; flat varying vec4 vTache; flat varying float vGraine;')
        .replace('#include <color_fragment>', `
          // Une goutte écrasée et ses éclaboussures : quelques ronds qui se rejoignent.
          float champ = 0.0;
          for (int i = 0; i < 6; i++) {
            vec4 h = fract(sin(vec4(1.3, 7.1, 3.7, 9.2) * (vGraine * 61.0 + float(i) * 12.99)) * 43758.5);
            vec2 q = vCoin - (h.xy - 0.5) * (i == 0 ? 0.08 : 0.66);
            float r = i == 0 ? 0.19 : 0.03 + 0.09 * h.z * h.z;
            champ += r * r / max(dot(q, q), 1e-4);
          }
          champ *= smoothstep(0.5, 0.40, max(abs(vCoin.x), abs(vCoin.y)));
          float dedans = champ - 1.0;
          diffuseColor = vec4(vTache.rgb * (0.6 + 0.4 * smoothstep(0.0, 1.2, dedans)), smoothstep(0.0, fwidth(champ) + 0.05, dedans) * (1.0 - smoothstep(0.7, 1.0, vTache.w)) * 0.94);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.22, 0.75, smoothstep(0.0, 0.6, vTache.w));')
        // Vue de biais, elle ne prend pas la couleur du ciel.
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.3;');
    };
    this.maille = new THREE.Mesh(geometrie, materiau);
    this.maille.frustumCulled = false;
    this.maille.receiveShadow = true;
    this.maille.renderOrder = 2;
  }

  // `retard` : secondes avant qu'elle n'apparaisse, le temps que la goutte tombe.
  poser({ x, y, z, taille, couleur, retard = 0, duree = 14, allonge = 1, angle = 0 }) {
    const { r, g, b } = teinte(couleur);
    const nuance = 0.8 + Math.random() * 0.4;
    this.objets.ajouter([x, y, z, this.objets.heure.value + retard, r * nuance, g * nuance, b * nuance, taille, angle, allonge, duree, Math.random()]);
  }

  detruire() {
    this.maille.geometry.dispose();
    this.maille.material.dispose();
  }
}
