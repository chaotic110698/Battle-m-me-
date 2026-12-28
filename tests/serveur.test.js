// Le serveur du jeu en réseau : salons, codes d'une minute, retours, messages (serveur/src/salons.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CODE } from '../src/multi/code.js';
import { FauxServeur, SIGNES, LONGUEUR } from './serveur.js';

// Tout ce qui était en route est arrivé, et les réponses aussi.
async function instant() {
  for (let i = 0; i < 12; i += 1) await new Promise(setImmediate);
}

// Une page : ce qu'elle a reçu, et de quoi parler.
function page(serveur, demande) {
  const bout = serveur.connecter(demande);
  const recus = [];
  Object.assign(bout, {
    recus,
    onmessage: ({ data }) => { if (data !== 'pong') recus.push(typeof data === 'string' ? JSON.parse(data) : new Uint8Array(data)); },
    onclose: ({ code }) => { bout.fin = code; },
    dire: async (objet) => { bout.send(JSON.stringify(objet)); await instant(); },
    prendre: (t) => { const i = recus.findIndex((r) => r.t === t || (t === 'relais' && r.de !== undefined)); return i < 0 ? null : recus.splice(i, 1)[0]; },
  });
  return instant().then(() => bout);
}
const hote = (serveur, id = 'maison', places = 2) => page(serveur, { role: 'hote', id, places });
const invite = (serveur, id, reste) => page(serveur, { role: 'invite', id, ...reste });
const codeDe = async (h) => { await h.dire({ t: 'code' }); return h.prendre('code').code; };
// Le temps passe, et ces pages donnent signe de vie comme le font les vraies.
async function passer(t, secondes, ...pages) {
  for (let reste = secondes; reste > 0; reste -= 20) {
    t.mock.timers.tick(Math.min(reste, 20) * 1000);
    for (const p of pages) p.send('ping');
    await instant();
  }
}

test('le jeu tape les mêmes codes que le serveur', () => {
  assert.deepEqual([CODE.lettres.join(''), CODE.cases], [SIGNES, LONGUEUR]);
  assert.equal(CODE.net(' k7-pxQ '), 'K7PX');
});

test('on entre avec le code du moment, et le code change sans déconnecter personne', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  const serveur = new FauxServeur();
  const h = await hote(serveur);
  assert.deepEqual(h.prendre('salon'), { t: 'salon', salon: 'maison', n: 0, invites: [] });
  const premier = await codeDe(h);
  assert.match(premier, /^[CDFGHJKLMNPQRTVWX34679]{4}$/);
  const a = await invite(serveur, 'a', { code: premier.toLowerCase() });
  assert.deepEqual(a.prendre('salon'), { t: 'salon', salon: 'maison', n: 1 });
  assert.deepEqual(h.prendre('arrivee'), { t: 'arrivee', n: 1, id: 'a' });
  // Une minute plus tard : nouveau code. L'ancien vaut encore vingt secondes, pour qui était en train de le taper.
  await passer(t, 60, h, a);
  const second = await codeDe(h);
  assert.notEqual(second, premier);
  await passer(t, 19, h, a);
  const b = await invite(serveur, 'b', { code: premier });
  assert.equal(b.prendre('salon').n, 2);
  assert.deepEqual([a.readyState, h.readyState], [1, 1]);
  await passer(t, 2, h, a, b);
  assert.equal((await invite(serveur, 'c', { code: premier })).prendre('refus').raison, 'code');
  assert.equal((await invite(serveur, 'c', { code: second })).prendre('refus').raison, 'complet');
  // Un hôte qui ne renouvelle plus rien : son code finit par ne plus valoir.
  await passer(t, 60, h, a, b);
  assert.equal((await invite(serveur, 'c', { code: second })).prendre('refus').raison, 'code');
});

test('on revient sans code après une coupure, à la même place', async () => {
  const serveur = new FauxServeur();
  const h = await hote(serveur);
  const a = await invite(serveur, 'a', { code: await codeDe(h) });
  h.recus.length = 0;
  a.close();
  await instant();
  assert.deepEqual(h.prendre('depart'), { t: 'depart', n: 1, id: 'a' });
  const retour = await invite(serveur, 'a', { salon: 'maison' });
  assert.equal(retour.prendre('salon').n, 1);
  assert.equal(h.prendre('arrivee').id, 'a');
  // La nouvelle connexion remplace l'ancienne, même si celle-ci semble encore vivante. Ce n'est pas un départ.
  const encore = await invite(serveur, 'a', { salon: 'maison' });
  assert.equal(retour.fin, 4001);
  assert.equal(encore.prendre('salon').n, 1);
  assert.equal(h.prendre('depart'), null);
  // L'hôte s'absente : l'invité le sait, l'attend, et le retrouve.
  h.close();
  await instant();
  assert.deepEqual(encore.prendre('hote'), { t: 'hote', la: false });
  assert.equal((await invite(serveur, 'b', { salon: 'maison' })).prendre('refus').raison, 'ferme');
  const h2 = await hote(serveur);
  assert.deepEqual(h2.prendre('salon').invites, [{ n: 1, id: 'a' }]);
  assert.deepEqual(encore.prendre('hote'), { t: 'hote', la: true });
});

test('les messages vont à la bonne personne, et restent dans leur salon', async () => {
  const serveur = new FauxServeur();
  const [h, h2] = [await hote(serveur), await hote(serveur, 'autre')];
  const a = await invite(serveur, 'a', { code: await codeDe(h) });
  const b = await invite(serveur, 'b', { code: await codeDe(h) });
  const z = await invite(serveur, 'z', { code: await codeDe(h2) });
  await h.dire({ a: 2, m: { texte: 'é' } });
  assert.deepEqual(b.prendre('relais'), { de: 0, m: { texte: 'é' } });
  await b.dire({ a: 1, m: 3 });
  assert.deepEqual(a.prendre('relais'), { de: 2, m: 3 });
  a.send(Uint8Array.from([0, 9, 8]));
  await instant();
  assert.deepEqual([...h.recus.at(-1)], [1, 9, 8]);
  h.recus.length = 0;
  await h2.dire({ a: 1, m: 'pour z' });
  assert.equal(z.prendre('relais').m, 'pour z');
  assert.equal(a.prendre('relais'), null);
  // Rien de tout cela ne dérange le serveur.
  for (const etrange of ['{', '3', 'null', '{"a":77}', '{"a":1}', '{"t":"code"}']) a.send(etrange);
  a.send(new Uint8Array(0));
  await instant();
  assert.equal(a.readyState, 1);
  assert.equal(a.prendre('code'), null, 'seul l’hôte a des codes');
  assert.deepEqual(h.recus, []);
});

test('le serveur se protège', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  const serveur = new FauxServeur();
  const h = await hote(serveur);
  const bon = await codeDe(h);
  for (let i = 0; i < 12; i += 1) assert.equal((await invite(serveur, 'x', { code: 'AAAA' })).prendre('refus').raison, 'code');
  assert.equal((await invite(serveur, 'x', { code: bon })).prendre('refus').raison, 'patience', 'on ne devine pas un code en les essayant tous');
  assert.equal((await invite(serveur, 'y', { code: bon, ip: '2.2.2.2' })).prendre('salon').n, 1, 'les autres n’en souffrent pas');
  await passer(t, 61, h);
  const x = await invite(serveur, 'x', { code: await codeDe(h) });
  assert.equal(x.prendre('salon').n, 2);
  for (let i = 0; i < 130; i += 1) x.send('{"a":0,"m":1}');
  await instant();
  assert.equal(x.fin, 4003, 'trop de messages');
  h.send('x'.repeat(100001));
  await instant();
  assert.equal(h.fin, 4003, 'message trop long');
  // Un téléphone éteint ne raccroche pas toujours.
  const muet = await hote(serveur, 'muet');
  const veilleur = await hote(serveur, 'veilleur');
  await codeDe(veilleur);
  t.mock.timers.tick(30000);
  veilleur.send('ping');
  await instant();
  await codeDe(veilleur);
  assert.equal(muet.fin, undefined);
  t.mock.timers.tick(30000);
  await codeDe(veilleur);
  assert.equal(muet.fin, 4002);
  assert.equal(veilleur.fin, undefined);
});

test('qui s’est éteint sans rien dire ne garde pas sa place', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  const serveur = new FauxServeur();
  const h = await hote(serveur, 'maison', 1);
  const a = await invite(serveur, 'a', { code: await codeDe(h) });
  for (const bout of [h, a]) bout.send('ping');
  await instant();
  t.mock.timers.tick(30000);
  h.send('ping');
  await instant();
  assert.equal((await invite(serveur, 'b', { code: await codeDe(h) })).prendre('refus').raison, 'complet');
  t.mock.timers.tick(25000);
  h.recus.length = 0;
  const b = await invite(serveur, 'b', { code: await codeDe(h) });
  assert.equal(b.prendre('salon').n, 1);
  assert.deepEqual([h.prendre('depart').id, h.prendre('arrivee').id, a.fin], ['a', 'b', 4002]);
});
