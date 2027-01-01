// La main des écrans libres (arène, combattants) : ce qu'elle désigne, où elle va, et ce qu'un double-clic ne doit pas faire.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { ecran } from '../src/ecran.js';
import { ARENES } from '../src/data/arena.js';
import { resumeArene } from '../src/ui/libelles.js';

const classes = (...noms) => {
  const liste = new Set(noms);
  return { add: (c) => liste.add(c), remove: (c) => liste.delete(c), contains: (c) => liste.has(c), toggle: (c, oui) => (oui ? liste.add(c) : liste.delete(c)) };
};
const ecouteurs = {};
globalThis.window ??= {};
window.addEventListener = (type, suite) => { (ecouteurs[type] ??= []).push(suite); };
const emettre = (type, e = {}) => ecouteurs[type].forEach((suite) => suite(e));
globalThis.document = {
  body: { dataset: {}, classList: classes() },
  querySelector: () => ({ style: {}, classList: classes(), hidden: true }),
  elementFromPoint: (x, y) => boutons.find(({ r }) => x >= r.left && x < r.left + r.width && y >= r.top && y < r.top + r.height) ?? null,
};
const { Navigation } = await import('../src/ui/navigation.js');

// « Retour » en haut à gauche, trois icônes à droite.
const bouton = (nom, left, top, width, height) => ({
  nom, r: { left, top, width, height }, classList: classes(), clics: 0,
  getBoundingClientRect() { return this.r; },
  closest(quoi) { return quoi.startsWith('.nav') ? this : null; },
  matches: () => false,
  scrollIntoView() {},
  click() { this.clics += 1; },
});
let boutons;
let racine;
let navigation;
beforeEach(() => {
  boutons = [bouton('retour', 20, 20, 100, 30), ...['a', 'b', 'c'].map((nom, i) => bouton(nom, 800, 100 + i * 200, 300, 180))];
  racine = { classList: classes('libre'), querySelectorAll: () => boutons, querySelector: (nom) => boutons.find((b) => b.nom === nom) ?? null, contains: (e) => boutons.includes(e), matches: () => false };
  for (const type of Object.keys(ecouteurs)) delete ecouteurs[type];
  document.body.dataset = {};
  Object.assign(ecran, { largeur: 1280, hauteur: 720 });
  navigation = new Navigation({ surRetour() {}, surPause() {} });
});
const souris = (x, y) => emettre('mousemove', { clientX: x, clientY: y, target: document.elementFromPoint(x, y) ?? { closest: () => null } });

test('au clavier, la main s’ouvre au centre de l’élément préféré', () => {
  navigation.ouvrir(racine, 'b');
  assert.equal(navigation.element.nom, 'b');
  assert.deepEqual(navigation.position, { x: 950, y: 390 });
});

test('à la souris, rien n’est désigné que la main ne survole', () => {
  souris(400, 400);
  navigation.ouvrir(racine, 'b');
  assert.equal(navigation.element, null);
  assert.deepEqual(navigation.position, { x: 400, y: 400 }, 'la main reste sous la souris');
  navigation.agir('valider');
  assert.deepEqual(boutons.map((b) => b.clics), [0, 0, 0, 0]);
  souris(900, 550);
  navigation.ouvrir(racine, 'b');
  assert.equal(navigation.element.nom, 'c');
});

test('depuis le vide, une flèche mène à l’élément le plus proche de ce côté', () => {
  souris(400, 380);
  navigation.ouvrir(racine);
  navigation.agir('droite');
  assert.equal(navigation.element.nom, 'b');
  assert.deepEqual(navigation.position, { x: 950, y: 390 });
});

test('la main désigne ce qu’elle atteint et ne sort pas de l’écran', () => {
  navigation.ouvrir(racine, 'a');
  navigation.deplacer(850, 300);
  assert.equal(navigation.element.nom, 'b');
  navigation.deplacer(5000, -50);
  assert.equal(navigation.element, null);
  assert.deepEqual(navigation.position, { x: 1276, y: 4 });
});

test('le second clic d’un double-clic est ignoré, pas le clavier ni la manette', () => {
  navigation.ouvrir(racine, 'a');
  const arrete = (detail) => {
    let oui = false;
    emettre('click', { detail, target: { closest: () => null }, stopImmediatePropagation: () => { oui = true; } });
    return oui;
  };
  assert.equal(arrete(1), false);
  navigation.ignorerClics(1000);
  assert.deepEqual([arrete(1), arrete(2), arrete(0)], [true, true, false]);
  navigation.ignorerClics(-1);
  assert.equal(arrete(1), false);
});

test('chaque arène se décrit en quelques mots', () => {
  assert.deepEqual(Object.fromEntries(ARENES.map((a) => [a.id, resumeArene(a)])), {
    trois: '7 plateformes sur 2 étages', plate: 'Aucune plateforme', duo: '6 plateformes sur 2 étages',
  });
});
