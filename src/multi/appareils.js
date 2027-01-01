// Les appareils avec lesquels on joue à plusieurs : le clavier, chaque manette branchée et l'écran tactile.
// En solo, le jeu suit tout seul l'appareil dont on se sert (input/manettes.js). Ici chacun prend le sien, et lui seul le
// commande. Aucun n'est lié à une personne : au combat suivant, quelqu'un d'autre peut le prendre.
import { CommandesJoueur } from '../input/commandes.js';
import { Manette } from '../input/manette.js';
import { manettes } from '../input/manettes.js';
import { REPOS_STICK, TOUCHES } from '../ui/navigation.js';

export const CLAVIER = 'clavier';
export const ECRAN = 'ecran';

const BOUTONS = { 0: 'valider', 1: 'retour', 4: 'precedente', 5: 'suivante', 9: 'pause', 12: 'haut', 13: 'bas', 14: 'gauche', 15: 'droite' };
const PAS = 0.55; // stick poussé jusque-là : un pas de ce côté
const JUMELLES = 90; // ms : une seule manette, annoncée deux fois (Steam…), appuie deux fois au même instant

const MUET = { tenue: () => false, appuyee: () => false, vider() {} }; // le clavier de qui n'en a pas

// Une manette précise, quelle que soit celle dont on vient de se servir.
class ManetteDe extends Manette {
  constructor(reglages, source) {
    super(reglages);
    this.source = source;
  }

  trouver() {
    return this.source() ?? null;
  }
}

// Ce que demande une manette dans un écran à plusieurs : des commandes tenues, et une direction pour la main.
function gestesDe({ buttons, axes: [x = 0, y = 0] }) {
  const tenus = new Set(Object.keys(BOUTONS).filter((i) => buttons[i]?.pressed).map((i) => BOUTONS[i]));
  const force = Math.hypot(x, y);
  const elan = force > REPOS_STICK ? Math.min(1, (force - REPOS_STICK) / (1 - REPOS_STICK)) / force : 0;
  const croix = (plus, moins) => tenus.has(plus) - tenus.has(moins);
  const dx = x * elan + croix('droite', 'gauche');
  const dy = y * elan + croix('bas', 'haut');
  if (x < -PAS) tenus.add('gauche');
  if (x > PAS) tenus.add('droite');
  if (y < -PAS) tenus.add('haut');
  if (y > PAS) tenus.add('bas');
  return { tenus, dx, dy };
}

export class Appareils {
  // `tactile` : cet appareil se joue au doigt (téléphone ou tablette).
  constructor({ clavier, virtuelle = null, reglages, tactile = false }) {
    Object.assign(this, { clavier, virtuelle, reglages, tactile });
    this.etats = new Map(); // appareil → { tenus, neufs, dx, dy }
    this.valides = new Map(); // appareil → instant de son dernier ✕
    this.attente = new Map(); // appareil → instant d'un ✕ auquel on n'a pas encore répondu
    this.numeros = new Map(); // manette → le numéro qu'on lui donne à l'écran
  }

  get liste() {
    return [CLAVIER, ...(this.tactile ? [ECRAN] : []), ...manettes.liste.map((m) => m.suivi.cle)];
  }

  present(cle) {
    return this.liste.includes(cle);
  }

  // Combien de personnes peuvent se battre sur cet écran. Au doigt, une seule : la manette virtuelle prend toute la place.
  get places() {
    const pads = manettes.liste.length;
    return Math.min(2, this.tactile ? Math.max(1, pads) : 1 + pads);
  }

  // Le numéro d'une manette ne change pas tant qu'elle reste branchée ; une manette repartie rend le sien.
  nom(cle) {
    if (cle === CLAVIER) return 'Clavier';
    if (cle === ECRAN) return 'Écran tactile';
    if (!this.numeros.has(cle)) {
      const pris = [...this.numeros].filter(([autre]) => this.present(autre)).map(([, n]) => n);
      let n = 1;
      while (pris.includes(n)) n += 1;
      for (const [autre, m] of this.numeros) if (m === n) this.numeros.delete(autre);
      this.numeros.set(cle, n);
    }
    return `Manette ${this.numeros.get(cle)}`;
  }

  // Dans quel ordre les proposer à ceux qu'on appelle : les manettes, puis ce qui reste sous la main.
  proposer() {
    const sansNumero = manettes.liste.length + 1;
    const rang = (cle) => this.numeros.get(cle) ?? sansNumero;
    const pads = manettes.liste.map((m) => m.suivi.cle).sort((a, b) => rang(a) - rang(b));
    return [...pads, this.tactile ? ECRAN : CLAVIER];
  }

  // Celui dont on vient de se servir dans les menus.
  get dernier() {
    const entree = document.body.dataset.entree;
    if (entree === 'manette' && manettes.active) return manettes.active.suivi.cle;
    return entree === 'tactile' ? ECRAN : CLAVIER;
  }

  // À appeler à chaque image affichée d'un écran à plusieurs, une fois les manettes lues.
  lire(maintenant = performance.now()) {
    const vus = new Map(manettes.liste.map((m) => [m.suivi.cle, gestesDe(m)]));
    const commandes = (touches) => [...touches].map((c) => TOUCHES[c]).filter(Boolean);
    const tenus = new Set(commandes(this.clavier.enfoncees));
    vus.set(CLAVIER, {
      tenus,
      dx: tenus.has('droite') - tenus.has('gauche'),
      dy: tenus.has('bas') - tenus.has('haut'),
      brefs: commandes(this.clavier.appuis), // une touche déjà relâchée compte aussi
    });
    // L'écran vient de s'ouvrir : ce qui est enfoncé ne s'adressait pas à lui.
    const ouverture = !this.etats.size;
    for (const [cle, etat] of vus) {
      const avant = this.etats.get(cle);
      etat.neufs = new Set(avant && [...etat.tenus].filter((c) => !avant.tenus.has(c)).concat(etat.brefs ?? []));
      // Certains navigateurs ne montrent une manette qu'à son premier appui : c'est peut-être quelqu'un qui arrive.
      if (!avant && !ouverture && etat.tenus.has('valider')) etat.neufs.add('valider');
      if (!etat.neufs.has('valider')) continue;
      this.valides.set(cle, maintenant);
      this.attente.set(cle, maintenant);
    }
    this.etats = vus;
    for (const cle of this.attente.keys()) if (!vus.has(cle)) this.attente.delete(cle);
    return this;
  }

  // Oublie ce qui est enfoncé : l'écran vient de s'ouvrir, un bouton encore tenu n'y vaut rien.
  oublier() {
    this.etats.clear();
    this.attente.clear();
  }

  // Les appareils libres où l'on vient d'appuyer sur ✕. `pris` : ceux qui ont déjà leur joueur.
  demandes(pris, maintenant = performance.now()) {
    const prefere = (cle) => (pris.includes(cle) ? 2 : cle === manettes.active?.suivi.cle ? 1 : 0);
    const acceptees = [];
    for (const [cle, instant] of this.attente) {
      if (pris.includes(cle)) this.attente.delete(cle);
      if (pris.includes(cle) || (cle !== CLAVIER && maintenant - instant < JUMELLES)) continue; // on laisse à sa jumelle le temps d'appuyer
      this.attente.delete(cle);
      const jumelle = cle !== CLAVIER && [...this.valides].some(([autre, quand]) => autre !== cle && autre !== CLAVIER
        && Math.abs(quand - instant) < JUMELLES && (acceptees.includes(autre) || prefere(autre) > prefere(cle)));
      if (!jumelle) acceptees.push(cle);
    }
    return acceptees;
  }

  // Les commandes de combat de qui joue avec cet appareil, et rien qu'avec lui.
  commandes(cle) {
    const source = cle === ECRAN ? () => this.virtuelle?.lire() : () => manettes.liste.find((m) => m.suivi.cle === cle);
    return new CommandesJoueur(cle === CLAVIER ? this.clavier : MUET, this.reglages, new ManetteDe(this.reglages, source));
  }
}
