// Le corps d'Échalas : aucun fichier de modèle, un dessin animé en volume. Trait noir épais, trois teintes franches, des proportions
// poussées à bout : des jambes et un cou interminables, de grandes mains, un nez qui pend, un bonnet de nuit plus long que le bras.
// Il suit le squelette commun (costumes.js) ; ce qu'il sort de sa chambre, et son oie, sont dans chambre.js.
// Ses coups allongent vraiment ses bras jusqu'à la zone de frappe. Ce que demandent ses animations : src/data/personnages/echalas.js.
import * as THREE from 'three';
import { OS } from '../data/squelette.js';
import { frappeEnCours, zoneDe } from '../sim/moveset.js';
import { Boudin, rayures, souder } from './cerne.js';
import { Ressort, animationDe, sceneDe } from './mouvement.js';
import { courbe } from './vegetal.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COTES = [['G', -1], ['D', 1]];
const GRANDEUR = 1.13; // il dépasse tout le monde d'une tête
const COU = 0.1; // m de cou en plus
const ETIRE_MAX = 2.5;
const STADES = [40, 80, 120]; // % de dégâts où son allure change
const SOUFFRANTS = new Set(['touche', 'etourdi', 'enfoui', 'tenu', 'captif', 'culbute', 'aterre']);
const OR = new THREE.Color(0xffc93a);

// Ses mines. paupiere : 0 grand ouvert, 1 fermé ; pupille, bouche (ouverte), sourcil (levé) ; large : la bouche s'étire.
const MINES = {
  dort: { paupiere: 0.86, pupille: 0.9, bouche: 0.12, sourcil: 0 },
  ouverts: { paupiere: 0.3, pupille: 0.8, bouche: 0.2, sourcil: 0.6 },
  eveil: { paupiere: 0, pupille: 0.55, bouche: 0.55, sourcil: -0.9, large: 0.5 },
  panique: { paupiere: 0, pupille: 0.45, bouche: 0.8, sourcil: 1 },
  baille: { paupiere: 1, pupille: 1, bouche: 1.35, sourcil: 0.9 },
  effort: { paupiere: 0.5, pupille: 0.8, bouche: 0.45, sourcil: -1, large: 0.6 },
  blase: { paupiere: 0.55, pupille: 0.9, bouche: 0.05, sourcil: 0.3 },
  mange: { paupiere: 1, pupille: 1, bouche: 0.5, sourcil: 0.5, large: -0.3 },
  content: { paupiere: 1, pupille: 1, bouche: 0.5, sourcil: 0.8, large: 0.7 },
  mal: { paupiere: 0.94, pupille: 0.6, bouche: 0.6, sourcil: -0.6, large: 0.4 },
};

const profil = (points) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 26);

export class Dormeur {
  constructor(s, o, apparence) {
    this.s = s;
    this.racine = s.pivot.parent;
    this.degats = 0;
    this.temps = 0;
    this.mine = { ...MINES.dort, large: 0 };
    this.traine = { x: new Ressort(0), y: new Ressort(0) }; // le bonnet suit en retard
    this.dresse = 0; // au Grand Réveil, il se tient tout droit
    this.allonge = { G: 1, D: 1 };
    this.segments = {};

    // Tout le corps est agrandi depuis ses pieds, qui restent donc au sol.
    const grand = o.groupe(this.racine);
    grand.scale.setScalar(GRANDEUR);
    grand.add(s.pivot);

    const { costume, accent, couleur, bonnet } = apparence;
    const peau = o.toon(couleur);
    this.m = {
      peau, joue: o.toon(new THREE.Color(couleur).lerp(new THREE.Color(0xe8607a), 0.42)), cerne: o.toon(new THREE.Color(couleur).lerp(new THREE.Color(0x7a4fae), 0.62)),
      large: rayures(o.toon, costume, accent, 9), fin: rayures(o.toon, costume, accent, 5), uni: o.toon(costume), accent: o.toon(accent), bonnet: o.toon(bonnet),
      poil: o.toon(0xcfc8de), blanc: o.toon(0xffffff), noir: o.toon(0x1a1030), bec: o.toon(0xffa62b), bouche: o.toon(0x6e1f35), langue: o.toon(0xf0768a),
    };
    this.habiller(o);
    this.coiffer(o);
    this.abimer(o);
    souder(grand);

    this.queue = new Boudin(20, 12, this.m.bonnet);
    this.pompon = o.bille(0.105, this.m.uni, this.racine, 0, 0, 0);
    this.racine.add(...this.queue.mailles);
    this.lumineux = [peau, this.m.large, this.m.fin, this.m.uni, this.m.accent, this.m.bonnet];
  }

  // ---------- le corps ----------
  habiller(o) {
    const { s, m } = this;
    const { forme, bille, tube, groupe } = o;
    // Une veste de pyjama trop large en bas, trop étroite en haut : aucune épaule, tout en hanches.
    forme(profil([[0.001, -0.18], [0.2, -0.19], [0.215, -0.17], [0.17, 0.02], [0.14, 0.12], [0.001, 0.14]]), m.large, s.bassin);
    forme(profil([[0.001, -0.06], [0.155, -0.04], [0.142, 0.14], [0.135, 0.3], [0.001, 0.32]]), m.large, s.buste).scale.set(0.92, 1, 1);
    forme(profil([[0.001, -0.06], [0.132, -0.04], [0.14, 0.1], [0.158, 0.2], [0.14, 0.27], [0.075, 0.33], [0.001, 0.34]]), m.large, s.torse).scale.set(0.9, 1, 1.12);
    for (const [parent, y] of [[s.torse, 0.2], [s.torse, 0.06], [s.buste, 0.14], [s.bassin, 0.02]]) bille(0.024, m.accent, parent, parent === s.bassin ? 0.172 : 0.138, y, 0).scale.x = 0.5;
    // Le col, et un cou qui n'en finit pas.
    for (const z of [-1, 1]) {
      const pan = forme(new THREE.SphereGeometry(0.085, 14, 10), m.uni, s.torse, 0.07, 0.305, z * 0.065);
      pan.scale.set(1, 0.34, 0.9);
      pan.rotation.set(z * 0.5, 0, -0.5);
    }
    s.tete.position.y += COU;
    s.tete.scale.setScalar(1.14);
    tube(0.05, 0.062, 0.3, m.peau, s.torse, 0.01, 0.43, 0);
    bille(0.03, m.peau, s.torse, 0.052, 0.43, 0);

    for (const [cote, z] of COTES) {
      const [epaule, coude, hanche, genou] = ['epaule', 'coude', 'hanche', 'genou'].map((nom) => s[`${nom}${cote}`]);
      const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
      // Les bras s'allongent pour de bon : chaque segment a son groupe, que maj() étire.
      const manche = (parent, r1, r2, longueur) => {
        bille(r1, m.fin, parent, 0, 0, 0);
        const g = groupe(parent);
        forme(new THREE.CylinderGeometry(r1, r2, 1, 16, 1, true).translate(0, -0.5, 0), m.fin, g);
        g.scale.y = longueur;
        return g;
      };
      this.segments[cote] = [manche(epaule, 0.07, 0.066, OS.bras), manche(coude, 0.066, 0.1, OS.avantBras)];
      tube(0.1, 0.108, 0.05, m.accent, main, 0, 0.055, 0);
      bille(0.074, m.peau, main, 0, -0.02, 0).scale.set(0.9, 1.05, 0.72);
      for (const [x, angle] of [[-0.045, -0.24], [0, 0], [0.045, 0.24]]) {
        const doigt = forme(new THREE.CapsuleGeometry(0.026, 0.07, 4, 10), m.peau, main, x, -0.115, 0);
        doigt.rotation.z = angle;
      }
      const pouce = forme(new THREE.CapsuleGeometry(0.027, 0.045, 4, 10), m.peau, main, 0.07, -0.02, z * -0.02);
      pouce.rotation.z = 1;

      // Un pantalon trop court, des chevilles à l'air, et deux pantoufles en forme d'oie.
      bille(0.092, m.fin, hanche, 0, 0, 0);
      forme(new THREE.CylinderGeometry(0.092, 0.08, OS.cuisse, 16, 1, true), m.fin, hanche, 0, -OS.cuisse / 2, 0);
      bille(0.08, m.fin, genou, 0, 0, 0);
      forme(new THREE.CylinderGeometry(0.08, 0.108, 0.25, 16, 1, true), m.fin, genou, 0, -0.125, 0);
      tube(0.108, 0.112, 0.04, m.accent, genou, 0, -0.26, 0);
      tube(0.036, 0.034, 0.14, m.peau, genou, 0, -0.32, 0);
      const chausson = this[`chausson${cote}`] = groupe(pied);
      bille(0.05, m.peau, pied, 0.02, 0.01, 0);
      const semelle = forme(new THREE.CapsuleGeometry(0.088, 0.17, 6, 16), m.bonnet, chausson, 0.085, 0.045, 0);
      semelle.rotation.z = Math.PI / 2;
      semelle.scale.set(0.84, 1, 1.05);
      bille(0.082, m.bonnet, chausson, 0.17, 0.085, 0);
      const bec = forme(new THREE.SphereGeometry(0.05, 12, 8), m.bec, chausson, 0.262, 0.07, 0);
      bec.scale.set(1.15, 0.42, 1.05);
      for (const cote2 of [-1, 1]) {
        bille(0.026, m.blanc, chausson, 0.215, 0.132, cote2 * 0.042);
        bille(0.013, m.noir, chausson, 0.237, 0.136, cote2 * 0.045);
      }
    }
  }

  // ---------- la tête ----------
  coiffer(o) {
    const { s: { tete }, m } = this;
    const { forme, bille, groupe, tube } = o;
    const net = (x, y, z) => { const g = groupe(tete, x, y, z); g.userData.net = true; return g; };
    bille(0.19, m.peau, tete, -0.005, 0.27, 0).scale.set(0.94, 1.32, 0.9);
    bille(0.115, m.peau, tete, 0.035, 0.07, 0).scale.set(0.95, 1.05, 0.95);
    for (const z of [-1, 1]) {
      const oreille = bille(0.1, m.peau, tete, -0.03, 0.24, z * 0.205);
      oreille.scale.set(0.72, 1.1, 0.42);
      oreille.rotation.y = z * 0.5;
      bille(0.06, m.joue, tete, -0.005, 0.24, z * 0.232).scale.set(0.5, 1, 0.3);
      // Quelques mèches, sous le bonnet.
      for (const [x, y, a] of [[-0.14, 0.3, 0.5], [-0.17, 0.22, 0.75], [-0.09, 0.36, 0.2]]) {
        const meche = forme(new THREE.ConeGeometry(0.04, 0.17, 7), m.poil, tete, x, y, z * 0.125);
        meche.rotation.set(z * 0.5, 0, Math.PI - a);
      }
    }
    // Un nez qui pend, et une grosse moustache argentée, en rideau. Le menton, lui, est nu.
    const visage = net();
    const nez = bille(0.082, m.joue, visage, 0.232, 0.2, 0);
    nez.scale.set(1.15, 0.94, 1);
    nez.rotation.z = -0.3;
    this.nez = groupe(tete, 0.29, 0.15, 0.03);
    for (const z of [-1, 1]) {
      const pan = forme(new THREE.CapsuleGeometry(0.043, 0.1, 6, 14), m.poil, visage, 0.168, 0.1, z * 0.075);
      pan.rotation.set(z * 1.12, 0, 0);
      const bout = bille(0.045, m.poil, visage, 0.128, 0.045, z * 0.142);
      bout.scale.set(0.9, 1.5, 0.75);
    }

    // Les yeux : un globe, une pupille, et une paupière qui retombe toujours.
    this.yeux = [-1, 1].map((z) => {
      const oeil = net(0.125, 0.315, z * 0.079);
      bille(0.072, m.blanc, oeil, 0, 0, 0).scale.set(0.78, 1.16, 1);
      const pupille = groupe(oeil, 0.05, -0.012, z * 0.004);
      bille(0.026, m.noir, pupille, 0, 0, 0).scale.x = 0.5;
      const paupiere = groupe(oeil);
      paupiere.userData.net = true;
      const calotte = forme(new THREE.SphereGeometry(0.079, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.cerne, paupiere, 0, 0, 0);
      calotte.scale.set(0.8, 1.16, 1.02);
      const poche = bille(0.05, m.cerne, visage, 0.143, 0.228, z * 0.083);
      poche.scale.set(0.45, 0.42, 1.15);
      const sourcil = net(0.168, 0.415, z * 0.082);
      forme(new THREE.CapsuleGeometry(0.018, 0.085, 4, 8).rotateX(Math.PI / 2), m.poil, sourcil);
      return { pupille, paupiere, sourcil, z };
    });
    this.levres = groupe(tete, 0.146, 0.035, 0);
    bille(0.05, m.bouche, this.levres, 0, 0, 0).scale.set(0.4, 1, 1);
    bille(0.034, m.langue, this.levres, 0.012, -0.022, 0).scale.set(0.4, 0.6, 0.9);

    // Un masque de nuit, remonté sur le front : il dort très bien sans.
    this.masque = net(0, 0.5, 0);
    const lien = forme(new THREE.TorusGeometry(0.168, 0.018, 6, 28), m.noir, this.masque, -0.01, 0, 0);
    lien.rotation.x = Math.PI / 2;
    for (const z of [-1, 1]) {
      const coque = bille(0.072, m.accent, this.masque, 0.135, 0.005, z * 0.07);
      coque.scale.set(0.5, 0.78, 1.1);
      coque.rotation.y = -z * 0.35;
      const cils = forme(new THREE.TorusGeometry(0.034, 0.0075, 5, 14, Math.PI), m.blanc, this.masque, 0.178, 0.012, z * 0.074, false);
      cils.rotation.set(Math.PI, Math.PI / 2 - z * 0.35, 0);
    }
    // Le bonnet : un gros ourlet, une calotte. Sa queue est un boudin (maj).
    const ourlet = forme(new THREE.TorusGeometry(0.15, 0.05, 10, 26), m.uni, tete, -0.03, 0.545, 0);
    ourlet.rotation.set(Math.PI / 2, 0.16, 0);
    forme(new THREE.SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.bonnet, tete, -0.035, 0.555, 0).scale.set(1, 0.9, 1);
    this.attache = groupe(tete, -0.05, 0.64, 0);
    tube(0.045, 0.05, 0.01, m.bonnet, this.attache, 0, 0, 0);
  }

  // Ce qui s'ajoute à mesure qu'il encaisse : un pansement, puis une bosse et une pièce arrachée, puis l'œil au beurre noir.
  abimer(o) {
    const { s, m } = this;
    const { forme, bille, groupe } = o;
    const pansement = (parent, x, y, z, ry, rz) => {
      for (const sens of [-1, 1]) {
        const bande = forme(new THREE.CapsuleGeometry(0.019, 0.075, 4, 8), m.blanc, parent, x, y, z);
        bande.rotation.set(sens * 0.75, ry, rz);
      }
    };
    const stades = STADES.map(() => [s.tete, s.torse, s.genouD].map((os) => groupe(os)));
    pansement(stades[0][0], 0.1, 0.17, 0.155, -0.9, 0);
    pansement(stades[0][2], 0.075, -0.1, 0.03, 0, 0);
    bille(0.062, m.joue, stades[1][0], 0.05, 0.53, 0.14);
    pansement(stades[1][0], 0.07, 0.55, 0.2, -0.7, 0);
    for (const [x, y, z, a] of [[0.1, 0.14, 0.1, 0.5], [0.115, 0.02, -0.06, -0.4]]) {
      const trou = forme(new THREE.ConeGeometry(0.05, 0.11, 3), m.noir, stades[1][1], x, y, z, false);
      trou.rotation.set(a, 0.4, 2.6);
      trou.scale.x = 0.35;
    }
    const coquard = forme(new THREE.TorusGeometry(0.066, 0.022, 7, 20), o.toon(0x5c3c86), stades[2][0], 0.135, 0.31, 0.083, false);
    coquard.rotation.y = Math.PI / 2;
    pansement(stades[2][1], 0.13, 0.2, 0.05, 0.2, 0.3);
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

    // ---------- les bras ----------
    const cible = part > 0 && !attaque.sansZone ? this.cible(c, attaque, image, vue) : null;
    for (const [cote] of COTES) {
      const tend = geste.etire?.includes(cote);
      let voulu = 1;
      if (geste.rafale) voulu = 1.5;
      else if (cible && (tend || geste.vise?.includes(cote))) {
        const loin = this.viser(cote, cible, part);
        if (tend) voulu = clamp((loin - 0.05) / ((OS.bras + OS.avantBras) * GRANDEUR * vue.taille.valeur), 1, ETIRE_MAX);
      } else if (tend) voulu = 1.35;
      this.etirer(cote, lerp(1, voulu, part));
    }
    // ---------- son bonnet, son visage ----------
    this.majBonnet(vue, c, geste.bonnet ? cible ?? this.cible(c, attaque, image, vue) : null, part, h);
    this.majMine(this.mineDe(c, { scene, animation, attaque, image }), c, h);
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
    haut.scale.y = OS.bras * k;
    bas.scale.y = OS.avantBras * k;
    const maigre = 1 / Math.sqrt(k); // en s'étirant, il s'affine
    for (const segment of [haut, bas]) [segment.scale.x, segment.scale.z] = [maigre, maigre];
    this.s[`coude${cote}`].position.y = -OS.bras * k;
    this.s.extremites[`gant${cote}`].position.y = -OS.avantBras * k;
    this.s.extremites[`gant${cote}`].scale.setScalar(1 + (k - 1) * 0.32); // et la main, elle, grossit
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

  // La queue du bonnet pend dans son dos, suit en retard, fouette quand elle frappe, et se dresse au Grand Réveil.
  majBonnet(vue, c, cible, part, h) {
    const { racine, temps } = this;
    const suivre = (ressort, but) => clamp(ressort.suivre(clamp(but, -1, 1), 13, h, 0.34), -1.4, 1.4);
    const sens = c.sens ?? 1;
    const fuite = V(-suivre(this.traine.x, (c.vx ?? 0) * 0.08) * sens, -suivre(this.traine.y, (c.vy ?? 0) * 0.07), 0);
    const eveil = c.eveille > 0 || animationDe(c)?.yeux ? 1 : 0;
    this.dresse += (eveil - this.dresse) * (h > 0 ? 1 - Math.exp(-h * 12) : 0);
    const { dresse } = this;
    const base = racine.worldToLocal(this.attache.getWorldPosition(V()));
    const cou = racine.worldToLocal(this.s.tete.getWorldPosition(V()));
    const axe = base.clone().sub(cou).normalize();
    const vent = (i) => Math.sin(temps * (2 + dresse * 14) + i * 1.3) * (0.03 + 0.02 * dresse);
    const mou = [[0.1, -0.05], [0.13, -0.2], [0.02, -0.36], [-0.17, -0.45], [-0.36, -0.47]]; // le long de la tête, puis derrière elle
    const droit = [[0.13, -0.01], [0.28, 0.02], [0.43, -0.03], [0.58, 0.03], [0.74, -0.02]];
    const cles = [base.clone().addScaledVector(axe, -0.03), ...mou.map(([y, x], i) => {
      const retombe = base.clone().add(V(x, y, 0.05 + vent(i))).addScaledVector(axe, 0.06).addScaledVector(fuite, 0.13 * (i + 1));
      const tendu = base.clone().addScaledVector(axe, droit[i][0]).add(V(droit[i][1] + vent(i), 0, vent(i + 2))).addScaledVector(fuite, 0.03 * (i + 1));
      return retombe.lerp(tendu, dresse);
    })];
    if (cible && part > 0) {
      const but = racine.worldToLocal(V(cible.x, cible.y, vue.objet.position.z));
      for (let i = 1; i < cles.length; i += 1) cles[i].lerp(base.clone().lerp(but, i / (cles.length - 1)).add(V(0, 0.16 * Math.sin((i / (cles.length - 1)) * Math.PI), 0)), part);
    }
    this.queue.poser(courbe(cles, 20), (t) => 0.108 * (1 - t) ** 0.8 + 0.022, V(0, 0, 1));
    this.pompon.position.copy(cles.at(-1));
    this.pompon.scale.setScalar(1 + part * (cible ? 0.5 : 0));
  }

  mineDe(c, { scene, animation, attaque, image }) {
    if (scene) return scene.mine?.findLast(([debut]) => image >= debut)?.[1] ?? 'dort';
    if (SOUFFRANTS.has(c.etat)) return 'mal';
    if (attaque) return animation.mine ?? 'dort';
    if (c.eveille > 0) return 'eveil';
    if (c.fatigue > 0) return 'baille';
    return ['saut', 'chute', 'sprint', 'esquive', 'esquiveAir', 'rebord'].includes(c.etat) ? 'panique' : 'dort';
  }

  majMine(nom, c, h) {
    const suite = h > 0 ? 1 - Math.exp(-h * 20) : 0;
    for (const [cle, valeur] of Object.entries({ large: 0, ...MINES[nom] })) this.mine[cle] += (valeur - this.mine[cle]) * suite;
    const { paupiere, pupille, bouche, sourcil, large } = this.mine;
    const use = smoothstep(this.degats, STADES[0], STADES[2]);
    const ferme = Math.max(paupiere, this.temps % 4.3 < 0.11 ? 1 : 0, 0.28 * use);
    this.yeux.forEach((oeil, i) => {
      oeil.paupiere.rotation.z = lerp(1.25, -0.95, ferme);
      oeil.pupille.scale.setScalar(pupille * (i && this.degats >= STADES[2] ? 0.6 : 1));
      oeil.pupille.position.y = -0.012 - 0.02 * paupiere;
      oeil.sourcil.position.y = 0.41 + 0.03 * Math.max(0, sourcil);
      oeil.sourcil.rotation.x = oeil.z * (sourcil < 0 ? -sourcil * 0.5 : -sourcil * 0.35);
    });
    const ouvre = bouche + (nom === 'dort' ? 0.06 * Math.sin(this.temps * 2.2) : 0) + use * 0.12 * (1 + Math.sin(this.temps * 9));
    this.levres.scale.set(1, Math.max(0.1, ouvre), Math.max(0.5, 0.75 + large));
    this.levres.position.y = 0.042 - 0.03 * ouvre;
    // Le masque glisse, coup après coup, jusqu'à pendre sur une oreille.
    this.masque.rotation.x = -0.5 * use;
    this.masque.position.y = 0.5 - 0.03 * use;
    // Au Grand Réveil, le bonnet rougeoie d'or.
    if (c.eveille > 0) for (const matiere of [this.m.uni, this.m.bonnet]) matiere.emissive.copy(OR).multiplyScalar(0.3 + 0.2 * Math.sin(this.temps * 13));
  }
}

// Habille le squelette commun (voir COSTUMES, costumes.js).
export function echalas(s, o, apparence) {
  s.dormeur = new Dormeur(s, o, apparence);
  s.lumineux = s.dormeur.lumineux;
  s.etoffes = [];
}
