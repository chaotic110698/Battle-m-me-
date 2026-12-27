// Logique d'un combattant. Aucune dépendance à Three.js : le rendu ne fait que lire cet état.
import { PHYSIQUE, CORPS, COMBAT, IMAGES_PAR_SECONDE } from '../data/config.js';
import { dureeTotale } from './moveset.js';
import { deplacer } from './physique.js';
import { REGLES_ENTRAINEMENT } from '../data/regles.js';

const DT = 1 / IMAGES_PAR_SECONDE;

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
    this.action = null; // { id, image, touches }
    this.etourdissement = 0;
    this.arretImpact = 0;
    this.memoire = { saut: 0, rapide: 0, puissante: 0 };
    this.etat = 'repos';
    this.imageEtat = 0;
  }

  get estKO() {
    return this.imagesKO > 0 || this.elimine;
  }

  get attaqueEnCours() {
    return this.action ? this.moveset[this.action.id] : null;
  }

  memoriser(intentions) {
    for (const cle of Object.keys(this.memoire)) {
      if (intentions[cle]) this.memoire[cle] = PHYSIQUE.memoireCommande;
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

    this.memoriser(intentions);
    if (this.arretImpact > 0) {
      this.arretImpact -= 1;
      return;
    }

    if (this.invincibilite > 0) this.invincibilite -= 1;
    if (this.imagesDescente > 0 && --this.imagesDescente === 0) this.plateformeIgnoree = null;

    if (this.etourdissement > 0) {
      this.etourdissement -= 1;
      const frein = this.sol ? PHYSIQUE.frictionSol * 0.5 : COMBAT.freinAirEjection;
      this.vx = rapprocher(this.vx, 0, frein * DT);
    } else {
      this.piloter(intentions, evenements);
    }

    const etaitEnLAir = !this.sol;
    deplacer(this, arene, DT, this.regles.gravite);
    if (this.sol) {
      this.sautsRestants = PHYSIQUE.nombreSauts;
      if (etaitEnLAir) evenements.push({ type: 'atterrissage', x: this.x, y: this.y });
    } else {
      // Quitter le sol sans sauter consomme le premier saut.
      this.sautsRestants = Math.min(this.sautsRestants, PHYSIQUE.nombreSauts - 1);
    }

    this.mettreAJourEtat();
    for (const cle of Object.keys(this.memoire)) {
      if (this.memoire[cle] > 0) this.memoire[cle] -= 1;
    }
  }

  piloter(intentions, evenements) {
    if (this.action) {
      this.action.image += 1;
      if (this.action.image >= dureeTotale(this.attaqueEnCours)) this.action = null;
    }

    const axe = intentions.axeX;
    if (this.action) {
      // Pendant une attaque : on freine au sol, on garde un peu de contrôle en l'air.
      if (this.sol) this.vx = rapprocher(this.vx, 0, PHYSIQUE.frictionSol * DT);
      else if (axe) this.vx = rapprocher(this.vx, axe * PHYSIQUE.vitesseCourse, PHYSIQUE.accelerationAir * DT);
      return;
    }

    if (axe) this.sens = Math.sign(axe);
    const acceleration = this.sol
      ? (axe ? PHYSIQUE.accelerationSol : PHYSIQUE.frictionSol)
      : (axe ? PHYSIQUE.accelerationAir : PHYSIQUE.frictionAir);
    this.vx = rapprocher(this.vx, axe * PHYSIQUE.vitesseCourse, acceleration * DT);

    if (intentions.bas && this.sol?.type === 'traversable') {
      this.plateformeIgnoree = this.sol;
      this.imagesDescente = PHYSIQUE.imagesDescente;
      this.sol = null;
      this.vy = -2;
    }

    if (this.memoire.saut > 0 && this.sautsRestants > 0) {
      const double = !this.sol;
      this.vy = double ? PHYSIQUE.vitesseDoubleSaut : PHYSIQUE.vitesseSaut;
      this.sautsRestants -= 1;
      this.memoire.saut = 0;
      this.sol = null;
      evenements.push({ type: double ? 'doubleSaut' : 'saut', x: this.x, y: this.y });
    }

    const demande = ['puissante', 'rapide'].find((id) => this.memoire[id] > 0 && this.moveset[id]);
    if (demande) {
      this.action = { id: demande, image: 0, touches: new Set() };
      this.memoire[demande] = 0;
    }
  }

  subirCoup(attaque, sensAttaquant, attaquant = null) {
    this.pourcentage = Math.min(this.pourcentage + attaque.degats, COMBAT.pourcentageMax);
    this.pvRestants = Math.max(this.pvRestants - attaque.degats, 0);
    this.dernierAttaquant = attaquant;
    const { angle, base, croissance } = attaque.ejection;
    // En mode PV, l'éjection reste faible : on gagne en vidant la jauge.
    const cumul = this.regles.mode === 'pv' ? 0 : this.pourcentage;
    const force = (base + croissance * cumul) * this.regles.ratio;
    const radians = (angle * Math.PI) / 180;
    this.vx = Math.cos(radians) * force * sensAttaquant;
    this.vy = Math.sin(radians) * force;
    this.sens = -sensAttaquant;
    this.sol = null;
    this.action = null;
    this.etourdissement = Math.round(force * COMBAT.imagesEtourdissementParForce);
    this.sautsRestants = Math.max(this.sautsRestants, 1);
    this.etat = 'touche';
    this.imageEtat = 0;
    return force;
  }

  ejecter(evenements) {
    evenements.push({ type: 'ko', id: this.id, x: this.x, y: this.y });
    this.imagesKO = COMBAT.imagesAvantReapparition;
    this.vx = 0;
    this.vy = 0;
    this.action = null;
    this.etourdissement = 0;
    this.arretImpact = 0;
    this.etat = 'ko';
  }

  reapparaitre(evenements) {
    this.remettreSante();
    this.placer(this.emplacement.reapparition);
    this.invincibilite = COMBAT.imagesInvincibilite;
    evenements.push({ type: 'reapparition', id: this.id, x: this.x, y: this.y + CORPS.hauteur / 2 });
  }

  mettreAJourEtat() {
    let etat;
    if (this.etourdissement > 0) etat = 'touche';
    else if (this.action) etat = 'attaque';
    else if (!this.sol) etat = this.vy > 0 ? 'saut' : 'chute';
    else etat = Math.abs(this.vx) > 0.5 ? 'course' : 'repos';
    this.imageEtat = etat === this.etat ? this.imageEtat + 1 : 0;
    this.etat = etat;
  }
}
