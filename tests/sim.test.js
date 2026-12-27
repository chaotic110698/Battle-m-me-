import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Monde } from '../src/sim/monde.js';
import { intentionsVides } from '../src/sim/intentions.js';
import { verifierMoveset, dureeTotale } from '../src/sim/moveset.js';
import { ARENE } from '../src/data/arena.js';
import { ANIMATIONS } from '../src/data/animations.js';
import { MOVESET_BASE } from '../src/data/movesets/base.js';
import { COMBAT, PHYSIQUE } from '../src/data/config.js';

const nouveauMonde = () => new Monde(ARENE, [
  { nom: 'J1', moveset: MOVESET_BASE },
  { nom: 'Mannequin', moveset: MOVESET_BASE },
]);
const appui = (champs) => [{ ...intentionsVides(), ...champs }];
function attendre(monde, images, intentions) {
  const evenements = [];
  for (let i = 0; i < images; i += 1) evenements.push(...monde.avancer(intentions));
  return evenements;
}
// Place le joueur à portée du mannequin et lance une attaque.
function frapper(monde, attaque, pourcentage = 0) {
  const [j, m] = monde.combattants;
  j.placer({ x: m.x - 1, y: m.y, sens: 1 });
  m.pourcentage = pourcentage;
  attendre(monde, 1);
  const evenements = monde.avancer(appui({ [attaque]: true }));
  evenements.push(...attendre(monde, dureeTotale(MOVESET_BASE[attaque]) + 20));
  return evenements;
}

test('les movesets sont valides et une donnée manquante est signalée', () => {
  assert.doesNotThrow(() => verifierMoveset(MOVESET_BASE, ANIMATIONS));
  assert.throws(() => verifierMoveset({ x: { ...MOVESET_BASE.rapide, degats: undefined } }), /degats/);
});

test('saut, double saut, pas de triple saut', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  attendre(monde, 2);
  monde.avancer(appui({ saut: true }));
  assert.ok(j.vy > 0);
  attendre(monde, 20);
  monde.avancer(appui({ saut: true }));
  assert.ok(j.vy > PHYSIQUE.vitesseDoubleSaut - 1);
  attendre(monde, 20);
  const vy = j.vy;
  monde.avancer(appui({ saut: true }));
  assert.ok(j.vy < vy);
  attendre(monde, 120);
  assert.equal(j.y, 0);
});

test('on traverse par en dessous, on se pose, puis on redescend', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: -4.3, y: 0, sens: 1 });
  attendre(monde, 2);
  monde.avancer(appui({ saut: true }));
  attendre(monde, 90);
  assert.equal(j.y, 2.2);
  monde.avancer(appui({ bas: true }));
  attendre(monde, 60);
  assert.equal(j.y, 0);
  monde.avancer(appui({ bas: true }));
  attendre(monde, 30);
  assert.equal(j.y, 0, 'la plateforme principale ne se traverse pas');
});

test('tomber du bord mène à une éjection puis une réapparition', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: -9, y: 1, sens: -1 });
  const evenements = attendre(monde, 200);
  assert.ok(evenements.some((e) => e.type === 'ko' && e.id === 0));
  assert.ok(evenements.some((e) => e.type === 'reapparition' && e.id === 0));
});

test('une attaque touche une seule fois et ajoute ses dégâts', () => {
  for (const id of ['rapide', 'puissante']) {
    const monde = nouveauMonde();
    const coups = frapper(monde, id).filter((e) => e.type === 'coup');
    assert.equal(coups.length, 1, id);
    assert.equal(monde.combattants[1].pourcentage, MOVESET_BASE[id].degats);
  }
});

test('l’arrêt à l’impact gèle les deux combattants', () => {
  const monde = nouveauMonde();
  const [j, m] = monde.combattants;
  j.placer({ x: m.x - 1, y: 0, sens: 1 });
  attendre(monde, 1);
  monde.avancer(appui({ puissante: true }));
  while (!monde.avancer().some((e) => e.type === 'coup'));
  const image = j.action.image;
  const x = m.x;
  attendre(monde, MOVESET_BASE.puissante.arretImpact);
  assert.equal(j.action.image, image);
  assert.equal(m.x, x);
});

test('l’éjection grandit avec le pourcentage', () => {
  const forces = [0, 50, 100].map((p) => frapper(nouveauMonde(), 'puissante', p).find((e) => e.type === 'coup').force);
  assert.ok(forces[0] < forces[1] && forces[1] < forces[2]);
});

test('le coup puissant éjecte à haut pourcentage, pas à 0 %', () => {
  const ko = (p) => {
    const monde = nouveauMonde();
    const evenements = frapper(monde, 'puissante', p);
    evenements.push(...attendre(monde, 150));
    return evenements.some((e) => e.type === 'ko' && e.id === 1);
  };
  assert.equal(ko(0), false);
  assert.equal(ko(150), true);
});

test('après une éjection le pourcentage repart de zéro', () => {
  const monde = nouveauMonde();
  frapper(monde, 'puissante', 200);
  attendre(monde, 200 + COMBAT.imagesAvantReapparition);
  assert.equal(monde.combattants[1].pourcentage, 0);
});

test('le mannequin se remet à zéro', () => {
  const monde = nouveauMonde();
  const [, m] = monde.combattants;
  frapper(monde, 'puissante');
  m.reinitialiser();
  assert.deepEqual([m.pourcentage, m.x, m.y, m.vx], [0, ARENE.emplacements[1].depart.x, 0, 0]);
});
