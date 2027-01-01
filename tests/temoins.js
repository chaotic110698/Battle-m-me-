// Combats témoins : des combats solo entiers, rejoués à l'identique (mêmes graines, mêmes appuis), réduits à des empreintes.
// `temoins.json` garde celles de la dernière version validée ; `temoins.test.js` les compare à ce que donne le code actuel.
// Le jeu à un joueur ne doit pas bouger d'un cheveu quand on touche à autre chose. Après un changement de jouabilité
// voulu (et seulement là), on enregistre de nouveaux témoins : node tests/temoins.js --enregistrer
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Bot } from '../src/ia/bot.js';
import { Manette } from '../src/input/manette.js';
import { Clavier } from '../src/input/clavier.js';
import { CommandesJoueur } from '../src/input/commandes.js';
import { SystemeCommandes } from '../src/commandes/systeme.js';
import { capacitesDe } from '../src/commandes/capacites.js';
import { intentionsMannequin } from '../src/sim/mannequin.js';
import { Monde } from '../src/sim/monde.js';
import { ARENES } from '../src/data/arena.js';
import { BOTS, bot } from '../src/data/bots.js';
import { personnage } from '../src/data/personnages.js';
import { reglagesParDefaut } from '../src/reglages.js';

const FICHIER = new URL('./temoins.json', import.meta.url);
const TRANCHE = 150; // images résumées par une empreinte : la première qui diffère dit quand le combat a changé
export const IDS = ['stickman', 'boxeur', 'epeiste', 'gigachad', 'hawking', 'tesla', 'einstein'];

// Hasard reproductible, indépendant de celui du bot.
export function tirage(graine) {
  let n = graine >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

// Empreinte de tout ce qui se voit d'un combat. Arrondie au millionième : seul un vrai changement compte.
class Empreinte {
  constructor() {
    this.n = 0x811c9dc5;
    this.liste = [];
    this.images = 0;
  }

  noter(valeur) {
    const texte = typeof valeur === 'number' ? String(Math.round(valeur * 1e6)) : String(valeur);
    for (let i = 0; i < texte.length; i += 1) this.n = Math.imul(this.n ^ texte.charCodeAt(i), 0x01000193) >>> 0;
    this.n = Math.imul(this.n ^ 0x1f, 0x01000193) >>> 0;
  }

  image(monde, evenements) {
    for (const c of monde.combattants) {
      for (const v of [c.x, c.y, c.vx, c.vy, c.sens, c.etat, c.imageEtat, c.pourcentage, c.pvRestants, c.vies, c.kos, c.chutes, c.jauge, c.jaugeFinale, c.bouclier, c.sautsRestants]) this.noter(v);
      this.noter(c.action ? `${c.action.coup.nom} ${c.action.image} ${c.action.charge}` : '-');
    }
    for (const t of monde.projectiles) for (const v of [t.x, t.y]) this.noter(v);
    this.noter(monde.zones.length);
    for (const e of evenements) this.noter(`${e.type} ${e.id ?? ''}`);
    this.images += 1;
    if (this.images % TRANCHE === 0) this.liste.push(this.n.toString(16));
  }

  get resume() {
    return [...this.liste, `${this.images} ${this.n.toString(16)}`].join(' ');
  }
}

const participants = (ids) => ids.map((id) => ({ nom: id, moveset: personnage(id).moveset }));

// Deux bots l'un contre l'autre : la simulation et l'intelligence du bot.
function entreBots(ids, arene, niveaux, regles, graine, images, voir) {
  const monde = new Monde(arene, participants(ids), regles);
  const bots = niveaux.map((n, i) => new Bot(n, graine + i));
  const empreinte = new Empreinte();
  for (let t = 0; t < images && !monde.resultat; t += 1) {
    const [a, b] = monde.combattants;
    const evenements = monde.avancer([bots[0].intentions(a, b, monde), bots[1].intentions(b, a, monde)]);
    empreinte.image(monde, evenements);
    voir?.(monde, evenements);
  }
  return empreinte.resume;
}

// Un joueur aux gestes tirés au sort : { boutons, gauche, droit }, tenus quelques images. De temps en temps, il fait ce que
// ferait un vrai joueur : marteler ○, saisir puis projeter, se débattre, foncer puis frapper, charger un smash.
const R = { saut: 2, rapide: 1, speciale: 0, puissante: 5, saisie: 4, bouclier: 7 };
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SUITES = [
  (hasard) => Array.from({ length: 14 }, (_, i) => [2 + (i % 2) * (1 + Math.floor(hasard() * 5)), i % 2 ? {} : { boutons: [R.rapide] }]),
  (hasard) => [[3, { boutons: [R.saisie] }], [9 + Math.floor(hasard() * 20), {}], [3, { boutons: [R.rapide] }], [16, {}], [4, { droit: DIRECTIONS[Math.floor(hasard() * 4)] }], [10, {}]],
  () => Array.from({ length: 12 }, (_, i) => [4, { gauche: [i % 2 ? 1 : -1, 0] }]),
  (hasard) => { const x = hasard() < 0.5 ? -1 : 1; return [[14, { gauche: [x, 0] }], [3, { gauche: [x, 0], boutons: [R.rapide] }], [20, {}]]; },
  (hasard) => { const droit = DIRECTIONS[Math.floor(hasard() * 4)]; return [[10 + Math.floor(hasard() * 95), { droit }], [12, {}]]; },
  (hasard) => { const gauche = DIRECTIONS[Math.floor(hasard() * 4)]; return [[2, { boutons: [R.bouclier] }], [3, { boutons: [R.bouclier], gauche }], [18, {}]]; },
  (hasard) => [[8, { boutons: [R.saut] }], [6, {}], [3, { boutons: [R.saut] }], [4, {}], [2, { boutons: [R.bouclier], gauche: DIRECTIONS[Math.floor(hasard() * 4)] }], [22, { gauche: [0, -1] }]],
];
export function gestes(hasard) {
  let reste = 0;
  let geste = {};
  let suite = [];
  const complet = ({ boutons = [], gauche = [0, 0], droit = [0, 0] }) => ({ boutons, gauche, droit });
  return () => {
    if ((reste -= 1) > 0) return geste;
    if (!suite.length && hasard() < 0.16) suite = SUITES[Math.floor(hasard() * SUITES.length)](hasard);
    if (suite.length) {
      const [duree, contenu] = suite.shift();
      reste = duree;
      geste = complet(contenu);
      return geste;
    }
    reste = 2 + Math.floor(hasard() * 16);
    const stick = (part) => {
      if (hasard() > part) return [0, 0];
      const angle = Math.floor(hasard() * 8) * (Math.PI / 4);
      const force = hasard() < 0.7 ? 1 : 0.5;
      return [Math.cos(angle) * force, Math.sin(angle) * force];
    };
    const boutons = [];
    if (hasard() < 0.6) boutons.push([2, 1, 1, 0, 0, 5, 4, 7, 10][Math.floor(hasard() * 9)]);
    if (hasard() < 0.12) boutons.push([2, 3, 1, 6][Math.floor(hasard() * 4)]);
    geste = complet({ boutons, gauche: stick(0.75), droit: stick(0.12) });
    return geste;
  };
}

// La même chaîne que dans une partie : manette ou clavier, intentions, reconnaissance des commandes, puis l'adversaire :
// un bot, ou le mannequin de l'entraînement (`comportement`).
function seul(ids, arene, regles, graine, images, voir, { auClavier = false, comportement = null, niveau = 'normal' } = {}) {
  const reglages = reglagesParDefaut();
  const cible = new EventTarget();
  const clavier = new Clavier(cible);
  const manette = new Manette(reglages);
  const commandes = new CommandesJoueur(clavier, reglages, manette);
  const systeme = new SystemeCommandes();
  const monde = new Monde(arene, participants(ids), regles);
  systeme.capacites = capacitesDe(monde.combattants[0].moveset);
  const adversaire = new Bot(bot(niveau), graine);
  const geste = gestes(tirage(graine));
  const pad = { id: 'DualSense', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false })) };
  const origine = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => (auClavier ? [] : [pad]) } });
  const empreinte = new Empreinte();
  const touches = reglages.clavier;
  const parBouton = { 0: 'speciale', 1: 'rapide', 2: 'saut', 3: 'saut2', 4: 'saisie', 5: 'puissante', 6: 'bouclier', 7: 'bouclier', 10: 'sprint' };
  let tenues = new Set();
  try {
    for (let t = 0; t < images && !monde.resultat; t += 1) {
      const { boutons, gauche, droit } = geste();
      if (auClavier) {
        const voulues = new Set(boutons.map((b) => touches[parBouton[b]][0]));
        const axe = ([x, y], [moins, plus, bas, haut]) => {
          if (Math.abs(x) > 0.3) voulues.add(touches[x > 0 ? plus : moins][0]);
          if (Math.abs(y) > 0.3) voulues.add(touches[y > 0 ? haut : bas][0]);
        };
        axe(gauche, ['gauche', 'droite', 'bas', 'haut']);
        axe(droit, ['smashGauche', 'smashDroite', 'smashBas', 'smashHaut']);
        for (const code of tenues) if (!voulues.has(code)) cible.dispatchEvent(Object.assign(new Event('keyup'), { code }));
        for (const code of voulues) if (!tenues.has(code)) cible.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code }));
        tenues = voulues;
      } else {
        pad.axes = [gauche[0], -gauche[1], droit[0], -droit[1]];
        pad.buttons.forEach((b, i) => { b.pressed = boutons.includes(i); });
      }
      manette.lire();
      const [moi, lui] = monde.combattants;
      const intentions = [commandes.intentions()];
      systeme.appliquer(systeme.analyser(commandes.brut(), moi, arene, [lui]), intentions[0]);
      intentions[1] = comportement ? intentionsMannequin(comportement, lui, moi, t + 1) : adversaire.intentions(lui, moi, monde);
      const evenements = monde.avancer(intentions);
      empreinte.image(monde, evenements);
      voir?.(monde, evenements);
      clavier.vider();
      manette.vider();
    }
  } finally {
    Object.defineProperty(globalThis, 'navigator', origine);
  }
  return empreinte.resume;
}

const REGLES = [
  { mode: 'vies', vies: 3, jaugeFinale: true },
  { mode: 'pv', pv: 150, jaugeFinale: true },
  { mode: 'temps', duree: 40, jaugeFinale: true },
  { mode: 'vies', vies: 1, degatsDepart: 300 },
  { mode: 'vies', vies: 3, gravite: 0.75, ratio: 1.2, jaugeFinale: true },
];

// Tous les combats témoins : { nom, ids, jouer }. `jouer(voir)` rejoue le combat et renvoie son empreinte ;
// `voir(monde, evenements)`, facultatif, est appelé à chaque image.
export function combats() {
  const liste = [];
  IDS.forEach((a, i) => IDS.forEach((b, j) => {
    const n = i * IDS.length + j;
    const arene = ARENES[n % ARENES.length];
    liste.push({
      nom: `bots ${a} ${b}`, ids: [a, b],
      jouer: (voir) => entreBots([a, b], arene, [BOTS[(n + 3) % BOTS.length], BOTS[(n * 3 + 4) % BOTS.length]], REGLES[n % REGLES.length], 1000 + n * 7, 900, voir),
    });
  }));
  const ENTRAINEMENT = ['saisie', 'riposte', 'bouclier', 'immobile'];
  IDS.forEach((a, i) => {
    const arene = ARENES[(i + 1) % ARENES.length];
    const face = (pas) => IDS[(i * pas + 1) % IDS.length];
    const ajouter = (nom, b, jouer) => liste.push({ nom: `${nom} ${a} ${b}`, ids: [a, b], jouer: (voir) => jouer([a, b], voir) });
    ajouter('manette', face(2), (ids, voir) => seul(ids, arene, REGLES[0], 500 + i, 2400, voir));
    ajouter('manette difficile', face(3), (ids, voir) => seul(ids, arene, REGLES[4], 700 + i, 2400, voir, { niveau: 'expert' }));
    ajouter('clavier', face(4), (ids, voir) => seul(ids, arene, REGLES[0], 900 + i, 1800, voir, { auClavier: true }));
    for (const [k, comportement] of ENTRAINEMENT.entries()) ajouter(comportement, face(k + 1), (ids, voir) => seul(ids, ARENES[(i + k) % ARENES.length], { mode: 'entrainement', jaugeFinale: true }, 1300 + i * 4 + k, 1500, voir, { comportement }));
  });
  return liste;
}

export const enregistres = () => JSON.parse(readFileSync(FICHIER, 'utf8'));

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--enregistrer')) {
  let anciens = {};
  try { anciens = enregistres(); } catch { /* premier enregistrement */ }
  const nouveaux = Object.fromEntries(combats().map(({ nom, jouer }) => [nom, jouer()]));
  const changes = Object.keys(nouveaux).filter((nom) => anciens[nom] !== nouveaux[nom]);
  writeFileSync(FICHIER, `${JSON.stringify(nouveaux, null, 1)}\n`);
  console.log(`${Object.keys(nouveaux).length} combats témoins, dont ${changes.length} changés :\n${changes.join('\n')}`);
}
