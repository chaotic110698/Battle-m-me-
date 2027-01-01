// Le Wi-Fi : deux appareils, chacun son écran. L'un crée la partie et montre un code ; l'autre le tape, ou photographie le
// QR code. Ensuite, tous les deux avancent ensemble (vis-a-vis.js).
import './wifi.css';
import { SERVEUR } from '../data/serveur.js';
import { echapper, icone } from '../ui/libelles.js';
import { bouton, cartes } from './briques.js';
import { CODE } from './code.js';
import { ENSEIGNE, tenir } from './enseigne.js';
import { garderEveille, laisserDormir } from './eveil.js';
import { ecrire, lire } from './memoire.js';
import { joli } from './pseudos.js';
import { Rencontre } from './rencontre.js';
import { Saisie } from './saisie.js';
import { VisAVis } from './vis-a-vis.js';

const CLE = 'battle-meme-mon-pseudo';
const PATIENCE = 20000; // ms pour faire connaissance avec l'hôte
const HOQUET = 100; // ms : au-delà, entre deux images, c'est cette page qui était figée

const REFUS = {
  code: 'Ce code n’est pas le bon, ou il vient de changer.',
  complet: 'Quelqu’un est déjà dans cette partie.',
  ferme: 'Cette partie n’est plus ouverte.',
  muet: 'L’autre appareil ne répond pas. Vérifiez que son écran est allumé et montre bien le code.',
  patience: 'Trop de codes faux : attendez une minute avant de réessayer.',
  plein: 'Trop de parties sont ouvertes en ce moment. Réessayez dans quelques minutes.',
  injoignable: 'Impossible de joindre le serveur. Vérifiez que cet appareil a bien internet.',
  version: 'Les deux appareils n’ont pas la même version du jeu. Relancez-le sur chacun, puis recommencez.',
};

export class Wifi extends VisAVis {
  constructor(multi) {
    super(multi);
    this.manches = [0, 0];
    this.origine = () => this.menus.menu('multi'); // l'écran d'où l'on est venu
    // La page se ferme : l'autre le sait tout de suite.
    window.addEventListener('pagehide', () => this.rencontre?.quitter());
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted && this.rencontre) window.location.reload(); });
  }

  get pseudo() {
    const lu = lire(CLE);
    return typeof lu === 'string' ? joli(lu) : '';
  }

  // ---------- avant de se trouver ----------
  ouvrir(retour = this.origine, prefere = '.carte-menu') {
    const { menus } = this;
    this.origine = retour;
    this.vue = null;
    menus.afficher('ecran menu menu-wifi', `${menus.entete('Wi-Fi')}${cartes([
      ['creer', '◎', 'Créer une partie', 'Un code s’affiche pour l’autre appareil'],
      ['taper', '➜', 'Rejoindre une partie', 'Avec le code affiché sur l’autre appareil'],
      ['renommer', '✎', 'Mon pseudo', echapper(this.pseudo) || 'Si vous en voulez un'],
    ])}${menus.pied()}`, retour, prefere);
    menus.clic('[data-a]', ({ dataset: { a } }) => this[a](() => this.ouvrir(retour, `[data-a="${a}"]`)));
  }

  renommer(retour) {
    const { menus } = this;
    this.vue = null;
    const garder = (pseudo) => {
      ecrire(CLE, pseudo || null);
      this.rencontre?.sAppeler(pseudo);
      retour();
    };
    const saisie = new Saisie(this, { bouton: 'C’est bon', valeur: this.pseudo, accepter: garder });
    menus.afficher('ecran commun inscription renommer', `${menus.entete('Mon pseudo')}<div class="volets">${saisie.html}</div>
      <footer><span>${icone(0)} choisir</span>${saisie.aide}<span>${icone(1)} annuler</span></footer>`, retour, '.lettres .nav');
    saisie.brancher();
    if (this.pseudo) saisie.zone.insertAdjacentHTML('beforeend', bouton('sans', 'Ne pas avoir de pseudo', ' defaut'));
    menus.clic('[data-a="sans"]', () => garder(''));
  }

  creer(retour) {
    this.commencer({ role: 'hote', arene: this.reglages.arene, regles: this.multi.reglesDuel() }, retour);
    this.salle();
  }

  // `mot` : pourquoi le code d'avant n'allait pas.
  taper(retour = () => this.ouvrir(undefined, '[data-a="taper"]'), mot = null) {
    const { menus } = this;
    this.vue = null;
    const saisie = new Saisie(this, { genre: CODE, accepter: (code) => this.entrer(code, retour) });
    menus.afficher('ecran commun inscription codeur', `${menus.entete('Rejoindre')}<div class="volets">${saisie.html}</div>
      <footer><span>${icone(0)} choisir</span>${saisie.aide}<span>${icone(1)} retour</span></footer>`, retour, '.lettres .nav');
    saisie.brancher();
    if (mot) saisie.maj(mot);
  }

  entrer(code, retour) {
    this.commencer({ role: 'invite', code }, retour);
    this.panneau('Connexion…', `Partie ${code}`, [['annuler', 'Annuler', () => this.raccrocher()]]);
    let [reste, avant] = [PATIENCE, performance.now()];
    this.menus.vivant = (maintenant) => {
      reste -= Math.min(maintenant - avant, HOQUET); // figée, elle n'a pas pu entendre la réponse
      avant = maintenant;
      if (reste < 0) this.rencontre?.finir('muet');
    };
  }

  // Le QR code d'une partie a ouvert le jeu : son code est dans l'adresse de la page.
  rejoindre(retour, code) {
    this.origine = retour;
    if (this.rencontre) this.raccrocher(() => {}); // on attendait quelqu'un d'autre
    const net = CODE.net(code);
    if (net.length < CODE.cases) this.ouvrir(retour);
    else this.entrer(net);
  }

  commencer(donnees, retour) {
    this.retour = retour ?? (() => this.ouvrir());
    this.connus = false; // les deux appareils se sont-ils déjà parlé ?
    this.parti = null; // qui vient de quitter la partie
    this.enCharge = false;
    this.multi.feuille = this;
    garderEveille();
    this.rencontre = new Rencontre({ adresse: SERVEUR, pseudo: this.pseudo, ...donnees, surChangement: (quoi) => this.suivre(quoi) });
  }

  // On s'en va.
  raccrocher(suite = this.retour) {
    this.rencontre?.quitter();
    this.rencontre = null;
    this.vue = null;
    laisserDormir();
    suite();
  }

  // ---------- suivre la rencontre ----------
  suivre(quoi) {
    const { rencontre: r } = this;
    if (!r) return; // elle échoue avant même d'avoir commencé
    // Ce code est celui d'un tournoi en réseau : cet appareil va lui servir de poste.
    if (quoi === 'poste') {
      const { cle, salon } = r.salon.ligne;
      this.raccrocher(() => this.multi.renfort.entrer({ cle, salon }, this.retour));
      return;
    }
    if (quoi === 'arrivee') {
      Object.assign(this, { connus: true, parti: null, manches: [0, 0] });
      this.jeu.son('pret');
    }
    if (quoi === 'depart') this.parti = this.nom;
    super.suivre(quoi);
  }

  montrer() {
    const { rencontre: r } = this;
    if (r.fin) this.finir(r.fin);
    else if (r.etape !== 'choix') this.salle();
    // L'hôte revient à ses règles, et y emmène l'invité ; l'invité ne peut que partir.
    else this.choisir(() => (r.hote ? r.preparer() : this.partir(() => this.montrer())));
  }

  // La rencontre est finie sans que personne l'ait demandé ici.
  finir(raison) {
    const { retour, connus, nom } = this;
    this.raccrocher(() => {});
    this.jeu.son('retour');
    if (!connus && ['code', 'complet', 'ferme', 'patience', 'muet'].includes(raison)) this.taper(retour, REFUS[raison]);
    else if (raison === 'version') this.panneau('Mise à jour', REFUS.version, [['relire', 'Relancer le jeu', () => window.location.reload()], ['retour', 'Retour', retour]]);
    else this.panneau(raison === 'depart' ? 'C’est fini' : 'Pas de connexion', raison === 'depart' ? `${nom} a quitté la partie.` : REFUS[raison] ?? REFUS.injoignable, [['retour', 'Retour', retour]]);
  }

  // Quelqu'un est là : on ne le laisse pas par mégarde.
  partir(rester) {
    if (!this.rencontre.membre) this.raccrocher();
    else this.panneau('Quitter ?', `Pour rejouer avec ${this.nom}, il faudra un nouveau code.`, [['partir', 'Quitter la partie', () => this.raccrocher()], ['rester', 'Rester', rester]]);
  }

  // ---------- la salle : le code de l'hôte, puis ses règles ----------
  salle(prefere) {
    const { menus, multi, rencontre: r } = this;
    // Quelqu'un vient d'entrer : on va choisir ensemble. S'il est déjà passé par là, c'est l'hôte qui a voulu revenir ici.
    if (r.hote && r.membre && this.accueilli !== r.membre) {
      this.accueilli = r.membre;
      r.preparer({ choix: true });
      return;
    }
    const la = Boolean(r.membre) && !r.absent;
    const qui = la ? r.hote ? `${this.nom} est là` : `${this.nom} règle la partie…` : `On n’entend plus ${this.nom}…`;
    const absence = r.membre ? `On n’entend plus ${this.nom}. Son appareil peut revenir de lui-même, ou avec ce code.` : this.parti ? `${this.parti} a quitté la partie.` : '';
    const regles = multi.resumeRegles(r.regles);
    const ligne = (action, nom, valeur) => (r.hote ? `<button class="nav ligne" type="button" data-a="${action}"><span>${nom}</span><b>${valeur}</b></button>` : `<p class="ligne"><span>${nom}</span><b>${valeur}</b></p>`);
    menus.afficher(`ecran commun salle${la ? ' ensemble' : ''}`, `${menus.entete(r.hote ? 'Votre partie' : `Chez ${this.nom}`)}
      <div class="volets">
        <section class="entree">${la || !r.hote ? `<h3>${qui}</h3>` : ENSEIGNE}</section>
        <section class="preparer">${la || !r.hote ? '' : `<p class="info">Sur l’autre appareil : photographiez ce carré, ou ouvrez le jeu, puis <b>Multijoueur</b>, <b>Wi-Fi</b>, <b>Rejoindre</b>, et tapez le code.</p>${absence && `<p class="info absence">${absence}</p>`}`}
          ${ligne('regles', 'Règles', regles)}${ligne('arene', 'Arène', echapper(r.arene.nom))}
          ${la && r.hote ? bouton('choisir', 'Choisir les combattants', ' gros') : ''}</section></div>${r.hote ? menus.pied() : ''}`,
    () => this.partir(() => this.montrer()), prefere ?? (la ? '.gros' : '.preparer .nav'));
    const ici = () => this.salle();
    menus.clic('[data-a]', ({ dataset: { a } }) => {
      this.vue = null; // un départ ou une arrivée ne ferme pas les règles : on le verra en revenant
      if (a === 'choisir') r.preparer({ choix: true });
      else if (a === 'arene') menus.arenes(r.regles, ici, (arene) => r.preparer({ arene }));
      else multi.regles(ici, { titre: 'Règles en Wi-Fi', bouton: 'C’est bon', suite: () => r.preparer({ regles: multi.reglesDuel() }) });
    });
    this.vue = (quoi) => {
      if (['arrivee', 'depart', 'choix'].includes(quoi)) this.salle();
      else this.majCode();
    };
    this.majCode();
    menus.vivant = () => {
      if (la === (Boolean(r.membre) && !r.absent)) this.majCode();
      else this.salle(); // il se tait, ou il est revenu
    };
  }

  majCode() {
    const { rencontre: { code, ligne } } = this;
    tenir(this.menus.racine, code, ligne === 'ouverte');
  }

  // ---------- en combat ----------
  // Sa page s'est peut-être fermée : le code du moment le ramène ici.
  get secours() {
    const { hote, absent, code } = this.rencontre;
    return hote && absent && code?.fin > performance.now() ? ` Pour revenir après avoir fermé le jeu : code\u00a0<b>${code.code}</b>.` : '';
  }

  resultats(partie) {
    const { jeu, rencontre: r } = this;
    const { gagnant } = partie.monde.resultat;
    if (gagnant !== null) this.manches[gagnant] += 1;
    this.multi.bilan(partie, {
      manches: this.manches,
      boutons: [['encore', 'Revanche'], ['changer', 'Changer de combattants'], ['quitter', 'Quitter la partie']],
      retour: 'changer', // ○ ne coupe pas la connexion
      agir: (action) => {
        if (action === 'quitter') jeu.quitter(() => this.raccrocher());
        else r[action]();
        this.vue?.();
      },
    });
    this.accorder('Revanche');
  }
}
