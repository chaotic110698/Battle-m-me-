// Effets de combat : éclats, étincelles, fumée, débris, éclairs de lumière et air qui se déforme.
// Un impact ne se déclenche que sur un contact signalé par la simulation. Tout reste bref et bien placé :
// aucun effet ne doit cacher les combattants. La touche H affiche les zones de frappe.
import * as THREE from 'three';
import { AMBIANCES } from '../data/ambiances.js';
import { CHARGE, CORPS } from '../data/config.js';
import { zonesActives } from '../sim/combat.js';
import { aEffets } from '../sim/moveset.js';
import { REACTIONS as ELECTRIQUES, suivreElectricite, suivreSpheres } from './etincelles.js';
import { Debris, ECLAT, Nuee, Taches, chuter, teinte } from './nuee.js';
import { GRAVITES, LOIS, suivreGravitation } from './mecanicien.js';
import { ANIMAUX, LECONS, suivreFaune } from './naturaliste.js';
import { COURBURES, RAYONNEMENTS, suivreLumieres, suivrePhenomenes } from './rayonnement.js';
import { ETOFFES, REVEILS, suivreChambre } from './plumes.js';
import { BOURRES, GRENOUILLES, MARAIS, VAGUES, suivreMarecage } from './spores.js';

const BLANC = 0xffffff;
const OR = 0xffb52e;
const GLACE = 0x86d8ff;
const TOUR = Math.PI * 2;
const alea = (min, max) => min + Math.random() * (max - min);

// Du plus faible au plus fort. Tailles en mètres, durées en secondes.
// `retenue` : de combien le halo de l'image se resserre à cet instant (rendu.js), pour que les deux corps restent nets.
// `lumiere` éclaire brièvement la scène ; `onde` déforme l'air ; `feu` ajoute une boule de feu.
const IMPACTS = {
  faible: { etoile: 0.9, halo: 0.7, duree: 0.12, etincelles: 9, vitesse: 7, lumiere: 3, poussiere: 1 },
  moyen: { etoile: 1.5, halo: 1, duree: 0.15, etincelles: 18, vitesse: 10, lumiere: 6, anneau: 1.6, poussiere: 3, onde: [0.22, 1.5], retenue: 0.35 },
  fort: { etoile: 2.2, halo: 1.15, duree: 0.17, etincelles: 38, vitesse: 14, lumiere: 13, anneau: 3, poussiere: 6, debris: 6, onde: [0.6, 3.2], retenue: 0.7 },
  ko: { etoile: 3.5, halo: 1.6, duree: 0.24, etincelles: 90, vitesse: 19, lumiere: 20, anneau: 5.4, poussiere: 12, debris: 16, feu: 2.4, onde: [1, 6.5], choc: 0.8, retenue: 1 },
  // Bout de l'épée : éclat fin et froid.
  pointe: { etoile: 2.8, halo: 1.1, duree: 0.22, etincelles: 26, vitesse: 13, lumiere: 10, anneau: 2.4, poussiere: 2, onde: [0.42, 2.4], croix: true, couleur: 0x7fd6ff, retenue: 0.6 },
  meteore: { etoile: 3, halo: 1.5, duree: 0.26, etincelles: 34, vitesse: 15, lumiere: 14, anneau: 2.8, poussiere: 8, debris: 8, onde: [0.7, 3.4], croix: true, couleur: 0xff5aa6, versLeBas: true, retenue: 0.7 },
};

// Ce qui jaillit d'un corps blessé, selon ce qu'il a sous la peau (`matiere`, dans personnages.js).
// Nombre de morceaux par force de coup ; il augmente avec les dégâts déjà reçus.
const JAILLIT = { faible: 3, moyen: 6, fort: 12, ko: 20, pointe: 9, meteore: 12 };
const SANG = 0x5c0407;
const HUILE = 0xf0b878;
// Un trou noir qui s'évapore brille d'autant plus blanc et bleu qu'il est petit.
const RAYONNEMENT = 0xbcdcff;
const SUIE = 0x3a3430;
const CHALEUR = 0xc98a58; // fumée éclairée par une flamme
const LIEU = new THREE.Vector3();
// Les grandes lumières d'un impact s'ouvrent derrière les corps, comme un contre-jour : leur silhouette s'y découpe.
const DERRIERE = -0.6;
// Ce que devient un tir selon sa nature ; sans elle, c'est un trou noir, qui s'évapore.
const NATURES = { foudre: ELECTRIQUES, lumiere: RAYONNEMENTS, energie: RAYONNEMENTS, grenouille: GRENOUILLES, vague: VAGUES, bourre: BOURRES, ...ANIMAUX, ...GRAVITES, ...ETOFFES };

export class Effets {
  constructor(scene, arene, rendu) {
    const { soleil, sol } = AMBIANCES[arene.id];
    this.scene = scene;
    this.arene = arene;
    this.rendu = rendu;
    this.sol = sol;
    this.part = rendu.niveau.particules;
    this.heure = { value: 0 };
    this.lumieres = {
      soleil: { value: teinte(soleil.couleur).clone().multiplyScalar(soleil.force / Math.PI) },
      versSoleil: { value: new THREE.Vector3(...soleil.vers).normalize() },
      ambiance: { value: teinte(sol.ombre).clone() },
      lieuEclair: { value: new THREE.Vector3() },
      eclair: { value: new THREE.Color(0) },
    };
    this.fumee = new Nuee('fumee', 260, this.heure, this.lumieres);
    this.feu = new Nuee('feu', 24, this.heure, this.lumieres);
    this.eclats = new Nuee('eclats', 900, this.heure, {});
    this.debris = new Debris(170, this.heure);
    this.taches = new Taches(110, this.heure);
    this.couches = [this.fumee, this.feu, this.eclats, this.debris, this.taches];
    for (const couche of this.couches) scene.add(couche.maille);
    // Toujours présentes, éteintes : en ajouter en plein combat ferait recalculer toutes les matières.
    this.flashs = [0, 1].map(() => {
      const lumiere = new THREE.PointLight(0xffffff, 0, 8, 1.7);
      scene.add(lumiere);
      return { lumiere, force: 0, vie: 1, duree: 0.1 };
    });
    this.zonesVisibles = false;
    this.zones = [];
  }

  // ---------- briques ----------
  solSous(x, y) {
    let haut = -100;
    for (const p of this.arene.plateformes) if (Math.abs(x - p.x) < p.largeur / 2 + 0.2 && p.y <= y + 0.15) haut = Math.max(haut, p.y);
    return haut;
  }

  eclat(image, x, y, options) {
    this.eclats.poser({ image, x, y, z: 0.55, angle: Math.random() * TOUR, ...options });
  }

  // `vers` et `ouverture` : direction moyenne et largeur du jet.
  etincelles(x, y, nombre, { vitesse = 9, couleur = OR, vers = 0, ouverture = TOUR, duree = 0.42, taille = 0.05, gravite = 17, force = 9, braise = true, z = 0.2 } = {}) {
    const sol = this.solSous(x, y) + 0.02;
    for (let i = 0; i < nombre * this.part; i += 1) {
      const angle = vers + (Math.random() - 0.5) * ouverture;
      const v = vitesse * alea(0.35, 1.15);
      this.eclats.poser({
        x, y, z, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, vz: alea(-0.35, 0.45) * v * 0.6, duree: duree * alea(0.5, 1.25), taille: taille * alea(0.6, 1.3),
        file: 0.032, couleur, force: force * alea(0.5, 1.3), gravite, frein: 2.2, sol, image: braise ? ECLAT.braise : ECLAT.etincelle,
      });
    }
  }

  // Fumée ou poussière. `monte` : poussée vers le haut.
  bouffees(x, y, nombre, { vitesse = 1.6, vers = Math.PI / 2, ouverture = TOUR, taille = 0.7, duree = 0.75, opacite = 0.5, couleur = this.sol.poussiere, monte = 0.5, ecart = 0.15, z = -0.1 } = {}) {
    for (let i = 0; i < Math.max(1, nombre * Math.min(1, this.part + 0.2)); i += 1) {
      const angle = vers + (Math.random() - 0.5) * ouverture;
      const v = vitesse * alea(0.3, 1.1);
      const t = taille * alea(0.6, 1.2);
      this.fumee.poser({
        x: x + alea(-ecart, ecart), y: y + alea(-ecart, ecart) * 0.5, z: z + alea(-0.5, 0.5), vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, duree: duree * alea(0.7, 1.35),
        taille: t * 0.55, grossit: t * 1.5, angle: Math.random() * TOUR, tourne: alea(-0.9, 0.9), couleur, opacite: opacite * alea(0.6, 1), gravite: -monte, frein: 3.2, image: Math.floor(Math.random() * 8),
      });
    }
  }

  eclairer(x, y, couleur, force, duree) {
    const flash = this.flashs.reduce((a, b) => (a.force * (1 - a.vie / a.duree) < b.force * (1 - b.vie / b.duree) ? a : b));
    Object.assign(flash, { force, duree, vie: 0 });
    flash.lumiere.position.set(x, y + 0.2, 1.7);
    flash.lumiere.color.copy(teinte(couleur));
  }

  gravats(x, y, nombre, vitesse, vers = Math.PI / 2) {
    for (let i = 0; i < nombre * this.part; i += 1) {
      const angle = vers + alea(-1.1, 1.1);
      const v = vitesse * alea(0.4, 1.1);
      this.lacher({
        x: x + alea(-0.3, 0.3), y: y + 0.06, z: alea(-0.6, 0.6), vx: Math.cos(angle) * v, vy: Math.abs(Math.sin(angle)) * v, vz: alea(-2, 2.5),
        taille: alea(0.05, 0.17), duree: alea(1.1, 2), couleur: this.sol.debris,
      });
    }
  }

  // Un morceau solide : il rebondit, glisse et se pose ; un gros soulève un peu de poussière en touchant le sol.
  lacher(morceau) {
    const pose = chuter(morceau, (x, y) => this.solSous(x, y));
    this.debris.poser({ ...morceau, pose });
    if (!pose || morceau.taille < 0.12 || (morceau.plat ?? 1) < 0.5) return;
    this.fumee.poser({
      x: morceau.x + morceau.vx * pose.t * 0.85, y: pose.y + 0.05, z: morceau.z, vy: 0.5, duree: 0.45, taille: 0.14, grossit: 0.7, angle: Math.random() * TOUR,
      couleur: this.sol.poussiere, opacite: 0.45, frein: 3, retard: pose.t, image: Math.floor(Math.random() * 8),
    });
  }

  // Une goutte tombe et laisse une tache là où elle touche le sol.
  goutte(x, y, z, vx, vy, vz, taille, couleur) {
    const [gravite, frein] = [17, 0.7];
    let t = 0;
    let lieu;
    do {
      t += 1 / 30;
      const f = (1 - Math.exp(-frein * t)) / frein;
      lieu = [x + vx * f, y + vy * f + (gravite / frein) * (f - t), z + vz * f];
    } while (t < 1.6 && lieu[1] > this.solSous(lieu[0], y));
    this.debris.poser({ x, y, z, vx, vy, vz, taille, duree: t, couleur, plat: 1.1, rugosite: 0.14, gravite, frein, tournoie: 8, efface: 0.99 });
    const dessous = this.arene.plateformes.find((p) => Math.abs(lieu[0] - p.x) < p.largeur / 2 - 0.1 && Math.abs(lieu[1] - p.y) < 0.6);
    if (dessous && Math.abs(lieu[2]) < 1.4) this.taches.poser({ x: lieu[0], y: dessous.y + 0.012, z: lieu[2], taille: taille * alea(4.5, 8), couleur, retard: t, allonge: 1 + Math.min(0.9, Math.abs(vx) * 0.13), angle: 0, duree: alea(11, 17) });
  }

  // Ce qui s'arrache du corps sous un coup : peau et boulons, sang, tissu, ou l'huile qui le fait briller.
  jaillir(vue, x, y, nombre, vers, vitesse = 5) {
    const { matiere, couleurs = [] } = vue;
    if (!matiere) return;
    for (let i = 0; i < nombre * this.part; i += 1) {
      const angle = vers + alea(-1.1, 1.1);
      const v = vitesse * alea(0.35, 1.3);
      const elan = { x: x + alea(-0.08, 0.08), y: y + alea(-0.1, 0.1), z: 0.18, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v + 1.2, vz: alea(-0.6, 1) * v * 0.35 };
      if (matiere === 'sang') this.goutte(elan.x, elan.y, elan.z, elan.vx, elan.vy, elan.vz, alea(0.022, 0.05), SANG);
      else if (matiere === 'huile') this.debris.poser({ ...elan, taille: alea(0.016, 0.042), duree: alea(0.35, 0.8), couleur: HUILE, plat: 1.1, rugosite: 0.05, gravite: 15, frein: 1.4, tournoie: 6, efface: 0.8 });
      else if (matiere === 'metal' && i % 4 === 3) this.lacher({ ...elan, taille: alea(0.03, 0.055), duree: alea(0.6, 1.1), couleur: 0x9aa0ad, rugosite: 0.3 });
      else {
        const leger = matiere === 'tissu';
        this.lacher({
          ...elan, taille: alea(0.06, leger ? 0.17 : 0.12), duree: alea(0.8, leger ? 2 : 1.3), couleur: couleurs[i % couleurs.length], plat: 0.07,
          rugosite: leger ? 0.95 : 0.6, gravite: leger ? 7 : 13, frein: leger ? 3.4 : 2.2, tournoie: leger ? 16 : 26,
        });
      }
    }
  }

  // Coup reçu : la matière du corps vole, d'autant plus qu'il est déjà abîmé.
  blesser({ x, y, sens, niveau, angle: vers = sens > 0 ? 0.6 : Math.PI - 0.6 }, vue) {
    const pire = vue?.modele?.blessures?.pire ?? vue?.dessine?.usure ?? 0;
    const nombre = (JAILLIT[niveau] ?? JAILLIT.moyen) * (0.3 + pire);
    if (!vue?.matiere) return;
    this.jaillir(vue, x, y, nombre, vers, 4 + nombre * 0.25);
    if (vue.matiere !== 'metal' || pire < 0.12) return;
    // Court-circuit : un éclair bleu très bref et une fumée noire.
    this.eclat(ECLAT.felure, x, y, { taille: 0.5 + pire * 0.7, duree: 0.1, couleur: 0xa8dcff, force: 5, z: 0.6 });
    this.etincelles(x, y, 10 + pire * 24, { vitesse: 7, couleur: 0xffc879, duree: 0.6, taille: 0.045 });
    this.bouffees(x, y, 1 + pire * 2, { vitesse: 0.9, taille: 0.5, duree: 0.9, opacite: 0.5, couleur: 0x2a2730, monte: 1.6, ecart: 0.06, z: 0 });
  }

  // Un corps très abîmé continue de saigner, ou de faire des étincelles, entre deux coups.
  suivreBlessures(c, vue, images) {
    const { blessures } = vue.modele ?? {};
    if (!blessures || c.estKO || !['metal', 'sang'].includes(vue.matiere)) return;
    if (vue.fauteuil) {
      this.suivreMachine(c, vue, images);
      return;
    }
    const chance = vue.matiere === 'metal' ? (blessures.pire - 0.35) * 0.045 : (blessures.ecoulement - 0.15) * 0.06;
    for (let i = 0; i < images.length * this.part; i += 1) {
      if (Math.random() > chance) continue;
      const { x, y, z } = blessures.auHasard();
      if (vue.matiere === 'sang') this.goutte(x + alea(-0.07, 0.07), y + alea(-0.12, 0.08), z + 0.12, c.vx * 0.5, Math.min(c.vy, 0) * 0.5, alea(0, 0.3), alea(0.018, 0.034), SANG);
      else {
        this.etincelles(x, y, 9, { vitesse: 3.4, vers: Math.PI / 2, ouverture: 3.4, couleur: 0xffc879, duree: 0.6, taille: 0.04, gravite: 12 });
        this.eclat(ECLAT.felure, x, y, { taille: 0.34, duree: 0.07, couleur: 0xa8dcff, force: 4, z: 0.5 });
        if (blessures.pire > 0.55) this.bouffees(x, y, 1, { vitesse: 0.5, taille: 0.42, duree: 1.1, opacite: 0.42, couleur: 0x2a2730, monte: 1.5, ecart: 0.05, z: 0 });
      }
    }
  }

  // Fauteuil abîmé : ses tôles s'arrachent, ses câbles crépitent, et son groupe hydraulique fume de plus en plus.
  suivreMachine(c, { modele: { blessures }, fauteuil, couleurs }, images) {
    const { pire } = blessures;
    for (const { x, y, z } of fauteuil.detacher()) {
      for (let i = 0; i < 3; i += 1) {
        this.lacher({
          x: x + alea(-0.08, 0.08), y: y + alea(-0.12, 0.12), z, vx: c.vx * 0.4 + alea(-2.6, 2.6), vy: alea(1.6, 4.6), vz: alea(0.2, 2.2), taille: alea(0.13, 0.24), duree: alea(1, 1.6),
          couleur: couleurs[2 - (i % 2)], plat: 0.09, rugosite: 0.4, gravite: 15, frein: 0.8, tournoie: 22,
        });
      }
      this.etincelles(x, y, 16, { vitesse: 6, couleur: 0xffc879, duree: 0.6, taille: 0.04, gravite: 13 });
      this.eclat(ECLAT.felure, x, y, { taille: 0.7, duree: 0.09, couleur: 0xa8dcff, force: 5, z: 0.5 });
    }
    const [crepite, fume] = [(pire - 0.28) * 0.09, THREE.MathUtils.smoothstep(pire, 0.3, 0.75)];
    for (const image of images) {
      if (Math.random() < crepite * this.part) {
        const { x, y } = blessures.auHasard();
        this.etincelles(x, y, 11, { vitesse: 3.8, vers: Math.PI / 2, ouverture: 3.4, couleur: 0xffc879, duree: 0.65, taille: 0.042, gravite: 12 });
        this.eclat(ECLAT.felure, x, y, { taille: 0.42, duree: 0.08, couleur: 0xa8dcff, force: 4.5, z: 0.5 });
      }
      if (fume > 0 && image % (Math.abs(c.vx) > 3 ? 3 : 5) === 0) {
        const { x, y } = fauteuil.groupe(LIEU);
        this.bouffees(x, y, 1, { vitesse: 0.6, taille: 0.36 + fume * 0.32, duree: 1.3 + fume * 0.9, opacite: 0.16 + fume * 0.36, couleur: 0x46434c, monte: 3.4, ecart: 0.05, z: -0.8 });
      }
    }
  }

  // ---------- compositions ----------
  // Choc au ras du sol : souffle de poussière des deux côtés, éclats de pierre si c'est violent.
  secousseSol(x, y, echelle = 1, violent = false) {
    for (const sens of [-1, 1]) this.bouffees(x + sens * 0.15, y + 0.12, 5 * echelle, { vitesse: 5.2 * echelle, vers: sens > 0 ? 0.2 : Math.PI - 0.2, ouverture: 0.6, taille: 0.95 * echelle, duree: 0.75, opacite: 0.95, monte: 0.45 });
    this.eclat(ECLAT.souffle, x, y + 0.05, { angle: 0, plat: 0.13, taille: 0.6 * echelle, grossit: 9 * echelle, duree: 0.24, couleur: this.sol.poussiere, force: 0.7, z: 0 });
    if (violent) this.gravats(x, y, 9 * echelle, 5.5);
  }

  // Vague d'aura : des anneaux de lumière filent devant lui, l'air ondule et la poussière est soufflée.
  vague(x, y, sens, couleur) {
    const [debut, haut] = [x + sens * 0.7, y + 1.1];
    for (let i = 0; i < 4; i += 1) {
      this.eclat(ECLAT.souffle, debut + sens * i * 0.25, haut, { angle: Math.PI / 2, plat: 0.42, retard: i * 0.05, taille: 0.9 + i * 0.35, grossit: 7, vx: sens * (7 + i * 1.5), duree: 0.34, couleur, force: 1.9 - i * 0.3, z: 0.1 });
    }
    this.eclat(ECLAT.halo, debut, haut, { taille: 2.4, grossit: 6, duree: 0.26, couleur, force: 1.3, z: -0.2 });
    this.etincelles(debut, haut, 44, { couleur, vitesse: 17, vers: sens > 0 ? 0 : Math.PI, ouverture: 1.1, braise: false, duree: 0.5, gravite: 5 });
    this.lignes(debut, y + 0.2, sens > 0 ? 0 : Math.PI, 10, couleur);
    this.bouffees(debut, y + 0.15, 12, { vitesse: 9, vers: sens > 0 ? 0.12 : Math.PI - 0.12, ouverture: 0.35, taille: 1.2, duree: 0.8, opacite: 0.9, monte: 0.7, ecart: 0.4 });
    this.eclairer(debut + sens, haut, couleur, 16, 0.45);
    this.rendu.onde(debut + sens * 0.6, haut, 0.8, 4.6, 0.42);
  }

  // ---------- trous noirs ----------
  // Un trou noir quitte les pinces : l'espace se détend d'un coup derrière lui.
  lancerTrou({ x, y, sens, rayon, part, grand }, couleur) {
    const arriere = sens > 0 ? Math.PI : 0;
    if (!grand) {
      this.eclat(ECLAT.etoile, x, y, { taille: 0.75, grossit: 3, duree: 0.09, couleur, force: 2.6 });
      this.etincelles(x, y, 5, { couleur, vitesse: 6, vers: arriere, ouverture: 1.6, duree: 0.2, taille: 0.035, gravite: 5 });
      return;
    }
    this.eclat(ECLAT.anneau, x, y, { taille: rayon * 1.6, grossit: 6 + part * 5, duree: 0.2, couleur, force: 0.8 });
    this.etincelles(x, y, 16 + part * 26, { couleur, vitesse: 9 + part * 6, vers: arriere, ouverture: 2, duree: 0.4, gravite: 8 });
    this.lignes(x, y - 1, arriere, 4 + part * 4, couleur);
    const sol = this.solSous(x, y);
    if (y - sol < 2.6) this.bouffees(x, sol + 0.1, 3 + part * 6, { vitesse: 4 + part * 3, vers: sens > 0 ? 0.15 : Math.PI - 0.15, ouverture: 0.5, taille: 0.8, duree: 0.6, opacite: 0.8, ecart: 0.4 });
    this.eclairer(x, y, couleur, 5 + part * 12, 0.28);
    this.rendu.onde(x, y, 0.3 + part * 0.4, 2 + part * 2.4, 0.34);
  }

  // Quelqu'un tombe dedans : tout se referme sur lui.
  capturer({ x, y, rayon }, couleur) {
    for (const [i, taille] of [6, 4.2].entries()) this.eclat(ECLAT.anneau, x, y, { taille: rayon * taille + 0.6, grossit: -(rayon * taille + 0.5) * 4.2, duree: 0.2, retard: i * 0.05, couleur, force: 0.9 });
    this.eclat(ECLAT.halo, x, y, { taille: rayon * 4, grossit: -rayon * 6, duree: 0.2, couleur, force: 1.6, z: -0.4 });
    this.eclairer(x, y, couleur, 9, 0.3);
    this.rendu.onde(x, y, 0.45, 2.6, 0.3);
  }

  // Il s'évapore, et rend en lumière tout ce qui lui restait.
  evaporer({ x, y, rayon, grand, touche, eclate }) {
    const couleur = RAYONNEMENT;
    if (!grand) {
      this.eclat(ECLAT.halo, x, y, { taille: 0.7, duree: 0.1, couleur, force: 2 });
      this.etincelles(x, y, touche ? 3 : 7, { couleur, vitesse: 5, braise: false, duree: 0.22, taille: 0.03, gravite: 2 });
      return;
    }
    const t = eclate ? 1 : 0.6;
    this.eclat(ECLAT.halo, x, y, { taille: rayon * 4.5 * t, grossit: 5, duree: 0.2, couleur, force: 2.6 * t });
    this.eclat(ECLAT.gerbe, x, y, { taille: rayon * 5 * t, grossit: 12, duree: 0.22, couleur, force: 3 * t });
    this.eclat(ECLAT.anneau, x, y, { taille: rayon, grossit: 7 * t + rayon * 10, duree: 0.28, couleur, force: 1 });
    this.etincelles(x, y, 18 + 60 * rayon * t, { couleur, vitesse: 9 + rayon * 13, braise: false, duree: 0.55, taille: 0.04, gravite: 3 });
    this.etincelles(x, y, 24 * rayon * t, { vitesse: 7, duree: 0.7 });
    this.eclairer(x, y, couleur, 8 + rayon * 22, 0.34);
    this.rendu.onde(x, y, Math.min(1, 0.35 + rayon * 0.7) * t, 2 + rayon * 5, 0.42);
    if (rayon < 0.9) return;
    // Une étoile entière vient de disparaître.
    this.feu.poser({ x, y, z: -0.3, taille: 3, grossit: 4.5, duree: 0.7, angle: Math.random() * TOUR, couleur: 0xdcebff, opacite: 0.9 });
    this.rendu.choc(x, y, 0.9);
    this.secousseSol(x, this.solSous(x, y), 1.1, true);
  }

  // Le coup disparaît dans le trou noir qu'il tient : sa lumière y est aspirée.
  absorber({ x, y, force = 5 }, vue, couleur) {
    const { x: cx, y: cy } = vue?.foyer() ?? { x, y };
    const [dx, dy] = [cx - x, cy - y];
    const vers = Math.atan2(dy, dx);
    this.eclat(ECLAT.etoile, x, y, { taille: 0.9, grossit: -3, duree: 0.13, couleur, force: 3 });
    this.eclat(ECLAT.anneau, cx, cy, { taille: 2, grossit: -7, duree: 0.2, couleur, force: 0.7 });
    this.etincelles(x, y, 10 + force, { couleur, vitesse: 5 + Math.hypot(dx, dy) * 4, vers, ouverture: 1, duree: 0.24, gravite: 0, braise: false });
    this.eclairer(cx, cy, couleur, 5 + force * 0.4, 0.22);
    this.rendu.onde(cx, cy, 0.25 + force * 0.015, 2, 0.3);
  }

  // Ce qui tourne autour des trous noirs lancés, et ce que le plus gros arrache à l'arène. `trous` : voir TrousNoirs.actifs (trous.js).
  suivreTrous(trous, images) {
    for (const { x, y, rayon, couleur, attire } of trous) {
      for (const image of images) {
        if (rayon < 0.18) {
          if (image % 3 === 0) this.etincelles(x, y, 1, { couleur, vitesse: 1.2, duree: 0.25, taille: 0.028, gravite: 0, braise: false });
          continue;
        }
        const nombre = (attire ? 5 : 1.4) * this.part;
        for (let i = 0; i < nombre; i += 1) if (Math.random() < nombre - i) this.spirale(x, y, rayon, attire ? alea(2, 5.5) : rayon * 1.4 + alea(0.3, 0.9), couleur, attire ? 0.42 : 0.24);
        if (image % 9 === 0) this.eclairer(x, y, couleur, attire ? 9 : 2 + rayon * 5, 0.24);
        if (!attire) continue;
        // La poussière, les pierres et l'air du sol filent vers lui.
        const cote = Math.random() < 0.5 ? -1 : 1;
        const sol = this.solSous(x + cote * 2.5, y);
        if (sol > -50 && image % 2 === 0) this.bouffees(x + cote * alea(1.5, 5), sol + 0.12, 1, { vitesse: 5.5, vers: cote > 0 ? Math.PI - 0.35 : 0.35, ouverture: 0.3, taille: 0.8, duree: 0.6, opacite: 0.75, monte: 2.4 });
        if (sol > -50 && image % 6 === 0) this.gravats(x + cote * alea(1, 3.5), sol, 2, 6, cote > 0 ? Math.PI - 0.9 : 0.9);
      }
    }
  }

  // Un grain de gaz part de `loin` mètres et tombe en tournant jusqu'au bord de l'ombre.
  spirale(x, y, rayon, loin, couleur, duree, force = 6, taille = 1) {
    const angle = Math.random() * TOUR;
    const chute = (loin - rayon * 0.66) / duree;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    this.eclats.poser({
      x: x + cos * loin, y: y + sin * loin, z: 0.35, vx: -cos * chute + sin * chute * 0.32, vy: -sin * chute - cos * chute * 0.32,
      duree, taille: alea(0.03, 0.055) * taille, file: 0.05 * taille, couleur, force: force * alea(0.6, 1.3), image: ECLAT.etincelle,
    });
  }

  // Propulseur allumé : fumée et braises là où la flamme frappe le sol, lueur sur tout ce qui l'entoure.
  suivreFlammes({ jets }, images, eclat) {
    for (const { force, lieu, direction, longueur } of jets) {
      if (force < 0.4) continue;
      const sol = this.solSous(lieu.x, lieu.y);
      const portee = longueur * Math.min(force, 1.6) * 1.25;
      const loin = direction.y < -0.05 ? (sol - lieu.y) / direction.y : Infinity;
      for (const image of images) {
        if (image % 5 === 0) this.eclairer(lieu.x + direction.x * 0.5, lieu.y + direction.y * 0.4, eclat, 2 + force * 3, 0.14);
        if (loin < portee) {
          const [gx, cote] = [lieu.x + direction.x * loin, Math.abs(direction.x) > 0.3 ? Math.sign(direction.x) : Math.random() < 0.5 ? -1 : 1];
          if (image % 2 === 0) this.bouffees(gx, sol + 0.1, 1, { vitesse: 4.6 * force, vers: cote > 0 ? 0.25 : Math.PI - 0.25, ouverture: 0.5, taille: 0.75, duree: 0.55, opacite: 0.55, couleur: CHALEUR, monte: 1.2 });
          this.etincelles(gx, sol + 0.04, 2, { vitesse: 6 * force, vers: cote > 0 ? 0.35 : Math.PI - 0.35, ouverture: 0.9, duree: 0.35, taille: 0.035 });
        } else if (image % 3 === 0) {
          this.bouffees(lieu.x + direction.x * portee, lieu.y + direction.y * portee, 1, { vitesse: 1.6, vers: Math.atan2(direction.y, direction.x), ouverture: 0.7, taille: 0.55, duree: 0.6, opacite: 0.32, couleur: SUIE, monte: 0.6, ecart: 0.08, z: -0.3 });
        }
      }
    }
  }

  // Un pied qui se pose en pleine course.
  pas({ x, y, sens }, force) {
    if (force < 0.7) return;
    this.bouffees(x - sens * 0.15, y + 0.08, 2 * force, { vitesse: 1.8, vers: sens > 0 ? Math.PI - 0.5 : 0.5, ouverture: 0.8, taille: 0.55, duree: 0.5, opacite: 0.7, monte: 0.5 });
  }

  // Poussière soulevée derrière celui qui démarre.
  poussiere(x, y, sens, echelle = 1) {
    this.bouffees(x - sens * 0.3, y + 0.15, 11 * echelle, { vitesse: 4.2, vers: sens > 0 ? Math.PI - 0.38 : 0.38, ouverture: 0.75, taille: 1.05 * echelle, duree: 0.8, opacite: 0.95, monte: 0.6, ecart: 0.35 });
  }

  // `lumineux` : le coup se voit déjà (phenomenes.js, lumiere.js) ; il n'ajoute ni feu, ni éblouissement.
  impact(e, couleurAttaquant, lumineux = false) {
    const { x, y, sens, critique, echelle = 1, angle: vers = sens > 0 ? 0.6 : Math.PI - 0.6 } = e;
    const i = IMPACTS[e.niveau] ?? IMPACTS.moyen;
    const couleur = e.couleur ?? i.couleur ?? couleurAttaquant;
    const lame = Boolean(e.partie);
    const t = lumineux ? echelle * 0.62 : echelle;
    // Un petit cœur blanc au point de contact, et derrière les corps une étoile colorée et un voile de lumière.
    const angle = Math.random() * TOUR;
    this.eclat(ECLAT.halo, x, y, { taille: i.halo * t, grossit: 1.5, duree: i.duree * 0.9, couleur, force: 1.3, z: DERRIERE });
    if (i.croix || lame) this.eclat(ECLAT.croix, x, y, { angle: 0.2 + Math.random() * 0.5, taille: i.etoile * t * 1.15, grossit: i.etoile * 2, duree: i.duree, couleur, force: 7 });
    if (!i.croix) this.eclat(e.niveau === 'faible' ? ECLAT.etoile : ECLAT.gerbe, x, y, { angle, taille: i.etoile * t * (lame ? 0.75 : 1), grossit: i.etoile * 3, duree: i.duree, couleur, force: 3.6, z: DERRIERE });
    this.eclat(ECLAT.etoile, x, y, { angle, taille: Math.min(0.8, 0.4 + i.etoile * 0.12) * t, duree: i.duree * 0.5, couleur, force: 1.8, z: 0.5 });
    this.eclat(ECLAT.halo, x, y, { taille: Math.min(0.3, i.etoile * 0.16) * t, duree: i.duree * 0.4, force: 3, z: 0.6 });
    if (lame) this.eclat(ECLAT.halo, x, y, { angle: vers + Math.PI / 2 + alea(-0.5, 0.5), taille: i.etoile * 1.5 * t, grossit: 5, plat: 0.05, duree: i.duree * 0.8, couleur: BLANC, force: 7 });
    if (i.anneau) this.eclat(ECLAT.anneau, x, y, { taille: i.anneau * 0.2, grossit: (i.anneau * t) / 0.22, duree: 0.24, couleur, force: 1.6, z: DERRIERE / 2 });
    // La moitié des étincelles suit la cible, l'autre gicle partout.
    const direction = i.versLeBas ? -Math.PI / 2 : vers;
    const jet = { couleur: lame ? 0xffe2b8 : couleur, vitesse: i.vitesse * (0.8 + t * 0.2), braise: !i.croix, force: 9 };
    this.etincelles(x, y, i.etincelles * 0.55 * t, { ...jet, vers: direction, ouverture: 1.3, vitesse: jet.vitesse * 1.25 });
    this.etincelles(x, y, i.etincelles * 0.45 * t, jet);
    this.bouffees(x, y, i.poussiere, { vitesse: 2.4 * t, vers: direction, ouverture: 2.6, taille: 0.55 + i.etoile * 0.14, opacite: 0.3, duree: 0.55, z: -0.35 });
    if (i.feu && !lumineux) this.feu.poser({ x, y, z: -0.2, taille: i.feu * 0.8 * t, grossit: i.feu * 1.1, duree: 0.6, angle, opacite: 0.95, couleur: lame ? 0xbfe4ff : BLANC });
    this.eclairer(x, y, couleur, i.lumiere * t, i.duree * 1.5);
    if (i.onde) this.rendu.onde(x, y, i.onde[0] * Math.min(t, 1.3), i.onde[1] * t, 0.34);
    if (i.choc) this.rendu.choc(x, y, i.choc);
    if (i.retenue) this.rendu.retenir(i.retenue);
    const sol = this.solSous(x, y);
    if (i.debris && y - sol < 1.7) this.gravats(x, sol, i.debris * t, 6);
    if (critique) this.entaille(x, y);
    if (e.plaquage) this.secousseSol(x, sol > -50 ? sol : y - 1, 1.1, true);
  }

  // Grande balafre lumineuse en travers de l'écran.
  entaille(x, y) {
    [[0.62, 0], [-0.5, 0.03]].forEach(([angle, retard]) => {
      this.eclat(ECLAT.halo, x, y, { angle, retard, taille: 15, plat: 0.05, duree: 0.42, couleur: GLACE, force: 5, z: 0.8 });
      this.eclat(ECLAT.halo, x, y, { angle, retard, taille: 13, plat: 0.016, duree: 0.36, force: 14, z: 0.85 });
    });
  }

  // Traînées d'air derrière un corps rapide ; `angle` : la direction d'où il vient.
  lignes(x, y, angle, nombre, couleur = BLANC) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let i = 0; i < nombre; i += 1) {
      const recul = Math.random() * 0.5;
      const dx = cos * recul + alea(-0.45, 0.45) * Math.abs(sin);
      const dy = Math.abs(sin) > 0.5 ? Math.random() * 0.6 : alea(0.2, 1.7);
      this.eclat(ECLAT.trait, x + dx, y + dy, { angle: angle + Math.PI, taille: alea(1, 2.1), plat: 0.07, duree: alea(0.16, 0.28), couleur, force: 1.1, vx: cos * 3, vy: sin * 3, z: 0.1 });
    }
  }

  // Bouclier frappé : l'énergie ondule et se fêle.
  bouclier(x, y, perce) {
    this.eclat(ECLAT.anneau, x, y, { taille: 0.5, grossit: 7, duree: 0.24, couleur: 0x4cc6ff, force: 2.2 });
    this.eclat(ECLAT.etoile, x, y, { taille: 1.2, grossit: 2, duree: 0.13, couleur: 0x9fe2ff, force: 5 });
    this.etincelles(x, y, 12, { couleur: 0x7fd8ff, vitesse: 7, braise: false, duree: 0.3 });
    this.eclairer(x, y, 0x5fc8ff, 4, 0.18);
    if (!perce) return;
    this.eclat(ECLAT.felure, x, y, { taille: 1.8, duree: 0.42, couleur: 0xd6f3ff, force: 4 });
    this.etincelles(x, y, 16, { vitesse: 12 });
  }

  // Sortie de l'arène : un jet de lumière part du bord vers le terrain.
  ejection(x, y, couleur) {
    const { plateformes: [sol], limites: { gauche, droite, bas, haut } } = this.arene;
    const cx = THREE.MathUtils.clamp(x, gauche + 2, droite - 2); // juste avant la limite : visible à l'écran
    const cy = THREE.MathUtils.clamp(y, bas + 2, haut - 2);
    const vers = Math.atan2(2 - cy, sol.x + THREE.MathUtils.clamp(cx - sol.x, -sol.largeur / 2, sol.largeur / 2) * 0.6 - cx);
    for (let i = 0; i < 7; i += 1) {
      const angle = vers + alea(-0.24, 0.24);
      const long = alea(6, 13);
      this.eclat(ECLAT.trait, cx + (Math.cos(angle) * long) / 2, cy + (Math.sin(angle) * long) / 2, { angle, taille: long, grossit: 6, plat: alea(0.05, 0.13), duree: alea(0.35, 0.75), couleur: i % 3 ? couleur : BLANC, force: 4.5, z: 0 });
    }
    this.eclat(ECLAT.halo, cx, cy, { taille: 11, grossit: 6, duree: 0.7, couleur, force: 3 });
    this.eclat(ECLAT.gerbe, cx, cy, { taille: 8, grossit: 14, duree: 0.4, force: 6 });
    this.eclat(ECLAT.souffle, cx, cy, { taille: 1.5, grossit: 22, duree: 0.6, couleur, force: 1.4 });
    this.feu.poser({ x: cx, y: cy, z: -0.4, taille: 4, grossit: 5, duree: 0.8, angle: Math.random() * TOUR });
    this.etincelles(cx, cy, 110, { couleur, vitesse: 21, vers, ouverture: 1.7, duree: 0.8, taille: 0.08 });
    this.bouffees(cx, cy, 14, { vitesse: 9, vers, ouverture: 1.5, taille: 2.2, duree: 1.2, opacite: 0.45, monte: 0 });
    this.eclairer(cx * 0.8, cy, couleur, 90, 0.6);
    this.rendu.onde(cx, cy, 1, 9, 0.6);
    this.rendu.choc(cx, cy, 0.7);
  }

  reagir(evenement, vues = [], combattants = []) {
    const { type, x, y, id } = evenement;
    const eclatDe = (i) => vues[i]?.eclat ?? OR;
    const propre = eclatDe(id);
    const { dernierAttaquant } = combattants[id] ?? {};
    const propres = COURBURES[type] ?? MARAIS[type] ?? LECONS[type] ?? LOIS[type] ?? REVEILS[type]; // ce que fait un pouvoir propre à un personnage
    if (propres) {
      propres(this, evenement, { couleur: propre });
      return;
    }
    // Une sphère électrique, un dôme ou un photon ne se dissipent pas comme un trou noir.
    const nature = evenement.genre ? NATURES[evenement.genre] : vues[id]?.electricite && ELECTRIQUES;
    if (nature?.[type] && type !== 'coup') {
      const frappe = type === 'capture' || type === 'battement'; // `id` est alors la victime
      const auteur = vues[evenement.auteur ?? (frappe ? dernierAttaquant : id)];
      nature[type](this, evenement, { vue: vues[id], auteur, couleur: auteur?.eclat ?? propre });
      return;
    }
    const parade = vues[id]?.aura ? propre : 0x9fd8ff; // l'éclat d'un contre
    switch (type) {
      case 'coup':
        this.impact(evenement, eclatDe(dernierAttaquant), Boolean(evenement.phenomene) || nature === RAYONNEMENTS);
        this.blesser(evenement, vues[id]);
        if (evenement.foudre) vues[dernierAttaquant]?.electricite?.toucher(evenement, vues[id]);
        nature?.coup?.(this, evenement, { couleur: eclatDe(dernierAttaquant) });
        if (evenement.eclat && !nature) { // un tir explose au contact
          this.feu.poser({ x, y, z: 0.1, taille: 0.45, grossit: 1.9, duree: 0.3, angle: Math.random() * TOUR, opacite: 0.9 });
          this.bouffees(x, y, 1, { vitesse: 1.2, taille: 0.55, duree: 0.6, opacite: 0.4, couleur: SUIE, monte: 1.2, ecart: 0.08 });
        }
        break;
      case 'tir':
        this.lancerTrou(evenement, propre);
        break;
      case 'capture':
        this.capturer(evenement, eclatDe(dernierAttaquant));
        break;
      case 'battement':
        this.eclat(ECLAT.anneau, x, y, { taille: evenement.rayon * 3, grossit: -evenement.rayon * 9, duree: 0.2, couleur: eclatDe(dernierAttaquant), force: 0.3 });
        this.blesser({ x, y, sens: evenement.sens, niveau: 'faible', angle: Math.random() * TOUR }, vues[id]);
        break;
      case 'evaporation':
        this.evaporer(evenement);
        break;
      case 'absorption':
        this.absorber(evenement, vues[id], propre);
        break;
      case 'absorbeActif': {
        const { x: cx, y: cy } = vues[id]?.foyer() ?? { x, y: y + 1 };
        this.eclat(ECLAT.anneau, cx, cy, { taille: 2.2, grossit: -7, duree: 0.24, couleur: propre, force: 0.7 });
        this.eclairer(cx, cy, propre, 6, 0.3);
        this.rendu.onde(cx, cy, 0.3, 2.2, 0.3);
        break;
      }
      // Un palier de charge atteint, un pouvoir de nouveau prêt, ou demandé trop tôt.
      case 'palier': {
        const { x: cx, y: cy } = vues[id]?.foyer() ?? { x, y: y + 1.3 };
        this.eclat(ECLAT.anneau, cx, cy, { taille: 0.5 + evenement.palier * 0.5, grossit: 5, duree: 0.18, couleur: propre, force: 1.4 });
        this.etincelles(cx, cy, 10 + evenement.palier * 8, { couleur: propre, vitesse: 7, braise: false, duree: 0.35, taille: 0.034 });
        this.eclairer(cx, cy, propre, 4 + evenement.palier * 4, 0.2);
        break;
      }
      case 'rechargePrete':
        this.eclat(ECLAT.anneau, x, y, { taille: 1.9, grossit: -6, duree: 0.22, couleur: propre, force: 0.8 });
        this.etincelles(x, y, 8, { couleur: propre, vitesse: 4, vers: Math.PI / 2, ouverture: 3, braise: false, duree: 0.4, taille: 0.03 });
        break;
      case 'rechargeEnCours':
        this.etincelles(x, y + 0.2, 6, { couleur: propre, vitesse: 3, braise: false, duree: 0.25, taille: 0.026 });
        this.bouffees(x, y + 0.2, 1, { vitesse: 0.6, taille: 0.35, duree: 0.6, opacite: 0.3, monte: 1.4 });
        break;
      case 'geste':
        if (evenement.rasant) for (const cote of evenement.miroir ? [1, -1] : [1]) this.secousseSol(x + evenement.sens * 0.7 * cote, y, 0.5);
        if (evenement.onde) this.vague(x, y, evenement.sens, propre);
        break;
      case 'concentration':
        this.eclat(ECLAT.halo, x, y + 0.9, { taille: 3.2, grossit: -5, duree: 0.34, couleur: propre, force: 2.4 });
        this.eclat(ECLAT.anneau, x, y + 0.9, { taille: 3.4, grossit: -9, duree: 0.3, couleur: propre, force: 1.8 });
        this.etincelles(x, y + 0.2, 26, { couleur: propre, vitesse: 8, vers: Math.PI / 2, ouverture: 1.6, gravite: 4 });
        this.eclairer(x, y + 1, propre, 9, 0.35);
        break;
      case 'sprint':
        this.poussiere(x, y, evenement.sens);
        this.lignes(x, y, evenement.sens > 0 ? Math.PI : 0, evenement.lignes ? 6 : 3);
        break;
      case 'roulade':
        this.poussiere(x, y, evenement.sens, 0.7);
        break;
      case 'bouclier':
        vues[id]?.encaisserBouclier();
        this.bouclier(x, y, evenement.perce);
        break;
      case 'brisure':
        this.bouclier(x, y, true);
        this.eclat(ECLAT.felure, x, y, { taille: 3.2, grossit: 3, duree: 0.6, couleur: 0xffb0b8, force: 6 });
        this.eclat(ECLAT.souffle, x, y, { taille: 1, grossit: 13, duree: 0.42, couleur: 0x5fc8ff, force: 2.4 });
        this.etincelles(x, y, 60, { couleur: 0x7fd8ff, vitesse: 14, braise: false, duree: 0.7 });
        this.eclairer(x, y, 0x7fd0ff, 20, 0.4);
        this.rendu.onde(x, y, 0.7, 4, 0.4);
        break;
      case 'saisie':
        this.eclat(ECLAT.anneau, x, y, { taille: 1.7, grossit: -5, duree: 0.2, force: 1.5 });
        break;
      case 'ko':
        this.ejection(x, y, propre);
        break;
      case 'reapparition':
        this.eclat(ECLAT.souffle, x, y, { taille: 0.8, grossit: 7, duree: 0.5, couleur: propre, force: 1.6 });
        this.eclat(ECLAT.halo, x, y, { taille: 4, duree: 0.7, couleur: propre, force: 2 });
        this.etincelles(x, y, 24, { couleur: propre, vitesse: 5, gravite: -2, braise: false, duree: 0.9 });
        this.eclairer(x, y, propre, 10, 0.6);
        break;
      case 'doubleSaut':
        this.eclat(ECLAT.souffle, x, y, { angle: 0, plat: 0.22, taille: 0.5, grossit: 7, duree: 0.24, couleur: propre, force: 1.3 });
        this.bouffees(x, y, 3, { vers: -Math.PI / 2, ouverture: 1.6, vitesse: 3, taille: 0.45, duree: 0.4, opacite: 0.35, couleur: BLANC });
        break;
      case 'saut':
        this.bouffees(x, y + 0.08, 5, { vitesse: 2.6, ouverture: 3, taille: 0.7, duree: 0.5, opacite: 0.8 });
        break;
      case 'atterrissage':
        if (evenement.dur) this.secousseSol(x, y, 1, true);
        else this.bouffees(x, y + 0.08, 8, { vitesse: 3.2, ouverture: 3, taille: 0.75, duree: 0.55, opacite: 0.85 });
        break;
      case 'elan':
        this.lignes(x, y, evenement.vers !== undefined ? evenement.vers + Math.PI : evenement.haut ? -Math.PI / 2 : evenement.sens > 0 ? Math.PI : 0, 9, propre);
        if (evenement.sol) this.poussiere(x, y, evenement.sens, 0.8);
        break;
      case 'freinage':
        this.poussiere(x + evenement.sens * 0.4, y, -evenement.sens, 0.6);
        break;
      case 'rebord':
        this.bouffees(x, y, 4, { vers: -Math.PI / 2, ouverture: 2, vitesse: 1.5, taille: 0.4, duree: 0.5, monte: -0.6 });
        this.gravats(x, y - 0.15, 4, 1.5);
        break;
      case 'esquive':
        vues[id]?.laisserFantome(propre);
        break;
      case 'armure':
        this.eclat(ECLAT.anneau, x, y, { taille: 0.6, grossit: 6, duree: 0.2, couleur: propre, force: 2 });
        this.etincelles(x, y, 14, { couleur: propre, vitesse: 8 });
        this.eclairer(x, y, propre, 5, 0.18);
        break;
      case 'contreActif':
        this.eclat(ECLAT.anneau, x, y + 0.95, { taille: 2.6, grossit: -4, duree: 0.35, couleur: parade, force: 1.6 });
        this.eclat(ECLAT.croix, x + 0.3, y + 1.2, { angle: 0, taille: 1.6, duree: 0.3, couleur: parade, force: 6 });
        break;
      case 'contre':
        if (vues[id]?.aura) { // la vague qui suit fait le reste
          this.eclat(ECLAT.croix, x, y, { angle: 0.4, taille: 2.6, grossit: 3, duree: 0.2, couleur: parade, force: 5 });
          this.eclat(ECLAT.anneau, x, y, { taille: 0.5, grossit: 9, duree: 0.26, couleur: parade, force: 2 });
          this.eclairer(x, y, parade, 8, 0.3);
          break;
        }
        this.eclat(ECLAT.croix, x, y, { angle: 0.4, taille: 4.4, grossit: 7, duree: 0.4, couleur: parade, force: 6 });
        this.eclat(ECLAT.halo, x, y, { taille: 2.6, grossit: 3, duree: 0.32, couleur: parade, force: 1.1 });
        this.eclat(ECLAT.anneau, x, y, { taille: 0.6, grossit: 16, duree: 0.4, couleur: parade, force: 2.4 });
        this.etincelles(x, y, 46, { couleur: parade, vitesse: 15, braise: false, duree: 0.55 });
        this.eclairer(x, y, parade, 13, 0.45);
        this.rendu.onde(x, y, 0.8, 5, 0.45);
        break;
      case 'ultime':
        this.eclat(ECLAT.gerbe, x, y, { taille: 4.6, grossit: 16, duree: 0.34, couleur: propre, force: 3.6, z: -0.5 });
        this.eclat(ECLAT.halo, x, y, { taille: 5, grossit: 7, duree: 0.45, couleur: propre, force: 0.9, z: -0.5 });
        this.eclat(ECLAT.souffle, x, y, { taille: 1, grossit: 20, duree: 0.5, couleur: propre, force: 1.8 });
        this.etincelles(x, y, 80, { couleur: propre, vitesse: 20, duree: 0.7 });
        this.eclairer(x, y, propre, 20, 0.6);
        this.rendu.onde(x, y, 1, 7, 0.55);
        this.rendu.choc(x, y, 0.7);
        this.rendu.retenir(0.8);
        break;
      // L'aura qu'il accumule est aspirée depuis le sol, de plus en plus vive.
      case 'recolte': {
        const part = evenement.force / 20;
        this.eclat(ECLAT.souffle, x, y + 0.06, { angle: 0, plat: 0.2, taille: 4.2, grossit: -9, duree: 0.32, couleur: propre, force: 0.7 + part * 1.4, z: 0 });
        this.bouffees(x, y + 0.1, 3 + part * 3, { vitesse: 1.6, ouverture: 2.6, taille: 0.7, duree: 0.7, opacite: 0.45, monte: 1.8, ecart: 0.7 });
        this.eclairer(x, y + 0.9, propre, 3 + part * 9, 0.36);
        break;
      }
      case 'auraPleine':
        this.eclat(ECLAT.souffle, x, y - 0.9, { angle: 0, plat: 0.22, taille: 0.8, grossit: 20, duree: 0.5, couleur: propre, force: 2, z: 0 });
        this.eclat(ECLAT.gerbe, x, y, { taille: 3.2, grossit: 9, duree: 0.4, couleur: propre, force: 3, z: -0.4 });
        for (const cote of [-1, 1]) this.etincelles(x + cote * 0.7, y - 1, 24, { couleur: propre, vitesse: 13, vers: Math.PI / 2 - cote * 0.35, ouverture: 0.9, gravite: 5, duree: 0.9 });
        this.secousseSol(x, y - 1, 1);
        this.eclairer(x, y, propre, 20, 0.6);
        this.rendu.onde(x, y, 0.8, 5, 0.5);
        break;
      case 'jaugePleine':
      case 'smashFinal': {
        const couleur = type === 'jaugePleine' ? OR : 0xff7ae0;
        this.eclat(ECLAT.anneau, x, y, { taille: 0.8, grossit: 7, duree: 0.45, couleur, force: 2.4 });
        this.eclat(ECLAT.gerbe, x, y, { taille: 3, grossit: 4, duree: 0.4, couleur, force: 5 });
        this.etincelles(x, y, 34, { couleur, vitesse: 9, gravite: 3, duree: 0.8 });
        this.eclairer(x, y, couleur, 14, 0.5);
        break;
      }
      default:
    }
  }

  // Effets continus : esquives, charges rapides, énergie d'une spéciale en charge, jauge pleine.
  suivre(c, vue, images) {
    const { action, esquive } = c;
    if (c.estKO || c.arretImpact > 0) return;
    const enTrajet = (action?.coup.trajet?.vx || action?.coup.trajet?.vy) && !vue.fauteuil && action.image >= action.coup.trajet.debut && action.image < action.coup.trajet.debut + action.coup.trajet.duree;
    const cadence = (n) => images.some((i) => i % n === 0);
    if (((esquive && esquive.image < 20) || (enTrajet && !action.coup.stand && !action.coup.dessin && !vue.faune && !vue.gravitation)) && cadence(4)) vue.laisserFantome(action?.coup.ultime ? OR : vue.eclat);
    const { coup } = action ?? {};
    const enCharge = (coup?.charge || coup?.vise) && action.charge > 0 && action.image < coup.duree.preparation;
    if (enCharge) {
      // Des éclats convergent vers le poing, la lame ou le torse, de plus en plus vite.
      const t = action.charge / CHARGE.max;
      const centre = vue.aura ? { x: c.x, y: c.y + 1.2 } : vue.foyer();
      const rayon = vue.tient?.rayon ?? (vue.electricite ?? vue.phenomenes)?.foyer?.rayon; // de ce qu'il tient devant lui
      if (rayon) for (let i = 0; i < images.length * (1 + t) * this.part; i += 1) this.spirale(centre.x, centre.y, rayon, rayon * 1.4 + 0.5 + t, vue.eclat, 0.26, 5 + t * 5, vue.phenomenes ? 0.6 : 1);
      else for (let i = 0; i < images.length; i += 1) {
        const angle = Math.random() * TOUR;
        const distance = 0.9 + t * 0.9;
        this.eclats.poser({
          x: centre.x + Math.cos(angle) * distance, y: centre.y + Math.sin(angle) * distance, z: 0.3, vx: -Math.cos(angle) * distance * 5.2, vy: -Math.sin(angle) * distance * 5.2,
          duree: 0.19, taille: 0.035 + t * 0.03, file: 0.05, couleur: vue.eclat, force: 5 + t * 6, image: ECLAT.etincelle,
        });
      }
      if (cadence(6)) this.eclairer(centre.x, centre.y, vue.eclat, 1.5 + t * 6, 0.16);
    }
    const frappe = coup && action.image >= coup.duree.preparation && action.image < coup.duree.preparation + coup.duree.active;
    if (frappe && coup.ascendant && !vue.electricite && !vue.phenomenes && !vue.faune && !vue.gravitation) {
      // Coup vers le haut : des filets de lumière montent avec lui.
      const couleur = coup.lame?.couleur ?? coup.frappes?.[0].lame?.couleur ?? vue.eclat;
      this.etincelles(c.x + c.sens * 0.35, c.y + 0.6, 4, { couleur, vitesse: 10, vers: Math.PI / 2, ouverture: 0.7, gravite: 6, duree: 0.35 });
    }
    if (frappe && coup.vrille && cadence(4)) this.eclat(ECLAT.souffle, c.x, c.y + 0.9, { angle: 0, taille: 1.1, grossit: 5, plat: 0.28, duree: 0.28, force: 0.9, z: 0 });
    if (coup?.efface && vue.crayon && action.image > coup.efface[0] - 5 && action.image <= coup.efface[0] + 1) {
      // Des miettes de gomme tombent là où il s'efface.
      const haut = 1.8 * (1 - (action.image - coup.efface[0] + 5) / 6);
      for (let i = 0; i < 7 * this.part; i += 1) {
        this.eclats.poser({
          x: c.x + alea(-0.28, 0.28), y: c.y + Math.max(0.1, haut + alea(-0.2, 0.2)), z: alea(0, 0.4), vx: alea(-2.2, 2.2), vy: alea(-0.5, 2.6), vz: alea(-0.4, 0.8),
          duree: alea(0.35, 0.75), taille: alea(0.022, 0.05), file: 0.012, couleur: vue.eclat, force: alea(2, 5), gravite: 15, frein: 1.6, sol: this.solSous(c.x, c.y) + 0.02, image: ECLAT.etincelle,
        });
      }
    }
    const recolte = coup?.recolte && action.tenue > 0 && action.image < coup.duree.preparation;
    if (recolte || (c.auraPleine && cadence(3))) {
      // Des filets d'aura montent tout autour de lui.
      const part = recolte ? c.jauge / 100 : 0.4;
      for (let i = 0; i < (recolte ? 0.4 + part : 1) * this.part; i += 1) {
        const ecart = alea(-1, 1) * (recolte ? 1.15 : 0.6);
        this.eclats.poser({
          x: c.x + ecart, y: c.y + alea(0, recolte ? 0.3 : 1), z: alea(-0.8, -0.1), vx: -ecart * 0.9, vy: alea(2, 4.5) * (1 + part), duree: alea(0.45, 0.85),
          taille: 0.022 + part * 0.012, file: 0.09, couleur: vue.eclat, force: 3 + part * 3, image: ECLAT.braise,
        });
      }
    }
    if (((c.jauge >= 100 && !c.auraPleine && !vue.gravitation) || c.smashFinal) && cadence(5)) {
      const couleur = c.smashFinal ? 0xff8fe0 : OR;
      this.eclats.poser({ x: c.x + alea(-0.45, 0.45), y: c.y + alea(0, 1.5), z: alea(-0.3, 0.4), vy: alea(1.2, 2.4), vx: alea(-0.3, 0.3), duree: 0.7, taille: 0.05, file: 0.03, couleur, force: 7, image: ECLAT.braise });
    }
  }

  // Combattant projeté à toute vitesse : une traînée d'air et de fumée le suit.
  suivreEjection(c, images) {
    const vitesse = Math.hypot(c.vx, c.vy);
    if (c.estKO || c.etat !== 'touche' || c.arretImpact > 0 || vitesse < 11) return;
    const angle = Math.atan2(c.vy, c.vx);
    for (const image of images) {
      const ecart = ((image % 3) - 1) * 0.35;
      this.eclat(ECLAT.trait, c.x - Math.sin(angle) * ecart, c.y + 0.9 + Math.cos(angle) * ecart, { angle, taille: Math.min(3.4, vitesse * 0.13), plat: 0.05, duree: 0.28, force: 0.8, z: -0.3 });
      if (vitesse > 15) this.bouffees(c.x, c.y + 0.8, 1, { vitesse: 0.8, taille: 1.35, duree: 0.6, opacite: 0.42, couleur: BLANC, monte: 0.2, z: -0.4 });
    }
  }

  // `trous`, `spheres`, `lumieres` : ce qui vole dans l'arène (trous.js, spheres.js, lumiere.js).
  maj(dt, combattants, vues = [], { trous, spheres, lumieres } = {}) {
    const avant = Math.floor(this.heure.value * 60);
    this.heure.value += dt;
    const images = Array.from({ length: Math.floor(this.heure.value * 60) - avant }, (_, i) => avant + i + 1);
    combattants.forEach((c, i) => {
      if (vues[i] && (aEffets(c) || c.smashFinal)) this.suivre(c, vues[i], images);
      if (vues[i]) this.suivreBlessures(c, vues[i], images);
      if (vues[i]?.flammes && vues[i].objet.visible) this.suivreFlammes(vues[i].flammes, images, vues[i].eclat);
      if (vues[i]?.electricite) suivreElectricite(this, c, vues[i], images);
      if (vues[i]?.phenomenes) suivrePhenomenes(this, c, vues[i]);
      if (vues[i]?.marecage) suivreMarecage(this, c, vues[i], images);
      if (vues[i]?.chambre) suivreChambre(this, c, vues[i], images);
      if (vues[i]?.faune) suivreFaune(this, c, vues[i], images);
      if (vues[i]?.gravitation) suivreGravitation(this, c, vues[i], images);
      this.suivreEjection(c, images);
    });
    if (trous) this.suivreTrous(trous.actifs, images);
    if (spheres) suivreSpheres(this, spheres.actives, images);
    if (lumieres) suivreLumieres(this, lumieres.actives, images);

    const { eclair, lieuEclair } = this.lumieres;
    eclair.value.setScalar(0);
    for (const flash of this.flashs) {
      flash.vie += dt;
      const reste = Math.max(0, 1 - flash.vie / flash.duree);
      flash.lumiere.intensity = flash.force * reste * reste;
      if (reste > 0 && flash.lumiere.intensity > eclair.value.r + eclair.value.g + eclair.value.b) {
        lieuEclair.value.copy(flash.lumiere.position);
        eclair.value.copy(flash.lumiere.color).multiplyScalar(flash.lumiere.intensity * 0.3);
      }
    }
    this.majZones(combattants);
  }

  detruire() {
    for (const couche of this.couches) couche.detruire();
  }

  majZones(combattants) {
    for (const maille of this.zones) {
      this.scene.remove(maille);
      maille.geometry.dispose();
      maille.material.dispose();
    }
    this.zones = [];
    if (!this.zonesVisibles) return;

    const filaire = (geometrie, couleur, x, y, angle = 0) => {
      const materiau = new THREE.MeshBasicMaterial({ color: couleur, wireframe: true, depthTest: false });
      const maille = new THREE.Mesh(geometrie, materiau);
      maille.position.set(x, y, 0);
      maille.rotation.z = angle;
      this.scene.add(maille);
      this.zones.push(maille);
    };
    const PARTIES = { poignee: 0xb06cff, lame: 0xff3355, pointe: 0x4de8ff };
    for (const c of combattants) {
      if (c.estKO) continue;
      const capsule = new THREE.CapsuleGeometry(CORPS.rayon, Math.max(0, c.hauteur - 2 * CORPS.rayon), 3, 8);
      filaire(capsule, c.intangible ? 0x4d7dff : 0x55ff88, c.x + c.decalage, c.y + c.hauteur / 2);
      for (const zone of zonesActives(c)) {
        if (zone.x2 === undefined) {
          filaire(new THREE.SphereGeometry(zone.rayon, 10, 8), 0xff3355, zone.x, zone.y);
          continue;
        }
        const longueur = Math.hypot(zone.x2 - zone.x, zone.y2 - zone.y);
        const angle = Math.atan2(zone.y2 - zone.y, zone.x2 - zone.x) - Math.PI / 2;
        filaire(new THREE.CapsuleGeometry(zone.rayon, longueur, 2, 6), PARTIES[zone.detail.partie] ?? PARTIES.lame, (zone.x + zone.x2) / 2, (zone.y + zone.y2) / 2, angle);
      }
    }
  }
}
