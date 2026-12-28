// Deux appareils se trouvent par un code, se parlent par le serveur puis en direct, et survivent aux coupures
// (src/reseau/ligne.js, courrier.js, lien.js, salon.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Courrier } from '../src/reseau/courrier.js';
import { Salon } from '../src/reseau/salon.js';
import { FauxServeur } from './serveur.js';
import { tirage } from './temoins.js';

const attendre = (ms) => new Promise((fin) => { setTimeout(fin, ms); });
async function jusqua(condition, quoi, ms = 4000) {
  for (const fin = Date.now() + ms; Date.now() < fin; await attendre(5)) if (condition()) return;
  assert.fail(`toujours pas : ${quoi}`);
}

// Un faux WebRTC : deux connexions qui se sont échangé leurs descriptions voient leurs canaux s'ouvrir, sauf si le réseau
// du lieu l'empêche (`FauxRtc.possible`). `couper()` : plus rien ne passe, sans que personne ne soit prévenu.
class FauxRtc {
  static possible = true;
  static toutes = [];
  constructor() {
    Object.assign(this, { numero: FauxRtc.toutes.push(this), canaux: new Map(), connectionState: 'new', localDescription: null, remoteDescription: null, coupee: false });
  }

  createDataChannel(nom, { id }) {
    const canal = { nom, readyState: 'connecting', bufferedAmount: 0, close: () => {} };
    canal.send = (contenu) => {
      const copie = typeof contenu === 'string' ? contenu : new Uint8Array(contenu).slice().buffer;
      setImmediate(() => { if (!this.coupee && !this.pair.coupee) this.pair.canaux.get(id).onmessage?.({ data: copie }); });
    };
    this.canaux.set(id, canal);
    return canal;
  }

  async setLocalDescription() {
    this.localDescription = { type: this.remoteDescription ? 'answer' : 'offer', sdp: String(this.numero) };
    setImmediate(() => this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate: `chemin ${this.numero}` }) } }));
  }

  async setRemoteDescription(description) {
    this.remoteDescription = description;
    this.pair = FauxRtc.toutes[Number(description.sdp) - 1];
    if (description.type !== 'answer' || !FauxRtc.possible) return;
    setImmediate(() => {
      for (const pc of [this, this.pair]) for (const canal of pc.canaux.values()) canal.readyState = 'open';
      for (const pc of [this, this.pair]) for (const canal of pc.canaux.values()) canal.onopen?.();
    });
  }

  async addIceCandidate(chemin) {
    assert.ok(this.remoteDescription, 'un chemin ne se propose pas avant la description');
    assert.match(chemin.candidate, /^chemin/);
  }

  close() { this.connectionState = 'closed'; }
}

// Un appareil et tout ce qui lui arrive.
function appareil(serveur, options) {
  const journal = [];
  const noter = (quoi) => (...reste) => journal.push([quoi, ...reste]);
  const { Prise } = serveur;
  let prise = null;
  const salon = new Salon({
    adresse: 'ws://ici', ...options,
    options: { ligne: { Prise: function Suivie(adresse) { prise = new Prise(adresse); return prise; } }, lien: { Rtc: options.Rtc } },
    surCode: noter('code'), surArrivee: noter('arrivee'), surPresence: noter('presence'), surDepart: noter('depart'), surEtat: noter('etat'),
    surMessage: (membre, m) => journal.push(['message', m]), surOctets: (membre, octets) => journal.push(['octets', [...octets]]),
  });
  return {
    salon, journal,
    get prise() { return prise; },
    get lien() { return [...salon.membres.values()][0]?.lien; },
    messages: () => journal.filter(([quoi]) => quoi === 'message').map(([, m]) => m),
    combien: (quoi) => journal.filter(([q]) => q === quoi).length,
  };
}

async function deux(serveur, t, Rtc) {
  const hote = appareil(serveur, { role: 'hote', Rtc });
  t.after(() => hote.salon.fermer());
  await jusqua(() => hote.salon.code, 'un code');
  const invite = appareil(serveur, { role: 'invite', code: hote.salon.code.code, Rtc });
  t.after(() => invite.salon.fermer());
  await jusqua(() => hote.lien && invite.lien, 'les deux se connaissent');
  return [hote, invite];
}

test('un message arrive une fois et à son tour, même si la moitié se perd', () => {
  const hasard = tirage(3);
  const recus = [[], []];
  const enVol = [];
  const courriers = [0, 1].map((i) => new Courrier({ transmettre: (pli) => { if (hasard() < 0.5) enVol.push([1 - i, structuredClone(pli)]); }, remettre: (c) => recus[i].push(c) }));
  for (let k = 0; k < 40; k += 1) {
    courriers[k % 2].dire(`message ${k}`);
    if (k % 3) enVol.reverse(); // et dans le désordre
    for (const [vers, pli] of enVol.splice(0)) courriers[vers].arrive(pli);
  }
  for (let k = 0; k < 200; k += 1) {
    courriers.forEach((c) => c.repeter());
    for (const [vers, pli] of enVol.splice(0)) courriers[vers].arrive(pli);
  }
  assert.deepEqual(recus, [1, 0].map((impair) => Array.from({ length: 20 }, (_, k) => `message ${2 * k + impair}`)));
  assert.ok(courriers.every((c) => !c.partis.length));
  for (const etrange of [null, 5, {}, { i: 1 }, { i: 'a', v: 2 }]) courriers[0].arrive(etrange);
});

test('par le serveur, quand le réseau du lieu sépare les appareils', async (t) => {
  const [hote, invite] = await deux(new FauxServeur(), t, undefined);
  hote.salon.dire({ t: 'bonjour' });
  invite.salon.dire({ t: 'salut' });
  await jusqua(() => hote.messages().length && invite.messages().length, 'les messages');
  assert.deepEqual([hote.messages(), invite.messages()], [[{ t: 'salut' }], [{ t: 'bonjour' }]]);
  invite.lien.envoyer(Uint8Array.from([1, 2, 3]));
  invite.lien.envoyer(Uint8Array.from([1, 4, 4])); // trop tôt : le suivant dira la même chose
  await jusqua(() => hote.combien('octets'), 'les octets');
  assert.deepEqual(hote.journal.filter(([q]) => q === 'octets'), [['octets', [1, 2, 3]]]);
  await jusqua(() => hote.lien.trajet !== null && invite.lien.trajet !== null, 'la mesure du trajet');
  assert.ok(!hote.lien.direct && hote.lien.trajet < 100);
  assert.ok(hote.salon.complet, 'plus de place : le code ne change plus');
});

test('en direct dès que possible, par le serveur si ce chemin se coupe, puis de nouveau en direct', async (t) => {
  FauxRtc.possible = true;
  const [hote, invite] = await deux(new FauxServeur(), t, FauxRtc);
  hote.salon.dire('avant');
  await jusqua(() => hote.lien.direct && invite.lien.direct, 'la liaison directe');
  hote.salon.dire('pendant');
  invite.prise.reseau = false; // le serveur ne sert plus à rien
  for (let i = 0; i < 5; i += 1) hote.lien.envoyer(Uint8Array.from([1, i]));
  await jusqua(() => invite.messages().length === 2 && invite.combien('octets') === 5, 'tout en direct');
  invite.prise.reseau = true;
  // Le chemin direct meurt en silence.
  FauxRtc.toutes.forEach((pc) => { pc.coupee = true; });
  hote.salon.dire('dans le vide');
  await jusqua(() => !hote.lien.direct && !invite.lien.direct, 'la coupure est vue', 6000);
  await jusqua(() => invite.messages().length === 3, 'le message perdu repasse par le serveur');
  await jusqua(() => hote.lien.direct && invite.lien.direct, 'une nouvelle liaison directe', 8000);
  invite.salon.dire('après');
  await jusqua(() => hote.messages().length, 'la réponse');
  assert.deepEqual(invite.messages(), ['avant', 'pendant', 'dans le vide']);
  assert.equal(hote.combien('arrivee'), 1);
});

test('la ligne coupée se rétablit seule, et la conversation reprend où elle en était', async (t) => {
  const serveur = new FauxServeur();
  const [hote, invite] = await deux(serveur, t, undefined);
  serveur.ouvert = false;
  for (const { prise } of [hote, invite]) prise.close(1006);
  hote.prise.ferme(1006);
  invite.prise.ferme(1006);
  hote.salon.dire('pendant la coupure');
  await attendre(400);
  serveur.ouvert = true;
  await jusqua(() => invite.messages().length, 'le message retenu');
  assert.deepEqual(invite.messages(), ['pendant la coupure']);
  assert.deepEqual([hote.combien('arrivee'), invite.combien('arrivee')], [1, 1], 'ce sont toujours les mêmes');
  assert.ok(hote.journal.some(([q, e]) => q === 'etat' && e === 'coupee'));
});

test('une page qui se relit reprend la place libre', async (t) => {
  const serveur = new FauxServeur();
  const [hote, invite] = await deux(serveur, t, undefined);
  const premier = [...hote.salon.membres.values()][0];
  invite.prise.close(1001);
  await jusqua(() => !premier.present, 'l’absence');
  assert.ok(!hote.salon.complet, 'un code peut de nouveau servir');
  hote.salon.renouveler();
  await attendre(30);
  const retour = appareil(serveur, { role: 'invite', code: hote.salon.code.code });
  t.after(() => retour.salon.fermer());
  await jusqua(() => hote.combien('arrivee') === 2, 'le retour');
  assert.equal(hote.combien('depart'), 1);
  assert.equal(hote.salon.membres.size, 1);
});

test('un code faux, un serveur muet : on sait pourquoi', async (t) => {
  const serveur = new FauxServeur();
  const faux = appareil(serveur, { role: 'invite', code: 'AAAA' });
  t.after(() => faux.salon.fermer());
  await jusqua(() => faux.combien('etat'), 'la réponse');
  assert.deepEqual(faux.journal, [['etat', 'refusee', 'code']]);
  serveur.ouvert = false;
  const seul = appareil(serveur, { role: 'hote' });
  t.after(() => seul.salon.fermer());
  await jusqua(() => seul.combien('etat'), 'l’échec', 5000);
  assert.deepEqual(seul.journal, [['etat', 'injoignable', undefined]]);
});
