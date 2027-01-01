// Feuilles, plumes, poussière et papier : les particules de Charles Darwin. Ses animaux et ses décors sont dessinés dans faune.js.
// `fx` : les effets de combat (effets.js).
import { ECLAT } from './nuee.js';

const VERTS = [0x6f9a3c, 0x8fb04a, 0x4f7a2e, 0xb0a04a];
const TERRE = 0xb49a72;
const PLUMES = [0xe9e0d0, 0x8a7558, 0x4a3d30];
const PAPIER = 0xeee0c0;
const OR = 0xffd48a;
const EAU = 0xbfe0e6;
const TOUR = Math.PI * 2;
const alea = (min, max) => min + Math.random() * (max - min);
const unDe = (liste) => liste[Math.floor(Math.random() * liste.length)];

// De petites choses plates qui tournoient et retombent : des feuilles, des plumes, des pages.
function voltiger(fx, x, y, nombre, { couleurs = VERTS, vitesse = 3.4, vers = Math.PI / 2, ouverture = TOUR, taille = [0.05, 0.1], duree = [0.7, 1.4], gravite = 4, ecart = 0.15 } = {}) {
  for (let i = 0; i < nombre * fx.part; i += 1) {
    const [a, v] = [vers + alea(-0.5, 0.5) * ouverture, vitesse * alea(0.35, 1)];
    fx.debris.poser({
      x: x + alea(-ecart, ecart), y: y + alea(-ecart, ecart), z: alea(-0.3, 0.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: alea(-1, 1),
      taille: alea(...taille), duree: alea(...duree), couleur: unDe(couleurs), plat: 0.07, rugosite: 1, gravite, frein: 2.6, tournoie: 7,
    });
  }
}
const plumes = (fx, x, y, nombre, options) => voltiger(fx, x, y, nombre, { couleurs: PLUMES, gravite: 1.5, duree: [1.1, 2.2], taille: [0.05, 0.09], ...options });
const pages = (fx, x, y, nombre, options) => voltiger(fx, x, y, nombre, { couleurs: [PAPIER, 0xe2d2ac], gravite: 2.2, duree: [0.9, 1.6], taille: [0.09, 0.15], ...options });
const poussiere = (fx, x, y, nombre, options) => fx.bouffees(x, y, nombre, { vitesse: 1.4, taille: 0.42, duree: 0.6, opacite: 0.42, couleur: TERRE, monte: 0.5, ecart: 0.15, ...options });

// Un animal arrive, ou s'en va : un petit nuage de feuilles et de poussière.
function surgir(fx, x, y, force = 1) {
  poussiere(fx, x, y + 0.1, 3 + 3 * force, { vitesse: 2.2, taille: 0.4 + 0.2 * force });
  voltiger(fx, x, y + 0.15, 6 + 7 * force, { ouverture: 2.6, vitesse: 3.6 });
}
const TAILLES = { lezard: 0.5, iguane: 1, tortue: 1.6 };

// Évènements de ses tirs, selon leur genre. `y` est à mi-hauteur de l'animal.
const animal = {
  tir(fx, { x, y, rayon, genre }) { surgir(fx, x, y - rayon, TAILLES[genre]); },
  evaporation(fx, { x, y, rayon = 0.3, genre, eclate }) {
    surgir(fx, x, y - rayon, TAILLES[genre] * 0.6);
    if (!eclate) return;
    // La queue de l'iguane a balayé tout autour de lui.
    fx.eclat(ECLAT.souffle, x, y, { angle: 0, plat: 0.3, taille: 0.7, grossit: 10, duree: 0.24, couleur: TERRE, force: 0.9, z: 0.2 });
    fx.secousseSol(x, y - rayon, 0.5);
  },
};
export const ANIMAUX = {
  lezard: animal, iguane: animal, tortue: animal,
  pinson: {
    tir(fx, { x, y, sens }) {
      plumes(fx, x, y, 4, { vers: sens > 0 ? 2.6 : 0.5, ouverture: 1.4 });
      pages(fx, x - sens * 0.15, y, 2, { vers: Math.PI / 2, ouverture: 1.6, vitesse: 2.4 });
    },
    evaporation(fx, { x, y, touche }) { plumes(fx, x, y, touche ? 9 : 3); },
  },
  liane: {
    tir(fx, { x, y, sens }) {
      fx.etincelles(x, y - 0.2, 12, { couleur: 0xd9c48a, vitesse: 7, vers: sens > 0 ? 0 : Math.PI, ouverture: 0.7, gravite: 9, duree: 0.4, taille: 0.024, braise: false });
      poussiere(fx, x, y - 0.4, 2);
    },
    capture(fx, { x, y }) {
      voltiger(fx, x, y, 14, { vitesse: 4.4 });
      fx.eclat(ECLAT.anneau, x, y, { taille: 1.5, grossit: -4, duree: 0.2, couleur: 0xa9cf6a, force: 0.8 });
    },
    battement(fx, { x, y }) { voltiger(fx, x, y, 3, { vitesse: 2.4 }); },
    evaporation(fx, { x, y, eclate }) { voltiger(fx, x, y, eclate ? 12 : 5); },
  },
};

// Ce qu'il apprend, et ce qu'il en fait.
export const LECONS = {
  analyse(fx, { x, y }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: 1.7, grossit: -5, duree: 0.22, couleur: PAPIER, force: 0.9 });
    fx.etincelles(x, y, 8, { couleur, vitesse: 4, braise: false, duree: 0.3, taille: 0.028 });
    pages(fx, x, y, 3, { vitesse: 2.6, vers: Math.PI / 2, ouverture: 2 });
  },
  adaptation(fx, { x, y }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: 0.7, grossit: 5, duree: 0.24, couleur, force: 0.9 });
    voltiger(fx, x, y, 7, { vitesse: 2.6 });
  },
  evolution(fx, { x, y }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: 0.8, grossit: 7, duree: 0.34, couleur, force: 1.2 });
    voltiger(fx, x, y - 0.5, 18, { vitesse: 5, vers: Math.PI / 2, ouverture: 2.4, gravite: 2.4 });
    fx.etincelles(x, y, 16, { couleur: OR, vitesse: 5, vers: Math.PI / 2, ouverture: 2, gravite: -1, braise: false, duree: 0.6, taille: 0.03 });
    fx.eclairer(x, y, couleur, 7, 0.34);
  },
};

// Entrée et victoires.
function suivreScene(fx, c, nom, images) {
  const t = c.imageEtat;
  for (const image of images) {
    if (nom === 'barque' && t < 92 && image % 7 === 0) fx.bouffees(c.x - c.sens * 0.55 + alea(-1.1, 1.1), c.y + 0.05, 1, { vitesse: 0.9, taille: 0.5, duree: 0.8, opacite: 0.4, couleur: EAU, monte: 0.3, z: alea(-0.5, 0.5) });
    if (nom === 'barque' && t < 12 && image % 2 === 0) fx.goutte(c.x - c.sens * 0.5 + alea(-1, 1), c.y + 0.1, alea(-0.3, 0.5), alea(-2, 2), alea(2, 4.5), alea(-1, 1), alea(0.02, 0.045), 0x9cc4cc);
    if (nom === 'rocher' && t > 174 && t < 182) plumes(fx, c.x + c.sens * 0.45, c.y + 1.3, 1, { vitesse: 1.6 });
    if (nom === 'compagne' && t < 32 && image % 8 === 0) poussiere(fx, c.x + c.sens * 1.1, c.y + 0.05, 1);
  }
}

// Ce qui accompagne ses gestes, image après image.
export function suivreFaune(fx, c, vue, images) {
  const { faune } = vue;
  for (const { x, y, rayon, sens, tir } of faune.tirs()) {
    for (const image of images) {
      if (tir.genre === 'tortue' && image % 5 === 0) poussiere(fx, x + alea(-0.6, 0.6), y - rayon + 0.05, 1, { taille: 0.5 });
      if (tir.genre === 'iguane' && image % 6 === 0) poussiere(fx, x - sens * 0.3, y - rayon + 0.05, 1, { taille: 0.34 });
      if (tir.genre === 'lezard' && image % 4 === 0) poussiere(fx, x - sens * 0.3, y - rayon + 0.04, 1, { taille: 0.24, duree: 0.4 });
      if (tir.genre === 'pinson' && image % 9 === 0) plumes(fx, x - sens * 0.2, y, 1, { vitesse: 1 });
    }
  }
  for (const { x, y } of faune.envols.splice(0)) surgir(fx, x, y, 0.6);
  if (!vue.objet.visible) return;
  if (vue.scene) {
    suivreScene(fx, c, vue.scene.faune, images);
    return;
  }
  const { coup, image: n } = c.action ?? {};
  if (!coup || c.etat !== 'attaque' || c.arretImpact > 0) return;
  const { preparation: p, active } = coup.duree;
  const geste = c.moveset.animations[coup.animation]?.faune;
  const frappe = n >= p && n < p + active;
  for (const image of images) {
    // L'animal qu'il vient de siffler sort de son nuage.
    if (n === p - 5 && ['pousse', 'queue', 'cortege'].includes(geste)) for (const cote of geste === 'cortege' ? [1, -1] : [c.sens]) surgir(fx, c.x + cote * 0.9, c.y, 1.1);
    if (frappe && ['pousse', 'cortege'].includes(geste) && image % 4 === 0) {
      const avance = coup.zone.x + (coup.zoneFin.x - coup.zone.x) * ((n - p) / active);
      for (const cote of geste === 'cortege' ? [1, -1] : [c.sens]) poussiere(fx, c.x + cote * (avance + alea(-0.5, 0.3)), c.y + 0.05, 1, { taille: 0.55 });
    }
    if (geste === 'queue' && n === p) fx.eclat(ECLAT.souffle, c.x + c.sens * 1.4, c.y + 0.4, { angle: 0, plat: 0.24, taille: 0.8, grossit: 9, duree: 0.2, couleur: TERRE, force: 0.9, z: 0.3 });
    if (geste === 'envol' && n === p) voltiger(fx, c.x, c.y + 1, 6, { vers: Math.PI / 2, ouverture: 1.4 });
    if (frappe && ['envol', 'nuee', 'fregate', 'beagle'].includes(geste) && image % (geste === 'beagle' ? 6 : 3) === 0) plumes(fx, c.x + alea(-0.5, 0.5), c.y + (geste === 'beagle' ? 2.1 : alea(1.4, 2.8)), 1, { vitesse: 2 });
    if (geste === 'beagle' && frappe && image % 15 === 0) fx.bouffees(c.x, c.y + 1.7, 3, { vitesse: 3.4, vers: -Math.PI / 2, ouverture: 2.4, taille: 0.5, duree: 0.4, opacite: 0.26 });
    if (coup.animation === 'fossile3' && n === p + 1) pages(fx, c.x + c.sens * 0.7, c.y + 1.2, 11, { vers: c.sens > 0 ? 0.7 : Math.PI - 0.7, ouverture: 1.9, vitesse: 5.4 });
    if (coup.faune === 'epoques') lire(fx, c, n, p, image);
  }
  if (coup.faune === 'arbre' && n >= p && faune.eclate !== c.action) {
    faune.eclate = c.action;
    eclore(fx, c.x, c.y + 1.2);
  }
}

// Le livre s'ouvre : sa lumière attire tout, des pages lui reviennent, puis les époques défilent.
function lire(fx, c, n, p, image) {
  const [x, y] = [c.x + c.sens * 0.55, c.y + 1.45];
  if (n > 12 && n < p) {
    const [a, loin] = [Math.random() * TOUR, alea(2.4, 6)];
    fx.eclats.poser({ x: x + Math.cos(a) * loin, y: y + Math.sin(a) * loin * 0.6, z: alea(-0.4, 0.4), vx: -Math.cos(a) * loin * 2.4, vy: -Math.sin(a) * loin * 1.44, duree: 0.4, taille: 0.05, file: 0.08, couleur: OR, force: 5, image: ECLAT.braise });
    if (image % 5 === 0) fx.eclat(ECLAT.halo, x, y, { taille: 1.4 + (n / p) * 1.6, duree: 0.16, couleur: OR, force: 1.4, z: 0.1 });
    if (image % 8 === 0) fx.eclairer(x, y, OR, 6 + 8 * (n / p), 0.24);
  }
  if (n > 10 && image % 4 === 0) pages(fx, x, y, 1, { vers: Math.PI / 2, ouverture: 2, vitesse: 4 });
  if (n < p) return;
  const sol = fx.solSous(c.x, c.y);
  if (n < p + 26 && image % 2 === 0) fx.bouffees(c.x + alea(-7, 7), sol + alea(0, 3), 1, { vitesse: 1, taille: 0.3, duree: 1, opacite: 0.35, couleur: EAU, monte: 2.4 });
  else if (image % 3 === 0) voltiger(fx, c.x + alea(-7, 7), sol + alea(1, 5), 1, { vitesse: 3 });
}

// L'arbre du vivant rejette tout dans une vague de feuilles et de lumière.
function eclore(fx, x, y) {
  fx.eclat(ECLAT.gerbe, x, y, { taille: 4, grossit: 13, duree: 0.3, couleur: OR, force: 2.4 });
  fx.eclat(ECLAT.souffle, x, y, { taille: 1.4, grossit: 26, duree: 0.55, couleur: 0xa9cf6a, force: 1.3 });
  for (let i = 0; i < 7; i += 1) voltiger(fx, x, y + i * 0.4, 14, { vitesse: 16, duree: [1.2, 2.6], taille: [0.08, 0.17], gravite: 2.4, ecart: 0.6 });
  fx.etincelles(x, y, 110, { couleur: OR, vitesse: 19, duree: 1.2, taille: 0.035 });
  fx.secousseSol(x, y - 1.2, 1.5, true);
  fx.eclairer(x, y, OR, 24, 0.6);
  fx.rendu.onde(x, y, 1, 10, 0.7);
  fx.rendu.choc(x, y, 0.7);
}
