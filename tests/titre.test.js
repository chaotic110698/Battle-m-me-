// L'écran titre : tout appui y mène au menu, d'où qu'il vienne ; et le logo, entier et net à toutes les tailles.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');
const NOM = 'LMAO : Legendary Meme Arena Odyssey';

const classes = () => ({ add() {}, remove() {}, contains: () => false, toggle() {} });
const ecouteurs = {};
globalThis.window ??= {};
window.addEventListener = (type, suite) => { ecouteurs[type] = suite; };
globalThis.document = { body: { dataset: {}, classList: classes() }, querySelector: () => ({ style: {}, classList: classes(), hidden: true }) };
const { Navigation } = await import('../src/ui/navigation.js');

let clics;
let retours;
let navigation;
beforeEach(() => {
  clics = 0;
  retours = 0;
  document.body.dataset = {};
  navigation = new Navigation({ surRetour() { retours += 1; }, surPause() {} });
  const bouton = { classList: classes(), click() { clics += 1; }, matches: () => false, closest: () => null, scrollIntoView() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) };
  navigation.ouvrir({ classList: classes(), querySelectorAll: () => [bouton], matches: (s) => s === '.accueil' });
});

const touche = (code, plus = {}) => {
  const e = { code, arrete: false, preventDefault() { this.arrete = true; }, ...plus };
  ecouteurs.keydown(e);
  return e;
};

test('au clavier, n’importe quelle touche démarre', () => {
  for (const code of ['Enter', 'Space', 'KeyP', 'Digit4', 'Escape', 'ArrowUp', 'Tab', '']) {
    clics = 0;
    assert.ok(touche(code).arrete, code);
    assert.equal(clics, 1, code);
  }
  assert.equal(retours, 0, 'Échap démarre aussi, sans chercher un écran d’avant');
  assert.equal(document.body.dataset.entree, 'clavier');
});

test('les touches du navigateur et du système restent à eux', () => {
  for (const code of ['F2', 'F5', 'F12', 'ShiftLeft', 'ControlRight', 'MetaLeft', 'CapsLock', 'AudioVolumeUp', 'PrintScreen']) assert.ok(!touche(code).arrete, code);
  touche('KeyR', { ctrlKey: true });
  touche('Escape', { repeat: true }); // encore enfoncée depuis le menu
  assert.equal(clics, 0);
});

// `brute` : ce qu'annonce le navigateur ; le jeu n'en range que 17 boutons (voir input/dispositions.js).
const pad = (enfonce, nombre = 17) => {
  const brute = { buttons: Array.from({ length: nombre }, (_, i) => ({ pressed: i === enfonce })) };
  return { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => brute.buttons[i]), suivi: { brute } };
};

test('à la manette, n’importe quel bouton démarre, une seule fois', () => {
  for (let i = 0; i < 20; i += 1) {
    clics = 0;
    navigation.maj(0, [pad(-1, 20)]);
    assert.equal(clics, 0);
    for (let image = 1; image < 90; image += 1) navigation.maj(image * 16, [pad(i, 20)]);
    assert.equal(clics, 1, `bouton ${i}`);
  }
  assert.equal(document.body.dataset.entree, 'manette');
});

test('un bouton encore enfoncé en arrivant ne démarre pas', () => {
  navigation.ignorerAppuis(300);
  navigation.maj(0, [pad(1)]);
  navigation.maj(16, [pad(1)]);
  assert.equal(clics, 0);
  navigation.maj(32, [pad(-1)]);
  navigation.maj(48, [pad(1)]);
  assert.equal(clics, 1);
});

test('la page porte le nom du jeu, et son logo dès l’ouverture', () => {
  const page = lire('index.html');
  assert.ok(page.includes(`<title>${NOM}</title>`));
  assert.match(page, /apple-mobile-web-app-title" content="LMAO"/);
  assert.match(page, /id="chargement"[^]*<img class="logo" src="\/src\/assets\/logo\.svg" alt="LMAO"/);
  for (const fichier of ['index.html', 'README.md', 'src/ui/menus.js', 'src/ui/combattants.js', 'serveur/src/index.js']) assert.doesNotMatch(lire(fichier), /battle<?\S* *(<span>)?m[êe]me/i, fichier);
});

test('le logo est un tracé, et rien n’en dépasse', () => {
  const svg = lire('src/assets/logo.svg');
  assert.doesNotMatch(svg, /<(image|text)\b/, 'ni pixels, ni police à attendre');
  const [x, y, largeur, hauteur] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const bord = Number(svg.match(/stroke-width="(\d+)"/)[1]) / 2;
  const relief = Math.max(...[...svg.matchAll(/ y="(\d+)"/g)].map(([, v]) => Number(v)));
  // Les commandes du tracé, toutes en coordonnées absolues : M et L (souvent sous-entendu), H, V.
  const [xs, ys] = [[], []];
  for (const [, commande, suite] of svg.match(/ d="([^"]+)"/)[1].matchAll(/([A-Z])([^A-Z]*)/g)) {
    assert.match(commande, /[MLHVZ]/);
    const n = suite.match(/-?\d+/g)?.map(Number) ?? [];
    if (commande === 'H') xs.push(...n);
    else if (commande === 'V') ys.push(...n);
    else n.forEach((v, i) => (i % 2 ? ys : xs).push(v));
  }
  assert.ok(Math.min(...xs) - bord >= x && Math.max(...xs) + bord <= x + largeur, 'à gauche et à droite');
  assert.ok(Math.min(...ys) - bord >= y && Math.max(...ys) + relief + bord <= y + hauteur, 'en haut et en bas');
});
