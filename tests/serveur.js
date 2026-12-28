// Le serveur du jeu en réseau (dossier serveur), joué dans la mémoire de cette machine : de fausses connexions, le vrai code.
import { createHash } from 'node:crypto';

globalThis.WebSocketRequestResponsePair ??= class { constructor(demande, reponse) { Object.assign(this, { demande, reponse }); } };
const { Salons, SIGNES, LONGUEUR } = await import('../serveur/src/salons.js');
export { SIGNES, LONGUEUR };

const bientot = (action) => setImmediate(action); // rien n'arrive dans l'instant

// Un bout de connexion. Côté page, il se manie comme un WebSocket ; côté serveur, comme ceux de Cloudflare.
class Bout {
  constructor() {
    Object.assign(this, { readyState: 1, autre: null, reseau: true });
  }

  send(message) {
    if (this.readyState !== 1) throw new Error('fermée');
    const copie = typeof message === 'string' ? message : new Uint8Array(message).slice().buffer;
    bientot(() => { if (this.reseau && this.autre.reseau) this.autre.arrive(copie); });
  }

  close(code = 1005, raison = '') {
    if (this.readyState > 1) return;
    this.readyState = 2;
    bientot(() => {
      this.readyState = 3;
      if (!this.reseau) return; // l'autre bout n'en saura rien
      const ouvert = this.autre.readyState < 2;
      this.autre.readyState = 3;
      if (ouvert) this.autre.ferme(code, raison);
    });
  }

  serializeAttachment(objet) { this.attache = JSON.stringify(objet); }
  deserializeAttachment() { return JSON.parse(this.attache ?? 'null'); }
  accept() {}
}

export class FauxServeur {
  constructor() {
    const connexions = this.connexions = []; // { bout, etiquettes, ping }
    const ctx = {
      acceptWebSocket: (bout, etiquettes) => connexions.push({ bout, etiquettes, ping: null }),
      getWebSockets: (etiquette) => connexions.filter((c) => c.bout.readyState < 3 && (!etiquette || c.etiquettes.includes(etiquette))).map((c) => c.bout),
      setWebSocketAutoResponse: () => {},
      getWebSocketAutoResponseTimestamp: (bout) => connexions.find((c) => c.bout === bout).ping,
    };
    this.salons = new Salons(ctx);
    this.ouvert = true;
  }

  // Une connexion de plus. Renvoie le bout de la page.
  connecter(demande) {
    const [page, serveur] = [new Bout(), new Bout()];
    [page.autre, serveur.autre] = [serveur, page];
    serveur.arrive = (message) => {
      if (message !== 'ping') this.salons.webSocketMessage(serveur, message);
      else {
        this.connexions.find((c) => c.bout === serveur).ping = new Date();
        serveur.send('pong');
      }
    };
    serveur.ferme = (code) => this.salons.webSocketClose(serveur, code);
    page.arrive = (data) => page.onmessage?.({ data });
    page.ferme = (code, reason) => page.onclose?.({ code, reason });
    this.salons.recevoir(serveur, { ip: '1.1.1.1', code: '', salon: '', places: '', ...demande });
    return page;
  }

  // À donner à la place de WebSocket : `new Prise('ws://ici/hote?cle=…')`.
  get Prise() {
    const serveur = this;
    return function Prise(adresse) {
      const { pathname, searchParams } = new URL(adresse);
      if (!serveur.ouvert) {
        const morte = new Bout();
        morte.readyState = 3;
        bientot(() => morte.onclose?.({ code: 1006 }));
        return morte;
      }
      const { cle, ...reste } = Object.fromEntries(searchParams);
      const page = serveur.connecter({ role: pathname.slice(1), id: createHash('sha256').update(cle).digest('hex').slice(0, 24), ...reste });
      serveur.derniere = page;
      return page;
    };
  }
}
