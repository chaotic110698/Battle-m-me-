// Banc d'essai : une fausse manette PS5 pilote un vrai combat, sans navigateur ni rendu.
// Le chemin est celui du jeu : manette → intentions → reconnaissance → simulation.
import { Manette } from '../src/input/manette.js';
import { CommandesJoueur } from '../src/input/commandes.js';
import { SystemeCommandes } from '../src/commandes/systeme.js';
import { Monde } from '../src/sim/monde.js';
import { ARENE } from '../src/data/arena.js';
import { personnage } from '../src/data/personnages.js';
import { reglagesParDefaut } from '../src/reglages.js';

export const BORD = ARENE.plateformes[0].largeur / 2; // demi-largeur du grand sol
const BOUTONS = { croix: 0, rond: 1, carre: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, l3: 10 };
const SANS_CLAVIER = { tenue: () => false, appuyee: () => false };

// Une touche s'écrit { b: ['carre'], g: [x, y], d: [x, y] } : boutons, stick gauche, stick droit (y vers le haut).
export class Banc {
  constructor(joueur, { adversaire = 'stickman', regles } = {}) {
    this.pad = { id: 'DualSense', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false })) };
    const reglages = reglagesParDefaut();
    this.manette = new Manette(reglages);
    this.commandes = new CommandesJoueur(SANS_CLAVIER, reglages, this.manette);
    this.systeme = new SystemeCommandes();
    this.monde = new Monde(ARENE, [
      { nom: 'J1', moveset: personnage(joueur).moveset },
      { nom: 'Mannequin', moveset: personnage(adversaire).moveset },
    ], regles);
    [this.j, this.m] = this.monde.combattants;
    this.evenements = [];
    this.commandesVues = [];
    this.lances = []; // noms des coups lancés, dans l'ordre
    this.jouer(null, 2); // les pieds touchent le sol
  }

  // Joue `images` images avec cette entrée ; renvoie les évènements de cette période.
  jouer(entree, images = 1, intentionsMannequin) {
    const debut = this.evenements.length;
    const { b = [], g = [0, 0], d = [0, 0] } = entree ?? {};
    this.pad.axes = [g[0], -g[1], d[0], -d[1]];
    this.pad.buttons.forEach((bouton, i) => { bouton.pressed = b.some((nom) => BOUTONS[nom] === i); });
    for (let i = 0; i < images; i += 1) {
      this.lireManette();
      const intentions = this.commandes.intentions();
      const vues = this.systeme.analyser(this.commandes.brut(), this.j, ARENE, [this.m]);
      this.systeme.appliquer(vues, intentions);
      this.commandesVues.push(...vues.map((v) => v.id));
      const avant = this.j.action;
      this.evenements.push(...this.monde.avancer([intentions, intentionsMannequin]));
      if (this.j.action && this.j.action !== avant) this.lances.push(this.j.attaqueEnCours.nom);
      this.manette.vider();
    }
    return this.evenements.slice(debut);
  }

  lireManette() {
    const origine = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [this.pad] } });
    this.manette.lire();
    Object.defineProperty(globalThis, 'navigator', origine);
  }

  // Appui bref : le bouton est tenu 3 images, puis relâché. Le stick reste incliné.
  appuyer(bouton, { g, d, tenir = 3 } = {}) {
    return [...this.jouer({ b: [bouton].flat(), g, d }, tenir), ...this.jouer({ g, d }, 1)];
  }

  // Avance jusqu'à ce que `condition` soit vraie (ou `max` images).
  jusqua(condition, max = 200, entree = null) {
    for (let i = 0; i < max; i += 1) {
      if (condition(this)) return i;
      this.jouer(entree);
    }
    throw new Error('situation jamais atteinte');
  }

  placer({ x = -0.6, y = 0, sens = 1, xm = 0.6, ym = 0, pct = 0 } = {}) {
    this.j.placer({ x, y, sens });
    this.m.placer({ x: xm, y: ym, sens: -1 });
    this.m.pourcentage = pct;
    this.j.pourcentage = 0;
    this.m.bouclier = 3;
    this.jouer(null, 1);
    this.evenements.length = 0;
    this.lances.length = 0;
    this.commandesVues.length = 0;
    return this;
  }

  // Le joueur en l'air, sans attaque en cours, l'adversaire hors de portée.
  enLAir({ y = 6, vy = 0, x = 0, sens = 1 } = {}) {
    this.placer({ x, y, sens, xm: 7 });
    this.j.vy = vy;
    return this;
  }

  get coup() {
    return this.j.attaqueEnCours?.nom ?? null;
  }

  coups(filtre = () => true) {
    return this.evenements.filter((e) => e.type === 'coup' && filtre(e));
  }

  compte(type) {
    return this.evenements.filter((e) => e.type === type).length;
  }
}

// Une situation prête à l'emploi : un personnage, un adversaire, des positions.
export const banc = (joueur, options = {}, position = {}) => new Banc(joueur, options).placer(position);
