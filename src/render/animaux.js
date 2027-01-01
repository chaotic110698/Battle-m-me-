// Les animaux de Charles Darwin, dessinés par le code : pinsons à trois becs, grand oiseau de mer, lézard de lave, iguane marin,
// tortue géante et papillon. Une `Menagerie` en dessine autant qu'on lui en demande à chaque image, en quelques appels seulement.
// Elle ne sait que les poser ; qui vient, où et quand se décide dans faune.js. Longueurs en mètres, angles en radians.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tiges, courbe } from './vegetal.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const COTES = [1, -1];
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const sort = (i, k = 0) => { const s = Math.sin(i * 91.7 + k * 213.3) * 24634.6345; return s - Math.floor(s); };

// Combien de chaque, au plus, à la même image.
const NOMBRES = { pinson: 26, marin: 4, reptile: 7, tortue: 5, papillon: 3 };
const BECS = { fin: [1.25, 0.62], moyen: [1, 1], gros: [0.95, 1.55] }; // longueur, épaisseur

// ---------- façonner ----------
// `couleur` : une couleur, ou une fonction (x, y, z) → couleur.
function teindre(geometrie, couleur) {
  const { position } = geometrie.attributes;
  const [c, valeurs] = [new THREE.Color(), new Float32Array(position.count * 3)];
  for (let i = 0; i < position.count; i += 1) c.set(typeof couleur === 'function' ? couleur(position.getX(i), position.getY(i), position.getZ(i)) : couleur).toArray(valeurs, i * 3);
  geometrie.setAttribute('color', new THREE.BufferAttribute(valeurs, 3));
  return geometrie;
}
const bille = (couleur, [x, y, z], [sx, sy, sz], fin = 14) => teindre(new THREE.SphereGeometry(1, fin, Math.round(fin * 0.7)).scale(sx, sy, sz).translate(x, y, z), couleur);
const fondu = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1));

// Un corps d'un seul tenant, le long de x : des tranches [x, y, demi-hauteur, demi-largeur], de la queue au bec.
function fuseau(couleur, tranches, cotes = 18, pas = 4) {
  const [lignes, index, points] = [[], [], []];
  const c = new THREE.CatmullRomCurve3(tranches.map(([x, y]) => vec(x, y)), false, 'centripetal');
  const e = new THREE.CatmullRomCurve3(tranches.map(([, , h, l]) => vec(h, l)), false, 'centripetal');
  const n = (tranches.length - 1) * pas;
  for (let i = 0; i <= n; i += 1) lignes.push([c.getPoint(i / n), e.getPoint(i / n)]);
  lignes.forEach(([{ x, y }, { x: h, y: l }], i) => {
    for (let j = 0; j <= cotes; j += 1) {
      const a = (j / cotes) * TOUR;
      points.push(x, y + Math.cos(a) * Math.max(0, h), Math.sin(a) * Math.max(0, l));
      if (i === n || j === cotes) continue;
      const k = i * (cotes + 1) + j;
      index.push(k, k + 1, k + cotes + 1, k + 1, k + cotes + 2, k + cotes + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((points.length / 3) * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return teindre(g, couleur);
}

// Une aile à plat, de l'épaule au bout : x vers l'avant, z vers le dehors, légèrement bombée. `bord` : [avant, arrière] selon t.
function aile(cote, longueur, bord, couleur, creneaux) {
  const [nt, nc] = [18, 6];
  const [points, index] = [[], []];
  for (let i = 0; i <= nt; i += 1) {
    const t = i / nt;
    const [avant, arriere] = bord(t);
    const plume = creneaux * (0.5 - 0.5 * Math.cos(t * TOUR * 7)) * (0.3 + t); // le bout des rémiges
    for (let j = 0; j <= nc; j += 1) {
      const k = j / nc;
      points.push(lerp(avant, arriere + plume, k), 0.05 * longueur * Math.sin(k * Math.PI) * (1 - 0.6 * t), cote * t * longueur);
      if (i === nt || j === nc) continue;
      const a = i * (nc + 1) + j;
      index.push(...(cote > 0 ? [a, a + nc + 1, a + 1, a + 1, a + nc + 1, a + nc + 2] : [a, a + 1, a + nc + 1, a + 1, a + nc + 2, a + nc + 1]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return teindre(g, (x, y, z) => couleur(Math.abs(z) / longueur, x));
}

// ---------- pinson : long d'un mètre à l'échelle 1, tourné vers +x ----------
function corpsDePinson() {
  const plumage = (x, y) => fondu(0x8f7a5c, 0x3b3128, 0.5 + y * 3.2 + 0.18 * Math.sin(x * 60) * (y > 0 ? 1 : 0.4));
  return mergeGeometries([
    fuseau(plumage, [[-0.34, 0.03, 0, 0], [-0.3, 0.02, 0.06, 0.07], [-0.18, 0, 0.14, 0.14], [0, -0.01, 0.185, 0.175], [0.13, 0.04, 0.17, 0.155], [0.24, 0.11, 0.15, 0.135], [0.34, 0.13, 0.11, 0.1], [0.4, 0.12, 0.05, 0.05], [0.42, 0.115, 0, 0]]),
    ...COTES.map((z) => bille(0x0b0908, [0.33, 0.165, z * 0.094], [0.024, 0.026, 0.016], 8)),
    teindre(new THREE.BoxGeometry(0.44, 0.022, 0.15, 3, 1, 2).translate(-0.44, 0.03, 0), (x, y, z) => fondu(0x2b231b, 0x54463a, Math.abs(z) * 9)),
  ]);
}
// Ses pattes, depuis son ventre ; en vol, il les replie.
const pattesDePinson = () => mergeGeometries([
    ...COTES.map((z) => teindre(new THREE.CylinderGeometry(0.011, 0.009, 0.16, 5).translate(0, -0.08, z * 0.06), 0x2a211b)),
    ...COTES.map((z) => teindre(new THREE.BoxGeometry(0.13, 0.014, 0.05).translate(0.03, -0.155, z * 0.06), 0x2a211b)),
]);
const becDePinson = () => teindre(new THREE.ConeGeometry(0.075, 0.2, 10).rotateZ(-Math.PI / 2).translate(0.1, 0, 0), (x) => fondu(0x4a4038, 0x16120f, x * 5));
const aileDePinson = (cote) => aile(cote, 0.62, (t) => [0.17 * (1 - t * t * 0.9), -0.2 * (1 - 0.55 * t ** 3)], (t, x) => fondu(0x6b5944, 0x231c16, t * 0.7 + (x < 0 ? 0.25 : 0)), -0.045);

// ---------- grand oiseau de mer : 2 m d'envergure à l'échelle 1, une aile en deux parties ----------
function corpsMarin() {
  const plumage = (x, y) => fondu(0xf3f1ea, 0x4a4540, smoothstep(y, 0.03, 0.1) * 0.85 * (1 - smoothstep(x, 0.12, 0.3)));
  return mergeGeometries([
    fuseau(plumage, [[-0.42, 0.02, 0, 0], [-0.36, 0.015, 0.035, 0.045], [-0.2, 0, 0.085, 0.09], [0, -0.01, 0.115, 0.11], [0.18, 0, 0.1, 0.095], [0.32, 0.035, 0.066, 0.06], [0.42, 0.07, 0.055, 0.05], [0.51, 0.09, 0.062, 0.055], [0.58, 0.088, 0.048, 0.042], [0.62, 0.08, 0, 0]]),
    fuseau((x) => fondu(0xe9c48c, 0xc98d55, (x - 0.74) * 12), [[0.57, 0.085, 0.034, 0.028], [0.68, 0.078, 0.022, 0.018], [0.77, 0.074, 0.021, 0.016], [0.81, 0.06, 0.018, 0.012], [0.82, 0.035, 0, 0]], 10),
    ...COTES.map((z) => bille(0x0b0908, [0.545, 0.108, z * 0.044], [0.012, 0.013, 0.009], 8)),
    teindre(new THREE.BoxGeometry(0.3, 0.02, 0.18, 2, 1, 2).translate(-0.44, 0.01, 0), 0x3a3531),
    ...COTES.map((z) => teindre(new THREE.CylinderGeometry(0.014, 0.012, 0.2, 6).rotateZ(0.5).translate(-0.07, -0.16, z * 0.055), 0x8f97a0)),
    ...COTES.map((z) => teindre(new THREE.BoxGeometry(0.13, 0.016, 0.1).translate(-0.01, -0.26, z * 0.055), 0x7f8890)),
  ]);
}
const brasMarin = (cote) => aile(cote, 0.48, (t) => [0.12 + 0.02 * t, -0.13 + 0.01 * t], (t, x) => fondu(0x3d3833, 0xa49c90, x < -0.05 ? 0.5 : 0.08), -0.012);
const mainMarine = (cote) => aile(cote, 0.62, (t) => [0.14 - 0.2 * t * t, -0.12 - 0.13 * t ** 1.5], (t, x) => fondu(0x3d3833, 0x171412, t * 1.2 - x * 0.2), -0.03);

// ---------- tortue géante : carapace longue de 2 m à l'échelle 1, pattes au sol à y = 0 ----------
const ECAILLES = [[0.62, 0], [0.08, 0], [-0.48, 0], [0.36, 0.62], [-0.16, 0.66], [-0.66, 0.5], [0.36, -0.62], [-0.16, -0.66], [-0.66, -0.5], [0.8, 0.42], [0.8, -0.42],
  ...Array.from({ length: 18 }, (_, i) => [Math.cos((i + 0.5) / 18 * TOUR) * 1.06, Math.sin((i + 0.5) / 18 * TOUR) * 1.06])];
function carapace() {
  const g = new THREE.SphereGeometry(1, 72, 30, 0, TOUR, 0, Math.PI * 0.56);
  const { position } = g.attributes;
  const [couleurs, c] = [[], new THREE.Color()];
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const plan = 1 + 0.1 * (1 - Math.max(0, y)); // les plaques du bord sont plus serrées
    const loin = ECAILLES.map(([a, b]) => Math.hypot(x * plan - a, z * plan - b)).sort((a, b) => a - b);
    const plein = smoothstep(loin[1] - loin[0], 0, 0.13); // 0 dans un sillon entre deux plaques
    const r = 0.95 + 0.055 * plein + 0.012 * Math.sin(loin[0] * 46) * plein;
    const bord = smoothstep(-y, -0.22, 0.05); // le rebord s'évase
    position.setXYZ(i, x * r * (1 + 0.07 * bord) * 1.0, (y * r * 0.86 - 0.02) * (y < 0 ? 0.5 : 1) + 0.52 + 0.06 * bord * Math.abs(x), z * r * 0.8 * (1 + 0.09 * bord));
    c.copy(fondu(0x1d1912, fondu(0x6f6046, 0x3f3729, 0.5 + 0.5 * Math.sin(loin[0] * 46)), plein)).lerp(new THREE.Color(0x7d725a), 0.28 * Math.max(0, y) * plein);
    couleurs.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(couleurs, 3));
  g.computeVertexNormals();
  const ventre = bille(0x6b5f44, [0, 0.44, 0], [0.9, 0.16, 0.7], 24);
  const plates = [g, ventre].map((o) => { o.deleteAttribute('uv'); return o.toNonIndexed(); });
  return mergeGeometries(plates);
}
const PEAU = (x, y, z) => fondu(0x4a4338, 0x7a705e, 0.45 + 0.3 * Math.sin(x * 34 + y * 21) * Math.sin(y * 38 + z * 27));
// Le cou et la tête, depuis leur naissance sous la carapace.
function teteDeTortue() {
  const cou = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([vec(-0.25, -0.06), vec(0.08, 0.02), vec(0.3, 0.24), vec(0.42, 0.52), vec(0.56, 0.68)]), 22, 0.125, 14);
  const { position } = cou.attributes;
  for (let i = 0; i < position.count; i += 1) position.setZ(i, position.getZ(i) * 0.9 + 0.006 * Math.sin(position.getY(i) * 60)); // la peau fait des plis
  return mergeGeometries([
    teindre(cou, PEAU), bille(PEAU, [0.63, 0.73, 0], [0.2, 0.135, 0.13], 18), bille(0x8b806c, [0.75, 0.69, 0], [0.11, 0.085, 0.1], 14),
    teindre(new THREE.BoxGeometry(0.16, 0.008, 0.19).translate(0.78, 0.672, 0), 0x2a251d),
    ...COTES.map((z) => bille(0x0c0a08, [0.68, 0.775, z * 0.108], [0.03, 0.034, 0.022], 10)),
  ]);
}
// Une patte en colonne, depuis la hanche.
const patteDeTortue = () => mergeGeometries([
  teindre(new THREE.CylinderGeometry(0.17, 0.15, 0.42, 14, 4).translate(0, -0.2, 0), PEAU), bille(PEAU, [0.02, -0.4, 0], [0.19, 0.08, 0.17], 14),
  ...[-0.09, -0.03, 0.03, 0.09].map((z) => bille(0x2b251c, [0.18, -0.43, z], [0.03, 0.03, 0.022], 6)),
]);

// ---------- papillon ----------
function aileDePapillon(cote) {
  const forme = new THREE.Shape();
  forme.moveTo(0, 0);
  forme.bezierCurveTo(0.25, 0.5, 0.75, 1.05, 0.98, 0.82);
  forme.bezierCurveTo(1.1, 0.62, 0.72, 0.25, 0.4, 0.06);
  forme.bezierCurveTo(0.78, -0.12, 0.66, -0.66, 0.34, -0.7);
  forme.bezierCurveTo(0.12, -0.68, 0.02, -0.3, 0, 0);
  // Des anneaux de plus en plus petits vers son milieu : le bord est sombre, le cœur orangé.
  const contour = forme.getPoints(8);
  const [points, index, teintes, n] = [[], [], [], contour.length];
  [1, 0.9, 0.78, 0.4, 0].forEach((part, i) => contour.forEach(({ x, y }, j) => {
    points.push(lerp(-0.02, y, part), 0, cote * lerp(0.34, x, part)); // ouverte à plat : z vers le dehors
    teintes.push(...fondu(0x1a120c, 0xf08a24, i < 2 ? i * 0.1 : 1).toArray());
    if (i === 4) return;
    const [a, b] = [i * n + j, i * n + ((j + 1) % n)];
    index.push(a, b, a + n, b, b + n, a + n);
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(teintes, 3));
  g.setIndex(index);
  return g;
}

// ---------- reptiles ----------
// Rayon le long du corps, du museau au bout de la queue, pour une longueur de 1.
const profil = (cles) => (t) => { const i = Math.max(1, cles.findIndex(([a]) => a >= t)); const [[a, ra], [b, rb]] = [cles[i - 1], cles[i]]; return lerp(ra, rb, smoothstep(t, a, b)); };
const ESPECES = {
  lezard: {
    rayon: profil([[0, 0], [0.02, 0.018], [0.07, 0.036], [0.11, 0.04], [0.16, 0.03], [0.24, 0.041], [0.36, 0.046], [0.46, 0.034], [0.55, 0.021], [0.8, 0.009], [1, 0]]),
    patte: 0.0125, haut: 0.062, ecart: 0.1, oeil: 0.011, crete: 0,
  },
  iguane: {
    rayon: profil([[0, 0], [0.015, 0.032], [0.05, 0.05], [0.1, 0.052], [0.15, 0.045], [0.24, 0.07], [0.35, 0.078], [0.46, 0.056], [0.55, 0.038], [0.78, 0.021], [0.96, 0.01], [1, 0]]),
    patte: 0.022, haut: 0.085, ecart: 0.14, oeil: 0.012, crete: 0.062,
  },
};
const ANNEAUX = 34;
const CRETE = 30;
const serrer = (u) => u ** 1.4; // leurs anneaux se serrent vers le museau

// Leur peau : en travers, du dos (0 et 1) au ventre (0,5) ; en long, du museau à la queue.
function peauDe(espece) {
  const [l, h] = [64, 256];
  const pixels = new Uint8Array(l * h * 4);
  const c = new THREE.Color();
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < l; x += 1) {
      const [dos, t] = [Math.abs((x / l) * 2 - 1), serrer(y / h)]; // 1 sur le dos, 0 sous le ventre
      const grain = sort(x * 3 + (y % 2), y) * 0.16 - 0.08 + 0.1 * Math.sin(x * 1.6) * Math.sin(y * 1.9);
      const tache = Math.sin(x * 0.5 + Math.sin(y * 0.16) * 2.4) + Math.sin(y * 0.21 + Math.cos(x * 0.34) * 1.7);
      if (espece === 'iguane') {
        c.set(0x35322e).lerp(new THREE.Color(0x7d3325), smoothstep(tache, 0.5, 1.5) * smoothstep(dos, 0.2, 0.6) * (1 - smoothstep(t, 0.5, 0.62)) * 0.5);
        c.lerp(new THREE.Color(0x5d7a58), smoothstep(-tache, 0.8, 1.7) * (1 - smoothstep(t, 0.45, 0.6)) * 0.4);
        c.lerp(new THREE.Color(0x8f8a7e), (1 - smoothstep(t, 0.03, 0.11)) * 0.55); // le sel, sur la tête
      } else {
        c.set(0x6a5138).lerp(new THREE.Color(0x2a1f16), smoothstep(Math.sin(y * 0.33) + Math.sin(x * 0.7 + y * 0.1) * 0.6, 0.6, 1.2) * 0.8);
        c.lerp(new THREE.Color(0xd9c08c), Math.exp(-(((dos - 0.62) / 0.06) ** 2)) * (1 - smoothstep(t, 0.5, 0.7)) * 0.9); // deux lignes claires
        c.lerp(new THREE.Color(0xc2472a), (1 - smoothstep(dos, 0.25, 0.55)) * smoothstep(t, 0.03, 0.06) * (1 - smoothstep(t, 0.16, 0.24))); // la gorge
      }
      c.lerp(new THREE.Color(0xa79a80), (1 - smoothstep(dos, 0.1, 0.42)) * smoothstep(t, 0.2, 0.3) * 0.5);
      c.offsetHSL(0, 0, grain * 0.32);
      pixels.set([c.r, c.g, c.b].map((v) => clamp(Math.round(new THREE.Color(v, v, v).convertLinearToSRGB().r * 255), 0, 255)).concat(255), (y * l + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, l, h);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return texture;
}

class Reptiles {
  constructor(espece, nombre, matiere) {
    this.espece = ESPECES[espece];
    this.nombre = nombre;
    this.corps = new Tiges(nombre, ANNEAUX, 12, new THREE.MeshStandardMaterial({ map: peauDe(espece), roughness: 0.72 }));
    this.pattes = new Tiges(nombre * 4, 7, 7, new THREE.MeshStandardMaterial({ color: espece === 'iguane' ? 0x35322e : 0x5f4a34, roughness: 0.8 }));
    this.yeux = new Serie(new THREE.SphereGeometry(1, 8, 6), matiere, nombre * 2, 0x120d08);
    this.epines = this.espece.crete ? new Serie(new THREE.ConeGeometry(0.2, 1, 5).translate(0, 0.5, 0), matiere, nombre * CRETE, 0x877d6c) : null;
    this.mailles = [this.corps.maille, this.pattes.maille, this.yeux.maille, ...(this.epines ? [this.epines.maille] : [])];
    this.compte = 0;
  }

  vider() {
    this.compte = 0;
    this.yeux.vider();
    this.epines?.vider();
  }

  // Posé à plat en (x, y, z), sous ses épaules. `lacet` : où il regarde ; `pas` : où il en est de sa foulée ; `queue` : de combien
  // elle se plie de côté ; `dresse` : la tête haute ; `bouge` : l'ampleur de ses ondulations.
  poser({ x, y, z = 0, lacet = 0, longueur, pas = 0, queue = 0, dresse = 0, bouge = 1 }) {
    if (this.compte >= this.nombre || longueur < 0.02) return;
    const n = this.compte++;
    const { rayon, patte, haut, ecart, oeil, crete } = this.espece;
    const [cl, sl] = [Math.cos(lacet), Math.sin(lacet)];
    const dans = (a, h, c) => vec(x + (a * cl + c * sl) * longueur, y + h * longueur, z + (-a * sl + c * cl) * longueur);
    // Le corps reste droit, et ondule de plus en plus vers la queue.
    const axe = [];
    let [a, c, angle] = [0.24, 0, 0];
    for (let i = 0; i < ANNEAUX; i += 1) {
      const t = serrer(i / (ANNEAUX - 1));
      const passe = t - serrer(Math.max(0, i - 1) / (ANNEAUX - 1));
      const plie = (queue * smoothstep(t, 0.42, 0.95) + 0.28 * bouge * Math.sin(pas - t * 7) * smoothstep(t, 0.25, 0.8) + 0.08 * bouge * Math.sin(pas + 1.2) * (1 - smoothstep(t, 0, 0.3)));
      if (i) {
        angle = plie;
        a -= Math.cos(angle) * passe;
        c += Math.sin(angle) * passe;
      }
      const tete = 1 - smoothstep(t, 0.02, 0.24);
      const r = rayon(t);
      axe.push([a, Math.max(r, haut * (1 - smoothstep(t, 0.44, 0.72)) + r * 0.6) + tete * (0.035 + 0.07 * dresse), c]);
    }
    const points = axe.map(([u, h, w]) => dans(u, h, w));
    this.corps.poser(n, points, (u) => rayon(serrer(u)) * longueur, vec(0, 1, 0));
    const rang = (t) => t ** (1 / 1.4) * (ANNEAUX - 1); // où trouver ce point du corps
    // Quatre pattes écartées, en diagonale.
    [[0.23, 1, 0], [0.23, -1, Math.PI], [0.44, 1, Math.PI], [0.44, -1, 0]].forEach(([t, cote, phase], k) => {
      const [u, h, w] = axe[Math.round(rang(t))];
      const avant = Math.sin(pas * 2 + phase);
      const leve = Math.max(0, Math.cos(pas * 2 + phase)) * 0.03 * bouge;
      const pied = dans(u + 0.05 * (k < 2 ? 1 : 0.5) + avant * 0.055 * bouge, leve + patte * 0.7, w + cote * (ecart + 0.02));
      const coude = dans(u + (k < 2 ? -0.03 : 0.03) + avant * 0.02, h + 0.012, w + cote * ecart * 0.86);
      const orteils = dans(u + 0.095 * (k < 2 ? 1 : 0.8) + avant * 0.055 * bouge, leve + patte * 0.5, w + cote * (ecart + 0.045));
      this.pattes.poser(n * 4 + k, courbe([dans(u, h, w + cote * 0.02), coude, pied, orteils], 7), (v) => (v > 0.99 ? 0.001 : patte * (1.15 - 0.35 * v) * longueur), vec(0, 0, 1));
    });
    const [u, h, w] = axe[Math.round(rang(0.065))];
    for (const cote of COTES) this.yeux.poser(dans(u, h + rayon(0.065) * 0.45, w + cote * rayon(0.065) * 0.86), [0, 0, 0], oeil * longueur);
    if (this.epines) {
      for (let i = 0; i < CRETE; i += 1) {
        const t = 0.07 + (i / CRETE) * 0.72;
        const k = rang(t);
        const [b, d] = [axe[Math.floor(k)], axe[Math.min(ANNEAUX - 1, Math.floor(k) + 1)]];
        const f = k - Math.floor(k);
        const long = crete * longueur * (i < 4 ? 0.75 : 1 - 0.75 * (i / CRETE)) * (0.85 + 0.3 * sort(i));
        this.epines.poser(dans(lerp(b[0], d[0], f), lerp(b[1], d[1], f) + rayon(t) * 0.86, lerp(b[2], d[2], f)), [0, lacet, 0.5], [long * 1.1, long, long * 0.4]);
      }
    }
  }

  finir() {
    const { compte } = this;
    for (const [tiges, par] of [[this.corps, 1], [this.pattes, 4]]) {
      tiges.maille.visible = compte > 0;
      tiges.maille.geometry.setDrawRange(0, compte * par * (tiges.anneaux - 1) * tiges.cotes * 6);
    }
    this.yeux.finir();
    this.epines?.finir();
  }
}

// ---------- séries ----------
const [M, Q, E, P, T] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), vec(), vec()];

// Des copies d'une même forme, posées une à une.
class Serie {
  constructor(geometrie, matiere, nombre, couleur) {
    if (couleur !== undefined) teindre(geometrie, couleur);
    this.maille = new THREE.InstancedMesh(geometrie, matiere, nombre);
    Object.assign(this.maille, { frustumCulled: false, castShadow: true, receiveShadow: true, count: 0, visible: false });
  }

  vider() { this.maille.count = 0; }

  matrice(m) {
    const { maille } = this;
    if (maille.count >= maille.instanceMatrix.count) return;
    maille.setMatrixAt(maille.count, m);
    maille.count += 1;
  }

  poser(lieu, [rx, ry, rz], taille) {
    if (Array.isArray(taille)) T.fromArray(taille);
    else T.setScalar(taille);
    this.matrice(M.compose(P.copy(lieu), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), T));
  }

  finir() {
    this.maille.visible = this.maille.count > 0;
    this.maille.instanceMatrix.needsUpdate = true;
  }
}

const [base, piece] = [new THREE.Matrix4(), new THREE.Matrix4()];
const placer = (m, lieu, [rx, ry, rz], taille) => m.compose(P.set(lieu.x, lieu.y, lieu.z ?? 0), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), T.setScalar(taille));
// Une pièce articulée : à `lieu` de son porteur, tournée de (rx, ry, rz).
const articuler = (porteur, lieu, tour, etire = [1, 1, 1]) => piece.compose(P.fromArray(lieu), Q.setFromEuler(E.set(...tour, 'YXZ')), T.fromArray(etire)).premultiply(porteur);

export class Menagerie {
  constructor() {
    const peint = (options) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, ...options });
    const [mat, plume] = [peint(), peint({ side: THREE.DoubleSide })];
    const serie = (geometrie, nombre, matiere = mat) => new Serie(geometrie, matiere, nombre);
    const { pinson, marin, reptile, tortue, papillon } = NOMBRES;
    this.pinsons = { corps: serie(corpsDePinson(), pinson), bec: serie(becDePinson(), pinson), pattes: serie(pattesDePinson(), pinson), ailes: COTES.map((c) => serie(aileDePinson(c), pinson, plume)) };
    this.marins = { corps: serie(corpsMarin(), marin), bras: COTES.map((c) => serie(brasMarin(c), marin, plume)), mains: COTES.map((c) => serie(mainMarine(c), marin, plume)) };
    this.tortues = { carapace: serie(carapace(), tortue), tete: serie(teteDeTortue(), tortue), patte: serie(patteDeTortue(), tortue * 4) };
    this.papillons = COTES.map((c) => serie(aileDePapillon(c), papillon, plume));
    this.lezards = new Reptiles('lezard', reptile, mat);
    this.iguanes = new Reptiles('iguane', reptile, mat);
    this.series = [this.pinsons, this.marins, this.tortues].flatMap((o) => Object.values(o).flat()).concat(this.papillons);
    this.objets = [...this.series.map(({ maille }) => maille), ...this.lezards.mailles, ...this.iguanes.mailles]; // à placer dans la scène
    this.matieres = [mat, plume];
  }

  vider() {
    for (const s of [...this.series, this.lezards, this.iguanes]) s.vider();
  }

  finir() {
    for (const s of [...this.series, this.lezards, this.iguanes]) s.finir();
  }

  // `lacet` : où il regarde (0 : vers la droite) ; `cabre` : le bec vers le haut ; `penche` : son roulis ; `aile` : de −1 (basses) à 1
  // (hautes) ; `plie` : 1, ailes fermées, quand il est perché ; `taille` : sa longueur.
  pinson({ x, y, z = 0, lacet = 0, cabre = 0, penche = 0, aile: bat = 0, plie = 0, taille = 0.36, bec = 'moyen' }) {
    if (taille < 0.01) return;
    const { corps, bec: pointe, pattes, ailes } = this.pinsons;
    placer(base, { x, y, z }, [penche, lacet, cabre], taille);
    corps.matrice(base);
    pattes.matrice(articuler(base, [0.03, -0.15, 0], [0, 0, plie === 1 ? 0 : -1.75]));
    const [long, epais] = BECS[bec];
    pointe.matrice(articuler(base, [0.37, 0.105, 0], [0, 0, -0.12], [long, epais, epais]));
    COTES.forEach((c, i) => ailes[i].matrice(articuler(base, [0.06, 0.09 - 0.02 * plie, c * (0.1 + 0.05 * plie)], [-c * lerp(bat * 1.05, 0.1, plie), -c * 1.42 * plie, 1.35 * plie], [1, 1, lerp(1, 0.8, plie)])));
  }

  // `aile` : de −1 à 1 ; `retard` : le bout de l'aile suit le bras.
  marin({ x, y, z = 0, lacet = 0, cabre = 0, penche = 0, aile: bat = 0, retard = 0, taille = 1 }) {
    if (taille < 0.02) return;
    placer(base, { x, y, z }, [penche, lacet, cabre], taille);
    const { corps, bras, mains } = this.marins;
    corps.matrice(base);
    COTES.forEach((c, i) => {
      const lever = bat * 0.72 + 0.12;
      bras[i].matrice(articuler(base, [0.08, 0.05, c * 0.07], [-c * lever, 0, 0]));
      const bout = lever + retard * 0.55 - 0.16;
      mains[i].matrice(articuler(base, [0.08, 0.05 + Math.sin(lever) * 0.47, c * (0.07 + Math.cos(lever) * 0.47)], [-c * bout, 0, 0]));
    });
  }

  // `pas` : où en est sa marche ; `rentre` : la tête sous la carapace ; `regard` : la tête levée ; `tasse` : elle se laisse tomber.
  tortue({ x, y, z = 0, lacet = 0, cabre = 0, pas = 0, marche = 1, rentre = 0, regard = 0, tasse = 0, taille = 0.6 }) {
    if (taille < 0.02) return;
    const roule = 0.045 * Math.sin(pas) * marche;
    placer(base, { x, y: y + (0.02 * Math.abs(Math.cos(pas)) * marche - 0.2 * tasse) * taille, z }, [roule, lacet, cabre], taille);
    const { carapace: dome, tete, patte } = this.tortues;
    dome.matrice(base);
    tete.matrice(articuler(base, [0.72 - 0.62 * rentre, 0.42, 0], [0, 0.1 * Math.sin(pas * 0.5), lerp(-0.1, 0.3, regard) - 0.5 * rentre + 0.03 * Math.sin(pas)], [1, 1 - 0.3 * rentre, 1]));
    [[0.58, 1, 0], [0.58, -1, Math.PI], [-0.58, 1, Math.PI], [-0.58, -1, 0]].forEach(([a, c, phase]) => {
      const leve = Math.max(0, Math.sin(pas + phase)) * 0.09 * marche;
      patte.matrice(articuler(base, [a, 0.47 + leve + 0.2 * tasse, c * 0.52], [0, a < 0 ? Math.PI * 0.08 * c : 0, 0.34 * Math.cos(pas + phase) * marche]));
    });
  }

  // `ouvre` : 0, ailes à plat ; 1, ailes jointes au-dessus de lui.
  papillon({ x, y, z = 0, lacet = 0, cabre = 0, ouvre = 0, taille = 0.07 }) {
    if (taille < 0.004) return;
    placer(base, { x, y, z }, [0, lacet, cabre], taille);
    COTES.forEach((c, i) => this.papillons[i].matrice(articuler(base, [0, 0, 0], [-c * lerp(0.15, 1.4, ouvre), 0, 0])));
  }

  detruire() {
    for (const o of this.objets) {
      o.geometry.dispose();
      o.material.map?.dispose();
      o.material.dispose();
      if (o.isInstancedMesh) o.dispose();
    }
  }
}
