// Ce qu'un combattant dessine en frappant : des traits de lumière tracés à main levée, qui tremblent
// comme dans un dessin animé fait image par image. Le champ `dessin` d'un coup choisit ce qui est tracé :
// fleche, pages, tornade, pointilles, ratures ou point. Purement visuel : la zone du coup vient des données.
import * as THREE from 'three';
import { CHARGE } from '../data/config.js';
import { zoneDe } from '../sim/moveset.js';
import { Ruban } from './ruban.js';

const { clamp, lerp } = THREE.MathUtils;
const CADENCE = 12; // redessins par seconde
const TOUR = Math.PI * 2;
const DEVANT = 0.42; // les traits passent devant les combattants
const DERRIERE = -0.5;
const doux = (t) => { const s = clamp(t, 0, 1); return s * s * (3 - 2 * s); };

// Hasard qui dépend seulement d'un nombre : le même trait est redessiné autrement à chaque `graine`.
const hasard = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const onde = (x, graine) => { const i = Math.floor(x); return lerp(hasard(i + graine * 57.3), hasard(i + 1 + graine * 57.3), doux(x - i)) * 2 - 1; };

const BRUIT = `
  float alea(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float bruit(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(alea(i), alea(i + vec2(1.0, 0.0)), f.x), mix(alea(i + vec2(0.0, 1.0)), alea(i + vec2(1.0, 1.0)), f.x), f.y);
  }`;
const REGLAGES = { transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide };
const SOMMETS = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// Un trait de crayon : cœur presque blanc, bords rongés par le grain du papier, bouts effilés.
// Seule la part comprise entre `de` et `a` est dessinée ; `tirets` : longueur d'un tiret, en mètres ;
// `eclat` : lumière du trait, qui reste opaque en s'assombrissant (l'encre sèche).
class Trait {
  constructor(teinte, nombre) {
    this.reglages = {
      couleur: { value: new THREE.Color(teinte) }, force: { value: 0 }, eclat: { value: 1 }, longueur: { value: 1 }, graine: { value: 0 }, de: { value: 0 }, a: { value: 1 }, tirets: { value: 0 },
    };
    this.materiau = new THREE.ShaderMaterial({
      uniforms: this.reglages,
      vertexShader: SOMMETS,
      fragmentShader: `
        uniform vec3 couleur; uniform float force, eclat, longueur, graine, de, a, tirets;
        varying vec2 vUv;
        ${BRUIT}
        void main() {
          if (vUv.x < de || vUv.x > a) discard;
          float s = vUv.x * longueur;
          float v = vUv.y * 2.0 - 1.0;
          float bout = smoothstep(0.0, 0.16, s - de * longueur) * smoothstep(0.0, 0.07, a * longueur - s);
          float large = (0.7 + 0.3 * bruit(vec2(s * 4.0, graine))) * mix(0.3, 1.0, bout);
          float grain = bruit(vec2(s * 42.0, v * 4.0 + graine * 7.0));
          float corps = 1.0 - smoothstep(0.5, 1.0, abs(v) / large + (grain - 0.5) * 0.6);
          if (tirets > 0.0) corps *= smoothstep(0.0, 0.08, 0.32 - abs(fract(s / tirets) - 0.5));
          float coeur = exp(-v * v / (large * large) * 7.0);
          float opaque = corps * force;
          gl_FragColor = vec4((couleur * 1.7 + vec3(1.5) * coeur * coeur) * opaque * eclat, opaque * mix(0.9, 0.62, eclat));
        }`,
      ...REGLAGES,
    });
    this.ruban = new Ruban(nombre, this.materiau);
    this.nombre = nombre;
    this.objet = this.ruban.maille;
    Object.assign(this.objet, { visible: false, renderOrder: 7 });
  }

  // `chemin(t, i)` : point du tracé, dans le monde, pour t de 0 à 1.
  tracer(chemin, largeur, { graine = 0, force = 1, eclat = 1, de = 0, a = 1, tirets = 0 } = {}) {
    const { reglages: r, nombre } = this;
    this.objet.visible = force > 0.01 && a > de;
    if (!this.objet.visible) return;
    const points = Array.from({ length: nombre }, (_, i) => chemin(i / (nombre - 1), i));
    r.longueur.value = this.ruban.dessiner(points, () => largeur);
    Object.entries({ graine: graine % 97, force, eclat, de, a, tirets }).forEach(([cle, valeur]) => { r[cle].value = valeur; });
  }

  cacher() {
    this.objet.visible = false;
  }

  detruire() {
    this.materiau.dispose();
  }
}

// Point le long d'une ligne brisée passant par `points`, dont chaque côté compte autant.
const brisee = (points) => (t) => {
  const n = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
  const s = t * (points.length - 1) - n;
  const [a, b] = [points[n], points[n + 1]];
  return { x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s), z: a.z };
};
const tremble = (point, i, graine, ampleur) => ({ x: point.x + onde(i * 0.55, graine) * ampleur, y: point.y + onde(i * 0.55 + 40, graine + 3) * ampleur, z: point.z });

// Chaque dessin reçoit à chaque image `e` : { c, coup, image, debut, x, y, sens, main, graine }, ou null
// quand le coup est fini ; `debut` est vrai à la première image du coup. `h` : secondes écoulées.

// ---------- △ : une flèche ----------
class Fleche {
  constructor(teinte) {
    this.lignes = [0, 1, 2].map(() => new Trait(teinte, 44));
    this.pointe = new Trait(teinte, 26);
    this.traits = [...this.lignes, this.pointe];
    this.depart = null;
    this.reste = 0;
  }

  maj(h, e, graine) {
    if (e?.debut) this.depart = null;
    const { preparation, active } = e?.coup.duree ?? {};
    const vole = e && e.image >= preparation && e.image <= preparation + active;
    if (vole) {
      const { c, coup, image, x, y, sens, main } = e;
      this.charge = c.action.charge / CHARGE.max;
      if (!this.depart) this.touchee = false;
      // Le trait commence au bout du bras, une fois celui-ci tendu.
      if (!this.depart || image <= preparation + 2) this.depart = { x: main.x, y: main.y };
      // Elle s'arrête dans ce qu'elle touche.
      if (!this.touchee) {
        const zone = zoneDe(coup, { ...c.action, image });
        this.bout = { x: x + (zone.x + zone.rayon) * sens, y: y + zone.y };
        this.sens = sens;
        this.reste = 1;
      }
      this.touchee ||= c.action.touches.size > 0;
    }
    // Ensuite le trait s'efface, de la main vers la pointe.
    if (!vole || this.touchee) this.reste = Math.max(0, this.reste - h / 0.26);
    if (!this.depart || this.reste <= 0) {
      for (const trait of this.traits) trait.cacher();
      return;
    }
    const { depart, bout, sens, charge } = this;
    const de = (1 - this.reste) * 0.96;
    const force = Math.min(1, this.reste * 2.2);
    const large = 0.085 + 0.075 * charge;
    const longueur = Math.abs(bout.x - depart.x);
    this.lignes.forEach((ligne, k) => {
      if (k > charge * 2.2 + 0.4) { ligne.cacher(); return; }
      // Repassé plusieurs fois quand il est chargé, jamais tout à fait au même endroit.
      const ecart = [0, 0.075, -0.07][k];
      ligne.tracer((t, i) => tremble({
        x: lerp(depart.x, bout.x - sens * 0.05, t), y: lerp(depart.y, bout.y, t) + Math.sin(t * Math.PI) * (0.1 + k * 0.05) * Math.min(1, longueur) + ecart * Math.sin(t * Math.PI), z: DEVANT,
      }, i * 1.1 + k * 23, graine + k, 0.03), k ? large * 0.6 : large, { graine: graine + k, force: k ? force * 0.8 : force, de });
    });
    const branche = 0.34 + 0.18 * charge;
    const aile = (cote) => ({ x: bout.x - sens * branche * 0.92, y: bout.y + cote * branche * 0.72, z: DEVANT });
    this.pointe.tracer((t, i) => tremble(brisee([aile(1), { ...bout, z: DEVANT }, aile(-1)])(t), i, graine + 5, 0.022), large * 1.15, { graine: graine + 5, force });
  }
}

// ---------- △ + côté : des pages qui défilent ----------
class Pages {
  constructor(teinte) {
    this.feuilles = Array.from({ length: 4 }, () => ({ trait: new Trait(teinte, 58), papier: new THREE.Mesh(PAGE, papier()), age: Infinity }));
    this.traits = this.feuilles.map((f) => f.trait);
    this.mailles = this.feuilles.map((f) => f.papier);
    for (const maille of this.mailles) Object.assign(maille, { visible: false, renderOrder: 3 });
    this.rang = -1;
  }

  // Renvoie vrai quand une nouvelle page tourne : la pose du moment y reste dessinée.
  maj(h, e, graine) {
    let tourne = false;
    if (e) {
      const { coup, image, x, y, sens } = e;
      const t = image - coup.duree.preparation - 2; // le temps de prendre la pose
      const rang = t < 0 || t >= coup.duree.active ? -1 : Math.min(3, Math.floor(t / (coup.duree.active / 4)));
      if (rang >= 0 && rang !== this.rang) {
        Object.assign(this.feuilles[rang], { age: 0, x, y: y + 0.98, sens, angle: (hasard(graine + rang) - 0.5) * 0.24 });
        tourne = true;
      }
      this.rang = rang;
    } else this.rang = -1;
    for (const f of this.feuilles) {
      f.age += h;
      const t = f.age / 0.62;
      f.papier.visible = t < 1;
      if (t >= 1) { f.trait.cacher(); continue; }
      const force = (1 - t) ** 0.8;
      // Elle s'envole en arrière, en se penchant.
      const [cx, cy, angle] = [f.x - f.sens * t * 0.55, f.y + t * 0.18, f.angle - f.sens * t * 0.2];
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const [l, k] = [0.74, 1.08];
      const coin = ([u, v]) => ({ x: cx + u * cos - v * sin, y: cy + u * sin + v * cos, z: DERRIERE });
      // Le tour de la feuille, avec son coin corné.
      const bord = [[-l, -k], [l, -k], [l, k - 0.3], [l - 0.28, k - 0.27], [l - 0.3, k], [l, k - 0.3], [l - 0.3, k], [-l, k], [-l, -k]].map(coin);
      f.trait.tracer((s, i) => tremble(brisee(bord)(s), i, graine, 0.012), 0.05, { graine, force: force * 0.85 });
      f.papier.position.set(cx, cy, DERRIERE - 0.02);
      f.papier.rotation.z = angle;
      f.papier.scale.set(l * 2, k * 2, 1);
      f.papier.material.uniforms.force.value = force;
    }
    return tourne;
  }
}
const PAGE = new THREE.PlaneGeometry(1, 1);
// Papier à petits carreaux, à peine visible : le décor et les combattants passent au travers.
const papier = () => new THREE.ShaderMaterial({
  uniforms: { force: { value: 0 } },
  vertexShader: SOMMETS,
  fragmentShader: `
    uniform float force; varying vec2 vUv;
    void main() {
      vec2 m = vUv * vec2(1.48, 2.16);
      vec2 g = abs(fract(m / 0.135) - 0.5);
      float carreau = smoothstep(0.455, 0.5, max(g.x, g.y));
      vec2 coin = vec2(1.0) - vUv;
      if (coin.x * 1.48 + coin.y * 2.16 < 0.3) discard;
      float a = (0.16 + 0.16 * carreau) * force;
      gl_FragColor = vec4(mix(vec3(0.95, 0.93, 0.86), vec3(0.45, 0.72, 0.95), carreau) * a, a);
    }`,
  ...REGLAGES,
});

// ---------- △ + haut : une tornade de gribouillis ----------
class Tornade {
  constructor(teinte) {
    this.traits = [0, 1, 2].map(() => new Trait(teinte, 150));
    this.force = 0;
    this.phase = 0;
  }

  maj(h, e, graine) {
    const { preparation, active } = e?.coup.duree ?? {};
    const tourne = e && e.image >= preparation - 2 && e.image <= preparation + active;
    if (tourne) {
      this.force = Math.min(1, this.force + h / 0.07);
      [this.x, this.y] = [e.x, e.y];
    } else this.force = Math.max(0, this.force - h / 0.24);
    if (this.force <= 0) {
      for (const trait of this.traits) trait.cacher();
      return;
    }
    this.phase += h * 26;
    // En se défaisant, elle s'élargit et retombe un peu.
    const large = tourne ? 1 : 1 + (1 - this.force) * 0.7;
    this.traits.forEach((trait, k) => {
      const tours = [4.5, 3.5, 5.5][k];
      trait.tracer((t, i) => {
        const angle = t * tours * TOUR + this.phase * (k === 1 ? 1.25 : 1) + k * 2.1;
        const evase = 0.32 + 0.62 * t ** 0.75; // étroite aux pieds, large au-dessus de la tête
        const rayon = evase * (1 + 0.26 * onde(i * 0.21 + k * 9, graine + k)) * large;
        return { x: this.x + Math.cos(angle) * rayon, y: this.y - 0.05 + t * 2.15 + onde(i * 0.17 + 70, graine + k) * 0.1 - (1 - this.force) * 0.3, z: Math.sin(angle) * rayon * 0.8 };
      }, k ? 0.042 : 0.062, { graine: graine + k * 3, force: this.force * (k ? 0.75 : 1) });
    });
  }
}

// ---------- △ + bas : les pointillés de son passage ----------
class Pointilles {
  constructor(teinte) {
    this.traits = [new Trait(teinte, 64)];
    this.reste = 0;
  }

  maj(h, e, graine) {
    const [trait] = this.traits;
    if (e?.debut) this.depart = { x: e.x, y: e.y, sens: e.sens };
    const trajet = e?.coup.trajet;
    if (e && this.depart && e.image >= trajet.debut) {
      const part = clamp((e.image - trajet.debut) / trajet.duree, 0, 1);
      if (part < 1) this.arrivee = { x: e.x, y: e.y };
      this.part = part;
      this.reste = part < 1 ? 1 : Math.max(0, this.reste - h / 0.4);
    } else this.reste = Math.max(0, this.reste - h / 0.4);
    if (this.reste <= 0 || !this.depart || !this.arrivee) { trait.cacher(); return; }
    const { depart, arrivee } = this;
    const [dx, dy] = [arrivee.x - depart.x, arrivee.y - depart.y];
    // Il file droit, avec une boucle au milieu, comme le chemin d'une mouche dans une bande dessinée.
    trait.tracer((t, i) => {
      const boucle = clamp((t - 0.36) / 0.34, 0, 1);
      const avance = t < 0.36 ? t / 0.36 / 2 : t < 0.7 ? 0.5 : 0.5 + (t - 0.7) / 0.6;
      const angle = boucle * TOUR - Math.PI / 2;
      const rayon = Math.min(0.36, Math.abs(dx) * 0.3);
      return tremble({ x: depart.x + dx * avance + depart.sens * Math.cos(angle) * rayon, y: depart.y + 1.05 + dy * avance + (Math.sin(angle) + 1) * rayon, z: DEVANT }, i, graine, 0.012);
    }, 0.062, { graine, force: this.reste, de: this.part >= 1 ? (1 - this.reste) * 0.95 : 0, tirets: 0.21 });
  }
}

// ---------- Smash Final : des ratures, puis le point ----------
class Ratures {
  constructor(teinte) {
    this.traits = Array.from({ length: 13 }, () => new Trait(teinte, 40));
    this.taches = new THREE.Mesh(PAGE, tache(teinte));
    this.mailles = [this.taches];
    Object.assign(this.taches, { visible: false, renderOrder: 8 });
    this.naissances = [];
    this.temps = 0;
    this.reste = 0;
    this.eclate = 0;
  }

  maj(h, e, graine) {
    this.temps += h;
    const point = e?.coup.dessin === 'point';
    if (e && !point) {
      const { coup, image, x, y, sens } = e;
      if (e.debut) this.naissances = [];
      this.lieu = { x: x + sens * coup.zone.x, y: y + 0.98 };
      this.sens = sens;
      this.reste = 1;
      this.eclate = 0;
      const rang = Math.floor((image - coup.duree.preparation) / coup.rehit);
      while (this.naissances.length <= rang && this.naissances.length < this.traits.length) this.naissances.push(this.temps);
      // Le point se forme au bout du doigt levé pendant les dernières ratures.
      this.gonfle = doux((image - (coup.duree.preparation + coup.duree.active - 40)) / 40);
      this.chute = 0;
    } else if (point) {
      const { preparation } = e.coup.duree;
      this.chute = clamp((e.image - 3) / (preparation - 3), 0, 1) ** 2;
      if (e.image >= preparation) this.eclate += h;
    } else if (this.reste > 0) this.eclate += h;
    if (this.eclate > 0) this.reste = Math.max(0, 1 - this.eclate / 0.45);
    if (this.reste <= 0 || !this.lieu) {
      for (const trait of this.traits) trait.cacher();
      this.taches.visible = false;
      return;
    }
    const { lieu, sens } = this;
    this.traits.forEach((trait, k) => {
      const age = this.temps - (this.naissances[k] ?? Infinity);
      if (!(age >= 0)) { trait.cacher(); return; }
      const sec = doux(age / 0.3); // l'encre sèche : les ratures s'entassent sans éblouir
      const zigzag = k % 4 === 3;
      const angle = zigzag ? 0.25 * (hasard(k) - 0.5) : (k % 2 ? -1 : 1) * (0.62 + 0.5 * hasard(k + 3));
      const demi = zigzag ? 0.62 : 1.05 + 0.25 * hasard(k + 9);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const [ox, oy] = [(hasard(k + 20) - 0.5) * 0.35, (hasard(k + 31) - 0.5) * 0.8];
      trait.tracer((t, i) => {
        const u = zigzag ? Math.sin(t * Math.PI * 9) * demi : (t * 2 - 1) * demi;
        const v = zigzag ? (t - 0.5) * 0.95 : Math.sin(t * Math.PI) * 0.12;
        return tremble({ x: lieu.x + ox + u * cos - v * sin, y: lieu.y + oy + u * sin + v * cos, z: DEVANT + 0.1 }, i, graine + k, 0.02);
      }, zigzag ? 0.05 : 0.08, { graine: graine + k, force: this.reste * (1 - 0.35 * sec), eclat: 1 - 0.82 * sec, a: Math.min(1, age / 0.075) });
    });
    // Le point : il grossit en l'air, tombe, puis éclate en tache d'encre.
    this.taches.visible = this.gonfle > 0.02;
    const eclate = clamp(this.eclate / 0.45, 0, 1);
    const cote = (0.3 + 1.5 * this.gonfle) * (1 + 1.5 * doux(eclate * 1.6));
    const haut = lerp(3.05, 1.05, this.chute);
    this.taches.position.set(lieu.x - sens * lerp(1.0, 0.1, this.chute), lieu.y - 0.98 + haut, DEVANT + 0.25);
    // Il s'étire en tombant.
    const etire = this.chute > 0 && this.chute < 1 ? 1 + 0.35 * this.chute : 1;
    this.taches.scale.set(cote / etire, cote * etire, 1);
    const { uniforms } = this.taches.material;
    uniforms.graine.value = graine % 97;
    uniforms.eclate.value = eclate;
    uniforms.force.value = 1 - eclate ** 2;
  }
}
// Un disque noirci à la main : encre au centre, trait lumineux au bord ; `eclate` le change en éclaboussure.
const tache = (teinte) => new THREE.ShaderMaterial({
  uniforms: { couleur: { value: new THREE.Color(teinte) }, graine: { value: 0 }, eclate: { value: 0 }, force: { value: 1 } },
  vertexShader: SOMMETS,
  fragmentShader: `
    uniform vec3 couleur; uniform float graine, eclate, force; varying vec2 vUv;
    ${BRUIT}
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float angle = atan(p.y, p.x);
      float r = length(p);
      vec2 cercle = vec2(cos(angle), sin(angle));
      float bosse = bruit(cercle * 2.2 + graine * 3.1 + 20.0);
      float pics = pow(bruit(cercle * 5.0 + 50.0), 2.5);
      float bord = 0.66 + 0.09 * (bosse - 0.5) + eclate * (0.75 * pics - 0.32);
      float d = r - bord;
      // Hachures serrées qui remplissent le disque, tournées à chaque redessin.
      float penche = graine * 2.4;
      float hache = bruit(vec2(dot(p, vec2(cos(penche), sin(penche))) * 17.0, dot(p, vec2(-sin(penche), cos(penche))) * 1.6 + graine));
      float dedans = 1.0 - smoothstep(-0.02, 0.0, d);
      float lisere = exp(-pow(d / 0.045, 2.0)) + 0.5 * exp(-abs(d) / 0.11);
      float lueur = lisere + dedans * smoothstep(0.62, 0.95, hache) * 0.35;
      lueur *= 1.0 - smoothstep(0.86, 1.0, r);
      float encre = dedans * 0.93;
      gl_FragColor = vec4((couleur * 1.9 * lueur + vec3(1.2) * pow(min(lisere, 1.0), 3.0)) * force, max(encre, min(lueur, 1.0) * 0.5) * force);
    }`,
  ...REGLAGES,
});

const GENRES = { fleche: Fleche, pages: Pages, tornade: Tornade, pointilles: Pointilles, ratures: Ratures };
const PAR_DESSIN = { ...Object.fromEntries(Object.keys(GENRES).map((g) => [g, g])), point: 'ratures' };

export class Crayon {
  constructor(teinte) {
    this.dessins = Object.fromEntries(Object.entries(GENRES).map(([nom, Genre]) => [nom, new Genre(teinte)]));
    const tous = Object.values(this.dessins);
    this.traits = tous.flatMap((d) => d.traits);
    this.mailles = tous.flatMap((d) => d.mailles ?? []);
    this.objets = [...this.traits.map((t) => t.objet), ...this.mailles]; // à placer directement dans la scène
    this.temps = 0;
    this.action = null;
    this.tourne = false; // une page vient de tourner : la pose du moment doit y rester
  }

  // `coup` : l'attaque en cours, ou null ; (x, y) : pieds affichés ; `main` : sa main dans le monde ;
  // `image` : image du coup, avec sa fraction ; `visible` : faux s'il a disparu (K.O.).
  maj(h, c, { coup, image, x, y, main, visible }) {
    this.temps += h;
    const graine = Math.floor(this.temps * CADENCE);
    const debut = Boolean(coup) && c.action !== this.action;
    this.action = coup ? c.action : null;
    const actif = visible && coup?.dessin ? PAR_DESSIN[coup.dessin] : null;
    this.tourne = false;
    for (const [nom, dessin] of Object.entries(this.dessins)) {
      const e = nom === actif ? { c, coup, image, debut, x, y, sens: c.sens, main } : null;
      if (dessin.maj(h, e, graine)) this.tourne = true;
    }
  }

  detruire() {
    for (const trait of this.traits) trait.detruire();
    for (const { material } of this.mailles) material.dispose();
  }
}
