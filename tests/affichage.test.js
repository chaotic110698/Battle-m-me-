// L'affichage suit la simulation sans jamais échouer : une erreur ici figerait l'image en plein combat.
// Sans navigateur, ce sont les corps simples (ceux d'un réseau coupé) qui bougent ; le reste du code est le même.
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { IDS, combats } from './temoins.js';
import { banc } from './banc.js';
import { personnage } from '../src/data/personnages.js';

// La liste des fichiers du jeu n'existe que dans une page construite par Vite : ici, aucun fichier n'est trouvé.
registerHooks({
  load(url, contexte, suite) {
    const module = suite(url, contexte);
    return url.endsWith('/render/ressources.js') ? { ...module, source: String(module.source).replace(/import\.meta\.glob\([^;]*\)/, '({})') } : module;
  },
});
const { CombattantVue } = await import('../src/render/combattant.js');
const { Fourreau } = await import('../src/render/fourreau.js');

const vues = (monde, ids) => monde.combattants.map((_, i) => new CombattantVue(i ? personnage(ids[i]).apparenceCible : personnage(ids[i]).apparence));

for (const id of IDS) {
  test(`${id} s'affiche pendant tout un combat, coups donnés et reçus`, () => {
    const { ids, jouer } = combats().find(({ nom }) => nom.startsWith(`manette difficile ${id} `));
    let montrees = null;
    let images = 0;
    jouer((monde, evenements) => {
      montrees ??= vues(monde, ids);
      for (const e of evenements) if (e.type === 'coup') montrees[e.id].encaisser(e);
      monde.combattants.forEach((c, i) => montrees[i].maj(c, 0.5, 1 / 60));
      images += 1;
    });
    assert.ok(images > 600);
  });

  test(`${id} garde un affichage sain quand son bouclier se brise`, () => {
    const b = banc('boxeur', { adversaire: id });
    const montrees = vues(b.monde, ['boxeur', id]);
    const garde = { ...b.commandes.intentions(), bouclier: true };
    for (let i = 0; i < 900; i += 1) {
      b.jouer({ b: i % 9 < 3 ? ['carre'] : [] }, 1, b.m.etourdi ? undefined : garde);
      b.monde.combattants.forEach((c, k) => montrees[k].maj(c, 0.5, 1 / 60));
      if (Math.abs(b.j.x - b.m.x) > 1.2) b.j.placer({ x: b.m.x - 0.9, y: 0, sens: 1 });
      if (b.compte('brisure') && i > 700) break;
    }
    assert.ok(b.compte('brisure') > 0, 'le bouclier devait céder');
  });
}

test('le fourreau de l’Épéiste suit tous ses combats, saisies comprises', () => {
  let gestes = 0;
  for (const { ids, jouer } of combats().filter(({ ids }) => ids.includes('epeiste'))) {
    const fourreaux = ids.map(() => new Fourreau({ bassin: new THREE.Bone() }, new THREE.Vector3(0, 1, 0), {}));
    jouer((monde) => monde.combattants.forEach((c, i) => {
      if (ids[i] !== 'epeiste') return;
      fourreaux[i].maj(c, 1 / 60, 0);
      gestes += Number(c.etat === 'attaque' && !c.action);
      assert.ok(fourreaux[i].geste >= 0 && fourreaux[i].geste <= 1);
    }));
  }
  assert.ok(gestes > 0, 'aucune saisie réussie dans ces combats');
});
