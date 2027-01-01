// Ce qui arrive d'un autre appareil est vérifié comme n'importe quelle saisie : une valeur inconnue devient la valeur
// habituelle, et un texte ne garde que ce qu'on aurait pu taper.
import { ARENES } from '../data/arena.js';
import { PERSONNAGES } from '../data/personnages.js';
import { OPTIONS_REGLES, OPTIONS_SPECIALES, REGLES_PAR_DEFAUT } from '../data/regles.js';
import { NOMBRE_TEINTES } from '../data/teintes.js';
import { joli, permis } from './pseudos.js';

// Deux versions différentes du jeu ne donneraient pas le même combat. Une fois le jeu construit, ce nom de fichier contient
// une empreinte de tout ce dont il dépend.
export const VERSION = import.meta.url.split('/').at(-1).split('?')[0];

const entier = (n, max) => Number.isInteger(n) && n >= 0 && n < max;

export const reglesDe = (lues) => Object.fromEntries([...OPTIONS_REGLES, ...OPTIONS_SPECIALES].map(({ cle, valeurs }) => [cle, valeurs.includes(lues?.[cle]) ? lues[cle] : REGLES_PAR_DEFAUT[cle]]));
export const areneDe = (id) => ARENES.find((a) => a.id === id) ?? ARENES[0];
export const teinteDe = (n) => (entier(n, NOMBRE_TEINTES) ? n : 0);
const connu = (id) => PERSONNAGES.some((p) => p.id === id);
export const persoDe = (id) => (connu(id) ? id : PERSONNAGES[0].id);
export const pseudoDe = (lu) => (typeof lu === 'string' ? joli(lu) : '');
export const texteDe = (lu) => (typeof lu === 'string' ? permis(lu).slice(0, 48) : '');

// Le personnage et la teinte de quelqu'un, ou `null` : il n'a encore rien choisi.
export const combattantDe = (lu) => (connu(lu?.[0]) ? [lu[0], teinteDe(lu[1])] : null);

// Ce qui distingue un combat ou une manche de tous les autres.
export const cleDe = (lu) => (typeof lu === 'string' && /^[0-9a-f]{1,48}$/.test(lu) ? lu : null);

// Les manches d'un match ; ce qui suit une manche illisible ne compte pas. Une manche sans clé a pour identité son rang.
export function manchesDe(lues) {
  const bonnes = [];
  for (const manche of Array.isArray(lues) ? lues : []) {
    const { gagnant, kos, cle } = manche ?? {};
    if (!entier(gagnant, 2) || !entier(kos?.[0], 1000) || !entier(kos[1], 1000)) break;
    bonnes.push({ gagnant, kos: [kos[0], kos[1]], cle: cleDe(cle) ?? `${bonnes.length}` });
  }
  return bonnes;
}

// Celles de `lues` qui ne sont pas parmi les `connues`. Deux appareils racontent la même manche, chacun à son heure : elle ne
// compte qu'une fois.
export const inedites = (connues, lues) => lues.filter(({ cle }, i) => ![...connues, ...lues.slice(0, i)].some((m) => m.cle === cle));

// L'identité d'un salon, donnée par le serveur.
export const salonDe = (lu) => (/^[0-9a-f]{24}$/.test(lu) ? lu : null);
