// Corps et tenues simples, façon dessin animé : servent si un modèle réaliste n'a pas pu être chargé.
// Tous les personnages partagent le même squelette ; seule l'apparence change.
// Pour un nouveau style : une fonction qui habille le squelette, ajoutée à COSTUMES.
import * as THREE from 'three';
import { OS } from '../data/squelette.js';
import { EPEE } from '../sim/lame.js';
import { echalas } from './echalas.js';
import { quenouille } from './quenouille.js';
import { Etoffe } from './ruban.js';

const COTES = [['G', -1], ['D', 1]];

// Trois teintes franches, façon dessin animé.
function degradeToon() {
  const texture = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
  texture.needsUpdate = true;
  return texture;
}

// Contour sombre : la même forme, retournée et gonflée le long de ses normales.
function materiauContour() {
  const materiau = new THREE.MeshBasicMaterial({ color: 0x1a1030, side: THREE.BackSide });
  materiau.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normalize(normal) * 0.026;');
  };
  return materiau;
}

// De quoi tailler des formes à trois teintes, cernées de noir. Sert aussi à ce qui accompagne un personnage dessiné (chambre.js).
export function outillage() {
  const gradientMap = degradeToon();
  const contour = materiauContour();
  const toon = (color) => new THREE.MeshToonMaterial({ color, gradientMap });
  const forme = (geometrie, materiau, parent, x = 0, y = 0, z = 0, avecContour = true) => {
    const maille = new THREE.Mesh(geometrie, materiau);
    maille.position.set(x, y, z);
    maille.castShadow = true;
    if (avecContour) maille.add(new THREE.Mesh(geometrie, contour));
    parent.add(maille);
    return maille;
  };
  const bille = (rayon, materiau, parent, x, y, z) => forme(new THREE.SphereGeometry(rayon, 20, 16), materiau, parent, x, y, z);
  const tube = (haut, bas, longueur, materiau, parent, x = 0, y = 0, z = 0, ouvert = false) => (
    forme(new THREE.CylinderGeometry(haut, bas, longueur, 18, 1, ouvert), materiau, parent, x, y, z)
  );
  const groupe = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  return { toon, forme, bille, tube, groupe };
}

function squelette(racine, { groupe }) {
  const s = { pivot: groupe(racine, 0, OS.bassin, 0), extremites: {} }; // pivot : centre du corps, pour les roulades
  s.bassin = groupe(s.pivot);
  s.buste = groupe(s.bassin);
  s.torse = groupe(s.buste, 0, OS.dos, 0); // dos en deux parties, pour qu'il se courbe
  s.tete = groupe(s.torse, 0, 0.4, 0);
  s.meche = groupe(s.tete, -0.02, 0.47, 0);
  for (const [cote, z] of COTES) {
    s[`epaule${cote}`] = groupe(s.torse, 0, OS.epaule, z * OS.largeur);
    s[`coude${cote}`] = groupe(s[`epaule${cote}`], 0, -OS.bras, 0);
    s.extremites[`gant${cote}`] = groupe(s[`coude${cote}`], 0, -OS.avantBras, 0);
    s[`hanche${cote}`] = groupe(s.bassin, 0, -0.02, z * 0.1);
    s[`genou${cote}`] = groupe(s[`hanche${cote}`], 0, -OS.cuisse, 0);
    s.extremites[`botte${cote}`] = groupe(s[`genou${cote}`], 0, -OS.tibia, 0);
  }
  return s;
}

// Membre en deux segments qui s'affinent, avec une articulation ronde.
function habiller({ forme, bille }, haut, bas, longueurs, [r1, r2, r3], matiereHaut, matiereBas = matiereHaut) {
  bille(r1, matiereHaut, haut);
  forme(new THREE.CylinderGeometry(r1, r2, longueurs[0], 14, 1, true), matiereHaut, haut, 0, -longueurs[0] / 2, 0);
  bille(r2, matiereBas, bas);
  forme(new THREE.CylinderGeometry(r2, r3, longueurs[1], 14, 1, true), matiereBas, bas, 0, -longueurs[1] / 2, 0);
}
const BRAS = [OS.bras, OS.avantBras];
const JAMBE = [OS.cuisse, OS.tibia];

const tour = (points) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 24);
const PROFIL_TORSE = [[0.001, -0.05], [0.12, -0.02], [0.155, 0.1], [0.19, 0.22], [0.17, 0.3], [0.09, 0.35], [0.001, 0.36]];

function regard(s, { bille, groupe }, blanc, noir) {
  s.yeux = [-0.1, 0.1].map((z) => {
    const oeil = groupe(s.tete, 0.235, 0.24, z);
    bille(0.065, blanc, oeil).scale.set(0.6, 1.25, 1);
    bille(0.033, noir, oeil, 0.035, 0, 0);
    return oeil;
  });
}

// Cible peinte sur le torse de l'adversaire d'entraînement.
function cibleTorse(s, { forme }, detail, blanc) {
  for (const [rayon, z, materiau] of [[0.15, 0.2, detail], [0.095, 0.205, blanc], [0.042, 0.21, detail]]) {
    forme(new THREE.CircleGeometry(rayon, 24), materiau, s.torse, 0.02, 0.14, z, false);
  }
}

// ---------- Stick Man ----------
function stickman(s, o, { couleur, accent, cible }) {
  const { toon, forme, bille } = o;
  const [corps, detail, blanc, noir] = [couleur, accent, 0xffffff, 0x1a1030].map(toon);
  s.lumineux = [corps, detail];
  bille(0.14, detail, s.bassin).scale.set(0.95, 0.8, 1.05);
  forme(new THREE.CylinderGeometry(0.13, 0.11, 0.27, 16), corps, s.buste, 0, 0.14, 0);
  forme(tour(PROFIL_TORSE), corps, s.torse).scale.set(0.82, 1, 1.05);
  forme(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 10), corps, s.torse, 0, 0.38, 0);

  bille(0.27, corps, s.tete, 0, 0.23, 0);
  regard(s, o, blanc, noir);
  const bandeau = forme(new THREE.TorusGeometry(0.262, 0.035, 8, 32), detail, s.tete, -0.005, 0.355, 0);
  bandeau.rotation.x = Math.PI / 2;
  bandeau.scale.setScalar(0.93);
  forme(new THREE.ConeGeometry(0.07, 0.22, 10), corps, s.meche, 0, 0.08, 0);
  if (cible) cibleTorse(s, o, detail, blanc);

  for (const [cote] of COTES) {
    const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
    habiller(o, s[`epaule${cote}`], s[`coude${cote}`], BRAS, [0.075, 0.058, 0.048], corps);
    bille(0.115, detail, main, 0, -0.02, 0).scale.set(1.05, 1.1, 0.9);
    bille(0.045, detail, main, 0.085, 0.015, 0);
    forme(new THREE.CylinderGeometry(0.075, 0.062, 0.07, 12), blanc, main, 0, 0.075, 0);
    habiller(o, s[`hanche${cote}`], s[`genou${cote}`], JAMBE, [0.095, 0.072, 0.058], corps);
    const chaussure = forme(new THREE.CapsuleGeometry(0.082, 0.14, 6, 14), detail, pied, 0.065, 0.015, 0);
    chaussure.rotation.z = Math.PI / 2;
    chaussure.scale.set(0.9, 1, 1.05);
    forme(new THREE.CylinderGeometry(0.078, 0.078, 0.06, 12), blanc, pied, 0, 0.085, 0);
  }

  // Écharpe (sauf le mannequin).
  s.etoffes = [];
  if (cible) return;
  forme(new THREE.TorusGeometry(0.095, 0.045, 8, 20), detail, s.torse, 0, 0.36, 0).rotation.x = Math.PI / 2;
  s.etoffes.push(new Etoffe({ parent: s.torse, ancre: [-0.11, 0.36, 0], couleur: accent }));
}

// ---------- Boxeur ----------
function boxeur(s, o, { couleur, accent, gants, cible }) {
  const { toon, forme, bille, tube } = o;
  const [peau, short, gant, blanc, noir, or] = [couleur, accent, gants, 0xffffff, 0x1a1030, 0xffd34d].map(toon);
  s.lumineux = [peau, short, gant];
  s.gants = gant; // brillent quand la jauge KO est pleine

  // Short à bande blanche et ceinture de champion.
  tube(0.165, 0.185, 0.18, short, s.bassin, 0, -0.01, 0);
  tube(0.168, 0.168, 0.075, blanc, s.bassin, 0, 0.095, 0);
  const plaque = tube(0.085, 0.085, 0.04, or, s.bassin, 0.165, 0.095, 0);
  plaque.rotation.z = Math.PI / 2;

  tube(0.15, 0.128, 0.27, peau, s.buste, 0, 0.14, 0);
  forme(tour([[0.001, -0.05], [0.135, -0.02], [0.18, 0.09], [0.225, 0.22], [0.195, 0.31], [0.095, 0.36], [0.001, 0.37]]), peau, s.torse).scale.set(0.84, 1, 1.06);
  for (const z of [-0.09, 0.09]) bille(0.1, peau, s.torse, 0.105, 0.17, z).scale.set(0.6, 0.72, 0.95);
  tube(0.075, 0.09, 0.13, peau, s.torse, 0, 0.38, 0);
  if (cible) cibleTorse(s, o, gant, blanc);

  // Visage carré, crête et pansement sur le nez.
  bille(0.255, peau, s.tete, 0, 0.23, 0).scale.set(1, 1, 0.96);
  bille(0.15, peau, s.tete, 0.09, 0.1, 0).scale.set(1, 0.75, 1.1);
  regard(s, o, blanc, noir);
  bille(0.045, peau, s.tete, 0.262, 0.165, 0);
  forme(new THREE.BoxGeometry(0.02, 0.035, 0.13), blanc, s.tete, 0.292, 0.185, 0, false);
  for (const [cote, z] of COTES) {
    const sourcil = forme(new THREE.BoxGeometry(0.035, 0.038, 0.13), noir, s.tete, 0.232, 0.345, z * 0.1, false);
    sourcil.rotation.x = -z * 0.32;
    bille(0.055, peau, s.tete, -0.02, 0.22, z * 0.245).scale.set(0.8, 1.2, 0.6);
    s[`sourcil${cote}`] = sourcil;
  }
  const crete = forme(new THREE.TorusGeometry(0.262, 0.055, 8, 20, Math.PI * 0.72), gant, s.tete, 0, 0.23, 0);
  crete.rotation.z = Math.PI * 0.27;
  crete.scale.z = 1.15;
  for (const angle of [55, 80, 105, 130, 155]) {
    const pointe = forme(new THREE.ConeGeometry(0.055, 0.13, 8), gant, s.tete, Math.cos((angle * Math.PI) / 180) * 0.35, 0.23 + Math.sin((angle * Math.PI) / 180) * 0.35, 0);
    pointe.rotation.z = ((angle - 90) * Math.PI) / 180;
  }

  for (const [cote, z] of COTES) {
    const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
    habiller(o, s[`epaule${cote}`], s[`coude${cote}`], BRAS, [0.105, 0.078, 0.06], peau);
    bille(0.088, peau, s[`epaule${cote}`], 0.02, -0.17, 0).scale.set(1, 1.3, 1); // biceps
    // Gros gants, avec pouce et bande de serrage.
    bille(0.165, gant, main, 0.012, -0.055, 0).scale.set(1.08, 1.06, 0.95);
    bille(0.066, gant, main, 0.13, 0.03, -z * 0.03).scale.set(1, 1.35, 1);
    tube(0.092, 0.105, 0.09, blanc, main, 0, 0.095, 0);

    habiller(o, s[`hanche${cote}`], s[`genou${cote}`], JAMBE, [0.115, 0.085, 0.062], peau);
    tube(0.135, 0.158, 0.23, short, s[`hanche${cote}`], 0, -0.1, 0);
    forme(new THREE.BoxGeometry(0.06, 0.22, 0.016), blanc, s[`hanche${cote}`], 0, -0.1, z * 0.15, false);
    // Bottines montantes.
    tube(0.092, 0.08, 0.2, blanc, s[`genou${cote}`], 0, -0.28, 0);
    tube(0.098, 0.098, 0.045, short, s[`genou${cote}`], 0, -0.19, 0);
    const semelle = forme(new THREE.CapsuleGeometry(0.082, 0.13, 6, 14), short, pied, 0.065, 0.012, 0);
    semelle.rotation.z = Math.PI / 2;
    semelle.scale.set(0.88, 1, 1.05);
  }
  s.etoffes = [];
}

// ---------- Épéiste ----------
function epeiste(s, o, { couleur, accent, cape }) {
  const { toon, forme, bille, tube, groupe } = o;
  const [peau, tunique, etoffe, cheveux, cuir, culotte, or, blanc, noir, acier, bout] = [
    couleur, accent, cape, 0x4a2f1e, 0x74492f, 0x3a2b24, 0xe8be55, 0xffffff, 0x1a1030, 0xdbe6f2, 0x7fe9ff,
  ].map(toon);
  s.lumineux = [peau, tunique, etoffe, culotte, cuir];
  s.pointe = bout;

  // Casaque à basques frappée d'une croix, ceinture et col rabattu.
  bille(0.14, culotte, s.bassin).scale.set(0.95, 0.8, 1.05);
  const basques = toon(accent);
  basques.side = THREE.DoubleSide;
  tube(0.142, 0.215, 0.2, basques, s.bassin, 0, -0.03, 0, true);
  s.lumineux.push(basques);
  tube(0.146, 0.146, 0.055, cuir, s.bassin, 0, 0.08, 0);
  forme(new THREE.BoxGeometry(0.03, 0.075, 0.09), or, s.bassin, 0.145, 0.08, 0);
  tube(0.128, 0.118, 0.27, tunique, s.buste, 0, 0.14, 0);
  forme(tour(PROFIL_TORSE), tunique, s.torse).scale.set(0.84, 1, 1.05);
  for (const x of [-0.168, 0.168]) {
    forme(new THREE.BoxGeometry(0.02, 0.24, 0.04), blanc, s.torse, x, 0.13, 0, false);
    forme(new THREE.BoxGeometry(0.02, 0.04, 0.2), blanc, s.torse, x, 0.16, 0, false);
  }
  tube(0.075, 0.165, 0.06, blanc, s.torse, 0, 0.35, 0);

  // Cheveux longs, moustache, chapeau à plume.
  bille(0.25, peau, s.tete, 0, 0.23, 0);
  bille(0.262, cheveux, s.tete, -0.09, 0.25, 0).scale.set(0.92, 1, 1.02);
  for (const z of [-1, 1]) {
    const favori = forme(new THREE.ConeGeometry(0.05, 0.2, 8), cheveux, s.tete, 0.035, 0.13, z * 0.225);
    favori.rotation.set(z * 0.14, 0, Math.PI + 0.1);
  }
  regard(s, o, blanc, noir);
  for (const z of [-1, 1]) bille(0.05, cheveux, s.tete, 0.245, 0.135, z * 0.05).scale.set(0.35, 0.32, 1.1);
  forme(new THREE.ConeGeometry(0.035, 0.1, 8), cheveux, s.tete, 0.215, 0.005, 0).rotation.z = Math.PI;
  const chapeau = groupe(s.tete, -0.02, 0.39, 0);
  chapeau.rotation.set(0.1, 0, 0.13);
  tube(0.375, 0.39, 0.035, culotte, chapeau);
  tube(0.165, 0.225, 0.19, culotte, chapeau, 0, 0.1, 0);
  tube(0.228, 0.234, 0.05, etoffe, chapeau, 0, 0.04, 0);
  bille(0.04, or, chapeau, 0.09, 0.05, 0.2);
  // La plume se balance avec le mouvement.
  chapeau.add(s.meche);
  s.meche.position.set(0.05, 0.05, 0.19);
  const plume = groupe(s.meche);
  plume.rotation.z = 0.95;
  bille(0.075, blanc, plume, 0, 0.17, 0).scale.set(0.8, 2.3, 0.4);
  bille(0.055, blanc, plume, 0.035, 0.36, 0).scale.set(1, 1.4, 0.45);
  s.souplesse = 0.45;

  for (const [cote, z] of COTES) {
    const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
    habiller(o, s[`epaule${cote}`], s[`coude${cote}`], BRAS, [0.076, 0.058, 0.05], tunique, blanc);
    bille(0.105, tunique, s[`epaule${cote}`], 0, -0.03, 0).scale.set(1, 1.05, 0.95);
    tube(0.078, 0.084, 0.03, or, s[`epaule${cote}`], 0, -0.12, 0);
    tube(0.068, 0.092, 0.1, cuir, main, 0, 0.09, 0).rotation.x = Math.PI; // gant à revers
    bille(0.078, cuir, main, 0, 0, 0);
    bille(0.034, cuir, main, 0.055, 0.02, -z * 0.02);

    habiller(o, s[`hanche${cote}`], s[`genou${cote}`], JAMBE, [0.092, 0.07, 0.055], culotte);
    tube(0.088, 0.072, 0.27, cuir, s[`genou${cote}`], 0, -0.24, 0);
    tube(0.115, 0.094, 0.075, cuir, s[`genou${cote}`], 0, -0.1, 0);
    const botte = forme(new THREE.CapsuleGeometry(0.075, 0.14, 6, 14), cuir, pied, 0.068, 0.01, 0);
    botte.rotation.z = Math.PI / 2;
    botte.scale.set(0.88, 1, 1);
  }

  // Épée : dans la main droite, la lame prolonge l'avant-bras. Mêmes dimensions que les zones de frappe.
  s.poignet = groupe(s.extremites.gantD);
  const debut = EPEE.prise - OS.bras - OS.avantBras;
  const corps = EPEE.longueur - EPEE.pointe;
  tube(0.022, 0.024, 0.2, cuir, s.poignet, 0, 0.02, 0);
  bille(0.042, or, s.poignet, 0, 0.13, 0);
  const garde = tube(0.02, 0.02, 0.3, or, s.poignet, 0, -debut, 0);
  garde.rotation.z = Math.PI / 2;
  for (const x of [-0.15, 0.15]) bille(0.032, or, s.poignet, x, -debut, 0);
  const arceau = forme(new THREE.TorusGeometry(0.105, 0.014, 6, 16, Math.PI), or, s.poignet, 0, 0.022, 0);
  arceau.rotation.z = -Math.PI / 2;
  const lame = forme(new THREE.CylinderGeometry(0.05, 0.05, corps, 4), acier, s.poignet, 0, -debut - corps / 2, 0);
  lame.scale.set(1, 1, 0.4);
  const pointe = forme(new THREE.ConeGeometry(0.05, EPEE.pointe, 4), bout, s.poignet, 0, -debut - corps - EPEE.pointe / 2, 0);
  pointe.rotation.x = Math.PI;
  pointe.scale.set(1, 1, 0.4);

  const largeurCape = (t) => 0.2 + 0.28 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5);
  s.etoffes = [
    new Etoffe({ parent: s.torse, ancre: [-0.14, 0.3, 0], couleur: cape, maillons: 9, pas: 0.1, largeur: largeurCape, brise: 5, poids: 13, profondeur: -0.12 }),
    new Etoffe({ parent: s.tete, ancre: [-0.27, 0.2, 0], couleur: 0x4a2f1e, maillons: 4, pas: 0.07, largeur: (t) => 0.15 * (1 - t * 0.75), brise: 6, poids: 12 }),
  ];
}

// ---------- Giga Chad ----------
function gigachad(s, o, { couleur, accent, slip }) {
  const { toon, forme, bille, tube } = o;
  const [peau, etoffe, or, cheveux, blanc, noir] = [couleur, slip, accent, 0x3a2416, 0xffffff, 0x1a1030].map(toon);
  s.lumineux = [peau, etoffe];

  bille(0.155, etoffe, s.bassin).scale.set(0.95, 0.72, 1.08);
  tube(0.142, 0.15, 0.03, or, s.bassin, 0, 0.085, 0);
  tube(0.168, 0.125, 0.27, peau, s.buste, 0, 0.14, 0);
  for (const y of [0.04, 0.12, 0.2]) for (const z of [-0.045, 0.045]) bille(0.05, peau, s.buste, 0.115, y, z).scale.set(0.5, 0.75, 0.9);
  forme(tour([[0.001, -0.05], [0.155, -0.02], [0.215, 0.1], [0.265, 0.23], [0.21, 0.33], [0.105, 0.38], [0.001, 0.39]]), peau, s.torse).scale.set(0.8, 1, 1.12);
  for (const z of [-0.105, 0.105]) bille(0.125, peau, s.torse, 0.125, 0.18, z).scale.set(0.6, 0.72, 0.95);
  tube(0.095, 0.125, 0.14, peau, s.torse, 0, 0.38, 0);

  // Mâchoire carrée, barbe taillée, cheveux plaqués en arrière.
  bille(0.24, peau, s.tete, 0, 0.25, 0).scale.set(1, 1.04, 0.94);
  bille(0.17, cheveux, s.tete, 0.06, 0.09, 0).scale.set(1.02, 0.78, 1.08);
  bille(0.05, peau, s.tete, 0.235, 0.115, 0).scale.set(0.5, 0.5, 1.1);
  bille(0.25, cheveux, s.tete, -0.035, 0.32, 0).scale.set(1.04, 0.86, 0.98);
  regard(s, o, blanc, noir);
  for (const [cote, z] of COTES) {
    s[`sourcil${cote}`] = forme(new THREE.BoxGeometry(0.035, 0.036, 0.13), cheveux, s.tete, 0.225, 0.335, z * 0.1, false);
    const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
    habiller(o, s[`epaule${cote}`], s[`coude${cote}`], BRAS, [0.125, 0.088, 0.06], peau);
    bille(0.108, peau, s[`epaule${cote}`], 0.025, -0.17, 0).scale.set(1, 1.25, 1); // biceps
    bille(0.088, peau, s[`coude${cote}`], 0.01, -0.1, 0).scale.set(1, 1.3, 1);
    bille(0.1, peau, main, 0.01, -0.03, 0).scale.set(1.05, 1.1, 0.9);
    habiller(o, s[`hanche${cote}`], s[`genou${cote}`], JAMBE, [0.14, 0.092, 0.06], peau);
    bille(0.095, peau, s[`genou${cote}`], -0.03, -0.13, 0).scale.set(1, 1.35, 1); // mollet
    const plante = forme(new THREE.CapsuleGeometry(0.068, 0.14, 6, 14), peau, pied, 0.065, 0.0, 0);
    plante.rotation.z = Math.PI / 2;
    plante.scale.set(0.85, 1, 1.05);
  }
  s.etoffes = [];
}

// ---------- Stephen Hawking ----------
// Un trait plein entre deux points, dans le repère de `parent`.
function barre({ forme }, rayon, materiau, parent, de, a) {
  const [d, f] = [de, a].map((p) => new THREE.Vector3(...p));
  const maille = forme(new THREE.CylinderGeometry(rayon, rayon, d.distanceTo(f), 12), materiau, parent, ...d.clone().add(f).multiplyScalar(0.5));
  maille.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.sub(d).normalize());
  return maille;
}

// Les pièces de la machine portent les noms et les places de celles du modèle réaliste : le même code les anime (fauteuil.js).
function hawking(s, o, { couleur, costume, lambeaux: [peinture], eclat }) {
  const { toon, forme, bille, tube, groupe } = o;
  const [peau, tissu, laque, cuir, blindage, chrome, cheveux, blanc, noir, feu] = [couleur, costume, peinture, 0x24262c, 0xd8d4cc, 0x9aa2ab, 0x6a4c34, 0xf4f1ea, 0x1a1030, eclat].map(toon);
  s.lumineux = [peau, tissu, laque, blindage];
  const boite = (l, h, p, materiau, parent, x, y, z) => forme(new THREE.BoxGeometry(l, h, p), materiau, parent, x, y, z);

  const chassis = groupe(s.pivot.parent);
  const siege = groupe(chassis, 0, 0.46, 0);
  const m = s.machine = { chassis, siege, tuyere: groupe(chassis, 0.16, 0.335, 0) };
  boite(0.72, 0.15, 0.36, laque, chassis, -0.02, 0.32, 0);
  tube(0.05, 0.12, 0.2, feu, m.tuyere, 0, -0.14, 0);
  boite(0.52, 0.09, 0.46, cuir, siege, 0.02, 0.07, 0);
  boite(0.09, 0.78, 0.42, cuir, siege, -0.3, 0.42, 0).rotation.z = 0.12;
  boite(0.07, 0.16, 0.2, cuir, siege, -0.3, 0.92, 0);

  // L'homme, assis.
  barre(o, 0.135, tissu, siege, [-0.1, 0.2, 0], [-0.2, 0.52, 0]);
  barre(o, 0.05, blanc, siege, [-0.13, 0.5, 0], [-0.13, 0.62, 0]);
  siege.add(s.tete);
  s.tete.position.set(-0.13, 0.66, 0);
  s.tete.scale.setScalar(0.82);
  bille(0.24, peau, s.tete, 0, 0.25, 0).scale.set(1, 1.08, 0.94);
  bille(0.25, cheveux, s.tete, -0.045, 0.33, 0).scale.set(1.04, 0.88, 1.02);
  regard(s, o, blanc, noir);
  for (const z of [-0.1, 0.1]) forme(new THREE.TorusGeometry(0.075, 0.012, 6, 20), noir, s.tete, 0.262, 0.245, z, false).rotation.y = Math.PI / 2;

  for (const [cote, z] of COTES) {
    m[`capot${cote}`] = groupe(chassis, -0.36, 0.345, z * 0.24);
    boite(0.36, 0.05, 0.1, laque, m[`capot${cote}`], 0.17, 0.1, z * 0.03);
    m[`roue${cote}`] = groupe(chassis, -0.2, 0.2, z * 0.275);
    m[`fourche${cote}`] = groupe(chassis, 0.47, 0.235, z * 0.255);
    m[`roulette${cote}`] = groupe(m[`fourche${cote}`], -0.05, -0.135, 0);
    for (const [roue, rayon, large] of [[m[`roue${cote}`], 0.2, 0.08], [m[`roulette${cote}`], 0.1, 0.05]]) {
      tube(rayon, rayon, large, cuir, roue).rotation.x = Math.PI / 2;
      for (const angle of [0, Math.PI / 2]) boite(rayon * 1.5, rayon * 0.2, large + 0.012, chrome, roue, 0, 0, 0).rotation.z = angle;
    }

    // Accoudoir, bras posé dessus, jambe et repose-pied.
    boite(0.34, 0.05, 0.08, cuir, siege, -0.02, 0.27, z * 0.25);
    barre(o, 0.055, tissu, siege, [-0.2, 0.55, z * 0.17], [-0.17, 0.34, z * 0.22]);
    barre(o, 0.045, tissu, siege, [-0.17, 0.34, z * 0.22], [0.05, 0.33, z * 0.24]);
    bille(0.05, peau, siege, 0.1, 0.33, z * 0.24);
    barre(o, 0.075, tissu, siege, [-0.09, 0.18, z * 0.1], [0.31, 0.18, z * 0.12]);
    barre(o, 0.06, tissu, siege, [0.31, 0.18, z * 0.12], [0.42, -0.24, z * 0.14]);
    boite(0.22, 0.09, 0.09, noir, siege, 0.48, -0.27, z * 0.14);
    boite(0.26, 0.025, 0.13, chrome, siege, 0.49, -0.33, z * 0.14);

    // Bras robotique : épaule, coude, deux étages qui coulissent et une pince à trois doigts.
    m[`tourelle${cote}`] = groupe(chassis, -0.36, 1, z * 0.25);
    m[`bras${cote}`] = groupe(m[`tourelle${cote}`]);
    m[`avant${cote}`] = groupe(m[`bras${cote}`], 0, 0.7, 0);
    m[`tige1${cote}`] = groupe(m[`avant${cote}`]);
    m[`tige2${cote}`] = groupe(m[`tige1${cote}`]);
    m[`poignet${cote}`] = groupe(m[`tige2${cote}`], 0, 0.7, 0);
    barre(o, 0.03, chrome, siege, [-0.32, 0.5, z * 0.12], [-0.36, 0.54, z * 0.25]);
    for (const nom of ['tourelle', 'avant']) bille(0.085, chrome, m[nom + cote], 0, 0, 0);
    barre(o, 0.062, blindage, m[`bras${cote}`], [0, 0.05, 0], [0, 0.62, 0]);
    barre(o, 0.056, blindage, m[`avant${cote}`], [0, 0.05, 0], [0, 0.6, 0]);
    barre(o, 0.04, laque, m[`tige1${cote}`], [0, 0.08, 0], [0, 0.63, 0]);
    barre(o, 0.03, chrome, m[`tige2${cote}`], [0, 0.1, 0], [0, 0.68, 0]);
    bille(0.055, laque, m[`poignet${cote}`], 0, 0.02, 0);
    for (const [n, dx, dz] of [[1, -0.04, 0], [2, 0.02, -z * 0.035], [3, 0.02, z * 0.035]]) {
      const doigt = m[`doigt${n}${cote}`] = groupe(m[`poignet${cote}`], dx, 0.056, dz);
      barre(o, 0.016, chrome, doigt, [0, 0, 0], [dx * 0.9, 0.08, dz * 0.9]);
      barre(o, 0.014, chrome, doigt, [dx * 0.9, 0.08, dz * 0.9], [-dx * 0.3, 0.17, -dz * 0.3]);
    }
  }
  s.etoffes = [];
}

// ---------- Nikola Tesla ----------
function tesla(s, o, { couleur, costume, accent, eclat }) {
  const { toon, forme, bille, tube } = o;
  const [peau, drap, cravate, cheveux, cuivre, acier, cuir, blanc, noir, foudre] = [couleur, costume, accent, 0x17141a, 0xb8683a, 0x8b929b, 0x15121a, 0xf4f1ea, 0x1a1030, eclat].map(toon);
  s.lumineux = [peau, drap, cuivre];

  // Veste cintrée à basques, gilet et chaîne de montre, col montant.
  bille(0.13, drap, s.bassin).scale.set(0.9, 0.8, 1.02);
  const basques = toon(costume);
  basques.side = THREE.DoubleSide;
  tube(0.128, 0.182, 0.2, basques, s.bassin, 0, -0.03, 0, true);
  s.lumineux.push(basques);
  tube(0.126, 0.122, 0.27, drap, s.buste, 0, 0.14, 0);
  forme(tour(PROFIL_TORSE), drap, s.torse).scale.set(0.78, 1, 0.98);
  forme(new THREE.BoxGeometry(0.03, 0.26, 0.1), blanc, s.torse, 0.14, 0.21, 0, false);
  forme(new THREE.BoxGeometry(0.034, 0.22, 0.045), cravate, s.torse, 0.148, 0.2, 0, false);
  forme(new THREE.TorusGeometry(0.045, 0.006, 6, 16, Math.PI), cuivre, s.buste, 0.125, 0.16, 0.02, false).rotation.set(0, Math.PI / 2, Math.PI);
  tube(0.075, 0.086, 0.09, blanc, s.torse, 0, 0.36, 0);

  // Visage allongé, raie sur le côté, petite moustache.
  bille(0.24, peau, s.tete, 0, 0.24, 0).scale.set(0.96, 1.12, 0.9);
  bille(0.245, cheveux, s.tete, -0.045, 0.33, 0).scale.set(1.0, 0.88, 0.96);
  regard(s, o, blanc, noir);
  for (const z of [-1, 1]) bille(0.042, cheveux, s.tete, 0.228, 0.125, z * 0.04).scale.set(0.4, 0.42, 1.05);

  // La bobine miniature : un socle, un enroulement de cuivre, une sphère.
  tube(0.055, 0.062, 0.04, acier, s.torse, -0.19, 0.12, 0);
  tube(0.034, 0.034, 0.17, cuivre, s.torse, -0.19, 0.22, 0);
  bille(0.05, foudre, s.torse, -0.19, 0.34, 0);

  for (const [cote, z] of COTES) {
    const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
    habiller(o, s[`epaule${cote}`], s[`coude${cote}`], BRAS, [0.072, 0.056, 0.05], drap);
    tube(0.054, 0.056, 0.05, blanc, main, 0, 0.12, 0);
    tube(0.064, 0.064, 0.055, acier, main, 0, 0.07, 0);
    for (const y of [0.05, 0.092]) tube(0.068, 0.068, 0.012, cuivre, main, 0, y, 0);
    bille(0.066, peau, main, 0, -0.01, 0);
    bille(0.03, peau, main, 0.05, 0.02, -z * 0.02);
    habiller(o, s[`hanche${cote}`], s[`genou${cote}`], JAMBE, [0.086, 0.066, 0.056], drap);
    const soulier = forme(new THREE.CapsuleGeometry(0.066, 0.15, 6, 14), cuir, pied, 0.068, 0.0, 0);
    soulier.rotation.z = Math.PI / 2;
    soulier.scale.set(0.84, 1, 0.94);
  }
  s.etoffes = [];
}

// ---------- Albert Einstein ----------
function einstein(s, o, { couleur, costume, accent }) {
  const { toon, forme, bille, tube } = o;
  const [peau, tweed, laine, cheveux, pantalon, cuir, blanc, noir] = [couleur, costume, accent, 0xe9e6df, 0x3a2c22, 0x4a3324, 0xf4f1ea, 0x1a1030].map(toon);
  s.lumineux = [peau, tweed, laine];

  // Une veste ouverte sur un pull, le col de la chemise par-dessus.
  bille(0.13, pantalon, s.bassin).scale.set(0.95, 0.8, 1.05);
  tube(0.128, 0.132, 0.27, laine, s.buste, 0, 0.13, 0);
  const pans = toon(costume);
  pans.side = THREE.DoubleSide;
  forme(new THREE.CylinderGeometry(0.146, 0.176, 0.3, 18, 1, true, 0.75, Math.PI * 2 - 1.5), pans, s.buste, 0, 0.06, 0).rotation.y = Math.PI / 2;
  s.lumineux.push(pans);
  forme(tour(PROFIL_TORSE), tweed, s.torse).scale.set(0.8, 1, 0.98);
  forme(new THREE.BoxGeometry(0.03, 0.27, 0.13), laine, s.torse, 0.142, 0.17, 0, false);
  for (const z of [-1, 1]) forme(new THREE.BoxGeometry(0.03, 0.09, 0.05), blanc, s.torse, 0.142, 0.3, z * 0.05, false).rotation.x = z * 0.5;
  tube(0.075, 0.082, 0.08, blanc, s.torse, 0, 0.36, 0);

  // Les cheveux en bataille, la grosse moustache.
  bille(0.24, peau, s.tete, 0, 0.24, 0).scale.set(0.98, 1.08, 0.92);
  bille(0.24, cheveux, s.tete, -0.07, 0.32, 0).scale.set(0.96, 0.92, 1.08);
  for (const [x, y, z, r] of [[-0.02, 0.5, 0.06, 0.09], [-0.06, 0.5, -0.09, 0.1], [-0.2, 0.42, 0.1, 0.1], [-0.2, 0.34, -0.14, 0.11], [-0.08, 0.36, 0.24, 0.1], [-0.08, 0.34, -0.25, 0.1], [-0.22, 0.22, 0, 0.12], [-0.12, 0.2, 0.2, 0.08], [-0.12, 0.2, -0.2, 0.08]]) bille(r, cheveux, s.tete, x, y, z);
  regard(s, o, blanc, noir);
  for (const z of [-1, 1]) bille(0.055, cheveux, s.tete, 0.222, 0.125, z * 0.045).scale.set(0.5, 0.55, 1.2);

  for (const [cote, z] of COTES) {
    const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
    habiller(o, s[`epaule${cote}`], s[`coude${cote}`], BRAS, [0.076, 0.062, 0.056], tweed);
    tube(0.056, 0.058, 0.03, blanc, main, 0, 0.09, 0);
    bille(0.066, peau, main, 0, -0.01, 0);
    bille(0.03, peau, main, 0.05, 0.02, -z * 0.02);
    habiller(o, s[`hanche${cote}`], s[`genou${cote}`], JAMBE, [0.092, 0.074, 0.066], pantalon);
    const soulier = forme(new THREE.CapsuleGeometry(0.07, 0.15, 6, 14), cuir, pied, 0.066, 0.0, 0);
    soulier.rotation.z = Math.PI / 2;
    soulier.scale.set(0.84, 1, 0.96);
  }
  s.etoffes = [];
}

// ---------- Charles Darwin ----------
function darwin(s, o, { couleur, costume, accent }) {
  const { toon, forme, bille, tube } = o;
  const [peau, drap, gilet, poils, pantalon, cuir, laiton, blanc, noir] = [couleur, costume, accent, 0xe9e6df, 0x2c2926, 0x7a5230, 0xc9a24a, 0xf4f1ea, 0x1a1030].map(toon);
  s.lumineux = [peau, drap, gilet];

  // Une longue redingote ouverte sur un gilet sombre.
  bille(0.13, pantalon, s.bassin).scale.set(0.95, 0.8, 1.05);
  tube(0.128, 0.13, 0.27, gilet, s.buste, 0, 0.13, 0);
  const pans = toon(costume);
  pans.side = THREE.DoubleSide;
  forme(new THREE.CylinderGeometry(0.146, 0.215, 0.62, 18, 1, true, 0.8, Math.PI * 2 - 1.6), pans, s.buste, 0, -0.1, 0).rotation.y = Math.PI / 2;
  s.lumineux.push(pans);
  forme(tour(PROFIL_TORSE), drap, s.torse).scale.set(0.8, 1, 0.98);
  forme(new THREE.BoxGeometry(0.03, 0.27, 0.12), gilet, s.torse, 0.142, 0.15, 0, false);
  forme(new THREE.BoxGeometry(0.034, 0.1, 0.07), blanc, s.torse, 0.144, 0.29, 0, false);
  tube(0.075, 0.084, 0.09, blanc, s.torse, 0, 0.36, 0);

  // Le front nu, une couronne de cheveux blancs, des sourcils épais, et la grande barbe sur la poitrine.
  bille(0.24, peau, s.tete, 0, 0.25, 0).scale.set(0.97, 1.14, 0.9);
  bille(0.235, poils, s.tete, -0.06, 0.22, 0).scale.set(0.9, 0.74, 1.04);
  regard(s, o, blanc, noir);
  for (const z of [-1, 1]) bille(0.042, poils, s.tete, 0.212, 0.335, z * 0.085).scale.set(0.5, 0.4, 1.2);
  bille(0.15, poils, s.tete, 0.12, 0.04, 0).scale.set(0.8, 1.35, 1.0);
  bille(0.1, poils, s.tete, 0.13, -0.12, 0).scale.set(0.75, 1.3, 0.95);

  // La sacoche, sa sangle et une boucle de laiton.
  forme(new THREE.BoxGeometry(0.2, 0.16, 0.07), cuir, s.bassin, 0, -0.04, 0.2);
  forme(new THREE.BoxGeometry(0.03, 0.03, 0.01), laiton, s.bassin, 0.05, -0.06, 0.24, false);
  forme(new THREE.TorusGeometry(0.2, 0.012, 6, 26), cuir, s.buste, 0, 0.18, 0, false).rotation.set(0.72, 0, Math.PI / 2);

  for (const [cote, z] of COTES) {
    const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
    habiller(o, s[`epaule${cote}`], s[`coude${cote}`], BRAS, [0.076, 0.062, 0.056], drap);
    tube(0.056, 0.058, 0.03, blanc, main, 0, 0.09, 0);
    bille(0.066, peau, main, 0, -0.01, 0);
    bille(0.03, peau, main, 0.05, 0.02, -z * 0.02);
    habiller(o, s[`hanche${cote}`], s[`genou${cote}`], JAMBE, [0.09, 0.07, 0.062], pantalon);
    const soulier = forme(new THREE.CapsuleGeometry(0.068, 0.15, 6, 14), cuir, pied, 0.066, 0.0, 0);
    soulier.rotation.z = Math.PI / 2;
    soulier.scale.set(0.84, 1, 0.96);
  }
  s.etoffes = [];
}

// ---------- Isaac Newton ----------
function newton(s, o, { couleur, costume, accent }) {
  const { toon, forme, bille, tube } = o;
  const [peau, drap, gilet, cheveux, culotte, cuir, laiton, blanc, noir] = [couleur, costume, accent, 0x5a4a3c, 0x1f1e1e, 0x1c1a19, 0xc9a24a, 0xf4f1ea, 0x1a1030].map(toon);
  s.lumineux = [peau, drap, gilet];

  // Un long manteau ouvert sur un gilet boutonné, et la cravate blanche qui retombe.
  bille(0.13, culotte, s.bassin).scale.set(0.95, 0.8, 1.05);
  tube(0.128, 0.13, 0.27, gilet, s.buste, 0, 0.13, 0);
  const pans = toon(costume);
  pans.side = THREE.DoubleSide;
  forme(new THREE.CylinderGeometry(0.146, 0.23, 0.66, 18, 1, true, 0.8, Math.PI * 2 - 1.6), pans, s.buste, 0, -0.12, 0).rotation.y = Math.PI / 2;
  s.lumineux.push(pans);
  forme(tour(PROFIL_TORSE), drap, s.torse).scale.set(0.8, 1, 0.98);
  forme(new THREE.BoxGeometry(0.03, 0.27, 0.12), gilet, s.torse, 0.142, 0.15, 0, false);
  for (const y of [0.04, 0.1, 0.16]) bille(0.012, laiton, s.torse, 0.16, y, 0);
  tube(0.075, 0.084, 0.09, blanc, s.torse, 0, 0.36, 0);
  forme(new THREE.BoxGeometry(0.036, 0.16, 0.075), blanc, s.torse, 0.148, 0.27, 0, false);

  // Un long visage, le front dégagé, et des cheveux jusqu'aux épaules, de part et d'autre d'une raie.
  bille(0.24, peau, s.tete, 0, 0.25, 0).scale.set(0.93, 1.18, 0.86);
  bille(0.245, cheveux, s.tete, -0.06, 0.29, 0).scale.set(0.92, 0.96, 1.0);
  regard(s, o, blanc, noir);
  for (const z of [-1, 1]) {
    bille(0.1, cheveux, s.tete, -0.04, 0.12, z * 0.2).scale.set(1.15, 2.1, 0.62);
    bille(0.085, cheveux, s.tete, -0.03, -0.07, z * 0.205).scale.set(1.1, 1.2, 0.8);
  }
  bille(0.15, cheveux, s.tete, -0.15, 0.03, 0).scale.set(0.7, 1.6, 1.15);

  for (const [cote, z] of COTES) {
    const { [`gant${cote}`]: main, [`botte${cote}`]: pied } = s.extremites;
    habiller(o, s[`epaule${cote}`], s[`coude${cote}`], BRAS, [0.076, 0.064, 0.066], drap);
    tube(0.064, 0.058, 0.05, blanc, main, 0, 0.09, 0);
    bille(0.066, peau, main, 0, -0.01, 0);
    bille(0.03, peau, main, 0.05, 0.02, -z * 0.02);
    // La culotte s'arrête au genou ; plus bas, des bas blancs et des souliers à boucle.
    habiller(o, s[`hanche${cote}`], s[`genou${cote}`], JAMBE, [0.092, 0.076, 0.06], culotte);
    tube(0.064, 0.056, 0.27, blanc, s[`genou${cote}`], 0, -0.19, 0);
    const soulier = forme(new THREE.CapsuleGeometry(0.068, 0.15, 6, 14), cuir, pied, 0.066, 0.0, 0);
    soulier.rotation.z = Math.PI / 2;
    soulier.scale.set(0.84, 1, 0.96);
    forme(new THREE.BoxGeometry(0.045, 0.014, 0.06), laiton, pied, 0.08, 0.06, 0, false);
  }
  s.etoffes = [];
}

const COSTUMES = { stickman, boxeur, epeiste, gigachad, hawking, tesla, einstein, quenouille, darwin, newton, echalas };

// Le squelette seul, sans aucune forme : il guide un modèle réaliste (voir posture.js).
export function construireSquelette(racine, { style }) {
  const s = squelette(racine, outillage());
  if (style === 'epeiste') s.extremites.gantD.add(s.poignet = new THREE.Group());
  return Object.assign(s, { etoffes: [], yeux: [], lumineux: [] });
}

// Construit le corps complet sous `racine` et renvoie ses articulations.
export function construireCorps(racine, apparence) {
  const outils = outillage();
  const s = squelette(racine, outils);
  COSTUMES[apparence.style ?? 'stickman'](s, outils, apparence);
  return s;
}
