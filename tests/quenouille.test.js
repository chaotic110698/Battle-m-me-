import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { personnage } from '../src/data/personnages.js';
import { tenue } from '../src/data/teintes.js';
import { palierMarais } from '../src/sim/marais.js';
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

const { moveset } = personnage('quenouille');
const { coups, jauge } = moveset;
const PALIERS = coups.amphibi.tir.paliers;
const quenouille = (position, options) => banc('quenouille', { adversaire: 'boxeur', ...options }, { x: 0, xm: 1, ...position });
const lancer = (b, id, c = b.j) => c.lancer(c.moveset.coups[id]);

// Dégâts et portée d'un coup, adversaire debout au sol, `xm` m plus loin.
function essai(id, xm, { part = 0, images = 60 } = {}) {
  const b = quenouille({ xm });
  b.j.jauge = part;
  lancer(b, id);
  b.jouer(null, images);
  return b;
}
function portee(id, part) {
  let loin = 0;
  for (let xm = 0.6; xm < 4; xm += 0.05) if (essai(id, xm, { part, images: 30 }).coups().length) loin = xm;
  return loin;
}

// ---------- attaques classiques ----------
test('○ ○ ○ : deux feuilles puis l’épi, 3 + 4 + 7 % ; gardé appuyé, un nuage de bourre ralentit', () => {
  const b = quenouille({ xm: 1 });
  for (let i = 0; i < 3; i += 1) { b.appuyer('rond'); b.jouer(null, 10); }
  assert.deepEqual(b.lances, ['Rafale de Roseaux', 'Roseau en retour', 'Coup d’épi']);
  assert.ok(Math.abs(b.m.pourcentage - 14) < 1e-6, `${b.m.pourcentage} %`);
  const nuage = quenouille({ xm: 1 });
  for (let i = 0; i < 2; i += 1) { nuage.appuyer('rond'); nuage.jouer(null, 10); }
  nuage.jouer({ b: ['rond'] }, 60);
  assert.ok(nuage.lances.includes('Nuage de bourre'), nuage.lances.join());
  assert.equal(nuage.compte('nuage'), 1);
});

test('le bout du Fouet fait plus mal que son milieu, et fait trébucher', () => {
  const milieu = essai('fouet', 1.1);
  const bout = essai('fouet', 2.2);
  assert.equal(milieu.m.pourcentage, 10);
  assert.equal(bout.m.pourcentage, 12);
  const tombe = (xm) => { const b = essai('fouet', xm, { images: 0 }); let sol = false; for (let i = 0; i < 70; i += 1) { b.jouer(null, 1); sol ||= b.m.etat === 'aterre'; } return sol; };
  assert.deepEqual([tombe(1.1), tombe(2.2)], [false, true]);
});

test('marais agité : les feuilles portent 15 % plus loin, et le Bourgeon Fusée frappe deux fois', () => {
  assert.equal(jauge.allonge, 1.15);
  const [calme, agite] = [portee('fouet', 0), portee('fouet', 50)];
  assert.ok(agite > calme + 0.2, `${calme} puis ${agite}`);
  assert.ok(agite < calme * 1.25);
  assert.equal(essai('bourgeon', 0.2).coups().length, 1);
  assert.equal(essai('bourgeon', 0.2, { part: 60 }).coups().length, 2);
});

// ---------- jauge ----------
test('la jauge a trois paliers ; les feuilles la nourrissent, l’épi non', () => {
  const b = quenouille();
  const palier = (part) => { b.j.jauge = part; return palierMarais(b.j); };
  assert.deepEqual([0, 49.9, 50, 99, 100].map(palier), [0, 0, 1, 1, 2]);
  assert.ok(essai('fouet', 1.1).j.jauge > 0);
  assert.equal(essai('massue', 1.2).j.jauge, 0);
  assert.equal(palierMarais(b.m), 0, 'les autres n’ont pas de marais');
});

test('le bord la nourrit, l’ennui loin du combat la vide', () => {
  const bord = quenouille({ x: BORD - 2, xm: BORD - 4 });
  bord.jouer(null, 120);
  assert.ok(bord.j.jauge > 4, `${bord.j.jauge}`);
  const centre = quenouille({ x: 0, xm: 2 });
  centre.j.jauge = 30;
  centre.jouer(null, 300);
  assert.equal(centre.j.jauge, 30);
  const loin = quenouille({ x: -7, xm: 7 });
  loin.j.jauge = 30;
  loin.jouer(null, 50);
  assert.equal(loin.j.jauge, 30, 'un instant de répit ne coûte rien');
  loin.jouer(null, 200);
  assert.ok(loin.j.jauge < 30 && loin.j.jauge > 0);
});

test('marais éclos : la prochaine spéciale prend sa forme éclose, et vide la jauge', () => {
  for (const [direction, id] of Object.entries({ neutre: 'amphibi', cote: 'maremoto', haut: 'tourbillon', bas: 'barriere' })) {
    const b = quenouille({ xm: 5 });
    b.j.jauge = 100;
    b.appuyer('croix', { g: { neutre: [0, 0], cote: [1, 0], haut: [0, 1], bas: [0, -1] }[direction] });
    b.jouer(null, 3);
    assert.equal(b.j.attaqueEnCours, coups[coups[id].eclosion], direction);
    assert.ok(b.j.jauge < 50, direction);
  }
});

// ---------- grenouilles ----------
function grenouille(charge, { position, options, part = 0 } = {}) {
  const b = quenouille({ x: -3, xm: 14, ...position }, options);
  b.j.jauge = part;
  lancer(b, part >= 100 ? 'amphibiEclos' : 'amphibi');
  b.j.action.charge = charge;
  b.jusqua(() => b.monde.projectiles.length > 0, 40);
  return b;
}

test('✕ : trois grenouilles selon la charge, 6, 12 et 18 %', () => {
  PALIERS.forEach(({ des = 0, degats = 6 }) => {
    const b = grenouille(des, { position: { x: -1, xm: 2 } });
    b.jouer(null, 90);
    assert.equal(b.m.pourcentage, degats);
  });
});

test('le crapaud rebondit deux fois, une fois de plus quand le marais est éclos', () => {
  const rebonds = (part) => {
    const b = grenouille(PALIERS[1].des, { position: { x: -8, xm: 15 }, part });
    b.jusqua(() => !b.monde.projectiles.length, 300);
    return b.compte('bond');
  };
  assert.equal(rebonds(0), 2);
  assert.equal(rebonds(100), 3);
});

test('la grenouille-canon éclate en un nuage, plus large quand le marais est éclos', () => {
  const rayon = (part) => {
    const b = grenouille(PALIERS[2].des, { position: { x: -1, xm: 3 }, part });
    b.jusqua(() => b.monde.zones.length > 0, 200);
    assert.equal(b.monde.zones[0].genre, 'bourre');
    return b.monde.zones[0].rayon;
  };
  assert.ok(rayon(100) > rayon(0));
});

test('le crapaud arrête un petit tir adverse et poursuit sa route', () => {
  const b = grenouille(PALIERS[1].des, { position: { x: -4, xm: 4 }, options: { adversaire: 'tesla' } });
  const [crapaud] = b.monde.projectiles;
  b.m.lancer(b.m.moveset.coups[b.m.moveset.commandes.speciale.cote]);
  b.jusqua(() => b.monde.projectiles.some((p) => p.auteur === 1), 60);
  const tir = b.monde.projectiles.find((p) => p.auteur === 1);
  Object.assign(tir, { x: crapaud.x + 0.6, y: crapaud.y, xPrecedent: crapaud.x + 0.6, yPrecedent: crapaud.y });
  b.jouer(null, 3);
  assert.ok(!b.monde.projectiles.includes(tir), 'le petit tir disparaît');
  assert.ok(b.monde.projectiles.includes(crapaud), 'le crapaud continue');
});

// ---------- barrière ----------
function surTapis({ position, options } = {}) {
  const b = quenouille(position, options);
  lancer(b, 'barriere');
  b.jusqua(() => b.j.tapis, 30);
  b.jusqua(() => !b.j.action, 60);
  b.evenements.length = 0;
  return b;
}

test('↓ ✕ : deux secondes de tapis ; un coup y est rendu, une seule fois, et le mot s’affiche', () => {
  const b = surTapis({ position: { xm: 0.9 } });
  b.m.lancer(Object.values(b.m.moveset.coups)[0]);
  b.jouer(null, 50);
  const [contre] = b.evenements.filter((e) => e.type === 'contre');
  assert.equal(contre?.mot, 'REN-VER-SANT !');
  assert.ok(contre.secousse > 0.5);
  assert.equal(b.j.pourcentage, 0);
  assert.ok(b.m.pourcentage > 8);
  assert.equal(b.compte('contre'), 1);
  const seul = surTapis({ position: { xm: 6 } });
  assert.equal(seul.j.tapis.duree, 120);
  seul.jouer(null, 120);
  assert.equal(seul.j.tapis, null);
});

test('le tapis ne reprend qu’après quatre secondes de repos', () => {
  assert.equal(coups.barriere.recharge - coups.barriere.tapis.duree, 240);
  const b = surTapis({ position: { xm: 6 } });
  b.jouer(null, 150);
  const essaie = () => { b.lances.length = 0; b.appuyer('croix', { g: [0, -1] }); b.jouer(null, 4); return b.lances.includes(coups.barriere.nom); };
  assert.equal(essaie(), false);
  b.jouer(null, 260);
  assert.equal(essaie(), true);
});

test('le tapis boit un petit tir, qui nourrit le marais', () => {
  const b = surTapis({ position: { x: 0, xm: 5 }, options: { adversaire: 'tesla' } });
  b.m.lancer(b.m.moveset.coups[b.m.moveset.commandes.speciale.neutre]);
  b.jusqua(() => b.compte('absorption') > 0, 110);
  assert.equal(b.j.pourcentage, 0);
  assert.ok(b.j.jauge >= jauge.tir);
});

test('le tapis ne protège ni d’une saisie, ni d’un brise-garde, ni d’une explosion', () => {
  const saisie = surTapis({ position: { xm: 0.8 } });
  saisie.jouer(null, 1);
  const intentions = { ...saisie.commandes.intentions(), saisie: true };
  for (let i = 0; i < 20 && saisie.j.tenuPar === null; i += 1) saisie.jouer(null, 1, i ? undefined : intentions);
  assert.equal(saisie.j.tenuPar, 1);

  const brise = surTapis({ position: { xm: 0.9 } });
  const coup = { ...Object.values(brise.m.moveset.coups)[0], briseGarde: true };
  brise.m.lancer(coup);
  brise.jouer(null, 30);
  assert.ok(brise.j.pourcentage > 0);

  const explose = surTapis({ position: { x: 0, xm: 4 }, options: { adversaire: 'quenouille' } });
  lancer(explose, 'amphibi', explose.m);
  explose.m.action.charge = PALIERS[2].des;
  explose.jouer(null, 90);
  assert.ok(explose.j.pourcentage >= 18, `${explose.j.pourcentage}`);
});

// ---------- charge et tourbillon ----------
test('→ ✕ : la vague file droit, fend les petits tirs et pousse de 13 à 15 %', () => {
  assert.deepEqual([coups.maremoto.degats, coups.maremotoEclos.degats], [13, 15]);
  const b = quenouille({ x: -4, xm: 3 }, { adversaire: 'tesla' });
  b.m.lancer(b.m.moveset.coups[b.m.moveset.commandes.speciale.cote]);
  b.jusqua(() => b.monde.projectiles.length > 0, 60);
  const [tir] = b.monde.projectiles;
  lancer(b, 'maremoto');
  b.jouer(null, 15);
  Object.assign(tir, { x: b.j.x + 0.9, y: 0.8, xPrecedent: b.j.x + 0.9, yPrecedent: 0.8 });
  b.jouer(null, 2);
  assert.ok(!b.monde.projectiles.includes(tir));
  assert.equal(b.j.pourcentage, 0);
  const seule = quenouille({ x: -4, xm: 9 });
  lancer(seule, 'maremoto');
  seule.jouer(null, 30);
  assert.ok(seule.j.x > -1.5 && seule.j.y === 0, `${seule.j.x}`);
});

// Elle charge, puis saute à cette image du coup, le stick penché vers `g`.
function sauterDeLaVague(image, { position, options, g = [0, 0], part = 0 } = {}) {
  const b = quenouille({ x: -4, xm: 12, ...position }, options);
  b.j.jauge = part;
  b.appuyer('croix', { g: [1, 0] });
  b.jusqua(() => b.j.action.image >= image, 60);
  b.evenements.length = 0;
  b.appuyer('carre', { g });
  return b;
}

test('→ ✕ puis saut : la vague continue seule, et elle redevient mobile aussitôt', () => {
  for (const [cote, sens] of [[1, 1], [-1, -1]]) {
    const b = sauterDeLaVague(16, { g: [cote, 0] });
    const [vague] = b.monde.projectiles;
    assert.equal(vague.tir.genre, 'vague');
    assert.equal(vague.sens, 1, 'la vague garde sa direction');
    assert.deepEqual([b.j.action, b.compte('saut')], [null, 1]);
    assert.ok(b.j.y > 0.2 && b.j.vx * sens > 4, `${b.j.y} ${b.j.vx}`);
    const depart = vague.x;
    b.appuyer('rond');
    assert.equal(b.j.action?.aerien, true, 'elle peut attaquer pendant que la vague roule');
    b.jusqua(() => !b.monde.projectiles.length, 60);
    assert.ok(vague.x > depart + 4, `${vague.x}`);
  }
});

test('la vague laissée seule frappe aussi fort, une seule fois, et plus loin quand le marais est éclos', () => {
  const touche = sauterDeLaVague(14, { position: { xm: 2 } });
  touche.jouer(null, 60);
  assert.deepEqual([touche.m.pourcentage, touche.coups().length], [13, 1]);
  // Déjà heurté pendant qu'elle surfait : la vague passe sans le refrapper.
  const deja = quenouille({ x: -1, xm: 0.6 });
  lancer(deja, 'maremoto');
  deja.jusqua(() => deja.coups().length, 40);
  deja.appuyer('carre');
  deja.jusqua(() => deja.monde.projectiles.length, 20);
  deja.jouer(null, 60);
  assert.deepEqual([deja.m.pourcentage, deja.coups().length], [13, 1]);
  const portee = (part) => { const b = sauterDeLaVague(14, { part }); const [vague] = b.monde.projectiles; const x = vague.x; b.jusqua(() => !b.monde.projectiles.length, 90); return vague.x - x; };
  assert.ok(portee(100) > portee(0) + 2);
});

test('sauter trop tôt est retenu jusqu’à la vague ; trop tard, ou sans saut en réserve, rien ne change', () => {
  const tot = sauterDeLaVague(4);
  assert.equal(tot.monde.projectiles.length, 0);
  tot.jusqua(() => tot.monde.projectiles.length, 12);
  assert.equal(tot.j.action, null);
  const fin = coups.maremoto.trajet.debut + coups.maremoto.trajet.duree;
  const tard = sauterDeLaVague(fin + 2);
  assert.equal(tard.monde.projectiles.length, 0);
  assert.equal(tard.j.attaqueEnCours, coups.maremoto);
  const sans = quenouille({ x: -4, xm: 12 }).enLAir({ x: -4 });
  sans.j.sautsRestants = 0;
  lancer(sans, 'maremoto');
  sans.jouer(null, 14);
  sans.appuyer('carre');
  assert.equal(sans.monde.projectiles.length, 0);
  assert.equal(sans.j.attaqueEnCours, coups.maremoto);
});

test('une photo prise pendant que la vague roule permet d’y revenir', () => {
  const b = sauterDeLaVague(14);
  const photographe = new Photographe(b.monde);
  const etat = () => JSON.stringify([b.j.x, b.j.y, b.monde.projectiles.map((p) => [p.x, p.portee])]);
  const photo = photographe.prendre();
  assert.equal(photographe.empreinte(photographe.lire(photographe.ecrire(photo))), photographe.empreinte(photo));
  b.jouer(null, 15);
  const apres = etat();
  photographe.revenir(photo);
  b.jouer(null, 15);
  assert.equal(etat(), apres);
});

test('une attaque que l’on peut lâcher doit avoir un trajet et un tir complet', () => {
  const avec = (maremoto) => () => verifierMoveset({ ...moveset, coups: { ...coups, maremoto: { ...coups.maremoto, ...maremoto } } }, moveset.animations);
  assert.doesNotThrow(avec({}));
  assert.throws(avec({ trajet: undefined }), /trajet/);
  assert.throws(avec({ lache: { ...coups.maremoto.lache, rayon: undefined } }), /rayon/);
});

test('↑ ✕ : une montée en diagonale que le stick incline, sans armure', () => {
  const monter = (g) => {
    const b = quenouille({ xm: 12 });
    lancer(b, 'tourbillon');
    b.jouer({ g }, 31);
    return b.j;
  };
  const [arriere, droit, avant] = [monter([-1, 0]), monter([0, 0]), monter([1, 0])];
  assert.ok(droit.y > 3.5, `${droit.y}`);
  assert.ok(arriere.x < droit.x - 0.4 && droit.x < avant.x - 0.4);
  assert.equal(coups.tourbillon.armure, undefined);
  const touche = essai('tourbillon', 0.5).m.pourcentage;
  assert.ok(touche >= 5 && touche <= 8.5, `${touche} %`);
});

// ---------- Smash Final ----------
test('Smash Final : la pluie d’épis puis le choc, et la jauge de marais ne bouge pas', () => {
  const b = quenouille({ x: -1, xm: 2 }, { regles: { smashFinal: true } });
  b.j.jauge = 40;
  lancer(b, 'planete');
  b.jouer(null, 190);
  assert.equal(b.compte('ultime'), 1);
  assert.ok(b.m.pourcentage > 30, `${b.m.pourcentage}`);
  assert.equal(b.j.jauge, 40);
});

// ---------- déterminisme ----------
test('deux combats identiques donnent le même résultat, et une photo permet d’y revenir', () => {
  const creer = () => {
    const b = quenouille({ x: -2, xm: 2 }, { adversaire: 'quenouille' });
    b.j.jauge = 40;
    const cerveaux = [0, 1].map((i) => new Bot(bot('difficile'), 7 + i));
    return { b, cerveaux };
  };
  const resume = ({ monde }) => JSON.stringify(monde.combattants.map((c) => [c.x, c.y, c.vx, c.vy, c.pourcentage, c.jauge, c.etat, c.tapis?.reste ?? null]));
  const derouler = ({ b, cerveaux }, images) => { for (let i = 0; i < images; i += 1) b.monde.avancer(cerveaux.map((c, k) => c.intentions(b.monde.combattants[k], b.monde.combattants[1 - k], b.monde))); return resume(b); };
  assert.equal(derouler(creer(), 1200), derouler(creer(), 1200));

  const b = quenouille({ x: 0, xm: 4 });
  const photographe = new Photographe(b.monde);
  lancer(b, 'barriere');
  b.jouer(null, 20);
  const photo = photographe.prendre();
  b.jouer(null, 90);
  const apres = resume(b);
  photographe.revenir(photo);
  assert.ok(b.j.tapis);
  b.jouer(null, 90);
  assert.equal(resume(b), apres);
});

// ---------- interface et affichage ----------
test('la liste des coups explique le tapis et l’éclosion', () => {
  const texte = JSON.stringify(listeDesCoups(personnage('quenouille'), reglagesParDefaut().manette));
  for (const mot of ['renvoie un coup pendant 2 s, puis 4 s de repos', 'marais éclos', 'Éclosion Amphibi-Spore', 'Barrière d’Importation', 'Charge du Marécage', 'Tourbillon de Duvet', 'Planète G / Planète C']) assert.ok(texte.includes(mot), mot);
});

test('elle s’affiche sainement dans tous ses gestes, à tous les stades de dégâts', () => {
  const sain = (vue) => vue.objets.forEach((racine) => racine.traverse((o) => {
    if (!o.visible) return;
    assert.ok(o.matrix.elements.every(Number.isFinite) && o.position.toArray().every(Number.isFinite) && o.scale.toArray().every(Number.isFinite), o.name || o.type);
    const points = o.geometry?.attributes.position?.array;
    if (points && o.geometry.attributes.position.usage !== 35044) assert.ok(points.every(Number.isFinite), 'un sommet sans valeur');
  }));
  const vue = new CombattantVue(tenue(personnage('quenouille'), 3));
  for (const [i, id] of Object.keys(coups).entries()) {
    const b = quenouille({ xm: 1.2 });
    b.j.pourcentage = [0, 50, 100, 150][i % 4];
    b.j.jauge = [0, 60, 100][i % 3];
    lancer(b, id);
    for (let k = 0; k < 70; k += 1) {
      const evenements = b.jouer(null, 1);
      for (const e of evenements) if (e.type === 'coup' && e.id === 0) vue.encaisser(e);
      vue.maj(b.j, 0.5, 1 / 60);
      if (k % 12 === 0) sain(vue);
    }
  }
  vue.detruire();
});

test('deux feuilles seulement, qui partent de ses pieds ; deux yeux blancs, toujours là, et pas de bouche', () => {
  const vue = new CombattantVue(tenue(personnage('quenouille'), 0));
  const b = quenouille({ xm: 6 });
  for (let i = 0; i < 20; i += 1) { b.jouer(null, 1); vue.maj(b.j, 1, 1 / 60); }
  const { plante } = vue;
  assert.equal(plante.feuillage.nombre, 2);
  for (const cote of ['G', 'D']) assert.ok(plante.bouts[`gant${cote}`].axe.y < 0.2, 'elle part du pied');
  assert.deepEqual(plante.visage.children, plante.yeux);
  assert.equal(plante.yeux.length, 2);
  for (const oeil of plante.yeux) assert.ok(oeil.visible && oeil.material.color.getHex() === 0xffffff);
  vue.detruire();
});
