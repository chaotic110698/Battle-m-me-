import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { CHARGE } from '../src/data/config.js';
import { DOIGTS, FIGURES } from '../src/data/figures.js';
import { zonesActives } from '../src/sim/combat.js';
import { zoneDe } from '../src/sim/moveset.js';
import { Figure } from '../src/render/figure.js';
import { sonDe } from '../src/son.js';
import { banc, BORD } from './banc.js';

const { moveset } = personnage('gigachad');
const { coups, jauge } = moveset;
const nom = (id) => coups[id].nom;
const proche = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, message ?? `${a} au lieu de ${b}`);
const MONTEE = Math.ceil(100 / coups.menton.recolte); // images à garder △ + bas pour remplir l'aura

test('□ □ □ : trois coups de poing qui s’enchaînent tous', () => {
  const b = banc('gigachad');
  for (let i = 0; i < 3; i += 1) { b.appuyer('carre'); b.jouer(null, 8); }
  b.jouer(null, 40);
  assert.deepEqual(b.lances, ['jab1', 'jab2', 'jab3'].map(nom));
  proche(b.m.pourcentage, coups.jab1.degats + coups.jab2.degats + coups.jab3.degats);
});

test('côté + □ puis □ □ : trois poses, trois petites auras qui portent plus loin que lui', () => {
  const b = banc('gigachad', {}, { x: 0, xm: 1.5 });
  b.jouer({ g: [0.5, 0] }, 2);
  b.appuyer('carre', { g: [0.5, 0] });
  for (let i = 0; i < 2; i += 1) { b.jouer(null, 12); b.appuyer('carre'); }
  b.jouer(null, 50);
  assert.deepEqual(b.lances, ['crabe', 'triceps', 'abdos'].map(nom));
  assert.equal(b.coups().length, 3, 'tout l’enchaînement touche');
  assert.equal(b.evenements.filter((e) => e.type === 'geste' && e.aura).length, 3);
});

test('haut + □ : l’aura le soulève de sa hauteur et il frappe ce qui est au-dessus de lui', () => {
  const b = banc('gigachad', {}, { x: 0, xm: 0.1, ym: 3 });
  b.jouer({ g: [0, 0.5] }, 3);
  b.appuyer('carre', { g: [0, 0.5] });
  let haut = 0;
  for (let i = 0; i < 40; i += 1) { b.jouer(null); haut = Math.max(haut, b.j.y); }
  assert.deepEqual(b.lances, [nom('doubleBiceps')]);
  assert.ok(haut > 1.6 && haut < 2.4, `monté de ${haut} m`);
  assert.equal(b.coups().length, 1);
  assert.ok(b.coups()[0].angle > 1.2, 'projeté vers le haut');
});

test('bas + □ : grand écart immédiat, des deux côtés à la fois', () => {
  const b = banc('gigachad', {}, { x: 0, xm: 5 });
  b.jouer({ g: [0, -0.5] }, 10);
  b.jouer({ b: ['carre'], g: [0, -0.5] }, 1);
  b.jusqua(() => zonesActives(b.j).length, 5);
  assert.deepEqual(zonesActives(b.j).map((z) => Math.sign(z.x)).sort(), [-1, 1]);
  for (const xm of [0.95, -0.95]) {
    const cote = banc('gigachad', {}, { x: 0, xm });
    cote.j.lancer(coups.grandEcart);
    cote.jouer(null, 20);
    assert.equal(cote.coups().length, 1);
    assert.equal(Math.sign(cote.m.vx), Math.sign(xm), 'repoussé loin de lui');
  }
});

test('il est le plus lourd : le même coup l’envoie bien moins loin que les autres', () => {
  const smash = personnage('boxeur').moveset.coups.smashCote;
  const recul = (id) => {
    const b = banc(id, {}, { x: 0, xm: 7 });
    b.j.pourcentage = 80;
    b.j.subirCoup(smash, 1, 1);
    return Math.hypot(b.j.vx, b.j.vy);
  };
  for (const { id } of PERSONNAGES) if (id !== 'gigachad') assert.ok(recul('gigachad') < recul(id) * 0.85, id);
  const vitesse = (id) => {
    const b = banc(id, {}, { x: -7, xm: 7 });
    b.jouer({ g: [1, 0] }, 60);
    return b.j.vx;
  };
  assert.ok(vitesse('gigachad') < vitesse('stickman') && vitesse('gigachad') < vitesse('epeiste'), 'et un peu plus lent');
});

test('△ + bas : l’aura monte tant qu’on garde la pose, et rien d’autre ne la remplit', () => {
  const b = banc('gigachad', {}, { x: -5, xm: 6 });
  b.jouer({ b: ['triangle'], g: [0, -1] }, 60);
  const moitie = b.j.jauge;
  assert.ok(moitie > 15 && moitie < 50, `${moitie} % en une seconde`);
  b.jouer(null, 60);
  assert.equal(b.j.jauge, moitie, 'relâcher suffit à s’arrêter, l’aura gagnée reste');
  assert.equal(b.coup, null);
  // Le bouclier l'interrompt aussitôt.
  b.jouer({ b: ['triangle'], g: [0, -1] }, 20);
  b.jouer({ b: ['triangle', 'r2'], g: [0, -1] }, 2);
  assert.equal(b.coup, null);
  // Frapper ou encaisser ne la fait pas monter.
  const frappe = banc('gigachad');
  frappe.appuyer('carre');
  frappe.j.subirCoup(coups.jab1, 1, 1);
  frappe.jouer(null, 30);
  assert.equal(frappe.j.jauge, 0);
});

// Un Giga Chad à l'aura pleine, obtenue en posant.
function plein(position) {
  const b = banc('gigachad', {}, { x: -5, xm: 6 });
  b.jouer({ b: ['triangle'], g: [0, -1] }, MONTEE + 20);
  b.jouer(null, 60);
  assert.ok(b.j.auraPleine && b.j.jauge === 100);
  assert.equal(b.compte('auraPleine'), 1);
  b.j.placer({ x: 0, y: 0, sens: 1 });
  b.m.placer({ x: 6, y: 0, sens: -1, ...position });
  b.jouer(null, 1);
  b.evenements.length = 0;
  return b;
}

test('aura pleine : trois spéciales à pleine puissance sans les charger, puis plus rien', () => {
  const b = plein();
  for (let n = 1; n <= jauge.parts + 1; n += 1) {
    b.j.placer({ x: 0, y: 0, sens: 1 });
    b.m.placer({ x: 0.9, y: 0, sens: -1 });
    b.m.pourcentage = 0;
    b.jouer(null, 1);
    b.appuyer('triangle', { g: [1, 0] });
    b.jouer(null, 60);
    const pleine = n <= jauge.parts;
    proche(b.m.pourcentage, coups.poitrine.degats * (pleine ? 1 + coups.poitrine.bonusCharge : 1), `spéciale n° ${n} : ${b.m.pourcentage} %`);
    assert.equal(b.j.auraPleine, n < jauge.parts);
  }
  assert.equal(b.j.jauge, 0);
  // Prendre la pose ne coûte pas d'aura ; être sorti du terrain la fait perdre.
  const pose = plein();
  pose.appuyer('triangle', { g: [0, -1] });
  pose.jouer(null, 50);
  assert.equal(pose.j.jauge, 100);
  pose.j.reinitialiser();
  assert.ok(!pose.j.auraPleine && pose.j.jauge === 0);
});

test('△ + côté : plus on charge, plus l’aura frappe fort et loin', () => {
  const tirer = (images, xm) => {
    const b = banc('gigachad', {}, { x: 0, xm });
    b.jouer({ b: ['triangle'], g: [1, 0] }, images);
    b.jouer(null, 60);
    return b.m.pourcentage;
  };
  proche(tirer(3, 0.9), coups.poitrine.degats);
  proche(tirer(200, 0.9), coups.poitrine.degats * (1 + coups.poitrine.bonusCharge));
  assert.equal(tirer(3, 4), 0, 'hors de portée sans charge');
  assert.ok(tirer(200, 4) > 0, 'à portée une fois chargé');
});

test('△ : la parade renvoie une vague qui souffle l’adversaire, et ne lui coûte aucun dégât', () => {
  const direct = personnage('stickman').moveset.coups.poing1;
  const b = banc('gigachad', {}, { x: -0.5, xm: 0.6 });
  b.appuyer('triangle');
  b.jouer(null, 4);
  b.m.lancer(direct);
  b.jouer(null, 60);
  assert.deepEqual(b.lances, [nom('arnold'), nom('ondeAura')]);
  assert.equal(b.j.pourcentage, 0);
  assert.equal(b.compte('contre'), 1);
  assert.ok(b.m.pourcentage > 0 && b.m.pourcentage < 14, `${b.m.pourcentage} % : quelques dégâts seulement`);
  assert.ok(b.m.x > 3, `soufflé jusqu'à ${b.m.x} m`);
  assert.ok(b.evenements.some((e) => e.type === 'geste' && e.onde));
  // Sans coup reçu, il reste planté là un moment.
  const vide = banc('gigachad', {}, { xm: 6 });
  vide.appuyer('triangle');
  vide.jouer(null, 60);
  assert.deepEqual(vide.lances, [nom('arnold')]);
  assert.equal(vide.m.pourcentage, 0);
});

test('△ + haut : le joystick oriente le bras, puis il part dans cette direction', () => {
  const partir = (g, { y = 9, tenir = 24 } = {}) => { // assez haut pour ne toucher aucune plateforme
    const b = banc('gigachad').enLAir({ y, x: 0 });
    b.jouer({ b: ['triangle'], g: [0, 1] }, 3);
    b.jouer({ b: ['triangle'], g }, tenir);
    const vise = { x: b.j.x, y: b.j.y, angle: b.j.action.angle, sens: b.j.sens };
    b.jouer(null, 9);
    return { b, vise, angle: (Math.atan2(b.j.y - vise.y, (b.j.x - vise.x) * vise.sens) * 180) / Math.PI };
  };
  for (const [g, angle, sens] of [[[1, 0], 0, 1], [[0.7, 0.7], 45, 1], [[-0.7, 0.7], 45, -1], [[0.7, -0.7], -45, 1], [[-1, 0], 0, -1]]) {
    const { vise, angle: suivi } = partir(g);
    assert.equal(vise.sens, sens, `${g}`);
    assert.ok(Math.abs(vise.angle - angle) < 3, `${g} : bras à ${vise.angle}°`);
    assert.ok(Math.abs(suivi - angle) < 8, `${g} : parti à ${suivi}°`);
  }
  // Suspendu pendant la visée, en chute libre ensuite ; au sol, jamais vers le bas.
  const { vise } = partir([0, 1]);
  assert.ok(Math.abs(vise.y - 9) < 0.5, `resté à ${vise.y} m`);
  const { b } = partir([1, 0]);
  b.jouer(null, 40);
  assert.ok(b.j.libre || b.j.sol);
  const sol = banc('gigachad', {}, { xm: 6 });
  sol.jouer({ b: ['triangle'], g: [0, 1] }, 3);
  sol.jouer({ b: ['triangle'], g: [0.6, -0.8] }, 20);
  assert.equal(sol.j.action.angle, 0);
  // Viser plus longtemps porte plus loin ; mais pas indéfiniment.
  const portee = (tenir) => {
    const { b: vol } = partir([1, 0], { tenir });
    vol.jouer(null, 30);
    return vol.j.x;
  };
  assert.ok(portee(40) > portee(4) * 1.05);
  const long = banc('gigachad').enLAir({ y: 5 });
  long.jouer({ b: ['triangle'], g: [0, 1] }, coups.archer.vise.max + 40);
  assert.ok(long.j.action === null || long.j.action.image >= coups.archer.duree.preparation);
});

test('il revient de loin en visant le terrain', () => {
  const b = banc('gigachad', {}, { x: 0, xm: 0 });
  b.j.placer({ x: BORD + 3, y: -1.5, sens: -1 });
  b.jouer({ b: ['triangle'], g: [0, 1] }, 3);
  b.jouer({ b: ['triangle'], g: [-0.7, 0.75] }, 20);
  b.jusqua(() => b.j.sol || b.j.rebord, 120, { g: [-1, 0] });
});

test('le double d’aura se tient exactement là où le coup frappe', () => {
  for (const [id, coup] of Object.entries(coups)) {
    if (!coup.stand || coup.stand.socle) continue;
    const b = banc('gigachad', {}, { x: 0, xm: 7 });
    b.j.lancer(coup);
    b.jusqua(() => zonesActives(b.j).length, 60);
    for (let i = 0; i < coup.duree.active - 1; i += 1) {
      const [zone] = zonesActives(b.j);
      const vue = zoneDe(coup, b.j.action);
      proche(zone.x, b.j.x + vue.x, id);
      proche(zone.y, b.j.y + vue.y, id);
      b.jouer(null);
    }
  }
});

test('Smash Final : toutes les poses, puis un dernier coup terrible', () => {
  const b = banc('gigachad', {}, { x: -1, xm: 1.2 });
  b.j.donnerSmashFinal();
  b.appuyer('triangle');
  b.jouer(null, 200);
  assert.ok(b.m.pourcentage > 35, `${b.m.pourcentage} %`);
  assert.ok(b.coups((e) => e.niveau === 'ko').length === 1);
});

test('chaque pose demandée existe, dans les deux sens, et ne contient que des nombres', () => {
  const animations = Object.values(moveset.animations);
  const demandees = new Set(animations.flatMap((a) => (a.figure ? [a.figure] : (a.figures ?? []).map(([, figure]) => figure))));
  assert.ok(demandees.size >= 14, `${demandees.size} poses`);
  for (const figure of demandees) assert.ok(FIGURES[figure], figure);
  for (const { figures } of animations) if (figures) assert.deepEqual(figures.map(([image]) => image), figures.map(([image]) => image).sort((a, b) => a - b));
  for (const [figure, { bras }] of Object.entries(FIGURES)) {
    for (const { doigts } of [bras.A, bras.B]) assert.ok(!doigts || DOIGTS.includes(doigts), `${figure} : main « ${doigts} »`);
    for (const sens of [1, -1]) {
      const f = new Figure();
      for (let i = 0; i < 60; i += 1) f.maj(figure, sens, 1 / 60);
      assert.equal(f.part, 1);
      for (const cote of ['G', 'D']) for (const v of ['poing', 'coude', 'pouce', 'main', 'pied', 'orteils', 'genou']) assert.ok(Number.isFinite(f[cote][v].length()), `${figure} ${cote}.${v}`);
      assert.ok(Number.isFinite(f.tourne + f.bassin.length() + f.hanches.length() + f.tronc.length() + f.tete.length()));
    }
  }
});

test('ses gestes ont leurs propres sons', () => {
  assert.equal(sonDe({ type: 'geste', aura: true }), 'aura');
  assert.equal(sonDe({ type: 'geste', aura: true, onde: true }), 'vague');
  assert.equal(sonDe({ type: 'recolte' }), 'recolte');
  assert.equal(sonDe({ type: 'auraPleine' }), 'auraPleine');
});
