// L'appareil qui gère un tournoi en réseau : quels postes sont là, et qui joue où. Aucun écran ici (voir organisateur.js).
//
// Un poste est un appareil prêté au tournoi (poste.js). Un ordre l'occupe avec un match : les deux joueurs dessus, ou chacun
// sur le sien. Régie et postes ne se racontent rien : chacun répète tout son état, et l'autre s'y conforme. Une ligne coupée,
// une page relue ou un message perdu ne laissent donc rien de faux derrière eux. Seule la régie écrit dans le tournoi.
//   régie → poste : { t: 'poste', version, nom, ordre, suivants, champion }, ou { t: 'fin' }
//   poste → régie : { t: 'etat', version, places, numero, etape, salon, manches, combattants, reporte }, ou { t: 'adieu' }
import { ARENES } from '../data/arena.js';
import { Ligne, nouvelleCle } from '../reseau/ligne.js';
import { VERSION, combattantDe, inedites, manchesDe, salonDe } from './recu.js';
import { decide, joueursDe, nomMatch, noter, podium, prets, trouver, vainqueur } from './tournoi.js';

export const ICI = 'ici'; // cet appareil, qui peut jouer aussi
const ETAPES = ['appel', 'choix', 'combat', 'resultats'];
const PLACES = 16; // postes, au plus
const REPETITION = 5; // s entre deux messages au même poste, quand rien ne change
const DOUTE = 15000; // ms sans nouvelles d'un poste : on ne compte plus sur lui
const OUBLI = 60000; // ms avant de l'oublier, s'il ne jouait pas
const RETOUR = 20; // s laissées aux postes pour revenir quand le tournoi se rouvre
const SUIVANTS = 3; // matchs annoncés d'avance sur les postes

const etatDe = (lu) => ({
  places: lu.places === 2 ? 2 : 1,
  numero: Number.isInteger(lu.numero) ? lu.numero : null,
  etape: ETAPES.includes(lu.etape) ? lu.etape : null,
  salon: salonDe(lu.salon),
  manches: manchesDe(lu.manches),
  combattants: [0, 1].map((i) => combattantDe(lu.combattants?.[i])),
  reporte: lu.reporte === true,
});

// Ce que la régie enregistre avec le tournoi, pour reprendre là où elle en était.
export const reseauDe = (lu) => ({
  cle: typeof lu?.cle === 'string' ? lu.cle : nouvelleCle(), // la même clé retrouve le même salon, et ses postes
  auto: lu?.auto !== false, // les matchs partent tout seuls
  ici: lu?.ici === true, // cet appareil en reçoit aussi
  numero: Number.isInteger(lu?.numero) ? lu.numero : 0, // du dernier ordre
  // [{ numero, match, joueurs, postes: [identité, …], arene }, …]
  ordres: (Array.isArray(lu?.ordres) ? lu.ordres : []).filter((o) => Array.isArray(o?.joueurs) && Array.isArray(o.postes)),
  reportes: Array.isArray(lu?.reportes) ? lu.reportes : [], // matchs mis de côté : ils ne repartent pas tout seuls
  rangs: { ...lu?.rangs }, // identité → son numéro de poste
});

export class Regie {
  // `actuel` : le tournoi et ce qui l'entoure (tournois.js), dont `reseau`. `surChangement(quoi, ordres)` : 'tournoi' (à
  // enregistrer et à montrer), 'envoi' (ces ordres viennent de partir), 'code', ou 'ligne' (voir `ligne` et `refus`).
  constructor({ adresse, actuel, options = {}, surChangement = () => {} }) {
    Object.assign(this, { actuel, surChangement });
    this.postes = new Map(); // identité → { id, n: son numéro sur le serveur, etat, entendu, la, dit }
    this.joues = []; // ordres dont le match est fini : leurs postes n'en ont peut-être pas encore vu la fin
    this.code = null; // { code, fin, duree }
    this.secondes = 0;
    this.retours = actuel.reseau.ordres.length ? RETOUR : 0; // s avant de ne plus attendre ceux qui jouaient
    this.etat = null; // de la ligne : 'ouverte', 'coupee', 'refusee' ou 'injoignable'
    this.refus = null; // ce que dit alors le serveur
    this.ligne = new Ligne({
      adresse, role: 'hote', places: PLACES, cle: this.reseau.cle,
      surMessage: (objet) => this.lire(objet),
      surEtat: (etat, raison = null) => {
        Object.assign(this, { etat, refus: raison });
        this.surChangement('ligne');
      },
      ...options,
    });
    this.horloge = setInterval(() => this.battre(), 1000);
  }

  get reseau() {
    return this.actuel.reseau;
  }

  get ordres() {
    return this.reseau.ordres;
  }

  // Un nouveau tournoi commence, avec les mêmes postes.
  suivre(actuel) {
    if (actuel !== this.actuel) this.joues = [];
    this.actuel = actuel;
    this.verifier();
  }

  // ---------- les postes ----------
  // Dans l'ordre de leurs numéros. Un appareil qui n'a encore rien dit n'en est pas un.
  get liste() {
    return [...this.postes.values()].filter((p) => p.etat).sort((a, b) => this.rang(a) - this.rang(b));
  }

  rang({ id }) {
    return id === ICI ? Infinity : this.reseau.rangs[id];
  }

  nom(poste) {
    return this.lieu([poste.id]);
  }

  // « Poste 2 », « Postes 2 et 3 », « Poste 2 et cet appareil »… même s'ils ne sont pas encore revenus. `ici` : comment
  // appeler cet appareil.
  lieu(ids, ici = 'cet appareil') {
    const rangs = ids.filter((id) => id !== ICI).map((id) => this.reseau.rangs[id]);
    const texte = [rangs.length && `Poste${rangs.length > 1 ? 's' : ''} ${rangs.join(' et ')}`, ids.includes(ICI) && ici].filter(Boolean).join(' et ');
    return texte[0].toUpperCase() + texte.slice(1);
  }

  libre(poste) {
    return poste.la && poste.etat.numero === null && !this.ordreDe(poste);
  }

  ordreDe({ id }) {
    return this.ordres.find((o) => o.postes.includes(id));
  }

  lire({ t, de, m, n, id, code, duree, invites }) {
    if (de !== undefined) this.ecouter([...this.postes.values()].find((p) => p.n === de), m);
    else if (t === 'salon') {
      for (const poste of this.postes.values()) if (!invites.some((i) => i.id === poste.id)) this.perdre(poste);
      invites.forEach((invite) => this.accueillir(invite));
    } else if (t === 'arrivee') this.accueillir({ id, n });
    else if (t === 'depart') this.perdre(this.postes.get(id));
    else if (t === 'code') {
      this.code = { code, fin: performance.now() + duree * 1000, duree };
      this.surChangement('code');
    }
  }

  // Quelqu'un entre, ou revient. Notre premier message lui apprend qu'il est dans un tournoi.
  accueillir({ id, n }) {
    const poste = this.postes.get(id) ?? { id, etat: null, entendu: performance.now(), la: false };
    this.postes.set(id, Object.assign(poste, { n, dit: null }));
    this.dire(poste);
  }

  // Sa connexion est coupée. S'il servait déjà de poste, il va peut-être revenir.
  perdre(poste) {
    if (!poste || poste.id === ICI) return;
    poste.n = null;
    if (poste.etat) this.douter(poste);
    else this.postes.delete(poste.id);
  }

  // On ne compte plus sur lui : les matchs suivants iront ailleurs.
  douter(poste) {
    if (!poste.la) return;
    poste.la = false;
    this.verifier();
  }

  ecouter(poste, message) {
    if (!poste) return;
    if (message?.t === 'adieu') this.liberer(poste);
    else if (message?.t === 'etat' && message.version === VERSION) this.apprendre(poste, etatDe(message));
  }

  // Cet appareil sert lui-même de poste : `dire(message)` le lui transmet.
  servir(dire) {
    this.postes.set(ICI, { id: ICI, n: null, etat: null, la: false, dit: null, transmettre: dire });
  }

  // Un poste dit où il en est.
  apprendre(poste, etat) {
    const nouveau = !poste.la || JSON.stringify(etat) !== JSON.stringify(poste.etat);
    if (poste.id !== ICI) this.numeroter(poste);
    Object.assign(poste, { etat, la: true, entendu: performance.now() });
    if (!nouveau) return;
    this.relever(poste);
    this.verifier();
  }

  // Il garde son numéro tant que l'on compte sur lui, même si l'une des deux pages se relit.
  numeroter({ id }) {
    const { rangs } = this.reseau;
    let n = 1;
    while (Object.values(rangs).includes(n)) n += 1;
    rangs[id] ??= n;
  }

  // Ce qu'il raconte du match qu'on lui a confié s'écrit dans le tournoi.
  relever({ id, etat: { numero, manches, combattants, reporte } }) {
    const { tournoi: t, combattants: derniers } = this.actuel;
    const ordre = this.ordres.find((o) => o.numero === numero && o.postes.includes(id));
    if (!ordre) return;
    const match = trouver(t, ordre.match);
    for (const { gagnant, kos, cle } of inedites(manchesDe(match.manches), manches)) noter(t, match.id, gagnant, kos, cle);
    ordre.joueurs.forEach((joueur, i) => { derniers[joueur] = combattants[i] ?? derniers[joueur]; });
    if (reporte) this.retirer(ordre, true);
  }

  // Parti pour de bon : son match ira ailleurs.
  liberer(poste) {
    const ordre = this.ordreDe(poste);
    if (ordre) this.retirer(ordre);
    this.oublier(poste);
    this.verifier();
  }

  oublier(poste) {
    delete this.reseau.rangs[poste.id];
    if (poste.n === null) this.postes.delete(poste.id);
    else Object.assign(poste, { etat: null, la: false }); // toujours relié : s'il reparle, il redevient un poste
  }

  // ---------- qui joue où ----------
  // L'ordre qui fait jouer ce match en ce moment, s'il y en a un.
  ordreDu(id) {
    return this.ordres.find((o) => o.match === id);
  }

  // Les matchs qu'on pourrait lancer maintenant.
  get prets() {
    return prets(this.actuel.tournoi, this.ordres.flatMap((o) => o.joueurs));
  }

  // Où un match peut se jouer, du mieux au moins bien : à deux sur un poste, chacun sur le sien, et cet appareil en dernier.
  places(avecIci = this.reseau.ici) {
    const libres = this.liste.filter((p) => this.libre(p));
    // Chacun le sien : on garde les postes à deux places pour les matchs suivants.
    const [premier, second] = libres.filter((p) => p.id !== ICI).sort((a, b) => a.etat.places - b.etat.places);
    const ici = avecIci && libres.find((p) => p.id === ICI);
    return [
      ...libres.filter((p) => p.id !== ICI && p.etat.places === 2).map((p) => [p]),
      ...(second ? [[premier, second]] : []),
      ...(ici && ici.etat.places === 2 ? [[ici]] : []),
      ...(ici && premier ? [[premier, ici]] : []),
    ];
  }

  ordonner(match, postes) {
    const { reseau, actuel: { tournoi: t, arene } } = this;
    reseau.numero += 1;
    const ordre = {
      numero: reseau.numero, match: match.id, joueurs: joueursDe(t, match), postes: postes.map((p) => p.id),
      arene: (ARENES.find((a) => a.id === arene) ?? ARENES[Math.floor(Math.random() * ARENES.length)]).id,
    };
    reseau.ordres.push(ordre);
    reseau.reportes = reseau.reportes.filter((id) => id !== match.id);
    return ordre;
  }

  // Envoie ce match sur ces postes, à la main ; sauf si, entre-temps, il est parti ou l'un d'eux est pris.
  envoyer(id, postes) {
    const match = this.prets.find((m) => m.id === id);
    this.verifier(match && postes.every((p) => this.libre(p)) ? [this.ordonner(match, postes)] : []);
  }

  // Ce match ne s'y joue plus. `mettreDeCote` : il attendra qu'on le renvoie à la main.
  retirer(ordre, mettreDeCote = false) {
    const { reseau } = this;
    reseau.ordres = reseau.ordres.filter((o) => o !== ordre);
    if (mettreDeCote) reseau.reportes.push(ordre.match);
  }

  rappeler(id) {
    const ordre = this.ordreDu(id);
    if (ordre) this.retirer(ordre, true);
    this.verifier();
  }

  // Le tournoi ou un poste vient de changer. Les ordres qui n'ont plus lieu d'être s'en vont, d'autres partent, et chacun
  // l'apprend. `partis` : ceux qu'on vient de donner à la main.
  verifier(partis = []) {
    const { actuel: { tournoi: t }, reseau } = this;
    this.joues = [...this.joues, ...reseau.ordres].filter(({ match: id }) => {
      const match = trouver(t, id);
      return match && decide(match, t.manches);
    });
    reseau.ordres = reseau.ordres.filter(({ match: id, joueurs }) => {
      const match = trouver(t, id);
      return match && vainqueur(t, match) === null && joueursDe(t, match).every((joueur, i) => joueur === joueurs[i]);
    });
    const envoyes = [...partis];
    while (reseau.auto) {
      const match = this.prets.find((m) => !reseau.reportes.includes(m.id));
      const [postes] = this.places();
      if (!match || !postes) break;
      envoyes.push(this.ordonner(match, postes));
    }
    for (const poste of this.postes.values()) this.dire(poste);
    this.surChangement('tournoi');
    if (envoyes.length) this.surChangement('envoi', envoyes);
  }

  // ---------- ce que l'on dit aux postes ----------
  // `repeter` : même si rien n'a changé.
  dire(poste, repeter = false) {
    const message = this.messagePour(poste);
    const dit = JSON.stringify(message);
    if (dit === poste.dit && !repeter) return;
    poste.dit = dit;
    if (poste.transmettre) poste.transmettre(message);
    else if (poste.n !== null) this.ligne.dire({ a: poste.n, m: message });
  }

  messagePour(poste) {
    const { tournoi: t } = this.actuel;
    const pseudo = (joueur) => t.joueurs[joueur].pseudo;
    const ordre = this.ordreDe(poste) ?? this.joues.find((o) => o.numero === poste.etat?.numero);
    const [champion = null] = podium(t) ?? [];
    return {
      t: 'poste', version: VERSION,
      nom: poste.etat && this.nom(poste),
      ordre: ordre ? this.decrire(ordre, poste) : null,
      suivants: this.prets.slice(0, SUIVANTS).map((m) => joueursDe(t, m).map(pseudo).join(' contre ')),
      champion: champion === null ? null : pseudo(champion),
    };
  }

  // Un match, vu d'un de ses postes. `cote` : lequel des deux y joue ; `null` : les deux. `ou` : le poste de l'autre, et
  // `salon` : la partie que le premier vient d'ouvrir pour que le second l'y rejoigne.
  decrire({ numero, match: id, joueurs, postes, arene }, poste) {
    const { tournoi: t, regles, combattants } = this.actuel;
    const match = trouver(t, id);
    const cote = postes.length > 1 ? postes.indexOf(poste.id) : null;
    const autre = cote === null ? null : this.postes.get(postes[1 - cote]);
    return {
      numero, nom: nomMatch(t, match), requises: t.manches, regles, arene, manches: match.manches, cote,
      joueurs: joueurs.map((j) => ({ nom: t.joueurs[j].pseudo, combattant: combattants[j] })),
      ou: autre?.etat ? this.nom(autre) : null,
      salon: cote === 1 && autre?.etat?.numero === numero ? autre.etat.salon : null,
    };
  }

  // ---------- le temps qui passe ----------
  battre() {
    this.secondes += 1;
    const maintenant = performance.now();
    if (this.ligne.ouverte && !(this.code?.fin > maintenant)) this.ligne.dire({ t: 'code' });
    for (const poste of [...this.postes.values()]) {
      if (this.secondes % REPETITION === 0) this.dire(poste, true);
      if (poste.id === ICI || maintenant - poste.entendu < DOUTE) continue;
      this.douter(poste);
      if (maintenant - poste.entendu < OUBLI || !poste.etat || this.ordreDe(poste)) continue;
      this.oublier(poste);
      this.verifier();
    }
    // Le tournoi vient de se rouvrir, et ces postes ne sont pas revenus : leurs matchs iront ailleurs.
    if (this.retours && this.ligne.ouverte && (this.retours -= 1) === 0) {
      for (const ordre of this.ordres.filter((o) => !o.postes.every((id) => this.postes.get(id)?.etat))) this.retirer(ordre);
      this.verifier();
    }
  }

  // La page se ferme. Les postes gardent leur match, et attendent qu'elle revienne.
  suspendre() {
    clearInterval(this.horloge);
    this.ligne.fermer();
  }

  // On arrête là : les postes sont libérés, et ce qu'ils jouaient sera à rejouer.
  fermer() {
    for (const { n } of this.postes.values()) if (n !== null) this.ligne.dire({ a: n, m: { t: 'fin' } });
    Object.assign(this.reseau, { ordres: [], reportes: [], rangs: {} });
    this.suspendre();
  }
}
