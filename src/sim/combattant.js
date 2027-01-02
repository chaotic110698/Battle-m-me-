// Logique d'un combattant. Aucune dépendance à Three.js : le rendu ne fait que lire cet état.
import { PHYSIQUE, CORPS, COMBAT, BOUCLIER, SAISIE, CAPTIVITE, CHARGE, ROULADE, VISEE, IMAGES_PAR_SECONDE } from '../data/config.js';
import { asin, atan2, cos, hypot, sin } from './calcul.js';
import { aEffets, dureeTotale, frappesDe, palierDe, phaseAttaque, postureDe, suiteDe } from './moveset.js';
import { deroulerTapis, palierMarais } from './marais.js';
import { formeDe, observer, userAdaptation } from './evolution.js';
import { perdreElan } from './elan.js';
import { allureReveil, eveillerAction, formeEveillee, grandReveil, palierReveil, plancherJauge, reveiller, soigner } from './reveil.js';
import { deplacer } from './physique.js';
import { REGLES_ENTRAINEMENT } from '../data/regles.js';

const DT = 1 / IMAGES_PAR_SECONDE;
const RAD = Math.PI / 180;

const DUREE_ROULADE = ROULADE.preparation + ROULADE.deplacement + ROULADE.recuperation;

// Mécaniques optionnelles (voir `mecaniques` dans les movesets), en images.
const ESQUIVE = { sol: { duree: 26, fin: 18 }, air: { duree: 30, fin: 22, elan: 10, vitesse: 11 }, debut: 3 };
const REBORD = { portee: 1, bas: 2.4, suspension: 1.9, ecart: 0.35, attente: 12, max: 300, protege: 40, montee: 14, delai: 30 };
const TAPIS = { duree: 90, attente: 18, reception: 12, glisse: 0.5, frein: 22 }; // on glisse un peu avant de s'immobiliser
const CULBUTE = 11; // éjection (m/s) à partir de laquelle on culbute : toucher le sol ainsi met à terre
const PERTE_JAUGE = 15; // dégâts encaissés qui font retomber une jauge KO pleine
const MARTELAGE = { ecart: 8, appuis: 3 }; // ○ répété : images maximum entre deux appuis, et nombre d'appuis
const ENFOUI = { parSecousse: 5, jaillit: 8.5, hauteur: 0.8 }; // enterré : images gagnées à chaque secousse, vitesse en sortant, ce qui dépasse du sol
const RESTE_ABSORBE = 12; // images qu'il reste à un bouclier qui n'absorbe qu'une attaque, une fois touché : la fin de cette attaque

// Part de la distance parcourue à chaque image : départ vif, élan conservé, puis léger freinage.
const PROFIL_ROULADE = (() => {
  const poids = Array.from({ length: ROULADE.deplacement }, (_, i) => {
    const t = i / (ROULADE.deplacement - 1);
    return t < 0.6 ? 1 : 1 - ((t - 0.6) / 0.4) * 0.65;
  });
  const total = poids.reduce((a, b) => a + b);
  return poids.map((p) => p / total);
})();

function rapprocher(valeur, cible, pas) {
  return valeur < cible ? Math.min(valeur + pas, cible) : Math.max(valeur - pas, cible);
}

export class Combattant {
  constructor({ id, nom, moveset, emplacement, regles = REGLES_ENTRAINEMENT }) {
    this.id = id;
    this.nom = nom;
    this.moveset = moveset;
    this.physique = { ...PHYSIQUE, ...moveset.physique };
    this.mecaniques = moveset.mecaniques ?? {};
    this.emplacement = emplacement;
    this.regles = regles;
    this.jaugeFinale = 0; // de 0 à 100, conservée après un K.O.
    this.smashFinal = false;
    this.vies = regles.mode === 'vies' ? regles.vies : 1;
    this.kos = 0;
    this.chutes = 0;
    this.reinitialiser();
  }

  reinitialiser() {
    this.remettreSante();
    this.jaugeFinale = 0;
    this.smashFinal = false;
    this.bouclier = BOUCLIER.coups;
    this.recharge = 0;
    this.imagesKO = 0;
    this.invincibilite = 0;
    this.placer(this.emplacement.depart);
  }

  remettreSante() {
    this.pourcentage = this.regles.degatsDepart;
    this.pvRestants = this.regles.pv;
    this.dernierAttaquant = null;
    this.jauge = plancherJauge(this); // jauge propre au personnage (KO, aura, marais, évolution, élan ou réveil), de 0 à 100
    this.auraPleine = false; // atteinte une fois, l'aura renforce les spéciales jusqu'à ce qu'elle soit vide
    this.degatsJaugePleine = 0;
    this.signaux = []; // évènements à annoncer (jauge pleine…)
  }

  get elimine() {
    return this.vies <= 0;
  }

  placer({ x, y, sens }) {
    this.x = this.xPrecedent = x;
    this.y = this.yPrecedent = y;
    this.vx = 0;
    this.vy = 0;
    this.sens = sens;
    this.sol = null;
    this.sautsRestants = PHYSIQUE.nombreSauts;
    this.libre = false; // chute libre après l'uppercut ascendant
    this.utilises = new Set(); // coups déjà faits depuis le dernier contact avec le sol
    this.esquive = null; // { air, image, depart }
    this.rebord = null; // { cote, image, bord, plateforme, montee }
    this.sansRebord = 0;
    this.aTerre = 0;
    this.releve = 0;
    this.reception = 0; // bouclier pressé juste avant de heurter le sol
    this.petitSautPossible = 0;
    this.accroupi = false;
    this.chuteRapide = false;
    this.culbute = false; // projeté violemment, pas encore repris
    this.projete = false; // emporté par un coup, plus vite que sa propre course
    this.basAvant = false;
    this.freine = false;
    this.bouclierAvant = false;
    this.plateformeIgnoree = null;
    this.imagesDescente = 0;
    this.action = null; // { id, coup, image, touches, charge, direction, suite }
    this.tirs = []; // ce qu'il vient de lancer : le monde s'en charge à la même image (projectiles.js)
    this.zones = []; // les zones de temps ralenti qu'il vient d'ouvrir (temps.js)
    this.temps = 1; // part de sa vitesse que lui laisse la zone d'un adversaire
    this.reflet = null; // image de lui restée derrière une esquive parfaite : { x, y, sens, reste, duree }
    this.captif = null; // retenu par un trou noir ou par la foudre : { trou, reste, ferme, genre }
    this.repit = 0; // images pendant lesquelles aucun tir ne peut plus le retenir
    this.recharges = {}; // coup → images avant de pouvoir le refaire (`recharge`)
    this.tapis = null; // le tapis de roseaux qu'il a déroulé (marais.js) : { coup, x, y, rayon, duree, reste, rendu }
    this.eloigne = 0; // images passées loin de tout adversaire : sa jauge de marais finit par redescendre
    this.adaptation = null; // ce qu'il a appris du dernier coup analysé (evolution.js) : 'physique', 'projectile' ou 'aerienne'
    this.etudes = {}; // ce qu'il vient d'observer → combien de fois : l'intérêt s'émousse
    this.sortis = []; // genres de ses tirs `unique` encore dans l'arène (projectiles.js) ; la liste est refaite à chaque image
    this.arret = 0; // images passées immobile : son élan finit par retomber (elan.js)
    this.eveille = 0; // images de Grand Réveil qui restent, puis de fatigue (reveil.js)
    this.fatigue = 0;
    this.assoupi = 0; // images sans rien donner ni esquiver : sa jauge de réveil finit par redescendre
    this.enfoui = 0; // planté dans le sol jusqu'à la taille, pendant encore tant d'images (`enterre`)
    this.enGarde = false;
    this.etourdi = 0; // bouclier brisé
    this.tient = null; // identifiant de la victime saisie
    this.tenuPar = null;
    this.imagesSaisie = 0;
    this.projection = null; // direction demandée pendant une saisie
    this.coupSaisie = 0; // images restantes du coup donné en tenant l'adversaire
    this.coupDonne = false;
    this.cote = 0; // dernier côté du joystick quand on se débat
    this.secousses = 0; // changements de côté pas encore pris en compte
    this.agitation = 0;
    this.descenteEnAttente = 0;
    this.roulade = null; // { image, direction, sensDepart, depart }
    this.nouvelleImpulsion = 0; // direction tout juste inclinée
    this.sprint = 0; // -1 ou 1 pendant un sprint
    this.sprintLance = false; // pour ne soulever la poussière qu'une fois
    this.stickIncline = 0;
    this.tenue = { sens: 0, images: 0 }; // depuis combien de temps le stick penche de ce côté
    this.demiTour = false; // se retourne sur place : il ne partira que si le stick reste incliné
    this.impulsion = { sens: 0, delai: 0 };
    this.etourdissement = 0;
    this.arretImpact = 0;
    this.memoire = { saut: 0, rapide: 0, puissante: 0, speciale: 0, saisie: 0, smash: 0 };
    this.martelage = { appuis: 0, depuis: Infinity }; // ○ appuyé plusieurs fois de suite, vite
    this.smashDemande = null;
    this.etat = 'repos';
    this.imageEtat = 0;
  }

  get estKO() {
    return this.imagesKO > 0 || this.elimine;
  }

  // La zone où l'on peut être touché suit la posture.
  get hauteur() {
    const { hauteur = CORPS.hauteur } = this.physique;
    if (this.aTerre) return 0.7;
    if (this.enfoui) return ENFOUI.hauteur;
    if (this.accroupi) return 1.15;
    const { stature, part } = this.posture ?? {};
    return stature ? hauteur + (stature - hauteur) * part : hauteur;
  }

  // Pendant une fente, le corps part en avant : la zone vulnérable le suit.
  get decalage() {
    return (this.posture?.avance ?? 0) * this.sens;
  }

  get posture() {
    return this.action && postureDe(this.action.coup, this.action.image);
  }

  fenetre(cle) {
    const bornes = this.action?.coup[cle];
    return Boolean(bornes) && this.action.image >= bornes[0] && this.action.image < bornes[1];
  }

  get enArmure() {
    return this.fenetre('armure');
  }

  // Une tortue avance devant lui : un coup donné vers `sens` tombe-t-il sur sa carapace ?
  derriereCarapace(sens) {
    const { carapace } = this.action?.coup ?? {};
    return Boolean(carapace) && sens === -this.sens && this.action.image >= carapace.debut && this.action.image < carapace.fin;
  }

  // Ce coup, donné par `action`, disparaîtrait-il sans l'atteindre ? Avec `absorbeUne`, une seule attaque y a droit.
  absorbe(action) {
    const { absorbee } = this.action ?? {};
    return this.fenetre('absorbe') && (!absorbee || absorbee === action);
  }

  // Avale un coup. Renvoie vrai si son bouclier vient d'y passer : il ne reste que le temps de finir cette attaque.
  avaler(action, degats) {
    const { coup } = this.action;
    this.action.absorbe = (this.action.absorbe ?? 0) + degats;
    if (!coup.absorbeUne || this.action.absorbee) return false;
    this.action.absorbee = action;
    this.action.image = Math.max(this.action.image, coup.absorbe[1] - RESTE_ABSORBE);
    return true;
  }

  get intangible() {
    if (this.fenetre('intangible') || this.releve > 0) return true;
    if (this.rebord) return this.rebord.montee !== null || this.rebord.image < REBORD.protege;
    if (this.esquive) return this.esquive.image >= ESQUIVE.debut && this.esquive.image < ESQUIVE[this.esquive.air ? 'air' : 'sol'].fin;
    if (!this.roulade) return false;
    const { debut, duree } = ROULADE.intangible;
    return this.roulade.image >= debut && this.roulade.image < debut + duree;
  }

  get attaqueEnCours() {
    return this.action?.coup ?? null;
  }

  // ---------- ce qu'un adversaire attentif peut lire (voir src/ia) ----------
  // Images pendant lesquelles aucun coup ne l'atteindra.
  get protege() {
    let reste = Math.max(this.invincibilite, this.releve);
    if (this.rebord) reste = Math.max(reste, this.rebord.montee ? REBORD.montee - this.rebord.montee.image + 4 : REBORD.protege - this.rebord.image);
    if (this.esquive) reste = Math.max(reste, ESQUIVE[this.esquive.air ? 'air' : 'sol'].fin - this.esquive.image);
    if (this.roulade) reste = Math.max(reste, ROULADE.intangible.debut + ROULADE.intangible.duree - this.roulade.image);
    return reste;
  }

  // Images avant qu'il puisse agir de nouveau.
  get occupe() {
    const arret = this.arretImpact;
    if (this.captif) return arret + this.captif.reste;
    if (this.etourdissement > 0) return arret + this.etourdissement;
    if (this.etourdi > 0) return arret + this.etourdi;
    if (this.enfoui > 0) return arret + this.enfoui;
    if (this.aTerre > 0) return Math.max(0, this.aTerre - (TAPIS.duree - TAPIS.attente));
    if (this.roulade) return DUREE_ROULADE - this.roulade.image;
    if (this.esquive) return ESQUIVE[this.esquive.air ? 'air' : 'sol'].duree - this.esquive.image;
    if (this.action) return arret + dureeTotale(this.action.coup) - this.action.image;
    return arret;
  }

  // Double indépendant, pour essayer une suite de commandes sans toucher au vrai combat.
  copie() {
    const c = Object.assign(Object.create(Combattant.prototype), this);
    for (const cle of ['impulsion', 'tenue', 'memoire', 'martelage', 'esquive', 'roulade', 'captif', 'recharges', 'reflet', 'tapis', 'etudes']) if (c[cle]) c[cle] = { ...c[cle] };
    if (c.rebord) c.rebord = { ...c.rebord, montee: c.rebord.montee && { ...c.rebord.montee } };
    if (c.action) c.action = { ...c.action, touches: new Set(c.action.touches) };
    c.utilises = new Set(this.utilises);
    c.signaux = [];
    c.tirs = [];
    c.zones = [];
    return c;
  }

  // Sprint : deux impulsions rapides dans la même direction, la seconde maintenue, ou le bouton prévu.
  detecterSprint({ axeX, sprint }) {
    const { impulsion, tenue } = this;
    tenue.images = axeX && Math.sign(axeX) === tenue.sens ? tenue.images + 1 : 0;
    tenue.sens = Math.sign(axeX);
    if (impulsion.delai > 0) impulsion.delai -= 1;
    const incline = Math.abs(axeX) > (sprint ? 0.35 : 0.7) ? Math.sign(axeX) : Math.abs(axeX) < 0.35 ? 0 : this.stickIncline;
    this.nouvelleImpulsion = incline !== this.stickIncline ? incline : 0;
    if (this.nouvelleImpulsion) {
      if (impulsion.sens === incline && impulsion.delai > 0) this.sprint = incline;
      impulsion.sens = incline;
      impulsion.delai = PHYSIQUE.delaiDoubleImpulsion;
    }
    this.stickIncline = incline;
    if (sprint && incline) this.sprint = incline;
    // Le sprint dure jusqu'au relâchement.
    if (this.sprint && incline !== this.sprint) this.sprint = 0;
    if (!this.sprint) this.sprintLance = false;
  }

  memoriser(intentions) {
    for (const cle of Object.keys(this.memoire)) {
      if (intentions[cle]) this.memoire[cle] = PHYSIQUE.memoireCommande;
    }
    if (intentions.smashAppui) {
      this.memoire.smash = PHYSIQUE.memoireCommande;
      this.smashDemande = intentions.smashAppui;
    }
    if (intentions.saut && this.attaqueEnCours?.lache) this.action.saute = true; // même avant l'élan : il sautera dès qu'il le peut
    const { martelage } = this;
    martelage.depuis += 1;
    if (intentions.rapide) {
      martelage.appuis = martelage.depuis <= MARTELAGE.ecart ? martelage.appuis + 1 : 1;
      martelage.depuis = 0;
    }
    // Rappuyer sur le même bouton pendant un coup demande la suite de l'enchaînement.
    const bouton = this.action?.bouton;
    if (bouton && this.attaqueEnCours.suite && intentions[bouton]) {
      const [debut, fin] = this.attaqueEnCours.fenetreSuite ?? [0, Infinity];
      if (this.action.image >= debut && this.action.image < fin) {
        this.action.suite = true;
        const { axeY } = intentions;
        this.action.versSuite = Math.abs(axeY) > 0.35 ? (axeY > 0 ? 'haut' : 'bas') : 'neutre';
      }
    }
  }

  avancer(intentions, arene, evenements) {
    this.xPrecedent = this.x;
    this.yPrecedent = this.y;

    if (this.elimine) return;
    if (this.imagesKO > 0) {
      this.imagesKO -= 1;
      if (this.imagesKO === 0 && !this.elimine) this.reapparaitre(evenements);
      return;
    }
    this.recharger();

    // Saisi : on ne fait plus rien, le porteur décide de la position.
    if (this.tenuPar !== null) {
      this.seDebattre(intentions);
      this.etat = 'tenu';
      return;
    }
    // Au centre d'un trou noir, lui seul décide de la position (projectiles.js). Se débattre abrège l'attente.
    if (this.captif) {
      this.seDebattre(intentions);
      this.captif.reste -= 1 + (this.captif.ferme ? 0 : this.secousses * CAPTIVITE.parSecousse);
      this.secousses = 0;
      this.imageEtat += 1;
      return;
    }

    this.memoriser(intentions);
    this.detecterSprint(intentions);
    const nouveauBas = intentions.axeY < -0.6 && !this.basAvant;
    this.basAvant = intentions.axeY < -0.6;
    const nouveauBouclier = intentions.bouclier && !this.bouclierAvant;
    this.bouclierAvant = intentions.bouclier;
    if (nouveauBouclier) this.reception = TAPIS.reception;
    else if (this.reception > 0) this.reception -= 1;
    if (this.arretImpact > 0) {
      this.arretImpact -= 1;
      return;
    }

    if (this.invincibilite > 0) this.invincibilite -= 1;
    if (this.imagesDescente > 0 && --this.imagesDescente === 0) this.plateformeIgnoree = null;
    this.rechargerBouclier();

    if (this.releve > 0) this.releve -= 1;
    if (this.sansRebord > 0) this.sansRebord -= 1;
    if (this.repit > 0) this.repit -= 1;
    this.enGarde = false;
    this.accroupi = false;
    if (this.rebord) {
      this.auRebord(intentions, evenements);
      this.finImage();
      return;
    }
    if (this.etourdissement > 0) {
      this.etourdissement -= 1;
      const frein = this.sol ? PHYSIQUE.frictionSol * 0.5 : COMBAT.freinAirEjection;
      this.vx = rapprocher(this.vx, 0, frein * DT);
    } else if (this.enfoui > 0) {
      this.seDeterrer(intentions, evenements);
    } else if (this.etourdi > 0) {
      this.etourdi -= 1;
      this.vx = rapprocher(this.vx, 0, PHYSIQUE.frictionSol * DT);
    } else if (this.tient !== null) {
      this.vx = 0;
      const visee = intentions.projection ?? intentions.smashAppui;
      if (visee) this.projection = visee;
      else this.frapperEnSaisie();
    } else if (this.aTerre > 0) {
      this.auTapis(intentions, evenements);
    } else if (this.roulade) {
      this.rouler();
    } else if (this.esquive) {
      this.esquiver();
    } else {
      this.piloter(intentions, evenements, { nouveauBas, nouveauBouclier });
    }

    const etaitEnLAir = !this.sol;
    const appui = this.sol;
    if (this.mecaniques.chuteRapide && nouveauBas && !this.sol && this.vy < 0 && !this.etourdissement && !this.action) {
      this.chuteRapide = true;
      this.vy = -24;
    }
    const { transport } = this.action?.coup ?? {};
    if (transport && this.action.image === transport.image) this.changerDeLieu(transport, intentions, arene, evenements);
    if (this.action && this.action.image === this.action.coup.tapis?.image) deroulerTapis(this, this.action.coup, arene, evenements);
    const vitesseChute = this.vy;
    deplacer(this, arene, DT * this.temps, this.regles.gravite);
    if ((this.roulade || this.aTerre > 0) && appui) this.resterSurLeSol(appui);
    if (this.sol) {
      this.sautsRestants = PHYSIQUE.nombreSauts;
      this.libre = false;
      this.chuteRapide = false;
      this.utilises.clear();
      if (etaitEnLAir) {
        // Toucher le sol interrompt une attaque aérienne ou une esquive aérienne.
        if (this.action?.aerien) {
          // Une volte interrompue pendant la frappe laisse quand même le combattant retourné.
          const { coup, image } = this.action;
          if (coup.retournement && phaseAttaque(coup, image) === 'active') this.sens *= -1;
          this.action = null;
        }
        this.esquive = null;
        if (this.culbute) this.heurterLeSol(intentions, evenements);
        const couche = this.aTerre > 0;
        evenements.push({ type: 'atterrissage', x: this.x, y: this.y, couche, dur: this.mecaniques.miseAuSol && (vitesseChute < -15 || couche) });
      }
    } else {
      // Quitter le sol sans sauter consomme le premier saut.
      this.sautsRestants = Math.min(this.sautsRestants, PHYSIQUE.nombreSauts - 1);
      this.chercherRebord(intentions, arene, evenements);
    }
    this.finImage();
  }

  finImage() {
    this.mettreAJourEtat();
    for (const cle of Object.keys(this.memoire)) {
      if (this.memoire[cle] > 0) this.memoire[cle] -= 1;
    }
  }

  // Chaque aller-retour gauche/droite rapproche de la libération.
  seDebattre({ axeX }) {
    if (this.agitation > 0) this.agitation -= 1;
    const cote = Math.abs(axeX) > 0.6 ? Math.sign(axeX) : 0;
    if (!cote || cote === this.cote) return;
    this.cote = cote;
    this.secousses += 1;
    this.agitation = 8;
  }

  // Planté dans le sol, il gigote : chaque secousse l'en rapproche, et il finit par jaillir.
  seDeterrer(intentions, evenements) {
    this.seDebattre(intentions);
    this.enfoui = Math.max(0, this.enfoui - 1 - this.secousses * ENFOUI.parSecousse);
    this.secousses = 0;
    this.vx = 0;
    if (this.enfoui > 0) return;
    this.sol = null;
    this.vy = ENFOUI.jaillit;
    evenements.push({ type: 'deterre', id: this.id, x: this.x, y: this.y });
  }

  // Un coup vient de l'enfoncer dans ce sol : il n'est pas projeté, mais il ne peut plus bouger.
  enterrer(sol, images) {
    this.sol = sol;
    this.y = sol.y;
    this.vx = 0;
    this.vy = 0;
    this.enfoui = images;
    this.etourdissement = 0;
    this.culbute = false;
    this.projete = false;
    this.cote = 0;
    this.secousses = 0;
    this.etat = 'enfoui';
  }

  frapperEnSaisie() {
    if (this.coupSaisie > 0) {
      this.coupSaisie -= 1;
      return;
    }
    if (this.memoire.rapide > 0) {
      this.memoire.rapide = 0;
      this.coupSaisie = this.moveset.coupSaisie.delai;
      this.coupDonne = true; // les dégâts sont appliqués avec les autres coups
    }
  }

  rechargerBouclier() {
    if (this.enGarde || this.etourdi > 0 || this.bouclier >= BOUCLIER.coups) return;
    this.recharge += 1;
    if (this.recharge >= BOUCLIER.recharge) {
      this.recharge = 0;
      // Brisé, il revient entier ; entamé, il regagne un coup à la fois.
      this.bouclier = this.bouclier === 0 ? BOUCLIER.coups : this.bouclier + 1;
    }
  }

  // Certaines spéciales ne servent pas deux fois de suite : on annonce quand elles sont de nouveau prêtes. Un reflet s'efface,
  // un tapis s'enfonce.
  recharger() {
    if (this.tapis && (this.tapis.reste -= 1) <= 0) this.tapis = null;
    if (this.reflet && (this.reflet.reste -= 1) <= 0) this.reflet = null;
    for (const [nom, reste] of Object.entries(this.recharges)) {
      if (reste > 1) this.recharges[nom] = reste - 1;
      else {
        delete this.recharges[nom];
        this.signaux.push('rechargePrete');
      }
    }
  }

  lancer(voulu, options = {}) {
    const coup = formeEveillee(this, voulu) ?? (voulu.sature && palierMarais(this) ? this.moveset.coups[voulu.sature] : formeDe(this, voulu)); // plus éveillé, gorgée de spores, ou plus évolué
    this.action = { coup, image: 0, touches: new Set(), charge: 0, tenue: 0, tour: 0, prolonge: 0, suite: false, aerien: !this.sol && !coup.persiste, ...options };
    eveillerAction(this, this.action);
    if (coup.vise) this.action.angle = coup.vise.angle;
    if (coup.trajet?.orbite) this.action.orbite = this.sens; // le sens dans lequel il tourne, même s'il vise ailleurs
    if (coup.aura && this.auraPleine) this.depenserAura();
    if (coup.duvet && palierMarais(this)) this.action.ampleur = this.moveset.jauge.allonge; // fixée pour tout le geste
    for (const cle of ['rapide', 'puissante', 'speciale', 'saisie', 'smash']) this.memoire[cle] = 0;
    if (coup.uneFois && !this.sol) this.utilises.add(coup.nom);
    if (coup.recharge) this.recharges[coup.nom] = coup.recharge;
    if (coup.sansRebord) this.sansRebord = coup.sansRebord;
    this.descenteEnAttente = 0;
  }

  avancerAction(intentions, evenements) {
    const { action } = this;
    const { coup } = action;
    const { preparation, active } = coup.duree;
    if (coup.vise && action.image < preparation) this.viser(intentions);
    if (action.image === preparation - 1 && this.tenirPose(intentions, evenements)) return;
    // ✕ relâché pendant sa sieste : il se réveille en sursaut, aussi fort que le dit sa jauge.
    if (coup.detente && action.image === preparation - 1) {
      this.lancer(this.moveset.coups[coup.detente[palierReveil(this)]], { bouton: 'speciale', puissance: 0.85 + (0.3 * this.jauge) / 100 });
      return;
    }
    if (coup.prolonge && action.image === preparation + active - 1 && this.prolongerElan(intentions)) return;
    action.image += 1;
    if (action.image === preparation) {
      if (coup.elan && this.sol) this.vx = coup.elan * this.sens;
      // Stick poussé vers l'avant : il y met tout son poids.
      if (coup.accelere && this.sol && intentions.axeX * this.sens > 0.3) {
        this.vx = coup.accelere.elan * this.sens;
        action.puissance = (action.puissance ?? 1) * coup.accelere.puissance;
      }
      // Une seule fois par saut : le coup retient la chute.
      if (coup.suspend && !this.sol && !this.utilises.has('suspension')) {
        this.utilises.add('suspension');
        this.vy = Math.max(this.vy, coup.suspend);
      }
    }
    if (coup.retournement && action.image === preparation + active) this.sens *= -1;
    // Plusieurs tirs peuvent partir à la même image : elle est alors citée autant de fois.
    for (const image of coup.tir?.images ?? []) {
      if (image !== action.image) continue;
      action.rang = (action.rang ?? -1) + 1;
      this.tirs.push({ coup, action, rang: action.rang });
    }
    if (action.image === coup.ralentit?.image) this.zones.push(coup.ralentit);
    if (action.image === coup.soin?.image) soigner(this, coup.soin.points, evenements, 'repas');
    if (coup.lache && this.lacher(intentions)) return;
    if (coup.abrege && this.abreger(intentions)) return;
    this.annoncerAction(evenements);
    if (!intentions.rapideTenu) action.relache = true;
    // ○ jamais relâché : la rafale prend le relais.
    if (coup.maintien && !action.relache && !action.suite && action.image >= preparation + active + 4) {
      this.lancer(this.moveset.coups[coup.maintien], { bouton: 'rapide' });
      return;
    }
    if (coup.boucle && action.image >= preparation + active) {
      const insiste = action.bouton === 'speciale' ? intentions.specialeTenu : intentions.rapideTenu || this.martelage.depuis <= MARTELAGE.ecart * 1.5;
      if (insiste && action.tour < coup.boucle.max) {
        action.tour += 1;
        action.image = preparation;
      } else {
        this.lancer(this.moveset.coups[coup.boucle.sortie]);
      }
      return;
    }
    if (action.suite && action.image >= preparation + active + 2) {
      const rafale = coup.martele && this.martelage.appuis >= MARTELAGE.appuis;
      const suite = this.moveset.coups[rafale ? coup.martele : suiteDe(coup, action.versSuite)];
      if (intentions.axeX) this.sens = Math.sign(intentions.axeX);
      this.lancer(suite, { bouton: action.bouton });
      return;
    }
    if (action.image < dureeTotale(coup)) return;
    this.action = null;
    if (coup.enchaine) this.lancer(this.moveset.coups[coup.enchaine]);
    else if (coup.chuteLibre && !this.sol) this.libre = true;
  }

  // Un saut pendant l'élan : l'attaque continue seule, sous la forme d'un tir, et lui repart du côté du stick. Le saut lui-même
  // suit, à la même image (voir piloter). Sans saut en réserve, rien ne change. Renvoie vrai s'il a lâché son attaque.
  lacher({ axeX }) {
    const { action, physique: { vitesseCourse } } = this;
    const { lache, trajet } = action.coup;
    if (!action.saute || this.sautsRestants <= 0 || action.image < trajet.debut || action.image >= trajet.debut + trajet.duree) return false;
    this.tirs.push({ coup: action.coup, action, rang: 0, source: lache, lieu: this.lieu, deja: [...action.touches].map((cle) => parseInt(cle, 10)) });
    this.action = null;
    this.vx = (Math.abs(axeX) > 0.3 ? axeX : this.sens * 0.5) * vitesseCourse;
    this.memoire.saut = PHYSIQUE.memoireCommande;
    return true;
  }

  // Rappuyer sur ✕ met fin au coup : il garde un peu d'élan, du côté du stick, et retombe. Renvoie vrai s'il y a mis fin.
  abreger({ axeX }) {
    const { coup: { abrege }, image } = this.action;
    if (image < abrege.des || this.memoire.speciale <= 0) return false;
    this.memoire.speciale = 0;
    this.action = null;
    this.libre = !this.sol;
    this.vx = axeX * abrege.vx;
    this.vy = Math.min(this.vy, abrege.vy);
    return true;
  }

  // On reste au bout de la préparation tant que la commande est maintenue : charge, visée, récolte d'aura ou geste tenu.
  // Renvoie vrai si la pose est tenue (ou abandonnée) à cette image.
  tenirPose(intentions, evenements) {
    const { action } = this;
    const { coup } = action;
    if (!coup.charge && !coup.vise && !coup.recolte && !coup.tient) return false;
    if (coup.chargeTouche && intentions.bouclier) {
      this.action = null; // le bouclier annule la charge
      return true;
    }
    const tenue = coup.chargeTouche === 'rapide' ? intentions.rapideTenu : coup.chargeTouche ? intentions.specialeTenu : intentions.smashTenu === action.direction;
    if (!tenue) return false;
    if (coup.recolte) {
      if (this.jauge >= 100) return false;
      this.jauge = Math.min(100, this.jauge + (this.fatigue > 0 ? 0 : coup.recolte)); // trop las, il ne se repose même pas
      if (action.tenue % 16 === 0) evenements.push({ type: 'recolte', id: this.id, x: this.x, y: this.y, force: this.jauge / 5 });
      if (this.jauge >= 100) this.remplirJauge();
      if (this.jauge >= 100 && coup.detente) {
        this.action = null; // reposé pour de bon : il se lève de lui-même
        return true;
      }
    } else if (coup.vise) {
      if (action.tenue >= coup.vise.max) return false;
      action.charge = Math.min(CHARGE.max, action.charge + CHARGE.max / coup.vise.max);
    } else if (coup.tient) {
      if (action.tenue >= coup.tient) return false;
    } else {
      if (action.charge >= CHARGE.max) return false;
      const avant = coup.tir && palierDe(coup.tir, action.charge);
      action.charge = Math.min(CHARGE.max, action.charge + (coup.chargeEn ? CHARGE.max / coup.chargeEn : 1));
      const palier = coup.tir && palierDe(coup.tir, action.charge);
      if (palier > avant) evenements.push({ type: 'palier', id: this.id, x: this.x, y: this.y, sens: this.sens, palier, force: palier });
    }
    action.tenue += 1;
    return true;
  }

  // Tant que le stick reste poussé vers l'avant, l'élan dure et la vitesse monte. Toucher quelqu'un y met fin.
  prolongerElan({ axeX }) {
    const { action } = this;
    if (axeX * this.sens < 0.5 || action.touches.size || action.prolonge >= action.coup.prolonge.max) return false;
    action.prolonge += 1;
    return true;
  }

  // L'espace se replie : d'une image à l'autre il est ailleurs, plus haut, un peu du côté où penche le stick.
  // Il traverse ce qui le séparait de là ; s'il devait arriver dans le sol, il se retrouve dessus, ou juste dessous.
  changerDeLieu({ x, y, vy = 0 }, { axeX }, arene, evenements) {
    const [deX, deY] = [this.x, this.y];
    this.x += x * axeX;
    this.y += y;
    for (const p of arene.plateformes) {
      if (p.type !== 'solide' || Math.abs(this.x - p.x) >= p.largeur / 2 + CORPS.rayon || this.y >= p.y || this.y + CORPS.hauteur <= p.y - p.epaisseur) continue;
      if (this.y < p.y - p.epaisseur - 0.5) this.y = p.y - p.epaisseur - CORPS.hauteur;
      else {
        this.y = p.y;
        this.x = Math.min(Math.max(this.x, p.x - p.largeur / 2), p.x + p.largeur / 2);
      }
    }
    this.xPrecedent = this.x;
    this.yPrecedent = this.y;
    this.vx = 0;
    this.vy = vy;
    this.sol = null;
    evenements.push({ type: 'transport', id: this.id, x: this.x, y: this.y, deX, deY, sens: this.sens });
  }

  // Le bras se tourne vers la direction du joystick. L'angle se compte depuis l'avant, positif vers le haut.
  viser({ axeX, axeY, versX, versY }) {
    const { action } = this;
    const [x, y] = versX || versY ? [versX, versY] : [axeX, axeY];
    if (hypot(x, y) > 0.35) {
      const monde = this.sens > 0 ? action.angle : 180 - action.angle;
      const ecart = ((atan2(y, x) / RAD - monde + 540) % 360 + 360) % 360 - 180;
      const vers = (monde + Math.min(VISEE.rotation, Math.max(-VISEE.rotation, ecart))) * RAD;
      if (Math.abs(cos(vers)) > 0.02) this.sens = Math.sign(cos(vers));
      action.angle = asin(sin(vers)) / RAD;
    }
    if (this.sol) action.angle = Math.max(action.angle, 0); // on ne s'élance pas dans le sol
  }

  // Moments forts d'un coup, pour les effets visuels et sonores.
  annoncerAction(evenements) {
    const { image, coup, charge } = this.action;
    if (!aEffets(this)) return;
    const signaler = (type, donnees) => evenements.push({ type, id: this.id, x: this.x, y: this.y, sens: this.sens, ...donnees });
    if (image === 1 && coup.concentration) signaler('concentration', { secousse: 0.12 });
    if (coup.titre && image === coup.duree.preparation) signaler('ultime', { y: this.y + 1.2, secousse: 0.3, ralenti: 20 });
    const frappes = frappesDe(coup);
    const frappe = frappes.find(({ images: [debut] }) => image === coup.duree.preparation + debut);
    if (frappe && !coup.sansZone && (!coup.unique || frappe === frappes[0])) {
      signaler('geste', {
        force: (frappe.degats ?? coup.degats ?? 2) * (1 + charge / CHARGE.max), // une saisie n'a pas de dégâts
        lame: Boolean(frappe.lame),
        aura: Boolean(coup.stand),
        onde: Boolean(coup.onde),
        miroir: Boolean(coup.miroir),
        sens: this.sens * (frappe.dos ?? coup.dos ? -1 : 1),
        // Au ras du sol : poussière, au premier et au dernier coup d'une série.
        rasant: Boolean(coup.rasant && this.sol && (frappe === frappes[0] || frappe === frappes.at(-1))),
      });
    }
    if (image === (coup.trajet?.debut ?? (coup.elan >= 9 ? coup.duree.preparation : -1))) {
      const { angle } = this.action;
      const vers = coup.vise && atan2(sin(angle * RAD), cos(angle * RAD) * this.sens); // direction choisie
      signaler('elan', { haut: (coup.trajet?.vy ?? 0) > 6, sol: Boolean(this.sol), ...(coup.vise && { vers }) });
    }
    for (const [debut, son] of coup.sons ?? []) if (image === debut) signaler('son', { son });
    if (image === coup.armure?.[0]) signaler('armureActive');
    if (image === coup.contre?.debut) signaler('contreActif');
    if (image === coup.absorbe?.[0]) signaler('absorbeActif');
  }

  // Déplacement imposé par certaines attaques.
  suivreTrajet({ axeX = 0 } = {}) {
    const trajet = this.action?.coup.trajet;
    if (!trajet) return false;
    const { image, charge, coup, prolonge, touches } = this.action;
    const fin = trajet.debut + trajet.duree;
    if (coup.vise) return this.suivreVisee(trajet, fin);
    if (image === fin) {
      if (trajet.vyFin !== undefined && !this.sol) this.vy = trajet.vyFin;
      if (trajet.vxFin !== undefined) this.vx = trajet.vxFin * this.sens;
    }
    if (image < trajet.debut || image >= fin) return false;
    const elan = coup.charge ? 0.6 + (0.8 * charge) / CHARGE.max : coup.prolonge ? (touches.size ? 0.4 : 1 + (coup.prolonge.gain * prolonge) / coup.prolonge.max) : 1;
    this.vx = trajet.vx * elan * this.sens;
    if (trajet.incline) this.vx += trajet.incline * axeX;
    if (trajet.vy !== undefined) {
      this.vy = trajet.vy;
      if (trajet.vy > 0) this.sol = null;
    }
    return true;
  }

  // En l'air, il reste suspendu le temps de viser ; puis il file tout droit dans la direction de son bras.
  // Avec `orbite` { rayon, periode }, il tourne en attendant, même parti du sol ; avec `courbe`, sa course s'incline
  // de tant de degrés par image, comme celle d'une comète.
  suivreVisee({ debut, vitesse, frein = 0.35, orbite, courbe = 0 }, fin) {
    const { image, tenue, charge } = this.action;
    if (image < debut && orbite) {
      const tour = (2 * Math.PI * (image + tenue)) / orbite.periode;
      const allure = (2 * Math.PI * orbite.rayon) / (orbite.periode * DT);
      this.vx = cos(tour) * allure * this.action.orbite;
      this.vy = sin(tour) * allure + PHYSIQUE.gravite * this.regles.gravite * DT;
      if (this.vy > 0) this.sol = null;
      return true;
    }
    if (image > fin || (image < debut && this.sol)) return false;
    const angle = this.action.angle + courbe * Math.max(0, image - debut);
    if (image < debut) {
      this.vx = rapprocher(this.vx, 0, 40 * DT);
      this.vy = PHYSIQUE.gravite * this.regles.gravite * DT; // annule la chute
      return true;
    }
    const elan = vitesse * (1 + (VISEE.elan * charge) / CHARGE.max) * (image === fin ? frein : 1);
    this.vx = cos(angle * RAD) * elan * this.sens;
    if (!this.sol || angle > 5) {
      this.vy = sin(angle * RAD) * elan;
      if (this.vy > 0) this.sol = null;
    }
    return image < fin;
  }

  // ---------- esquives, rebord, mise au sol ----------
  get lieu() {
    return { x: this.x, y: this.y, sens: this.sens };
  }

  // Un coup vient de passer au travers de lui pendant une esquive. Avec `paradoxe`, une image de lui reste là où il
  // était : elle ne frappe pas, ne gêne personne, et trompe parfois l'adversaire. Une seule à la fois.
  dedoubler(evenements) {
    const { paradoxe } = this.mecaniques;
    const { esquive: bienVue } = this.moveset.jauge ?? {}; // ce qu'elle apprend à un naturaliste
    const geste = this.esquive ?? this.roulade;
    if (!(paradoxe || bienVue) || !geste || geste.parfaite) return;
    geste.parfaite = true;
    if (bienVue) {
      observer(this, 'esquive', bienVue);
      reveiller(this, bienVue);
    }
    if (!paradoxe) return;
    this.reflet = { ...geste.depart, reste: paradoxe, duree: paradoxe };
    evenements.push({ type: 'paradoxe', id: this.id, x: this.reflet.x, y: this.reflet.y, sens: this.reflet.sens });
  }

  esquiver() {
    const { esquive } = this;
    const { duree, elan, vitesse } = ESQUIVE[esquive.air ? 'air' : 'sol'];
    esquive.image += 1;
    if (esquive.air && esquive.image <= elan && (esquive.dx || esquive.dy)) {
      this.vx = esquive.dx * vitesse * (esquive.ampleur ?? 1);
      this.vy = esquive.dy * vitesse * (esquive.ampleur ?? 1);
    } else {
      this.vx = rapprocher(this.vx, 0, (esquive.air ? 30 : this.physique.frictionSol) * DT);
    }
    if (esquive.image >= duree) this.esquive = null;
  }

  // S'accroche tout seul au bord de la plateforme principale en retombant à côté.
  chercherRebord(intentions, arene, evenements) {
    if (!this.mecaniques.rebord || this.sansRebord > 0 || this.vy > 0 || this.etourdissement > 0 || this.tenuPar !== null) return;
    if (this.esquive || (this.action && !this.action.coup.chuteLibre) || intentions.axeY < -0.6) return;
    const plateforme = arene.plateformes.find((p) => p.type === 'solide');
    const cote = Math.sign(this.x - plateforme.x) || 1;
    const bord = plateforme.x + (cote * plateforme.largeur) / 2;
    const ecart = (this.x - bord) * cote;
    if (ecart < 0 || ecart > REBORD.portee || this.y > plateforme.y || this.y < plateforme.y - REBORD.bas) return;
    this.rebord = { cote, image: 0, bord, plateforme, montee: null };
    this.culbute = false;
    this.x = bord + cote * REBORD.ecart;
    this.y = plateforme.y - REBORD.suspension;
    this.vx = 0;
    this.vy = 0;
    this.action = null;
    this.libre = false;
    this.chuteRapide = false;
    this.utilises.clear();
    this.sautsRestants = 1;
    this.sens = -cote;
    evenements.push({ type: 'rebord', x: bord, y: plateforme.y });
  }

  auRebord(intentions, evenements) {
    const { rebord } = this;
    rebord.image += 1;
    if (rebord.montee) {
      this.monter(evenements);
      return;
    }
    if (rebord.image < REBORD.attente) return;
    const vers = -rebord.cote;
    const x = Math.abs(intentions.axeX) > 0.6 ? Math.sign(intentions.axeX) : 0;
    const monter = (action) => { rebord.montee = { image: 0, action }; };
    if (this.memoire.rapide > 0 && this.moveset.commandes.releve) monter('attaque');
    else if (intentions.bouclier) monter('roulade');
    else if (this.memoire.saut > 0) {
      this.memoire.saut = 0;
      this.quitterRebord(vers * 3, this.physique.vitesseSaut * 1.15);
      evenements.push({ type: 'saut', id: this.id, x: this.x, y: this.y });
    } else if (x === vers || intentions.axeY > 0.6) monter('releve');
    else if (x === rebord.cote || intentions.axeY < -0.6 || rebord.image > REBORD.max) this.quitterRebord(rebord.cote * 2, 0);
  }

  quitterRebord(vx, vy) {
    this.rebord = null;
    this.sansRebord = REBORD.delai;
    this.vx = vx;
    this.vy = vy;
  }

  // On se hisse d'abord, puis on passe sur la plateforme.
  monter(evenements) {
    const { bord, cote, plateforme, montee } = this.rebord;
    montee.image += 1;
    const t = montee.image / REBORD.montee;
    this.y = plateforme.y - REBORD.suspension * (1 - Math.min(1, t * 1.4));
    this.x = bord + cote * REBORD.ecart - cote * (REBORD.ecart + 0.6) * Math.max(0, (t - 0.45) / 0.55);
    if (t < 1) return;
    this.rebord = null;
    this.y = plateforme.y;
    this.sol = plateforme;
    this.releve = 4;
    this.memoire.rapide = 0;
    if (montee.action === 'attaque') this.lancer(this.moveset.coups[this.moveset.commandes.releve]);
    if (montee.action === 'roulade') this.commencerRoulade(-cote, evenements);
  }

  // Arrivée brutale au sol : à terre, sauf si le bouclier a été pressé au bon moment.
  heurterLeSol({ axeX }, evenements) {
    this.culbute = false;
    this.etourdissement = 0;
    if (this.reception === 0) {
      this.aTerre = TAPIS.duree;
      this.vx *= TAPIS.glisse;
      return;
    }
    this.vx = 0;
    this.reception = 0;
    this.releve = 14;
    evenements.push({ type: 'esquive', id: this.id, x: this.x, y: this.y + 0.5 });
    if (Math.abs(axeX) > 0.6) this.commencerRoulade(Math.sign(axeX), evenements);
  }

  auTapis(intentions, evenements) {
    this.aTerre -= 1;
    this.vx = rapprocher(this.vx, 0, TAPIS.frein * DT);
    if (this.aTerre > TAPIS.duree - TAPIS.attente) return; // le temps de toucher le sol
    const x = Math.abs(intentions.axeX) > 0.6 ? Math.sign(intentions.axeX) : 0;
    if (this.memoire.rapide > 0 && this.moveset.commandes.releve) {
      this.aTerre = 0;
      this.releve = 6;
      this.lancer(this.moveset.coups[this.moveset.commandes.releve]);
    } else if (x) {
      this.aTerre = 0;
      this.commencerRoulade(x, evenements);
    } else if (intentions.axeY > 0.6 || this.memoire.saut > 0 || this.aTerre === 0) {
      this.memoire.saut = 0;
      this.aTerre = 0;
      this.releve = 18;
    }
  }

  // ---------- jauges ----------
  gagnerJauge(degats, subi) {
    // Une attaque ultime ne recharge pas la suivante.
    if (this.action?.coup.ultime) return;
    if (this.regles.jaugeFinale && this.moveset.commandes.speciale?.final && !this.smashFinal) {
      this.jaugeFinale = Math.min(100, this.jaugeFinale + degats * (subi ? 0.9 : 0.6));
      if (this.jaugeFinale >= 100) this.donnerSmashFinal();
    }
    if (subi) perdreElan(this, degats);
    else reveiller(this, degats * (this.moveset.jauge?.coup ?? 0));
    if (this.moveset.jauge?.genre !== 'ko') return; // l'aura ne monte qu'en posant (`recolte`), le marais par `nourrir`
    if (this.jauge >= 100) {
      // Trop encaisser en la gardant pleine la fait retomber.
      if (subi) this.degatsJaugePleine += degats;
      if (this.degatsJaugePleine >= PERTE_JAUGE) this.jauge = 50;
      return;
    }
    this.jauge = Math.min(100, this.jauge + degats * (subi ? 0.7 : 1.1));
    if (this.jauge >= 100) this.remplirJauge();
  }

  remplirJauge() {
    if (!this.moveset.jauge) return;
    if (this.moveset.jauge.genre === 'reveil') {
      grandReveil(this);
      return;
    }
    this.jauge = 100;
    this.degatsJaugePleine = 0;
    this.auraPleine = this.moveset.jauge.genre === 'aura';
    this.signaux.push(this.auraPleine ? 'auraPleine' : 'jaugePleine');
  }

  // Le marais monte : une feuille a touché, un tir a été avalé, ou l'eau est proche.
  nourrir(points) {
    const { jauge } = this.moveset;
    if (jauge?.genre !== 'marais' || this.jauge >= 100 || this.action?.coup.ultime) return;
    const avant = this.jauge;
    this.jauge = Math.min(100, avant + points);
    if (this.jauge >= 100) this.remplirJauge();
    else if (avant < jauge.agitation && this.jauge >= jauge.agitation) this.signaux.push('maraisAgite');
  }

  // Aura au maximum : la spéciale part à pleine puissance sans charge, et consomme une part de la jauge.
  depenserAura() {
    this.action.charge = CHARGE.max;
    this.action.pleine = true;
    this.jauge = Math.max(0, this.jauge - 100 / this.moveset.jauge.parts);
    if (this.jauge > 1) return;
    this.jauge = 0;
    this.auraPleine = false;
  }

  donnerSmashFinal() {
    if (!this.moveset.commandes.speciale?.final) return;
    this.smashFinal = true;
    this.jaugeFinale = 0;
    this.signaux.push('smashFinal');
  }

  commencerRoulade(direction, evenements) {
    this.roulade = { image: 0, direction, sensDepart: this.sens, depart: this.lieu, ampleur: userAdaptation(this, 'projectile') };
    this.enGarde = false;
    this.sprint = 0;
    this.descenteEnAttente = 0;
    this.vx = 0;
    evenements.push({ type: 'roulade', x: this.x, y: this.y, sens: direction });
  }

  // Le déplacement est automatique : aucune commande n'est lue jusqu'à la fin.
  rouler() {
    const { roulade } = this;
    roulade.image += 1;
    const i = roulade.image - ROULADE.preparation;
    this.vx = i >= 0 && i < ROULADE.deplacement ? (PROFIL_ROULADE[i] * ROULADE.distance * roulade.ampleur * roulade.direction) / DT : 0;
    // Roulade avant : on finit dos à la direction prise. Roulade arrière : orientation inchangée.
    if (i === ROULADE.deplacement) this.sens = -roulade.direction;
    if (roulade.image >= DUREE_ROULADE) this.roulade = null;
  }

  // La roulade s'arrête au bord de la plateforme.
  resterSurLeSol(plateforme) {
    const demi = plateforme.largeur / 2;
    const borne = Math.min(Math.max(this.x, plateforme.x - demi), plateforme.x + demi);
    if (borne === this.x) return;
    this.x = borne;
    this.y = plateforme.y;
    this.vx = 0;
    this.vy = 0;
    this.sol = plateforme;
  }

  // Choisit l'attaque à lancer selon le bouton et la direction.
  demarrerAttaque(intentions) {
    const { commandes, coups, saisie } = this.moveset;
    if (this.memoire.speciale > 0 && commandes.speciale) {
      this.demarrerSpeciale(intentions);
      return;
    }
    if (this.memoire.saisie > 0 && this.sol) {
      this.lancer(saisie, { saisie: true });
      return;
    }
    if (this.memoire.smash > 0) {
      const direction = this.smashDemande;
      const cote = direction === 'gauche' || direction === 'droite';
      const sensVise = direction === 'droite' ? 1 : -1;
      if (this.sol) {
        if (cote) this.sens = sensVise;
        let cle = cote ? 'cote' : direction;
        const visee = intentions.viseeY;
        if (cote && Math.abs(visee) > 0.35 && commandes.smash.coteHaut) cle = visee > 0 ? 'coteHaut' : 'coteBas';
        this.lancer(coups[commandes.smash[cle]], { direction });
      } else {
        // En l'air, le joystick droit donne l'attaque aérienne de cette direction.
        const visee = cote ? (sensVise === this.sens ? 'avant' : 'arriere') : direction;
        this.lancer(coups[commandes.air.puissante[visee]]);
      }
      return;
    }
    const bouton = ['puissante', 'rapide'].find((id) => this.memoire[id] > 0);
    if (!bouton) return;
    const { axeX, axeY } = intentions;
    if (this.sol && commandes.course && bouton === 'rapide' && Math.abs(axeX) > 0.7 && Math.abs(axeY) < 0.5
        && Math.abs(this.vx) > this.physique.vitesseCourse * 0.8) {
      this.lancer(coups[commandes.course], { bouton });
      return;
    }
    const vertical = Math.abs(axeY) > 0.3 && Math.abs(axeY) >= Math.abs(axeX);
    let direction = vertical ? (axeY > 0 ? 'haut' : 'bas') : 'neutre';
    if (!vertical && Math.abs(axeX) > 0.3) {
      const vers = Math.sign(axeX) === this.sens ? 'avant' : 'arriere';
      if (!this.sol) direction = vers;
      else if (commandes.sol[bouton].avant) direction = 'avant';
    }
    this.lancer(coups[commandes[this.sol ? 'sol' : 'air'][bouton][direction]], { bouton });
  }

  demarrerSpeciale({ axeX, axeY }) {
    const { coups, commandes: { speciale } } = this.moveset;
    const vertical = Math.abs(axeY) > 0.3 && Math.abs(axeY) >= Math.abs(axeX);
    // Une spéciale part toujours du côté où le stick est incliné, même en diagonale.
    if (Math.abs(axeX) > 0.3) this.sens = Math.sign(axeX);
    let cle = 'neutre';
    if (vertical) cle = axeY > 0 ? 'haut' : 'bas';
    else if (Math.abs(axeX) > 0.3) cle = 'cote';
    else if (this.smashFinal) cle = 'final';
    else if (this.jauge >= 100 && speciale.ko) cle = this.sol ? 'ko' : 'koAir';
    this.memoire.speciale = 0;
    const coup = coups[speciale[cle]];
    if (this.utilises.has(coup.nom)) return;
    if (this.recharges[coup.nom] || this.attendSonTir(coup)) {
      this.signaux.push('rechargeEnCours'); // pas encore prête : un crépitement, rien de plus
      return;
    }
    if (cle === 'final') this.smashFinal = false;
    if (cle === 'ko' || cle === 'koAir') this.jauge = 0;
    // Marais éclos : la spéciale prend sa forme la plus forte, et la jauge repart de zéro.
    const eclot = coup.eclosion && palierMarais(this) === 2;
    if (eclot) {
      this.jauge = 0;
      this.signaux.push('eclosion');
    }
    this.lancer(eclot ? coups[coup.eclosion] : coup, { bouton: 'speciale' });
    this.enGarde = false;
  }

  // Ce coup lance un tir `unique: 'attend'`, et le précédent est encore dans l'arène.
  attendSonTir({ tir }) {
    return tir?.unique === 'attend' && this.sortis.includes(tir.genre);
  }

  piloter(intentions, evenements, { nouveauBas = false, nouveauBouclier = false } = {}) {
    if (this.action) this.avancerAction(intentions, evenements);
    const { physique, mecaniques } = this;
    this.ecourterSaut(intentions);
    if (this.nouvelleImpulsion) this.culbute = false; // un coup de stick suffit à se reprendre

    const axe = intentions.axeX;
    if (this.projete && (this.sol || Math.abs(this.vx) <= physique.vitesseCourse)) this.projete = false;
    const enLAir = this.projete
      ? { acceleration: physique.accelerationProjete, friction: physique.frictionProjete }
      : { acceleration: physique.accelerationAir, friction: physique.frictionAir };
    if (this.action) {
      // Pendant une attaque : on freine au sol, on garde un peu de contrôle en l'air.
      if (this.suivreTrajet(intentions)) return;
      const { coup: { glisse }, touches } = this.action;
      // Lancé à toute allure, il s'arrête quand il peut ; un choc l'aide.
      if (glisse) this.vx = rapprocher(this.vx, 0, glisse * (touches.size ? 3 : 1) * DT);
      else if (this.sol) this.vx = rapprocher(this.vx, 0, physique.frictionSol * DT);
      else if (axe) this.vx = rapprocher(this.vx, axe * physique.vitesseCourse, enLAir.acceleration * DT);
      return;
    }
    if (this.libre) {
      if (axe) this.vx = rapprocher(this.vx, axe * physique.vitesseCourse * 0.6, enLAir.acceleration * DT);
      return;
    }

    this.enGarde = Boolean(intentions.bouclier && this.sol && this.bouclier > 0);
    const esquive = intentions.esquive || this.nouvelleImpulsion;
    if (this.enGarde && esquive) {
      this.commencerRoulade(esquive, evenements);
      return;
    }
    if (mecaniques.esquives && this.enGarde && nouveauBas) {
      this.esquive = { air: false, image: 0, depart: this.lieu };
      this.enGarde = false;
      evenements.push({ type: 'esquive', id: this.id, x: this.x, y: this.y + 1 });
      return;
    }
    if (mecaniques.esquives && !this.sol && nouveauBouclier && !this.utilises.has('esquive')) {
      const norme = Math.max(1, hypot(intentions.axeX, intentions.axeY));
      const incline = hypot(intentions.axeX, intentions.axeY) > 0.3;
      this.utilises.add('esquive');
      this.chuteRapide = false;
      this.culbute = false;
      this.esquive = { air: true, image: 0, depart: this.lieu, dx: incline ? intentions.axeX / norme : 0, dy: incline ? intentions.axeY / norme : 0, ampleur: incline ? userAdaptation(this, 'projectile') : 1 };
      evenements.push({ type: 'esquive', id: this.id, x: this.x, y: this.y + 1 });
      return;
    }
    this.accroupi = Boolean(mecaniques.accroupi && this.sol && !this.enGarde && intentions.axeY < -0.6 && Math.abs(intentions.axeY) > Math.abs(axe));
    if (this.enGarde || this.accroupi) {
      this.vx = rapprocher(this.vx, 0, physique.frictionSol * DT);
    } else {
      if (this.moveset.effets) this.signalerFreinage(axe, evenements);
      const vitesse = this.seRetourner(axe) ? 0 : (this.sprint ? physique.vitesseSprint : physique.vitesseCourse) * allureReveil(this);
      if (this.sprint && this.sol && !this.sprintLance) {
        this.sprintLance = true;
        evenements.push({ type: 'sprint', x: this.x, y: this.y, sens: this.sprint, lignes: Boolean(this.moveset.effets) });
      }
      const acceleration = this.sol
        ? (axe ? physique.accelerationSol : physique.frictionSol)
        : (axe ? enLAir.acceleration : enLAir.friction);
      this.vx = rapprocher(this.vx, axe * vitesse, acceleration * DT);
    }

    // La descente attend quelques images : « bas + attaque » ne doit pas faire tomber.
    if (intentions.bas && !this.enGarde && this.sol?.type === 'traversable') this.descenteEnAttente = 7;

    if (this.memoire.saut > 0 && this.sautsRestants > 0) {
      const double = !this.sol;
      this.vy = (double ? physique.vitesseDoubleSaut : physique.vitesseSaut) * userAdaptation(this, 'aerienne');
      this.petitSautPossible = !double && mecaniques.petitSaut ? 7 : 0;
      this.sautsRestants -= 1;
      this.memoire.saut = 0;
      this.sol = null;
      this.enGarde = false;
      this.accroupi = false;
      this.chuteRapide = false;
      this.culbute = false;
      this.descenteEnAttente = 0;
      evenements.push({ type: double ? 'doubleSaut' : 'saut', id: this.id, x: this.x, y: this.y });
      this.ecourterSaut(intentions);
    }
    this.demarrerAttaque(intentions);
    if (this.action) {
      this.enGarde = false;
      this.culbute = false;
      this.suivreTrajet(intentions);
    }

    if (this.descenteEnAttente > 0 && --this.descenteEnAttente === 0 && this.sol?.type === 'traversable') {
      this.plateformeIgnoree = this.sol;
      this.imagesDescente = PHYSIQUE.imagesDescente;
      this.sol = null;
      this.vy = -2;
    }
  }

  // Se tourne du côté du stick. Au sol, un petit coup vers l'arrière ne fait que retourner : on ne part
  // qu'en le maintenant. Renvoie vrai tant que ce demi-tour retient sur place.
  seRetourner(axe) {
    const cote = Math.sign(axe);
    // En l'air, on peut dériver en arrière sans se retourner : l'attaque arrière en dépend.
    if (cote && (this.sol || !this.mecaniques.regardAerien)) {
      if (cote !== this.sens) this.demiTour = Boolean(this.sol);
      this.sens = cote;
    }
    // Déjà emporté de ce côté (retombée en arrière), ou stick tenu depuis assez longtemps : rien ne retient.
    if (!cote || !this.sol || this.tenue.images >= this.physique.demiTour || this.vx * cote > 1) this.demiTour = false;
    return this.demiTour;
  }

  // Demi-tour ou arrêt en pleine course : les semelles soulèvent de la poussière.
  signalerFreinage(axe, evenements) {
    const rapide = this.sol && Math.abs(this.vx) > this.physique.vitesseCourse * 0.85;
    if (rapide && !this.freine && Math.sign(axe) !== Math.sign(this.vx)) {
      this.freine = true;
      evenements.push({ type: 'freinage', x: this.x, y: this.y, sens: Math.sign(this.vx) });
    } else if (!rapide || Math.sign(axe) === Math.sign(this.vx)) this.freine = false;
  }

  // Bouton relâché aussitôt, ou petit saut demandé : l'élan est réduit.
  ecourterSaut({ sautTenu, petitSaut }) {
    if (this.petitSautPossible === 0) return;
    this.petitSautPossible -= 1;
    if ((sautTenu && !petitSaut) || this.vy <= 0) return;
    this.vy *= 0.65;
    this.petitSautPossible = 0;
  }

  // Coup arrêté par le bouclier : une fraction des dégâts, et un « point » de bouclier en moins.
  bloquer(attaque, sensAttaquant, attaquant, puissance, usure = 1) {
    const degats = attaque.degats * puissance * BOUCLIER.degats;
    this.pourcentage = Math.min(this.pourcentage + degats, COMBAT.pourcentageMax);
    this.pvRestants = Math.max(this.pvRestants - degats, 0);
    this.dernierAttaquant = attaquant;
    this.gagnerJauge(degats, true);
    this.vx = sensAttaquant * BOUCLIER.recul;
    this.bouclier = Math.max(0, this.bouclier - usure);
    this.recharge = 0;
    if (this.bouclier > 0) return false;
    this.enGarde = false;
    this.etourdi = BOUCLIER.etourdi;
    return true;
  }

  // Coup reçu en étant tenu : des dégâts, aucune éjection.
  encaisserEnSaisie(degats, attaquant) {
    this.gagnerJauge(degats, true);
    this.pourcentage = Math.min(this.pourcentage + degats, COMBAT.pourcentageMax);
    this.pvRestants = Math.max(this.pvRestants - degats, 0);
    this.dernierAttaquant = attaquant;
  }

  subirCoup(attaque, sensAttaquant, attaquant = null, puissance = 1) {
    const degats = attaque.degats * puissance;
    this.pourcentage = Math.min(this.pourcentage + degats, COMBAT.pourcentageMax);
    this.pvRestants = Math.max(this.pvRestants - degats, 0);
    this.dernierAttaquant = attaquant;
    this.gagnerJauge(degats, true);
    // Super-armure : les dégâts comptent, mais rien n'interrompt.
    if (this.enArmure || this.derriereCarapace(sensAttaquant)) return 0;
    const debout = Boolean(this.sol);
    this.laisserMiette();
    this.enfoui = 0;
    this.liberer();
    this.rebord = null;
    this.aTerre = 0;
    this.releve = 0;
    this.esquive = null;
    this.libre = false;
    this.chuteRapide = false;
    this.accroupi = false;
    const { angle, base, croissance } = attaque.ejection;
    // En mode PV, l'éjection reste faible : on gagne en vidant la jauge.
    const cumul = this.regles.mode === 'pv' ? 0 : this.pourcentage;
    const force = ((base + croissance * cumul) * puissance * this.regles.ratio) / this.physique.poids;
    this.culbute = Boolean(this.mecaniques.miseAuSol && (force >= CULBUTE || (attaque.trebuche && debout)));
    this.projete = true;
    const radians = (angle * Math.PI) / 180;
    this.vx = cos(radians) * force * sensAttaquant;
    this.vy = sin(radians) * force;
    if (this.sol && this.vy < 0) this.vy = -this.vy; // frappé vers le bas au sol : on rebondit
    this.sens = -sensAttaquant;
    this.sol = null;
    this.action = null;
    this.roulade = null;
    this.enGarde = false;
    this.etourdi = 0;
    this.etourdissement = Math.max(Math.round(force * COMBAT.imagesEtourdissementParForce), attaque.etourdissement ?? 0);
    this.sautsRestants = Math.max(this.sautsRestants, 1);
    this.etat = 'touche';
    this.imageEtat = 0;
    return force;
  }

  // Interrompu avant d'avoir avalé son repas : il en reste une miette, pour le premier qui passe.
  laisserMiette() {
    const { action } = this;
    const { miette, soin } = action?.coup ?? {};
    if (miette && action.image < soin.image) this.tirs.push({ coup: action.coup, action, rang: 0, source: miette, lieu: this.lieu });
  }

  // Retenu par un tir pendant ce nombre d'images. `ferme` : se débattre n'y change rien ; `genre` : par la foudre, ou par
  // un trou noir si rien n'est dit.
  capturer(trou, images, { ferme = false, genre } = {}) {
    this.figer(0);
    this.libre = false;
    this.aTerre = 0;
    this.releve = 0;
    this.etourdi = 0;
    this.accroupi = false;
    this.chuteRapide = false;
    this.projete = false;
    this.sol = null;
    this.cote = 0;
    this.secousses = 0;
    this.captif = { trou, reste: images, ferme, genre };
    this.etat = 'captif';
    this.imageEtat = 0;
  }

  // Relâché, quelle qu'en soit la raison : le tir suivant ne le retiendra pas tout de suite.
  liberer() {
    if (!this.captif) return;
    this.captif = null;
    this.repit = CAPTIVITE.repit;
    this.sautsRestants = Math.max(this.sautsRestants, 1);
  }

  // Immobilisé par une attaque ultime.
  figer(images) {
    this.liberer();
    this.laisserMiette();
    this.enfoui = 0;
    this.action = null;
    this.roulade = null;
    this.esquive = null;
    this.rebord = null;
    this.enGarde = false;
    this.culbute = false;
    this.etourdissement = 0;
    this.vx = 0;
    this.vy = 0;
    this.arretImpact = images;
    this.etat = 'touche';
  }

  saisir(victime) {
    this.action = null;
    this.tient = victime.id;
    this.imagesSaisie = SAISIE.duree;
    this.coupSaisie = 0;
    this.memoire.rapide = 0;
    victime.liberer();
    victime.cote = 0;
    victime.secousses = 0;
    victime.tenuPar = this.id;
    victime.action = null;
    victime.roulade = null;
    victime.esquive = null;
    victime.aTerre = 0;
    victime.culbute = false;
    victime.accroupi = false;
    victime.enGarde = false;
    victime.etourdi = 0;
    victime.enfoui = 0;
    victime.etourdissement = 0;
    victime.vx = 0;
    victime.vy = 0;
    victime.etat = 'tenu';
  }

  relacher(victime) {
    this.tient = null;
    this.projection = null;
    this.coupSaisie = 0;
    this.coupDonne = false;
    this.memoire.rapide = 0;
    if (victime) victime.tenuPar = null;
  }

  ejecter(evenements) {
    evenements.push({ type: 'ko', id: this.id, x: this.x, y: this.y });
    this.adaptation = null;
    this.imagesKO = COMBAT.imagesAvantReapparition;
    this.captif = null;
    this.reflet = null;
    this.tapis = null;
    this.vx = 0;
    this.vy = 0;
    this.action = null;
    this.etourdissement = 0;
    this.arretImpact = 0;
    this.etourdi = 0;
    this.enfoui = 0;
    this.enGarde = false;
    this.roulade = null;
    this.esquive = null;
    this.rebord = null;
    this.aTerre = 0;
    this.etat = 'ko';
  }

  reapparaitre(evenements) {
    const { jauge } = this;
    this.remettreSante();
    this.jauge = Math.max(this.jauge, jauge * (this.moveset.jauge?.garde ?? 0)); // ce qu'il a observé ne s'oublie pas tout à fait
    this.bouclier = BOUCLIER.coups;
    this.placer(this.emplacement.reapparition);
    this.invincibilite = COMBAT.imagesInvincibilite;
    evenements.push({ type: 'reapparition', id: this.id, x: this.x, y: this.y + CORPS.hauteur / 2 });
  }

  mettreAJourEtat() {
    let etat;
    if (this.etourdissement > 0) etat = 'touche';
    else if (this.enfoui > 0) etat = 'enfoui';
    else if (this.etourdi > 0) etat = 'etourdi';
    else if (this.tient !== null) etat = 'porte';
    else if (this.rebord) etat = 'rebord';
    else if (this.aTerre > 0) etat = 'aterre';
    else if (this.esquive) etat = this.esquive.air ? 'esquiveAir' : 'esquive';
    else if (this.roulade) etat = 'roulade';
    else if (this.enGarde) etat = 'garde';
    else if (this.action) etat = 'attaque';
    else if (!this.sol) etat = this.libre ? 'chuteLibre' : this.culbute ? 'culbute' : this.vy > 0 ? 'saut' : 'chute';
    else if (this.accroupi) etat = 'accroupi';
    else if (this.sprint && Math.abs(this.vx) > this.physique.vitesseCourse) etat = 'sprint';
    else if (this.mecaniques.marche && Math.abs(this.vx) > 0.5 && Math.abs(this.vx) < this.physique.vitesseCourse * 0.72) etat = 'marche';
    else etat = Math.abs(this.vx) > 0.5 ? 'course' : 'repos';
    this.imageEtat = etat === this.etat ? this.imageEtat + 1 : 0;
    this.etat = etat;
  }
}
