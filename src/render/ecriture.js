// Des lignes qui se tracent : formules écrites à la main, cercles, rayons courbes. Toutes dessinées d'un seul appel, et à
// redemander à chaque image, comme les éclairs dont elles partagent le ruban (foudre.js). En lumière, ou à la craie.
import * as THREE from 'three';
import { SIGNES } from '../data/ecriture.js';
import { Foudre } from './foudre.js';

const { lerp } = THREE.MathUtils;
const ECART = 0.1; // entre deux signes, en hauteur de majuscule
const PETIT = 0.58; // taille d'un indice ou d'un exposant
const COIN = 0.05; // un angle vif est un peu arrondi, comme sous une vraie main
const LEVEE = 0.22; // la main se déplace entre deux traits : autant de chemin perdu

// Un trait de lumière : cœur blanc, bords colorés, et un léger voile autour.
const LUMIERE = `
  varying float vTravers; varying float vForce; varying vec3 vTeinte;
  void main() {
    float u = abs(vTravers);
    float coeur = 1.0 - smoothstep(0.45, 1.35, u);
    float voile = exp(-u * 1.25) * (1.0 - smoothstep(4.5, 7.0, u));
    gl_FragColor = vec4((mix(vTeinte, vec3(1.0), 0.45) * coeur * 2.6 + vTeinte * voile * 0.85) * vForce, min(1.0, coeur * 0.5 + voile * 0.12) * min(vForce, 1.0));
  }`;

// De la craie : mate, mangée par le grain de l'ardoise.
const CRAIE = `
  varying float vTravers; varying float vForce; varying vec3 vTeinte; varying vec3 vLieu;
  float alea(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float bruit(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(alea(i), alea(i + vec2(1.0, 0.0)), f.x), mix(alea(i + vec2(0.0, 1.0)), alea(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float u = abs(vTravers);
    float grain = bruit(vLieu.xy * 260.0) * 0.55 + bruit(vLieu.xy * 95.0) * 0.45;
    float trait = 1.0 - smoothstep(0.75, 1.75, u + (grain - 0.5) * 1.5);
    float poudre = (1.0 - smoothstep(1.0, 4.5, u)) * 0.07 * grain;
    float a = clamp(trait * (0.62 + 0.5 * grain) + poudre, 0.0, 1.0) * vForce;
    gl_FragColor = vec4(vTeinte * a, a);
  }`;

// ---------- du signe au tracé ----------
const nombres = (texte) => texte.trim().split(/\s+/).map(Number);

// Courbe lisse passant par tous les points, ou ligne brisée aux coins arrondis. Renvoie [x, y][].
function deplier(trait) {
  const v = nombres(trait.slice(1));
  const points = Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2], v[i * 2 + 1]]);
  if (trait[0] === 'l') {
    return points.flatMap((p, i) => {
      if (!i || i === points.length - 1) return [p];
      return [points[i - 1], p, points[i + 1]].map((q, k) => {
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        return k === 1 ? [p[0], p[1]] : [lerp(p[0], q[0], Math.min(0.4, COIN / l)), lerp(p[1], q[1], Math.min(0.4, COIN / l))];
      });
    });
  }
  const lisse = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.07));
    for (let k = 0; k < n; k += 1) {
      const t = k / n;
      lisse.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)));
    }
  }
  return [...lisse, points.at(-1)];
}

const deplies = Object.fromEntries(Object.entries(SIGNES).map(([nom, [large, ...traits]]) => [nom, { large, traits: traits.map(deplier) }]));
const vide = () => ({ large: 0, haut: 0.6, bas: 0, traits: [] });

// Ajoute le bloc `b` à la suite de `a`, agrandi `taille` fois et relevé de `y`.
function coller(a, b, taille = 1, y = 0, x = a.large) {
  a.traits.push(...b.traits.map((t) => t.map(([px, py]) => [x + px * taille, y + py * taille])));
  a.large = Math.max(a.large, x + b.large * taille);
  a.haut = Math.max(a.haut, y + b.haut * taille);
  a.bas = Math.min(a.bas, y + b.bas * taille);
}

// Une formule, écrite dans un petit langage : ^, _, \frac{}{}, \sqrt{}.
function lire(texte) {
  let i = 0;
  const groupe = () => {
    if (texte[i] !== '{') return bloc(1);
    i += 1;
    const contenu = bloc(Infinity);
    i += 1; // l'accolade fermante
    return contenu;
  };
  function bloc(nombre) {
    const b = vide();
    for (let n = 0; n < nombre && i < texte.length && texte[i] !== '}'; n += 1) {
      const signe = texte[i];
      i += 1;
      if (signe === ' ') b.large += 0.3;
      else if (signe === '^' || signe === '_') {
        // Un exposant peut coiffer un indice : ils partent du même endroit.
        const contenu = groupe();
        coller(b, contenu, PETIT, signe === '^' ? 0.62 : -0.3, b.apres ?? b.large - 0.04);
        b.apres = texte[i] === '^' || texte[i] === '_' ? b.apres ?? b.large - contenu.large * PETIT : undefined;
        if (b.apres === undefined) b.large += 0.06;
      } else if (texte.startsWith('frac', i) && signe === '\\') {
        i += 4;
        const [dessus, dessous] = [groupe(), groupe()];
        const large = Math.max(dessus.large, dessous.large) * 0.8 + 0.16;
        const x = b.large + 0.04;
        coller(b, dessus, 0.8, 0.5 - dessus.bas * 0.8, x + (large - dessus.large * 0.8) / 2);
        coller(b, { ...vide(), traits: [[[0, 0], [large / 2, 0.012], [large, 0.01]]], large }, 1, 0.36, x);
        coller(b, dessous, 0.8, 0.22 - dessous.haut * 0.8, x + (large - dessous.large * 0.8) / 2);
        b.large += ECART;
      } else if (texte.startsWith('sqrt', i) && signe === '\\') {
        i += 4;
        const dedans = groupe();
        const [x, haut] = [b.large, dedans.haut + 0.14];
        coller(b, { ...vide(), haut, large: 0.36, traits: [deplier(`l 0 .36 .09 .44 .2 .02 .34 ${haut} ${0.42 + dedans.large} ${haut + 0.02}`)] }, 1, 0, x);
        coller(b, dedans, 1, 0, x + 0.38);
        b.large += 0.08;
      } else {
        const connu = deplies[signe];
        if (!connu) continue;
        // La main n'est jamais tout à fait régulière.
        const penche = 0.035 * Math.sin(i * 12.9 + texte.length);
        const saute = 0.018 * Math.sin(i * 7.7);
        coller(b, { ...connu, haut: 1, bas: 0, traits: connu.traits.map((t) => t.map(([x, y]) => [x + y * (0.05 + penche), y + saute])) });
        b.large += ECART;
      }
    }
    return b;
  }
  return bloc(Infinity);
}

const composees = new Map();
// Les traits d'une formule et leur longueur : { traits: [{ points, longueur }], large, haut, bas, longueur }.
export function composer(texte) {
  if (!composees.has(texte)) {
    const { traits, large, haut, bas } = lire(texte);
    const mesures = traits.map((points) => ({ points, longueur: points.reduce((somme, p, i) => somme + (i ? Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0), 0) }));
    composees.set(texte, { traits: mesures, large, haut, bas, longueur: mesures.reduce((s, t) => s + t.longueur + LEVEE, -LEVEE) });
  }
  return composees.get(texte);
}

const AXES = { droite: { x: 1, y: 0, z: 0 }, haut: { x: 0, y: 1, z: 0 } };

export class Ecriture extends Foudre {
  // `points` : combien de points de lignes elle peut montrer à la fois ; `craie` : mate, au lieu de lumineuse.
  constructor(points, couleur, { craie = false } = {}) {
    super(points, couleur, craie ? CRAIE : LUMIERE);
    if (craie) this.maille.renderOrder = 2;
    this.tampon = new Float32Array(256 * 3);
  }

  // Une ligne par des points { x, y, z }. `effile` : 1 si elle s'amincit jusqu'au bout.
  ligne3d(points, { couleur = this.couleur, largeur = 0.01, force = 1, effile = 0 } = {}) {
    const n = Math.min(points.length, 256) - 1;
    if (force <= 0.01 || n < 1) return;
    for (let i = 0; i <= n; i += 1) this.tampon.set([points[i].x, points[i].y, points[i].z ?? 0], i * 3);
    this.poser(this.tampon, n, largeur, force, couleur, effile);
  }

  // Une courbe : `lieu(t)` en donne les points, de t = `de` à `a`.
  courbe(lieu, { n = 32, de = 0, a = 1, ...options } = {}) {
    if (a <= de) return;
    this.ligne3d(Array.from({ length: n + 1 }, (_, i) => lieu(lerp(de, a, i / n))), options);
  }

  // Une formule posée en `lieu`. taille : hauteur d'une majuscule (m) ; part : ce qui en est déjà écrit, de 0 à 1 ;
  // cale : 0 à sa gauche, 0,5 en son milieu ; angle : dans le plan de l'image ; droite, haut : les axes de la page.
  // Renvoie l'endroit où se trouve la craie, et si elle touche.
  ecrire(texte, lieu, { taille = 0.2, part = 1, cale = 0.5, angle = 0, axes = AXES, couleur, force = 1, largeur = taille * 0.045 } = {}) {
    const { traits, large, longueur } = composer(texte);
    const [cos, sin] = [Math.cos(angle) * taille, Math.sin(angle) * taille];
    const { droite: d, haut: h } = axes;
    const poser = ([x, y]) => {
      const [u, v] = [(x - large * cale) * cos - (y - 0.4 * cale * 2) * sin, (x - large * cale) * sin + (y - 0.4 * cale * 2) * cos];
      return { x: lieu.x + d.x * u + h.x * v, y: lieu.y + d.y * u + h.y * v, z: (lieu.z ?? 0) + d.z * u + h.z * v };
    };
    let reste = part * longueur;
    let pointe = poser(traits[0]?.points[0] ?? [0, 0]);
    let ecrit = false;
    for (const [k, trait] of traits.entries()) {
      if (reste <= 0) break;
      const points = reste >= trait.longueur ? trait.points : couper(trait.points, reste);
      this.ligne3d(points.map(poser), { couleur, largeur, force });
      pointe = poser(points.at(-1));
      ecrit = reste < trait.longueur;
      reste -= trait.longueur;
      // La main passe au trait suivant.
      const suivant = traits[k + 1]?.points[0];
      if (suivant && reste > 0 && reste < LEVEE) {
        const t = reste / LEVEE;
        const [a, b] = [trait.points.at(-1), suivant];
        pointe = poser([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
      }
      reste -= LEVEE;
    }
    return { ...pointe, ecrit };
  }
}

// Le début d'un trait, sur une longueur donnée.
function couper(points, longueur) {
  const debut = [points[0]];
  let reste = longueur;
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l >= reste) {
      debut.push([lerp(a[0], b[0], reste / l), lerp(a[1], b[1], reste / l)]);
      break;
    }
    debut.push(b);
    reste -= l;
  }
  return debut;
}
