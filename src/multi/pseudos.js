// Pseudos : ce qu'on peut écrire, et ceux qu'on a déjà vus sur cet appareil.
import { ecrire, lire } from './memoire.js';

export const LONGUEUR = 12;
const CLE = 'battle-meme-pseudos';
const RETENUS = 24;
const PERMIS = /[\p{L}\p{N} '’._!-]/u;

export const permis = (texte) => [...String(texte)].filter((c) => PERMIS.test(c)).join('');

// Une frappe en cours : ce qui n'est pas permis disparaît, le reste est coupé à la bonne longueur.
export const propre = (texte) => [...permis(texte).replace(/\s+/g, ' ').trimStart()].slice(0, LONGUEUR).join('');

// « LÉA » ou « léa » devient « Léa » ; « McFly » reste tel quel.
export function joli(texte) {
  const net = propre(texte).trim();
  const uni = net === net.toLowerCase() || net === net.toUpperCase();
  return uni ? net.toLowerCase().replace(/(^|[ '’.-])(\p{L})/gu, (_, avant, lettre) => avant + lettre.toUpperCase()) : net;
}

const nu = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export const pareils = (a, b) => nu(a) === nu(b);

// Les plus récents d'abord.
export function connus() {
  const lus = lire(CLE);
  return Array.isArray(lus) ? lus.filter((p) => typeof p === 'string').map(joli).filter(Boolean).slice(0, RETENUS) : [];
}

export function retenir(pseudos) {
  ecrire(CLE, [...pseudos, ...connus().filter((c) => !pseudos.some((p) => pareils(p, c)))].slice(0, RETENUS));
}

export const oublier = () => ecrire(CLE, null);
