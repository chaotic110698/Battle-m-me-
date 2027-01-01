// L'appareil qui gère un tournoi en réseau. C'est le tournoi habituel (tournois.js), plus les postes où se jouent ses matchs :
// la régie (regie.js) décide qui joue où, cet écran le montre et l'annonce. Cet appareil peut aussi servir de poste.
import './organisateur.css';
import { SERVEUR } from '../data/serveur.js';
import { bouton, panneau, pluriel } from './briques.js';
import { ENSEIGNE, tenir } from './enseigne.js';
import { garderEveille, laisserDormir } from './eveil.js';
import { TACHE, ecrire } from './memoire.js';
import { Poste } from './poste.js';
import { ICI, Regie } from './regie.js';
import { Service } from './service.js';
import { finie, joueursDe, nomMatch, score, termine, trouver } from './tournoi.js';
import { Tournois } from './tournois.js';
import { annoncer } from './voix.js';

const RYTHME = 300; // ms entre deux mises à jour du tableau, au plus
const APPUI = 700; // ms : on ne change pas l'écran sous le doigt qui appuie
const ETAPES = { appel: 'Appel des joueurs', choix: 'Choix des combattants', combat: 'En combat', resultats: 'Résultats' };
const REFUS = {
  injoignable: 'Impossible de joindre le serveur. Vérifiez que cet appareil a bien internet.',
  plein: 'Trop de parties sont ouvertes en ce moment. Réessayez dans quelques minutes.',
};

export class Organisateur extends Tournois {
  constructor(multi) {
    super(multi);
    this.regie = null; // `null` : le tournoi n'est pas ouvert en réseau
    this.appuye = 0; // instant du dernier appui
    this.battement = (maintenant) => this.vivre(maintenant);
    window.addEventListener('pointerdown', () => { this.appuye = performance.now(); }, true);
    window.addEventListener('pagehide', () => this.regie?.suspendre());
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted && this.regie) window.location.reload(); });
  }

  // ---------- ouvrir et fermer ----------
  ouvrir(retour, prefere) {
    this.sortie = retour;
    this.relire();
    this.proposer('Tournoi en réseau', [
      ...(this.actuel ? this.entrees : [['nouveau', '✚', 'Organiser un tournoi', 'Cet appareil tient le tableau et envoie les matchs']]),
      ['preter', '◎', 'Prêter cet appareil', 'Pour jouer les matchs d’un tournoi ouvert ailleurs'],
    ], prefere);
  }

  // Le code d'un tournoi se tape comme celui d'une partie.
  preter() {
    this.multi.reseau.taper(() => this.ouvrir(this.sortie, '[data-a="preter"]'));
  }

  // La page s'est relue en plein tournoi.
  reprendre(retour) {
    this.sortie = retour;
    if (this.actuel) this.revenir();
    else this.ouvrir(retour);
  }

  // Le tournoi s'ouvre aux autres appareils, et celui-ci devient aussi un poste.
  installer() {
    const { multi, actuel } = this;
    const regie = new Regie({ adresse: SERVEUR, actuel, surChangement: (quoi, ordres) => this.suivre(quoi, ordres) });
    // Entre eux, tout passe par une file, comme par le réseau : personne ne reçoit de réponse au milieu d'une phrase.
    this.poste = new Poste({
      places: () => multi.appareils.places,
      transmettre: (etat) => queueMicrotask(() => regie.ecouter(regie.postes.get(ICI), etat)),
      surChangement: (quoi) => this.service.suivre(quoi),
    });
    this.service = new Service(multi, this.poste, { attendre: () => this.tableau(), libre: () => this.affichee, demander: false });
    regie.servir((message) => queueMicrotask(() => this.poste.recevoir(message)));
    Object.assign(this, { regie, fini: termine(actuel.tournoi), sacre: false, vues: multi.appareils.places });
    this.poste.dire(true);
    ecrire(TACHE, { regie: true }, 'sessionStorage');
    garderEveille();
    this.jeu.reposer(true);
  }

  // Cet appareil ne gère plus rien.
  ranger() {
    this.regie = null;
    ecrire(TACHE, null, 'sessionStorage');
    laisserDormir();
    this.jeu.reposer(false);
  }

  quitter() {
    const { menus, regie, vue, actuel: { tournoi: t } } = this;
    if (this.affichee && this.deplie) {
      const id = vue.match;
      vue.match = null;
      return void this.tableau(`[data-match="${id}"]`);
    }
    const partir = () => {
      if (regie) {
        regie.fermer();
        super.garder();
        this.ranger();
      }
      this.sortie();
    };
    if (!regie?.liste.some((poste) => poste.id !== ICI)) return void partir();
    panneau(menus, 'Fermer le tournoi ?', `Les appareils prêtés seront libérés.${termine(t) ? '' : ' Tout est enregistré : vous pourrez reprendre plus tard, en réseau ou sur cet appareil seul.'}`,
      [['fermer', 'Fermer le tournoi', partir], ['rester', 'Rester', () => this.tableau('.onglet.actif')]]);
  }

  // Une autre page de cet appareil vient d'ouvrir le même tournoi : il se gère de là-bas, et c'est elle qui l'enregistre.
  ceder() {
    const { service, regie } = this;
    regie.suspendre();
    this.ranger();
    service.arreter(() => {
      this.relire();
      panneau(this.menus, 'Tournoi ouvert ailleurs', 'Il se gère maintenant depuis une autre page de cet appareil.', [['retour', 'Retour', this.sortie]]);
    });
  }

  // Le serveur n'a pas répondu : on recommence.
  relier() {
    this.regie.suspendre();
    this.regie = null;
    this.tableau();
  }

  // ---------- ce qui se passe ----------
  // Ce qu'on change ici vaut aussi pour les postes.
  garder() {
    super.garder();
    this.regie?.suivre(this.actuel);
  }

  // La régie a du nouveau (`quoi` : voir regie.js).
  suivre(quoi, ordres) {
    const { regie, actuel: { tournoi: t } } = this;
    if (!regie) return;
    if (quoi === 'envoi') this.crier(ordres);
    else if (regie.refus === 'remplacee') this.ceder();
    else if (quoi === 'tournoi') {
      super.garder();
      if (termine(t) !== this.fini) this.sacre = this.fini = termine(t);
      // Les poules sont finies : le tableau commence.
      const enPoules = t.poules.some((_, p) => !finie(t, p));
      if (this.enPoules && !enPoules && this.vue.onglet === 'poules') Object.assign(this.vue, { onglet: 'tableau', match: null });
      this.enPoules = enPoules;
    }
    this.perime = true;
  }

  // On appelle à voix haute : ceux qui jouent sont peut-être loin de l'écran.
  crier(ordres) {
    const { regie, actuel: { tournoi: t, voix } } = this;
    if (this.affichee) this.jeu.son('pret');
    if (!voix) return;
    annoncer(ordres.map(({ match: id, joueurs, postes }) => {
      const [a, b] = joueurs.map((j) => this.pseudo(j));
      const [chez, ailleurs] = postes.map((p) => regie.lieu([p]));
      return `${nomMatch(t, trouver(t, id))}. ${ailleurs ? `${a}, ${chez}. ${b}, ${ailleurs}.` : `${a} contre ${b}, ${chez}.`}`;
    }).join(' '), this.reglages.sons);
  }

  // Le tableau est-il à l'écran ? C'est le seul moment où l'on peut appeler quelqu'un sur cet appareil.
  get affichee() {
    return this.menus.vivant === this.battement;
  }

  vivre(maintenant) {
    const { menus: { racine }, multi: { appareils }, regie, vue } = this;
    if (this.sacre) {
      this.sacre = false;
      return void this.podium();
    }
    if (this.service.appeler()) return;
    if (this.vues !== appareils.places) { // une manette de plus, ou de moins
      this.vues = appareils.places;
      this.poste.dire();
    }
    if (vue.onglet === 'postes') tenir(racine, regie.code, regie.ligne.ouverte);
    if (!this.perime || maintenant - this.peint < RYTHME || maintenant - this.appuye < APPUI) return;
    Object.assign(this, { perime: false, peint: maintenant });
    if (this.page !== this.dessinee) this.repeindre();
  }

  // Refait l'écran sans que rien ne bouge sous la main de personne.
  repeindre() {
    const { navigation, menus: { racine } } = this;
    const { element } = navigation;
    const zone = element?.closest('.volet') ? '.volet ' : element?.closest('.volets') ? '.volet ~ * ' : '';
    const marques = Object.entries(element?.dataset ?? {}).map(([cle, valeur]) => `[data-${cle}="${valeur}"]`).join('');
    const { scrollTop } = racine;
    const decale = racine.querySelector('.arbre')?.scrollLeft; // sur un écran étroit, le tableau glisse sur le côté
    this.tableau(marques ? `${zone}${marques}` : '.onglet.actif');
    racine.scrollTop = scrollTop;
    if (decale) racine.querySelector('.arbre').scrollLeft = decale;
  }

  // ---------- le tableau ----------
  tableau(prefere = '.volet [data-a]') {
    if (!this.regie) this.installer();
    super.tableau(prefere);
    const { menus, menus: { racine }, regie: { reseau } } = this;
    if (!racine.querySelector(prefere)) this.navigation.choisir(racine.querySelector('.onglet.actif')); // surtout pas « Quitter »
    Object.assign(this, { peint: performance.now(), perime: false, dessinee: this.page });
    menus.vivant = this.battement;
    if (this.vue.onglet !== 'postes') return;
    for (const cle of ['auto', 'ici']) {
      menus.choix(cle, () => {
        reseau[cle] = !reseau[cle];
        this.garder();
        this.tableau(`[data-cle="${cle}"]`);
      });
    }
  }

  get onglets() {
    return { ...super.onglets, postes: 'Postes' };
  }

  // Les matchs dont les deux joueurs sont libres.
  get prets() {
    return this.regie.prets;
  }

  situer() {
    const { vue, regie, actuel: { tournoi: t } } = this;
    vue.onglet ??= !regie.liste.some((poste) => poste.id !== ICI) && !termine(t) ? 'postes' : t.poules.some((_, p) => !finie(t, p)) ? 'poules' : 'tableau';
    vue.match ??= null;
  }

  // Un match est ouvert, à gauche : ○ le referme.
  get deplie() {
    return this.vue.match !== null && ['poules', 'tableau'].includes(this.vue.onglet);
  }

  get issue() {
    return this.deplie ? ['Retour', 'retour'] : super.issue;
  }

  contenu(onglet) {
    return onglet === 'postes' ? [this.entree, this.postes] : super.contenu(onglet);
  }

  classes(match, pret) {
    return `${super.classes(match, pret)}${this.regie.ordreDu(match.id) ? ' en-cours' : ''}`;
  }

  marque(match) {
    const ordre = this.regie.ordreDu(match.id);
    return ordre ? `<small class="lieu">${this.regie.lieu(ordre.postes, 'ici').replace(' ', ' <wbr>')}</small>` : '';
  }

  // Les postes d'un ordre dont on n'a plus de nouvelles.
  muets({ postes }) {
    return postes.filter((id) => !this.regie.postes.get(id)?.la);
  }

  voletMatch(pret) {
    const { vue, regie, actuel: { tournoi: t } } = this;
    if (!vue.match) return termine(t) ? super.voletMatch(pret) : this.direct;
    const match = trouver(t, vue.match);
    const ordre = regie.ordreDu(match.id);
    return `${this.duel(match)}${ordre ? this.enCours(ordre) : `${pret.has(match.id) ? this.envois(match) : this.patience(match)}${this.repentir(match)}`}`;
  }

  // Sans rien choisir : qui joue où, et la suite. C'est ce qu'on lit de loin.
  get direct() {
    const { regie, regie: { ordres, reseau, etat }, actuel: { tournoi: t } } = this;
    const ligne = (match, ou, classe = '') => `<button class="nav ligne-match${classe}" type="button" data-match="${match.id}"><small>${ou}</small><b>${this.affiche(match)}</b></button>`;
    const enCours = ordres.map((ordre) => {
      const muet = this.muets(ordre).length > 0;
      return ligne(trouver(t, ordre.match), `${regie.lieu(ordre.postes)}${muet ? ' · ne répond plus' : ''}`, muet ? ' muet' : '');
    });
    const suivants = this.prets.slice(0, 4).map((match) => ligne(match, reseau.reportes.includes(match.id) ? 'Mis de côté' : nomMatch(t, match)));
    return `${etat === 'coupee' ? '<p class="info absence">Connexion perdue, elle revient…</p>' : ''}
      ${enCours.length ? `<h3>En ce moment</h3>${enCours.join('')}` : ''}
      ${suivants.length ? `<h3>${enCours.length ? 'Ensuite' : 'À jouer'}</h3>${suivants.join('')}${this.places.length ? '' : this.manque}` : ''}
      ${this.nouveauTirage}`;
  }

  enCours(ordre) {
    const { regie } = this;
    const muets = this.muets(ordre);
    const etapes = ordre.postes.map((id) => regie.postes.get(id)?.etat).filter((etat) => etat?.numero === ordre.numero).map((etat) => etat.etape);
    return `<p class="lieu">${regie.lieu(ordre.postes)}</p>
      <p class="info${muets.length ? ' absence' : ''}">${muets.length ? `${regie.lieu(muets)} ne répond plus. S’il ne revient pas, rappelez ce match pour le jouer ailleurs.` : ETAPES[etapes.find(Boolean)] ?? ETAPES.appel}</p>
      ${bouton('rappeler', 'Rappeler ce match')}`;
  }

  // Où l'envoyer, du mieux au moins bien.
  envois({ id }) {
    const { regie, places } = this;
    return `${regie.reseau.reportes.includes(id) ? '<p class="info">Mis de côté : il ne partira pas tout seul.</p>' : ''}
      ${places.length ? `<p class="info">L’envoyer sur</p>${places.slice(0, 3).map((ou, i) => `<button class="nav${i ? '' : ' gros'}" type="button" data-a="envoyer" data-ou="${ou}">${ou}</button>`).join('')}` : this.manque}`;
  }

  get places() {
    return this.regie.places(true).map((postes) => this.regie.lieu(postes.map((p) => p.id)));
  }

  // Pourquoi aucun match ne peut partir.
  get manque() {
    const { regie, regie: { liste } } = this;
    if (liste.length === 1) return `<p class="info">Une seule personne peut jouer sur cet appareil : prêtez-en un autre, ou branchez une manette.</p>${bouton('voirPostes', 'Prêter un appareil', ' gros')}`;
    const libre = liste.find((poste) => poste.id !== ICI && regie.libre(poste));
    return `<p class="info">${libre ? `${regie.nom(libre)} est libre, mais une seule personne peut y jouer.` : 'Un poste se libère dès que ses joueurs ont fini.'}</p>`;
  }

  voirPostes() {
    Object.assign(this.vue, { onglet: 'postes', match: null });
    this.tableau('.onglet.actif');
  }

  // Ce match ne peut pas partir. Peut-être est-il fini.
  patience(match) {
    const { regie, actuel: { tournoi: t } } = this;
    const joueurs = joueursDe(t, match);
    const pris = joueurs.filter((j) => regie.ordres.some((o) => o.joueurs.includes(j)));
    if (joueurs.includes(null)) return '<p class="info">Ce match attend ses joueurs.</p>';
    return pris.length && !termine(t) ? `<p class="info">${pris.map((j) => this.pseudo(j)).join(' et ')} : encore en train de jouer.</p>` : '';
  }

  envoyer({ dataset: { ou } }) {
    const { regie, vue } = this;
    const postes = regie.places(true).find((choix) => regie.lieu(choix.map((p) => p.id)) === ou);
    if (postes) regie.envoyer(vue.match, postes);
    vue.match = null;
    this.tableau();
  }

  rappeler() {
    this.regie.rappeler(this.vue.match);
    this.tableau();
  }

  // Le match corrigé attend qu'on le renvoie : on voudra peut-être d'abord s'expliquer.
  corriger() {
    this.actuel.reseau.reportes.push(this.vue.match);
    super.corriger();
  }

  // ---------- les postes ----------
  get entree() {
    const { regie: { etat, refus } } = this;
    if (['refusee', 'injoignable'].includes(etat)) return `<h3>Pas de connexion</h3><p class="info">${REFUS[refus] ?? REFUS.injoignable}</p>${bouton('relier', 'Réessayer', ' gros')}`;
    return `<h3>Prêter un appareil</h3><div class="entree">${ENSEIGNE}</div>
      <p class="info">Photographiez ce carré. Ou tapez ce code : <b>Multijoueur</b>, <b>Wi-Fi</b>, <b>Rejoindre</b>.</p>`;
  }

  get postes() {
    const { menus, regie, regie: { reseau, liste } } = this;
    const montres = liste.filter((poste) => poste.id !== ICI || reseau.ici || regie.ordreDe(poste));
    return `<section class="postes"><div class="liste">
        ${menus.ligneChoix('auto', 'Envoi des matchs', reseau.auto ? 'Automatique' : 'À la main')}
        ${menus.ligneChoix('ici', 'Cet appareil', reseau.ici ? 'Joue aussi' : 'Tient le tableau')}</div>
      <div class="flotte">${montres.map((poste) => this.fiche(poste)).join('') || '<p class="info">Aucun appareil prêté pour l’instant.</p>'}</div>
      ${termine(this.actuel.tournoi) || !montres.length || !this.prets.length || this.places.length ? '' : this.manque}</section>`;
  }

  // Un poste : qui y joue, et où ils en sont.
  fiche(poste) {
    const { regie, actuel: { tournoi: t } } = this;
    const ordre = regie.ordreDe(poste);
    const match = ordre && trouver(t, ordre.match);
    const { la, etat: { places, etape, numero } } = poste;
    const quoi = !la ? 'Ne répond plus' : !ordre ? (numero === null ? 'Libre' : ETAPES.resultats) : ETAPES[etape] ?? ETAPES.appel;
    const points = match?.manches.length ? ` · ${score(match).join(' – ')}` : '';
    const texte = `<strong>${regie.nom(poste)}</strong><small>${pluriel(places, 'joueur')}</small>
      <b>${match ? this.affiche(match) : ''}</b><em>${quoi}${points}</em>`;
    const classe = `poste${la ? '' : ' muet'}${ordre ? ' en-cours' : ''}`;
    return match ? `<button class="nav ${classe}" type="button" data-match="${match.id}">${texte}</button>` : `<div class="${classe}">${texte}</div>`;
  }
}
