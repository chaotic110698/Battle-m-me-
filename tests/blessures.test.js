// Dégâts visibles : ce que montre le corps d'après les coups reçus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Blessures } from '../src/render/blessures.js';

const PLACES = { tete: 1.65, torse: 1.3, dos1: 1.0, avantG: 1.1, avantD: 1.1, tibiaG: 0.4, tibiaD: 0.4 };
const NOMS = ['bassin', 'dos1', 'dos2', 'torse', 'cou', 'tete', ...['G', 'D'].flatMap((c) => ['clavicule', 'bras', 'brasV', 'avant', 'avantV', 'main', 'cuisse', 'cuisseV', 'tibia', 'pied', 'orteils'].map((n) => n + c))];

function corps(matiere = 'metal') {
  const os = Object.fromEntries(NOMS.map((nom) => {
    const o = new THREE.Object3D();
    o.position.set(nom.endsWith('G') ? 0.25 : nom.endsWith('D') ? -0.1 : 0, PLACES[nom] ?? 1, 0);
    o.updateMatrixWorld(true);
    return [nom, o];
  }));
  const blessures = new Blessures(os, NOMS, matiere);
  const c = { regles: { mode: 'vies', pv: 150 }, pourcentage: 0, pvRestants: 150 };
  const niveau = (nom) => blessures.valeurs[NOMS.indexOf(nom)].x;
  return {
    blessures, c, niveau,
    coup(degats, y, x = 0) { blessures.encaisser({ x, y }); c.pourcentage += degats; blessures.maj(c, 1 / 60); return this; },
    attendre(images = 60) { for (let i = 0; i < images; i += 1) blessures.maj(c, 1 / 60); return this; },
  };
}

test('Sans dégât, le corps est intact', () => {
  const { blessures } = corps().attendre();
  assert.equal(blessures.pire, 0);
});

test('Un coup marque surtout l\'endroit touché, puis tout le corps s\'abîme avec les dégâts', () => {
  const b = corps().coup(20, 1.7).attendre();
  assert.ok(b.niveau('tete') > 0.25, `tête à ${b.niveau('tete').toFixed(2)}`);
  assert.ok(b.niveau('tete') > b.niveau('tibiaG') * 2, 'les jambes sont presque intactes');
  const avant = b.niveau('tibiaG');
  b.coup(60, 1.7).attendre();
  assert.ok(b.niveau('tibiaG') > avant + 0.15, 'le reste du corps suit');
});

test('Les dégâts visibles montent sans jamais dépasser leur limite', () => {
  const b = corps();
  let avant = 0;
  for (let i = 0; i < 40; i += 1) {
    b.coup(12, 0.4 + (i % 5) * 0.3).attendre(20);
    assert.ok(b.blessures.pire >= avant - 1e-9 && b.blessures.pire <= 0.9);
    avant = b.blessures.pire;
  }
});

test('Une nouvelle vie efface tout d\'un coup', () => {
  const b = corps('sang').coup(80, 1.3).attendre(300);
  assert.ok(b.blessures.ecoulement > 0.3, 'le sang a coulé');
  b.c.pourcentage = 0;
  b.attendre(1);
  assert.equal(b.blessures.pire, 0);
  b.attendre(20);
  assert.ok(b.blessures.ecoulement < 0.01);
});

test('En points de vie, le corps s\'abîme à mesure qu\'ils baissent', () => {
  const b = corps();
  b.c.regles.mode = 'pv';
  b.attendre();
  assert.equal(b.blessures.pire, 0);
  b.c.pvRestants = 30;
  b.attendre();
  assert.ok(b.niveau('torse') > 0.4 && b.niveau('tibiaD') > 0.4);
});

test('Un combat commencé à 300 % montre un corps déjà abîmé, partout', () => {
  const b = corps();
  b.c.pourcentage = 300;
  b.attendre();
  for (const nom of ['tete', 'torse', 'mainG', 'piedD']) assert.ok(b.niveau(nom) > 0.8, nom);
});

test('Le métal rougeoie un instant, le sang met du temps à couler', () => {
  const metal = corps('metal').coup(12, 1.3);
  assert.ok(metal.blessures.ecoulement > 0.5);
  assert.ok(metal.attendre(100).blessures.ecoulement < 0.05);
  const sang = corps('sang').coup(30, 1.3).attendre(6);
  const debut = sang.blessures.ecoulement;
  assert.ok(debut < 0.1 && sang.attendre(240).blessures.ecoulement > debut + 0.2);
});
