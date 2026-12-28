// Le combat en réseau : deux appareils, deux mondes, un seul combat (src/reseau, src/sim/calcul.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENES } from '../src/data/arena.js';
import { arrondir, asin, atan2, calculerExact, cos, estExact, hypot, sin } from '../src/sim/calcul.js';
import { Monde } from '../src/sim/monde.js';
import { intentionsVides } from '../src/sim/intentions.js';
import { coder, decoder, ecrirePaquet, lirePaquet, prolonger, RIEN } from '../src/reseau/paquets.js';
import { Photographe } from '../src/reseau/photo.js';
import { combats, IDS, tirage } from './temoins.js';
import { essayer, participants, RESEAUX } from './reseau.js';

const EMPREINTE_DES_CALCULS = 0xe902502f;
const REGLES = [{ mode: 'vies', vies: 3, jaugeFinale: true }, { mode: 'pv', pv: 150, jaugeFinale: true }, { mode: 'temps', duree: 20, jaugeFinale: true }];

// Les combats témoins, avec les commandes de chaque image : [{ nom, monde, commandes }].
const enregistrer = (choisi) => combats().filter((_, i) => choisi(i)).map(({ nom, jouer }) => {
  const { avancer } = Monde.prototype;
  const commandes = [];
  let monde = null;
  Monde.prototype.avancer = function noter(intentions) {
    monde ??= new Monde(this.arene, this.combattants.map((c) => ({ nom: c.nom, moveset: c.moveset })), this.regles);
    commandes.push(intentions.map((i) => ({ ...i })));
    return avancer.call(this, intentions);
  };
  try {
    jouer();
  } finally {
    Monde.prototype.avancer = avancer;
  }
  return { nom, monde, commandes };
});

test('les calculs exacts sont justes, et partout les mêmes', () => {
  assert.equal(estExact(), false, 'en solo, ce sont les fonctions du navigateur');
  for (const x of [0.3, -1.7, 12.5]) assert.deepEqual([sin(x), cos(x), atan2(x, 2), asin(0.3), hypot(x, 5)], [Math.sin(x), Math.cos(x), Math.atan2(x, 2), Math.asin(0.3), Math.hypot(x, 5)]);
  const vue = new DataView(new ArrayBuffer(8));
  const hasard = tirage(7);
  let empreinte = 0x811c9dc5;
  calculerExact(true);
  try {
    for (const [exacte, dOrdinaire, borne] of [[sin, Math.sin, 40], [cos, Math.cos, 40], [asin, Math.asin, 1], [atan2, Math.atan2, 30], [hypot, Math.hypot, 40]]) {
      for (let i = 0; i < 5000; i += 1) {
        const [x, y] = [(hasard() * 2 - 1) * borne, (hasard() * 2 - 1) * borne];
        const valeur = exacte(x, y);
        assert.ok(Math.abs(valeur - dOrdinaire(x, y)) < 1e-13, `${dOrdinaire.name}(${x}, ${y})`);
        vue.setFloat64(0, valeur);
        for (const mot of [vue.getUint32(0), vue.getUint32(4)]) empreinte = Math.imul(empreinte ^ mot, 0x01000193) >>> 0;
      }
    }
    for (const [y, x] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]]) assert.ok(Math.abs(atan2(y, x) - Math.atan2(y, x)) < 1e-15, `atan2(${y}, ${x})`);
  } finally {
    calculerExact(false);
  }
  // Ce nombre est le même dans tous les moteurs JavaScript. S'il change, deux versions du jeu ne peuvent plus jouer ensemble.
  assert.equal(empreinte, EMPREINTE_DES_CALCULS);
});

test('les données arrondies gardent leur forme', () => {
  const partage = { x: 0.1234567891 };
  const copie = arrondir({ a: partage, b: [partage, -2.00000004, Infinity, null, 'mot', true] });
  assert.deepEqual(copie, { a: { x: 0.123457 }, b: [{ x: 0.123457 }, -2, Infinity, null, 'mot', true] });
  assert.equal(copie.a, copie.b[0]);
});

test('une image de commandes tient en huit octets', () => {
  const tout = { ...intentionsVides(), axeX: -1, axeY: 1, versX: 0.5, versY: -0.25, viseeY: 1, saut: true, bas: true, rapide: true, puissante: true, saisie: true, speciale: true, petitSaut: true, bouclier: true, sprint: true, specialeTenu: true, rapideTenu: true, sautTenu: true, smashAppui: 'gauche', smashTenu: 'bas', projection: 'haut', esquive: 1 };
  const lue = decoder(coder(tout));
  assert.deepEqual({ ...lue, versX: 0.5, versY: -0.25 }, tout);
  assert.ok(Math.abs(lue.versX - 0.5) < 0.005 && Math.abs(lue.versY + 0.25) < 0.005);
  assert.equal(coder(lue), coder(tout), 'ce que l’on reçoit se recopie sans perte');
  // En attendant la suite, ce qui était tenu l'est encore, mais personne n'appuie deux fois.
  const { axeX, bouclier, sautTenu, smashTenu, saut, rapide, smashAppui, projection, esquive } = decoder(prolonger(coder(tout)));
  assert.deepEqual([axeX, bouclier, sautTenu, smashTenu, saut, rapide, smashAppui, projection, esquive], [-1, true, true, 'bas', false, false, null, null, 0]);
  assert.equal(prolonger(RIEN), RIEN);
  // Toutes les commandes des combats témoins passent, au 127ᵉ près.
  for (const { commandes } of enregistrer((i) => i % 13 === 0)) for (const voulues of commandes.flat()) {
    const recues = decoder(coder(voulues));
    for (const [cle, v] of Object.entries(voulues)) assert.ok(typeof v === 'number' ? Math.abs(recues[cle] - v) <= 0.004 : recues[cle] === (v ?? null), `${cle} : ${v} → ${recues[cle]}`);
  }
});

test('un paquet abîmé est ignoré', () => {
  const paquet = { numero: 3, avance: -1.5, image: 70000, recues: 69998, empreinte: [69990, 0xfffffff0], debut: 69997, codes: [RIEN, coder({ ...intentionsVides(), axeX: 1 })] };
  const octets = ecrirePaquet(paquet);
  assert.deepEqual(lirePaquet(octets), paquet);
  assert.deepEqual(lirePaquet(ecrirePaquet({ ...paquet, empreinte: null, codes: [] })), { ...paquet, empreinte: null, codes: [] });
  // Les octets peuvent arriver au milieu d'un tampon plus grand.
  const grand = new Uint8Array(octets.length + 9);
  grand.set(octets, 9);
  assert.deepEqual(lirePaquet(grand.subarray(9)), paquet);
  for (const mauvais of [octets.slice(0, -1), octets.slice(0, 10), new Uint8Array(0), Uint8Array.from([9, ...octets.slice(1)])]) assert.equal(lirePaquet(mauvais), null);
});

test('on revient en arrière sans laisser de trace, dans toutes les situations', () => {
  for (const [n, { nom, monde, commandes }] of enregistrer((i) => i % 4 === 0).entries()) {
    const photographe = new Photographe(monde);
    const hasard = tirage(50 + n);
    const combattants = [...monde.combattants];
    const attendues = []; // une image sur six
    // D'abord d'une traite, puis à nouveau avec des détours : on joue n'importe quoi, et l'on revient.
    const debut = photographe.prendre();
    commandes.forEach((c, i) => {
      if (i % 6 === 0) attendues.push(photographe.empreinte(photographe.prendre()));
      monde.avancer(c);
    });
    photographe.revenir(debut);
    for (let i = 0; i < commandes.length; i += 1) {
      const photo = photographe.prendre();
      if (i % 6 === 0) assert.equal(photographe.empreinte(photo), attendues[i / 6], `${nom}, image ${i}`);
      if (hasard() < 0.08) {
        for (let k = 1 + hasard() * 12; k > 0 && !monde.resultat; k -= 1) monde.avancer(commandes[Math.floor(hasard() * commandes.length)]);
        photographe.revenir(photo);
      }
      monde.avancer(commandes[i]);
    }
    assert.deepEqual(monde.combattants, combattants, 'l’affichage garde les mêmes combattants');
  }
});

test('un combat s’envoie en entier à l’autre appareil, qui le poursuit', () => {
  for (const [n, { nom, monde, commandes }] of enregistrer((i) => i % 5 === 2).entries()) {
    const ici = new Photographe(monde);
    const ailleurs = new Monde(monde.arene, monde.combattants.map((c) => ({ nom: c.nom, moveset: c.moveset })), monde.regles);
    const laBas = new Photographe(ailleurs);
    const depart = Math.floor(commandes.length * (0.2 + 0.1 * (n % 7)));
    commandes.forEach((c, i) => {
      if (i === depart) {
        const texte = ici.ecrire(ici.prendre());
        assert.ok(texte.length < 60000, `${texte.length} caractères`);
        laBas.revenir(laBas.lire(texte));
      }
      if (i >= depart && (i - depart) % 25 === 0) assert.equal(laBas.empreinte(laBas.prendre()), ici.empreinte(ici.prendre()), `${nom}, image ${i}`);
      monde.avancer(c);
      if (i >= depart) ailleurs.avancer(c);
    });
  }
});

for (const [n, [nom, reseau]] of Object.entries(RESEAUX).entries()) test(`les deux appareils voient le même combat (${nom})`, () => {
  for (let k = n; k < 12; k += 4) {
    const { memes, resultat, cotes } = essayer({ ids: [IDS[k % 7], IDS[(k * 3 + 1) % 7]], arene: ARENES[k % 3], regles: REGLES[k % 3], graine: 300 + k * 17, reseau, duree: 1300 });
    assert.ok(memes, `combat ${k}`);
    for (const { session, desaccords, bloquees, rejouees, vrais, montres } of cotes) {
      assert.equal(desaccords, 0);
      assert.deepEqual(session.monde.resultat, resultat);
      assert.ok(Math.abs(session.ecart) < 2.5, `horloges à ${session.ecart} images l’une de l’autre`);
      if (nom === 'Wi-Fi calme') assert.ok(!bloquees && rejouees < 40, `${bloquees} attentes, ${rejouees} images rejouées`);
      // Tout ce qui a eu lieu s'est vu et entendu, à peu près au bon moment, et presque rien en double.
      const reste = [...montres];
      for (const [image, type, id] of vrais) {
        const i = reste.findIndex(([quand, t, qui]) => t === type && qui === id && Math.abs(quand - image) <= 8);
        assert.ok(i >= 0, `${type} de l’image ${image} jamais montré`);
        reste.splice(i, 1);
      }
      assert.ok(reste.length <= rejouees * 0.04, `${reste.length} évènements montrés à tort sur ${vrais.length}, ${rejouees} images rejouées`);
    }
  }
  assert.equal(estExact(), false, 'le reste du jeu garde ses calculs');
});

test('si les deux mondes diffèrent, l’invité reprend celui de l’hôte', () => {
  let accident = false;
  const { memes, cotes } = essayer({
    ids: ['hawking', 'epeiste'], arene: ARENES[0], regles: REGLES[0], graine: 41, reseau: RESEAUX['Wi-Fi chargé'],
    accident: (deux, maintenant) => {
      deux[1].surDesaccord = () => { deux[1].session.adopter(JSON.parse(JSON.stringify(deux[0].session.etat))); };
      if (accident || maintenant < 6000) return;
      accident = true;
      deux[1].monde.combattants[0].pourcentage += 7;
    },
  });
  assert.ok(accident && cotes[1].desaccords > 0, 'le désaccord a été vu');
  assert.ok(cotes[1].desaccords < 4, `${cotes[1].desaccords} désaccords`);
  assert.ok(memes, 'et réparé');
});

test('un silence arrête le combat, le retour de l’autre le relance', () => {
  const [moi, lui] = essayer({ ids: ['boxeur', 'tesla'], arene: ARENES[1], regles: REGLES[0], graine: 5, reseau: { trajet: 5, gigue: 5, perte: 0, depart: 0 }, duree: 200 }).cotes.map((c) => c.session);
  const { image } = moi;
  for (let i = 0; i < 100 && !moi.bloquee; i += 1) moi.avancer(intentionsVides());
  assert.ok(moi.bloquee && moi.image - image < 20, 'sans nouvelles, on ne va pas loin');
  lui.accuse = Math.min(lui.accuse, lui.image - 40); // il répète tout ce dont il n'est pas sûr
  let octets = null;
  Object.assign(lui, { envoyer: (o) => { octets = o; } });
  while (!lui.bloquee) lui.avancer(intentionsVides());
  lui.emettre();
  assert.ok(moi.recevoir(octets));
  moi.rattraper();
  assert.ok(!moi.bloquee && moi.sures > image);
  assert.equal(moi.recevoir(octets.slice(0, 11)), false);
  assert.deepEqual(participants(['boxeur']).map((p) => p.nom), ['Joueur 1']);
});
