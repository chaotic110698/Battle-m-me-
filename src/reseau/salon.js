// Un salon, vu d'un de ses appareils : la ligne avec le serveur, et un fil avec chacun des autres. L'hôte en a un par
// invité ; un invité n'en a qu'un, avec l'hôte.
import { Lien } from './lien.js';
import { Ligne, nouvelleCle } from './ligne.js';

const DOUTE = 10000; // ms sans rien entendre de quelqu'un : sa place est à reprendre, par lui ou par un autre
const ABSENCE = 600000; // ms avant de ne plus l'attendre du tout ; un téléphone verrouillé a le temps de revenir
const HOTE = 0;

export class Salon {
  // `rappels` : surCode({ code, fin, duree }), surArrivee(membre), surPresence(membre) quand il s'absente, revient ou change
  // de chemin, surDepart(membre) quand on ne l'attend plus, surMessage(membre, message), surOctets(membre, octets),
  // surEtat(etat, raison) pour la ligne elle-même (voir ligne.js), et surPoste() si l'hôte est en fait la régie d'un tournoi
  // (multi/regie.js). Un membre : { id, n, lien, present }.
  constructor({ adresse, role, code, salon, places = 1, options = {}, ...rappels }) {
    Object.assign(this, { role, places, rappels, options });
    this.membres = new Map(); // identité → membre
    this.code = null;
    this.ferme = false;
    this.ligne = new Ligne({
      adresse, role, code, salon, places, cle: nouvelleCle(),
      surMessage: (objet) => this.lire(objet),
      surOctets: (n, octets) => this.numero(n)?.lien.recevoir(octets),
      surEtat: (etat, raison) => { if (!this.ferme) rappels.surEtat?.(etat, raison); },
      ...options.ligne,
    });
    this.veille = setInterval(() => this.veiller(), 1000);
  }

  // Entend-on encore ce membre ?
  entend({ present, lien }) {
    return lien.direct || (present && lien.silence < DOUTE);
  }

  // Quelqu'un que l'on n'entend plus n'occupe plus sa place : son appareil a peut-être tout oublié.
  get complet() {
    return [...this.membres.values()].filter((membre) => this.entend(membre)).length >= this.places;
  }

  numero(n) {
    return [...this.membres.values()].find((m) => m.n === n);
  }

  lire(objet) {
    const { t, de, m, n, id } = objet;
    if (de !== undefined && m?.t === 'poste') this.rappels.surPoste?.();
    else if (de !== undefined) this.numero(de)?.lien.recevoirPli(m);
    else if (t === 'salon') {
      if (this.role === 'hote') {
        for (const invite of objet.invites) this.rencontrer(invite.id, invite.n);
        this.renouveler();
      } else this.rencontrer(objet.salon, HOTE);
    } else if (t === 'arrivee') this.rencontrer(id, n);
    else if (t === 'depart') this.signaler(this.membres.get(id), false);
    else if (t === 'hote') this.signaler(this.numero(HOTE), objet.la);
    else if (t === 'code') {
      this.code = { code: objet.code, fin: performance.now() + objet.duree * 1000, duree: objet.duree };
      this.rappels.surCode?.(this.code);
    }
  }

  // Quelqu'un arrive, ou revient après une coupure : on le reconnaît, et la conversation reprend où elle en était.
  rencontrer(id, n) {
    const connu = this.membres.get(id);
    if (connu) {
      connu.n = n;
      this.signaler(connu, true);
      connu.lien.courrier.repeter();
      return;
    }
    // Plus de place ? C'est que quelqu'un s'est absenté : sa page s'est peut-être relue, et c'est lui qui revient.
    const absent = this.membres.size >= this.places && [...this.membres.values()].find((m) => !m.present);
    if (absent) this.oublier(absent);
    const membre = { id, n, present: true };
    this.membres.set(id, membre);
    membre.lien = new Lien({
      initiateur: this.role === 'hote',
      parServeur: { dire: (pli) => this.ligne.dire({ a: membre.n, m: pli }), envoyer: (octets) => this.ligne.envoyer(membre.n, octets) },
      surMessage: (message) => { if (this.membres.get(id) === membre) this.rappels.surMessage?.(membre, message); },
      surOctets: (octets) => this.rappels.surOctets?.(membre, octets),
      surEtat: () => this.rappels.surPresence?.(membre),
      surFin: () => this.oublier(membre),
      ...this.options.lien,
    });
    membre.lien.entendu = performance.now();
    this.rappels.surArrivee?.(membre);
  }

  signaler(membre, present) {
    if (!membre || membre.present === present) return;
    membre.present = present;
    this.rappels.surPresence?.(membre);
  }

  // Le code change toutes les minutes, tant qu'il reste une place.
  renouveler() {
    this.ligne.dire({ t: 'code' });
  }

  veiller() {
    const maintenant = performance.now();
    if (this.role === 'hote' && !this.complet && this.ligne.ouverte && (!this.code || maintenant >= this.code.fin)) this.renouveler();
    for (const membre of this.membres.values()) if (membre.lien.silence > ABSENCE) this.oublier(membre);
  }

  // Parti pour de bon.
  oublier(membre) {
    if (this.membres.get(membre.id) !== membre) return;
    this.membres.delete(membre.id);
    membre.lien.fermer();
    this.rappels.surDepart?.(membre);
  }

  dire(message) {
    for (const { lien } of this.membres.values()) lien.dire(message);
  }

  fermer() {
    this.ferme = true;
    clearInterval(this.veille);
    for (const { lien } of this.membres.values()) lien.partir();
    this.membres.clear();
    this.ligne.fermer();
  }
}
