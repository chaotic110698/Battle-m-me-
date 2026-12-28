// Pseudos : ce qu'on peut écrire, comment on l'affiche, et ce que l'appareil retient.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { LONGUEUR, connus, joli, oublier, pareils, propre, retenir } from '../src/multi/pseudos.js';

beforeEach(() => {
  const cases = new Map();
  globalThis.localStorage = { getItem: (k) => cases.get(k) ?? null, setItem: (k, v) => cases.set(k, String(v)), removeItem: (k) => cases.delete(k) };
});

test('une frappe ne garde que lettres, chiffres et quelques signes, à la bonne longueur', () => {
  assert.equal(propre('  Zo<b>é'), 'Zobé');
  assert.equal(propre('a  b'), 'a b');
  assert.equal(propre('x '), 'x ', 'on est peut-être en train d’écrire un deuxième mot');
  assert.equal([...propre('É'.repeat(40))].length, LONGUEUR);
  assert.equal(propre('💥Max💥'), 'Max');
});

test('tout en capitales ou en minuscules, le pseudo prend ses majuscules ; sinon il reste tel quel', () => {
  for (const [ecrit, attendu] of [['LÉA', 'Léa'], ['léa', 'Léa'], ['JEAN-LUC', 'Jean-Luc'], ['MAX 2', 'Max 2'], ['McFly', 'McFly'], ['  ', ''], ['D’ARTAGNAN', 'D’Artagnan']]) assert.equal(joli(ecrit), attendu);
  assert.equal(joli(joli('ÉLOÏSE B.')), 'Éloïse B.');
});

test('deux pseudos qui se lisent pareil sont le même', () => {
  assert.ok(pareils('Léa', 'LEA'));
  assert.ok(!pareils('Léa', 'Léo'));
});

test('les derniers venus sont retenus, sans doublon, et s’oublient', () => {
  retenir(['Léa', 'Tom']);
  retenir(['Zoé', 'LEA']);
  assert.deepEqual(connus(), ['Zoé', 'Lea', 'Tom']);
  retenir(Array.from({ length: 40 }, (_, i) => `J${i}`));
  assert.equal(connus().length, 24);
  oublier();
  assert.deepEqual(connus(), []);
  localStorage.setItem('battle-meme-pseudos', '{"a":1}');
  assert.deepEqual(connus(), []);
  localStorage.setItem('battle-meme-pseudos', '["Léa", 3, null, "<img>"]');
  assert.deepEqual(connus(), ['Léa', 'Img']);
});

test('sans stockage, rien ne casse', () => {
  globalThis.localStorage = { getItem() { throw new Error('interdit'); }, setItem() { throw new Error('plein'); }, removeItem() { throw new Error('interdit'); } };
  retenir(['Léa']);
  oublier();
  assert.deepEqual(connus(), []);
});
