// Bourre, vase et pollen : les particules de Quenouille. Ses grenouilles, son tapis et son ciel sont dessinés dans marecage.js.
// `fx` : les effets de combat (effets.js).
import { ECLAT } from './nuee.js';

const BOURRE = 0xfff3da;
const VASE = 0x5a4222;
const EAU = 0x8fae96;
const POLLEN = 0xffcf5a;
const HERBE = 0x9ee06a;
const TOUR = Math.PI * 2;
const alea = (min, max) => min + Math.random() * (max - min);

// Des graines légères, qui flottent longtemps.
const duvet = (fx, x, y, nombre, options) => fx.bouffees(x, y, nombre, { vitesse: 1.8, taille: 0.42, duree: 1.3, opacite: 0.72, couleur: BOURRE, monte: 0.15, ecart: 0.2, z: 0.1, ...options });
const pollen = (fx, x, y, nombre, options) => fx.etincelles(x, y, nombre, { couleur: POLLEN, vitesse: 4, gravite: 1.2, duree: 0.9, taille: 0.03, force: 5, ...options });

// Une gerbe de vase : des gouttes qui retombent et tachent le sol.
export function eclabousser(fx, x, y, force = 1, { vers = Math.PI / 2, ouverture = 2.2 } = {}) {
  for (let i = 0; i < 9 * force * fx.part; i += 1) {
    const angle = vers + alea(-0.5, 0.5) * ouverture;
    const v = alea(2, 6.5) * (0.7 + force * 0.3);
    fx.goutte(x + alea(-0.15, 0.15), y + 0.1, alea(-0.3, 0.4), Math.cos(angle) * v, Math.abs(Math.sin(angle)) * v, alea(-1, 1.4), alea(0.022, 0.055), i % 3 ? VASE : 0x3f3318);
  }
  fx.bouffees(x, y + 0.12, 2 + 2 * force, { vitesse: 2.4 + force, vers, ouverture, taille: 0.5 + 0.2 * force, duree: 0.5, opacite: 0.55, couleur: EAU, monte: -0.6 });
}

// Évènements de ses tirs. `couleur` : celle de l'auteur.
export const GRENOUILLES = {
  tir(fx, { x, y, sens, palier = 0, rayon }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: rayon * 2, grossit: 4 + palier * 2, duree: 0.2, couleur: HERBE, force: 0.9 });
    duvet(fx, x, y, 4 + palier * 3, { vers: sens > 0 ? 0.3 : Math.PI - 0.3, ouverture: 1.4, vitesse: 3 });
    pollen(fx, x, y, 6 + palier * 8, { vitesse: 6 });
    fx.eclairer(x, y, couleur, 3 + palier * 4, 0.24);
  },
  bond(fx, { x, y, rayon }) {
    eclabousser(fx, x, y, 0.5 + rayon * 2);
    fx.eclat(ECLAT.souffle, x, y + 0.04, { angle: 0, plat: 0.16, taille: rayon, grossit: 5, duree: 0.22, couleur: EAU, force: 0.6, z: 0 });
  },
  evaporation(fx, { x, y, rayon = 0.3, grand, eclate }, { couleur }) {
    if (!eclate) {
      duvet(fx, x, y, grand ? 5 : 3);
      fx.etincelles(x, y, 8, { couleur: HERBE, vitesse: 4, duree: 0.3, taille: 0.03 });
      return;
    }
    fx.eclat(ECLAT.gerbe, x, y, { taille: 1.4 + rayon * 2, grossit: 8, duree: 0.2, couleur: POLLEN, force: 2.4 });
    fx.eclat(ECLAT.souffle, x, y, { taille: 0.5, grossit: 10 + rayon * 8, duree: 0.32, couleur: BOURRE, force: 1.1 });
    duvet(fx, x, y, 13, { vitesse: 5.5, taille: 0.62, duree: 1.2, opacite: 0.6, ecart: 0.35 });
    pollen(fx, x, y, 46, { vitesse: 11 });
    eclabousser(fx, x, y, 1.4, { ouverture: TOUR });
    fx.eclairer(x, y, couleur, 11, 0.3);
    fx.rendu.onde(x, y, 0.5, 3, 0.34);
  },
};

// La vague qu'elle laisse continuer seule : elle part, puis s'étale ou se brise sur quelqu'un. `y` est à mi-hauteur de la vague.
export const VAGUES = {
  tir(fx, { x, y, sens }) {
    eclabousser(fx, x - sens * 0.6, y - 0.7, 1, { vers: sens > 0 ? 2.2 : 0.94, ouverture: 1.2 });
  },
  evaporation(fx, { x, y, touche }) {
    eclabousser(fx, x, y - 0.7, touche ? 1.6 : 0.8);
  },
};

// Le nuage de bourre vient de s'ouvrir.
export const BOURRES = {
  nuage(fx, { x, y, rayon }) {
    duvet(fx, x, y, 5 + rayon * 4, { vitesse: rayon * 2.6, taille: 0.5 + rayon * 0.1, duree: 1.2, opacite: 0.55, ecart: rayon * 0.4 });
    fx.eclat(ECLAT.souffle, x, y, { taille: rayon * 0.5, grossit: rayon * 4, duree: 0.34, couleur: BOURRE, force: 0.6, z: 0 });
  },
};

// Et ceux de son marais.
export const MARAIS = {
  tapis(fx, { x, y, rayon }) {
    for (const cote of [-1, 1]) eclabousser(fx, x + cote * rayon * 0.7, y, 0.8, { vers: Math.PI / 2 - cote * 0.6, ouverture: 1 });
  },
  maraisAgite(fx, { x, y }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: 0.7, grossit: 6, duree: 0.34, couleur, force: 1.3 });
    pollen(fx, x, y, 22, { vitesse: 6, gravite: -1 });
  },
  eclosion(fx, { x, y }, { couleur }) {
    fx.eclat(ECLAT.gerbe, x, y, { taille: 2.6, grossit: 9, duree: 0.3, couleur: POLLEN, force: 2.6, z: -0.3 });
    fx.eclat(ECLAT.souffle, x, y, { taille: 0.8, grossit: 13, duree: 0.4, couleur, force: 1.5 });
    duvet(fx, x, y, 12, { vitesse: 5 });
    pollen(fx, x, y, 48, { vitesse: 10, gravite: 0 });
    fx.eclairer(x, y, couleur, 14, 0.4);
    fx.rendu.onde(x, y, 0.5, 3.4, 0.36);
  },
};

// Le sillage d'une vague de vase, et l'écume à sa crête.
function ecumer(fx, x, y, sens, image) {
  if (image % 2 === 0) eclabousser(fx, x - sens * 0.3, y, 0.7, { vers: sens > 0 ? 2.4 : 0.74, ouverture: 0.9 });
  fx.bouffees(x + sens * 0.8, y + 0.35, 1, { vitesse: 1.5, taille: 0.5, duree: 0.45, opacite: 0.6, couleur: EAU, monte: 0.4 });
}

// Ce qui accompagne ses gestes, image après image.
export function suivreMarecage(fx, c, vue, images) {
  const { marecage } = vue;
  for (const { x, y, sens, tir } of marecage.tirs()) {
    if (tir.genre === 'vague') for (const image of images) ecumer(fx, x - sens * tir.x, y - tir.y, sens, image);
  }
  for (const { x, y } of marecage.chocs.splice(0)) {
    eclabousser(fx, x, y, 1.1);
    duvet(fx, x, y + 0.3, 5, { vitesse: 4, taille: 0.7 });
    fx.etincelles(x, y + 0.2, 16, { vitesse: 9, vers: Math.PI / 2, ouverture: 2 });
    fx.eclat(ECLAT.gerbe, x, y + 0.3, { taille: 1.2, grossit: 7, duree: 0.18, couleur: POLLEN, force: 2 });
    fx.eclairer(x, y, 0xffa04a, 6, 0.2);
  }
  // Les nuages de bourre restent en suspens ; on voit encore au travers.
  for (const { x, y, rayon, reste } of marecage.nuages()) {
    for (const image of images) {
      if (reste < 12 || image % 3) continue;
      const [a, r] = [Math.random() * TOUR, Math.sqrt(Math.random()) * rayon * 0.85];
      duvet(fx, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, { vitesse: 0.5, taille: 0.5, duree: 1, opacite: 0.38, z: Math.random() < 0.5 ? -0.7 : 0.5 });
      if (image % 6 === 0) pollen(fx, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, { vitesse: 0.8, gravite: 0.4, duree: 1.1 });
    }
  }
  for (const { x, y, rayon, reste } of c.tapis && !c.estKO ? [c.tapis] : []) {
    for (const image of images) if (image % 9 === 0 && reste > 15) fx.bouffees(x + alea(-rayon, rayon), y + 0.08, 1, { vitesse: 0.5, taille: 0.24, duree: 0.6, opacite: 0.4, couleur: EAU, monte: 0.9 });
  }
  if (!vue.objet.visible) return;
  const scene = vue.scene?.marais;
  if (scene) {
    const t = c.imageEtat;
    for (const image of images) {
      if (scene === 'flaque' && t > 6 && t < 40 && image % 5 === 0) eclabousser(fx, c.x + alea(-0.4, 0.4), c.y, 0.3);
      if (scene === 'flaque' && t > 34 && t < 48 && image % 3 === 0) eclabousser(fx, c.x, c.y, 1);
      if (scene === 'pollen' && t > 24 && image % 3 === 0) pollen(fx, c.x + alea(-0.7, 0.7), c.y + alea(0, 0.5), 2, { vitesse: 2.4, vers: Math.PI / 2, ouverture: 0.7, gravite: -1.2, duree: 1.5 });
      if (scene === 'plume' && t > 92 && t < 104) duvet(fx, c.x + 0.1, c.y + 1.5, 4, { vitesse: 5, duree: 1.5 });
      if (scene === 'plume' && t > 104 && t < 108 && image % 2 === 0) {
        fx.debris.poser({ x: c.x + 0.35, y: c.y + 2.3, z: 0.4, vx: 0.4, vy: 0.6, vz: 0.1, taille: 0.13, duree: 3.4, couleur: BOURRE, plat: 0.06, rugosite: 1, gravite: 1.6, frein: 3, tournoie: 3 });
      }
    }
    return;
  }
  const { coup, image: n } = c.action ?? {};
  if (!coup || c.etat !== 'attaque' || c.arretImpact > 0) return;
  const { preparation, active } = coup.duree;
  const frappe = n >= preparation && n < preparation + active;
  const [torse, sol] = [c.y + 1, fx.solSous(c.x, c.y)];
  for (const image of images) {
    if (frappe && coup.fend) { // la vague de vase
      ecumer(fx, c.x, c.y, c.sens, image);
    }
    if (frappe && coup.trajet?.incline) { // la spirale de graines
      const a = n * 0.72;
      for (const k of [0, Math.PI]) duvet(fx, c.x + Math.cos(a + k) * 0.75, c.y + 0.35 + 0.7 * ((n % 7) / 7), 1, { vitesse: 0.9, vers: -Math.PI / 2, ouverture: 1, taille: 0.46, duree: 0.85, z: Math.sin(a + k) * 0.7 });
      pollen(fx, c.x, c.y + 0.3, 2, { vers: -Math.PI / 2, ouverture: 1.6 });
    }
    if (frappe && coup.rasant && coup.miroir && image % 3 === 0 && c.sol) for (const cote of [-1, 1]) eclabousser(fx, c.x + cote * 0.6, c.y, 0.35, { vers: Math.PI / 2 - cote * 0.7, ouverture: 0.8 });
    if (frappe && coup.ascendant && !coup.trajet && !coup.ultime && image % 2 === 0) pollen(fx, c.x + c.sens * 0.05, c.y + 1.9, 3, { vitesse: 9, vers: Math.PI / 2, ouverture: 0.35, duree: 0.5 });
    if (coup.marecage === 'pluie' && n > 30) { // des vagues de bourre balaient le sol
      if (image % 2 === 0) duvet(fx, c.x + alea(-7.5, 7.5), sol + alea(0.1, 1.2), 1, { vitesse: 4, vers: image % 4 ? 0.1 : Math.PI - 0.1, ouverture: 0.3, taille: 1.1, duree: 1, opacite: 0.5 });
      if (image % 4 === 0) pollen(fx, c.x + alea(-7, 7), sol + alea(0, 4), 2, { vitesse: 2, gravite: -1, duree: 1.2 });
    }
  }
  if (coup.marecage === 'choc' && n >= preparation && vue.marecage.eclate !== c.action) {
    vue.marecage.eclate = c.action;
    fx.eclat(ECLAT.souffle, c.x, torse, { taille: 1.4, grossit: 26, duree: 0.55, couleur: BOURRE, force: 1.3 });
    fx.eclat(ECLAT.gerbe, c.x, torse, { taille: 4, grossit: 13, duree: 0.3, couleur: POLLEN, force: 2.6 });
    for (let i = 0; i < 26; i += 1) duvet(fx, c.x, torse, 1, { vitesse: alea(6, 17), taille: 1, duree: 1.5, opacite: 0.6, ecart: 0.5 });
    pollen(fx, c.x, torse, 130, { vitesse: 20, duree: 1.3 });
    for (const cote of [-1, 1]) eclabousser(fx, c.x + cote, c.y, 2.4, { vers: Math.PI / 2 - cote * 0.5 });
    fx.secousseSol(c.x, c.y, 1.5, true);
    fx.eclairer(c.x, torse, POLLEN, 24, 0.6);
    fx.rendu.onde(c.x, torse, 1, 10, 0.7);
    fx.rendu.choc(c.x, torse, 0.7);
    // Des plumes blanches, qui n'en finissent pas de retomber.
    for (let i = 0; i < 26 * fx.part; i += 1) {
      fx.debris.poser({ x: c.x + alea(-4, 4), y: c.y + alea(2.5, 6), z: alea(-0.6, 0.8), vx: alea(-2, 2), vy: alea(0, 2.4), vz: 0, taille: alea(0.08, 0.16), duree: alea(2, 3.6), couleur: 0xffffff, plat: 0.05, rugosite: 1, gravite: 2, frein: 2.6, tournoie: 5 });
    }
  }
}
