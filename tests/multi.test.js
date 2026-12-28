// À plusieurs : chacun son appareil, lui seul le commande, et aucun des deux camps n'est avantagé.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { capacitesDe } from '../src/commandes/capacites.js';
import { SystemeCommandes } from '../src/commandes/systeme.js';
import { ARENES } from '../src/data/arena.js';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { REGLES_PAR_DEFAUT } from '../src/data/regles.js';
import { NOMBRE_TEINTES } from '../src/data/teintes.js';
import { manettes } from '../src/input/manettes.js';
import { Appareils, CLAVIER, ECRAN } from '../src/multi/appareils.js';
import { reglagesParDefaut } from '../src/reglages.js';
import { Monde } from '../src/sim/monde.js';
import { camps } from '../src/ui/camps.js';
import { gestes, tirage } from './temoins.js';

const PAUSE = 1000; // ms entre deux gestes
let pads;
let temps = 0;

const pad = (index, id = 'DualSense') => ({ id, index, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
const cle = (i) => `${i} ${pads[i].id}`;
const tenir = (i, ...boutons) => pads[i].buttons.forEach((b, k) => { b.pressed = boutons.includes(k); b.value = Number(b.pressed); });

// Un clavier où l'on tient des touches ; `tape` : enfoncée et relâchée entre deux images.
const clavier = () => ({ enfoncees: new Set(), appuis: new Set(), tenue(codes) { return codes.some((c) => this.enfoncees.has(c)); }, appuyee(codes) { return codes.some((c) => this.appuis.has(c)); }, vider() { this.appuis.clear(); } });

const lire = (appareils, avance = 16) => {
  temps += avance;
  manettes.lire(temps);
  appareils.lire(temps);
  appareils.clavier.vider(); // la boucle du jeu l'oublie à chaque image
  return appareils;
};
const nouveaux = (reste = {}) => new Appareils({ clavier: clavier(), reglages: reglagesParDefaut(), ...reste });
// Qui demande à jouer pendant les prochaines images ?
const demandes = (appareils, pris = [], images = 12) => {
  const venus = [];
  for (let i = 0; i < images; i += 1) venus.push(...lire(appareils).demandes(pris, temps));
  return venus;
};

beforeEach(() => {
  pads = [pad(0), pad(1), pad(2)];
  temps += PAUSE;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads } });
});

test('chaque manette ne commande que son joueur, et le clavier que le sien', () => {
  const appareils = nouveaux();
  lire(appareils);
  const [a, b, c] = [appareils.commandes(cle(0)), appareils.commandes(cle(1)), appareils.commandes(CLAVIER)];
  const images = () => { lire(appareils); for (const { manette } of [a, b, c]) manette.lire(); };
  images();
  pads[1].axes[0] = 1;
  tenir(1, 0);
  images();
  assert.deepEqual([a, b, c].map((x) => x.intentions().axeX), [0, 1, 0]);
  assert.deepEqual([a, b, c].map((x) => x.intentions().saut), [false, true, false]);
  assert.deepEqual([a, b, c].map((x) => x.brut().boutons.has('saut')), [false, true, false]);
  appareils.clavier.enfoncees.add('KeyA');
  assert.deepEqual([a, b, c].map((x) => x.intentions().axeX), [0, 1, -1], 'le clavier ne pousse que le sien');
  // La manette dont on se sert dans les menus change : cela ne regarde pas le combat.
  tenir(1);
  pads[1].axes[0] = 0;
  images();
  temps += PAUSE;
  tenir(2, 2);
  images();
  assert.equal(manettes.active.suivi.cle, cle(2));
  assert.deepEqual([a, b].map((x) => x.intentions().rapide), [false, false]);
});

test('une manette débranchée ne fait plus rien, et reprend sa place en revenant', () => {
  const appareils = nouveaux();
  lire(appareils);
  const commandes = appareils.commandes(cle(1));
  pads[1].axes[0] = 1;
  lire(appareils);
  commandes.manette.lire();
  assert.equal(commandes.intentions().axeX, 1);
  const partie = pads[1];
  pads[1] = null;
  lire(appareils);
  commandes.manette.lire();
  assert.equal(commandes.intentions().axeX, 0);
  assert.equal(appareils.present('1 DualSense'), false);
  pads[1] = partie;
  lire(appareils);
  commandes.manette.lire();
  assert.equal(commandes.intentions().axeX, 1);
  assert.equal(appareils.present('1 DualSense'), true);
});

test('le numéro d’une manette ne bouge pas tant qu’elle est branchée', () => {
  const appareils = nouveaux();
  lire(appareils);
  assert.deepEqual([2, 0, 1].map((i) => appareils.nom(cle(i))), ['Manette 1', 'Manette 2', 'Manette 3']);
  pads[0] = null;
  lire(appareils);
  assert.equal(appareils.nom(cle(1)), 'Manette 3', 'les autres gardent le leur');
  pads.push(pad(3, 'Xbox'));
  lire(appareils);
  assert.equal(appareils.nom(cle(3)), 'Manette 2', 'une nouvelle prend le numéro rendu');
  assert.deepEqual([CLAVIER, ECRAN].map((c) => appareils.nom(c)), ['Clavier', 'Écran tactile']);
  assert.deepEqual(appareils.proposer(), [cle(2), cle(3), cle(1), CLAVIER], 'dans l’ordre des numéros');
});

test('✕ sur un appareil libre demande une place, une seule fois', () => {
  const appareils = nouveaux();
  lire(appareils);
  tenir(1, 0);
  assert.deepEqual(demandes(appareils, [cle(0)]), [cle(1)]);
  assert.deepEqual(demandes(appareils, [cle(0)]), [], 'encore tenu, ce n’est pas un nouvel appui');
  tenir(1);
  lire(appareils);
  tenir(1, 0);
  assert.deepEqual(demandes(appareils, [cle(0), cle(1)]), [], 'il a déjà sa place');
  appareils.clavier.appuis.add('Enter');
  assert.deepEqual(demandes(appareils, [cle(0)]), [CLAVIER], 'même très brève, une touche compte');
});

test('ce qui était enfoncé à l’ouverture de l’écran ne vaut rien', () => {
  const appareils = nouveaux();
  lire(appareils);
  appareils.oublier();
  tenir(0, 0);
  appareils.clavier.appuis.add('Enter');
  appareils.clavier.enfoncees.add('Enter');
  lire(appareils);
  assert.deepEqual([cle(0), CLAVIER].map((c) => appareils.etats.get(c).neufs.size), [0, 0]);
  assert.deepEqual(demandes(appareils), []);
  // Une manette que le navigateur ne montre qu'à son premier appui : c'est quelqu'un qui arrive.
  pads.push(pad(3));
  tenir(3, 0);
  assert.deepEqual(demandes(appareils), [cle(3)]);
});

test('une manette annoncée deux fois ne prend pas deux places', () => {
  pads = [pad(0, 'DualSense'), pad(1, 'Manette virtuelle')];
  const appareils = nouveaux();
  lire(appareils);
  tenir(0, 0);
  lire(appareils); // l'autre annonce suit une image plus tard
  tenir(1, 0);
  assert.equal(demandes(appareils).length, 1);
  // Elle joue déjà sous l'un de ses deux noms : l'autre reste dehors.
  tenir(0); tenir(1);
  temps += PAUSE;
  lire(appareils);
  tenir(0, 0); tenir(1, 0);
  assert.deepEqual(demandes(appareils, [cle(0)]), []);
  // Deux vraies manettes, pressées l'une après l'autre : deux joueurs.
  tenir(0); tenir(1);
  temps += PAUSE;
  lire(appareils);
  tenir(0, 0);
  const venus = demandes(appareils, [], 8);
  tenir(1, 0);
  assert.deepEqual([...venus, ...demandes(appareils, venus)], [cle(0), cle(1)]);
});

// Un duel entre deux manettes, comme dans une partie. `suivre(i)` : les gestes de chacun, voir temoins.js.
function dueler(ids, arene, suivre, images, voir) {
  const appareils = nouveaux();
  lire(appareils);
  const monde = new Monde(arene, ids.map((id) => ({ nom: id, moveset: personnage(id).moveset })), { ...REGLES_PAR_DEFAUT, jaugeFinale: true });
  const joueurs = monde.combattants.map(({ moveset }, i) => {
    const systeme = new SystemeCommandes();
    systeme.capacites = capacitesDe(moveset);
    return { commandes: appareils.commandes(cle(i)), systeme, geste: suivre(i) };
  });
  for (let t = 0; t < images && !monde.resultat; t += 1) {
    joueurs.forEach(({ geste }, i) => {
      const { boutons, gauche, droit } = geste();
      tenir(i, ...boutons);
      pads[i].axes = [gauche[0], -gauche[1], droit[0], -droit[1]];
    });
    lire(appareils);
    const intentions = joueurs.map(({ commandes, systeme }, i) => {
      const [moi, autre] = [monde.combattants[i], monde.combattants[1 - i]];
      commandes.manette.lire();
      const voulues = commandes.intentions();
      return systeme.appliquer(systeme.analyser(commandes.brut(), moi, arene, [autre]), voulues);
    });
    const evenements = monde.avancer(intentions);
    joueurs.forEach(({ commandes }) => commandes.manette.vider());
    if (voir(monde, evenements) === false) break;
  }
  return monde;
}

for (const { id } of PERSONNAGES) {
  test(`${id} contre lui-même, gestes en miroir : tout reste symétrique`, () => {
    let vus = 0;
    for (const [n, arene] of ARENES.entries()) {
      const suivre = (i) => {
        const geste = gestes(tirage(7919 * (n + 1))); // les mêmes pour les deux
        const tourner = ([x, y]) => [i ? -x : x, y];
        return () => { const { boutons, gauche, droit } = geste(); return { boutons, gauche: tourner(gauche), droit: tourner(droit) }; };
      };
      dueler([id, id], arene, suivre, 900, ({ combattants: [a, b] }, evenements) => {
        vus += evenements.length;
        const vue = (c, cote) => [c.x * cote, c.y, c.pourcentage, c.jaugeFinale].map((v) => Math.round(v * 1e5) + 0).concat(c.sens * cote, c.etat, c.vies);
        assert.deepEqual(vue(b, -1), vue(a, 1));
      });
    }
    assert.ok(vus > 100, `trop peu d'action : ${vus}`);
  });
}

test('deux saisies à la même image se défont : chacun recule autant', () => {
  let images = 0;
  let recul = null;
  const saisir = () => { let t = 0; return () => ({ boutons: (t += 1) > 40 && t < 44 ? [5] : [], gauche: [0, 0], droit: [0, 0] }); };
  dueler(['boxeur', 'boxeur'], ARENES[0], saisir, 90, ({ combattants }, evenements) => {
    if ((images += 1) === 1) combattants.forEach((c, i) => c.placer({ x: i ? 0.5 : -0.5, y: 0, sens: i ? -1 : 1 }));
    if (evenements.some((e) => e.type === 'armure')) recul = combattants.map((c) => c.vx);
    for (const c of combattants) assert.equal(c.tenuPar, null, 'personne n’est tenu');
  });
  assert.ok(recul?.[0] < -1 && recul[1] === -recul[0], `les saisies devaient se croiser : ${recul}`);
});

test('à deux, chaque camp porte le nom de sa personne, et jamais la même teinte', () => {
  const duel = [{ nom: 'Léa', pseudo: 'Léa' }, { nom: 'Joueur 2', pseudo: null }];
  for (const { id } of PERSONNAGES) {
    for (let n = 0; n < NOMBRE_TEINTES; n += 1) {
      const [a, b] = camps({ joueur: id, adversaire: id, teintes: { joueur: n, adversaire: n }, duel }, REGLES_PAR_DEFAUT, 'normal');
      assert.notEqual(a.teinte, b.teinte);
      assert.deepEqual([a.nom, a.jeton, a.pseudo, b.nom, b.jeton, b.pseudo], ['Léa', 'J1', 'Léa', 'Joueur 2', 'J2', null]);
    }
  }
});

test('les choix faits à deux ne touchent pas à ceux du solo', () => {
  const reglages = reglagesParDefaut();
  assert.notEqual(reglages.duel.personnages, reglages.personnages);
  assert.notEqual(reglages.duel.regles, reglages.regles);
  assert.notEqual(reglages.duel.teintes.joueur, reglages.teintes?.joueur);
});
