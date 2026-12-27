// Vue 3D d'un combattant. Interface : `objets` (à placer dans la scène), `maj(combattant, alpha, dt)`, `flash()`,
// `encaisser(evenement)`, `encaisserBouclier()`, `laisserFantome(couleur)`, `eclat` (couleur de son énergie), `foyer()`,
// `pas` (force du pas posé à cette image, 0 sinon) et `heurt` (vitesse à laquelle son corps vient de heurter le sol).
// La pose du jeu, à laquelle s'ajoute le poids du corps (souplesse.js), est appliquée à un squelette simple ;
// le modèle réaliste le suit (modele.js, posture.js).
import * as THREE from 'three';
import { ANIMATIONS } from '../data/animations.js';
import { CHARGE, ROULADE } from '../data/config.js';
import { OS } from '../data/squelette.js';
import { EPEE } from '../sim/lame.js';
import { dosTourne } from '../sim/moveset.js';
import { Ressort, groupement, poseDe, poseSuite, portion } from './mouvement.js';
import { construireCorps, construireSquelette } from './costumes.js';
import { creerBulle, creerLueur, creerTrainee } from './lueurs.js';
import { Modele, modelePret } from './modele.js';
import { Sillage } from './sillage.js';
import { Souplesse } from './souplesse.js';
import { Etoffes } from './tissu.js';

const DEG = Math.PI / 180;
const BIAIS = 0.35; // de trois quarts, légèrement tourné vers la caméra
const FACE_DROITE = -BIAIS;
const FACE_GAUCHE = -Math.PI + BIAIS; // on pivote en passant face à la caméra
const AXE_Y = new THREE.Vector3(0, 1, 0);
const AXE_Z = new THREE.Vector3(0, 0, 1);
const TAILLE_GEANT = 1.75;
const OR = new THREE.Color(0xffa928);
const BLANC = new THREE.Color(1, 0.96, 0.9);
const BLEU = new THREE.Color(0x4aa8ff);
const SOUFFLE = new THREE.Color(0xdfe9ff);
const PAS = { marche: 0.55, course: 0.8, sprint: 1.1 };
// Traînée d'un coup : articulation autour de laquelle tourne chaque extrémité, durée en secondes, finesse.
const RACINES = { gantG: 'epauleG', gantD: 'epauleD', botteG: 'hancheG', botteD: 'hancheD' };
const DUREE_TRACE = 0.2;
const POINTS_TRACE = 48;
const NIVEAUX_BOUCLIER = [0xff3a4a, 0xffb52e, 0x2fb8ff].map((c) => new THREE.Color(c));

export class CombattantVue {
  constructor(apparence) {
    this.eclat = apparence.eclat;
    this.matiere = apparence.matiere; // ce qui s'arrache de lui quand il est frappé (effets.js)
    this.couleurs = apparence.lambeaux;
    this.energie = new THREE.Color(apparence.eclat);
    this.objet = new THREE.Group();
    this.rotation = new THREE.Group(); // orientation, écrasement et étirement
    this.objet.add(this.rotation);
    this.flashRestant = 0;
    this.orientation = new Ressort(FACE_DROITE);
    this.etirement = new Ressort(1);
    this.taille = new Ressort(1);
    this.temps = 0;
    this.etaitAuSol = true;
    this.souplesse = 1; // de la mèche ou de la plume
    this.yeux = [];
    this.lumineux = [];

    // Sans modèle chargé (réseau coupé par exemple), on garde les corps simples.
    const charge = modelePret(apparence.style);
    Object.assign(this, (charge ? construireSquelette : construireCorps)(this.rotation, apparence));
    if (charge) {
      this.modele = new Modele(charge, apparence);
      this.rotation.add(this.modele.objet);
      this.tissus = new Etoffes(this.modele, apparence);
    }
    this.objets = [this.objet, ...(this.modele?.fantomes ?? []).map((f) => f.objet), ...(this.tissus?.objets ?? [])];
    for (const etoffe of this.etoffes) this.objet.add(etoffe.maille);

    this.trainee = creerTrainee(POINTS_TRACE);
    this.trace = [];
    this.objet.add(this.trainee.maille);
    if (this.poignet) {
      this.sillage = new Sillage();
      this.objet.add(this.sillage.objet);
    }

    this.bulle = creerBulle(1.15);
    this.bulle.position.y = 0.95;
    this.objet.add(this.bulle);

    // Énergie qui s'accumule dans le gant ou le long de la lame.
    this.halo = creerLueur();
    this.halo.visible = false;
    if (this.poignet) this.poignet.add(this.halo);
    else this.extremites.gantD.add(this.halo);
    this.halo.position.y = this.poignet ? OS.bras + OS.avantBras - EPEE.prise - EPEE.longueur / 2 : -0.05;
    this.ampleur = 0.26; // largeur de la traînée
    this.tremblement = 0;
    this.coup = null; // vient d'encaisser un coup, à cet endroit
    this.pas = 0;
    this.pieds = { G: { haut: 0, avant: 0 }, D: { haut: 0, avant: 0 } }; // hauteur atteinte depuis le dernier appui, puis à l'image d'avant
    this.imagePosee = null; // dernière image d'attaque dessinée
    this.corps = new Souplesse({ arme: Boolean(this.poignet) });
  }

  get heurt() {
    return this.corps.heurt;
  }

  flash(force = 8) {
    this.flashRestant = Math.max(this.flashRestant, force);
  }

  // Lumière qui court sur le corps, en plus de celle de la scène.
  illuminer(couleur, force) {
    if (this.modele) this.modele.flash.value.copy(couleur).multiplyScalar(force);
    else for (const { emissive } of this.lumineux) emissive.copy(couleur).multiplyScalar(force * 0.5);
  }

  laisserFantome(couleur) {
    this.modele?.laisserFantome(couleur);
  }

  // D'où part son énergie, dans le monde.
  foyer() {
    return this.halo.getWorldPosition(new THREE.Vector3());
  }

  encaisserBouclier() {
    this.bulle.material.uniforms.choc.value = 1;
  }

  // Coup reçu : éclair blanc et, face à un personnage à effets détaillés, le corps vibre et s'écrase.
  encaisser({ simple, niveau, x, y }) {
    this.flash({ faible: 4, moyen: 6 }[niveau]);
    this.modele?.blessures?.encaisser({ x, y });
    this.coup = { x, y };
    if (simple) return;
    this.tremblement = { faible: 0.035, moyen: 0.06 }[niveau] ?? 0.1;
    if (this.tremblement === 0.1) this.etirement.vitesse -= 6;
  }

  // Pour une mise en scène hors combat, `c` peut aussi porter `profondeur` (m vers la caméra), `regard`
  // (orientation imposée, en radians) et `celebre` (joue sa pose de victoire).
  maj(c, alpha, dt = 1 / 60) {
    this.objet.visible = !c.estKO && !(c.invincibilite > 0 && Math.floor(c.invincibilite / 5) % 2 === 1);
    this.objet.position.set(
      c.xPrecedent + (c.x - c.xPrecedent) * alpha,
      c.yPrecedent + (c.y - c.yPrecedent) * alpha,
      c.profondeur ?? 0,
    );
    this.pas = 0;
    const attaque = c.etat === 'attaque' ? c.attaqueEnCours : null;
    const image = attaque && c.action.image;
    // Pendant l'arrêt à l'impact, le corps se fige avec le jeu : bras tendu pour celui qui frappe,
    // déjà secoué pour celui qui encaisse.
    const { coup } = this;
    this.coup = null;
    const nette = c.arretImpact > 0 && (coup || (c.moveset.effets && attaque && image !== this.imagePosee));
    this.imagePosee = image;
    const h = c.arretImpact > 0 && !nette ? 0 : Math.min(dt, 0.05);
    this.temps += h;
    if (c.etat !== 'touche') this.tremblement = 0;
    else if (c.arretImpact > 0) this.objet.position.x += Math.sin(c.arretImpact * 2.5) * this.tremblement;
    this.majSecousses(c, attaque, h);
    this.majPose(c, attaque, h, nette, coup);
    this.majVisage(c, h);
    this.majEnergie(c, attaque);
    this.objet.updateMatrixWorld(true);
    this.modele?.abimer(c, Math.min(dt, 0.05));
    for (const etoffe of this.etoffes) etoffe.maj(h, c.sens, this.temps, this.objet.position);
    this.tissus?.maj(h, { sens: c.sens, temps: this.temps, echelle: this.taille.valeur }, this.objet.visible, this.modele.blessures?.buste);
    this.majTrainee(c, attaque, h);
    this.sillage?.maj(c, attaque, h, this.objet.position);
    for (const fantome of this.modele?.fantomes ?? []) fantome.maj(dt);
  }

  // Écrasement à l'atterrissage, étirement au saut.
  majSecousses(c, attaque, h) {
    const auSol = Boolean(c.sol);
    if (auSol && !this.etaitAuSol) this.etirement.vitesse -= 4.5;
    if (!auSol && this.etaitAuSol && c.vy > 0) this.etirement.vitesse += 3.5;
    this.etaitAuSol = auSol;

    const allonge = c.chuteRapide ? 1.08 : 1;
    // Un corps réaliste se déforme à peine : ce sont ses genoux et son dos qui amortissent.
    let e = THREE.MathUtils.clamp(this.etirement.suivre(allonge, 22, h, 0.45), 0.75, 1.22);
    if (this.modele) e = 1 + (e - 1) * 0.22;
    const t = this.taille.suivre(attaque?.geant ? TAILLE_GEANT : 1, 16, h, 0.6);
    this.rotation.scale.set(t / Math.sqrt(e), t * e, t / Math.sqrt(e));
  }

  majPose(c, attaque, h, nette, coup) {
    const animations = c.moveset.animations ?? ANIMATIONS;
    const pose = c.celebre ? poseSuite(animations.victoire, c.imageEtat) : poseDe(c);
    const image = c.action?.image ?? 0;
    const frappe = attaque && image >= attaque.duree.preparation && image < attaque.duree.preparation + attaque.duree.active;
    const raideur = attaque || c.etat === 'roulade' ? 45 : c.etat === 'course' || c.etat === 'sprint' ? 34 : 22;

    const { corps } = this;
    const p = corps.poser(c, pose, { animations, coup, frappe, nette, raideur, h });
    // Quand il se retourne, les épaules partent avant les hanches.
    if (!attaque) p.torsion += THREE.MathUtils.clamp(this.orientation.vitesse * 1.3, -26, 26);

    const respiration = c.etat === 'repos' ? Math.sin(this.temps * 3.2) : 0;
    this.bassin.position.set(p.avance, p.bassin + respiration * 0.012, 0);
    this.buste.rotation.set(0, p.torsion * 0.4 * DEG, -p.buste * 0.45 * DEG);
    this.torse.rotation.set(0, p.torsion * 0.6 * DEG, -p.buste * 0.55 * DEG);
    this.torse.scale.setScalar(1 + respiration * 0.012);
    this.tete.rotation.set(0, -p.torsion * 0.7 * DEG, -p.tete * DEG);
    this.meche.rotation.z = this.souplesse * (THREE.MathUtils.clamp(c.vx * c.sens * 0.05 + this.etirement.vitesse * 0.08, -0.9, 0.9) + respiration * 0.06);
    for (const cote of ['G', 'D']) {
      this[`epaule${cote}`].rotation.z = p[`epaule${cote}`] * DEG;
      this[`coude${cote}`].rotation.z = p[`coude${cote}`] * DEG;
      this[`hanche${cote}`].rotation.z = p[`hanche${cote}`] * DEG;
      this[`genou${cote}`].rotation.z = -p[`genou${cote}`] * DEG;
    }

    // Toupie et salto des coups.
    const total = (cle) => {
      const degres = attaque && animations[attaque.animation]?.[cle];
      if (!degres) return 0;
      const t = Math.min(1, image / (attaque.duree.preparation + attaque.duree.active));
      return degres * t * t * (3 - 2 * t) * DEG;
    };
    // Une attaque à l'épée se donne de profil : la lame montre exactement où elle touche.
    const profil = this.poignet && attaque;
    const faceDe = (sens) => (profil ? (sens > 0 ? 0 : -Math.PI) : sens > 0 ? FACE_DROITE : FACE_GAUCHE);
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
    } else if (c.regard !== undefined) {
      face = this.orientation.suivre(c.regard, 9, h, 1);
    } else {
      const sens = attaque && dosTourne(attaque, image) ? -c.sens : c.sens;
      face = this.orientation.suivre(faceDe(sens), attaque ? 45 : 26, h, 0.9);
    }
    // Le corps roule autour de son centre, au ras du sol.
    const boule = groupement(c);
    this.pivot.position.y = OS.bassin + p.hauteur - boule * 0.34;
    // Le centre de la boule est devant et au-dessus du bassin.
    this.bassin.position.x -= boule * 0.22;
    this.bassin.position.y -= boule * 0.12;
    this.rotation.rotation.y = face + total('tour') + corps.vrille.valeur * DEG;
    this.pivot.rotation.z = -p.bascule * DEG - total('salto') - roue;
    if (this.poignet) this.viserLame(p, face);
    if (this.modele) this.majModele(c, attaque, p, { souffle: respiration, boule }, h);

    this.bulle.visible = c.etat === 'garde';
    if (this.bulle.visible) {
      const { couleur, temps, choc } = this.bulle.material.uniforms;
      couleur.value.copy(NIVEAUX_BOUCLIER[Math.min(c.bouclier, 3) - 1]);
      temps.value = this.temps;
      choc.value *= Math.exp(-h * 9);
      this.bulle.scale.setScalar(0.75 + c.bouclier * 0.09 + Math.sin(this.temps * 9) * 0.008 + choc.value * 0.06);
    }
  }

  majModele(c, attaque, p, nuances, h) {
    const animation = attaque && (c.moveset.animations ?? ANIMATIONS)[attaque.animation];
    const image = c.action?.image ?? 0;
    const frappe = attaque && image >= attaque.duree.preparation - 2 && image <= attaque.duree.preparation + attaque.duree.active + 2;
    const penche = Math.abs(Math.sin(this.pivot.rotation.z / 2)) > 0.15;
    this.modele.suivre(this, p, {
      ...nuances,
      auSol: Boolean(c.sol) && !penche,
      course: c.etat === 'sprint' ? 1 : c.etat === 'course' ? 0.8 : 0,
      membre: animation?.membre,
      frappe: frappe ? 1 : 0,
    }, h);
    for (const [cote, altitude] of Object.entries(this.modele.posture.altitudes)) {
      // Le pied se pose quand il touche le sol ou, sur la pointe, quand il cesse de descendre.
      const pied = this.pieds[cote];
      pied.haut = Math.max(pied.haut, altitude);
      if (pied.haut - altitude > 0.045 && (altitude < 0.03 || (altitude > pied.avant && altitude < 0.13))) {
        this.pas = PAS[c.etat] ?? 0;
        pied.haut = altitude;
      }
      pied.avant = altitude;
    }
    const blesse = ['touche', 'etourdi', 'tenu', 'culbute', 'aterre'].includes(c.etat);
    const force = Boolean(attaque) && (frappe || (c.action.charge ?? 0) > 0);
    this.modele.grimacer({ cligne: this.temps % 3.4 < 0.12 ? 1 : 0, douleur: blesse ? 1 : 0, effort: force ? 1 : c.etat === 'porte' ? 0.6 : 0 }, h);
  }

  // Garde le bras armé et la lame dans le plan du jeu, quelle que soit la torsion du corps.
  viserLame(p, face) {
    const tourne = THREE.MathUtils.clamp((-face - BIAIS) / (Math.PI - 2 * BIAIS), 0, 1);
    const plan = -Math.PI * tourne + (this.rotation.rotation.y - face);
    const parent = this.rotation.quaternion.clone().multiply(this.pivot.quaternion).multiply(this.buste.quaternion).multiply(this.torse.quaternion);
    const voulu = new THREE.Quaternion().setFromAxisAngle(AXE_Y, plan).multiply(this.pivot.quaternion)
      .multiply(new THREE.Quaternion().setFromAxisAngle(AXE_Z, (p.epauleD - p.buste) * DEG));
    this.epauleD.quaternion.copy(parent.invert().multiply(voulu));
    this.poignet.quaternion.setFromAxisAngle(AXE_Z, p.poignet * DEG);
    if (this.corps.lame < 0.01) return;
    const bras = voulu.multiply(new THREE.Quaternion().setFromAxisAngle(AXE_Z, p.coudeD * DEG));
    const cote = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(plan), 0, -Math.sin(plan)), -this.corps.lame);
    this.poignet.quaternion.premultiply(cote.multiply(bras).premultiply(bras.clone().invert()));
  }

  majVisage(c, h) {
    const blesse = ['touche', 'etourdi', 'tenu', 'culbute', 'aterre'].includes(c.etat);
    const cligne = this.temps % 3.4 < 0.12;
    for (const oeil of this.yeux) oeil.scale.y = blesse ? 0.3 : cligne ? 0.1 : 1;

    // Un smash en charge scintille et tremble.
    const charge = c.action?.charge ?? 0;
    const enCharge = charge > 0 && c.action.image < c.attaqueEnCours.duree.preparation;
    if (enCharge) this.objet.position.x += Math.sin(charge * 2.4) * 0.04;
    // La victime qui se débat gigote.
    if (c.etat === 'tenu' && c.agitation > 0) this.objet.position.x += Math.sin(c.agitation * 2.1) * 0.09;

    // Un seul message à la fois, du plus urgent au plus discret.
    const contre = c.action?.coup.contre;
    if (this.flashRestant > 0) this.illuminer(BLANC, (this.flashRestant / 8) * 2);
    else if (contre && c.action.image >= contre.debut && c.action.image < contre.fin) this.illuminer(BLEU, 1.6);
    else if (enCharge) this.illuminer(this.energie, (charge % 10 < 5 ? 0.35 : 0.1) + charge / 90);
    else if (c.enArmure) this.illuminer(this.energie, 0.7 + 0.35 * Math.sin(this.temps * 40));
    else this.illuminer(BLANC, c.intangible ? 0.55 : 0); // les coups passent à travers
    this.flashRestant = Math.max(0, this.flashRestant - h * 40);
  }

  // Jauge pleine, spéciale en charge : l'énergie du personnage se voit dans son gant ou sur sa lame.
  majEnergie(c, attaque) {
    const image = c.action?.image ?? 0;
    const part = (c.action?.charge ?? 0) / CHARGE.max;
    let niveau = 0;
    if (attaque && c.moveset.effets) {
      if (attaque.charge && image < attaque.duree.preparation && (attaque.chargeTouche || part > 0)) niveau = 0.2 + 0.8 * part;
      else if (attaque.contre && image >= attaque.contre.debut && image < attaque.contre.fin) niveau = 0.15;
      else if (attaque.concentration || attaque.ultime) niveau = 0.6;
    }
    const pleine = c.jauge >= 100 || attaque?.niveau === 'ko';
    const teinte = pleine ? OR : this.energie;
    const vibre = 1 + 0.12 * Math.sin(this.temps * (pleine ? 14 : 30));
    this.halo.visible = niveau > 0 || pleine;
    if (this.halo.visible) {
      const { couleur, longueur, large } = this.halo.material.uniforms;
      longueur.value = this.poignet ? EPEE.longueur : 0;
      large.value = (this.poignet ? 0.16 + (pleine ? 0.16 : niveau * 0.18) : pleine ? 0.62 : 0.28 + niveau * 0.62) * vibre;
      couleur.value.copy(teinte).multiplyScalar(pleine ? 1.7 : 0.8 + niveau * 2.2);
    }
    const force = pleine ? 1.1 + 0.5 * Math.sin(this.temps * 14) : niveau * 1.6;
    if (this.modele) this.modele.energie.value.copy(teinte).multiplyScalar(force);
    else for (const lisible of [this.gants, this.pointe]) lisible?.emissive.copy(teinte).multiplyScalar(force * 0.5);
  }

  // Sillage derrière le poing ou le pied qui frappe.
  majTrainee(c, attaque, h) {
    const membre = attaque && (c.moveset.animations ?? ANIMATIONS)[attaque.animation]?.membre;
    const image = c.action?.image ?? 0;
    const active = membre && image >= attaque.duree.preparation - 2 && image <= attaque.duree.preparation + attaque.duree.active + 3;
    if (h > 0) {
      for (const point of this.trace) point.age += active ? h : h * 2;
      if (active) this.tracer(membre, h);
      this.trace = this.trace.filter((point) => point.age < DUREE_TRACE).slice(0, POINTS_TRACE);
    }
    if (active) {
      // Un coup léger laisse un simple souffle ; un coup puissant, la couleur du personnage.
      const fort = attaque.charge || attaque.niveau === 'fort' || attaque.degats >= 13;
      this.trainee.reglages.couleur.value.copy(attaque.niveau === 'ko' ? OR : fort ? this.energie : SOUFFLE).multiplyScalar(attaque.niveau === 'ko' ? 2.4 : fort ? 1.6 : 0.4);
      this.ampleur = attaque.niveau === 'ko' ? 0.62 : fort ? 0.46 : 0.26;
    }
    this.trainee.maille.visible = this.trace.length > 1;
    if (!this.trainee.maille.visible) return;
    this.trainee.reglages.force.value = 1 - this.trace[0].age / DUREE_TRACE;
    this.trainee.dessiner(this.trace, this.ampleur * this.taille.valeur, this.objet.position);
  }

  // Entre deux images, le poing ou le pied décrit un arc autour de l'épaule ou de la hanche :
  // le tracé suit cet arc, même quand tout le geste tient en une seule image.
  tracer(membre, h) {
    const bout = this.extremites[membre].getWorldPosition(new THREE.Vector3());
    const axe = this[RACINES[membre]].getWorldPosition(new THREE.Vector3());
    const [dx, dy] = [bout.x - axe.x, bout.y - axe.y];
    const nouveau = { membre, axe, x: bout.x, y: bout.y, z: bout.z, rayon: Math.hypot(dx, dy), angle: Math.atan2(dy, dx), age: 0 };
    const avant = this.trace[0];
    const ecart = avant?.membre === membre ? Math.hypot(bout.x - avant.x, bout.y - avant.y) : Infinity;
    if (ecart < 0.01) return;
    // Autre membre, ou combattant déplacé d'un coup : la traînée repart de zéro.
    if (ecart > 2.5) {
      this.trace = [nouveau];
      return;
    }
    const { lerp } = THREE.MathUtils;
    const tour = THREE.MathUtils.euclideanModulo(nouveau.angle - avant.angle + Math.PI, Math.PI * 2) - Math.PI;
    const n = Math.min(16, Math.ceil(ecart / 0.06));
    for (let i = 1; i < n; i += 1) {
      const t = i / n;
      const angle = avant.angle + tour * t;
      const rayon = lerp(avant.rayon, nouveau.rayon, t);
      this.trace.unshift({ x: lerp(avant.axe.x, axe.x, t) + Math.cos(angle) * rayon, y: lerp(avant.axe.y, axe.y, t) + Math.sin(angle) * rayon, z: lerp(avant.z, bout.z, t), age: h * (1 - t) });
    }
    this.trace.unshift(nouveau);
  }

  detruire() {
    this.tissus?.detruire();
    this.modele?.detruire();
  }
}
