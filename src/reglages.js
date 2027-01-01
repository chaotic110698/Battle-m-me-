// Préférences du joueur, conservées dans le navigateur.
import { TOUCHES, MANETTE } from './data/config.js';
import { REGLES_PAR_DEFAUT } from './data/regles.js';
import { NIVEAU_PAR_DEFAUT } from './data/bots.js';
import { TEINTES } from './data/teintes.js';
import { ecrireTexte, lireTexte } from './stockage.js';

const CLE = 'reglages'; // voir stockage.js

export const ACTIONS = [
  { id: 'gauche', nom: 'Aller à gauche' },
  { id: 'droite', nom: 'Aller à droite' },
  { id: 'haut', nom: 'Viser en haut' },
  { id: 'bas', nom: 'Viser en bas, descendre' },
  { id: 'saut', nom: 'Sauter' },
  { id: 'saut2', nom: 'Sauter (2e bouton)' },
  { id: 'rapide', nom: 'Attaque normale' },
  { id: 'speciale', nom: 'Attaque spéciale' },
  { id: 'puissante', nom: 'Pieds ou coup appuyé' },
  { id: 'bouclier', nom: 'Bouclier' },
  { id: 'saisie', nom: 'Saisir' },
  { id: 'sprint', nom: 'Sprinter' },
  { id: 'marcher', nom: 'Marcher, incliner à peine', clavierSeul: true },
  { id: 'smashGauche', nom: 'Smash à gauche', clavierSeul: true },
  { id: 'smashDroite', nom: 'Smash à droite', clavierSeul: true },
  { id: 'smashHaut', nom: 'Smash en haut', clavierSeul: true },
  { id: 'smashBas', nom: 'Smash en bas', clavierSeul: true },
  { id: 'reinitialiser', nom: 'Replacer l’adversaire' },
];
export const ACTIONS_MANETTE = ACTIONS.filter((a) => !a.clavierSeul);
// Échap et Start ouvrent toujours la pause : on ne peut pas les attribuer.
export const TOUCHES_RESERVEES = [
  'Escape', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight',
];
export const BOUTONS_RESERVES = [9];

const copie = (v) => JSON.parse(JSON.stringify(v));

// Pour chaque personnage, la teinte à reprendre (src/data/teintes.js).
const teintes = (n) => Object.fromEntries(Object.keys(TEINTES).map((id) => [id, n]));

export function reglagesParDefaut() {
  return {
    clavier: copie({ ...TOUCHES.joueur1, reinitialiser: TOUCHES.generales.reinitialiser }),
    manette: Object.fromEntries(ACTIONS_MANETTE.map(({ id }) => [id, [...MANETTE[id]]])),
    zoneMorte: MANETTE.zoneMorte,
    sautStick: false,
    dispositionManette: 2, // version des boutons par défaut, voir chargerReglages
    styleManette: 'auto', // noms et couleurs des boutons : voir data/manettes.js
    manetteVirtuelle: false,
    styleVirtuelle: 'auto',
    debug: false,
    techniquesAvancees: true,
    seuilDash: 0.8,
    buffer: 6,
    aide: true,
    secousse: 1,
    qualite: 'auto',
    sons: 1,
    personnages: { joueur: 'stickman', adversaire: 'boxeur' },
    teintes: { joueur: teintes(0), adversaire: teintes(0), mannequin: teintes(1) },
    bot: NIVEAU_PAR_DEFAUT,
    regles: { ...REGLES_PAR_DEFAUT },
    arene: 'trois',
    // Les derniers choix faits à deux : ceux du solo n'en bougent pas.
    duel: { personnages: { joueur: 'stickman', adversaire: 'boxeur' }, teintes: { joueur: teintes(0), adversaire: teintes(0) }, regles: { ...REGLES_PAR_DEFAUT }, speciales: false },
    tournoi: { formule: 'tableau', manches: 1, petiteFinale: true, arene: 'hasard' },
  };
}

// Les boutons dont le rôle a changé dans la disposition par défaut, tels qu'ils étaient avant.
const ANCIENS_BOUTONS = { saut: 0, saut2: 1, rapide: 2, speciale: 3, puissante: 4, saisie: 5 };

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
    const lu = JSON.parse(lireTexte(stockage, CLE));
    // Nouvelle disposition PS5 : les boutons d'une ancienne version entreraient en conflit.
    if (lu?.manette && !lu.manette.speciale) delete lu.manette;
    // Les boutons par défaut ont changé : qui avait gardé les anciens reçoit les nouveaux, qui a choisi les siens les garde.
    if (lu?.manette && lu.dispositionManette === undefined && Object.entries(ANCIENS_BOUTONS).every(([action, i]) => String(lu.manette[action]) === String(i))) {
      for (const action of Object.keys(ANCIENS_BOUTONS)) lu.manette[action] = [...MANETTE[action]];
    }
    const reglages = fusionner(reglagesParDefaut(), lu);
    // Une nouvelle commande par défaut ne doit pas voler une touche ou un bouton déjà choisi.
    for (const appareil of ['clavier', 'manette']) {
      for (const action of ['speciale', 'saut2', 'marcher', 'sprint']) {
        if (!lu?.[appareil] || lu[appareil][action] || !reglages[appareil][action]) continue;
        const prises = Object.values(lu[appareil]).flat();
        reglages[appareil][action] = reglages[appareil][action].filter((c) => !prises.includes(c));
      }
    }
    // Réglages d'avant « viser en haut » : Z servait à sauter, il faut le libérer.
    if (lu?.clavier && !lu.clavier.haut) {
      const saut = reglages.clavier.saut.filter((c) => !reglages.clavier.haut.includes(c));
      reglages.clavier.saut = saut.length ? saut : ['Space'];
    }
    return reglages;
  } catch {
    return reglagesParDefaut();
  }
}

export function sauverReglages(reglages, stockage = globalThis.localStorage) {
  try {
    ecrireTexte(stockage, CLE, JSON.stringify(reglages));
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
