// Stephen Hawking dans son fauteuil : le poids de la machine, puis la pose de ses roues, de ses vérins et de l'homme assis.
// Le jeu décide où sont les deux pinces (src/data/personnages/hawking.js) : elles y sont exactement, là où les coups
// touchent. Ce fichier ne fait que trouver comment les bras y mènent. Purement visuel.
import * as THREE from 'three';
import { BRAS_ROBOT } from '../data/fauteuil.js';
import { ARTICULATIONS, MACHINE, Ressort, interpoler } from './mouvement.js';

const { clamp, damp, lerp } = THREE.MathUtils;
const DEG = Math.PI / 180;
const doux = (v, de = 0, a = 1) => { const t = clamp((v - de) / (a - de), 0, 1); return t * t * (3 - 2 * t); };
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

// ---------- le poids du fauteuil ----------
const NEUTRE = Object.fromEntries(ARTICULATIONS.map((cle) => [cle, 0]));
const SUIVIES = [...MACHINE, 'hauteur'];
const PLACES = ['gx', 'gy', 'gz', 'dx', 'dy', 'dz'];
const SANS_ELAN = new Set(['gp', 'dp', 'pousse', 'jets', 'lie']); // ne dépassent jamais ce qu'on leur demande
const EMPORTE = 12; // m/s : au-delà, le fauteuil tangue et part en vrille
const RENVERSE = -46; // incliné sur le dossier, soutenu par ses bras (pose `aterre`)
// Ce qui peut toucher le sol, de profil : [x, y, rayon].
const COQUE = [[-0.2, 0.2, 0.2], [0.42, 0.1, 0.1], [0.62, 0.14, 0.03], [-0.42, 0.95, 0.06], [-0.34, 1.32, 0.05]];
const INCLINAISON = [-58, 48]; // même projeté très fort, il ne se retourne jamais : ses gyroscopes le redressent
// Autour de quoi il s'incline : ses grandes roues, ses roulettes, ou son centre quand il est en l'air.
const ESSIEU = [-0.2, 0.2];
const ROULETTES = [0.42, 0.1];
const CENTRE = [-0.02, 0.66];

export class Assise {
  constructor() {
    this.ressorts = null; // un par commande de la pose
    this.bascule = new Ressort(0);
    this.vrille = new Ressort(0); // tourné vers la caméra ou vers le fond
    this.flexion = new Ressort(0); // les suspensions encaissent une réception, en mètres
    this.penche = new Ressort(0); // se cabre en démarrant, pique au freinage
    this.dos = new Ressort(0); // l'homme sent ces mouvements : son buste, puis sa tête
    this.nuque = new Ressort(0);
    this.vrac = false; // projeté fort : il tangue et tourne
    this.releve = null; // en train de se redresser : { duree, angle, t }
    this.air = 0; // 0 au sol, 1 en l'air
    this.avant = { x: 0, y: 0 };
    this.auSol = true;
    this.vitesseChute = 0;
    this.etat = null;
    this.cote = 1;
    this.temps = 0;
    this.heurt = 0; // il vient de tomber sur le sol : vitesse du choc, 0 sinon
  }

  // Même usage que Souplesse.poser (souplesse.js). Renvoie la pose, avec `socle` : { x, y, angle } du fauteuil,
  // et `dos`, `nuque` : ce que l'homme assis ressent, en degrés.
  poser(c, voulue, { animations, coup, frappe, nette, raideur, h }) {
    this.ressorts ??= Object.fromEntries(SUIVIES.map((cle) => [cle, new Ressort(voulue[cle] ?? 0)]));
    const { ressorts } = this;
    const recu = coup && c.etat === 'touche';
    if (recu) this.frapper(c, coup);
    const pas = recu ? 0 : h;
    this.observer(c, pas);
    const visee = this.viser(c, voulue, animations);
    this.peser(c, pas);
    const p = { ...NEUTRE };
    for (const cle of SUIVIES) {
      const ressort = ressorts[cle];
      const cible = visee[cle] ?? 0;
      if (pas === 0) p[cle] = ressort.valeur;
      else if (nette) p[cle] = ressort.fixer(cible, h);
      // Au moment de l'impact la pince est à sa place ; le reste du temps, le bras a de l'inertie.
      else if (frappe) p[cle] = ressort.fixer(ressort.valeur + (cible - ressort.valeur) * 0.8, h);
      else p[cle] = SANS_ELAN.has(cle) ? ressort.suivre(cible, 30, h, 1) : ressort.suivre(cible, this.vrac ? 9 : raideur, h, 0.74);
    }
    this.incliner(c, visee, { nette, frappe, raideur }, pas);
    this.vrille.suivre(this.vrac ? this.cote * 48 : 0, this.vrac ? 5 : 11, pas, 0.7);
    p.assise -= clamp(this.flexion.suivre(0, 19, pas, 0.42), -0.05, 0.16);
    p.bascule = this.bascule.valeur;
    p.dos = this.dos.valeur;
    p.nuque = this.nuque.valeur;
    p.socle = this.asseoir(c, p, pas);
    return p;
  }

  // Coup reçu : un choc en haut le renverse, un choc dans les roues le fait piquer du nez ou se cabrer.
  frapper(c, { y }) {
    const force = Math.hypot(c.vx, c.vy);
    const levier = clamp((y - c.y - CENTRE[1]) / 0.6, -1, 1);
    const vers = Math.sign(c.vx * c.sens) || -1;
    this.vrac = force >= EMPORTE;
    this.releve = null;
    this.cote = -this.cote;
    const elan = vers * (levier < 0 ? levier - 0.25 : levier + 0.25) * force;
    this.bascule.valeur += clamp(elan * 0.9, -11, 11);
    this.bascule.vitesse = elan * (this.vrac ? 20 : 14);
    this.vrille.vitesse += this.cote * force * 12;
    this.nuque.vitesse += vers * force * 22;
    this.dos.vitesse += vers * force * 5;
    // Les pinces lâchent tout et partent avec le choc.
    for (const [cle, part] of [['gx', 0.35], ['dx', 0.24]]) this.ressorts[cle].vitesse += c.vx * c.sens * part;
    for (const [cle, part] of [['gy', 0.18], ['dy', 0.3]]) this.ressorts[cle].vitesse += c.vy * part;
    this.avant = { x: c.vx * c.sens, y: c.vy };
  }

  observer(c, h) {
    this.heurt = 0;
    this.temps += h;
    if (c.estKO) Object.assign(this, { vrac: false, releve: null, auSol: false, vitesseChute: 0 });
    if (h === 0) return;
    const auSol = Boolean(c.sol);
    const debout = c.etat !== 'aterre';
    if (auSol && !this.auSol && this.vitesseChute > 2) {
      this.flexion.vitesse += Math.min(this.vitesseChute, 18) * (debout ? 0.19 : 0.12);
      this.nuque.vitesse += this.vitesseChute * 9;
    }
    if (!debout && this.etat !== 'aterre' && this.vitesseChute >= 3) this.heurt = this.vitesseChute;
    if (c.releve > 0 && !this.releve && ['aterre', 'culbute', 'touche'].includes(this.etat) && debout) {
      this.releve = { duree: c.releve + 1, angle: this.bascule.valeur, t: 0 };
    }
    if (this.releve) this.releve.t = 1 - c.releve / this.releve.duree;
    if (this.releve && (c.releve === 0 || !['repos', 'garde', 'accroupi'].includes(c.etat))) this.releve = null;
    if (!['touche', 'culbute', 'aterre'].includes(c.etat)) this.vrac = false;
    else if (c.etat !== 'touche') this.vrac = debout;
    if (!auSol) this.vitesseChute = Math.max(0, -c.vy);
    else if (this.auSol) this.vitesseChute = 0;
    this.auSol = auSol;
    this.etat = c.etat;
    this.air = damp(this.air, auSol ? 0 : 1, 14, h);
  }

  // La pose à viser. Il se relève en poussant le sol de ses deux bras.
  viser(c, voulue, animations) {
    if (!this.releve) return voulue;
    const { t, angle } = this.releve;
    const p = interpoler(animations.aterre.pose, voulue, doux(t, 0.42, 0.95));
    p.bascule = angle * (1 - doux(t, 0.08, 0.72));
    p.hauteur += 0.1 * Math.sin(Math.PI * clamp(t * 1.4, 0, 1));
    return p;
  }

  // L'élan et la pesanteur agissent sur les bras, sur les suspensions et sur l'homme.
  peser(c, h) {
    if (h === 0) return;
    const { ressorts, avant } = this;
    const x = c.vx * c.sens;
    const [dx, dy] = [clamp(x - avant.x, -14, 14), clamp(c.vy - avant.y, -14, 14)];
    const part = c.etat === 'attaque' || c.etat === 'porte' ? 0 : this.vrac ? 0.7 : 0.3;
    for (const cle of PLACES) {
      if (cle.endsWith('x')) ressorts[cle].vitesse -= dx * part;
      else if (cle.endsWith('y')) ressorts[cle].vitesse -= dy * part * 0.7;
    }
    const pousse = clamp(dx / h, -130, 130);
    this.penche.suivre(c.sol && !this.vrac ? clamp(-pousse * 0.075, -8, 7) : 0, 15, h, 0.55);
    // En l'air il penche un peu du côté où il va.
    const file = c.sol || this.vrac ? 0 : clamp(x * 0.55, -6, 6);
    this.file = damp(this.file ?? 0, file, 7, h);
    const leve = c.celebre && c.imageEtat > 40 ? -11 : 0; // il regarde le trou noir qu'il vient de faire naître
    this.dos.suivre(clamp(-pousse * 0.022, -2.6, 2.6), 13, h, 0.5);
    this.nuque.suivre(clamp(-pousse * 0.09, -9, 9) + leve + (c.etat === 'aterre' ? 16 : 0), 11, h, 0.5);
    this.dos.valeur = clamp(this.dos.valeur, -5, 5);
    this.nuque.valeur = clamp(this.nuque.valeur, -17, 20);
    this.avant = { x, y: c.vy };
  }

  incliner(c, visee, { nette, frappe, raideur }, h) {
    const { bascule } = this;
    if (h === 0) return;
    if (this.vrac) {
      // Il tangue lourdement ; en retombant, il part en arrière, sur son dossier.
      bascule.suivre(c.vy < 1 ? RENVERSE * 0.6 : 0, 5.5, h, 0.32);
      bascule.valeur = clamp(bascule.valeur, ...INCLINAISON);
      return;
    }
    let cible = visee.bascule ?? 0;
    if (c.etat === 'captif') cible += -14 + 9 * Math.sin(this.temps * 3.1);
    else if (!this.releve && c.etat !== 'aterre') cible += this.penche.valeur + this.file;
    if (nette || this.releve) bascule.fixer(cible, h);
    else if (frappe) bascule.fixer(bascule.valeur + (cible - bascule.valeur) * 0.6, h);
    else bascule.suivre(cible, c.etat === 'attaque' ? raideur * 0.6 : 14, h, c.etat === 'aterre' ? 0.4 : 0.55);
  }

  // Place du fauteuil : incliné autour de ce qui le porte, et jamais à travers le sol.
  asseoir(c, p) {
    const angle = p.bascule * DEG;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const appui = angle < 0 ? ESSIEU : ROULETTES;
    const centre = [0, 1].map((i) => lerp(appui[i], CENTRE[i], this.air));
    // Rotation vers l'avant : (x, y) → (x cos + y sin, −x sin + y cos).
    const x = centre[0] - (centre[0] * cos + centre[1] * sin);
    let y = centre[1] - (-centre[0] * sin + centre[1] * cos) + p.hauteur;
    if (c.sol) {
      const bas = Math.min(...COQUE.map(([a, b, r]) => -a * sin + b * cos - r));
      y = Math.max(y, -bas + (c.etat === 'aterre' || this.releve ? Math.min(p.hauteur, 0.1) : 0));
    }
    return { x, y, angle: p.bascule };
  }
}

// ---------- la pose ----------
const { epaule: EPAULE, haut: HAUT, avant: AVANT, pince: PINCE, rallonge: RALLONGE } = BRAS_ROBOT;
const TENDU = 1.42; // au-delà de cette distance, le bras s'allonge
const COTES = [['G', -1, 'g', 'd'], ['D', 1, 'd', 'g']]; // −1 : vers le fond quand il regarde à droite
const VOIE = 0.275; // du milieu du fauteuil à une grande roue
const [GRANDE, PETITE] = [0.2, 0.1]; // rayons des roues
// D'où part chaque jet, et vers où. Ceux des côtés passent sous les repose-pieds et sous les roues.
const JETS = { tuyere: [[0, -0.245, 0], [0, -1, 0]], avant: [[0.22, 0.075, 0], [0.925, -0.38, 0]], arriere: [[0.1, 0.075, 0], [-0.925, -0.38, 0]] };

// Ses tôles finissent par tomber : l'articulation, la place du morceau sur elle, et le niveau de dégâts où la carte
// de la forge l'efface (PLAQUES, dans forge/blessures.py).
const TOLES = [['avant', [0.02, 0.27, 0], 0.585], ['avant', [-0.04, 0.27, 0], 0.63], ['bras', [0, 0.35, 0.03], 0.675], ['avant', [0, 0.27, 0.03], 0.72], ['bras', [0, 0.35, -0.03], 0.765], ['capot', [0.16, 0.08, 0], 0.72]];
const GROUPE = [-0.47, 0.88, 0]; // le groupe hydraulique, derrière le dossier : c'est lui qui fume

const vec = () => new THREE.Vector3();
const quat = () => new THREE.Quaternion();
const matrice = new THREE.Matrix4();
const place = { x: 0, y: 0, z: 0, p: 0 };
const [but, epaule, coude, poignet, sens, pole, pli, axe, travers, vise, lieu, avantBras] = Array.from({ length: 12 }, vec);
const [qSocle, qHaut, qAvant, qPince, qTour, qBiais, qSiege] = Array.from({ length: 7 }, quat);

// Orientation d'un segment de bras : au repos il monte le long de y, et sa charnière est tournée vers −z.
function repere(charniere, long, cible) {
  axe.copy(charniere).normalize();
  travers.crossVectors(axe, long).normalize();
  axe.crossVectors(long, travers).normalize();
  return cible.setFromRotationMatrix(matrice.makeBasis(travers, long, axe.negate()));
}

export class Fauteuil {
  // `machine` : articulations du fauteuil par nom, au repos sans rotation ; `homme` : celles de l'homme assis, s'il y en a un.
  constructor(machine, homme = null) {
    this.machine = machine;
    this.homme = homme;
    this.altitudes = {}; // pas de pieds, donc pas de bruits de pas
    this.repos = Object.fromEntries(Object.entries(machine).map(([nom, o]) => [nom, o.position.clone()]));
    this.bassin = homme?.bassin.position.clone().sub(this.repos.siege);
    this.bras = Object.fromEntries(COTES.map(([c]) => [c, {
      pole: null, rallonge: 0, tic: 0,
      doigts: [1, 2, 3].map((n) => {
        const { x, z } = this.repos[`doigt${n}${c}`];
        return new THREE.Vector3().crossVectors(Y, lieu.set(x, 0, z).normalize()).normalize();
      }),
    }]));
    this.roues = { G: 0, D: 0, petites: 0, vitesse: 0 };
    this.fourche = new Ressort(0);
    this.cardan = new Ressort(0);
    this.capots = { G: new Ressort(0), D: new Ressort(0) };
    this.avant = null;
    this.blessures = null; // dégâts visibles (blessures.js) : roues voilées, garde-boue qui pendent, pinces qui tressautent
    this.tombees = new Set(); // tôles perdues
  }

  // `vue` : le combattant affiché ; `p` : la pose rendue par Assise ; `h` : secondes écoulées.
  appliquer(vue, p, etat, h = 1 / 60) {
    const { machine: m, repos } = this;
    qSocle.setFromAxisAngle(Z, -p.socle.angle * DEG);
    m.chassis.position.set(p.socle.x, p.socle.y, 0);
    m.chassis.quaternion.copy(qSocle);
    m.siege.position.copy(repos.siege);
    m.siege.position.y += p.assise;
    this.rouler(vue, p, etat, h);
    this.asseoir(p, etat);
    qBiais.setFromAxisAngle(Y, vue.biais ?? 0);
    // La pince `d` est toujours celle du côté de la caméra : quand il se retourne, ses deux bras échangent leur rôle.
    const tourne = doux(vue.tourne ?? 0, 0.2, 0.8);
    for (const [c, cote, cle, autre] of COTES) {
      for (const axeVoulu of ['x', 'y', 'z', 'p']) place[axeVoulu] = lerp(p[cle + axeVoulu], p[autre + axeVoulu], tourne);
      this.tendre(vue, p, c, cote, h, place, tourne > 0.5 ? autre : cle);
    }
  }

  // Un point du fauteuil au repos, à sa place actuelle.
  surLeSocle(x, y, z, cible) {
    return cible.set(x, y, z).applyQuaternion(qSocle).add(this.machine.chassis.position);
  }

  // Roues qui tournent de ce qu'il parcourt, roulettes folles, tuyère orientable et garde-boue qui ballottent.
  rouler(vue, p, etat, h) {
    const { machine: m, roues } = this;
    const { x } = vue.objet.position;
    const lacet = vue.rotation.rotation.y;
    const saut = !this.avant || Math.abs(x - this.avant.x) > 1.5;
    const avance = saut ? 0 : (x - this.avant.x) * Math.sign(Math.cos(lacet) || 1);
    let tour = saut ? 0 : lacet - this.avant.lacet;
    if (Math.abs(tour) > 1.5) tour = 0; // replacé d'un coup
    this.avant = { x, lacet };
    if (h > 0) {
      // Au sol elles suivent le terrain ; en l'air, elles continuent sur leur lancée.
      roues.vitesse = etat.sol ? avance / h : roues.vitesse * Math.exp(-1.1 * h);
      const parcouru = roues.vitesse * h;
      roues.G += (parcouru + (etat.sol ? tour * VOIE : 0)) / GRANDE;
      roues.D += (parcouru - (etat.sol ? tour * VOIE : 0)) / GRANDE;
      roues.petites += (parcouru * Math.cos(this.fourche.valeur)) / PETITE;
      const recule = roues.vitesse < -0.6 ? Math.PI : roues.vitesse > 0.6 ? 0 : null;
      if (recule !== null) this.fourche.suivre(recule, 13, h, 0.42);
    }
    // Vers l'avant, la tuyère souffle en arrière ; en l'air, elle suit la direction voulue.
    const force = Math.min(1, p.pousse);
    const shimmy = Math.sin(roues.petites * 1.7) * clamp(Math.abs(roues.vitesse) / 6, 0, 1) * 0.3;
    this.cardan.suivre(force * clamp(roues.vitesse * 0.055, -0.36, 0.36), 20, h, 0.6);
    m.tuyere.quaternion.setFromAxisAngle(Z, -this.cardan.valeur);
    for (const [c, cote] of COTES) {
      // Abîmée, la grande roue est voilée et la petite se met à trembler.
      const use = this.blessures?.niveauDe(`capot${c}`) ?? 0;
      m[`roue${c}`].quaternion.setFromAxisAngle(Z, -roues[c]).multiply(qTour.setFromAxisAngle(X, doux(use, 0.35, 0.85) * 0.085));
      m[`fourche${c}`].quaternion.setFromAxisAngle(Y, -cote * this.fourche.valeur + shimmy * doux(this.blessures?.niveauDe(`fourche${c}`) ?? 0, 0.3, 0.8));
      m[`roulette${c}`].quaternion.setFromAxisAngle(Z, -roues.petites);
      // Très abîmé, le garde-boue ne tient plus que par une vis.
      const casse = doux(use, c === 'G' ? 0.42 : 0.34, 0.7);
      const bat = casse * clamp(-roues.vitesse * 0.02 + p.dos * 0.05, -0.2, 0.2);
      this.capots[c].suivre(casse * 0.42 + bat, 10, h, 0.16);
      m[`capot${c}`].quaternion.setFromAxisAngle(Z, this.capots[c].valeur).multiply(qTour.setFromAxisAngle(X, cote * this.capots[c].valeur * 0.4));
    }
  }

  // L'homme, sanglé dans son siège : son buste et sa tête accompagnent à peine les mouvements du fauteuil.
  asseoir(p, etat) {
    const { homme, machine: m } = this;
    if (!homme) return;
    this.surLeSocle(m.siege.position.x, m.siege.position.y, m.siege.position.z, lieu);
    homme.bassin.position.copy(this.bassin).applyQuaternion(qSocle).add(lieu);
    homme.bassin.quaternion.copy(qSocle);
    const dos = (-p.dos + etat.souffle * 0.35) * DEG;
    for (const nom of ['dos1', 'dos2', 'torse']) homme[nom].quaternion.setFromAxisAngle(Z, dos / 3);
    // Les bras restent posés : ils ne suivent pas le buste.
    for (const c of ['G', 'D']) homme[`clavicule${c}`].quaternion.setFromAxisAngle(Z, -dos * 0.8);
    homme.cou.quaternion.setFromAxisAngle(Z, -p.nuque * 0.4 * DEG);
    homme.tete.quaternion.setFromAxisAngle(Z, -p.nuque * 0.6 * DEG);
  }

  // Amène une pince à sa place : le coude se plie, puis les étages de l'avant-bras sortent s'il le faut. `role` : 'g' ou 'd'.
  tendre(vue, p, c, cote, h, { x, y, z, p: serre }, role) {
    const { machine: m, repos } = this;
    const bras = this.bras[c];
    this.surLeSocle(EPAULE[0], EPAULE[1], cote * EPAULE[2], epaule);
    // Comptée dans le plan du jeu, quel que soit le biais du fauteuil ; ou dans son repère à lui quand il culbute.
    but.set(x, y, cote * z).applyQuaternion(qBiais);
    if (p.lie > 0) but.lerp(this.surLeSocle(x, y, cote * z, lieu), Math.min(1, p.lie));

    // Le coude monte derrière le dossier ; mais pour atteindre ce qui est devant lui, il passe par-dessous, le long de
    // l'accoudoir : un bras ne cache jamais le visage.
    const dessous = doux(x, 0.25, 0.75) * (1 - doux(y, 1.5, 1.8));
    pole.set(lerp(-1, -0.25, dessous), lerp(0.35, -0.8, dessous), cote * lerp(0.55, 0.75, dessous)).normalize().applyQuaternion(qSocle);
    if (!bras.pole) bras.pole = pole.clone();
    bras.pole.lerp(pole, 1 - Math.exp(-26 * h)).normalize();

    // Une pince tournée vers ce qu'elle tient ; sinon, elle prolonge l'avant-bras.
    const { tient } = vue;
    const part = tient ? doux(tient.part) : 0;
    let long = AVANT + PINCE;
    this.plier(but, bras, long);
    sens.subVectors(but, coude).normalize();
    if (part > 0) {
      vise.set(tient.x, tient.y, tient.z ?? 0).applyQuaternion(qBiais).sub(but).normalize();
      sens.lerp(vise, part).normalize();
      vise.copy(but).addScaledVector(sens, -PINCE);
      long = AVANT;
      this.plier(vise, bras, long);
      poignet.copy(vise);
    } else poignet.copy(but).addScaledVector(sens, -PINCE);

    // Coude → poignet, puis l'orientation de chaque segment.
    avantBras.subVectors(poignet, coude).normalize();
    lieu.subVectors(coude, epaule).normalize();
    repere(vise.crossVectors(pli, lieu), lieu, qHaut);
    repere(vise.crossVectors(pli, avantBras), avantBras, qAvant);
    qPince.setFromUnitVectors(avantBras, sens).multiply(qAvant);
    m[`bras${c}`].quaternion.copy(qSocle).invert().multiply(qHaut);
    m[`avant${c}`].quaternion.copy(qHaut).invert().multiply(qAvant);
    for (const nom of ['tige1', 'tige2']) m[nom + c].position.copy(repos[nom + c]).addScaledVector(Y, bras.rallonge / 2);
    m[`poignet${c}`].quaternion.copy(qAvant).invert().multiply(qPince);
    // Ses câbles à nu font tressauter la pince ; elle reste où le jeu l'a mise.
    bras.tic = damp(bras.tic, 0, 9, h);
    if (h > 0 && Math.random() < ((this.blessures?.niveauDe(`poignet${c}`) ?? 0) - 0.35) * 0.09) bras.tic = (Math.random() - 0.35) * 26;
    const ouvert = (-6 + (1 - clamp(serre, 0, 1)) * 46 + bras.tic) * DEG;
    bras.doigts.forEach((charniere, i) => m[`doigt${i + 1}${c}`].quaternion.setFromAxisAngle(charniere, ouvert));

    // Repères lus par le reste de la vue : la traînée des coups, la lueur de la paume.
    const nom = role.toUpperCase();
    vue[`epaule${nom}`].position.copy(epaule);
    vue.extremites[`gant${nom}`].position.copy(but);
    vue.extremites[`gant${nom}`].quaternion.copy(qPince);
  }

  // Triangle épaule – coude – cible. `long` : du coude à la cible, étages rentrés. Écrit `coude`, `pli` et la rallonge.
  plier(cible, bras, long) {
    lieu.subVectors(cible, epaule);
    const loin = Math.max(lieu.length(), 1e-3);
    lieu.divideScalar(loin);
    const rentre = TENDU - (AVANT + PINCE - long);
    bras.rallonge = clamp(loin - rentre, 0, RALLONGE);
    const l2 = long + bras.rallonge;
    const d = clamp(loin, Math.abs(l2 - HAUT) + 0.02, HAUT + l2 - 1e-3);
    pli.copy(bras.pole).addScaledVector(lieu, -bras.pole.dot(lieu));
    if (pli.lengthSq() < 1e-6) pli.set(0, 1, 0).addScaledVector(lieu, -lieu.y);
    pli.normalize();
    const x = (d * d + HAUT * HAUT - l2 * l2) / (2 * d);
    coude.copy(epaule).addScaledVector(lieu, x).addScaledVector(pli, Math.sqrt(Math.max(0, HAUT * HAUT - x * x)));
  }

  // Tôles arrachées depuis le dernier appel : la place, dans le monde, d'où chacune se détache.
  detacher() {
    const lieux = [];
    for (const [c, cote] of COTES) {
      TOLES.forEach(([nom, [x, y, z], niveau], i) => {
        const [cle, atteint] = [i + c, this.blessures?.niveauDe(nom + c) ?? 0];
        if (atteint < niveau - 0.03) this.tombees.delete(cle);
        else if (atteint > niveau && !this.tombees.has(cle)) {
          this.tombees.add(cle);
          lieux.push(vec().set(x, y, cote * z).applyMatrix4(this.machine[nom + c].matrixWorld));
        }
      });
    }
    return lieux;
  }

  // D'où monte la fumée d'une machine trop abîmée, dans le monde.
  groupe(place) {
    return place.fromArray(GROUPE).applyMatrix4(this.machine.chassis.matrixWorld);
  }

  // Bouche d'une tuyère et direction de son jet, dans le monde : 'tuyere', 'avant' ou 'arriere'.
  sortie(nom, place, direction) {
    const os = nom === 'tuyere' ? this.machine.tuyere : this.machine.chassis;
    const [bouche, vers] = JETS[nom];
    place.fromArray(bouche).applyMatrix4(os.matrixWorld);
    direction.fromArray(vers).transformDirection(os.matrixWorld);
  }
}
