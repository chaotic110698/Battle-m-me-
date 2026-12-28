// Deux appareils simulés et un réseau capricieux entre eux : les paquets tardent, se perdent, se doublent, arrivent dans le
// désordre, et les deux horloges ne battent pas tout à fait ensemble. Sert aux tests du jeu en réseau.
import { Bot } from '../src/ia/bot.js';
import { Monde } from '../src/sim/monde.js';
import { arrondir, calculerExact } from '../src/sim/calcul.js';
import { DejaVus } from '../src/reseau/deja-vus.js';
import { Session } from '../src/reseau/session.js';
import { decoder } from '../src/reseau/paquets.js';
import { Photographe } from '../src/reseau/photo.js';
import { BOTS } from '../src/data/bots.js';
import { personnage } from '../src/data/personnages.js';
import { tirage } from './temoins.js';

const IMAGE = 1000 / 60; // ms

// Trajets et retards en ms, pertes et doublons en parts. `trous` : coupures d'une fraction de seconde, par seconde.
export const RESEAUX = {
  'Wi-Fi calme': { trajet: 4, gigue: 12, perte: 0.005, depart: 8 },
  'Wi-Fi chargé': { trajet: 10, gigue: 120, perte: 0.05, depart: 60, trous: 0.2 },
  'par le serveur': { trajet: 45, gigue: 60, perte: 0, depart: 90, delai: 3 },
  'très mauvais': { trajet: 80, gigue: 300, perte: 0.2, depart: 400, trous: 0.5, delai: 4 },
};

export const participants = (ids) => ids.map((id, i) => ({ nom: `Joueur ${i + 1}`, moveset: arrondir(personnage(id).moveset) }));

// Un combat entre deux bots, chacun sur son appareil. `accident(cotes, maintenant)`, facultatif, est appelé chaque milliseconde.
// Renvoie les deux côtés, et `memes` : ont-ils vu le même combat, celui que donnent ces commandes jouées d'une traite ?
export function essayer({ ids, arene, regles, graine, reseau, duree = 1500, accident = () => {} }) {
  const hasard = tirage(graine);
  const { trajet, gigue, perte, trous = 0, delai = 2, depart } = reseau;
  const enVol = [];
  let maintenant = 0;
  let muet = 0; // rien ne passe jusqu'à cet instant
  const cotes = [0, 1].map((moi) => {
    const cote = { moi, monde: new Monde(arene, participants(ids), regles), sures: [], vrais: [], montres: [], vus: new DejaVus(), rejouees: 0, bloquees: 0, desaccords: 0, reste: 0, prochaine: hasard() * IMAGE + moi * depart, derive: 1 + (hasard() - 0.5) * 0.004 };
    cote.bot = new Bot(BOTS[(graine + moi * 3) % BOTS.length], graine + moi);
    cote.session = new Session({
      monde: cote.monde, moi, delai, numero: graine,
      envoyer: (octets) => {
        if (maintenant < muet || hasard() < perte) return;
        for (let n = hasard() < 0.02 ? 2 : 1; n > 0; n -= 1) enVol.push({ a: maintenant + trajet + hasard() ** 3 * gigue, vers: 1 - moi, octets: octets.slice() });
      },
      surImage: (image, evenements, rejouee) => {
        if (rejouee) cote.rejouees += 1;
        for (const e of evenements) if (cote.vus.nouveau(image, e)) cote.montres.push([image, e.type, e.id]);
      },
      surRetour: (image) => cote.vus.retour(image),
      surSure: (image, evenements) => {
        cote.sures.push(evenements.map((e) => e.type).join());
        for (const e of evenements) cote.vrais.push([image, e.type, e.id]);
      },
      surDesaccord: () => { cote.desaccords += 1; cote.surDesaccord?.(); },
    });
    return cote;
  });
  while (maintenant < duree * 40 && !cotes.every(({ session }) => session.finie || session.sures >= duree)) {
    maintenant += 1;
    accident(cotes, maintenant);
    if (hasard() < trous / 1000) muet = maintenant + 100 + hasard() * 400;
    for (let i = enVol.length - 1; i >= 0; i -= 1) if (enVol[i].a <= maintenant) {
      const [{ vers, octets }] = enVol.splice(i, 1);
      cotes[vers].session.recevoir(octets);
    }
    for (const c of cotes) {
      if (maintenant < c.prochaine) continue;
      const pas = IMAGE * c.derive * (hasard() < 0.01 ? 1 + hasard() * 6 : 1); // de temps en temps, un accroc
      c.prochaine += pas;
      c.reste += (pas / IMAGE) * c.session.allure;
      c.session.rattraper();
      for (; c.reste >= 1; c.reste -= 1) {
        if (c.session.finie || c.session.image >= duree) continue;
        if (c.session.bloquee) { c.bloquees += 1; continue; }
        const { combattants } = c.monde;
        c.session.avancer(c.bot.intentions(combattants[c.moi], combattants[1 - c.moi], c.monde));
      }
      c.session.emettre();
    }
  }
  const [A, B] = cotes;
  const fin = Math.min(A.session.sures, B.session.sures);
  const temoin = new Monde(arene, participants(ids), regles);
  const photographe = new Photographe(temoin);
  calculerExact(true);
  for (let i = 0; i < fin; i += 1) temoin.avancer([decoder(A.session.miennes[i]), decoder(B.session.miennes[i])]);
  calculerExact(false);
  const attendue = photographe.empreinte(photographe.prendre());
  const vues = cotes.map(({ session }) => session.photographe.empreinte(session.incertaines.get(fin)?.photo ?? session.photographe.prendre()));
  const memes = fin > 100 && vues.every((v) => v === attendue) && A.sures.slice(0, fin).join('|') === B.sures.slice(0, fin).join('|');
  return { memes, fin, resultat: temoin.resultat, cotes };
}
