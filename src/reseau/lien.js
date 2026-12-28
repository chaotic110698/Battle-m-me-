// Le fil avec un autre appareil. Il passe d'abord par le serveur, puis directement d'un appareil à l'autre dès que leur
// réseau le permet (WebRTC), et revient au serveur si ce chemin se coupe. Qui s'en sert ne voit pas la différence.
//   `dire(message)` : arrive toujours, et dans l'ordre.      `envoyer(octets)` : au plus vite, sans garantie.
import { Courrier } from './courrier.js';

const STUN = 'stun:stun.cloudflare.com:3478'; // dit à chacun son adresse vue de l'extérieur ; gratuit
const BATTEMENT = 1000; // ms entre deux mesures du trajet
const MUET = 2500; // ms sans rien recevoir en direct : ce chemin est coupé
const ESSAI = 9000; // ms pour établir la liaison directe, avant de recommencer
const REPRISE = 3000; // ms laissées à un chemin coupé pour se rétablir, avant d'en chercher un autre
const DETOUR = 33; // ms entre deux envois rapides par le serveur, pour ménager celui-ci
const DETOUR_LENT = 5000; // ms entre deux mesures par le serveur

const [ALLER, RETOUR] = [2, 3]; // premiers octets des mesures ; les paquets de commandes commencent par 1

export class Lien {
  // `initiateur` : un seul des deux propose la liaison directe. `parServeur` : { dire(m), envoyer(octets) }.
  // `surEtat()` : on change de chemin. `surFin()` : l'autre s'en va, ou nous a oubliés.
  constructor({ initiateur, parServeur, surMessage, surOctets, surEtat = () => {}, surFin = () => {}, Rtc = globalThis.RTCPeerConnection }) {
    Object.assign(this, { initiateur, parServeur, surMessage, surOctets, surEtat, surFin, Rtc });
    this.courrier = new Courrier({ transmettre: (pli) => this.poster(pli), remettre: (contenu) => this.recevoirMessage(contenu), surOubli: surFin });
    this.direct = false; // les deux canaux sont ouverts, et l'on s'y entend
    this.entendu = 0; // dernier signe de l'autre, par n'importe quel chemin
    this.entenduDirect = 0;
    this.trajet = null; // ms, aller et retour, en moyenne
    this.gigue = 0; // ms, écart habituel à cette moyenne
    this.essai = 0; // chaque tentative a son numéro : les réponses en retard d'une autre ne comptent pas
    this.dernierEnvoi = -Infinity;
    this.derniereMesure = -Infinity;
    this.horloge = setInterval(() => this.battre(), BATTEMENT);
    if (initiateur) this.tenter();
  }

  // Depuis combien de temps n'a-t-on rien reçu de lui ? En millisecondes.
  get silence() {
    return performance.now() - this.entendu;
  }

  // ---------- les deux chemins ----------
  dire(message) {
    this.courrier.dire({ m: message });
  }

  poster(pli) {
    if (this.direct) this.ecrire('messages', JSON.stringify(pli));
    else this.parServeur.dire(pli);
  }

  ecrire(nom, contenu) {
    const canal = this.canaux[nom];
    if (canal.readyState !== 'open') return;
    try {
      canal.send(contenu);
    } catch { /* plein, ou en train de se fermer : ce sera répété */ }
  }

  // Par le serveur, un paquet trop rapproché du précédent n'est pas envoyé : le suivant dira tout ce qu'il disait.
  envoyer(octets) {
    if (this.direct) {
      if (this.canaux.commandes.bufferedAmount < 8000) this.ecrire('commandes', octets);
      return;
    }
    const maintenant = performance.now();
    if (maintenant - this.dernierEnvoi < DETOUR) return;
    this.dernierEnvoi = maintenant;
    this.parServeur.envoyer(octets);
  }

  // Le serveur nous transmet quelque chose de lui : un pli, ou des octets.
  recevoirPli(pli) {
    this.entendu = performance.now();
    this.courrier.arrive(pli);
  }

  recevoir(octets) {
    this.entendu = performance.now();
    if (octets[0] === ALLER) {
      const reponse = octets.slice();
      reponse[0] = RETOUR;
      if (this.direct) this.ecrire('commandes', reponse);
      else this.parServeur.envoyer(reponse);
    } else if (octets[0] === RETOUR && octets.length === 9) this.mesurer(performance.now() - new DataView(octets.buffer, octets.byteOffset).getFloat64(1));
    else this.surOctets(octets);
  }

  recevoirMessage(contenu) {
    if (contenu?.fin) this.surFin();
    else if (contenu?.s) this.negocier(contenu.s);
    else this.surMessage(contenu?.m);
  }

  // ---------- la mesure du trajet ----------
  battre() {
    const maintenant = performance.now();
    this.courrier.repeter();
    if (this.direct && maintenant - this.entenduDirect > MUET) this.perdreDirect();
    if (this.initiateur && !this.direct && maintenant - this.debutEssai > ESSAI) this.tenter();
    if (!this.direct && maintenant - this.derniereMesure < DETOUR_LENT) return;
    this.derniereMesure = maintenant;
    const octets = new Uint8Array(9);
    octets[0] = ALLER;
    new DataView(octets.buffer).setFloat64(1, maintenant);
    if (this.direct) this.ecrire('commandes', octets);
    else this.parServeur.envoyer(octets);
  }

  mesurer(ms) {
    if (!(ms >= 0 && ms < 10000)) return;
    const ecart = this.trajet === null ? 0 : Math.abs(ms - this.trajet);
    this.trajet = this.trajet === null ? ms : this.trajet + (ms - this.trajet) * 0.25;
    this.gigue += (ecart - this.gigue) * 0.25;
  }

  // ---------- la liaison directe ----------
  tenter() {
    if (!this.Rtc) return; // ce navigateur n'en est pas capable : on reste sur le serveur
    this.essai += 1;
    this.debutEssai = performance.now();
    const pc = this.preparer(this.essai);
    pc.setLocalDescription().then(() => this.signaler(pc, { description: pc.localDescription })).catch(() => {});
  }

  preparer(essai) {
    this.raccrocher();
    const pc = this.pc = new this.Rtc({ iceServers: [{ urls: STUN }] });
    this.enAttente = []; // les chemins proposés avant la description
    const canal = (nom, id, options) => {
      const c = pc.createDataChannel(nom, { negotiated: true, id, ...options });
      c.binaryType = 'arraybuffer';
      c.onopen = () => this.accueillir(pc);
      c.onclose = () => { if (pc === this.pc) this.perdreDirect(); };
      return c;
    };
    this.canaux = { commandes: canal('commandes', 1, { ordered: false, maxRetransmits: 0 }), messages: canal('messages', 2) };
    this.canaux.commandes.onmessage = ({ data }) => { if (this.ecouter(pc)) this.recevoir(new Uint8Array(data)); };
    this.canaux.messages.onmessage = ({ data }) => { if (this.ecouter(pc)) this.recevoirPli(lirePli(data)); };
    pc.onicecandidate = ({ candidate }) => { if (candidate) this.signaler(pc, { chemin: candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc === this.pc && ['failed', 'closed'].includes(pc.connectionState)) this.perdreDirect(); };
    pc.essai = essai;
    return pc;
  }

  ecouter(pc) {
    if (pc !== this.pc) return false;
    this.entenduDirect = performance.now();
    this.accueillir(pc); // on l'avait cru coupé
    return true;
  }

  signaler(pc, signal) {
    if (pc === this.pc) this.courrier.dire({ s: { essai: pc.essai, ...signal } });
  }

  async negocier({ essai, description, chemin }) {
    try {
      if (description?.type === 'offer' && !this.initiateur) {
        const pc = this.preparer(essai);
        await pc.setRemoteDescription(description);
        await pc.setLocalDescription();
        this.signaler(pc, { description: pc.localDescription });
        this.suivreChemins(pc);
      } else if (this.pc?.essai !== essai) return;
      else if (description) {
        await this.pc.setRemoteDescription(description);
        this.suivreChemins(this.pc);
      } else if (chemin) {
        this.enAttente.push(chemin);
        if (this.pc.remoteDescription) this.suivreChemins(this.pc);
      }
    } catch { /* cette tentative ne mènera nulle part ; la prochaine, peut-être */ }
  }

  suivreChemins(pc) {
    if (pc !== this.pc) return;
    for (const chemin of this.enAttente.splice(0)) pc.addIceCandidate(chemin).catch(() => {});
  }

  accueillir(pc) {
    if (pc !== this.pc || this.direct || Object.values(this.canaux).some((c) => c.readyState !== 'open')) return;
    Object.assign(this, { direct: true, entenduDirect: performance.now(), trajet: null, gigue: 0, derniereMesure: -Infinity });
    this.courrier.repeter();
    this.surEtat();
  }

  perdreDirect() {
    if (!this.direct) return;
    Object.assign(this, { direct: false, trajet: null, gigue: 0, derniereMesure: -Infinity, debutEssai: performance.now() - ESSAI + REPRISE });
    this.courrier.repeter();
    this.surEtat();
  }

  raccrocher() {
    const { pc } = this;
    this.pc = null;
    this.direct = false;
    pc?.close();
  }

  // On s'en va. On le dit par tous les chemins : aucun ne sera encore là pour le répéter.
  partir() {
    const { direct } = this;
    this.courrier.dire({ fin: true });
    this.direct = false;
    if (direct) this.courrier.repeter();
    this.direct = direct;
    clearInterval(this.horloge);
    setTimeout(() => this.fermer(), 400); // le temps que cela parte
  }

  fermer() {
    clearInterval(this.horloge);
    this.raccrocher();
  }
}

function lirePli(texte) {
  try {
    return JSON.parse(texte);
  } catch {
    return null;
  }
}
