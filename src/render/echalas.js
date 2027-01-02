// Le corps d'Échalas : aucun fichier de modèle, un dessin animé en volume. Trait noir, aplats, et une silhouette tout en longueur :
// un jeune veilleur de nuit maigre et voûté, des bras trop longs, un pantalon trop court, une tignasse en pétard, l'air affolé,
// et sur le front une lampe dont l'élastique claque. Il suit le squelette commun (costumes.js), sans l'agrandir : sa tête arrive en
// haut de sa zone vulnérable (`hauteur`, src/data/personnages/echalas.js). Son oie et ce qu'il sort de son sac sont dans chambre.js.
// Ses coups allongent vraiment ses bras jusqu'à la zone de frappe. Ce que demandent ses animations : src/data/personnages/echalas.js.
import * as THREE from 'three';
import { OS } from '../data/squelette.js';
import { frappeEnCours, zoneDe } from '../sim/moveset.js';
import { Boudin, EPAIS, souder } from './cerne.js';
import { Ressort, animationDe, sceneDe } from './mouvement.js';
import { courbe } from './vegetal.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COTES = [['G', -1], ['D', 1]];
const LARGEUR = 0.165; // m, du centre à l'épaule : il est étroit
const BRAS = 1.1; // des bras un peu plus longs que ceux des autres, même au repos
const ETIRE_MAX = 2.9;
const STADES = [40, 80, 120]; // % de dégâts où son allure change
const SOUFFRANTS = new Set(['touche', 'etourdi', 'enfoui', 'tenu', 'captif', 'culbute', 'aterre']);
const AFFOLE = new Set(['saut', 'chute', 'course', 'sprint', 'esquive', 'esquiveAir', 'rebord']);
const SUEUR = new Set(['inquiet', 'panique', 'mal']); // les mines où une goutte lui coule sur la tempe
const OR = new THREE.Color(0xffc93a);

// Ses mines. paupiere : 0 grand ouvert, 1 fermé ; pupille, bouche (ouverte), sourcil (au-dessus de 0, inquiet ; en dessous, résolu) ;
// large : la bouche s'étire.
const MINES = {
  inquiet: { paupiere: 0.05, pupille: 0.9, bouche: 0.5, sourcil: 1, large: 0.3 },
  dort: { paupiere: 0.9, pupille: 0.9, bouche: 0.3, sourcil: 0.35, large: -0.3 },
  ouverts: { paupiere: 0.2, pupille: 0.9, bouche: 0.2, sourcil: 0.5 },
  eveil: { paupiere: 0, pupille: 0.6, bouche: 0.6, sourcil: -0.9, large: 0.5 },
  panique: { paupiere: 0, pupille: 0.55, bouche: 1, sourcil: 1.1, large: 0.1 },
  baille: { paupiere: 1, pupille: 1, bouche: 1.35, sourcil: 0.9 },
  effort: { paupiere: 0.4, pupille: 0.8, bouche: 0.45, sourcil: -1, large: 0.6 },
  blase: { paupiere: 0.5, pupille: 0.9, bouche: 0.08, sourcil: 0.4 },
  mange: { paupiere: 1, pupille: 1, bouche: 0.5, sourcil: 0.5, large: -0.3 },
  content: { paupiere: 1, pupille: 1, bouche: 0.55, sourcil: 0.7, large: 0.7 },
  mal: { paupiere: 0.94, pupille: 0.6, bouche: 0.7, sourcil: 0.8, large: 0.4 },
};

const profil = (points, cotes = 26) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), cotes);

// Une basket montante, comptée depuis la cheville : elle se pose 35 mm plus bas. Sert aussi à celle qu'il lance (chambre.js).
export function basket({ forme, bille, tube }, { cuir, blanc, accent }, g) {
  const semelle = forme(new THREE.CapsuleGeometry(0.066, 0.15, 6, 16), blanc, g, 0.062, -0.016, 0);
  semelle.rotation.z = Math.PI / 2;
  semelle.scale.set(0.28, 1, 1.02);
  const dessus = forme(new THREE.CapsuleGeometry(0.058, 0.13, 6, 16), cuir, g, 0.056, 0.022, 0);
  dessus.rotation.z = Math.PI / 2;
  dessus.scale.set(0.82, 1, 1);
  tube(0.047, 0.055, 0.085, cuir, g, -0.004, 0.05, 0);
  bille(0.046, blanc, g, 0.148, 0.01, 0).scale.set(0.95, 0.72, 1.1);
  for (const [x, y] of [[0.052, 0.071], [0.086, 0.064]]) forme(new THREE.CapsuleGeometry(0.008, 0.05, 3, 6).rotateX(Math.PI / 2), accent, g, x, y, 0, false);
}

export class Dormeur {
  constructor(s, o, apparence) {
    this.s = s;
    this.racine = s.pivot.parent;
    this.degats = 0;
    this.temps = 0;
    this.humeur = 'inquiet';
    this.mine = { ...MINES.inquiet };
    this.traine = { x: new Ressort(0), y: new Ressort(0) }; // sa tignasse suit en retard
    this.dresse = 0; // de peur, ou au Grand Réveil, ses cheveux se dressent
    this.allonge = { G: 0, D: 0 };
    this.segments = {};

    const { costume, pantalon, accent, couleur } = apparence;
    const peau = o.toon(couleur);
    const vers = (teinte, part) => o.toon(new THREE.Color(couleur).lerp(new THREE.Color(teinte), part));
    this.m = {
      peau, joue: vers(0xe8607a, 0.34), cerne: vers(0x7a4fae, 0.34), rousseur: vers(0x8a4a2a, 0.5),
      costume: o.toon(costume), pantalon: o.toon(pantalon), accent: o.toon(accent), poil: o.toon(0x60432a), cuir: o.toon(0x2e2833),
      blanc: o.toon(0xfff8ea), noir: o.toon(0x17131a), bouche: o.toon(0x4a1428), langue: o.toon(0xf0768a), eau: o.toon(0x9fe0ff), verre: o.toon(0xfff3c4),
    };
    this.habiller(o);
    this.coiffer(o);
    this.abimer(o);
    souder(s.pivot);
    for (const [cote] of COTES) this.etirer(cote, 1);

    // Sa lampe, quand elle part au bout de son élastique.
    this.lancee = o.groupe(this.racine);
    this.lampe(o, this.lancee);
    souder(this.lancee, EPAIS / 2.4); // elle grossit en vol, pas son trait
    this.elastique = new Boudin(18, 8, this.m.cuir);
    this.racine.add(...this.elastique.mailles);
    this.lumineux = [peau, this.m.costume, this.m.pantalon, this.m.accent, this.m.poil];
  }

  // ---------- le corps ----------
  habiller(o) {
    const { s, m } = this;
    const { forme, bille, tube, groupe } = o;
    // Un t-shirt un peu grand sur pas grand-chose. Le pantalon monte haut : ses jambes n'en paraissent que plus longues.
    forme(profil([[0.001, -0.13], [0.07, -0.125], [0.104, -0.07], [0.104, 0.02], [0.001, 0.04]]), m.pantalon, s.bassin).scale.z = 1.12;
    forme(profil([[0.001, -0.055], [0.124, -0.06], [0.127, -0.045], [0.118, 0.005], [0.1, 0.07], [0.001, 0.08]]), m.costume, s.bassin).scale.set(0.92, 1, 1.2);
    forme(profil([[0.001, -0.02], [0.114, -0.02], [0.11, 0.08], [0.116, 0.27], [0.001, 0.29]]), m.costume, s.buste).scale.set(0.92, 1, 1.12);
    const torse = [0.9, 1, 1.1];
    forme(profil([[0.001, -0.06], [0.112, -0.05], [0.117, 0.06], [0.13, 0.16], [0.124, 0.22], [0.085, 0.28], [0.045, 0.305], [0.001, 0.31]]), m.costume, s.torse).scale.set(...torse);
    for (const [y, haut, rayon, matiere] of [[0.185, 0.036, 0.1195, m.accent], [0.145, 0.018, 0.1165, m.blanc]]) forme(new THREE.CylinderGeometry(rayon + 0.002, rayon, haut, 26, 1, true), matiere, s.buste, 0, y, 0, false).scale.set(0.92, 1, 1.12);
    const carrure = forme(new THREE.CapsuleGeometry(0.062, LARGEUR * 1.5, 6, 14).rotateX(Math.PI / 2), m.costume, s.torse, -0.005, 0.228, 0);
    carrure.scale.x = 0.95;
    // Le col en V, son liseré, et un long cou.
    bille(1, m.peau, s.torse, 0.046, 0.245, 0).scale.set(0.08, 0.082, 0.05);
    for (const z of [-1, 1]) {
      const [haut, bas] = [V(0.052, 0.31, z * 0.07), V(0.126, 0.165, 0)];
      const lisere = forme(new THREE.CapsuleGeometry(0.0125, haut.distanceTo(bas), 4, 8), m.accent, s.torse);
      lisere.position.copy(haut).add(bas).multiplyScalar(0.5);
      lisere.quaternion.setFromUnitVectors(V(0, 1, 0), haut.sub(bas).normalize());
    }
    tube(0.04, 0.05, 0.22, m.peau, s.torse, 0.008, 0.36, 0);
    bille(0.02, m.peau, s.torse, 0.046, 0.375, 0);

    for (const [cote, z] of COTES) {
      const [epaule, coude, hanche, genou] = ['epaule', 'coude', 'hanche', 'genou'].map((nom) => s[`${nom}${cote}`]);
      const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
      epaule.position.z = z * LARGEUR;
      hanche.position.z = z * 0.072;
      // Les bras s'allongent pour de bon : chaque segment a son groupe, d'un mètre de long, que maj() étire.
      const segment = (parent, r1, r2) => {
        const g = groupe(parent);
        forme(new THREE.CylinderGeometry(r1, r2, 1, 14, 1, true).translate(0, -0.5, 0), m.peau, g);
        return g;
      };
      const [haut, bas] = this.segments[cote] = [segment(epaule, 0.04, 0.034), segment(coude, 0.034, 0.031)];
      bille(0.062, m.costume, epaule, 0, 0, 0);
      forme(new THREE.CylinderGeometry(0.062, 0.076, 0.46, 16, 1, true).translate(0, -0.23, 0), m.costume, haut);
      forme(new THREE.CylinderGeometry(0.0775, 0.0785, 0.07, 16, 1, true), m.accent, haut, 0, -0.455, 0, false);
      bille(0.037, m.peau, coude, 0, 0, 0);
      if (z > 0) forme(new THREE.CylinderGeometry(0.041, 0.041, 0.15, 14), m.accent, bas, 0, -0.84, 0); // un bracelet éponge
      bille(0.055, m.peau, main, 0, -0.03, 0).scale.set(0.95, 1.1, 0.68);
      for (const [x, angle] of [[-0.036, -0.2], [0, 0], [0.036, 0.2]]) {
        const doigt = forme(new THREE.CapsuleGeometry(0.0185, 0.065, 4, 8), m.peau, main, x, -0.112, 0);
        doigt.rotation.z = angle;
      }
      const pouce = forme(new THREE.CapsuleGeometry(0.019, 0.045, 4, 8), m.peau, main, 0.058, -0.035, z * -0.012);
      pouce.rotation.z = 0.9;

      // Un pantalon droit, trop court : des chaussettes à l'air, et de grandes baskets.
      bille(0.062, m.pantalon, hanche, 0, -0.01, 0);
      forme(new THREE.CylinderGeometry(0.066, 0.056, OS.cuisse, 16, 1, true), m.pantalon, hanche, 0, -OS.cuisse / 2, 0);
      bille(0.057, m.pantalon, genou, 0, 0, 0);
      forme(new THREE.CylinderGeometry(0.056, 0.06, 0.25, 16, 1, true), m.pantalon, genou, 0, -0.125, 0);
      tube(0.066, 0.068, 0.042, m.pantalon, genou, 0, -0.255, 0);
      tube(0.036, 0.036, 0.11, m.accent, genou, 0, -0.315, 0);
      forme(new THREE.CylinderGeometry(0.0375, 0.0375, 0.016, 14, 1, true), m.blanc, genou, 0, -0.305, 0, false);
      basket(o, m, this[`chausson${cote}`] = groupe(pied));
    }
  }

  // Sa lampe frontale, tournée vers l'avant ; son verre s'allume avec la jauge.
  lampe({ forme }, parent) {
    const { accent, cuir, verre } = this.m;
    forme(profil([[0.001, -0.03], [0.03, -0.028], [0.043, -0.016], [0.05, 0.02], [0.001, 0.026]], 20).rotateZ(-Math.PI / 2), accent, parent);
    forme(new THREE.TorusGeometry(0.046, 0.0095, 8, 24).rotateY(Math.PI / 2), cuir, parent, 0.026, 0, 0);
    forme(new THREE.SphereGeometry(0.043, 18, 12), verre, parent, 0.025, 0, 0, false).scale.x = 0.34;
  }

  // ---------- la tête ----------
  coiffer(o) {
    const { s: { tete }, m } = this;
    const { forme, bille, groupe } = o;
    const net = (x, y, z) => { const g = groupe(tete, x, y, z); g.userData.net = true; return g; };
    // Un long visage étroit, au menton nu.
    forme(new THREE.SphereGeometry(0.15, 32, 24), m.peau, tete, 0.004, 0.25, 0).scale.set(0.94, 1.05, 0.84);
    bille(0.088, m.peau, tete, 0.034, 0.115, 0).scale.set(0.98, 1.16, 0.86);
    for (const z of [-1, 1]) {
      const oreille = bille(0.05, m.peau, tete, -0.022, 0.215, z * 0.142);
      oreille.scale.set(0.75, 1.15, 0.45);
      oreille.rotation.y = z * 0.5;
      bille(0.028, m.joue, tete, -0.012, 0.215, z * 0.158).scale.set(0.5, 1, 0.3);
      for (const [x, y, ecart] of [[0.112, 0.172, 0.068], [0.1, 0.158, 0.082], [0.093, 0.18, 0.09]]) forme(new THREE.SphereGeometry(0.0075, 6, 5), m.rousseur, tete, x, y, z * ecart, false);
    }
    // Un grand nez pointu, un peu de travers.
    const visage = net();
    const arete = forme(new THREE.CylinderGeometry(0.019, 0.044, 0.1, 14), m.peau, visage, 0.168, 0.214, 0);
    arete.rotation.z = -Math.PI / 2 - 0.3;
    bille(0.027, m.peau, visage, 0.214, 0.2, 0.004).scale.set(1.1, 0.95, 1);
    this.nez = groupe(tete, 0.235, 0.185, 0.02);

    // Les yeux : un grand globe, une petite pupille qui ne tient pas en place, et une paupière.
    this.yeux = [-1, 1].map((z) => {
      const oeil = net(0.107, 0.272, z * 0.062);
      bille(0.055, m.blanc, oeil, 0, 0, 0).scale.set(0.78, 1.2, 1);
      const pupille = groupe(oeil, 0.038, 0, 0);
      bille(0.022, m.noir, pupille, 0, 0, 0).scale.x = 0.5;
      const paupiere = groupe(oeil);
      paupiere.userData.net = true;
      forme(new THREE.SphereGeometry(0.06, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.cerne, paupiere, 0, 0, 0).scale.set(0.8, 1.2, 1.02);
      forme(new THREE.SphereGeometry(0.038, 14, 10), m.cerne, visage, 0.108, 0.206, z * 0.064, false).scale.set(0.5, 0.34, 1);
      const sourcil = net(0.128, 0.352, z * 0.064);
      forme(new THREE.CapsuleGeometry(0.0125, 0.065, 4, 8).rotateX(Math.PI / 2), m.poil, sourcil);
      return { pupille, paupiere, sourcil, z };
    });
    this.levres = net(0.11, 0.1, 0);
    bille(0.05, m.bouche, this.levres, 0, 0, 0).scale.set(0.5, 1, 1);
    const dents = forme(new THREE.SphereGeometry(0.048, 20, 16), m.blanc, this.levres, 0.0045, 0.014, 0, false);
    dents.scale.set(0.5, 0.62, 0.96);
    forme(new THREE.SphereGeometry(0.03, 14, 10), m.langue, this.levres, 0.009, -0.03, 0, false).scale.set(0.5, 0.4, 0.95);
    this.goutte = net(0.062, 0.3, 0.126);
    forme(profil([[0.001, -0.017], [0.012, -0.013], [0.017, 0], [0.013, 0.014], [0.005, 0.032], [0.001, 0.038]], 14), m.eau, this.goutte);

    // Une tignasse qui n'a jamais vu de peigne : une calotte, puis des épis qui partent dans tous les sens, aplatis d'un côté.
    const crane = V(-0.046, 0.276, 0);
    const rayons = V(0.142, 0.15, 0.147);
    forme(new THREE.SphereGeometry(1, 32, 24), m.poil, tete, ...crane).scale.copy(rayons);
    this.tignasse = groupe(tete, ...crane);
    const epi = (parent, lieu, sens, long, rayon) => {
      const meche = forme(profil([[rayon, 0], [rayon * 0.84, long * 0.35], [rayon * 0.5, long * 0.72], [rayon * 0.2, long * 0.95], [0.001, long]], 12), m.poil, parent); // au bout arrondi : une pointe couperait le trait
      meche.position.copy(lieu);
      meche.quaternion.setFromUnitVectors(V(0, 1, 0), sens.normalize());
    };
    for (const [degres, cote, long] of [[52, 0.5, 0.1], [60, -0.35, 0.09], [84, 0.1, 0.12], [98, -0.75, 0.1], [104, 0.75, 0.12], [118, -0.15, 0.14], [136, 0.5, 0.14], [142, -0.6, 0.11], [160, 0.05, 0.15], [180, 0.65, 0.13], [184, -0.55, 0.11], [206, 0.1, 0.13], [226, 0.55, 0.1], [226, -0.5, 0.1]]) {
      const a = (degres * Math.PI) / 180;
      const dehors = V(Math.cos(a) * Math.cos(cote), Math.sin(a) * Math.cos(cote), Math.sin(cote));
      epi(this.tignasse, dehors.clone().multiply(rayons).multiplyScalar(0.84), dehors.clone().add(V(-0.45, 0.1, 0)), long, 0.052);
    }
    for (const z of [-1, 1]) for (const [x, y, long] of [[0.035, 0.27, 0.085], [-0.06, 0.2, 0.1]]) epi(tete, V(x, y, z * 0.116), V(0.15, -1, z * 0.28), long, 0.034); // devant et derrière l'oreille

    // Sa lampe frontale, et la sangle qui lui serre la tignasse.
    this.sangle = net(-0.012, 0.388, 0);
    const lien = forme(new THREE.TorusGeometry(0.128, 0.0135, 8, 30), m.cuir, this.sangle, 0, 0, 0);
    lien.rotation.set(Math.PI / 2, 0, 0);
    lien.scale.set(1.04, 0.96, 1.3);
    this.attache = net(0.138, 0.392, 0);
    this.attache.rotation.z = 0.12;
    this.lampe(o, this.attache);
  }

  // Ce qui s'ajoute à mesure qu'il encaisse : un pansement, puis une bosse et une pièce arrachée, puis l'œil au beurre noir.
  abimer(o) {
    const { s, m } = this;
    const { forme, bille, groupe } = o;
    const pansement = (parent, x, y, z, ry, rz) => {
      for (const sens of [-1, 1]) {
        const bande = forme(new THREE.CapsuleGeometry(0.0135, 0.055, 4, 8), m.blanc, parent, x, y, z);
        bande.rotation.set(sens * 0.75, ry, rz);
      }
    };
    const stades = STADES.map(() => [s.tete, s.torse, s.genouD, s.buste].map((os) => groupe(os)));
    pansement(stades[0][0], 0.07, 0.14, 0.085, -0.9, 0);
    pansement(stades[0][2], 0.056, -0.03, 0.02, -0.3, 0);
    bille(0.046, m.joue, stades[1][0], 0.03, 0.345, 0.118);
    pansement(stades[1][0], 0.04, 0.358, 0.162, -0.9, 0);
    // Un accroc de chaque côté du t-shirt : il se voit, qu'il regarde à droite ou à gauche.
    for (const [x, y, z, a] of [[0.045, 0.075, 0.108, 2.5], [-0.03, 0.02, -0.118, 0.5], [0.05, 0.1, -0.106, 2.8]]) {
      const accroc = forme(new THREE.ConeGeometry(0.034, 0.08, 3), m.peau, stades[1][3], x, y, z);
      accroc.rotation.set(0, z > 0 ? 0.3 : -0.3, a);
      accroc.scale.z = 0.5;
    }
    const coquard = forme(new THREE.TorusGeometry(0.056, 0.017, 7, 20), o.toon(0x5c3c86), stades[2][0], 0.112, 0.27, 0.062, false);
    coquard.rotation.y = Math.PI / 2;
    pansement(stades[2][1], 0.1, 0.19, 0.05, -0.3, 0.3);
    this.stades = stades;
  }

  // Ce que son usure montre, de 0 à 1.
  get usure() {
    return clamp(this.degats / 130, 0, 1);
  }

  maj(vue, c, attaque, h) {
    this.temps += h;
    const { s } = this;
    const scene = sceneDe(c);
    const animation = animationDe(c) ?? {};
    const image = scene ? c.imageEtat : c.action?.image ?? 0;
    this.degats += ((c.pourcentage ?? 0) - this.degats) * (h > 0 ? 1 - Math.exp(-h * 9) : 0);
    this.stades.forEach((groupes, i) => { for (const g of groupes) g.visible = this.degats >= STADES[i] - 0.5; });
    const geste = attaque ? animation : {};
    const part = attaque ? this.elan(attaque, image) : 0;
    vue.objet.updateMatrixWorld(true);

    this.poserPieds(vue, c);

    // ---------- les bras ----------
    const cible = part > 0 && !attaque.sansZone ? this.cible(c, attaque, image, vue) : null;
    for (const [cote] of COTES) {
      const tend = geste.etire?.includes(cote);
      let voulu = 1;
      if (geste.rafale) voulu = 1.5;
      else if (cible && (tend || geste.vise?.includes(cote))) {
        const loin = this.viser(cote, cible, part);
        if (tend) voulu = clamp((loin - 0.05) / ((OS.bras + OS.avantBras) * BRAS * vue.taille.valeur), 1, ETIRE_MAX);
      } else if (tend) voulu = 1.35;
      this.etirer(cote, lerp(1, voulu, part));
    }
    // ---------- son visage, sa tignasse, sa lampe ----------
    this.humeur = this.mineDe(c, { scene, animation, attaque, image });
    this.majMine(c, h);
    this.majTignasse(c, h);
    this.majLampe(vue, c, geste.lampe ? cible : null, part);
  }

  // Une semelle posée est à plat, quel que soit le pli du genou ; dès que le pied se lève, il suit de nouveau la jambe.
  poserPieds(vue, c) {
    const { s } = this;
    for (const [cote] of COTES) {
      const pied = s.extremites[`botte${cote}`];
      const haut = (pied.getWorldPosition(V()).y - vue.objet.position.y) / vue.taille.valeur;
      const pose = c.sol && Math.abs(s.pivot.rotation.z) < 0.2 ? 1 - smoothstep(haut, 0.08, 0.24) : 0;
      pied.rotation.z = -(s[`hanche${cote}`].rotation.z + s[`genou${cote}`].rotation.z + s.pivot.rotation.z) * pose;
    }
  }

  // Tourne le bras, bien tendu, vers la zone de frappe. Renvoie à quelle distance elle est.
  viser(cote, { x, y }, part) {
    const epaule = this.s[`epaule${cote}`];
    const lieu = epaule.getWorldPosition(V());
    const but = V(x, y, lieu.z);
    const vers = epaule.parent.worldToLocal(but.clone()).sub(epaule.position).normalize();
    epaule.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), vers), part);
    this.s[`coude${cote}`].quaternion.slerp(new THREE.Quaternion(), part);
    return but.distanceTo(lieu);
  }

  etirer(cote, k) {
    if (Math.abs(k - this.allonge[cote]) < 1e-4) return;
    this.allonge[cote] = k;
    const [haut, bas] = this.segments[cote];
    const [bras, avantBras] = [OS.bras * BRAS * k, OS.avantBras * BRAS * k];
    haut.scale.y = bras;
    bas.scale.y = avantBras;
    const maigre = 1 / Math.sqrt(k); // en s'étirant, il s'affine
    for (const segment of [haut, bas]) [segment.scale.x, segment.scale.z] = [maigre, maigre];
    this.s[`coude${cote}`].position.y = -bras;
    this.s.extremites[`gant${cote}`].position.y = -avantBras;
    this.s.extremites[`gant${cote}`].scale.setScalar(1 + (k - 1) * 0.45); // et la main, elle, grossit
  }

  // Avancement d'un coup, de 0 (en garde) à 1 (tendu) : juste avant la phase active, puis un retour élastique.
  elan({ duree: { preparation, active, recuperation } }, image) {
    const fin = preparation + active;
    if (image < preparation) return smoothstep(image, preparation - 3, preparation);
    return image < fin ? 1 : 1 - smoothstep(image, fin, fin + Math.max(5, recuperation * 0.5));
  }

  // Le centre de la zone qui frappe, dans le monde ; la pointe, s'il y en a une.
  cible(c, attaque, image, vue) {
    const { preparation, active } = attaque.duree;
    const action = { ...c.action, image: clamp(image, preparation, preparation + active - 1) };
    const frappe = frappeEnCours(action)?.detail ?? { ...attaque, ...attaque.frappes?.[0] };
    const zone = frappe.pointe?.zone ?? zoneDe(frappe, action);
    return zone ? { x: vue.objet.position.x + zone.x * c.sens, y: vue.objet.position.y + zone.y } : null;
  }

  // Sa tignasse suit en retard, frémit quand il a peur, et se dresse tout droit au Grand Réveil.
  majTignasse(c, h) {
    const { tignasse, temps, traine } = this;
    const suivre = (ressort, but) => clamp(ressort.suivre(clamp(but, -1, 1), 13, h, 0.34), -1.4, 1.4);
    const avance = suivre(traine.x, (c.vx ?? 0) * 0.08 * (c.sens ?? 1));
    const monte = suivre(traine.y, (c.vy ?? 0) * 0.07);
    const eveil = c.eveille > 0 || animationDe(c)?.yeux;
    const peur = eveil ? 1 : this.humeur === 'panique' ? 0.45 : 0;
    this.dresse += (peur - this.dresse) * (h > 0 ? 1 - Math.exp(-h * 12) : 0);
    const { dresse } = this;
    tignasse.rotation.z = 0.16 * avance - 0.3 * dresse + 0.05 * dresse * Math.sin(temps * 31);
    tignasse.scale.set(1 - 0.06 * dresse, 1 + 0.16 * dresse - 0.14 * monte, 1);
    if (c.eveille > 0) for (const matiere of [this.m.poil, this.m.accent]) matiere.emissive.copy(OR).multiplyScalar(0.3 + 0.2 * Math.sin(temps * 13));
  }

  // Sa lampe s'allume avec la jauge, et vacille quand il dort. Lancée, elle part au bout de son élastique jusqu'à la zone de frappe.
  majLampe(vue, c, cible, part) {
    const { racine, lancee, elastique, attache, temps } = this;
    const veille = this.humeur === 'dort' ? 0.3 + 0.2 * Math.sin(temps * 23) * Math.sin(temps * 7) : 1;
    this.m.verre.emissive.copy(OR).multiplyScalar(veille * (0.18 + 0.9 * clamp((c.jauge ?? 0) / 100, 0, 1)));
    const partie = Boolean(cible && part > 0.02);
    lancee.visible = elastique.visible = partie;
    attache.visible = !partie;
    if (!partie) return;
    const base = racine.worldToLocal(attache.getWorldPosition(V()));
    const but = base.clone().lerp(racine.worldToLocal(V(cible.x, cible.y, vue.objet.position.z)), part);
    const axe = but.clone().sub(base).normalize();
    const cran = V(0, 0.1 * Math.sin(temps * 60) * (1 - part), 0); // l'élastique vibre tant qu'il n'est pas tendu
    elastique.poser(courbe([base, base.clone().lerp(but, 0.35).add(cran), base.clone().lerp(but, 0.7).sub(cran), but], 18), () => 0.013, V(0, 0, 1));
    lancee.position.copy(but);
    lancee.quaternion.setFromUnitVectors(V(1, 0, 0), axe);
    lancee.scale.setScalar(1 + 2.4 * part); // elle grossit en arrivant : c'est elle qui frappe
  }

  // Il ne dort que par moments, debout (`mine` de son attente, datée) ; le reste du temps, il guette.
  mineDe(c, { scene, animation, attaque, image }) {
    if (scene) return scene.mine?.findLast(([debut]) => image >= debut)?.[1] ?? 'inquiet';
    if (SOUFFRANTS.has(c.etat)) return 'mal';
    if (attaque) return animation.mine ?? 'inquiet';
    if (c.eveille > 0) return 'eveil';
    if (c.fatigue > 0) return 'baille';
    if (AFFOLE.has(c.etat)) return 'panique';
    return (c.etat === 'repos' && animation.mine?.findLast(([debut]) => (c.imageEtat ?? 0) % animation.periode >= debut)?.[1]) || 'inquiet';
  }

  majMine(c, h) {
    const nom = this.humeur;
    const suite = h > 0 ? 1 - Math.exp(-h * 20) : 0;
    for (const [cle, valeur] of Object.entries({ large: 0, ...MINES[nom] })) this.mine[cle] += (valeur - this.mine[cle]) * suite;
    const { paupiere, pupille, bouche, sourcil, large } = this.mine;
    const use = smoothstep(this.degats, STADES[0], STADES[2]);
    const ferme = Math.max(paupiere, this.temps % 4.3 < 0.11 ? 1 : 0, 0.28 * use);
    // Il regarde partout, par à-coups : devant, derrière, devant encore.
    const coin = { inquiet: [0, 0.8, -0.9, 0.2, -0.5, 1][Math.floor(this.temps * 1.7) % 6], panique: 0.25 * Math.sin(this.temps * 40) }[nom] ?? 0;
    this.yeux.forEach((oeil, i) => {
      oeil.paupiere.visible = ferme > 0.1;
      oeil.paupiere.rotation.z = lerp(1.25, -0.95, ferme);
      oeil.pupille.scale.setScalar(pupille * (i && this.degats >= STADES[2] ? 0.6 : 1));
      // Une entorse de dessinateur : chaque pupille penche vers son côté, et se voit donc même de profil.
      const a = clamp(oeil.z * 0.5 + 0.4 * coin, -0.95, 0.95);
      oeil.pupille.position.set(0.041 * Math.cos(a), -0.016 * paupiere, 0.05 * Math.sin(a));
      oeil.pupille.rotation.y = -a;
      oeil.sourcil.position.y = 0.338 + 0.022 * Math.max(0, sourcil);
      oeil.sourcil.rotation.x = oeil.z * (sourcil < 0 ? -sourcil * 0.5 : -sourcil * 0.5);
    });
    const claque = nom === 'inquiet' ? 0.05 * Math.sin(this.temps * 34) : nom === 'dort' ? 0.06 * Math.sin(this.temps * 2.2) : 0; // ses dents claquent
    const ouvre = bouche + claque + use * 0.12 * (1 + Math.sin(this.temps * 9));
    this.levres.scale.set(1, Math.max(0.1, ouvre), Math.max(0.5, 0.75 + large));
    this.levres.position.y = 0.1 - 0.018 * ouvre;
    const coule = (this.temps * 0.55) % 1;
    this.goutte.visible = SUEUR.has(nom);
    this.goutte.position.y = 0.325 - 0.14 * coule;
    this.goutte.scale.setScalar(Math.min(1, coule * 6, (1 - coule) * 6) + 0.01);
    // La lampe glisse, coup après coup, jusqu'à pendre de travers.
    for (const piece of [this.sangle, this.attache]) piece.rotation.x = -0.34 * use;
    this.attache.position.set(0.138, 0.392 - 0.012 * use, 0.045 * use);
  }
}

// Habille le squelette commun (voir COSTUMES, costumes.js).
export function echalas(s, o, apparence) {
  s.dormeur = new Dormeur(s, o, apparence);
  s.lumineux = s.dormeur.lumineux;
  s.etoffes = [];
}
