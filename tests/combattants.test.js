// Le choix des combattants : la grille des icônes, et un portrait qui ne montre jamais le personnage d'avant.
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Sans Vite, aucun fichier n'est trouvé : chaque adresse est ici le nom du fichier demandé.
registerHooks({
  load(url, contexte, suite) {
    const module = suite(url, contexte);
    if (!url.endsWith('/render/ressources.js')) return module;
    return { ...module, source: String(module.source).replace(/import\.meta\.glob\([^;]*\)/, 'new Proxy({}, { get: (_, nom) => nom })') };
  },
});
const { grille, montrerPortrait, roster } = await import('../src/ui/combattants.js');
const { PERSONNAGES } = await import('../src/data/personnages.js');

// Une carte dont on décide quand l'image finit de charger.
function fausseCarte() {
  const classes = new Set();
  const lectures = [];
  const image = {
    dataset: {},
    src: '',
    decode() { return new Promise((finir, rater) => { lectures.push({ src: image.src, finir, rater }); }); },
  };
  return { image, lectures, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) }, querySelector: () => image, get charge() { return classes.has('charge'); } };
}

test('la grille a une place pour chacun, sans rangée vide', () => {
  for (const debout of [false, true]) {
    for (let n = 1; n <= 40; n += 1) {
      const [colonnes, rangees] = grille(n, debout);
      assert.ok(colonnes * rangees >= n && colonnes * (rangees - 1) < n, `${n} : ${colonnes} × ${rangees}`);
    }
  }
  assert.deepEqual(grille(7), [4, 2]);
  assert.deepEqual(grille(7, true), [3, 3]);
});

test('chaque personnage a une seule icône', () => {
  const html = roster();
  for (const { id } of PERSONNAGES) assert.equal(html.split(`data-id="${id}"`).length, 2, id);
});

test('changer de personnage cache l’ancien jusqu’à ce que le nouveau soit prêt', async () => {
  const carte = fausseCarte();
  const premier = montrerPortrait(carte, 'boxeur', 0);
  assert.ok(carte.charge);
  carte.lectures[0].finir();
  await premier;
  assert.ok(!carte.charge);

  const second = montrerPortrait(carte, 'tesla', 0);
  assert.ok(carte.charge, 'le boxeur disparaît tout de suite');
  assert.match(carte.image.src, /tesla/);
  carte.lectures[1].finir();
  await second;
  assert.ok(!carte.charge);
  await montrerPortrait(carte, 'tesla', 0);
  assert.equal(carte.lectures.length, 2, 'rien de neuf : rien à relire');
});

test('deux choix rapprochés : seul le dernier compte', async () => {
  const carte = fausseCarte();
  const ancien = montrerPortrait(carte, 'boxeur', 0);
  const nouveau = montrerPortrait(carte, 'tesla', 0);
  carte.lectures[0].rater(new Error('remplacée'));
  await ancien;
  assert.ok(carte.charge, 'on attend toujours Tesla');
  carte.lectures[1].finir();
  await nouveau;
  assert.ok(!carte.charge);
});

test('une teinte ne fait pas clignoter la carte, sauf si le personnage charge encore', async () => {
  const carte = fausseCarte();
  montrerPortrait(carte, 'boxeur', 0);
  const teint = montrerPortrait(carte, 'boxeur', 3);
  assert.ok(carte.charge);
  carte.lectures[1].finir();
  await teint;
  montrerPortrait(carte, 'boxeur', 4);
  assert.ok(!carte.charge);
});

test('une image introuvable retire le logo, et sera redemandée', async () => {
  const carte = fausseCarte();
  const essai = montrerPortrait(carte, 'boxeur', 0);
  carte.lectures[0].rater(new Error('réseau'));
  await essai;
  assert.ok(!carte.charge);
  montrerPortrait(carte, 'boxeur', 0);
  assert.equal(carte.lectures.length, 2);
  assert.ok(carte.charge);
});
