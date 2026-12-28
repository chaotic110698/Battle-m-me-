// Le bot joue de vrais combats, sans navigateur ni rendu. Tout est tiré d'une graine : les résultats sont toujours les mêmes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bot } from '../src/ia/bot.js';
import { commandesDe } from '../src/ia/connaissances.js';
import { BOTS, bot } from '../src/data/bots.js';
import { ARENES } from '../src/data/arena.js';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { Monde } from '../src/sim/monde.js';
import { intentionsVides } from '../src/sim/intentions.js';
import { BORD } from './banc.js';

const IDS = PERSONNAGES.map((p) => p.id);
const CLES = Object.keys(intentionsVides()).sort().join();
const monde = (a, b, { arene = ARENES[0], ...regles } = {}) => new Monde(arene, [a, b].map((id) => ({ nom: id, moveset: personnage(id).moveset })), { mode: 'entrainement', ...regles });

// Un combat entre deux bots : { gagnant, images, coups: [Map, Map], chutes: [n, n], kos: [%…] }.
function duel(niveaux, persos, graine, { vies = 2, images = 30000, ...options } = {}) {
  const m = monde(...persos, { mode: 'vies', vies, jaugeFinale: true, ...options });
  const bots = niveaux.map((id, i) => new Bot(bot(id), graine * 97 + i));
  const bilan = { coups: [new Map(), new Map()], chutes: [0, 0], kos: [], monde: m };
  const frappe = [-999, -999];
  let t = 0;
  for (; t < images && !m.resultat; t += 1) {
    const [a, b] = m.combattants;
    const avant = [a.action, b.action];
    const pourcentages = [a.pourcentage, b.pourcentage];
    for (const e of m.avancer([bots[0].intentions(a, b, m), bots[1].intentions(b, a, m)])) {
      if (e.type === 'coup') frappe[e.id] = t;
      if (e.type !== 'ko') continue;
      bilan.kos.push(pourcentages[e.id]);
      if (t - frappe[e.id] > 200) bilan.chutes[e.id] += 1;
    }
    m.combattants.forEach((c, i) => c.action && c.action !== avant[i] && bilan.coups[i].set(c.action.coup.nom, (bilan.coups[i].get(c.action.coup.nom) ?? 0) + 1));
  }
  return Object.assign(bilan, { gagnant: m.resultat?.gagnant ?? null, images: t });
}

test('chaque niveau est plus exigeant que le précédent', () => {
  for (let i = 1; i < BOTS.length; i += 1) {
    const [avant, apres] = [BOTS[i - 1], BOTS[i]];
    assert.deepEqual(Object.keys(apres), Object.keys(avant));
    for (const cle of ['defense', 'punir', 'enchainer', 'justesse', 'audace', 'maitrise']) assert.ok(apres[cle] > avant[cle], `${cle} de ${apres.nom}`);
    for (const cle of ['reaction', 'flou', 'secousses']) assert.ok(apres[cle] < avant[cle], `${cle} de ${apres.nom}`);
    assert.ok(apres.pause[1] < avant.pause[1]);
  }
});

test('le bot connaît les coups de chaque personnage sans qu’on les lui décrive', () => {
  for (const id of IDS) {
    const { sol, air } = commandesDe(personnage(id).moveset);
    assert.ok(sol.length >= 10, `${id} : ${sol.length} coups au sol`);
    assert.ok(air.length >= 5, `${id} : ${air.length} coups en l'air`);
    for (const { geste, coup } of [...sol, ...air]) for (const { k, zones } of geste.images) for (const z of zones) assert.ok(k > 0 && Number.isFinite(z.x + z.y + z.rayon), coup.nom);
  }
});

test('ses commandes sont celles d’un joueur, dans toutes les arènes et avec tous les personnages', () => {
  let n = 0;
  for (const arene of ARENES) for (const id of IDS) {
    const m = monde(id, IDS[(n * 3 + 1) % IDS.length], { arene, mode: 'vies', vies: 9, jaugeFinale: true });
    const bots = [new Bot(BOTS[n % 5], n), new Bot(BOTS[(n + 2) % 5], n + 50)];
    n += 1;
    for (let t = 0; t < 1500; t += 1) {
      const [a, b] = m.combattants;
      const i = [bots[0].intentions(a, b, m), bots[1].intentions(b, a, m)];
      for (const { axeX, axeY, ...reste } of i) {
        assert.ok(Math.abs(axeX) <= 1 && Math.abs(axeY) <= 1);
        assert.equal(Object.keys({ axeX, axeY, ...reste }).sort().join(), CLES);
      }
      m.avancer(i);
      assert.ok(Number.isFinite(a.x + a.y + b.x + b.y + a.pourcentage + b.pourcentage));
    }
  }
});

test('la même graine rejoue le même combat', () => {
  const [a, b] = [1, 1].map(() => duel(['normal', 'normal'], ['boxeur', 'epeiste'], 4, { vies: 1 }));
  assert.equal(a.images, b.images);
  assert.deepEqual([...a.coups[0]], [...b.coups[0]]);
  assert.notEqual(duel(['normal', 'normal'], ['boxeur', 'epeiste'], 5, { vies: 1 }).images, a.images);
});

for (const [fort, faible] of [['expert', 'normal'], ['difficile', 'facile'], ['normal', 'debutant']]) {
  test(`${fort} bat ${faible}`, () => {
    let gagnes = 0;
    for (let g = 0; g < 6; g += 1) {
      const persos = [IDS[g % IDS.length], IDS[(g * 3 + 1) % IDS.length]];
      // À tour de rôle dans chaque camp.
      const camp = g % 2;
      const r = duel(camp ? [faible, fort] : [fort, faible], persos, g + 1, { arene: ARENES[g % 3] });
      if (r.gagnant === camp) gagnes += 1;
    }
    assert.ok(gagnes >= 5, `${gagnes} victoires sur 6`);
  });
}

test('combat entre bons bots : coups variés, K.O. à un pourcentage raisonnable, presque aucune chute sans être frappé', () => {
  const coups = Object.fromEntries(IDS.map((id) => [id, new Set()]));
  const kos = [];
  let chutes = 0;
  for (let g = 0; g < IDS.length * 2; g += 1) {
    const persos = [IDS[g % IDS.length], IDS[(g + 1 + (g >= IDS.length)) % IDS.length]];
    const r = duel(['difficile', 'difficile'], persos, g + 20, { arene: ARENES[g % 3] });
    assert.notEqual(r.gagnant, null, 'le combat se termine');
    persos.forEach((id, i) => { for (const nom of r.coups[i].keys()) coups[id].add(nom); });
    kos.push(...r.kos);
    chutes += r.chutes[0] + r.chutes[1];
  }
  for (const id of IDS) assert.ok(coups[id].size >= 14, `${id} n'a donné que ${coups[id].size} coups différents`);
  const moyenne = kos.reduce((a, b) => a + b, 0) / kos.length;
  assert.ok(moyenne > 70 && moyenne < 220, `K.O. à ${Math.round(moyenne)} % en moyenne`);
  assert.ok(chutes <= 2, `${chutes} chutes sans être frappé`);
});

// Un joueur attaque toujours au même endroit : quelle part de ses coups passe ?
function encaisse(niveau, entree) {
  let recus = 0;
  let essais = 0;
  for (const id of IDS) for (let g = 0; g < 25; g += 1) {
    const m = monde('stickman', id, { arene: ARENES[1] });
    const [j, b] = m.combattants;
    const pilote = new Bot(bot(niveau), g * 13 + 3);
    pilote.repos = Infinity; // il ne fait que se défendre
    j.placer({ x: 0, y: 0, sens: 1 });
    b.placer({ x: 1.3 + (g % 4) * 0.1, y: 0, sens: -1 });
    const debut = 20 + (g % 7);
    let touche = 0;
    for (let t = 0; t < debut + 60; t += 1) {
      const i = intentionsVides();
      if (t >= debut - 12) i.axeX = 0.3 * Math.sign(b.x - j.x);
      if (t === debut) Object.assign(i, entree(Math.sign(b.x - j.x)));
      if (m.avancer([i, pilote.intentions(b, j, m)]).some((e) => e.type === 'coup' && e.id === 1)) touche = 1;
      if (t > debut) i.axeX = 0;
    }
    essais += 1;
    recus += touche;
  }
  return recus / essais;
}

test('il réagit aux coups : plus le niveau monte, moins un smash visible passe', () => {
  const smash = (cote) => ({ smashAppui: cote > 0 ? 'droite' : 'gauche' });
  const [debutant, normal, expert] = ['debutant', 'normal', 'expert'].map((id) => encaisse(id, smash));
  assert.ok(debutant > 0.4, `débutant : ${debutant}`);
  assert.ok(expert < 0.25, `expert : ${expert}`);
  assert.ok(debutant > normal && normal > expert, `${debutant} > ${normal} > ${expert}`);
});

test('il punit un coup dans le vide', () => {
  let punis = 0;
  for (let g = 0; g < 12; g += 1) {
    const m = monde('epeiste', 'boxeur', { arene: ARENES[1] });
    const [j, b] = m.combattants;
    j.placer({ x: 0, y: 0, sens: -1 }); // il frappe du mauvais côté
    b.placer({ x: 2.6, y: 0, sens: -1 });
    const pilote = new Bot(bot('expert'), g + 1);
    for (let t = 0; t < 70; t += 1) {
      const i = intentionsVides();
      if (t === 6) i.smashAppui = 'gauche';
      if (m.avancer([i, pilote.intentions(b, j, m)]).some((e) => e.type === 'coup' && e.id === 0)) { punis += 1; break; }
    }
  }
  assert.ok(punis >= 9, `${punis} fois sur 12`);
});

test('sorti du terrain, il sait revenir', () => {
  for (const id of IDS) {
    let revenus = 0;
    let essais = 0;
    for (const arene of ARENES) for (const cote of [-1, 1]) for (const [dx, y] of [[1, 0.5], [2.5, 1], [3, -0.5], [4, 2]]) {
      const m = monde('stickman', id, { arene });
      const [j, b] = m.combattants;
      j.placer({ x: 0, y: 0, sens: 1 });
      b.placer({ x: cote * (BORD + dx), y, sens: -cote });
      b.sol = null;
      const pilote = new Bot(bot('expert'), essais);
      pilote.repos = Infinity;
      essais += 1;
      for (let t = 0; t < 240; t += 1) {
        if (m.avancer([intentionsVides(), pilote.intentions(b, j, m)]).some((e) => e.type === 'ko')) break;
        if (b.sol && Math.abs(b.x) <= BORD) { revenus += 1; break; }
      }
    }
    assert.ok(revenus >= essais - 1, `${id} : ${revenus} retours sur ${essais}`);
  }
});

test('face à un adversaire immobile au bord, il attaque sans jamais tomber', () => {
  // Une cible qui tombe sans se rattraper, puis une autre qui s'accroche au rebord et y attend.
  for (const id of IDS) for (const [cible, minimum] of [[{ mecaniques: {} }, 12], [{}, 8]]) {
    const m = new Monde(ARENES[0], [{ nom: 'cible', moveset: { ...personnage('stickman').moveset, ...cible } }, { nom: id, moveset: personnage(id).moveset }], { mode: 'entrainement' });
    const [j, b] = m.combattants;
    const pilote = new Bot(bot('difficile'), 12);
    let coups = 0;
    for (let t = 0; t < 3600; t += 1) {
      if (t % 300 === 0) {
        j.reinitialiser();
        j.placer({ x: (t % 600 ? -1 : 1) * (BORD - 0.6), y: 0, sens: 1 });
      }
      for (const e of m.avancer([intentionsVides(), pilote.intentions(b, j, m)])) {
        if (e.type === 'coup' && e.id === 0) coups += 1;
        assert.ok(e.type !== 'ko' || e.id === 0, `${id} est tombé tout seul`);
      }
    }
    assert.ok(coups >= minimum, `${id} : ${coups} coups portés`);
  }
});

test('saisi, un expert se dégage plus vite qu’un débutant', () => {
  const duree = (niveau) => {
    const m = monde('stickman', 'boxeur');
    const [j, b] = m.combattants;
    const pilote = new Bot(bot(niveau), 3);
    j.placer({ x: 0, y: 0, sens: 1 });
    b.placer({ x: 0.9, y: 0, sens: -1 });
    for (let t = 0; t < 60 && j.tient === null; t += 1) m.avancer([{ ...intentionsVides(), saisie: t === 1 }, intentionsVides()]);
    assert.notEqual(j.tient, null);
    let n = 0;
    while (j.tient !== null && n < 600) {
      m.avancer([intentionsVides(), pilote.intentions(b, j, m)]);
      n += 1;
    }
    return n;
  };
  assert.ok(duree('expert') * 1.3 < duree('debutant'), `${duree('expert')} images contre ${duree('debutant')}`);
});

test('modes chrono, points de vie et mort subite', () => {
  assert.equal(duel(['expert', 'debutant'], ['boxeur', 'stickman'], 3, { mode: 'pv', pv: 100 }).gagnant, 0);
  assert.equal(duel(['expert', 'debutant'], ['epeiste', 'epeiste'], 3, { mode: 'temps', temps: 1 }).monde.resultat.gagnant, 0);
  const subite = duel(['normal', 'normal'], ['stickman', 'boxeur'], 3, { vies: 1, degatsDepart: 300 });
  assert.notEqual(subite.gagnant, null);
});
