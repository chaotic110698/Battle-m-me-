// Ce que montrent les pouvoirs d'Einstein : l'espace qui se plie, le temps qui traîne, la lumière et ses équations.
// Un coup nomme ce qu'il montre (`phenomene` dans son moveset, une fonction du même nom dans DESSINS) ; ses idées et ses entrées en
// scène aussi. Purement visuel : c'est la zone du coup, ou son tir, qui touche. Rien ici ne doit cacher les combattants.
import * as THREE from 'three';
import { DEJA_ECRIT, FORMULES, LECON, SYMBOLES } from '../data/ecriture.js';
import { FIGURES } from '../data/figures.js';
import { palierDe, tirDe } from '../sim/moveset.js';
import { placeDuTir } from '../sim/projectiles.js';
import { Ecriture, composer } from './ecriture.js';
import { Cabine, Cadran, Eclipse, Nappe } from './espace.js';
import { Feuilles } from './feuilles.js';
import { BLEUTE, Grains, tournoyer } from './lumiere.js';
import { portion, sceneDe } from './mouvement.js';
import { Objet } from './objets.js';
import { Pouvoir, TOUR, alea, decaler, entre } from './pouvoir.js';

const { clamp, damp, lerp } = THREE.MathUtils;
const ROUGE = new THREE.Color(0xff6a48);
const BLANC = new THREE.Color(0xfff6e4);
const CRAIE = new THREE.Color(0xe9e7df);
const HAUT = Math.PI / 2;
const MAX_SYMBOLES = 26;

const devant = (sens) => (sens > 0 ? 0 : Math.PI);
// Monte de 0 à 1 entre `a` et `b`, puis redescend entre `c` et `d`.
const cloche = (image, a, b, c, d) => portion(image, a, b) * (1 - portion(image, c, d));
const amorti = (t) => 1 - (1 - clamp(t, 0, 1)) ** 2.4; // part vite, finit doucement

// ---------- ce que montrent les coups ----------
// `e` : ses phénomènes ; `i` : l'instant, voir `lire` (pouvoir.js). Chacun se dessine pour cette image seulement.
const DESSINS = {
  // Le livre s'ouvre d'un coup : une onde de lumière, des feuilles, et ce qu'il y avait d'écrit dessus.
  pages(e, { image, coup, G, D, sens }) {
    const depuis = image - coup.duree.preparation + 1;
    if (depuis < 0) return;
    const livre = decaler(entre(G.paume, D.paume), 0.1 * sens);
    if (e.une('ouvert')) {
      e.feuilles.lancer(livre, sens, 6);
      e.semer('pages', livre, { nombre: 5, vers: devant(sens) + 0.3 * sens, ouverture: 2.1, vitesse: 6.4, taille: 0.18 });
      e.chocs.push({ ...livre, eclair: 4, onde: 0.3, rayon: 1.8 });
    }
    const va = amorti(depuis / 15);
    for (const k of [0, 1, 2]) e.front(livre, 0.12 + 1.05 * va - 0.17 * k, devant(sens), { ouverture: 1.5, couleur: k ? BLEUTE : undefined, force: (1 - va) ** 0.7 * (1.1 - 0.3 * k), largeur: 0.016 - 0.004 * k });
  },

  // Sa main trace un cercle ; l'espace s'y bombe comme une loupe, avance, et repousse ce qu'il rencontre.
  lentille(e, i) {
    const { image, coup, sens, t, zone, lieu, G, D } = i;
    const { preparation: p, active } = coup.duree;
    const lance = coup.sansZone; // une projection : devant ses mains
    const rayon = lance ? 0.46 : zone.rayon;
    const centre = lance ? decaler(entre(G.paume, D.paume), (0.35 + 0.3 * t) * sens, 0, 0.25) : lieu(zone.x + 0.22 * t, zone.y, 0.25);
    const trace = lance ? 1 : portion(image, p - 6, p);
    const reste = 1 - portion(image, p + active - 1, p + active + 8);
    e.loupe(centre, rayon, { trace, force: trace * reste, pli: reste * (lance ? 1 : portion(image, p - 3, p + 1)), ouvert: 1 + 0.35 * t, depart: -HAUT, sens });
    if (image < p || !e.une('frappe')) return;
    e.semer('lentille', centre, { nombre: 3, vers: devant(sens), ouverture: 2.2, rayon: rayon * 0.6 });
    e.chocs.push({ ...centre, onde: 0.35, rayon: 2.2, eclair: 3 });
  },

  // Il tape du pied : le sol ondule des deux côtés, et tout ce qui est au-dessus pèse soudain plus lourd.
  equivalence(e, i) {
    const { image, coup, c, x, sol, sens, zone, G, D } = i;
    const depuis = image - coup.duree.preparation;
    if (depuis < 0 || sol < -50) return;
    const lance = coup.sansZone;
    const centre = lance ? entre(G.paume, D.paume).x + 0.2 * sens : x;
    const portee = coup.pesanteur?.portee ?? (lance ? 1.4 : zone.x + zone.rayon);
    const reste = 1 - portion(depuis, 10, 24);
    const va = amorti(depuis / 20);
    e.etendre(centre, sol, c, portee + 0.2, { onde: 0.13 * reste, front: 0.1 + 1.2 * va, phase: depuis * 0.13, lignes: 2.4, puits: 0.42 * cloche(depuis, -1, 3, 6, 18), force: reste });
    e.peser(centre, sol, portee, depuis / 60, reste * portion(depuis, 0, 3));
    if (!e.une('frappe')) return;
    for (const cote of [-1, 1]) e.semer('equivalence', { x: centre + cote * portee * 0.45, y: sol + 0.9 }, { nombre: 2, vers: HAUT - cote * 0.8, ouverture: 0.9, vitesse: 1.6 });
    e.chocs.push({ x: centre, y: sol + 0.2, onde: 0.45, rayon: portee, eclair: 3 });
  },

  // Une cabine de verre file vers le haut, avec ses câbles et ses guides.
  ascenseur(e, i) {
    const { image, coup, zone, sens, sol, lieu } = i;
    const { preparation: p, active } = coup.duree;
    const ouvert = portion(image, p - 4, p + 2);
    const reste = 1 - portion(image, p + active + 1, p + active + 10);
    if (ouvert * reste <= 0) return;
    const pied = lieu(zone.x, zone.y - 0.5);
    e.cabine.poser({ ...pied, part: ouvert, force: ouvert * reste, tourne: -0.42 * sens }, e.h);
    const toit = pied.y + 1.18 * ouvert;
    for (const cote of [-1, 1]) {
      e.lignes.ligne3d([{ x: pied.x + cote * 0.1, y: toit, z: 0 }, { x: pied.x + cote * 0.1, y: toit + 1.7, z: 0 }], { couleur: BLEUTE, effile: 1, largeur: 0.008, force: 0.8 * reste * ouvert });
      const guide = { x: pied.x + cote * 0.52, y: pied.y, z: 0.1 };
      if (sol > -50) e.lignes.ligne3d([guide, { ...guide, y: Math.max(sol, pied.y - 2.4) }], { couleur: BLEUTE, effile: 0.8, largeur: 0.007, force: 0.6 * reste * ouvert });
      // Le vent de la montée.
      if (image >= p && image < p + active) {
        const file = (e.temps * 5 + cote * 0.3) % 1;
        for (const k of [0, 1]) e.lignes.ligne3d([0, 0.42].map((d) => ({ x: pied.x + cote * (0.62 + 0.1 * k), y: pied.y + 1.25 - (file + k * 0.5) % 1 * 1.2 + d, z: 0.2 })), { effile: 1, largeur: 0.006, force: 0.6 });
      }
    }
    if (image >= p && e.une('monte')) e.semer('ascenseur', { x: pied.x, y: pied.y + 1.2 }, { nombre: 3, vers: HAUT, ouverture: 1.4, vitesse: 4.4 });
  },

  // Smash : l'espace se tend entre ses mains, puis se bombe devant lui. Une lointaine étoile s'y voit quatre fois, sur un anneau.
  grandeLentille(e, i) {
    const { image, coup, avant, charge, G, D, sens, zone, t, lieu } = i;
    const { preparation: p, active } = coup.duree;
    const depuis = image - p;
    if (depuis < 0) {
      const mains = decaler(entre(G.paume, D.paume), 0.06 * sens, 0, 0.12);
      const rayon = (0.1 + 0.16 * charge) * portion(avant, 0.2, 1);
      e.foyer = { ...mains, rayon };
      e.nappe({ ...mains, rayon: rayon * 2.3, bosse: rayon, serre: -0.6, mailles: 4, force: 0.85 * avant });
      e.bulles.push({ ...mains, rayon: rayon * 2.1, force: 0.55 * avant });
      e.rond(mains, rayon * 1.25, { depart: e.temps * 5, a: 0.9, effile: 0.7, force: avant });
      return;
    }
    const centre = lieu(zone.x, zone.y, 0.3);
    const reste = 1 - portion(depuis, active - 1, active + 13);
    const rayon = zone.rayon * (0.55 + 0.5 * amorti(depuis / 7)) * (1 + 0.2 * charge);
    e.nappe({ ...centre, z: 0.1, rayon: rayon * 1.9, bosse: 0.42, serre: -0.6, mailles: 7, force: 0.8 * reste });
    e.bulles.push({ ...centre, rayon: rayon * 1.35, force: 0.9 * reste });
    for (const [k, r] of [1, 0.94].entries()) e.rond(centre, rayon * r, { couleur: k ? BLEUTE : undefined, largeur: (k ? 0.012 : 0.022) + 0.01 * charge, force: reste * (k ? 0.7 : 1.15) });
    for (let k = 0; k < 4; k += 1) {
      const a = Math.PI / 4 + k * HAUT + 0.35 * t;
      e.grains.poser(decaler(centre, Math.cos(a) * rayon, Math.sin(a) * rayon), 0.055 + 0.03 * charge, e.couleur, { force: reste * 1.1, anneaux: 0.6, graine: k });
    }
    if (!e.une('frappe')) return;
    e.semer('grandeLentille', centre, { nombre: 5, vers: devant(sens), ouverture: 2.6, vitesse: 4, rayon: rayon * 0.8 });
    e.chocs.push({ ...centre, onde: 0.9, rayon: 3.4 + charge, eclair: 4, vitesse: 0.14 + 0.2 * charge });
  },

  // Smash : une étoile s'allume entre ses mains, s'élève, et la nuit passe devant elle.
  eclipse(e, i) {
    const { image, coup, avant, charge, G, D, zone, lieu } = i;
    const { preparation: p, active } = coup.duree;
    const depuis = image - p;
    const mains = decaler(entre(G.paume, D.paume), 0, 0.08, 0.15);
    if (depuis < 0) {
      const rayon = (0.05 + 0.09 * charge) * portion(avant, 0.15, 1);
      e.foyer = { ...mains, rayon };
      e.grains.poser(mains, rayon, e.couleur, { force: avant, anneaux: 0.6 });
      return;
    }
    const monte = amorti(depuis / 5);
    const centre = entre(mains, lieu(zone.x, zone.y + 0.16, 0.2), monte);
    const reste = 1 - portion(depuis, active + 2, active + 15);
    const rayon = (0.16 + 0.2 * monte) * (1 + 0.3 * charge);
    e.eclipse.poser({ ...centre, rayon, force: reste, cache: portion(depuis, 1.5, 5.5), temps: e.temps, diamant: 1.2 * cloche(depuis, 3.5, 5.5, 7, 15) });
    e.lentilles.push({ ...centre, rayon: rayon * 1.6, force: 0.8 * reste });
    // La lumière des étoiles, derrière, fait un détour.
    for (const k of [-2, -1, 1, 2]) {
      const pres = rayon * 1.3 + (Math.abs(k) - 1) * 0.3; // là où il passe au plus près
      const plie = 0.62 - 0.2 * Math.abs(k);
      e.lignes.courbe((s) => {
        const u = (s * 2 - 1) * 1.55;
        return { x: centre.x + u, y: centre.y + Math.sign(k) * (pres - plie * (Math.hypot(u, 0.3) - 0.3)), z: -0.2 };
      }, { n: 30, a: monte, couleur: k % 2 ? undefined : BLEUTE, effile: 0.8, largeur: 0.008, force: 0.75 * reste });
    }
    if (!e.une('frappe')) return;
    const haut = lieu(zone.x, zone.y + 0.16, 0.2);
    e.semer('eclipse', haut, { nombre: 4, vers: HAUT, ouverture: 4.4, vitesse: 2.6, rayon: 0.62 });
    e.chocs.push({ ...haut, onde: 0.8, rayon: 3.2 + charge, eclair: 6, vitesse: 0.12 + 0.2 * charge });
  },

  // Smash : deux astres tombent l'un vers l'autre en tournant ; quand ils se rejoignent, le sol en ondule.
  ondes(e, i) {
    const { image, coup, avant, charge, G, D, c, x, sol } = i;
    const depuis = image - coup.duree.preparation;
    if (depuis < 0) {
      const centre = decaler(entre(G.paume, D.paume), 0, -0.04, 0.15);
      const orbite = lerp(0.24, 0.07, avant * (0.35 + 0.65 * charge));
      e.astres -= e.h * (9 + 26 * avant * (0.4 + charge));
      e.foyer = { ...centre, rayon: orbite };
      for (const k of [0, 1]) {
        const lieu = (a) => decaler(centre, Math.cos(a) * orbite, Math.sin(a) * orbite * 0.8, Math.sin(a) * orbite * 0.4);
        const a = e.astres + k * Math.PI;
        e.grains.poser(lieu(a), 0.045 + 0.02 * charge, k ? BLEUTE : e.couleur, { force: avant, anneaux: 0.2, graine: k });
        e.lignes.courbe((s) => lieu(a + s * 2.4), { n: 16, couleur: k ? BLEUTE : undefined, effile: 1, largeur: 0.012, force: 0.9 * avant });
      }
      return;
    }
    if (sol < -50) return;
    const rayon = 2.6 + 0.8 * charge;
    const va = amorti(depuis / 24);
    const reste = 1 - portion(depuis, 12, 32);
    e.etendre(x, sol, c, rayon, { onde: (0.2 + 0.12 * charge) * reste, front: 0.12 + 1.2 * va, phase: depuis * 0.12, lignes: 2.6, puits: 0.5 * cloche(depuis, -1, 2, 3, 10), force: 1.15 * reste });
    const plat = e.aplatir(c, rayon);
    for (const retard of [0, 6]) {
      const part = amorti((depuis - retard) / 20);
      if (depuis > retard) e.rond({ x, y: sol + 0.05 }, rayon * part, { plat, bords: e.etendue(x, sol, rayon), couleur: retard ? BLEUTE : undefined, largeur: 0.022 * (1 - part) + 0.006, force: 1.2 * (1 - part) });
    }
    if (!e.une('frappe')) return;
    for (const cote of [-1, 1]) e.semer('ondes', { x: x + cote * 0.9, y: sol + 0.7 }, { nombre: 2, vers: HAUT - cote * 0.9, ouverture: 0.8, vitesse: 2.6 });
    e.chocs.push({ x, y: sol + 0.3, onde: 0.9, rayon: 3.4 + charge, eclair: 5, poussiere: 0.8 });
  },

  // Des grains de pollen s'agitent en tous sens, poussés par des molécules que l'on ne voit pas.
  brownien(e, { image, coup, x, y }) {
    const { preparation: p, active } = coup.duree;
    const force = cloche(image, p - 5, p, p + active, p + active + 8);
    if (force <= 0) return;
    e.agites ??= Array.from({ length: 10 }, (_, k) => ({ tour: ((k + 0.5) / 10) * TOUR, loin: 0.62 + 0.36 * ((k * 0.618) % 1), points: [], z: alea(-0.3, 0.45) }));
    e.secousse += e.h;
    const heurt = e.secousse > 0.034;
    if (heurt) e.secousse = 0;
    for (const [k, g] of e.agites.entries()) {
      if (heurt || !g.points.length) {
        const [a, r] = [g.tour + alea(-0.42, 0.42), g.loin + alea(-0.26, 0.26)];
        g.points.unshift({ dx: Math.cos(a) * r, dy: 1.02 + Math.sin(a) * r * 0.82, dz: g.z + alea(-0.1, 0.1) });
        g.points.length = Math.min(g.points.length, 6);
      }
      const trajet = g.points.map(({ dx, dy, dz }) => ({ x: x + dx, y: y + dy, z: dz }));
      e.grains.poser(trajet[0], 0.028 + 0.012 * (k % 3), k % 3 ? e.couleur : BLEUTE, { force: 1.1 * force, anneaux: 0.15, graine: k });
      e.lignes.ligne3d(trajet, { couleur: k % 3 ? undefined : BLEUTE, effile: 1, largeur: 0.0085, force: 0.85 * force });
    }
    if (image >= p && e.une('frappe')) e.semer('brownien', { x, y: y + 1 }, { nombre: 4, vitesse: 2.2, rayon: 0.7, taille: 0.17 });
  },

  // Ce qui s'éloigne de lui rougit, ce qui s'approche bleuit : derrière, ses ondes s'étirent ; devant, elles se serrent.
  rouge(e, i) {
    const { image, coup, zone, x, y, sens } = i;
    const { preparation: p, active } = coup.duree;
    const depuis = image - p;
    const force = cloche(depuis, -2, 1, active, active + 11);
    if (force <= 0) return;
    const centre = { x, y: y + zone.y, z: 0.15 };
    const pousse = 0.42 * amorti((depuis + 2) / 12);
    for (let k = 0; k < 4; k += 1) e.front(centre, 0.42 + 0.3 * k + 0.06 * k * k + pousse, devant(-sens), { ouverture: 0.95 - 0.08 * k, couleur: ROUGE, largeur: 0.026 - 0.004 * k, force: force * (1.25 - 0.18 * k) });
    for (let k = 0; k < 5; k += 1) e.front(centre, 0.42 + 0.085 * k + pousse * 0.3, devant(sens), { ouverture: 0.8, couleur: BLEUTE, largeur: 0.008, force: 0.6 * force * (1 - 0.14 * k) });
    if (depuis < 0 || !e.une('frappe')) return;
    const ou = i.lieu(zone.x, zone.y, 0.2);
    e.semer('rouge', ou, { nombre: 3, vers: devant(-sens), ouverture: 1.8, couleur: ROUGE, vitesse: 2.6 });
    e.chocs.push({ ...ou, onde: 0.35, rayon: 2, eclair: 4, couleur: 0xff6a48 });
  },

  // Des rayons parallèles montent vers lui, se courbent au-dessus de sa main, et s'y croisent.
  deviee(e, i) {
    const { image, coup, zone, lieu, G, D, x, y } = i;
    const { preparation: p, active } = coup.duree;
    const depuis = image - p;
    const force = cloche(depuis, -3, 1, active + 1, active + 11);
    if (force <= 0) return;
    const lance = coup.sansZone;
    const croise = lance ? decaler(entre(G.paume, D.paume), 0, 0.55, 0.15) : lieu(zone.x, zone.y + 0.34, 0.15);
    const pousse = portion(depuis, -3, 4);
    for (const k of [-3, -2, -1, 1, 2, 3]) {
      const large = k * 0.17;
      e.lignes.courbe((s) => {
        const h = s * 2.05;
        const serre = h < 1.45 ? large * Math.cos((h / 1.45) * HAUT) ** 0.75 : -large * 0.55 * (h - 1.45);
        return { x: lerp(x, croise.x, Math.min(1, h / 1.45)) + serre, y: croise.y - 1.45 + h, z: croise.z };
      }, { n: 26, a: pousse, couleur: Math.abs(k) === 2 ? BLEUTE : undefined, effile: 0.75, largeur: 0.011, force: force * 0.95 });
    }
    if (depuis < 0) return;
    e.grains.poser(croise, 0.11, e.couleur, { force: 1.25 * force, anneaux: 1 });
    e.bulles.push({ ...croise, rayon: 0.62, force: 0.4 * force });
    if (!e.une('frappe')) return;
    e.semer('deviee', croise, { nombre: 3, vers: HAUT, ouverture: 2.4, vitesse: 2.8 });
    e.chocs.push({ ...croise, onde: 0.35, rayon: 2, eclair: 5 });
    if (y > -50 && lance) e.chocs.at(-1).onde = 0.5;
  },

  // Rien ne le retient : l'espace se creuse sous ses pieds, et il tombe dedans.
  chute(e, { image, coup, x, y }) {
    const { preparation: p, active } = coup.duree;
    const force = cloche(image, p - 9, p, p + active, p + active + 10);
    if (force <= 0) return;
    const pied = { x, y: y - 0.02, z: 0 };
    e.nappe({ ...pied, rayon: 1.05, couchee: true, perce: 0, plat: 0.8, puits: 0.95 * force, mailles: 5, force: 0.95 * force });
    const [haut, bas] = [y + 1.9, y + 0.1];
    for (let k = 0; k < 6; k += 1) {
      const s = (e.temps * 3.4 + k * 0.38) % 1;
      const cote = (k % 2 ? 1 : -1) * (0.34 + 0.13 * (k % 3));
      const la = lerp(bas, haut, s); // il tombe : l'air remonte
      e.lignes.ligne3d([{ x: x + cote, y: la, z: 0.1 }, { x: x + cote, y: la + 0.5, z: 0.1 }], { effile: 1, largeur: 0.007, force: 0.7 * force * Math.sin(Math.PI * s) });
    }
    if (image < p || !e.une('frappe')) return;
    e.semer('chute', { x, y: y + 0.9 }, { nombre: 3, vers: HAUT, ouverture: 2, vitesse: 3.2 });
    e.chocs.push({ x, y, onde: 0.35, rayon: 1.8, eclair: 3 });
  },

  // La lumière s'amasse entre ses paumes : un grain, puis une onde, puis de quoi arracher des électrons.
  photoelectrique(e, i) {
    const { coup, c, image, lieu, G, D } = i;
    const [depart] = coup.tir.images;
    const mains = decaler(entre(G.paume, D.paume), 0, 0.02, 0.1);
    if (image >= depart) {
      const reste = 1 - portion(image, depart, depart + 6);
      if (reste > 0) for (const { doigts } of [G, D]) e.grains.poser(doigts, 0.03 * reste, e.couleur, { force: reste, anneaux: 0 });
      return;
    }
    const palier = palierDe(coup.tir, c.action.charge);
    const place = placeDuTir(tirDe(coup.tir, c.action.charge));
    const centre = entre(mains, lieu(place.x, place.y, 0.1), 0.35);
    // Elle grossit sans attendre le palier suivant, qui la fait bondir.
    const vise = place.rayon * portion(image, 2, 7) * (palier ? 1 : 0.62 + 0.38 * Math.min(1, c.action.charge / 26));
    const rayon = e.tient = damp(e.tient, vise, 11, e.h);
    if (rayon < 0.01) return;
    e.foyer = { ...centre, rayon };
    e.grains.poser(centre, rayon * (1 + 0.04 * Math.sin(e.temps * 29)), e.couleur, { force: 0.95 + 0.15 * palier, anneaux: palier ? 1 : 0.35 });
    // Les fils de lumière qu'il en tire, d'une main à l'autre.
    for (const [k, { paume, cote }] of [G, D].entries()) {
      for (const n of [0, 1]) {
        e.lignes.courbe((s) => {
          const a = (cote === 'G' ? 0 : Math.PI) + n * 1.9 + s * 2.6 + e.temps * 3;
          const r = lerp(0, rayon * 1.25, s) + 0.05 * Math.sin(s * Math.PI) * Math.sin(e.temps * 7 + n + k);
          const au = entre(paume, centre, s ** 0.8);
          return { x: au.x + Math.cos(a) * r * s, y: au.y + Math.sin(a) * r * s, z: au.z };
        }, { n: 18, couleur: n ? BLEUTE : undefined, effile: 0.8, largeur: 0.0055, force: 0.7 });
      }
    }
    if (palier) for (const k of [1, 2]) e.rond(centre, rayon * (1.45 + 0.42 * k + 0.12 * Math.sin(e.temps * 11 - k)), { couleur: k > 1 ? BLEUTE : undefined, largeur: 0.006, force: 0.55 / k });
    if (palier > 1) tournoyer(e.grains, e.lignes, e.temps, centre, rayon, { force: 1, nombre: 4 });
    if (palier > e.palier) e.semer('photoelectrique', centre, { nombre: 2, vers: HAUT, ouverture: 2.6, vitesse: 1.5, rayon: rayon * 1.4, taille: 0.17 });
    e.palier = palier;
  },

  // Un petit cadran s'ouvre autour de la montre. Le grand, au sol, vit ensuite sa vie (`montrerTemps`).
  dilatation(e, { image, coup }) {
    const montre = decaler(e.meneuse.paume, 0, 0, 0.12);
    const part = cloche(image, 5, 11, 24, 36);
    if (part <= 0) return;
    const ouvre = portion(image, coup.ralentit.image - 3, coup.ralentit.image + 10);
    const rayon = 0.15 + 0.05 * part + 0.5 * ouvre;
    const force = part * (1 - 0.85 * ouvre);
    e.rond(montre, rayon, { largeur: 0.007, force });
    for (let k = 0; k < 12; k += 1) {
      const [cos, sin] = [Math.cos((k * TOUR) / 12), Math.sin((k * TOUR) / 12)];
      e.lignes.ligne3d([0.86, 0.96].map((r) => decaler(montre, cos * rayon * r, sin * rayon * r)), { largeur: k % 3 ? 0.004 : 0.008, force: force * 0.9 });
    }
    // Ses aiguilles s'emballent, puis se figent quand le temps ralentit.
    const tourne = 9 * portion(image, 5, coup.ralentit.image);
    for (const [long, vite] of [[0.78, 1], [0.5, 0.2]]) {
      const a = HAUT - tourne * vite * 2;
      e.lignes.ligne3d([montre, decaler(montre, Math.cos(a) * rayon * long, Math.sin(a) * rayon * long)], { effile: 0.6, largeur: 0.007, force });
    }
  },

  // Presque aussi vite que la lumière : il se contracte, elle s'entasse devant lui, et le décor s'étire derrière.
  relativite(e, i) {
    const { c, coup, image, avant, x, y, sens } = i;
    const { trajet, duree } = coup;
    const vite = cloche(image, trajet.debut - 1, trajet.debut + 2, trajet.debut + trajet.duree, trajet.debut + trajet.duree + 6);
    const plus = (c.action.prolonge ?? 0) / coup.prolonge.max;
    if (image < duree.preparation) {
      const part = portion(avant, 0.2, 1);
      const centre = { x: x - 0.1 * sens, y: y + 1, z: 0.1 };
      for (const k of [0, 1, 2]) e.front(centre, (0.55 + 0.22 * k) * (1.5 - 0.6 * part), devant(-sens), { ouverture: 1.2, couleur: k % 2 ? BLEUTE : undefined, largeur: 0.008, force: 0.6 * part });
      return;
    }
    if (vite <= 0) return;
    Object.assign(e.forme, { x: 1 - 0.22 * vite * (1 + 0.3 * plus), y: 1 + 0.03 * vite });
    const nez = { x: x + 0.1 * sens, y: y + 1, z: 0.12 };
    // Devant, les ondes se serrent en une proue bleutée.
    for (let k = 0; k < 4; k += 1) {
      const r = 0.52 + 0.1 * k * (1 - 0.35 * plus);
      for (const cote of [-1, 1]) e.lignes.courbe((s) => ({ x: nez.x + sens * (r * 1.05 - (0.5 + 0.55 * plus) * (s * 1.1) ** 1.7), y: nez.y + cote * s * (0.78 + 0.1 * k), z: 0.12 }), { n: 12, couleur: k ? BLEUTE : BLANC, effile: 1, largeur: 0.017 - 0.003 * k, force: vite * (1.1 - 0.2 * k) });
    }
    // Derrière, tout s'étire en traits.
    for (let k = 0; k < 9; k += 1) {
      const long = (1.1 + 1.5 * ((k * 0.618) % 1)) * (0.7 + 0.8 * plus) * portion(image, trajet.debut, trajet.debut + 7);
      const depart = { x: x - sens * (0.18 + 0.2 * ((k * 0.37) % 1)), y: y + 0.18 + 1.62 * (k / 8) + 0.03 * Math.sin(e.temps * 40 + k * 2), z: ((k * 5) % 3 - 1) * 0.22 };
      e.lignes.ligne3d([depart, decaler(depart, -sens * long)], { couleur: k % 3 ? BLANC : ROUGE, effile: 1, largeur: 0.015, force: 0.75 * vite });
    }
    e.chocs.push({ x: nez.x, y: nez.y, vitesse: 0.12 + 0.16 * plus });
    if (!e.une('part')) return;
    e.semer('relativite', { x: x - 0.4 * sens, y: y + 1.2 }, { nombre: 3, vers: devant(-sens) - 0.4 * sens, ouverture: 1.3, vitesse: 2.4 });
    e.chocs.push({ x, y: y + 1, onde: 0.5, rayon: 2.4, eclair: 6 });
  },

  // L'espace se creuse sous ses pieds, l'avale, et le rend plus haut. On ne voit jamais le chemin entre les deux.
  repli(e, i) {
    const { image, coup, c, x, y, sol, sens } = i;
    const { transport, efface: [parti] } = coup;
    if (image < transport.image) {
      e.depart = { x, y, sol: c.sol ? sol : null };
      const creux = cloche(image, 2, parti, parti + 2, transport.image);
      const tire = portion(image, parti - 5, parti);
      Object.assign(e.forme, { x: 1 - 0.68 * tire, y: 1 + 0.55 * tire * (1 - tire) * 2 - 0.35 * portion(image, parti - 2, parti + 1) });
      const nappe = { puits: 1.35 * creux, serre: 0.7 * creux, force: 1.1 * creux };
      if (e.depart.sol !== null) e.etendre(x, sol, c, 1.7, nappe);
      else e.nappe({ x, y: y - 0.03, couchee: true, perce: 0, plat: 0.8, rayon: 1.5, mailles: 5, ...nappe });
      e.bulles.push({ x, y: y + 0.75, z: 0, rayon: 1.35, force: -0.85 * creux });
      for (const k of [0, 1, 2]) {
        const s = (image * 0.055 + k / 3) % 1;
        e.rond({ x, y: y + 0.04 }, 1.25 * (1 - s) + 0.05, { plat: 0.62, couleur: k ? undefined : BLEUTE, largeur: 0.008, force: 0.9 * creux * Math.sin(Math.PI * s) });
      }
      if (image > 4 && e.une('creuse')) e.semer('repli', { x, y: y + 1.5 }, { nombre: 3, vitesse: 1.3, rayon: 0.6 });
      return;
    }
    const depuis = image - transport.image;
    const reste = 1 - portion(depuis, 4, 20);
    const centre = { x, y: y + 0.95, z: 0.1 };
    const sorti = portion(depuis, 0, 6);
    Object.assign(e.forme, { x: 0.45 + 0.55 * sorti, y: 1.4 - 0.4 * sorti });
    const va = amorti((depuis + 1) / 16);
    e.rond(centre, 0.25 + 1.2 * va, { largeur: 0.02 * (1 - va) + 0.005, force: 1.2 * (1 - va) });
    e.rond(centre, 0.12 + 0.95 * va, { couleur: BLEUTE, largeur: 0.01, force: 0.8 * (1 - va) });
    e.nappe({ ...centre, z: -0.25, rayon: 0.5 + 1.25 * va, onde: 0.2 * (1 - va), phase: depuis * 0.12, lignes: 2, mailles: 5, creux: 0.7, force: 0.8 * reste });
    e.bulles.push({ ...centre, rayon: 0.7 + 0.8 * va, force: 0.6 * (1 - va) });
    if (!e.une('retour')) return;
    e.semer('repli', centre, { nombre: 3, vers: HAUT, ouverture: 3.6, vitesse: 2.6, rayon: 0.5 });
    if (sens) e.chocs.push({ ...centre, onde: 0.75, rayon: 3, eclair: 8 });
  },

  // Smash Final. La craie écrit E = mc² dans l'air, les lettres se mettent à tourner, et la masse devient énergie.
  equation(e, i) {
    const { image, coup, c, x, y, sol, lieu, G, D } = i;
    const depart = coup.tir.images[0];
    const eclate = depart + coup.tir.duree;
    const ecrit = 1 - portion(image, ECRIT[1] + 3, ECRIT[1] + 13);
    if (ecrit > 0) {
      const pointe = e.formuler(i, image, ecrit);
      if (pointe.ecrit) e.grains.poser(pointe, 0.022, e.couleur, { force: 1.1, anneaux: 0 });
    }
    const vol = cloche(image, ECRIT[1] + 2, ECRIT[1] + 16, eclate - 12, eclate);
    if (vol > 0) {
      const tour = 0.02 * (image - ECRIT[1]) + 0.0007 * (image - ECRIT[1]) ** 2;
      LETTRES.forEach((lettre, k) => {
        const a = tour + (k * TOUR) / LETTRES.length;
        const [cote, pres] = [Math.cos(a), Math.sin(a)];
        const place = { x: x + cote * (0.45 + 0.35 * vol), y: y + 1.3 + 0.13 * Math.sin(a * 2 + k), z: pres * 0.75 };
        // Elles se présentent de face, sauf quand elles passent sur les côtés.
        e.lignes.ecrire(lettre, place, { taille: 0.29 * (1 + 0.16 * pres), force: vol * (0.68 + 0.32 * pres), axes: { droite: { x: 0.45 + 0.55 * Math.abs(pres), y: 0, z: 0 }, haut: { x: 0, y: 1, z: 0 } } });
      });
    }
    const sphere = lieu(coup.tir.x, coup.tir.y);
    const porte = cloche(image, depart - 5, depart + 12, eclate - 4, eclate);
    for (const [k, { paume, doigts }] of [G, D].entries()) {
      if (porte <= 0) break;
      e.grains.poser(paume, 0.045 * porte, e.couleur, { force: porte, anneaux: 0.3, graine: k });
      for (const n of [0, 1, 2]) {
        e.lignes.courbe((s) => {
          const au = entre(doigts, sphere, s * 0.8);
          const ample = 0.13 * Math.sin(Math.PI * s) * (n - 1 + 0.5 * Math.sin(e.temps * 5 + k * 2));
          return { x: au.x, y: au.y + ample + 0.03 * Math.sin(s * 19 - e.temps * 26 + n), z: au.z * (1 - s) };
        }, { n: 24, a: porte, couleur: n === 1 ? undefined : BLEUTE, effile: 0.5, largeur: 0.007, force: 0.75 * porte });
      }
    }
    const puits = cloche(image, depart, depart + 24, eclate - 1, eclate + 3);
    if (puits > 0) e.etendre(sphere.x, sol, c, 4.4, { puits: 1.1 * puits * (1 + 0.8 * portion(image, eclate - 26, eclate)), force: 0.95 * puits, serre: 0.3 * puits });
    const depuis = image - eclate;
    if (depuis < 0 || depuis > 40) return;
    const va = amorti(depuis / 34);
    e.etendre(sphere.x, sol, c, 6.4, { onde: 0.5 * (1 - va), front: 0.1 + 1.2 * va, phase: depuis * 0.1, lignes: 2.4, force: 1.3 * (1 - va) });
    // Une onde de lumière, immense : des anneaux nets, blancs, or et bleutés, qui traversent tout l'écran.
    for (const [k, couleur] of [undefined, BLANC, undefined, BLEUTE].entries()) {
      const part = amorti((depuis - k * 3.5) / 30);
      if (part > 0) e.rond({ ...sphere, z: 0.15 }, 0.5 + (8.4 - 1.3 * k) * part, { n: 72, couleur, largeur: (0.085 - 0.014 * k) * (1 - part) + 0.008, force: (1.9 - 0.3 * k) * (1 - part) ** 0.8 });
    }
    if (e.une('eclate')) e.semer('equation', { ...sphere, z: 0.4 }, { nombre: 10, vitesse: 7.5, rayon: 0.9, taille: 0.3, duree: 1.1 });
  },
};

// ---------- E = mc², dans l'air ----------
const ECRIT = [11, 47]; // images où il l'écrit
const LETTRES = ['E', '=', 'm', 'c^2'];
const A_LA_CRAIE = { x: 0.63, y: 1.52, z: 0.1, taille: 0.2 };

// ---------- ce que montrent ses poses ----------
// Poses en volume (src/data/figures.js) ; `depuis` : secondes écoulées dans cette pose.
const POSES = {
  // Une idée : au-dessus de sa tête, une ampoule hésite, puis s'allume.
  eureka(e, { depuis }) {
    const tete = e.vue.modele?.os.tete;
    if (!tete) return;
    tete.getWorldPosition(e.lieu);
    const sort = 1 - Math.exp(-8 * depuis) * Math.cos(15 * depuis);
    const hesite = depuis < 0.28 ? 0 : depuis < 0.62 ? Number(Math.sin(depuis * 58) > 0.1) * 0.8 : 1;
    const centre = { x: e.lieu.x, y: e.lieu.y + 0.52 + 0.012 * Math.sin(e.temps * 2.6), z: e.lieu.z + 0.02 };
    e.montrer(e.ampoule, centre, 2.1 * sort, 0.4);
    e.ampoule.energie.value.copy(e.couleur).multiplyScalar(0.05 + 7 * hesite);
    if (!hesite) return;
    e.grains.poser(decaler(centre, 0, 0.02, 0.05), 0.075, e.couleur, { force: 0.5 * hesite, anneaux: 0.35 });
    for (let k = 0; k < 7; k += 1) {
      const a = HAUT + (k - 3) * 0.52;
      const bat = 0.03 * Math.sin(e.temps * 5 + k);
      e.lignes.ligne3d([0.19, 0.27].map((r) => decaler(centre, Math.cos(a) * (r + bat), Math.sin(a) * (r + bat) + 0.03)), { effile: 0.6, largeur: 0.006, force: 0.75 * hesite });
    }
    if (depuis > 0.62 && e.une('idee')) e.chocs.push({ ...centre, eclair: 3 });
  },
};

// ---------- ses entrées en scène ----------
// `phenomene` dans leur animation. L'instant : voir `suivreScene` (pouvoir.js).
const TABLEAU = { x: 0.42, z: -0.66, tourne: -0.05 }; // le milieu du tableau noir, depuis lui

const SCENES = {
  // Une formule s'écrit seule dans l'air ; derrière elle l'espace se creuse, et il en sort en trébuchant.
  arrivee(e, { image, passe, x, y, sens }) {
    const centre = { x, y: y + 1.02, z: 0 };
    const part = clamp((image - 2) / 32, 0, 1);
    const passe_ = portion(image, 42, 60); // elle s'écarte pour le laisser passer
    if (passe_ < 1) {
      const { large } = composer(FORMULES.champ);
      const pointe = e.lignes.ecrire(FORMULES.champ, { x, y: y + 1.4, z: 0.45 }, { taille: (1.9 / large) * (1 + 0.9 * passe_), part, force: 1.1 * (1 - passe_) });
      if (pointe.ecrit) e.grains.poser(pointe, 0.03, e.couleur, { force: 1.1, anneaux: 0 });
    }
    const creux = cloche(image, 8, 40, 48, 66);
    e.nappe({ ...centre, z: -0.4, rayon: 1.45 * (0.6 + 0.4 * creux), puits: 2.2 * creux, serre: 0.5 * creux, mailles: 6, force: creux });
    e.bulles.push({ ...centre, rayon: 1.2, force: -0.75 * creux });
    const depuis = image - 46;
    if (depuis >= 0 && depuis < 26) {
      const va = amorti(depuis / 22);
      for (const k of [0, 1]) e.rond({ ...centre, z: 0.1 }, 0.3 + (1.7 - 0.5 * k) * va, { couleur: k ? BLEUTE : undefined, largeur: 0.024 * (1 - va) + 0.004, force: 1.2 * (1 - va) });
    }
    if (!passe(46)) return;
    e.semer('arrivee', { ...centre, z: 0.3 }, { nombre: 8, vitesse: 4, rayon: 0.7, duree: 1.1, vers: null });
    e.chocs.push({ ...centre, onde: 0.9, rayon: 3.8, eclair: 12, poussiere: sens ? 0.5 : 0 });
  },

  // Un tableau noir roule jusque derrière lui ; il le couvre d'équations, le dos tourné.
  tableau(e, { image, sol }) {
    const place = e.ardoise(image, sol);
    e.montrer(e.tableau, place, 1, TABLEAU.tourne);
    const sur = (px, py) => e.surArdoise(place, px, py);
    const craie = { couleur: CRAIE, largeur: 0.0042 };
    for (const [texte, px, py, taille] of DEJA_ECRIT) e.craie.ecrire(texte, sur(px, py), { taille, axes: AXES_ARDOISE, ...craie, largeur: 0.0036 });
    // Une étoile, et la lumière qui se courbe en la frôlant.
    e.craie.courbe((s) => sur(0.72 + 0.055 * Math.cos(s * TOUR), 1.60 + 0.055 * Math.sin(s * TOUR)), { n: 26, ...craie });
    e.craie.courbe((s) => sur(0.46 + 0.5 * s, 1.76 - 0.075 * (Math.abs(s - 0.5) * 2) ** 1.7), { n: 22, ...craie });
    e.craie.ligne3d([sur(0.71, 1.775), sur(0.95, 1.80)], { ...craie, largeur: 0.002, force: 0.6 });
    // Le cône de lumière.
    for (const cote of [-1, 1]) {
      e.craie.ligne3d([sur(0.76 - cote * 0.13, 0.96), sur(0.76 + cote * 0.13, 1.30)], craie);
      e.craie.courbe((s) => sur(0.76 + 0.13 * Math.cos(s * TOUR), 1.13 + cote * 0.17 + 0.026 * Math.sin(s * TOUR)), { n: 26, ...craie });
    }
    e.craie.ligne3d([sur(0.76, 0.93), sur(0.76, 1.40)], { ...craie, largeur: 0.003 });
    e.craie.ligne3d([sur(0.58, 1.13), sur(0.94, 1.13)], { ...craie, largeur: 0.003 });
    const pointe = e.enseigner(place, image, 1);
    // Un peu de poudre tombe sous la craie.
    if (pointe?.ecrit && Math.random() < e.h * 26) e.chocs.push({ ...pointe, poudre: 1 });
  },

  // Quelques notes : une corde vibre dans l'air, des poussières d'or montent en dansant.
  violon(e, { image, x, y }) {
    const part = cloche(image, 22, 60, 262, 300);
    if (part <= 0) return;
    for (let k = 0; k < 16; k += 1) {
      const h = (e.temps * (0.16 + 0.01 * (k % 4)) + k * 0.137) % 1;
      const a = k * 2.4 + e.temps * 0.55 + h * 2.2;
      const r = 0.62 + 0.3 * ((k * 0.618) % 1);
      e.grains.poser({ x: x + Math.cos(a) * r, y: y + 0.15 + 2.15 * h, z: Math.sin(a) * r * 0.8 }, 0.017 + 0.007 * (k % 3), k % 4 ? e.couleur : BLEUTE, { force: part * Math.sin(Math.PI * h), anneaux: 0.1, graine: k });
    }
    // Le fondamental, puis ses harmoniques : la corde se partage en deux, puis en trois.
    const n = 1 + (Math.floor(image / 56) % 3);
    for (const k of [0, 1]) {
      e.lignes.courbe((s) => ({ x: x + (s - 0.5) * 2.1, y: y + 2.22 + 0.10 * (k ? -1 : 1) * Math.sin(n * Math.PI * s) * Math.cos(e.temps * 21), z: -0.35 }), { n: 44, couleur: k ? BLEUTE : undefined, largeur: 0.008, force: part * (k ? 0.45 : 0.9) });
    }
    e.pause -= e.h;
    if (e.pause > 0 || image > 256) return;
    e.pause = alea(0.32, 0.55);
    const cordes = decaler(entre(e.G.paume, e.D.paume), 0, 0.12);
    e.semer('violon', cordes, { nombre: 1, vers: HAUT + alea(-0.9, 0.9), ouverture: 0.2, vitesse: 1.5, taille: 0.17, duree: 1.7, rayon: 0.12 });
  },

  portrait() {}, // l'image se fige : voir partie.js et rendu.js
};

const AXES_ARDOISE = { droite: { x: Math.cos(TABLEAU.tourne), y: 0, z: -Math.sin(TABLEAU.tourne) }, haut: { x: 0, y: 1, z: 0 } };
const DE_SCENE = { arrivee: SYMBOLES.pages, violon: ['♪', '♫'] };

export class Phenomenes extends Pouvoir {
  constructor(vue, eclat) {
    super(vue, eclat);
    this.lignes = new Ecriture(3400, this.couleur);
    this.craie = new Ecriture(2600, CRAIE, { craie: true });
    this.grains = new Grains(44);
    this.nappes = [new Nappe(this.couleur), new Nappe(this.couleur)];
    this.eclipse = new Eclipse(this.couleur);
    this.cabine = new Cabine(BLEUTE);
    this.cadran = new Cadran(this.couleur);
    this.feuilles = new Feuilles();
    this.ampoule = new Objet('ampoule');
    this.tableau = new Objet('tableau', ['tableau']);
    this.ephemeres = [...this.nappes, this.eclipse, this.cabine, this.cadran];
    this.objets = [this.lignes, this.craie, this.grains, this.feuilles].map(({ maille }) => maille).concat([...this.ephemeres, this.ampoule, this.tableau].map(({ objet }) => objet)); // à placer dans la scène
    this.zones = () => []; // là où il ralentit le temps ; donnée par le combat
    this.symboles = []; // ce qui s'envole de ses coups
    this.bulles = []; // ce qui grossit ou pince l'image, { x, y, z, rayon, force } (rendu.js)
    this.lentilles = []; // ce qui courbe le décor autour de soi, comme un trou noir (rendu.js)
    this.chocs = []; // ce que l'air et la lumière en ressentent (rayonnement.js)
    this.forme = { x: 1, y: 1 }; // comment l'espace étire son corps
    this.lieu = new THREE.Vector3();
    this.vise = null; // ce que la craie doit toucher
    this.ecart = new THREE.Vector3(); // de combien la main se décale pour y arriver
    this.tient = 0; // rayon de la lumière qu'il charge
    this.pause = 0;
    this.astres = 0;
    this.commencerCoup();
  }

  // ---------- à chaque image ----------
  maj(c, coup, alpha, h) {
    const { lignes, craie, grains } = this;
    this.suivre(c, coup, h);
    this.corrigerCraie();
    this.chocs = [];
    this.bulles = [];
    this.lentilles = [];
    Object.assign(this.forme, { x: 1, y: 1 });
    this.libres = [...this.nappes];
    for (const e of this.ephemeres) e.oublier();
    this.ampoule.objet.visible = this.tableau.objet.visible = false;
    for (const o of [lignes, craie, grains]) o.commencer(h);
    if (!c.estKO) {
      if (coup?.phenomene) DESSINS[coup.phenomene](this, this.lire(c, coup, alpha));
      const pose = this.suivrePose(coup, POSES);
      if (pose) POSES[pose](this, { depuis: this.pose.depuis });
      else if (!coup) this.faits.delete('idee');
      const nom = sceneDe(c)?.phenomene;
      const scene = this.suivreScene(c, nom);
      if (scene) SCENES[nom](this, scene);
    }
    if (!this.foyer) this.tient = 0;
    this.montrerTemps(c);
    this.flotter(h);
    this.feuilles.maj(h, this.sol);
    for (const o of [lignes, craie, grains]) o.finir();
  }

  commencerCoup() {
    this.faits = new Set();
    this.agites = null;
    this.secousse = 0;
    this.palier = 0;
    this.depart = null;
  }

  // Vrai une seule fois par coup.
  une(cle) {
    if (this.faits.has(cle)) return false;
    this.faits.add(cle);
    return true;
  }

  // ---------- la zone où le temps ralentit ----------
  montrerTemps(c) {
    for (const { id, x, y, pied, rayon, duree, reste } of this.zones()) {
      const age = duree - reste;
      const ouvert = 1 - (1 - clamp(age / 15, 0, 1)) ** 3;
      const force = clamp(reste / 16, 0, 1) * (0.92 + 0.08 * Math.sin(this.temps * 3));
      const sol = this.sol(x, pied + 0.1);
      const pose = sol > -50 && y - sol < rayon * 0.9;
      this.cadran.poser({ x, y, rayon, ouvert, force, reste: reste / duree, sol: pose ? sol : null, plat: this.aplatir(c, rayon), bords: pose ? this.etendue(x, sol, rayon) : undefined }, this.h);
      // L'air y est un peu plus épais, et la poussière n'y tombe presque plus.
      this.bulles.push({ x, y, z: 0, rayon: rayon * ouvert * 1.03, force: 0.05 * force });
      for (let k = 0; k < 12; k += 1) {
        const [r, a] = [rayon * (0.25 + 0.65 * ((k * 0.618 + id * 0.31) % 1)), k * 2.4 + id + this.temps * 0.05];
        this.grains.poser({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.8 - 0.1 * Math.sin(this.temps * 0.3 + k), z: 0.5 * Math.sin(k * 5) }, 0.011 + 0.005 * (k % 3), k % 4 ? this.couleur : BLEUTE, { force: 0.75 * force * ouvert, anneaux: 0 });
      }
    }
  }

  // ---------- de petites formules s'envolent ----------
  // `vers`, `ouverture` : l'éventail où elles partent ; sans direction, tout autour. `rayon` : d'où elles partent.
  semer(phenomene, { x, y, z = 0 }, { nombre = 4, vers = null, ouverture = TOUR, vitesse = 1.8, taille = 0.2, duree = 0.85, couleur = this.couleur, rayon = 0.12 } = {}) {
    const textes = SYMBOLES[phenomene] ?? DE_SCENE[phenomene];
    const premier = Math.floor(Math.random() * textes.length);
    for (let k = 0; k < nombre; k += 1) {
      const a = (vers ?? 0) + ((k + 0.5) / nombre - 0.5) * (vers === null ? TOUR : ouverture) + alea(-0.15, 0.15);
      const v = vitesse * alea(0.75, 1.25);
      const texte = textes[(premier + k) % textes.length];
      this.symboles.push({
        texte, couleur, x: x + Math.cos(a) * rayon, y: y + Math.sin(a) * rayon, z: z + alea(0.1, 0.45), vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        age: 0, duree: duree * alea(0.85, 1.2), taille: (taille * alea(0.88, 1.15)) / Math.max(1, composer(texte).large / 2.6) ** 0.55, angle: alea(-0.18, 0.18),
      });
    }
    this.symboles = this.symboles.slice(-MAX_SYMBOLES);
  }

  flotter(h) {
    const frein = Math.exp(-4.6 * h);
    for (const s of this.symboles) {
      s.age += h;
      s.vx *= frein;
      s.vy = s.vy * frein + 1.1 * h;
      s.x += s.vx * h;
      s.y += s.vy * h;
      const t = s.age / s.duree;
      this.lignes.ecrire(s.texte, s, { taille: s.taille * (0.6 + 0.4 * clamp(t / 0.14, 0, 1)), force: clamp(t / 0.08, 0.2, 1) * clamp((1 - t) / 0.45, 0, 1), angle: s.angle, couleur: s.couleur });
    }
    this.symboles = this.symboles.filter((s) => s.age < s.duree);
  }

  // ---------- les briques ----------
  nappe(reglages) {
    this.libres.pop()?.poser(reglages);
  }

  // Une nappe au sol : elle s'arrête au bord de la plateforme.
  etendre(x, sol, c, rayon, reglages) {
    if (sol > -50) this.nappe({ x, y: sol + 0.015, couchee: true, rayon, plat: this.aplatir(c, rayon), bords: this.etendue(x, sol, rayon), mailles: rayon * 2.9, ...reglages });
  }

  // Un cercle face à la caméra ou, avec `plat`, couché au sol et écrasé d'autant. `depart` : l'angle où il commence.
  rond({ x, y, z = 0 }, rayon, { plat = null, depart = 0, bords = null, n = 48, ...options } = {}) {
    if (rayon < 0.01) return;
    this.lignes.courbe((s) => {
      const [u, v] = [Math.cos(depart + s * TOUR) * rayon, Math.sin(depart + s * TOUR) * rayon];
      if (plat === null) return { x: x + u, y: y + v, z };
      return { x: bords ? clamp(x + u, bords.x, bords.y) : x + u, y, z: z + v * plat };
    }, { n, ...options });
  }

  // Un front d'onde : un arc autour de `centre`, tourné vers `vers`, qui s'amincit à ses deux bouts.
  front({ x, y, z = 0 }, rayon, vers, { ouverture = 1.2, ...options } = {}) {
    if (rayon < 0.05) return;
    for (const cote of [-1, 1]) this.lignes.courbe((s) => ({ x: x + Math.cos(vers + cote * s * ouverture) * rayon, y: y + Math.sin(vers + cote * s * ouverture) * rayon, z }), { n: 14, effile: 1, largeur: 0.012, ...options });
  }

  // L'espace bombé comme une loupe. `trace` : ce que la main en a déjà dessiné ; `pli` : à quel point il se courbe.
  loupe(centre, rayon, { trace, force, pli, ouvert, depart, sens }) {
    for (const [k, part] of [[0, 1], [1, 0.9]]) this.rond(centre, rayon * part * ouvert, { depart, a: trace, n: 44, couleur: k ? BLEUTE : undefined, largeur: k ? 0.006 : 0.013, force: force * (k ? 0.55 : 1) });
    if (sens < 0 && trace < 1) this.rond(centre, rayon * ouvert, { depart, a: trace, largeur: 0.004, force: 0.3 * force });
    this.nappe({ ...centre, z: 0.05, rayon: rayon * 1.75 * ouvert, bosse: 0.26 * pli, serre: -0.55, mailles: 6, force: 0.7 * pli });
    this.bulles.push({ ...centre, rayon: rayon * 1.2 * ouvert, force: 0.7 * pli });
  }

  // Des flèches tombent de part et d'autre de `x`.
  peser(x, sol, portee, temps, force) {
    if (force <= 0) return;
    for (let k = 0; k < 9; k += 1) {
      const s = (temps * 2.6 + k * 0.377) % 1;
      const bas = { x: x + (((k + 0.5) / 9) * 2 - 1) * portee, y: sol + 0.1 + 1.7 * (1 - s * s), z: (((k * 7) % 3) - 1) * 0.45 };
      const fort = 0.8 * force * Math.sin(Math.PI * Math.min(1, s * 1.08));
      this.lignes.ligne3d([bas, decaler(bas, 0, 0.18 + 0.34 * s)], { effile: 1, largeur: 0.01, force: fort });
      for (const cote of [-1, 1]) this.lignes.ligne3d([bas, decaler(bas, cote * 0.055, 0.085)], { largeur: 0.008, force: fort });
    }
  }

  montrer({ objet }, { x, y, z = 0 }, taille, tourne = 0) {
    objet.visible = taille > 0.02;
    objet.position.set(x, y, z);
    objet.scale.setScalar(Math.max(0.001, taille));
    objet.rotation.y = tourne;
  }

  // ---------- ce qu'il écrit ----------
  // E = mc² dans l'air, devant lui, toujours de gauche à droite. Renvoie la pointe de la craie ; sans `force`, rien ne se voit.
  formuler({ x, y, sens }, image, force) {
    const part = clamp((image - ECRIT[0]) / (ECRIT[1] - ECRIT[0]), 0, 1);
    return this.lignes.ecrire(FORMULES.masse, { x: x + A_LA_CRAIE.x * sens, y: y + A_LA_CRAIE.y, z: A_LA_CRAIE.z }, { taille: A_LA_CRAIE.taille, part, force: 1.15 * force });
  }

  // Le tableau arrive en roulant, et s'arrête derrière lui.
  ardoise(image, sol) {
    const { x } = this.vue.objet.position;
    return { x: x + TABLEAU.x + 5.5 * (1 - amorti(image / 24)), y: sol, z: TABLEAU.z };
  }

  surArdoise({ x, y, z }, px, py) {
    return { x: x + px * AXES_ARDOISE.droite.x, y: y + py, z: z + px * AXES_ARDOISE.droite.z + 0.014 };
  }

  // Écrit sa leçon jusqu'à cette image. Renvoie la pointe de la craie.
  enseigner(place, image, force) {
    let pointe = null;
    for (const [texte, px, py, taille, de, a] of LECON) {
      if (image < de - 5 && pointe) break;
      const ou = this.craie.ecrire(texte, this.surArdoise(place, px, py), { cale: 0, taille, part: clamp((image - de) / (a - de), 0, 1), axes: AXES_ARDOISE, couleur: CRAIE, largeur: 0.0044, force });
      pointe = { ...ou, ecrit: ou.ecrit && image >= de };
    }
    return pointe;
  }

  // Où mener la main qui écrit, pour que la pointe de sa craie touche ce qui s'écrit (posture.js). À demander avant qu'il ne
  // prenne sa pose. L'écart entre la main et la pointe se corrige de lui-même, d'une image à l'autre.
  craieDe(c, coup, alpha) {
    const { trace } = FIGURES[this.vue.figure.nom] ?? {};
    this.vise = trace ? this.pointeDe(c, coup, alpha) : null;
    if (!this.vise) {
      this.ecart.set(0, 0, 0);
      return null;
    }
    const [x, y, z] = ['x', 'y', 'z'].map((axe) => this.vise[axe] + this.ecart[axe]);
    return { x, y, z, cote: (trace === 'A') === (c.sens > 0) ? 'G' : 'D' };
  }

  corrigerCraie() {
    const pointe = this.vise && this.vue.accessoires?.pointeDeCraie();
    if (pointe) this.ecart.add(this.lieu.copy(this.vise).sub(pointe).multiplyScalar(0.45)).clampLength(0, 0.28);
  }

  pointeDe(c, coup, alpha) {
    const { x, y } = this.vue.objet.position;
    if (coup?.phenomene === 'equation') {
      const image = c.action.image - 1 + alpha;
      return image < ECRIT[1] + 5 ? this.formuler({ x, y, sens: c.sens }, image, 0) : null;
    }
    if (sceneDe(c)?.phenomene !== 'tableau') return null;
    const sol = this.sol(x, y + 0.1);
    return this.enseigner(this.ardoise(c.imageEtat, sol > -50 ? sol : y), c.imageEtat, 0);
  }

  detruire() {
    this.feuilles.detruire();
    for (const objet of [this.ampoule, this.tableau]) objet.detruire();
  }
}
