// La partie : une arène et une liste de combattants, avancée image par image.
import { Combattant } from './combattant.js';
import { resoudreCoups } from './combat.js';
import { vivreMarais } from './marais.js';
import { vivreEvolution } from './evolution.js';
import { vivreElan } from './elan.js';
import { vivreReveil } from './reveil.js';
import { vivreChamps } from './gravite.js';
import { avancerProjectiles } from './projectiles.js';
import { avancerZones, ralentir } from './temps.js';
import { intentionsVides } from './intentions.js';
import { IMAGES_PAR_SECONDE } from '../data/config.js';
import { REGLES_ENTRAINEMENT } from '../data/regles.js';

export class Monde {
  constructor(arene, participants, regles = {}) {
    this.arene = arene;
    this.regles = { ...REGLES_ENTRAINEMENT, ...regles };
    this.imagesRestantes = this.regles.mode === 'temps' || this.regles.limiteTemps
      ? this.regles.duree * IMAGES_PAR_SECONDE : null;
    this.resultat = null; // rempli à la fin du combat
    this.projectiles = []; // les tirs en vol (projectiles.js)
    this.zones = []; // là où le temps ralentit (temps.js), où la gravité augmente (gravite.js)
    this.numeroTir = 0;
    this.combattants = participants.map(
      (p, i) => new Combattant({ id: i, emplacement: arene.emplacements[i], regles: this.regles, ...p }),
    );
  }

  // `intentions[i]` commande le combattant i ; absent = il ne fait rien (mannequin).
  avancer(intentions = []) {
    const evenements = [];
    if (this.resultat) return evenements;
    ralentir(this);
    this.combattants.forEach((c, i) => c.avancer(intentions[i] ?? intentionsVides(), this.arene, evenements));
    resoudreCoups(this.combattants, evenements);
    avancerZones(this, evenements);
    vivreChamps(this);
    avancerProjectiles(this, evenements);
    vivreMarais(this);
    vivreEvolution(this);
    vivreElan(this);
    vivreReveil(this);
    for (const c of this.combattants) {
      for (const type of c.signaux.splice(0)) evenements.push({ type, id: c.id, x: c.x, y: c.y + 1 });
    }

    const { gauche, droite, bas, haut } = this.arene.limites;
    for (const c of this.combattants) {
      if (c.estKO || c.elimine) continue;
      const sorti = c.x < gauche || c.x > droite || c.y < bas || c.y > haut;
      const epuise = this.regles.mode === 'pv' && c.pvRestants <= 0;
      if (sorti || epuise) this.ko(c, evenements);
    }

    if (this.imagesRestantes !== null) this.imagesRestantes -= 1;
    this.verifierFin();
    return evenements;
  }

  ko(victime, evenements) {
    const auteur = this.combattants[victime.dernierAttaquant];
    victime.chutes += 1;
    if (auteur) auteur.kos += 1;
    if (this.regles.mode === 'vies' || this.regles.mode === 'pv') victime.vies -= 1;
    victime.ejecter(evenements);
  }

  verifierFin() {
    const restants = this.combattants.filter((c) => !c.elimine);
    const tempsEcoule = this.imagesRestantes !== null && this.imagesRestantes <= 0;
    const unSeul = (this.regles.mode === 'vies' || this.regles.mode === 'pv') && restants.length <= 1;
    if (!tempsEcoule && !unSeul) return;

    // Classement : au temps, KO infligés moins chutes ; sinon vies, puis état de santé.
    const note = this.regles.mode === 'temps'
      ? (c) => [c.kos - c.chutes]
      : (c) => [c.vies, this.regles.mode === 'pv' ? c.pvRestants : -c.pourcentage];
    const comparer = (a, b) => note(b).reduce((r, v, i) => r || v - note(a)[i], 0);
    const classement = [...this.combattants].sort(comparer);
    const egalite = classement.length > 1 && comparer(classement[0], classement[1]) === 0;
    this.resultat = { gagnant: egalite ? null : classement[0].id, classement: classement.map((c) => c.id) };
  }
}
