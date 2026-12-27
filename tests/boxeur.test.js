import { test } from 'node:test';
import assert from 'node:assert/strict';
import { personnage } from '../src/data/personnages.js';
import { zonesActives } from '../src/sim/combat.js';
import { poingDe } from '../src/data/squelette.js';
import { CHARGE } from '../src/data/config.js';
import { banc } from './banc.js';

const { moveset } = personnage('boxeur');
const { coups } = moveset;
const nom = (id) => coups[id].nom;
const proche = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, message ?? `${a} au lieu de ${b}`);

test('□ □ □ posés : trois jabs différents, qui s’enchaînent tous', () => {
  const b = banc('boxeur');
  for (let i = 0; i < 3; i += 1) { b.appuyer('carre'); b.jouer(null, 9); }
  b.jouer(null, 40);
  assert.deepEqual(b.lances, [nom('jab1'), nom('jab2'), nom('jab3')]);
  assert.equal(b.coups().length, 3);
  proche(b.m.pourcentage, coups.jab1.degats + coups.jab2.degats + coups.jab3.degats);
});

test('□ maintenu ou martelé : la rafale, puis sa fin', () => {
  const maintenu = banc('boxeur');
  maintenu.jouer({ b: ['carre'] }, 60);
  maintenu.jouer(null, 60);
  assert.ok(maintenu.lances.includes(nom('rafale')) && maintenu.lances.at(-1) === nom('rafaleFin'), maintenu.lances.join());
  assert.ok(maintenu.coups().length > 8);

  const martele = banc('boxeur');
  for (let i = 0; i < 14; i += 1) { martele.jouer({ b: ['carre'] }, 2); martele.jouer(null, 3); }
  martele.jouer(null, 60);
  assert.ok(martele.lances.includes(nom('rafale')), martele.lances.join());
  assert.ok(!martele.lances.includes(nom('jab3')), 'la rafale remplace le troisième jab');
  // Même tenue sans fin, la rafale s'arrête.
  const infini = banc('boxeur');
  infini.jouer({ b: ['carre'] }, 200);
  assert.ok(infini.lances.includes(nom('rafaleFin')));
});

test('attaques à deux frappes : une-deux et smash pivot, devant puis derrière', () => {
  const tilt = banc('boxeur');
  tilt.jouer({ g: [0.5, 0] }, 2);
  tilt.j.placer({ x: -0.6, y: 0, sens: 1 });
  tilt.jouer(null, 1);
  tilt.j.lancer(coups.tiltCote);
  tilt.jouer(null, 40);
  assert.equal(tilt.coups().length, 2);
  proche(tilt.m.pourcentage, 9);

  const pivot = (xm) => {
    const b = banc('boxeur', {}, { x: 0, xm });
    b.j.lancer(coups.smashBas);
    b.jouer(null, 30);
    return b;
  };
  proche(pivot(0.9).m.pourcentage, 13, 'devant');
  const derriere = pivot(-0.9);
  proche(derriere.m.pourcentage, 12, 'derrière');
  assert.ok(derriere.m.vx < 0, 'projeté vers l’arrière');
});

test('le smash de côté s’incline vers le haut ou vers le bas', () => {
  const angles = {};
  for (const [cle, d] of Object.entries({ smashCote: [1, 0], smashCoteHaut: [0.85, 0.5], smashCoteBas: [0.85, -0.5] })) {
    const b = banc('boxeur', {}, { xm: 0.7 });
    b.jouer({ d }, 2);
    assert.equal(b.coup, nom(cle));
    b.jouer(null, 40);
    angles[cle] = b.coups()[0].angle;
  }
  assert.ok(angles.smashCoteHaut > angles.smashCote && angles.smashCote > angles.smashCoteBas);
});

test('charge : jusqu’à +40 % sur les smash, plus d’élan et de dégâts pour le direct chargé', () => {
  const frapper = (images) => {
    const b = banc('boxeur', {}, { xm: 0.7 });
    b.jouer({ d: [1, 0] }, images);
    b.jouer(null, 60);
    return b.m.pourcentage;
  };
  proche(frapper(2), 19);
  proche(frapper(200), 19 * (1 + CHARGE.bonus));

  const ruee = (images) => {
    const b = banc('boxeur', {}, { x: -5, xm: 6 });
    b.jouer({ b: ['triangle'] }, images);
    const depart = b.j.x;
    b.jouer(null, 12);
    return b.j.x - depart;
  };
  assert.ok(ruee(13 + CHARGE.max) > ruee(3) * 1.6, 'plus loin une fois chargé');
  // Le bouclier annule la charge.
  const annule = banc('boxeur', {}, { xm: 6 });
  annule.jouer({ b: ['triangle'] }, 30);
  assert.equal(annule.coup, nom('ruee'));
  annule.jouer({ b: ['triangle', 'r2'] }, 2);
  assert.equal(annule.coup, null);
});

test('super-armure : les dégâts comptent, le smash n’est pas interrompu', () => {
  const direct = personnage('stickman').moveset.coups.poing1;
  const encaisser = (image) => {
    const b = banc('boxeur', {}, { x: -0.6, xm: 0.5 });
    b.j.lancer(coups.smashCote);
    b.jouer(null, image);
    b.m.lancer(direct);
    b.m.action.image = direct.duree.preparation - 1;
    b.jouer(null, 2);
    return b;
  };
  const [debut, fin] = coups.smashCote.armure;
  const pendant = encaisser(debut + 1);
  proche(pendant.j.pourcentage, direct.degats);
  assert.equal(pendant.coup, nom('smashCote'));
  assert.equal(pendant.compte('armure'), 1);
  pendant.jouer(null, 30);
  assert.ok(pendant.m.pourcentage >= 19, 'le smash aboutit');

  const avant = encaisser(1);
  assert.equal(avant.coup, null, 'trop tôt : interrompu');
  assert.ok(avant.j.etourdissement > 0);
  assert.ok(fin <= coups.smashCote.duree.preparation + coups.smashCote.duree.active, 'pas d’armure pendant la récupération');
  // Une prise passe à travers l'armure.
  const saisi = banc('boxeur', {}, { x: 0, xm: 0.9 });
  saisi.j.lancer(coups.smashCote);
  saisi.jouer(null, debut);
  saisi.m.lancer(personnage('stickman').moveset.saisie, { saisie: true });
  saisi.m.action.image = 5;
  saisi.jouer(null, 2);
  assert.equal(saisi.j.tenuPar, 1);
});

test('contre : seulement contre un vrai coup, d’autant plus fort que l’attaque l’était', () => {
  const adverses = personnage('stickman').moveset.coups;
  const contrer = (id, image = 6) => {
    const b = banc('boxeur', {}, { x: -0.5, xm: 0.6 });
    b.j.lancer(coups.esquiveContre);
    b.jouer(null, image);
    b.m.lancer(adverses[id]);
    b.m.action.image = adverses[id].duree.preparation - 1;
    b.jouer(null, 40);
    return b;
  };
  const faible = contrer('poing1');
  assert.equal(faible.compte('contre'), 1);
  proche(faible.j.pourcentage, 0, 'aucun dégât reçu');
  proche(faible.m.pourcentage, coups.riposte.degats, 'au minimum la valeur de base');
  const fort = contrer('smashCote');
  proche(fort.m.pourcentage, adverses.smashCote.degats * 1.3);
  // Raté : rien ne sort, et on est à découvert.
  const rate = banc('boxeur', {}, { xm: 5 });
  rate.appuyer('triangle', { g: [0, -1] });
  rate.jouer(null, 23);
  assert.equal(rate.compte('contre'), 0);
  assert.equal(rate.coup, nom('esquiveContre'), 'encore en récupération');
  assert.ok(!rate.j.intangible);
  const tard = contrer('poing1', 25);
  assert.equal(tard.compte('contre'), 0);
  assert.ok(tard.j.pourcentage > 0);
});

test('jauge KO : elle monte en frappant et en encaissant, puis change △', () => {
  const b = banc('boxeur');
  b.j.gagnerJauge(10, false);
  const frappe = b.j.jauge;
  b.j.gagnerJauge(10, true);
  assert.ok(frappe > 0 && b.j.jauge > frappe && b.j.jauge < 100);
  b.j.gagnerJauge(200, false);
  assert.equal(b.j.jauge, 100);
  b.jouer(null, 1);
  assert.equal(b.compte('jaugePleine'), 1);
  b.appuyer('triangle');
  assert.equal(b.coup, nom('uppercutKO'));
  assert.equal(b.j.jauge, 0, 'elle se vide dès le lancement');
  b.jouer(null, 40);
  assert.ok(b.m.pourcentage >= 30);
  assert.equal(b.coups()[0].niveau, 'ko');

  const air = banc('boxeur').enLAir();
  air.j.remplirJauge();
  air.appuyer('triangle');
  assert.equal(air.coup, nom('uppercutKOAir'));
  assert.ok(coups.uppercutKOAir.degats < coups.uppercutKO.degats * 0.6, 'bien plus faible en l’air');
  // Une direction garde la spéciale habituelle.
  const cote = banc('boxeur', {}, { xm: 5 });
  cote.j.remplirJauge();
  cote.appuyer('triangle', { g: [1, 0] });
  assert.equal(cote.coup, nom('bondi'));
  assert.equal(cote.j.jauge, 100);
  // Encaisser trop de coups en la gardant pleine la fait retomber.
  cote.jouer(null, 60);
  cote.j.gagnerJauge(16, true);
  assert.equal(cote.j.jauge, 50);
});

test('l’uppercut KO traverse le bouclier, les autres coups non', () => {
  const contreBouclier = (preparer) => {
    const b = banc('boxeur');
    preparer(b);
    b.jouer({ b: ['triangle'] }, 3, { ...gardeLevee });
    b.jouer(null, 40, { ...gardeLevee });
    return b;
  };
  const ko = contreBouclier((b) => b.j.remplirJauge());
  assert.ok(ko.m.pourcentage >= 30);
  assert.ok(ko.coups().length === 1 && ko.compte('bouclier') === 0);
  const normal = contreBouclier(() => {});
  assert.ok(normal.m.pourcentage < 2 && normal.compte('bouclier') === 1);
});
const gardeLevee = { axeX: 0, axeY: 0, bouclier: true };

test('spéciales aériennes : une fois par saut, puis chute libre après l’uppercut', () => {
  const b = banc('boxeur').enLAir({ y: 8 });
  b.appuyer('triangle', { g: [1, 0] });
  assert.equal(b.coup, nom('bondi'));
  b.jusqua(() => !b.j.action, 80);
  b.placer({ x: 0, y: 8, xm: 7 });
  b.j.utilises.add(nom('bondi'));
  b.appuyer('triangle', { g: [1, 0] });
  assert.equal(b.coup, null, 'pas de deuxième crochet avant le sol');
  b.appuyer('triangle', { g: [0, 1] });
  assert.equal(b.coup, nom('ascension'));
  b.jusqua(() => b.j.etat === 'chuteLibre', 80);
  b.appuyer('carre');
  b.appuyer('croix');
  assert.equal(b.j.etat, 'chuteLibre', 'plus rien à faire jusqu’au sol');
  b.jusqua(() => b.j.sol, 200);
  b.jouer(null, 3);
  b.appuyer('triangle', { g: [1, 0] });
  assert.equal(b.coup, nom('bondi'), 'de nouveau disponible');
});

test('uppercut ascendant : plusieurs coups qui gardent la cible, puis l’éjection', () => {
  const b = banc('boxeur', {}, { x: 0, xm: 0.6 });
  b.appuyer('triangle', { g: [0, 1] });
  b.jouer(null, 60);
  assert.ok(b.coups().length >= 4, `${b.coups().length} coups`);
  assert.equal(b.coups().at(-1).niveau, 'moyen');
  assert.ok(b.m.y > 1.5);
});

test('les airs restent son point faible, et sa remontée est courte', () => {
  const autres = personnage('epeiste').moveset;
  for (const id of ['airNeutre', 'airAvant', 'airArriere', 'airHaut', 'airBas']) {
    const total = (c) => (c.frappes ?? [c]).reduce((s, f) => s + (f.pointe?.degats ?? f.degats), 0);
    assert.ok(total(coups[id]) < total(autres.coups[id]) * 0.55, id);
  }
  const hauteur = (id) => {
    const b = banc(id).enLAir({ y: 0.5 });
    b.placer({ x: -2.3, xm: 7 });
    b.appuyer('triangle', { g: [0, 1] });
    let max = 0;
    for (let i = 0; i < 60; i += 1) { b.jouer(null); max = Math.max(max, b.j.y); }
    return max;
  };
  assert.ok(hauteur('boxeur') < hauteur('epeiste'));
  assert.ok(moveset.physique.vitesseCourse > autres.physique.vitesseCourse, 'mais il est le plus rapide au sol');
});

test('Smash Final : l’élan doit toucher, puis la séquence se termine par une énorme éjection', () => {
  const b = banc('boxeur', {}, { x: -1, xm: 1 });
  b.j.donnerSmashFinal();
  b.appuyer('triangle');
  assert.ok(b.commandesVues.includes('FINAL_SMASH'));
  assert.equal(b.j.smashFinal, false);
  b.jusqua(() => b.compte('ultime') === 1, 60);
  assert.ok(b.j.intangible);
  b.jusqua(() => b.coup === nom('coupFinal'), 300);
  b.jusqua(() => b.m.y > 2, 200);
  assert.ok(b.m.pourcentage > 40);
  assert.equal(b.coups().at(-1).niveau, 'ko');

  const rate = banc('boxeur', {}, { x: -6, xm: 7 });
  rate.j.donnerSmashFinal();
  rate.appuyer('triangle');
  rate.jouer(null, 90);
  assert.equal(rate.compte('ultime'), 0);
  assert.equal(rate.m.pourcentage, 0);
});

test('la zone de frappe est posée sur le gant, et le corps penché reste vulnérable', () => {
  for (const [id, coup] of Object.entries(coups)) {
    if (coup.sansZone || coup.frappes) continue;
    const a = moveset.animations[coup.animation];
    const cote = (a.membre ?? 'gantD').at(-1);
    const poing = poingDe(a.active, cote);
    const zone = coup.zoneFin ?? coup.zone;
    assert.ok(Math.hypot(zone.x - poing.x, zone.y - poing.y) < 0.1, id);
  }
  const b = banc('boxeur', {}, { xm: 6 });
  b.j.lancer(coups.smashCote);
  b.jouer(null, coups.smashCote.duree.preparation + 1);
  assert.ok(b.j.decalage > 0.3, 'la fente avance la zone vulnérable');
  assert.equal(zonesActives(b.j).length, 1);
});
