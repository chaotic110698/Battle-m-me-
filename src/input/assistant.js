// « Configurer ma manette » : on demande chaque bouton, l'un après l'autre, et on en déduit un plan
// (voir dispositions.js). Sert quand le navigateur range une manette dans un ordre inconnu.
import { nomBouton } from '../ui/libelles.js';

// Les textes se lisent au moment de les montrer : les noms des boutons dépendent de la manette.
const bouton = (i) => ({ bouton: i, get texte() { return `Appuyez sur ${nomBouton(i)}`; } });
const stick = (axe, texte) => ({ axe, texte, genre: 'a' });

export const ETAPES = [
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15].map(bouton),
  stick(0, 'Poussez le stick gauche vers la droite'),
  stick(1, 'Poussez le stick gauche vers le bas'),
  stick(2, 'Poussez le stick droit vers la droite'),
  stick(3, 'Poussez le stick droit vers le bas'),
  { bouton: 10, get texte() { return `Enfoncez le stick gauche comme un bouton (${nomBouton(10)})`; }, genre: 'b' },
];
const DUREE_ETAPE = 12000; // ms avant de passer un bouton qui n'existe pas
const POUSSE = 0.65;

export class Assistant {
  // `suivi` : la manette observée par manettes.js, avec ses valeurs brutes.
  constructor(suivi, maintenant) {
    this.suivi = suivi;
    this.numero = 0;
    this.plan = { boutons: {}, axes: [] };
    this.utilisees = new Set();
    this.relache = false; // on attend que tout soit relâché avant d'écouter
    this.limite = maintenant + DUREE_ETAPE;
    this.dejaVu = false; // ce bouton a déjà servi
  }

  get etape() {
    return ETAPES[this.numero] ?? null;
  }

  // Ce qui est actionné à cet instant, sous forme de sources.
  actionnees() {
    const { brute, repos } = this.suivi;
    const sources = brute.buttons.flatMap((b, i) => (b.pressed || b.value > 0.5 ? [`b${i}`] : []));
    brute.axes.forEach((v, i) => {
      const genre = repos.genre(i);
      if (genre === 'gachette' && v > 0) sources.push(`g${i}`);
      if (genre === 'stick' && Math.abs(v) > POUSSE) sources.push(`a${i}${v > 0 ? '+' : '-'}`);
      if (genre === 'croix' && Math.abs(v) <= 1.05) {
        const sens = Math.round((v + 1) * 3.5) % 8;
        if (sens % 2 === 0) sources.push(`c${i}:${sens}`);
      }
    });
    return sources;
  }

  maj(maintenant) {
    if (!this.etape) return;
    const sources = this.actionnees();
    if (!sources.length) {
      this.relache = true;
      this.dejaVu = false;
    }
    if (maintenant > this.limite) return this.suivante(null, maintenant);
    if (!this.relache || !sources.length) return;
    const { genre } = this.etape; // un clic de stick l'incline un peu : on n'écoute que ce qu'on attend
    const possibles = genre ? sources.filter((s) => s[0] === genre) : sources;
    const libre = possibles.find((s) => !this.utilisees.has(s));
    this.dejaVu = !libre && possibles.length > 0;
    if (libre) this.suivante(libre, maintenant);
  }

  suivante(source, maintenant) {
    const { bouton: i, axe } = this.etape;
    if (source) {
      // Une gâchette est souvent à la fois un bouton et un axe : les deux sont pris.
      for (const s of this.actionnees()) this.utilisees.add(s);
      if (axe === undefined) this.plan.boutons[i] = source;
      else this.plan.axes[axe] = source;
    }
    this.numero += 1;
    this.relache = false;
    this.dejaVu = false;
    this.limite = maintenant + DUREE_ETAPE;
    if (this.etape) return;
    // Ce qui n'a pas été donné garde ce que le jeu avait deviné, si la place est encore libre.
    const { devine } = this.suivi;
    this.plan.axes = [0, 1, 2, 3].map((a) => this.plan.axes[a] ?? devine.axes[a]);
    for (const clic of [10, 11, 16]) {
      const s = devine.boutons[clic];
      if (s && !this.plan.boutons[clic] && !this.utilisees.has(s)) this.plan.boutons[clic] = s;
    }
  }
}
