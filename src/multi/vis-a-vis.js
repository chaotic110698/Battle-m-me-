// Un combat où chacun a son écran : choisir, se battre, mettre en pause, voir les résultats. Ces écrans suivent une rencontre
// (rencontre.js) et la font avancer. Le Wi-Fi (wifi.js) et les matchs de tournoi joués sur deux appareils (a-distance.js) y
// ajoutent ce qui se passe avant et après.
import { echapper } from '../ui/libelles.js';
import { bouton, panneau } from './briques.js';
import { ChoixReseau } from './choix-reseau.js';
import { PartieReseau } from './partie-reseau.js';

const SILENCE = 4000; // ms sans rien entendre de l'autre pendant une pause : on le dit

export class VisAVis {
  constructor(multi) {
    const { menus, navigation, jeu, reglages } = multi;
    Object.assign(this, { multi, menus, navigation, jeu, reglages });
    this.rencontre = null;
    this.vue = null; // ce que l'écran affiché fait quand la rencontre change (voir `suivre`)
    this.enCharge = false; // un combat se prépare
    this.clos = false; // on ne joue plus ici : rien ne doit plus s'afficher
  }

  // Le nom de l'autre, prêt à être écrit dans une page.
  get nom() {
    const { rencontre: r } = this;
    return echapper(r.nom(r.lui));
  }

  // Ce que dit le dernier bouton de la pause, et où il mène une fois le combat quitté.
  get sortie() {
    return ['Quitter la partie', () => this.raccrocher()];
  }

  // La rencontre a changé. `montrer` ouvre l'écran qui va avec son étape.
  suivre(quoi) {
    const { rencontre: r } = this;
    if (this.clos || this.enCharge) return; // on regardera où l'on en est une fois le combat prêt
    if (quoi === 'combat') this.jouer();
    else if (r.partie && (r.fin || r.etape !== 'combat')) this.jeu.quitter(() => this.montrer());
    else if (r.fin || quoi === 'etape') this.montrer();
    else this.vue?.(quoi);
  }

  panneau(titre, texte, boutons) {
    this.vue = null;
    panneau(this.menus, titre, texte, boutons);
  }

  // `retour` : ○, quand on n'a plus rien à reprendre. `reste` : voir choix-reseau.js.
  choisir(retour, reste) {
    const choix = new ChoixReseau(this, this.rencontre, retour, reste);
    this.vue = (quoi) => (quoi === 'depart' ? this.montrer() : choix.maj());
  }

  async jouer() {
    const { jeu, rencontre: r } = this;
    const { combat } = r;
    const { arene, regles, joueurs } = combat;
    const [premier, second] = joueurs;
    this.vue = null;
    this.enCharge = true;
    // Une autre lecture est peut-être en cours : on recommence quand elle est finie.
    while (!this.clos && r.combat === combat && r.partie?.combat !== combat) {
      await jeu.lancer(arene, regles, {
        joueur: premier.perso,
        adversaire: second.perso,
        teintes: { joueur: premier.teinte, adversaire: second.teinte },
        duel: joueurs.map(({ nom }, i) => ({ nom, pseudo: r.joueurs[i].pseudo || null })),
        creer: (donnees) => new PartieReseau(donnees, r),
      });
      await new Promise((suite) => { setTimeout(suite, 50); });
    }
    this.enCharge = false;
    if (this.clos) return;
    // Entre-temps, l'autre a pu partir, vouloir changer de combattant, ou lancer le combat suivant.
    if (r.fin || r.etape !== 'combat') jeu.quitter(() => this.montrer());
    else if (r.combat !== combat) this.jouer();
  }

  // La pause vaut pour les deux, et l'on repart quand les deux sont prêts.
  pause(partie, prefere) {
    const { menus, jeu, rencontre: r, sortie: [adieu, partir] } = this;
    r.suspendre();
    menus.afficher('ecran voile commun', `<div class="panneau"><h2>Pause</h2><p class="info absence"></p>
      ${bouton('reprendre', 'Reprendre', ' gros')}
      ${bouton('coups', 'Liste des coups')}
      ${bouton('commandes', 'Commandes et réglages')}
      ${bouton('changer', 'Changer de combattants')}
      ${bouton('quitter', adieu)}</div>`, () => jeu.reprendre(), prefere);
    menus.clic('[data-a]', ({ dataset: { a } }) => {
      const ici = () => this.pause(partie, `[data-a="${a}"]`);
      if (a === 'coups') menus.coups(partie.fiches[r.moi], ici);
      else if (a === 'commandes') menus.commandes('manette', ici);
      else if (a === 'changer') r.changer();
      else if (a === 'quitter') jeu.quitter(partir);
      else jeu.reprendre();
    });
    const { racine } = menus;
    const [mot, reprendre] = [racine.querySelector('.absence'), racine.querySelector('[data-a="reprendre"]')];
    menus.vivant = () => {
      if (!r.pause) return;
      const texte = this.motDePause();
      if (mot.innerHTML !== texte) mot.innerHTML = texte;
      const pret = r.pause.prets[r.moi];
      reprendre.classList.toggle('attend', pret);
      const titre = pret ? `On attend ${r.nom(r.lui)}` : 'Reprendre';
      if (reprendre.textContent !== titre) reprendre.textContent = titre;
    };
    menus.vivant();
    this.vue = () => { if (!r.pause) jeu.reprendre(); };
  }

  motDePause() {
    const { nom, rencontre: r } = this;
    const { par, prets } = r.pause;
    if (r.membre.lien.silence > SILENCE) return `On n’entend plus ${nom}. Le combat reprendra à son retour.${this.secours}`;
    if (prets[r.lui]) return `${nom} n’attend plus que vous.`;
    return par === r.lui ? `${nom} a mis le jeu en pause.` : 'Le jeu est en pause sur les deux écrans.';
  }

  // Comment il peut revenir, s'il faut le lui dire.
  get secours() {
    return '';
  }

  // Le bouton `encore` des résultats : on repart quand les deux l'ont choisi.
  accorder(texte) {
    const { rencontre: r, menus: { racine } } = this;
    const encore = racine.querySelector('[data-a="encore"]');
    this.vue = () => {
      const [mien, sien] = [r.souhaits[r.moi], r.souhaits[r.lui]];
      encore.classList.toggle('attend', mien);
      encore.textContent = mien ? `On attend ${r.nom(r.lui)}` : sien ? `${texte} : ${r.nom(r.lui)} vous attend` : texte;
    };
    this.vue();
  }
}
