import { test } from 'node:test';
import assert from 'node:assert/strict';
import { personnage } from '../src/data/personnages.js';
import { ARENE } from '../src/data/arena.js';
import { bot } from '../src/data/bots.js';
import { Bot } from '../src/ia/bot.js';
import { zonesActives } from '../src/sim/combat.js';
import { intentionsVides } from '../src/sim/intentions.js';
import { tirDe } from '../src/sim/moveset.js';
import { reglagesParDefaut } from '../src/reglages.js';
import { listeDesCoups } from '../src/ui/coups.js';
import { BORD, banc } from './banc.js';

const { moveset } = personnage('einstein');
const { coups } = moveset;
const nom = (id) => coups[id].nom;
const proche = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, message ?? `${a} au lieu de ${b}`);
const tirsDe = (b) => b.monde.projectiles;
const PALIERS = coups.photoelectrique.tir.paliers.map(({ des = 0 }) => des);
const vers = (axeX) => ({ ...intentionsVides(), axeX });
// Le plus loin où un coup touche un adversaire debout, au sol.
function portee(id, sens = 1) {
  let loin = 0;
  for (let xm = 0.4; xm < 5; xm += 0.05) {
    const b = banc('einstein', {}, { x: 0, xm: xm * sens });
    b.j.lancer(coups[id]);
    b.jouer(null, 40);
    if (b.coups().length) loin = xm;
  }
  return loin;
}
// Garde △ juste assez longtemps pour atteindre ce palier, et s'arrête quand la lumière part.
function lancerLumiere(palier, position, options) {
  const b = banc('einstein', options, { x: -3, xm: 3, ...position });
  const images = palier ? coups.photoelectrique.duree.preparation + PALIERS[palier] + 2 : 3;
  for (let i = 0; i < images && !tirsDe(b).length; i += 1) b.jouer({ b: ['triangle'] });
  b.jusqua(() => tirsDe(b).length > 0, 30);
  return b;
}
// Ouvre la zone de temps ralenti autour de lui.
function ralentir(position, options) {
  const b = banc('einstein', { adversaire: 'boxeur', ...options }, { x: 0, xm: 2, ...position });
  b.appuyer('triangle', { g: [0, -1] });
  b.jusqua(() => b.monde.zones.length > 0, 30);
  return b;
}

// ---------- attaques classiques ----------
test('□ □ □ : un coude, un livre, puis ses pages repoussent', () => {
  const b = banc('einstein');
  for (let i = 0; i < 3; i += 1) { b.appuyer('carre'); b.jouer(null, 8); }
  b.jouer(null, 40);
  assert.deepEqual(b.lances, ['coude', 'livre', 'demonstration'].map(nom));
  proche(b.m.pourcentage, coups.coude.degats + coups.livre.degats + coups.demonstration.degats);
  assert.ok(b.m.x > 1.4, `repoussé jusqu’à ${b.m.x.toFixed(2)} m`);
});

test('côté + □ : l’espace courbé touche un peu plus loin qu’un coup, et pousse dans la direction', () => {
  assert.ok(portee('courbure') > portee('coude') + 0.5 && portee('courbure') < 3, `${portee('courbure').toFixed(2)} m`);
  for (const sens of [1, -1]) {
    const b = banc('einstein', {}, { x: 0, xm: 1.6 * sens, sens });
    b.jouer({ g: [0.5 * sens, 0] }, 1);
    b.appuyer('carre', { g: [0.5 * sens, 0] });
    b.jouer(null, 30);
    assert.deepEqual(b.lances, [nom('courbure')]);
    assert.equal(b.coups().length, 1);
    assert.ok(b.m.x * sens > 1.7);
  }
});

test('l’espace courbé fait dévier les petits tirs, sans les renvoyer ni les effacer', () => {
  for (const [tireur, id] of [['tesla', 'impulsions'], ['hawking', 'rafale'], ['einstein', 'photoelectrique']]) {
    const b = banc(tireur, { adversaire: 'einstein' }, { x: -6, xm: 3 });
    b.j.lancer(personnage(tireur).moveset.coups[id]);
    b.jusqua(() => tirsDe(b).length > 0, 30);
    const [tir] = tirsDe(b);
    const vitesse = Math.hypot(tir.vx, tir.vy);
    // Le geste part assez tôt pour que la lentille soit là quand le tir arrive.
    b.jusqua(() => tir.x > b.m.x - 2.4 - (vitesse * coups.courbure.duree.preparation) / 60, 80);
    b.m.lancer(coups.courbure);
    b.jusqua(() => tir.devie, 40);
    b.jouer(null, 8);
    assert.ok(tir.vy > 0 && tir.vx > 0, `${tireur} : il monte, et continue dans le même sens`);
    proche(Math.hypot(tir.vx, tir.vy), vitesse, 'à la même vitesse');
    assert.ok(!b.evenements.some((e) => e.type === 'coup' && e.genre), `${tireur} : il passe au-dessus`);
  }
  // Un gros tir ne dévie pas.
  const gros = banc('tesla', { adversaire: 'einstein' }, { x: -6, xm: 3 });
  gros.jouer({ b: ['triangle'] }, 60);
  gros.jusqua(() => tirsDe(gros).some((p) => p.x > 0.2), 60);
  gros.m.lancer(coups.courbure);
  gros.jouer(null, 40);
  assert.equal(gros.compte('deviation'), 0);
  assert.ok(gros.m.pourcentage > 5);
});

test('bas + □ : l’onde court des deux côtés, et fait tomber qui était debout', () => {
  for (const xm of [1.3, -1.3]) {
    const b = banc('einstein', { adversaire: 'boxeur' }, { x: 0, xm });
    b.jouer({ g: [0, -0.5] }, 3);
    b.appuyer('carre', { g: [0, -0.5] });
    b.jusqua(() => b.m.aTerre > 0, 40);
    assert.deepEqual(b.lances, [nom('equivalence')]);
    assert.equal(b.coups().length, 1);
    assert.ok(Math.abs(b.m.x - xm) < 0.4, 'tombé sur place');
  }
});

test('bas + □ : tout pèse plus lourd autour de lui, et on tombe plus vite', () => {
  const chute = (coup) => {
    const b = banc('einstein', { adversaire: 'boxeur' }, { x: 0, xm: 1.8, ym: 2.2 });
    b.m.vy = 6;
    if (coup) b.j.lancer(coup);
    return b.jusqua(() => b.m.sol, 90);
  };
  assert.ok(chute(coups.equivalence) < chute(null) - 8, `${chute(coups.equivalence)} images au lieu de ${chute(null)}`);
});

test('haut + □ : l’ascenseur monte, porte sa victime, et la lance vers le haut', () => {
  const zones = [];
  const vide = banc('einstein', {}, { x: 0, xm: 6 });
  vide.jouer({ g: [0, 0.5] }, 1);
  vide.appuyer('carre', { g: [0, 0.5] });
  for (let i = 0; i < 30; i += 1) { zones.push(...zonesActives(vide.j)); vide.jouer(null, 1); }
  assert.deepEqual(vide.lances, [nom('ascenseur')]);
  assert.ok(zones.at(-1).y > zones[0].y + 1.6, 'la plateforme s’élève');
  assert.ok(zones.at(-1).y > 2.3, 'jusqu’au-dessus de sa tête');
  for (const [xm, ym] of [[0.6, 0], [0.4, 1.6], [0.2, 2.4]]) {
    const b = banc('einstein', { adversaire: 'boxeur' }, { x: 0, xm, ym });
    b.j.lancer(coups.ascenseur);
    b.jouer(null, 40);
    assert.ok(b.coups().length >= 3, `${b.coups().length} impacts depuis ${ym} m`);
    assert.ok(b.m.y > 1.8 && Math.abs(b.m.vx) < 1.5, 'droit vers le haut');
  }
});

// ---------- l'effet photoélectrique ----------
test('△ seul : trois paliers, trois façons de se comporter', () => {
  assert.equal(PALIERS.length, 3);
  const vus = [0, 1, 2].map((n) => {
    const b = lancerLumiere(n, { xm: 12 });
    const [p] = tirsDe(b);
    assert.equal(p.palier, n);
    assert.equal(p.tir.genre, 'lumiere');
    return { vitesse: Math.abs(p.vx), portee: p.portee, degats: p.attaque.degats, base: p.attaque.ejection.base, faisceau: Boolean(p.tir.longueur), explose: Boolean(p.tir.explose) };
  });
  const [photon, faisceau, emission] = vus;
  assert.ok(photon.vitesse >= 28 && photon.degats <= 5 && photon.base < 2, 'un grain très rapide, sans recul');
  assert.ok(faisceau.faisceau && faisceau.portee > photon.portee && faisceau.degats > photon.degats);
  assert.ok(emission.explose && !emission.faisceau && emission.degats > faisceau.degats);
});

test('chaque palier inflige ses dégâts, une seule fois', () => {
  for (const n of [0, 1, 2]) {
    const b = lancerLumiere(n, { x: -2, xm: 2 });
    b.jusqua(() => !tirsDe(b).length, 90);
    b.jouer(null, 3);
    assert.equal(b.coups().length, 1, `palier ${n + 1}`);
    proche(b.m.pourcentage, tirDe(coups.photoelectrique.tir, PALIERS[n]).degats);
  }
});

test('le faisceau touche sur toute sa longueur, et sa queue ne dépasse jamais son point de départ', () => {
  const b = lancerLumiere(1, { x: -6, xm: 12 });
  const depart = tirsDe(b)[0].x;
  for (let i = 0; i < 12 && tirsDe(b).length; i += 1) {
    const [p] = tirsDe(b);
    assert.ok(p.x2 >= depart - 1e-9 && p.x - p.x2 <= p.tir.longueur + 1e-9);
    b.jouer(null, 1);
  }
});

test('le faisceau traverse les petits tirs sans les détruire ; un gros trou noir l’avale', () => {
  const b = banc('einstein', { adversaire: 'tesla' }, { x: -3.5, xm: 3.5 });
  b.m.lancer(b.m.moveset.coups.impulsions);
  b.jusqua(() => tirsDe(b).length > 0, 30);
  b.j.lancer(coups.photoelectrique, { charge: PALIERS[1] });
  b.jouer(null, 40);
  assert.ok(b.m.pourcentage >= 11, 'il arrive au bout');
  assert.ok(b.j.pourcentage > 0, 'et l’impulsion aussi');
  const trou = banc('hawking', { adversaire: 'einstein' }, { x: -6, xm: 6 });
  trou.jouer({ b: ['triangle'] }, 100);
  trou.jusqua(() => tirsDe(trou).length > 0, 30);
  assert.ok(tirsDe(trou)[0].rayon > 0.45);
  trou.m.lancer(coups.photoelectrique, { charge: PALIERS[1] });
  trou.jusqua(() => tirsDe(trou).length === 2, 30);
  trou.jusqua(() => tirsDe(trou).length === 1, 60);
  assert.equal(tirsDe(trou)[0].auteur, trou.j.id, 'seul le trou noir reste');
  assert.equal(trou.j.pourcentage, 0);
});

test('l’émission éclate au contact et touche aussi ceux qui sont tout près', () => {
  const { rayon } = tirDe(coups.photoelectrique.tir, PALIERS[2]).eclatement;
  const b = lancerLumiere(2, { x: -3, xm: 2 });
  b.jusqua(() => !tirsDe(b).length, 90);
  const eclat = b.evenements.find((e) => e.type === 'evaporation');
  assert.equal(eclat.eclate, true);
  // Au ras du sol, elle éclate aussi contre un obstacle, et l'onde atteint qui se croyait à l'abri.
  const abri = banc('einstein', {}, { x: -3, xm: 2, ym: 1.8 + 0.9 });
  abri.m.sol = null;
  abri.j.lancer(coups.photoelectrique, { charge: PALIERS[2] });
  abri.jusqua(() => tirsDe(abri).length > 0, 30);
  const [p] = tirsDe(abri);
  p.portee = 2 - p.x; // elle s'arrête juste en dessous de lui
  abri.jusqua(() => { abri.m.y = 2; abri.m.vy = 0; return !tirsDe(abri).length; }, 60);
  abri.jouer(null, 2);
  assert.ok(Math.hypot(abri.m.x - 2, 2.9 - p.y) < rayon + 1);
  assert.ok(abri.m.pourcentage > 10);
});

// ---------- la dilatation du temps ----------
test('△ + bas : pendant deux secondes, l’adversaire se déplace bien moins vite dans la zone, et lui non', () => {
  const b = ralentir({ xm: 2.6 });
  assert.deepEqual(b.lances, [nom('dilatation')]);
  const [zone] = b.monde.zones;
  assert.ok(Math.abs(zone.duree - 120) <= 6);
  b.jouer(null, 1);
  const x = b.m.x;
  b.jouer(null, 12, vers(-1));
  const lent = x - b.m.x;
  const libre = banc('einstein', { adversaire: 'boxeur' }, { x: 0, xm: 8 });
  libre.jouer(null, 12, vers(-1));
  const normal = 8 - libre.m.x;
  assert.ok(lent < normal * 0.55 && lent > normal * 0.25, `${lent.toFixed(2)} m au lieu de ${normal.toFixed(2)} m`);
  assert.equal(b.j.temps, 1, 'Einstein garde sa vitesse');
  assert.equal(b.m.pourcentage, 0, 'aucun dégât');
  b.jusqua(() => !b.monde.zones.length, zone.reste + 2);
  b.jouer(null, 1);
  assert.equal(b.m.temps, 1);
});

test('dans la zone, on frappe et on se protège au rythme habituel, et on peut en sortir', () => {
  const b = ralentir({ xm: 1 });
  const { jab1 } = b.m.moveset.coups;
  b.m.lancer(jab1);
  assert.ok(b.jusqua(() => b.j.pourcentage > 0, 20) <= jab1.duree.preparation + 1);
  const sortie = ralentir({ xm: 2.6 });
  sortie.jouer(null, 25, vers(1));
  assert.ok(sortie.monde.zones.length > 0 && sortie.m.temps === 1, 'sorti avant la fin');
});

test('la zone reste où elle est née, freine les tirs adverses, mais pas la lumière', () => {
  const vitesse = (tireur, id) => {
    const b = banc('einstein', { adversaire: tireur }, { x: 0, xm: 5.5 });
    b.j.lancer(coups.dilatation);
    b.jusqua(() => b.monde.zones.length > 0, 30);
    b.m.lancer(b.m.moveset.coups[id]);
    b.jusqua(() => tirsDe(b).some((p) => p.x < 2.2), 60);
    const [p] = tirsDe(b);
    return Math.abs(p.x - p.xPrecedent) * 60 / Math.abs(p.vx);
  };
  assert.ok(vitesse('tesla', 'impulsions') < 0.5);
  assert.ok(vitesse('hawking', 'rafale') < 0.5);
  assert.ok(vitesse('einstein', 'photoelectrique') > 0.99, 'la vitesse de la lumière est la même pour tous');
  const b = ralentir({ xm: 7 });
  const { x } = b.monde.zones[0];
  b.jouer({ g: [1, 0] }, 60);
  assert.equal(b.monde.zones[0].x, x);
  assert.ok(b.j.x > x + 1);
});

test('la montre doit se remonter : une seule zone, puis une longue attente', () => {
  const b = ralentir({ xm: 7 });
  b.jouer(null, 60);
  b.appuyer('triangle', { g: [0, -1] });
  b.jouer(null, 30);
  assert.equal(b.monde.zones.length, 1);
  assert.equal(b.compte('rechargeEnCours'), 1);
  assert.ok(coups.dilatation.recharge > 6 * 60);
  b.jusqua(() => b.compte('rechargePrete') > 0, coups.dilatation.recharge);
  assert.equal(b.monde.zones.length, 0);
});

// ---------- la relativité restreinte ----------
test('△ + côté : il va plus loin si l’on garde la direction, et s’arrête d’autant moins bien', () => {
  const elan = (tenir) => {
    const b = banc('einstein', {}, { x: -14, xm: 15 });
    b.appuyer('triangle', { g: [1, 0], tenir: 2 });
    let vitesse = 0;
    let depart = null;
    for (let i = 0; i < 80 && b.j.action; i += 1) {
      const { x } = b.j;
      b.jouer(tenir ? { g: [1, 0] } : null, 1);
      if (Math.abs(b.j.vx) > vitesse) [vitesse, depart] = [Math.abs(b.j.vx), x];
    }
    return { distance: b.j.x + 14, vitesse, arret: b.j.x - depart };
  };
  const [court, long] = [elan(false), elan(true)];
  assert.ok(court.distance > 4 && court.distance < 6, `${court.distance.toFixed(1)} m`);
  assert.ok(long.distance > court.distance * 2 && long.distance < 14, `${long.distance.toFixed(1)} m`);
  assert.ok(long.vitesse > court.vitesse * 1.3);
  assert.ok(long.arret > 4, `il lui faut ${long.arret.toFixed(1)} m pour s’arrêter`);
});

test('△ + côté : la collision projette dans la direction de la course, plus fort s’il a pris de l’élan', () => {
  const collision = (xm) => {
    const b = banc('einstein', {}, { x: -8, xm });
    b.appuyer('triangle', { g: [1, 0] });
    b.jusqua(() => b.coups().length > 0, 60, { g: [1, 0] });
    assert.ok(b.m.vx > 3);
    b.jusqua(() => !b.j.action, 90);
    assert.ok(b.j.x < xm + 2.5, 'le choc le ralentit');
    return b.m.pourcentage;
  };
  assert.ok(collision(-1) > collision(-6) * 1.15);
});

test('△ + côté près du vide : à garder la direction, il tombe', () => {
  const b = banc('einstein', {}, { x: BORD - 6, xm: -6 });
  b.appuyer('triangle', { g: [1, 0] });
  b.jouer({ g: [1, 0] }, 26);
  b.jouer(null, 40);
  assert.ok(b.j.x > BORD && !b.j.sol);
  const prudent = banc('einstein', {}, { x: BORD - 6, xm: -6 });
  prudent.appuyer('triangle', { g: [1, 0], tenir: 2 });
  prudent.jouer(null, 70);
  assert.ok(prudent.j.sol, 'un petit coup de stick suffit à rester sur le terrain');
});

// ---------- la courbure de l'espace-temps ----------
test('△ + haut : il disparaît, puis réapparaît plus haut, du côté choisi', () => {
  for (const cote of [0, 1, -1]) {
    const b = banc('einstein', {}, { x: 0, xm: 9 });
    b.appuyer('triangle', { g: [0.3 * cote, 0.95] });
    let saut = 0;
    let absent = 0;
    for (let i = 0; i < 40 && !b.compte('transport'); i += 1) {
      const { y } = b.j;
      b.jouer({ g: [cote, 0] }, 1);
      saut = Math.max(saut, b.j.y - y);
      absent += b.j.intangible ? 1 : 0;
    }
    assert.deepEqual(b.lances, [nom('repli')]);
    assert.ok(saut > 5, 'd’une image à l’autre');
    assert.ok(absent >= 8 && absent <= 18, `${absent} images insaisissable`);
    assert.equal(Math.sign(Math.round(b.j.x)), cote);
    b.jouer(null, 4);
    assert.equal(b.j.intangible, false, 'vulnérable à l’arrivée');
  }
});

test('△ + haut : son arrivée bouscule ceux qui sont tout près, et il ne lui reste qu’à retomber', () => {
  const b = banc('einstein', {}, { x: 0, xm: 0.9, ym: 5.4 });
  b.j.lancer(coups.repli);
  b.jusqua(() => { b.m.y = 5.4; b.m.vy = 0; b.m.sol = null; return b.compte('transport') > 0; }, 40);
  b.jouer(null, 3);
  assert.equal(b.coups().length, 1);
  assert.ok(b.m.pourcentage < 8, 'des dégâts légers');
  const seul = banc('einstein').enLAir({ y: 7 });
  seul.appuyer('triangle', { g: [0, 1] });
  seul.jouer(null, 58);
  assert.equal(seul.j.libre, true);
});

test('△ + haut passe à travers les plateformes, et ne laisse jamais dans le sol', () => {
  const [sol] = ARENE.plateformes;
  for (let y = -8; y < 0; y += 0.5) {
    for (const x of [0, BORD - 0.2, BORD + 0.3, BORD + 1]) {
      const b = banc('einstein').enLAir({ y, x, sens: -1 });
      if (b.j.rebord) continue; // assez près, il s'accroche au bord
      b.j.lancer(coups.repli);
      b.jusqua(() => b.compte('transport') > 0 || b.j.estKO, 40, { g: [-1, 0] });
      if (b.j.estKO) continue;
      const dedans = Math.abs(b.j.x - sol.x) < sol.largeur / 2 && b.j.y < sol.y - 1e-6 && b.j.y + 1.8 > sol.y - sol.epaisseur + 1e-6;
      assert.ok(!dedans, `parti de ${x}, ${y} : arrivé en ${b.j.x.toFixed(2)}, ${b.j.y.toFixed(2)}`);
    }
  }
});

// ---------- le paradoxe temporel ----------
// Un adversaire dont le coup part assez lentement pour être esquivé.
function esquiver(entree, images) {
  const b = banc('einstein', { adversaire: 'gigachad' }, { x: 0, xm: 1.3 });
  const lent = Object.values(b.m.moveset.coups).find((c) => c.duree.preparation >= 14 && !c.sansZone && !c.charge);
  b.m.lancer(lent);
  b.jouer(null, 6);
  b.jouer({ b: ['r2'] }, 1);
  b.jouer({ b: ['r2'], ...entree }, images);
  return b;
}

test('esquive parfaite : une image de lui reste une seconde là où il était', () => {
  const b = esquiver({ g: [1, 0] }, 14);
  b.jusqua(() => b.compte('paradoxe') > 0, 12);
  assert.equal(b.j.pourcentage, 0);
  proche(b.j.reflet.x, 0);
  assert.ok(Math.abs(b.j.x) > 0.5, 'lui est déjà ailleurs');
  const duree = b.jusqua(() => !b.j.reflet, 90);
  assert.ok(duree >= 55 && duree <= 61, `${duree} images`);
  assert.equal(b.compte('paradoxe'), 1, 'une seule à la fois');
});

test('sans attaque à éviter, une esquive ne laisse rien derrière elle ; et les autres n’ont pas ce don', () => {
  const b = banc('einstein', {}, { x: 0, xm: 5 });
  b.jouer({ b: ['r2'] }, 1);
  b.jouer({ b: ['r2'], g: [1, 0] }, 20);
  assert.equal(b.compte('paradoxe'), 0);
  const autre = banc('tesla', { adversaire: 'gigachad' }, { x: 0, xm: 1.3 });
  autre.m.lancer(Object.values(autre.m.moveset.coups).find((c) => c.duree.preparation >= 14 && !c.sansZone && !c.charge));
  autre.jouer(null, 6);
  autre.jouer({ b: ['r2'] }, 1);
  autre.jouer({ b: ['r2'], g: [1, 0] }, 20);
  assert.equal(autre.j.reflet, null);
});

test('l’image ne touche personne et ne gêne pas ; un tir évité la fait naître aussi', () => {
  const b = banc('tesla', { adversaire: 'einstein' }, { x: -4, xm: 1 });
  b.j.lancer(b.j.moveset.coups.bobine);
  b.jusqua(() => tirsDe(b).some((p) => p.x > -1.7), 60);
  b.jouer(null, 24, { ...intentionsVides(), bouclier: true, esquive: -1 });
  assert.equal(b.compte('paradoxe'), 1);
  assert.equal(b.m.pourcentage, 0);
  assert.equal(b.coups().length, 0);
});

test('l’image trompe parfois le bot, et bien plus souvent le débutant', () => {
  const dupes = (niveau) => {
    let n = 0;
    for (let graine = 1; graine <= 80; graine += 1) {
      const ia = new Bot(bot(niveau), graine);
      if (ia.trompe({ reflet: { x: 0, y: 0 } })) n += 1;
    }
    return n / 80;
  };
  assert.ok(dupes('debutant') > 0.55, `${dupes('debutant')}`);
  assert.ok(dupes('expert') < 0.45 && dupes('expert') > 0.05);
  // Il regarde alors l'image, et finit par comprendre.
  const ia = new Bot(bot('debutant'), 3);
  const b = banc('einstein', {}, { x: 0, xm: 4 });
  b.j.reflet = { x: -3, y: 0, sens: 1, reste: 60, duree: 60 };
  let vues = 0;
  for (let i = 0; i < 70; i += 1) {
    ia.intentions(b.m, b.j, b.monde);
    vues += ia.vues.at(-1).x === -3 ? 1 : 0;
  }
  assert.ok(vues === 0 || (vues > 10 && vues < 66), `${vues} images`);
});

// ---------- E = mc² ----------
test('Smash Final : la sphère attire, retient, puis projette tout ce qui est proche', () => {
  const b = banc('einstein', {}, { x: -3, xm: 3.5 });
  b.j.smashFinal = true;
  b.appuyer('triangle');
  b.jusqua(() => tirsDe(b).length > 0, 80);
  assert.equal(b.compte('ultime'), 1);
  const [sphere] = tirsDe(b);
  const loin = Math.abs(b.m.x - sphere.x);
  b.jouer(null, 40);
  assert.ok(Math.abs(b.m.x - sphere.x) < loin - 1, 'attiré vers le centre');
  b.jusqua(() => !tirsDe(b).length, 100);
  b.jouer(null, 3);
  assert.ok(b.m.pourcentage > 34 && b.m.pourcentage < 55, `${b.m.pourcentage.toFixed(1)} %`);
  assert.ok(Math.hypot(b.m.vx, b.m.vy) > 12, 'projeté violemment');
  // Il prend ensuite le temps de hausser les épaules.
  assert.ok(b.j.action && b.jusqua(() => !b.j.action, 90) > 25);
  const distant = banc('einstein', {}, { x: -10, xm: 9 });
  distant.j.smashFinal = true;
  distant.appuyer('triangle');
  distant.jouer(null, 200);
  assert.equal(distant.m.pourcentage, 0, 'de loin, on y échappe');
});

// ---------- caractère ----------
test('mobile et fragile : rapide, léger, et faible de ses poings', () => {
  const autres = ['stickman', 'gigachad', 'hawking', 'tesla'].map((id) => personnage(id).moveset);
  const enchainement = ({ coups: c, commandes }) => {
    let total = 0;
    for (let cle = commandes.sol.rapide.neutre; cle; cle = typeof c[cle].suite === 'string' ? c[cle].suite : c[cle].suite?.neutre) total += c[cle].degats;
    return total;
  };
  const { physique } = moveset;
  for (const { physique: p = {} } of autres) {
    assert.ok(physique.vitesseCourse > (p.vitesseCourse ?? 8.1));
    assert.ok(physique.poids < (p.poids ?? 1));
  }
  for (const m of [autres[0], autres[1], autres[2]]) assert.ok(enchainement(moveset) < enchainement(m));
});

test('la liste des coups dit ce que font la montre, la ruée et l’esquive parfaite', () => {
  const lignes = listeDesCoups(personnage('einstein'), reglagesParDefaut().manette).flatMap((s) => s.lignes);
  const ligne = (debut) => lignes.find((l) => l.nom.startsWith(debut));
  assert.equal(ligne(nom('dilatation')).degats, 'ralentit 2 s, puis 9 s de recharge');
  assert.match(ligne(nom('relativite')).commande, /garder la direction/);
  assert.match(ligne('Paradoxe temporel').degats, /1 s/);
});
