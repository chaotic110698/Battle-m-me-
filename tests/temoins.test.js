// Le jeu à un joueur se comporte exactement comme dans la dernière version validée (voir temoins.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { combats, enregistres } from './temoins.js';

const IMAGES = 150; // par empreinte

test('les combats solo témoins se rejouent à l’identique', () => {
  const attendus = enregistres();
  const liste = combats();
  assert.deepEqual(Object.keys(attendus), liste.map(({ nom }) => nom));
  const ecarts = [];
  for (const { nom, jouer } of liste) {
    const [vu, prevu] = [jouer().split(' '), attendus[nom].split(' ')];
    const i = prevu.findIndex((e, k) => e !== vu[k]);
    if (i >= 0) ecarts.push(`${nom} : change entre les images ${i * IMAGES} et ${(i + 1) * IMAGES}`);
  }
  assert.deepEqual(ecarts, [], 'voulu ? node tests/temoins.js --enregistrer');
});
