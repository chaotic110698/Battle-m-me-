// Les salons : un hôte, ses invités, et le code qui permet d'entrer. L'hôte demande un nouveau code chaque minute ; ceux
// qui sont déjà entrés n'en ont plus besoin, même pour revenir après une coupure.
//
// Entre deux messages, cet objet s'endort et oublie tout, sauf ce qui est attaché à chaque connexion :
//   hôte   : { role, salon, n: 0, places, codes: [[code, fin], …] }     invité : { role, salon, n, id }
// Ce qu'il fait suivre, il ne le lit pas.

export const SIGNES = 'CDFGHJKLMNPQRTVWX34679'; // sans voyelle (aucun mot ne se forme), sans signe que l'on prend pour un autre
export const LONGUEUR = 4;
const DUREE = 60; // secondes d'un code à l'écran
const SURSIS = 20; // et encore, pour qui était en train de le taper
const SILENCE = 50000; // ms sans signe de vie : cette connexion est morte
const LIMITES = { salons: 100, invites: 16, taille: 100000, parSeconde: 120, essais: 12 };

export class Salons {
  constructor(ctx) {
    this.ctx = ctx;
    this.essais = new Map(); // adresse → [codes faux, depuis quand]
    this.debits = new WeakMap(); // connexion → [messages, seconde]
    // Les appareils disent « ping » de temps en temps. La réponse part sans réveiller personne.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  fetch(requete) {
    const [client, connexion] = Object.values(new WebSocketPair());
    this.recevoir(connexion, Object.fromEntries(new URL(requete.url).searchParams));
    return new Response(null, { status: 101, webSocket: client });
  }

  recevoir(connexion, demande) {
    const refus = demande.role === 'hote' ? this.ouvrir(connexion, demande) : this.entrer(connexion, demande);
    if (!refus) return;
    // Une page ne voit pas pourquoi une connexion est refusée : on l'accepte, on le lui dit, et on raccroche.
    connexion.accept();
    dire(connexion, { t: 'refus', raison: refus });
    connexion.close(4000, refus);
  }

  // ---------- entrer ----------
  // Le salon d'un hôte porte son identité : il le retrouve en revenant avec la même clé.
  ouvrir(connexion, { id, places }) {
    const ancien = this.hote(id);
    if (!ancien && this.vivantes('hote').length >= LIMITES.salons) return 'plein';
    ancien?.close(4001, 'remplacee');
    const combien = Math.min(LIMITES.invites, Math.max(1, Number(places) || 1));
    this.accepter(connexion, { role: 'hote', salon: id, n: 0, places: combien, codes: ancien ? lire(ancien).codes : [] });
    dire(connexion, { t: 'salon', salon: id, n: 0, invites: this.invites(id).map((i) => fiche(lire(i))) });
    for (const invite of this.invites(id)) dire(invite, { t: 'hote', la: true });
    return null;
  }

  // Un invité entre avec le code du moment, ou revient dans le salon qu'il connaît déjà.
  entrer(connexion, { id, code, salon, ip }) {
    this.veiller(Date.now()); // qui s'est éteint sans rien dire ne garde pas sa place
    let cible = salon;
    if (!cible) {
      if (this.tropDEssais(ip)) return 'patience';
      cible = this.trouver(code.toUpperCase());
      if (!cible) {
        this.compterEssai(ip);
        return 'code';
      }
    }
    const hote = this.hote(cible);
    const presents = this.invites(cible);
    const ancien = presents.find((i) => lire(i).id === id);
    if (!hote) return 'ferme'; // parti, ou pas encore revenu
    if (!ancien && presents.length >= lire(hote).places) return 'complet';
    const pris = presents.filter((i) => i !== ancien).map((i) => lire(i).n);
    const n = ancien ? lire(ancien).n : Array.from({ length: LIMITES.invites }, (_, i) => i + 1).find((i) => !pris.includes(i));
    ancien?.close(4001, 'remplacee');
    this.accepter(connexion, { role: 'invite', salon: cible, n, id });
    dire(connexion, { t: 'salon', salon: cible, n });
    dire(hote, { t: 'arrivee', ...fiche({ n, id }) });
    return null;
  }

  accepter(connexion, attache) {
    this.ctx.acceptWebSocket(connexion, [attache.salon, attache.role]);
    connexion.serializeAttachment(attache);
  }

  // ---------- retrouver ----------
  vivantes(etiquette) {
    return this.ctx.getWebSockets(etiquette).filter((c) => c.readyState === 1);
  }

  hote(salon) {
    return this.vivantes(salon).find((c) => lire(c).role === 'hote');
  }

  invites(salon) {
    return this.vivantes(salon).filter((c) => lire(c).role === 'invite');
  }

  trouver(code) {
    const maintenant = Date.now();
    const hote = code.length === LONGUEUR && this.vivantes('hote').find((c) => lire(c).codes.some(([valeur, fin]) => valeur === code && fin > maintenant));
    return hote ? lire(hote).salon : null;
  }

  // ---------- le code ----------
  renouveler(connexion) {
    const attache = lire(connexion);
    const maintenant = Date.now();
    this.veiller(maintenant, connexion);
    // Celui que l'on remplace vaut encore un instant.
    const codes = attache.codes.map(([valeur, fin]) => [valeur, Math.min(fin, maintenant + SURSIS * 1000)]).filter(([, fin]) => fin > maintenant).slice(-1);
    let code;
    do code = [...crypto.getRandomValues(new Uint32Array(LONGUEUR))].map((n) => SIGNES[n % SIGNES.length]).join('');
    while (this.trouver(code));
    codes.push([code, maintenant + (DUREE + SURSIS) * 1000]);
    connexion.serializeAttachment({ ...attache, codes });
    dire(connexion, { t: 'code', code, duree: DUREE });
  }

  // On ne devine pas un code en les essayant tous.
  tropDEssais(ip) {
    const [combien, debut] = this.essais.get(ip) ?? [0, 0];
    return combien >= LIMITES.essais && Date.now() - debut < 60000;
  }

  compterEssai(ip) {
    const maintenant = Date.now();
    for (const [autre, [, debut]] of this.essais) if (maintenant - debut >= 60000) this.essais.delete(autre);
    const [combien, debut] = this.essais.get(ip) ?? [0, maintenant];
    this.essais.set(ip, [combien + 1, debut]);
  }

  // Un téléphone éteint ne raccroche pas toujours. Sans signe de vie, on raccroche pour lui. `vivante` : celle qui nous parle.
  veiller(maintenant, vivante = null) {
    for (const connexion of this.ctx.getWebSockets()) {
      if (connexion === vivante) continue;
      const { depuis } = lire(connexion);
      const dernier = this.ctx.getWebSocketAutoResponseTimestamp(connexion)?.getTime() ?? depuis;
      if (dernier && maintenant - dernier > SILENCE) {
        connexion.close(4002, 'silence');
        this.partir(connexion);
      } else if (!dernier) connexion.serializeAttachment({ ...lire(connexion), depuis: maintenant });
    }
  }

  // ---------- les messages ----------
  // Du texte : { a: numéro, … } part vers ce membre du salon ; le reste s'adresse au serveur.
  // Des octets : le premier dit à qui, et devient de qui.
  webSocketMessage(connexion, message) {
    const { salon, n, role } = lire(connexion);
    const taille = message.length ?? message.byteLength;
    if (taille > LIMITES.taille || this.tropVite(connexion)) {
      connexion.close(4003, 'excessif');
      this.partir(connexion);
      return;
    }
    if (typeof message !== 'string') {
      const octets = new Uint8Array(message);
      const vers = this.membre(salon, octets[0]);
      octets[0] = n;
      if (vers !== connexion) vers?.send(octets);
      return;
    }
    let contenu;
    try {
      contenu = JSON.parse(message);
    } catch {
      return;
    }
    if (Number.isInteger(contenu?.a)) {
      const { a, ...reste } = contenu;
      const vers = this.membre(salon, a);
      if (vers !== connexion) vers && dire(vers, { ...reste, de: n });
    } else if (role === 'hote' && contenu?.t === 'code') this.renouveler(connexion);
  }

  membre(salon, n) {
    return this.vivantes(salon).find((c) => lire(c).n === n);
  }

  tropVite(connexion) {
    const seconde = Math.floor(Date.now() / 1000);
    const debit = this.debits.get(connexion);
    const combien = debit?.[1] === seconde ? debit[0] + 1 : 1;
    this.debits.set(connexion, [combien, seconde]);
    return combien > LIMITES.parSeconde;
  }

  // ---------- partir ----------
  webSocketClose(connexion, code) {
    try {
      connexion.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch { /* déjà raccrochée */ }
    this.partir(connexion);
  }

  webSocketError(connexion) {
    this.partir(connexion);
  }

  partir(connexion) {
    const { role, salon, n, id } = lire(connexion);
    if (role === 'hote') {
      if (!this.hote(salon)) for (const invite of this.invites(salon)) dire(invite, { t: 'hote', la: false });
    } else if (!this.invites(salon).some((i) => i !== connexion && lire(i).id === id)) {
      const hote = this.hote(salon);
      if (hote) dire(hote, { t: 'depart', ...fiche({ n, id }) });
    }
  }
}

const lire = (connexion) => connexion.deserializeAttachment() ?? {};
const fiche = ({ n, id }) => ({ n, id });

function dire(connexion, objet) {
  try {
    connexion.send(JSON.stringify(objet));
  } catch { /* elle vient de raccrocher */ }
}
