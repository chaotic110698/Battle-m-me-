// Les huit teintes de chaque personnage, et qui porte laquelle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { NOMBRE_TEINTES, ORIGINES, TEINTES, couleurDe, tenue, zonesDe } from '../src/data/teintes.js';
import { camps } from '../src/ui/camps.js';
import { chargerReglages, reglagesParDefaut, sauverReglages } from '../src/reglages.js';

const TOUTES = Array.from({ length: NOMBRE_TEINTES }, (_, n) => n);
const fichier = (nom) => existsSync(new URL(`../src/assets/${nom}`, import.meta.url));

// Écart entre deux couleurs tel que l'œil le perçoit (CIELAB) : 2 se devine, 20 saute aux yeux.
function lab(c) {
  const [r, g, b] = [c >> 16, (c >> 8) & 255, c & 255].map((v) => (v <= 10 ? v / 3294 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089]
    .map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const ecart = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

test('chaque personnage a huit teintes, que l’on distingue d’un coup d’œil', () => {
  assert.equal(NOMBRE_TEINTES, 8);
  for (const { id } of PERSONNAGES) {
    const liste = TEINTES[id];
    assert.equal(liste.length, NOMBRE_TEINTES, id);
    assert.equal(new Set(liste.map((t) => t.nom)).size, NOMBRE_TEINTES, `${id} : des noms différents`);
    for (const a of TOUTES) {
      for (const b of TOUTES.slice(a + 1)) {
        const [p, q] = [liste[a].pastille, liste[b].pastille];
        assert.ok(Math.max(ecart(p[0], q[0]), ecart(p[1], q[1])) > 24, `${id} : « ${liste[a].nom} » et « ${liste[b].nom} » se ressemblent`);
      }
    }
  }
});

test('les deux premières teintes sont les tenues d’avant ; les six autres n’en changent que les couleurs', () => {
  for (const fiche of PERSONNAGES) {
    assert.equal(tenue(fiche), fiche.apparence);
    assert.equal(tenue(fiche, 0), fiche.apparence);
    assert.equal(tenue(fiche, 1), fiche.apparenceCible);
    assert.equal(couleurDe(fiche, 0), fiche.teinte);
    assert.equal(couleurDe(fiche, 1), fiche.teinte);
    for (const n of TOUTES.slice(2)) {
      const habit = tenue(fiche, n);
      assert.equal(habit.teinte, n);
      assert.ok(!habit.cible, 'la seconde tenue a sa propre image');
      assert.match(couleurDe(fiche, n), /^#[0-9a-f]{6}$/);
      for (const [cle, valeur] of Object.entries(fiche.apparence)) {
        const nouvelle = habit[cle];
        assert.equal(typeof nouvelle, typeof valeur, `${fiche.id} : ${cle}`);
        if (['style', 'objets', 'matiere', 'sac', 'sourire', 'electrique', 'savant', 'fauteuil', 'procedural', 'naturaliste', 'physicien', 'dormeur'].includes(cle)) assert.deepEqual(nouvelle, valeur, `${fiche.id} : ${cle}`);
        if (cle === 'lambeaux') assert.equal(nouvelle.length, valeur.length, `${fiche.id} : un morceau d’étoffe par zone abîmée`);
      }
    }
  }
});

test('chaque teinte a de quoi s’afficher : ses zones, leur carte et ses portraits', () => {
  for (const { id, apparence } of PERSONNAGES) {
    const modeles = apparence.fauteuil ? [id, `${id}-fauteuil`] : [id];
    for (const modele of modeles) {
      if (!apparence.procedural) assert.ok(fichier(`modeles/${modele}-zones.webp`), `${modele} : pas de carte des zones`);
      assert.equal(ORIGINES[modele].length, 3);
      for (const n of [0, 1]) assert.equal(zonesDe(modele, n), undefined, 'les deux premières ont leur image');
      for (const n of TOUTES.slice(2)) assert.equal(zonesDe(modele, n).length, 3, `${modele} : teinte ${n}`);
    }
    for (const suite of ['', '-cible', '-3', '-4', '-5', '-6', '-7', '-8']) {
      for (const cadre of ['corps', 'tete']) assert.ok(fichier(`portraits/${id}${suite}-${cadre}.webp`), `portrait ${id}${suite}-${cadre}`);
    }
  }
  assert.equal(zonesDe('stickman-robot', 3), undefined, 'un modèle inconnu garde son image');
});

test('sans rien choisir, chacun porte ce qu’il portait avant les teintes', () => {
  const combat = { mode: 'vies' };
  const entrainement = { mode: 'entrainement' };
  const portees = (choix, regles) => camps(choix, regles, 'normal').map((c) => c.teinte);
  for (const { id: joueur } of PERSONNAGES) {
    for (const { id: adversaire } of PERSONNAGES) {
      assert.deepEqual(portees({ joueur, adversaire }, combat), [0, joueur === adversaire ? 1 : 0]);
      assert.deepEqual(portees({ joueur, adversaire }, entrainement), [0, 1]);
      const { teintes } = reglagesParDefaut();
      assert.deepEqual(portees({ joueur, adversaire, teintes: { joueur: teintes.joueur[joueur], adversaire: teintes.adversaire[adversaire] } }, combat), [0, joueur === adversaire ? 1 : 0]);
      assert.deepEqual(portees({ joueur, adversaire, teintes: { joueur: teintes.joueur[joueur], adversaire: teintes.mannequin[adversaire] } }, entrainement), [0, 1]);
    }
  }
});

test('deux fois le même personnage ne porte jamais deux fois la même teinte', () => {
  for (const joueur of TOUTES) {
    for (const adversaire of TOUTES) {
      const [a, b] = camps({ joueur: 'tesla', adversaire: 'tesla', teintes: { joueur, adversaire } }, { mode: 'vies' }, 'normal');
      assert.equal(a.teinte, joueur, 'le premier garde la sienne');
      assert.notEqual(b.teinte, a.teinte);
      if (joueur !== adversaire) assert.equal(b.teinte, adversaire, 'la seconde ne change que si elle est prise');
      assert.ok(TOUTES.includes(b.teinte));
      const differents = camps({ joueur: 'tesla', adversaire: 'boxeur', teintes: { joueur, adversaire } }, { mode: 'vies' }, 'normal');
      assert.deepEqual(differents.map((c) => c.teinte), [joueur, adversaire], 'deux personnages différents portent ce qu’ils veulent');
    }
  }
});

test('la teinte de chaque personnage est retenue, et une teinte inconnue ne bloque rien', () => {
  const stock = new Map();
  globalThis.localStorage = { getItem: (k) => stock.get(k) ?? null, setItem: (k, v) => stock.set(k, v) };
  const reglages = reglagesParDefaut();
  assert.deepEqual(Object.keys(reglages.teintes.joueur).sort(), PERSONNAGES.map((p) => p.id).sort());
  reglages.teintes.joueur.boxeur = 5;
  sauverReglages(reglages);
  assert.equal(chargerReglages().teintes.joueur.boxeur, 5);
  assert.equal(chargerReglages().teintes.joueur.tesla, 0);
  const [a, b] = camps({ joueur: 'boxeur', adversaire: 'boxeur', teintes: { joueur: 12, adversaire: -1 } }, { mode: 'vies' }, 'normal');
  assert.deepEqual([a.teinte, b.teinte], [0, 1]);
  assert.equal(couleurDe(personnage('boxeur'), a.teinte), personnage('boxeur').teinte);
});
