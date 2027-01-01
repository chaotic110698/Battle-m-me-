// Un appareil prêté à un tournoi en réseau : il attend, et joue les matchs que lui envoie la régie (regie.js). On y entre
// avec le code du tournoi, comme dans une partie en Wi-Fi.
import './renfort.css';
import { SERVEUR } from '../data/serveur.js';
import { Ligne } from '../reseau/ligne.js';
import { echapper } from '../ui/libelles.js';
import { bouton, panneau } from './briques.js';
import { garderEveille, laisserDormir } from './eveil.js';
import { TACHE, ecrire } from './memoire.js';
import { Poste } from './poste.js';
import { VERSION } from './recu.js';
import { Service } from './service.js';

const REGIE = 0; // son numéro dans le salon
const REPETITION = 5; // s entre deux messages à la régie, quand rien ne change
const ECRAN = 'ecran commun veille';

const FINS = {
  fin: ['C’est fini', 'L’organisateur a fermé le tournoi.'],
  version: ['Mise à jour', 'Cet appareil n’a pas la même version du jeu que l’organisateur. Relancez le jeu ici ; si cela ne suffit pas, relancez-le aussi chez l’organisateur.'],
  complet: ['Complet', 'Ce tournoi a déjà tous les appareils qu’il peut accueillir.'],
  remplacee: ['Poste déjà ouvert', 'Ce poste vient de s’ouvrir dans une autre page de cet appareil.'],
};

export class Renfort {
  constructor(multi) {
    const { menus, jeu, appareils } = multi;
    Object.assign(this, { multi, menus, jeu, appareils });
    this.ligne = null; // celle de la régie ; `null` : cet appareil n'est prêté à personne
    window.addEventListener('pagehide', () => this.ligne?.fermer());
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted && this.ligne) window.location.reload(); });
  }

  // `cle` et `salon` : l'identité qui vient d'entrer avec le code, et où (reseau/ligne.js).
  entrer({ cle, salon }, retour) {
    const { multi, appareils } = this;
    Object.assign(this, { cle, salon, retour, la: true, connue: false });
    garderEveille();
    this.poste = new Poste({
      places: () => appareils.places,
      transmettre: (etat) => this.ligne?.dire({ a: REGIE, m: etat }),
      surChangement: (quoi) => this.service.suivre(quoi),
    });
    this.service = new Service(multi, this.poste, { attendre: () => this.attendre(), maj: () => this.maj() });
    this.ligne = new Ligne({
      adresse: SERVEUR, role: 'invite', cle, salon,
      surMessage: (objet) => this.lire(objet),
      surEtat: (etat, raison) => {
        if (etat === 'ouverte') this.saluer();
        else if (etat === 'refusee') this.finir(raison);
        else this.maj();
      },
    });
    this.jeu.reposer(true);
    let secondes = 0;
    this.horloge = setInterval(() => this.poste.dire((secondes += 1) % REPETITION === 0), 1000);
    this.attendre();
  }

  // La régie est là, ou de retour : elle a peut-être manqué quelque chose.
  saluer() {
    this.la = true;
    this.poste.dire(true);
    this.maj();
  }

  lire({ de, m, t, la }) {
    if (t === 'hote' && la) this.saluer();
    else if (t === 'hote') {
      this.la = false;
      this.maj();
    } else if (de !== REGIE) return;
    else if (m?.t === 'fin') this.finir('fin');
    else if (m?.t === 'poste' && m.version !== VERSION) this.finir('version');
    else if (m?.t === 'poste') {
      if (!this.connue) ecrire(TACHE, { cle: this.cle, salon: this.salon }, 'sessionStorage');
      this.connue = true;
      this.poste.recevoir(m);
    }
  }

  fermer() {
    clearInterval(this.horloge);
    this.ligne?.fermer();
    this.ligne = null;
    ecrire(TACHE, null, 'sessionStorage');
    laisserDormir();
    this.jeu.reposer(false);
  }

  // Le tournoi s'arrête pour cet appareil, sans que personne ici ne l'ait demandé.
  finir(raison) {
    const [titre, texte] = FINS[raison] ?? ['Pas de connexion', 'Ce tournoi ne répond plus.'];
    const boutons = [['retour', 'Retour', this.retour]];
    const { cle, salon } = this;
    if (raison === 'version') {
      boutons.unshift(['relire', 'Relancer le jeu', () => {
        ecrire(TACHE, { cle, salon }, 'sessionStorage'); // et l'on retourne au tournoi
        window.location.reload();
      }]);
    }
    this.fermer();
    this.service.arreter(() => {
      this.jeu.son('retour');
      panneau(this.menus, titre, texte, boutons);
    });
  }

  // On reprend cet appareil au tournoi.
  laisser() {
    if (!this.ligne) return;
    this.ligne.dire({ a: REGIE, m: { t: 'adieu' } });
    this.service.quitter();
    this.fermer();
  }

  partir() {
    panneau(this.menus, 'Quitter le tournoi ?', 'Cet appareil ne recevra plus de match.', [['partir', 'Quitter le tournoi', () => {
      this.laisser();
      this.retour();
    }], ['rester', 'Rester', () => this.attendre()]]);
  }

  // ---------- en attendant un match ----------
  attendre() {
    const { menus } = this;
    menus.afficher(ECRAN, `<header><button class="nav retour" type="button" data-retour>◀ Quitter</button><h2></h2></header>
      <section class="guet"><p class="etat-poste"></p><div class="suivants"></div><p class="info accueil-poste"></p>
        ${bouton('commandes', 'Commandes et réglages')}</section>
      <footer><span>Laissez cet écran allumé : il appellera les joueurs</span></footer>`, () => this.partir(), '[data-a]');
    menus.clic('[data-a="commandes"]', () => menus.commandes('manette', () => this.attendre()));
    this.maj();
    // Une manette de plus : on peut se battre à deux ici.
    menus.vivant = () => { if (this.appareils.places !== this.vues) this.maj(); };
  }

  maj() {
    const { menus: { racine }, poste: { nom, suivants, champion }, appareils } = this;
    if (racine.hidden || racine.dataset.ecran !== ECRAN) return;
    const reliee = this.la && this.ligne.ouverte;
    this.vues = appareils.places;
    racine.querySelector('h2').textContent = nom || 'Tournoi';
    racine.querySelector('.etat-poste').textContent = !reliee ? (this.connue ? 'On attend l’organisateur…' : 'Connexion…') : champion ? `${champion} remporte le tournoi !` : 'En attente d’un match';
    racine.querySelector('.suivants').innerHTML = !champion && suivants.length ? `<h3>À suivre</h3><ol>${suivants.map((s) => `<li>${echapper(s)}</li>`).join('')}</ol>` : '';
    racine.querySelector('.accueil-poste').textContent = appareils.places > 1 ? 'Deux personnes peuvent s’affronter ici.'
      : `Une personne peut jouer ici, contre quelqu’un d’un autre poste. Avec ${appareils.tactile ? 'deux manettes' : 'une manette'}, on s’y affronterait à deux.`;
  }
}
