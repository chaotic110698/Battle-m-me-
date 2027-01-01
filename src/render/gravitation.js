// Ce qui tombe, tourne et attire autour d'Isaac Newton : ses pommes, son pendule, ses mines, les rayons de son prisme, la sphère
// céleste qui l'emporte, le pommier de son entrée. Rien ici ne décide : tout suit la simulation (projectiles, zones, coup en
// cours) ou la mise en scène. Le ciel de son Smash Final est dessiné dans systeme.js, et les particules dans mecanicien.js.
// Dans une animation, `gravite` nomme ce qui l'accompagne (src/data/personnages/newton.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIGURES } from '../data/figures.js';
import { sort } from './animaux.js';
import { rocher } from './faune.js';
import { matierePhoto, translucide } from './matiere.js';
import { portion, sceneDe } from './mouvement.js';
import { Systeme } from './systeme.js';
import { Feuillage, Tiges, courbe } from './vegetal.js';

const { clamp, lerp } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PUITS = 5; // anneaux de gravité visibles à la fois : une mine, des champs, une onde
const RAYONS = 16; // deux éventails : celui qui part, et celui qui s'éteint
const ETEINT = 16; // images : ce que met un rayon à s'éteindre une fois arrivé
const CHUTE = 22; // images : d'une branche au sol
const BRANCHES = 15;
const FEUILLES = 760;
const LAITON = 0xd9a64e;
const ACIER = 0xb9c2cc;
const [m, q, s, t, axe, couleur] = [new THREE.Matrix4(), new THREE.Quaternion(), vec(), vec(), vec(), new THREE.Color()];

// Des objets tous pareils, dessinés d'un coup. On vide, on pose ce que l'on veut voir, on finit.
export class Lot {
  constructor(geometrie, materiau, nombre) {
    this.maille = new THREE.InstancedMesh(geometrie, materiau, nombre);
    this.nombre = nombre;
    Object.assign(this.maille, { frustumCulled: false, castShadow: true, receiveShadow: true });
    for (let i = 0; i < nombre; i += 1) this.maille.setColorAt(i, couleur.set(0xffffff));
    this.vider();
  }

  vider() { this.maille.count = 0; }

  // `taille` : un nombre, ou trois. `tourne` : angles d'Euler, ou quaternion.
  poser(x, y, z, taille = 1, tourne = null, teinte = 0xffffff) {
    const i = this.maille.count;
    if (i >= this.nombre || !(Array.isArray(taille) ? taille[0] : taille)) return;
    if (tourne?.isQuaternion) q.copy(tourne);
    else q.setFromEuler(new THREE.Euler(...(tourne ?? [0, 0, 0])));
    m.compose(t.set(x, y, z), q, Array.isArray(taille) ? s.set(...taille) : s.setScalar(taille));
    this.maille.setMatrixAt(i, m);
    this.maille.setColorAt(i, couleur.set(teinte));
    this.maille.count = i + 1;
  }

  finir() {
    this.maille.visible = this.maille.count > 0;
    this.maille.instanceMatrix.needsUpdate = true;
    this.maille.instanceColor.needsUpdate = true;
  }
}

// Une pomme d'un rayon de 1 : creusée en haut et en bas, rouge, plus claire d'un côté, sa queue et une petite feuille.
export function pomme() {
  const profil = Array.from({ length: 19 }, (_, i) => {
    const a = (i / 18) * Math.PI;
    const r = Math.sin(a) * (1.02 + 0.07 * Math.cos(a));
    return new THREE.Vector2(Math.max(0, r), -Math.cos(a) * 0.92 - (i > 14 ? 0.055 * (i - 14) : 0) + (i < 3 ? 0.06 * (3 - i) : 0));
  });
  const fruit = new THREE.LatheGeometry(profil, 26);
  const teinter = (g, peindre) => {
    const { position } = g.attributes;
    const c = new THREE.Color();
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => { peindre(c, position.getX(i), position.getY(i), position.getZ(i), i); return c.toArray(); }).flat(), 3));
    return g;
  };
  const [vert, sombre] = [new THREE.Color(0xd9b04a), new THREE.Color(0x7d0f14)];
  teinter(fruit, (c, x, y, z) => {
    const a = Math.atan2(z, x);
    c.set(0xc4202a).lerp(sombre, 0.35 + 0.3 * Math.sin(a * 13) * Math.sin(a * 5 + 1)).lerp(vert, clamp((y - 0.5) * 1.5, 0, 0.6) + 0.35 * clamp(Math.cos(a - 0.7) - 0.55, 0, 1));
  });
  const queue = teinter(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 6).rotateZ(-0.25).translate(0.07, 0.95, 0), (c) => c.set(0x4a3320));
  const feuille = teinter(new THREE.SphereGeometry(0.3, 8, 5).scale(1, 0.14, 0.5).rotateZ(0.5).translate(0.38, 1.08, 0), (c) => c.set(0x5f8f38));
  return mergeGeometries([fruit, queue, feuille]);
}

// ---------- la gravité, rendue visible ----------
// Des cercles concentriques qui se resserrent vers un centre. Posés à plat, ce sont ceux d'une mine ; face à la caméra, un champ.
const anneaux = () => new THREE.ShaderMaterial({
  uniforms: { teinte: { value: new THREE.Color() }, temps: { value: 0 }, force: { value: 0 }, serre: { value: 0 }, sens: { value: 1 }, plein: { value: 0 } },
  vertexShader: 'varying vec2 vLieu; void main() { vLieu = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform vec3 teinte; uniform float temps; uniform float force; uniform float serre; uniform float sens; uniform float plein; varying vec2 vLieu;
    void main() {
      float d = length(vLieu);
      if (d > 1.0) discard;
      float onde = fract(pow(d, 0.72) * (3.0 + serre * 2.0) + sens * temps);
      float trait = smoothstep(0.80, 0.94, onde) * (1.0 - smoothstep(0.94, 1.0, onde));
      float bord = 1.0 - smoothstep(0.78, 1.0, d);
      float coeur = exp(-d * d * 26.0);
      float a = (trait * (0.30 + 0.70 * (1.0 - d)) + coeur * (0.35 + plein) + plein * 0.10 * (1.0 - d)) * bord * force;
      gl_FragColor = vec4(teinte * a * 1.9, a * (0.10 + 0.35 * plein));
    }`,
  transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
});

// Un rayon de lumière, d'un point à un autre : vif au départ, il s'éteint au bout.
const rayon = () => new THREE.ShaderMaterial({
  uniforms: { teinte: { value: new THREE.Color() }, force: { value: 0 }, reste: { value: 1 } },
  vertexShader: 'varying vec2 vLieu; void main() { vLieu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform vec3 teinte; uniform float force; uniform float reste; varying vec2 vLieu;
    void main() {
      float v = abs(vLieu.y * 2.0 - 1.0);
      float a = (exp(-v * v * 9.0) * 0.55 + exp(-v * v * 90.0)) * (1.0 - smoothstep(0.90, 1.0, v)) * smoothstep(0.0, 0.03, vLieu.x) * (1.0 - smoothstep(0.82, 1.0, vLieu.x)) * force * reste;
      gl_FragColor = vec4((teinte * 1.9 + vec3(0.5) * exp(-v * v * 140.0)) * a, a * 0.12);
    }`,
  transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
});

// L'arc-en-ciel d'une victoire : il sort du prisme et passe au-dessus de lui.
const arc = () => new THREE.ShaderMaterial({
  uniforms: { part: { value: 0 }, force: { value: 0 } },
  vertexShader: 'varying vec2 vLieu; void main() { vLieu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float part; uniform float force; varying vec2 vLieu;
    vec3 spectre(float t) { return clamp(vec3(abs(t * 5.2 - 3.0) - 1.0, 2.0 - abs(t * 5.2 - 2.0), 2.0 - abs(t * 5.2 - 4.0)), 0.0, 1.0); }
    void main() {
      float a = smoothstep(0.0, 0.16, vLieu.y) * (1.0 - smoothstep(0.84, 1.0, vLieu.y)) * (1.0 - smoothstep(part - 0.06, part, vLieu.x)) * force;
      gl_FragColor = vec4(spectre(1.0 - vLieu.y) * a * 0.85, a * 0.16);
    }`,
  transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
});
// Une bande en arc de cercle ; u : d'un bout à l'autre, v : du bord intérieur au bord extérieur.
function bande(dedans, dehors, debut, ouverture, pas = 48) {
  const g = new THREE.PlaneGeometry(1, 1, pas, 1);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const [a, r] = [debut + uv.getX(i) * ouverture, lerp(dedans, dehors, uv.getY(i))];
    position.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r, 0);
  }
  return g;
}

// La sphère céleste : trois cercles de laiton autour d'un globe.
function spherique() {
  const cercle = (r, e, x, y) => new THREE.TorusGeometry(r, e, 8, 44).rotateX(x).rotateY(y);
  return mergeGeometries([cercle(1, 0.035, 0, 0.3), cercle(0.96, 0.03, Math.PI / 2, 0), cercle(0.92, 0.045, Math.PI / 2 - 0.41, 0), cercle(0.9, 0.022, 0, 1.7), new THREE.CylinderGeometry(0.016, 0.016, 2.24, 7)]);
}

// Un pommier, debout à l'origine : un tronc noueux, des branches, et là où vont ses feuilles.
function pommier() {
  const branches = [{ points: [vec(0, -0.1, 0), vec(0.05, 0.7, 0.02), vec(-0.06, 1.35, 0), vec(0.04, 2.0, 0)], de: 0.17, a: 0.10 }];
  const bouts = [];
  for (let i = 1; i < BRANCHES; i += 1) {
    const a = i * 2.4;
    const h = 1.35 + 0.75 * sort(i);
    const l = 0.75 + 0.65 * sort(i, 1);
    const bout = vec(Math.cos(a) * l * 1.25, h + 0.35 + 0.75 * sort(i, 2), Math.sin(a) * l * 0.6);
    branches.push({ points: [vec(0, h - 0.1, 0), vec(Math.cos(a) * l * 0.5, h + 0.24, Math.sin(a) * l * 0.25), bout], de: 0.06, a: 0.012 });
    bouts.push(bout);
  }
  return { branches, bouts };
}

export class Gravitation {
  constructor(vue, apparence) {
    this.vue = vue;
    this.temps = 0;
    this.eclat = new THREE.Color(apparence.eclat);
    this.systeme = new Systeme();
    this.departs = new Map(); // d'où est parti chaque rayon de lumière
    this.eteints = []; // rayons arrivés, qui s'effacent
    // Ce que lui prête le combat en cours (partie.js) ; dans une vitrine, il n'y a rien.
    this.tirs = () => [];
    this.zones = () => [];
    this.sol = () => 0;

    const peint = matierePhoto({ vertexColors: true, roughness: 0.42 }, [0.6, 0.16]); // la peau cirée d'une pomme
    const metal = new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0.95 });
    this.metal = metal;
    this.pommes = new Lot(pomme(), peint, 22);
    this.spheres = new Lot(new THREE.SphereGeometry(1, 22, 14), metal, 14);
    this.tringles = new Lot(new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0), metal, 26);
    this.livres = new Lot(mergeGeometries([new THREE.BoxGeometry(0.24, 0.05, 0.32), new THREE.BoxGeometry(0.02, 0.066, 0.33).translate(-0.12, 0, 0)]), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 4);
    this.lots = [this.pommes, this.spheres, this.tringles, this.livres];
    this.astrolabe = new THREE.Mesh(spherique(), new THREE.MeshStandardMaterial({ color: LAITON, roughness: 0.28, metalness: 0.9 }));
    this.noyau = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: 0x0b1024, emissive: this.eclat, emissiveIntensity: 0.5, roughness: 0.2, metalness: 0.4 }));

    const plan = new THREE.PlaneGeometry(2, 2);
    this.puits = Array.from({ length: PUITS }, () => Object.assign(new THREE.Mesh(plan, anneaux()), { renderOrder: 4 }));
    const bandeau = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
    this.rayons = Array.from({ length: RAYONS + 1 }, () => Object.assign(new THREE.Mesh(bandeau, rayon()), { renderOrder: 7 }));
    this.arc = Object.assign(new THREE.Mesh(bande(1.55, 2.05, 0.1, Math.PI * 0.86), arc()), { renderOrder: 3 });

    const { branches, bouts } = pommier();
    this.bouts = bouts;
    this.bois = new Tiges(BRANCHES, 9, 9, new THREE.MeshStandardMaterial({ color: 0x5b4634, roughness: 0.95 }));
    branches.forEach(({ points, de, a }, n) => this.bois.poser(n, courbe(points, 9), (u) => lerp(de, a, u ** 0.7), vec(0, 0, 1)));
    this.feuilles = new Feuillage(FEUILLES, 4, translucide(new THREE.MeshStandardMaterial({ color: 0x5d8a38, roughness: 0.75, side: THREE.DoubleSide }), { teinte: [1.3, 1.25, 0.4], force: 0.9 }));
    for (let i = 0; i < FEUILLES; i += 1) {
      const b = bouts[i % bouts.length];
      const pied = vec(b.x * (0.55 + 0.6 * sort(i)), b.y + 0.55 * (sort(i, 1) - 0.42), b.z + 0.9 * (sort(i, 2) - 0.5));
      const a = sort(i, 3) * TOUR;
      const bout = pied.clone().add(vec(Math.cos(a) * 0.19, 0.1 * (sort(i, 4) - 0.7), Math.sin(a) * 0.14));
      this.feuilles.poser(i, courbe([pied, pied.clone().lerp(bout, 0.5).add(vec(0, 0.03, 0)), bout], 4), (u) => 0.125 * Math.sin(Math.PI * clamp(u * 0.92 + 0.06, 0, 1)) ** 0.8, vec(0, 0.8, 0.6));
    }
    this.banc = new THREE.Mesh(rocher(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    this.arbre = new THREE.Group(); // le tronc, le feuillage et la pierre où il s'assoit
    this.arbre.add(this.bois.maille, this.feuilles.maille, this.banc);
    for (const o of [this.astrolabe, this.noyau, this.banc]) o.castShadow = true;

    this.seuls = [this.astrolabe, this.noyau, ...this.puits, ...this.rayons, this.arc, this.arbre];
    this.objets = [...this.lots.map(({ maille }) => maille), ...this.seuls, ...this.systeme.objets]; // à placer dans la scène
    for (const o of this.objets) o.visible = false;
  }

  // `lieu` : où la vue dessine le combattant ; `h` : secondes écoulées.
  maj(c, attaque, lieu, visible, alpha, h) {
    this.temps += h;
    for (const lot of this.lots) lot.vider();
    for (const o of this.seuls) o.visible = false;
    [this.nPuits, this.nRayons] = [0, 0];
    const scene = sceneDe(c);
    const image = attaque ? Math.max(0, c.action.image - 1 + alpha) : 0;
    const geste = attaque && c.moveset.animations[attaque.animation]?.gravite;
    this.majTirs(alpha, h);
    this.majZones(alpha);
    if (visible && scene) this.jouer(scene, c.imageEtat + alpha, lieu, c.sens);
    else if (visible && !attaque) this.reposer(c, h);
    if (visible && attaque) this.accompagner(c, attaque, geste, image, lieu);
    this.systeme.maj(attaque?.gravite, image, attaque?.duree.preparation, lieu, this.temps, this, c.sens);
    for (const lot of this.lots) lot.finir();
  }

  // ---------- de quoi dessiner ----------
  // Une tige fine, d'un point à un autre : un fil, une barre, la hampe d'une flèche.
  tige(a, b, r, teinte = ACIER) {
    axe.subVectors(b, a);
    const l = axe.length();
    if (l > 0.001) this.tringles.poser(a.x, a.y, a.z, [r, l, r], new THREE.Quaternion().setFromUnitVectors(Y, axe.divideScalar(l)), teinte);
  }

  // `plat` : posé au sol ; sinon, face à la caméra. `vers` : 1 il attire, -1 il repousse. `plein` : 0 discret, 1 au plus fort.
  anneau(x, y, z, r, force, { plat = false, vers = 1, plein = 0, rythme = 1.1, serre = 0, teinte = this.eclat } = {}) {
    const maille = this.puits[this.nPuits];
    if (!maille || force <= 0.01) return;
    this.nPuits += 1;
    maille.visible = true;
    maille.position.set(x, y, z);
    maille.rotation.set(plat ? -Math.PI / 2 : 0, 0, 0);
    maille.scale.setScalar(Math.max(0.01, r));
    const { uniforms: u } = maille.material;
    u.teinte.value.set(teinte);
    Object.assign(u.temps, { value: this.temps * rythme });
    [u.force.value, u.sens.value, u.plein.value, u.serre.value] = [force, vers, plein, serre];
  }

  faisceau(de, a, large, teinte, force, reste = 1) {
    const maille = this.rayons[this.nRayons];
    const [dx, dy] = [a.x - de.x, a.y - de.y];
    const l = Math.hypot(dx, dy);
    if (!maille || l < 0.05) return;
    this.nRayons += 1;
    maille.visible = true;
    maille.position.set(de.x, de.y, de.z ?? 0.15);
    maille.rotation.z = Math.atan2(dy, dx);
    maille.scale.set(l, large, 1);
    maille.material.uniforms.teinte.value.set(teinte);
    maille.material.uniforms.force.value = force;
    maille.material.uniforms.reste.value = reste;
  }

  // Cinq sphères pendues à une barre. `gauche`, `droite` : de combien s'écartent la première et la dernière (radians).
  // `libre` : la dernière est partie, il n'en reste que quatre.
  pendule(x, y, z, echelle, sens, gauche, droite, libre = false) {
    const [r, l] = [0.085 * echelle, 0.42 * echelle];
    const large = r * 5.6;
    this.tige(vec(x - large, y, z), vec(x + large, y, z), 0.016 * echelle, LAITON);
    for (let i = 0; i < 5; i += 1) {
      const angle = i === 0 ? -gauche : i === 4 ? droite : 0;
      const [px, a] = [x + sens * (i - 2) * r * 2, angle * sens];
      const bas = vec(px + Math.sin(a) * l, y - Math.cos(a) * l, z);
      if (i === 4 && libre) continue;
      this.tige(vec(px, y, z), bas, 0.005 * echelle, 0xe8e4da);
      this.spheres.poser(bas.x, bas.y, bas.z, r, null, ACIER);
    }
  }

  // Le creux d'une main, dans le monde, un peu au-dessus de la paume.
  paume(cote, dessus = 0.05) {
    const { modele } = this.vue;
    const os = modele?.os[`main${cote}`];
    if (!os) return null;
    const bout = vec().setFromMatrixPosition(os.matrixWorld);
    const coude = vec().setFromMatrixPosition(os.parent.matrixWorld);
    return bout.add(bout.clone().sub(coude).normalize().multiplyScalar(0.10)).add(vec(0, dessus, 0.02));
  }

  // ---------- ce qu'il a lancé ----------
  majTirs(alpha, h) {
    const vus = new Map();
    for (const p of this.tirs()) {
      const [x, y] = [lerp(p.xPrecedent, p.x, alpha), lerp(p.yPrecedent, p.y, alpha)];
      const age = p.age + alpha;
      const { genre } = p.tir;
      // Une pomme tourne en volant ; celles du ciel tombent droit.
      if (genre === 'pomme' || genre === 'fruit') this.pommes.poser(x, y, 0.12, p.rayon * (genre === 'pomme' ? 1 : 1.05) * clamp(age / 4, 0.3, 1), [0.3, age * 0.05, genre === 'pomme' ? -p.sens * age * 0.24 : 0.25]);
      if (genre === 'pendule') this.spheres.poser(x, y, 0.14, p.rayon * 1.05, null, ACIER);
      if (genre === 'mine') this.miner(p, x, y, age);
      if (genre === 'rayon') {
        const de = this.departs.get(p.id)?.de ?? { x: p.xPrecedent, y: p.yPrecedent };
        vus.set(p.id, { de, a: { x, y }, teinte: p.tir.couleur, depuis: 0 });
        this.faisceau(de, { x, y }, 0.16, p.tir.couleur, 1.5);
      }
    }
    for (const [id, tir] of this.departs) if (!vus.has(id)) this.eteints.push(tir);
    this.departs = vus;
    for (const e of this.eteints) {
      e.depuis += h * 60;
      const t = clamp(e.depuis / ETEINT, 0, 1);
      this.faisceau(e.de, e.a, lerp(0.16, 0.05, t), e.teinte, 1.5, (1 - t) ** 1.6);
    }
    this.eteints = this.eteints.filter((e) => e.depuis < ETEINT);
  }

  // Un petit noyau sombre ; au sol, des cercles discrets disent où il agit. Déclenché, ils se referment d'un coup.
  miner({ tir, rayon: r, posee, armee, declenchee, reste }, x, y, age) {
    const { portee, delai } = tir.mine;
    const pouls = 1 + 0.10 * Math.sin(this.temps * (declenchee ? 34 : armee ? 5 : 2));
    const fin = clamp(reste / 50, 0, 1);
    const { noyau } = this;
    noyau.visible = true;
    noyau.position.set(x, y, 0.1);
    noyau.scale.setScalar(r * 0.62 * pouls * clamp(age / 6, 0.2, 1) * lerp(0.4, 1, fin));
    noyau.rotation.z = -age * (posee ? 0.02 : 0.3);
    noyau.material.emissiveIntensity = declenchee ? 3.2 : armee ? 0.28 + 0.18 * Math.sin(this.temps * 5) : 0.08;
    const part = clamp(declenchee / delai, 0, 1);
    if (declenchee) {
      this.anneau(x, y - r + 0.03, 0.05, tir.mine.attire.portee, 1.6, { plat: true, plein: 0.6 * part, rythme: 3.4, serre: 0.5 });
      this.anneau(x, y + 0.5, -0.1, tir.mine.attire.portee * (1 - 0.35 * part), 0.55 + 0.5 * part, { plein: 0.4 * part, rythme: 3.4 });
    } else if (posee) this.anneau(x, y - r + 0.02, 0.05, (portee + 0.35) * portion(age, 0, tir.mine.armement), (armee ? 0.62 : 0.28) * fin, { plat: true, rythme: armee ? 0.5 : 0.2 });
  }

  // Là où la pomme a touché, la gravité augmente : des cercles se resserrent, et tout penche vers le bas.
  majZones(alpha) {
    for (const z of this.zones()) {
      if (!z.champ) continue;
      const passe = z.duree - z.reste + alpha;
      const force = portion(passe, 0, 6) * portion(z.reste, 0, 12);
      const plus = z.champ.renforce ? 1.25 : 1;
      this.anneau(z.x, z.y, -0.15, z.rayon * 1.15, 0.95 * force * plus, { plein: 0.34 * plus, rythme: 2.1, serre: 0.4 });
      this.anneau(z.x, this.sol(z.x, z.y) + 0.03, 0.05, z.rayon, 0.8 * force, { plat: true, rythme: 2.1 });
    }
  }

  // ---------- ses gestes ----------
  accompagner(c, attaque, geste, image, { x, y, z }) {
    const { preparation: p, active } = attaque.duree;
    const fin = p + active;
    const { sens } = c;
    if (geste === 'pendule') {
      // La première sphère s'écarte, d'autant plus que l'on charge ; elle retombe, et c'est la dernière qui part.
      const la = portion(image, 0, 5) * (1 - portion(image, fin + 7, fin + 15));
      const leve = (0.55 + 0.5 * clamp((c.action.charge ?? 0) / (attaque.chargeEn ?? 30), 0, 1)) * portion(image, 1, p - 4) * (1 - portion(image, p - 4, p) ** 2);
      const rend = image > p ? 0.28 * Math.exp(-(image - p) / 9) * Math.abs(Math.sin((image - p) * 0.3)) : 0;
      this.pendule(x + sens * 0.70, y + 1.47, z + 0.16, 0.90 * la, sens, leve + rend, 0, image >= p);
    }
    if (geste === 'orbite') {
      // Trois sphères tournent avec la canne, au-dessus de lui.
      const la = portion(image, p - 6, p + 1) * (1 - portion(image, fin, fin + 9));
      for (let i = 0; i < 3; i += 1) {
        const a = (image - p) * 0.42 * sens + (i * TOUR) / 3;
        this.spheres.poser(x + sens * 0.1 + Math.cos(a) * 0.66, y + 2.42 + Math.sin(a) * 0.24, z + Math.sin(a) * 0.6, 0.13 * la, null, i ? ACIER : LAITON);
      }
    }
    if (geste === 'comete') {
      const la = portion(image, p - 2, p + 1) * (1 - portion(image, fin, fin + 6));
      this.spheres.poser(x + sens * 0.1, y + 2.5, z + 0.1, 0.15 * la, null, LAITON);
    }
    if (geste === 'fronde') this.tourner(attaque, image, { x, y, z }, sens);
    if (attaque.gravite === 'onde' || attaque.gravite === 'maree') {
      const t = (image - p) / (active + 9);
      if (t > 0 && t < 1) this.anneau(x, y + 0.04, z, attaque.gravite === 'onde' ? 1.9 : 0.9 + 1.5 * portion(t, 0, 0.5), 1.5 * (1 - t), { plat: true, rythme: 2.6, vers: attaque.gravite === 'onde' ? 1 : -1, plein: 0.3 * (1 - t) });
    }
    if (attaque.gravite === 'poids' && image >= p - 6 && image < fin) this.anneau(x + sens * 0.16, y - 0.15, z - 0.1, attaque.pesanteur.portee * 0.75, 0.6, { rythme: 2.4 });
    if (attaque.animation === 'prisme') this.blanchir(image, p, fin, { x, y, z }, sens);
  }

  // La sphère céleste autour de laquelle il tourne ; lâchée, elle reste un instant derrière lui, puis s'efface.
  tourner(attaque, image, { x, y, z }, sens) {
    const { orbite, debut } = attaque.trajet;
    const la = portion(image, 0, 5) * (1 - portion(image, debut + 2, debut + 14));
    if (image < debut - 1) {
      const main = this.paume('G', 0) ?? vec(x + sens * 0.3, y + 1.7, z);
      this.centre = vec(x + sens * 0.34, y + 1.2 + orbite.rayon, z - 0.05);
      if (la > 0.3) this.tige(main, this.centre, 0.008, LAITON);
    }
    if (!this.centre || la <= 0.02) return;
    const { astrolabe } = this;
    astrolabe.visible = true;
    astrolabe.position.copy(this.centre);
    astrolabe.rotation.set(0.35, this.temps * 2.2, 0.3);
    astrolabe.scale.setScalar(0.30 * la);
    this.spheres.poser(this.centre.x, this.centre.y, this.centre.z, 0.13 * la, null, 0x7fa4d8);
    this.anneau(this.centre.x, this.centre.y, -0.3, 1.05, 0.5 * la, { rythme: 1.8 });
  }

  // Le rayon blanc qui entre dans le prisme, tenu à bout de bras.
  blanchir(image, p, fin, { x, y }, sens) {
    const force = portion(image, 5, p) * (1 - portion(image, fin + 2, fin + 12));
    if (force > 0.02) this.faisceau({ x: x - sens * 1.5, y: y + 2.9 }, { x: x + sens * 0.8, y: y + 1.32 }, 0.07 + 0.06 * portion(image, p - 8, p), 0xfff6e2, 1.1 * force);
  }

  // ---------- au repos ----------
  // Sa pomme saute d'une main ouverte ; plus tard, un petit pendule se balance au bout de ses doigts.
  reposer(c, h) {
    const { nom, part } = this.vue.figure;
    this.depuis = nom === this.pose ? this.depuis + h * 60 : 0; // images passées dans cette pose
    this.pose = nom;
    const mene = c.sens > 0 ? 'G' : 'D';
    if (nom === 'pommeLancee' && part > 0.2) {
      const main = this.paume(mene, 0.045);
      const u = clamp(this.depuis / 34, 0, 1);
      if (main) this.pommes.poser(main.x, main.y + 1.9 * u * (1 - u), main.z, 0.042, [0.2, 0, this.depuis * 0.14]);
    }
    const la = nom?.startsWith('pendule') ? part : 0;
    const main = la > 0.1 && this.paume(mene, -0.02);
    if (!main) return;
    // Il écarte la première sphère ; lâché, le pendule bat de gauche à droite, de plus en plus doucement.
    const tenu = nom === 'penduleLance';
    if (tenu) this.lance = true;
    const bat = !tenu && this.lance ? 0.7 * Math.exp(-this.depuis / 150) * Math.cos(this.depuis * 0.11) : 0;
    this.pendule(main.x + c.sens * 0.09, main.y, main.z + 0.03, 0.36 * la, c.sens, tenu ? 0.7 * portion(this.depuis, 4, 22) : Math.max(0, bat), Math.max(0, -bat));
    if (!tenu && this.depuis > 168) this.lance = false;
  }

  // ---------- entrée et victoires ----------
  jouer(scene, image, { x, y, z }, sens) {
    const { gravite } = scene;
    if (gravite === 'pommier') this.sousLePommier(scene, image, x, y, z, sens);
    if (gravite === 'arcEnCiel') {
      const main = this.paume(sens > 0 ? 'G' : 'D', 0.06) ?? vec(x + sens * 0.4, y + 1.9, z);
      const force = portion(image, 34, 48);
      if (force > 0) this.faisceau({ x: main.x - sens * 2.4, y: main.y + 1.7 }, main, 0.10, 0xfff6e2, 1.2 * force);
      const part = portion(image, 52, 104);
      this.arc.visible = part > 0;
      this.arc.position.set(main.x + sens * 1.62, main.y - 0.35, z - 0.9);
      this.arc.scale.set(-sens, 1, 1);
      this.arc.material.uniforms.part.value = part * 1.08;
      this.arc.material.uniforms.force.value = 1.1 * (0.92 + 0.08 * Math.sin(this.temps * 2));
    }
    if (gravite === 'orbites') this.graviter(image, x, y, z, sens);
  }

  sousLePommier(scene, image, x, y, z, sens) {
    const la = portion(image, 0, 14);
    const { arbre } = this;
    arbre.visible = la > 0.01;
    arbre.position.set(x - sens * 0.5, y, z - 0.55);
    arbre.rotation.set(0, sens > 0 ? 0 : Math.PI, 0.008 * Math.sin(this.temps * 1.4));
    arbre.scale.setScalar(Math.max(0.01, la));
    // Dès qu'il se lève, le rocher passe derrière lui.
    const debout = scene.figures.find(([, nom], i) => i && !nom.startsWith('assis'))?.[0] ?? Infinity;
    const passe = portion(image, debout, debout + 14);
    this.banc.position.set(lerp(0.48, 0.22, passe), 0, lerp(0.55, -0.15, passe) * sens);
    // Des pommes dans les branches ; l'une d'elles se décroche.
    this.bouts.forEach((b, i) => { if (i % 2) this.pommes.poser(arbre.position.x + b.x * sens * 0.92 * la, y + (b.y - 0.16) * la, arbre.position.z + 0.2 + Math.abs(b.z) * 0.8, 0.048 * la, [0.1, i, 0.2]); });
    const ramassee = scene.figures.find(([, nom]) => FIGURES[nom].tient?.pomme)[0]; // ensuite, elle est dans sa main
    if (image >= ramassee) return;
    const [haut, sol] = [2.25, 0.045];
    const chute = clamp((image - scene.tombe + CHUTE) / CHUTE, 0, 1) ** 2;
    const rebond = Math.max(0, image - scene.tombe);
    const roule = Math.min(rebond, 26);
    this.pommes.poser(x + sens * (0.52 + 0.0035 * roule), y + lerp(haut, sol, chute) + 0.13 * Math.abs(Math.sin(rebond * 0.22)) * Math.exp(-rebond / 9), z + 0.34, 0.048 * la, [0, 0, -0.1 * roule * sens]);
  }

  // Pommes, livres et sphères tournent autour de lui, puis retombent d'un coup.
  graviter(image, x, y, z, sens) {
    const monte = portion(image, 26, 74);
    const lache = 178;
    const n = 11;
    for (let i = 0; i < n; i += 1) {
      const t0 = Math.min(image, lache);
      const a = (i / n) * TOUR + t0 * (0.030 + 0.012 * sort(i)) * sens;
      const r = 1.0 + 0.55 * sort(i, 1);
      const la = portion(image, 24 + i * 2, 40 + i * 2);
      const haut = (0.75 + 1.35 * sort(i, 2)) * monte + 0.14 * Math.sin(this.temps * 2 + i);
      const chute = Math.max(0, image - lache) / 60;
      const pose = [0.05, 0.03, 0.09][i % 3];
      const py = Math.max(pose, haut - 0.5 * 9.8 * 1.6 * chute * chute);
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r * 0.7];
      const roule = py > pose ? this.temps * (1 + sort(i, 3)) : i;
      if (i % 3 === 0) this.pommes.poser(px, y + py, pz, 0.05 * la, [0.2, roule, 0.3]);
      if (i % 3 === 1) this.livres.poser(px, y + py, pz, 0.85 * la, py > pose ? [0.4 * Math.sin(roule), roule, 0.3] : [0, i, 0], [0x5a2a22, 0x2b3c55, 0x3c4a2c, 0x6b4a24][(i - 1) / 3]);
      if (i % 3 === 2) this.spheres.poser(px, y + py, pz, 0.09 * la, null, i % 2 ? LAITON : ACIER);
    }
    if (image < lache) this.anneau(x, y + 0.03, z, 1.7, 0.6 * monte, { plat: true, rythme: 0.9 });
  }

  detruire() {
    this.systeme.detruire();
    const vus = new Set();
    for (const o of this.objets) o.traverse(({ geometry, material }) => { if (geometry) vus.add(geometry).add(material); });
    for (const ressource of vus) ressource.dispose();
    for (const { maille } of this.lots) maille.dispose();
  }
}
