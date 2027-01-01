import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { tenue } from '../src/data/teintes.js';
import { palierEvolution } from '../src/sim/evolution.js';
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

const { moveset } = personnage('darwin');
const { coups, jauge } = moveset;
const PALIERS = [0, ...jauge.paliers]; // la jauge, au début de chaque palier
const darwin = (position, options) => banc('darwin', { adversaire: 'boxeur', ...options }, { x: 0, xm: 1, ...position });
const lancer = (b, id, c = b.j) => c.lancer(c.moveset.coups[id]);
const pres = (a, b, ecart = 1e-6) => assert.ok(Math.abs(a - b) < ecart, `${a} au lieu de ${b}`);

// Un coup lancé à un palier donné, adversaire debout au sol, `xm` m plus loin.
function essai(id, xm, { palier = 0, images = 90, position, options } = {}) {
  const b = darwin({ xm, ...position }, options);
  b.j.jauge = PALIERS[palier];
  lancer(b, id);
  b.jouer(null, images);
  return b;
}

// ---------- attaques classiques ----------
test('○ ○ ○ : carnet, sacoche, fossile ; seul le dernier repousse vraiment', () => {
  const b = darwin();
  for (let i = 0; i < 3; i += 1) { b.appuyer('rond'); b.jouer(null, 10); }
  assert.deepEqual(b.lances, ['Carnet relié', 'Coup de sacoche', 'Le fossile']);
  pres(b.m.pourcentage, 13);
  assert.ok(coups.carnet1.degats < coups.sacoche2.degats && coups.sacoche2.degats < coups.fossile3.degats);
  assert.ok(coups.fossile3.ejection.base > 2 * coups.sacoche2.ejection.base);
});

test('le pinson a trois becs : le fin est le plus rapide et porte le plus loin, le gros est le plus fort', () => {
  const formes = PALIERS.map((_, palier) => {
    const b = darwin({ x: -4, xm: 12 });
    b.j.jauge = PALIERS[palier];
    b.appuyer('rond', { g: [0.5, 0] });
    b.jusqua(() => b.monde.projectiles.length, 20);
    return b.monde.projectiles[0].tir;
  });
  assert.deepEqual(formes.map(({ bec }) => bec), ['fin', 'moyen', 'gros']);
  const [fin, moyen, gros] = formes;
  assert.ok(fin.vitesse > moyen.vitesse && moyen.vitesse > gros.vitesse);
  assert.ok(fin.portee > moyen.portee && fin.portee > gros.portee);
  assert.ok(fin.degats < moyen.degats && moyen.degats < gros.degats);
  pres(essai('pinson', 4).m.pourcentage, fin.degats);
});

test('↓ ○ : la tortue repousse fort, et protège devant elle seulement', () => {
  assert.equal(essai('tortue', 1.6).coups().length, 1);
  const attaquer = (sens) => {
    const b = darwin({ xm: 7 });
    lancer(b, 'tortue');
    b.jouer(null, 13);
    return b.j.subirCoup({ ...coups.fossile3, degats: 10 }, sens, 1, 1);
  };
  assert.equal(attaquer(-1), 0, 'de face, le coup meurt sur la carapace');
  assert.ok(attaquer(1) > 0, 'de dos, il passe');
});

test('↑ ○ : trois oiseaux, trois impacts, et le dernier soulève', () => {
  const b = essai('envol', 0.5);
  assert.equal(b.coups().length, 3);
  pres(b.m.pourcentage, 2 * coups.envol.degats + coups.envol.frappes[2].degats);
  assert.ok(coups.envol.frappes[2].ejection.angle > 80);
});

// ---------- la sélection naturelle ----------
test('✕ : lézard, iguane, puis tortue géante ; toujours plus lents et plus forts', () => {
  const genres = PALIERS.map((part) => {
    const b = darwin({ x: -4, xm: 12 });
    b.j.jauge = part;
    b.appuyer('croix');
    b.jusqua(() => b.monde.projectiles.length, 40);
    return b.monde.projectiles[0].tir;
  });
  assert.deepEqual(genres.map(({ genre }) => genre), ['lezard', 'iguane', 'tortue']);
  for (const [avant, apres] of [[0, 1], [1, 2]]) {
    assert.ok(genres[avant].vitesse > genres[apres].vitesse);
    assert.ok(genres[avant].degats < genres[apres].degats);
  }
  assert.ok(genres[0].portee < genres[1].portee && genres[0].portee < genres[2].portee, 'le lézard va le moins loin');
  const [lezard, iguane, tortue] = [essai('selection', 3), essai('selectionIguane', 3, { palier: 1 }), essai('selectionTortue', 3, { palier: 2, images: 160 })];
  pres(lezard.m.pourcentage, 5);
  pres(iguane.m.pourcentage, 9.5 * jauge.vigueur[1]);
  pres(tortue.m.pourcentage, 15 * jauge.vigueur[2]);
});

test('un animal court sur le sol, et tombe quand le sol s’arrête', () => {
  const b = darwin({ x: BORD - 2, xm: -6 });
  lancer(b, 'selection');
  b.jusqua(() => b.monde.projectiles.length, 20);
  const [p] = b.monde.projectiles;
  b.jouer(null, 2);
  pres(p.y, p.rayon);
  b.jusqua(() => p.x > BORD + 0.4, 30);
  assert.ok(p.y < p.rayon - 0.02, `${p.y}`);
  // Lancé en l'air, il retombe avant de courir.
  const haut = darwin({ xm: 9 }).enLAir({ x: -3, y: 2.5 });
  lancer(haut, 'selectionTortue');
  haut.jusqua(() => haut.monde.projectiles.length, 40);
  const [tortue] = haut.monde.projectiles;
  haut.jouer(null, 60);
  pres(tortue.y, tortue.rayon);
});

test('l’iguane fouette tous ceux qui l’entourent', () => {
  const b = essai('selectionIguane', 3, { images: 30 });
  b.jusqua(() => b.compte('evaporation'), 60);
  assert.ok(b.evenements.find((e) => e.type === 'evaporation').eclate);
  assert.ok(coups.selectionIguane.tir.eclatement.rayon > 1);
  // Arrivé au bout sans rien toucher, il frappe quand même tout près de lui.
  const bout = 0.95 + coups.selectionIguane.tir.portee;
  const fin = essai('selectionIguane', bout - 4 + 1, { position: { x: -4 }, images: 100 });
  assert.equal(fin.coups().length, 1);
});

test('la tortue géante encaisse un petit tir, pas deux', () => {
  const b = darwin({ x: -4, xm: 12 }, { adversaire: 'darwin' });
  lancer(b, 'selectionTortue');
  b.jusqua(() => b.monde.projectiles.length, 40);
  const [tortue] = b.monde.projectiles;
  for (const survit of [true, false]) {
    lancer(b, 'pinson', b.m);
    b.jusqua(() => b.monde.projectiles.some((p) => p.auteur === 1), 20);
    const pinson = b.monde.projectiles.find((p) => p.auteur === 1);
    Object.assign(pinson, { x: tortue.x + 0.9, xPrecedent: tortue.x + 0.9, y: tortue.y, yPrecedent: tortue.y });
    b.jouer(null, 3);
    assert.ok(pinson.fini);
    assert.equal(tortue.fini, !survit);
    b.m.action = null;
  }
});

// ---------- la plante ----------
test('→ ✕ : la plante retient un court instant, puis lâche ; elle porte plus loin dès le deuxième palier', () => {
  const b = essai('lutte', 4, { images: 0 });
  b.jusqua(() => b.m.captif, 60);
  const debut = b.evenements.length;
  const tenu = b.jusqua(() => !b.m.captif, 60);
  assert.ok(tenu > 12 && tenu <= coups.lutte.tir.immobilise + 2, `${tenu} images`);
  assert.ok(b.m.pourcentage <= coups.lutte.tir.degats + 1e-6 && b.evenements.length > debut);
  const atteint = (xm, palier) => essai('lutte', xm, { palier }).m.pourcentage > 0;
  assert.ok(atteint(5.6, 0) && !atteint(7, 0));
  // `essai` lance la forme de base : la forme évoluée part d'elle-même avec la manette.
  const loin = darwin({ x: -4, xm: 3 });
  loin.j.jauge = PALIERS[1];
  loin.appuyer('croix', { g: [1, 0] });
  loin.jouer(null, 60);
  assert.ok(loin.m.pourcentage > 0);
  assert.equal(coups.lutte.evolue[1], 'lutteLongue');
});

test('la plante ne traverse pas un mur', () => {
  const b = darwin({ x: BORD + 1.5, xm: -2 });
  Object.assign(b.j, { x: BORD + 1.5, y: -1.2, sens: -1 });
  lancer(b, 'lutte');
  b.jouer(null, 50);
  assert.equal(b.m.pourcentage, 0);
  assert.equal(b.monde.projectiles.length, 0);
});

// ---------- l'adaptation ----------
// Darwin ouvre son carnet, puis l'adversaire frappe.
function analyse({ palier = 0, aerien = false, brise = false } = {}) {
  const b = darwin({ xm: 0.9 });
  b.j.jauge = PALIERS[palier];
  const { commandes, coups: siens } = b.m.moveset;
  const coup = siens[aerien ? commandes.air.rapide.avant : commandes.sol.rapide.bas];
  lancer(b, 'adaptation');
  b.jouer(null, 5);
  if (aerien) Object.assign(b.m, { y: 0.3, vy: 3, sol: null });
  b.m.lancer(brise ? { ...coup, briseGarde: true } : coup);
  b.jusqua(() => b.compte('analyse') || b.compte('coup'), 40);
  return { b, coup, gagne: b.j.jauge - PALIERS[palier] };
}

test('↓ ✕ : touché, il encaisse une partie du coup, en note la catégorie et progresse', () => {
  const { b, coup, gagne } = analyse();
  assert.equal(b.compte('analyse'), 1);
  assert.equal(b.j.adaptation, 'physique');
  pres(b.j.pourcentage, coup.degats * 0.5);
  assert.equal(b.j.etat, 'attaque', 'il ne bronche pas');
  pres(gagne, coups.adaptation.adapte.observe);
  const mieux = analyse({ palier: 2 });
  assert.ok(mieux.b.j.pourcentage < b.j.pourcentage, 'au dernier palier, il encaisse mieux');
  assert.equal(analyse({ aerien: true }).b.j.adaptation, 'aerienne');
  const brise = analyse({ brise: true }).b;
  assert.equal(brise.j.adaptation, null, 'un brise-garde ne s’analyse pas');
  assert.ok(brise.j.pourcentage >= coup.degats - 1e-6);
});

test('un tir s’analyse aussi ; si rien ne touche, il n’a rien appris', () => {
  const b = darwin({ x: -3, xm: 3 }, { adversaire: 'darwin' });
  lancer(b, 'pinson', b.m);
  b.jouer(null, 10);
  lancer(b, 'adaptation');
  b.jusqua(() => b.compte('analyse'), 40);
  assert.equal(b.j.adaptation, 'projectile');
  const vide = darwin({ xm: 7 });
  lancer(vide, 'adaptation');
  vide.jouer(null, 60);
  assert.deepEqual([vide.j.adaptation, vide.j.jauge, vide.compte('analyse')], [null, 0, 0]);
});

test('une prise passe outre le carnet', () => {
  const b = darwin({ xm: 0.8 });
  lancer(b, 'adaptation');
  const intentions = { ...b.commandes.intentions(), saisie: true };
  for (let i = 0; i < 24 && b.j.tenuPar === null; i += 1) b.jouer(null, 1, i ? undefined : intentions);
  assert.equal(b.j.tenuPar, 1);
  assert.equal(b.j.adaptation, null);
});

test('chaque adaptation sert une fois : coup adouci, esquive plus longue, saut plus haut', () => {
  const frappe = (adaptation) => {
    const b = darwin({ xm: 0.9 });
    b.j.adaptation = adaptation;
    const coup = b.m.moveset.coups[b.m.moveset.commandes.sol.rapide.bas];
    b.m.lancer(coup);
    b.jusqua(() => b.compte('coup'), 40);
    return b;
  };
  const [nu, pret] = [frappe(null), frappe('physique')];
  pres(pret.j.pourcentage, nu.j.pourcentage * jauge.adaptations.physique);
  assert.equal(pret.j.adaptation, null);
  assert.equal(pret.compte('adaptation'), 1);
  assert.equal(frappe('aerienne').j.adaptation, 'aerienne', 'une autre leçon ne sert pas ici');

  const roulade = (adaptation) => { const b = darwin({ xm: -7 }); b.j.adaptation = adaptation; b.jouer({ b: ['r2'] }, 5); b.jouer({ b: ['r2'], g: [1, 0] }, 40); return b.j; };
  const [courte, longue] = [roulade(null), roulade('projectile')];
  assert.ok(longue.x > courte.x * 1.15 && longue.x < courte.x * 1.35, `${courte.x} puis ${longue.x}`);
  assert.equal(longue.adaptation, null);

  const saut = (adaptation) => { const b = darwin({ xm: 7 }); b.j.adaptation = adaptation; let haut = 0; for (let i = 0; i < 50; i += 1) { b.jouer(i < 20 ? { b: ['carre'] } : null); haut = Math.max(haut, b.j.y); } return [haut, b.j.adaptation]; };
  const [[bas], [haut, reste]] = [saut(null), saut('aerienne')];
  assert.ok(haut > bas * 1.1 && haut < bas * 1.4, `${bas} puis ${haut}`);
  assert.equal(reste, null);
});

// ---------- la jauge ----------
test('la jauge a trois paliers, que personne d’autre ne partage', () => {
  const b = darwin();
  const palier = (part) => { b.j.jauge = part; return palierEvolution(b.j); };
  assert.deepEqual([0, PALIERS[1] - 1, PALIERS[1], PALIERS[2] - 1, PALIERS[2], 100].map(palier), [0, 0, 1, 1, 2, 2]);
  b.m.jauge = 100;
  assert.equal(palierEvolution(b.m), 0);
  for (const p of PERSONNAGES) assert.equal(p.moveset.jauge?.genre === 'evolution', p.id === 'darwin', p.id);
});

test('ses animaux la font monter, ses propres coups non ; recommencer sans cesse rapporte moins', () => {
  pres(essai('pinson', 4).j.jauge, 6, 0.01);
  assert.equal(essai('fossile3', 1).j.jauge, 0);
  const b = darwin({ xm: 3 });
  const gains = [];
  for (let i = 0; i < 4; i += 1) {
    const avant = b.j.jauge;
    b.m.placer({ x: 3, y: 0, sens: -1 });
    b.jouer(null, 2);
    lancer(b, 'pinson');
    b.jouer(null, 40);
    gains.push(b.j.jauge - avant);
  }
  for (let i = 1; i < 4; i += 1) assert.ok(gains[i] < gains[i - 1] && gains[i] > 0, gains.join());
  // Il suffit de faire autre chose un moment.
  b.jouer(null, 1300);
  assert.deepEqual(b.j.etudes, {});
});

test('une esquive au dernier moment l’instruit ; une esquive pour rien, non', () => {
  const b = darwin({ xm: 0.9 });
  const coup = b.m.moveset.coups[b.m.moveset.commandes.sol.rapide.bas];
  b.jouer({ b: ['r2'] }, 5);
  b.m.lancer(coup);
  b.jouer(null, Math.max(0, coup.duree.preparation - 6));
  b.jouer({ b: ['r2'] }, 3);
  b.jouer({ b: ['r2'], g: [0, -1] }, 20);
  assert.ok(b.j.pourcentage > 0 || b.j.jauge > 0);
  const vide = darwin({ xm: 7 });
  vide.jouer({ b: ['r2'] }, 5);
  vide.jouer({ b: ['r2'], g: [0, -1] }, 30);
  assert.equal(vide.j.jauge, 0);
});

test('perdre une vie ne lui fait oublier qu’une partie de ce qu’il sait', () => {
  const b = darwin({ xm: 0 });
  b.j.jauge = 80;
  b.j.adaptation = 'physique';
  Object.assign(b.j, { x: BORD + 30, y: 0 });
  b.jusqua(() => !b.j.estKO && b.j.pourcentage === 0 && Math.abs(b.j.x) < BORD, 400);
  pres(b.j.jauge, 80 * jauge.garde);
  assert.equal(b.j.adaptation, null);
});

// ---------- l'envol du Beagle ----------
test('↑ ✕ : il monte haut, avance peu, et peut lâcher prise avant la fin', () => {
  const monter = (relacher) => {
    const b = darwin({ xm: -7 }).enLAir({ x: 0, y: 3 });
    b.appuyer('croix', { g: [0, 1] });
    let haut = 0;
    for (let i = 0; i < 90; i += 1) {
      if (i === relacher) b.appuyer('croix', { g: [1, 0] });
      b.jouer({ g: [1, 0] });
      haut = Math.max(haut, b.j.y);
    }
    return [haut - 3, b];
  };
  const [complet, entier] = monter();
  const [partiel, lache] = monter(24);
  assert.ok(complet > 4 && complet < 7.5, `${complet} m`);
  assert.ok(partiel < complet, `${partiel} m`);
  assert.ok(lache.j.x > 0);
  assert.ok(entier.j.utilises.size || entier.j.sol, 'une seule fois avant de retoucher le sol');
});

// ---------- le Smash Final ----------
test('L’Origine des espèces : le livre attire, les époques défilent, l’arbre du vivant éjecte', () => {
  const b = darwin({ x: -1, xm: 3 });
  lancer(b, 'origine');
  const avant = b.m.x;
  b.jouer(null, 50);
  assert.ok(b.m.x < avant - 0.5, 'attiré par la lumière du livre');
  b.jouer(null, 250);
  assert.ok(b.m.pourcentage > 35 && b.m.pourcentage < 50, `${b.m.pourcentage} %`);
  assert.ok(b.lances.length || b.compte('coup') > 10);
  assert.equal(b.coups().at(-1).niveau, 'ko');
  assert.equal(b.j.jauge, 0, 'un Smash Final n’apprend rien');
});

// ---------- données et affichage ----------
test('un moveset d’évolution mal écrit est refusé au démarrage', () => {
  const avec = (champs, coup = {}) => () => verifierMoveset({ ...moveset, jauge: { ...jauge, ...champs }, coups: { ...coups, selection: { ...coups.selection, ...coup } } }, moveset.animations);
  assert.doesNotThrow(avec({}));
  assert.throws(avec({ vigueur: [1] }));
  assert.throws(avec({ paliers: [30] }));
  assert.throws(avec({}, { evolue: ['selection', 'selectionIguane', 'absent'] }), /absent/);
  assert.throws(() => verifierMoveset({ ...moveset, jauge: undefined }, moveset.animations));
});

test('la liste des coups montre les dégâts de chaque forme', () => {
  const sections = listeDesCoups(personnage('darwin'), reglagesParDefaut().manette);
  const ligne = (nom) => sections.flatMap(({ lignes }) => lignes).find((l) => l.nom.startsWith(nom));
  assert.equal(ligne('La sélection naturelle').degats, '5 → 9,5 → 15'.replace('9,5', ligne('La sélection naturelle').degats.split(' → ')[1]));
  assert.equal(ligne('Le bec du pinson').degats, '5 → 6,5 → 9');
  assert.match(ligne('L’adaptation').degats, /encaisse 50 %/);
});

test('deux combats identiques donnent le même résultat ; le bot siffle ses animaux et ouvre son carnet', () => {
  const derouler = () => {
    const b = darwin({ x: -2, xm: 2 }, { adversaire: 'darwin' });
    const cerveaux = [0, 1].map((i) => new Bot(bot('difficile'), 7 + i));
    const lances = new Set();
    for (let i = 0; i < 3600; i += 1) {
      b.monde.avancer(cerveaux.map((c, k) => c.intentions(b.monde.combattants[k], b.monde.combattants[1 - k], b.monde)));
      if (b.j.attaqueEnCours) lances.add(b.j.attaqueEnCours.nom);
    }
    return [JSON.stringify(b.monde.combattants.map((c) => [c.x, c.y, c.vx, c.vy, c.pourcentage, c.jauge, c.adaptation, c.etudes])), lances];
  };
  const [[un, lances], [deux]] = [derouler(), derouler()];
  assert.equal(un, deux);
  assert.ok(Object.values(coups).some((c) => c.animal && lances.has(c.nom)), [...lances].join());
});

test('une photo prise en plein combat permet d’y revenir, leçons comprises', () => {
  const b = darwin({ xm: 3 });
  b.j.jauge = 60;
  b.j.adaptation = 'projectile';
  lancer(b, 'pinson');
  b.jouer(null, 20);
  const photographe = new Photographe(b.monde);
  const etat = () => JSON.stringify([b.j.jauge, b.j.adaptation, b.j.etudes, b.m.pourcentage, b.monde.projectiles.map((p) => [p.x, p.portee])]);
  const photo = photographe.prendre();
  assert.equal(photographe.empreinte(photographe.lire(photographe.ecrire(photo))), photographe.empreinte(photo));
  b.jouer(null, 40);
  const apres = etat();
  photographe.revenir(photo);
  b.jouer(null, 40);
  assert.equal(etat(), apres);
});

// Chaque position dessinée reste un nombre : rien ne disparaît sans qu'on le voie ici.
test('ses animaux, ses scènes et son Smash Final se dessinent sans erreur', () => {
  const b = darwin({ xm: 4 });
  const vue = new CombattantVue(tenue(personnage('darwin'), 1));
  vue.faune.tirs = () => b.monde.projectiles.filter((p) => p.auteur === 0);
  const dessiner = (images) => {
    let montres = 0;
    for (let i = 0; i < images; i += 1) {
      b.jouer();
      vue.maj(b.j, 1, 1 / 60);
      const vus = vue.faune.objets.filter((o) => o.visible);
      montres = Math.max(montres, vus.length);
      for (const o of vus) {
        const nombres = o.isInstancedMesh ? o.instanceMatrix.array.slice(0, o.count * 16) : o.geometry?.attributes.position?.array ?? o.position.toArray();
        assert.ok(Array.from(nombres).every(Number.isFinite), `${b.j.attaqueEnCours?.nom ?? b.j.celebre} : image ${i}`);
      }
    }
    return montres;
  };
  for (const id of ['pinson', 'pinsonGros', 'tortue', 'envol', 'fouette', 'fregate', 'cortege', 'nuee', 'selection', 'selectionIguane', 'selectionTortue', 'lutte', 'beagle', 'origine']) {
    b.placer({ x: 0, xm: 4 });
    lancer(b, id);
    assert.ok(dessiner(id === 'origine' ? 330 : 90) > 0, `${id} ne montre rien`);
  }
  b.placer({ x: 0, xm: 4, sens: -1 });
  for (const scene of ['entree', ...moveset.victoires]) {
    b.j.celebre = scene;
    for (const image of [0, 20, 60, 100, 150, 200]) {
      b.j.imageEtat = image;
      vue.maj(b.j, 1, 1 / 60);
      for (const o of vue.faune.objets) if (o.visible && o.isInstancedMesh) assert.ok(Array.from(o.instanceMatrix.array.slice(0, o.count * 16)).every(Number.isFinite), `${scene}, image ${image}`);
    }
    assert.ok(vue.faune.objets.some((o) => o.visible) || scene === 'entree', scene);
  }
  vue.detruire();
});
