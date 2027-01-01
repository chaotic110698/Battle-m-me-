// La caméra d'un combat : assez près pour voir les personnages, sans perdre personne ni s'agiter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combats } from './temoins.js';
import { ARENE } from '../src/data/arena.js';
import { CameraJeu } from '../src/render/camera.js';

const ICI = { x: 0, y: 0, vx: 0, vy: 0, estKO: false };
const ECRANS = [[16, 9], [19.5, 9], [4, 3], [9, 16]];

// Une caméra qui a fini de bouger devant ces combattants.
function posee(places, ecran = [16, 9], cadence = 60, duree = 8, gros = false) {
  const vue = new CameraJeu();
  vue.redimensionner(...ecran);
  const combattants = places.map((p) => ({ ...ICI, ...p }));
  for (let i = 0; i < duree * cadence; i += 1) vue.maj(combattants, ARENE, 1 / cadence, gros ? combattants : null);
  vue.camera.updateMatrixWorld();
  return vue;
}
const taille = (vue, c) => vue.place(c, 0)[1] - vue.place(c, 1.8)[1];

test('au corps à corps, un combattant prend entre un quart et un tiers de la hauteur de l’écran', () => {
  const t = taille(posee([{ x: -0.7 }, { x: 0.7 }]), { x: 0.7, y: 0 });
  assert.ok(t > 0.25 && t < 0.34, `${t}`);
});

test('le plan s’élargit avec l’écart, et reste plus large que celui d’une attaque ultime', () => {
  const distances = [1, 8, 16, 30].map((e) => posee([{ x: -e / 2 }, { x: e / 2 }]).distance);
  for (let i = 1; i < distances.length; i += 1) assert.ok(distances[i] > distances[i - 1]);
  assert.ok(posee([{ x: -0.7 }, { x: 0.7 }], [16, 9], 60, 8, true).distance < distances[0]);
});

test('où qu’ils soient dans l’arène, les deux combattants sont dans l’image, au-dessus des scores', () => {
  const { limites } = ARENE;
  const lieux = [[-16, 0], [16, 0], [0, 4.2], [-22, -4], [22, 5], [3, limites.haut - 1], [-19, limites.bas + 1]];
  for (const ecran of ECRANS) for (const [x1, y1] of lieux) for (const [x2, y2] of lieux) {
    const vue = posee([{ x: x1, y: y1 }, { x: x2, y: y2 }], ecran, 30);
    for (const c of [{ x: x1, y: y1 }, { x: x2, y: y2 }]) {
      const [x, pieds] = vue.place(c, 0);
      const tete = vue.place(c, 1.8)[1];
      assert.ok(x > 0.03 && x < 0.97 && tete > 0.01 && pieds < 0.82, `${ecran} ${[x1, y1, x2, y2]} : ${[x, tete, pieds]}`);
    }
  }
});

test('le mouvement est le même à 30, 60 et 144 images par seconde', () => {
  const [a, b, c] = [30, 60, 144].map((cadence) => posee([{ x: -6 }, { x: 2, y: 2.2 }], [16, 9], cadence, 0.5));
  for (const autre of [a, c]) {
    assert.ok(Math.abs(autre.distance - b.distance) < 0.25);
    assert.ok(autre.centre.distanceTo(b.centre) < 0.1);
  }
});

test('pendant de vrais combats, presque personne ne sort de l’image et le zoom ne saute jamais', () => {
  let vus = 0;
  let perdus = 0;
  for (const { jouer } of combats().filter((_, i) => i % 7 === 0)) {
    const vue = new CameraJeu();
    vue.redimensionner(16, 9);
    let avant = vue.distance;
    jouer(({ arene, combattants }) => {
      vue.maj(combattants, arene, 1 / 60);
      vue.camera.updateMatrixWorld();
      assert.ok(vue.distance > 9 && Math.abs(vue.distance / avant - 1) < 0.15, `${avant} → ${vue.distance}`);
      avant = vue.distance;
      for (const c of combattants) {
        if (c.estKO || Math.abs(c.x) > 23) continue;
        const [x, y] = vue.place(c);
        vus += 1;
        if (x < 0 || x > 1 || y < 0 || y > 1) perdus += 1;
      }
    });
  }
  assert.ok(perdus / vus < 0.003, `${perdus} sur ${vus}`);
});
