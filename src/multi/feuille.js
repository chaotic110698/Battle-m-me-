// La feuille d'un match de tournoi joué sur cet écran : l'appel des deux joueurs, leurs combattants, puis une manche après
// l'autre. Elle ne connaît pas le tournoi : qui l'ouvre lui donne le match, et reçoit les résultats à mesure.
import { Appel } from './appel.js';
import { score } from './tournoi.js';
import { taire } from './voix.js';

// Un match : { nom, requises, regles, arene, joueurs: [{ nom, combattant: [personnage, teinte] | null }, …],
//              manches: [{ gagnant, kos }, …] }. `requises` : manches à gagner.
export const decide = (match) => score(match).some((n) => n >= match.requises);

// Ce qu'on lit au-dessus des résultats d'une manche.
export const titreDe = ({ nom, requises }, fini) => `${nom}${fini || requises === 1 ? '' : ` · en ${requises} manches gagnantes`}`;

// Une manche vient de se jouer, dans ce monde. Renvoie vrai si le match est fini ; une égalité ne compte pas.
export function ajouter(match, { resultat: { gagnant }, combattants }) {
  if (gagnant !== null) match.manches.push({ gagnant, kos: combattants.map((c) => c.kos) });
  return decide(match);
}

export class Feuille {
  // `note` : un mot sous l'appel. `surManche(match)`, `surCombattants(match)` : quelque chose vient d'y être écrit.
  // `sortir(fini)` : on quitte le match. `mots` : { fini(), reste }, ce que dit le bouton qui y mène.
  constructor(multi, { match, note = '', surManche, surCombattants, sortir, mots }) {
    Object.assign(this, { multi, match, note, surManche, surCombattants, sortir, mots });
  }

  // Le jeu nomme les deux joueurs, et dit à chacun quel appareil prendre.
  appeler() {
    const { match: { nom, joueurs }, note } = this;
    return new Appel(this.multi, { titre: nom, noms: joueurs.map((j) => j.nom), note, retour: () => this.sortir(false), suite: (choisis) => this.installer(choisis) });
  }

  // Chacun a son appareil : on choisit les combattants, en partant du dernier de chacun.
  installer(choisis) {
    const { match, match: { joueurs, regles, arene } } = this;
    taire();
    this.multi.choisir(arene, regles, () => this.sortir(false), joueurs.map(({ nom }, i) => ({ nom, pseudo: nom, appareil: choisis[i] })), {
      initiaux: joueurs.map((j) => j.combattant),
      retenir: (pris) => {
        joueurs.forEach((joueur, i) => { joueur.combattant = pris[i]; });
        this.surCombattants(match);
      },
    });
  }

  // La manche est finie : elle compte tout de suite.
  resultats(partie) {
    const { multi, multi: { jeu }, match, mots } = this;
    const nulle = partie.monde.resultat.gagnant === null;
    const fini = ajouter(match, partie.monde);
    if (!nulle) this.surManche(match);
    multi.bilan(partie, {
      titre: titreDe(match, fini),
      manches: score(match),
      boutons: fini ? [['suite', mots.fini()]]
        : [['rejouer', nulle ? 'Rejouer la manche' : 'Manche suivante'], ['changer', 'Changer de combattants'], ['suite', mots.reste]],
      agir: (action) => (action === 'suite' ? jeu.quitter(() => this.sortir(fini)) : jeu[action]()),
    });
  }
}
