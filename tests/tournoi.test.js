// Tournois : pour chaque nombre de joueurs et chaque formule, tout le monde joue, et un seul gagne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FORMULES, JOUEURS, aCommence, annuler, classement, corrigible, creer, declarerForfait, finie, joueursDe, nomMatch, nomSource, nombrePoules, noter, peutRevenir,
  phase, podium, prets, relire, revenir, score, termine, trouver, vainqueur,
} from '../src/multi/tournoi.js';
import { tirage } from './temoins.js';

const TAILLES = Array.from({ length: JOUEURS.max - JOUEURS.min + 1 }, (_, i) => JOUEURS.min + i);
const pseudos = (n) => Array.from({ length: n }, (_, i) => `J${i}`);
const nouveau = (n, formule, reste = {}) => creer({ pseudos: pseudos(n), formule, ...reste }, tirage(n * 31 + 7));

// Joue le match suivant, encore et encore. `gagne(a, b)` : 0 ou 1.
function derouler(t, gagne, voir = () => {}) {
  for (let k = 0; !termine(t); k += 1) {
    assert.ok(k < 300, 'le tournoi ne finit pas');
    const [match] = prets(t);
    assert.ok(match, 'plus rien à jouer, et pourtant ce n’est pas fini');
    const presents = joueursDe(t, match);
    voir(match, presents);
    noter(t, match.id, gagne(...presents), [3, 1]);
  }
  return t;
}
const petit = (a, b) => (a < b ? 0 : 1); // le plus petit numéro est toujours le plus fort

for (const formule of Object.keys(FORMULES)) {
  test(`${FORMULES[formule]} : de 3 à 16 joueurs, le plus fort gagne et chacun joue`, () => {
    for (const n of TAILLES) for (const petiteFinale of [true, false]) {
      const t = nouveau(n, formule, { petiteFinale });
      const joues = new Set();
      derouler(t, petit, (_match, presents) => presents.forEach((j) => joues.add(j)));
      assert.equal(joues.size, n);
      const [premier, , troisiemes] = podium(t);
      assert.equal(premier, 0, `${n} joueurs`);
      assert.ok(troisiemes.length >= 1 && troisiemes.length <= 2);
      assert.equal(new Set(podium(t).flat()).size, 2 + troisiemes.length, 'personne deux fois sur le podium');
      assert.equal(phase(t), 'Terminé');
    }
  });
}

test('élimination directe : une défaite élimine, et il faut un match de moins que de joueurs', () => {
  for (const n of TAILLES) {
    const t = nouveau(n, 'tableau', { petiteFinale: false });
    assert.equal(t.matchs.length, n - 1);
    const perdus = new Set();
    derouler(t, petit, (_match, presents) => {
      for (const j of presents) assert.ok(!perdus.has(j), 'un éliminé rejoue');
      perdus.add(presents[1 - petit(...presents)]);
    });
    assert.equal(perdus.size, n - 1);
  }
});

test('poules : trois ou quatre joueurs chacune, tous se rencontrent une fois', () => {
  for (const n of TAILLES) {
    const t = nouveau(n, 'poules');
    assert.equal(t.poules.length, nombrePoules(n));
    assert.deepEqual(t.poules.flat().sort((a, b) => a - b), pseudos(n).map((_, i) => i));
    if (n > 5) assert.ok(t.poules.every((p) => p.length === 3 || p.length === 4));
    t.poules.forEach((poule, p) => {
      const vus = t.matchs.filter((m) => m.poule === p).map((m) => joueursDe(t, m).sort((a, b) => a - b).join());
      assert.equal(vus.length, (poule.length * (poule.length - 1)) / 2);
      assert.equal(new Set(vus).size, vus.length);
    });
  }
});

test('au sortir des poules, deux joueurs d’une même poule ne se retrouvent pas au premier tour', () => {
  for (const n of TAILLES.filter((k) => k > 5)) for (let g = 0; g < 12; g += 1) {
    const hasard = tirage(n * 100 + g);
    const t = creer({ pseudos: pseudos(n), formule: 'poules' }, hasard);
    const premier = Math.min(...t.matchs.filter((m) => m.tour !== undefined).map((m) => m.tour));
    derouler(t, () => Number(hasard() < 0.5), (match, [a, b]) => {
      if (match.tour !== premier || match.id === 'T-3e' || t.matchs.at(-1).tour === premier) return;
      assert.notEqual(t.poules.findIndex((p) => p.includes(a)), t.poules.findIndex((p) => p.includes(b)), `${n} joueurs, tirage ${g}`);
    });
  }
});

test('plusieurs manches : il faut toutes les gagner avant de passer au tour suivant', () => {
  const t = nouveau(4, 'tableau', { manches: 2 });
  const [demi] = prets(t);
  assert.equal(noter(t, demi.id, 0), false);
  assert.equal(prets(t)[0].id, demi.id, 'un match commencé se termine d’abord');
  assert.equal(noter(t, demi.id, 1), false);
  assert.deepEqual(score(demi), [1, 1]);
  assert.equal(noter(t, demi.id, 1), true);
  assert.equal(vainqueur(t, demi), 1);
  assert.equal(noter(t, demi.id, 0), true, 'un match fini ne bouge plus');
  assert.deepEqual(score(demi), [1, 2]);
});

test('classement : victoires, puis rencontres entre eux, puis écarts', () => {
  const t = nouveau(4, 'poules');
  const [a, b, c, d] = t.poules[0];
  const jouer = (x, y, gagnant, kos) => {
    const m = t.matchs.find((k) => k.poule === 0 && joueursDe(t, k).includes(x) && joueursDe(t, k).includes(y));
    const inverse = joueursDe(t, m)[0] !== x;
    noter(t, m.id, Number((gagnant === y) !== inverse), inverse ? [...kos].reverse() : kos);
  };
  jouer(a, b, b, [0, 3]); jouer(a, c, a, [3, 0]); jouer(a, d, a, [3, 0]);
  jouer(b, c, b, [3, 0]); jouer(b, d, d, [1, 3]);
  assert.equal(finie(t, 0), false);
  jouer(c, d, c, [3, 0]);
  assert.equal(finie(t, 0), true);
  // a et b ont deux victoires : b a battu a. c et d en ont une : c a battu d.
  assert.deepEqual(classement(t, 0).map((l) => l.joueur), [b, a, c, d]);
  assert.deepEqual(classement(t, 0).map((l) => l.victoires), [2, 2, 1, 1]);
});

test('corriger un résultat : possible tant que la suite n’a pas commencé', () => {
  const t = nouveau(4, 'tableau');
  const [x, y] = prets(t);
  noter(t, x.id, 0);
  assert.ok(corrigible(t, x.id));
  assert.ok(annuler(t, x.id));
  assert.equal(aCommence(t), false);
  noter(t, x.id, 1);
  noter(t, y.id, 0);
  const petite = trouver(t, 'T-3e');
  assert.deepEqual(joueursDe(t, petite), [joueursDe(t, x)[0], joueursDe(t, y)[1]]);
  noter(t, petite.id, 0);
  assert.equal(annuler(t, x.id), false, 'le perdant de ce match a déjà rejoué');
  assert.equal(vainqueur(t, x), 1);
});

test('forfait : l’adversaire passe, et ce qui est joué reste joué', () => {
  for (const formule of Object.keys(FORMULES)) for (const n of TAILLES) for (let moment = 0; moment < 30; moment += 3) {
    const t = nouveau(n, formule);
    const partant = moment % n;
    let k = 0;
    derouler(t, petit, (match, presents) => {
      if (k > moment) assert.ok(!presents.includes(partant), 'il est parti, on ne l’appelle plus');
      k += 1;
      if (k !== moment + 1) return;
      const avant = t.matchs.filter((m) => m.manches.length && m !== match).map((m) => [m.id, joueursDe(t, m).join(), vainqueur(t, m)]);
      declarerForfait(t, partant);
      assert.deepEqual(avant.map(([id]) => [id, joueursDe(t, trouver(t, id)).join(), vainqueur(t, trouver(t, id))]), avant, 'le passé ne change pas');
    });
    const [premier] = podium(t);
    if (moment === 0) assert.notEqual(premier, partant);
  }
});

test('on revient d’un forfait tant que personne n’en a profité', () => {
  const t = nouveau(4, 'tableau');
  const [x, y] = prets(t);
  const [partant] = joueursDe(t, x);
  declarerForfait(t, partant);
  assert.equal(vainqueur(t, x), 1);
  assert.ok(peutRevenir(t, partant));
  assert.ok(revenir(t, partant));
  assert.equal(vainqueur(t, x), null);
  declarerForfait(t, partant);
  noter(t, y.id, 0);
  const derniere = t.matchs.at(-1);
  assert.deepEqual(prets(t).map((m) => m.id), [derniere.id], 'la petite finale est gagnée par forfait');
  noter(t, derniere.id, 1);
  assert.equal(revenir(t, partant), false);
  assert.ok(termine(t));
});

test('plusieurs matchs à la fois : jamais le même joueur à deux endroits', () => {
  for (const formule of Object.keys(FORMULES)) {
    const t = nouveau(16, formule);
    const enCours = [];
    for (let k = 0; !termine(t) && k < 500; k += 1) {
      const occupes = enCours.flatMap((m) => joueursDe(t, m));
      assert.equal(new Set(occupes).size, occupes.length);
      const [libre] = prets(t, occupes);
      if (libre && enCours.length < 4) enCours.push(libre);
      else { const m = enCours.shift(); noter(t, m.id, k % 2); }
    }
    assert.ok(termine(t));
    assert.equal(podium(t)[2].length, 1);
  }
});

test('chaque match et chaque place à venir ont un nom', () => {
  for (const formule of Object.keys(FORMULES)) for (const n of TAILLES) {
    const t = nouveau(n, formule);
    const noms = t.matchs.filter((m) => m.tour !== undefined).map((m) => nomMatch(t, m));
    assert.equal(new Set(noms).size, noms.length, noms.join());
    assert.equal(noms.at(-1), 'Finale');
    for (const m of t.matchs) for (const s of m.de) if (s.joueur === undefined) assert.match(nomSource(t, s), /^(1er|2e|Meilleur 2e|Vainqueur|Perdant)/);
    assert.ok(phase(t).length > 3);
  }
});

test('un tournoi enregistré se relit tel quel ; abîmé, il est ignoré', () => {
  for (const formule of Object.keys(FORMULES)) {
    const t = nouveau(9, formule);
    noter(t, prets(t)[0].id, 1, [2, 3]);
    const relu = relire(JSON.parse(JSON.stringify(t)));
    assert.deepEqual(relu, t);
    derouler(relu, petit);
  }
  for (const abime of [null, 3, {}, { version: 1 }, { version: 99, joueurs: [] }, { ...nouveau(4, 'tableau'), matchs: [{ id: 'x' }] }, { ...nouveau(8, 'poules'), poules: 'non' }]) assert.equal(relire(abime), null);
});
