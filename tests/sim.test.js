import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Monde } from '../src/sim/monde.js';
import { intentionsVides } from '../src/sim/intentions.js';
import { verifierMoveset } from '../src/sim/moveset.js';
import { ARENE } from '../src/data/arena.js';
import { ANIMATIONS } from '../src/data/animations.js';
import { MOVESET_BASE } from '../src/data/movesets/base.js';
import { BOUCLIER, COMBAT, PHYSIQUE, ROULADE, SAISIE } from '../src/data/config.js';

const BORD = ARENE.plateformes[0].largeur / 2; // demi-largeur du grand sol
const nouveauMonde = () => new Monde(ARENE, [
  { nom: 'J1', moveset: MOVESET_BASE },
  { nom: 'Mannequin', moveset: MOVESET_BASE },
]);
const appui = (champs) => [{ ...intentionsVides(), ...champs }];
function attendre(monde, images, intentions) {
  const evenements = [];
  for (let i = 0; i < images; i += 1) evenements.push(...monde.avancer(intentions));
  return evenements;
}
// Place le joueur à portée du mannequin.
function approcher(monde, distance = 1.2, pourcentage = 0) {
  const [j, m] = monde.combattants;
  j.placer({ x: m.x - distance, y: m.y, sens: 1 });
  m.pourcentage = pourcentage;
  attendre(monde, 1);
  return monde.combattants;
}
// Appuie `fois` fois sur un bouton, au rythme d'un joueur, et renvoie tous les événements.
function enchainer(monde, bouton, fois = 3) {
  const evenements = [];
  for (let i = 0; i < fois; i += 1) {
    evenements.push(...monde.avancer(appui({ [bouton]: true })), ...attendre(monde, 13));
  }
  evenements.push(...attendre(monde, 60));
  return evenements;
}
const lances = (monde) => monde.combattants[0].attaqueEnCours?.nom;

test('le moveset est valide et une donnée manquante est signalée', () => {
  assert.doesNotThrow(() => verifierMoveset(MOVESET_BASE, ANIMATIONS));
  const casse = { ...MOVESET_BASE, coups: { ...MOVESET_BASE.coups, x: { ...MOVESET_BASE.coups.poing1, degats: undefined } } };
  assert.throws(() => verifierMoveset(casse), /degats/);
});

test('saut, double saut, pas de triple saut', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: 6.5, y: 0, sens: 1 }); // rien au-dessus
  attendre(monde, 2);
  monde.avancer(appui({ saut: true }));
  assert.ok(j.vy > 0);
  attendre(monde, 20);
  monde.avancer(appui({ saut: true }));
  assert.ok(j.vy > PHYSIQUE.vitesseDoubleSaut - 1);
  attendre(monde, 20);
  const vy = j.vy;
  monde.avancer(appui({ saut: true }));
  assert.ok(j.vy < vy);
  attendre(monde, 120);
  assert.equal(j.y, 0);
});

test('on traverse par en dessous, on se pose, puis on redescend', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: -4.3, y: 0, sens: 1 });
  attendre(monde, 2);
  monde.avancer(appui({ saut: true }));
  attendre(monde, 90);
  assert.equal(j.y, 2.2);
  monde.avancer(appui({ bas: true }));
  attendre(monde, 60);
  assert.equal(j.y, 0);
  monde.avancer(appui({ bas: true }));
  attendre(monde, 30);
  assert.equal(j.y, 0, 'la plateforme principale ne se traverse pas');
});

test('tomber du bord mène à une éjection puis une réapparition', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: -BORD - 1, y: 1, sens: -1 });
  const evenements = attendre(monde, 200);
  assert.ok(evenements.some((e) => e.type === 'ko' && e.id === 0));
  assert.ok(evenements.some((e) => e.type === 'reapparition' && e.id === 0));
});

test('les deux enchaînements touchent trois fois, à plusieurs distances', () => {
  for (const [bouton, degats] of [['rapide', 13], ['puissante', 22]]) {
    for (const distance of [0.8, 1.2, 1.5]) {
      const monde = nouveauMonde();
      approcher(monde, distance);
      const coups = enchainer(monde, bouton).filter((e) => e.type === 'coup');
      assert.equal(coups.length, 3, `${bouton} à ${distance} m`);
      assert.equal(monde.combattants[1].pourcentage, degats);
    }
  }
});

test('un seul appui donne un seul coup, et le poing porte plus loin qu’avant', () => {
  const monde = nouveauMonde();
  approcher(monde, 1.9);
  assert.equal(enchainer(monde, 'rapide', 1).filter((e) => e.type === 'coup').length, 1);
});

test('la direction choisit le coup, au sol comme en l’air', () => {
  const cas = [[{ rapide: true, axeY: 1 }, 'Poing vers le haut'], [{ puissante: true, axeY: -1 }, 'Balayage'], [{ smashAppui: 'haut' }, 'Smash uppercut']];
  for (const [intentions, nom] of cas) {
    const monde = nouveauMonde();
    attendre(monde, 2);
    monde.avancer(appui(intentions));
    assert.equal(lances(monde), nom);
  }
  const monde = nouveauMonde();
  attendre(monde, 2);
  monde.avancer(appui({ saut: true }));
  attendre(monde, 5);
  monde.avancer(appui({ smashAppui: 'gauche' }));
  assert.equal(lances(monde), 'Pied arrière');
});

test('« bas + attaque » sur une plateforme ne fait pas tomber', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: -4.3, y: 2.2, sens: 1 });
  attendre(monde, 2);
  monde.avancer(appui({ bas: true, axeY: -1 }));
  attendre(monde, 2, appui({ axeY: -1 }));
  monde.avancer(appui({ rapide: true, axeY: -1 }));
  attendre(monde, 40);
  assert.equal(j.y, 2.2);
});

test('le smash se charge tant que la direction est maintenue', () => {
  const degats = (images) => {
    const monde = nouveauMonde();
    // Loin du bord : un smash chargé ne doit pas sortir la cible avant la mesure.
    monde.combattants[1].placer({ x: -5, y: 0, sens: -1 });
    const [, m] = approcher(monde, 1.4);
    monde.avancer(appui({ smashAppui: 'droite', smashTenu: 'droite' }));
    attendre(monde, images, appui({ smashTenu: 'droite' }));
    if (images === 50) assert.equal(m.pourcentage, 0, 'rien tant qu’on charge');
    attendre(monde, 60);
    return m.pourcentage;
  };
  assert.equal(degats(0), 16);
  assert.ok(degats(50) > 18);
  assert.ok(Math.abs(degats(300) - 16 * 1.4) < 1e-9, 'la charge plafonne puis part seule');
});

test('le bouclier encaisse trois coups à 10 % puis se brise', () => {
  const monde = nouveauMonde();
  const [j, m] = approcher(monde);
  const garde = [undefined, { ...intentionsVides(), bouclier: true }];
  const types = [];
  for (let i = 0; i < 3; i += 1) {
    j.placer({ x: m.x - 1.2, y: 0, sens: 1 });
    types.push(...attendre(monde, 2, garde).map((e) => e.type));
    types.push(...monde.avancer([appui({ rapide: true })[0], garde[1]]).map((e) => e.type));
    types.push(...attendre(monde, 30, garde).map((e) => e.type));
  }
  assert.deepEqual(types.filter((t) => ['bouclier', 'brisure', 'coup'].includes(t)), ['bouclier', 'bouclier', 'brisure']);
  assert.ok(Math.abs(m.pourcentage - 0.9) < 1e-9);
  assert.equal(m.etat, 'etourdi');
  attendre(monde, BOUCLIER.etourdi + BOUCLIER.recharge + 5);
  assert.equal(m.bouclier, BOUCLIER.coups);
});

test('la saisie traverse le bouclier et le joystick droit choisit la direction', () => {
  const attendus = { droite: [1, 1], gauche: [-1, 1], haut: [0, 1], bas: [1, 1] };
  for (const [direction, [signeX, signeY]] of Object.entries(attendus)) {
    const monde = nouveauMonde();
    const [j, m] = approcher(monde, 1);
    const garde = { ...intentionsVides(), bouclier: true };
    attendre(monde, 2, [undefined, garde]);
    monde.avancer([appui({ saisie: true })[0], garde]);
    attendre(monde, 10, [undefined, garde]);
    assert.equal(j.tient, 1);
    monde.avancer(appui({ smashAppui: direction, smashTenu: direction }));
    assert.equal(j.tient, null);
    assert.ok(m.pourcentage > 0 && Math.sign(m.vy) === signeY, direction);
    if (signeX) assert.equal(Math.sign(m.vx), signeX, direction);
  }
});

test('sans action, la victime se libère ; frapper le porteur la libère aussi', () => {
  const monde = nouveauMonde();
  const [j, m] = approcher(monde, 1);
  monde.avancer(appui({ saisie: true }));
  attendre(monde, 200);
  assert.deepEqual([j.tient, m.tenuPar, m.pourcentage], [null, null, 0]);
});

test('l’éjection grandit avec le pourcentage et le smash éjecte à haut pourcentage', () => {
  const essai = (p) => {
    const monde = nouveauMonde();
    approcher(monde, 1.3, p);
    const evenements = monde.avancer(appui({ smashAppui: 'droite' }));
    evenements.push(...attendre(monde, 200));
    return { force: evenements.find((e) => e.type === 'coup').force, ko: evenements.some((e) => e.type === 'ko') };
  };
  const [a, b, c] = [0, 60, 150].map(essai);
  assert.ok(a.force < b.force && b.force < c.force);
  assert.equal(a.ko, false);
  assert.equal(c.ko, true);
});

test('après une éjection le pourcentage repart de zéro, et on peut replacer le mannequin', () => {
  const monde = nouveauMonde();
  const [, m] = approcher(monde, 1.3, 200);
  monde.avancer(appui({ smashAppui: 'droite' }));
  attendre(monde, 200 + COMBAT.imagesAvantReapparition);
  assert.equal(m.pourcentage, 0);
  m.pourcentage = 50;
  m.reinitialiser();
  assert.deepEqual([m.pourcentage, m.x, m.y, m.vx], [0, ARENE.emplacements[1].depart.x, 0, 0]);
});

test('double impulsion puis maintien : sprint jusqu’au relâchement, avec sa poussière', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: -7, y: 0, sens: 1 });
  attendre(monde, 2);
  const droite = appui({ axeX: 1 });
  attendre(monde, 4, droite);
  attendre(monde, 4);
  const evenements = attendre(monde, 20, droite);
  assert.equal(evenements.filter((e) => e.type === 'sprint').length, 1);
  assert.equal(j.etat, 'sprint');
  assert.ok(Math.abs(j.vx - PHYSIQUE.vitesseSprint) < 1e-9);
  attendre(monde, 30);
  attendre(monde, 8, droite);
  assert.ok(j.vx <= PHYSIQUE.vitesseCourse, 'une seule impulsion ne relance pas le sprint');
});

test('deux impulsions trop espacées ne font pas sprinter', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: -7, y: 0, sens: 1 });
  attendre(monde, 4, appui({ axeX: 1 }));
  attendre(monde, 30);
  attendre(monde, 20, appui({ axeX: 1 }));
  assert.equal(j.etat, 'course');
});

// Joueur posé au sol, regard à droite, loin du mannequin et des bords.
function debout(sens = 1) {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: -7, y: 0, sens });
  attendre(monde, 2);
  return { monde, j };
}

test('un petit coup de stick vers l’arrière retourne sur place, sans avancer', () => {
  const { monde, j } = debout();
  const { x } = j;
  monde.avancer(appui({ axeX: -1 }));
  assert.equal(j.sens, -1, 'il se retourne aussitôt');
  attendre(monde, PHYSIQUE.demiTour - 2, appui({ axeX: -1 }));
  attendre(monde, 20);
  assert.equal(j.x, x);
  assert.deepEqual([j.sens, j.etat], [-1, 'repos']);
});

test('stick maintenu vers l’arrière : demi-tour, puis course', () => {
  const { monde, j } = debout();
  attendre(monde, PHYSIQUE.demiTour, appui({ axeX: -1 }));
  assert.equal(j.vx + 0, 0);
  attendre(monde, 6, appui({ axeX: -1 }));
  assert.ok(Math.abs(j.vx + PHYSIQUE.vitesseCourse) < 1e-9);
  assert.equal(j.etat, 'course');
});

test('le demi-tour ne retarde ni un départ vers l’avant, ni un saut, ni un sprint, ni une retombée en arrière', () => {
  const avant = debout();
  avant.monde.avancer(appui({ axeX: 1 }));
  assert.ok(avant.j.vx > 1);

  const saut = debout();
  saut.monde.avancer(appui({ axeX: -1, saut: true, sautTenu: true }));
  attendre(saut.monde, 2, appui({ axeX: -1, sautTenu: true }));
  assert.ok(saut.j.vy > 0 && saut.j.vx < -1);

  const sprint = debout();
  attendre(sprint.monde, 3, appui({ axeX: -1 }));
  attendre(sprint.monde, 3);
  attendre(sprint.monde, 2, appui({ axeX: -1 }));
  assert.ok(sprint.j.sprint === -1 && sprint.j.vx < -1);

  // Il retombe en reculant, stick déjà tenu : au sol il se retourne sans perdre son élan.
  const chute = debout();
  chute.j.placer({ x: -7, y: 2, sens: 1 });
  chute.j.mecaniques = { regardAerien: true };
  attendre(chute.monde, 60, appui({ axeX: -1 }));
  assert.ok(chute.j.sol && chute.j.sens === -1);
  assert.ok(Math.abs(chute.j.vx + PHYSIQUE.vitesseCourse) < 1e-9);
});

test('en pleine course, changer de côté freine d’abord', () => {
  const { monde, j } = debout();
  attendre(monde, 12, appui({ axeX: 1 }));
  attendre(monde, PHYSIQUE.demiTour, appui({ axeX: -1 }));
  assert.equal(j.sens, -1);
  assert.equal(j.vx + 0, 0);
  attendre(monde, 2, appui({ axeX: -1 }));
  assert.ok(j.vx < 0);
});

const DUREE = ROULADE.preparation + ROULADE.deplacement + ROULADE.recuperation;
// Lève le bouclier, puis incline vers `direction`.
function rouler(monde, direction, extra = {}) {
  attendre(monde, 3, appui({ bouclier: true }));
  return monde.avancer(appui({ bouclier: true, axeX: direction, ...extra }));
}

test('roulade avant : on avance, on finit dos tourné, sans pouvoir attaquer', () => {
  for (const direction of [1, -1]) {
    const monde = nouveauMonde();
    const [j] = monde.combattants;
    j.placer({ x: 0, y: 0, sens: direction });
    rouler(monde, direction);
    assert.equal(j.etat, 'roulade');
    assert.equal(j.enGarde, false);
    let precedent = j.x;
    for (let n = 1; n < DUREE; n += 1) {
      monde.avancer(appui({ axeX: -direction, rapide: n === 5, saut: n === 6 }));
      assert.ok(Math.abs(j.x - precedent) < 0.15, 'déplacement continu, pas de téléportation');
      assert.equal(j.action, null);
      assert.equal(j.y, 0);
      precedent = j.x;
    }
    monde.avancer();
    assert.ok(Math.abs(j.x - direction * ROULADE.distance) < 0.01);
    assert.equal(j.sens, -direction);
    assert.equal(j.roulade, null);
  }
});

test('roulade arrière : on recule en gardant son orientation', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: 0, y: 0, sens: 1 });
  rouler(monde, -1);
  attendre(monde, DUREE);
  assert.ok(j.x < -1);
  assert.equal(j.sens, 1);
});

test('intangible un court moment seulement', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: 0, y: 0, sens: 1 });
  rouler(monde, 1);
  let images = 0;
  for (let n = 0; n < DUREE; n += 1) {
    monde.avancer();
    if (j.intangible) images += 1;
  }
  assert.equal(images, ROULADE.intangible.duree);
});

test('un coup traverse un combattant intangible', () => {
  const monde = nouveauMonde();
  const [j, m] = approcher(monde, 1.2);
  const garde = { ...intentionsVides(), bouclier: true };
  attendre(monde, 3, [undefined, garde]);
  monde.avancer(appui({ rapide: true }));
  const coups = [...monde.avancer([undefined, { ...garde, axeX: 0 }])];
  m.roulade = { image: ROULADE.intangible.debut, direction: 1, sensDepart: -1 };
  coups.push(...attendre(monde, 6));
  assert.equal(coups.filter((e) => e.type === 'coup' || e.type === 'bouclier').length, 0);
  assert.equal(m.pourcentage, 0);
});

test('la roulade s’arrête au bord de la plateforme', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  j.placer({ x: BORD - 0.4, y: 0, sens: 1 });
  rouler(monde, 1);
  attendre(monde, DUREE);
  assert.ok(j.x <= BORD && j.y === 0 && j.sol);
});

test('sans bouclier, incliner le stick fait courir, pas rouler', () => {
  const monde = nouveauMonde();
  const [j] = monde.combattants;
  attendre(monde, 2);
  attendre(monde, 5, appui({ axeX: 1 }));
  assert.equal(j.roulade, null);
});

function saisirMannequin(monde) {
  const [j, m] = approcher(monde, 1);
  monde.avancer(appui({ saisie: true }));
  attendre(monde, 10);
  assert.equal(j.tient, 1);
  return [j, m];
}

test('en saisie, chaque coup de poing fait des dégâts sans éjecter ni lâcher', () => {
  const monde = nouveauMonde();
  const [j, m] = saisirMannequin(monde);
  for (let i = 0; i < 3; i += 1) {
    monde.avancer(appui({ rapide: true }));
    attendre(monde, 20);
  }
  assert.equal(m.pourcentage, 4.5);
  assert.equal(j.tient, 1);
  assert.equal(m.vx, 0);
  attendre(monde, 200);
  assert.equal(j.attaqueEnCours, null, 'aucun coup parti après la libération');
});

test('secouer le joystick à gauche et à droite libère plus vite', () => {
  const duree = (debat) => {
    const monde = nouveauMonde();
    const [j] = saisirMannequin(monde);
    let n = 0;
    while (j.tient !== null) {
      monde.avancer([undefined, { ...intentionsVides(), axeX: debat(n) }]);
      n += 1;
    }
    return n;
  };
  const passive = duree(() => 0);
  const active = duree((n) => (Math.floor(n / 4) % 2 ? 1 : -1));
  assert.ok(passive > SAISIE.duree - 15);
  assert.ok(active < passive / 2, `${active} contre ${passive}`);
  assert.ok(duree(() => 1) > passive - 20, 'garder le stick d’un côté ne sert presque à rien');
});
