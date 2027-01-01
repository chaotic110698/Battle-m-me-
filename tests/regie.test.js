// Un tournoi en réseau, sans écran : la régie (src/multi/regie.js) distribue les matchs aux postes (poste.js), qui
// disparaissent, reviennent, se relisent ou s'en vont. Le serveur est le vrai, joué en mémoire (tests/serveur.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ajouter } from '../src/multi/feuille.js';
import { Poste } from '../src/multi/poste.js';
import { ICI, Regie, reseauDe } from '../src/multi/regie.js';
import { FORMULES, annuler, creer, declarerForfait, joueursDe, podium, prets, relire, termine, trouver, vainqueur } from '../src/multi/tournoi.js';
import { REGLES_PAR_DEFAUT } from '../src/data/regles.js';
import { Ligne, nouvelleCle } from '../src/reseau/ligne.js';
import { FauxServeur } from './serveur.js';
import { tirage } from './temoins.js';

const attendre = (ms) => new Promise((fin) => { setTimeout(fin, ms); });
async function jusqua(condition, quoi, ms = 4000) {
  for (const fin = Date.now() + ms; Date.now() < fin; await attendre(2)) if (condition()) return;
  assert.fail(`toujours pas : ${quoi}`);
}
// Assez pour que tout ce qui est en route soit arrivé, et que chacun y ait répondu.
const calme = async () => { for (let i = 0; i < 40; i += 1) await new Promise(setImmediate); };

const pseudos = (n) => Array.from({ length: n }, (_, i) => `J${i}`);
const donnees = (n, reglages = {}, hasard = tirage(n * 7 + 1)) => ({
  tournoi: creer({ pseudos: pseudos(n), ...reglages }, hasard), regles: REGLES_PAR_DEFAUT, arene: 'hasard', combattants: pseudos(n).map(() => null), reseau: reseauDe(),
});

// Tout ce qu'il faut pour un essai ; rien ne reste ouvert après lui.
function scene(t) {
  const serveur = new FauxServeur();
  const aFermer = [];
  t.after(() => aFermer.forEach((fermer) => fermer()));
  const options = { Prise: serveur.Prise };
  return {
    serveur,
    regie(actuel) {
      const regie = new Regie({ adresse: 'ws://ici', actuel, options, surChangement: (quoi, ordres) => regie?.journal.push([quoi, ordres]) });
      regie.journal = [];
      aFermer.push(() => regie.suspendre());
      return regie;
    },
    // Un appareil prêté. `jouer(ordre, dire)` : comment il joue ses matchs ; sans elle, il les laisse en attente.
    poste({ regie, cle = nouvelleCle(), salon = regie.ligne.salon, places = 1, jouer = null }) {
      const appareil = { cle, salon, changements: [], fini: false };
      appareil.poste = new Poste({
        places: () => places,
        transmettre: (etat) => appareil.ligne.dire({ a: 0, m: JSON.parse(JSON.stringify(etat)) }),
        surChangement: (quoi) => {
          appareil.changements.push(quoi);
          if (quoi === 'ordre') jouer?.(appareil.poste);
        },
      });
      appareil.ligne = new Ligne({
        adresse: 'ws://ici', role: 'invite', cle, salon, ...options,
        surEtat: (etat) => { if (etat === 'ouverte') appareil.poste.dire(true); },
        surMessage: ({ t: quoi, m }) => {
          if (m?.t === 'poste') appareil.poste.recevoir(m);
          else if (m?.t === 'fin') appareil.fini = true;
          else if (quoi === 'hote') appareil.poste.dire(true);
        },
      });
      appareil.fermer = () => appareil.ligne.fermer();
      appareil.couper = () => appareil.ligne.prise.onclose({ code: 1006 }); // sa connexion tombe
      aFermer.push(appareil.fermer);
      return appareil;
    },
  };
}
const ouverte = (regie) => jusqua(() => regie.ligne.ouverte, 'le tournoi est ouvert');

// Une manche vient de se jouer sur ce poste. `cle` : voir feuille.js.
const manche = ({ ordre: { match } }, gagnant, kos = [2, 1], cle = undefined) => ajouter(match, { resultat: { gagnant }, combattants: kos.map((n) => ({ kos: n })) }, cle);

const force = (nom) => Number(nom.slice(1)); // J0 bat tout le monde
const gagnantDe = ({ match: { joueurs: [a, b] } }) => (force(a.nom) < force(b.nom) ? 0 : 1);
// Joue tout le match, manche après manche, puis libère le poste. Deux postes d'un même match voient les mêmes manches, mais
// l'un peut être bien plus lent que l'autre.
async function jouerTout(poste, lenteur = 0) {
  const { ordre } = poste;
  const patienter = async () => { for (let i = 0; i <= lenteur; i += 1) await new Promise(setImmediate); };
  poste.signaler({ etape: 'appel' });
  await patienter();
  while (poste.ordre === ordre && !poste.fini) {
    const cle = `${ordre.match.manches.length}`; // la même pour les deux postes, dès le début du combat
    await patienter();
    if (poste.ordre !== ordre) break;
    ordre.match.joueurs.forEach((j, i) => { j.combattant = ['boxeur', i]; });
    manche(poste, gagnantDe(ordre), [2, 1], cle); // l'autre poste l'a peut-être déjà annoncée
    poste.signaler({ etape: 'resultats' });
  }
  await patienter();
  if (poste.ordre === ordre) poste.rendre();
}

test('un tournoi entier : chaque match se joue une fois, personne n’est attendu à deux endroits', async (t) => {
  const flottes = { 'un poste à deux': [2], 'deux téléphones': [1, 1], mélangés: [1, 2, 1], nombreux: [1, 1, 1, 2, 2, 1, 1] };
  for (const [nom, flotte] of Object.entries(flottes)) for (const formule of Object.keys(FORMULES)) for (const n of [3, 7, 16]) {
    const { regie: ouvrir, poste } = scene(t);
    const actuel = donnees(n, { formule, manches: 1 + (n % 2) });
    const regie = ouvrir(actuel);
    await ouverte(regie);
    const appareils = flotte.map((places) => poste({ regie, places, jouer: jouerTout }));
    const joues = new Set();
    let enMemeTemps = 0;
    regie.surChangement = (quoi, ordres) => {
      const occupes = regie.ordres.flatMap((o) => o.joueurs);
      assert.equal(new Set(occupes).size, occupes.length, 'attendu à deux endroits');
      const pris = regie.ordres.flatMap((o) => o.postes);
      assert.equal(new Set(pris).size, pris.length, 'deux matchs sur un poste');
      enMemeTemps = Math.max(enMemeTemps, regie.ordres.length);
      if (quoi !== 'envoi') return;
      for (const { match } of ordres) {
        assert.ok(!joues.has(match), `${match} est envoyé deux fois`);
        joues.add(match);
      }
    };
    await jusqua(() => termine(actuel.tournoi), `${nom}, ${formule}, ${n} joueurs`, 20000);
    assert.equal(joues.size, actuel.tournoi.matchs.length);
    assert.equal(podium(actuel.tournoi)[0], 0, 'le plus fort gagne');
    if (n === 16) assert.equal(enMemeTemps > 1, flotte.length > 2, `${nom} : ${enMemeTemps} matchs à la fois`);
    await jusqua(() => appareils.every((a) => a.poste.champion === 'J0' && !a.poste.ordre), 'les postes connaissent le champion, et sont libres');
    assert.deepEqual(actuel.combattants.filter(Boolean).length, n, 'on se souvient du combattant de chacun');
  }
});

test('un code fait entrer, et chaque poste reçoit un numéro qui ne bouge plus', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(4));
  regie.reseau.auto = false;
  await ouverte(regie);
  regie.battre();
  await jusqua(() => regie.code, 'un code');
  assert.match(regie.code.code, /^[A-Z0-9]{4}$/);
  const [a, b, c] = [poste({ regie }), poste({ regie }), poste({ regie })];
  await jusqua(() => regie.liste.length === 3 && c.poste.nom, 'trois postes');
  assert.deepEqual([a, b, c].map((x) => x.poste.nom).sort(), ['Poste 1', 'Poste 2', 'Poste 3']);
  const avant = a.poste.nom;
  a.couper(); // il revient tout seul
  await jusqua(() => regie.liste.some((p) => !p.la), 'son absence se voit');
  await jusqua(() => regie.liste.every((p) => p.la), 'il est revenu');
  assert.equal(a.poste.nom, avant);
  b.ligne.dire({ a: 0, m: { t: 'adieu' } });
  b.fermer();
  await jusqua(() => regie.liste.length === 2, 'il est parti pour de bon');
  const d = poste({ regie });
  await jusqua(() => d.poste.nom, 'un autre arrive');
  assert.equal(d.poste.nom, b.poste.nom, 'il prend le numéro libre');
});

test('où jouer : à deux sur un poste, sinon chacun le sien, et l’appareil du tournoi en dernier', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(8));
  regie.reseau.auto = false;
  await ouverte(regie);
  let ici = 2;
  const etat = () => ({ t: 'etat', places: ici, numero: null });
  regie.servir(() => {});
  const rang = () => regie.places().map((postes) => postes.map((p) => p.id === ICI ? ICI : p.etat.places).join('+'));
  regie.apprendre(regie.postes.get(ICI), { ...etat(), manches: [], combattants: [null, null] });
  assert.deepEqual(rang(), [], 'il ne fait que montrer le tableau');
  assert.deepEqual(regie.places(true).map((p) => p.length), [1], 'sauf si on le lui demande');
  regie.reseau.ici = true;
  assert.deepEqual(rang(), [ICI]);
  poste({ regie });
  await jusqua(() => regie.liste.length === 2, 'un téléphone');
  assert.deepEqual(rang(), [ICI, `1+${ICI}`]);
  poste({ regie });
  await jusqua(() => regie.liste.length === 3, 'deux téléphones');
  assert.deepEqual(rang(), ['1+1', ICI, `1+${ICI}`]);
  poste({ regie, places: 2 });
  await jusqua(() => regie.liste.length === 4, 'un ordinateur');
  assert.deepEqual(rang(), ['2', '1+1', ICI, `1+${ICI}`]);
  ici = 1;
  regie.apprendre(regie.postes.get(ICI), { ...etat(), manches: [], combattants: [null, null] });
  assert.deepEqual(rang(), ['2', '1+1', `1+${ICI}`]);
  assert.deepEqual(regie.places().map((postes) => regie.lieu(postes.map((p) => p.id))), ['Poste 3', 'Postes 1 et 2', 'Poste 1 et cet appareil']);
  assert.deepEqual([regie.lieu([ICI]), regie.lieu([ICI], 'ici')], ['Cet appareil', 'Ici']);
});

test('cet appareil peut suffire, et jouer comme n’importe quel poste', async (t) => {
  const { regie: ouvrir } = scene(t);
  const actuel = donnees(5, { formule: 'poules' });
  actuel.reseau.ici = true;
  const regie = ouvrir(actuel);
  const poste = new Poste({
    places: () => 2,
    transmettre: (etat) => queueMicrotask(() => regie.ecouter(regie.postes.get(ICI), etat)),
    surChangement: (quoi) => { if (quoi === 'ordre') jouerTout(poste); },
  });
  regie.servir((message) => queueMicrotask(() => poste.recevoir(message)));
  poste.dire();
  await jusqua(() => termine(actuel.tournoi), 'tout est joué');
  assert.equal(podium(actuel.tournoi)[0], 0);
  assert.equal(poste.nom, 'Cet appareil');
});

test('une coupure en plein match : rien n’est perdu, rien n’est compté deux fois', async (t) => {
  const { serveur, regie: ouvrir, poste } = scene(t);
  const actuel = donnees(3, { manches: 3 });
  const regie = ouvrir(actuel);
  await ouverte(regie);
  const a = poste({ regie, places: 2 });
  await jusqua(() => a.poste.ordre, 'un match arrive');
  const { ordre } = a.poste;
  const [{ match: id }] = regie.ordres;
  const gagner = () => { manche(a.poste, 1, [0, 3]); a.poste.signaler(); };
  gagner();
  await jusqua(() => trouver(actuel.tournoi, id).manches.length === 1, 'une manche notée');
  serveur.ouvert = false;
  a.couper();
  await jusqua(() => regie.liste.some((p) => !p.la), 'on ne l’entend plus');
  assert.ok(regie.ordreDu(id), 'il garde son match');
  gagner();
  a.poste.dire(true);
  serveur.ouvert = true;
  await jusqua(() => regie.liste[0].la, 'il revient');
  a.poste.dire(true);
  await jusqua(() => trouver(actuel.tournoi, id).manches.length === 2, 'la manche jouée pendant la coupure compte');
  a.poste.dire(true);
  await calme();
  assert.equal(trouver(actuel.tournoi, id).manches.length, 2);
  assert.equal(a.poste.ordre, ordre, 'et il joue toujours le même match');
});

test('la page d’un poste se relit : il retrouve son match, avec les manches déjà jouées', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const actuel = donnees(4, { manches: 2 });
  const regie = ouvrir(actuel);
  await ouverte(regie);
  const avant = poste({ regie, places: 2 });
  await jusqua(() => avant.poste.ordre, 'un match arrive');
  manche(avant.poste, 0, [3, 2]);
  avant.poste.signaler();
  await jusqua(() => regie.actuel.tournoi.matchs.some((m) => m.manches.length), 'une manche notée');
  avant.fermer();
  const apres = poste({ regie, places: 2, cle: avant.cle });
  await jusqua(() => apres.poste.ordre, 'son match revient');
  assert.equal(apres.poste.ordre.numero, avant.poste.ordre.numero);
  assert.deepEqual(apres.poste.ordre.match, avant.poste.ordre.match);
  assert.equal(apres.poste.nom, avant.poste.nom);
});

test('la page du tournoi se relit : les postes reviennent, et ce qu’ils ont joué entre-temps compte', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const avant = ouvrir(donnees(6, { manches: 1 }));
  await ouverte(avant);
  const [a, b] = [poste({ regie: avant, places: 2 }), poste({ regie: avant, places: 2 })];
  await jusqua(() => a.poste.ordre && b.poste.ordre, 'deux matchs');
  const noms = [a.poste.nom, b.poste.nom];
  const garde = JSON.parse(JSON.stringify(avant.actuel));
  avant.suspendre();
  await calme();
  manche(a.poste, 0, [3, 0]);
  a.poste.signaler({ etape: 'resultats' });
  const actuel = { ...garde, tournoi: relire(garde.tournoi), reseau: reseauDe(garde.reseau) };
  const apres = ouvrir(actuel);
  await jusqua(() => apres.liste.length === 2 && a.poste.nom && b.poste.nom, 'ils sont revenus, et savent leur nom');
  await jusqua(() => vainqueur(actuel.tournoi, trouver(actuel.tournoi, garde.reseau.ordres.find((o) => o.numero === a.poste.ordre.numero).match)) === 0, 'le match joué compte');
  assert.deepEqual([a.poste.nom, b.poste.nom], noms);
  assert.equal(apres.ordres.length, 1, 'l’autre se joue toujours au même endroit');
  assert.equal(apres.ordres[0].numero, b.poste.ordre.numero);
  a.poste.rendre();
  await jusqua(() => a.poste.ordre && apres.ordres.length === 2, 'le premier reçoit le match suivant');
});

test('le tournoi se rouvre, et un poste ne revient pas : son match repart ailleurs', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const avant = ouvrir(donnees(4));
  await ouverte(avant);
  const parti = poste({ regie: avant, places: 2 });
  await jusqua(() => parti.poste.ordre, 'un match');
  const garde = JSON.parse(JSON.stringify(avant.actuel));
  parti.fermer();
  avant.suspendre();
  await calme();
  const apres = ouvrir({ ...garde, reseau: reseauDe(garde.reseau) });
  await ouverte(apres);
  const autre = poste({ regie: apres, places: 2 });
  await jusqua(() => autre.poste.ordre, 'il reçoit un autre match');
  const [attendu] = garde.reseau.ordres;
  assert.ok(apres.ordreDu(attendu.match), 'on lui laisse le temps de revenir');
  for (let s = 0; s < 21; s += 1) apres.battre();
  assert.equal(apres.ordreDu(attendu.match), undefined);
  manche(autre.poste, 0, [1, 0]);
  autre.poste.signaler();
  autre.poste.rendre();
  await jusqua(() => apres.ordreDu(attendu.match), 'il repart');
  await jusqua(() => autre.poste.ordre?.numero === apres.ordreDu(attendu.match).numero, 'sur le poste présent');
});

test('rappeler un match : le poste l’apprend, et le match attend qu’on le renvoie', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(4));
  await ouverte(regie);
  const a = poste({ regie, places: 2 });
  await jusqua(() => a.poste.ordre, 'un match');
  const [{ match: id }] = regie.ordres;
  regie.rappeler(id);
  await jusqua(() => a.changements.includes('retire'), 'le poste le sait');
  await jusqua(() => a.poste.ordre, 'l’autre match part');
  assert.notEqual(regie.ordres[0].match, id);
  manche(a.poste, 0, [1, 0]);
  a.poste.signaler();
  a.poste.rendre();
  await calme();
  assert.equal(a.poste.ordre, null, 'le match rappelé ne repart pas tout seul');
  assert.deepEqual(regie.reseau.reportes, [id]);
  regie.envoyer(id, regie.places()[0]);
  await jusqua(() => a.poste.ordre, 'on le renvoie');
  assert.equal(regie.ordreDu(id).numero, a.poste.ordre.numero);
  assert.deepEqual(regie.reseau.reportes, []);
  regie.envoyer(id, [regie.liste[0]]);
  assert.equal(regie.ordres.length, 1, 'un match déjà parti ne part pas deux fois');
});

test('un poste reporte son match, ou s’en va', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(8));
  await ouverte(regie);
  const a = poste({ regie, places: 2 });
  await jusqua(() => a.poste.ordre, 'un match');
  const [{ match: premier }] = regie.ordres;
  a.poste.rendre(true);
  await jusqua(() => a.poste.ordre && regie.ordres[0].match !== premier, 'il passe au suivant');
  assert.deepEqual(regie.reseau.reportes, [premier]);
  assert.ok(!a.changements.includes('retire'), 'c’est lui qui l’a voulu');
  const [{ match: second }] = regie.ordres;
  a.ligne.dire({ a: 0, m: { t: 'adieu' } });
  a.fermer();
  await jusqua(() => !regie.liste.length, 'il est parti');
  assert.equal(regie.ordres.length, 0);
  const b = poste({ regie, places: 2 });
  await jusqua(() => b.poste.ordre, 'un autre poste');
  assert.equal(regie.ordres[0].match, second, 'le match du poste parti repart tout seul');
});

test('un forfait en plein match : il s’arrête, et la suite arrive', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(4));
  await ouverte(regie);
  const a = poste({ regie, places: 2 });
  await jusqua(() => a.poste.ordre, 'un match');
  const [{ match: id, joueurs: [joueur] }] = regie.ordres;
  declarerForfait(regie.actuel.tournoi, joueur);
  regie.verifier();
  await jusqua(() => a.changements.includes('retire'), 'le poste s’arrête');
  await jusqua(() => a.poste.ordre && regie.ordres[0].match !== id, 'l’autre match part');
});

test('un match fini reste affiché ; le suivant attend que ses joueurs aient lâché l’écran', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(4));
  await ouverte(regie);
  const a = poste({ regie, places: 2 });
  await jusqua(() => a.poste.ordre, 'un match');
  const { ordre } = a.poste;
  manche(a.poste, 1, [0, 2]);
  a.poste.signaler({ etape: 'resultats' });
  await jusqua(() => regie.ordres.length === 0, 'le match est noté');
  await calme();
  assert.equal(a.poste.ordre, ordre);
  assert.ok(!a.changements.includes('retire'));
  assert.equal(prets(regie.actuel.tournoi).length, 1);
  a.poste.rendre();
  await jusqua(() => a.poste.ordre && a.poste.ordre !== ordre, 'le suivant arrive');
});

test('un résultat corrigé pendant que ses joueurs le lisent encore : leur poste se libère quand même', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const actuel = donnees(4);
  const regie = ouvrir(actuel);
  await ouverte(regie);
  const a = poste({ regie, places: 2 });
  await jusqua(() => a.poste.ordre, 'un match');
  const [{ match: id }] = regie.ordres;
  const { ordre } = a.poste;
  manche(a.poste, 0);
  a.poste.signaler({ etape: 'resultats' });
  await jusqua(() => !regie.ordres.length, 'le match est noté');
  await calme();
  actuel.reseau.reportes.push(id);
  annuler(actuel.tournoi, id);
  regie.suivre(actuel);
  await calme();
  assert.equal(a.poste.ordre, ordre, 'ils lisent toujours');
  assert.deepEqual(trouver(actuel.tournoi, id).manches, [], 'le poste ne le raconte pas à nouveau');
  a.poste.rendre();
  await jusqua(() => a.poste.ordre && a.poste.ordre !== ordre, 'le match suivant');
  assert.notEqual(regie.ordres[0].match, id);
});

test('chacun son écran : le premier poste ouvre une partie, le second apprend laquelle', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(4, { manches: 3 }));
  await ouverte(regie);
  const deux = [poste({ regie }), poste({ regie })];
  await jusqua(() => deux.every((x) => x.poste.ordre), 'un match pour deux postes');
  const [a, b] = deux.sort((x, y) => x.poste.ordre.cote - y.poste.ordre.cote).map((x) => x.poste);
  assert.deepEqual([a.ordre.cote, b.ordre.cote], [0, 1]);
  assert.deepEqual([a.ordre.ou, b.ordre.ou], [b.nom, a.nom]);
  assert.equal(b.ordre.salon, null);
  const [salon, autre] = ['a', 'b'].map((c) => c.repeat(24));
  a.signaler({ salon });
  await jusqua(() => b.ordre.salon === salon, 'le second sait où aller');
  a.signaler({ salon: autre }); // la page du premier s'est relue : une autre partie
  await jusqua(() => b.ordre.salon === autre, 'et le réapprend');
  assert.equal(a.ordre.salon, null);
  // Une manche racontée deux fois ne compte qu'une fois, qu'ils parlent ensemble ou non.
  for (const p of [b, a]) manche(p, 0, [2, 0]);
  b.signaler();
  a.signaler();
  await calme();
  const { tournoi } = regie.actuel;
  const [match] = tournoi.matchs.filter((m) => m.manches.length);
  assert.equal(match.manches.length, 1);
  // Le second n'a pas vu finir la manche suivante : il l'apprend.
  manche(a, 1, [0, 2]);
  a.signaler();
  await jusqua(() => b.ordre.match.manches.length === 2, 'les deux postes comptent pareil');
  assert.deepEqual(b.ordre.match.manches, match.manches);
});

test('chacun son écran : l’un voit la fin d’un combat bien après l’autre, et personne ne lui reprend le match', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(4, { manches: 2 }));
  await ouverte(regie);
  const deux = [poste({ regie }), poste({ regie })];
  await jusqua(() => deux.every((x) => x.poste.ordre), 'un match pour deux postes');
  const [vite, tard] = deux.map((x) => x.poste);
  const { ordre } = tard;
  const match = trouver(regie.actuel.tournoi, regie.ordres[0].match);
  for (const [i, cle] of ['a1', 'b2'].entries()) {
    for (const p of [vite, tard]) p.signaler({ etape: 'combat' });
    await calme();
    for (const p of [vite, tard]) {
      manche(p, 0, [1, 0], cle);
      p.signaler({ etape: 'resultats' });
      await calme(); // le résultat a fait tout le tour : la régie, puis l'autre poste
      assert.equal(match.manches.length, i + 1, 'une manche ne compte qu’une fois');
      assert.equal(tard.ordre, ordre, 'il joue encore');
      assert.equal(tard.ordre.match.manches.length, i + 1, 'et sait où en est le match');
    }
  }
  assert.ok(!deux.some((x) => x.changements.includes('retire')));
  assert.deepEqual([vite.fini, tard.fini, regie.ordreDu(match.id)], [true, true, undefined]);
  vite.rendre();
  await calme();
  assert.deepEqual([vite.ordre, tard.ordre], [null, ordre], 'chacun quitte les résultats quand il veut');
  tard.rendre();
  await jusqua(() => vite.ordre && tard.ordre, 'le match suivant');
  assert.notEqual(tard.ordre.numero, ordre.numero);
});

test('un match se finit pendant que la page d’un des deux postes se relit : elle revient libre', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(3));
  await ouverte(regie);
  const [reste, part] = [poste({ regie }), poste({ regie })];
  await jusqua(() => reste.poste.ordre && part.poste.ordre, 'un match pour deux postes');
  for (const x of [reste, part]) x.poste.signaler({ etape: 'combat' });
  await calme();
  part.fermer();
  manche(reste.poste, 1);
  reste.poste.signaler({ etape: 'resultats' });
  await calme();
  const { nom } = part.poste;
  const revenu = poste({ regie, cle: part.cle });
  await jusqua(() => revenu.poste.nom, 'elle est revenue');
  await calme();
  assert.deepEqual([revenu.poste.nom, revenu.poste.ordre, revenu.changements.includes('ordre')], [nom, null, false]);
  assert.ok(reste.poste.ordre, 'l’autre lit encore les résultats');
});

test('un poste qui se tait ne reçoit plus rien, puis on l’oublie ; celui qui joue garde son match', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(3));
  await ouverte(regie);
  const joue = poste({ regie, places: 2 });
  await jusqua(() => joue.poste.ordre, 'un match');
  const attend = poste({ regie, places: 2 });
  await jusqua(() => regie.liste.length === 2 && attend.poste.nom, 'un second poste, qui sait son nom');
  const [un, deux] = [joue, attend].map((x) => [...regie.postes.values()].find((p) => regie.nom(p) === x.poste.nom));
  const vieillir = (ms) => { for (const p of [un, deux]) p.entendu -= ms; };
  vieillir(16000);
  regie.battre();
  assert.deepEqual([un.la, deux.la], [false, false]);
  assert.equal(regie.liste.length, 2);
  vieillir(60000);
  regie.battre();
  assert.deepEqual(regie.liste, [un], 'celui qui ne jouait pas est oublié');
  assert.equal(regie.ordres.length, 1);
  for (const x of [joue, attend]) x.poste.dire(true);
  await jusqua(() => regie.liste.filter((p) => p.la).length === 2, 'ils se remettent à parler');
});

test('une autre version du jeu n’est pas un poste, et n’importe quoi ne casse rien', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(4, { manches: 2 }));
  await ouverte(regie);
  const intrus = poste({ regie });
  intrus.poste.dire = () => {};
  await jusqua(() => intrus.ligne.ouverte, 'il est entré');
  for (const m of [null, 3, 'etat', [], {}, { t: 'etat' }, { t: 'etat', version: 'autre', places: 2 }, { t: 'poste' }]) intrus.ligne.dire({ a: 0, m });
  await calme();
  assert.equal(regie.liste.length, 0);
  assert.equal(regie.ordres.length, 0);
  const a = poste({ regie, places: 2 });
  await jusqua(() => a.poste.ordre, 'un vrai poste');
  const { version, numero } = a.poste.etat;
  for (const manches of [null, 'x', [null], [{ gagnant: 4, kos: [0, 0] }], [{ gagnant: 0, kos: [-1, 0] }], [{ gagnant: 0 }]]) {
    a.ligne.dire({ a: 0, m: { t: 'etat', version, numero, places: 9, manches, combattants: 'x', salon: '<b>', etape: 'danse' } });
  }
  await calme();
  assert.equal(regie.liste[0].etat.salon, null);
  assert.equal(regie.liste[0].etat.places, 1);
  assert.ok(regie.actuel.tournoi.matchs.every((m) => !m.manches.length));
  assert.equal(joueursDe(regie.actuel.tournoi, trouver(regie.actuel.tournoi, regie.ordres[0].match)).length, 2);
  // Et dans l'autre sens.
  for (const ordre of [null, 7, {}, { numero: 'x' }, { numero: 9, joueurs: 3, regles: 'x', manches: {}, arene: '…', cote: 5, nom: '<img>' }]) a.poste.recevoir({ nom: {}, suivants: 'x', champion: 4, ordre });
  assert.ok(!/[<>]/.test(a.poste.ordre?.match.nom ?? ''));
});

test('fermer le tournoi libère les postes', async (t) => {
  const { regie: ouvrir, poste } = scene(t);
  const regie = ouvrir(donnees(4));
  await ouverte(regie);
  const a = poste({ regie, places: 2 });
  await jusqua(() => a.poste.ordre, 'un match');
  regie.fermer();
  await jusqua(() => a.fini, 'il l’apprend');
  assert.deepEqual(regie.reseau.ordres, []);
});

test('coupures, pages relues, rappels et départs dans le désordre : le tournoi va au bout, sans une manche de trop', async (t) => {
  for (let graine = 1; graine <= 14; graine += 1) {
    const { regie: ouvrir, poste } = scene(t);
    const hasard = tirage(graine * 97);
    const parmi = (liste) => liste[Math.floor(hasard() * liste.length)];
    const requises = 1 + (graine % 3);
    let actuel = donnees(5 + (graine % 4), { formule: parmi(Object.keys(FORMULES)), manches: requises }, hasard);
    let regie = ouvrir(actuel);
    await ouverte(regie);
    const jouer = (p) => jouerTout(p, Math.floor(hasard() * 20));
    const appareils = [2, 1, 1].map((places) => poste({ regie, places, jouer }));
    const ALEAS = {
      couper: () => parmi(appareils).ligne.prise?.onclose?.({ code: 1006 }),
      couperTout: () => regie.ligne.prise?.onclose?.({ code: 1006 }),
      relire() {
        const i = Math.floor(hasard() * appareils.length);
        appareils[i].fermer();
        appareils[i] = poste({ regie, cle: appareils[i].cle, places: 1 + (i === 0), jouer });
      },
      relireTout() {
        const garde = JSON.parse(JSON.stringify(regie.actuel));
        regie.suspendre();
        actuel = { ...garde, tournoi: relire(garde.tournoi), reseau: reseauDe(garde.reseau) };
        regie = ouvrir(actuel);
      },
      rappeler() {
        const ordre = parmi(regie.ordres);
        if (ordre) regie.rappeler(ordre.match);
      },
      renvoyer() {
        const [id] = regie.reseau.reportes;
        const postes = regie.places()[0];
        if (id && postes) regie.envoyer(id, postes);
      },
      partir() {
        const i = Math.floor(hasard() * appareils.length);
        appareils[i].ligne.dire({ a: 0, m: { t: 'adieu' } });
        appareils[i].fermer();
        appareils[i] = poste({ regie, places: 1 + (i === 0), jouer });
      },
    };
    const journal = [];
    for (let k = 0; k < 22 && !termine(actuel.tournoi); k += 1) {
      const quoi = parmi(Object.keys(ALEAS));
      journal.push(quoi);
      ALEAS[quoi]();
      const postes = regie.ordres.flatMap((o) => o.postes);
      assert.equal(new Set(postes).size, postes.length, 'deux matchs sur un poste');
      await attendre(hasard() * 12);
    }
    // Le calme revient. Qui gère le tournoi renvoie les matchs mis de côté, et rappelle ceux des postes qui ne répondent plus.
    for (let k = 0; !termine(actuel.tournoi); k += 1) {
      assert.ok(k < 400, `graine ${graine} : bloqué après ${journal.join(', ')}`);
      if (k % 10 === 9) regie.battre();
      if (k % 100 === 99) for (const { match, postes } of regie.ordres) if (!postes.every((id) => regie.postes.get(id)?.la)) regie.rappeler(match);
      ALEAS.renvoyer();
      await attendre(4);
    }
    for (const match of actuel.tournoi.matchs) {
      const gagnees = [0, 1].map((cote) => match.manches.filter((m) => m.gagnant === cote).length);
      assert.deepEqual([Math.max(...gagnees), Math.min(...gagnees)], [requises, 0], `graine ${graine} : ${match.id} compte des manches de trop`);
    }
    assert.equal(podium(actuel.tournoi)[0], 0);
    await jusqua(() => appareils.every(({ poste: p }) => p.champion === 'J0' && !p.ordre), `graine ${graine} : tous libres à la fin`);
    regie.suspendre();
    appareils.forEach((a) => a.fermer());
  }
});
