// Qui joue dans chaque camp, tel qu'on l'écrit partout : choix des combattants, affiche, combat et résultats.
import { bot } from '../data/bots.js';
import { NOMBRE_TEINTES } from '../data/teintes.js';

// `teinte` : ce qu'il porte (src/data/teintes.js). Deux fois le même personnage dans la même teinte : le second prend la suivante.
// `duel` : [{ nom, pseudo }, …], quand deux personnes s'affrontent ; sinon, l'adversaire est le bot ou le mannequin.
export function camps({ joueur, adversaire, teintes = {}, duel = null }, regles, niveau) {
  const mannequin = regles.mode === 'entrainement';
  const connue = (n, sinon = 0) => (n >= 0 && n < NOMBRE_TEINTES ? n : sinon);
  const premiere = connue(teintes.joueur);
  const voulue = connue(teintes.adversaire, mannequin ? 1 : 0);
  const seconde = joueur === adversaire && voulue === premiere ? (voulue + 1) % NOMBRE_TEINTES : voulue;
  if (duel) return [{ cle: 'joueur', jeton: 'J1', teinte: premiere }, { cle: 'adversaire', jeton: 'J2', teinte: seconde }].map((camp, i) => ({ ...camp, nom: duel[i].nom, pseudo: duel[i].pseudo }));
  return [
    { cle: 'joueur', nom: 'Joueur 1', jeton: 'J1', teinte: premiere },
    { cle: 'adversaire', nom: mannequin ? 'Mannequin' : `Bot · ${bot(niveau).nom}`, jeton: mannequin ? 'M' : 'BOT', teinte: seconde },
  ];
}
