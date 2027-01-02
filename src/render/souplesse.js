// Le poids du corps : ce qui traîne derrière le mouvement, se plie sous un choc, retombe et s'affale.
// Chaque articulation vise toujours la pose du jeu (mouvement.js), mais elle sent aussi l'élan, la gravité, l'air
// et le sol : à peine quand le combattant se tient, tout à fait quand il est projeté.
// Purement visuel : la physique du jeu et les zones de frappe n'en dépendent pas. Angles en degrés.
// Une image se joue avec `poser` ; `heurt` et `vrille` se lisent ensuite.
import { COUCHE, GROUPE, REACTIONS, RELACHE } from '../data/animations.js';
import { CORPS, PHYSIQUE } from '../data/config.js';
import { OS, ancrer } from '../data/squelette.js';
import { EPEE } from '../sim/lame.js';
import { ARTICULATIONS, Ressort, interpoler } from './mouvement.js';

const RAD = Math.PI / 180;
const borner = (v, min, max) => Math.min(max, Math.max(min, v));
const entre = (a, b, t) => a + (b - a) * t;
const doux = (v, de = 0, a = 1) => { const t = borner((v - de) / (a - de), 0, 1); return t * t * (3 - 2 * t); };

// Ce qui reste de tenue dans un corps abandonné (rad/s), et jusqu'où plie chaque articulation.
const TONUS = { buste: 7, torsion: 6, tete: 8, epauleG: 4.2, epauleD: 5, coudeG: 7, coudeD: 6, hancheG: 6, hancheD: 5, genouG: 7.5, genouD: 6.4, poignet: 7, bassin: 14, avance: 12 };
const LIMITES = { buste: [-38, 80], tete: [-46, 44], torsion: [-42, 42], epauleG: [-90, 190], epauleD: [-90, 190], coudeG: [4, 142], coudeD: [4, 142], hancheG: [-40, 108], hancheD: [-40, 104], genouG: [4, 138], genouD: [4, 138], poignet: [-100, 100] };
// À quel point chaque état s'abandonne à son poids. Une attaque ou une roulade reste exacte.
const MOLLESSE = { touche: 1, culbute: 0.92, aterre: 1, tenu: 0.45, captif: 0.5, etourdi: 0.3, enfoui: 0.3, chuteLibre: 0.4, chute: 0.2, saut: 0.12, sprint: 0.08, course: 0.08, marche: 0.08, repos: 0.1 };

const TRAINEE = 0.11; // résistance de l'air
const BASCULE_FORTE = 12; // m/s : au-delà, le corps tourne sur lui-même au lieu de se redresser
// Le tronc au sol : une barre qui touche par les épaules ou par le bassin (distance au centre, épaisseur).
// Elle est plus courte que le vrai dos : tombé sur la nuque ou assis, le corps se tasse.
const CENTRE = 0.12;
const APPUIS = [[0.24, 0.175], [-0.12, 0.16]];
const INERTIE = 0.2;
const REBOND = 0.2;
const RECEPTION = { raideur: 16, creux: 0.46 };
const JAMBES = ['hancheG', 'genouG', 'hancheD', 'genouD', 'bassin'];
const BRAS_ARME = new Set(['epauleD', 'coudeD', 'poignet']);

// Accélération angulaire d'un segment qui pend (compté depuis le bas) ou qui se dresse (depuis le haut).
const pendre = (phi, longueur, x, y) => (x * Math.cos(phi) + y * Math.sin(phi)) / longueur;
const dresser = (psi, longueur, x, y) => (x * Math.cos(psi) - y * Math.sin(psi)) / longueur;

// De combien écarter un segment qui pend pour que son bout reste au-dessus du sol. `part` : hauteur libre / longueur.
function ecarter(phi, part) {
  if (part >= 1) return 0;
  const limite = Math.acos(Math.max(part, -1)) / RAD;
  const angle = phi - 360 * Math.round(phi / 360);
  return Math.abs(angle) >= limite ? 0 : (angle >= 0 ? limite : -limite) - angle;
}

export class Souplesse {
  // `sac` : épaisseur, en mètres, de ce qu'il porte dans le dos ; tombé à la renverse, il est couché dessus.
  constructor({ arme = false, sac = 0 } = {}) {
    this.arme = arme; // tient une épée dans la main droite
    this.sac = sac;
    this.ressorts = null; // un ressort par articulation
    this.mou = 0; // 0 : se tient, 1 : abandonné
    this.vrac = false; // projeté fort : le corps tourne librement
    this.eveil = 0; // au sol, de sonné (0) à prêt à se relever (1)
    this.reaction = null;
    this.vrille = new Ressort(0); // tourné vers la caméra ou vers le fond
    this.penche = new Ressort(0); // se penche dans ses départs et ses arrêts
    this.flexion = new Ressort(0); // les genoux encaissent une réception, en mètres
    this.accuse = 0; // de 0 (petit saut) à 1 (grande hauteur)
    this.enfonce = 0; // où il en est de sa réception, de 0 à 1
    this.depuis = 0; // secondes depuis cette réception
    this.avant = { x: 0, y: 0, rotation: 0, course: 0 };
    this.sommet = null; // point le plus haut du saut ou de la chute
    this.vitesseChute = 0;
    this.releve = null; // en train de se relever : { duree, angle, hauteur }
    this.etat = null;
    this.sens = 0;
    this.heurt = 0; // le tronc vient de toucher le sol : vitesse du choc, 0 sinon
    this.cote = 1;
    this.temps = 0;
    this.dernierHeurt = -1;
    this.lame = 0; // de combien la lame s'écarte de côté, en radians
  }

  // Une image : renvoie la pose affichée, d'après la pose `voulue` par le jeu.
  // `coup` : { x, y } d'un coup reçu à cette image ; `frappe` : le geste touche en ce moment ;
  // `nette` : prend la pose d'un seul coup ; `raideur` : vivacité du geste ; `h` : secondes, 0 pendant un arrêt à l'impact.
  poser(c, voulue, { animations, coup, frappe, nette, raideur, h }) {
    this.ressorts ??= Object.fromEntries(ARTICULATIONS.map((cle) => [cle, new Ressort(voulue[cle] ?? 0)]));
    const { ressorts } = this;
    const recu = coup && c.etat === 'touche';
    if (recu) this.frapper(c, coup, ressorts);
    const pas = recu ? 0 : h; // le corps plié par le coup reste tel quel pendant l'arrêt à l'impact
    this.observer(c, ressorts, pas);
    const visee = this.viser(c, voulue, animations);
    this.peser(c, ressorts, pas);
    const p = {};
    const tronc = this.porter(c, ressorts, p, pas);
    for (const cle of ARTICULATIONS) {
      if (tronc && (cle === 'bascule' || cle === 'hauteur')) continue;
      const ressort = ressorts[cle];
      const cible = visee[cle] ?? 0;
      const arme = this.arme && BRAS_ARME.has(cle);
      // Le bras armé ou le corps entier peut avoir fait plus d'un demi-tour : il revient par le chemin le plus court.
      if (arme || cle === 'bascule') ressort.valeur += 360 * Math.round((cible - ressort.valeur) / 360);
      if (pas === 0) p[cle] = ressort.valeur;
      else if (nette) p[cle] = ressort.fixer(cible, h);
      // Au moment de l'impact le geste est net ; le reste du temps il a de l'inertie.
      else if (frappe) p[cle] = ressort.fixer(arme ? cible : ressort.valeur + (cible - ressort.valeur) * 0.8, h);
      else p[cle] = ressort.suivre(cible, this.raideur(cle, raideur), h, this.amortissement);
    }
    const flexion = this.accompagner(c, p, animations, pas);
    if (c.etat !== 'repos') p.bassin -= flexion;
    this.contenir(c, ressorts, p);
    if (flexion > 0 && c.etat === 'repos') Object.assign(p, ancrer({ ...p, descente: flexion }));
    this.degagerLame(c, p);
    return p;
  }

  // Coup reçu : le corps se plie autour de l'endroit touché, puis il est emporté.
  frapper(c, { y }, ressorts) {
    const force = Math.hypot(c.vx, c.vy);
    const haut = borner(((y - c.y) / CORPS.hauteur - 0.56) / 0.24, -1, 1); // tête 1, ventre 0, jambes −1
    const part = borner(0.3 + force / 15, 0.4, 1);
    this.reaction = haut > 0 ? interpoler(REACTIONS.ventre, REACTIONS.tete, haut) : interpoler(REACTIONS.ventre, REACTIONS.jambes, -haut);
    this.part = part;
    this.vrac = force >= BASCULE_FORTE;
    this.releve = null;
    this.mou = 1;
    this.cote = -this.cote;
    for (const cle of Object.keys(LIMITES)) {
      const ressort = ressorts[cle];
      const ecart = ((this.reaction[cle] ?? 0) - ressort.valeur) * part;
      ressort.valeur += ecart * 0.7;
      ressort.vitesse = ecart * 6;
    }
    // Touché à la tête il part à la renverse ; fauché aux jambes, il pique du nez.
    ressorts.bascule.valeur += (haut > 0 ? -10 - haut * 8 : -10 - haut * 22) * part;
    ressorts.bascule.vitesse = -force * (haut > 0 ? 9 + haut * 15 : 9 + haut * 27);
    this.vrille.vitesse += this.cote * force * 14;
    // Les membres ont déjà réagi : ils ne sentiront qu'une partie de ce départ.
    this.avant = { x: c.vx * c.sens * 0.65, y: c.vy * 0.65, rotation: ressorts.bascule.vitesse * RAD, course: c.vx };
  }

  // La pose à viser : celle du jeu, sauf pour un corps qui ne se tient plus ou qui se relève.
  viser(c, voulue, animations) {
    const debout = animations.repos.poses[0];
    if (c.etat === 'touche' && this.reaction) {
      if (this.vrac) return interpoler(RELACHE, {}, 0);
      // Petit coup : on encaisse, puis on revient en garde avant même de pouvoir agir.
      const avance = c.imageEtat / Math.max(1, c.imageEtat + c.etourdissement);
      return interpoler(interpoler(debout, this.reaction, this.part), debout, doux(avance, 0.25, 1));
    }
    if (c.etat === 'culbute') return interpoler(RELACHE, {}, 0);
    if (c.etat === 'aterre') {
      const surLeVentre = Math.sin(this.ressorts.bascule.valeur * RAD) > 0;
      return interpoler(RELACHE, surLeVentre ? COUCHE.ventre : COUCHE.dos, doux(c.imageEtat, 6, 22));
    }
    if (this.releve) {
      const t = this.releve.t;
      const groupe = (this.releve.angle > 0 && animations.groupeVentre ? animations.groupeVentre : animations.groupe)?.pose ?? GROUPE;
      const bas = interpoler(groupe, { ...animations.accroupi.pose, hauteur: 0 }, doux(t, 0.3, 0.62));
      return interpoler(bas, debout, doux(t, 0.66, 1));
    }
    if (c.etat === 'chute' || c.etat === 'chuteLibre') return this.battre(c, voulue);
    if (this.enfonce > 0 && c.etat === 'repos') return interpoler(voulue, animations.reception.pose, this.enfonce);
    return voulue;
  }

  // Longue chute : les bras montent et battent l'air, les jambes cherchent le sol.
  battre(c, voulue) {
    const t = doux(-c.vy, 11, 18);
    if (t === 0) return voulue;
    const p = interpoler(voulue, {}, 0);
    const bat = (rythme, decalage) => Math.sin(this.temps * rythme + decalage) * t;
    const lever = (cote, haut, part, decalage) => {
      p[`epaule${cote}`] += (haut - p[`epaule${cote}`]) * part * t + bat(12, decalage) * 22;
      p[`coude${cote}`] += (34 - p[`coude${cote}`]) * 0.55 * t;
    };
    lever('G', 146, 0.7, 0);
    if (!this.arme) lever('D', 122, 0.65, 2);
    p.hancheG += bat(9, 1) * 13;
    p.hancheD += bat(9, 4) * 13;
    p.buste -= 8 * t;
    return p;
  }

  raideur(cle, normale) {
    if (this.mou <= 0.3) return normale;
    // Au sol, il reprend peu à peu ses esprits.
    const tonus = (TONUS[cle] ?? normale) * (1 + 0.8 * this.eveil);
    return entre(normale, tonus, doux(this.mou, 0.3, 1));
  }

  get amortissement() {
    return entre(0.72, 0.42, doux(this.mou, 0.3, 1));
  }

  // Suit l'état du combattant : sauts, réceptions, chutes et relevés. À appeler une fois par image affichée.
  observer(c, ressorts, h) {
    this.heurt = 0;
    this.temps += h;
    if (c.estKO) {
      this.vrac = false;
      this.releve = null;
      this.sommet = null;
    }
    if (h === 0) return;
    const { bascule, hauteur } = ressorts;
    const auSol = Boolean(c.sol);
    const nouveau = c.etat !== this.etat;
    if (nouveau && c.etat === 'aterre') {
      hauteur.vitesse = -Math.max(3, this.vitesseChute);
      this.accuse = 0;
    } else if (auSol && this.sommet !== null && c.etat !== 'aterre') {
      this.receptionner(this.vitesseChute, this.sommet - c.y, c);
    }
    // Il se relève : tout de suite s'il vient de réussir sa réception.
    if (c.releve > 0 && !this.releve && ['aterre', 'culbute', 'touche'].includes(this.etat) && c.etat !== 'aterre') {
      bascule.valeur -= 360 * Math.round(bascule.valeur / 360);
      this.releve = { duree: c.releve + 1, angle: bascule.valeur, hauteur: hauteur.valeur, t: 0 };
    }
    if (this.releve) this.releve.t = 1 - c.releve / this.releve.duree;
    if (this.releve && (c.releve === 0 || !['repos', 'garde', 'accroupi'].includes(c.etat))) this.releve = null;
    if (!['touche', 'culbute', 'aterre'].includes(c.etat)) this.vrac = false;
    else if (c.etat !== 'touche') this.vrac = true;

    // Il se retourne : les genoux plient un instant, le temps de pivoter.
    if (this.sens && this.sens !== c.sens && auSol && !['aterre', 'attaque', 'roulade'].includes(c.etat)) this.flexion.vitesse += 2.2;
    this.sens = c.sens;

    this.eveil = c.etat === 'aterre' ? doux(c.imageEtat, 5, 20) : 0;
    this.sommet = auSol ? null : Math.max(this.sommet ?? c.y, c.y);
    if (!auSol) this.vitesseChute = -c.vy;
    this.etat = c.etat;
    const but = c.etat === 'touche' && !this.vrac ? entre(0.35, 0.8, this.part ?? 0) : this.releve ? 0.25 : MOLLESSE[c.etat] ?? 0;
    // On s'abandonne d'un coup, on se reprend plus lentement.
    this.mou += (but - this.mou) * (1 - Math.exp(-h * (but > this.mou ? 60 : 16)));
  }

  // Touche le sol debout : plus il tombe de haut, plus il s'enfonce et plus il met de temps à se redresser.
  receptionner(vitesse, chute, c) {
    if (vitesse < 2) return;
    this.accuse = c.etat === 'touche' ? 1 : doux(chute, 2.7, 6.5);
    this.depuis = 0;
    this.flexion.vitesse = Math.max(this.flexion.vitesse, vitesse * entre(0.55, 1.15, this.accuse));
  }

  // L'élan, la gravité et l'air agissent sur chaque articulation.
  peser(c, ressorts, h) {
    if (h === 0) return;
    const { bascule, hauteur, buste, tete } = ressorts;
    const auTapis = c.etat === 'aterre';
    const x = c.vx * c.sens;
    const y = (auTapis ? hauteur.vitesse : c.vy) + ressorts.bassin.vitesse - this.flexion.vitesse;
    const rotation = bascule.vitesse * RAD;
    const { avant } = this;
    const vitesse = Math.hypot(x, c.vy);
    const [dx, dy, dr] = [borner(x - avant.x, -14, 14), borner(y - avant.y, -14, 14), borner(rotation - avant.rotation, -20, 20)];
    const gx = -dx / h - TRAINEE * vitesse * x;
    const gy = -dy / h - PHYSIQUE.gravite * (c.regles?.gravite ?? 1) - TRAINEE * vitesse * c.vy;
    // Il se penche dans son départ, et à la renverse quand il freine.
    const pousse = auTapis || !c.sol ? 0 : borner(((c.vx - avant.course) / h) * c.sens * 0.11, -17, 15);
    this.penche.suivre(pousse, 17, h, 0.8);
    this.avant = { x, y, rotation, course: c.vx };

    const m = this.mou;
    if (m < 0.02) return;
    const dos = (bascule.valeur + buste.valeur) * RAD;
    const tour = rotation * rotation; // la rotation écarte les membres du centre
    const [bx, by] = [gx + tour * 0.5 * Math.sin(dos), gy + tour * 0.5 * Math.cos(dos)];
    const [jx, jy] = [gx - tour * 0.2 * Math.sin(bascule.valeur * RAD), gy - tour * 0.2 * Math.cos(bascule.valeur * RAD)];
    const pousser = (ressort, acceleration) => {
      ressort.vitesse = borner(ressort.vitesse + (acceleration * h * m) / RAD, -1400, 1400);
    };
    const plie = 0.45 * dresser(dos, 0.6, gx, gy) - (0.4 * dr) / h;
    pousser(buste, plie);
    pousser(tete, dresser(dos + tete.valeur * RAD, 0.34, bx, by) * 0.7 - plie - (0.5 * dr) / h);
    for (const cote of ['G', 'D']) {
      const [epaule, coude, cuisse, genou] = ['epaule', 'coude', 'hanche', 'genou'].map((os) => ressorts[`${os}${cote}`]);
      const phi = epaule.valeur * RAD - dos;
      const bras = pendre(phi, 0.46, bx, by);
      const avantBras = pendre(phi + coude.valeur * RAD, 0.3, bx, by);
      pousser(epaule, bras + plie + (0.8 * dr) / h);
      pousser(coude, avantBras - bras * 0.6);
      const theta = (cuisse.valeur - bascule.valeur) * RAD;
      const haut = pendre(theta, 0.55, jx, jy);
      const bas = pendre(theta - genou.valeur * RAD, 0.4, jx, jy);
      pousser(cuisse, haut + (0.8 * dr) / h);
      pousser(genou, haut * 0.6 - bas);
      if (cote === 'D' && ressorts.poignet && this.arme) pousser(ressorts.poignet, (pendre(phi + (coude.valeur + ressorts.poignet.valeur) * RAD, 0.7, bx, by) - avantBras) * 0.6);
    }
  }

  // Le tronc : il tourne dans les airs, s'affale au sol, ou obéit à la pose (renvoie alors faux).
  porter(c, ressorts, p, h) {
    const { bascule, hauteur } = ressorts;
    if (h === 0) {
      p.bascule = bascule.valeur;
      p.hauteur = hauteur.valeur;
      return true;
    }
    if (c.etat === 'aterre') this.affaler(bascule, hauteur, h);
    else if (this.releve) {
      bascule.fixer(this.releve.angle * (1 - doux(this.releve.t, 0.02, 0.6)), h);
      hauteur.vitesse = 0;
    }
    else if (this.vrac) {
      bascule.vitesse *= Math.exp(-0.45 * h);
      if (!c.mecaniques.miseAuSol) bascule.suivre(0, 5, h, 0.7);
      else {
        // En retombant, il s'étend pour toucher à plat plutôt que sur la tête.
        const vise = bascule.valeur + bascule.vitesse * 0.22;
        const plat = 180 * Math.round((vise - 90) / 180) + 90;
        if (c.vy < 0) bascule.vitesse += (plat - vise) * 34 * h;
        bascule.valeur += bascule.vitesse * h;
      }
      hauteur.suivre(0, 20, h);
    } else return false;
    p.bascule = bascule.valeur;
    p.hauteur = hauteur.valeur;
    return true;
  }

  // Une barre pesante qui heurte le sol par un bout, bascule et finit à plat.
  affaler(bascule, hauteur, h) {
    let [angle, w] = [bascule.valeur * RAD, bascule.vitesse * RAD];
    let y = hauteur.valeur + OS.bassin + CENTRE * Math.cos(angle);
    let vy = hauteur.vitesse - CENTRE * Math.sin(angle) * w;
    const n = Math.max(1, Math.ceil(h * 240));
    const dt = h / n;
    for (let i = 0; i < n; i += 1) {
      vy -= PHYSIQUE.gravite * dt;
      y += vy * dt;
      angle += w * dt;
      const contacts = [];
      for (const [distance, epaisseur] of APPUIS) {
        const creux = epaisseur + (distance > 0 ? this.dessous(angle) : 0) - (y + distance * Math.cos(angle));
        const levier = -distance * Math.sin(angle);
        const v = vy + levier * w;
        // Un bout presque arrivé au sol compte déjà : il ne le traversera pas pendant ce pas.
        if (creux < Math.min(0, v * dt)) continue;
        contacts.push({ creux: Math.max(creux, 0), levier, masse: 1 + (levier * levier) / INERTIE, but: creux < 0 ? creux / dt : v < -2.5 ? -v * REBOND : 0, elan: 0 });
        this.heurt = Math.max(this.heurt, -v);
      }
      if (!contacts.length) continue;
      // Quelques passes : les deux bouts peuvent toucher en même temps.
      for (let passe = 0; passe < 6; passe += 1) {
        for (const contact of contacts) {
          const { levier, masse, but } = contact;
          const elan = Math.max(0, contact.elan + (but - vy - levier * w) / masse);
          vy += elan - contact.elan;
          w += ((elan - contact.elan) * levier) / INERTIE;
          contact.elan = elan;
        }
      }
      for (const { creux, levier, masse } of contacts) {
        y += (creux * 0.6) / masse;
        angle += (creux * 0.6 * levier) / masse / INERTIE;
      }
      // Presque à la verticale, il ne tient pas en équilibre : il verse du côté où il allait.
      // Presque à plat, le corps n'est pas une planche : il absorbe au lieu de rebondir d'un bout sur l'autre.
      const droit = Math.cos(angle) ** 2;
      w = w * Math.exp(-(droit < 0.15 ? 42 : 7) * dt) + (Math.sin(angle) * Math.cos(angle) * 90 + (Math.sign(w) || -1) * 40 * droit) * droit * dt;
    }
    // Un seul bruit par chute, même si les épaules et le bassin touchent l'un après l'autre.
    if (this.heurt < 3 || this.temps - this.dernierHeurt < 0.15) this.heurt = 0;
    else this.dernierHeurt = this.temps;
    bascule.valeur = angle / RAD;
    bascule.vitesse = w / RAD;
    hauteur.valeur = y - CENTRE * Math.cos(angle) - OS.bassin;
    hauteur.vitesse = vy + CENTRE * Math.sin(angle) * w;
  }

  // Épaisseur du sac entre son dos et le sol, selon l'inclinaison du tronc.
  dessous(angle) {
    return this.sac * Math.max(0, -Math.sin(angle));
  }

  // Se ramasse, ramène les pieds sous lui, puis se redresse, toujours appuyé sur ce qu'il a de plus bas :
  // le dos ou le ventre, puis les genoux, puis les pieds.
  prendreAppui(p, ressorts) {
    const angle = p.bascule * RAD;
    let appui = Math.max(0.16, 0.175 + this.dessous(angle + p.buste * RAD) - OS.dos * Math.cos(angle + 0.45 * p.buste * RAD) - OS.epaule * Math.cos(angle + p.buste * RAD));
    for (const cote of ['G', 'D']) {
      const cuisse = (p[`hanche${cote}`] - p.bascule) * RAD;
      const genou = OS.cuisse * Math.cos(cuisse);
      appui = Math.max(appui, genou + 0.09, genou + OS.tibia * Math.cos(cuisse - p[`genou${cote}`] * RAD) + 0.055);
    }
    const posee = appui - OS.bassin - p.bassin * Math.cos(angle) + p.avance * Math.sin(angle);
    const hauteur = entre(this.releve.hauteur, posee, doux(this.releve.t, 0, 0.15));
    ressorts.hauteur.valeur = hauteur;
    // Descendre tout le corps revient à baisser le bassin : le modèle plie alors les jambes comme debout.
    p.bassin += hauteur * Math.cos(angle);
    p.avance -= hauteur * Math.sin(angle);
    p.hauteur = 0;
  }

  // Butées des articulations et contact avec le sol, une fois tous les ressorts avancés.
  contenir(c, ressorts, p) {
    if (this.mou > 0.4) {
      for (const [cle, [min, max]] of Object.entries(LIMITES)) {
        const ressort = ressorts[cle];
        const valeur = borner(ressort.valeur, min, max);
        if (valeur === ressort.valeur) continue;
        if ((ressort.valeur - valeur) * ressort.vitesse > 0) ressort.vitesse *= -0.25;
        p[cle] += valeur - ressort.valeur;
        ressort.valeur = valeur;
      }
    }
    if (this.releve) this.prendreAppui(p, ressorts);
    if (c.sol && (this.mou > 0.4 || this.releve)) this.poserAuSol(ressorts, p);
  }

  // La lame est trop longue pour passer la pointe en bas quand la main est près du sol : il l'écarte de côté.
  // En attaque, elle reste exactement où elle frappe.
  degagerLame(c, p) {
    this.lame = 0;
    if (!this.arme || !c.sol || c.etat === 'attaque') return;
    const angle = p.bascule * RAD;
    const epaules = OS.bassin + p.hauteur + p.bassin * Math.cos(angle) + OS.dos * Math.cos(angle + 0.45 * p.buste * RAD) + OS.epaule * Math.cos(angle + p.buste * RAD);
    const { main, sens } = this.tenir(p, epaules);
    const bas = EPEE.longueur * Math.cos(sens * RAD);
    const libre = Math.max(main - 0.03, 0.03);
    if (bas > libre) this.lame = Math.acos(libre / bas);
  }

  // Aucun membre ne passe à travers le sol : il glisse dessus.
  poserAuSol(ressorts, p) {
    const angle = p.bascule * RAD;
    const corriger = (cle, ecart) => {
      if (!ecart) return;
      const ressort = ressorts[cle];
      const valeur = borner(ressort.valeur + ecart, ...LIMITES[cle]);
      if (ressort.vitesse * ecart < 0) ressort.vitesse *= -0.2;
      p[cle] += valeur - ressort.valeur;
      ressort.valeur = valeur;
    };
    const hanche = OS.bassin + p.hauteur + p.bassin * Math.cos(angle) - p.avance * Math.sin(angle);
    const torse = () => hanche + OS.dos * Math.cos(angle + 0.45 * p.buste * RAD);
    const epaules = () => torse() + OS.epaule * Math.cos(angle + p.buste * RAD);
    // Les épaules d'abord, puis la tête.
    const pente = -(OS.dos * 0.45 * Math.sin(angle + 0.45 * p.buste * RAD) + OS.epaule * Math.sin(angle + p.buste * RAD));
    const manque = 0.165 - epaules();
    if (manque > 0 && Math.abs(pente) > 0.05) corriger('buste', borner(manque / pente / RAD, -30, 30));
    const nuque = torse() + 0.4 * Math.cos(angle + p.buste * RAD);
    corriger('tete', -ecarter(180 - p.bascule - p.buste - p.tete, (nuque - 0.15) / 0.24));
    // Bras et jambes : le haut du membre d'abord, puis le bas. Si le coude ou le genou est en butée, tout le membre tourne.
    const poser = (haut, bas, signe, attache, pente, l1, l2, marge) => {
      const phi = () => p[haut] - pente;
      corriger(haut, ecarter(phi(), (attache - marge) / l1));
      corriger(bas, signe * ecarter(phi() + signe * p[bas], (attache - l1 * Math.cos(phi() * RAD) - marge) / l2));
      const [a, b] = [phi() * RAD, (phi() + signe * p[bas]) * RAD];
      const [x, y] = [l1 * Math.sin(a) + l2 * Math.sin(b), l1 * Math.cos(a) + l2 * Math.cos(b)];
      corriger(haut, ecarter(Math.atan2(x, y) / RAD, (attache - marge) / Math.hypot(x, y)));
    };
    const e = epaules();
    for (const cote of ['G', 'D']) {
      poser(`epaule${cote}`, `coude${cote}`, 1, e, p.bascule + p.buste, OS.bras, OS.avantBras, 0.1);
      if (!this.releve) poser(`hanche${cote}`, `genou${cote}`, -1, hanche, p.bascule, OS.cuisse, OS.tibia, 0.12);
    }
    if (!this.arme || this.releve) return;
    const { main, sens } = this.tenir(p, e);
    corriger('poignet', ecarter(sens, (main - 0.03) / EPEE.longueur));
  }

  // Hauteur de la main armée et direction de la lame, comptée depuis le bas.
  tenir(p, epaules) {
    const bras = p.epauleD - p.bascule - p.buste;
    const main = epaules - OS.bras * Math.cos(bras * RAD) - OS.avantBras * Math.cos((bras + p.coudeD) * RAD);
    return { main, sens: bras + p.coudeD + p.poignet };
  }

  // Ce que la vitesse et les réceptions changent à la pose d'un corps qui se tient. Modifie `p`.
  accompagner(c, p, animations, h) {
    if (!['aterre', 'attaque', 'roulade'].includes(c.etat) && !this.releve) p.buste += this.penche.valeur;
    this.vrille.suivre(this.vrac && c.etat !== 'aterre' ? this.cote * 24 : this.vrac ? this.cote * 16 : 0, this.vrac ? 4 : 14, h, 0.8);

    if (h > 0) this.depuis += h * (['repos', 'garde', 'touche'].includes(c.etat) ? 1 : 2.6);
    const tenue = c.sol ? this.accuse * 0.3 * (1 - doux(this.depuis, 0.1, 0.36)) : 0;
    const flexion = borner(this.flexion.suivre(tenue, RECEPTION.raideur, h, 1), 0, RECEPTION.creux);
    this.enfonce = 0;
    if (flexion < 0.004 || !c.sol || ['attaque', 'roulade', 'aterre', 'rebord'].includes(c.etat) || this.releve) return 0;
    const creux = flexion / RECEPTION.creux;
    const grave = creux * this.accuse;
    p.buste += (1 - this.accuse) * creux * 26;
    p.tete -= (1 - this.accuse) * creux * 8;
    if (c.etat !== 'repos') {
      p.buste += grave * 34;
      return flexion;
    }
    // Les jambes plient tout de suite ; le dos et les bras suivent avec leur propre élan (voir viser).
    this.enfonce = doux(grave, 0.12, 0.95);
    for (const cle of JAMBES) p[cle] = entre(p[cle], animations.reception.pose[cle], this.enfonce);
    return flexion * (1 - this.enfonce);
  }
}
