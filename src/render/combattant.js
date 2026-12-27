// Vue 3D d'un combattant. Pour passer à des modèles 3D, écrivez une classe avec la même
// interface : `objet` (Object3D), `maj(combattant, alpha, dt)`, `flash()`, `encaisser(evenement)` et
// `fantome(couleur)`.
import * as THREE from 'three';
import { ANIMATIONS } from '../data/animations.js';
import { CHARGE, ROULADE } from '../data/config.js';
import { OS, ancrer } from '../data/squelette.js';
import { EPEE } from '../sim/lame.js';
import { dosTourne } from '../sim/moveset.js';
import { ARTICULATIONS, Ressort, groupement, poseDe, portion } from './mouvement.js';
import { construireCorps } from './costumes.js';
import { Ruban } from './ruban.js';
import { Sillage } from './sillage.js';

const DEG = Math.PI / 180;
const BIAIS = 0.35; // de trois quarts, légèrement tourné vers la caméra
const FACE_DROITE = -BIAIS;
const FACE_GAUCHE = -Math.PI + BIAIS; // on pivote en passant face à la caméra
const AXE_Y = new THREE.Vector3(0, 1, 0);
const AXE_Z = new THREE.Vector3(0, 0, 1);
const BRAS_ARME = new Set(['epauleD', 'coudeD', 'poignet']);
const TAILLE_GEANT = 1.75;

export class CombattantVue {
  constructor(apparence) {
    this.objet = new THREE.Group();
    this.rotation = new THREE.Group(); // orientation, écrasement et étirement
    this.objet.add(this.rotation);
    this.flashRestant = 0;
    this.ressorts = null;
    this.orientation = new Ressort(FACE_DROITE);
    this.etirement = new Ressort(1);
    this.flexion = new Ressort(0);
    this.taille = new Ressort(1);
    this.temps = 0;
    this.etaitAuSol = true;
    this.chute = 0; // vitesse verticale avant de toucher le sol
    this.souplesse = 1; // de la mèche ou de la plume
    this.yeux = [];
    this.lumineux = [];

    Object.assign(this, construireCorps(this.rotation, apparence));
    for (const etoffe of this.etoffes) this.objet.add(etoffe.maille);

    this.trainee = new Ruban(10, 0xffffff, 0.55);
    this.trace = [];
    this.objet.add(this.trainee.maille);
    if (this.poignet) {
      this.sillage = new Sillage();
      this.objet.add(this.sillage.objet);
    }

    this.bulle = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 32, 24),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.bulle.position.y = 0.95;
    this.objet.add(this.bulle);

    // Énergie qui s'accumule dans le gant ou au bout de la lame.
    this.halo = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.halo.visible = false;
    if (this.poignet) this.poignet.add(this.halo);
    else this.extremites.gantD.add(this.halo);
    // Autour de toute la lame, ou du gant.
    this.halo.position.y = this.poignet ? OS.bras + OS.avantBras - EPEE.prise - EPEE.longueur / 2 : -0.05;
    this.tremblement = 0;
    this.saisi = false; // vient d'encaisser un coup
    this.imagePosee = null; // dernière image d'attaque dessinée
  }

  flash(force = 8) {
    this.flashRestant = Math.max(this.flashRestant, force);
  }

  // Coup reçu : éclair blanc et, face à un personnage à effets détaillés, le corps vibre et s'écrase.
  encaisser({ simple, niveau }) {
    this.flash();
    if (simple) return;
    this.saisi = true;
    this.tremblement = { faible: 0.035, moyen: 0.06 }[niveau] ?? 0.1;
    if (this.tremblement === 0.1) this.etirement.vitesse -= 6;
  }

  maj(c, alpha, dt = 1 / 60) {
    this.objet.visible = !c.estKO && !(c.invincibilite > 0 && Math.floor(c.invincibilite / 5) % 2 === 1);
    this.objet.position.set(
      c.xPrecedent + (c.x - c.xPrecedent) * alpha,
      c.yPrecedent + (c.y - c.yPrecedent) * alpha,
      0,
    );
    const attaque = c.etat === 'attaque' ? c.attaqueEnCours : null;
    const image = attaque && c.action.image;
    // Pendant l'arrêt à l'impact, le corps se fige avec le jeu : bras tendu pour celui qui frappe,
    // déjà secoué pour celui qui encaisse.
    const nette = c.arretImpact > 0 && (this.saisi || (c.moveset.effets && attaque && image !== this.imagePosee));
    this.saisi = false;
    this.imagePosee = image;
    const h = c.arretImpact > 0 && !nette ? 0 : Math.min(dt, 0.05);
    this.temps += h;
    if (c.etat !== 'touche') this.tremblement = 0;
    else if (c.arretImpact > 0) this.objet.position.x += Math.sin(c.arretImpact * 2.5) * this.tremblement;
    this.majSecousses(c, attaque, h);
    this.majPose(c, attaque, h, nette);
    this.majVisage(c);
    this.majEnergie(c, attaque);
    this.objet.updateMatrixWorld(true);
    for (const etoffe of this.etoffes) etoffe.maj(h, c.sens, this.temps, this.objet.position);
    this.majTrainee(c, attaque, h);
    this.sillage?.maj(c, attaque, h, this.objet.position);
  }

  // Écrasement à l'atterrissage, étirement au saut.
  majSecousses(c, attaque, h) {
    const auSol = Boolean(c.sol);
    if (auSol && !this.etaitAuSol) {
      this.etirement.vitesse -= 4.5;
      // Les genoux amortissent, d'autant plus que la chute était rapide.
      if (c.moveset.effets) this.flexion.vitesse += Math.min(9, 2.5 + Math.abs(this.chute) * 0.32);
    }
    if (!auSol && this.etaitAuSol && c.vy > 0) this.etirement.vitesse += 3.5;
    this.etaitAuSol = auSol;
    this.chute = c.vy;

    const allonge = c.chuteRapide ? 1.08 : 1;
    const e = THREE.MathUtils.clamp(this.etirement.suivre(allonge, 22, h, 0.45), 0.75, 1.22);
    const t = this.taille.suivre(attaque?.geant ? TAILLE_GEANT : 1, 16, h, 0.6);
    this.rotation.scale.set(t / Math.sqrt(e), t * e, t / Math.sqrt(e));
  }

  majPose(c, attaque, h, nette) {
    const animations = c.moveset.animations ?? ANIMATIONS;
    const voulue = poseDe(c);
    const image = c.action?.image ?? 0;
    const frappe = attaque && image >= attaque.duree.preparation && image < attaque.duree.preparation + attaque.duree.active;
    const raideur = attaque || c.etat === 'roulade' ? 45 : c.etat === 'touche' ? 38 : c.etat === 'course' || c.etat === 'sprint' ? 34 : 22;

    this.ressorts ??= Object.fromEntries(ARTICULATIONS.map((cle) => [cle, new Ressort(voulue[cle] ?? 0)]));
    const p = {};
    for (const cle of ARTICULATIONS) {
      const ressort = this.ressorts[cle];
      const cible = voulue[cle] ?? 0;
      const arme = this.poignet && BRAS_ARME.has(cle);
      // Le bras armé peut faire plus d'un demi-tour : il revient par le chemin le plus court.
      if (arme) ressort.valeur += 360 * Math.round((cible - ressort.valeur) / 360);
      if (h === 0) p[cle] = ressort.valeur;
      else if (nette) p[cle] = ressort.fixer(cible, h);
      // Au moment de l'impact le geste est net ; le reste du temps il a de l'inertie.
      else if (frappe) p[cle] = ressort.fixer(arme ? cible : ressort.valeur + (cible - ressort.valeur) * 0.8, h);
      else p[cle] = ressort.suivre(cible, raideur, h);
    }
    const flexion = THREE.MathUtils.clamp(this.flexion.suivre(0, 20, h, 0.6), 0, 0.26);
    if (flexion > 0.01 && c.etat === 'repos') Object.assign(p, ancrer({ ...p, descente: flexion }));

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
    this.rotation.rotation.y = face + total('tour');
    this.pivot.rotation.z = -p.bascule * DEG - total('salto') - roue;
    if (this.poignet) this.viserLame(p, face);

    this.bulle.visible = c.etat === 'garde';
    if (this.bulle.visible) {
      this.bulle.material.color.set([0xff4d5e, 0xffc93c, 0x3cc8ff][Math.min(c.bouclier, 3) - 1]);
      this.bulle.scale.setScalar(0.75 + c.bouclier * 0.09 + Math.sin(this.temps * 9) * 0.015);
    }
  }

  // Garde le bras armé et la lame dans le plan du jeu, quelle que soit la torsion du corps.
  viserLame(p, face) {
    const tourne = THREE.MathUtils.clamp((-face - BIAIS) / (Math.PI - 2 * BIAIS), 0, 1);
    const plan = -Math.PI * tourne + (this.rotation.rotation.y - face);
    const parent = this.rotation.quaternion.clone().multiply(this.pivot.quaternion).multiply(this.buste.quaternion).multiply(this.torse.quaternion);
    const voulu = new THREE.Quaternion().setFromAxisAngle(AXE_Y, plan).multiply(this.pivot.quaternion)
      .multiply(new THREE.Quaternion().setFromAxisAngle(AXE_Z, (p.epauleD - p.buste) * DEG));
    this.epauleD.quaternion.copy(parent.invert().multiply(voulu));
    this.poignet.rotation.z = p.poignet * DEG;
  }

  majVisage(c) {
    const blesse = ['touche', 'etourdi', 'tenu', 'culbute', 'aterre'].includes(c.etat);
    const cligne = this.temps % 3.4 < 0.12;
    for (const oeil of this.yeux) oeil.scale.y = blesse ? 0.3 : cligne ? 0.1 : 1;

    // Un smash en charge scintille et tremble.
    const charge = c.action?.charge ?? 0;
    const enCharge = charge > 0 && c.action.image < c.attaqueEnCours.duree.preparation;
    if (enCharge) this.objet.position.x += Math.sin(charge * 2.4) * 0.04;
    // La victime qui se débat gigote.
    if (c.etat === 'tenu' && c.agitation > 0) this.objet.position.x += Math.sin(c.agitation * 2.1) * 0.09;
    const lueur = enCharge && charge % 10 < 5 ? 0.25 + charge / 200 : 0;
    // Légère lueur tant que les coups passent à travers ; plus discrète pendant une super-armure.
    const armure = c.enArmure ? 0.2 + 0.12 * Math.sin(this.temps * 40) : 0;
    const intensite = Math.max(this.flashRestant > 0 ? this.flashRestant / 8 : 0, lueur, c.intangible ? 0.3 : 0, armure);
    for (const materiau of this.lumineux) materiau.emissive.setScalar(intensite);
    // Prêt à contrer : reflet bleu.
    const contre = c.action?.coup.contre;
    if (contre && c.action.image >= contre.debut && c.action.image < contre.fin) {
      for (const materiau of this.lumineux) materiau.emissive.setRGB(0.05, 0.2, 0.5);
    }
    if (this.flashRestant > 0) this.flashRestant -= 0.5;
  }

  // Gant doré quand la jauge KO est pleine, énergie d'une spéciale en charge.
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
    this.halo.visible = niveau > 0 || pleine;
    if (this.halo.visible) {
      const pulsation = 1 + 0.12 * Math.sin(this.temps * (pleine ? 14 : 30));
      if (this.poignet) {
        const epaisseur = (0.07 + (pleine ? 0.14 : niveau * 0.1)) * pulsation;
        this.halo.scale.set(epaisseur, EPEE.longueur * 0.6, epaisseur);
      } else this.halo.scale.setScalar((pleine ? 0.3 : 0.14 + niveau * 0.26) * pulsation);
      this.halo.material.color.set(this.poignet ? 0x5fd4ff : pleine ? 0xffc21c : 0xff7a1c);
    }
    if (this.gants) {
      const force = pleine ? 0.45 + 0.25 * Math.sin(this.temps * 14) : niveau * 0.8;
      if (force > 0) this.gants.emissive.setRGB(force, force * (pleine ? 0.7 : 0.3), 0);
    }
    if (this.pointe) this.pointe.emissive.setRGB(niveau * 0.3, niveau * 0.7, niveau);
  }

  // Sillage derrière le poing ou le pied qui frappe.
  majTrainee(c, attaque, h) {
    const membre = attaque && (c.moveset.animations ?? ANIMATIONS)[attaque.animation]?.membre;
    const image = c.action?.image ?? 0;
    const active = membre && image >= attaque.duree.preparation - 2 && image <= attaque.duree.preparation + attaque.duree.active + 3;
    if (h > 0) {
      if (active) this.trace.unshift(this.extremites[membre].getWorldPosition(new THREE.Vector3()));
      else this.trace.splice(-2);
      this.trace.length = Math.min(this.trace.length, 10);
    }
    if (active && c.moveset.effets) {
      const fort = attaque.charge || attaque.niveau === 'fort';
      this.trainee.maille.material.color.set(attaque.niveau === 'ko' ? 0xffc21c : fort ? 0xffa14a : 0xffffff);
    }
    this.trainee.maille.visible = this.trace.length > 1;
    if (this.trainee.maille.visible) this.trainee.dessiner(this.trace, 0.3 * this.taille.valeur, this.objet.position);
  }

  // Copie translucide de la pose actuelle, pour les images rémanentes. Partage les géométries.
  fantome(couleur) {
    const materiau = new THREE.MeshBasicMaterial({ color: couleur, transparent: true, depthWrite: false });
    const copie = this.rotation.clone(true);
    const contours = [];
    copie.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.side === THREE.BackSide || o.material.blending === THREE.AdditiveBlending) contours.push(o);
      o.material = materiau;
      o.castShadow = false;
    });
    for (const o of contours) o.removeFromParent();
    const fantome = new THREE.Group();
    fantome.position.copy(this.objet.position);
    fantome.add(copie);
    fantome.material = materiau;
    return fantome;
  }
}
