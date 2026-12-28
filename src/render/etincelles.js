// Ce que l'électricité soulève autour d'elle : étincelles, lueurs, air qui ondule, fumée d'une bobine abîmée.
// Les éclairs eux-mêmes sont tracés ailleurs (electricite.js, spheres.js). `fx` : les effets de combat (effets.js).
import * as THREE from 'three';
import { ECLAT } from './nuee.js';

const { clamp, smoothstep } = THREE.MathUtils;
const BLANCHE = 0xd8ecff; // le cœur d'une étincelle
const FUMEE = 0x55565f;
const alea = (min, max) => min + Math.random() * (max - min);
const eclats = (fx, x, y, nombre, couleur, options) => fx.etincelles(x, y, nombre, { couleur, braise: false, taille: 0.034, ...options });

// Une sphère se dissipe, ou frappe : elle part en gerbes.
function eclatement(fx, { x, y, rayon }, couleur, t) {
  fx.eclat(ECLAT.halo, x, y, { taille: rayon * 4 * t, grossit: 5, duree: 0.16, couleur, force: 2.2 * t });
  fx.eclat(ECLAT.anneau, x, y, { taille: rayon, grossit: 6 * t + rayon * 9, duree: 0.24, couleur, force: 0.9 });
  eclats(fx, x, y, 14 + 70 * rayon * t, couleur, { vitesse: 8 + rayon * 12, duree: 0.5, gravite: 12 });
  eclats(fx, x, y, 22 * rayon * t, BLANCHE, { vitesse: 6, duree: 0.8, gravite: 17 });
  fx.eclairer(x, y, couleur, 6 + rayon * 20, 0.26);
  if (rayon > 0.3) fx.rendu.onde(x, y, Math.min(0.9, 0.25 + rayon * 0.7) * t, 1.8 + rayon * 4, 0.36);
}

// Évènements de la simulation. `couleur` : celle de l'auteur ; `vue` : celle du combattant `id`, s'il y en a un.
export const REACTIONS = {
  tir(fx, { x, y, sens, rayon, palier, grand }, { couleur }) {
    const arriere = sens > 0 ? Math.PI : 0;
    fx.eclat(ECLAT.etoile, x, y, { taille: grand ? 1.1 + palier * 0.7 : 0.55, grossit: 3, duree: 0.1, couleur, force: 3 });
    eclats(fx, x, y, grand ? 12 + palier * 16 : 3, couleur, { vitesse: 7 + palier * 3, vers: arriere, ouverture: 2.2, duree: 0.34, gravite: 10 });
    if (!grand) return;
    fx.eclat(ECLAT.anneau, x, y, { taille: rayon * 1.8, grossit: 5 + palier * 3, duree: 0.2, couleur, force: 0.9 });
    fx.eclairer(x, y, couleur, 5 + palier * 6, 0.26);
    if (!palier) return;
    const sol = fx.solSous(x, y);
    if (y - sol < 2.6) fx.bouffees(x, sol + 0.1, 2 + palier * 2, { vitesse: 4 + palier, vers: sens > 0 ? 0.15 : Math.PI - 0.15, ouverture: 0.5, taille: 0.8, duree: 0.6, opacite: 0.7, ecart: 0.4 });
    fx.rendu.onde(x, y, 0.2 + palier * 0.2, 1.8 + palier, 0.32);
  },

  capture(fx, { x, y, rayon }, { couleur, vue, auteur }) {
    auteur?.electricite?.electrocuter(vue, { duree: 0.5 });
    eclatement(fx, { x, y, rayon }, couleur, 0.7);
  },

  battement(fx, { x, y, rayon }, { couleur, vue, auteur }) {
    auteur?.electricite?.electrocuter(vue, { duree: 0.3 });
    fx.eclat(ECLAT.etoile, x, y, { taille: rayon * 2.4, duree: 0.09, couleur, force: 2.4 });
    eclats(fx, x, y, 12, couleur, { vitesse: 7, duree: 0.4 });
    fx.eclairer(x, y, couleur, 7, 0.16);
  },

  evaporation(fx, { x, y, rayon, grand, touche, eclate }, { couleur }) {
    if (grand) eclatement(fx, { x, y, rayon }, couleur, eclate ? 1 : 0.6);
    else eclats(fx, x, y, touche ? 4 : 8, couleur, { vitesse: 5, duree: 0.24, taille: 0.026, gravite: 8 });
  },

  // Le dôme avale le coup, et se rompt en étincelles.
  absorption(fx, { x, y, rompu, force = 5 }, { couleur, vue }) {
    vue?.electricite?.encaisser({ x, y });
    fx.eclat(ECLAT.etoile, x, y, { taille: 1.4, grossit: 2, duree: 0.13, couleur, force: 4 });
    eclats(fx, x, y, 10 + force, couleur, { vitesse: 8, duree: 0.35 });
    fx.eclairer(x, y, couleur, 6 + force * 0.4, 0.2);
    if (!rompu || !vue) return;
    const { x: cx, y: cy } = vue.objet.position;
    const centre = cy + 0.95;
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2;
      eclats(fx, cx + Math.cos(angle) * 1.15, centre + Math.sin(angle) * 1.15, 7, i % 3 ? couleur : BLANCHE, { vitesse: 9, vers: angle, ouverture: 1.5, duree: 0.65, taille: 0.042, gravite: 13 });
    }
    fx.eclat(ECLAT.anneau, cx, centre, { taille: 2.3, grossit: 9, duree: 0.26, couleur, force: 1.3 });
    fx.rendu.onde(cx, centre, 0.35 + force * 0.012, 2.8, 0.34);
  },

  absorbeActif(fx, { x, y }, { couleur }) {
    eclats(fx, x, y - 0.8, 16, couleur, { vitesse: 6, vers: Math.PI / 2, ouverture: 2.6, duree: 0.35 });
    fx.eclairer(x, y, couleur, 7, 0.35);
    fx.rendu.onde(x, y, 0.22, 2.2, 0.3);
  },
};

// Ce que font ses appareils entre deux évènements : la lumière qu'ils jettent, et l'état de sa bobine.
export function suivreElectricite(fx, c, { electricite, eclat, objet }, images) {
  if (c.estKO || !objet.visible) return;
  const { puissance, surcharge, chocs, bobine } = electricite;
  for (const { x, y, force } of chocs) {
    eclats(fx, x, y + 0.03, 8 + 26 * force, eclat, { vitesse: 5 + 6 * force, vers: Math.PI / 2, ouverture: 2.6, duree: 0.45 });
    fx.eclat(ECLAT.etoile, x, y + 0.1, { taille: 0.6 + 1.5 * force, duree: 0.1, couleur: eclat, force: 3 });
    fx.eclairer(x, y + 0.4, eclat, 4 + 12 * force, 0.18);
    if (force > 0.6) fx.bouffees(x, y + 0.1, 3, { vitesse: 3, taille: 0.7, duree: 0.6, opacite: 0.6 });
  }
  const { x, y } = objet.position;
  const depart = bobine?.sommet ?? { x, y: y + 1.6 };
  // De l'étincelle isolée au court-circuit permanent.
  const chance = 0.02 * puissance + (surcharge > 0.12 ? 0.006 + 0.11 * surcharge ** 1.6 : 0);
  const fume = smoothstep(surcharge, 0.34, 0.9);
  for (const image of images) {
    if (puissance > 0.15 && image % 5 === 0) fx.eclairer(x + c.sens * 0.5, y + 1.2, eclat, clamp(1 + 6 * puissance, 0, 9), 0.13);
    if (Math.random() < chance) {
      eclats(fx, depart.x, depart.y, 5 + 9 * surcharge, surcharge > 0.5 && Math.random() < 0.5 ? 0xffc879 : eclat, { vitesse: 2.6 + 2.6 * surcharge, vers: Math.PI / 2, ouverture: 3.6, duree: 0.6, taille: 0.026, gravite: 12, z: 0.05 });
      if (surcharge > 0.5) fx.eclairer(depart.x, depart.y, eclat, 3 + 3 * surcharge, 0.1);
    }
    if (fume > 0 && image % Math.round(12 - 8 * fume) === 0) {
      fx.bouffees(depart.x, depart.y - 0.12, 1, { vitesse: 0.4, taille: 0.24 + 0.32 * fume, duree: 1.2 + 0.9 * fume, opacite: 0.3 + 0.35 * fume, couleur: FUMEE, monte: 2.1, ecart: 0.05, z: -0.4 });
    }
  }
}

// Les sphères en vol éclairent leur passage. `spheres` : voir Spheres.actives (spheres.js).
export function suivreSpheres(fx, spheres, images) {
  for (const { x, y, rayon, palier, eclat, sens, vole } of spheres) {
    for (const image of images) {
      const petite = rayon < 0.18;
      if (Math.random() < (petite ? 0.25 : 0.35 + 0.3 * palier)) eclats(fx, x - sens * rayon * 0.6, y + alea(-0.5, 0.5) * rayon, 1, eclat, { vitesse: 2.4 + palier, vers: sens > 0 ? Math.PI : 0, ouverture: 2.6, duree: 0.4, taille: 0.026 });
      if (!petite && image % (vole ? 8 : 5) === 0) fx.eclairer(x, y, eclat, 3 + rayon * 11, 0.2);
    }
  }
}
