// L'électricité d'un combattant : la bobine qu'il porte et ses gants, qui crépitent de plus en plus, et ce que montrent
// ses coups (`foudre` dans son moveset, une fonction du même nom dans DESSINS), ses poses et ses entrées en scène.
// Purement visuel : c'est la zone du coup, ou son tir, qui touche. Les éclairs vacillent même pendant l'arrêt à l'impact.
import * as THREE from 'three';
import { CHARGE } from '../data/config.js';
import { palierDe, tirDe, zoneDe } from '../sim/moveset.js';
import { placeDuTir } from '../sim/projectiles.js';
import { Foudre } from './foudre.js';
import { portion, sceneDe } from './mouvement.js';
import { Objet } from './objets.js';
import { Cercle, Plasmas, creerDome } from './plasma.js';
import { VIOLENCE, arcsAutour } from './spheres.js';

const { clamp, damp, lerp } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const COTES = ['G', 'D'];
const RELACHE = 6; // images que met un éclair à s'éteindre après la frappe
const PROFONDEUR = { solide: 1.45, traversable: 0.8 }; // m : du milieu d'une plateforme à son bord
const DOME = { rayon: 1.24, y: 0.92 };
const HAUTEUR_BOBINE = 0.306; // m : celle que ses mains font apparaître
const GEANTE = 13; // fois plus grande : celle du Smash Final
const SURCHARGE = 75; // dégâts qui rendent sa bobine instable aux deux tiers

const alea = (min, max) => min + Math.random() * (max - min);
const vec = () => new THREE.Vector3();
const entre = (a, b, t = 0.5) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
const angle = (de, a) => Math.atan2(a.y - de.y, a.x - de.x);
const decaler = ({ x, y, z = 0 }, dx, dy = 0, dz = 0) => ({ x: x + dx, y: y + dy, z: z + dz });

// Un point du modèle au repos, porté par une articulation.
class Attache extends THREE.Vector3 {
  constructor(os, places, [x, y, z]) {
    super();
    this.os = os;
    this.local = new THREE.Vector3(x, y, z);
    for (let o = os; o?.isBone; o = o.parent) this.local.sub(places.get(o));
  }

  suivre() {
    this.copy(this.local).applyMatrix4(this.os.matrixWorld);
  }
}

// ---------- ce que montrent les coups ----------
// `e` : l'électricité ; `i` : l'instant, voir `lire`. Chacun trace pour cette image seulement.

// Le courant passe d'une main à l'autre, et une boule de lumière grossit entre elles.
function entreMains(e, { G, D }, force, rayon = 0.1) {
  if (force <= 0.02) return;
  const milieu = entre(G.paume, D.paume);
  for (let k = 0; k < 2 + force * 2; k += 1) e.foudre.tracer(G.paume, D.paume, { largeur: 0.004 + force * 0.004, ecart: 0.24, force: 0.5 + force * 0.5, graine: 11 + k });
  e.plasmas.poser(milieu, rayon * (0.4 + 0.6 * force), e.couleur, { force: 0.6 + 0.5 * force, violence: force * 0.8 });
}

// Un éclair de chaque main qui frappe jusqu'au bout de la zone, ou jusqu'à celui qu'il touche.
function lancer(e, i, { largeur = 0.013, branches = 3, ecart = 0.09 } = {}) {
  const { force, mains, but, sens } = i;
  if (!force) {
    for (const { paume } of mains) e.plasmas.poser(paume, 0.03 + 0.05 * i.avant, e.couleur, { force: i.avant, violence: 0.6 });
    return;
  }
  mains.forEach(({ paume, doigts }, k) => {
    e.foudre.tracer(doigts, but, { largeur, ecart, branches, force, graine: 3 + k * 7 });
    e.foudre.tracer(doigts, but, { largeur: largeur * 0.45, ecart: ecart * 1.8, force: force * 0.6, graine: 5 + k * 7 });
    e.plasmas.poser(paume, 0.05 + largeur * 3, e.couleur, { force, violence: 0.8 });
  });
  // S'il ne rencontre personne, il se perd dans l'air.
  if (!e.contact) e.foudre.gerbe(but, 3, 0.16 + largeur * 14, { vers: angle(mains[0].doigts, but), ouverture: 1.9, largeur: largeur * 0.5, force: force * 0.8 });
  else e.foudre.gerbe(but, 4, 0.2 + largeur * 14, { largeur: largeur * 0.5, force, graine: sens + 9 });
}

const DESSINS = {
  gants(e, { force, mains }) {
    for (const { paume } of mains) e.foudre.gerbe(paume, 3, 0.2, { largeur: 0.004, force: force * 0.6 });
  },

  paume(e, { avant, force, mains }) {
    for (const { paume, doigts, vers } of mains) {
      e.plasmas.poser(paume, 0.045 + 0.03 * force, e.couleur, { force: Math.max(avant * 0.6, force), violence: 0.7 });
      if (force) e.foudre.gerbe(doigts, 4, 0.42, { vers, ouverture: 1.7, largeur: 0.007, branches: 1, force });
    }
  },

  // Les deux mains se rapprochent, puis tout part devant lui.
  impulsion(e, i) {
    const { avant, force, t, G, D, sens } = i;
    if (!force) {
      entreMains(e, i, avant);
      return;
    }
    const milieu = entre(G.doigts, D.doigts);
    const devant = sens > 0 ? 0 : Math.PI;
    e.plasmas.poser(milieu, 0.13 + 0.1 * t, e.couleur, { force, violence: 1 });
    e.foudre.gerbe(milieu, 6, 0.95, { vers: devant, ouverture: 1.9, largeur: 0.009, branches: 1, force });
    // Deux fronts courbes avancent.
    for (const [k, retard] of [0, 0.3].entries()) {
      const rayon = 0.25 + 0.95 * clamp(t - retard, 0, 1);
      if (t >= retard) e.foudre.suivre((s) => { const a = devant + (s - 0.5) * 1.9; return { x: milieu.x + Math.cos(a) * rayon, y: milieu.y + Math.sin(a) * rayon, z: milieu.z }; }, { largeur: 0.011, ecart: 0.035, force: force * (1 - 0.35 * k), graine: 21 + k });
    }
  },

  arc: (e, i) => lancer(e, i),

  // Une main au sol : le cercle s'élargit autour de ses pieds, et le courant court à ras de terre.
  champ(e, i) {
    const { avant, force, mains: [main], sol, zone, x } = i;
    e.plasmas.poser(main.paume, 0.07, e.couleur, { force: Math.max(avant * 0.7, force), violence: 0.8 });
    if (!force) return;
    const rayon = zone.x + zone.rayon;
    const plat = e.auSol(i, rayon, { force, rideau: 0.75, haut: 0.55 });
    const pied = { x: main.paume.x, y: sol + 0.02, z: main.paume.z };
    e.foudre.tracer(main.paume, pied, { largeur: 0.012, ecart: 0.25, force });
    for (const cote of [-1, 1]) for (const k of [0, 1]) {
      const a = (k ? 0.9 : -0.35) + 0.25 * Math.sin(e.temps * 21 + k);
      e.foudre.tracer(pied, { x: x + cote * Math.cos(a) * rayon, y: sol + 0.05, z: Math.sin(a) * rayon * plat }, { largeur: 0.009, ecart: 0.07, branches: 2, force, graine: 31 + k + cote * 3 });
    }
    e.dresser(i, rayon, plat, 5, 0.3);
  },

  // Un arc part de chaque main ; ils se rejoignent, et ne font plus qu'un.
  fusion(e, i) {
    const { avant, force, G, D, but } = i;
    if (!force) {
      for (const { paume } of [G, D]) e.plasmas.poser(paume, 0.05, e.couleur, { force: avant, violence: 0.6 });
      return;
    }
    const haut = Math.max(G.doigts.y, D.doigts.y);
    const coeur = { x: lerp((G.doigts.x + D.doigts.x) / 2, but.x, 0.6), y: lerp(haut, but.y, 0.3), z: 0 };
    for (const [k, { doigts }] of [G, D].entries()) e.foudre.tracer(doigts, coeur, { largeur: 0.012, ecart: 0.16, branches: 1, force, graine: 41 + k });
    e.foudre.tracer(coeur, decaler(but, 0, 0.2), { largeur: 0.023, ecart: 0.08, branches: 5, force, graine: 43 });
    e.foudre.gerbe(but, 3, 0.4, { vers: Math.PI / 2, ouverture: 2.4, largeur: 0.007, force });
    e.plasmas.poser(coeur, 0.12, e.couleur, { force, violence: 1 });
  },

  hauteTension(e, i) {
    const { avant, force, charge, G, D, but } = i;
    if (!force) {
      entreMains(e, i, avant * (0.35 + 0.65 * charge), 0.18);
      return;
    }
    const milieu = entre(G.doigts, D.doigts);
    const large = 0.02 + 0.016 * charge;
    e.plasmas.poser(milieu, 0.17 + 0.12 * charge, e.couleur, { force, violence: 1 });
    e.foudre.tracer(milieu, but, { largeur: large, ecart: 0.06, branches: 6, force, graine: 51 });
    for (const [k, { doigts }] of [G, D].entries()) e.foudre.tracer(doigts, but, { largeur: 0.009, ecart: 0.13, branches: 2, force: force * 0.8, graine: 53 + k });
    e.foudre.gerbe(but, 5, 0.6 + 0.5 * charge, { ...(e.contact ? {} : { vers: angle(milieu, but), ouverture: 2.2 }), largeur: 0.009, branches: 1, force });
  },

  orage(e, i) {
    const { avant, force, charge, mains: [main], but, sol, x } = i;
    if (!force) {
      entreMains(e, i, avant * (0.35 + 0.65 * charge), 0.16);
      return;
    }
    const cime = decaler(but, 0, 0.35 + 0.5 * charge);
    e.foudre.tracer(main.doigts, cime, { largeur: 0.024 + 0.014 * charge, ecart: 0.07, branches: 7, force, graine: 61 });
    e.foudre.tracer(main.doigts, cime, { largeur: 0.01, ecart: 0.16, branches: 2, force: force * 0.8, graine: 62 });
    e.foudre.gerbe(cime, 5, 0.7 + 0.4 * charge, { vers: Math.PI / 2, ouverture: 3.4, largeur: 0.009, branches: 1, force });
    e.plasmas.poser(main.doigts, 0.14 + 0.08 * charge, e.couleur, { force, violence: 1 });
    if (sol > -50) e.foudre.tracer({ x, y: sol + 0.6, z: 0.2 }, { x: x + 0.4 * Math.sin(e.temps * 17), y: sol, z: 0.3 }, { largeur: 0.007, ecart: 0.2, force: force * 0.6, graine: 63 });
  },

  // Le champ tourne à plat autour de lui, comme dans un moteur à induction.
  tournant(e, i) {
    const { avant, force, charge, x, y, zone } = i;
    if (!force) {
      entreMains(e, i, avant * (0.35 + 0.65 * charge), 0.15);
      return;
    }
    const rayon = zone.x + zone.rayon * 0.8;
    const plat = e.auSol(i, rayon, { force, rideau: 0.9, haut: 0.8 });
    for (let k = 0; k < 3; k += 1) {
      const depart = -e.temps * 17 + (k * TOUR) / 3;
      const haut = y + zone.y + (k - 1) * 0.16;
      e.foudre.suivre((s) => { const a = depart + s * 1.7; return { x: x + Math.cos(a) * rayon, y: haut, z: Math.sin(a) * rayon * plat }; }, { largeur: 0.017 + 0.008 * charge, ecart: 0.05, effile: 0.8, force, graine: 71 + k });
    }
    for (const [k, { doigts }] of [i.G, i.D].entries()) e.foudre.gerbe(doigts, 3, 0.4, { largeur: 0.007, force, graine: 75 + k * 5 });
    e.dresser(i, rayon, plat, 4, 0.4);
  },

  // Des barreaux de lumière l'entourent, d'un pôle à l'autre.
  cage(e, { avant, force, x, y, image }) {
    const part = Math.max(force, avant * 0.4);
    const rayon = 1.14 * (0.35 + 0.65 * portion(image, 2, 9));
    const centre = { x, y: y + 1, z: 0 };
    for (let k = 0; k < 6; k += 1) {
      const longitude = (k * TOUR) / 6 + e.temps * 5;
      e.foudre.suivre((s) => ({ x: centre.x + Math.sin(s * Math.PI) * Math.cos(longitude) * rayon, y: centre.y + Math.cos(s * Math.PI) * rayon, z: Math.sin(s * Math.PI) * Math.sin(longitude) * rayon }), { largeur: 0.008, ecart: 0.045, force: part, graine: 81 + k });
    }
    for (const s of [1, -1]) e.plasmas.poser(decaler(centre, 0, s * rayon), 0.07, e.couleur, { force: part, violence: 0.9 });
  },

  // La petite bobine flotte entre ses mains ; la sphère grossit au-dessus, palier après palier.
  bobine(e, i) {
    const { coup, c, image, lieu, G, D } = i;
    const [depart] = coup.tir.images;
    if (image >= depart) return; // la sphère est partie : la bobine s'efface toute seule
    const palier = palierDe(coup.tir, c.action.charge);
    const place = placeDuTir(tirDe(coup.tir, c.action.charge));
    const milieu = entre(G.paume, D.paume);
    e.sortirBobine(decaler(milieu, 0, -0.17), portion(image, 1, 8));
    const rayon = e.tient = damp(e.tient, place.rayon * portion(image, 5, 13), 9, e.h);
    const centre = lieu(place.x, place.y);
    if (rayon < 0.02) return;
    e.foyer = { ...centre, rayon };
    const violence = VIOLENCE[palier];
    e.plasmas.poser(centre, rayon * (1 + 0.04 * Math.sin(e.temps * 37)), e.couleur, { violence, graine: 5 });
    const { sommet } = e.prop;
    for (let k = 0; k < 2 + palier; k += 1) e.foudre.tracer(sommet, decaler(centre, alea(-0.3, 0.1) * rayon, alea(-0.4, 0.4) * rayon), { largeur: 0.006 + palier * 0.002, ecart: 0.2, graine: 91 + k });
    for (const { doigts } of [G, D]) e.foudre.tracer(doigts, sommet, { largeur: 0.004, ecart: 0.25, force: 0.7, graine: 95 });
    if (palier) arcsAutour(e.foudre, centre, rayon, palier === 1 ? 3 : 5, e.temps, { largeur: 0.007 + palier * 0.002 });
    if (palier === 2) e.foudre.gerbe(centre, 4, rayon * 1.9, { largeur: 0.009, branches: 1, graine: 97 });
  },

  // Sa main tendue bat à chaque impulsion.
  main(e, { coup, c, image, mains: [main], sens }) {
    const [depart] = coup.tir.images;
    const depuis = image + 1 - depart;
    const eclat = depuis >= 0 && depuis < 5 ? 1 - depuis / 5 : 0;
    e.plasmas.poser(main.doigts, 0.05 + 0.08 * eclat, e.couleur, { force: 0.6 + 0.7 * eclat, violence: 0.9 });
    if (eclat) e.foudre.gerbe(main.doigts, 4, 0.45, { vers: sens > 0 ? 0 : Math.PI, ouverture: 1.5, largeur: 0.006, force: eclat, graine: 101 + (c.action.tour ?? 0) });
    e.foudre.gerbe(main.paume, 2, 0.16, { largeur: 0.004, force: 0.7, graine: 107 });
  },

  dome(e, { coup, c, image, x, y, sol }) {
    const [debut, fin] = coup.absorbe;
    const part = portion(image, debut - 4, debut + 2) * (1 - portion(image, fin - 2, fin + 4));
    if (part <= 0) return;
    const centre = { x, y: y + DOME.y, z: 0 };
    const rayon = DOME.rayon * (0.55 + 0.45 * portion(image, debut - 4, debut + 3));
    e.couvrir(centre, rayon, part, sol);
    const nerveux = c.action.absorbee ? 6 : 3;
    arcsAutour(e.foudre, centre, rayon * 0.9, nerveux, e.temps * 0.55, { largeur: 0.006, force: part, graine: 111 });
    for (const [k, { paume }] of [e.G, e.D].entries()) {
      const a = Math.atan2(paume.y - centre.y, paume.x - centre.x) + 0.3 * Math.sin(e.temps * 13 + k);
      e.foudre.tracer(paume, { x: centre.x + Math.cos(a) * rayon * 0.9, y: centre.y + Math.sin(a) * rayon * 0.9, z: 0.5 }, { largeur: 0.005, ecart: 0.2, force: part * 0.8, graine: 117 + k });
    }
  },

  // Un anneau magnétique sous ses semelles, une colonne de foudre jusqu'au point de départ.
  colonne(e, i) {
    const { avant, force, image, coup, x, y, sol } = i;
    const parti = image >= coup.trajet.debut;
    if (!parti || !e.depart) e.depart = { x, y };
    const part = parti ? Math.max(0, 1 - (image - coup.trajet.debut - coup.trajet.duree) / 8) : avant;
    if (part <= 0) return;
    e.cercle.poser({ x, y: parti ? y - 0.05 : Math.max(y, sol), rayon: 0.24 + 0.34 * (parti ? 1 : avant), force: part * 1.15, rideau: parti ? 0 : 0.9, haut: 0.7 }, e.h);
    if (!parti) {
      entreMains(e, i, avant * 0.7, 0.09);
      return;
    }
    const bas = { x: e.depart.x, y: e.depart.y, z: 0 };
    const pieds = { x, y: y - 0.04, z: 0 };
    if (pieds.y - bas.y < 0.1) return;
    const montee = portion(image, coup.trajet.debut + coup.trajet.duree * 0.6, coup.trajet.debut + coup.trajet.duree + 8); // elle se vide par le bas
    const pied = entre(bas, pieds, montee * 0.8);
    e.foudre.tracer(pieds, pied, { largeur: 0.028, ecart: 0.035, branches: 5, force: part, graine: 121 });
    for (const cote of [-1, 1]) e.foudre.tracer(decaler(pieds, cote * 0.26), decaler(pied, cote * 0.12), { largeur: 0.012, ecart: 0.07, branches: 3, force: part, graine: 123 + cote });
    e.plasmas.poser(decaler(pieds, 0, -0.03), 0.2, e.couleur, { force: part, violence: 0.7 });
    if (montee < 0.05) e.foudre.gerbe(pied, 4, 0.8, { vers: Math.PI / 2, ouverture: 2.8, largeur: 0.008, force: part, graine: 127 });
  },

  // Une bobine géante se dresse derrière lui, et la foudre tombe partout.
  tempete(e, i) {
    const { image, coup, G, D, x, sens, sol } = i;
    const { preparation, active } = coup.duree;
    const monte = portion(image, 8, preparation - 6);
    const socle = { x: x - sens * 0.25, y: Math.max(sol, i.y - 6), z: -1.5 };
    e.dresserGeante(socle, monte);
    entreMains(e, i, 1 - portion(image, 22, 30), 0.14);
    const cime = decaler(socle, 0, HAUTEUR_BOBINE * GEANTE * 0.97 * monte);
    e.dechainer(cime, monte);
    for (const [k, { doigts }] of [G, D].entries()) if (image > 28) e.foudre.tracer(cime, doigts, { largeur: 0.012, ecart: 0.12, branches: 2, graine: 131 + k });
    if (image < preparation || image > preparation + active) return;
    e.foudre.tracer(cime, { x: x + 1.5 * Math.sin(e.temps * 7), y: cime.y + 8, z: -2 }, { largeur: 0.03, ecart: 0.09, branches: 5, graine: 133 });
    // Trois foudres par seconde environ tombent au hasard ; celles qui touchent viennent des contacts.
    e.averse -= e.h;
    if (e.averse > 0) return;
    e.averse = alea(0.07, 0.17);
    const ou = x + alea(-7, 7);
    e.tomber(ou, i.y + 2, { largeur: 0.02, branches: 5, duree: 0.2 });
  },

  foudroiement(e, i) {
    const { avant, force, t, G, D, sens, x, sol, but } = i;
    const { recuperation } = i.coup.duree;
    const fin = clamp((i.image - i.coup.duree.preparation - 8) / (recuperation * 0.5), 0, 1);
    const socle = { x: x - sens * 0.25, y: Math.max(sol, i.y - 6), z: -1.5 };
    e.dresserGeante(socle, 1 - fin);
    if (fin < 1) e.dechainer(decaler(socle, 0, HAUTEUR_BOBINE * GEANTE * 0.97 * (1 - fin)), 1 - fin);
    if (!force) {
      for (const { paume } of [G, D]) e.plasmas.poser(paume, 0.1 * avant, e.couleur, { force: avant, violence: 1 });
      return;
    }
    const cible = e.contact ?? { x: x + sens * 2.4, y: sol > -50 ? sol : but.y, z: 0 };
    const ciel = { x: cible.x - sens * 1.2, y: cible.y + 11, z: -0.6 };
    for (const [k, largeur] of [0.075, 0.034, 0.018].entries()) e.foudre.tracer(ciel, cible, { largeur, ecart: 0.035 + k * 0.03, branches: 4 + k * 2, force, graine: 141 + k });
    e.foudre.gerbe(cible, 7, 1.9, { largeur: 0.015, branches: 1, force, graine: 147 });
    e.foudre.tracer(i.mains[0].doigts, cible, { largeur: 0.022, ecart: 0.08, branches: 3, force, graine: 149 });
    e.plasmas.poser(cible, 0.5 + 0.3 * t, e.couleur, { force, violence: 1 });
    if (sol > -50) e.cercle.poser({ x: cible.x, y: sol, rayon: 0.6 + 2.6 * t + (1 - force) * 0.8, force, rideau: 1, haut: 1.5, plat: Math.min(1, PROFONDEUR.solide / (0.6 + 2.6 * t + (1 - force) * 0.8)) }, e.h);
  },
};

// ---------- ce que montrent ses poses et ses mises en scène ----------
// Poses en volume (src/data/figures.js) : `A`, la main qui mène ; `depuis`, secondes écoulées dans cette pose.
const POSES = {
  // Une étincelle entre le pouce et l'index.
  etincelle(e, { A }) {
    const bat = 0.55 + 0.45 * Math.sin(e.temps * 19) * Math.sin(e.temps * 7.3);
    e.plasmas.poser(A.pince, 0.014 + 0.007 * bat, e.couleur, { force: 0.8 + 0.6 * bat, violence: 1 });
    e.foudre.gerbe(A.pince, 3, 0.035 + 0.05 * bat, { largeur: 0.0028, vers: Math.PI / 2, ouverture: 3.4, force: 0.6 + 0.4 * bat });
  },

  // Une sphère grandit au-dessus de sa paume.
  spherePaume(e, { A, depuis }) {
    const rayon = e.tenue = 0.135 * portion(depuis, 0.15, 1.3);
    if (rayon < 0.01) return;
    const centre = e.centre = decaler(A.paume, 0, 0.075 + rayon + 0.012 * Math.sin(e.temps * 2.1));
    e.plasmas.poser(centre, rayon, e.couleur, { force: 0.95, violence: 0.5, graine: 5 });
    arcsAutour(e.foudre, centre, rayon, 3, e.temps * 0.7, { largeur: 0.005 });
    for (const [k, depart] of [A.paume, A.doigts].entries()) e.foudre.tracer(depart, decaler(centre, 0, -rayon * 0.6), { largeur: 0.0045, ecart: 0.24, force: 0.8, graine: 201 + k });
  },

  // Il referme les doigts : elle s'éteint dans son poing.
  sphereFermee(e, { A, depuis }) {
    const reste = 1 - portion(depuis, 0.05, 0.3);
    if (reste > 0 && e.tenue && e.centre) {
      const centre = entre(A.paume, e.centre, reste);
      e.plasmas.poser(centre, e.tenue * reste, e.couleur, { force: 1 + 0.6 * (1 - reste), violence: 1, graine: 5 });
    }
    const etincelles = Math.max(0, 1 - Math.max(0, depuis - 0.2) / 0.6);
    if (depuis > 0.2 && etincelles) e.foudre.gerbe(A.paume, 5, 0.1 + 0.16 * etincelles, { largeur: 0.0045, force: etincelles });
  },

  // Ses gants répondent quand il les vérifie.
  gants(e, { depuis }) {
    if (depuis < 0.12) return;
    for (const { paume, doigts } of [e.G, e.D]) {
      e.plasmas.poser(paume, 0.03, e.couleur, { force: 0.8, violence: 1 });
      e.foudre.gerbe(doigts, 2, 0.09, { largeur: 0.004, force: 0.7 });
    }
    e.foudre.tracer(e.G.doigts, e.D.doigts, { largeur: 0.005, ecart: 0.26, force: 0.5 + 0.5 * Math.sin(e.temps * 23), graine: 207 });
  },
};

// Entrée et victoires : `foudre` dans leur animation. `image` : depuis le début ; `passe(n)` : vrai à l'image `n` seulement.
const SCENES = {
  // Un cercle s'allume au sol, les étincelles se multiplient, et la foudre le dépose.
  apparition(e, { image, passe, x, y, sol }) {
    const part = portion(image, 0, 14) * (1 - portion(image, 52, 84));
    const rayon = 0.4 + 0.62 * portion(image, 0, 28);
    const tension = portion(image, 12, 32);
    if (part > 0) {
      e.cercle.poser({ x, y: sol, rayon, force: part, rideau: 0.35 + 0.65 * tension, haut: 0.35 + 1.5 * tension * part }, e.h);
      e.dresser({ x, sol, force: part }, rayon, 1, 5, 0.16 + 0.5 * tension);
    }
    if (image < 34 && Math.random() < e.h * (7 + image * 0.7)) {
      const a = Math.random() * TOUR;
      e.chocs.push({ x: x + Math.cos(a) * rayon, y: sol, z: Math.sin(a) * rayon, force: 0.25 });
    }
    const eclair = portion(image, 29, 33) * (1 - portion(image, 37, 52));
    if (eclair > 0) {
      for (const [k, largeur] of [0.06, 0.028, 0.016].entries()) e.foudre.tracer({ x: x + 0.9 - k * 0.7, y: sol + 11, z: -1.2 }, { x, y: sol, z: 0.1 }, { largeur: largeur * (0.5 + 0.5 * eclair), ecart: 0.035 + k * 0.03, branches: 4 + k * 2, force: eclair, graine: 211 + k });
      e.plasmas.poser({ x, y: y + 0.95, z: 0.1 }, 0.35 + 0.6 * eclair, e.couleur, { force: eclair * 0.85, violence: 0.8 });
    }
    if (!passe(32)) return;
    e.chocs.push({ x, y: sol, z: 0, force: 1 });
    e.electrocuter(e.vue, { duree: 0.8, force: 0.9 });
    e.vue.flash(26);
  },

  // Une grande bobine se dresse derrière lui, et le ciel lui répond.
  triomphe(e, { image, passe, x, sens, sol }) {
    const monte = portion(image, 6, 54);
    const socle = { x: x - sens * 0.5, y: sol, z: -1.7 };
    const taille = 9;
    e.dresserGeante(socle, monte, taille);
    const cime = decaler(socle, 0, HAUTEUR_BOBINE * taille * 0.96 * monte);
    e.dechainer(cime, monte, 1.25);
    if (image < 56) return;
    e.foudre.tracer(cime, { x: cime.x + 1.3 * Math.sin(e.temps * 2.3), y: cime.y + 7, z: -2.4 }, { largeur: 0.026, ecart: 0.09, branches: 5, graine: 221 });
    for (const cote of [-1, 1]) {
      const pied = { x: socle.x + cote * (1.7 + 0.5 * Math.sin(e.temps * 1.7 + cote)), y: sol, z: -1.3 + 0.5 * Math.sin(e.temps * 2.9 + cote * 2) };
      if (Math.sin(e.temps * 5.1 + cote * 1.4) > -0.25) e.foudre.tracer(cime, pied, { largeur: 0.015, ecart: 0.13, branches: 4, graine: 223 + cote });
    }
    e.averse -= e.h;
    if (!passe(57) && e.averse > 0) return;
    e.averse = alea(0.25, 0.7);
    e.tomber(x + (Math.random() < 0.5 ? -1 : 1) * alea(1.7, 5.5), sol + 2, { largeur: 0.024, branches: 5, duree: 0.24 });
  },
};

// Ce que chaque coup demande à la bobine, de 0 à 1 ; elle brille d'autant plus.
const EFFORT = { gants: 0.25, paume: 0.45, main: 0.6, cage: 0.65, tempete: 1.4, foudroiement: 1.6 };
const EFFORT_POSE = { etincelle: 0.12, spherePaume: 0.35, gants: 0.4, triomphe: 1.1, apparition: 0.8 };

export class Electricite {
  // `vue` : le combattant tel qu'on le voit (combattant.js) ; `eclat` : la couleur de ses éclairs.
  constructor(vue, eclat) {
    this.vue = vue;
    this.couleur = new THREE.Color(eclat);
    this.foudre = new Foudre(1700, this.couleur);
    this.plasmas = new Plasmas(10);
    this.cercle = new Cercle(this.couleur);
    this.dome = creerDome();
    this.dome.material.uniforms.couleur.value = this.couleur;
    this.prop = { ...this.installer(1), sommet: vec() };
    this.geante = this.installer(GEANTE);
    this.objets = [this.foudre.maille, this.plasmas.maille, this.cercle.objet, this.dome, this.prop.objet.objet, this.geante.objet.objet]; // à placer dans la scène
    this.sol = () => -100; // hauteur du sol sous un point ; donnée par le combat
    this.temps = 0;
    this.h = 0;
    this.puissance = 0; // ce que ses pouvoirs demandent à la bobine
    this.surcharge = 0; // de 0, intacte, à 1, très instable
    this.lueur = 0; // force de la lumière du bobinage
    this.vacille = 0;
    this.pause = 0.5; // s avant le prochain petit arc
    this.averse = 0;
    this.contact = null; // là où son éclair vient de toucher
    this.victimes = [];
    this.chocs = []; // là où la foudre vient de frapper le décor (effets.js)
    this.tient = 0; // rayon de la sphère qu'il charge
    this.foyer = null; // où elle se trouve : { x, y, z, rayon }
    this.choc = 0; // onde sur le dôme
    this.pose = { nom: null, depuis: 0 }; // pose en volume du moment
    this.scene = { nom: null, image: 0 }; // mise en scène du moment

    const { modele } = vue;
    const infos = modele?.os.bassin.userData;
    this.attaches = [];
    const attacher = (nom, point) => {
      const attache = new Attache(modele.os[nom], modele.places, point);
      this.attaches.push(attache);
      return attache;
    };
    if (infos?.bobine) {
      this.bobine = Object.fromEntries(Object.entries(infos.bobine).map(([nom, p]) => [nom, Array.isArray(p[0]) ? p.map((q) => attacher('torse', q)) : attacher('torse', p)]));
      this.poignets = Object.fromEntries(COTES.map((cote) => {
        const { boules, ampoule, contact } = infos.poignets[cote];
        return [cote, { boules: boules.map((b) => attacher(`avantV${cote}`, b)), ampoule: attacher(`avantV${cote}`, ampoule), contact: attacher(`main${cote}`, contact) }];
      }));
    }
    for (const cote of COTES) {
      // pince : là où le pouce et l'index se touchent.
      this[cote] = { cote, paume: vec(), doigts: vec(), pince: vec(), coude: vec(), vers: 0 };
      if (!infos?.mains) continue;
      const [axe, dos, pouce] = [infos.mains[cote].axe, infos.mains[cote].dos, infos.mains[cote].pouce].map((v) => vec().fromArray(v));
      Object.assign(this[cote], {
        versPaume: axe.clone().multiplyScalar(0.085).addScaledVector(dos, -0.03), versDoigts: axe.clone().multiplyScalar(0.17),
        versPince: axe.clone().multiplyScalar(0.145).addScaledVector(pouce, 0.04).addScaledVector(dos, -0.035),
      });
    }
  }

  installer(echelle) {
    return { objet: new Objet('bobine'), echelle, part: 0, voulue: 0 }; // part : de 0, absente, à 1, sortie
  }

  // ---------- à chaque image ----------
  // `h` : secondes écoulées, même pendant un arrêt à l'impact ; `coup` : l'attaque en cours, s'il y en a une.
  maj(c, coup, alpha, h) {
    const { foudre, plasmas, vue } = this;
    const visible = vue.objet.visible;
    this.h = h;
    this.sens = c.sens;
    this.temps += h;
    this.foyer = null;
    this.chocs = [];
    this.prop.voulue = this.geante.voulue = 0;
    this.dome.visible = false;
    this.cercle.objet.visible = false;
    for (const attache of this.attaches) attache.suivre();
    for (const cote of COTES) this.suivreMain(this[cote]);
    foudre.commencer(h);
    plasmas.commencer(h);
    if (this.contact && (this.contact.reste -= h) <= 0) this.contact = null;
    if (coup !== this.coup) this.commencerCoup(coup);

    const instant = coup?.foudre && this.lire(c, coup, alpha);
    this.surcharge = 1 - Math.exp(-(vue.modele?.blessures?.total ?? 0) / SURCHARGE);
    const scene = sceneDe(c);
    const { figure } = vue;
    const pose = !coup && visible && figure.part > 0.5 && figure.nom in POSES ? figure.nom : null;
    this.pose = { nom: pose, depuis: pose === this.pose.nom ? this.pose.depuis + h : 0 };
    const effort = instant ? (EFFORT[coup.foudre] ?? 0.8) * Math.max(instant.force, instant.avant * (0.4 + 0.6 * instant.charge)) : Math.max(EFFORT_POSE[pose] ?? 0, EFFORT_POSE[scene?.foudre] ?? 0);
    this.puissance = damp(this.puissance, effort, effort > this.puissance ? 16 : 1.9, h);
    if (visible) this.crepiter(c);
    if (instant && visible) DESSINS[coup.foudre](this, instant);
    if (pose) POSES[pose](this, { A: this[c.sens > 0 ? 'G' : 'D'], depuis: this.pose.depuis });
    this.jouer(c, scene);
    if (!this.foyer) this.tient = 0;
    this.electriser(h);
    this.montrerBobines(h);
    foudre.finir(visible || Boolean(scene) || foudre.vivants.length > 0);
    plasmas.finir(visible || Boolean(scene));
  }

  // Entrée ou victoire. Elle peut commencer avant qu'on ne le voie.
  jouer(c, scene) {
    if (!scene?.foudre) {
      this.scene = { nom: null, image: 0 };
      return;
    }
    const avant = this.scene.nom === scene.foudre ? this.scene.image : -1;
    const image = c.imageEtat;
    this.scene = { nom: scene.foudre, image };
    const { x, y } = this.vue.objet.position;
    const sol = this.sol(x, y + 0.1);
    SCENES[scene.foudre](this, { image, passe: (n) => avant < n && image >= n, x, y, sens: c.sens, sol: sol > -50 ? sol : y });
  }

  commencerCoup(coup) {
    this.coup = coup;
    this.contact = null;
    this.depart = null;
    this.averse = 0;
  }

  // Tout ce qu'un dessin a besoin de savoir de cet instant.
  // avant : de 0 à 1 pendant la préparation ; t : de 0 à 1 pendant la frappe ; force : 1 pendant la frappe, puis s'éteint.
  lire(c, coup, alpha) {
    const { x, y } = this.vue.objet.position;
    const image = Math.max(0, c.action.image - 1 + (c.arretImpact > 0 ? 1 : alpha));
    const { preparation, active } = coup.duree;
    const lieu = (dx, dy, z = 0) => ({ x: x + dx * c.sens, y: y + dy, z });
    const zone = coup.zone && zoneDe(coup, { ...c.action, image });
    const { membre, membre2 } = c.moveset.animations[coup.animation];
    const sol = this.sol(x, y + 0.1);
    const but = this.contact ?? (zone && lieu(zone.x2 ?? zone.x, zone.y2 ?? zone.y));
    // Un éclair ne traverse pas le sol.
    if (but && zone?.y2 < 0 && but.y < sol) but.y = sol;
    return {
      c, coup, x, y, sens: c.sens, image, lieu, zone, but, sol, G: this.G, D: this.D,
      mains: [membre ?? 'gantD', membre2].filter(Boolean).map((m) => this[this.vue.coteVu(m, c.sens)]),
      avant: portion(image, 0, preparation), t: clamp((image - preparation) / Math.max(1, active), 0, 1), charge: c.action.charge / CHARGE.max,
      force: image < preparation - 0.5 ? 0 : clamp(1 - (image - preparation - active) / RELACHE, 0, 1),
    };
  }

  suivreMain(main) {
    const { os } = this.vue.modele ?? {};
    const { cote, paume, doigts, pince, coude } = main;
    if (main.versPaume) {
      const { matrixWorld } = os[`main${cote}`];
      paume.copy(main.versPaume).applyMatrix4(matrixWorld);
      doigts.copy(main.versDoigts).applyMatrix4(matrixWorld);
      pince.copy(main.versPince).applyMatrix4(matrixWorld);
      os[`avant${cote}`].getWorldPosition(coude);
    } else {
      this.vue.extremites[`gant${cote}`].getWorldPosition(paume);
      doigts.copy(paume);
      pince.copy(paume);
      this.vue[`coude${cote}`].getWorldPosition(coude);
    }
    main.vers = angle(coude, paume);
  }

  // ---------- la bobine qu'il porte, ses gants ----------
  crepiter(c) {
    const { foudre, plasmas, bobine, puissance, surcharge, temps } = this;
    const agite = clamp(puissance + surcharge * 0.6, 0, 1.6);
    // La lumière du bobinage respire au repos, tremble dans l'effort, et saute quand il est abîmé.
    if (Math.random() < 0.06 + surcharge * 0.2) this.vacille = Math.random();
    this.vacille = damp(this.vacille, 0.5, 9, this.h);
    const saute = surcharge > 0.45 && Math.sin(temps * 31) * Math.sin(temps * 13.7) > 1.25 - surcharge ? 0.15 : 1;
    this.lueur = (0.22 + 0.16 * Math.sin(temps * 2.4) * (1 - agite * 0.5) + 0.5 * this.vacille * (0.4 + agite) + 2.5 * puissance) * saute;
    if (!bobine) return;
    const { sommet, tore, eclateur, bornes, cables, cerceau } = bobine;
    const abime = surcharge > 0.3 ? surcharge : 0;

    if (agite > 0.04) foudre.gerbe(sommet, Math.round(2 + agite * 3), 0.07 + agite * 0.2, { largeur: 0.0035 + agite * 0.003, vers: Math.PI / 2, ouverture: 3.6, force: clamp(agite * 1.6, 0.25, 1) });
    plasmas.poser(sommet, 0.02 + 0.045 * agite, this.couleur, { force: 0.35 + agite, violence: 0.9 });
    // L'éclateur bat : une étincelle entre ses deux boules.
    if (Math.sin(temps * (23 + 40 * agite)) > 0.2 - agite) plasmas.poser(eclateur, 0.014 + 0.02 * agite, this.couleur, { force: 0.9 + agite, violence: 1 });

    // De petits arcs sautent du tore au cerceau, puis le long des câbles et jusqu'aux gants.
    this.pause -= this.h;
    if (this.pause <= 0) {
      this.pause = alea(0.35, 1.25) / (1 + agite * 9 + abime * 5);
      const hasard = Math.random();
      const but = hasard < 0.7 ? cerceau[Math.floor(Math.random() * cerceau.length)] : hasard < 0.85 ? bornes[Math.floor(Math.random() * 2)] : cables[Math.floor(Math.random() * 2)];
      foudre.jeter(tore, but, { largeur: 0.0045 + agite * 0.003, ecart: 0.2 + abime * 0.2, duree: alea(0.07, 0.16) + abime * 0.06, branches: abime ? 1 : 0, force: 0.75 + 0.25 * agite });
      if (abime) this.deborder(c, abime);
    }
    for (const cote of COTES) {
      const { boules, ampoule, contact } = this.poignets[cote];
      foudre.tracer(boules[0], boules[1], { largeur: 0.0025 + 0.002 * agite, ecart: 0.3, force: 0.5 + agite * 0.5, finesse: 2, graine: cote === 'G' ? 151 : 152 });
      if (puissance > 0.12) {
        plasmas.poser(ampoule, 0.02 + 0.014 * puissance, this.couleur, { force: puissance, violence: 1 });
        foudre.tracer(ampoule, contact, { largeur: 0.004, ecart: 0.35, force: clamp(puissance * 1.4, 0, 1), finesse: 3, graine: cote === 'G' ? 153 : 154 });
      }
    }
  }

  // Bobine abîmée : ses arcs partent n'importe où, courent sur lui, et jusqu'au sol quand elle est à bout.
  deborder(c, abime) {
    const { foudre, bobine: { tore, sommet }, vue } = this;
    const depart = Math.random() < 0.5 ? tore : sommet;
    if (abime > 0.58 && Math.random() < abime * 0.6) {
      const reperes = vue.reperes();
      const [a, b] = [reperes[Math.floor(Math.random() * reperes.length)], reperes[Math.floor(Math.random() * reperes.length)]];
      if (a.distanceTo(b) > 0.1) foudre.jeter(a, b, { largeur: 0.005, ecart: 0.22, duree: alea(0.06, 0.13), force: 0.8 });
    }
    const { x, y } = vue.objet.position;
    const sol = this.sol(x, y + 0.1);
    if (abime > 0.78 && sol > -50 && y - sol < 1.5 && Math.random() < 0.35) {
      const bas = { x: x - c.sens * alea(0.35, 0.8), y: sol, z: alea(-0.4, 0.3) };
      foudre.jeter(depart, bas, { largeur: 0.009, ecart: 0.12, branches: 3, duree: alea(0.09, 0.17) });
      this.chocs.push({ ...bas, force: 0.35 });
    } else foudre.jeter(depart, decaler(depart, alea(-0.55, 0.3) * c.sens, alea(-0.25, 0.5), alea(-0.3, 0.3)), { largeur: 0.005, ecart: 0.24, effile: 1, branches: 1, duree: alea(0.06, 0.13) });
  }

  // ---------- le cercle, le dôme, les bobines qu'il fait apparaître ----------
  // Un cercle au sol, aplati s'il déborderait de la plateforme. Renvoie cet aplatissement.
  auSol({ x, sol, c }, rayon, reglages) {
    const plat = Math.min(1, (PROFONDEUR[c.sol?.type] ?? PROFONDEUR.solide) / rayon);
    if (sol > -50) this.cercle.poser({ x, y: sol, rayon, plat, ...reglages }, this.h);
    return plat;
  }

  // Des éclairs se dressent sur le pourtour d'un cercle.
  dresser({ x, sol, force }, rayon, plat, nombre, haut) {
    for (let k = 0; k < nombre; k += 1) {
      const a = (k * TOUR) / nombre + 2.4 * Math.floor(this.temps * 14 + k * 0.3);
      const pied = { x: x + Math.cos(a) * rayon, y: sol + 0.02, z: Math.sin(a) * rayon * plat };
      this.foudre.tracer(pied, decaler(pied, 0.12 * Math.cos(a), haut * (0.6 + 0.5 * Math.sin(this.temps * 27 + k * 2))), { largeur: 0.006, ecart: 0.24, effile: 1, force, finesse: 3, graine: 161 + k });
    }
  }

  couvrir(centre, rayon, force, sol) {
    const { uniforms } = this.dome.material;
    this.dome.visible = true;
    this.dome.position.set(centre.x, centre.y, centre.z);
    this.dome.scale.setScalar(rayon);
    this.choc *= Math.exp(-this.h * 5);
    uniforms.temps.value = this.temps % 600;
    uniforms.force.value = force;
    uniforms.choc.value = this.choc;
    uniforms.sol.value = sol;
  }

  sortirBobine(lieu, part) {
    this.prop.voulue = part;
    this.prop.objet.objet.position.copy(lieu);
    this.prop.sommet.set(lieu.x, lieu.y + HAUTEUR_BOBINE * part * 0.96, lieu.z);
  }

  dresserGeante(lieu, part, echelle = GEANTE) {
    Object.assign(this.geante, { voulue: part, echelle });
    this.geante.objet.objet.position.copy(lieu);
  }

  // Elle apparaît en grandissant, et s'efface quand on n'en a plus besoin.
  montrerBobines(h) {
    for (const bobine of [this.prop, this.geante]) {
      const { objet, voulue, echelle } = bobine;
      const avant = bobine.part;
      bobine.part = damp(bobine.part, voulue, voulue > bobine.part ? 24 : 15, h);
      if (bobine.part < 0.02 && !voulue) bobine.part = 0;
      objet.objet.visible = bobine.part > 0;
      if (!bobine.part) continue;
      const { x, y, z } = objet.objet.position;
      if (bobine === this.prop && voulue < avant) this.foudre.gerbe({ x, y: y + 0.15 * bobine.part, z }, 4, 0.3, { largeur: 0.004, force: bobine.part });
      objet.objet.scale.setScalar(echelle * bobine.part);
      objet.objet.rotation.y = 0.6;
      objet.energie.value.copy(this.couleur).multiplyScalar(1.4 + 0.8 * Math.sin(this.temps * 41));
    }
  }

  // Le tore d'une bobine géante lance des éclairs dans tous les sens.
  dechainer(cime, force, longueur = 1.9) {
    this.foudre.gerbe(cime, 6, longueur, { largeur: 0.014, branches: 2, force, graine: 171 });
    this.plasmas.poser(cime, 0.5, this.couleur, { force, violence: 0.9 });
  }

  // La foudre tombe du ciel en `x`, ou sur `cible`.
  tomber(x, y, options, cible = null) {
    const sol = this.sol(x, y);
    if (!cible && sol < -50) return;
    const bas = cible ?? { x, y: sol, z: alea(-1, 0.6) };
    this.foudre.jeter({ x: bas.x + alea(-1.6, 1.6), y: bas.y + 10, z: -1.4 }, bas, { ecart: 0.07, ...options });
    this.chocs.push({ ...bas, force: 1 });
  }

  // ---------- les contacts ----------
  // Un de ses coups vient de toucher : { x, y }, là où il touche ; `genre` : le nom de ses éclairs.
  toucher({ x, y, foudre: genre, sens = 1 }, victime) {
    const lieu = { x, y, z: 0.12, reste: 0.3 };
    this.contact = lieu;
    if (genre === 'gants') {
      const { paume } = this[this.vue.coteVu('gantD', this.sens)];
      for (let k = 0; k < 5; k += 1) this.foudre.jeter(paume, decaler(paume, alea(-0.22, 0.22), alea(-0.22, 0.22), alea(-0.1, 0.2)), { largeur: 0.005, ecart: 0.25, effile: 1, duree: alea(0.08, 0.17) });
    }
    if (genre === 'tempete') this.tomber(x, y, { largeur: 0.026, branches: 5, duree: 0.2 }, lieu);
    for (let k = 0; k < 4; k += 1) this.foudre.jeter(lieu, decaler(lieu, alea(-0.1, 0.6) * sens, alea(-0.45, 0.45), alea(-0.1, 0.25)), { largeur: 0.006, ecart: 0.24, effile: 1, duree: alea(0.09, 0.2) });
    if (victime && genre !== 'gants') this.electrocuter(victime, { duree: 0.28, force: 0.8 });
  }

  // Des arcs courent sur le corps de `vue` pendant `duree` secondes.
  electrocuter(vue, { duree = 0.3, force = 1 } = {}) {
    const deja = this.victimes.find((v) => v.vue === vue);
    if (deja) Object.assign(deja, { reste: Math.max(deja.reste, duree), force: Math.max(deja.force, force) });
    else this.victimes.push({ vue, reste: duree, force, points: [], change: 0 });
  }

  electriser(h) {
    for (const v of this.victimes) {
      v.reste -= h;
      v.change -= h;
      if (v.reste <= 0 || !v.vue.objet.visible) continue;
      const reperes = v.vue.reperes();
      if (v.change <= 0) {
        // Quelques fois par seconde, le courant change de chemin.
        v.change = 0.07;
        v.points = Array.from({ length: 4 }, () => [Math.floor(Math.random() * reperes.length), Math.floor(Math.random() * reperes.length)]);
      }
      for (const [k, [a, b]] of v.points.entries()) if (a !== b && reperes[a] && reperes[b]) this.foudre.tracer(reperes[a], reperes[b], { largeur: 0.007, ecart: 0.2, branches: 1, force: v.force * clamp(v.reste / 0.12, 0, 1), graine: 181 + k });
    }
    this.victimes = this.victimes.filter((v) => v.reste > 0);
  }

  // Le dôme vient d'avaler un coup, venu de { x, y }.
  encaisser({ x, y }) {
    this.choc = 1;
    this.dome.material.uniforms.impact.value.set(x - this.vue.objet.position.x, y - this.vue.objet.position.y - DOME.y, 0.35).normalize();
  }

  detruire() {
    for (const { objet } of [this.prop, this.geante]) objet.detruire();
  }
}
