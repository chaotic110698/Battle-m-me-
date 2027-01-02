// Le bot : il regarde l'adversaire avec un temps de retard, prévoit la suite, choisit, puis appuie sur les mêmes
// commandes qu'un joueur (voir sim/intentions.js). Ses niveaux sont dans data/bots.js.
import { CHARGE, SAISIE } from '../data/config.js';
import { intentionsVides } from '../sim/intentions.js';
import { touche } from '../sim/combat.js';
import { palierDe, tirDe } from '../sim/moveset.js';
import { tempsEn } from '../sim/temps.js';
import { commandesDe, gesteDe } from './connaissances.js';
import { atterrirait, sortirait, trajectoire } from './prevision.js';

const HORIZON = 46; // images prévues devant soi
const MEMOIRE = 48; // images vues gardées
const HORS = 0.05; // au-delà du bord, il n'y a plus de sol sous les pieds
const RAD = Math.PI / 180;
const DANGER = 3.6; // plus près, l'adversaire interrompt celui qui accumule son aura
const MUR = 110; // % : au-delà, un bon coup suffit à éjecter
const LOIN = 5.5; // m : il a le temps de charger un tir
const TROP_PRES = 2.6; // plus près, il lâche le tir qu'il chargeait, et n'en lance pas d'autre
const borner = (v, a, b) => Math.min(Math.max(v, a), b);

// Hasard reproductible : la même graine donne le même combat, ce qui permet de le tester.
function hasard(graine) {
  let n = graine >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- contacts ----------
const essai = { x: 0, y: 0, x2: undefined, y2: undefined, rayon: 0 };
const cible = { x: 0, y: 0, hauteur: 0, decalage: 0 };

function atteint(z, x, y, cote, ou, hauteur) {
  essai.x = x + cote * z.x;
  essai.y = y + z.y;
  essai.x2 = z.x2 === undefined ? undefined : x + cote * z.x2;
  essai.y2 = z.y2 === undefined ? undefined : y + z.y2;
  essai.rayon = z.rayon;
  cible.x = ou.x;
  cible.y = ou.y;
  cible.hauteur = hauteur;
  return touche(essai, cible);
}

// Première image où ce geste, lancé maintenant, toucherait l'adversaire ; null s'il ne le touche pas.
function contact(geste, cote, moi, mien, vu) {
  const { bornes, libre, images } = geste;
  const frein = 2 * moi.physique.frictionSol;
  for (const { k, depuis = k, zones } of images) {
    if (k <= vu.protege) continue;
    const ou = vu.a(k);
    const t = depuis / 60;
    // Lancé en courant, on glisse encore un peu.
    const glisse = libre || !moi.sol ? 0 : Math.sign(moi.vx) * Math.min(Math.abs(moi.vx) * t, (moi.vx * moi.vx) / frein);
    const x = libre ? mien[Math.min(depuis, mien.length - 1)].x : moi.x + glisse + cote * geste.dx[depuis];
    const y = libre ? mien[Math.min(depuis, mien.length - 1)].y : moi.y + geste.dy[depuis];
    const [px, py] = libre ? [x, y] : [moi.x + glisse, moi.y];
    const avant = (ou.x - px) * cote;
    if (avant < bornes.minX - 0.4 || avant > bornes.maxX + 0.4 || ou.y - py > bornes.maxY || ou.y + vu.hauteur - py < bornes.minY) continue;
    for (const zone of zones) if (atteint(zone, x, y, cote, ou, vu.hauteur)) return { k, zone };
  }
  return null;
}

// ---------- retour sur le terrain ----------
const specialeDe = (c, cle) => c.moveset.commandes.speciale && c.moveset.coups[c.moveset.commandes.speciale[cle]];
// Celle qui remplit sa jauge tant qu'il la tient, s'il en a une.
const recolteDe = (c) => ['bas', 'neutre'].find((cle) => specialeDe(c, cle)?.recolte && !(cle === 'neutre' && c.smashFinal));
const specialePrete = (c, cle) => {
  const coup = specialeDe(c, cle);
  return Boolean(coup) && !c.libre && !c.utilises.has(coup.nom);
};
const SAUT = (t) => (t === 0 ? { saut: true, sautTenu: true } : { sautTenu: t < 12 });
const enHaut = (vers) => ({ speciale: true, axeX: 0.35 * vers, axeY: 0.8 });

// Sa parade, s'il en a une : { cle, debut, tient }. Smash Final prêt, ✕ seul ne la donne plus.
// Elle renvoie le coup, l'avale, ou l'amortit ; `tient` : elle dure tant que ✕ reste appuyé.
function paradeDe({ moveset, smashFinal, recharges }) {
  const { speciale } = moveset.commandes;
  const cle = speciale && ['bas', 'neutre'].find((k) => moveset.coups[speciale[k]].contre || moveset.coups[speciale[k]].absorbe || moveset.coups[speciale[k]].tapis || moveset.coups[speciale[k]].adapte);
  if (!cle || (cle === 'neutre' && smashFinal)) return null;
  const { contre, absorbe, tapis, adapte, tient, nom } = moveset.coups[speciale[cle]];
  if (recharges[nom]) return null;
  return { cle, debut: contre?.debut ?? absorbe?.[0] ?? adapte?.debut ?? tapis.image, tient: Boolean(tient) };
}

// Combien d'images charger un tir contre un adversaire à `loin` mètres. Rien si c'est inutile, ou s'il est hors d'atteinte.
function chargePour({ tir }, loin) {
  if (tir.paliers) {
    // Le plus fort des paliers qu'il a le temps d'atteindre avant d'être rejoint ; à défaut, le premier qui porte assez loin.
    const temps = (loin - TROP_PRES) * 7;
    const possibles = tir.paliers.map(({ des = 0 }) => des).filter((des) => tirDe(tir, des).portee >= loin);
    return possibles.findLast((des) => des <= temps) ?? possibles[0] ?? 0;
  }
  const [court, long] = tir.portee;
  return loin < court + 2 || loin > long * 0.9 + 1.2 ? 0 : borner((loin - court) / (long - court), 0.1, 1) * CHARGE.max;
}

// Une spéciale qu'on oriente : le stick montre la direction tant que le corps n'est pas parti.
const aViser = ({ action }) => Boolean(action?.coup.vise) && action.image < action.coup.duree.preparation;
const versAngle = (cote, angle) => ({ axeX: cote * Math.cos(angle * RAD), axeY: Math.sin(angle * RAD) });
const VISEES = [60, 78, 42, 97, 24]; // degrés au-dessus de l'horizon, vers le terrain ; 97 : en s'écartant de la paroi

// Où incliner le stick pour rentrer. Plus bas que le sol, on longe le bord par l'extérieur : on y attrape le rebord,
// et on ne se retrouve pas coincé dessous. Une fois assez haut, on passe sur le terrain.
function versLeSol(c, sol) {
  const cote = Math.sign(c.x - sol.x) || 1;
  if (c.y >= sol.y) return -cote;
  return borner((sol.x + cote * (sol.largeur / 2 + 0.4) - c.x - c.vx * 0.1) * 2, -1, 1);
}

// Tout contre la paroi, on monte en s'en écartant : sinon on se cogne sous le terrain.
const versHaut = (c, sol) => (Math.abs(c.x - sol.x) > sol.largeur / 2 + 0.9 ? -1 : 1) * (Math.sign(c.x - sol.x) || 1);

// De la plus économe à la plus coûteuse. `jouer(t, vers, c, sol)` : commandes de l'image t, par-dessus le stick tenu vers le terrain.
const RETOURS = [
  { nom: 'planer', possible: () => true, jouer: () => ({}) },
  { nom: 'saut', possible: (c) => c.sautsRestants > 0, jouer: (t) => SAUT(t) },
  {
    nom: 'saut puis spéciale', possible: (c) => c.sautsRestants > 0 && specialePrete(c, 'haut'),
    jouer: (t, vers, c, sol) => (t < 14 ? SAUT(t) : c.vy < 1 && !c.action && specialePrete(c, 'haut') ? enHaut(versHaut(c, sol)) : {}),
  },
  { nom: 'spéciale', possible: (c) => specialePrete(c, 'haut') && !specialeDe(c, 'haut').vise, jouer: (t, vers, c, sol) => (t === 0 ? enHaut(versHaut(c, sol)) : {}) },
  ...VISEES.map((angle) => ({ nom: `spéciale à ${angle}°`, angle, possible: (c) => specialePrete(c, 'haut') && Boolean(specialeDe(c, 'haut').vise), jouer: (t, vers) => (t === 0 ? enHaut(vers) : {}) })),
  { nom: 'esquive', possible: (c) => c.mecaniques.esquives && !c.utilises.has('esquive'), jouer: (t, vers) => (t === 0 ? { bouclier: true, axeX: 0.7 * vers, axeY: 0.7 } : {}) },
  { nom: 'élan', possible: (c) => specialePrete(c, 'cote') && specialeDe(c, 'cote').trajet, jouer: (t, vers) => (t === 0 ? { speciale: true, axeX: vers } : {}) },
];
const script = (retour, sol, attente = 0) => (t, c) => {
  if (aViser(c)) return versAngle(-Math.sign(c.x - sol.x) || 1, retour.angle ?? VISEES[0]);
  const axeX = versLeSol(c, sol);
  return { axeX, ...(t < attente ? {} : retour.jouer(t - attente, Math.sign(axeX) || 1, c, sol)) };
};

export class Bot {
  constructor(niveau, graine = 1) {
    this.niveau = niveau;
    this.alea = hasard(graine);
    this.image = 0;
    this.vues = []; // ce qu'il a vu de l'adversaire, une vue par image
    this.recents = []; // derniers coups donnés, pour varier
    this.oublier();
  }

  oublier() {
    this.plan = null; // { genre, debut, fin, … } : ce qu'il a décidé de faire
    this.repos = this.image + this.entre(this.niveau.pause) * 0.5; // pas d'attaque avant cette image
    this.poursuite = 0; // enchaînement en cours jusqu'à cette image
    this.dernierCoup = null;
    this.sautTenu = 0;
    this.garde = 0;
    this.charge = null;
    this.menaceVue = null;
    this.reponse = null;
    this.retour = null;
    this.suite = null;
    this.attente = null;
    this.saisi = null;
    this.elan = 0;
    this.gouffre = null; // un trou noir qui aspire tout, et ce qu'il a décidé d'y faire
    this.horloge = 0; // pas de nouvelle envie de ralentir le temps avant cette image
    this.repas = 0; // ni de manger
    this.leurre = null; // l'image que l'adversaire a laissée derrière lui, et s'il s'y laisse prendre
    this.visee = VISEES[0]; // angle visé par les spéciales qui s'orientent
    this.erreur = { valeur: 0, fin: 0 };
  }

  entre([a, b]) {
    return a + this.alea() * (b - a);
  }

  chance(p) {
    return this.alea() < p;
  }

  // `poids` : { nom: importance }. Tire un nom au hasard, en proportion.
  tirer(poids) {
    const noms = Object.keys(poids).filter((nom) => poids[nom] > 0);
    let reste = this.alea() * noms.reduce((somme, nom) => somme + poids[nom], 0);
    return noms.find((nom) => (reste -= poids[nom]) <= 0) ?? noms.at(-1);
  }

  // Commandes du bot pour cette image.
  intentions(moi, autre, monde) {
    const i = intentionsVides();
    this.image += 1;
    this.observer(autre);
    if (moi.estKO || monde.resultat) {
      this.oublier();
      return i;
    }
    if (this.image < this.sautTenu) i.sautTenu = true;
    if (moi.arretImpact > 0) {
      this.noterCoupReussi(moi, autre);
      if (this.charge) Object.assign(i, this.charge.champs);
      return i;
    }
    const vu = this.regarder(moi, autre, monde);
    if (moi.tenuPar !== null || moi.captif || moi.enfoui > 0) this.seDebattre(i);
    else if (moi.tient !== null) this.projeter(i, moi, autre, monde);
    else if (moi.rebord) this.quitterRebord(i, moi, vu);
    else if (moi.aTerre > 0) this.seRelever(i, moi, vu);
    else if (moi.etourdissement > 0 || moi.etourdi > 0) this.subir(i, moi, monde);
    else if (moi.action) this.poursuivre(i, moi, vu, monde);
    else if (!moi.roulade && !moi.esquive) this.combattre(i, moi, autre, vu, monde);
    this.rester(i, moi, monde);
    return i;
  }

  // ---------- regarder ----------
  observer(c) {
    const { hauteur, estKO, temps } = c;
    if (this.trompe(c)) {
      const { x, y, sens } = c.reflet;
      this.vues.push({ x, y, vx: 0, vy: 0, sens, sol: c.sol, etourdissement: 0, arretImpact: 0, enGarde: false, hauteur, protege: 0, occupe: 0, estKO, sprint: 0, temps: 1, captif: null, auRebord: false, action: null });
      if (this.vues.length > MEMOIRE) this.vues.shift();
      return;
    }
    const { x, y, vx, vy, sens, sol, action, etourdissement, arretImpact, enGarde, protege, occupe, sprint, captif } = c;
    this.vues.push({
      x, y, vx, vy, sens, sol, etourdissement, arretImpact, enGarde, hauteur, protege, occupe, estKO, sprint, temps,
      captif: captif && { reste: captif.reste },
      auRebord: Boolean(c.rebord),
      action: action && { ref: action, coup: action.coup, image: action.image, aerien: action.aerien, saisie: Boolean(action.saisie), pleine: Boolean(action.pleine) },
    });
    if (this.vues.length > MEMOIRE) this.vues.shift();
  }

  // Une image de l'adversaire est restée derrière son esquive : il la prend un moment pour lui, d'autant plus qu'il joue mal.
  trompe({ reflet }) {
    if (!reflet) return false;
    if (this.leurre?.reflet !== reflet) {
      const naif = 1 - this.niveau.justesse;
      this.leurre = { reflet, dupe: this.chance(0.2 + 0.7 * naif), fin: this.image + 14 + 44 * naif };
    }
    return this.leurre.dupe && this.image < this.leurre.fin;
  }

  // Ce qu'il croit savoir de l'adversaire : une vue d'il y a `reaction` images, prolongée jusqu'à maintenant.
  regarder(moi, autre, monde) {
    // Quand son propre coup vient de toucher, il sait déjà ce qui suit : la suite était prévue.
    const voulu = this.image < this.poursuite ? Math.min(4, this.niveau.reaction) : this.niveau.reaction;
    const retard = Math.min(this.vues.length - 1, voulu);
    const vue = this.vues[this.vues.length - 1 - retard];
    const geste = vue.action && gesteDe(autre.moveset, vue.action.coup, vue.action.aerien ? 'air' : 'sol', vue.action.pleine);
    const chemin = trajectoire(vue, monde, retard + HORIZON, { elan: vue.action ? 0 : retard + 10, geste, k: vue.action?.image });
    if (this.image > this.erreur.fin) this.erreur = { valeur: (this.alea() * 2 - 1) * this.niveau.flou, fin: this.image + 25 };
    const { valeur } = this.erreur;
    if (valeur) for (const p of chemin) p.x += valeur;
    const maintenant = chemin[retard];
    return {
      ...vue, retard, geste, x: maintenant.x, y: maintenant.y, sol: maintenant.sol,
      protege: Math.max(0, vue.protege - retard), occupe: Math.max(0, vue.occupe - retard),
      a: (k) => chemin[Math.min(retard + k, chemin.length - 1)],
    };
  }

  // Le coup que l'adversaire donne va-t-il toucher, et dans combien d'images ?
  menace(moi, vu, monde) {
    const { action, geste } = vu;
    if (!action || !geste.images.length || moi.protege > 12) return null;
    const { coup } = action;
    // Un coup en charge peut partir à tout moment.
    const enCharge = Boolean(coup.charge) && action.image === coup.duree.preparation - 1;
    const maintenant = action.image + (enCharge ? 0 : vu.retard);
    const mien = trajectoire(moi, monde, HORIZON, { elan: 4 });
    for (const { k, depuis, zones } of geste.images) {
      const t = k - maintenant;
      if (t < 0 || t >= HORIZON || depuis !== undefined) continue; // un tir se surveille une fois parti (menaceTirs)
      const lui = vu.a(t);
      for (const zone of zones) if (atteint(zone, lui.x, lui.y, vu.sens, mien[t], moi.hauteur)) return { t, ref: action.ref, coup, saisie: action.saisie, enCharge };
    }
    return null;
  }

  // Un tir en vol va-t-il le toucher, et dans combien d'images ? Il ne compte qu'une fois vu assez longtemps.
  menaceTirs(moi, monde) {
    if (moi.protege > 12) return null;
    let mien;
    let proche = null;
    for (const p of monde.projectiles) {
      if (p.auteur === moi.id || p.captif !== null || p.tir.attire || p.age < this.niveau.reaction * 0.7) continue;
      const temps = p.tir.lumiere ? 1 : tempsEn(monde.zones, p.x, p.y, p.auteur);
      const [pas, monte] = [(p.vx * temps) / 60, (p.vy * temps) / 60];
      if ((moi.x - p.x) * pas < -1) continue; // déjà passé
      mien ??= trajectoire(moi, monde, HORIZON, { elan: 4 });
      const zone = { x: 0, y: 0, rayon: p.rayon };
      const fin = Math.min(HORIZON, p.portee / Math.abs(pas), proche?.t ?? Infinity);
      for (let t = 1; t < fin; t += 1) {
        if (!atteint(zone, p.x + pas * t, p.y + monte * t, 1, mien[t], moi.hauteur)) continue;
        proche = { t, ref: p.action, coup: p.attaque, tir: true };
        break;
      }
    }
    return proche;
  }

  // Un trou noir aspire tout ce qui est à portée : il s'enfuit, s'il a compris à temps.
  fuirLeGouffre(i, moi, monde) {
    const p = monde.projectiles.find(({ auteur, tir }) => auteur !== moi.id && tir.attire);
    if (!p || Math.hypot(p.x - moi.x, p.y - moi.y) > p.tir.attire.portee + 1) return false;
    if (this.gouffre?.id !== p.id) this.gouffre = { id: p.id, fuit: this.chance(this.niveau.maitrise ** 2) };
    if (!this.gouffre.fuit || p.age < this.niveau.reaction) return false;
    this.courir(i, moi, Math.sign(moi.x - p.x) || 1);
    return true;
  }

  // Un coup vient de porter : enchaîner, ou souffler ?
  noterCoupReussi(moi, autre) {
    const { action } = moi;
    if (!action?.touches.size || action === this.dernierCoup || autre.enGarde) return;
    this.dernierCoup = action;
    if (this.chance(this.niveau.enchainer)) {
      this.poursuite = this.image + 50;
      this.plan = null;
    }
  }

  // ---------- situations subies ----------
  seDebattre(i) {
    const { secousses } = this.niveau;
    i.axeX = Math.floor(this.image / secousses) % 2 ? 1 : -1;
  }

  // Projeté : se rattraper en touchant le sol.
  subir(i, moi, monde) {
    this.plan = null;
    this.charge = null;
    this.poursuite = 0;
    if (!moi.culbute || moi.reception > 0) return;
    if (this.attente?.quoi !== 'reception') this.attente = { quoi: 'reception', oui: this.chance(this.niveau.maitrise ** 2), cote: this.tirer({ '-1': 1, 0: 2, 1: 1 }) };
    if (!this.attente.oui || !trajectoire(moi, monde, 7)[7].sol) return;
    i.bouclier = true;
    i.axeX = Number(this.attente.cote);
  }

  seRelever(i, moi, vu) {
    if (this.attente?.quoi !== 'tapis') {
      const pres = Math.abs(vu.x - moi.x) < 2.4;
      const loin = -Math.sign(vu.x - moi.x) || 1;
      this.attente = {
        quoi: 'tapis', fin: this.image + 18 + this.entre([0, 50 - 40 * this.niveau.maitrise]),
        geste: this.tirer(pres ? { attaque: 0.35, fuir: 0.3, passer: 0.15, lever: 0.2 } : { lever: 0.7, fuir: 0.15, passer: 0.15 }), loin,
      };
    }
    const { fin, geste, loin } = this.attente;
    if (this.image < fin) return;
    if (geste === 'attaque') i.rapide = true;
    else if (geste === 'lever') i.axeY = 0.8;
    else i.axeX = geste === 'fuir' ? loin : -loin;
  }

  quitterRebord(i, moi, vu) {
    const { rebord } = moi;
    if (rebord.montee) return;
    if (this.attente?.quoi !== 'rebord') {
      const pres = Math.abs(vu.x - rebord.bord) < 3;
      this.retour = null;
      this.plan = null;
      this.attente = {
        quoi: 'rebord', fin: this.image + 12 + this.entre([0, pres ? 34 : 14]),
        geste: this.tirer(pres ? { attaque: 0.28, roulade: 0.3, saut: 0.27, monter: 0.15 } : { monter: 0.75, saut: 0.15, roulade: 0.1 }),
      };
    }
    if (this.image < this.attente.fin) return;
    const { geste } = this.attente;
    if (geste === 'attaque') i.rapide = true;
    else if (geste === 'roulade') i.bouclier = true;
    else if (geste === 'saut') {
      i.saut = true;
      this.sautTenu = this.image + 12;
    } else i.axeX = -rebord.cote;
  }

  // Il tient l'adversaire : quelques coups, puis la projection la plus utile.
  projeter(i, moi, autre, monde) {
    this.saisi ??= { coups: Math.floor(this.entre([0, 1 + 3 * this.niveau.enchainer])), des: this.image + this.entre([6, 40 - 32 * this.niveau.justesse]) };
    if (this.image < this.saisi.des || moi.coupSaisie > 0) return;
    if (this.saisi.coups > 0 && moi.imagesSaisie > SAISIE.duree * 0.4) {
      this.saisi.coups -= 1;
      i.rapide = true;
      return;
    }
    const [sol] = monde.arene.plateformes;
    const { projections } = moi.moveset;
    const versSens = moi.sens > 0 ? 'droite' : 'gauche';
    const versDos = moi.sens > 0 ? 'gauche' : 'droite';
    const choix = [['avant', versSens, moi.sens], ['arriere', versDos, -moi.sens], ['haut', 'haut', moi.sens], ['bas', 'bas', moi.sens]].map(([nom, direction, sens]) => {
      const projection = projections[nom];
      let note = projection.degats * 0.5 + this.alea() * 4;
      if (this.chance(this.niveau.justesse)) {
        if (sortirait(projection, sens, autre, monde)) note += 30;
        // Vers le bord le plus proche plutôt que vers le milieu.
        if (nom === 'avant' || nom === 'arriere') note += borner(6 - (sol.largeur / 2 - sens * (moi.x - sol.x)) * 0.5, -3, 5);
        else note += 3 * this.niveau.enchainer; // on peut le rattraper en l'air
      }
      return { direction, note };
    });
    i.projection = choix.reduce((a, b) => (b.note > a.note ? b : a)).direction;
    this.saisi = null;
    this.repos = this.image + this.entre(this.niveau.pause);
    if (this.chance(this.niveau.enchainer)) this.poursuite = this.image + 50;
  }

  // Pendant son propre coup : tenir une charge, demander la suite, corriger sa trajectoire.
  poursuivre(i, moi, vu, monde) {
    const { action } = moi;
    const { coup } = action;
    if (this.charge) {
      if (this.image < this.charge.fin) Object.assign(i, this.charge.champs);
      else this.charge = null;
    }
    // Il lâche le tir qu'il chargeait quand l'adversaire arrive sur lui.
    if (coup.tir && this.charge && !vu.estKO && Math.abs(vu.a(4).x - moi.x) < TROP_PRES) {
      this.charge = null;
      i.specialeTenu = false;
      i.rapideTenu = false;
    }
    // L'adversaire approche : il cesse d'accumuler son aura, d'un coup de bouclier s'il y pense.
    if (coup.recolte && this.charge && !vu.estKO && Math.hypot(vu.a(6).x - moi.x, vu.y - moi.y) < DANGER) {
      this.charge = null;
      i.specialeTenu = false;
      i.bouclier = this.chance(this.niveau.maitrise);
    }
    if (aViser(moi)) {
      this.viser(i, moi, vu, monde);
      return;
    }
    if (coup.suite && action.bouton && action.touches.size && this.suite?.action !== action) {
      this.suite = { action, oui: this.chance(0.25 + 0.7 * this.niveau.enchainer), axeY: Number(this.tirer({ 0: 2, 0.8: 1, '-0.55': 1 })), des: action.image + 1 + this.entre([0, 3]) };
    }
    if (this.suite?.action === action && this.suite.oui && !action.suite && action.image >= Math.max(this.suite.des, coup.fenetreSuite?.[0] ?? 0)) {
      i[action.bouton] = true;
      i.axeY = this.suite.axeY;
      i.axeX = 0.3 * (Math.sign(vu.x - moi.x) || moi.sens);
    }
    if (coup.boucle && coup.tir) {
      // Il continue de tirer tant que l'adversaire est devant lui, à portée et à sa hauteur.
      const devant = (vu.x - moi.x) * moi.sens;
      i.specialeTenu = devant > 0.3 && devant < coup.tir.portee + 1.4 && Math.abs(vu.y - moi.y) < 1.4 && !vu.estKO && (devant > 1.6 || vu.occupe > 0);
    } else if (coup.boucle) i.rapideTenu = Math.abs(vu.x - moi.x) < 1.9 && !vu.enGarde;
    const [sol] = monde.arene.plateformes;
    // Lancé à toute allure, il insiste tant que l'adversaire est encore devant, et qu'il reste assez de sol pour s'arrêter.
    if (coup.prolonge && moi.sol && (vu.x - moi.x) * moi.sens > 1 && sol.largeur / 2 - (moi.x - sol.x) * moi.sens > 7) i.axeX = moi.sens;
    if (moi.sol) return;
    i.axeX = Math.abs(moi.x - sol.x) > sol.largeur / 2 ? versLeSol(moi, sol) : this.deriver(moi, vu.a(8).x, monde);
  }

  // Le bras tendu montre où partir : vers le terrain s'il en est sorti, sinon vers l'adversaire.
  viser(i, moi, vu, monde) {
    const [sol] = monde.arene.plateformes;
    if (!moi.sol && Math.abs(moi.x - sol.x) > sol.largeur / 2) Object.assign(i, versAngle(-Math.sign(moi.x - sol.x), this.visee));
    else {
      const ou = vu.a(12);
      const [dx, dy] = [ou.x - moi.x, ou.y + 0.4 - moi.y];
      const loin = Math.hypot(dx, dy) || 1;
      Object.assign(i, { axeX: dx / loin, axeY: Math.max(dy / loin, moi.sol ? 0.25 : -1) });
    }
  }

  // ---------- combattre ----------
  combattre(i, moi, autre, vu, monde) {
    const [sol] = monde.arene.plateformes;
    const dehors = !moi.sol && (Math.abs(moi.x - sol.x) > sol.largeur / 2 + HORS || moi.y < sol.y - 0.2);
    if (!dehors) this.retour = null;
    if (autre.estKO) {
      // Personne à combattre : il revient vers le milieu et attend.
      this.poursuite = 0;
      if (dehors) this.revenir(i, moi, monde);
      else if (Math.abs(moi.x - sol.x) > 4) this.courir(i, moi, Math.sign(sol.x - moi.x));
      else if (this.peutAccumuler(moi)) this.accumuler(i, 200, moi);
      return;
    }
    if (!dehors && this.fuirLeGouffre(i, moi, monde)) return;
    if (this.seDefendre(i, moi, vu, monde, dehors)) return;
    if (this.ralentirLeTemps(i, moi, vu)) return;
    if (this.seSoigner(i, moi, vu)) return;
    if (this.attaquer(i, moi, autre, vu, monde, dehors)) return;
    if (dehors && !(this.plan?.genre === 'chasser' && this.image < this.plan.fin && moi.y > sol.y - 1)) this.revenir(i, moi, monde);
    else this.seDeplacer(i, moi, vu, monde);
  }

  // Un coup arrive : une décision par coup vu, puis le bon geste au bon moment.
  seDefendre(i, moi, vu, monde, dehors) {
    const [geste, tir] = [this.menace(moi, vu, monde), this.menaceTirs(moi, monde)];
    const menace = geste && tir ? (tir.t < geste.t ? tir : geste) : geste ?? tir;
    if (menace && menace.ref !== this.menaceVue) {
      this.menaceVue = menace.ref;
      this.reponse = this.chance(this.niveau.defense) ? this.choisirReponse(moi, menace, dehors) : null;
    }
    if (!menace || !this.reponse) {
      if (!moi.sol || this.image >= this.garde) return false;
      i.bouclier = true;
      return true;
    }
    const { t } = menace;
    const loin = -Math.sign(vu.x - moi.x) || -moi.sens;
    switch (this.reponse) {
      case 'garde':
        if (t > 10) return false;
        i.bouclier = true;
        this.garde = this.image + t + 4;
        return true;
      case 'roulade': case 'traverser':
        if (t > 11) return false;
        i.bouclier = true;
        i.esquive = this.reponse === 'roulade' ? loin : -loin;
        return true;
      case 'sur place':
        if (t > 10) return false;
        i.bouclier = true;
        i.axeY = -0.8;
        return true;
      case 'contre': {
        if (t > 15) return false;
        const parade = paradeDe(moi);
        Object.assign(i, parade?.cle === 'neutre' ? { speciale: true, axeX: -0.25 * loin } : { speciale: true, axeX: -0.35 * loin, axeY: -0.8 });
        if (parade?.tient) {
          this.charge = { fin: this.image + t + 6, champs: { specialeTenu: true } };
          i.specialeTenu = true;
        }
        return true;
      }
      case 'saut':
        if (t > 14) return false;
        i.saut = true;
        i.axeX = menace.tir ? -loin : loin; // par-dessus un tir, on gagne du terrain
        this.sautTenu = this.image + 12;
        this.reponse = null;
        return true;
      case 'reculer':
        i.axeX = loin;
        return true;
      case 'esquive aérienne':
        if (t > 12) return false;
        i.bouclier = true;
        i.axeX = 0.6 * loin;
        return true;
      default:
        return false;
    }
  }

  choisirReponse(moi, { t, coup, saisie, enCharge, tir }, dehors) {
    const { mecaniques, utilises } = moi;
    if (!moi.sol) return mecaniques.esquives && !utilises.has('esquive') && !dehors && t >= 3 ? 'esquive aérienne' : null;
    const imparable = saisie || coup.briseGarde;
    const parade = paradeDe(moi);
    return this.tirer({
      garde: imparable ? 0 : [0, 0.12, 0.9, 1.3][moi.bouclier] ?? 1,
      roulade: t >= 4 ? 0.35 : 0,
      traverser: t >= 5 ? 0.25 : 0,
      'sur place': mecaniques.esquives && t >= 3 ? 0.45 : 0,
      contre: parade && !imparable && t >= parade.debut + 1 ? (parade.tient ? 0.6 : 0.35) : 0,
      saut: t >= 7 ? (tir ? 0.7 : 0.25) : 0,
      reculer: !tir && (t >= 9 || enCharge) ? 0.45 : 0,
    });
  }

  // ---------- attaquer ----------
  attaquer(i, moi, autre, vu, monde, dehors) {
    const enchaine = this.image < this.poursuite;
    // Une ouverture : il est occupé pour longtemps, ou sonné.
    if (vu.occupe > 7 && !vu.enGarde && this.ouverture !== vu.action?.ref) {
      this.ouverture = vu.action?.ref;
      if (this.chance(this.niveau.punir)) this.repos = Math.min(this.repos, this.image);
    }
    if (!enchaine && this.image < this.repos) return false;
    if (!enchaine && this.image % 2) return false; // chercher coûte : une image sur deux suffit
    // De très loin, un tir bien chargé vaut mieux qu'une rafale.
    if (!enchaine && Math.abs(vu.x - moi.x) > LOIN && this.chargerDeLoin(i, moi, vu)) return true;
    const choix = this.coupsPossibles(moi, autre, vu, monde);
    if (!choix.length) return this.chargerDeLoin(i, moi, vu);
    const meilleur = choix.reduce((a, b) => (b.note > a.note ? b : a));
    let retenu = meilleur;
    if (!this.chance(this.niveau.justesse)) retenu = choix[Math.floor(this.alea() * choix.length)];
    else if (!enchaine && meilleur.note < this.exigence()) return this.chargerDeLoin(i, moi, vu); // on peut espérer mieux
    if (dehors && !this.pourraRevenir(moi, monde, retenu)) {
      this.repos = this.image + 4;
      return false;
    }
    // D'assez loin, autant laisser grandir le tir.
    const { coup } = retenu.option;
    const loin = Math.abs(vu.x - moi.x);
    this.lancer(i, retenu, vu, coup.tir?.paliers && moi.sol && loin > TROP_PRES + 1.4 && this.chance(this.niveau.justesse) ? chargePour(coup, loin + 1.2) : 0);
    return true;
  }

  // Un tir porte d'autant plus loin qu'il est chargé : de loin, il le prépare au lieu de s'approcher.
  // Une décision par approche.
  chargerDeLoin(i, moi, vu) {
    if (!moi.sol || !this.plan || this.plan.vise || vu.estKO || Math.abs(vu.y - moi.y) > 1) return false;
    const loin = Math.abs(vu.x - moi.x);
    const option = commandesDe(moi.moveset).sol.find(({ coup, cle }) => cle && coup.charge && coup.tir);
    if (!option || moi.smashFinal || moi.sortis.includes(option.coup.tir.genre)) return false;
    const tenue = chargePour(option.coup, loin + 1.2);
    if (!tenue) return false;
    this.plan.vise = true;
    if (!this.chance(0.3 + 0.4 * this.niveau.justesse)) return false;
    this.lancer(i, { option, cote: Math.sign(vu.x - moi.x) || moi.sens, impact: { k: option.geste.total } }, vu);
    this.charge = { fin: this.image + option.coup.duree.preparation + tenue, champs: option.tenir() };
    Object.assign(i, this.charge.champs);
    return true;
  }

  // Au début d'une approche il attend le bon coup, puis se contente de moins.
  exigence() {
    const depuis = this.image - Math.max(this.repos, this.plan?.debut ?? 0);
    return 9 - depuis * 0.14;
  }

  coupsPossibles(moi, autre, vu, monde) {
    const lieu = moi.sol ? 'sol' : 'air';
    const [sol] = monde.arene.plateformes;
    const bout = sol.largeur / 2 - 0.3;
    const vers = Math.sign(vu.x - moi.x) || moi.sens;
    const mien = moi.sol ? null : trajectoire(moi, monde, HORIZON);
    const glisse = moi.sol ? (Math.sign(moi.vx) * moi.vx * moi.vx) / (2 * moi.physique.frictionSol) : 0;
    const choix = [];
    for (const option of commandesDe(moi.moveset)[lieu]) {
      const { geste, coup, genre, cle } = option;
      if (!geste.images.length || (option.reserve && !option.reserve(moi))) continue;
      const remplace = moi.smashFinal || (moi.jauge >= 100 && moi.moveset.commandes.speciale?.ko); // ✕ seul donne alors autre chose
      if (genre === 'speciale' && cle === 'neutre' && remplace) continue;
      if ((coup.uneFois && moi.utilises.has(coup.nom)) || moi.recharges[coup.nom] || moi.sortis.includes(coup.tir?.genre)) continue;
      const cote = option.tourne ? vers : moi.sens;
      if (option.lance && moi.vx * cote < moi.physique.vitesseCourse * 0.8) continue;
      // Un coup qui emporte dans le vide ne vaut pas la chute.
      if ((geste.avance || glisse) && Math.abs(moi.x + glisse + cote * geste.avance - sol.x) > bout) continue;
      if ((coup.chuteLibre || genre === 'final') && !moi.sol && Math.abs(moi.x - sol.x) > bout) continue;
      const impact = contact(geste, cote, moi, mien, vu);
      if (impact) choix.push({ option, cote, impact, note: this.noter(option, cote, impact, moi, autre, vu, monde) });
    }
    return choix;
  }

  // Ce que vaut un coup ici et maintenant : ce qu'il rapporte s'il touche, ce qu'il coûte s'il manque.
  noter({ geste, coup, genre, pleine }, cote, { k, zone }, moi, autre, vu, monde) {
    const { attaque } = zone;
    const puissance = pleine ? 1 + (coup.bonusCharge ?? CHARGE.bonus) : 1;
    const sur = vu.occupe >= k && !vu.enGarde; // il ne peut plus l'éviter
    // Plus un coup est long à partir, plus il laisse le temps de l'éviter. Un tir ne met pas son auteur en danger.
    const reussite = sur ? 0.97 : geste.tir ? borner(1 - k * 0.022, 0.3, 0.8) : borner(0.98 - k * 0.043, 0.12, 0.9);
    let gain;
    if (genre === 'saisie') {
      gain = (vu.enGarde ? 20 : 10) - (vu.sol ? 0 : 6);
    } else {
      const ou = vu.a(k);
      const direction = attaque.ejection.angle > 90 ? cote : (zone.sens * cote || Math.sign(ou.x - moi.x) || cote);
      gain = Math.max(attaque.degats, geste.degats) * puissance + (coup.suite ? 7 * this.niveau.enchainer : 0) + (attaque.immobilise ?? 0) * 0.12;
      if (sortirait(attaque, direction, { x: ou.x, y: ou.y, sol: ou.sol, pourcentage: autre.pourcentage, pvRestants: autre.pvRestants, physique: autre.physique }, monde, puissance)) gain += 22;
      else if (autre.pourcentage > MUR) gain *= 0.6; // autant chercher le coup qui le fera sortir
      if (vu.enGarde) gain = coup.briseGarde || (coup.degatsBouclier ?? 1) > 1 ? gain + 8 : gain * 0.15;
      if (genre === 'final' || genre === 'jauge') gain += 10;
    }
    let note = 3 + reussite * gain - (1 - reussite) * Math.max(0, geste.total - k) * 0.27;
    // À bout portant, un tir laisse le temps d'être frappé, surtout s'il ne repousse pas.
    if (geste.tir && !sur && Math.abs(vu.x - moi.x) < TROP_PRES + (attaque.ejection.base < 3 ? 1.2 : 0)) note -= 4;
    if (coup.chuteLibre) note *= 0.6;
    note *= 0.8 ** this.recents.filter((nom) => nom === coup.nom).length;
    // Une préférence du moment, pour ne pas jouer toujours pareil.
    const envies = this.plan?.envies;
    if (envies) note *= envies[coup.nom] ??= this.entre([0.6, 1.4]);
    return note;
  }

  // `tenue` : images de charge déjà décidées.
  lancer(i, { option, cote, impact }, vu, tenue = 0) {
    const { coup, geste } = option;
    Object.assign(i, option.entree(cote));
    if (i.rapide) i.rapideTenu = true;
    this.charge = null;
    if (coup.charge && option.tenir) {
      // Il charge quand il a le temps, et parfois pour surprendre.
      if (!tenue && vu.occupe - impact.k > 12) tenue = Math.min(coup.chargeEn ?? CHARGE.max, (vu.occupe - impact.k - 6) * this.niveau.justesse);
      else if (!tenue && this.chance(0.12)) tenue = this.entre([8, 45]);
      const { paliers } = coup.tir ?? {};
      if (paliers) tenue = paliers[palierDe(coup.tir, tenue)].des ?? 0; // entre deux paliers, attendre ne sert à rien
      if (tenue > 0) {
        this.charge = { fin: this.image + coup.duree.preparation + tenue, champs: option.tenir(cote) };
        Object.assign(i, this.charge.champs);
      }
    }
    this.recents.push(coup.nom);
    if (this.recents.length > 7) this.recents.shift();
    this.repos = this.image + geste.total + this.entre(this.niveau.pause);
    this.plan = null;
  }

  // ---------- temps ralenti ----------
  // Il ouvre sa zone quand l'adversaire est assez loin pour ne pas frapper pendant le geste, assez près pour y entrer.
  ralentirLeTemps(i, moi, vu) {
    const coup = specialeDe(moi, 'bas');
    if (!coup?.ralentit || !moi.sol || moi.recharges[coup.nom] || vu.estKO || this.image < this.horloge) return false;
    const { rayon, image } = coup.ralentit;
    const ou = vu.a(image);
    const ecart = Math.hypot(ou.x - moi.x, ou.y - moi.y);
    if (ecart > rayon + 2.4 || (ecart < rayon && vu.occupe < image + 12)) return false;
    this.horloge = this.image + 60;
    if (vu.action || !this.chance(0.1 + 0.25 * this.niveau.justesse)) return false;
    Object.assign(i, { speciale: true, axeX: 0.35 * (Math.sign(vu.x - moi.x) || moi.sens), axeY: -0.8 });
    // L'adversaire est au ralenti : c'est le moment d'y aller.
    this.repos = this.image + image + 10;
    this.plan = null;
    return true;
  }

  // ---------- santé ----------
  // Blessé, et l'adversaire loin ou à terre : il prend le temps de manger. Il y pense une fois par seconde.
  seSoigner(i, moi, vu) {
    const coup = specialeDe(moi, 'bas');
    if (!coup?.soin || !moi.sol || moi.recharges[coup.nom] || moi.pourcentage < 30 || this.image < this.repas) return false;
    if (!vu.estKO && Math.abs(vu.x - moi.x) < (coup.soin.image - vu.occupe) * 0.17) return false;
    this.repas = this.image + 60;
    if (!this.chance(0.25 + 0.4 * this.niveau.defense)) return false;
    Object.assign(i, { speciale: true, axeY: -0.8 });
    this.plan = null;
    return true;
  }

  // ---------- aura ----------
  peutAccumuler(moi) {
    return Boolean(moi.sol && !moi.auraPleine && recolteDe(moi) && !(moi.eveille > 0) && !(moi.fatigue > 0));
  }

  accumuler(i, duree, moi) {
    Object.assign(i, { speciale: true, axeY: recolteDe(moi) === 'bas' ? -0.8 : 0 });
    this.charge = { fin: this.image + duree, champs: { specialeTenu: true } };
    Object.assign(i, this.charge.champs);
    this.plan = null;
  }

  // Après ce coup (ou huit images à dériver), lui restera-t-il de quoi remonter ?
  pourraRevenir(moi, monde, coup = null) {
    const [sol] = monde.arene.plateformes;
    return RETOURS.some((r) => {
      if (!r.possible(moi)) return false;
      if (!coup) return atterrirait(moi, monde, script(r, sol, 8), 150);
      let fini = 0;
      return atterrirait(moi, monde, (t, c) => {
        if (t === 0) return coup.option.entree(coup.cote);
        if (!fini && c.action) return { axeX: versLeSol(c, sol) };
        fini ||= t;
        return script(r, sol, 5)(t - fini, c); // cinq images de marge
      }, 170);
    });
  }

  // ---------- se déplacer ----------
  // Hors du terrain : il garde ses ressources tant qu'il peut encore attendre, et revient au dernier bon moment.
  revenir(i, moi, monde) {
    const [sol] = monde.arene.plateformes;
    i.axeX = versLeSol(moi, sol);
    const vers = Math.sign(i.axeX) || 1;
    this.plan = null;
    if (moi.libre) return;
    this.retour ??= { propre: this.chance(this.niveau.maitrise), prochain: this.image + this.entre([3, 24]), examen: 0 };
    const possibles = RETOURS.filter((r) => r.possible(moi));
    const jouer = (r) => {
      this.visee = r.angle ?? VISEES[0];
      Object.assign(i, r.jouer(0, vers, moi, sol));
      if (i.saut) this.sautTenu = this.image + 12;
    };
    if (!this.retour.propre) {
      // Il s'affole : il appuie trop tôt, ou trop tard.
      if (this.image < this.retour.prochain) return;
      const r = possibles.find(({ nom }) => nom !== 'planer');
      if (r) jouer(r);
      this.retour.prochain = this.image + this.entre([14, 40]);
      return;
    }
    if (this.image < this.retour.examen) return;
    // Plus il attend, plus il a le temps de se rapprocher : il ne part que quand attendre ne marcherait plus.
    const suffit = (attente) => possibles.find((r) => (r.nom !== 'planer' || attente === 6) && atterrirait(moi, monde, script(r, sol, attente)));
    if (suffit(6)) {
      this.retour.examen = this.image + 2;
      return;
    }
    const maintenant = suffit(0);
    if (maintenant) {
      jouer(maintenant);
      return;
    }
    if (suffit(16)) {
      this.retour.examen = this.image + 8;
      return;
    }
    this.retour.examen = this.image + 6;
    // Rien ne suffit : il essaie quand même, en gardant la spéciale pour la fin.
    const dernier = moi.vy < 1 && (possibles.find(({ nom }) => nom === 'saut') ?? possibles.find(({ nom }) => nom.startsWith('spéciale')) ?? possibles.at(-1));
    if (dernier) jouer(dernier);
  }

  // Direction en l'air pour arriver à cette abscisse, sans sortir du terrain.
  deriver(moi, x, monde) {
    const [sol] = monde.arene.plateformes;
    const loin = moi.x + moi.vx * 0.3 - sol.x;
    if (Math.abs(loin) > sol.largeur / 2 - 0.4 && this.plan?.genre !== 'chasser') return -Math.sign(loin);
    return borner((x - moi.x - moi.vx * 0.12) * 1.3, -1, 1);
  }

  courir(i, moi, vers, vite = false) {
    i.axeX = vers;
    if (!vite || moi.sprint === vers || !moi.sol) {
      this.elan = 0;
      return;
    }
    // Deux impulsions : le stick revient un instant au centre.
    this.elan += 1;
    if (this.elan % 8 === 3) i.axeX = 0;
  }

  sauter(i, haut = true) {
    i.saut = true;
    if (haut) {
      i.sautTenu = true;
      this.sautTenu = this.image + 12;
    } else i.petitSaut = true;
  }

  seDeplacer(i, moi, vu, monde) {
    const { plan } = this;
    const suivre = this.image < this.poursuite;
    if (!plan || this.image >= plan.fin || (suivre && plan.genre !== 'suivre')) this.plan = this.choisirPlan(moi, vu, monde, suivre);
    PLANS[this.plan.genre](this, i, moi, vu, monde, this.plan);
  }

  choisirPlan(moi, vu, monde, suivre) {
    const [sol] = monde.arene.plateformes;
    const ecart = Math.abs(vu.x - moi.x);
    const dessus = vu.y - moi.y;
    const { audace, bordure, defense } = this.niveau;
    const nouveau = (genre, duree, options) => ({ genre, debut: this.image, fin: this.image + this.entre(duree), envies: {}, ...options });
    if (suivre) return nouveau('suivre', [30, 40]);
    if (!vu.sol && Math.abs(vu.x - sol.x) > sol.largeur / 2) {
      return !vu.auRebord && this.chance(bordure) && ecart < 9 ? nouveau('chasser', [50, 80]) : nouveau('guetter', [20, 40]);
    }
    if (this.peutAccumuler(moi) && ecart > DANGER + 1.6 && this.chance(0.35 + 0.5 * defense)) return nouveau('poser', [90, 200]);
    if (vu.protege > 24) return nouveau(ecart < 5 ? 'reculer' : 'attendre', [16, 30]);
    if (vu.sol && dessus > 1.3) return this.chance(0.35 + 0.6 * audace) ? nouveau('monter', [70, 110]) : nouveau('attendre', [15, 40]);
    if (dessus < -1.3 && moi.sol?.type === 'traversable') return nouveau('descendre', [26, 34]);
    const calme = 1 - audace;
    // À portée de coup sans pouvoir frapper tout de suite : se protéger ou prendre du champ.
    if (ecart < 2.6 && this.repos - this.image > 6) {
      const genre = this.tirer({ garder: 0.12 + defense, reculer: 0.3 + 0.2 * calme, danser: 0.3, sauter: 0.14, attendre: 0.5 * calme ** 2 });
      return nouveau(genre, genre === 'sauter' ? [55, 70] : [12, 26], { periode: Math.round(this.entre([9, 14])), petit: this.chance(0.5) });
    }
    const poids = ecart > 5
      ? { approcher: 0.6 + audace, sauter: 0.35, attendre: calme, danser: 0.12 }
      : ecart > 2.4
        ? { approcher: 0.35 + 0.9 * audace, sauter: 0.12 + 0.4 * audace, danser: 0.32, attendre: calme * 0.8, reculer: 0.1, garder: 0.08 }
        : { approcher: 0.3 + 0.4 * audace, sauter: 0.22, danser: 0.16, reculer: 0.16 + 0.4 * calme, garder: 0.06 + 0.4 * defense, attendre: 0.4 * calme };
    const genre = this.tirer(poids);
    const durees = { approcher: [22, 48], sauter: [55, 70], attendre: [12, 42], danser: [26, 52], reculer: [12, 26], garder: [10, 24] };
    return nouveau(genre, durees[genre], { periode: Math.round(this.entre([9, 16])), petit: this.chance(0.5) });
  }

  // Au sol, il ne franchit pas le bord par mégarde.
  rester(i, moi, monde) {
    const [sol] = monde.arene.plateformes;
    if (moi.sol !== sol || moi.action || moi.rebord || this.plan?.genre === 'chasser') return;
    const arret = moi.x - sol.x + (Math.sign(moi.vx) * moi.vx * moi.vx) / (2 * moi.physique.frictionSol);
    const dehors = Math.sign(arret);
    if (Math.abs(arret) < sol.largeur / 2 - 0.5 || Math.sign(i.axeX || moi.vx) !== dehors) return;
    i.axeX = Math.abs(moi.vx) > 3 ? -0.5 * dehors : 0;
    i.esquive = 0;
  }
}

// La prochaine marche vers une plateforme trop haute pour un seul élan.
function marcheVers(moi, but, monde) {
  const { gravite, vitesseSaut, vitesseDoubleSaut } = moi.physique;
  const portee = (vitesseSaut ** 2 + vitesseDoubleSaut ** 2) / (2 * gravite * monde.regles.gravite) - 0.25;
  const pied = moi.sol ? moi.y : 0;
  const marches = monde.arene.plateformes.filter((p) => p.type === 'traversable' && p.y > pied + 0.5 && p.y <= pied + portee && p.y <= but.y + 0.3);
  return marches.reduce((a, b) => (!a || Math.abs(b.x - but.x) - b.y < Math.abs(a.x - but.x) - a.y ? b : a), null);
}

// Ce que fait chaque plan, image après image.
const PLANS = {
  approcher(bot, i, moi, vu) {
    const ecart = vu.a(10).x - moi.x;
    const vers = Math.sign(ecart) || moi.sens;
    if (Math.abs(ecart) > 1.25) bot.courir(i, moi, vers, Math.abs(ecart) > 6);
    else if (moi.sens !== vers) i.axeX = 0.3 * vers;
  },
  danser(bot, i, moi, vu, monde, plan) {
    const vers = Math.sign(vu.x - moi.x) || moi.sens;
    const ecart = Math.abs(vu.x - moi.x);
    const avance = Math.floor((bot.image - plan.debut) / plan.periode) % 2 === 0;
    i.axeX = (avance || ecart > 5) && ecart > 1.8 ? vers : -vers;
  },
  attendre(bot, i, moi, vu) {
    const vers = Math.sign(vu.x - moi.x) || moi.sens;
    if (moi.sens !== vers) i.axeX = 0.3 * vers;
  },
  // Assez loin pour prendre la pose et laisser monter son aura.
  poser(bot, i, moi, vu, monde, plan) {
    if (bot.peutAccumuler(moi) && Math.abs(vu.a(6).x - moi.x) > DANGER + 0.6) bot.accumuler(i, plan.fin - bot.image, moi);
    else plan.fin = bot.image;
  },
  reculer(bot, i, moi, vu, monde, plan) {
    const loin = -Math.sign(vu.x - moi.x) || 1;
    const [sol] = monde.arene.plateformes;
    // Dos au vide, il passe par-dessus.
    if (sol.largeur / 2 - loin * (moi.x - sol.x) < 2) {
      Object.assign(plan, { genre: 'sauter', petit: false, fin: bot.image + 60 });
      return;
    }
    i.axeX = loin;
  },
  garder(bot, i, moi) {
    if (moi.bouclier > 1) i.bouclier = true;
  },
  sauter(bot, i, moi, vu, monde, plan) {
    if (moi.sol) {
      if (plan.parti && bot.image > plan.parti + 4) {
        plan.fin = bot.image; // de retour au sol
        return;
      }
      if (!plan.parti) {
        bot.sauter(i, !(plan.petit && moi.mecaniques.petitSaut) || vu.y - moi.y > 1);
        plan.parti = bot.image;
      }
      i.axeX = Math.sign(vu.x - moi.x);
      return;
    }
    plan.parti ??= bot.image;
    const vise = vu.a(12);
    i.axeX = bot.deriver(moi, vise.x - Math.sign(vise.x - moi.x) * 0.8, monde);
    if (vise.y - moi.y > 1.6 && moi.vy < 1.5 && moi.sautsRestants > 0) bot.sauter(i);
    else if (moi.mecaniques.chuteRapide && !moi.chuteRapide && moi.vy < -1 && moi.y - vise.y > 1.2 && bot.niveau.maitrise > 0.8 && bot.image % 4 === 0) i.axeY = -0.8;
  },
  monter(bot, i, moi, vu, monde, plan) {
    const marche = marcheVers(moi, vu, monde);
    if (!marche || (moi.sol && moi.y >= vu.y - 0.6)) {
      plan.fin = bot.image;
      return;
    }
    const demi = marche.largeur / 2 - 0.5;
    const x = borner(moi.x, marche.x - demi, marche.x + demi);
    if (moi.sol) {
      if (Math.abs(x - moi.x) > 0.7) bot.courir(i, moi, Math.sign(x - moi.x));
      else bot.sauter(i);
      return;
    }
    i.axeX = bot.deriver(moi, x, monde);
    if (moi.vy < 1.5 && moi.y < marche.y && moi.sautsRestants > 0) bot.sauter(i);
  },
  descendre(bot, i, moi, vu, monde, plan) {
    if (!plan.parti) {
      i.bas = true;
      plan.parti = true;
    }
    if (!moi.sol) i.axeX = bot.deriver(moi, vu.a(15).x, monde);
  },
  // L'adversaire est dehors : l'attendre près du bord, à portée de coup.
  guetter(bot, i, moi, vu, monde) {
    const [sol] = monde.arene.plateformes;
    const cote = Math.sign(vu.x - sol.x) || 1;
    const poste = sol.x + cote * (sol.largeur / 2 - (vu.auRebord ? 1.7 : 1.3));
    if (!moi.sol) i.axeX = bot.deriver(moi, poste, monde);
    else if (Math.abs(poste - moi.x) > 0.5) bot.courir(i, moi, Math.sign(poste - moi.x), Math.abs(poste - moi.x) > 6);
    else if (moi.sens !== cote) i.axeX = 0.3 * cote;
  },
  // Aller le frapper dans le vide, tant qu'il reste de quoi revenir.
  chasser(bot, i, moi, vu, monde, plan) {
    const [sol] = monde.arene.plateformes;
    const cote = Math.sign(vu.x - sol.x) || 1;
    const vise = vu.a(12);
    if (moi.sol) {
      if (sol.largeur / 2 - cote * (moi.x - sol.x) > 0.9) bot.courir(i, moi, cote, true);
      else {
        i.axeX = cote;
        bot.sauter(i);
      }
      return;
    }
    if (bot.image % 4 === 0 && !bot.pourraRevenir(moi, monde)) {
      plan.fin = bot.image;
      return;
    }
    i.axeX = borner((vise.x - moi.x) * 1.3, -1, 1);
  },
  // Enchaîner : se placer là où l'adversaire retombe.
  suivre(bot, i, moi, vu, monde, plan) {
    const vitesse = moi.physique.vitesseCourse;
    let vise = vu.a(10);
    for (let k = 6; k < HORIZON; k += 4) {
      vise = vu.a(k);
      const montee = Math.max(0, vise.y - moi.y - 1.2);
      if (Math.abs(vise.x - moi.x) - 1.3 <= (vitesse * k) / 60 && montee <= k * 0.09) break;
    }
    const ecart = vise.x - moi.x;
    if (moi.sol) {
      if (Math.abs(ecart) > 1) bot.courir(i, moi, Math.sign(ecart), Math.abs(ecart) > 5);
      if (vise.y - moi.y > 1.5 && Math.abs(ecart) < 2.6) {
        bot.sauter(i);
        i.axeX = Math.sign(ecart) * Math.min(1, Math.abs(ecart));
      }
      return;
    }
    i.axeX = bot.deriver(moi, vise.x - Math.sign(ecart) * 0.6, monde);
    if (vise.y - moi.y > 1.5 && moi.vy < 1.5 && moi.sautsRestants > 0) bot.sauter(i);
  },
};
