// Manettes : quel que soit l'ordre donné par le navigateur, le jeu lit la même disposition PS5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Repos, STANDARD, devinerPlan, normaliser } from '../src/input/dispositions.js';
import { Manettes, manettes } from '../src/input/manettes.js';
import { Manette } from '../src/input/manette.js';
import { Assistant, ETAPES } from '../src/input/assistant.js';
import { CommandesJoueur } from '../src/input/commandes.js';
import { chargerReglages, reglagesParDefaut } from '../src/reglages.js';
import { STYLES, reconnaitre, stylesPour } from '../src/data/manettes.js';
import { icone, montrerStyles, nomBouton } from '../src/ui/libelles.js';
import { listeDesCoups } from '../src/ui/coups.js';
import { personnage } from '../src/data/personnages.js';

const pad = ({ id = 'DualSense Wireless Controller', mapping = '', index = 0, axes, boutons }) => ({
  id, mapping, index, connected: true, axes: [...axes], buttons: Array.from({ length: boutons }, () => ({ pressed: false, value: 0 })),
});

// La même DualSense, vue par différents navigateurs. `ordre` : où se trouvent ✕ ○ □ △ L1 R1 L2 R2 Create Options.
const VUES = {
  'rangée par le navigateur': {
    pad: () => pad({ mapping: 'standard', axes: [0, 0, 0, 0], boutons: 18 }), systeme: 'windows',
    ordre: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], droit: [2, 3], croix: (p, i, oui) => { p.buttons[12 + i].pressed = oui; },
  },
  'brute sous Windows': {
    pad: () => pad({ id: '054c-0ce6-Wireless Controller', axes: [0, 0, 0, -1, -1, 0], boutons: 19 }), systeme: 'windows',
    ordre: [1, 2, 0, 3, 4, 5, 6, 7, 8, 9], droit: [2, 5], croix: (p, i, oui) => { p.buttons[15 + i].pressed = oui; },
  },
  'brute sous Mac': {
    pad: () => pad({ id: '54c-ce6-DualSense Wireless Controller', axes: [0, 0, 0, 0, -1, -1], boutons: 19 }), systeme: 'mac',
    ordre: [1, 2, 0, 3, 4, 5, 6, 7, 8, 9], droit: [2, 3], croix: (p, i, oui) => { p.buttons[15 + i].pressed = oui; },
  },
  'brute sous Linux': {
    pad: () => pad({ id: '054c-0ce6-Sony Interactive Entertainment Wireless Controller', axes: [0, 0, -1, 0, 0, -1, 0, 0], boutons: 13 }), systeme: 'linux',
    ordre: [0, 1, 3, 2, 4, 5, 6, 7, 8, 9], droit: [3, 4], croix: (p, i, oui) => { p.axes[i < 2 ? 7 : 6] = oui ? (i % 2 ? 1 : -1) : 0; },
  },
  'croix sur un axe': {
    pad: () => pad({ id: 'Wireless Controller (Vendor: 054c Product: 09cc)', axes: [0, 0, 0, -1, -1, 0, 0, 0, 0, 9 / 7], boutons: 14 }), systeme: 'windows',
    ordre: [1, 2, 0, 3, 4, 5, 6, 7, 8, 9], droit: [2, 5], croix: (p, i, oui) => { p.axes[9] = oui ? [-1, 1 / 7, 5 / 7, -3 / 7][i] : 9 / 7; },
  },
};

for (const [nom, vue] of Object.entries(VUES)) {
  test(`manette ${nom} : boutons, sticks et croix au bon endroit`, () => {
    const p = vue.pad();
    const repos = new Repos();
    repos.noter(p.axes);
    const lue = () => normaliser(p, devinerPlan(p, repos, vue.systeme));
    const enfonces = () => lue().buttons.flatMap((b, i) => (b.pressed ? [i] : []));
    assert.deepEqual(enfonces(), [], 'rien au repos');
    assert.deepEqual(lue().axes.map((v) => v + 0), [0, 0, 0, 0], 'sticks au centre, gâchettes ignorées');
    vue.ordre.forEach((brut, i) => {
      p.buttons[brut].pressed = true;
      assert.deepEqual(enfonces(), [i], `bouton ${i}`);
      p.buttons[brut].pressed = false;
    });
    for (let i = 0; i < 4; i += 1) {
      vue.croix(p, i, true);
      assert.deepEqual(enfonces(), [12 + i], `croix ${i}`);
      vue.croix(p, i, false);
    }
    p.axes[0] = 0.8;
    p.axes[vue.droit[0]] = 1;
    p.axes[vue.droit[1]] = -0.7;
    assert.deepEqual(lue().axes.map((v) => v + 0), [0.8, 0, 1, -0.7]);
  });
}

test('un axe annoncé à 0 puis vu à -1 au repos est reconnu comme une gâchette', () => {
  const p = pad({ id: 'Manette inconnue', axes: [0, 0, 0, 0, 0, 0], boutons: 12 });
  const repos = new Repos();
  repos.noter(p.axes);
  assert.deepEqual(devinerPlan(p, repos, 'windows').axes, ['a0+', 'a1+', 'a2+', 'a5+']);
  p.axes[5] = -1;
  for (let i = 0; i < 160; i += 1) repos.noter(p.axes);
  assert.deepEqual(devinerPlan(p, repos, 'windows').axes, ['a0+', 'a1+', 'a2+', 'a3+']);
  // Un stick gardé poussé un moment reste un stick.
  p.axes[3] = -1;
  for (let i = 0; i < 100; i += 1) repos.noter(p.axes);
  assert.equal(repos.genre(3), 'stick');
});

// Fait croire au navigateur que ces manettes sont branchées.
function brancher(liste, action) {
  const origine = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => liste } });
  try {
    return action();
  } finally {
    Object.defineProperty(globalThis, 'navigator', origine);
  }
}

test('une manette fantôme en tête de liste n’empêche pas de jouer avec la vraie', () => {
  const fantome = pad({ id: 'Manette virtuelle', mapping: 'standard', axes: [0, 0, 0, 0], boutons: 17 });
  const vraie = pad({ id: '054c-0ce6-Wireless Controller', index: 1, axes: [0, 0, 0, -1, -1, 0], boutons: 19 });
  brancher([fantome, vraie], () => {
    const reglages = reglagesParDefaut();
    const manette = new Manette(reglages);
    const commandes = new CommandesJoueur({ tenue: () => false, appuyee: () => false }, reglages, manette);
    manette.lire();
    vraie.axes[0] = 1;
    manette.lire();
    assert.equal(manette.nom, vraie.id);
    assert.equal(commandes.intentions().axeX, 1);
    assert.equal(commandes.intentions().smashAppui, null, 'une gâchette au repos ne vaut pas un smash');
    manette.vider();
    vraie.axes[0] = 0;
    vraie.buttons[0].pressed = true;
    manette.lire();
    assert.equal(commandes.intentions().saut, true, '□ fait sauter');
  });
});

test('la même manette annoncée deux fois : on garde celle dont l’ordre est certain', () => {
  const brute = pad({ id: '054c-0ce6-Wireless Controller', axes: [0, 0, 0, -1, -1, 0], boutons: 19 });
  const rangee = pad({ id: 'Xbox 360 Controller', mapping: 'standard', index: 1, axes: [0, 0, 0, 0], boutons: 17 });
  const m = new Manettes(null);
  brancher([brute, rangee], () => {
    m.lire(0);
    brute.buttons[1].pressed = true;
    m.lire(1000);
    rangee.buttons[0].pressed = true;
    m.lire(1016);
    assert.equal(m.active.id, rangee.id);
    for (const p of [brute, rangee]) p.buttons.forEach((b) => { b.pressed = false; });
    for (let t = 1032; t < 3000; t += 16) {
      brute.axes[0] = rangee.axes[0] = Math.sin(t / 90);
      m.lire(t);
      assert.equal(m.active.id, rangee.id);
    }
  });
});

test('changer de manette en cours de partie : la nouvelle prend la main', () => {
  const a = pad({ id: 'A', mapping: 'standard', axes: [0, 0, 0, 0], boutons: 17 });
  const b = pad({ id: 'B', mapping: 'standard', index: 1, axes: [0, 0, 0, 0], boutons: 17 });
  const m = new Manettes(null);
  brancher([a, b], () => {
    m.lire(0);
    a.buttons[0].pressed = true;
    m.lire(100);
    a.buttons[0].pressed = false;
    b.buttons[0].pressed = true;
    m.lire(200);
    assert.equal(m.active.id, 'A', 'la première vient de servir');
    b.buttons[0].pressed = false;
    m.lire(700);
    b.buttons[0].pressed = true;
    m.lire(800);
    assert.equal(m.active.id, 'B');
    assert.equal(m.pour(1).id, 'A');
  });
});

test('configurer sa manette : le plan trouvé est gardé d’une visite à l’autre', () => {
  // Une manette d'ordre inconnu : boutons à l'envers, stick droit inversé, gâchettes sur des axes.
  const p = pad({ id: 'Bizarre', axes: [0, 0, 0, 0, -1, -1], boutons: 14 });
  const stock = new Map();
  const stockage = { getItem: (k) => stock.get(k) ?? null, setItem: (k, v) => stock.set(k, v) };
  const m = new Manettes(stockage);
  brancher([p], () => {
    let t = 0;
    const image = () => { t += 16; m.lire(t); assistant?.maj(t); };
    let assistant = null;
    image();
    assistant = new Assistant(m.active.suivi, t);
    const gestes = ETAPES.map(({ bouton, axe }) => (oui) => {
      if (axe !== undefined) p.axes[axe] = oui ? (axe === 3 ? -1 : 1) : 0;
      else if (bouton === 6 || bouton === 7) p.axes[bouton - 2] = oui ? 1 : -1;
      else if (bouton === 9) return; // cette manette n'a pas de bouton Options
      else p.buttons[13 - (bouton > 7 ? bouton - 2 : bouton)].pressed = oui;
    });
    ETAPES.forEach((etape, i) => {
      image();
      gestes[i](true);
      image();
      if (etape.bouton === 9) assistant.suivante(null, t);
      gestes[i](false);
      image();
    });
    assert.equal(assistant.etape, null);
    m.configurer(p.id, assistant.plan);
    p.buttons[13].pressed = true;
    p.axes[3] = -1;
    p.axes[5] = 1;
    image();
    assert.deepEqual(m.active.buttons.flatMap((b, i) => (b.pressed ? [i] : [])), [0, 7]);
    assert.equal(m.active.axes[3], 1);
    assert.deepEqual(new Manettes(stockage).plans.Bizarre, assistant.plan);
    assert.equal(assistant.plan.boutons[10], 'b5', 'L3 est demandé, puisqu’il fait sprinter');
  });
  stock.set('battle-meme-manettes', '{"Bizarre":{"axes":"non"}}');
  assert.deepEqual(new Manettes(stockage).plans, {});
});

test('un bouton absent est passé tout seul, un bouton déjà donné est refusé', () => {
  const p = pad({ id: 'Petite', axes: [0, 0], boutons: 4 });
  const suivi = { brute: p, repos: new Repos(), devine: STANDARD };
  suivi.repos.noter(p.axes);
  const a = new Assistant(suivi, 0);
  a.maj(1);
  p.buttons[2].pressed = true;
  a.maj(2);
  assert.equal(a.numero, 1);
  a.maj(3);
  assert.equal(a.numero, 1, 'il faut relâcher');
  p.buttons[2].pressed = false;
  a.maj(4);
  p.buttons[2].pressed = true;
  a.maj(5);
  assert.deepEqual([a.numero, a.dejaVu], [1, true]);
  for (let t = 0; a.etape; t += 13000) a.maj(t);
  assert.deepEqual(a.plan, { boutons: { 0: 'b2', 10: 'b10', 11: 'b11', 16: 'b16' }, axes: STANDARD.axes });
});

test('un stick relâché d’un coup rebondit de l’autre côté : le jeu n’y voit pas un demi-tour', () => {
  const p = pad({ mapping: 'standard', axes: [0, 0, 0, 0], boutons: 18 });
  const manette = new Manette(reglagesParDefaut());
  const lire = (x) => {
    p.axes[0] = x;
    brancher([p], () => manette.lire());
    return Math.sign(manette.axeX);
  };
  lire(0);
  assert.deepEqual([-1, 0.4, 0.3, 0].map(lire), [-1, 0, 0, 0]);
  assert.deepEqual([-1, 0.9].map(lire), [-1, 1], 'un vrai aller-retour passe tout de suite');
  assert.deepEqual([-1, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4].map(lire), [-1, 0, 0, 0, 0, 0, 1], 'une inclinaison légère mais tenue aussi');
});

test('sans manette, ou si le navigateur refuse l’accès, rien ne casse', () => {
  const m = new Manettes(null);
  brancher([null, null], () => m.lire(0));
  assert.equal(m.active, null);
  assert.equal(m.pour(1), null);
  const origine = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => { throw new Error('SecurityError'); } } });
  m.lire(1);
  Object.defineProperty(globalThis, 'navigator', origine);
  assert.deepEqual(m.liste, []);
  assert.ok(manettes instanceof Manettes);
});

test('boutons par défaut : la même place sur PS5, Xbox et Switch', () => {
  const { manette } = reglagesParDefaut();
  const noms = (style) => ['rapide', 'speciale', 'saut', 'saut2', 'saisie', 'puissante'].map((action) => STYLES[style].boutons[manette[action][0]]).join(' ');
  assert.equal(noms('ps5'), '○ ✕ □ △ L1 R1');
  assert.equal(noms('xbox'), 'B A X Y LB RB');
  assert.equal(noms('switch'), 'A B Y X L R');
  assert.equal(noms('gamecube'), 'A B Y X Z ZL', 'A frappe, B fait les spéciales, X et Y sautent, Z saisit');
  for (const { boutons } of Object.values(STYLES)) assert.equal(new Set(boutons).size, 18, 'aucun nom manquant ou en double');
});

test('qui avait gardé les anciens boutons par défaut reçoit les nouveaux, une seule fois', () => {
  const lire = (reglages) => chargerReglages({ getItem: () => JSON.stringify(reglages) }).manette;
  const defaut = reglagesParDefaut();
  const anciens = { ...defaut.manette, saut: [0], saut2: [1], rapide: [2], speciale: [3], puissante: [4], saisie: [5] };
  assert.deepEqual(lire({ manette: anciens }), defaut.manette);
  assert.deepEqual(lire({ manette: { ...anciens, sprint: [11] } }), { ...defaut.manette, sprint: [11] }, 'le reste ne bouge pas');
  const choisis = { ...anciens, rapide: [3], speciale: [2] };
  assert.deepEqual(lire({ manette: choisis }), choisis, 'des boutons choisis sont gardés');
  assert.deepEqual(lire({ manette: anciens, dispositionManette: 2 }), anciens, 'remis exprès comme avant, ils le restent');
});

test('le style montré suit la manette branchée, sauf si on en a choisi un', () => {
  for (const [id, style] of [
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'ps5'], ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox'],
    ['045e-0b13-Xbox Wireless Controller', 'xbox'], ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'switch'], ['Manette inconnue', 'ps5'],
  ]) assert.equal(reconnaitre(id), style, id);
  const auto = { styleManette: 'auto', styleVirtuelle: 'auto' };
  assert.deepEqual(stylesPour(auto, 'Xbox 360 Controller'), { menus: 'xbox', virtuelle: 'xbox', combat: 'xbox' });
  assert.deepEqual(stylesPour({ ...auto, styleManette: 'switch' }, 'Xbox 360 Controller').menus, 'switch');
  const cube = { styleManette: 'xbox', styleVirtuelle: 'gamecube' };
  assert.deepEqual(stylesPour(cube, null, true), { menus: 'xbox', virtuelle: 'gamecube', combat: 'gamecube' });
  assert.equal(stylesPour(cube, 'DualSense', true).combat, 'xbox', 'une vraie manette en main passe avant');
  assert.equal(stylesPour({ styleManette: 'oups', styleVirtuelle: 'oups' }).virtuelle, 'ps5', 'un réglage abîmé ne casse rien');
});

test('les écrans et la liste des coups parlent de la manette montrée', () => {
  const { manette } = reglagesParDefaut();
  const premiers = () => listeDesCoups(personnage('boxeur'), manette)[0].lignes[0].commande;
  assert.equal(premiers(), '○ ○ ○');
  assert.equal(montrerStyles({ menus: 'xbox', virtuelle: 'gamecube', combat: 'gamecube' }, null), true);
  assert.equal(montrerStyles({ menus: 'xbox', virtuelle: 'gamecube', combat: 'gamecube' }, null), false);
  assert.equal(nomBouton(0), 'A');
  assert.match(icone(1), />B</);
  assert.match(icone(1, true), />A</);
  assert.equal(premiers(), 'A A A');
  montrerStyles(stylesPour({}), null);
});
