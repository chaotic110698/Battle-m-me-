import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { ecartAuSol } from '../src/data/squelette.js';
import { Fourreau } from '../src/render/fourreau.js';
import { zonesActives, touche } from '../src/sim/combat.js';
import { EPEE } from '../src/sim/lame.js';
import { dureeTotale } from '../src/sim/moveset.js';
import { BOUCLIER, CORPS } from '../src/data/config.js';
import { banc, BORD } from './banc.js';

const { moveset } = personnage('epeiste');
const { coups } = moveset;
const nom = (id) => coups[id].nom;
const proche = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, message ?? `${a} au lieu de ${b}`);
const GARDE = { axeX: 0, axeY: 0, bouclier: true };

// Lance un coup et maintient la cible à `ecart` mètres, sans qu'elle bouge.
function frapperA(id, ecart, { y = 0, derriere = false } = {}) {
  const b = banc('epeiste', {}, { x: 0, y, xm: 7 });
  b.j.lancer(coups[id]);
  for (let i = 0; i < dureeTotale(coups[id]) && b.j.action; i += 1) {
    const vise = b.j.x + ecart * (derriere ? -1 : 1);
    b.m.placer({ x: vise, y: Math.max(0, b.j.y), sens: -1 });
    b.jouer(null, 1);
    if (b.coups().length) break;
  }
  return b;
}

test('la pointe fait plus mal que la lame, et la poignée moins', () => {
  for (const id of ['taille1', 'taille2', 'coteTilt', 'hautTilt', 'basTilt', 'courseTaille', 'smashCote', 'airAvant', 'perce', 'danse1', 'danse4']) {
    const { degats, pointe } = coups[id];
    const parties = {};
    for (let ecart = 0.2; ecart < 3; ecart += 0.05) {
      const b = frapperA(id, ecart, { y: id.startsWith('air') ? 3 : 0 });
      const [coup] = b.coups();
      if (coup) parties[coup.partie] = b.m.pourcentage;
    }
    proche(parties.pointe, pointe.degats, `${id} pointe : ${parties.pointe}`);
    proche(parties.lame, degats, `${id} lame : ${parties.lame}`);
    if (parties.poignee) proche(parties.poignee, degats * 0.85, `${id} poignée`);
    assert.ok(pointe.degats > degats * 1.2 && pointe.ejection.croissance > coups[id].ejection.croissance);
  }
});

test('de près la poignée, puis la lame, puis la pointe : la distance décide', () => {
  const partie = (ecart) => frapperA('smashCote', ecart).coups()[0]?.partie ?? 'rien';
  const distances = Array.from({ length: 50 }, (_, i) => 0.5 + i * 0.05);
  const suite = distances.map(partie);
  assert.deepEqual(suite.filter((p, i) => p !== suite[i - 1]), ['poignee', 'lame', 'pointe', 'rien']);
  const portee = distances.filter((_, i) => suite[i] === 'pointe');
  assert.ok(portee.length >= 4 && portee.length <= 12, `fenêtre de pointe : ${portee.join(' ')}`);
  // L'effet et l'éjection suivent.
  assert.equal(frapperA('smashCote', portee[2]).coups()[0].niveau, 'pointe');
});

test('une seule partie compte : jamais lame et pointe ensemble', () => {
  for (const id of ['taille1', 'coteTilt', 'smashCote', 'airAvant', 'airHaut']) {
    for (let ecart = 0.4; ecart < 2.8; ecart += 0.2) {
      const b = banc('epeiste', {}, { x: 0, y: id.startsWith('air') ? 3 : 0, xm: 7 });
      b.j.lancer(coups[id]);
      for (let i = 0; i < dureeTotale(coups[id]) && b.j.action; i += 1) {
        b.m.placer({ x: b.j.x + ecart, y: Math.max(0, b.j.y), sens: -1 });
        b.jouer(null, 1);
      }
      assert.ok(b.coups().length <= 1, `${id} à ${ecart} : ${b.coups().length} impacts`);
    }
  }
});

test('□ □ : deux tailles ; un seul appui n’en donne qu’une', () => {
  const un = banc('epeiste');
  un.appuyer('carre');
  un.jouer(null, 50);
  assert.deepEqual(un.lances, [nom('taille1')]);
  const deux = banc('epeiste');
  deux.appuyer('carre'); deux.jouer(null, 5); deux.appuyer('carre'); deux.jouer(null, 60);
  assert.deepEqual(deux.lances, [nom('taille1'), nom('taille2')]);
  assert.equal(deux.coups().length, 2);
});

test('la lame balaie tout son arc : une cible entre deux images est touchée', () => {
  const b = banc('epeiste', {}, { x: 0, xm: 7 });
  b.j.lancer(coups.coteTilt);
  b.jouer(null, coups.coteTilt.duree.preparation);
  const [debut] = [zonesActives(b.j)];
  // Entre la première et la dernière position de l'image, aucun trou plus large que la lame.
  const pointes = debut.filter((z) => z.detail.partie === 'pointe');
  assert.ok(pointes.length >= 4);
  for (let i = 1; i < pointes.length; i += 1) {
    assert.ok(Math.hypot(pointes[i].x2 - pointes[i - 1].x2, pointes[i].y2 - pointes[i - 1].y2) < EPEE.epaisseur * 2 + CORPS.rayon * 2);
  }
  // Une charge très rapide ne traverse pas la cible sans la toucher.
  const charge = banc('epeiste', {}, { x: -3, xm: 1 });
  charge.j.lancer(coups.elanCritique);
  charge.jouer(null, 40);
  assert.equal(charge.compte('ultime'), 1);
});

test('smash croisé et double taille aérienne : deux frappes distinctes', () => {
  const devant = frapperA('smashBas', 1.1);
  assert.ok(devant.m.pourcentage >= 9 * 0.85);
  const b = banc('epeiste', {}, { x: 0, xm: -1.2 });
  b.j.lancer(coups.smashBas);
  b.jouer(null, 24);
  assert.equal(b.coups().length, 1, 'la deuxième frappe couvre l’arrière');
  assert.ok(b.m.pourcentage > 9 && b.m.vx < 0);
  const air = banc('epeiste', {}, { x: 0, y: 3, xm: 7 });
  air.j.lancer(coups.airNeutre);
  for (let i = 0; i < 26; i += 1) { air.m.placer({ x: air.j.x + 1.3, y: air.j.y, sens: -1 }); air.jouer(null, 1); }
  assert.equal(air.coups().length, 2);
});

test('smash au zénith : la lame protège au-dessus, et les côtés de près', () => {
  const auDessus = (y) => {
    const b = banc('epeiste', {}, { x: 0, xm: 0.1, ym: y });
    b.j.lancer(coups.smashHaut);
    for (let i = 0; i < 18; i += 1) { b.m.placer({ x: 0.1, y, sens: -1 }); b.jouer(null, 1); }
    return b.m.pourcentage;
  };
  proche(auDessus(2.4), 12);
  proche(auDessus(3), 17, 'la pointe, tout en haut');
  const cote = banc('epeiste', {}, { x: 0, xm: -0.7 });
  cote.j.lancer(coups.smashHaut);
  cote.jouer(null, 18);
  assert.ok(cote.m.pourcentage > 7 && cote.m.pourcentage < 12, 'moins fort sur les côtés');
});

test('volte aérienne : on frappe derrière soi et on se retourne', () => {
  const b = banc('epeiste', {}, { x: 0, y: 4, sens: 1, xm: 7 });
  b.j.lancer(coups.airArriere);
  const { preparation, active } = coups.airArriere.duree;
  for (let i = 0; i < preparation + active + 2; i += 1) { b.m.placer({ x: b.j.x - 1.8, y: b.j.y, sens: 1 }); b.jouer(null, 1); }
  assert.ok(b.m.pourcentage >= 9);
  b.jusqua(() => !b.j.action, 40);
  assert.equal(b.j.sens, -1);
});

test('faux plongeante : la pointe juste sous les pieds rabat vers le bas', () => {
  const frapper = (dx, dy) => {
    const b = banc('epeiste', {}, { x: 0, y: 6, xm: 7 });
    b.j.lancer(coups.airBas);
    for (let i = 0; i < 14 && !b.coups().length; i += 1) {
      b.m.placer({ x: b.j.x + dx, y: b.j.y + dy, sens: -1 });
      b.jouer(null, 1);
    }
    return b;
  };
  const meteore = frapper(0.1, -2.3);
  assert.equal(meteore.coups()[0].niveau, 'meteore');
  assert.ok(meteore.m.vy < -5);
  const devant = frapper(1.7, 0.2);
  assert.notEqual(devant.coups()[0].niveau, 'meteore');
  assert.ok(devant.m.vy > 0);
});

test('perce-bouclier : il vide le bouclier selon ce qu’il en reste, et ne bouge pas en chargeant', () => {
  const contre = (points, charge) => {
    const b = banc('epeiste', {}, { x: -0.7, xm: 0.7 });
    b.m.bouclier = points;
    b.jouer({ b: ['triangle'] }, 3 + charge, GARDE);
    const x = b.j.x;
    assert.ok(charge === 0 || Math.abs(x + 0.7) < 0.05, 'immobile pendant la charge');
    b.jouer(null, 40, GARDE);
    return b;
  };
  const entier = contre(BOUCLIER.coups, 0);
  assert.equal(entier.compte('brisure'), 0);
  assert.equal(entier.m.bouclier, BOUCLIER.coups - 2);
  assert.ok(entier.evenements.some((e) => e.type === 'bouclier' && e.perce));
  assert.equal(contre(BOUCLIER.coups - 1, 0).compte('brisure'), 1, 'un bouclier entamé se brise');
  const charge = contre(BOUCLIER.coups, 90);
  assert.equal(charge.compte('brisure'), 1, 'chargé, il brise un bouclier entier');
  assert.ok(charge.m.etourdi > 100);
  // Sans bouclier, il frappe normalement, plus fort une fois chargé.
  const direct = (charge) => {
    const b = banc('epeiste', {}, { x: -0.9, xm: 0.9 });
    b.jouer({ b: ['triangle'] }, 15 + charge);
    b.jouer(null, 40);
    const { degats, pointe } = coups.perce;
    return b.m.pourcentage / { poignee: degats * 0.85, lame: degats, pointe: pointe.degats }[b.coups()[0].partie];
  };
  proche(direct(0), 1);
  proche(direct(100), 1 + coups.perce.bonusCharge);
});

// ---------- Danse des lames ----------
// Joue la danse avec une direction par pas : 'n' neutre, 'h' haut, 'b' bas.
const VERS = { n: [0, 0], h: [0, 1], b: [0, -1] };
function danser(suite, { delai = 6, xm = 0.7 } = {}) {
  const b = banc('epeiste', {}, { x: -0.7, xm });
  b.appuyer('triangle', { g: [1, 0] });
  for (const pas of suite) {
    b.jouer({ g: VERS[pas] }, delai);
    b.appuyer('triangle', { g: VERS[pas] });
  }
  b.jouer(null, 90);
  return b;
}
const attendu = (suite) => {
  const ids = ['danse1'];
  for (const pas of suite) ids.push(coups[ids.at(-1)].suite[{ n: 'neutre', h: 'haut', b: 'bas' }[pas]]);
  return ids.map(nom);
};

test('danse des lames : les 27 combinaisons de directions donnent les bons pas', () => {
  const vus = new Set();
  for (const a of 'nhb') for (const b of 'nhb') for (const c of 'nhb') {
    const suite = a + b + c;
    const essai = danser(suite);
    assert.deepEqual(essai.lances, attendu(suite), suite);
    essai.lances.forEach((n) => vus.add(n));
    assert.ok(essai.coups().length >= 4, `${suite} : ${essai.coups().length} impacts`);
  }
  assert.deepEqual([...vus].sort(), Object.keys(coups).filter((id) => /^danse/.test(id)).map(nom).sort(), 'aucune variante oubliée');
});

test('danse des lames : quatre pas au plus, et seulement si l’on rappuie à temps', () => {
  assert.equal(danser('nnnnn').lances.filter((n) => n.startsWith('Danse')).length >= 4, true);
  const cinq = banc('epeiste', {}, { x: -0.7, xm: 0.7 });
  cinq.appuyer('triangle', { g: [1, 0] });
  for (let i = 0; i < 3; i += 1) { cinq.jouer(null, 6); cinq.appuyer('triangle'); }
  assert.equal(coups.danse4.suite, undefined, 'le quatrième pas termine la danse');
  // Trop tard : la danse s'arrête au premier pas.
  const tard = banc('epeiste', {}, { x: -0.7, xm: 5 });
  tard.appuyer('triangle', { g: [1, 0] });
  tard.jouer(null, 45);
  assert.deepEqual(tard.lances, [nom('danse1')]);
  assert.equal(tard.coup, null);
  const court = banc('epeiste', {}, { x: -0.7, xm: 5 });
  court.appuyer('triangle', { g: [1, 0] });
  court.jouer(null, 6);
  court.appuyer('triangle');
  court.jouer(null, 50);
  assert.equal(court.lances.length, 2, 'on peut s’arrêter après chaque pas');
});

test('danse des lames : elle marche aussi en l’air, et ne retient la chute qu’une fois', () => {
  const b = banc('epeiste').enLAir({ y: 11, vy: -4 });
  b.appuyer('triangle', { g: [1, 0] });
  b.jusqua(() => b.j.vy > 0, 20);
  b.jusqua(() => !b.j.action, 60);
  b.j.y = 11;
  b.j.vy = -8;
  b.appuyer('triangle', { g: [1, 0] });
  b.jouer(null, 6);
  assert.ok(b.j.vy < -8, 'la deuxième danse ne freine plus');
});

test('envolée tranchante : sert à remonter, le premier contact est le plus fort', () => {
  const sol = banc('epeiste', {}, { x: -2.3, xm: -1.4 });
  sol.appuyer('triangle', { g: [0, 1] });
  assert.equal(sol.coup, nom('envolee'));
  sol.jouer(null, 40);
  proche(sol.m.pourcentage, 11);
  assert.equal(sol.coups().length, 1, 'un seul impact');
  const tardif = frapperA('envolee', 0.9);
  proche(tardif.m.pourcentage, 11);
  const haut = banc('epeiste', {}, { x: -2.3, xm: 7 });
  haut.j.lancer(coups.envolee);
  haut.jouer(null, coups.envolee.duree.preparation + 4);
  haut.m.placer({ x: haut.j.x + 0.3, y: haut.j.y + 1.6, sens: -1 });
  haut.jouer(null, 3);
  proche(haut.m.pourcentage, 7, 'plus faible ensuite');
  // Depuis le bas du terrain, on rattrape la plateforme.
  const chute = banc('epeiste', {}, { xm: 0 });
  chute.placer({ x: BORD + 1.3, y: -3.4, sens: -1, xm: 0 });
  chute.jouer({ b: ['triangle'], g: [-0.4, 0.9] }, 3);
  chute.jusqua(() => chute.j.rebord || chute.j.sol, 120, { g: [-1, 0] });
  // Orientée du mauvais côté, la spéciale suit quand même le stick.
  const dos = banc('epeiste', {}, { x: 0, xm: 7 });
  dos.appuyer('triangle', { g: [-0.4, 0.9] });
  assert.equal(dos.j.sens, -1);
});

test('parade : elle renvoie le coup, plus fort, et punit si elle est ratée', () => {
  const adverses = personnage('stickman').moveset.coups;
  const parer = (id, image) => {
    const b = banc('epeiste', {}, { x: -0.6, xm: 0.6 });
    b.j.lancer(coups.parade);
    b.jouer(null, image);
    b.m.lancer(adverses[id]);
    b.m.action.image = adverses[id].duree.preparation - 1;
    b.jouer(null, 40);
    return b;
  };
  const faible = parer('poing1', 8);
  proche(faible.j.pourcentage, 0);
  proche(faible.m.pourcentage, coups.riposte.degats);
  proche(parer('smashCote', 8).m.pourcentage, adverses.smashCote.degats * 1.2);
  assert.ok(parer('poing1', 2).j.pourcentage > 0, 'trop tôt');
  assert.ok(parer('poing1', 28).j.pourcentage > 0, 'trop tard');
  // Une prise n'est pas parée.
  const prise = banc('epeiste', {}, { x: 0, xm: 0.9 });
  prise.j.lancer(coups.parade);
  prise.jouer(null, 8);
  prise.m.lancer(personnage('stickman').moveset.saisie, { saisie: true });
  prise.m.action.image = 5;
  prise.jouer(null, 2);
  assert.equal(prise.j.tenuPar, 1);
});

test('Smash Final : la charge touche, puis un seul coup énorme et le salut', () => {
  const b = banc('epeiste', {}, { x: -3, xm: 2, pct: 30 });
  b.j.donnerSmashFinal();
  b.appuyer('triangle');
  assert.equal(b.coup, nom('elanCritique'));
  b.jusqua(() => b.compte('ultime') === 1, 60);
  b.jusqua(() => b.coups((e) => e.critique).length === 1, 60);
  proche(b.m.pourcentage, 30 + coups.elanCritique.degats + coups.coupCritique.degats);
  b.jusqua(() => b.m.estKO, 300);
  assert.equal(b.j.kos, 1);
});

test('en fente ou accroupi, la zone vulnérable suit le corps', () => {
  const b = banc('epeiste', {}, { xm: 7 });
  b.j.lancer(coups.smashCote);
  b.jouer(null, coups.smashCote.duree.preparation + 1);
  assert.ok(b.j.decalage > 0.2);
  const bas = banc('epeiste', {}, { xm: 7 });
  bas.j.lancer(coups.basTilt);
  bas.jouer(null, coups.basTilt.duree.preparation + 1);
  assert.ok(bas.j.hauteur < 1.4);
  // Un coup haut passe au-dessus.
  const zone = { x: bas.j.x, y: 1.95, rayon: 0.3 };
  assert.ok(!touche(zone, bas.j));
  bas.jusqua(() => !bas.j.action, 60);
  assert.equal(bas.j.hauteur, CORPS.hauteur);
  assert.ok(touche(zone, bas.j));
});

test('pas de super-armure : un coup reçu interrompt son attaque', () => {
  const b = banc('epeiste', {}, { x: -0.5, xm: 0.6 });
  b.j.lancer(coups.smashCote);
  b.jouer(null, 5);
  const direct = personnage('stickman').moveset.coups.poing1;
  b.m.lancer(direct);
  b.m.action.image = direct.duree.preparation - 1;
  b.jouer(null, 2);
  assert.equal(b.coup, null);
  assert.ok(b.j.pourcentage > 0);
});

test('les combattants s’affrontent dans tous les sens, sans erreur ni valeur perdue', () => {
  const boutons = ['carre', 'triangle', 'croix', 'l1', 'r1', 'r2'];
  let graine = 7;
  const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  for (const { id: a } of PERSONNAGES) {
    for (const { id: adversaire } of PERSONNAGES) {
      const b = banc(a, { adversaire, regles: { jaugeFinale: true } });
      for (let i = 0; i < 260; i += 1) {
        // On les remet face à face de temps en temps : le but est qu'ils se touchent.
        if (i % 12 === 0 && !b.j.estKO && !b.m.estKO && b.j.tient === null && b.m.tient === null) {
          b.j.placer({ x: -0.7, y: 0, sens: 1 });
          b.m.placer({ x: 0.7, y: 0, sens: -1 });
        }
        const stick = () => [Math.round(hasard() * 2 - 1), Math.round(hasard() * 2 - 1)];
        const mannequin = { ...GARDE, bouclier: hasard() < 0.1, rapide: hasard() < 0.4, speciale: hasard() < 0.3, saut: hasard() < 0.1, axeX: Math.sign(b.j.x - b.m.x) * (hasard() < 0.7 ? 1 : 0) };
        b.jouer({ b: boutons.filter(() => hasard() < 0.2), g: stick(), d: hasard() < 0.1 ? stick() : [0, 0] }, 1 + Math.floor(hasard() * 8), mannequin);
        for (const c of [b.j, b.m]) for (const v of [c.x, c.y, c.vx, c.vy, c.pourcentage, c.jauge]) assert.ok(Number.isFinite(v), `${a} contre ${adversaire}, étape ${i}`);
      }
      assert.ok(b.compte('coup') > 10, `${a} contre ${adversaire} : ${b.compte('coup')} coups`);
    }
  }
});

test('il court l’épée au fourreau, et l’a en main avant de toucher', () => {
  const bassin = new THREE.Bone();
  bassin.position.set(0, 0.965, 0);
  const suivre = (b, entree, images) => { for (let i = 0; i < images; i += 1) { b.jouer(entree); b.fourreau.maj(b.j, 1 / 60, 0); } };
  const partir = (entree, images) => {
    const b = banc('epeiste', {}, { x: -BORD + 2, xm: BORD - 1 });
    b.fourreau = new Fourreau({ bassin }, bassin.position, {});
    suivre(b, entree, images);
    return b;
  };
  const COURIR = { g: [1, 0] };
  assert.equal(partir(COURIR, 6).fourreau.geste, 0, 'deux pas ne suffisent pas à la ranger');
  assert.equal(partir(COURIR, 50).fourreau.geste, 1);
  const sprint = partir({ ...COURIR, b: ['l3'] }, 24);
  assert.equal(sprint.j.etat, 'sprint');
  assert.equal(sprint.fourreau.geste, 1);
  suivre(sprint, null, 40);
  assert.equal(sprint.j.etat, 'repos');
  assert.equal(sprint.fourreau.geste, 0, 'à l’arrêt, il la dégaine');
  // Quel que soit le coup lancé en pleine course, la lame est dans la main quand elle frappe.
  for (const coup of Object.values(coups)) {
    const b = partir(COURIR, 40);
    b.j.lancer(coup);
    let vu = false;
    for (let i = 0; i < dureeTotale(coup) && b.j.action; i += 1) {
      suivre(b, null, 1);
      if (!b.j.action || b.j.action.image < coup.duree.preparation) continue;
      assert.equal(b.fourreau.geste, 0, coup.nom);
      vu = true;
      break;
    }
    assert.ok(vu, coup.nom);
  }
});

test('en courant, un pied touche le sol à chaque appui et aucun ne passe dessous', () => {
  for (const nomAnimation of ['course', 'sprint']) {
    const { poses } = moveset.animations[nomAnimation];
    assert.equal(poses.length, 8);
    for (const [i, pose] of poses.entries()) {
      const ecart = -ecartAuSol(pose);
      assert.ok(ecart > -1e-6, `${nomAnimation} ${i} : ${ecart}`);
      if (i % 4 < 2) assert.ok(ecart < 1e-6, `${nomAnimation} ${i} : appui à ${ecart}`);
    }
  }
});
