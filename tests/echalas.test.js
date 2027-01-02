import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { tenue } from '../src/data/teintes.js';
import { palierReveil } from '../src/sim/reveil.js';
import { verifierMoveset } from '../src/sim/moveset.js';
import { Photographe } from '../src/reseau/photo.js';
import { listeDesCoups } from '../src/ui/coups.js';
import { reglagesParDefaut } from '../src/reglages.js';
import { Bot } from '../src/ia/bot.js';
import { bot } from '../src/data/bots.js';
import { intentionsVides as videDe } from '../src/sim/intentions.js';
import { BORD, banc } from './banc.js';

// Comme dans affichage.test.js : sans page construite par Vite, aucun fichier d'image n'est trouvé.
registerHooks({
  load(url, contexte, suite) {
    const module = suite(url, contexte);
    return url.endsWith('/render/ressources.js') ? { ...module, source: String(module.source).replace(/import\.meta\.glob\([^;]*\)/, '({})') } : module;
  },
});
const { CombattantVue } = await import('../src/render/combattant.js');

const { moveset } = personnage('echalas');
const { coups, jauge } = moveset;
const echalas = (position, options) => banc('echalas', { adversaire: 'boxeur', ...options }, { x: -4, xm: 1, ...position });
const lancer = (b, id, c = b.j) => c.lancer(c.moveset.coups[id]);
const tirs = (b, genre) => b.monde.projectiles.filter((p) => p.tir.genre === genre);
const BAS = { g: [0, -1] };
// La vitesse à laquelle un coup l'envoie, juste après l'impact.
const envoi = (b) => { const [e] = b.coups(); assert.ok(e, 'le coup touche'); return Math.hypot(b.m.vx, b.m.vy); };

// ---------- attaques classiques ----------
test('○ ○ ○ : trois claques de dormeur qui s’enchaînent, la dernière plus forte', () => {
  const b = echalas({ xm: -2.8 });
  for (let i = 0; i < 3; i += 1) { b.appuyer('rond'); b.jouer(null, 9); }
  assert.deepEqual(b.lances, ['claque1', 'claque2', 'claque3'].map((id) => coups[id].nom));
  assert.equal(b.coups().length, 3);
  assert.ok(coups.claque3.degats > coups.claque2.degats);
});

test('→ ○ : le bras touche de loin, et plus fort du bout', () => {
  const degats = (ecart) => {
    const b = echalas({ xm: -4 + ecart });
    lancer(b, 'manche');
    b.jouer(null, 30);
    return b.m.pourcentage;
  };
  assert.ok(degats(1.3) > 0);
  assert.ok(degats(2.5) > degats(1.3), 'le bout du bras claque');
});

test('↓ ○ : la basket file au ras du sol ; sauter suffit à l’éviter', () => {
  const essai = (ym) => {
    const b = echalas({ xm: -1.4, ym });
    lancer(b, 'pantoufle');
    b.jouer(null, 12);
    if (ym) b.m.vy = 3;
    b.jouer(null, 20);
    return b.m.pourcentage;
  };
  assert.ok(essai(0) > 0);
  assert.equal(essai(1.6), 0);
});

test('smash de côté : le traversin envoie plus loin à chaque palier', () => {
  const vitesses = [0.1, 20, 60, 100].map((valeur) => {
    const b = echalas({ xm: -2.5 });
    b.j.jauge = valeur;
    lancer(b, 'traversin');
    b.jusqua(() => b.coups().length, 40);
    return envoi(b);
  });
  for (let i = 1; i < 4; i += 1) assert.ok(vitesses[i] > vitesses[i - 1] * 1.03, vitesses.join());
});

test('smash bas : qui est debout à côté s’enfonce dans le plancher, et s’en arrache en gigotant', () => {
  const essai = (entree) => {
    const b = echalas({ xm: -3 });
    lancer(b, 'chuteDuLit');
    b.jusqua(() => b.coups().length, 40);
    assert.equal(b.coups()[0].enterre, true);
    b.jusqua(() => b.m.etat === 'enfoui', 20);
    assert.ok(b.m.hauteur < 1 && b.m.sol);
    let images = 0;
    for (; b.m.enfoui > 0 && images < 200; images += 1) b.monde.avancer([undefined, entree?.(images)].map((i) => i ?? null));
    return images;
  };
  const [immobile, debat] = [essai(), essai((i) => ({ ...videDe(), axeX: i % 4 < 2 ? 1 : -1 }))];
  assert.ok(immobile > 25 && immobile < 90, `${immobile} images`);
  assert.ok(debat < immobile, `${debat} contre ${immobile}`);
});

test('en l’air, le même coup projette au lieu d’enterrer', () => {
  const b = echalas({ xm: -3, ym: 0.5 });
  lancer(b, 'chuteDuLit');
  b.m.vy = 4;
  b.jouer(null, 30);
  assert.ok(!b.m.enfoui);
});

test('pieds froids : ils n’enfoncent qu’à partir d’échauffé', () => {
  const coupDe = (valeur) => {
    const b = echalas().enLAir({ y: 5 });
    b.j.jauge = valeur;
    b.appuyer('rond', { g: [0, -0.5] });
    return b.j.action.coup;
  };
  assert.equal(coupDe(0.1), coups.talons);
  for (const valeur of [10, 50, 100]) assert.equal(coupDe(valeur), coups.talonsVifs);
  assert.ok(coups.talons.ejection.angle > 0 && coups.talonsVifs.ejection.angle < 0);
});

// ---------- la jauge ----------
test('la jauge part de 0,1, change quatre fois de palier, et rend ses coups plus forts', () => {
  const b = echalas();
  assert.equal(b.j.jauge, 0.1);
  const paliers = [0.1, 9.9, 10, 49, 50, 99, 100].map((v) => { b.j.jauge = v; return palierReveil(b.j); });
  assert.deepEqual(paliers, [0, 0, 1, 1, 2, 2, 3]);
  const degats = [0.1, 10, 50].map((v) => {
    const banc2 = echalas({ xm: -2.7 });
    banc2.j.jauge = v;
    lancer(banc2, 'somnambule');
    banc2.jouer(null, 24);
    return banc2.m.pourcentage;
  });
  assert.ok(degats[0] < degats[1] && degats[1] < degats[2], degats.join());
});

test('elle monte en touchant et en esquivant au dernier moment ; l’inaction la fait redescendre, jamais sous 0,1', () => {
  const b = echalas({ xm: -2.8 });
  lancer(b, 'claque1');
  b.jouer(null, 20);
  assert.ok(b.j.jauge > 2);
  const esquive = echalas({ xm: -3 });
  esquive.m.lancer(esquive.m.moveset.coups.smashCote);
  esquive.jusqua(() => esquive.m.action.image >= esquive.m.action.coup.duree.preparation - 4, 60);
  esquive.jouer({ b: ['r2'], ...BAS }, 12);
  assert.equal(esquive.j.pourcentage, 0);
  assert.ok(esquive.j.jauge > 10, `${esquive.j.jauge}`);
  const calme = echalas({ x: -6, xm: 6 });
  calme.j.jauge = 5;
  calme.jouer(null, jauge.patience - 5);
  assert.equal(calme.j.jauge, 5);
  calme.jouer(null, 200);
  assert.equal(calme.j.jauge, 0.1);
});

test('à 100 % : le Grand Réveil, pour un temps ; puis 0,1 % et une courte fatigue', () => {
  const b = echalas({ x: -6, xm: 6 });
  b.j.jauge = 99.5;
  b.m.subirCoup(coups.claque1, 1, 1);
  b.j.gagnerJauge(3);
  b.jouer();
  assert.equal(b.j.jauge, 100);
  assert.ok(b.j.eveille > 0);
  assert.equal(b.compte('grandReveil'), 1);
  const vitesse = () => { b.jouer({ g: [b.j.x < 0 ? 1 : -1, 0] }, 24); return Math.abs(b.j.vx); };
  const vif = vitesse();
  b.jusqua(() => !b.j.eveille, jauge.pleine + 5);
  assert.equal(b.j.jauge, 0.1);
  assert.ok(b.j.fatigue > 0);
  b.jouer();
  assert.equal(b.compte('rendort'), 1);
  assert.ok(vitesse() < vif * 0.8, 'il traîne les pieds');
  b.jouer(null, jauge.fatigue);
  assert.equal(b.j.fatigue, 0);
});

test('une vie perdue emporte presque toute la jauge', () => {
  const b = echalas({}, { regles: { mode: 'vies', vies: 3 } });
  b.j.jauge = 80;
  b.j.x = 60;
  b.jusqua(() => b.j.vies === 2 && !b.j.estKO, 400);
  assert.ok(b.j.jauge <= 80 * jauge.garde + 1e-9 && b.j.jauge >= 0.1, `${b.j.jauge}`);
});

// ---------- spéciales ----------
test('✕ : tenu, il dort et la jauge monte ; relâché, il se réveille selon ce qu’il a dormi', () => {
  const essai = (depart, tenir) => {
    const b = echalas({ x: -6, xm: 6 });
    b.j.jauge = depart;
    b.jouer({ b: ['croix'] }, tenir);
    const dormi = b.j.jauge;
    b.jusqua(() => b.lances.length > 1, 60);
    return [b.lances[1], dormi];
  };
  const [bref, peu] = essai(0.1, 20);
  const [long, plus] = essai(0.1, 90);
  assert.ok(plus > peu + 15);
  assert.equal(bref, coups.baillement.nom);
  assert.equal(long, coups.sursaut.nom);
  assert.equal(essai(60, 20)[0], coups.brutal.nom);
  // Au bout de sa nuit, il se lève de lui-même, réveillé pour de bon ; ✕ devient le Grand Réveil.
  const b = echalas({ x: -6, xm: 6 });
  b.j.jauge = 90;
  b.jouer({ b: ['croix'] }, 60);
  assert.ok(!b.j.action && b.j.jauge === 100 && b.j.eveille > 0);
  b.jouer();
  b.appuyer('croix');
  b.jouer(null, 20);
  assert.equal(b.lances.at(-1), coups.comete.nom);
});

test('✕ : endormi, n’importe quel coup le cueille', () => {
  const b = echalas({ xm: -3 });
  b.jouer({ b: ['croix'] }, 40);
  assert.ok(b.j.action?.coup.recolte);
  lancer(b, 'smashCote', b.m);
  b.jouer({ b: ['croix'] }, 30);
  assert.ok(b.j.pourcentage > 0);
  assert.ok(!b.j.action?.coup.recolte && !b.lances.includes(coups.sursaut.nom));
});

test('le Grand Réveil traverse l’adversaire, vide la jauge et le laisse fatigué ; les petits réveils n’en prennent qu’une part', () => {
  const b = echalas({ xm: -2 });
  b.j.jauge = 100;
  lancer(b, 'comete');
  b.jouer(null, 34);
  assert.ok(b.coups().length === 1 && b.j.x > 0, `${b.j.x}`);
  assert.equal(b.j.jauge, 0.1);
  assert.ok(b.j.fatigue > 0);
  const petit = echalas({ x: -6, xm: 6 });
  petit.j.jauge = 40;
  lancer(petit, 'sursaut');
  assert.ok(Math.abs(petit.j.jauge - 40 * (1 - coups.sursaut.depense)) < 1e-9);
});

test('→ ✕ : une brioche à la fois ; tombée par terre, n’importe qui la ramasse et se soigne', () => {
  const b = echalas({ x: -6, xm: 6 });
  lancer(b, 'brioche');
  b.jusqua(() => tirs(b, 'brioche').length, 30);
  const [p] = tirs(b, 'brioche');
  assert.ok(p.vy > 0, 'en cloche');
  b.jusqua(() => p.pose > 30, 200);
  b.appuyer('croix', { g: [1, 0] });
  b.jouer(null, 40);
  assert.equal(tirs(b, 'brioche').length, 1);
  b.m.pourcentage = 30;
  b.m.placer({ x: p.x, y: 0, sens: -1 });
  b.m.pourcentage = 30;
  b.jouer(null, 3);
  assert.equal(b.m.pourcentage, 25);
  assert.equal(tirs(b, 'brioche').length, 0);
  const [pris] = b.evenements.filter((e) => e.type === 'ramasse');
  assert.ok(pris.vole && pris.id === 1 && pris.auteur === 0);
});

test('en vol elle blesse, par terre elle ne fait plus de mal, et elle finit par disparaître', () => {
  const b = echalas({ xm: -0.5 });
  lancer(b, 'brioche');
  b.jusqua(() => b.coups().length, 80);
  assert.ok(Math.abs(b.m.pourcentage - coups.brioche.tir.degats) < 1);
  const seul = echalas({ x: -6, xm: 6 });
  lancer(seul, 'brioche');
  seul.jusqua(() => tirs(seul, 'brioche')[0]?.pose > 0, 200);
  seul.jusqua(() => !tirs(seul, 'brioche').length, coups.brioche.tir.ramasse.duree + 5);
  assert.equal(seul.compte('ramasse'), 0);
});

test('↓ ✕ : le bol se boit lentement ; interrompu, il ne reste qu’une miette par terre', () => {
  const b = echalas({ x: -6, xm: 6 });
  b.j.pourcentage = 50;
  lancer(b, 'fringale');
  b.jouer(null, coups.fringale.soin.image - 2);
  assert.equal(b.j.pourcentage, 50);
  b.jouer(null, 4);
  assert.equal(b.j.pourcentage, 50 - coups.fringale.soin.points);
  assert.ok(b.j.recharges[coups.fringale.nom] > 0);
  const coupe = echalas({ xm: 6 });
  coupe.j.pourcentage = 50;
  lancer(coupe, 'fringale');
  coupe.jouer(null, 20);
  coupe.j.subirCoup(coups.claque1, 1, 1);
  coupe.jouer(null, 4);
  assert.ok(coupe.j.pourcentage > 50);
  assert.equal(tirs(coupe, 'miette').length, 1);
});

test('↑ ✕ : il monte droit et très haut, mais ne s’accroche au rebord qu’après être bien retombé', () => {
  const b = echalas({ x: -6, xm: 6 });
  lancer(b, 'sautDuLit');
  let haut = 0;
  for (let i = 0; i < 70; i += 1) { b.jouer(); haut = Math.max(haut, b.j.y); }
  assert.ok(haut > 4 && Math.abs(b.j.x + 6) < 1.2, `${haut} m, x ${b.j.x}`);
  const bord = echalas({ x: -BORD - 0.7, y: -6, xm: 6 });
  lancer(bord, 'sautDuLit');
  for (let i = 0; i < 70; i += 1) { bord.jouer(); assert.notEqual(bord.j.etat, 'rebord', `image ${i}`); }
});

test('Smash Final : un doigt levé, la rafale, l’éjection ; puis 0,1 % et la fatigue', () => {
  const b = echalas({ xm: -1 });
  b.j.smashFinal = true;
  b.j.jauge = 60;
  b.appuyer('croix');
  assert.equal(b.coup, coups.centPourCent.nom);
  b.jusqua(() => b.j.action?.coup === coups.centPourCentFin, 200);
  assert.ok(b.coups().length >= 10);
  let vitesse = 0;
  for (let i = 0; i < 70; i += 1) { b.jouer(); vitesse = Math.max(vitesse, Math.hypot(b.m.vx, b.m.vy)); }
  assert.ok(vitesse > 15, `${vitesse}`);
  assert.equal(b.j.jauge, 0.1);
  assert.ok(b.j.fatigue > 0);
});

// ---------- cohérence ----------
test('sa jauge, ses repas et sa terre retournée ne concernent que lui', () => {
  for (const { id, moveset: autre } of PERSONNAGES) {
    if (id === 'echalas') continue;
    assert.notEqual(autre.jauge?.genre, 'reveil', id);
    for (const coup of Object.values(autre.coups)) for (const champ of ['enterre', 'soin', 'miette', 'detente', 'eveille']) assert.ok(!(champ in coup), `${id} : ${champ}`);
  }
});

test('une donnée incomplète est refusée', () => {
  const avec = (id, champs) => () => verifierMoveset({ ...moveset, coups: { ...coups, [id]: { ...coups[id], ...champs } } }, moveset.animations);
  avec('sieste', {})();
  assert.throws(avec('sieste', { detente: ['baillement'] }), /quatre/);
  assert.throws(avec('sieste', { detente: ['baillement', 'sursaut', 'brutal', 'rien'] }), /detente/);
  assert.throws(avec('traversin', { poussee: [1, 1] }), /quatre/);
  assert.throws(avec('fringale', { soin: { image: 900, points: 3 } }), /soin/);
  assert.throws(avec('chuteDuLit', { enterre: {} }), /enterre/);
  assert.throws(avec('brioche', { tir: { ...coups.brioche.tir, ramasse: { soin: 5 } } }), /ramasse/);
  assert.throws(() => verifierMoveset({ ...moveset, jauge: { ...jauge, paliers: [50, 10, 100] } }, moveset.animations), /réveil/);
  assert.throws(() => verifierMoveset({ ...moveset, jauge: { ...jauge, genre: 'ko' } }, moveset.animations), /réveil/);
});

test('la liste des coups dit ce que rendent ses repas et ce que valent ses réveils', () => {
  const lignes = listeDesCoups(personnage('echalas'), reglagesParDefaut().manette).flatMap((s) => s.lignes);
  const ligne = (nom) => lignes.find((l) => l.nom.startsWith(nom));
  assert.match(ligne('La fringale de minuit').degats, /rend 10/);
  assert.equal(ligne('Bâillement').degats, '4, 8,5, 14 ou 15,5');
  assert.equal(ligne('Les pieds froids').degats, '8,5 → 10');
  assert.ok(lignes.every(({ nom, degats }) => !/undefined|NaN/.test(nom + degats)));
});

const combattre = (images) => {
  const b = echalas({ x: -2, xm: 2 }, { adversaire: 'echalas' });
  const cerveaux = [0, 1].map((i) => new Bot(bot('difficile'), 7 + i));
  const lances = new Set();
  for (let i = 0; i < images; i += 1) {
    b.monde.avancer(cerveaux.map((c, k) => c.intentions(b.monde.combattants[k], b.monde.combattants[1 - k], b.monde)));
    for (const c of b.monde.combattants) if (c.attaqueEnCours) lances.add(c.attaqueEnCours.nom);
  }
  return [JSON.stringify([b.monde.combattants.map((c) => [c.x, c.y, c.vx, c.vy, c.pourcentage, c.jauge, c.eveille, c.fatigue, c.enfoui]), b.monde.projectiles.map((p) => [p.x, p.y, p.pose])]), lances];
};

test('deux combats identiques donnent le même résultat ; le bot dort, mange et lance ses brioches', () => {
  const [[un, lances], [deux]] = [combattre(5400), combattre(5400)];
  assert.equal(un, deux);
  for (const id of ['sieste', 'brioche', 'fringale']) assert.ok(lances.has(coups[id].nom), `${id} : ${[...lances].join()}`);
});

test('une photo prise en plein combat permet d’y revenir, sieste, brioche et plancher compris', () => {
  const b = echalas({ xm: -3 });
  lancer(b, 'chuteDuLit');
  b.jusqua(() => b.m.enfoui, 60);
  b.jusqua(() => !b.j.action, 60);
  b.j.jauge = 97;
  lancer(b, 'brioche');
  b.jouer(null, 16);
  const photographe = new Photographe(b.monde);
  const etat = () => JSON.stringify([b.j.jauge, b.j.eveille, b.j.fatigue, b.j.assoupi, b.m.enfoui, b.m.x, b.m.y, b.m.pourcentage, b.monde.projectiles.map((p) => [p.x, p.y, p.pose])]);
  const photo = photographe.prendre();
  assert.equal(photographe.empreinte(photographe.lire(photographe.ecrire(photo))), photographe.empreinte(photo));
  b.jouer(null, 90);
  const apres = etat();
  photographe.revenir(photo);
  b.jouer(null, 90);
  assert.equal(etat(), apres);
});

// Chaque position dessinée reste un nombre : rien ne disparaît sans qu'on le voie ici.
test('son oie, ses tirs, ses scènes et son Smash Final se dessinent sans erreur', () => {
  const b = echalas({ xm: 0 });
  const vue = new CombattantVue(tenue(personnage('echalas'), 1));
  vue.chambre.tirs = () => b.monde.projectiles.filter((p) => p.auteur === 0);
  const verifier = (ou) => {
    const vus = vue.chambre.objets.filter((o) => o.visible);
    for (const o of vus) {
      const points = o.isInstancedMesh ? o.instanceMatrix.array : o.frustumCulled ? [] : o.geometry?.attributes.position.array ?? [];
      assert.ok([...Array.from(points), ...o.position.toArray(), ...o.scale.toArray(), o.rotation.x, o.rotation.y, o.rotation.z].every(Number.isFinite), ou);
    }
    for (const { maille } of [vue.dormeur.elastique.plein, vue.dormeur.elastique.trait]) assert.ok(Array.from(maille.geometry.attributes.position.array).every(Number.isFinite), `élastique, ${ou}`);
    return vus.length + Object.values(vue.chambre.mains).filter((o) => o.visible).length;
  };
  for (const [id, images] of [['traversin', 50], ['veilleuse', 50], ['pantoufle', 50], ['sieste', 40], ['comete', 40], ['brioche', 120], ['fringale', 60], ['centPourCent', 220]]) {
    for (const sens of [1, -1]) {
      b.placer({ x: 0, xm: 2 * sens, sens });
      b.monde.projectiles.length = 0;
      lancer(b, id);
      let montres = 0;
      for (let i = 0; i < images; i += 1) { b.jouer(); vue.maj(b.j, 1, 1 / 60); montres = Math.max(montres, verifier(`${id}, image ${i}`)); }
      assert.ok(montres > 0, `${id} ne montre rien`);
    }
  }
  b.placer({ x: 0, xm: 4, sens: -1 });
  for (const scene of ['entree', ...moveset.victoires]) {
    b.j.celebre = scene;
    let montres = 0;
    for (let image = 0; image < 200; image += 8) {
      b.j.imageEtat = image;
      vue.maj(b.j, 1, 1 / 60);
      montres = Math.max(montres, verifier(`${scene}, image ${image}`));
    }
    assert.ok(montres > 0, scene);
  }
  vue.detruire();
});

// ---------- ce qu'on voit, et ce qui touche ----------
// Le point le plus bas et le plus haut de son corps, trait compris, comptés depuis le sol.
const etendue = (vue) => {
  vue.objet.updateMatrixWorld(true);
  const [point, bornes] = [vue.objet.position.clone(), [Infinity, -Infinity]];
  vue.dormeur.s.pivot.traverse((m) => {
    for (let p = m; p; p = p.parent) if (!p.visible) return;
    const points = m.isMesh ? m.geometry.attributes.position : { count: 0 };
    for (let i = 0; i < points.count; i += 1) {
      const { y } = point.fromBufferAttribute(points, i).applyMatrix4(m.matrixWorld);
      bornes[0] = Math.min(bornes[0], y);
      bornes[1] = Math.max(bornes[1], y);
    }
  });
  return bornes;
};

test('il est à l’échelle des autres : sa tête arrive en haut de sa zone vulnérable, et ses pieds touchent le sol', () => {
  const b = echalas({ x: 0, xm: 6 });
  const vue = new CombattantVue(tenue(personnage('echalas')));
  for (const sens of [1, -1]) {
    b.placer({ x: 0, xm: 6 * sens, sens });
    for (let image = 0; image < 1050; image += 1) {
      b.j.imageEtat = image;
      vue.maj(b.j, 1, 1 / 60);
      if (image < 60 || image % 30) continue;
      const [bas, haut] = etendue(vue);
      assert.ok(bas > -0.08 && bas < 0.02, `pieds à ${bas} m, image ${image}`);
      assert.ok(haut < b.j.hauteur + 0.08, `${haut} m pour une zone de ${b.j.hauteur} m, image ${image}`);
      if (image < 240) assert.ok(haut > b.j.hauteur - 0.2, `${haut} m, trop petit pour sa zone`);
    }
  }
  vue.detruire();
});

test('sa main, ou sa lampe, arrive bien dans la zone qui frappe', () => {
  const b = echalas({ x: 0, xm: 9 });
  const vue = new CombattantVue(tenue(personnage('echalas')));
  for (const id of ['claque1', 'claque2', 'claque3', 'manche', 'etirement', 'somnambule', 'pompon', 'bonnet', 'baillement', 'sursaut', 'brutal']) {
    const { duree: { preparation }, zone, pointe, animation } = coups[id];
    for (const sens of [1, -1]) {
      b.placer({ x: 0, xm: 9 * sens, sens });
      for (let i = 0; i < 30; i += 1) vue.maj(b.j, 1, 1 / 60);
      lancer(b, id);
      b.jusqua(() => { vue.maj(b.j, 1, 1 / 60); return b.j.action?.image >= preparation; }, 40);
      const { lampe, etire } = moveset.animations[animation];
      const objet = lampe ? vue.dormeur.lancee : vue.extremites[`gant${etire[0]}`];
      assert.ok(objet.visible);
      const { x, y } = objet.getWorldPosition(vue.objet.position.clone());
      const but = pointe?.zone ?? zone;
      const ecart = Math.hypot((x - b.j.x) * sens - but.x, y - b.j.y - but.y);
      assert.ok(ecart < but.rayon, `${id} : à ${ecart.toFixed(2)} m du centre d’une zone de ${but.rayon} m`);
    }
  }
  vue.detruire();
});
