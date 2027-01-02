// Vue 3D d'un combattant. Interface : `objets` (à placer dans la scène), `maj(combattant, alpha, dt)`, `flash()`,
// `encaisser(evenement)`, `encaisserBouclier()`, `laisserFantome(couleur)`, `eclat` (couleur de son énergie), `foyer()`,
// `pas` (force du pas posé à cette image, 0 sinon), `lame` (son de l'épée rangée ou tirée à cette image), `heurt` (vitesse à laquelle son corps vient de heurter le sol)
// `lentilles` (ce que le trou noir qu'il tient dévie de l'image) et `bulles` (ce que l'espace qu'il plie grossit ou pince).
// La pose du jeu, à laquelle s'ajoute le poids du corps (souplesse.js), est appliquée à un squelette simple ;
// le modèle réaliste le suit (modele.js, posture.js).
import * as THREE from 'three';
import { ANIMATIONS } from '../data/animations.js';
import { CHARGE, ROULADE } from '../data/config.js';
import { FIGURES } from '../data/figures.js';
import { OS } from '../data/squelette.js';
import { EPEE } from '../sim/lame.js';
import { aEffets, dosTourne, zoneDe } from '../sim/moveset.js';
import { placeDuTir } from '../sim/projectiles.js';
import { Accessoires } from './accessoires.js';
import { Aura } from './aura.js';
import { Chambre } from './chambre.js';
import { Crayon } from './crayon.js';
import { Assise, Fauteuil } from './fauteuil.js';
import { Flammes } from './flammes.js';
import { Ressort, groupement, poseDe, poseSuite, portion, sceneDe } from './mouvement.js';
import { construireCorps, construireSquelette } from './costumes.js';
import { Electricite } from './electricite.js';
import { creerBulle, creerLueur, creerTrainee } from './lueurs.js';
import { Marecage } from './marecage.js';
import { Modele, modelePret } from './modele.js';
import { Phenomenes } from './phenomenes.js';
import { Reflet } from './reflet.js';
import { Sillage } from './sillage.js';
import { Faune } from './faune.js';
import { Gravitation } from './gravitation.js';
import { Figure } from './figure.js';
import { Souplesse } from './souplesse.js';
import { Etoffes } from './tissu.js';
import { TrouTenu } from './trous.js';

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
const BRAISE = new THREE.Color(0xff9a4a);
const PAS = { marche: 0.55, course: 0.8, sprint: 1.1 };
// Traînée d'un coup : articulation autour de laquelle tourne chaque extrémité, durée en secondes, finesse.
const RACINES = { gantG: 'epauleG', gantD: 'epauleD', botteG: 'hancheG', botteD: 'hancheD' };
const DUREE_TRACE = 0.2;
const POINTS_TRACE = 48;
const REPERES = ['tete', 'torse', 'bassin', 'avantG', 'avantD', 'mainG', 'mainD', 'tibiaG', 'tibiaD', 'piedG', 'piedD'];
const ENFONCE = 0.98; // m, pour qui est planté dans le sol
const SOUFFRANTS = new Set(['touche', 'etourdi', 'enfoui', 'tenu', 'captif', 'culbute', 'aterre']);
const NIVEAUX_BOUCLIER = [0xff3a4a, 0xffb52e, 0x2fb8ff].map((c) => new THREE.Color(c));

// Où il tient le trou noir qui absorbe les coups, si le coup ne le dit pas.
const TROU_ABSORBANT = { x: 0.86, y: 1.04, rayon: 0.42 };

const animationsDe = (c) => c.moveset.animations ?? ANIMATIONS;

// Orientation du plan du jeu quand le corps, de trois quarts, regarde vers `face`.
const planDe = (face) => -Math.PI * THREE.MathUtils.clamp((-face - BIAIS) / (Math.PI - 2 * BIAIS), 0, 1);

// Une valeur fixe, ou datée : [[image, valeur], …].
const aLImage = (valeur, image) => (Array.isArray(valeur) ? valeur.findLast(([debut]) => debut <= image)?.[1] : valeur);

// Les pinces s'écartent, au-dessus et au-dessous, à mesure que le trou noir grossit entre elles.
function ecarter(pose, { x, y, rayon, part }) {
  const ecart = rayon + 0.12;
  const vise = { gx: x, gy: y + ecart, gz: 0.1, dx: x, dy: y - ecart, dz: 0.1 };
  return { ...pose, ...Object.fromEntries(Object.entries(vise).map(([cle, valeur]) => [cle, pose[cle] + (valeur - pose[cle]) * part])) };
}

export class CombattantVue {
  constructor(apparence) {
    this.eclat = apparence.eclat;
    this.matiere = apparence.matiere; // ce qui s'arrache de lui quand il est frappé (effets.js)
    this.couleurs = apparence.lambeaux;
    this.sourire = apparence.sourire ?? 1; // le plus large qu'il s'autorise en combat
    this.energie = new THREE.Color(apparence.eclat);
    this.objet = new THREE.Group();
    this.rotation = new THREE.Group(); // orientation, écrasement et étirement
    this.objet.add(this.rotation);
    this.flashRestant = 0;
    this.orientation = new Ressort(FACE_DROITE);
    this.etirement = new Ressort(1);
    this.taille = new Ressort(1);
    this.capture = new Ressort(0);
    this.enfonce = new Ressort(0);
    this.temps = 0;
    this.phaseSouffle = 0;
    this.voute = 0;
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
      if (apparence.aura) this.aura = new Aura(this.modele, apparence.aura);
    }
    if (apparence.crayon) this.crayon = new Crayon(apparence.crayon);
    if (apparence.electrique) this.electricite = new Electricite(this, apparence.eclat);
    if (this.plante) this.marecage = new Marecage(apparence); // son corps est dessiné par le code (quenouille.js)
    if (this.dormeur) this.chambre = new Chambre(this, apparence); // lui aussi (echalas.js) ; son oie et ce qui traîne autour de lui
    if (apparence.naturaliste) this.faune = new Faune(this, apparence); // ses animaux
    if (apparence.physicien) this.gravitation = new Gravitation(this, apparence); // ce qui tombe et tourne autour de lui
    if (apparence.objets) this.accessoires = new Accessoires(this, apparence.objets);
    if (apparence.savant) {
      this.phenomenes = new Phenomenes(this, apparence.eclat);
      if (this.modele) this.reflet = new Reflet(this.modele.mailles, this.energie);
    }
    this.objets = [this.objet, ...(this.modele?.fantomes ?? []).map((f) => f.objet), ...[this.tissus, this.aura, this.crayon, this.electricite, this.accessoires, this.phenomenes, this.marecage, this.chambre, this.faune, this.gravitation, this.reflet].flatMap((o) => o?.objets ?? [])];
    for (const etoffe of this.etoffes) this.objet.add(etoffe.maille);

    this.trainees = [this.creerTrainee()];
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
    this.corps = new Souplesse({ arme: Boolean(this.poignet), sac: apparence.sac });
    this.figure = new Figure(); // pose en volume, tournée vers la caméra
    if (this.dessine) this.trainees.push(this.creerTrainee()); // ils frappent souvent des deux bras, ou des deux feuilles, à la fois
    if (apparence.fauteuil) this.installer(apparence);
  }

  // Assis dans une machine : elle a son propre poids, et deux bras dont les pinces remplacent ses mains.
  installer({ eclat }) {
    this.corps = new Assise();
    this.fauteuil = this.modele?.posture ?? new Fauteuil(this.machine);
    this.biais = 0; // de combien la machine est tournée par rapport au plan du jeu
    this.tourne = 0;
    this.flammes = new Flammes(eclat);
    this.trou = new TrouTenu(eclat);
    this.tient = null; // le trou noir entre ses pinces : { x, y, rayon, part }
    this.parcouru = 0; // mètres roulés depuis le dernier bruit de moteur
    for (const cote of ['G', 'D']) this.rotation.add(this[`epaule${cote}`], this.extremites[`gant${cote}`]);
    this.trainees.push(this.creerTrainee()); // ses deux bras frappent souvent ensemble
    this.objet.add(this.trou.objet);
    this.objets.push(...this.flammes.objets);
  }

  // Une traînée : son ruban, et les points par où le membre vient de passer.
  creerTrainee() {
    const ruban = creerTrainee(POINTS_TRACE);
    this.objet.add(ruban.maille);
    return { ruban, points: [], enVolume: false, lacet: 0 };
  }

  // Son corps, s'il est dessiné par le code et s'abîme avec lui (`procedural`).
  get dessine() {
    return this.plante ?? this.dormeur;
  }

  get heurt() {
    return this.corps.heurt;
  }

  get lame() {
    return this.modele?.fourreau?.son;
  }

  get lentilles() {
    return [this.trou?.lentille, ...(this.phenomenes?.lentilles ?? [])].filter(Boolean);
  }

  get bulles() {
    return this.phenomenes?.bulles ?? [];
  }

  flash(force = 8) {
    this.flashRestant = Math.max(this.flashRestant, force);
  }

  // Lumière qui court sur le corps, en plus de celle de la scène.
  illuminer(couleur, force) {
    if (this.modele) this.modele.flash.value.copy(couleur).multiplyScalar(force);
    else for (const { emissive } of this.lumineux) emissive.copy(couleur).multiplyScalar(force * (this.plante ? 0.14 : 0.5)); // sombre, elle blanchirait
  }

  laisserFantome(couleur, duree) {
    this.modele?.laisserFantome(couleur, duree);
  }

  // D'où part son énergie, dans le monde.
  foyer() {
    const { foyer } = this.electricite ?? this.phenomenes ?? {};
    if (foyer) return new THREE.Vector3().copy(foyer);
    return (this.tient ? this.trou.objet : this.halo).getWorldPosition(new THREE.Vector3());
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
  // (orientation imposée, en radians) et `celebre` (joue une mise en scène : voir sceneDe dans mouvement.js).
  maj(c, alpha, dt = 1 / 60) {
    const scene = sceneDe(c);
    if (scene && scene !== this.scene) this.tissus?.replacer();
    this.scene = scene;
    this.reflet?.retenir(c); // tant qu'il a encore la pose d'avant
    this.objet.visible = !c.estKO && !(c.invincibilite > 0 && Math.floor(c.invincibilite / 5) % 2 === 1) && !(c.imageEtat < this.scene?.apparait) && !this.ailleurs(c);
    this.objet.position.set(
      c.xPrecedent + (c.x - c.xPrecedent) * alpha,
      c.yPrecedent + (c.y - c.yPrecedent) * alpha,
      c.profondeur ?? 0,
    );
    this.objet.position.y -= Math.max(0, this.enfonce.suivre(c.etat === 'enfoui' ? ENFONCE : 0, 30, Math.min(dt, 0.05), 0.8)); // planté dans le sol
    this.pasAvant = this.pas;
    this.pas = 0;
    const attaque = c.etat === 'attaque' ? c.attaqueEnCours : null;
    const image = attaque && c.action.image;
    // Pendant l'arrêt à l'impact, le corps se fige avec le jeu : bras tendu pour celui qui frappe,
    // déjà secoué pour celui qui encaisse.
    const { coup } = this;
    this.coup = null;
    const nette = c.arretImpact > 0 && (coup || (aEffets(c) && attaque && image !== this.imagePosee));
    this.imagePosee = image;
    const h = c.arretImpact > 0 && !nette ? 0 : Math.min(dt, 0.05);
    this.temps += h;
    if (c.etat !== 'touche') this.tremblement = 0;
    else if (c.arretImpact > 0) this.objet.position.x += Math.sin(c.arretImpact * 2.5) * this.tremblement;
    this.majSecousses(c, attaque, h);
    this.craie = this.phenomenes?.craieDe(c, attaque, alpha) ?? null;
    if (this.fauteuil) {
      this.majTrou(c, attaque, animationsDe(c), alpha, h);
      this.rouler(c);
    }
    this.majPose(c, attaque, h, nette, coup);
    this.majVisage(c, h);
    this.majEnergie(c, attaque);
    this.plante?.maj(this, c, attaque, h);
    this.marecage?.maj(c, attaque, this.objet.position, this.objet.visible, alpha, h);
    this.dormeur?.maj(this, c, attaque, h);
    this.chambre?.maj(c, attaque, this.objet.position, this.objet.visible, alpha, h);
    this.objet.updateMatrixWorld(true);
    this.electricite?.maj(c, attaque, alpha, Math.min(dt, 0.05));
    this.accessoires?.maj(c, h);
    this.faune?.maj(c, attaque, this.objet.position, this.objet.visible, alpha, h);
    this.gravitation?.maj(c, attaque, this.objet.position, this.objet.visible, alpha, h);
    this.phenomenes?.maj(c, attaque, alpha, Math.min(dt, 0.05));
    this.reflet?.maj(c, Math.min(dt, 0.05));
    this.flammes?.maj(h, this.pose, this.fauteuil, this.objet.visible, this.taille.valeur);
    this.modele?.abimer(c, Math.min(dt, 0.05));
    this.aura?.maj(h, this.auraDe(c, attaque, alpha));
    const gomme = this.dessiner(c, attaque, alpha, h);
    for (const etoffe of this.etoffes) etoffe.maj(h, c.sens, this.temps, this.objet.position);
    this.tissus?.maj(h, { sens: c.sens, temps: this.temps, echelle: this.taille.valeur }, this.objet.visible && gomme < 0.3, this.modele.blessures?.buste);
    this.majTrainee(c, attaque, h);
    this.sillage?.maj(c, attaque, h, this.objet.position);
    for (const fantome of this.modele?.fantomes ?? []) fantome.maj(dt);
  }

  // Il a plié l'espace, et n'est plus ici : on ne le voit pas passer. Un personnage dessiné, lui, s'efface (dessiner).
  ailleurs({ etat, action }) {
    const { efface, transport } = (etat === 'attaque' && action?.coup) || {};
    return Boolean(transport && efface) && !this.crayon && action.image > efface[0] && action.image < efface[1];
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
    // Au bord d'un trou noir, les corps s'étirent.
    e *= 1 + this.capture.suivre(c.etat === 'captif' && c.captif.genre !== 'foudre' ? 0.09 + 0.045 * Math.sin(this.temps * 11) : 0, 14, h, 0.7);
    const t = this.taille.suivre(attaque?.geant ? TAILLE_GEANT : 1, 16, h, 0.6);
    const { x = 1, y = 1 } = this.phenomenes?.forme ?? {}; // comment l'espace l'étire
    this.rotation.scale.set((t * x) / Math.sqrt(e), t * e * y, (t * x) / Math.sqrt(e));
  }

  // Le trou noir qu'il forme entre ses pinces : il grossit pendant la charge, avale les coups, ou célèbre la victoire.
  majTrou(c, attaque, animations, alpha, h) {
    const image = c.action ? Math.max(0, c.action.image - 1 + alpha) : 0;
    const fete = this.scene?.trou;
    let tient = null;
    if (fete) tient = { ...fete, rayon: fete.rayon * portion(c.imageEtat, fete.de, fete.a), part: portion(c.imageEtat, fete.de - 14, fete.de + 8) };
    else if (attaque?.absorbe) {
      const [debut, fin] = attaque.absorbe;
      if (image < fin) tient = { ...(attaque.trou ?? TROU_ABSORBANT), part: portion(image, 0, debut) };
    } else if (attaque?.tir?.immobilise && !attaque.tir.duree && image < attaque.tir.images[0]) {
      const place = placeDuTir(attaque.tir, c.action.charge / CHARGE.max);
      const part = portion(image, 2, 12);
      tient = { ...place, rayon: place.rayon * part, part };
    }
    const lance = this.tient && !tient && attaque?.tir;
    this.tient = tient;
    this.trou.suivre(tient?.rayon > 0 ? tient : null, c.sens, h, Boolean(lance));
  }

  // Tous les mètres environ, on entend ses moteurs.
  rouler(c) {
    const force = c.sol && PAS[c.etat];
    const pas = this.lieu === undefined || !force ? 0 : Math.abs(this.objet.position.x - this.lieu);
    this.lieu = this.objet.position.x;
    this.parcouru += pas < 1 ? pas : 0;
    if (this.parcouru < 0.9 + force * 0.5 || !force) return;
    this.pas = force;
    this.parcouru = 0;
  }

  majPose(c, attaque, h, nette, coup) {
    const animations = animationsDe(c);
    const { scene } = this;
    const pose = scene ? poseSuite(scene, c.imageEtat) : poseDe(c);
    const image = c.action?.image ?? 0;
    const frappe = attaque && image >= attaque.duree.preparation && image < attaque.duree.preparation + attaque.duree.active;
    const raideur = attaque || c.etat === 'roulade' ? 45 : c.etat === 'course' || c.etat === 'sprint' ? 34 : 22;

    const { corps } = this;
    const fourreau = this.modele?.fourreau;
    fourreau?.maj(c, h, this.pasAvant);
    if (this.poignet) corps.arme = !fourreau?.rangee;
    // En courant, le bras droit ne se balance qu'une fois l'épée au fourreau.
    const tenue = !attaque && animations[c.etat]?.tenue;
    if (tenue) for (const cle of Object.keys(tenue)) pose[cle] = THREE.MathUtils.lerp(tenue[cle], pose[cle], fourreau?.libre ?? 0);
    const p = corps.poser(c, this.tient ? ecarter(pose, this.tient) : pose, { animations, coup, frappe, nette, raideur, h });
    this.pose = p;
    // Quand il se retourne, les épaules partent avant les hanches.
    if (!attaque) p.torsion += THREE.MathUtils.clamp(this.orientation.vitesse * 1.3, -26, 26);
    if (fourreau && !attaque) p.torsion += fourreau.torsion;

    const { souffle = 1, voute = 0 } = scene ? {} : this.selonDegats(animations[c.etat]);
    this.voute = THREE.MathUtils.damp(this.voute, attaque ? 0 : voute, 8, h);
    p.buste += this.voute;
    p.tete -= this.voute * 0.6;
    this.phaseSouffle += h * (2.2 + souffle);
    const respiration = c.etat === 'repos' ? Math.sin(this.phaseSouffle) * souffle : 0;
    this.bassin.position.set(p.avance, p.bassin + THREE.MathUtils.clamp(respiration, -1.4, 1.4) * 0.012, 0);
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
    this.figure.maj(this.figureDe(c, attaque, animations), c.sens, h, c.action?.angle);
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
    } else if (scene?.tourne) {
      const [, tourne] = scene.tourne.findLast(([debut]) => debut <= c.imageEtat);
      face = this.orientation.suivre(-tourne * DEG, 5.5, h, 1);
    } else if (c.regard !== undefined) {
      face = this.orientation.suivre(c.regard, 9, h, 1);
    } else {
      const sens = attaque && dosTourne(attaque, image) ? -c.sens : c.sens;
      const { part, tourne } = this.figure;
      const vers = faceDe(sens) + ((c.sens > 0 ? -tourne * DEG : tourne * DEG - Math.PI) - faceDe(sens)) * part;
      face = this.orientation.suivre(vers, attaque ? 45 : 26, h, 0.9);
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
    if (this.fauteuil) {
      // Un fauteuil ne fait pas de galipette : il file en pivotant sur ses roues.
      this.rotation.rotation.y += roue;
      this.biais = planDe(face) - face;
      this.tourne = -planDe(face) / Math.PI; // 0 : il regarde à droite ; 1 : à gauche
      this.fauteuil.blessures = this.modele?.blessures;
      if (!this.modele) this.fauteuil.appliquer(this, p, { souffle: respiration, sol: Boolean(c.sol) }, h);
    }
    if (this.modele) this.majModele(c, attaque, p, { souffle: respiration, boule, figure: this.figure }, h);

    this.bulle.visible = c.etat === 'garde' && c.bouclier > 0; // brisé, il éclate alors que la garde est encore levée
    if (this.bulle.visible) {
      const { couleur, temps, choc } = this.bulle.material.uniforms;
      couleur.value.copy(NIVEAUX_BOUCLIER[Math.min(c.bouclier, 3) - 1]);
      temps.value = this.temps;
      choc.value *= Math.exp(-h * 9);
      this.bulle.scale.setScalar(0.75 + c.bouclier * 0.09 + Math.sin(this.temps * 9) * 0.008 + choc.value * 0.06);
    }
  }

  // Pose en volume que demande l'animation en cours : un nom de src/data/figures.js, ou rien.
  // `figure` : la même du début à la fin ; `figures` : datées, et reprises au début après `periodeFigures` images.
  // `jusquAuBout` : elles ne se relâchent pas avant la fin du coup ; une dernière figure `null` dit quand.
  // `selonDegats` : à partir de `des` % de dégâts, d'autres poses datées, un `souffle` plus ample, un dos plus voûté (`voute`).
  // `inscrit` : les deux poses de la main qui écrit, quand il vient d'analyser un coup.
  figureDe(c, attaque, animations) {
    const { scene } = this;
    const animation = scene ?? animations[attaque ? attaque.animation : c.etat];
    if (!animation?.figure && !animation?.figures) return null;
    let image = c.imageEtat;
    if (attaque && !scene) {
      ({ image } = c.action);
      const { preparation, active, recuperation } = attaque.duree;
      if (!animation.jusquAuBout && image > preparation + active + recuperation * 0.55) return null; // elle se relâche avant la fin du geste
    }
    if (animation.figure) return animation.figure;
    if (c.action?.note && animation.inscrit) return animation.inscrit[(image >> 2) % 2]; // il note ce qu'il vient d'apprendre
    const { figures, periodeFigures = Infinity } = this.selonDegats(animation);
    return figures.findLast(([debut]) => debut <= image % periodeFigures)?.[1];
  }

  selonDegats(animation) {
    const degats = this.modele?.blessures?.total ?? this.dessine?.degats ?? 0;
    return animation?.selonDegats?.findLast(({ des }) => degats >= des) ?? animation ?? {};
  }

  // Ce que montre son aura à cet instant : le double qui frappe pour lui, et les flammes qui l'entourent.
  auraDe(c, attaque, alpha) {
    const { x, y } = this.objet.position;
    const charge = (c.action?.charge ?? 0) / CHARGE.max;
    const jauge = c.jauge / 100;
    let intensite = c.auraPleine ? 0.6 : 0;
    if (attaque?.recolte) intensite = 0.6 + 0.9 * jauge;
    else if (attaque?.charge || attaque?.vise) intensite = Math.max(intensite, 0.25 + 0.75 * charge);
    else if (attaque?.contre || attaque?.stand) intensite = Math.max(intensite, 0.5);
    if (attaque?.ultime || attaque?.onde) intensite = 1.2;
    return { x, y, visible: this.objet.visible, stand: this.standDe(c, attaque, alpha, charge), intensite, clarte: Math.max(charge, c.auraPleine ? 0.55 : attaque?.recolte ? jauge * 0.5 : 0) };
  }

  // Ce que ses gants tracent, et ce qu'il efface de lui-même. Renvoie la part de lui qui est gommée, de 0 à 1.
  dessiner(c, coup, alpha, h) {
    if (!this.crayon) return 0;
    const { x, y } = this.objet.position;
    const image = coup ? Math.max(0, c.action.image - 1 + alpha) : 0;
    const main = this.extremites.gantD.getWorldPosition(new THREE.Vector3());
    this.crayon.maj(h, c, { coup, image, x, y, main, visible: this.objet.visible });
    if (this.crayon.tourne) this.laisserFantome(this.eclat, 0.55);
    if (!coup?.efface) {
      this.modele?.effacer(0);
      return 0;
    }
    // Il s'efface dans les cinq images qui précèdent, et se redessine dans les quatre qui suivent.
    const [debut, fin] = coup.efface;
    const gomme = THREE.MathUtils.clamp(Math.min((image - debut + 5) / 5, (fin + 4 - image) / 4), 0, 1);
    if (this.modele) this.modele.effacer(gomme);
    else this.rotation.visible = gomme < 0.5;
    return gomme;
  }

  // Le double se tient sur la zone de frappe ; avec `socle`, il grandit sous ses pieds et le soulève.
  standDe(c, attaque, alpha, clarte) {
    const { stand, trajet, duree } = attaque ?? {};
    if (!stand) return null;
    const { x, y } = this.objet.position;
    const image = Math.max(0, c.action.image - 1 + alpha);
    if (image < duree.preparation - 1 || image >= duree.preparation + duree.active) return null;
    if (stand.socle) {
      const monte = THREE.MathUtils.clamp(((image - trajet.debut) * trajet.vy) / 60, 0.2, stand.echelle * 1.9);
      return { x, y: y - monte / 2, echelle: monte / 1.9, clarte, devant: 0 };
    }
    const zone = zoneDe(attaque, { ...c.action, image });
    const t = (image - duree.preparation) / duree.active;
    const echelle = (stand.echelle + ((stand.echelleFin ?? stand.echelle) - stand.echelle) * Math.max(0, t)) * (1 + 0.22 * clarte);
    return { x: x + zone.x * c.sens, y: y + zone.y, echelle, clarte, devant: 1 };
  }

  majModele(c, attaque, p, nuances, h) {
    const animation = attaque && animationsDe(c)[attaque.animation];
    const image = c.action?.image ?? 0;
    const frappe = attaque && image >= attaque.duree.preparation - 2 && image <= attaque.duree.preparation + attaque.duree.active + 2;
    const penche = Math.abs(Math.sin(this.pivot.rotation.z / 2)) > 0.15;
    this.modele.suivre(this, p, {
      ...nuances,
      auSol: Boolean(c.sol) && !penche,
      sol: Boolean(c.sol),
      course: c.etat === 'sprint' ? 1 : c.etat === 'course' ? 0.8 : 0,
      membre: animation?.membre,
      frappe: frappe ? 1 : 0,
      craie: this.craie,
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
    const blesse = SOUFFRANTS.has(c.etat);
    const force = Boolean(attaque) && (frappe || (c.action.charge ?? 0) > 0);
    const pose = this.figure.part;
    const calme = Boolean(this.fauteuil); // ce sont ses bras qui forcent : lui garde son léger sourire
    const { mimique } = FIGURES[this.figure.nom] ?? {};
    const joie = this.scene ? aLImage(this.scene.sourire ?? 1, c.imageEtat) : aLImage(animation?.sourire, image) ?? this.sourire;
    const degats = this.modele.blessures?.total ?? 0;
    this.modele.grimacer({
      cligne: this.temps % 3.4 < 0.12 ? 1 : 0,
      douleur: blesse ? (calme ? 0.3 : 1) : 0,
      effort: calme ? 0 : force ? 1 - pose : c.etat === 'porte' ? 0.6 : 0,
      sourire: blesse ? 0 : calme ? (this.scene ? 1 : 0.45) : (0.2 + 0.8 * pose) * (joie ?? 0),
      langue: (mimique?.langue ?? 0) * pose,
      sourcil: (mimique?.sourcil ?? 0) * pose,
      // Plus il encaisse, plus il a l'air d'un savant sorti d'une explosion.
      ebouriffe: Math.min(1, degats / 90) ** 0.8,
      pan: degats > 38 ? 1 : 0, // jamais à moitié sorti
      mains: { G: p.mainG, D: p.mainD },
      contracte: Math.max(force ? 1 : 0, attaque || this.scene ? pose : pose * 0.4),
    }, h);
  }

  // Garde le bras armé et la lame dans le plan du jeu, quelle que soit la torsion du corps.
  viserLame(p, face) {
    const plan = planDe(face) + (this.rotation.rotation.y - face);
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
    const blesse = SOUFFRANTS.has(c.etat);
    const cligne = this.temps % 3.4 < 0.12;
    for (const oeil of this.yeux) oeil.scale.y = blesse ? 0.3 : cligne ? 0.1 : 1;

    // Un smash en charge scintille et tremble.
    const charge = c.action?.charge ?? 0;
    const enCharge = charge > 0 && c.action.image < c.attaqueEnCours.duree.preparation;
    if (enCharge) this.objet.position.x += Math.sin(charge * 2.4) * 0.04;
    // La victime qui se débat gigote.
    if ((c.etat === 'tenu' || c.etat === 'captif') && c.agitation > 0) this.objet.position.x += Math.sin(c.agitation * 2.1) * 0.09;

    // Un seul message à la fois, du plus urgent au plus discret.
    const contre = c.action?.coup.contre;
    if (this.flashRestant > 0) this.illuminer(BLANC, (this.flashRestant / 8) * 2);
    else if (contre && c.action.image >= contre.debut && c.action.image < contre.fin) this.illuminer(this.aura ? this.energie : BLEU, this.aura ? 0.5 : 1.6);
    else if (enCharge) this.illuminer(this.energie, ((charge % 10 < 5 ? 0.35 : 0.1) + charge / 90) * (this.tient ? 0.3 : 1)); // un trou noir éclaire déjà
    else if (c.captif?.genre === 'foudre') this.illuminer(BLEU, 0.3 + 0.25 * Math.sin(this.temps * 61));
    else if (c.etat === 'captif') this.illuminer(BRAISE, 0.55 + 0.2 * Math.sin(this.temps * 23)); // éclairé par le disque
    else if (c.enArmure) this.illuminer(this.energie, 0.7 + 0.35 * Math.sin(this.temps * 40));
    else this.illuminer(BLANC, c.intangible ? 0.55 : 0); // les coups passent à travers
    this.flashRestant = Math.max(0, this.flashRestant - h * 40);
  }

  // Jauge pleine, spéciale en charge : l'énergie du personnage se voit dans son gant, sur sa lame, ou tout autour de lui.
  majEnergie(c, attaque) {
    const image = c.action?.image ?? 0;
    const part = (c.action?.charge ?? 0) / CHARGE.max;
    const { preparation = 0, active = 0 } = attaque?.duree ?? {};
    const accompli = Boolean(this.faune ?? this.gravitation) && image >= preparation + active; // le vivant, ou la gravité, a fait le reste : il range ses affaires
    let niveau = 0;
    if (attaque && aEffets(c) && !this.aura && !this.tient && !this.electricite && !this.phenomenes) {
      if (attaque.charge && image < attaque.duree.preparation && (attaque.chargeTouche || part > 0)) niveau = 0.2 + 0.8 * part;
      else if (attaque.contre && image >= attaque.contre.debut && image < attaque.contre.fin) niveau = 0.15;
      else if ((attaque.concentration || attaque.ultime) && !accompli && !this.gravitation) niveau = 0.6;
    }
    const pleine = this.phenomenes && attaque ? false : (c.jauge >= 100 && !c.auraPleine && !this.faune && !this.gravitation) || (attaque?.niveau === 'ko' && !accompli); // ses phénomènes parlent d'eux-mêmes
    const teinte = pleine ? OR : this.energie;
    const vibre = 1 + 0.12 * Math.sin(this.temps * (pleine ? 14 : 30));
    this.halo.visible = niveau > 0 || pleine;
    if (this.halo.visible) {
      const { couleur, longueur, large } = this.halo.material.uniforms;
      longueur.value = this.poignet ? EPEE.longueur : 0;
      large.value = (this.poignet ? 0.16 + (pleine ? 0.16 : niveau * 0.18) : pleine ? 0.62 : 0.28 + niveau * 0.62) * vibre;
      couleur.value.copy(teinte).multiplyScalar(pleine ? 1.7 : 0.8 + niveau * 2.2);
      // Dans une pose en volume, la lueur suit la main que l'on voit.
      if (this.enVolume) this.halo.position.copy(this.extremites.gantD.worldToLocal(this.membreVu('gantD', c.sens).bout));
      else if (!this.poignet) this.halo.position.set(0, -0.05, 0);
    }
    const force = Math.max(pleine ? 1.1 + 0.5 * Math.sin(this.temps * 14) : niveau * 1.6, this.electricite?.lueur ?? 0);
    if (this.modele) this.modele.energie.value.copy(teinte).multiplyScalar(force);
    else for (const lisible of [this.gants, this.pointe]) lisible?.emissive.copy(teinte).multiplyScalar(force * 0.5);
  }

  // Sillage derrière le poing ou le pied qui frappe, ou derrière les deux (`membre2`).
  majTrainee(c, attaque, h) {
    const geste = attaque && animationsDe(c)[attaque.animation];
    const animation = geste?.faune && geste.faune !== 'sacoche' ? null : geste; // c'est alors un animal qui frappe, pas son bras
    this.trainees.forEach((trainee, i) => this.majSillage(trainee, i ? animation?.membre2 : animation?.membre ?? (animation?.epi && 'epi'), c, attaque, h));
  }

  majSillage(trainee, membre, c, attaque, h) {
    const { ruban } = trainee;
    const image = c.action?.image ?? 0;
    const active = membre && !attaque.phenomene && image >= attaque.duree.preparation - 2 && image <= attaque.duree.preparation + attaque.duree.active + 3;
    if (h > 0) {
      for (const point of trainee.points) point.age += active ? h : h * 2;
      if (active) this.tracer(trainee, membre, c.sens, h);
      trainee.points = trainee.points.filter((point) => point.age < DUREE_TRACE).slice(0, POINTS_TRACE);
    }
    if (active) {
      // Un coup léger laisse un simple souffle ; un coup puissant, la couleur du personnage.
      const fort = attaque.charge || attaque.niveau === 'fort' || attaque.degats >= 13;
      ruban.reglages.couleur.value.copy(attaque.niveau === 'ko' ? OR : fort ? this.energie : SOUFFLE).multiplyScalar(attaque.niveau === 'ko' ? 2.4 : fort ? 1.6 : 0.4);
      this.ampleur = attaque.niveau === 'ko' ? 0.62 : fort ? 0.46 : 0.26;
    }
    ruban.maille.visible = trainee.points.length > 1;
    if (!ruban.maille.visible) return;
    ruban.reglages.force.value = 1 - trainee.points[0].age / DUREE_TRACE;
    ruban.dessiner(trainee.points, this.ampleur * this.taille.valeur, this.objet.position);
  }

  // Une pose en volume (figures.js) place les membres ailleurs que le jeu, et les échange quand il regarde à gauche.
  get enVolume() {
    return Boolean(this.modele) && this.figure.part >= 0.5;
  }

  // Le côté du corps, G ou D, où l'on voit un membre du jeu.
  coteVu(membre, sens) {
    return (membre.at(-1) === 'G') === (sens > 0 || !this.enVolume) ? 'G' : 'D';
  }

  // Quelques points du corps, dans le monde : le courant qui l'électrocute court de l'un à l'autre.
  reperes() {
    const os = this.modele?.os;
    const lieux = os ? REPERES.map((nom) => os[nom]).filter(Boolean) : [this.tete, this.torse, this.bassin, ...Object.values(this.extremites)];
    return lieux.map((o) => {
      const lieu = o.getWorldPosition(new THREE.Vector3());
      lieu.z += 0.13; // sur la peau, plutôt qu'au milieu du corps
      return lieu;
    });
  }

  // Bout et racine du membre qui frappe, dans le monde.
  membreVu(membre, sens) {
    if (this.plante) return this.plante.membre(membre);
    const [bout, axe] = [new THREE.Vector3(), new THREE.Vector3()];
    if (!this.enVolume) {
      this.extremites[membre].getWorldPosition(bout);
      this[RACINES[membre]].getWorldPosition(axe);
      return { bout, axe, enVolume: false };
    }
    const { os } = this.modele;
    const cote = this.coteVu(membre, sens);
    const [racine, milieu, fin] = membre.startsWith('gant') ? ['bras', 'avant', 'main'] : ['cuisse', 'tibia', 'pied'];
    const pli = os[milieu + cote].getWorldPosition(new THREE.Vector3());
    os[fin + cote].getWorldPosition(bout);
    bout.addScaledVector(pli.sub(bout).normalize(), -0.09 * this.taille.valeur); // du poignet au poing
    os[racine + cote].getWorldPosition(axe);
    return { bout, axe, enVolume: true };
  }

  // Entre deux images, le poing ou le pied décrit un arc autour de l'épaule ou de la hanche — ou à plat, autour du
  // corps, quand il tourne sur lui-même : le tracé suit cet arc, même quand tout le geste tient en une seule image.
  tracer(trainee, membre, sens, h) {
    const { bout, axe, enVolume } = this.membreVu(membre, sens);
    if (enVolume !== trainee.enVolume) trainee.points = [];
    const lacet = this.rotation.rotation.y;
    const pivote = Math.abs(lacet - trainee.lacet) > 0.2;
    Object.assign(trainee, { enVolume, lacet });
    const centre = this.objet.position.x;
    const [dx, dy] = pivote ? [bout.x - centre, -bout.z] : [bout.x - axe.x, bout.y - axe.y];
    const nouveau = { membre, axe, centre, x: bout.x, y: bout.y, z: bout.z, rayon: Math.hypot(dx, dy), angle: Math.atan2(dy, dx), age: 0 };
    let avant = trainee.points[0];
    const ecart = avant?.membre === membre ? Math.hypot(bout.x - avant.x, bout.y - avant.y) : Infinity;
    if (ecart < 0.01) return;
    // Autre membre, ou combattant déplacé d'un coup : la traînée repart de zéro.
    if (ecart > 2.5) {
      trainee.points = [nouveau];
      return;
    }
    const { lerp } = THREE.MathUtils;
    const [ax, ay] = pivote ? [avant.x - avant.centre, -avant.z] : [avant.x - avant.axe.x, avant.y - avant.axe.y];
    avant = { ...avant, rayon: Math.hypot(ax, ay), angle: Math.atan2(ay, ax) };
    const tour = THREE.MathUtils.euclideanModulo(nouveau.angle - avant.angle + Math.PI, Math.PI * 2) - Math.PI;
    const long = pivote ? Math.abs(tour) * nouveau.rayon : ecart;
    // Un cercle à plat, vu de côté : la bande garde sa hauteur au lieu de se vriller à chaque extrémité.
    const debout = nouveau.debout = pivote && Math.abs(bout.y - avant.y) < long * 0.4;
    const n = Math.min(pivote ? 12 : 16, Math.ceil(long / 0.06));
    for (let i = 1; i <= n; i += 1) {
      const t = i / n;
      const angle = avant.angle + tour * t;
      const rayon = lerp(avant.rayon, nouveau.rayon, t);
      const [cos, sin] = [Math.cos(angle) * rayon, Math.sin(angle) * rayon];
      const point = i === n ? nouveau : pivote
        ? { x: lerp(avant.centre, centre, t) + cos, y: lerp(avant.y, bout.y, t), z: -sin, debout }
        : { x: lerp(avant.axe.x, axe.x, t) + cos, y: lerp(avant.axe.y, axe.y, t) + sin, z: lerp(avant.z, bout.z, t) };
      point.age = h * (1 - t);
      if (this.devantVisage(point)) trainee.points = [];
      trainee.points.unshift(point);
    }
  }

  // Ses bras partent de derrière sa tête : leur traînée ne commence qu'une fois son visage dépassé.
  devantVisage({ x, y }) {
    if (!this.fauteuil) return false;
    const { x: tx, y: ty } = (this.modele?.os.tete ?? this.tete).getWorldPosition(new THREE.Vector3());
    return Math.hypot(x - tx, y - ty - 0.1) < 0.4 * this.taille.valeur;
  }

  detruire() {
    this.flammes?.detruire();
    this.trou?.detruire();
    this.aura?.detruire();
    this.crayon?.detruire();
    this.electricite?.detruire();
    this.accessoires?.detruire();
    this.phenomenes?.detruire();
    this.marecage?.detruire();
    this.chambre?.detruire();
    this.faune?.detruire();
    this.gravitation?.detruire();
    this.reflet?.detruire();
    this.tissus?.detruire();
    this.modele?.detruire();
  }
}
