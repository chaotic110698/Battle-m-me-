// La manette virtuelle : ce que font les doigts, y compris quand le navigateur oublie d'annoncer leur départ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Doigts } from '../src/input/doigts.js';

// Un écran où l'on pose, glisse et lève des doigts. `perdre` : le doigt part, mais personne n'est prévenu.
class Ecran {
  constructor() {
    this.doigts = new Doigts(['gauche', 'droit']);
    this.poses = [];
  }

  poser(id, sur, x = 100, y = 100) {
    this.poses.push({ id, sur, x, y });
    this.doigts.lire(this.poses, { neufs: [id] });
    return this;
  }

  glisser(id, dx, dy, pas = 10) {
    const doigt = this.poses.find((d) => d.id === id);
    for (let i = 0; i < pas; i += 1) {
      doigt.x += dx / pas;
      doigt.y += dy / pas;
      this.doigts.lire(this.poses, { mobiles: [id] });
    }
    return this;
  }

  lever(id) {
    this.perdre(id);
    this.doigts.lire(this.poses);
    return this;
  }

  perdre(id) {
    this.poses = this.poses.filter((d) => d.id !== id);
    return this;
  }

  stick(nom = 'gauche') {
    return this.doigts.inclinaison(nom).map((v) => Math.round(v * 100) / 100 + 0);
  }

  get tenus() {
    return [...this.doigts.tenus].sort().join(' ');
  }
}

test('le stick s’incline depuis le point touché, puis revient au centre quand le doigt se lève', () => {
  const e = new Ecran().poser(1, 'gauche', 60, 300);
  assert.deepEqual(e.stick(), [0, 0]);
  assert.deepEqual(e.glisser(1, 22, 0).stick(), [0.5, 0]);
  assert.deepEqual(e.glisser(1, 22, 0).stick(), [1, 0]);
  assert.deepEqual(e.lever(1).stick(), [0, 0]);
});

test('le pouce a glissé loin : repartir dans l’autre sens répond tout de suite', () => {
  const e = new Ecran().poser(1, 'gauche').glisser(1, 200, 0, 40);
  assert.deepEqual(e.stick(), [1, 0]);
  assert.ok(e.glisser(1, -60, 0).stick()[0] <= 0, 'déjà au centre après 60 pixels');
  assert.deepEqual(e.glisser(1, -40, 0).stick(), [-1, 0]);
});

test('une petite hésitation du pouce à fond ne ralentit pas la course', () => {
  const e = new Ecran().poser(1, 'gauche').glisser(1, 120, 0);
  assert.deepEqual(e.glisser(1, -7, 0).stick(), [1, 0]);
});

test('départ d’un doigt jamais annoncé : le prochain geste, n’importe où, libère le stick', () => {
  const e = new Ecran().poser(1, 'gauche').glisser(1, 0, -60).perdre(1);
  assert.deepEqual(e.stick(), [0, -1], 'personne n’est encore prévenu');
  assert.deepEqual(e.poser(2, '0', 700, 300).stick(), [0, 0]);
  assert.equal(e.tenus, '0');
  assert.deepEqual(e.lever(2).poser(3, null, 400, 200).tenus, '');
});

test('doigt fantôme resté dans la liste : un doigt neuf reprend le stick, et le fantôme ne revient pas', () => {
  const e = new Ecran().poser(1, 'gauche').glisser(1, 60, 0);
  // Le doigt 1 n'est plus là, mais l'écran le croit toujours posé.
  assert.deepEqual(e.poser(2, 'gauche', 90, 310).stick(), [0, 0]);
  assert.deepEqual(e.glisser(2, -44, 0).stick(), [-1, 0]);
  assert.deepEqual(e.lever(2).stick(), [0, 0]);
  assert.deepEqual(e.poser(3, '2').stick(), [0, 0]);
  assert.deepEqual(e.poser(4, 'gauche', 80, 300).glisser(4, 0, -44).stick(), [0, -1]);
});

test('deux vrais pouces sur le stick : celui qui bouge encore garde la main', () => {
  const e = new Ecran().poser(1, 'gauche').poser(2, 'gauche', 120, 100).lever(2);
  assert.deepEqual(e.stick(), [0, 0]);
  assert.deepEqual(e.glisser(1, 44, 0, 1).glisser(1, 44, 0).stick(), [1, 0]);
});

test('un autre doigt qui bouge ne change rien au stick, pas même d’un arrondi', () => {
  const e = new Ecran().poser(1, 'gauche').glisser(1, 37, -48, 1);
  const avant = e.doigts.inclinaison('gauche');
  e.poser(2, '0', 700, 300).glisser(2, 9, 4).lever(2);
  assert.deepEqual(e.doigts.inclinaison('gauche'), avant);
});

test('les deux sticks et les boutons vivent ensemble', () => {
  const e = new Ecran().poser(1, 'gauche').glisser(1, 44, 0).poser(2, 'droit', 600, 300).glisser(2, 0, -44).poser(3, '2', 700, 300);
  assert.deepEqual([e.stick('gauche'), e.stick('droit'), e.tenus], [[1, 0], [0, -1], '2']);
  assert.deepEqual([e.lever(2).stick('droit'), e.stick('gauche'), e.tenus], [[0, 0], [1, 0], '2']);
});

test('un tapotement trop bref pour être lu n’est pas perdu', () => {
  const e = new Ecran().poser(1, '0').lever(1);
  assert.equal(e.tenus, '');
  assert.deepEqual([...e.doigts.brefs], ['0']);
});

test('bouton coincé par un doigt fantôme : rappuyer dessus puis lever le relâche', () => {
  const e = new Ecran().poser(1, '7');
  assert.equal(e.poser(2, '7').tenus, '7');
  assert.equal(e.lever(2).tenus, '');
});

test('l’application passe à l’arrière-plan : tout est relâché', () => {
  const e = new Ecran().poser(1, 'gauche').glisser(1, 44, 0).poser(2, '7');
  e.doigts.relacher();
  assert.deepEqual([e.stick(), e.tenus, e.doigts.brefs.size], [[0, 0], '', 0]);
});
