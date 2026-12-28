// Des messages qui arrivent tous, une seule fois et dans l'ordre, même si le chemin qu'ils prennent change ou se coupe en
// route : chacun porte un numéro, et on le répète tant que l'autre n'a pas dit l'avoir reçu.
export class Courrier {
  // `transmettre(pli)` : envoie sans garantie. `remettre(contenu)` : le prochain message de l'autre, à son tour.
  // `surOubli()` : l'autre a tout recommencé de zéro, après nous avoir crus partis. Cette conversation-ci est perdue.
  constructor({ transmettre, remettre, surOubli = () => {} }) {
    Object.assign(this, { transmettre, remettre, surOubli });
    this.nom = Math.random().toString(36).slice(2, 10); // celui de cette conversation, vue d'ici
    this.sien = null;
    this.partis = []; // sans réponse encore : [numéro, contenu]
    this.numero = 0;
    this.recus = 0; // ceux de l'autre sont tous arrivés jusqu'à ce numéro
    this.enAvance = new Map(); // arrivés avant ceux qui les précèdent
  }

  dire(contenu) {
    this.numero += 1;
    this.partis.push([this.numero, contenu]);
    this.transmettre({ q: this.nom, i: this.numero, v: this.recus, c: contenu });
  }

  arrive(pli) {
    const { q, i, v, c } = pli ?? {};
    if (!Number.isInteger(v)) return;
    this.sien ??= q;
    if (q !== this.sien) {
      this.surOubli();
      return;
    }
    this.partis = this.partis.filter(([numero]) => numero > v);
    if (!Number.isInteger(i)) return; // un simple accusé de réception
    if (i > this.recus && i < this.recus + 1000) this.enAvance.set(i, c);
    const pretes = [];
    while (this.enAvance.has(this.recus + 1)) {
      this.recus += 1;
      pretes.push(this.enAvance.get(this.recus));
      this.enAvance.delete(this.recus);
    }
    this.transmettre({ q: this.nom, v: this.recus });
    pretes.forEach((contenu) => this.remettre(contenu));
  }

  // À appeler de temps en temps, et dès qu'un chemin s'ouvre.
  repeter() {
    for (const [i, c] of this.partis) this.transmettre({ q: this.nom, i, v: this.recus, c });
  }
}
