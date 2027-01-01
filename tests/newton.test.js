import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { tenue } from '../src/data/teintes.js';
import { palierElan } from '../src/sim/elan.js';
import { verifierMoveset } from '../src/sim/moveset.js';
import { Photographe } from '../src/reseau/photo.js';
import { listeDesCoups } from '../src/ui/coups.js';
import { reglagesParDefaut } from '../src/reglages.js';
import { Bot } from '../src/ia/bot.js';
import { bot } from '../src/data/bots.js';
import { BORD, banc } from './banc.js';

// Comme dans affichage.test.js : sans page construite par Vite, aucun fichier d'image n'est trouvé.
registerHooks({
  load(url, contexte, suite) {
    const module = suite(url, contexte);
    return url.endsWith('/render/ressources.js') ? { ...module, source: String(module.source).replace(/import\.meta\.glob\([^;]*\)/, '({})') } : module;
  },
});
const { CombattantVue } = await import('../src/render/combattant.js');

const { moveset } = personnage('newton');
const { coups, jauge } = moveset;
const newton = (position, options) => banc('newton', { adversaire: 'boxeur', ...options }, { x: -4, xm: 1, ...position });
const lancer = (b, id, c = b.j) => c.lancer(c.moveset.coups[id]);
const pres = (a, b, ecart = 1e-6) => assert.ok(Math.abs(a - b) < ecart, `${a} au lieu de ${b}`);
const tirs = (b, genre) => b.monde.projectiles.filter((p) => p.tir.genre === genre);
const champs = (b) => b.monde.zones.filter((z) => z.champ);
const BAS = { g: [0, -1] };

// ---------- attaques classiques ----------
test('○ ○ ○ : les trois lois du mouvement ; la troisième repousse aussi Newton', () => {
  const b = newton({ xm: -3 });
  for (let i = 0; i < 3; i += 1) { b.appuyer('rond'); b.jouer(null, 10); }
  assert.deepEqual(b.lances, ['Première loi : l’inertie', 'Deuxième loi : l’accélération', 'Troisième loi : action et réaction']);
  assert.ok(coups.loi1.degats < coups.loi2.degats && coups.loi2.degats < coups.loi3.degats);
  const { x } = b.j;
  b.jouer(null, 25);
  assert.ok(b.j.x < x, 'il recule à son tour');
});

test('la deuxième loi frappe plus fort quand il avance', () => {
  const degats = (avance) => {
    const b = newton({ xm: -2.6 });
    lancer(b, 'loi2');
    b.jouer(avance ? { g: [1, 0] } : null, 30);
    return b.m.pourcentage;
  };
  assert.ok(degats(true) > degats(false) * 1.2, `${degats(true)} et ${degats(false)}`);
});

test('→ ○ : la dernière sphère du pendule part ; gardé un instant, elle va plus vite et pousse plus fort', () => {
  const essai = (tenir) => {
    const b = newton({ xm: -0.6 });
    b.jouer({ b: ['rond'], g: [0.5, 0] }, tenir);
    b.jusqua(() => tirs(b, 'pendule').length, 60);
    const [{ vx }] = tirs(b, 'pendule');
    b.jouer(null, 40);
    return [vx, b.m.pourcentage];
  };
  const [[lent, peu], [vif, fort]] = [essai(3), essai(45)];
  assert.ok(vif > lent * 1.3);
  pres(peu, 6);
  pres(fort, 9.5);
});

test('↓ ○ : l’onde touche des deux côtés, et couche', () => {
  for (const xm of [-3, -5]) {
    const b = newton({ xm });
    lancer(b, 'centre');
    b.jouer(null, 30);
    assert.equal(b.coups().length, 1, `adversaire en ${xm}`);
    b.jusqua(() => b.m.aTerre, 90);
  }
});

test('↑ ○ : trois pommes tombent, la dernière est la plus lourde', () => {
  const b = newton({ xm: 7 });
  lancer(b, 'chutes');
  const vues = new Map();
  for (let i = 0; i < 60; i += 1) { b.jouer(); for (const p of tirs(b, 'fruit')) vues.set(p.id, p.tir.degats); }
  const degats = [...vues.values()];
  assert.equal(degats.length, 3);
  assert.ok(degats[2] > degats[0] && degats[0] === degats[1]);
});

// ---------- la pomme ----------
test('✕ : un rebond, ou jusqu’à trois une fois chargée ; elle va alors plus vite, plus loin et fait plus mal', () => {
  const essai = (tenir) => {
    const b = newton({ x: -BORD + 1, xm: BORD + 30 });
    b.appuyer('croix', { tenir });
    b.jusqua(() => tirs(b, 'pomme').length, 120);
    const { x, tir } = tirs(b, 'pomme')[0];
    let loin = x;
    for (let i = 0; i < 240 && tirs(b, 'pomme').length; i += 1) { loin = Math.max(loin, tirs(b, 'pomme')[0].x); b.jouer(); }
    return { bonds: b.compte('bond'), loin: loin - x, tir, champ: b.compte('champ') };
  };
  const [vif, charge] = [essai(3), essai(80)];
  assert.equal(vif.bonds, 1);
  assert.equal(charge.bonds, 3);
  assert.ok(charge.loin > vif.loin && charge.tir.vitesse > vif.tir.vitesse && charge.tir.degats > vif.tir.degats);
  assert.equal(vif.champ + charge.champ, 0, 'sans personne sur sa route, rien ne s’ouvre');
});

test('la gravité n’augmente que là où la pomme touche un adversaire, et un peu plus après un rebond', () => {
  const essai = (xm, tenir = 3) => {
    const b = newton({ xm });
    b.appuyer('croix', { tenir });
    b.jusqua(() => champs(b).length, 200);
    assert.equal(b.coups().length, 1);
    return champs(b)[0].champ;
  };
  const [direct, apres] = [essai(-2.4), essai(3, 80)];
  assert.equal(direct.renforce, false);
  assert.equal(apres.renforce, true);
  assert.ok(apres.force > direct.force && apres.poids > direct.poids);
});

test('un bouclier arrête la pomme sans ouvrir de champ', () => {
  const b = newton({ xm: -2 });
  b.appuyer('croix');
  b.jouer(null, 60, { ...b.commandes.intentions(), bouclier: true });
  assert.equal(b.compte('bouclier'), 1);
  assert.ok(b.m.pourcentage < 1);
  assert.equal(b.compte('champ'), 0);
});

test('le champ alourdit et attire l’adversaire, jamais Newton', () => {
  const essai = (genre) => {
    const b = newton({ x: -6, xm: 1, ym: 4 });
    b.m.vy = 0;
    if (genre) b.monde.zones.push({ id: 999, auteur: genre === 'sien' ? 1 : 0, genre: 'gravite', part: 1, x: 0, y: 4.5, pied: 4, rayon: 2, duree: 40, reste: 40, champ: { force: 3.4, poids: 30, renforce: false } });
    b.jouer(null, 15);
    return b.m;
  };
  const [libre, pris, sien] = [essai(), essai('autre'), essai('sien')];
  assert.ok(pris.y < libre.y - 0.2, 'il tombe plus vite');
  assert.ok(pris.x < libre.x, 'vers le centre');
  assert.equal(sien.y, libre.y);
});

test('une seule pomme à la fois : la suivante attend', () => {
  const b = newton({ x: -BORD + 1, xm: 30 });
  b.appuyer('croix', { tenir: 80 });
  b.jusqua(() => tirs(b, 'pomme').length, 30);
  b.jusqua(() => !b.j.action, 60);
  b.appuyer('croix');
  b.jouer(null, 15);
  assert.ok(tirs(b, 'pomme').length <= 1);
  assert.equal(b.lances.filter((nom) => nom === coups.pomme.nom).length, 1);
  b.jusqua(() => !tirs(b, 'pomme').length, 240);
  b.appuyer('croix');
  assert.equal(b.lances.filter((nom) => nom === coups.pomme.nom).length, 2);
});

// ---------- la mine ----------
test('↓ ✕ : la mine s’arme, attend, puis attire et plaque qui s’en approche', () => {
  const b = newton({ xm: 3 });
  b.appuyer('croix', BAS);
  b.jouer(null, 70);
  const [mine] = tirs(b, 'mine');
  assert.ok(mine.posee && mine.armee && !mine.declenchee);
  pres(mine.y - mine.rayon, 0, 0.02);
  assert.equal(b.m.pourcentage, 0, 'loin d’elle, rien');
  b.jouer(null, 90, { ...b.commandes.intentions(), axeX: -1 });
  pres(b.m.pourcentage, 9);
  assert.equal(tirs(b, 'mine').length, 0);
  assert.ok(b.evenements.some((e) => e.son === 'mineDeclenchee'));
});

test('elle n’éclate pas avant d’être armée, ni sous les pieds de Newton', () => {
  const b = newton({ xm: -3 });
  b.appuyer('croix', BAS);
  b.jusqua(() => tirs(b, 'mine')[0]?.posee, 80);
  const [mine] = tirs(b, 'mine');
  assert.ok(!mine.armee);
  b.j.placer({ x: mine.x, y: 0, sens: 1 });
  b.m.placer({ x: 9, y: 0, sens: -1 });
  b.jouer(null, 120);
  assert.ok(mine.armee && !mine.declenchee);
});

test('une seule mine : la nouvelle remplace l’ancienne, et le temps finit par l’emporter', () => {
  const b = newton({ x: -3, xm: 12 });
  b.appuyer('croix', BAS);
  b.jusqua(() => tirs(b, 'mine')[0]?.posee && !b.j.action, 90);
  const [premiere] = tirs(b, 'mine');
  b.appuyer('croix', BAS);
  b.jouer(null, 30);
  assert.equal(tirs(b, 'mine').length, 1);
  assert.notEqual(tirs(b, 'mine')[0].id, premiere.id);
  b.jouer(null, coups.puits.tir.duree + 5);
  assert.equal(tirs(b, 'mine').length, 0);
});

test('aucune de ses attaques n’est un contre', () => {
  for (const [id, coup] of Object.entries(coups)) for (const champ of ['contre', 'absorbe', 'adapte', 'tapis']) assert.ok(!coup[champ], `${id} : ${champ}`);
});

// ---------- le prisme et la fronde ----------
test('→ ✕ : sept rayons, redoutables de près, épars de loin ; Newton ne bouge pas', () => {
  const essai = (xm) => {
    const b = newton({ xm });
    const { x } = b.j;
    lancer(b, 'prisme');
    b.jusqua(() => tirs(b, 'rayon').length, 40);
    assert.equal(tirs(b, 'rayon').length, 7);
    assert.equal(b.j.x, x);
    b.jouer(null, 40);
    return b.coups().length;
  };
  const [dePres, deLoin] = [essai(-2.4), essai(1.6)];
  assert.ok(dePres >= 5, `${dePres} rayons`);
  assert.ok(deLoin >= 1 && deLoin < dePres, `${deLoin} rayons`);
});

test('↑ ✕ : il tourne, puis s’élance où le stick le montre ; sa course s’incline, et il retombe sans pouvoir agir', () => {
  const monter = (g) => {
    const b = newton().enLAir({ y: 2 });
    b.appuyer('croix', { g });
    let haut = 0;
    for (let i = 0; i < 60; i += 1) { b.jouer({ g }); haut = Math.max(haut, b.j.y); }
    return { b, haut, x: b.j.x };
  };
  const [droit, cote] = [monter([0, 1]), monter([1, 1])];
  assert.ok(droit.haut > 6, `${droit.haut} m`);
  assert.ok(cote.x > 4 && cote.haut < droit.haut);
  const { b } = droit;
  b.lances.length = 0;
  b.appuyer('croix', { g: [0, 1] });
  assert.equal(b.lances.length, 0, 'vulnérable jusqu’au sol');
});

// ---------- la quantité de mouvement ----------
test('l’élan monte en courant, redescend à l’arrêt, et un coup reçu en emporte une part', () => {
  const b = newton({ x: -BORD + 1, xm: 30 });
  b.jouer({ g: [1, 0] }, 50);
  const lance = b.j.jauge;
  assert.ok(lance > 15, `${lance}`);
  b.jouer(null, 60);
  const calme = b.j.jauge;
  assert.ok(calme < lance);
  b.j.jauge = 60;
  b.j.subirCoup({ ...coups.loi3, degats: 10 }, 1, 1, 1);
  pres(b.j.jauge, 60 - 10 * jauge.perte);
  for (const { id, moveset: autre } of PERSONNAGES) if (id !== 'newton') assert.notEqual(autre.jauge?.genre, 'elan', id);
});

test('au maximum, le prochain coup classique projette plus loin, puis la jauge se vide ; ni les tirs ni les spéciales n’en profitent', () => {
  const vitesse = (id, points, xm = -2.6) => {
    const b = newton({ xm });
    b.j.jauge = points;
    lancer(b, id);
    b.jusqua(() => b.coups().length, 60);
    b.jouer(null, 1);
    return { jauge: b.j.jauge, force: b.coups()[0].force, elan: b.coups()[0].elan, recul: Math.hypot(b.m.vx, b.m.vy), b };
  };
  const [rien, moyen, plein] = [0, 50, 100].map((points) => vitesse('loi3', points));
  assert.equal(plein.jauge, 0);
  assert.ok(plein.elan && !moyen.elan);
  assert.ok(moyen.jauge > 0);
  pres(plein.b.m.pourcentage, rien.b.m.pourcentage); // les dégâts ne changent pas
  assert.ok(vitesse('pendule', 100, -1.5).jauge > 90, 'un tir ne la vide pas');
  assert.deepEqual([0, 39, 40, 84, 85, 100].map((points) => palierElan({ moveset, jauge: points })), [0, 0, 1, 1, 2, 2]);
});

// ---------- Smash Final ----------
test('La gravitation universelle : tout est attiré, tourne, s’effondre, puis repart', () => {
  const b = newton({ x: -3, xm: 3 });
  lancer(b, 'gravitation');
  const avant = b.m.x;
  b.jouer(null, 58);
  assert.ok(b.m.x < avant - 0.5, 'attiré par la pomme');
  b.jouer(null, 260);
  assert.ok(b.m.pourcentage > 32 && b.m.pourcentage < 50, `${b.m.pourcentage} %`);
  assert.equal(b.coups().at(-1).niveau, 'ko');
});

// ---------- données, bot, réseau et affichage ----------
test('un moveset de mécanique mal écrit est refusé au démarrage', () => {
  const avec = (id, coup, champs = {}) => () => verifierMoveset({ ...moveset, jauge: { ...jauge, ...champs }, coups: { ...coups, [id]: { ...coups[id], ...coup } } }, moveset.animations);
  assert.doesNotThrow(avec('pomme', {}));
  assert.throws(avec('pomme', {}, { paliers: [30] }));
  assert.throws(avec('pomme', {}, { recul: [1] }));
  assert.throws(avec('puits', { tir: { ...coups.puits.tir, mine: {} } }));
  assert.throws(avec('pomme', { tir: { ...coups.pomme.tir, unique: 'parfois' } }));
  assert.throws(avec('chutes', { tir: { ...coups.chutes.tir, chute: {} } }));
  assert.throws(avec('prisme', { tir: { ...coups.prisme.tir, salve: [] } }));
});

test('la liste des coups dit ce que valent les salves, les charges et l’élan', () => {
  const lignes = listeDesCoups(personnage('newton'), reglagesParDefaut().manette).flatMap((s) => s.lignes);
  const ligne = (nom) => lignes.find((l) => l.nom.startsWith(nom));
  assert.equal(ligne('La chute des corps').degats, '2,6 + 2,6 + 5,5');
  assert.equal(ligne('Le prisme optique').degats, '7 × 1,5');
  assert.equal(ligne('La pomme de Newton').degats, '6,5, 8,5 ou 11');
  assert.match(ligne('L’élan monte').degats, /\+8 %, puis \+30 %/);
  assert.ok(lignes.every(({ nom, degats }) => !/undefined|NaN/.test(nom + degats)));
});

const combattre = (images) => {
  const b = newton({ x: -2, xm: 2 }, { adversaire: 'newton' });
  const cerveaux = [0, 1].map((i) => new Bot(bot('difficile'), 7 + i));
  const lances = new Set();
  for (let i = 0; i < images; i += 1) {
    b.monde.avancer(cerveaux.map((c, k) => c.intentions(b.monde.combattants[k], b.monde.combattants[1 - k], b.monde)));
    for (const c of b.monde.combattants) if (c.attaqueEnCours) lances.add(c.attaqueEnCours.nom);
  }
  return [JSON.stringify([b.monde.combattants.map((c) => [c.x, c.y, c.vx, c.vy, c.pourcentage, c.jauge, c.sortis]), b.monde.projectiles.map((p) => [p.x, p.y]), b.monde.zones]), lances];
};

test('deux combats identiques donnent le même résultat ; le bot se sert de ses pièges', () => {
  const [[un, lances], [deux]] = [combattre(3600), combattre(3600)];
  assert.equal(un, deux);
  assert.ok(['pomme', 'prisme', 'puits'].some((id) => lances.has(coups[id].nom)), [...lances].join());
});

test('une photo prise en plein combat permet d’y revenir, mine, champ et élan compris', () => {
  const b = newton({ xm: -2 });
  b.appuyer('croix');
  b.jusqua(() => champs(b).length, 60);
  b.jusqua(() => !b.j.action, 60);
  lancer(b, 'puits');
  b.jouer(null, 16);
  b.j.jauge = 60;
  const photographe = new Photographe(b.monde);
  const etat = () => JSON.stringify([b.j.jauge, b.j.sortis, b.m.x, b.m.y, b.m.pourcentage, b.monde.projectiles.map((p) => [p.x, p.y, p.posee, p.armee]), b.monde.zones]);
  const photo = photographe.prendre();
  assert.equal(photographe.empreinte(photographe.lire(photographe.ecrire(photo))), photographe.empreinte(photo));
  b.jouer(null, 60);
  const apres = etat();
  photographe.revenir(photo);
  b.jouer(null, 60);
  assert.equal(etat(), apres);
});

// Chaque position dessinée reste un nombre : rien ne disparaît sans qu'on le voie ici.
test('ses pommes, ses champs, ses scènes et son Smash Final se dessinent sans erreur', () => {
  const b = newton({ xm: 0 });
  const vue = new CombattantVue(tenue(personnage('newton'), 1));
  vue.gravitation.tirs = () => b.monde.projectiles.filter((p) => p.auteur === 0);
  vue.gravitation.zones = () => b.monde.zones.filter((z) => z.auteur === 0);
  const verifier = (ou) => {
    const vus = vue.gravitation.objets.filter((o) => o.visible);
    for (const o of vus) {
      const nombres = o.isInstancedMesh ? o.instanceMatrix.array.slice(0, o.count * 16) : [...o.position.toArray(), ...o.scale.toArray(), o.rotation.x, o.rotation.y, o.rotation.z];
      assert.ok(Array.from(nombres).every(Number.isFinite), ou);
    }
    return vus.length;
  };
  for (const [id, images] of [['pendule', 60], ['chutes', 60], ['centre', 40], ['orbite', 60], ['marees', 60], ['comete', 40], ['pesanteur', 40], ['pomme', 90], ['puits', 90], ['prisme', 80], ['fronde', 60], ['gravitation', 320]]) {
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
    for (let image = 0; image < 240; image += 8) {
      b.j.imageEtat = image;
      vue.maj(b.j, 1, 1 / 60);
      montres = Math.max(montres, verifier(`${scene}, image ${image}`));
    }
    assert.ok(montres > 0, scene);
  }
  vue.detruire();
});
