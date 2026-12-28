import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capacitesDe } from '../src/commandes/capacites.js';
import { CHARGE } from '../src/data/config.js';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { listeDesCoups } from '../src/ui/coups.js';
import { Crayon } from '../src/render/crayon.js';
import { sonDe } from '../src/son.js';
import { reglagesParDefaut } from '../src/reglages.js';
import { BORD, banc } from './banc.js';

const { moveset } = personnage('stickman');
const { coups, commandes } = moveset;
const nom = (id) => coups[id].nom;
const SPECIALES = ['traitDeGenie', 'flipbook', 'gribouillis', 'gomme', 'finalRuee', 'finalRatures', 'finalPoint'];

test('△ : quatre spéciales et un Smash Final, annoncés dans la liste des coups', () => {
  assert.deepEqual(capacitesDe(moveset).filter((id) => /SPECIAL|SMASH/.test(id)), ['NEUTRAL_SPECIAL', 'SIDE_SPECIAL', 'UP_SPECIAL', 'DOWN_SPECIAL', 'FINAL_SMASH']);
  const { lignes } = listeDesCoups(personnage('stickman'), reglagesParDefaut().manette).find((s) => s.titre.startsWith('Attaques spéciales'));
  for (const id of Object.values(commandes.speciale)) assert.ok(lignes.some((l) => l.nom.startsWith(nom(id))), nom(id));
  // Elles n'appartiennent qu'à lui.
  for (const { id, moveset: autre } of PERSONNAGES.filter((p) => p.id !== 'stickman')) {
    for (const speciale of SPECIALES) assert.ok(!Object.values(autre.coups).some((c) => c.nom === nom(speciale)), `${id} : ${speciale}`);
  }
});

test('△ : la flèche part loin devant lui et s’arrête dans la première cible', () => {
  const tirer = (xm, images = 3) => {
    const b = banc('stickman', { adversaire: 'boxeur' }, { x: 0, xm });
    b.jouer({ b: ['triangle'] }, images);
    b.jouer(null, 60);
    return b;
  };
  for (const xm of [0.8, 2.5, 4.8]) {
    const b = tirer(xm);
    assert.deepEqual(b.lances, [nom('traitDeGenie')]);
    assert.equal(b.coups().length, 1, `à ${xm} m`);
    assert.ok(b.m.vx >= 0 && b.m.x > xm, 'repoussé');
  }
  assert.equal(tirer(6.2).coups().length, 0, 'hors de portée');
  const charge = tirer(6.2, 14 + CHARGE.max);
  assert.equal(charge.coups().length, 1, 'chargée, elle va plus loin');
  assert.ok(charge.m.pourcentage > tirer(2.5).m.pourcentage * 1.8, 'et frappe bien plus fort');
});

test('△ + côté : quatre pages, quatre coups, vers la droite comme vers la gauche', () => {
  for (const sens of [1, -1]) {
    const b = banc('stickman', { adversaire: 'boxeur' }, { x: 0, xm: 1.2 * sens, sens });
    b.appuyer('triangle', { g: [sens, 0] });
    b.jouer(null, 60);
    assert.deepEqual(b.lances, [nom('flipbook')]);
    assert.equal(b.coups().length, 4);
    assert.ok(b.coups().at(-1).niveau !== 'faible', 'la dernière page éjecte');
    assert.ok(b.j.x * sens > 2, 'il a avancé de page en page');
  }
});

test('△ + haut : la tornade l’emporte haut, une fois par saut, puis il retombe sans défense', () => {
  const b = banc('stickman', { adversaire: 'boxeur' }, { x: 0, xm: 0.5 });
  b.appuyer('triangle', { g: [0, 1] });
  let haut = 0;
  b.jusqua(() => { haut = Math.max(haut, b.j.y); return b.j.etat === 'chuteLibre'; }, 90);
  assert.ok(haut > 4 && haut < 5.2, `monté de ${haut} m`);
  assert.ok(b.coups().length >= 5 && b.m.y > 2, 'la cible monte avec lui');
  b.appuyer('triangle', { g: [0, 1] });
  assert.equal(b.j.etat, 'chuteLibre');
});

test('△ + bas : il s’efface, traverse l’adversaire et frappe dans son dos', () => {
  for (const sens of [1, -1]) {
    const b = banc('stickman', { adversaire: 'boxeur' }, { x: 0, xm: 1.3 * sens, sens });
    b.appuyer('triangle', { g: [0, -1] });
    assert.deepEqual(b.lances, [nom('gomme')]);
    const { efface, trajet, intangible } = coups.gomme;
    b.jusqua(() => b.j.action.image >= efface[0], 30);
    assert.ok(b.j.intangible, 'effacé, rien ne le touche');
    assert.ok(intangible[0] <= efface[0] && intangible[1] >= efface[1], 'intangible tant qu’on ne le voit pas');
    b.jusqua(() => b.j.action.image > trajet.debut + trajet.duree, 30);
    assert.ok((b.j.x - b.m.x) * sens > 0.5, 'il est passé derrière');
    b.jouer(null, 30);
    assert.equal(b.coups().length, 1);
    assert.ok(b.m.x * sens < 1.3, 'la cible repart d’où il venait');
  }
  // Rien ne l'atteint pendant qu'il est effacé : le direct du Boxeur passe au travers.
  const direct = personnage('boxeur').moveset.coups.jab1;
  const recevoir = (gomme) => {
    const b = banc('stickman', { adversaire: 'boxeur' }, { x: 0, xm: 0.9 });
    if (gomme) {
      b.j.lancer(coups.gomme);
      b.jusqua(() => b.j.intangible, 20);
    }
    b.m.lancer(direct);
    b.jouer(null, direct.duree.preparation + direct.duree.active);
    return b.j.pourcentage;
  };
  assert.equal(recevoir(true), 0);
  assert.ok(recevoir(false) > 0, 'le même direct le touche quand il est là');
});

test('Smash Final : le trait doit toucher, puis les ratures, puis le point', () => {
  const b = banc('stickman', { adversaire: 'boxeur' }, { x: -1, xm: 1 });
  b.j.donnerSmashFinal();
  b.appuyer('triangle');
  assert.ok(b.commandesVues.includes('FINAL_SMASH'));
  b.jusqua(() => b.compte('ultime') === 1, 80);
  const dessins = new Set();
  b.jusqua(() => { dessins.add(b.j.attaqueEnCours?.dessin); return b.m.y > 2; }, 400);
  assert.ok(dessins.has('ratures') && dessins.has('point'));
  assert.ok(b.m.pourcentage > 35 && b.m.pourcentage < 60, `${b.m.pourcentage} %`);
  assert.equal(b.coups().at(-1).niveau, 'ko');

  const rate = banc('stickman', { adversaire: 'boxeur' }, { x: -6, xm: 7 });
  rate.j.donnerSmashFinal();
  rate.appuyer('triangle');
  rate.jouer(null, 90);
  assert.equal(rate.compte('ultime'), 0);
  assert.equal(rate.m.pourcentage, 0);
});

test('chaque spéciale fait entendre le crayon, la gomme ou l’encre au bon moment', () => {
  for (const id of SPECIALES) {
    for (const [image, son] of coups[id].sons ?? []) {
      assert.equal(sonDe({ type: 'son', son }), son, `${id} : son « ${son} » inconnu`);
      const { preparation, active, recuperation } = coups[id].duree;
      assert.ok(image >= 0 && image < preparation + active + recuperation, id);
    }
  }
  assert.equal(sonDe({ type: 'son', son: 'inconnu' }), null);
  const b = banc('stickman', { adversaire: 'boxeur' }, { x: 0, xm: 6 });
  b.j.lancer(coups.flipbook);
  b.jouer(null, 60);
  assert.deepEqual(b.evenements.filter((e) => e.type === 'son').map((e) => e.son), ['page', 'page', 'page', 'page']);
});

test('crayon : chaque coup laisse un dessin qui le suit, puis s’efface', () => {
  const h = 1 / 60;
  for (const sens of [1, -1]) {
    // Le point ne tombe qu'au bout des ratures : il est vu dans leur suite.
    for (const id of SPECIALES.filter((s) => coups[s].dessin && s !== 'finalPoint')) {
      const b = banc('stickman', { adversaire: 'boxeur' }, { x: 0, xm: 1.5 * sens, sens });
      const crayon = new Crayon(0x2ff0dc);
      b.j.lancer(coups[id]);
      const voir = (visible = true) => {
        const { j } = b;
        const coup = j.attaqueEnCours;
        crayon.maj(h, j, { coup, image: j.action?.image ?? 0, x: j.x, y: j.y, main: { x: j.x + 0.6 * sens, y: j.y + 1.3, z: 0 }, visible });
        const montres = crayon.objets.filter((o) => o.visible);
        for (const { geometry, position, scale } of montres) {
          const { array } = geometry.attributes.position;
          assert.ok(array.every(Number.isFinite) && [...position, ...scale].every(Number.isFinite), `${id} : tracé impossible`);
        }
        return montres;
      };
      const vus = new Set();
      for (let i = 0; i < 300 && b.j.action; i += 1) { if (voir().length) vus.add(b.j.attaqueEnCours.nom + b.j.attaqueEnCours.dessin); b.jouer(null); }
      assert.ok(vus.has(nom(id) + coups[id].dessin), `${id} ne dessine rien`);
      if (id === 'finalRatures') assert.ok(vus.has(`${nom(id)}point`), 'le point est dessiné');
      for (let i = 0; i < 60; i += 1) voir();
      assert.equal(voir().length, 0, `${id} : le dessin reste à l’écran`);
      crayon.detruire();
    }
  }
});

test('au rebord : □ le fait remonter en balayant l’adversaire qui l’attendait', () => {
  const b = banc('stickman', { adversaire: 'boxeur' });
  b.placer({ x: BORD + 0.6, y: 1.5, sens: -1, xm: BORD - 1.4 });
  b.jusqua(() => b.j.rebord, 60);
  b.jouer(null, 14);
  b.appuyer('carre');
  b.jouer(null, 40);
  assert.deepEqual(b.lances, [nom('retourLigne')]);
  assert.equal(b.coups().length, 1);
  assert.ok(b.m.pourcentage > 0 && b.j.sol);
  const { lignes } = listeDesCoups(personnage('stickman'), reglagesParDefaut().manette)[0];
  assert.ok(lignes.some((l) => l.nom === nom('retourLigne') && l.commande.endsWith('au rebord') && !l.commande.includes('terre')));
});

test('l’esquive laisse passer un coup, et le bouclier seul ne la déclenche pas', () => {
  const subir = (entree) => {
    const b = banc('stickman', { adversaire: 'boxeur' }, { x: 0, xm: 1, sens: 1 });
    b.jouer({ b: ['r2'] }, 4);
    b.jouer(entree, 2);
    b.m.sens = -1;
    b.m.lancer(personnage('stickman').moveset.coups.poing1);
    b.jouer(entree, 12);
    return b;
  };
  const pare = subir({ b: ['r2'] });
  assert.ok(pare.j.enGarde && pare.j.pourcentage > 0, 'le bouclier laisse un peu de dégâts');
  const passe = subir({ b: ['r2'], g: [0, -1] });
  assert.equal(passe.j.pourcentage, 0);
});
