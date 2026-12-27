// Calcul des poses et lissage. Purement visuel : la physique n'en dépend pas.
import { ANIMATIONS } from '../data/animations.js';
import { phaseAttaque } from '../sim/moveset.js';
import { ROULADE } from '../data/config.js';

export const ARTICULATIONS = ['buste', 'torsion', 'tete', 'epauleG', 'coudeG', 'epauleD', 'coudeD', 'hancheG', 'genouG', 'hancheD', 'genouD', 'bassin', 'avance', 'bascule'];

export function interpoler(a, b, t) {
  const pose = {};
  for (const cle of ARTICULATIONS) pose[cle] = (a[cle] ?? 0) * (1 - t) + (b[cle] ?? 0) * t;
  return pose;
}

const adoucir = (t) => t * t * (3 - 2 * t);
const vif = (t) => 1 - (1 - t) ** 3;

// Courbe de Catmull-Rom en boucle : passe par chaque pose sans à-coups.
export function poseCycle(animation, image) {
  const { poses, periode } = animation;
  const n = poses.length;
  const position = ((image % periode) / periode) * n;
  const i = Math.floor(position);
  const t = position - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => poses[(i + k + n) % n]);
  const pose = {};
  for (const cle of ARTICULATIONS) {
    const [p0, p1, p2, p3] = [a[cle] ?? 0, b[cle] ?? 0, c[cle] ?? 0, d[cle] ?? 0];
    pose[cle] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  }
  return pose;
}

// Avancement (0 à 1) d'une portion de la roulade, adouci.
export function portion(image, debut, fin) {
  const t = Math.min(1, Math.max(0, (image - debut) / (fin - debut)));
  return t * t * (3 - 2 * t);
}

// À quel point le corps est groupé en boule pendant la roulade.
export function groupement(combattant) {
  if (combattant.etat !== 'roulade' || !combattant.roulade) return 0;
  const { image } = combattant.roulade;
  const fin = ROULADE.preparation + ROULADE.deplacement;
  return portion(image, 1, ROULADE.preparation + 3) * (1 - portion(image, fin - 6, fin + 1));
}

function poseRoulade(combattant) {
  const { image } = combattant.roulade;
  const elan = ANIMATIONS.rouladeElan.pose;
  const fin = ROULADE.preparation + ROULADE.deplacement;
  // Debout → flexion → boule → flexion → debout.
  const debut = interpoler(ANIMATIONS.repos.poses[0], elan, portion(image, 0, ROULADE.preparation));
  const boule = interpoler(debut, ANIMATIONS.rouladeBoule.pose, groupement(combattant));
  return image < fin ? boule : interpoler(boule, ANIMATIONS.repos.poses[0], portion(image, fin + 2, fin + ROULADE.recuperation));
}

export function poseDe(combattant) {
  if (combattant.etat === 'roulade' && combattant.roulade) return poseRoulade(combattant);
  // Coup donné en saisie : recul du bras, puis frappe.
  if (combattant.etat === 'porte' && combattant.coupSaisie > 0) {
    const { porte, coupEnSaisie } = ANIMATIONS;
    const avancement = 1 - combattant.coupSaisie / combattant.moveset.coupSaisie.delai;
    const arme = { ...porte.pose, epauleD: -35, coudeD: 110, torsion: -20 };
    if (avancement < 0.2) return interpoler(porte.pose, arme, 1);
    return interpoler(coupEnSaisie.pose, porte.pose, Math.max(0, (avancement - 0.5) * 2));
  }
  if (combattant.etat !== 'attaque' || !combattant.action) {
    const animation = ANIMATIONS[combattant.etat] ?? ANIMATIONS.repos;
    return animation.type === 'cycle' ? poseCycle(animation, combattant.imageEtat) : interpoler(animation.pose, {}, 0);
  }

  const attaque = combattant.attaqueEnCours;
  const animation = ANIMATIONS[attaque.animation];
  const { preparation, active, recuperation } = attaque.duree;
  const image = combattant.action.image;
  const neutre = ANIMATIONS.repos.poses[0];
  switch (phaseAttaque(attaque, image)) {
    // Élan : on recule franchement avant de frapper.
    case 'preparation':
      return interpoler(neutre, animation.preparation, vif(Math.min(1, (image + 1) / (preparation * 0.75))));
    // Frappe : le geste dépasse un peu sa pose puis se cale.
    case 'active':
      return interpoler(animation.preparation, animation.active, image === preparation ? 0.85 : 1.06);
    default: {
      const t = (image - preparation - active) / recuperation;
      return t < 0.5
        ? interpoler(animation.active, animation.recuperation, adoucir(t * 2))
        : interpoler(animation.recuperation, neutre, adoucir(t * 2 - 1));
    }
  }
}

// Ressort amorti : donne de l'inertie et un léger dépassement à chaque articulation.
export class Ressort {
  constructor(valeur = 0) {
    this.valeur = valeur;
    this.vitesse = 0;
  }

  suivre(cible, raideur, dt, amortissement = 0.72) {
    // Petits sous-pas pour rester stable même à faible fréquence d'affichage.
    const pas = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / pas;
    for (let i = 0; i < pas; i += 1) {
      this.vitesse += (raideur * raideur * (cible - this.valeur) - 2 * amortissement * raideur * this.vitesse) * h;
      this.valeur += this.vitesse * h;
    }
    return this.valeur;
  }

  fixer(cible, dt) {
    this.vitesse = dt > 0 ? (cible - this.valeur) / dt * 0.25 : 0;
    this.valeur = cible;
    return cible;
  }
}
