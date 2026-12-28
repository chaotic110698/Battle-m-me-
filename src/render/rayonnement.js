// Ce que la lumière d'Einstein, et l'espace qu'il plie, soulèvent autour d'eux : éclats dorés, reflets bleutés, air qui ondule.
// Les équations, les nappes et les tirs sont dessinés ailleurs (phenomenes.js, lumiere.js). `fx` : les effets de combat (effets.js).
import { ECLAT } from './nuee.js';

const BLANC = 0xfff4dc;
const BLEU = 0x9ccbff;
const TOUR = Math.PI * 2;
const alea = (min, max) => min + Math.random() * (max - min);
const eclats = (fx, x, y, nombre, couleur, options) => fx.etincelles(x, y, nombre, { couleur, braise: false, taille: 0.03, ...options });

// Le rayonnement s'échappe : des photons blancs et or, et quelques électrons bleutés arrachés au passage.
function rayonner(fx, { x, y }, couleur, force) {
  fx.eclat(ECLAT.halo, x, y, { taille: 0.6 + 1.6 * force, grossit: 2 + 4 * force, duree: 0.13, couleur, force: 0.9 + force });
  fx.eclat(ECLAT.anneau, x, y, { taille: 0.3, grossit: 4 + 11 * force, duree: 0.22, couleur, force: 0.45 + 0.7 * force });
  eclats(fx, x, y, 8 + 26 * force, couleur, { vitesse: 7 + 9 * force, duree: 0.42, gravite: 3 });
  eclats(fx, x, y, 5 + 20 * force, BLEU, { vitesse: 5 + 7 * force, duree: 0.6, gravite: 1.5, taille: 0.024 });
  fx.eclairer(x, y, couleur, 4 + 14 * force, 0.24);
}

// La masse vient de se changer en énergie. Pas de feu, pas de fumée : une onde de lumière, immense, et l'espace qui en tremble.
function conversion(fx, { x, y }, couleur) {
  // Ses anneaux nets sont tracés par phenomenes.js ; ceci n'en est que le souffle.
  fx.eclat(ECLAT.souffle, x, y, { taille: 1.2, grossit: 24, duree: 0.5, couleur, force: 0.55, z: 0.2 });
  fx.eclat(ECLAT.anneau, x, y, { retard: 0.06, taille: 0.8, grossit: 20, duree: 0.5, couleur, force: 0.7, z: 0.3 });
  fx.eclat(ECLAT.gerbe, x, y, { taille: 4, grossit: 11, duree: 0.2, couleur, force: 2.2 });
  // De longs rayons filent tout autour, sans jamais ralentir.
  for (let k = 0; k < 16; k += 1) {
    const angle = (k / 16) * TOUR + alea(-0.12, 0.12);
    const v = alea(16, 24);
    fx.eclat(ECLAT.trait, x + Math.cos(angle) * 1.4, y + Math.sin(angle) * 1.4, { angle, taille: alea(1.6, 3.4), grossit: 7, plat: 0.035, duree: alea(0.35, 0.6), couleur: k % 3 ? couleur : BLANC, force: 4, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v });
  }
  eclats(fx, x, y, 120, couleur, { vitesse: 21, duree: 0.9, gravite: 2, taille: 0.045 });
  eclats(fx, x, y, 60, BLEU, { vitesse: 14, duree: 1.2, gravite: 1, taille: 0.03 });
  const sol = fx.solSous(x, y);
  if (y - sol < 3) fx.secousseSol(x, sol, 1.5);
  fx.eclairer(x, y, couleur, 24, 0.55);
  fx.rendu.onde(x, y, 1, 11, 0.8);
  fx.rendu.onde(x, y, 0.8, 5.5, 0.5);
  fx.rendu.choc(x, y, 0.6);
}

// Évènements de la simulation, pour la lumière. `couleur` : celle de l'auteur ; `vue` : celle du combattant `id`, s'il y en a un.
export const RAYONNEMENTS = {
  tir(fx, { x, y, sens, rayon, palier, genre }, { couleur }) {
    if (genre === 'energie') return; // il naît doucement entre ses mains (lumiere.js)
    fx.eclat(ECLAT.etoile, x, y, { taille: 0.7 + palier * 0.5, grossit: 3, duree: 0.1, couleur, force: 2.6 });
    fx.eclat(ECLAT.anneau, x, y, { taille: rayon * 2, grossit: 4 + palier * 3, duree: 0.2, couleur, force: 0.9 });
    eclats(fx, x, y, 6 + palier * 9, palier ? BLEU : couleur, { vitesse: 5 + palier * 2, vers: sens > 0 ? Math.PI : 0, ouverture: 2.4, duree: 0.34, gravite: 2 });
    fx.eclairer(x, y, couleur, 4 + palier * 5, 0.24);
    if (palier) fx.rendu.onde(x, y, 0.18 + palier * 0.18, 1.6 + palier, 0.3);
  },

  evaporation(fx, evenement, { couleur }) {
    const { x, y, genre, grand, eclate, rayon } = evenement;
    if (genre === 'energie') conversion(fx, evenement, couleur);
    else if (eclate) {
      rayonner(fx, evenement, couleur, 1);
      fx.eclat(ECLAT.souffle, x, y, { taille: 0.6, grossit: 12, duree: 0.34, couleur: BLANC, force: 1.6 });
      fx.rendu.onde(x, y, 0.7, 2.6 + rayon * 3, 0.36);
    } else rayonner(fx, evenement, couleur, grand ? 0.45 : 0.12);
  },

  // Elle touche : pas de feu, juste ce qu'elle arrache.
  coup(fx, evenement, { couleur }) {
    rayonner(fx, evenement, couleur, { faible: 0.08, moyen: 0.2 }[evenement.niveau] ?? 0.6);
  },
};

// Et pour l'espace et le temps.
export const COURBURES = {
  tempsRalenti(fx, { x, y, rayon }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: rayon * 0.3, grossit: rayon * 5.6, duree: 0.34, couleur, force: 0.9 });
    fx.eclairer(x, y, couleur, 6, 0.4);
    fx.rendu.onde(x, y, 0.55, rayon * 1.1, 0.6);
  },

  transport(fx, { x, y, deX, deY }, { couleur }) {
    // Là où il n'est plus, tout se referme ; là où il arrive, tout s'écarte.
    fx.eclat(ECLAT.anneau, deX, deY + 0.9, { taille: 2.4, grossit: -9, duree: 0.24, couleur, force: 1.1 });
    eclats(fx, deX, deY + 0.6, 14, couleur, { vitesse: 4, vers: -Math.PI / 2, ouverture: 2, duree: 0.4 });
    eclats(fx, x, y + 0.9, 18, couleur, { vitesse: 6, duree: 0.5, gravite: 4 });
    fx.bouffees(x, y + 0.2, 3, { vitesse: 2.6, ouverture: TOUR, taille: 0.5, duree: 0.45, opacite: 0.3 });
  },

  // Une image de lui se détache : un simple liseré, pour ne pas la trahir.
  paradoxe(fx, { x, y }) {
    fx.eclat(ECLAT.anneau, x, y + 0.95, { taille: 1.6, grossit: 2.4, duree: 0.3, couleur: BLEU, force: 0.5, z: -0.3 });
  },

  deviation(fx, { x, y, rayon }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: 0.3 + rayon, grossit: 5, duree: 0.2, couleur, force: 1 });
    eclats(fx, x, y, 8, couleur, { vitesse: 5, duree: 0.3 });
    fx.rendu.onde(x, y, 0.3, 1.4, 0.24);
  },
};

// Ce que ses phénomènes ont secoué à cette image. `chocs` : voir phenomenes.js.
export function suivrePhenomenes(fx, c, { phenomenes, eclat }) {
  for (const { x, y, onde, rayon = 2, eclair, vitesse, poussiere, poudre, couleur = eclat } of phenomenes.chocs) {
    if (onde) fx.rendu.onde(x, y, onde, rayon, 0.26 + rayon * 0.05);
    if (eclair) fx.eclairer(x, y, couleur, eclair, 0.26);
    if (vitesse) fx.rendu.choc(x, y, vitesse);
    if (poussiere) fx.secousseSol(x, fx.solSous(x, y), poussiere);
    if (poudre) fx.bouffees(x, y - 0.02, 1, { vitesse: 0.12, taille: 0.032, duree: 0.6, opacite: 0.16, couleur: 0xffffff, monte: -0.8, ecart: 0.012, z: -0.62 });
  }
}

// La lumière en vol éclaire son passage. `lumieres` : voir Lumieres.actives (lumiere.js).
export function suivreLumieres(fx, lumieres, images) {
  for (const { x, y, rayon, palier, eclat, tir, age } of lumieres) {
    const masse = tir.genre === 'energie';
    for (const image of images) {
      if (image % (masse ? 4 : 6) === 0) fx.eclairer(x, y, eclat, masse ? 9 + 9 * Math.min(1, age / 80) : 3 + rayon * 14 + palier * 2, 0.2);
      if (!masse) {
        if (palier > 1 && Math.random() < 0.6) eclats(fx, x, y, 1, BLEU, { vitesse: 3, duree: 0.45, gravite: 1, taille: 0.022 });
        continue;
      }
      // Tout ce qui est léger tombe vers elle.
      for (let k = 0; k < 2; k += 1) fx.spirale(x, y, rayon, rayon * alea(3, 6.5), k ? BLEU : eclat, 0.55, 5);
      const sol = fx.solSous(x, y);
      if (image % 5 === 0 && y - sol < 3) fx.bouffees(x + alea(-3, 3), sol + 0.1, 1, { vitesse: 1.6, vers: Math.PI / 2, ouverture: 0.8, taille: 0.6, duree: 0.8, opacite: 0.4, monte: 2.4 });
    }
  }
}
