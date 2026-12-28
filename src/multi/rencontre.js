// Deux appareils qui se sont trouvés : qui est là, ce que chacun a choisi, s'il est prêt, s'il a mis en pause. L'hôte
// décide des règles et lance les combats. Aucun écran ici : ceux du Wi-Fi (wifi.js) lisent cet état et le font changer.
import { ARENES } from '../data/arena.js';
import { PERSONNAGES } from '../data/personnages.js';
import { OPTIONS_REGLES, OPTIONS_SPECIALES, REGLES_PAR_DEFAUT } from '../data/regles.js';
import { NOMBRE_TEINTES } from '../data/teintes.js';
import { Salon } from '../reseau/salon.js';
import { joli } from './pseudos.js';

// Deux versions différentes du jeu ne donneraient pas le même combat. Une fois le jeu construit, ce nom de fichier contient
// une empreinte de tout ce dont il dépend.
const VERSION = import.meta.url.split('/').at(-1).split('?')[0];
const IMAGE = 1000 / 60; // ms

// Ce qui arrive du réseau est vérifié comme n'importe quelle saisie : une valeur inconnue devient la valeur habituelle.
export const reglesDe = (lues) => Object.fromEntries([...OPTIONS_REGLES, ...OPTIONS_SPECIALES].map(({ cle, valeurs }) => [cle, valeurs.includes(lues?.[cle]) ? lues[cle] : REGLES_PAR_DEFAUT[cle]]));
const areneDe = (id) => ARENES.find((a) => a.id === id) ?? ARENES[0];
const teinteDe = (n) => (Number.isInteger(n) && n >= 0 && n < NOMBRE_TEINTES ? n : 0);
const persoDe = (id) => (PERSONNAGES.some((p) => p.id === id) ? id : PERSONNAGES[0].id);
const choixDe = (lu) => ({ perso: persoDe(lu?.perso), teinte: teinteDe(lu?.teinte), pose: lu?.pose === true, pret: lu?.pret === true });
const pseudoDe = (lu) => (typeof lu === 'string' ? joli(lu) : '');

// Ce que chaque message de l'autre change dans la rencontre `r`. Ceux qui parlent d'un combat disent lequel : en route, un
// message peut avoir été dépassé par le suivant.
const MESSAGES = {
  pseudo(r, { pseudo }) {
    r.joueurs[r.lui].pseudo = pseudoDe(pseudo);
    r.surChangement('choix');
  },
  salon(r, { etape, arene, regles }) {
    if (r.hote) return;
    Object.assign(r, { arene: areneDe(arene), regles: reglesDe(regles) });
    r.passer(etape === 'choix' ? 'choix' : 'attente');
  },
  choix(r, message) {
    Object.assign(r.joueurs[r.lui], choixDe(message));
    r.surChangement('choix');
    r.verifier();
  },
  combat(r, { numero, arene, regles, joueurs, delai }) {
    if (r.hote || !Number.isInteger(numero) || numero <= r.numero) return;
    r.entrer({
      numero,
      arene: areneDe(arene),
      regles: reglesDe(regles),
      joueurs: [0, 1].map((i) => ({ nom: pseudoDe(joueurs?.[i]?.nom) || `Joueur ${i + 1}`, perso: persoDe(joueurs?.[i]?.perso), teinte: teinteDe(joueurs?.[i]?.teinte) })),
      delai: Math.min(4, Math.max(2, Math.round(delai) || 2)),
    });
  },
  charge(r, { numero }) {
    if (numero === r.numero) r.charges[r.lui] = true;
  },
  pause(r, { raison }) {
    if (r.etape !== 'combat' || r.pause) return;
    r.pause = { par: r.lui, raison: raison === 'silence' ? raison : null, prets: [false, false] };
    r.surChangement('pause');
  },
  reprise(r) {
    if (!r.pause) return;
    r.pause.prets[r.lui] = true;
    if (r.pause.prets[r.moi]) r.pause = null;
    r.surChangement('pause');
  },
  souhait(r, { numero }) {
    if (numero !== r.numero || r.etape !== 'combat') return;
    r.souhaits[r.lui] = true;
    r.surChangement('souhait');
    r.verifier();
  },
  changer(r, { numero }) {
    if (numero === r.numero && r.etape === 'combat') r.passer('choix');
  },
  // Les deux mondes ne sont plus les mêmes (cela ne devrait pas arriver) : l'invité reprend celui de l'hôte.
  desaccord(r, { numero }) {
    if (r.hote && numero === r.numero && r.partie) r.dire({ t: 'monde', numero, etat: r.partie.session.etat });
  },
  monde(r, { numero, etat }) {
    if (!r.hote && numero === r.numero) r.partie?.session.adopter(etat);
  },
};

export class Rencontre {
  // `role` : 'hote' (premier joueur) ou 'invite' (second). `surChangement(quoi)` : 'code', 'arrivee', 'depart', 'etape',
  // 'choix', 'combat', 'souhait', 'pause', 'ligne', ou 'fin' (voir `fin`).
  constructor({ adresse, role, code, pseudo = '', arene = null, regles = null, options, surChangement = () => {} }) {
    Object.assign(this, { role, surChangement, arene: areneDe(arene), regles: reglesDe(regles) });
    this.moi = role === 'hote' ? 0 : 1;
    this.lui = 1 - this.moi;
    this.joueurs = [0, 1].map(() => ({ pseudo: '', ...choixDe(null) }));
    this.joueurs[this.moi].pseudo = pseudo;
    this.membre = null; // l'autre appareil (reseau/salon.js), une fois les présentations faites
    this.etape = 'attente'; // puis 'choix', puis 'combat', résultats compris
    this.combat = null; // celui qu'on joue : { numero, arene, regles, joueurs: [{ nom, perso, teinte }, …], delai }
    this.numero = 0;
    this.charges = [false, false]; // qui a fini de charger ce combat
    this.pause = null; // { par, raison, prets: [faux, faux] }
    this.souhaits = [false, false]; // après un combat, qui veut une revanche
    this.partie = null; // le combat affiché (partie-reseau.js)
    this.ligne = null; // 'ouverte' ou 'coupee' : celle du serveur
    this.fin = null; // pourquoi c'est fini : 'depart', 'version', 'muet', 'injoignable', ou le refus du serveur
    this.salon = new Salon({
      adresse, role, code, places: 1, options,
      surCode: () => this.surChangement('code'),
      surArrivee: (membre) => membre.lien.dire({ t: 'bonjour', version: VERSION, pseudo: this.joueurs[this.moi].pseudo }),
      surPresence: () => this.surChangement('ligne'),
      surDepart: (membre) => { if (membre === this.membre) this.perdre(); },
      surMessage: (membre, message) => this.lire(membre, message),
      surOctets: (membre, octets) => { if (membre === this.membre) this.partie?.session.recevoir(octets); },
      surEtat: (etat, raison) => {
        this.ligne = etat;
        if (['refusee', 'injoignable'].includes(etat)) this.finir(raison ?? etat);
        else this.surChangement('ligne');
      },
    });
  }

  get hote() {
    return this.role === 'hote';
  }

  get code() {
    return this.salon.code;
  }

  // Peut-on lui parler en ce moment ?
  get joignable() {
    return Boolean(this.membre && (this.membre.lien.direct || (this.membre.present && this.ligne === 'ouverte')));
  }

  // On ne l'entend plus depuis un moment. On l'attend toujours, mais le code du moment permet aussi de reprendre sa place.
  get absent() {
    return Boolean(this.membre) && !this.salon.complet;
  }

  // Le nom d'un joueur. Le même sur les deux appareils : il est écrit dans le combat.
  nom(i) {
    return this.joueurs[i].pseudo || `Joueur ${i + 1}`;
  }

  dire(message) {
    this.membre?.lien.dire(message);
  }

  envoyer(octets) {
    this.membre?.lien.envoyer(octets);
  }

  finir(raison) {
    if (this.fin) return;
    this.fin = raison;
    this.salon?.fermer();
    this.membre = null;
    this.surChangement('fin');
  }

  // L'autre est parti. L'hôte attend quelqu'un d'autre ; pour l'invité, c'est fini.
  perdre() {
    this.membre = null;
    this.etape = 'attente';
    this.pause = null;
    if (!this.hote) this.finir('depart');
    else this.surChangement('depart');
  }

  // On s'en va.
  quitter() {
    this.surChangement = () => {};
    this.fin ??= 'quitte';
    this.salon.fermer();
  }

  // ---------- ce que dit l'autre ----------
  lire(membre, message) {
    const { t } = message ?? {};
    if (t === 'bonjour') {
      if (message.version !== VERSION) this.finir('version');
      else this.accueillir(membre, message);
    } else if (membre === this.membre && Object.hasOwn(MESSAGES, t)) MESSAGES[t](this, message);
  }

  accueillir(membre, { pseudo }) {
    this.membre = membre;
    this.joueurs[this.lui] = { pseudo: pseudoDe(pseudo), ...choixDe(null) };
    if (this.hote) this.annoncer();
    this.surChangement('arrivee');
  }

  // ---------- ce que l'on fait ----------
  passer(etape) {
    this.etape = etape;
    this.pause = null;
    for (const joueur of this.joueurs) Object.assign(joueur, { pose: false, pret: false });
    this.surChangement('etape');
  }

  // L'hôte montre où il en est, et ses règles.
  annoncer() {
    this.dire({ t: 'salon', etape: this.etape, arene: this.arene.id, regles: this.regles });
  }

  // L'hôte règle la partie (`choix` faux), ou emmène l'autre choisir son combattant.
  preparer({ arene = this.arene, regles = this.regles, choix = false } = {}) {
    Object.assign(this, { arene, regles: reglesDe(regles) });
    this.passer(choix && this.membre ? 'choix' : 'attente');
    this.annoncer();
  }

  sAppeler(pseudo) {
    this.joueurs[this.moi].pseudo = pseudo;
    this.dire({ t: 'pseudo', pseudo });
  }

  // Mon personnage, ma teinte, si mon jeton est posé, et si je suis prêt.
  choisir(choix) {
    const { perso, teinte, pose, pret } = Object.assign(this.joueurs[this.moi], choix);
    this.dire({ t: 'choix', perso, teinte, pose, pret });
    this.verifier();
  }

  // Tout le monde est prêt ? L'hôte lance le combat.
  verifier() {
    const prets = this.etape === 'choix' ? this.joueurs.every((j) => j.pose && j.pret) : this.etape === 'combat' && this.souhaits.every(Boolean);
    if (!this.hote || !this.membre || !prets) return;
    const combat = {
      numero: this.numero + 1,
      arene: this.arene,
      regles: this.regles,
      joueurs: this.joueurs.map(({ perso, teinte }, i) => ({ nom: this.nom(i), perso, teinte })),
      delai: this.delai,
    };
    this.dire({ t: 'combat', ...combat, arene: combat.arene.id });
    this.entrer(combat);
  }

  // Images entre un geste et son effet, des deux côtés : assez pour que les commandes de l'autre arrivent à temps.
  get delai() {
    const { direct, trajet, gigue } = this.membre.lien;
    const aller = (trajet ?? (direct ? 10 : 60)) / 2 + 2 * gigue + (direct ? 0 : IMAGE);
    return Math.min(4, Math.max(2, Math.ceil(aller / IMAGE)));
  }

  entrer(combat) {
    Object.assign(this, { combat, numero: combat.numero, etape: 'combat', pause: null, charges: [false, false], souhaits: [false, false] });
    for (const joueur of this.joueurs) joueur.pret = false;
    this.surChangement('combat');
  }

  // Ce combat est chargé ici.
  charger() {
    this.charges[this.moi] = true;
    this.dire({ t: 'charge', numero: this.numero });
  }

  suspendre(raison = null) {
    if (this.pause) return;
    this.pause = { par: this.moi, raison, prets: [false, false] };
    this.dire({ t: 'pause', raison });
  }

  // Prêt à reprendre. Vrai si l'on peut y aller : il faut que l'autre le soit aussi.
  reprendre() {
    if (!this.pause) return true;
    const { prets } = this.pause;
    if (!prets[this.moi]) {
      prets[this.moi] = true;
      this.dire({ t: 'reprise' });
    }
    if (prets[this.lui]) this.pause = null;
    return !this.pause;
  }

  // Une revanche : il faut que l'autre la veuille aussi.
  encore() {
    if (this.souhaits[this.moi]) return;
    this.souhaits[this.moi] = true;
    this.dire({ t: 'souhait', numero: this.numero });
    this.verifier();
  }

  // Retour au choix des combattants, pour les deux.
  changer() {
    this.dire({ t: 'changer', numero: this.numero });
    this.passer('choix');
  }

  reparer() {
    if (!this.hote) this.dire({ t: 'desaccord', numero: this.numero });
  }
}
