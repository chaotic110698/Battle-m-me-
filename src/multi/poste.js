// Un poste : cet appareil est prêté à un tournoi, et joue les matchs que lui envoie la régie (regie.js). Aucun écran ici
// (voir service.js).
import { VERSION, areneDe, combattantDe, inedites, manchesDe, pseudoDe, reglesDe, salonDe, texteDe } from './recu.js';
import { decide } from './tournoi.js';

// Un ordre : { numero, cote, ou, salon, match, joue }. `match` est une feuille de match (feuille.js) ; `joue` : la régie sait
// déjà comment il a fini ; le reste, voir regie.js.
function ordreDe(lu) {
  if (!Number.isInteger(lu?.numero)) return null;
  const match = {
    nom: texteDe(lu.nom),
    requises: [1, 2, 3].includes(lu.requises) ? lu.requises : 1,
    regles: reglesDe(lu.regles),
    arene: areneDe(lu.arene),
    manches: manchesDe(lu.manches),
    joueurs: [0, 1].map((i) => ({ nom: pseudoDe(lu.joueurs?.[i]?.nom) || `Joueur ${i + 1}`, combattant: combattantDe(lu.joueurs?.[i]?.combattant) })),
  };
  return {
    numero: lu.numero,
    cote: [0, 1].includes(lu.cote) ? lu.cote : null,
    ou: texteDe(lu.ou),
    salon: salonDe(lu.salon),
    match,
    joue: decide(match),
  };
}

export class Poste {
  // `transmettre(etat)` : vers la régie. `places()` : combien de joueurs peuvent se battre ici. `surChangement(quoi)` :
  // 'ordre' (un match arrive), 'suite' (il a changé), 'retire' (il n'a plus lieu ici), ou 'attente' (tout le reste).
  constructor({ transmettre, places, surChangement = () => {} }) {
    Object.assign(this, { transmettre, places, surChangement });
    this.nom = '';
    this.suivants = [];
    this.champion = null;
    this.ordre = null; // le match qu'on joue
    this.voulu = null; // l'ordre que la régie donne en ce moment
    this.rendu = false; // on en a fini avec lui : on attend que la régie le reprenne
    this.dit = null;
    this.vider();
  }

  vider() {
    Object.assign(this, { ordre: null, rendu: false, etape: null, salon: null, reporte: false });
  }

  // Quelqu'un a-t-il gagné ce match ?
  get fini() {
    return decide(this.ordre.match);
  }

  get etat() {
    const { ordre, etape, salon, reporte } = this;
    return {
      t: 'etat', version: VERSION, places: this.places(), numero: ordre?.numero ?? null, etape, salon, reporte,
      manches: ordre?.match.manches ?? [],
      combattants: ordre?.match.joueurs.map((j) => j.combattant) ?? [null, null],
    };
  }

  // `repeter` : même si rien n'a changé.
  dire(repeter = false) {
    const { etat } = this;
    const dit = JSON.stringify(etat);
    if (dit === this.dit && !repeter) return;
    this.dit = dit;
    this.transmettre(etat);
  }

  // Où l'on en est : { etape }, { salon }… ou rien, si c'est la feuille de match qui a changé.
  signaler(etat = {}) {
    Object.assign(this, etat);
    this.dire();
  }

  recevoir({ nom, ordre, suivants, champion }) {
    this.nom = texteDe(nom);
    this.suivants = (Array.isArray(suivants) ? suivants : []).slice(0, 5).map(texteDe);
    this.champion = pseudoDe(champion) || null;
    this.voulu = ordreDe(ordre);
    this.obeir();
  }

  // On en a fini avec ce match : il est joué, ou `reporte`. La régie doit encore l'apprendre.
  rendre(reporte = false) {
    Object.assign(this, { rendu: true, reporte });
    this.obeir();
  }

  // Se conforme à ce que veut la régie. Un match fini reste ici tant que ses joueurs en regardent les résultats, ou la fin :
  // la régie l'apprend parfois de l'autre poste avant qu'ils ne l'aient vue.
  obeir() {
    const { ordre, voulu } = this;
    let quoi = 'attente';
    if (ordre && voulu?.numero === ordre.numero && !(voulu.joue && this.rendu)) {
      const { manches } = voulu.match;
      ordre.match.manches = [...manches, ...inedites(manches, ordre.match.manches)];
      Object.assign(ordre, { salon: voulu.salon, ou: voulu.ou });
      quoi = 'suite';
    } else if (ordre && (this.rendu || !this.fini)) {
      if (!this.rendu) quoi = 'retire';
      this.vider();
    }
    if (!this.ordre && voulu && !voulu.joue && quoi !== 'retire') {
      this.ordre = voulu;
      quoi = 'ordre';
    }
    this.dire();
    this.surChangement(quoi);
  }
}
