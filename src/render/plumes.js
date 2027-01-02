// Plumes, miettes et échardes : les particules d'Échalas. Son oie, son traversin et sa brioche sont dessinés dans chambre.js.
// `fx` : les effets de combat (effets.js).
import { ECLAT } from './nuee.js';

const PLUME = 0xffffff;
const LUNE = 0xffe27a;
const NUIT = 0xa9c4ff;
const MIES = [0xe79a3f, 0xffd083, 0xc97a2c];
const BOIS = [0xa8743e, 0x7c5230, 0xc99a5e];
const SANTE = 0x9dff9a;
const TOUR = Math.PI * 2;
const alea = (min, max) => min + Math.random() * (max - min);

// Des plumes, qui jaillissent puis n'en finissent pas de retomber.
function plumer(fx, x, y, nombre, { vitesse = 4, vers = Math.PI / 2, ouverture = TOUR, duree = 2.2 } = {}) {
  for (let i = 0; i < nombre * fx.part; i += 1) {
    const [a, v] = [vers + alea(-0.5, 0.5) * ouverture, vitesse * alea(0.3, 1)];
    fx.debris.poser({ x: x + alea(-0.15, 0.15), y: y + alea(-0.15, 0.15), z: alea(-0.3, 0.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: alea(-1, 1), taille: alea(0.06, 0.13), duree: duree * alea(0.6, 1), couleur: PLUME, plat: 0.05, rugosite: 1, gravite: 2, frein: 2.8, tournoie: 6 });
  }
}
function emietter(fx, x, y, nombre, { couleurs = MIES, vitesse = 3, vers = Math.PI / 2, ouverture = 2.4, taille = [0.025, 0.06] } = {}) {
  for (let i = 0; i < nombre * fx.part; i += 1) {
    const [a, v] = [vers + alea(-0.5, 0.5) * ouverture, vitesse * alea(0.4, 1)];
    fx.debris.poser({ x: x + alea(-0.1, 0.1), y: y + alea(0, 0.12), z: alea(-0.3, 0.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: alea(-1, 1), taille: alea(...taille), duree: alea(0.5, 1), couleur: couleurs[Math.floor(Math.random() * couleurs.length)], plat: 0.5, rugosite: 1, gravite: 15, frein: 0.8, tournoie: 12 });
  }
}
const souffle = (fx, x, y, nombre, options) => fx.bouffees(x, y, nombre, { vitesse: 1.6, taille: 0.45, duree: 0.5, opacite: 0.5, couleur: PLUME, monte: 0.3, ecart: 0.12, ...options });
const echardes = (fx, x, y, nombre, vitesse) => emietter(fx, x, y, nombre, { couleurs: BOIS, vitesse, ouverture: 2, taille: [0.04, 0.12] });

// Évènements de ses tirs, selon leur genre.
const tomber = (fx, { x, y }) => souffle(fx, x, y + 0.04, 2, { taille: 0.28 });
export const ETOFFES = {
  pantoufle: { tir(fx, { x, y, sens }) { fx.lignes(x, y, sens > 0 ? Math.PI : 0, 4, PLUME); }, evaporation(fx, { x, y }) { souffle(fx, x, y, 3); } },
  brioche: {
    tir(fx, { x, y }) { emietter(fx, x, y, 3, { vitesse: 1.6 }); },
    bond: tomber,
    coup(fx, { x, y }) { emietter(fx, x, y, 9, { vitesse: 4.4, ouverture: TOUR }); },
    evaporation(fx, { x, y }) { emietter(fx, x, y, 6); souffle(fx, x, y, 2); },
  },
  miette: { tir(fx, { x, y }) { emietter(fx, x, y, 4, { vitesse: 2.4 }); }, bond: tomber, evaporation(fx, { x, y }) { souffle(fx, x, y, 2); } },
};

// Ce qui arrive à sa jauge, à sa santé, et à ceux qu'il plante dans le sol.
export const REVEILS = {
  reveilMonte(fx, { x, y }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: 0.7, grossit: 6, duree: 0.28, couleur, force: 1.2 });
    fx.etincelles(x, y, 14, { couleur, vitesse: 6, braise: false, duree: 0.4, taille: 0.034 });
  },
  grandReveil(fx, { x, y }, { couleur }) {
    fx.eclat(ECLAT.gerbe, x, y, { taille: 3.4, grossit: 9, duree: 0.34, couleur, force: 2.6, z: -0.4 });
    fx.eclat(ECLAT.souffle, x, y, { taille: 0.8, grossit: 16, duree: 0.42, couleur: PLUME, force: 1.3 });
    fx.etincelles(x, y, 44, { couleur, vitesse: 12, gravite: 3, duree: 0.8 });
    plumer(fx, x, y, 12, { vitesse: 7 });
    fx.eclairer(x, y, couleur, 18, 0.5);
    fx.rendu.onde(x, y, 0.6, 4.4, 0.45);
  },
  rendort(fx, { x, y }) {
    souffle(fx, x, y + 0.3, 6, { couleur: NUIT, taille: 0.6, duree: 0.9, monte: 0.9 });
  },
  soin(fx, { x, y, force }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: 1.8, grossit: -4, duree: 0.28, couleur: SANTE, force: 0.9 });
    fx.etincelles(x, y - 0.5, 6 + force * 2, { couleur: SANTE, vitesse: 3.4, vers: Math.PI / 2, ouverture: 1.4, gravite: -2, duree: 0.8, taille: 0.036, force: 5 });
    fx.eclairer(x, y, SANTE, 5, 0.35);
  },
  ramasse(fx, { x, y }) { emietter(fx, x, y, 8, { vitesse: 2.6 }); },
  deterre(fx, { x, y }) {
    echardes(fx, x, fx.solSous(x, y), 12, 5.5);
    fx.secousseSol(x, fx.solSous(x, y), 0.6);
  },
};

// Ce qui accompagne ses gestes, image après image.
export function suivreChambre(fx, c, vue, images) {
  const { chambre } = vue;
  if (!vue.objet.visible) return;
  const scene = vue.scene?.nuit;
  const t = c.imageEtat;
  if (scene) {
    for (const image of images) {
      if (scene === 'glissade' && t < 46 && image % 3 === 0) souffle(fx, c.x + 0.2, c.y + 0.06, 1, { vers: 2.6, ouverture: 0.6, vitesse: 2.4 });
      if (scene === 'glissade' && t > 45 && t < 49) plumer(fx, c.x + 0.5, c.y + 0.5, 6, { vitesse: 5 });
      if (scene === 'eclair' && t > 36 && t < 104 && image % 4 === 0) fx.etincelles(c.x + alea(-0.8, 0.8), c.y + alea(0, 1.6), 2, { couleur: LUNE, vitesse: 3, vers: Math.PI / 2, ouverture: 0.6, gravite: -2, duree: 0.8, taille: 0.04 });
    }
    return;
  }
  const { coup, image: n } = c.action ?? {};
  if (!coup || c.etat !== 'attaque' || c.arretImpact > 0) return;
  const { preparation, active } = coup.duree;
  const frappe = n >= preparation && n < preparation + active;
  const torse = c.y + 1.1;
  for (const image of images) {
    if (frappe && coup.plumes && !coup.oie) plumer(fx, c.x + c.sens * alea(1, 2), c.y + alea(0.8, 1.5), 3, { vitesse: 5, vers: c.sens > 0 ? 0.5 : Math.PI - 0.5, ouverture: 2 });
    if (frappe && coup.oie) plumer(fx, c.x, c.y + alea(1.6, 2.8), 2, { vitesse: 3.4 });
    if (frappe && coup.traverse) { // il file comme une comète
      fx.eclat(ECLAT.trait, c.x - c.sens * 0.5, torse + alea(-0.7, 0.7), { angle: 0, taille: alea(1.4, 2.8), plat: 0.05, duree: 0.26, couleur: image % 2 ? LUNE : PLUME, force: 1.5, z: -0.3 });
      fx.etincelles(c.x - c.sens * 0.4, torse, 4, { couleur: LUNE, vitesse: 6, vers: c.sens > 0 ? Math.PI : 0, ouverture: 1.2, duree: 0.5 });
      if (image % 3 === 0) plumer(fx, c.x, torse, 2, { vitesse: 4 });
    }
    if (coup.nuit === 'cent' && n > 8 && n < preparation && image % 2 === 0) fx.spirale(c.x + c.sens * 0.1, c.y + 2.5, 0.2, 2.2, LUNE, 0.3, 7, 1);
    if (coup.nuit === 'cent' && frappe && image % 3 === 0) {
      const [a, r] = [Math.random() * TOUR, alea(1.5, 6)];
      const [x, y] = [c.x + Math.cos(a) * r, c.y + 1.5 + Math.sin(a) * r * 0.7];
      fx.eclat(ECLAT.etoile, x, y, { taille: alea(0.7, 1.4), grossit: 3, duree: 0.14, couleur: LUNE, force: 2.2 });
      fx.lignes(x, y, a + Math.PI, 2, PLUME);
    }
  }
  if (n < preparation || chambre.frappe === c.action || !(coup.enterre || coup.nuit === 'centFin')) return;
  chambre.frappe = c.action;
  if (coup.enterre) {
    for (const cote of [-1, 1]) echardes(fx, c.x + cote * 0.8, c.y, 9, 5);
    fx.secousseSol(c.x, c.y, 0.9, true);
    return;
  }
  fx.eclat(ECLAT.souffle, c.x, torse, { taille: 1.4, grossit: 26, duree: 0.5, couleur: PLUME, force: 1.4 });
  fx.eclat(ECLAT.gerbe, c.x, torse, { taille: 4, grossit: 13, duree: 0.3, couleur: LUNE, force: 2.8 });
  fx.etincelles(c.x, torse, 110, { couleur: LUNE, vitesse: 20, duree: 1.1 });
  plumer(fx, c.x, torse, 70, { vitesse: 15, duree: 3.4 });
  fx.secousseSol(c.x, c.y, 1.5, true);
  fx.eclairer(c.x, torse, LUNE, 24, 0.6);
  fx.rendu.onde(c.x, torse, 1, 10, 0.7);
  fx.rendu.choc(c.x, torse, 0.7);
}
