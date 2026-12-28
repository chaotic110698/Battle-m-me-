// La ligne avec le serveur (dossier `serveur` du dépôt) : on y ouvre un salon, ou l'on entre dans celui de quelqu'un.
// Coupée, elle se rétablit d'elle-même : on retrouve son salon grâce à sa clé, sans nouveau code.
const PING = 20000; // ms entre deux signes de vie
const REPONSE = 5000; // ms pour y répondre ; ensuite, la ligne est morte même si elle ne le sait pas encore
const REPRISES = [200, 700, 1500, 3000]; // ms avant chaque nouvel essai ; le dernier se répète
const ESSAIS = 3; // tentatives avant de dire que le serveur ne répond pas, tant qu'on n'y est jamais arrivé
const REMPLACEE = 4001; // ce que dit alors le serveur en raccrochant

export const nouvelleCle = () => [...crypto.getRandomValues(new Uint8Array(24))].map((o) => o.toString(16).padStart(2, '0')).join('');

export class Ligne {
  // `role` : 'hote' ou 'invite'. `code` : pour entrer la première fois ; inutile si l'on connaît le `salon`.
  // `places` : invités que l'hôte accepte.
  // `surMessage(objet)` : ce que dit le serveur, ou un membre du salon ({ de: numéro, m }). `surOctets(n, octets)`.
  // `surEtat(etat, raison)` : 'ouverte', 'coupee' (on essaie de revenir), 'refusee' (le serveur dit non), 'injoignable'.
  constructor({ adresse, role, code = '', salon = null, places = 1, cle = nouvelleCle(), surMessage, surOctets = () => {}, surEtat, Prise = globalThis.WebSocket }) {
    Object.assign(this, { adresse, role, code, places, cle, surMessage, surOctets, surEtat, Prise });
    this.salon = salon; // connu dès que l'on y est entré une fois
    this.n = null; // notre numéro dans ce salon ; l'hôte a le 0
    this.echecs = 0;
    this.fermee = false;
    this.eveil = () => { if (!globalThis.document?.hidden) this.verifier(); };
    globalThis.document?.addEventListener('visibilitychange', this.eveil);
    globalThis.window?.addEventListener('online', this.eveil);
    this.ouvrir();
  }

  get ouverte() {
    return this.prise?.readyState === 1 && this.salon !== null && this.entree;
  }

  ouvrir() {
    clearTimeout(this.reprise);
    const { role, cle, code, places, salon } = this;
    const qui = role === 'hote' ? { places } : salon ? { salon } : { code };
    const prise = this.prise = new this.Prise(`${this.adresse}/${role}?${new URLSearchParams({ cle, ...qui })}`);
    prise.binaryType = 'arraybuffer';
    this.entree = false; // le serveur ne nous a pas encore donné notre place
    this.refus = null;
    prise.onmessage = ({ data }) => { if (prise === this.prise) this.lire(data); };
    prise.onclose = ({ code: raison }) => {
      if (prise !== this.prise) return;
      if (raison === REMPLACEE) this.refus = 'remplacee'; // une autre page a pris cette place, avec la même clé
      this.couper();
    };
    prise.onerror = () => {}; // « close » suit toujours
    this.guetter(REPONSE * 2);
  }

  // Sans nouvelles d'ici là, on raccroche et on recommence.
  guetter(delai) {
    clearTimeout(this.garde);
    this.garde = setTimeout(() => this.couper(), delai);
  }

  // La page revient au premier plan, ou le réseau est revenu : la ligne a pu mourir sans rien dire.
  verifier() {
    if (this.fermee) return;
    if (this.ouverte) this.pinger(REPONSE / 2);
    else if (!this.prise) this.ouvrir();
  }

  pinger(patience = REPONSE) {
    clearTimeout(this.pouls);
    this.prise.send('ping');
    this.guetter(patience);
  }

  lire(data) {
    if (typeof data !== 'string') {
      const octets = new Uint8Array(data);
      if (octets.length) this.surOctets(octets[0], octets.subarray(1));
      return;
    }
    if (data === 'pong') {
      clearTimeout(this.garde);
      this.pouls = setTimeout(() => this.pinger(), PING);
      return;
    }
    let objet;
    try {
      objet = JSON.parse(data);
    } catch {
      return;
    }
    if (objet.t === 'refus') this.refus = objet.raison;
    else if (objet.t === 'salon') {
      Object.assign(this, { salon: objet.salon, n: objet.n, entree: true, echecs: 0 });
      clearTimeout(this.garde);
      this.pouls = setTimeout(() => this.pinger(), PING);
      this.surEtat('ouverte');
    }
    if (objet.t !== 'refus') this.surMessage(objet);
    else this.couper();
  }

  couper() {
    if (this.fermee) return;
    const { prise, refus } = this;
    this.prise = null;
    clearTimeout(this.garde);
    clearTimeout(this.pouls);
    if (prise) {
      prise.onclose = prise.onmessage = null;
      prise.close();
    }
    // Revenir dans un salon dont l'hôte s'est absenté : il va peut-être revenir aussi.
    if (refus && !(refus === 'ferme' && this.salon)) {
      this.fermer();
      this.surEtat('refusee', refus);
      return;
    }
    this.echecs += 1;
    if (!this.salon && this.echecs >= ESSAIS) {
      this.fermer();
      this.surEtat('injoignable');
      return;
    }
    if (this.salon && this.entree) this.surEtat('coupee');
    this.entree = false;
    this.reprise = setTimeout(() => this.ouvrir(), REPRISES[Math.min(this.echecs, REPRISES.length) - 1]);
  }

  // Au serveur, ou à un membre du salon : { a: numéro, m }.
  dire(objet) {
    if (this.ouverte) this.prise.send(JSON.stringify(objet));
  }

  envoyer(n, octets) {
    if (!this.ouverte) return;
    const message = new Uint8Array(octets.length + 1);
    message[0] = n;
    message.set(octets, 1);
    this.prise.send(message);
  }

  fermer() {
    this.fermee = true;
    for (const attente of [this.garde, this.pouls, this.reprise]) clearTimeout(attente);
    globalThis.document?.removeEventListener('visibilitychange', this.eveil);
    globalThis.window?.removeEventListener('online', this.eveil);
    if (this.prise) {
      this.prise.onclose = this.prise.onmessage = null;
      this.prise.close(1000);
    }
    this.prise = null;
  }
}
