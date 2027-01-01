// Les animaux et les scènes qui accompagnent Charles Darwin : ceux qu'il siffle, ceux qui partagent sa victoire, la plante de ses
// graines, sa barque et son bureau. Rien ici ne décide : tout suit la simulation (projectiles, coup en cours) ou la mise en scène.
// Les animaux eux-mêmes sont dessinés dans animaux.js, les époques de son Smash Final dans epoques.js, et les particules
// dans naturaliste.js. Dans une animation, `faune` nomme ce qui l'accompagne (src/data/personnages/darwin.js).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Menagerie, sort } from './animaux.js';
import { Epoques } from './epoques.js';
import { translucide } from './matiere.js';
import { portion, sceneDe } from './mouvement.js';
import { Sacoche } from './sacoche.js';
import { Feuillage, Tiges, courbe } from './vegetal.js';

const { clamp, lerp } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const DEPART = 26; // images : un animal repart une fois son travail fait
const FEUILLES = 16;
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DEBOUT = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.22, 0, 0)); // le grand livre, dressé face à la caméra
const face = (sens) => (sens > 0 ? 0 : Math.PI);
const vol = (temps, rythme, decale = 0) => Math.sin(temps * rythme + decale);

// ---------- décors ----------
const peint = (geometrie, couleur) => {
  const [c, n] = [new THREE.Color(couleur), geometrie.attributes.position.count];
  const g = geometrie.index ? geometrie.toNonIndexed() : geometrie;
  const m = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: m * 3 }, (_, i) => [c.r, c.g, c.b][i % 3] * (0.9 + 0.2 * sort(Math.floor(i / 9), n))), 3));
  return g;
};
const planche = (couleur, [l, h, p], [x, y, z], [rx, ry, rz] = [0, 0, 0]) => peint(new THREE.BoxGeometry(l, h, p).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), couleur);

// La chaloupe du Beagle : une coque à clins, ses bancs et ses deux avirons.
function barque() {
  const [L, n, m] = [1.25, 22, 7];
  const [points, index, teintes] = [[], [], []];
  const [peinte, lisse, bois] = [0xbdb5a2, 0x26382f, 0x6e5c48].map((c) => new THREE.Color(c)); // coque claire, liston sombre, bois nu dedans
  for (const dedans of [0, 1]) {
    for (let i = 0; i <= n; i += 1) {
      const u = (i / n) * 2 - 1;
      const large = 0.5 * (1 - Math.abs(u) ** 2.6) * (1 - 0.05 * dedans);
      const haut = 0.5 + 0.16 * u * u;
      for (let j = 0; j <= m * 2; j += 1) {
        const a = (j / (m * 2)) * Math.PI;
        points.push(u * L, lerp(haut, 0.02 + 0.1 * u * u + 0.03 * dedans, Math.sin(a) ** 0.72), Math.cos(a) * large);
        const clin = Math.min(j, m * 2 - j);
        teintes.push(...(dedans ? bois : clin < 2 ? lisse : peinte).clone().multiplyScalar(clin % 2 ? 0.78 : 1).toArray());
        if (i === n || j === m * 2) continue;
        const k = dedans * (n + 1) * (m * 2 + 1) + i * (m * 2 + 1) + j;
        const suivant = k + m * 2 + 1;
        index.push(...(dedans ? [k, suivant, k + 1, k + 1, suivant, suivant + 1] : [k, k + 1, suivant, k + 1, suivant + 1, suivant]));
      }
    }
  }
  const coque = new THREE.BufferGeometry();
  coque.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  coque.setAttribute('color', new THREE.Float32BufferAttribute(teintes, 3));
  coque.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((points.length / 3) * 2), 2));
  coque.setIndex(index);
  coque.computeVertexNormals();
  const aviron = (z) => [peint(new THREE.CylinderGeometry(0.02, 0.02, 1.7, 7).rotateZ(Math.PI / 2 - 0.1).translate(-0.1, 0.5, z), 0xa8844f), planche(0xa8844f, [0.4, 0.02, 0.12], [-1.05, 0.41, z], [0, 0, 0.1])];
  return mergeGeometries([coque.toNonIndexed(), planche(0x6e5c48, [0.2, 0.035, 0.9], [-0.5, 0.36, 0]), planche(0x6e5c48, [0.2, 0.035, 0.94], [0.2, 0.36, 0]), ...aviron(0.28), ...aviron(-0.28)]);
}

export function rocher() {
  const sphere = new THREE.IcosahedronGeometry(1, 14);
  sphere.deleteAttribute('normal');
  sphere.deleteAttribute('uv');
  const g = mergeVertices(sphere);
  const { position } = g.attributes;
  const [teintes, c] = [[], new THREE.Color()];
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const bosse = 1 + 0.13 * Math.sin(x * 4.1 + z * 2.2) * Math.cos(y * 3.3) + 0.06 * Math.sin(x * 9 + y * 7) + 0.025 * Math.sin(z * 19 + x * 13) + 0.016 * Math.sin(y * 31 + x * 23) * Math.cos(z * 27);
    position.setXYZ(i, x * bosse * 0.44, Math.min(0.5, Math.max(0, 0.18 + y * bosse * 0.4)), z * bosse * 0.38); // le dessus est plat : on s'y assoit
    c.set(0x5d5850).lerp(new THREE.Color(0x77805a), clamp(y * 0.9 + 0.3 * Math.sin(x * 11 + z * 9), 0, 0.7)).multiplyScalar(0.86 + 0.28 * sort(i));
    teintes.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(teintes, 3));
  g.computeVertexNormals();
  return g;
}

// Son bureau : un plateau, deux caissons, une chaise, une lampe à huile et un encrier. Il travaille tourné vers +x.
function bureau() {
  const [bois, sombre] = [0x4b382a, 0x2f2219];
  return mergeGeometries([
    planche(bois, [0.66, 0.045, 1.3], [0.62, 0.8, 0]), planche(sombre, [0.6, 0.1, 1.2], [0.63, 0.73, 0]),
    ...[-1, 1].flatMap((z) => [planche(bois, [0.56, 0.7, 0.3], [0.64, 0.35, z * 0.47]), ...[0.16, 0.38, 0.6].map((y) => planche(sombre, [0.012, 0.18, 0.25], [0.355, y, z * 0.47]))]),
    planche(bois, [0.44, 0.045, 0.46], [-0.06, 0.45, 0]), planche(bois, [0.045, 0.62, 0.44], [-0.29, 0.76, 0], [0, 0, 0.08]),
    ...[-1, 1].flatMap((z) => [-0.24, 0.13].map((x) => planche(sombre, [0.04, 0.45, 0.04], [x, 0.22, z * 0.19]))),
    peint(new THREE.CylinderGeometry(0.06, 0.08, 0.05, 14).translate(0.8, 0.845, -0.47), 0xb58c3a), peint(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8).translate(0.8, 0.94, -0.47), 0xb58c3a),
    peint(new THREE.SphereGeometry(0.05, 14, 10).translate(0.8, 1.03, -0.47), 0xb58c3a),
    peint(new THREE.CylinderGeometry(0.026, 0.034, 0.05, 10).translate(0.74, 0.848, 0.34), 0x1a1a20), planche(0xf3ead2, [0.2, 0.012, 0.28], [0.66, 0.829, 0.5], [0, 0.2, 0]), planche(0xf0e4c6, [0.2, 0.01, 0.28], [0.64, 0.84, 0.48], [0, -0.1, 0]),
  ]);
}

// Le titre de son grand livre, en lettres d'or sur le cuir.
function titre() {
  const toile = globalThis.document?.createElement('canvas');
  const ctx = toile?.getContext?.('2d');
  if (!ctx) return null;
  Object.assign(toile, { width: 512, height: 716 });
  ctx.fillStyle = '#1f3b2a';
  ctx.fillRect(0, 0, 512, 716);
  ctx.strokeStyle = ctx.fillStyle = '#d8b25a';
  ctx.lineWidth = 7;
  ctx.strokeRect(26, 26, 460, 664);
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, 428, 632);
  ctx.textAlign = 'center';
  [['L’Origine', 'italic 700 82px', 190], ['des', 'italic 500 50px', 268], ['espèces', 'italic 700 88px', 358], ['Charles Darwin', '600 38px', 630]].forEach(([texte, style, y]) => { ctx.font = `${style} Georgia, 'Times New Roman', serif`; ctx.fillText(texte, 256, y); });
  // Un petit arbre, comme dans son carnet.
  ctx.lineWidth = 5;
  const branche = (x, y, a, l) => {
    if (l < 12) return;
    const [x2, y2] = [x + Math.cos(a) * l, y - Math.sin(a) * l];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    branche(x2, y2, a + 0.5, l * 0.68);
    branche(x2, y2, a - 0.42, l * 0.72);
  };
  branche(256, 560, Math.PI / 2, 52);
  const texture = new THREE.CanvasTexture(toile);
  return Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
}

// Un grand livre posé à plat : deux plats, deux blocs de pages. Fermé, celui de droite s'est rabattu sur l'autre.
function grandLivre() {
  const [l, h] = [0.25, 0.35];
  const cuir = new THREE.MeshStandardMaterial({ color: 0x1f3b2a, roughness: 0.62 });
  const pages = new THREE.MeshStandardMaterial({ color: 0xefe3c4, roughness: 0.95 });
  const plat = new THREE.MeshStandardMaterial({ map: titre(), color: 0xffffff, roughness: 0.5, metalness: 0.08 });
  const moitie = (cote) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(l, 0.008, h).translate(cote * l / 2, 0.004, 0), cuir), new THREE.Mesh(new THREE.BoxGeometry(l * 0.95, 0.026, h * 0.95).translate(cote * l * 0.475, 0.021, 0), pages));
    return g;
  };
  const [gauche, droite, livre] = [moitie(-1), moitie(1), new THREE.Group()];
  // Le titre est sous le plat de gauche : on ne le lit que livre fermé.
  const couverture = new THREE.Mesh(new THREE.PlaneGeometry(l, h).rotateX(Math.PI / 2).rotateY(Math.PI).translate(-l / 2, -0.0008, 0), plat);
  gauche.add(couverture);
  livre.add(gauche, droite);
  livre.traverse((o) => { o.castShadow = true; });
  return Object.assign(livre, { gauche, droite });
}

export class Faune {
  constructor(vue, apparence) {
    this.vue = vue;
    this.temps = 0;
    this.menagerie = new Menagerie();
    this.epoques = new Epoques();
    this.sacoche = new Sacoche(vue);
    this.partants = []; // ceux qui s'en vont : { qui, depuis, x, y, sens, rayon }
    this.connus = new Map(); // tirs vus à l'image précédente
    this.envols = []; // là où un nuage de feuilles doit s'ouvrir, pour naturaliste.js
    // Ce que lui prête le combat en cours (partie.js) ; dans une vitrine, il n'y a rien.
    this.tirs = () => [];
    this.sol = () => 0;

    const vert = new THREE.MeshStandardMaterial({ color: 0x4d7a34, roughness: 0.75 });
    const feuille = translucide(new THREE.MeshStandardMaterial({ color: 0x6fa544, roughness: 0.6, side: THREE.DoubleSide }), { teinte: [1.25, 1.25, 0.45], force: 0.9 });
    this.liane = new Tiges(2, 40, 7, vert);
    this.feuillage = new Feuillage(FEUILLES, 5, feuille);
    const decor = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.decors = Object.fromEntries(Object.entries({ barque, rocher, bureau }).map(([nom, dessiner]) => [nom, Object.assign(new THREE.Mesh(dessiner(), decor), { castShadow: true, receiveShadow: true })]));
    this.livre = grandLivre();
    this.objets = [...this.menagerie.objets, ...this.epoques.objets, this.liane.maille, this.feuillage.maille, ...Object.values(this.decors), this.livre]; // à placer dans la scène
    for (const o of this.objets) o.visible = false;
    this.eclat = apparence.eclat;
  }

  // `lieu` : où la vue dessine le combattant ; `h` : secondes écoulées.
  maj(c, attaque, lieu, visible, alpha, h) {
    this.temps += h;
    this.menagerie.vider();
    for (const o of [this.liane.maille, this.feuillage.maille, ...Object.values(this.decors), this.livre]) o.visible = false;
    const scene = sceneDe(c);
    const image = attaque ? Math.max(0, c.action.image - 1 + alpha) : 0;
    const geste = attaque && c.moveset.animations[attaque.animation]?.faune;
    this.majTirs(c, alpha, h);
    if (visible && scene) this.jouer(scene, c.imageEtat, lieu, c.sens);
    else if (visible) this.flaner(c);
    this.majGeste(c, attaque, geste, image, lieu, visible);
    this.partir(h);
    this.sacoche.maj(c, geste === 'sacoche' ? attaque : null, image, h);
    const acte = attaque?.faune;
    this.epoques.maj(acte, image, attaque ? attaque.duree.preparation + attaque.duree.active : 0, lieu, this.temps);
    if (acte) this.peupler(acte, image, lieu);
    this.menagerie.finir();
  }

  // ---------- ce qu'il a lancé ----------
  majTirs(c, alpha, h) {
    const vus = new Map();
    for (const p of this.tirs()) {
      const [x, y] = [lerp(p.xPrecedent, p.x, alpha), lerp(p.yPrecedent, p.y, alpha)];
      vus.set(p.id, { qui: p.tir.genre, x, y, x2: p.x2, y2: p.y2, sens: p.sens, rayon: p.rayon, bec: p.tir.bec, victime: p.captif, depuis: 0, pas: x * 9 });
      const age = p.age + alpha;
      if (p.tir.genre === 'pinson') this.fuser(vus.get(p.id), age);
      else if (p.tir.genre === 'liane') this.tresser(vus.get(p.id), 1, p.captif !== null);
      else this.courir(vus.get(p.id), clamp(age / 5, 0.2, 1), p.portee);
    }
    // Un tir vient de finir : son animal repart, sa plante se rétracte.
    for (const [id, tir] of this.connus) if (!vus.has(id) && h > 0) this.partants.push(tir);
    if (h > 0 || vus.size) this.connus = vus;
  }

  // Le pinson file droit, par à-coups d'ailes, en ondulant à peine.
  fuser({ x, y, sens, bec }, age) {
    const plane = vol(this.temps, 17) > 0.5;
    const taille = { fin: 0.44, moyen: 0.5, gros: 0.58 }[bec] * clamp(age / 3, 0.4, 1);
    this.menagerie.pinson({ x, y: y + 0.05 * vol(this.temps, 15), lacet: face(sens) + 0.22 * sens, cabre: 0.1 * Math.cos(this.temps * 15), aile: plane ? 0.15 : vol(this.temps, 62), plie: plane ? 0.55 : 0, taille, bec });
  }

  courir({ qui, x, y, sens, rayon }, part, portee = 9) {
    const sol = y - rayon;
    const pas = x * sens;
    if (qui === 'lezard') this.menagerie.lezards.poser({ x: x - sens * 0.05, y: sol, z: 0.1, lacet: face(sens) + 0.12 * sens, longueur: 1 * part, pas: pas * 9, bouge: 1.3 });
    if (qui === 'iguane') this.menagerie.iguanes.poser({ x: x - sens * 0.1, y: sol, z: 0.1, lacet: face(sens) + 0.16 * sens, longueur: 1.75 * part, pas: pas * 5, queue: portee < 1.2 ? 0.9 * (1.2 - portee) : 0, dresse: 0.5 });
    if (qui === 'tortue') this.menagerie.tortue({ x, y: sol, z: 0.05, lacet: face(sens) + 0.14 * sens, taille: 0.78 * part, pas: pas * 6.5, regard: 0.2 });
  }

  // Une liane, de la main de Darwin à celui qu'elle a pris, ou à son bout : des vrilles, et des feuilles tout du long.
  tresser({ x, y, x2, y2, sens, victime }, part, prise) {
    // Elle sort de terre là où les graines sont tombées ; lancée en l'air, elle part d'elles.
    const [dx, dy] = [x2 ?? x, y2 ?? y];
    const sol = this.sol(dx, dy);
    const de = vec(dx, dy - sol < 1.3 ? sol - 0.03 : dy - 0.25, 0.12);
    const a = vec(lerp(de.x, x, part), lerp(de.y, y, part), 0.12);
    const loin = Math.abs(a.x - de.x);
    if (loin < 0.05) return;
    for (const k of [0, 1]) {
      const cles = Array.from({ length: 8 }, (_, i) => {
        const t = i / 7;
        const ondule = Math.sin(t * 9 + k * 2.6 + this.temps * 3) * 0.11 * Math.sin(Math.min(1, t * 1.15) * Math.PI);
        return vec(lerp(de.x, a.x, t), lerp(de.y, a.y, t) + ondule + 0.12 * Math.sin(t * Math.PI), 0.12 + Math.cos(t * 9 + k * 2.6) * 0.1);
      });
      // Autour de celui qu'elle retient, elle s'enroule.
      if (prise && victime !== null) for (let i = 1; i <= 14; i += 1) { const b = i * 0.95 + k * Math.PI; cles.push(vec(a.x + Math.cos(b) * 0.34, a.y - 0.42 + i * 0.062, Math.sin(b) * 0.34)); }
      const epais = [0.046, 0.026][k];
      this.liane.poser(k, courbe(cles, 40), (t) => (t > 0.995 ? 0.001 : epais * lerp(1.1, 0.35, t)), vec(0, 0, 1));
      if (k) continue;
      for (let i = 0; i < FEUILLES; i += 1) {
        const t = (i + 0.6) / FEUILLES;
        const [pied] = courbe(cles, 2, t * 0.97, 1);
        const cote = i % 2 ? 1 : -1;
        const bout = pied.clone().add(vec(sens * 0.1, cote * 0.15 * (0.7 + 0.5 * sort(i)), 0.1 * (sort(i, 1) - 0.2)).multiplyScalar(0.55 + 0.45 * part));
        this.feuillage.poser(i, courbe([pied, pied.clone().lerp(bout, 0.5).add(vec(0, 0.02 * cote, 0.03)), bout], 5), (u) => 0.1 * Math.sin(Math.PI * clamp(u * 0.94 + 0.05, 0, 1)) ** 0.8, vec(0, 0.3, 1));
      }
    }
    this.liane.maille.visible = this.feuillage.maille.visible = true;
  }

  // Leur travail fait, ils s'en vont : l'oiseau vers le ciel, le reptile au ras du sol, la plante dans sa graine.
  partir(h) {
    for (const p of this.partants) {
      p.depuis += h * 60;
      const t = clamp(p.depuis / DEPART, 0, 1);
      const reste = 1 - portion(t, 0.55, 1);
      const { qui, sens } = p;
      if (qui === 'pinson') this.menagerie.pinson({ x: p.x + sens * 1.2 * t, y: p.y + 2.6 * t * t + 0.3 * t, z: -0.8 * t, lacet: face(sens) + 0.5 * sens, cabre: 0.7, aile: vol(this.temps, 62), taille: 0.5 * reste, bec: p.bec });
      if (qui === 'lezard') this.menagerie.lezards.poser({ x: p.x + sens * 1.5 * t, y: p.y - p.rayon, z: 0.1 - 1.2 * t, lacet: face(sens) + 0.7 * sens, longueur: reste, pas: p.x * 9 + t * 30, bouge: 1.3 });
      // Il se retourne d'un bloc, et sa queue balaie tout autour de lui.
      if (qui === 'iguane') this.menagerie.iguanes.poser({ x: p.x, y: p.y - p.rayon, z: 0.1, lacet: face(sens) + 0.16 * sens - sens * 4.4 * portion(t, 0, 0.42), longueur: 1.75 * reste, queue: sens * 1.5 * Math.sin(portion(t, 0, 0.5) * Math.PI), pas: t * 8, dresse: 0.8 });
      if (qui === 'tortue') this.menagerie.tortue({ x: p.x, y: p.y - p.rayon, z: 0.05, lacet: face(sens) + 0.14 * sens, taille: 0.78 * (0.3 + 0.7 * reste) * (t < 1 ? 1 : 0), marche: 0, rentre: portion(t, 0, 0.3), tasse: portion(t, 0.05, 0.3) });
      if (qui === 'liane') this.tresser(p, 1 - t, false);
      if (qui === 'marin') this.menagerie.marin({ x: p.x + sens * 3.2 * t, y: p.y + 3.4 * t, z: -0.4 * t, lacet: face(sens) + 0.3 * sens, cabre: 0.3, aile: vol(this.temps, 13), retard: -Math.cos(this.temps * 13), taille: p.taille * (1 - portion(t, 0.75, 1)) });
      if (t >= 1 && qui !== 'pinson' && qui !== 'liane' && qui !== 'marin') this.envols.push({ x: p.x, y: p.y - p.rayon + 0.1 });
    }
    this.partants = this.partants.filter((p) => p.depuis < DEPART);
  }

  // ---------- les animaux qui frappent près de lui ----------
  majGeste(c, attaque, geste, image, lieu, visible) {
    const porteur = geste === 'beagle' && visible;
    // Lâché, interrompu ou arrivé, le grand oiseau repart de son côté.
    if (this.porteur && !porteur) this.partants.push({ qui: 'marin', depuis: 0, sens: c.sens, taille: 1.5, ...this.porteur });
    this.porteur = null;
    if (!visible || !geste) return;
    const { preparation: p, active } = attaque.duree;
    const fin = p + active;
    const { menagerie, temps } = this;
    const { x, y } = lieu;
    const [sens, lacet] = [c.sens, face(c.sens)];
    const la = portion(image, p - 6, p - 1) * (1 - portion(image, fin + 6, fin + 15)); // il surgit, puis s'en va
    const course = portion(image, p, fin);
    if (geste === 'pousse' && la > 0.02) {
      const avance = lerp(attaque.zone.x, attaque.zoneFin.x, course);
      menagerie.tortue({ x: x + sens * avance, y, z: 0.1, lacet: lacet + 0.14 * sens, taille: 0.6 * la, pas: avance * 9, rentre: 0.55 * (1 - portion(image, fin, fin + 5)), regard: 0.1 });
    }
    if (geste === 'cortege' && la > 0.02) {
      for (const cote of [1, -1]) {
        const avance = lerp(attaque.zone.x, attaque.zoneFin.x, course);
        menagerie.tortue({ x: x + cote * avance, y, z: 0.15, lacet: face(cote) + 0.18 * cote, taille: 0.56 * la, pas: avance * 11, rentre: 0.4 });
      }
    }
    if (geste === 'queue' && la > 0.02) {
      // Il fait volte-face : la queue passe devant.
      const volte = portion(image, p - 5, p + 3);
      menagerie.iguanes.poser({ x: x + sens * (0.72 + 0.1 * volte), y, z: 0.25, lacet: lacet + sens * (0.2 + 3.1 * volte), longueur: 1.9 * la, queue: -sens * 1.3 * Math.sin(volte * Math.PI) - sens * 0.25, pas: volte * 5, dresse: 0.9 });
    }
    if (geste === 'envol') {
      [[1.05, 0], [-0.2, 5], [0.45, 11]].forEach(([cote, retard], i) => {
        const t = (image - p - retard) / 26;
        if (t < 0 || t > 1) return;
        const monte = 1 - (1 - t) ** 1.6;
        menagerie.pinson({
          x: x + sens * (0.15 + cote * monte * 1.15), y: y + 1.05 + monte * 2.6, z: 0.25 - 0.3 * t + 0.2 * i, lacet: cote > 0.2 ? lacet + 0.3 * sens : lacet + Math.PI - 0.3 * sens, cabre: 0.95 - 0.3 * t,
          aile: vol(temps, 55, i), taille: 0.56 * portion(t, 0, 0.12) * (1 - portion(t, 0.8, 1)), bec: ['moyen', 'fin', 'gros'][i],
        });
      });
    }
    if (geste === 'nuee') {
      for (let i = 0; i < 7; i += 1) {
        const t = clamp((image - p + 3 - i * 0.6) / (active + 12), 0, 1);
        if (t <= 0 || t >= 1) continue;
        const a = t * 7 + (i / 7) * TOUR;
        const large = 0.2 + 0.5 * Math.sin(t * Math.PI);
        menagerie.pinson({ x: x + Math.cos(a) * large, y: y + 1.5 + t * 1.7 + 0.1 * Math.sin(a * 2), z: Math.sin(a) * large * 0.8, lacet: -a - Math.PI / 2, cabre: 0.4, penche: 0.4, aile: vol(temps, 58, i * 2), taille: 0.4 * Math.sin(t * Math.PI) ** 0.4, bec: ['fin', 'moyen', 'gros'][i % 3] });
      }
    }
    if (geste === 'fregate') {
      const t = (image - p + 7) / (active + 24);
      if (t > 0 && t < 1) menagerie.marin({ x: x - sens * 0.5 + sens * 0.9 * t, y: y + 0.3 + 4.4 * t ** 0.8, z: -0.15, lacet: lacet + 0.35 * sens, cabre: 1.05 - 0.4 * t, aile: vol(temps, 24), retard: -Math.cos(temps * 24), taille: 1.35 * portion(t, 0, 0.16) * (1 - portion(t, 0.82, 1)) });
    }
    if (porteur) {
      // Il plonge vers lui, l'attrape par les bretelles de la sacoche, et l'emporte.
      const vient = portion(image, p - 11, p - 1);
      const bat = vol(temps, 17);
      const ici = { x: x - sens * (0.1 + 2.2 * (1 - vient)), y: y + 2.02 + 2.4 * (1 - vient) + 0.07 * bat };
      if (vient > 0) menagerie.marin({ ...ici, z: -0.05, lacet: lacet + 0.32 * sens + 0.1 * c.vx * 0.1, cabre: 0.22, aile: bat, retard: -Math.cos(temps * 17), taille: 1.5 * portion(vient, 0, 0.2) });
      if (vient > 0.5) this.porteur = ici;
    }
  }

  // ---------- le Smash Final ----------
  // Les espèces de chaque époque traversent l'arène et frappent au passage.
  peupler(acte, image, { x, y }) {
    const { menagerie, temps } = this;
    if (acte === 'arbre') {
      const t = portion(image, 0, 90);
      for (let i = 0; i < 9; i += 1) { const a = i * 0.7 + t * 9; menagerie.pinson({ x: x + Math.cos(a) * (1.6 + t * 6), y: y + 2.4 + i * 0.3 + t * 4, z: Math.sin(a) * 1.4 - 1, lacet: -a - Math.PI / 2, cabre: 0.25, aile: vol(temps, 50, i), taille: 0.42 * (1 - portion(t, 0.55, 0.9)) }); }
      return;
    }
    const [page, tourne] = this.epoques.page(image);
    if (image < 56) return;
    const traverser = (nombre, dessiner) => {
      for (let i = 0; i < nombre; i += 1) {
        const cote = i % 2 ? -1 : 1;
        const t = ((image * 0.026 * (0.8 + 0.4 * sort(i, page)) + sort(i, page + 3)) % 1);
        const px = x + cote * (t * 17 - 8.5);
        dessiner({ x: px, cote, i, la: Math.sin(t * Math.PI) ** 0.3 * (1 - tourne), z: -0.9 + 1.5 * sort(i, 5) });
      }
    };
    const sol = (px) => Math.max(this.sol(px, y + 2), y - 3);
    if (page === 1) traverser(9, ({ x: px, cote, i, la, z }) => menagerie.pinson({ x: px, y: y + 0.7 + 2.6 * sort(i, 8) + 0.2 * vol(temps, 6, i), z, lacet: face(cote), aile: vol(temps, 46, i), taille: 0.55 * la, bec: ['fin', 'moyen', 'gros'][i % 3] }));
    if (page === 2) traverser(3, ({ x: px, cote, i, la, z }) => menagerie.tortue({ x: px, y: sol(px), z, lacet: face(cote), pas: image * 0.5 + i, taille: 0.75 * la }));
    if (page === 3) traverser(6, ({ x: px, cote, la, z }) => menagerie.lezards.poser({ x: px, y: sol(px), z, lacet: face(cote), longueur: 1.25 * la, pas: px * cote * 8, bouge: 1.3 }));
    if (page === 4) traverser(5, ({ x: px, cote, la, z }) => menagerie.iguanes.poser({ x: px, y: sol(px), z, lacet: face(cote), longueur: 2.1 * la, pas: px * cote * 4.5, dresse: 0.6 }));
    if (page === 5) {
      traverser(4, ({ x: px, cote, i, la, z }) => menagerie.marin({ x: px, y: y + 1.6 + 2 * sort(i, 8), z: z - 0.4, lacet: face(cote), aile: vol(temps, 14, i), retard: -Math.cos(temps * 14 + i), taille: 1.2 * la }));
      traverser(3, ({ x: px, cote, la, z }) => menagerie.iguanes.poser({ x: px, y: sol(px), z, lacet: face(cote), longueur: 1.8 * la, pas: px * cote * 5 }));
      const vient = portion(image, 186, 206);
      menagerie.tortue({ x: x + 3.4 - 1.2 * vient, y: sol(x + 2.6), z: 0.5, lacet: Math.PI + 0.25, taille: 1.1 * vient, pas: image * 0.25 });
    }
  }

  // ---------- au repos ----------
  // Un point juste au-dessus de la main qui lui est tendue.
  doigt(c, dessus) {
    const { modele } = this.vue;
    const os = modele?.os[c.sens > 0 ? 'mainG' : 'mainD'];
    if (!os) return null;
    const bout = vec().setFromMatrixPosition(os.matrixWorld);
    const coude = vec().setFromMatrixPosition(os.parent.matrixWorld);
    return bout.add(bout.clone().sub(coude).normalize().multiplyScalar(0.14)).add(vec(0, dessus, 0.02));
  }

  // Un papillon vient, se pose sur sa main, puis s'en va pendant qu'il le note.
  flaner(c) {
    const { nom, part } = this.vue.figure;
    const pose = nom === 'papillon' && part > 0.5;
    this.butine = clamp((this.butine ?? 0) + (pose ? 1 / 46 : -1 / 70), 0, 1);
    if (c.etat !== 'repos') this.butine = 0;
    if (this.butine <= 0) return;
    const ici = (pose && this.doigt(c, 0.05)) || this.fleur;
    if (!ici) return;
    this.fleur = ici;
    const loin = (1 - portion(this.butine, 0, 0.8)) * (pose ? 1 : 1.2);
    const a = this.temps * 3.2;
    this.menagerie.papillon({
      x: ici.x + Math.cos(a) * loin * 0.5 + c.sens * loin * 0.7, y: ici.y + loin * 0.9 + 0.08 * loin * vol(this.temps, 9), z: ici.z + Math.sin(a) * loin * 0.4 + loin * 0.3,
      lacet: loin > 0.05 ? -a : 0.9 * c.sens, cabre: 0.25, ouvre: loin > 0.02 ? 0.5 + 0.5 * vol(this.temps, 34) : 0.72 + 0.28 * vol(this.temps, 2.2), taille: 0.09 * portion(this.butine, 0, 0.15),
    });
  }

  // ---------- entrée et victoires ----------
  jouer({ faune }, image, { x, y, z }, sens) {
    const { decors, menagerie, temps } = this;
    const poser = (nom, px, taille = 1, dy = 0, tour = 0) => {
      const o = decors[nom];
      o.visible = taille > 0.01;
      o.position.set(px, y + dy, z);
      o.rotation.set(0, face(sens) + tour * sens, 0);
      o.scale.setScalar(Math.max(0.01, taille));
      return o;
    };
    if (faune === 'barque') {
      const part = portion(image, 62, 96);
      const coque = poser('barque', x - sens * (0.55 + 1.7 * part), 1 - part, -0.04 - 0.3 * part, 0.16);
      coque.rotation.z = 0.05 * vol(temps, 3) * (1 - part);
      coque.position.z = z - 0.1;
    }
    if (faune === 'rocher') {
      poser('rocher', x - sens * 0.02, portion(image, 0, 12));
      const vient = portion(image, 72, 98);
      const part = portion(image, 172, 206);
      const ici = (image < 190 && this.doigt({ sens }, 0.065)) || this.perchoir;
      if (!ici || vient <= 0 || part >= 1) return;
      this.perchoir = ici;
      const loin = image < 120 ? 1 - vient : part * 1.6;
      menagerie.pinson({ x: ici.x + sens * loin * 1.9, y: ici.y + loin * 1.6, z: ici.z + 0.2 * loin, lacet: face(sens) + (image < 120 ? Math.PI : 0) + 0.5 * sens, cabre: loin > 0.02 ? 0.25 : 0, aile: loin > 0.02 ? vol(temps, 58) : 0, plie: loin > 0.02 ? 0 : 1, taille: 0.21 * (1 - portion(part, 0.7, 1)) });
    }
    if (faune === 'compagne') {
      const vient = portion(image, 0, 34);
      menagerie.tortue({ x: x + sens * (0.62 + 1.1 * (1 - vient)), y, z: z + 0.1, lacet: face(sens) - 0.5 * sens, taille: 0.65 * portion(image, 0, 8), pas: image * 0.24 * (1 - vient) + 1, marche: 1 - vient, regard: 0.6 + 0.25 * vol(temps, 1.3) });
    }
    if (faune === 'bureau') {
      const la = portion(image, 0, 10);
      poser('bureau', x, la);
      const { livre } = this;
      const ferme = portion(image, 144, 164);
      livre.visible = la > 0.01;
      livre.scale.setScalar(la);
      livre.position.set(x + sens * 0.52, y + 0.826, z);
      // Ouvert, il est tourné vers lui ; fermé, il le redresse, et la caméra lit son titre.
      const debout = portion(image, 166, 190);
      livre.quaternion.setFromEuler(new THREE.Euler(0, face(sens) - Math.PI / 2, 0)).slerp(DEBOUT, debout);
      livre.position.add(vec((0.03 * sens - 0.125) * debout, 0.168 * debout, -0.02 * debout));
      livre.gauche.rotation.z = -Math.PI * ferme;
      livre.gauche.position.y = 0.068 * ferme;
    }
  }

  detruire() {
    this.menagerie.detruire();
    this.epoques.detruire();
    const vus = new Set([this.liane.maille, this.feuillage.maille].flatMap((m) => [m.geometry, m.material]));
    for (const o of [...Object.values(this.decors), this.livre]) o.traverse(({ geometry, material }) => { if (geometry) vus.add(geometry).add(material); if (material?.map) vus.add(material.map); });
    for (const ressource of vus) ressource.dispose();
  }
}
