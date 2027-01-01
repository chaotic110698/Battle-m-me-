import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Monde } from '../src/sim/monde.js';
import { ARENE, ARENES } from '../src/data/arena.js';
import { MOVESET_BASE } from '../src/data/movesets/base.js';
import { chargerReglages, sauverReglages, reglagesParDefaut, attribuer } from '../src/reglages.js';
import { voisin } from '../src/ui/navigation.js';

const monde = (regles) => new Monde(ARENE, [{ nom: 'J1', moveset: MOVESET_BASE }, { nom: 'M', moveset: MOVESET_BASE }], regles);
const sortir = (m, i) => {
  m.combattants[i].placer({ x: 50, y: 0, sens: 1 });
  m.avancer();
  for (let n = 0; n < 60; n += 1) m.avancer();
};

test('mode vies : le combat s’arrête quand un camp n’a plus de vie', () => {
  const m = monde({ mode: 'vies', vies: 2 });
  sortir(m, 1);
  assert.equal(m.resultat, null);
  sortir(m, 1);
  assert.equal(m.resultat.gagnant, 0);
  assert.equal(m.combattants[1].chutes, 2);
});

test('mode chrono : le K.O. revient au dernier attaquant, égalité possible', () => {
  const nul = monde({ mode: 'temps', duree: 1 });
  for (let n = 0; n < 60; n += 1) nul.avancer();
  assert.equal(nul.resultat.gagnant, null);

  const m = monde({ mode: 'temps', duree: 5 });
  m.combattants[1].dernierAttaquant = 0;
  sortir(m, 1);
  for (let n = 0; n < 300; n += 1) m.avancer();
  assert.equal(m.resultat.gagnant, 0);
});

test('mode points de vie : la jauge vide élimine', () => {
  const m = monde({ mode: 'pv', pv: 10 });
  m.combattants[1].subirCoup(MOVESET_BASE.coups.smashCote, 1, 0);
  m.avancer();
  assert.equal(m.resultat.gagnant, 0);
});

test('les règles modifient les dégâts de départ et l’éjection', () => {
  const normal = monde({}).combattants[1].subirCoup(MOVESET_BASE.coups.poing1, 1);
  const double = monde({ ratio: 2 }).combattants[1].subirCoup(MOVESET_BASE.coups.poing1, 1);
  assert.equal(double, normal * 2);
  assert.equal(monde({ degatsDepart: 300 }).combattants[0].pourcentage, 300);
});

test('chaque arène pose les combattants sur le sol', () => {
  for (const arene of ARENES) {
    const m = new Monde(arene, [{ nom: 'a', moveset: MOVESET_BASE }, { nom: 'b', moveset: MOVESET_BASE }]);
    for (let n = 0; n < 30; n += 1) m.avancer();
    assert.deepEqual(m.combattants.map((c) => c.y), [0, 0], arene.nom);
  }
});

test('les réglages sont sauvegardés et un contenu abîmé est ignoré', () => {
  const stock = new Map();
  const stockage = { getItem: (k) => stock.get(k) ?? null, setItem: (k, v) => stock.set(k, v) };
  const r = chargerReglages(stockage);
  r.clavier.saut = ['KeyI'];
  sauverReglages(r, stockage);
  assert.deepEqual(chargerReglages(stockage).clavier.saut, ['KeyI']);
  stock.set('battle-meme-reglages', '{"clavier":{"saut":"oups"},"secousse":"x"}');
  assert.deepEqual(chargerReglages(stockage), reglagesParDefaut());
});

test('attribuer une commande déjà prise échange les deux actions', () => {
  const t = { saut: [0], rapide: [2] };
  attribuer(t, 'saut', 2);
  assert.deepEqual(t, { saut: [2], rapide: [0] });
});

test('le curseur va au voisin le plus proche et boucle', () => {
  const r = (left, top) => ({ left, top, width: 10, height: 10 });
  const grille = [r(0, 0), r(20, 0), r(0, 20), r(20, 20)];
  assert.equal(voisin(grille, 0, 'droite'), 1);
  assert.equal(voisin(grille, 0, 'bas'), 2);
  assert.equal(voisin(grille, 1, 'droite'), 0);
  assert.equal(voisin(grille, 1, 'droite', false), null, 'sans boucler, rien au-delà du bord');
});
