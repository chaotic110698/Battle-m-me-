import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGUE, PAR_ID } from '../src/commandes/catalogue.js';
import { PARAMETRES } from '../src/commandes/parametres.js';
import { InputManager, etatBrut } from '../src/commandes/entrees.js';
import { contexteParDefaut, ETATS } from '../src/commandes/etats.js';
import { MovementRecognizer } from '../src/commandes/reconnaissance.js';
import { SystemeCommandes } from '../src/commandes/systeme.js';
import { Monde } from '../src/sim/monde.js';
import { intentionsVides } from '../src/sim/intentions.js';
import { Manette } from '../src/input/manette.js';
import { reglagesParDefaut, chargerReglages } from '../src/reglages.js';
import { ARENE } from '../src/data/arena.js';
import { MOVESET_BASE } from '../src/data/movesets/base.js';

// Banc d'essai sans manette : on joue des images et on relève les commandes.
function banc(parametres = {}) {
  const entrees = new InputManager({ ...PARAMETRES, ...parametres });
  const reco = new MovementRecognizer(entrees.parametres);
  const vues = [];
  const jouer = (images, boutons = [], stick = {}, ctx = {}, droit = {}) => {
    for (let i = 0; i < images; i += 1) {
      entrees.maj(etatBrut(boutons, stick, droit));
      vues.push(...reco.analyser(entrees, { ...contexteParDefaut(), ...ctx }));
    }
  };
  const ids = () => vues.map((v) => v.id);
  return { jouer, ids, vues, entrees, reco };
}
const D = { x: 1 };
const G = { x: -1 };
const H = { y: 1 };
const B = { y: -1 };
const AIR = { auSol: false, etat: 'FALLING', vitesseY: -3 };

test('le catalogue contient 70 commandes aux identifiants uniques', () => {
  assert.equal(CATALOGUE.length, 70);
  assert.equal(new Set(CATALOGUE.map((c) => c.id)).size, 70);
  assert.equal(ETATS.length, 16);
});

test('marche contre dash contre course', () => {
  const marche = banc();
  marche.jouer(20, [], { x: 0.5 });
  assert.deepEqual(marche.ids(), ['WALK']);

  const dash = banc();
  dash.jouer(2);
  dash.jouer(4, [], D, { etat: 'DASHING' });
  dash.jouer(5);
  assert.deepEqual(dash.ids(), ['DASH']);

  const course = banc();
  course.jouer(2);
  course.jouer(30, [], D, { etat: 'RUNNING' });
  assert.deepEqual(course.ids(), ['DASH', 'RUN']);
});

test('un stick poussé lentement jusqu’au bout ne fait pas de dash', () => {
  const b = banc();
  for (let x = 0; x <= 1.001; x += 0.08) b.jouer(1, [], { x });
  assert.ok(!b.ids().includes('DASH'));
});

test('dash dance, foxtrot, demi-tour, dérapage et pivot', () => {
  const danse = banc();
  danse.jouer(2);
  danse.jouer(4, [], D, { etat: 'DASHING' });
  danse.jouer(1);
  danse.jouer(4, [], G, { etat: 'DASHING' });
  assert.ok(danse.ids().includes('DASH_DANCE') && danse.ids().includes('PIVOT'));

  const trot = banc();
  trot.jouer(2);
  trot.jouer(4, [], D);
  trot.jouer(3);
  trot.jouer(4, [], D);
  assert.deepEqual(trot.ids(), ['DASH', 'FOXTROT']);

  const tour = banc();
  tour.jouer(8, [], { x: -0.5 });
  assert.deepEqual(tour.ids(), ['TURN_AROUND']);

  const derapage = banc();
  derapage.jouer(2);
  derapage.jouer(3, [], G, { etat: 'RUNNING' });
  assert.ok(derapage.ids().includes('SKID'));
});

test('petit saut contre saut complet, et double saut', () => {
  const petit = banc();
  petit.jouer(1);
  petit.jouer(3, ['saut']);
  petit.jouer(3);
  assert.deepEqual(petit.ids(), ['SHORT_HOP']);

  const complet = banc();
  complet.jouer(12, ['saut']);
  assert.deepEqual(complet.ids(), ['FULL_HOP']);

  const double = banc();
  double.jouer(1, ['saut'], {}, AIR);
  double.jouer(2, [], {}, AIR);
  double.jouer(1, ['saut2'], {}, AIR);
  assert.deepEqual(double.ids(), ['DOUBLE_JUMP', 'DOUBLE_JUMP', 'INSTANT_DOUBLE_JUMP']);
});

test('✕ + ○, saut + □ et saut dirigé', () => {
  const auto = banc();
  auto.jouer(1, ['saut']);
  auto.jouer(8, ['saut', 'saut2']);
  assert.deepEqual(auto.ids(), ['AUTO_SHORT_HOP']);

  const attaque = banc();
  attaque.jouer(1, ['saut']);
  attaque.jouer(8, ['saut', 'rapide']);
  assert.deepEqual(attaque.ids(), ['SHORT_HOP_ATTACK']);

  const dirige = banc();
  dirige.jouer(8, [], { x: 0.5 });
  dirige.jouer(10, ['saut'], { x: 0.5 });
  assert.ok(dirige.ids().includes('DIRECTIONAL_JUMP'));
});

test('roulade avant contre arrière selon l’orientation, esquive sur place', () => {
  for (const [orientation, stick, attendu] of [[1, D, 'FORWARD_ROLL'], [1, G, 'BACKWARD_ROLL'], [-1, G, 'FORWARD_ROLL'], [1, B, 'SPOT_DODGE']]) {
    const b = banc();
    b.jouer(5, ['bouclier'], {}, { etat: 'SHIELDING', orientation });
    b.jouer(5, ['bouclier'], stick, { etat: 'SHIELDING', orientation });
    assert.deepEqual(b.ids(), ['SHIELD', attendu]);
  }
});

test('esquive au sol contre esquive aérienne, parade et réception', () => {
  const air = banc();
  air.jouer(3, ['bouclier'], {}, AIR);
  air.jouer(3, [], {}, AIR);
  air.jouer(3, ['bouclier'], D, AIR);
  assert.deepEqual(air.ids().filter((i) => i.includes('DODGE')), ['NEUTRAL_AIR_DODGE', 'DIRECTIONAL_AIR_DODGE']);

  const parade = banc();
  parade.jouer(5, ['bouclier']);
  parade.jouer(2, [], {}, { impactImminent: true });
  assert.ok(parade.ids().includes('PARRY'));

  const tech = { auSol: false, etat: 'HITSTUN', collisionImminente: true };
  for (const [stick, id] of [[{}, 'TECH'], [D, 'TECH_ROLL']]) {
    const b = banc();
    b.jouer(2, [], stick, tech);
    b.jouer(2, ['bouclier'], stick, tech);
    assert.ok(b.ids().includes(id), id);
  }
});

test('tilt contre smash', () => {
  for (const [stick, tilt, smash] of [[D, 'FORWARD_TILT', 'FORWARD_SMASH'], [H, 'UP_TILT', 'UP_SMASH'], [B, 'DOWN_TILT', 'DOWN_SMASH']]) {
    const lent = banc();
    lent.jouer(30, [], { x: (stick.x ?? 0) * 0.5, y: (stick.y ?? 0) * 0.5 });
    lent.jouer(1, ['rapide'], { x: (stick.x ?? 0) * 0.5, y: (stick.y ?? 0) * 0.5 });
    assert.equal(lent.vues.find((v) => v.principale).id, tilt);

    const vif = banc();
    vif.jouer(2);
    vif.jouer(1, [], stick);
    vif.jouer(1, ['rapide'], stick);
    assert.equal(vif.vues.find((v) => v.principale).id, smash);

    const droit = banc();
    droit.jouer(2);
    droit.jouer(1, [], {}, {}, stick);
    assert.equal(droit.vues[0].id, smash);
  }
});

test('coup direct, coups répétés, attaque en course', () => {
  const b = banc();
  for (let i = 0; i < 3; i += 1) {
    b.jouer(1, ['rapide']);
    b.jouer(8);
  }
  assert.deepEqual(b.ids(), ['JAB', 'JAB', 'RAPID_JAB']);
  const course = banc();
  course.jouer(30, [], D, { etat: 'RUNNING' });
  course.jouer(1, ['rapide'], D, { etat: 'RUNNING' });
  assert.equal(course.ids().at(-1), 'DASH_ATTACK');
});

test('attaque normale contre attaques aériennes', () => {
  for (const [stick, id] of [[{}, 'NEUTRAL_AIR'], [D, 'FORWARD_AIR'], [G, 'BACK_AIR'], [H, 'UP_AIR'], [B, 'DOWN_AIR']]) {
    const b = banc();
    b.jouer(3, [], stick, AIR);
    b.jouer(1, ['rapide'], stick, AIR);
    assert.equal(b.vues.find((v) => v.principale).id, id);
  }
});

test('attaques spéciales, smash final, inversion et rebond', () => {
  for (const [stick, id] of [[{}, 'NEUTRAL_SPECIAL'], [G, 'SIDE_SPECIAL'], [H, 'UP_SPECIAL'], [B, 'DOWN_SPECIAL']]) {
    const b = banc();
    b.jouer(3, [], stick);
    b.jouer(1, ['speciale'], stick);
    assert.equal(b.vues.find((v) => v.principale).id, id);
  }
  const final = banc();
  final.jouer(1, ['speciale'], {}, { smashFinal: true });
  assert.deepEqual(final.ids(), ['FINAL_SMASH']);

  const inverse = banc();
  inverse.jouer(1, ['speciale']);
  inverse.jouer(2, ['speciale'], G);
  inverse.jouer(2, ['speciale'], D);
  assert.ok(inverse.ids().includes('B_REVERSE') && inverse.ids().includes('WAVEBOUNCE'));

  const sans = banc({ techniquesAvancees: false });
  sans.jouer(1, ['speciale']);
  sans.jouer(2, ['speciale'], G);
  assert.ok(!sans.ids().includes('B_REVERSE'));
});

test('saisie, coup en saisie et projections', () => {
  const tenu = { etat: 'GRABBING' };
  for (const [stick, id] of [[D, 'FORWARD_THROW'], [G, 'BACK_THROW'], [H, 'UP_THROW'], [B, 'DOWN_THROW']]) {
    const b = banc();
    b.jouer(2, [], {}, tenu);
    b.jouer(3, [], stick, tenu);
    assert.deepEqual(b.ids(), [id]);
  }
  const b = banc();
  b.jouer(1, ['saisie']);
  b.jouer(1, ['rapide'], {}, tenu);
  b.jouer(1, ['saisie'], D, { etat: 'RUNNING' });
  assert.deepEqual(b.ids().filter((i) => /GRAB|PUMMEL/.test(i)), ['GRAB', 'PUMMEL', 'DASH_GRAB']);

  const pivot = banc();
  pivot.jouer(2);
  pivot.jouer(3, [], D, { etat: 'DASHING' });
  pivot.jouer(1, [], G, { etat: 'DASHING' });
  pivot.jouer(1, ['saisie'], G, { etat: 'DASHING' });
  assert.ok(pivot.ids().includes('PIVOT_GRAB'));
});

test('rebord, relevé, déplacements aériens et plateformes', () => {
  const bord = { etat: 'LEDGE_HANG', auSol: false };
  const cas = [
    [['rapide'], {}, bord, 'LEDGE_ATTACK'], [['bouclier'], {}, bord, 'LEDGE_ROLL'], [['saut'], {}, bord, 'LEDGE_JUMP'],
    [[], D, bord, 'LEDGE_GETUP'], [[], G, bord, 'LEDGE_DROP'], [[], B, bord, 'LEDGE_DROP'],
    [[], H, { etat: 'KNOCKDOWN' }, 'GETUP'], [[], D, { etat: 'KNOCKDOWN' }, 'FORWARD_GETUP_ROLL'],
    [[], G, { etat: 'KNOCKDOWN' }, 'BACKWARD_GETUP_ROLL'], [['rapide'], {}, { etat: 'KNOCKDOWN' }, 'GETUP_ATTACK'],
    [[], B, AIR, 'FAST_FALL'], [[], D, AIR, 'AIR_MOVEMENT'], [[], B, { surTraversable: true }, 'PLATFORM_DROP'],
    [[], B, {}, 'CROUCH'], [[], { x: 0.7, y: -0.72 }, {}, 'CRAWL'],
    [[], {}, { ...AIR, rebordAtteignable: true }, 'LEDGE_GRAB'],
    [[], D, { etat: 'HITSTUN', auSol: false }, 'DIRECTIONAL_INFLUENCE'],
  ];
  for (const [boutons, stick, ctx, attendu] of cas) {
    const b = banc();
    b.jouer(2, [], {}, { ...ctx, rebordAtteignable: false });
    b.jouer(1, boutons, stick, ctx);
    assert.ok(b.ids().includes(attendu), `${attendu} : ${b.ids()}`);
  }
});

test('une seule action principale par image, la plus prioritaire', () => {
  const b = banc();
  b.jouer(1, ['rapide', 'speciale', 'saisie', 'bouclier']);
  const principales = b.vues.filter((v) => v.principale);
  assert.deepEqual(principales.map((v) => v.id), ['GRAB']);
});

test('une commande impossible est mémorisée puis exécutée, ou oubliée', () => {
  const b = banc();
  b.jouer(1, ['saisie'], {}, { etat: 'ATTACKING' });
  b.jouer(3, [], {}, { etat: 'ATTACKING' });
  b.jouer(1);
  assert.deepEqual(b.vues.map((v) => v.statut), ['BUFFERED', 'BUFFER_EXECUTED']);

  const tard = banc();
  tard.jouer(1, ['saisie'], {}, { etat: 'ATTACKING' });
  tard.jouer(20, [], {}, { etat: 'ATTACKING' });
  tard.jouer(1);
  assert.equal(tard.vues.length, 1);
});

const monde = () => new Monde(ARENE, [{ nom: 'a', moveset: MOVESET_BASE }, { nom: 'b', moveset: MOVESET_BASE }]);

test('les commandes sans animation sont signalées sans erreur et peuvent être branchées plus tard', () => {
  const journal = [];
  const systeme = new SystemeCommandes(PARAMETRES, (e) => journal.push(e));
  const recu = [];
  systeme.surCommande('UP_SPECIAL', (e) => recu.push(e));
  assert.throws(() => systeme.surCommande('INCONNUE', () => {}));
  const [combattant, autre] = monde().combattants;
  combattant.sol = ARENE.plateformes[0];
  systeme.analyser(etatBrut([], H), combattant, ARENE, [autre]);
  systeme.analyser(etatBrut(['speciale'], H), combattant, ARENE, [autre]);
  assert.equal(recu.length, 1);
  assert.equal(recu[0].animation, 'NOT_IMPLEMENTED');
  assert.ok(journal.some((e) => e.id === 'UP_SPECIAL'));
  assert.ok(PAR_ID.UP_SPECIAL);
});

test('stick + □ vite déclenche le smash dans le jeu, pas le coup normal', () => {
  const m = monde();
  const [j, cible] = m.combattants;
  const systeme = new SystemeCommandes();
  for (let i = 0; i < 3; i += 1) m.avancer();
  const image = (boutons, stick, intentions) => {
    const reconnues = systeme.analyser(etatBrut(boutons, stick), j, ARENE, [cible]);
    m.avancer([systeme.appliquer(reconnues, { ...intentionsVides(), ...intentions })]);
  };
  image([], {}, {});
  image([], D, { axeX: 1 });
  image(['rapide'], D, { axeX: 1, rapide: true });
  assert.equal(j.attaqueEnCours.nom, 'Smash de côté');
  for (let i = 0; i < 30; i += 1) image(['rapide'], D, { axeX: 1 });
  assert.ok(j.action.charge > 10, 'tenir □ charge le smash');
});

test('manette débranchée puis rebranchée : aucun appui fantôme', () => {
  const pad = { id: 'DualSense', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false })) };
  let branchee = true;
  const origine = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => (branchee ? [pad] : []) } });
  try {
    const manette = new Manette(reglagesParDefaut());
    pad.buttons[7].pressed = true;
    manette.lire();
    assert.ok(manette.enfoncees.has('bouclier'));
    manette.vider();
    branchee = false;
    manette.lire();
    assert.equal(manette.nom, null);
    assert.equal(manette.enfoncees.size, 0);
    assert.deepEqual(manette.stickGauche, { x: 0, y: 0 });
    pad.buttons[7].pressed = false;
    branchee = true;
    manette.lire();
    assert.equal(manette.appuis.size, 0);
    assert.equal(manette.nom, 'DualSense');
  } finally {
    Object.defineProperty(globalThis, 'navigator', origine);
  }
});

test('d’anciens réglages passent à la disposition PS5 sans conflit', () => {
  const ancien = { manette: { rapide: [2], puissante: [1, 3] }, clavier: { saut: ['KeyU'], haut: ['KeyW'] } };
  const r = chargerReglages({ getItem: () => JSON.stringify(ancien) });
  assert.deepEqual([r.manette.puissante, r.manette.speciale, r.manette.saut2], [[4], [3], [1]]);
  assert.deepEqual(r.clavier.saut, ['KeyU']);
  assert.deepEqual(r.clavier.speciale, []);
});

test('le sprint arrive sur L3 et E sans voler un bouton ou une touche déjà choisis', () => {
  const lire = (reglages) => { const r = chargerReglages({ getItem: () => JSON.stringify(reglages) }); return [r.manette.sprint, r.clavier.sprint]; };
  const { manette, clavier } = reglagesParDefaut();
  const sans = (table) => { const { sprint, ...reste } = table; return reste; };
  assert.deepEqual(lire({}), [[10], ['KeyE']]);
  assert.deepEqual(lire({ manette: sans(manette), clavier: sans(clavier) }), [[10], ['KeyE']]);
  assert.deepEqual(lire({ manette: { ...sans(manette), saut: [10] }, clavier: { ...sans(clavier), saisie: ['KeyE'] } }), [[], []]);
  assert.deepEqual(lire({ manette: { ...manette, sprint: [11] }, clavier }), [[11], ['KeyE']], 'un choix du joueur est gardé');
});
