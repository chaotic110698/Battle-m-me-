// Préférences du joueur, conservées dans le navigateur.
import { TOUCHES, MANETTE } from './data/config.js';
import { REGLES_PAR_DEFAUT } from './data/regles.js';

const CLE = 'battle-meme-reglages';

export const ACTIONS = [
  { id: 'gauche', nom: 'Aller à gauche' },
  { id: 'droite', nom: 'Aller à droite' },
  { id: 'bas', nom: 'Descendre' },
  { id: 'saut', nom: 'Sauter' },
  { id: 'rapide', nom: 'Coup rapide' },
  { id: 'puissante', nom: 'Coup puissant' },
  { id: 'reinitialiser', nom: 'Replacer le mannequin' },
];
// Échap et Start ouvrent toujours la pause : on ne peut pas les attribuer.
export const TOUCHES_RESERVEES = [
  'Escape', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight',
];
export const BOUTONS_RESERVES = [9];

const copie = (v) => JSON.parse(JSON.stringify(v));

export function reglagesParDefaut() {
  return {
    clavier: copie({ ...TOUCHES.joueur1, reinitialiser: TOUCHES.generales.reinitialiser }),
    manette: Object.fromEntries(ACTIONS.map(({ id }) => [id, [...MANETTE[id]]])),
    zoneMorte: MANETTE.zoneMorte,
    sautStick: false,
    aide: true,
    secousse: 1,
    regles: { ...REGLES_PAR_DEFAUT },
    arene: 'trois',
  };
}

// Ignore tout ce qui n'a pas la forme attendue (ancienne version, stockage modifié).
function fusionner(defaut, lu) {
  if (Array.isArray(defaut)) {
    return Array.isArray(lu) && lu.every((v) => ['string', 'number'].includes(typeof v)) ? lu : defaut;
  }
  if (defaut && typeof defaut === 'object') {
    return Object.fromEntries(Object.entries(defaut).map(([k, v]) => [k, fusionner(v, lu?.[k])]));
  }
  return typeof lu === typeof defaut ? lu : defaut;
}

export function chargerReglages(stockage = globalThis.localStorage) {
  try {
    return fusionner(reglagesParDefaut(), JSON.parse(stockage.getItem(CLE)));
  } catch {
    return reglagesParDefaut();
  }
}

export function sauverReglages(reglages, stockage = globalThis.localStorage) {
  try {
    stockage.setItem(CLE, JSON.stringify(reglages));
  } catch {
    // Stockage indisponible (navigation privée) : les réglages durent le temps de la page.
  }
}

// Attribue `valeur` à l'action. Si elle servait ailleurs, les deux actions échangent.
export function attribuer(table, action, valeur) {
  const anciennes = table[action];
  for (const autre of Object.keys(table)) {
    if (autre === action || !table[autre].includes(valeur)) continue;
    table[autre] = table[autre].filter((v) => v !== valeur);
    if (!table[autre].length) table[autre] = anciennes.filter((v) => v !== valeur).slice(0, 1);
  }
  table[action] = [valeur];
}
