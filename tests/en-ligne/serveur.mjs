// Le serveur en ligne répond-il comme prévu ? Une minute environ : on le laisse aussi s'endormir, puis on le réveille.
//   node tests/en-ligne/serveur.mjs [adresse]     Sans adresse : celle du jeu.
import { SERVEUR } from '../../src/data/serveur.js';
import { terminer, verifier } from './bilan.mjs';

const ADRESSE = process.argv[2] ?? process.env.VITE_SERVEUR ?? SERVEUR;
const SITE = 'https://chaotic110698.github.io';
const attendre = (ms) => new Promise((fin) => { setTimeout(fin, ms); });

// Un appareil, vu du serveur.
class Appareil {
  constructor(chemin, parametres, { cle = crypto.randomUUID(), site = SITE } = {}) {
    const url = new URL(chemin, ADRESSE);
    url.search = new URLSearchParams({ cle, ...parametres });
    Object.assign(this, { cle, recus: [], fin: null, prise: new WebSocket(url, { headers: { Origin: site } }) });
    this.prise.binaryType = 'arraybuffer';
    this.prise.onmessage = ({ data }) => { if (data !== 'pong') this.recus.push(typeof data === 'string' ? JSON.parse(data) : { t: 'octets', octets: [...new Uint8Array(data)] }); };
    this.prise.onclose = ({ code }) => { this.fin = code; };
  }

  dire(contenu) {
    this.prise.send(typeof contenu === 'object' ? JSON.stringify(contenu) : contenu);
  }

  // Le prochain message de ce genre, ou null s'il ne vient pas.
  async attend(t, ms = 8000) {
    for (const limite = Date.now() + ms; Date.now() < limite; await attendre(5)) {
      const i = this.recus.findIndex((m) => (t === 'message' ? m.de !== undefined : m.t === t));
      if (i >= 0) return this.recus.splice(i, 1)[0];
    }
    return null;
  }
}

const page = await (await fetch(ADRESSE.replace(/^ws/, 'http'))).text();
verifier('sa page dit qu’il est en ligne', page.includes('est en ligne'), page);
const intrus = new Appareil('/hote', {}, { site: 'https://ailleurs.example' });
verifier('un autre site ne peut pas s’en servir', !(await intrus.attend('salon', 3000)) && intrus.fin, intrus.recus);

const hote = new Appareil('/hote', { places: 2 });
const salon = await hote.attend('salon');
verifier('une partie s’ouvre', salon?.n === 0, salon);
const nouveauCode = async () => {
  hote.dire({ t: 'code' });
  return (await hote.attend('code'))?.code;
};
const premier = await nouveauCode();
verifier('avec un code de quatre signes', /^[CDFGHJKLMNPQRTVWX34679]{4}$/.test(premier), premier);
const perdu = await new Appareil('/invite', { code: 'ZZZZ' }).attend('refus');
verifier('un code faux est refusé', perdu?.raison === 'code', perdu);
const lea = new Appareil('/invite', { code: premier.toLowerCase() });
const place = await lea.attend('salon');
verifier('le bon fait entrer', place?.salon === salon.salon && place.n === 1, place);
verifier('l’hôte l’apprend', (await hote.attend('arrivee'))?.n === 1);

const trajets = [];
let fideles = 0;
for (let i = 0; i < 12; i += 1) {
  const depart = performance.now();
  hote.dire({ a: 1, m: { i } });
  const aller = await lea.attend('message');
  lea.prise.send(Uint8Array.from([0, i, 7]));
  const retour = await hote.attend('octets');
  if (aller?.m.i === i && aller.de === 0 && String(retour?.octets) === `1,${i},7`) fideles += 1;
  trajets.push(performance.now() - depart);
}
verifier(`les messages passent dans les deux sens (aller-retour : ${Math.round(trajets.sort((a, b) => a - b)[6])} ms)`, fideles === 12, fideles);

// Personne ne parle : au bout d'une dizaine de secondes, Cloudflare endort le serveur, qui oublie tout sauf les connexions.
for (let i = 0; i < 4; i += 1) {
  for (const a of [hote, lea]) a.dire('ping');
  await attendre(6000);
}
hote.dire({ a: 1, m: 'debout' });
verifier('réveillé, il sait encore qui est là', (await lea.attend('message'))?.m === 'debout');
const zoe = new Appareil('/invite', { code: premier });
verifier('et son code vaut toujours', (await zoe.attend('salon'))?.n === 2);
const second = await nouveauCode();
verifier('le code change, et personne n’est déconnecté', second && second !== premier && [hote, lea, zoe].every((a) => a.fin === null), [premier, second]);

lea.prise.close();
verifier('un départ s’annonce', (await hote.attend('depart'))?.n === 1);
const relue = new Appareil('/invite', { salon: salon.salon }, { cle: lea.cle });
verifier('on revient sans code, à la même place', (await relue.attend('salon'))?.n === 1);
hote.prise.close();
verifier('le départ de l’hôte s’annonce aussi', (await relue.attend('hote'))?.la === false);
const revenu = await new Appareil('/hote', { places: 2 }, { cle: hote.cle }).attend('salon');
verifier('il retrouve sa partie et ses invités', revenu?.salon === salon.salon && revenu.invites.length === 2, revenu);

const refus = [];
for (let i = 0; i < 14; i += 1) refus.push((await new Appareil('/invite', { code: 'ZZZZ' }).attend('refus'))?.raison);
verifier('on ne devine pas un code en les essayant tous', refus.at(-1) === 'patience', refus);
terminer();
