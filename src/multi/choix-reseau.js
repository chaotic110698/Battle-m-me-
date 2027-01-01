// Choix des combattants en Wi-Fi : chacun pose son jeton sur son propre écran, et voit l'autre choisir. La main est celle du
// solo (ui/navigation.js) : une seule personne se sert de cet écran.
import { PERSONNAGES, personnage } from '../data/personnages.js';
import { sauverReglages } from '../reglages.js';
import { camps } from '../ui/camps.js';
import { echapper } from '../ui/libelles.js';
import { dessinerCamp, palette, roster, saluer, voisine } from './estrade.js';

const CAMPS = ['joueur', 'adversaire'];
const DELAI_DEPART = 350; // ms : un double appui sur un personnage ne dit pas qu'on est prêt

export class ChoixReseau {
  // `retour` : on n'a plus rien à reprendre, on revient en arrière. `initial` : le dernier combattant de ce joueur de tournoi
  // ([personnage, teinte], ou `null`) ; sans lui, on part des préférences de cet appareil, et on les met à jour.
  constructor({ menus, navigation, reglages, jeu }, rencontre, retour, { initial } = {}) {
    Object.assign(this, { menus, navigation, reglages, jeu, rencontre, retour });
    this.preferences = initial === undefined ? reglages.duel : structuredClone(reglages.duel);
    this.memoire = this.preferences.teintes.joueur; // la dernière teinte prise avec chaque personnage
    if (initial) [this.preferences.personnages.joueur, this.memoire[initial[0]]] = initial;
    this.poseA = 0;
    this.vus = [null, null]; // ce que chacun avait posé à la dernière mise à jour
    this.ouvrir();
  }

  get mien() {
    return this.rencontre.joueurs[this.rencontre.moi];
  }

  // Un personnage pas encore posé ne prend la teinte de personne.
  get presents() {
    const { joueurs, regles } = this.rencontre;
    const [joueur, adversaire] = joueurs.map((j) => (j.pose ? j.perso : null));
    const duel = joueurs.map((j, i) => ({ nom: this.rencontre.nom(i), pseudo: j.pseudo }));
    return camps({ joueur, adversaire: adversaire ?? '', teintes: { joueur: joueurs[0].teinte, adversaire: joueurs[1].teinte }, duel }, regles);
  }

  ouvrir() {
    const { menus, navigation, rencontre: { moi } } = this;
    menus.racine.style.setProperty('--n', PERSONNAGES.length);
    menus.afficher('ecran personnages libre en-reseau', `${menus.entete('Choix du combattant')}
      <div class="camps">${this.presents.map(({ cle, jeton }, i) => `<div class="camp camp-${cle}${i === moi ? ' mien' : ''}"><img alt="" draggable="false">
        <div class="fiche"><span><em class="jeton jeton-${cle}">${jeton}</em> <b></b></span><strong></strong><small></small><em class="etat"></em></div></div>`).join('')}</div>
      ${palette(CAMPS[moi], moi)}
      ${roster()}
      <div class="place-depart"><button class="nav depart" type="button" data-depart data-muet hidden><span></span><small></small></button></div>
      <footer><span><kbd>✕</kbd> poser le jeton</span><span><kbd>○</kbd> le reprendre</span><span><kbd>L1</kbd> <kbd>R1</kbd> changer de teinte</span></footer>`,
    () => this.reprendre(), `[data-id="${this.preferences.personnages.joueur}"]`);
    menus.clic('.case', ({ dataset: { id } }) => this.poser(id));
    menus.clic('.teinte', ({ dataset: { teinte } }) => this.porter(Number(teinte)));
    menus.clic('.depart', () => this.annoncer(!this.mien.pret));
    navigation.epaules = (sens) => this.porter(voisine(this.presents[moi].teinte, sens, this.prise));
    this.maj();
    menus.vivant = () => { if (this.rencontre.absent !== this.absent) this.maj(); }; // l'autre se tait, ou il est revenu
  }

  // Le second ne porte pas la teinte du premier quand ils ont le même personnage.
  get prise() {
    const { moi, joueurs: [a, b] } = this.rencontre;
    return moi && a.pose && b.pose && a.perso === b.perso ? this.presents[0].teinte : null;
  }

  poser(id) {
    const { mien } = this;
    // Rappuyer sur son personnage : on est prêt.
    if (mien.pose && mien.perso === id) {
      if (!mien.pret && performance.now() - this.poseA > DELAI_DEPART) this.annoncer(true);
      return;
    }
    this.poseA = performance.now();
    this.preferences.personnages.joueur = id;
    this.choisir({ perso: id, teinte: this.memoire[id], pose: true, pret: false }, 'pret');
  }

  porter(teinte) {
    const { mien } = this;
    if (!mien.pose) return; // on ne sait pas encore qui l'on sera
    this.memoire[mien.perso] = teinte;
    this.choisir({ teinte }, 'curseur');
  }

  annoncer(pret) {
    if (this.mien.pose) this.choisir({ pret }, pret ? 'valide' : 'retour');
  }

  // ○ dit d'abord qu'on n'est plus prêt, puis reprend le jeton, puis quitte l'écran.
  reprendre() {
    const { mien } = this;
    if (mien.pret) this.annoncer(false);
    else if (mien.pose) this.choisir({ pose: false });
    else this.retour();
  }

  choisir(choix, son) {
    if (son) this.jeu.son(son);
    if (choix.pret) sauverReglages(this.reglages);
    this.rencontre.choisir(choix); // le combat a pu commencer : cet écran n'est peut-être plus là
    this.maj();
  }

  // L'autre a choisi, ou la connexion a changé.
  maj() {
    const { menus: { racine }, navigation, rencontre: r } = this;
    const depart = racine.querySelector('.en-reseau .depart');
    if (!depart) return; // le combat commence déjà
    const { moi, lui, joueurs } = r;
    this.absent = r.absent;
    this.presents.forEach((present, i) => {
      const { cle, nom } = present;
      const { perso, pose, pret } = joueurs[i];
      const id = pose || i !== moi ? perso : this.preferences.personnages.joueur;
      dessinerCamp(racine, present, id, pose, i === moi ? this.prise : null);
      const camp = racine.querySelector(`.camp-${cle}`);
      camp.classList.toggle('pret', pret);
      camp.querySelector('b').textContent = i === moi && !joueurs[i].pseudo ? 'Vous' : nom;
      camp.querySelector('strong').textContent = pose ? personnage(id).nom : 'À choisir';
      camp.querySelector('.etat').textContent = i === lui && this.absent ? 'Absent' : pret ? 'Prêt' : '';
      if (pose && this.vus[i] !== perso) {
        saluer(racine, cle);
        if (i !== moi) this.jeu.son('pret');
      }
      this.vus[i] = pose ? perso : null;
    });
    const { pose, pret } = joueurs[moi];
    const nom = echapper(r.nom(lui));
    depart.hidden = !pose;
    depart.classList.toggle('attend', pret);
    depart.querySelector('span').innerHTML = pret ? `On attend ${nom}` : 'Prêt à combattre';
    depart.querySelector('small').innerHTML = !r.joignable ? 'Connexion perdue, elle revient…' : pret ? 'Choisissez ce bandeau pour changer' : joueurs[lui].pret ? `${nom} n’attend plus que vous` : 'Options, ou choisissez ce bandeau';
    navigation.porter(pose ? null : this.presents[moi].jeton, CAMPS[moi]);
  }
}
