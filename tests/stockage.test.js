// Le jeu a changé de nom : rien de ce que le navigateur gardait sous l'ancien ne doit se perdre (src/stockage.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const coffre = (contenu = {}) => {
  const cases = new Map(Object.entries(contenu));
  return { cases, getItem: (k) => cases.get(k) ?? null, setItem: (k, v) => cases.set(k, String(v)), removeItem: (k) => cases.delete(k) };
};
const anciens = { 'battle-meme-pseudos': '["Léa","Tom"]', 'battle-meme-tournoi': '{"arene":"duo"}', 'battle-meme-mon-pseudo': '"Léa"' };
globalThis.localStorage = coffre(anciens);
globalThis.sessionStorage = coffre({ 'battle-meme-tache': '{"regie":true}' });
const { chargerReglages, reglagesParDefaut, sauverReglages } = await import('../src/reglages.js');
const { Manettes } = await import('../src/input/manettes.js');
const { TACHE, ecrire, lire } = await import('../src/multi/memoire.js');
const { connus, oublier, retenir } = await import('../src/multi/pseudos.js');

test('les réglages d’avant le nouveau nom sont repris, puis gardés sous le nouveau', () => {
  const avant = { ...reglagesParDefaut(), sons: 0.4, arene: 'duo', bot: 'expert' };
  avant.clavier.saut = ['KeyI'];
  avant.manette.rapide = [3];
  const stockage = coffre({ 'battle-meme-reglages': JSON.stringify(avant) });
  const r = chargerReglages(stockage);
  assert.deepEqual(r, avant);
  r.sons = 0.9;
  sauverReglages(r, stockage);
  assert.equal(chargerReglages(stockage).sons, 0.9, 'le nouveau passe devant l’ancien');
  assert.equal(JSON.parse(stockage.cases.get('battle-meme-reglages')).sons, 0.4, 'l’ancien reste pour une version précédente du jeu');
});

test('une manette configurée avant le nouveau nom le reste', () => {
  const plans = { Bizarre: { boutons: { 0: 'b3' }, axes: ['a0+', 'a1+', 'a2+', 'a3+'] } };
  const stockage = coffre({ 'battle-meme-manettes': JSON.stringify(plans) });
  const m = new Manettes(stockage);
  assert.deepEqual(m.plans, plans);
  m.configurer('Bizarre', null);
  assert.deepEqual(new Manettes(stockage).plans, {}, 'une configuration retirée ne revient pas');
  assert.deepEqual(new Manettes(null).plans, {});
});

test('pseudos, tournoi et poste en cours sont repris ; ce qu’on efface ne revient pas', () => {
  assert.deepEqual(connus(), ['Léa', 'Tom']);
  assert.deepEqual(lire('tournoi'), { arene: 'duo' });
  assert.equal(lire('mon-pseudo'), 'Léa');
  assert.deepEqual(lire(TACHE, 'sessionStorage'), { regie: true });
  retenir(['Zoé']);
  assert.deepEqual(connus(), ['Zoé', 'Léa', 'Tom']);
  oublier();
  ecrire('tournoi', null);
  ecrire(TACHE, null, 'sessionStorage');
  assert.deepEqual([connus(), lire('tournoi'), lire(TACHE, 'sessionStorage')], [[], null, null]);
});
