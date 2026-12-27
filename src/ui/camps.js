// Qui joue dans chaque camp, tel qu'on l'écrit partout : choix des combattants, affiche, combat et résultats.
import { bot } from '../data/bots.js';

// `variante` : porter la seconde tenue, pour ne pas confondre deux fois le même personnage.
export function camps({ joueur, adversaire }, regles, niveau) {
  const mannequin = regles.mode === 'entrainement';
  return [
    { cle: 'joueur', nom: 'Joueur 1', jeton: 'J1', variante: false },
    { cle: 'adversaire', nom: mannequin ? 'Mannequin' : `Bot · ${bot(niveau).nom}`, jeton: mannequin ? 'M' : 'BOT', variante: mannequin || joueur === adversaire },
  ];
}
