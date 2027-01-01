// Éclats, poussière et vecteurs : les particules d'Isaac Newton. Ce qui tombe et ce qui tourne est dessiné dans gravitation.js.
// `fx` : les effets de combat (effets.js).
import { ECLAT } from './nuee.js';

const IVOIRE = 0xf4f1e6;
const AZUR = 0x9db8ff;
const CHAIR = 0xf0dfa8; // la pulpe d'une pomme
const PEAU = 0xb81f28;
const OR = 0xffd08a;
const ACIER = 0xdfe8f2;
const TERRE = 0xa89878;
const VERTS = [0x6f9a3c, 0x8fb04a, 0x4f7a2e];
const TOUR = Math.PI * 2;
const alea = (min, max) => min + Math.random() * (max - min);

// Une flèche de craie : un vecteur, dans la direction `angle`.
function vecteur(fx, x, y, angle, longueur, { duree = 0.2, force = 1.5, couleur = IVOIRE } = {}) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  fx.eclat(ECLAT.trait, x + (c * longueur) / 2, y + (s * longueur) / 2, { angle, taille: longueur, grossit: 2, plat: 0.035, duree, couleur, force, z: 0.25 });
  for (const cote of [1, -1]) {
    const a = angle + Math.PI - cote * 0.5;
    fx.eclat(ECLAT.trait, x + c * longueur + Math.cos(a) * 0.1, y + s * longueur + Math.sin(a) * 0.1, { angle: a, taille: 0.24, plat: 0.14, duree, couleur, force, z: 0.25 });
  }
}
// Des grains tirés vers un point, de plus en plus vite.
function aspirer(fx, x, y, nombre, rayon, { couleur = AZUR, force = 4, duree = 0.32, plat = 1 } = {}) {
  for (let i = 0; i < nombre * fx.part; i += 1) {
    const [a, d] = [Math.random() * TOUR, rayon * alea(0.5, 1)];
    fx.eclats.poser({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * plat, z: alea(-0.3, 0.4), vx: (-Math.cos(a) * d) / duree, vy: (-Math.sin(a) * d * plat) / duree, duree, taille: 0.034, file: 0.06, couleur, force, image: ECLAT.etincelle });
  }
}
// De petits débris, du sol ou d'une pomme.
function miettes(fx, x, y, nombre, { couleurs = [TERRE], vitesse = 3, vers = Math.PI / 2, ouverture = 2.4, taille = [0.02, 0.05], gravite = 14 } = {}) {
  for (let i = 0; i < nombre * fx.part; i += 1) {
    const [a, v] = [vers + alea(-0.5, 0.5) * ouverture, vitesse * alea(0.4, 1)];
    fx.debris.poser({ x: x + alea(-0.1, 0.1), y: y + alea(-0.05, 0.1), z: alea(-0.3, 0.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: alea(-1, 1), taille: alea(...taille), duree: alea(0.5, 1), couleur: couleurs[Math.floor(Math.random() * couleurs.length)], plat: 0.6, rugosite: 1, gravite, frein: 1, tournoie: 9 });
  }
}
const poussiere = (fx, x, y, nombre, options) => fx.bouffees(x, y, nombre, { vitesse: 1.4, taille: 0.4, duree: 0.55, opacite: 0.4, couleur: TERRE, monte: 0.4, ecart: 0.15, ...options });

const eclater = (fx, { x, y }, part = 1) => miettes(fx, x, y, 12 * part, { couleurs: [CHAIR, CHAIR, PEAU], vitesse: 4.5, ouverture: TOUR, taille: [0.025, 0.06] });
// Évènements de ses tirs, selon leur genre.
export const GRAVITES = {
  pomme: {
    tir(fx, { x, y, sens }) { fx.lignes(x, y, sens > 0 ? Math.PI : 0, 4, IVOIRE); },
    bond(fx, { x, y }) {
      poussiere(fx, x, y + 0.04, 3, { taille: 0.3 });
      fx.eclat(ECLAT.souffle, x, y + 0.03, { angle: 0, plat: 0.22, taille: 0.3, grossit: 5, duree: 0.2, couleur: IVOIRE, force: 0.9, z: 0.2 });
    },
    // Arrivée au bout de ses rebonds sans toucher personne, elle se brise, et rien d'autre.
    evaporation(fx, evenement) { eclater(fx, evenement); },
  },
  fruit: { tir(fx, { x, y }) { miettes(fx, x, y, 3, { couleurs: VERTS, vitesse: 1.6, gravite: 3, taille: [0.04, 0.08] }); }, evaporation(fx, evenement) { eclater(fx, evenement, 0.7); } },
  pendule: {
    tir(fx, { x, y, sens }) {
      fx.eclat(ECLAT.etoile, x, y, { taille: 0.7, grossit: 2, duree: 0.12, couleur: ACIER, force: 2.4 });
      fx.etincelles(x, y, 9, { couleur: ACIER, vitesse: 7, vers: sens > 0 ? 0 : Math.PI, ouverture: 1, braise: false, duree: 0.25, taille: 0.026 });
      vecteur(fx, x, y + 0.24, sens > 0 ? 0 : Math.PI, 0.75);
    },
    evaporation(fx, { x, y }) { fx.etincelles(x, y, 8, { couleur: ACIER, vitesse: 5, braise: false, duree: 0.25, taille: 0.024 }); },
  },
  mine: {
    tir(fx, { x, y, sens }) { fx.lignes(x, y, sens > 0 ? Math.PI : 0, 3, AZUR); },
    evaporation(fx, { x, y, eclate }) {
      aspirer(fx, x, y, eclate ? 26 : 8, eclate ? 2 : 0.8);
      if (!eclate) return;
      fx.eclat(ECLAT.souffle, x, y, { angle: 0, plat: 0.24, taille: 3.4, grossit: -7, duree: 0.28, couleur: AZUR, force: 1.6, z: 0.2 });
      for (const dx of [-0.9, 0, 0.9]) vecteur(fx, x + dx, y + 1.9 - Math.abs(dx) * 0.3, -Math.PI / 2, 1.2, { couleur: AZUR, duree: 0.26 });
      miettes(fx, x, y, 12, { vitesse: 3.4 });
      fx.secousseSol(x, y - 0.1, 0.8);
      fx.eclairer(x, y + 0.3, AZUR, 9, 0.3);
      fx.rendu.onde(x, y + 0.4, 0.5, 2.6, 0.32);
    },
  },
  rayon: { tir() {}, evaporation(fx, { x, y, touche }) { if (touche) fx.etincelles(x, y, 3, { couleur: IVOIRE, vitesse: 5, braise: false, duree: 0.22, taille: 0.024 }); } },
};

// Ce qui lui est propre : un champ qui s'ouvre, un élan qui change de palier.
export const LOIS = {
  champ(fx, { x, y, rayon }) {
    aspirer(fx, x, y, 24, rayon * 1.3);
    fx.eclat(ECLAT.anneau, x, y, { taille: rayon * 2.4, grossit: -6, duree: 0.26, couleur: AZUR, force: 1.5 });
    for (const dx of [-0.5, 0.5]) vecteur(fx, x + dx * rayon, y + 0.9, -Math.PI / 2, 0.95, { couleur: AZUR, duree: 0.3 });
    fx.eclairer(x, y, AZUR, 7, 0.3);
    fx.rendu.onde(x, y, 0.45, rayon * 1.5, 0.3);
  },
  elanMoyen(fx, { x, y }, { couleur }) { fx.eclat(ECLAT.anneau, x, y, { taille: 0.7, grossit: 4, duree: 0.22, couleur, force: 0.8 }); },
  elanMaximal(fx, { x, y }, { couleur }) {
    fx.eclat(ECLAT.anneau, x, y, { taille: 0.8, grossit: 7, duree: 0.34, couleur: OR, force: 1.3 });
    fx.etincelles(x, y, 16, { couleur: OR, vitesse: 5, braise: false, duree: 0.5, taille: 0.03 });
    fx.eclairer(x, y, couleur, 6, 0.3);
  },
};

// Entrée et victoires.
function suivreScene(fx, c, { gravite: nom, tombe }, images, vue) {
  const t = c.imageEtat;
  for (const image of images) {
    if (nom === 'pommier' && image % 26 === 0) miettes(fx, c.x - c.sens * 0.5 + alea(-1.1, 1.1), c.y + 2.5, 1, { couleurs: VERTS, vitesse: 0.5, gravite: 1, taille: [0.05, 0.09] });
    if (nom === 'pommier' && t >= tombe && vue.chu !== c.celebre) {
      vue.chu = c.celebre;
      poussiere(fx, c.x + c.sens * 0.52, c.y + 0.05, 2, { taille: 0.25 });
    }
    if (nom === 'orbites' && t > 30 && t < 176 && image % 3 === 0) aspirer(fx, c.x, c.y + 1.3, 1, 2.2, { duree: 0.6, force: 2.4 });
    if (nom === 'orbites' && t > 192 && t < 198) poussiere(fx, c.x + alea(-1.5, 1.5), c.y + 0.05, 2);
    if (nom === 'arcEnCiel' && t > 54 && image % 5 === 0) fx.etincelles(c.x + c.sens * 0.45, c.y + 1.95, 1, { couleur: [0xff6a5a, 0xffe34a, 0x58e06a, 0x6a8cff, 0xb25aff][image % 5], vitesse: 1.6, gravite: 1, braise: false, duree: 0.6, taille: 0.022 });
  }
}

// Ce qui accompagne ses gestes, image après image.
export function suivreGravitation(fx, c, vue, images) {
  const { gravitation } = vue;
  for (const { x, y, sens, tir, charge, declenchee } of gravitation.tirs()) {
    for (const image of images) {
      if (tir.genre === 'pomme' && image % 3 === 0) fx.eclats.poser({ x: x - sens * 0.1, y, z: 0, duree: 0.24, taille: 0.05 + 0.04 * (charge ?? 0), couleur: AZUR, force: 1.6, image: ECLAT.braise });
      if (tir.genre === 'pendule' && image % 2 === 0) fx.eclat(ECLAT.trait, x - sens * 0.5, y, { angle: 0, taille: 0.9, plat: 0.06, duree: 0.12, couleur: ACIER, force: 0.7, z: 0 });
      if (tir.genre === 'mine' && declenchee) aspirer(fx, x, y + 0.2, 4, 2.1, { duree: 0.2 });
    }
  }
  for (const z of gravitation.zones()) if (z.champ) for (const image of images) if (image % 2 === 0) aspirer(fx, z.x, z.y, 1, z.rayon * 1.2);
  if (!vue.objet.visible) return;
  if (vue.scene) {
    suivreScene(fx, c, vue.scene, images, gravitation);
    return;
  }
  const { coup, image: n } = c.action ?? {};
  if (!coup || c.etat !== 'attaque' || c.arretImpact > 0) return;
  const { preparation: p, active } = coup.duree;
  const devant = c.sens > 0 ? 0 : Math.PI;
  const frappe = n >= p && n < p + active;
  // Une fois par coup, à l'image où il porte : même si l'affichage en saute une.
  if (n >= p && gravitation.trace !== c.action) {
    gravitation.trace = c.action;
    const [x, y] = [c.x + c.sens * 0.55, c.y + (coup.zone?.y ?? 1.2)];
    if (coup.animation === 'loi1') vecteur(fx, x, y + 0.14, devant, 0.7);
    if (coup.animation === 'loi2') for (const dy of [0.2, -0.06]) vecteur(fx, x - c.sens * 0.2, y + dy, devant, 1 + ((c.action.puissance ?? 1) > 1 ? 0.4 : 0), { force: 1.8 });
    if (coup.gravite === 'reaction') {
      // L'action, et la réaction : deux vecteurs égaux et opposés, et l'onde qui les sépare.
      vecteur(fx, x + c.sens * 0.3, y + 0.05, devant, 1.1, { force: 2, duree: 0.26 });
      vecteur(fx, x - c.sens * 0.3, y + 0.05, devant + Math.PI, 1.1, { force: 2, duree: 0.26 });
      fx.eclat(ECLAT.anneau, x + c.sens * 0.7, y, { taille: 0.5, grossit: 8, duree: 0.24, couleur: IVOIRE, force: 1.3 });
    }
    if (coup.gravite === 'onde') {
      for (const cote of [1, -1]) miettes(fx, c.x + cote * 1.5, c.y + 0.05, 8, { vers: cote > 0 ? Math.PI * 0.72 : Math.PI * 0.28, ouverture: 0.7, vitesse: 4.4 }); // les débris reviennent vers lui
      aspirer(fx, c.x, c.y + 0.3, 20, 2.3, { plat: 0.3 });
    }
    if (coup.gravite === 'maree') for (const cote of [1, -1]) poussiere(fx, c.x + cote * 1.1, c.y + 0.08, 5, { vitesse: 4, vers: cote > 0 ? 0.3 : Math.PI - 0.3, ouverture: 0.6, taille: 0.6 });
    if (coup.gravite === 'effondrement') exploser(fx, c.x + c.sens * 0.9, c.y + 2.3);
  }
  if (coup.gravite === 'systeme' && n >= 33 && gravitation.chute !== c.action) {
    gravitation.chute = c.action;
    const [x, y] = [c.x + c.sens * 0.72, c.y + 0.06];
    fx.eclat(ECLAT.souffle, x, y, { angle: 0, plat: 0.2, taille: 0.8, grossit: 22, duree: 0.6, couleur: AZUR, force: 1.6, z: 0 });
    fx.secousseSol(x, y, 1);
    fx.rendu.onde(x, y + 0.5, 0.8, 7, 0.6);
  }
  for (const image of images) {
    if (coup.gravite === 'systeme' && n > 36) aspirer(fx, c.x + c.sens * 0.9, c.y + 2.3, image % 2, 6.5, { duree: 0.7, force: 2.4, couleur: image % 3 ? AZUR : OR });
    if (coup.gravite === 'effondrement' && n < p) aspirer(fx, c.x + c.sens * 0.9, c.y + 2.3, 7, 7, { duree: 0.24, force: 6, couleur: OR });
    if (coup.gravite === 'poids' && frappe && image % 2 === 0) fx.lignes(c.x + c.sens * 0.16, c.y + 0.1, Math.PI / 2, 2, AZUR);
  }
}

// Tout ce qui avait convergé repart.
function exploser(fx, x, y) {
  fx.eclat(ECLAT.gerbe, x, y, { taille: 4, grossit: 14, duree: 0.32, couleur: OR, force: 2.6 });
  fx.eclat(ECLAT.souffle, x, y, { taille: 1.2, grossit: 28, duree: 0.55, couleur: AZUR, force: 1.5 });
  fx.etincelles(x, y, 120, { couleur: OR, vitesse: 20, duree: 1.1, taille: 0.036 });
  fx.etincelles(x, y, 60, { couleur: AZUR, vitesse: 14, braise: false, duree: 0.9, taille: 0.034 });
  fx.secousseSol(x, y - 2.3, 1.5, true);
  fx.eclairer(x, y, OR, 26, 0.6);
  fx.rendu.onde(x, y, 1, 11, 0.7);
  fx.rendu.choc(x, y, 0.8);
}
