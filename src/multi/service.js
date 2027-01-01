// Ce que montre un poste (poste.js) quand un match lui arrive : l'appel, les combats, les résultats, puis il se libère. Il
// sert aussi bien à un appareil prêté (renfort.js) qu'à celui qui gère le tournoi, quand il joue aussi (organisateur.js).
import { ADistance } from './a-distance.js';
import { panneau } from './briques.js';
import { Feuille } from './feuille.js';
import { decide } from './tournoi.js';

const LECTURE = 15; // s : les résultats d'un match fini restent affichés, puis le poste se libère tout seul
const RAPPEL = 5000; // ms pour lire qu'un match est rappelé, avant d'appeler les joueurs du suivant

export class Service {
  // `attendre()` ouvre l'écran de qui n'a rien à jouer ; `maj()` le rafraîchit, s'il est affiché. `libre()` : peut-on appeler
  // des joueurs tout de suite ? Sinon, `appeler()` est à refaire plus tard. `demander` : faut-il une confirmation avant de
  // renoncer à un match ?
  constructor(multi, poste, { attendre, maj = () => {}, libre = () => true, demander = true }) {
    Object.assign(this, { multi, poste, attendre, maj, libre, demander });
    this.enCours = null; // ce que l'on joue : une feuille de match, ou un match à distance
    this.occupe = false; // un combat est en train de s'arrêter
    this.excuse = false; // on explique pourquoi il s'est arrêté
  }

  // Le poste a changé (`quoi` : voir poste.js).
  suivre(quoi) {
    if (this.occupe) return; // on regardera où l'on en est une fois le combat arrêté
    if (quoi === 'ordre') this.appeler();
    else if (quoi === 'retire' && this.enCours) this.arreter(() => this.excuser());
    else if (!this.enCours) this.maj();
    else if (quoi === 'suite') this.enCours.suite?.();
  }

  // Un match nous attend ? On appelle ses joueurs. Renvoie faux s'il n'y a rien à jouer, ou pas tout de suite.
  appeler() {
    const { multi, poste, poste: { ordre } } = this;
    if (!ordre || poste.rendu || this.enCours || this.excuse || !this.libre()) return false;
    const { match, cote } = ordre;
    const reste = {
      surChangement: () => poste.signaler({ etape: this.enCours.etape, salon: this.enCours.salon ?? null }),
      sortir: () => this.rendre(),
      retour: () => this.renoncer(),
      mot: () => (decide(match) ? 'Continuer' : 'Reporter ce match'),
      lecture: LECTURE,
    };
    this.enCours = cote === null ? new Feuille(multi, { match, ...reste }) : new ADistance(multi, { ordre, ...reste });
    multi.feuille = this.enCours;
    multi.jeu.son('depart');
    this.enCours.appeler();
    return true;
  }

  // Reporter un match fait attendre du monde : on ne le fait pas par mégarde.
  renoncer() {
    if (!this.demander) return void this.rendre();
    panneau(this.multi.menus, 'Reporter ce match ?', 'Il se jouera plus tard, quand l’organisateur le renverra.', [
      ['reporter', 'Reporter ce match', () => this.rendre()], ['rester', 'Le jouer maintenant', () => this.enCours.reprendre()]]);
  }

  // Le match est fini, ou reporté. Le suivant attend peut-être déjà.
  rendre() {
    const reporte = !this.poste.fini;
    this.quitter();
    this.poste.rendre(reporte);
    if (!this.enCours) this.attendre();
  }

  quitter() {
    this.enCours?.fermer?.();
    this.enCours = null;
    this.multi.feuille = null;
  }

  // Arrête ce qui se joue ici, puis passe à la `suite`.
  arreter(suite) {
    if (this.enCours) this.enCours.clos = true;
    this.occupe = true;
    this.multi.jeu.interrompre(() => {
      this.occupe = false;
      this.quitter();
      suite();
    });
  }

  // On nous a repris le match : quelqu'un a déclaré forfait, ou l'organisateur l'a rappelé.
  excuser() {
    const { menus } = this.multi;
    const fin = performance.now() + RAPPEL;
    const continuer = () => {
      this.excuse = false;
      this.attendre();
      this.appeler();
    };
    this.excuse = true;
    panneau(menus, 'Match rappelé', 'Il ne se joue plus sur cet appareil. La suite est sur le tableau du tournoi.', [['continuer', 'Continuer', continuer]]);
    menus.vivant = (maintenant) => { if (this.poste.ordre && maintenant > fin) continuer(); };
  }
}
