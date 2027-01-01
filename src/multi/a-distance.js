// Un match de tournoi joué sur deux postes, un joueur devant chacun. Le premier poste ouvre une partie ; la régie dit au
// second laquelle, et il l'y rejoint. Tant que le match doit se jouer ici, on recommence aussi souvent qu'il le faut.
import { SERVEUR } from '../data/serveur.js';
import { echapper, icone } from '../ui/libelles.js';
import { ajouter, boutonsDe, minuter, titreDe } from './feuille.js';
import { Rencontre } from './rencontre.js';
import { decide, score } from './tournoi.js';
import { VisAVis } from './vis-a-vis.js';

const COTES = ['joueur', 'adversaire'];
const REPRISE = 2000; // ms avant de rouvrir une partie qui vient de tomber
const RETARD = 5000; // ms pour voir finir ici un match que l'autre poste a déjà vu finir

export class ADistance extends VisAVis {
  // `ordre` : { cote, ou, salon, match }, voir poste.js. Le reste se manie comme une feuille de match (feuille.js) ;
  // `surChangement` dit aussi 'salon', quand la partie que l'on ouvre à l'autre est prête.
  constructor(multi, { ordre, surChangement, sortir, mot, retour, lecture }) {
    super(multi);
    Object.assign(this, { ordre, surChangement, sortir, mot, retour, lecture });
    this.etape = 'appel';
    this.salon = null; // l'identité de cette partie
    this.vise = null; // celle où l'on rejoint l'autre
    this.present = false; // notre joueur a répondu à l'appel
    this.adieu = () => this.rencontre?.quitter(); // la page se ferme : l'autre poste le sait tout de suite
  }

  get match() {
    return this.ordre.match;
  }

  get sortie() {
    return ['Reporter ce match', () => this.sortir()];
  }

  passer(etape) {
    this.etape = etape;
    this.surChangement('etape');
  }

  appeler() {
    window.addEventListener('pagehide', this.adieu);
    this.relier();
    this.montrer();
  }

  // ---------- rejoindre l'autre poste ----------
  relier() {
    const { ordre: { cote, salon }, match: { joueurs, arene, regles } } = this;
    clearTimeout(this.reprise);
    this.rencontre?.quitter();
    this.rencontre = null;
    this.vise = salon;
    if (cote === 1 && !salon) return; // l'autre n'a pas encore ouvert la sienne
    this.rencontre = new Rencontre({
      adresse: SERVEUR, role: cote ? 'invite' : 'hote', salon, pseudo: joueurs[cote].nom, arene: arene.id, regles,
      places: 2, // une page fermée brutalement garde un moment la sienne
      surChangement: (quoi) => this.suivre(quoi),
    });
  }

  // La régie répète l'ordre : la page de l'autre s'est peut-être relue, et il a ouvert une autre partie. Ou bien il a déjà vu
  // finir le match : ici aussi, la fin arrive.
  suite() {
    const { match, ordre: { cote, salon } } = this;
    if (decide(match)) this.fin ??= setTimeout(() => this.conclure(), RETARD);
    else if (cote && salon && salon !== this.vise) {
      const enCombat = this.rencontre?.partie;
      this.relier();
      if (enCombat) this.jeu.quitter(() => this.montrer());
      else if (!this.enCharge) this.montrer();
    }
  }

  suivre(quoi) {
    const { rencontre: r } = this;
    if (!r || decide(this.match)) return; // les résultats d'un match fini restent, même si l'autre s'en va
    if (r.hote && r.porte !== this.salon) {
      this.salon = r.porte;
      this.surChangement('salon');
    }
    if (quoi === 'arrivee' && r.hote) r.preparer({ choix: true }); // les règles sont celles du tournoi : on choisit tout de suite
    else super.suivre(quoi);
  }

  montrer() {
    if (this.rencontre?.fin) {
      this.rencontre = null;
      this.reprise = setTimeout(() => this.relier(), REPRISE);
    }
    if (!this.present) this.convoquer();
    else if (this.rencontre?.etape === 'choix') {
      this.passer('choix');
      this.choisir(() => this.retour(), { initial: this.match.joueurs[this.ordre.cote].combattant });
    } else this.patienter();
  }

  // On a failli renoncer.
  reprendre() {
    if (this.rencontre?.etape === 'combat') this.rencontre.changer();
    else this.montrer();
  }

  fermer() {
    this.clos = true;
    window.removeEventListener('pagehide', this.adieu);
    clearTimeout(this.reprise);
    clearTimeout(this.fin);
    this.rencontre?.quitter();
  }

  // ---------- les écrans ----------
  // L'appel, pour une seule personne : le jeu prend l'appareil dont elle se sert.
  convoquer() {
    const { menus, match: { nom, joueurs }, ordre: { cote, ou } } = this;
    const qui = (i) => `<em class="jeton jeton-${COTES[i]}">J${i + 1}</em><strong>${echapper(joueurs[i].nom)}</strong>`;
    this.passer('appel');
    this.vue = null;
    menus.afficher('ecran appel', `${menus.entete(nom)}
      <div class="appeles">${[0, 1].map((i) => (i === cote ? `<button class="nav appele" type="button" data-muet>${qui(i)}<b>C’est ici</b><small>Je suis prêt</small></button>`
    : `<div class="appele ailleurs">${qui(i)}<b>${echapper(ou || 'Autre poste')}</b></div>`)).join('<i>VS</i>')}</div>
      <footer><span>${icone(0)} c’est moi, je suis prêt</span><span>${icone(1)} reporter ce match</span></footer>`, () => this.retour(), 'button.appele');
    menus.clic('button.appele', () => {
      this.present = true;
      this.jeu.son('pret');
      this.montrer();
    });
  }

  patienter() {
    const { match: { joueurs }, ordre: { cote, ou } } = this;
    this.panneau(`On attend ${echapper(joueurs[1 - cote].nom)}`, `${echapper(ou || 'L’autre poste')} n’est pas encore relié à celui-ci.`, [['reporter', 'Reporter ce match', () => this.retour()]]);
  }

  jouer() {
    const { joueurs } = this.rencontre.combat;
    this.match.joueurs.forEach((joueur, i) => { joueur.combattant = [joueurs[i].perso, joueurs[i].teinte]; });
    this.passer('combat');
    return super.jouer();
  }

  // Les deux postes voient la même manche, et la racontent chacun de leur côté : sa clé fait qu'elle ne compte qu'une fois.
  resultats(partie) {
    const { match, jeu, menus, rencontre: r } = this;
    const compte = ajouter(match, partie.monde, partie.combat.cle);
    const boutons = boutonsDe(match, compte, 'encore', this.mot());
    this.passer('resultats');
    this.multi.bilan(partie, {
      titre: titreDe(match),
      manches: score(match),
      boutons,
      agir: (action) => {
        if (action === 'suite') return void jeu.quitter(() => (decide(match) ? this.sortir() : this.retour()));
        r[action]();
        this.vue?.();
      },
    });
    if (decide(match)) minuter(menus, this.lecture);
    else this.accorder(boutons[0][1]);
  }

  // La fin du match n'est jamais arrivée jusqu'ici : la liaison s'est coupée juste avant.
  conclure() {
    const { match, jeu, menus } = this;
    if (this.clos || this.etape === 'resultats') return;
    jeu.interrompre(() => {
      const gagnant = match.joueurs[score(match).findIndex((n) => n >= match.requises)];
      this.passer('resultats');
      this.panneau('Match terminé', `L’autre poste a vu la fin avant celui-ci : ${echapper(gagnant.nom)} l’emporte.`, [['suite', 'Continuer', () => this.sortir()]]);
      minuter(menus, this.lecture);
    });
  }
}
