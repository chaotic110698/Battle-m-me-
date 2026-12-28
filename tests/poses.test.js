// Une pose manquante arrêterait le jeu en plein combat : chaque image de chaque coup doit en avoir une.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIMATIONS } from '../src/data/animations.js';
import { ARENE } from '../src/data/arena.js';
import { PERSONNAGES } from '../src/data/personnages.js';
import { ARTICULATIONS, MACHINE, poseDe } from '../src/render/mouvement.js';
import { banc } from './banc.js';

const ETATS = Object.entries(ANIMATIONS).filter(([, { type }]) => type === 'cycle' || type === 'pose').map(([nom]) => nom);

test('aucun coup ne prend le nom d\'un état : tomber, courir ou se relever gardent leur animation', () => {
  for (const { id, moveset } of PERSONNAGES) {
    const animations = moveset.animations ?? ANIMATIONS;
    for (const etat of ETATS) assert.ok(['cycle', 'pose'].includes(animations[etat]?.type), `${id} : « ${etat} »`);
  }
});

const [, petite] = ARENE.plateformes;
const LIEUX = [[0, 0], [petite.x - 0.3, petite.y], [3, 4]]; // sur le grand sol, sur une petite plateforme, en l'air

for (const { id, moveset } of PERSONNAGES) {
  test(`${id} : une pose à chaque image de chaque coup, jusqu'au retour au calme`, () => {
    for (const [nom, coup] of Object.entries(moveset.coups)) {
      for (const [x, y] of LIEUX) {
        const b = banc(id, {}, { x, y });
        b.jouer(null, 8);
        b.j.lancer(coup);
        for (let i = 0; i < 130; i += 1) {
          b.jouer(null);
          const pose = poseDe(b.j);
          for (const cle of [...ARTICULATIONS, ...MACHINE]) assert.ok(Number.isFinite(pose[cle] ?? 0), `${nom}, image ${i}, ${b.j.etat} : ${cle}`);
        }
      }
    }
  });
}
