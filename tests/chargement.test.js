// Les écrans de chargement : une barre qui dit vrai, et une affiche seulement quand le combat se fait attendre.
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARENE } from '../src/data/arena.js';
import { personnage } from '../src/data/personnages.js';

// Sans Vite, aucun fichier n'est trouvé (voir affichage.test.js) : ceux de ces essais se lisent à la demande.
registerHooks({
  load(url, contexte, suite) {
    const module = suite(url, contexte);
    if (!url.endsWith('/render/ressources.js')) return module;
    return { ...module, source: `${String(module.source).replace(/import\.meta\.glob\([^;]*\)/, '({})')}\nexport const lire = unique;` };
  },
});
const { avancement, lire, releve } = await import('../src/render/ressources.js');
const { Chargement } = await import('../src/ui/chargement.js');

const attendre = (ms) => new Promise((fin) => { setTimeout(fin, ms); });
const fichier = (nom) => {
  let finir;
  let rater;
  lire(nom, () => new Promise((oui, non) => { finir = () => oui({}); rater = non; })).catch(() => {});
  return { finir: () => { finir(); return attendre(0); }, rater: () => { rater(new Error('réseau')); return attendre(0); } };
};

// Ce qu'il faut d'une page pour y montrer un chargement.
function page(classes = '') {
  const barre = { style: {} };
  return {
    barre,
    className: classes,
    innerHTML: classes && '<div class="barre"><i></i></div>',
    classList: { remove(nom) { this.page.className = this.page.className.split(' ').filter((c) => c !== nom).join(' '); } },
    matches(s) { return s.split('.').filter(Boolean).every((c) => this.className.split(' ').includes(c)); },
    querySelector() { return this.innerHTML.includes('class="barre"') ? barre : null; },
  };
}
function chargement(classes) {
  const racine = page(classes);
  racine.classList.page = racine;
  return { racine, ecran: new Chargement(racine) };
}
const combat = [ARENE, [personnage('boxeur'), personnage('tesla')], [{ cle: 'joueur', nom: 'J1', teinte: 0 }, { cle: 'adversaire', nom: 'Bot', teinte: 0 }]];

test('l’avancement ne compte que ce qui restait à lire, échecs compris', async () => {
  await fichier('a').finir();
  const depuis = releve();
  assert.equal(avancement(depuis), 1, 'rien à lire : rien à attendre');
  const [b, c] = [fichier('b'), fichier('c')];
  assert.equal(avancement(depuis), 0);
  await b.finir();
  assert.equal(avancement(depuis), 0.5);
  await c.rater();
  assert.equal(avancement(depuis), 1, 'un fichier manquant ne bloque pas la barre');
});

test('la barre de l’ouverture avance sans jamais reculer', async () => {
  const { racine, ecran } = chargement('visible ouverture');
  assert.ok(ecran.ouverture);
  const d = fichier('d');
  ecran.maj();
  assert.equal(ecran.part, 0);
  await d.finir();
  ecran.maj();
  const avant = ecran.part;
  assert.ok(avant > 0);
  const e = fichier('e');
  ecran.maj();
  assert.equal(ecran.part, avant);
  await e.finir();
  await ecran.fermer();
  assert.ok(!ecran.ouverture);
  await attendre(450);
  assert.equal(racine.innerHTML, '', 'ses images sont rendues');
});

test('un combat déjà prêt passe par un simple fondu, sans affiche ni attente', async () => {
  const { racine, ecran } = chargement();
  const debut = performance.now();
  await ecran.ouvrir(...combat);
  assert.ok(ecran.actif);
  assert.equal(racine.className, 'visible voile-noir');
  await ecran.fermer();
  assert.ok(performance.now() - debut < 300);
  assert.ok(!ecran.actif);
  await attendre(350);
  assert.ok(!racine.matches('.visible'), 'l’affiche ne vient pas après coup');
});

test('un combat qui se fait attendre montre son affiche, le temps de la voir', async () => {
  const { racine, ecran } = chargement();
  await ecran.ouvrir(...combat);
  await attendre(200);
  assert.match(racine.innerHTML, /versus/);
  const debut = performance.now();
  await ecran.fermer();
  assert.ok(performance.now() - debut > 500);
  assert.ok(!racine.matches('.visible'));
});
