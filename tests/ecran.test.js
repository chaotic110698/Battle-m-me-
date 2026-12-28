// Téléphone : rien ne doit zoomer la page, et la taille du jeu ne dépend pas du zoom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ecran, interdireZoom, suivreEcran } from '../src/ecran.js';

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');

// Une page réduite à ses écouteurs. `geste` dit si le navigateur a été empêché d'y répondre à sa façon.
function page(enJeu) {
  const ecouteurs = {};
  interdireZoom(() => enJeu, {
    addEventListener(type, agir, { passive }) {
      assert.equal(passive, false, `${type} : un écouteur passif ne peut rien empêcher`);
      ecouteurs[type] = agir;
    },
  });
  return (type, { doigts = 1, bouton = false } = {}) => {
    let bloque = false;
    ecouteurs[type]?.({ touches: { length: doigts }, target: { closest: (s) => (bouton && s === 'button' ? {} : null) }, preventDefault: () => { bloque = true; } });
    return bloque;
  };
}

test('en combat, un doigt ne sert qu’à jouer : ni zoom ni défilement', () => {
  const geste = page(true);
  for (const type of ['touchstart', 'touchmove', 'touchend']) assert.ok(geste(type), type);
  for (const type of ['touchstart', 'touchmove', 'touchend']) assert.ok(!geste(type, { bouton: true }), `${type} sur la pause`);
});

test('dans les menus, un doigt appuie et fait défiler ; deux doigts ne zooment pas', () => {
  const geste = page(false);
  for (const type of ['touchstart', 'touchmove', 'touchend']) assert.ok(!geste(type), type);
  assert.ok(geste('touchmove', { doigts: 2 }));
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) assert.ok(geste(type), type);
});

test('la page elle-même refuse le zoom', () => {
  const [, contenu] = lire('index.html').match(/name="viewport" content="([^"]+)"/);
  for (const regle of ['maximum-scale=1', 'user-scalable=no']) assert.ok(contenu.includes(regle), regle);
  const styles = lire('src/style.css');
  assert.match(styles, /\* \{[^}]*touch-action: pan-x pan-y;/);
  assert.match(styles, /\.virtuelle \* \{ touch-action: none; \}/);
});

test('la taille du jeu est celle de son cadre, jamais celle de la fenêtre zoomée', () => {
  let mesurer;
  globalThis.ResizeObserver = class {
    constructor(f) { mesurer = f; }
    observe() {}
  };
  const cadre = { clientWidth: 852, clientHeight: 393 };
  suivreEcran(cadre);
  assert.deepEqual(ecran, { largeur: 852, hauteur: 393 });
  Object.assign(cadre, { clientWidth: 393, clientHeight: 852 });
  mesurer();
  assert.deepEqual(ecran, { largeur: 393, hauteur: 852 });
  Object.assign(cadre, { clientWidth: 0, clientHeight: 0 }); // page masquée
  mesurer();
  assert.deepEqual(ecran, { largeur: 393, hauteur: 852 });
  delete globalThis.ResizeObserver;

  const sources = readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js') && f !== 'ecran.js');
  for (const f of sources) assert.doesNotMatch(lire(`src/${f}`), /inner(Width|Height)/, f);
});
