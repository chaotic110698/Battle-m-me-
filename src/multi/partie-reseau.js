// Un combat dont l'un des deux joueurs est devant un autre écran. `Partie` montre tout, comme d'habitude ; la session
// (src/reseau/session.js) apporte les commandes de l'autre, et rejoue les dernières images quand elles ont tardé.
import { IMAGES_PAR_SECONDE } from '../data/config.js';
import { CommandesJoueur } from '../input/commandes.js';
import { manettes } from '../input/manettes.js';
import { Partie } from '../partie.js';
import { DejaVus } from '../reseau/deja-vus.js';
import { Session } from '../reseau/session.js';
import { arrondir } from '../sim/calcul.js';

const PAS = 1 / IMAGES_PAR_SECONDE;
const COMPTE = 0.5; // s : durée de chaque chiffre du « 3, 2, 1 » qui suit une pause
const REPRISE = 3 * COMPTE;
const PATIENCE = 0.7; // s sans les commandes de l'autre : on dit ce que l'on attend
const SILENCE = 6; // s : au-delà, le combat se met en pause
const MURMURE = 12; // images entre deux envois pendant une pause

// Trop marquants pour être montrés avant d'en être sûr : un K.O., un coup qui ralentit le temps.
const decisif = ({ type, ralenti = 0 }) => type === 'ko' || ralenti > 0;

const arrondies = new Map(); // personnage → sa fiche, aux nombres identiques sur tous les appareils

export class PartieReseau extends Partie {
  // `rencontre` : les deux appareils (rencontre.js), et le combat qu'ils ont décidé.
  constructor(donnees, rencontre) {
    const { clavier, manette, reglages, choix, surPause, hud } = donnees;
    const { moi, lui, combat, combat: { numero, delai } } = rencontre;
    const duel = choix.duel.map((joueur, i) => ({ ...joueur, commandes: i === moi ? new CommandesJoueur(clavier, reglages, manette) : null }));
    super({ ...donnees, choix: { ...choix, duel } });
    Object.assign(this, { rencontre, combat, moi, lui, surPause });
    this.dejaVus = new DejaVus();
    this.session = new Session({
      monde: this.monde, moi, delai, numero,
      envoyer: (octets) => rencontre.envoyer(octets),
      surImage: (image, evenements) => this.montrer(image, evenements),
      surRetour: (image) => this.dejaVus.retour(image),
      surSure: (image, evenements, bilan) => this.assurer(evenements, bilan),
      surDesaccord: () => rencontre.reparer(),
    });
    this.affichee = false;
    this.tour = 0;
    this.reprise = 0; // secondes avant de repartir après une pause
    this.attente = 0; // secondes passées à l'attendre
    hud.insertAdjacentHTML('beforeend', '<p class="mot-reseau"></p>');
    this.mot = hud.lastElementChild;
    this.hud.etiquettes[moi].textContent = 'Vous';
    this.hud.etiquettes[moi].classList.add('moi');
    rencontre.partie = this;
  }

  fichesDe(choix) {
    return super.fichesDe(choix).map((fiche) => {
      if (!arrondies.has(fiche.id)) arrondies.set(fiche.id, { ...fiche, moveset: arrondir(fiche.moveset) });
      return arrondies.get(fiche.id);
    });
  }

  // Le dernier coup est porté, et plus rien ne peut y revenir.
  get terminee() {
    return Boolean(this.session?.finie);
  }

  // Une seule personne se sert de cet écran.
  get surPlace() {
    return null;
  }

  // Sur un téléphone, la manette virtuelle vient d'elle-même quand on n'a pas de vraie manette.
  get auDoigt() {
    return this.reglages.manetteVirtuelle || (document.body.dataset.entree === 'tactile' && !manettes.liste.length);
  }

  // Les deux appareils ont fini de charger.
  get prets() {
    return this.rencontre.charges.every(Boolean);
  }

  // Le temps est arrêté : l'autre charge encore, ou ses commandes tardent, ou l'on compte avant de repartir.
  get arretee() {
    return !this.terminee && (!this.prets || this.reprise > 0 || (this.decompte <= 0 && this.session.bloquee));
  }

  // La même scène de victoire sur les deux écrans.
  tirer(n) {
    return (this.session.image + this.rencontre.numero) % n;
  }

  // Après une pause, on repart quand les deux sont prêts, et après un court décompte.
  accord() {
    if (!this.rencontre.reprendre()) return false;
    if (this.image > 0) this.reprise = REPRISE;
    return true;
  }

  get annonce() {
    if (!this.prets) return '';
    return this.reprise > 0 ? String(Math.ceil(this.reprise / COMPTE)) : super.annonce;
  }

  // Les deux horloges se rejoignent en douceur. À l'arrêt, l'image en cours s'achève et le temps s'arrête là.
  tempo(dt) {
    const tempo = super.tempo(dt) * this.session.allure;
    if (!this.arretee) return tempo;
    return Math.min(tempo, Math.max(0, (PAS * 0.999 - this.accumulateur) / (dt * this.monde.regles.vitesse)));
  }

  uneImage() {
    if (!this.arretee) super.uneImage();
  }

  combattre() {
    const { session, moi, lui, monde: { combattants } } = this;
    this.image += 1;
    session.avancer(this.decider(moi, combattants[moi], combattants[lui]));
    this.vider();
  }

  // Ce qui vient de se passer se montre tout de suite, et une seule fois.
  montrer(image, evenements) {
    for (const evenement of evenements) if (!decisif(evenement) && this.dejaVus.nouveau(image, evenement)) this.reagir(evenement);
  }

  // Cette image ne changera plus.
  assurer(evenements, bilan) {
    for (const [combattant, avant] of bilan) this.compter(combattant, avant);
    for (const evenement of evenements) if (decisif(evenement)) this.reagir(evenement);
  }

  // Le décompte d'après la pause, et ce que l'on dit quand l'autre se fait attendre.
  patienter(dt) {
    const { rencontre, sons } = this;
    if (this.reprise > 0) {
      const chiffre = Math.ceil(this.reprise / COMPTE);
      if (this.reprise === REPRISE) sons.jouer('compte');
      this.reprise = Math.max(0, this.reprise - dt);
      if (Math.ceil(this.reprise / COMPTE) < chiffre) sons.jouer(this.reprise ? 'compte' : 'depart');
      this.vider();
    }
    const attendu = this.arretee && !this.reprise;
    this.attente = attendu ? this.attente + dt : 0;
    const nom = rencontre.nom(this.lui);
    const mot = !attendu ? '' : !this.prets ? `En attente de ${nom}…` : this.attente > PATIENCE ? `Connexion avec ${nom}…` : '';
    if (this.mot.textContent !== mot) this.mot.textContent = mot;
    if (this.prets && this.attente > SILENCE) rencontre.suspendre('silence');
  }

  maj(dt, rendu) {
    const { rencontre, session } = this;
    if (!this.affichee) {
      this.affichee = true;
      rencontre.charger();
    }
    session.rattraper();
    if (dt > 0) this.patienter(dt);
    // L'autre a mis en pause. Si le combat est déjà joué ici, on le laisse simplement repartir.
    if (rencontre.pause && this.terminee) rencontre.reprendre();
    const pause = Boolean(rencontre.pause) && dt > 0;
    if (pause) this.surPause();
    super.maj(pause ? 0 : dt, rendu);
    // En pause, il n'y a presque rien à dire : on ne répète que ce qui a pu se perdre.
    this.tour = (this.tour + 1) % MURMURE;
    if (this.prets && (dt > 0 || !this.tour)) session.emettre();
  }

  demonter() {
    super.demonter();
    if (this.rencontre.partie === this) this.rencontre.partie = null;
  }
}
