// Apparence « stickman ». Pour passer à des modèles 3D, écrivez une classe avec la même
// interface : `objet` (Object3D), `maj(combattant, alpha, dt)` et `flash()`.
import * as THREE from 'three';
import { ANIMATIONS } from '../data/animations.js';
import { ARTICULATIONS, Ressort, poseDe, portion, groupement } from './mouvement.js';
import { ROULADE } from '../data/config.js';
import { Ruban } from './ruban.js';

const DEG = Math.PI / 180;
const HAUTEUR_BASSIN = 0.84;
const FACE_DROITE = -0.35;
const FACE_GAUCHE = -Math.PI + 0.35; // on pivote en passant face à la caméra
const MAILLONS = 9;

// Trois teintes franches, façon dessin animé.
function degradeToon() {
  const texture = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
  texture.needsUpdate = true;
  return texture;
}

// Contour sombre : la même forme, retournée et gonflée le long de ses normales.
function materiauContour() {
  const materiau = new THREE.MeshBasicMaterial({ color: 0x1a1030, side: THREE.BackSide });
  materiau.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normalize(normal) * 0.026;');
  };
  return materiau;
}

export class StickmanVue {
  constructor({ couleur, accent, cible = false }) {
    this.objet = new THREE.Group();
    this.rotation = new THREE.Group(); // orientation, écrasement et étirement
    this.objet.add(this.rotation);
    this.flashRestant = 0;
    this.ressorts = null;
    this.orientation = new Ressort(FACE_DROITE);
    this.etirement = new Ressort(1);
    this.temps = 0;
    this.etaitAuSol = true;
    this.sauts = 2;
    this.salto = 0; // salto du double saut, de 0 à 1

    const gradientMap = degradeToon();
    const toon = (color) => new THREE.MeshToonMaterial({ color, gradientMap });
    this.corps = toon(couleur);
    this.detail = toon(accent);
    this.blanc = toon(0xffffff);
    this.noir = toon(0x1a1030);
    const contour = materiauContour();

    const forme = (geometrie, materiau, parent, x = 0, y = 0, z = 0, avecContour = true) => {
      const maille = new THREE.Mesh(geometrie, materiau);
      maille.position.set(x, y, z);
      maille.castShadow = true;
      if (avecContour) maille.add(new THREE.Mesh(geometrie, contour));
      parent.add(maille);
      return maille;
    };
    const bille = (rayon, materiau, parent, x, y, z) => forme(new THREE.SphereGeometry(rayon, 20, 16), materiau, parent, x, y, z);
    const groupe = (parent, x = 0, y = 0, z = 0) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };

    // Membre en deux segments qui s'affinent, avec une articulation ronde.
    const membre = (parent, position, longueurs, [r1, r2, r3]) => {
      const haut = groupe(parent, ...position);
      const bas = groupe(haut, 0, -longueurs[0], 0);
      bille(r1, this.corps, haut);
      forme(new THREE.CylinderGeometry(r1, r2, longueurs[0], 14, 1, true), this.corps, haut, 0, -longueurs[0] / 2, 0);
      bille(r2, this.corps, bas);
      forme(new THREE.CylinderGeometry(r2, r3, longueurs[1], 14, 1, true), this.corps, bas, 0, -longueurs[1] / 2, 0);
      const bout = groupe(bas, 0, -longueurs[1], 0);
      return [haut, bas, bout];
    };

    this.pivot = groupe(this.rotation, 0, HAUTEUR_BASSIN, 0); // centre du corps, pour les saltos
    this.bassin = groupe(this.pivot);
    bille(0.14, this.detail, this.bassin).scale.set(0.95, 0.8, 1.05);

    // Buste en deux parties pour que le dos se courbe.
    this.buste = groupe(this.bassin);
    forme(new THREE.CylinderGeometry(0.13, 0.11, 0.27, 16), this.corps, this.buste, 0, 0.14, 0);
    this.torse = groupe(this.buste, 0, 0.26, 0);
    const profil = [[0.001, -0.05], [0.12, -0.02], [0.155, 0.1], [0.19, 0.22], [0.17, 0.3], [0.09, 0.35], [0.001, 0.36]];
    forme(new THREE.LatheGeometry(profil.map(([x, y]) => new THREE.Vector2(x, y)), 24), this.corps, this.torse).scale.set(0.82, 1, 1.05);
    forme(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 10), this.corps, this.torse, 0, 0.38, 0);

    // Grosse tête expressive.
    this.tete = groupe(this.torse, 0, 0.4, 0);
    bille(0.27, this.corps, this.tete, 0, 0.23, 0);
    this.yeux = [-0.1, 0.1].map((z) => {
      const oeil = groupe(this.tete, 0.235, 0.24, z);
      bille(0.065, this.blanc, oeil).scale.set(0.6, 1.25, 1);
      bille(0.033, this.noir, oeil, 0.035, 0, 0);
      return oeil;
    });
    const bandeau = forme(new THREE.TorusGeometry(0.262, 0.035, 8, 32), this.detail, this.tete, -0.005, 0.355, 0);
    bandeau.rotation.x = Math.PI / 2;
    bandeau.scale.setScalar(0.93);
    this.meche = groupe(this.tete, -0.02, 0.47, 0);
    forme(new THREE.ConeGeometry(0.07, 0.22, 10), this.corps, this.meche, 0, 0.08, 0);

    if (cible) {
      for (const [rayon, z, materiau] of [[0.15, 0.2, this.detail], [0.095, 0.205, this.blanc], [0.042, 0.21, this.detail]]) {
        forme(new THREE.CircleGeometry(rayon, 24), materiau, this.torse, 0.02, 0.14, z, false);
      }
    }

    this.extremites = {};
    for (const [cote, z] of [['G', -1], ['D', 1]]) {
      const [epaule, coude, main] = membre(this.torse, [0, 0.24, z * 0.21], [0.32, 0.32], [0.075, 0.058, 0.048]);
      bille(0.115, this.detail, main, 0, -0.02, 0).scale.set(1.05, 1.1, 0.9);
      bille(0.045, this.detail, main, 0.085, 0.015, 0);
      forme(new THREE.CylinderGeometry(0.075, 0.062, 0.07, 12), this.blanc, main, 0, 0.075, 0);
      const [hanche, genou, pied] = membre(this.bassin, [0, -0.02, z * 0.1], [0.39, 0.39], [0.095, 0.072, 0.058]);
      const chaussure = forme(new THREE.CapsuleGeometry(0.082, 0.14, 6, 14), this.detail, pied, 0.065, 0.015, 0);
      chaussure.rotation.z = Math.PI / 2;
      chaussure.scale.set(0.9, 1, 1.05);
      forme(new THREE.CylinderGeometry(0.078, 0.078, 0.06, 12), this.blanc, pied, 0, 0.085, 0);
      Object.assign(this, { [`epaule${cote}`]: epaule, [`coude${cote}`]: coude, [`hanche${cote}`]: hanche, [`genou${cote}`]: genou });
      this.extremites[`gant${cote}`] = main;
      this.extremites[`botte${cote}`] = pied;
    }

    // Écharpe (sauf le mannequin) et traînée des coups.
    if (!cible) {
      forme(new THREE.TorusGeometry(0.095, 0.045, 8, 20), this.detail, this.torse, 0, 0.36, 0).rotation.x = Math.PI / 2;
      this.echarpe = new Ruban(MAILLONS, accent);
      this.objet.add(this.echarpe.maille);
      this.maillons = null;
    }
    this.trainee = new Ruban(10, 0xffffff, 0.55);
    this.trace = [];
    this.objet.add(this.trainee.maille);

    this.bulle = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 32, 24),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.bulle.position.y = 0.95;
    this.objet.add(this.bulle);
    this.point = new THREE.Vector3();
  }

  flash() {
    this.flashRestant = 8;
  }

  maj(c, alpha, dt = 1 / 60) {
    this.objet.visible = !c.estKO && !(c.invincibilite > 0 && Math.floor(c.invincibilite / 5) % 2 === 1);
    this.objet.position.set(
      c.xPrecedent + (c.x - c.xPrecedent) * alpha,
      c.yPrecedent + (c.y - c.yPrecedent) * alpha,
      0,
    );
    // Pendant l'arrêt à l'impact, le corps se fige avec le jeu.
    const h = c.arretImpact > 0 ? 0 : Math.min(dt, 0.05);
    this.temps += h;
    this.majSecousses(c, h);
    this.majPose(c, h);
    this.majVisage(c);
    this.objet.updateMatrixWorld(true);
    this.majEcharpe(c, h);
    this.majTrainee(c, h);
  }

  // Écrasement à l'atterrissage, étirement au saut, salto du double saut.
  majSecousses(c, h) {
    const auSol = Boolean(c.sol);
    if (auSol && !this.etaitAuSol) this.etirement.vitesse -= 4.5;
    if (!auSol && this.etaitAuSol && c.vy > 0) this.etirement.vitesse += 3.5;
    if (!auSol && c.sautsRestants < this.sauts && !this.etaitAuSol) this.salto = 0.001;
    this.etaitAuSol = auSol;
    this.sauts = c.sautsRestants;

    if (this.salto > 0) this.salto += h / 0.38;
    if (this.salto >= 1 || auSol || c.action || c.etat === 'touche' || c.etat === 'tenu') this.salto = 0;

    const e = THREE.MathUtils.clamp(this.etirement.suivre(1, 22, h, 0.45), 0.75, 1.22);
    this.rotation.scale.set(1 / Math.sqrt(e), e, 1 / Math.sqrt(e));
  }

  majPose(c, h) {
    const voulue = poseDe(c);
    const attaque = c.etat === 'attaque' && c.attaqueEnCours;
    const image = c.action?.image ?? 0;
    const frappe = attaque && image >= attaque.duree.preparation && image < attaque.duree.preparation + attaque.duree.active;
    const raideur = attaque || c.etat === 'roulade' ? 45 : c.etat === 'touche' ? 38 : c.etat === 'course' || c.etat === 'sprint' ? 34 : 22;

    this.ressorts ??= Object.fromEntries(ARTICULATIONS.map((cle) => [cle, new Ressort(voulue[cle] ?? 0)]));
    const p = {};
    for (const cle of ARTICULATIONS) {
      const ressort = this.ressorts[cle];
      const cible = voulue[cle] ?? 0;
      if (h === 0) p[cle] = ressort.valeur;
      // Au moment de l'impact le geste est net ; le reste du temps il a de l'inertie.
      else p[cle] = frappe ? ressort.fixer(ressort.valeur + (cible - ressort.valeur) * 0.8, h) : ressort.suivre(cible, raideur, h);
    }

    const respiration = c.etat === 'repos' ? Math.sin(this.temps * 3.2) : 0;
    this.bassin.position.set(p.avance, p.bassin + respiration * 0.012, 0);
    this.buste.rotation.set(0, p.torsion * 0.4 * DEG, -p.buste * 0.45 * DEG);
    this.torse.rotation.set(0, p.torsion * 0.6 * DEG, -p.buste * 0.55 * DEG);
    this.torse.scale.setScalar(1 + respiration * 0.012);
    this.tete.rotation.set(0, -p.torsion * 0.7 * DEG, -p.tete * DEG);
    this.meche.rotation.z = THREE.MathUtils.clamp(c.vx * c.sens * 0.05 + this.etirement.vitesse * 0.08, -0.9, 0.9) + respiration * 0.06;
    for (const cote of ['G', 'D']) {
      this[`epaule${cote}`].rotation.z = p[`epaule${cote}`] * DEG;
      this[`coude${cote}`].rotation.z = p[`coude${cote}`] * DEG;
      this[`hanche${cote}`].rotation.z = p[`hanche${cote}`] * DEG;
      this[`genou${cote}`].rotation.z = -p[`genou${cote}`] * DEG;
    }

    // Toupie et salto des coups.
    const total = (cle) => {
      const degres = attaque && ANIMATIONS[attaque.animation]?.[cle];
      if (!degres) return 0;
      const t = Math.min(1, image / (attaque.duree.preparation + attaque.duree.active));
      return degres * t * t * (3 - 2 * t) * DEG;
    };
    const faceDe = (sens) => (sens > 0 ? FACE_DROITE : FACE_GAUCHE);
    let face;
    let roue = 0;
    const roulade = c.etat === 'roulade' && c.roulade;
    if (roulade) {
      const { image: n, direction, sensDepart } = roulade;
      const fin = ROULADE.preparation + ROULADE.deplacement;
      // Un tour complet dans le sens du déplacement (salto arrière si l'on recule)…
      roue = portion(n, ROULADE.preparation - 1, fin - 4) * Math.PI * 2 * (direction === sensDepart ? 1 : -1);
      // … puis, pour une roulade avant, on pivote face à la caméra en se relevant.
      const tourne = portion(n, fin - 6, fin + 2);
      face = this.orientation.fixer(faceDe(sensDepart) + (faceDe(-direction) - faceDe(sensDepart)) * tourne, h);
      this.orientation.vitesse = 0;
    } else {
      face = this.orientation.suivre(faceDe(c.sens), attaque ? 45 : 26, h, 0.9);
    }
    // Le corps roule autour de son centre, au ras du sol.
    const boule = groupement(c);
    this.pivot.position.y = HAUTEUR_BASSIN - boule * 0.34;
    // Le centre de la boule est devant et au-dessus du bassin.
    this.bassin.position.x -= boule * 0.22;
    this.bassin.position.y -= boule * 0.12;
    this.rotation.rotation.y = face + total('tour');
    const salto = this.salto * this.salto * (3 - 2 * this.salto) * Math.PI * 2;
    this.pivot.rotation.z = -p.bascule * DEG - total('salto') - salto - roue;

    this.bulle.visible = c.etat === 'garde';
    if (this.bulle.visible) {
      this.bulle.material.color.set([0xff4d5e, 0xffc93c, 0x3cc8ff][Math.min(c.bouclier, 3) - 1]);
      this.bulle.scale.setScalar(0.75 + c.bouclier * 0.09 + Math.sin(this.temps * 9) * 0.015);
    }
  }

  majVisage(c) {
    const blesse = c.etat === 'touche' || c.etat === 'etourdi' || c.etat === 'tenu';
    const cligne = this.temps % 3.4 < 0.12;
    for (const oeil of this.yeux) oeil.scale.y = blesse ? 0.3 : cligne ? 0.1 : 1;

    // Un smash en charge scintille et tremble.
    const charge = c.action?.charge ?? 0;
    const enCharge = charge > 0 && c.action.image < c.attaqueEnCours.duree.preparation;
    if (enCharge) this.objet.position.x += Math.sin(charge * 2.4) * 0.04;
    // La victime qui se débat gigote.
    if (c.etat === 'tenu' && c.agitation > 0) this.objet.position.x += Math.sin(c.agitation * 2.1) * 0.09;
    const lueur = enCharge && charge % 10 < 5 ? 0.25 + charge / 200 : 0;
    // Légère lueur tant que les coups passent à travers.
    const intensite = Math.max(this.flashRestant > 0 ? this.flashRestant / 8 : 0, lueur, c.intangible ? 0.3 : 0);
    for (const materiau of [this.corps, this.detail]) materiau.emissive.setScalar(intensite);
    if (this.flashRestant > 0) this.flashRestant -= 0.5;
  }

  // Chaîne de points soumise à la gravité : l'écharpe traîne derrière le mouvement.
  majEcharpe(c, h) {
    if (!this.echarpe) return;
    const ancre = this.torse.localToWorld(this.point.set(-0.11, 0.36, 0)).clone();
    if (!this.maillons || this.maillons[0].distanceTo(ancre) > 2) {
      this.maillons = Array.from({ length: MAILLONS }, (_, i) => ancre.clone().add(new THREE.Vector3(-c.sens * i * 0.02, -i * 0.09, 0)));
      this.precedents = this.maillons.map((m) => m.clone());
    }
    if (h > 0) {
      this.maillons[0].copy(ancre);
      for (let i = 1; i < MAILLONS; i += 1) {
        const m = this.maillons[i];
        const vx = (m.x - this.precedents[i].x) * 0.86;
        const vy = (m.y - this.precedents[i].y) * 0.86;
        this.precedents[i].copy(m);
        // Une brise vers l'arrière la garde visible et vivante.
        m.x += vx - c.sens * 3.5 * h * h * 4;
        m.y += vy - 9 * h * h + Math.sin(this.temps * 11 - i * 0.8) * 0.004;
        const avant = this.maillons[i - 1];
        const ecart = m.clone().sub(avant).setLength(0.095);
        m.copy(avant).add(ecart);
        m.z = ancre.z - 0.02;
      }
    }
    this.echarpe.dessiner(this.maillons, 0.17, this.objet.position);
  }

  // Sillage blanc derrière le poing ou le pied qui frappe.
  majTrainee(c, h) {
    const attaque = c.etat === 'attaque' && c.attaqueEnCours;
    const membre = attaque && ANIMATIONS[attaque.animation]?.membre;
    const image = c.action?.image ?? 0;
    const active = membre && image >= attaque.duree.preparation - 2 && image <= attaque.duree.preparation + attaque.duree.active + 3;
    if (h > 0) {
      if (active) this.trace.unshift(this.extremites[membre].getWorldPosition(new THREE.Vector3()));
      else this.trace.splice(-2);
      this.trace.length = Math.min(this.trace.length, 10);
    }
    this.trainee.maille.visible = this.trace.length > 1;
    if (this.trainee.maille.visible) this.trainee.dessiner(this.trace, 0.3, this.objet.position);
  }
}
