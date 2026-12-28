// Les tirs de foudre en vol : sphères plus ou moins chargées, petites impulsions, et les éclairs qui les accompagnent.
// Elles ne font qu'afficher ce que décide src/sim/projectiles.js.
import * as THREE from 'three';
import { Foudre } from './foudre.js';
import { Plasmas } from './plasma.js';

const { clamp } = THREE.MathUtils;
const TOUR = Math.PI * 2;
const DUREE_FIN = 0.12; // s que met une sphère à se dissiper
export const VIOLENCE = [0.2, 0.55, 1]; // selon le palier de charge
const PETITE = 0.18; // m : en dessous, une simple impulsion

export const deFoudre = ({ tir }) => tir.genre === 'foudre';

// Des arcs tournent autour d'une sphère, chacun sur son propre cercle penché. `t` : secondes.
export function arcsAutour(foudre, lieu, rayon, nombre, t, { couleur, force = 1, largeur = 0.008, graine = 0 } = {}) {
  const boule = { ...lieu, rayon: rayon * 1.12 };
  for (let i = 0; i < nombre; i += 1) {
    const [angle, penche] = [t * (5.2 + i * 0.7) * (i % 2 ? -1 : 1) + (i * TOUR) / nombre, 0.5 + i * 1.3];
    const bout = (a) => {
      const [x, h] = [Math.cos(a) * rayon, Math.sin(a) * rayon];
      return { x: lieu.x + x * Math.cos(penche) - h * 0.55 * Math.sin(penche), y: lieu.y + x * Math.sin(penche) + h * 0.55 * Math.cos(penche), z: (lieu.z ?? 0) + h * 0.83 };
    };
    foudre.tracer(bout(angle), bout(angle + 1.9), { couleur, largeur, ecart: 0.12, force, autour: boule, graine: graine + i * 17 + 3, branches: i % 2 });
  }
}

export class Spheres {
  // `eclats` : la couleur de l'énergie de chaque combattant ; `sol(x, y)` : hauteur du sol sous un point.
  constructor(eclats, sol) {
    this.eclats = eclats;
    this.couleurs = eclats.map((c) => new THREE.Color(c));
    this.sol = sol;
    this.foudre = new Foudre(1500);
    this.plasmas = new Plasmas();
    this.objets = [this.foudre.maille, this.plasmas.maille]; // à placer dans la scène
    this.vivantes = new Map(); // identifiant du tir → où il en est
    this.temps = 0;
  }

  // `alpha` : part écoulée entre deux images du jeu ; `h` : secondes écoulées.
  maj(projectiles, alpha, h) {
    const { foudre, plasmas, vivantes } = this;
    this.temps += h;
    foudre.commencer(h);
    plasmas.commencer(h);
    for (const p of projectiles.filter(deFoudre)) {
      const s = vivantes.get(p.id) ?? { id: p.id, fin: 0, couleur: this.couleurs[p.auteur], eclat: this.eclats[p.auteur] };
      vivantes.set(p.id, s);
      Object.assign(s, {
        x: p.xPrecedent + (p.x - p.xPrecedent) * alpha, y: p.yPrecedent + (p.y - p.yPrecedent) * alpha, z: 0,
        rayon: p.rayon * clamp((p.age + 1 + alpha) / 2, 0, 1), palier: p.palier, vole: p.captif === null, sens: p.sens, vitesse: Math.abs(p.vx), parcouru: p.age * Math.abs(p.vx) / 60, vue: true,
      });
    }
    for (const [id, s] of vivantes) {
      if (!s.vue) s.fin += h / DUREE_FIN;
      if (s.fin >= 1) vivantes.delete(id);
      else this.montrer(s);
      s.vue = false;
    }
    foudre.finir();
    plasmas.finir();
  }

  montrer({ id, x, y, z, rayon, palier, vole, sens, couleur, fin, parcouru }) {
    const { foudre, plasmas, temps } = this;
    const lieu = { x, y, z };
    const force = 1 - fin;
    const graine = id * 41;
    if (rayon < PETITE) {
      // Une impulsion : un grain très vif et sa fine traînée.
      plasmas.poser(lieu, rayon * (0.85 + fin * 0.6), couleur, { force: force * 1.3, violence: 0.7, graine: id * 3.7 });
      const queue = Math.min(1.25, parcouru);
      if (vole && queue > 0.1) foudre.tracer(lieu, { x: x - sens * queue, y, z }, { couleur, largeur: 0.011, ecart: 0.028, effile: 1, force: force * 0.95, graine });
      return;
    }
    const violence = VIOLENCE[palier] ?? 1;
    // Une fois sur sa victime, elle se vide en elle.
    const bat = vole ? 1 + 0.05 * Math.sin(temps * 34) : 0.72 + 0.12 * Math.sin(temps * 47);
    plasmas.poser(lieu, rayon * bat * (1 + fin * 0.7), couleur, { force, violence, graine: id * 3.7 });
    if (palier === 0) {
      const queue = Math.min(1.1, parcouru);
      if (vole && queue > 0.1) for (const ecart of [0.09, -0.09]) foudre.tracer({ x: x - sens * rayon * 0.6, y: y + ecart, z }, { x: x - sens * queue, y: y + ecart * 2.4, z }, { couleur, largeur: 0.008, ecart: 0.07, effile: 1, force: force * 0.8, graine: graine + (ecart > 0 ? 1 : 2) });
      return;
    }
    arcsAutour(foudre, lieu, rayon, palier === 1 ? 3 : 5, temps, { couleur, force, largeur: palier === 1 ? 0.008 : 0.011, graine });
    if (palier < 2) return;
    // La plus grosse lance des éclairs autour d'elle, et jusqu'au sol si elle en est proche.
    foudre.gerbe(lieu, 5, rayon * 2, { couleur, largeur: 0.01, force: force * 0.9, branches: 1, graine });
    const sol = this.sol(x, y);
    if (vole && y - sol < 2.6) for (const cote of [-1, 1]) foudre.tracer({ x: x + cote * rayon * 0.5, y: y - rayon * 0.7, z }, { x: x + cote * (rayon * 0.9 + 0.25 * Math.sin(temps * 9 + cote)), y: sol, z: 0.25 * cote }, { couleur, largeur: 0.011, ecart: 0.13, branches: 2, force: force * 0.85, graine: graine + 5 + cote });
  }

  // Celles qui volent encore : effets.js y ajoute des étincelles et de la lumière.
  get actives() {
    return [...this.vivantes.values()].filter((s) => s.fin === 0);
  }

  detruire() {
    for (const { geometry, material } of this.objets) {
      geometry.dispose();
      material.dispose();
    }
  }
}
