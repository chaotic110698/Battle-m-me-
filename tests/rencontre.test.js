// Deux appareils se rencontrent : présentations, choix, combat, pause, revanche, départ (src/multi/rencontre.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENES } from '../src/data/arena.js';
import { REGLES_PAR_DEFAUT } from '../src/data/regles.js';
import { inedites, manchesDe, reglesDe } from '../src/multi/recu.js';
import { Rencontre } from '../src/multi/rencontre.js';
import { FauxServeur } from './serveur.js';

async function jusqua(condition, quoi, ms = 3000) {
  for (const fin = Date.now() + ms; Date.now() < fin; await new Promise((suite) => { setTimeout(suite, 3); })) if (condition()) return;
  assert.fail(`toujours pas : ${quoi}`);
}

function appareil(serveur, t, reste) {
  const journal = [];
  const r = new Rencontre({ adresse: 'ws://ici', options: { ligne: { Prise: serveur.Prise }, lien: { Rtc: null } }, surChangement: (quoi) => journal.push(quoi), ...reste });
  t.after(() => r.quitter());
  return Object.assign(r, { journal });
}

// Max a ouvert une partie, Léa y est entrée.
async function deux(t, { regles = { ...REGLES_PAR_DEFAUT, vies: 2 }, places = 1 } = {}) {
  const serveur = new FauxServeur();
  const max = appareil(serveur, t, { role: 'hote', pseudo: 'Max', arene: 'plate', regles, places });
  await jusqua(() => max.code, 'le code');
  const lea = appareil(serveur, t, { role: 'invite', code: max.code.code, pseudo: 'Léa' });
  await jusqua(() => max.membre && lea.membre && lea.arene.id === 'plate', 'les présentations');
  return { serveur, max, lea };
}

async function enCombat(t, options) {
  const tout = await deux(t, options);
  const { max, lea } = tout;
  max.preparer({ choix: true });
  await jusqua(() => lea.etape === 'choix', 'le choix');
  max.choisir({ perso: 'tesla', teinte: 3, pose: true, pret: true });
  lea.choisir({ perso: 'tesla', teinte: 3, pose: true, pret: true });
  await jusqua(() => max.etape === 'combat' && lea.etape === 'combat', 'le combat');
  return tout;
}

test('on se présente, on choisit chacun chez soi, et le même combat commence des deux côtés', async (t) => {
  const { max, lea } = await deux(t);
  assert.deepEqual([max.nom(1), lea.nom(0), lea.regles.vies], ['Léa', 'Max', 2]);
  max.preparer({ arene: ARENES[2], regles: { ...max.regles, mode: 'pv', pv: 200 } });
  max.preparer({ choix: true });
  await jusqua(() => lea.etape === 'choix', 'le choix');
  assert.deepEqual([lea.arene, lea.regles], [ARENES[2], max.regles]);
  lea.choisir({ perso: 'einstein', teinte: 5, pose: true });
  await jusqua(() => max.joueurs[1].pose, 'son jeton se pose aussi ici');
  assert.deepEqual([max.joueurs[1].perso, max.joueurs[1].teinte], ['einstein', 5]);
  lea.choisir({ pret: true });
  max.choisir({ perso: 'boxeur', teinte: 1, pose: true });
  await jusqua(() => max.joueurs[1].pret, 'Léa est prête');
  assert.equal(max.etape, 'choix', 'on attend Max');
  max.choisir({ pret: true });
  await jusqua(() => lea.etape === 'combat', 'le combat');
  assert.deepEqual(lea.combat, max.combat);
  assert.deepEqual(max.combat.joueurs, [{ nom: 'Max', perso: 'boxeur', teinte: 1 }, { nom: 'Léa', perso: 'einstein', teinte: 5 }]);
  assert.ok(max.combat.delai >= 2 && max.combat.delai <= 4);
  // Personne ne part avant l'autre.
  max.charger();
  await jusqua(() => lea.charges[0], 'Max a fini de charger');
  assert.deepEqual([max.charges, lea.charges], [[true, false], [true, false]]);
  lea.charger();
  await jusqua(() => max.charges[1], 'Léa aussi');
});

test('la pause arrête les deux, et l’on repart quand les deux sont prêts', async (t) => {
  const { max, lea } = await enCombat(t);
  lea.suspendre();
  await jusqua(() => max.pause, 'Max est en pause');
  assert.equal(max.pause.par, 1);
  assert.equal(max.reprendre(), false);
  await jusqua(() => lea.pause.prets[0], 'Léa sait que Max attend');
  assert.equal(lea.reprendre(), true);
  await jusqua(() => !max.pause, 'Max repart');
  assert.equal(max.reprendre(), true);
  // Tous les deux en même temps.
  max.suspendre();
  lea.suspendre('silence');
  max.reprendre();
  lea.reprendre();
  await jusqua(() => !max.pause && !lea.pause, 'les deux repartent');
  // Léa met en pause sitôt repartie.
  max.suspendre();
  await jusqua(() => lea.pause, 'la pause');
  max.reprendre();
  await jusqua(() => lea.pause.prets[0], 'Max attend');
  lea.reprendre();
  lea.suspendre();
  await jusqua(() => max.pause?.par === 1, 'la nouvelle pause');
});

test('une revanche se veut à deux, un seul suffit pour changer de combattant', async (t) => {
  const { max, lea } = await enCombat(t);
  lea.encore();
  await jusqua(() => max.souhaits[1], 'Léa veut une revanche');
  assert.equal(max.numero, 1);
  const { cle } = max.combat;
  max.encore();
  await jusqua(() => lea.numero === 2, 'la revanche');
  assert.deepEqual([lea.combat, lea.souhaits], [max.combat, [false, false]]);
  assert.match(cle, /^[0-9a-f]{48}$/);
  assert.notEqual(max.combat.cle, cle, 'aucun combat n’a la clé d’un autre');
  // Léa demande à changer pendant que Max lance encore une revanche : c'est le combat lancé qui compte.
  lea.encore();
  await jusqua(() => max.souhaits[1], 'encore');
  max.encore();
  lea.changer();
  await jusqua(() => lea.etape === 'combat' && lea.numero === 3, 'le combat');
  await new Promise((suite) => { setTimeout(suite, 30); });
  assert.equal(max.etape, 'combat');
  max.changer();
  await jusqua(() => lea.etape === 'choix', 'le choix');
  assert.ok(max.joueurs.concat(lea.joueurs).every((j) => !j.pose && !j.pret), 'les jetons sont à reposer');
});

test('l’un part, l’autre le sait tout de suite', async (t) => {
  const { serveur, max, lea } = await enCombat(t);
  lea.quitter();
  await jusqua(() => !max.membre, 'le départ de Léa');
  assert.deepEqual([max.etape, max.journal.at(-1), max.fin], ['attente', 'depart', null]);
  // Quelqu'un d'autre peut venir : le code a changé.
  await jusqua(() => max.code.fin > performance.now(), 'un code');
  const nouveau = await new Promise((suite) => { max.surChangement = (quoi) => { max.journal.push(quoi); if (quoi === 'code') suite(max.code.code); }; max.salon.renouveler(); });
  const zoe = appareil(serveur, t, { role: 'invite', code: nouveau, pseudo: '  zoé <b>&"x ' });
  await jusqua(() => max.membre && zoe.membre, 'Zoé');
  assert.equal(max.nom(1), 'Zoé Bx', 'rien de dangereux ne passe dans un pseudo');
  max.quitter();
  await jusqua(() => zoe.fin, 'l’hôte est parti');
  assert.equal(zoe.fin, 'depart');
});

test('« absent » : on ne l’entend plus, qu’il reste de la place chez l’hôte ou non', async (t) => {
  for (const places of [1, 2]) {
    const { max, lea } = await deux(t, { places });
    assert.deepEqual([max.absent, lea.absent], [false, false], `${places} place(s)`);
    lea.salon.ligne.fermer(); // sa connexion tombe, et ne revient pas
    await jusqua(() => max.absent, 'on n’entend plus Léa');
    assert.ok(max.membre, 'mais on l’attend');
  }
});

test('deux versions du jeu ne jouent pas ensemble, et rien d’étrange ne passe', async (t) => {
  const { max, lea } = await deux(t);
  for (const m of [null, 3, {}, { t: 'constructor' }, { t: 'toString' }, { t: 'combat', numero: 9 }, { t: 'souhait', numero: 0 }, { t: 'choix', perso: '../x', teinte: 1e9, pose: 'oui' }]) lea.dire(m);
  await new Promise((suite) => { setTimeout(suite, 40); });
  assert.deepEqual([max.etape, max.numero, max.joueurs[1]], ['attente', 0, { pseudo: 'Léa', perso: 'stickman', teinte: 0, pose: false, pret: false }]);
  max.dire({ t: 'combat', numero: 1, cle: '<b>', arene: 'ailleurs', regles: { vies: 1e9, vitesse: 'x', autre: 1 }, joueurs: [{ nom: '<img>', perso: 'x' }], delai: 900 });
  await jusqua(() => lea.etape === 'combat', 'un combat mal décrit');
  assert.deepEqual(lea.combat, { numero: 1, cle: null, arene: ARENES[0], regles: reglesDe({}), joueurs: [{ nom: 'Img', perso: 'stickman', teinte: 0 }, { nom: 'Joueur 2', perso: 'stickman', teinte: 0 }], delai: 4 });
  lea.dire({ t: 'bonjour', version: 'autre', pseudo: 'Léa' });
  await jusqua(() => max.fin && lea.fin, 'la fin');
  assert.equal(max.fin, 'version');
});

test('une manche racontée par deux appareils ne compte qu’une fois', () => {
  const m = (gagnant, cle) => ({ gagnant, kos: [1, 0], ...(cle && { cle }) });
  // Sans clé, une manche a pour identité son rang.
  const connues = manchesDe([m(0), m(1, 'ab')]);
  assert.deepEqual(connues, [m(0, '0'), m(1, 'ab')]);
  assert.deepEqual(manchesDe([m(0, '<b>'), m(1, 12), m(1, ['ab'])]).map((x) => x.cle), ['0', '1', '2']);
  assert.deepEqual(inedites(connues, manchesDe([m(0), m(1, 'ab'), m(0, 'cd'), m(0, 'cd')])), [m(0, 'cd')]);
});

test('les règles reçues sont celles que le jeu propose', () => {
  assert.deepEqual(reglesDe(REGLES_PAR_DEFAUT), REGLES_PAR_DEFAUT);
  assert.deepEqual(reglesDe(null), REGLES_PAR_DEFAUT);
  assert.equal(reglesDe({ gravite: 0.5 }).gravite, 0.5);
  assert.deepEqual(reglesDe(reglesDe({ mode: 'temps', duree: 60, ratio: 9 })), { ...REGLES_PAR_DEFAUT, mode: 'temps', duree: 60 });
});
