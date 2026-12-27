// Logique d'un combattant. Aucune dépendance à Three.js : le rendu ne fait que lire cet état.
import { PHYSIQUE, CORPS, COMBAT, BOUCLIER, SAISIE, CHARGE, ROULADE, IMAGES_PAR_SECONDE } from '../data/config.js';
import { dureeTotale } from './moveset.js';
import { deplacer } from './physique.js';
import { REGLES_ENTRAINEMENT } from '../data/regles.js';

const DT = 1 / IMAGES_PAR_SECONDE;

const DUREE_ROULADE = ROULADE.preparation + ROULADE.deplacement + ROULADE.recuperation;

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
    this.emplacement = emplacement;
    this.regles = regles;
    this.vies = regles.mode === 'vies' ? regles.vies : 1;
    this.kos = 0;
    this.chutes = 0;
    this.reinitialiser();
  }

  reinitialiser() {
    this.remettreSante();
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
    this.plateformeIgnoree = null;
    this.imagesDescente = 0;
    this.action = null; // { id, coup, image, touches, charge, direction, suite }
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
    this.roulade = null; // { image, direction, sensDepart }
    this.nouvelleImpulsion = 0; // direction tout juste inclinée
    this.sprint = 0; // -1 ou 1 pendant un sprint
    this.sprintLance = false; // pour ne soulever la poussière qu'une fois
    this.stickIncline = 0;
    this.impulsion = { sens: 0, delai: 0 };
    this.etourdissement = 0;
    this.arretImpact = 0;
    this.memoire = { saut: 0, rapide: 0, puissante: 0, saisie: 0, smash: 0 };
    this.smashDemande = null;
    this.etat = 'repos';
    this.imageEtat = 0;
  }

  get estKO() {
    return this.imagesKO > 0 || this.elimine;
  }

  get intangible() {
    if (!this.roulade) return false;
    const { debut, duree } = ROULADE.intangible;
    return this.roulade.image >= debut && this.roulade.image < debut + duree;
  }

  get attaqueEnCours() {
    return this.action?.coup ?? null;
  }

  // Deux impulsions rapides dans la même direction, la seconde maintenue : sprint.
  detecterSprint({ axeX }) {
    const { impulsion } = this;
    if (impulsion.delai > 0) impulsion.delai -= 1;
    const incline = Math.abs(axeX) > 0.7 ? Math.sign(axeX) : Math.abs(axeX) < 0.35 ? 0 : this.stickIncline;
    this.nouvelleImpulsion = incline !== this.stickIncline ? incline : 0;
    if (this.nouvelleImpulsion) {
      if (impulsion.sens === incline && impulsion.delai > 0) this.sprint = incline;
      impulsion.sens = incline;
      impulsion.delai = PHYSIQUE.delaiDoubleImpulsion;
    }
    this.stickIncline = incline;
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
    // Rappuyer sur le même bouton pendant un coup demande la suite de l'enchaînement.
    const bouton = this.action?.bouton;
    if (bouton && this.attaqueEnCours.suite && intentions[bouton]) this.action.suite = true;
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

    // Saisi : on ne fait plus rien, le porteur décide de la position.
    if (this.tenuPar !== null) {
      this.seDebattre(intentions);
      this.etat = 'tenu';
      return;
    }

    this.memoriser(intentions);
    this.detecterSprint(intentions);
    if (this.arretImpact > 0) {
      this.arretImpact -= 1;
      return;
    }

    if (this.invincibilite > 0) this.invincibilite -= 1;
    if (this.imagesDescente > 0 && --this.imagesDescente === 0) this.plateformeIgnoree = null;
    this.rechargerBouclier();

    this.enGarde = false;
    if (this.etourdissement > 0) {
      this.etourdissement -= 1;
      const frein = this.sol ? PHYSIQUE.frictionSol * 0.5 : COMBAT.freinAirEjection;
      this.vx = rapprocher(this.vx, 0, frein * DT);
    } else if (this.etourdi > 0) {
      this.etourdi -= 1;
      this.vx = rapprocher(this.vx, 0, PHYSIQUE.frictionSol * DT);
    } else if (this.tient !== null) {
      this.vx = 0;
      const visee = intentions.projection ?? intentions.smashAppui;
      if (visee) this.projection = visee;
      else this.frapperEnSaisie();
    } else if (this.roulade) {
      this.rouler();
    } else {
      this.piloter(intentions, evenements);
    }

    const etaitEnLAir = !this.sol;
    const appui = this.sol;
    deplacer(this, arene, DT, this.regles.gravite);
    if (this.roulade && appui) this.resterSurLeSol(appui);
    if (this.sol) {
      this.sautsRestants = PHYSIQUE.nombreSauts;
      if (etaitEnLAir) {
        // Toucher le sol interrompt une attaque aérienne.
        if (this.action?.aerien) this.action = null;
        evenements.push({ type: 'atterrissage', x: this.x, y: this.y });
      }
    } else {
      // Quitter le sol sans sauter consomme le premier saut.
      this.sautsRestants = Math.min(this.sautsRestants, PHYSIQUE.nombreSauts - 1);
    }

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

  lancer(coup, options = {}) {
    this.action = { coup, image: 0, touches: new Set(), charge: 0, suite: false, aerien: !this.sol, ...options };
    for (const cle of ['rapide', 'puissante', 'saisie', 'smash']) this.memoire[cle] = 0;
    this.descenteEnAttente = 0;
  }

  avancerAction(intentions) {
    const { action } = this;
    const coup = action.coup;
    const { preparation, active } = coup.duree;
    // Smash : on reste au bout de la préparation tant que la direction est maintenue.
    if (coup.charge && action.image === preparation - 1 && action.charge < CHARGE.max
        && intentions.smashTenu === action.direction) {
      action.charge += 1;
      return;
    }
    action.image += 1;
    if (action.image === preparation && coup.elan && this.sol) this.vx = coup.elan * this.sens;
    if (action.suite && action.image >= preparation + active + 2) {
      const suite = this.moveset.coups[coup.suite];
      if (intentions.axeX) this.sens = Math.sign(intentions.axeX);
      this.lancer(suite, { bouton: action.bouton });
      return;
    }
    if (action.image >= dureeTotale(coup)) this.action = null;
  }

  commencerRoulade(direction, evenements) {
    this.roulade = { image: 0, direction, sensDepart: this.sens };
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
    this.vx = i >= 0 && i < ROULADE.deplacement ? (PROFIL_ROULADE[i] * ROULADE.distance * roulade.direction) / DT : 0;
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
        this.lancer(coups[commandes.smash[cote ? 'cote' : direction]], { direction });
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
    const vertical = Math.abs(axeY) > 0.3 && Math.abs(axeY) >= Math.abs(axeX);
    let direction = vertical ? (axeY > 0 ? 'haut' : 'bas') : 'neutre';
    if (!this.sol && !vertical && Math.abs(axeX) > 0.3) direction = Math.sign(axeX) === this.sens ? 'avant' : 'arriere';
    this.lancer(coups[commandes[this.sol ? 'sol' : 'air'][bouton][direction]], { bouton });
  }

  piloter(intentions, evenements) {
    if (this.action) this.avancerAction(intentions);

    const axe = intentions.axeX;
    if (this.action) {
      // Pendant une attaque : on freine au sol, on garde un peu de contrôle en l'air.
      if (this.sol) this.vx = rapprocher(this.vx, 0, PHYSIQUE.frictionSol * DT);
      else if (axe) this.vx = rapprocher(this.vx, axe * PHYSIQUE.vitesseCourse, PHYSIQUE.accelerationAir * DT);
      return;
    }

    this.enGarde = Boolean(intentions.bouclier && this.sol && this.bouclier > 0);
    const esquive = intentions.esquive || this.nouvelleImpulsion;
    if (this.enGarde && esquive) {
      this.commencerRoulade(esquive, evenements);
      return;
    }
    if (this.enGarde) {
      this.vx = rapprocher(this.vx, 0, PHYSIQUE.frictionSol * DT);
    } else {
      if (axe) this.sens = Math.sign(axe);
      const vitesse = this.sprint ? PHYSIQUE.vitesseSprint : PHYSIQUE.vitesseCourse;
      if (this.sprint && this.sol && !this.sprintLance) {
        this.sprintLance = true;
        evenements.push({ type: 'sprint', x: this.x, y: this.y, sens: this.sprint });
      }
      const acceleration = this.sol
        ? (axe ? PHYSIQUE.accelerationSol : PHYSIQUE.frictionSol)
        : (axe ? PHYSIQUE.accelerationAir : PHYSIQUE.frictionAir);
      this.vx = rapprocher(this.vx, axe * vitesse, acceleration * DT);
    }

    // La descente attend quelques images : « bas + attaque » ne doit pas faire tomber.
    if (intentions.bas && !this.enGarde && this.sol?.type === 'traversable') this.descenteEnAttente = 7;

    if (this.memoire.saut > 0 && this.sautsRestants > 0) {
      const double = !this.sol;
      this.vy = double ? PHYSIQUE.vitesseDoubleSaut : PHYSIQUE.vitesseSaut;
      this.sautsRestants -= 1;
      this.memoire.saut = 0;
      this.sol = null;
      this.enGarde = false;
      this.descenteEnAttente = 0;
      evenements.push({ type: double ? 'doubleSaut' : 'saut', x: this.x, y: this.y });
    }

    this.demarrerAttaque(intentions);
    if (this.action) this.enGarde = false;

    if (this.descenteEnAttente > 0 && --this.descenteEnAttente === 0 && this.sol?.type === 'traversable') {
      this.plateformeIgnoree = this.sol;
      this.imagesDescente = PHYSIQUE.imagesDescente;
      this.sol = null;
      this.vy = -2;
    }
  }

  // Coup arrêté par le bouclier : une fraction des dégâts, et un « point » de bouclier en moins.
  bloquer(attaque, sensAttaquant, attaquant, puissance) {
    const degats = attaque.degats * puissance * BOUCLIER.degats;
    this.pourcentage = Math.min(this.pourcentage + degats, COMBAT.pourcentageMax);
    this.pvRestants = Math.max(this.pvRestants - degats, 0);
    this.dernierAttaquant = attaquant;
    this.vx = sensAttaquant * BOUCLIER.recul;
    this.bouclier -= 1;
    this.recharge = 0;
    if (this.bouclier > 0) return false;
    this.enGarde = false;
    this.etourdi = BOUCLIER.etourdi;
    return true;
  }

  // Coup reçu en étant tenu : des dégâts, aucune éjection.
  encaisserEnSaisie(degats, attaquant) {
    this.pourcentage = Math.min(this.pourcentage + degats, COMBAT.pourcentageMax);
    this.pvRestants = Math.max(this.pvRestants - degats, 0);
    this.dernierAttaquant = attaquant;
  }

  subirCoup(attaque, sensAttaquant, attaquant = null, puissance = 1) {
    const degats = attaque.degats * puissance;
    this.pourcentage = Math.min(this.pourcentage + degats, COMBAT.pourcentageMax);
    this.pvRestants = Math.max(this.pvRestants - degats, 0);
    this.dernierAttaquant = attaquant;
    const { angle, base, croissance } = attaque.ejection;
    // En mode PV, l'éjection reste faible : on gagne en vidant la jauge.
    const cumul = this.regles.mode === 'pv' ? 0 : this.pourcentage;
    const force = (base + croissance * cumul) * puissance * this.regles.ratio;
    const radians = (angle * Math.PI) / 180;
    this.vx = Math.cos(radians) * force * sensAttaquant;
    this.vy = Math.sin(radians) * force;
    if (this.sol && this.vy < 0) this.vy = -this.vy; // frappé vers le bas au sol : on rebondit
    this.sens = -sensAttaquant;
    this.sol = null;
    this.action = null;
    this.roulade = null;
    this.enGarde = false;
    this.etourdi = 0;
    this.etourdissement = Math.round(force * COMBAT.imagesEtourdissementParForce);
    this.sautsRestants = Math.max(this.sautsRestants, 1);
    this.etat = 'touche';
    this.imageEtat = 0;
    return force;
  }

  saisir(victime) {
    this.action = null;
    this.tient = victime.id;
    this.imagesSaisie = SAISIE.duree;
    this.coupSaisie = 0;
    this.memoire.rapide = 0;
    victime.cote = 0;
    victime.secousses = 0;
    victime.tenuPar = this.id;
    victime.action = null;
    victime.roulade = null;
    victime.enGarde = false;
    victime.etourdi = 0;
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
    this.imagesKO = COMBAT.imagesAvantReapparition;
    this.vx = 0;
    this.vy = 0;
    this.action = null;
    this.etourdissement = 0;
    this.arretImpact = 0;
    this.etourdi = 0;
    this.enGarde = false;
    this.roulade = null;
    this.etat = 'ko';
  }

  reapparaitre(evenements) {
    this.remettreSante();
    this.bouclier = BOUCLIER.coups;
    this.placer(this.emplacement.reapparition);
    this.invincibilite = COMBAT.imagesInvincibilite;
    evenements.push({ type: 'reapparition', id: this.id, x: this.x, y: this.y + CORPS.hauteur / 2 });
  }

  mettreAJourEtat() {
    let etat;
    if (this.etourdissement > 0) etat = 'touche';
    else if (this.etourdi > 0) etat = 'etourdi';
    else if (this.tient !== null) etat = 'porte';
    else if (this.roulade) etat = 'roulade';
    else if (this.enGarde) etat = 'garde';
    else if (this.action) etat = 'attaque';
    else if (!this.sol) etat = this.vy > 0 ? 'saut' : 'chute';
    else if (this.sprint && Math.abs(this.vx) > PHYSIQUE.vitesseCourse) etat = 'sprint';
    else etat = Math.abs(this.vx) > 0.5 ? 'course' : 'repos';
    this.imageEtat = etat === this.etat ? this.imageEtat + 1 : 0;
    this.etat = etat;
  }
}
