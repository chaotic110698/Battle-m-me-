// Toutes les manettes branchées, traduites, et celle dont on se sert vraiment.
// Un ordinateur peut en annoncer plusieurs : manette virtuelle de Steam, volant, casque… La première
// de la liste n'est donc pas forcément la bonne : on suit la dernière que l'on touche.
import { ecrireTexte, lireTexte } from '../stockage.js';
import { Repos, STANDARD, devinerPlan, normaliser } from './dispositions.js';

const CLE = 'manettes'; // voir stockage.js
const FIDELITE = 400; // ms : une manette qui vient de servir n'est pas remplacée
const ENSEMBLE = 60; // ms : deux manettes qui bougent en même temps n'en sont qu'une, annoncée deux fois
const MOUVEMENT = 0.3; // changement d'un axe qui compte comme un geste

const valide = (plan) => plan && typeof plan.boutons === 'object' && Array.isArray(plan.axes) && plan.axes.length === 4;

export class Manettes {
  constructor(stockage = globalThis.localStorage) {
    this.stockage = stockage;
    this.plans = {}; // configurations faites à la main, par nom de manette
    this.suivis = new Map();
    this.liste = [];
    this.active = null;
    try {
      const lus = JSON.parse((stockage && lireTexte(stockage, CLE)) ?? '{}');
      this.plans = Object.fromEntries(Object.entries(lus ?? {}).filter(([, plan]) => valide(plan)));
    } catch {
      // Contenu abîmé ou stockage interdit : on repart des dispositions connues.
    }
  }

  // À appeler une fois par image : la Gamepad API n'envoie pas d'évènements de boutons.
  lire(maintenant = performance.now()) {
    let brutes = [];
    try {
      brutes = [...(navigator.getGamepads?.() ?? [])].filter((p) => p && p.connected !== false);
    } catch {
      // Page intégrée ailleurs sans autorisation : aucune manette.
    }
    const vues = new Set();
    this.liste = brutes.map((pad, i) => {
      const cle = `${pad.index ?? i} ${pad.id}`;
      vues.add(cle);
      if (!this.suivis.has(cle)) this.suivis.set(cle, { cle, repos: new Repos(), signature: null, plan: null, boutons: [], axes: null, geste: -Infinity });
      const suivi = this.suivis.get(cle);
      suivi.brute = pad;
      suivi.repos.noter(pad.axes);
      suivi.configuree = Boolean(this.plans[pad.id]);
      const signature = `${pad.mapping} ${pad.buttons.length} ${suivi.repos.resume}`;
      if (suivi.signature !== signature) {
        suivi.signature = signature;
        suivi.devine = devinerPlan(pad, suivi.repos);
      }
      const manette = normaliser(pad, this.plans[pad.id] ?? suivi.devine);
      if (this.aServi(suivi, manette)) suivi.geste = maintenant;
      return Object.assign(manette, { suivi });
    });
    for (const cle of this.suivis.keys()) if (!vues.has(cle)) this.suivis.delete(cle);
    this.elire(maintenant);
    return this.liste;
  }

  // Un bouton enfoncé ou un stick poussé depuis la dernière fois ? Un axe bloqué ne compte pas.
  aServi(suivi, { buttons, axes }) {
    let geste = false;
    buttons.forEach(({ pressed }, i) => {
      if (pressed && !suivi.boutons[i]) geste = true;
      suivi.boutons[i] = pressed;
    });
    suivi.axes ??= [...axes];
    axes.forEach((v, i) => {
      if (Math.abs(v - suivi.axes[i]) < MOUVEMENT) return;
      if (Math.abs(v) > MOUVEMENT) geste = true;
      suivi.axes[i] = v;
    });
    return geste;
  }

  elire(maintenant) {
    const garde = this.liste.find((m) => m.suivi.cle === this.active?.suivi.cle);
    const dernier = Math.max(...this.liste.map((m) => m.suivi.geste), -Infinity);
    const confiance = ({ suivi }) => (suivi.configuree ? 2 : suivi.devine === STANDARD ? 1 : 0);
    // Les plus récentes ; à égalité, celle dont l'ordre des boutons est certain, puis celle déjà choisie.
    const [recente] = dernier === -Infinity ? [] : this.liste
      .filter((m) => dernier - m.suivi.geste <= ENSEMBLE)
      .sort((a, b) => confiance(b) - confiance(a) || (b === garde) - (a === garde));
    const occupee = garde && maintenant - garde.suivi.geste < FIDELITE;
    const meilleure = recente && garde && confiance(recente) > confiance(garde) && dernier - garde.suivi.geste <= ENSEMBLE;
    this.active = occupee && !meilleure ? garde : recente ?? garde ?? this.liste[0] ?? null;
  }

  // Joueur 1 : celle dont on se sert. Joueur 2, plus tard : la suivante.
  pour(rang) {
    return rang === 0 ? this.active : this.liste.filter((m) => m !== this.active)[rang - 1] ?? null;
  }

  configurer(id, plan) {
    if (plan) this.plans[id] = plan;
    else delete this.plans[id];
    try {
      if (this.stockage) ecrireTexte(this.stockage, CLE, JSON.stringify(this.plans));
    } catch {
      // Stockage indisponible : la configuration dure le temps de la page.
    }
  }
}

// Partagées par le combat et les menus : ils voient toujours la même manette.
export const manettes = new Manettes();
