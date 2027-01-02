// Calcul des poses et lissage. Purement visuel : la physique n'en dépend pas.
import { ANIMATIONS } from '../data/animations.js';
import { aEffets, frappesDe, phaseAttaque } from '../sim/moveset.js';
import { angleLame } from '../sim/lame.js';
import { CHARGE, ROULADE } from '../data/config.js';

export const ARTICULATIONS = ['buste', 'torsion', 'tete', 'epauleG', 'coudeG', 'epauleD', 'coudeD', 'hancheG', 'genouG', 'hancheD', 'genouD', 'bassin', 'avance', 'bascule', 'hauteur', 'poignet', 'mainG', 'mainD', 'paumeG', 'paumeD'];
// Celles d'un fauteuil à deux bras robotiques : src/data/personnages/hawking.js.
export const MACHINE = ['gx', 'gy', 'gz', 'gp', 'dx', 'dy', 'dz', 'dp', 'assise', 'pousse', 'jets', 'lie'];
const TOUTES = [...ARTICULATIONS, ...MACHINE];

export function interpoler(a, b, t) {
  const pose = {};
  for (const cle of TOUTES) pose[cle] = (a[cle] ?? 0) * (1 - t) + (b[cle] ?? 0) * t;
  return pose;
}

const adoucir = (t) => t * t * (3 - 2 * t);
const vif = (t) => 1 - (1 - t) ** 3;
const borner = (t) => Math.min(1, Math.max(0, t));
const animationsDe = (combattant) => combattant.moveset?.animations ?? ANIMATIONS;

// Mise en scène hors du combat, entrée ou victoire. `celebre` : son nom, ou vrai pour la victoire habituelle.
export const sceneDe = (c) => (c.celebre ? animationsDe(c)[c.celebre === true ? 'victoire' : c.celebre] : null);

// L'animation qu'il joue : celle de sa mise en scène, de son coup ou de son état.
export function animationDe(c) {
  const animations = animationsDe(c);
  if (c.etat === 'attaque' && c.attaqueEnCours) return animations[c.attaqueEnCours.animation];
  return sceneDe(c) ?? animations[c.etat === 'porte' && c.coupSaisie > 0 ? 'coupEnSaisie' : c.etat];
}

// Courbe de Catmull-Rom en boucle : passe par chaque pose sans à-coups.
export function poseCycle(animation, image) {
  const { poses, periode } = animation;
  const n = poses.length;
  const position = ((image % periode) / periode) * n;
  const i = Math.floor(position);
  const t = position - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => poses[(i + k + n) % n]);
  const pose = {};
  for (const cle of TOUTES) {
    const [p0, p1, p2, p3] = [a[cle] ?? 0, b[cle] ?? 0, c[cle] ?? 0, d[cle] ?? 0];
    pose[cle] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  }
  return pose;
}

// Suite de poses datées, [image, pose] ; la dernière est gardée.
export function poseSuite({ poses }, image) {
  const i = Math.max(0, poses.findLastIndex(([debut]) => debut <= image));
  const [debut, de] = poses[i];
  const [fin, vers] = poses[i + 1] ?? [Infinity, de];
  return interpoler(de, vers, fin === Infinity ? 0 : adoucir((image - debut) / (fin - debut)));
}

// Avancement (0 à 1) entre deux images, adouci. Une durée nulle est déjà écoulée : une projection n'a pas de préparation,
// et 0 / 0 donnerait un « NaN » qui noircirait tout le personnage.
export function portion(image, debut, fin) {
  if (fin === debut) return image >= fin ? 1 : 0;
  return adoucir(borner((image - debut) / (fin - debut)));
}

// À quel point le corps est groupé en boule pendant la roulade.
export function groupement(combattant) {
  if (combattant.etat !== 'roulade' || !combattant.roulade) return 0;
  const { image } = combattant.roulade;
  const fin = ROULADE.preparation + ROULADE.deplacement;
  return portion(image, 1, ROULADE.preparation + 3) * (1 - portion(image, fin - 6, fin + 1));
}

function poseRoulade(combattant, animations) {
  const { image } = combattant.roulade;
  const elan = animations.rouladeElan.pose;
  const debout = animations.repos.poses[0];
  const fin = ROULADE.preparation + ROULADE.deplacement;
  // Debout → flexion → boule → flexion → debout.
  const debut = interpoler(debout, elan, portion(image, 0, ROULADE.preparation));
  const boule = interpoler(debut, animations.rouladeBoule.pose, groupement(combattant));
  return image < fin ? boule : interpoler(boule, debout, portion(image, fin + 2, fin + ROULADE.recuperation));
}

const HAUT_DU_CORPS = ['buste', 'torsion', 'epauleG', 'coudeG', 'epauleD', 'coudeD'];

// Départ du geste des coups `progressif`, qui se déroulent sur toute la phase active.
const DEBUT_PROGRESSIF = 0.4;

function poseActive(animation, attaque, t) {
  const { active } = attaque.duree;
  if (!animation.actives) return animation.active;
  if (animation.alterne) return animation.actives[Math.floor(t / animation.alterne) % animation.actives.length];
  // Une pose par frappe ; entre deux frappes, on se prépare à la suivante.
  const frappes = frappesDe(attaque);
  const i = frappes.findIndex(({ images }) => t < images[1]);
  if (i <= 0) return animation.actives[i < 0 ? animation.actives.length - 1 : 0];
  const [debut] = frappes[i].images;
  const [, avant] = frappes[i - 1].images;
  return interpoler(animation.actives[i - 1], animation.actives[i], debut > avant ? borner((t - avant + 1) / (debut - avant)) : 1, active);
}

export function poseDe(combattant) {
  const animations = animationsDe(combattant);
  if (combattant.etat === 'roulade' && combattant.roulade) return poseRoulade(combattant, animations);
  // Coup donné en saisie : recul du bras, puis frappe.
  if (combattant.etat === 'porte' && combattant.coupSaisie > 0) {
    const { porte, coupEnSaisie } = animations;
    const avancement = 1 - combattant.coupSaisie / combattant.moveset.coupSaisie.delai;
    const arme = coupEnSaisie.elan ?? { ...porte.pose, epauleD: -35, coudeD: 110, torsion: -20 };
    if (avancement < 0.2) return interpoler(porte.pose, arme, 1);
    return interpoler(coupEnSaisie.pose, porte.pose, Math.max(0, (avancement - 0.5) * 2));
  }
  if (combattant.etat === 'rebord' && combattant.rebord?.montee) {
    return interpoler(animations.monteeRebord.pose, animations.accroupi.pose, borner(combattant.rebord.montee.image / 14 - 0.4));
  }
  if (combattant.etat !== 'attaque' || !combattant.action) {
    const plonge = combattant.etat === 'chute' && combattant.chuteRapide;
    const foudroye = combattant.captif?.genre === 'foudre' && animations.electrise;
    // Planté dans le sol jusqu'à la taille, il en voit trente-six chandelles ; la vue l'enfonce (combattant.js).
    const etat = combattant.etat === 'enfoui' ? 'etourdi' : combattant.etat;
    const animation = (plonge && animations.chuteRapide) || foudroye || animations[etat] || animations.repos;
    return animation.type === 'cycle' ? poseCycle(animation, combattant.imageEtat) : interpoler(animation.pose, {}, 0);
  }

  const attaque = combattant.attaqueEnCours;
  const animation = animations[attaque.animation];
  const { preparation, active, recuperation } = attaque.duree;
  const { image } = combattant.action;
  const neutre = animations.repos.poses[0];
  const pose = (() => {
    switch (phaseAttaque(attaque, image)) {
      // Élan : on recule franchement avant de frapper.
      case 'preparation': {
        const p = interpoler(neutre, animation.preparation, vif(Math.min(1, (image + 1) / (preparation * 0.75))));
        // En charge, le haut du corps se tend de plus en plus.
        const tension = aEffets(combattant) ? (0.16 * combattant.action.charge) / CHARGE.max : 0;
        if (tension) for (const cle of HAUT_DU_CORPS) p[cle] += ((animation.preparation[cle] ?? 0) - (neutre[cle] ?? 0)) * tension;
        return p;
      }
      // Frappe : le geste dépasse un peu sa pose puis se cale.
      case 'active': {
        const t = image - preparation;
        const cible = poseActive(animation, attaque, t);
        if (animation.progressif) return interpoler(animation.preparation, cible, DEBUT_PROGRESSIF + (1 - DEBUT_PROGRESSIF) * (active > 1 ? t / (active - 1) : 1));
        if (animation.actives && t > 0) return cible;
        // Un coup qui touche tout de suite reste figé bras tendu.
        const touche = aEffets(combattant) && combattant.arretImpact > 0;
        return interpoler(animation.preparation, cible, touche ? 1 : image === preparation ? 0.85 : 1.06);
      }
      default: {
        const t = (image - preparation - active) / recuperation;
        const fin = animation.actives && !animation.alterne ? animation.actives.at(-1) : animation.active;
        return t < 0.5
          ? interpoler(fin, animation.recuperation, adoucir(t * 2))
          : interpoler(animation.recuperation, neutre, adoucir(t * 2 - 1));
      }
    }
  })();
  const geste = gesteLame(attaque, image);
  return geste ? { ...pose, ...brasDeLame(geste, pose.buste) } : pose;
}

// ---------- épée ----------
const REPOS_LAME = 16; // angle de la lame en garde
const ELAN_LAME = 16; // recul supplémentaire avant de frapper
const ramener = (angle) => ((((angle + 180) % 360) + 360) % 360) - 180;

// Angle de la lame et pliure du bras à une image donnée.
// Pendant les frappes, l'angle est exactement celui qui sert à toucher (src/sim/lame.js).
export function gesteLame(attaque, image) {
  const frappes = frappesDe(attaque).filter((f) => f.lame);
  if (!frappes.length) return null;
  const { preparation, active, recuperation } = attaque.duree;
  const t = image - preparation;
  const angle = ({ lame }, s) => angleLame(lame, s);
  const premiere = frappes[0];
  const derniere = frappes.at(-1);
  const estoc = (f) => f.lame.estoc !== undefined;

  if (t < 0) {
    const s = vif(borner((image + 1) / preparation));
    const recul = estoc(premiere) ? 0 : -ELAN_LAME * Math.sign(premiere.lame.a - premiere.lame.de);
    // Le dernier instant de la préparation ramène déjà la lame au départ du geste.
    const depart = angle(premiere, 0) + recul * (t >= -1 ? 1 + t : 1);
    return { angle: REPOS_LAME + (depart - REPOS_LAME) * s, pli: estoc(premiere) ? 112 * s + 30 * (1 - s) : 40 };
  }
  for (let i = 0; i < frappes.length; i += 1) {
    const [debut, fin] = frappes[i].images;
    if (t < debut && i > 0) {
      const avant = frappes[i - 1];
      const s = adoucir(borner((t - avant.images[1] + 1) / (debut - avant.images[1])));
      const de = angle(avant, 1);
      return { angle: de + (angle(frappes[i], 0) - de) * s, pli: 20 + (estoc(frappes[i]) ? 70 : 20) * Math.sin(s * Math.PI) };
    }
    if (t < fin) return { angle: angle(frappes[i], borner((t + 1 - debut) / (fin - debut))), pli: 0 };
  }
  // Retour en garde, après avoir un peu dépassé la fin du geste.
  const s = borner((t - active) / recuperation);
  const fin = angle(derniere, 1);
  if (attaque.salut !== undefined) {
    // Pose finale : la lame se lève et y reste un moment.
    const lever = adoucir(borner((s - 0.2) / 0.3));
    const rentrer = adoucir(borner((s - 0.85) / 0.15));
    return { angle: (fin + (attaque.salut - fin) * lever) * (1 - rentrer) + REPOS_LAME * rentrer, pli: 14 * lever * (1 - rentrer) + 60 * rentrer };
  }
  const depasse = estoc(derniere) ? 0 : 6 * Math.sign(derniere.lame.a - derniere.lame.de) * Math.sin(Math.min(1, s * 3) * Math.PI * 0.5);
  const retour = adoucir(borner((s - 0.25) / 0.75));
  const ecart = Math.abs(REPOS_LAME - fin) > 200 ? ramener(REPOS_LAME - fin) : REPOS_LAME - fin;
  return { angle: fin + depasse * (1 - retour) + ecart * retour, pli: 60 * retour };
}

// Convertit l'angle voulu de la lame en angles d'épaule, de coude et de poignet.
export function brasDeLame({ angle, pli }, buste = 0) {
  return { epauleD: angle + 90 + buste - pli / 2, coudeD: pli, poignet: -pli / 2 };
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
