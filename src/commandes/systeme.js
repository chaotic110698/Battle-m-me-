// Relie les trois modules pour un joueur, diffuse les événements et prépare les intentions.
// Pour brancher une future mécanique : systeme.surCommande('UP_SPECIAL', (evenement) => …).
import { PAR_ID } from './catalogue.js';
import { PARAMETRES } from './parametres.js';
import { InputManager } from './entrees.js';
import { CharacterStateManager } from './etats.js';
import { MovementRecognizer } from './reconnaissance.js';

const PROJECTIONS = { UP_THROW: 'haut', DOWN_THROW: 'bas' };
const SMASH = { UP_SMASH: 'haut', DOWN_SMASH: 'bas' };

export class SystemeCommandes {
  constructor(parametres = PARAMETRES, journal = () => {}) {
    this.parametres = { ...parametres };
    this.entrees = new InputManager(this.parametres);
    this.etats = new CharacterStateManager();
    this.reconnaissance = new MovementRecognizer(this.parametres);
    this.abonnes = new Map();
    this.journal = journal;
    this.historique = []; // dernières commandes, pour le mode debug
    this.contexte = null;
    this.smashEnCharge = null;
  }

  surCommande(id, rappel) {
    if (id !== '*' && !PAR_ID[id]) throw new Error(`Commande inconnue : ${id}`);
    this.abonnes.set(id, [...(this.abonnes.get(id) ?? []), rappel]);
  }

  analyser(brut, combattant, arene, adversaires) {
    this.entrees.maj(brut);
    this.contexte = this.etats.lire(combattant, this.entrees, arene, adversaires);
    return this.diffuser(this.reconnaissance.analyser(this.entrees, this.contexte));
  }

  diffuser(commandes) {
    return commandes.map((c) => {
      const fiche = PAR_ID[c.id];
      const evenement = {
        ...c,
        nom: fiche.nom,
        animation: this.capacites?.includes(c.id) ? 'AVAILABLE' : fiche.etat === 'ABSENT' ? 'NOT_IMPLEMENTED' : fiche.etat === 'PARTIEL' ? 'PARTIAL' : 'AVAILABLE',
        image: this.entrees.image,
        ecart: this.entrees.ecartAppuis,
      };
      this.historique = [evenement, ...this.historique].slice(0, 8);
      this.journal(evenement);
      for (const rappel of [...(this.abonnes.get(c.id) ?? []), ...(this.abonnes.get('*') ?? [])]) rappel(evenement);
      return evenement;
    });
  }

  // Complète les intentions du jeu avec ce que seule la reconnaissance sait voir.
  appliquer(commandes, intentions) {
    const e = this.entrees;
    for (const c of commandes) {
      if (c.statut === 'BUFFERED') continue;
      const gauche = e.sticks.gauche.direction;
      // Smash au stick gauche + □ : il remplace le coup normal.
      if (/_SMASH$/.test(c.id) && PAR_ID[c.id].categorie === 'attaque' && !c.entree.startsWith('R-STICK')) {
        const direction = SMASH[c.id] ?? gauche;
        intentions.rapide = false;
        intentions.smashAppui = direction;
        this.smashEnCharge = direction;
      }
      if (c.id === 'FORWARD_ROLL' || c.id === 'BACKWARD_ROLL') {
        intentions.esquive = (c.id === 'FORWARD_ROLL' ? 1 : -1) * this.contexte.orientation;
      }
      if (c.id === 'AUTO_SHORT_HOP' || c.id === 'SHORT_HOP_ATTACK') intentions.petitSaut = true;
      if (/_THROW$/.test(c.id)) {
        const avant = this.contexte.orientation > 0 ? 'droite' : 'gauche';
        const arriere = this.contexte.orientation > 0 ? 'gauche' : 'droite';
        intentions.projection = PROJECTIONS[c.id] ?? (c.id === 'FORWARD_THROW' ? avant : arriere);
      }
    }
    // La charge dure tant qu'on tient □ ou la direction.
    if (this.smashEnCharge) {
      if (e.estTenu('rapide') || e.sticks.gauche.direction === this.smashEnCharge) intentions.smashTenu ??= this.smashEnCharge;
      else this.smashEnCharge = null;
    }
    return intentions;
  }
}
