// La feuille d'un match de tournoi joué sur cet écran : l'appel des deux joueurs, leurs combattants, puis une manche après
// l'autre. Elle ne connaît pas le tournoi : qui l'ouvre lui donne le match, et reçoit les résultats à mesure.
import { Appel } from './appel.js';
import { inedites } from './recu.js';
import { decide, score } from './tournoi.js';
import { taire } from './voix.js';

// Un match : { nom, requises, regles, arene, joueurs: [{ nom, combattant: [personnage, teinte] | null }, …],
//              manches: [{ gagnant, kos, cle }, …] }. `requises` : manches à gagner.

// Ce qu'on lit au-dessus des résultats d'une manche.
export const titreDe = (match) => `${match.nom}${decide(match) || match.requises === 1 ? '' : ` · en ${match.requises} manches gagnantes`}`;

// Une manche vient de se jouer, dans ce monde. Renvoie faux si elle ne compte pas : c'est une égalité. `cle` : son identité,
// quand un autre appareil l'a jouée avec nous ; il l'a peut-être déjà annoncée.
export function ajouter(match, { resultat: { gagnant }, combattants }, cle = `${match.manches.length}`) {
  if (gagnant !== null) match.manches.push(...inedites(match.manches, [{ gagnant, kos: combattants.map((c) => c.kos), cle }]));
  return gagnant !== null;
}

// Ce que proposent ses résultats. `suivante` : ce qui lance la manche d'après ; `mot` : ce que dit le bouton qui quitte le match.
export const boutonsDe = (match, compte, suivante, mot) => [
  ...(decide(match) ? [] : [[suivante, compte ? 'Manche suivante' : 'Rejouer la manche'], ['changer', 'Changer de combattants']]),
  ['suite', mot],
];

// Personne ne touche plus à rien : au bout de `secondes`, l'écran des résultats se quitte tout seul.
export function minuter(menus, secondes) {
  const bouton = menus.racine.querySelector('[data-a="suite"]');
  const [mot, fin] = [bouton.textContent, performance.now() + secondes * 1000];
  menus.vivant = (maintenant) => {
    const reste = Math.ceil((fin - maintenant) / 1000);
    const texte = `${mot} · ${reste}`;
    if (reste <= 0) bouton.click();
    else if (bouton.textContent !== texte) bouton.textContent = texte;
  };
}

export class Feuille {
  // `note` : un mot sous l'appel. `surChangement(quoi)` : 'etape' (voir `etape`), 'combattants' ou 'manche' (écrits dans le
  // match). `sortir()` : on quitte le match ; `mot()` : ce que dit le bouton qui y mène, après une manche. `retour()` : on
  // renonce entre deux manches. `lecture` : secondes avant de quitter tout seul les résultats d'un match fini.
  constructor(multi, { match, note = '', surChangement, sortir, mot, retour = sortir, lecture = 0 }) {
    Object.assign(this, { multi, match, note, surChangement, sortir, mot, retour, lecture });
    this.etape = 'appel'; // puis 'choix', 'combat' et 'resultats'
  }

  passer(etape) {
    this.etape = etape;
    this.surChangement('etape');
  }

  // Le jeu nomme les deux joueurs, et dit à chacun quel appareil prendre.
  appeler() {
    const { match: { nom, joueurs }, note } = this;
    this.passer('appel');
    return new Appel(this.multi, { titre: nom, noms: joueurs.map((j) => j.nom), note, retour: () => this.retour(), suite: (choisis) => this.installer(choisis) });
  }

  // On a failli renoncer.
  reprendre() {
    this.appeler();
  }

  // Chacun a son appareil : on choisit les combattants, en partant du dernier de chacun.
  installer(choisis) {
    const { joueurs, regles, arene } = this.match;
    taire();
    this.passer('choix');
    this.multi.choisir(arene, regles, () => this.retour(), joueurs.map(({ nom }, i) => ({ nom, pseudo: nom, appareil: choisis[i] })), {
      initiaux: joueurs.map((j) => j.combattant),
      retenir: (pris) => {
        joueurs.forEach((joueur, i) => { joueur.combattant = pris[i]; });
        this.surChangement('combattants');
        this.passer('combat');
      },
    });
  }

  // La manche est finie : elle compte tout de suite.
  resultats(partie) {
    const { multi, multi: { menus, jeu }, match } = this;
    const compte = ajouter(match, partie.monde);
    if (compte) this.surChangement('manche');
    this.passer('resultats');
    multi.bilan(partie, {
      titre: titreDe(match),
      manches: score(match),
      boutons: boutonsDe(match, compte, 'rejouer', this.mot()),
      agir: (action) => {
        if (action === 'suite') return void jeu.quitter(() => (decide(match) ? this.sortir() : this.retour()));
        if (action === 'rejouer') this.passer('combat');
        jeu[action]();
      },
    });
    if (this.lecture && decide(match)) minuter(menus, this.lecture);
  }
}
