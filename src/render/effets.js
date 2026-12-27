// Particules, éclairs d'impact, images rémanentes et affichage des zones (touche H).
import * as THREE from 'three';
import { CHARGE, CORPS } from '../data/config.js';
import { zonesActives } from '../sim/combat.js';

const BLANC = 0xffffff;
const OR = 0xffc21c;
const GLACE = 0x8fe9ff;
const TOUR = Math.PI * 2;

// Impacts des personnages à effets détaillés, du plus faible au plus fort.
const IMPACTS = {
  faible: { taille: 0.42, branches: 6, creux: 0.45, bord: 0xdfe6ff, traits: 5, vitesse: 7, duree: 0.13 },
  moyen: { taille: 0.68, branches: 8, creux: 0.42, bord: 0xffd34d, traits: 9, vitesse: 10, duree: 0.17, anneau: 5 },
  fort: { taille: 1.05, branches: 10, creux: 0.4, bord: 0xff8a2a, traits: 15, vitesse: 14, duree: 0.24, anneau: 10, onde: true, debris: 10 },
  ko: { taille: 1.7, branches: 14, creux: 0.36, bord: OR, traits: 30, vitesse: 19, duree: 0.4, anneau: 16, onde: true, debris: 24 },
  // Bout de l'épée : éclat fin et froid.
  pointe: { taille: 0.95, branches: 4, creux: 0.13, bord: 0x5fd4ff, traits: 13, vitesse: 13, duree: 0.24, anneau: 7, croise: true, cristaux: true },
  meteore: { taille: 1.15, branches: 4, creux: 0.15, bord: 0xff4d9a, traits: 16, vitesse: 15, duree: 0.28, anneau: 10, onde: true, croise: true, versLeBas: true },
};

function etoile(branches, creux) {
  const points = Array.from({ length: branches * 2 }, (_, i) => {
    const angle = (i / (branches * 2)) * TOUR;
    // Branches de longueurs inégales : l'éclat paraît dessiné à la main.
    const rayon = i % 2 ? creux : 0.8 + 0.2 * ((i * 7) % 3 === 0 ? 1 : 0.4);
    return new THREE.Vector2(Math.cos(angle) * rayon, Math.sin(angle) * rayon);
  });
  return new THREE.ShapeGeometry(new THREE.Shape(points));
}

export class Effets {
  constructor(scene) {
    this.scene = scene;
    this.elements = []; // { maille, vie, duree, vx, vy, grossit }
    this.cube = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.nuage = new THREE.IcosahedronGeometry(1, 1);
    this.anneau = new THREE.RingGeometry(0.7, 1, 32);
    this.cercle = new THREE.RingGeometry(0.9, 1, 48);
    this.disque = new THREE.CircleGeometry(1, 40);
    this.trait = new THREE.ShapeGeometry(new THREE.Shape([[-0.5, 0], [0.2, 0.5], [0.5, 0], [0.2, -0.5]].map(([x, y]) => new THREE.Vector2(x, y))));
    this.etoiles = new Map(Object.entries(IMPACTS).map(([nom, i]) => [nom, etoile(i.branches, i.creux)]));
    this.zonesVisibles = false;
    this.zones = [];
    this.temps = 0;
  }

  // `sx`, `sy` : proportions ; `angle` : rotation ; `additif` : lumière plutôt que matière.
  ajouter(geometrie, couleur, x, y, z, options = {}) {
    const materiau = new THREE.MeshBasicMaterial({
      color: couleur, transparent: true, depthWrite: false, side: options.angle === undefined ? THREE.FrontSide : THREE.DoubleSide,
      blending: options.additif ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const maille = new THREE.Mesh(geometrie, materiau);
    maille.position.set(x, y, z);
    if (options.angle) maille.rotation.z = options.angle;
    this.deposer(maille, options);
  }

  deposer(maille, options) {
    this.scene.add(maille);
    const element = { maille, vie: 0, vx: 0, vy: 0, gravite: 0, grossit: 0, taille: 1, sx: 1, sy: 1, ...options };
    this.elements.push(element);
    this.mettreEchelle(element);
    return element;
  }

  mettreEchelle({ maille, taille, sx, sy }) {
    maille.scale.set(taille * sx, taille * sy, taille);
  }

  gerbe(x, y, nombre, couleur, vitesse, angleCentral = 0, ouverture = Math.PI * 2) {
    for (let i = 0; i < nombre; i += 1) {
      const angle = angleCentral + (Math.random() - 0.5) * ouverture;
      const v = vitesse * (0.4 + Math.random() * 0.6);
      this.ajouter(this.cube, couleur, x, y, 0.3 + Math.random() * 0.4, {
        duree: 0.25 + Math.random() * 0.3,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        gravite: 14,
      });
    }
  }

  // Traits fins alignés sur leur déplacement.
  traits(x, y, nombre, couleur, vitesse, angleCentral = 0, ouverture = TOUR, { longueur = 0.55, epaisseur = 0.07, duree = 0.2, depart = 0.2 } = {}) {
    for (let i = 0; i < nombre; i += 1) {
      const angle = angleCentral + (ouverture === TOUR ? (i + Math.random() * 0.7) / nombre : Math.random() - 0.5) * ouverture;
      const v = vitesse * (0.5 + Math.random() * 0.5);
      this.ajouter(this.trait, couleur, x + Math.cos(angle) * depart, y + Math.sin(angle) * depart, 0.85, {
        angle, duree: duree * (0.7 + Math.random() * 0.6), vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, frein: 6,
        sx: longueur * (0.6 + Math.random() * 0.8), sy: epaisseur, amincit: true,
      });
    }
  }

  // Bouffées de poussière soulevées derrière le coureur.
  poussiere(x, y, sens, echelle = 1) {
    for (let i = 0; i < 14; i += 1) {
      const t = i / 14;
      this.ajouter(this.nuage, i % 3 ? 0xe8d8b8 : 0xbfa985, x - sens * (0.1 + t * 0.9), y + 0.1 + Math.random() * 0.25,
        (Math.random() - 0.5) * 1.2, {
          duree: 0.35 + Math.random() * 0.35,
          taille: (0.2 + Math.random() * 0.28) * echelle,
          grossit: 0.6,
          opacite: 0.85,
          vx: -sens * (1 + Math.random() * 3.5),
          vy: 0.4 + Math.random() * 1.8,
          gravite: 2,
        });
    }
  }

  // Couronne de poussière au ras du sol : réception brutale, plaquage.
  couronne(x, y, echelle = 1) {
    for (let i = 0; i < 16; i += 1) {
      const sens = i % 2 ? 1 : -1;
      this.ajouter(this.nuage, i % 3 ? 0xe8d8b8 : 0xbfa985, x + sens * Math.random() * 0.4, y + 0.08, (Math.random() - 0.5) * 1.4, {
        duree: 0.4 + Math.random() * 0.3, taille: (0.16 + Math.random() * 0.2) * echelle, grossit: 0.7, opacite: 0.85,
        vx: sens * (2 + Math.random() * 5) * echelle, vy: 0.4 + Math.random() * 1.2, gravite: 2, frein: 3,
      });
    }
    this.ajouter(this.cercle, 0xf4e6c8, x, y + 0.06, 0, { angle: 0, duree: 0.3, taille: 0.5 * echelle, grossit: 7, sy: 0.18, opacite: 0.8 });
  }

  impactSimple({ x, y, force, sens }) {
    const taille = 0.35 + force * 0.03;
    this.ajouter(this.disque, 0xffffff, x, y, 0.8, { duree: 0.1, taille, grossit: 3 });
    this.ajouter(this.anneau, 0xffd34d, x, y, 0.75, { duree: 0.25, taille: taille * 0.8, grossit: 8 });
    this.gerbe(x, y, 8 + Math.round(force), 0xffb13b, 5 + force * 0.4, sens > 0 ? 0.6 : Math.PI - 0.6, 2);
  }

  impact(evenement) {
    const { x, y, sens, niveau, critique, echelle = 1, angle: vers = sens > 0 ? 0.6 : Math.PI - 0.6 } = evenement;
    const i = { ...IMPACTS[niveau] };
    i.taille *= echelle;
    const bord = evenement.couleur ?? i.bord;
    const angle = i.croise ? 0.2 + Math.random() * 0.4 : Math.random() * TOUR;
    const forme = this.etoiles.get(niveau);
    this.ajouter(forme, bord, x, y, 0.8, { angle, duree: i.duree, taille: i.taille, grossit: i.taille * 2 });
    this.ajouter(forme, BLANC, x, y, 0.82, { angle, duree: i.duree * 0.8, taille: i.taille * 0.62, grossit: i.taille });
    if (i.croise) {
      // Deuxième étoile tournée d'un huitième de tour, et longs reflets.
      this.ajouter(forme, i.bord, x, y, 0.79, { angle: angle + Math.PI / 4, duree: i.duree, taille: i.taille * 0.6, grossit: 1 });
      for (const a of [angle, angle + Math.PI / 2]) {
        this.ajouter(this.trait, BLANC, x, y, 0.84, { angle: a, duree: i.duree * 0.9, sx: i.taille * 3, sy: 0.07, amincit: true });
      }
    }
    if (i.anneau) this.ajouter(this.cercle, bord, x, y, 0.78, { duree: 0.28, taille: i.taille * 0.5, grossit: i.anneau });
    if (i.onde) this.ajouter(this.anneau, BLANC, x, y, 0.77, { duree: 0.22, taille: i.taille * 0.35, grossit: i.anneau * 0.7, opacite: 0.75 });
    this.traits(x, y, i.traits, bord, i.vitesse, i.versLeBas ? -Math.PI / 2 : 0, i.versLeBas ? 1.6 : TOUR, { longueur: 0.4 + i.taille * 0.35, duree: i.duree });
    // Des éclats partent avec la cible.
    if (i.anneau) this.traits(x, y, 6, BLANC, i.vitesse * 1.5, vers, 0.8, { longueur: 0.7, duree: i.duree });
    if (i.debris) this.gerbe(x, y, Math.round(i.debris * echelle), bord, i.vitesse * 0.7, vers, 1.8);
    if (i.cristaux) this.gerbe(x, y, 7, GLACE, 6);
    else if (evenement.partie) this.gerbe(x, y, 5, 0xfff0b8, 8, vers, 2.6); // étincelles du métal
    if (critique) this.entaille(x, y);
    if (evenement.plaquage) this.couronne(x, evenement.y - 1, 1.1);
  }

  // Grande balafre lumineuse en travers de l'écran.
  entaille(x, y) {
    for (const [angle, retard] of [[0.62, 0], [-0.5, 0.02]]) {
      this.ajouter(this.trait, 0x5fd4ff, x, y, 1, { angle, duree: 0.55 + retard, sx: 13, sy: 0.55, amincit: true, additif: true });
      this.ajouter(this.trait, BLANC, x, y, 1.02, { angle, duree: 0.5 + retard, sx: 12, sy: 0.22, amincit: true });
    }
  }

  // Fêlures autour du bouclier.
  felures(x, y, nombre) {
    for (let i = 0; i < nombre; i += 1) {
      let angle = (i / nombre) * TOUR + Math.random() * 0.5;
      let px = x;
      let py = y;
      for (let j = 0; j < 3; j += 1) {
        const pas = 0.28 + Math.random() * 0.2;
        angle += (Math.random() - 0.5) * 1.3;
        const [dx, dy] = [Math.cos(angle) * pas, Math.sin(angle) * pas];
        this.ajouter(this.trait, BLANC, px + dx / 2, py + dy / 2, 1.2, { angle, duree: 0.42, sx: pas * 1.25, sy: 0.055 });
        px += dx;
        py += dy;
      }
    }
  }

  reagir(evenement, vues = []) {
    const { type, x, y, id } = evenement;
    if (type === 'coup') {
      if (evenement.simple || !IMPACTS[evenement.niveau]) this.impactSimple(evenement);
      else this.impact(evenement);
    } else if (type === 'geste') {
      if (evenement.rasant) this.couronne(x + evenement.sens * 0.7, y, 0.5);
    } else if (type === 'concentration') {
      const [vif, doux] = vues[id]?.poignet ? [GLACE, BLANC] : [OR, 0xfff1b0];
      this.ajouter(this.disque, vif, x, y + 0.9, 0.4, { duree: 0.35, taille: 1.3, grossit: -2, additif: true, opacite: 0.7 });
      this.ajouter(this.cercle, doux, x, y + 0.9, 0.6, { duree: 0.3, taille: 1.7, grossit: -4 });
      this.gerbe(x, y + 0.3, 16, vif, 7, Math.PI / 2, 2.2);
    } else if (type === 'sprint') {
      this.poussiere(x, y, evenement.sens);
      if (evenement.lignes) this.lignes(x, y, evenement.sens > 0 ? Math.PI : 0, 6);
    } else if (type === 'roulade') {
      this.poussiere(x, y, evenement.sens, 0.55);
    } else if (type === 'bouclier') {
      this.ajouter(this.anneau, 0x3cc8ff, x, y, 0.9, { duree: 0.25, taille: 0.4, grossit: 5 });
      this.gerbe(x, y, 6, 0x8ff0ff, 6);
      if (evenement.perce) {
        this.felures(x, y, 6);
        this.traits(x, y, 10, 0xffe08a, 11);
      }
    } else if (type === 'brisure') {
      this.ajouter(this.anneau, 0xff4d5e, x, y, 0.9, { duree: 0.5, taille: 0.8, grossit: 9 });
      this.gerbe(x, y, 30, 0x3cc8ff, 12);
      this.felures(x, y, 9);
    } else if (type === 'saisie') {
      this.ajouter(this.anneau, 0xffffff, x, y, 0.9, { duree: 0.2, taille: 0.7, grossit: -2 });
    } else if (type === 'ko') {
      const cx = THREE.MathUtils.clamp(x, -15, 15);
      const cy = THREE.MathUtils.clamp(y, -7, 11);
      this.ajouter(this.anneau, 0xff5d73, cx, cy, 1, { duree: 0.6, taille: 1, grossit: 12 });
      this.gerbe(cx, cy, 45, 0xff5d73, 18);
    } else if (type === 'reapparition') {
      this.ajouter(this.anneau, 0x8ff0ff, x, y, 0.5, { duree: 0.5, taille: 0.5, grossit: 4 });
    } else if (type === 'doubleSaut') {
      this.gerbe(x, y, 8, 0x8ff0ff, 4, -Math.PI / 2, 2.4);
    } else if (type === 'atterrissage') {
      if (evenement.dur) this.couronne(x, y);
      else this.gerbe(x, y + 0.05, 6, 0xd9dcef, 3, Math.PI / 2, 2.8);
    } else if (type === 'elan') {
      // Lignes de vitesse derrière le personnage, poussière s'il est au sol.
      this.lignes(x, y, evenement.haut ? -Math.PI / 2 : evenement.sens > 0 ? Math.PI : 0, 9);
      if (evenement.sol) this.poussiere(x, y, evenement.sens, 0.7);
    } else if (type === 'freinage') {
      this.poussiere(x + evenement.sens * 0.4, y, -evenement.sens, 0.5);
    } else if (type === 'rebord') {
      this.gerbe(x, y, 6, 0xd9dcef, 3, -Math.PI / 2, 2.6);
    } else if (type === 'esquive') {
      this.remanence(vues[id], GLACE);
    } else if (type === 'armure') {
      this.ajouter(this.cercle, BLANC, x, y, 0.9, { duree: 0.2, taille: 0.5, grossit: 4 });
      this.traits(x, y, 6, BLANC, 6);
    } else if (type === 'contreActif') {
      this.ajouter(this.cercle, 0x6fb8ff, x, y + 0.95, 0.6, { duree: 0.35, taille: 1.3, grossit: -1.6 });
    } else if (type === 'contre') {
      this.ajouter(this.disque, 0x9fd8ff, x, y, 0.7, { duree: 0.3, taille: 1.6, grossit: 5, additif: true, opacite: 0.8 });
      this.ajouter(this.etoiles.get('pointe'), BLANC, x, y, 0.9, { angle: 0.4, duree: 0.35, taille: 1.5, grossit: 4 });
      this.ajouter(this.cercle, 0x6fb8ff, x, y, 0.8, { duree: 0.4, taille: 0.6, grossit: 13 });
      this.traits(x, y, 16, 0xbfe6ff, 13);
    } else if (type === 'ultime') {
      this.ajouter(this.disque, BLANC, x, y, 0.7, { duree: 0.3, taille: 1.2, grossit: 14, additif: true });
      this.traits(x, y, 26, OR, 20, 0, TOUR, { longueur: 1.4, epaisseur: 0.1, duree: 0.35, depart: 0.8 });
    } else if (type === 'jaugePleine' || type === 'smashFinal') {
      const couleurs = type === 'jaugePleine' ? [OR, 0xfff1b0] : [0xff5fd0, 0x5fe8ff];
      this.ajouter(this.cercle, couleurs[0], x, y, 0.8, { duree: 0.5, taille: 0.6, grossit: 6 });
      this.ajouter(this.cercle, couleurs[1], x, y, 0.8, { duree: 0.7, taille: 0.3, grossit: 4 });
      this.traits(x, y, 18, couleurs[0], 9, 0, TOUR, { duree: 0.35 });
    }
  }

  // Lignes de vitesse derrière le corps ; `angle` : la direction d'où il vient.
  lignes(x, y, angle, nombre) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let i = 0; i < nombre; i += 1) {
      const recul = Math.random() * 0.5;
      const dx = cos * recul + (Math.random() - 0.5) * 0.9 * Math.abs(sin);
      const dy = Math.abs(sin) > 0.5 ? Math.random() * 0.6 : 0.2 + Math.random() * 1.5;
      this.ajouter(this.trait, i % 3 ? BLANC : GLACE, x + dx, y + dy, 0.4, {
        angle, duree: 0.18 + Math.random() * 0.14, sx: 1 + Math.random() * 1.1, sy: 0.055, amincit: true, opacite: 0.85, vx: cos * 3, vy: sin * 3,
      });
    }
  }

  // Image rémanente : la silhouette reste un instant sur place.
  remanence(vue, couleur) {
    if (!vue || this.elements.filter((e) => e.fantome).length >= 4) return;
    const maille = vue.fantome(couleur);
    maille.position.z = -0.3;
    this.deposer(maille, { duree: 0.28, opacite: 0.42, fantome: true });
  }

  // Effets continus : esquives, charges rapides, énergie d'une spéciale en charge, jauge pleine.
  suivre(c, vue, images) {
    const { action, esquive } = c;
    if (c.estKO || c.arretImpact > 0) return;
    const enTrajet = action?.coup.trajet && action.image >= action.coup.trajet.debut && action.image < action.coup.trajet.debut + action.coup.trajet.duree;
    const cadence = (n) => images.some((i) => i % n === 0);
    if ((esquive && esquive.image < 20) || enTrajet) {
      if (cadence(4)) this.remanence(vue, action?.coup.ultime ? OR : esquive ? GLACE : BLANC);
    }
    const { coup } = action ?? {};
    const enCharge = coup?.charge && action.charge > 0 && action.image < coup.duree.preparation;
    if (enCharge && cadence(3)) {
      // Des éclats convergent vers le poing ou la lame.
      const t = action.charge / CHARGE.max;
      const centre = vue.halo.getWorldPosition(new THREE.Vector3());
      const angle = Math.random() * TOUR;
      const distance = 0.7 + t * 0.6;
      this.ajouter(this.trait, vue.poignet ? GLACE : 0xff9a3c, centre.x + Math.cos(angle) * distance, centre.y + Math.sin(angle) * distance, 0.6, {
        angle, duree: 0.18, sx: 0.3 + t * 0.5, sy: 0.06, vx: -Math.cos(angle) * distance * 5, vy: -Math.sin(angle) * distance * 5,
      });
    }
    const frappe = coup && action.image >= coup.duree.preparation && action.image < coup.duree.preparation + coup.duree.active;
    if (frappe && coup.ascendant) {
      // Coup vers le haut : des filets de lumière montent avec lui.
      for (let i = 0; i < 2; i += 1) {
        this.ajouter(this.trait, i ? BLANC : coup.lame?.couleur ?? coup.frappes?.[0].lame?.couleur ?? (vue.poignet ? GLACE : 0xffe08a),
          c.x + c.sens * 0.35 + (Math.random() - 0.5) * 1.1, c.y + 0.4 + Math.random() * 1.6, 0.5, {
            angle: Math.PI / 2, duree: 0.25 + Math.random() * 0.2, sx: 0.35 + Math.random() * 0.3, sy: 0.05, vy: 5 + Math.random() * 5, frein: 3, amincit: true,
          });
      }
    }
    if (frappe && coup.vrille && cadence(4)) {
      this.ajouter(this.cercle, BLANC, c.x, c.y + 0.9, 0.3, { angle: 0, duree: 0.28, taille: 0.55, grossit: 3, sy: 0.28, opacite: 0.8 });
    }
    if ((c.jauge >= 100 || c.smashFinal) && cadence(7)) {
      this.ajouter(this.cube, c.smashFinal ? 0xff8fe0 : OR, c.x + (Math.random() - 0.5) * 0.9, c.y + Math.random() * 1.5, 0.5, { duree: 0.5, taille: 0.6, grossit: -0.8, vy: 1.6 });
    }
  }

  // Combattant projeté à toute vitesse : une traînée le suit.
  suivreEjection(c, images) {
    const vitesse = Math.hypot(c.vx, c.vy);
    if (c.estKO || c.etat !== 'touche' || c.arretImpact > 0 || vitesse < 11) return;
    const angle = Math.atan2(c.vy, c.vx);
    for (const image of images) {
      const ecart = ((image % 3) - 1) * 0.35;
      this.ajouter(this.trait, image % 2 ? BLANC : 0xffe9b8, c.x - Math.sin(angle) * ecart, c.y + 0.9 + Math.cos(angle) * ecart, -0.2, {
        angle: angle + Math.PI, duree: 0.3, sx: Math.min(2.2, vitesse * 0.09), sy: 0.1, amincit: true, opacite: 0.55,
      });
      if (vitesse > 17 && image % 3 === 0) this.ajouter(this.nuage, 0xf0ecff, c.x, c.y + 0.8, -0.4, { duree: 0.4, taille: 0.2, grossit: 0.9, opacite: 0.6 });
    }
  }

  maj(dt, combattants, vues = []) {
    const avant = Math.floor(this.temps * 60);
    this.temps += dt;
    const images = Array.from({ length: Math.floor(this.temps * 60) - avant }, (_, i) => avant + i + 1);
    combattants.forEach((c, i) => {
      if (vues[i] && c.moveset.effets) this.suivre(c, vues[i], images);
      if (combattants[c.dernierAttaquant]?.moveset.effets) this.suivreEjection(c, images);
    });

    this.elements = this.elements.filter((e) => {
      e.vie += dt;
      if (e.vie >= e.duree) {
        this.scene.remove(e.maille);
        e.maille.material.dispose();
        return false;
      }
      e.vy -= e.gravite * dt;
      if (e.frein) {
        e.vx *= Math.exp(-e.frein * dt);
        e.vy *= Math.exp(-e.frein * dt);
      }
      e.maille.position.x += e.vx * dt;
      e.maille.position.y += e.vy * dt;
      const reste = 1 - e.vie / e.duree;
      if (e.grossit || e.amincit) {
        e.taille = Math.max(0.001, e.taille + e.grossit * dt);
        this.mettreEchelle(e.amincit ? { ...e, sy: e.sy * reste } : e);
      }
      e.maille.material.opacity = (e.opacite ?? 1) * reste;
      return true;
    });
    this.majZones(combattants);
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
        filaire(new THREE.CapsuleGeometry(zone.rayon, longueur, 2, 6), PARTIES[zone.detail.partie], (zone.x + zone.x2) / 2, (zone.y + zone.y2) / 2, angle);
      }
    }
  }
}
