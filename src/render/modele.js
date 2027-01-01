// Personnage réaliste : maillage à squelette, matières photographiques, expressions du visage.
// Les textures et la géométrie sont partagées entre combattants ; les matières ne le sont pas (éclats).
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { DOIGTS } from '../data/figures.js';
import { NOMBRE_TEINTES, ORIGINES, zonesDe } from '../data/teintes.js';
import { Blessures } from './blessures.js';
import { Fauteuil } from './fauteuil.js';
import { Fourreau } from './fourreau.js';
import { matierePhoto, preparerMatiere } from './matiere.js';
import { Posture } from './posture.js';
import { decrocher } from './sacoche.js';
import { adresse, alleger, carteGraphique, chargerGlb, chargerTexture, lireTexture, rendre } from './ressources.js';
import { teindre } from './teinture.js';

const { clamp, damp } = THREE.MathUtils;
const prets = new Map();
const DUREE_FANTOME = 0.3; // secondes
// Ce que chacun montre en s'abîmant : la couche dessinée pour le corps et, s'ils partent avec la peau, pour les poils (blessures.js).
// `dessous` : deuxième modèle, caché sous la peau et porté par le même squelette. `monture` : la machine qui porte le
// personnage ; elle a son propre squelette et ses propres images, et c'est elle qui s'abîme à sa place.
// `vernis` : [force, rugosité] de la couche brillante de ce qui s'abîme : huile sur la peau, laque sur la tôle (matiere.js).
const DEGATS = {
  boxeur: { corps: 'peau', poils: 'poils', dessous: 'robot' },
  stickman: { corps: 'chair' },
  epeiste: { corps: 'etoffe', poils: 'poils' },
  gigachad: { corps: 'huile', vernis: [0.3, 0.3] },
  hawking: { monture: 'fauteuil', corps: 'tole', vernis: [0.75, 0.13] },
  tesla: { corps: 'etoffe' },
  einstein: { corps: 'laine' },
  darwin: { corps: 'etoffe' },
  newton: { corps: 'etoffe' },
};

const imageDe = (n) => `teinte${n}`; // sous ce nom, l'image recalculée d'une teinte

// Charge un personnage ; ensuite `modelePret(id)` le renvoie aussitôt. `teintes` : celles qu'il portera (src/data/teintes.js).
export async function chargerModele(id, { max = 0, teintes = [0] } = {}) {
  if (!adresse(`modeles/${id}.glb`)) return;
  const carte = (nom, couleur) => chargerTexture(`modeles/${id}-${nom}.webp`, { couleur, max });
  const { dessous: nomDessous, monture: nomMonture } = DEGATS[id] ?? {};
  const seconde = teintes.includes(1) && carte('cible', true);
  if (nomMonture) await chargerModele(`${id}-${nomMonture}`, { max, teintes });
  const monture = prets.get(`${id}-${nomMonture}`);
  if (nomMonture && !monture) return;
  if (!prets.has(id)) {
    const dessous = nomDessous && Promise.all([
      chargerGlb(`modeles/${id}-${nomDessous}.glb`), carte(`${nomDessous}-couleur`, true), carte(`${nomDessous}-normale`), carte(`${nomDessous}-orm`),
    ]);
    const [glb, couleur, normale, orm, poils, degats, interieur] = await Promise.all([
      chargerGlb(`modeles/${id}.glb`), carte('couleur', true), carte('normale'), carte('orm'),
      adresse(`modeles/${id}-poils.webp`) && carte('poils', true),
      adresse(`modeles/${id}-degats.webp`) && carte('degats'),
      dessous,
    ]);
    // Une autre demande a pu finir avant celle-ci : la sienne a peut-être déjà sa seconde tenue.
    if (!prets.has(id)) prets.set(id, { id, glb, couleur, normale, orm, poils, degats, interieur, monture });
  }
  await reteindre(id, teintes).catch(() => {}); // sans sa carte des zones, il garde sa première tenue
  if (!seconde) return;
  const tenue = await seconde;
  if (prets.has(id)) prets.get(id).cible = tenue;
}

// Calcule l'image des teintes qui n'ont pas la leur.
async function reteindre(id, teintes) {
  const manquantes = teintes.filter((n) => n > 1 && zonesDe(id, n) && !prets.get(id)[imageDe(n)]);
  if (!manquantes.length) return;
  const zones = await lireTexture(`modeles/${id}-zones.webp`);
  const charge = prets.get(id);
  for (const n of charge ? manquantes : []) charge[imageDe(n)] ??= teindre(carteGraphique(), charge.couleur, zones, charge.couleur.userData.cote, ORIGINES[id], zonesDe(id, n));
  zones.dispose();
}

export const modelePret = (id) => prets.get(id);

// Oublie tous les modèles, sauf ceux de `gardes` : { modèle: ses teintes encore utiles }.
export function oublierModeles(gardes = {}) {
  const avecMonture = (id) => [id, `${id}-${DEGATS[id]?.monture}`];
  alleger(prets, Object.keys(gardes).flatMap(avecMonture));
  for (const [id, teintes] of Object.entries(gardes)) {
    for (const charge of avecMonture(id).map(modelePret).filter(Boolean)) {
      for (let n = 2; n < NOMBRE_TEINTES; n += 1) {
        if (teintes.includes(n) || !charge[imageDe(n)]) continue;
        rendre({ image: charge[imageDe(n)] });
        delete charge[imageDe(n)];
      }
    }
  }
}

export class Modele {
  constructor(charge, { cible = false, teinte, matiere, crayon, naturaliste, accent = 0 } = {}) {
    this.objet = clone(charge.glb.scene);
    this.energie = { value: new THREE.Color(0) };
    this.flash = { value: new THREE.Color(0) };
    const uniforms = { energie: this.energie, flash: this.flash };
    if (crayon) Object.assign(uniforms, { gomme: { value: 0 }, encre: { value: new THREE.Color(crayon) } }); // peut s'effacer
    this.gomme = uniforms.gomme;
    const { monture } = charge;
    const abime = monture ?? charge; // ce qui s'abîme : le corps, ou la machine qui le porte
    const degats = abime.degats && DEGATS[charge.id];
    const plaies = { value: null }; // une valeur par os, partagée par toutes les matières
    const marques = degats ? { plaies, carteDegats: { value: abime.degats }, tricot: { value: new THREE.Color(accent) } } : {};
    if (!monture) Object.assign(uniforms, marques);
    const habit = (c) => (cible ? c.cible : c[imageDe(teinte)]?.texture) || c.couleur;
    const enveloppe = (map, normalMap, orm, vernis) => matierePhoto({ map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1 }, vernis);
    const corps = enveloppe(habit(charge), charge.normale, charge.orm, monture ? null : degats?.vernis);
    preparerMatiere(corps, uniforms, monture ? null : degats?.corps);
    const poils = new THREE.MeshStandardMaterial({ map: charge.poils ?? null, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.52, metalness: 0 });
    preparerMatiere(poils, uniforms, degats?.poils);
    this.matieres = [corps, poils];

    this.mailles = [];
    const os = this.articuler(this.objet, corps, poils);
    if (naturaliste) os.sacoche = decrocher(this.mailles.find((m) => m.material === corps), os.bassin);
    this.os = os;
    if (monture) {
      const machine = clone(monture.glb.scene);
      const tole = enveloppe(habit(monture), monture.normale, monture.orm, degats?.vernis);
      this.veille = { value: 1 }; // voyants et écran : ils vacillent quand la machine est très abîmée
      preparerMatiere(tole, { ...uniforms, ...marques, veille: this.veille }, degats?.corps);
      this.matieres.push(tole);
      this.machine = this.articuler(machine, tole);
      this.objet.add(machine);
    }
    if (degats) {
      const articulations = this.machine ?? os;
      const { skeleton } = this.mailles.find((m) => m.skeleton.bones.includes(Object.values(articulations)[0]));
      this.blessures = new Blessures(articulations, skeleton.bones.map((o) => o.name), matiere);
      plaies.value = this.blessures.valeurs;
    }
    if (degats && charge.interieur) {
      const [glb, couleur, normale, orm] = charge.interieur;
      // À travers un trou, on aperçoit le revers de la peau : il est dessiné, mais les ombres restent celles d'un corps plein.
      Object.assign(corps, { side: THREE.DoubleSide, shadowSide: THREE.BackSide });
      this.dessous = this.glisser(glb, preparerMatiere(enveloppe(couleur, normale, orm), uniforms, degats.dessous));
    }
    if (os.arme) this.fourreau = new Fourreau(os, os.bassin.position, uniforms);
    this.places = new Map(Object.values(os).map((o) => [o, o.position.clone()])); // articulations au repos
    this.posture = monture ? new Fauteuil(this.machine, os) : new Posture(os, charge.glb.scene.getObjectByName('bassin').userData, this.fourreau);
    if (monture) this.posture.blessures = this.blessures;
    this.fantomes = Array.from({ length: crayon ? 5 : 3 }, () => new Fantome(this.mailles, Boolean(crayon)));
    // Einstein tire la langue et hausse un sourcil ; ses cheveux se dressent, et sa chemise sort de son pantalon (`pan`).
    this.expression = { cligne: 0, effort: 0, douleur: 0, sourire: 0, contracte: 0, langue: 0, sourcil: 0, ebouriffe: 0, pan: 0 };
    this.mains = { G: 0, D: 0 };
    this.etat = { souffle: 0, boule: 0, course: 0, auSol: true, sol: true, membre: null, frappe: 0 };
  }

  repos(os) {
    return this.places.get(os);
  }

  // Donne sa matière à chaque maillage de `racine`, et renvoie ses articulations par nom.
  articuler(racine, corps, poils) {
    const os = {};
    racine.traverse((o) => {
      if (o.isBone) os[o.name] = o;
      if (!o.isSkinnedMesh) return;
      const verre = o.name === 'verres';
      o.material = verre ? this.vitrer() : o.name === 'poils' ? poils : corps;
      o.castShadow = !verre;
      o.receiveShadow = !verre;
      o.frustumCulled = false; // l'ampleur des poses dépasse la boîte au repos
      this.mailles.push(o);
    });
    return os;
  }

  // Verre de lunettes : on voit au travers, seuls ses reflets s'ajoutent à l'image.
  vitrer() {
    const verre = new THREE.MeshStandardMaterial({ color: 0, roughness: 0.04, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.matieres.push(verre);
    return verre;
  }

  // Ajoute sous la peau un modèle porté par le même squelette.
  glisser(glb, matiere) {
    let source;
    glb.scene.traverse((o) => { if (o.isSkinnedMesh) source = o; });
    const maille = new THREE.SkinnedMesh(source.geometry, matiere);
    maille.bind(new THREE.Skeleton(source.skeleton.bones.map((o) => this.os[o.name]), source.skeleton.boneInverses), new THREE.Matrix4());
    maille.receiveShadow = true;
    maille.frustumCulled = false;
    maille.renderOrder = 1; // après la peau, qui en cache l'essentiel
    maille.visible = false;
    this.matieres.push(matiere);
    this.objet.add(maille);
    return maille;
  }

  // Marques laissées par les coups. `c` : le combattant ; `h` : secondes écoulées.
  abimer(c, h) {
    if (!this.blessures) return;
    this.blessures.maj(c, h);
    const { pire } = this.blessures;
    if (this.dessous) this.dessous.visible = pire > 0.05;
    if (!this.veille || h === 0) return;
    // Court-circuit : l'écran et les voyants s'éteignent par à-coups, de plus en plus souvent.
    if (this.veille.value < 1) this.veille.value = Math.random() < 0.22 ? 1 : this.veille.value;
    else if (Math.random() < (pire - 0.4) * 0.09) this.veille.value = Math.random() * 0.35;
  }

  // Suit la pose du squelette simple. `voulu` : valeurs visées, lissées ici pour les nuances d'attitude.
  suivre(vue, p, voulu, h) {
    const { etat } = this;
    Object.assign(etat, { souffle: voulu.souffle, boule: voulu.boule, auSol: voulu.auSol, sol: voulu.sol, figure: voulu.figure });
    if (voulu.membre) etat.membre = voulu.membre;
    etat.course = damp(etat.course, voulu.course, 12, h);
    etat.frappe = damp(etat.frappe, voulu.frappe, 30, h);
    this.posture.appliquer(vue, p, etat, h);
  }

  // Expressions, muscles bandés (`contracte`), mains ouvertes (`mains` : { G, D }) et doigts de la pose en volume, de 0 à 1.
  // Un modèle qui n'a pas l'une de ces déformations l'ignore.
  grimacer(voulu, h) {
    for (const nom of Object.keys(this.expression)) {
      const vitesse = nom === 'cligne' ? 40 : 18;
      this.expression[nom] = clamp(damp(this.expression[nom], voulu[nom] ?? 0, vitesse, h), 0, 1);
    }
    const formes = { ...this.expression };
    const { figure } = this.etat;
    const part = figure?.part ?? 0;
    for (const cote of ['G', 'D']) {
      for (const nom of DOIGTS) formes[nom + cote] = part ? figure[cote].doigts[nom] * part : 0;
      this.mains[cote] = damp(this.mains[cote], voulu.mains?.[cote] ?? 0, 26, h);
      formes[`ouverte${cote}`] += this.mains[cote] * (1 - part);
    }
    for (const { morphTargetDictionary: noms, morphTargetInfluences: parts } of this.mailles) {
      if (noms) for (const nom of Object.keys(noms)) parts[noms[nom]] = formes[nom] ?? 0;
    }
  }

  // Laisse une image rémanente dans la pose actuelle ; la plus ancienne est reprise. `duree` : en secondes.
  laisserFantome(couleur, duree = DUREE_FANTOME) {
    this.fantomes.reduce((a, b) => (a.reste < b.reste ? a : b)).poser(couleur, duree);
  }

  // Part du corps gommée, de 0 à 1. Effacé, il n'a plus d'ombre.
  effacer(part) {
    if (!this.gomme || this.gomme.value === part) return;
    this.gomme.value = part;
    for (const maille of this.mailles) {
      maille.castShadow = part < 0.4;
      maille.visible = part < 1;
    }
  }

  detruire() {
    for (const fantome of this.fantomes) fantome.detruire();
    for (const matiere of this.matieres) matiere.dispose();
    for (const { skeleton } of this.mailles) skeleton.dispose();
    this.dessous?.skeleton.dispose();
    this.fourreau?.detruire();
  }
}

// Contour lumineux ; ou croquis : un trait qui tremble sur les bords, des hachures dans les ombres.
const CONTOUR = 'diffuseColor.a *= 0.06 + 0.94 * vBord * vBord;\noutgoingLight *= 2.2;';
const CROQUIS = `
  float tremble = sin(vVue.y * 47.0 + vVue.x * 31.0) * 0.5 + sin(vVue.x * 83.0 - vVue.y * 71.0) * 0.5;
  float trait = smoothstep(0.46, 0.72, vBord + 0.08 * tremble);
  float hachure = smoothstep(0.24, 0.4, abs(fract((vVue.x - vVue.y) * 15.0) - 0.5)) * smoothstep(0.16, 0.5, vBord) * 0.5;
  diffuseColor.a *= max(trait, hachure);
  outgoingLight *= 3.2;`;

// Silhouette figée dans une pose, qui s'efface sur place.
class Fantome {
  constructor(mailles, croquis = false) {
    this.objet = new THREE.Group(); // à placer directement dans la scène
    this.objet.visible = false;
    this.duree = DUREE_FANTOME;
    this.reste = 0; // secondes avant de disparaître
    this.materiau = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.materiau.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vBord;\nvarying vec2 vVue;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvBord = 1.0 - abs(normalize(transformedNormal).z);\nvVue = mvPosition.xy;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vBord;\nvarying vec2 vVue;')
        .replace('#include <opaque_fragment>', `${croquis ? CROQUIS : CONTOUR}\n#include <opaque_fragment>`);
    };
    this.materiau.customProgramCacheKey = () => `fantome-${croquis}`;
    this.copies = mailles.map(({ geometry, skeleton }) => {
      const fige = new THREE.Skeleton(skeleton.bones, skeleton.boneInverses);
      fige.computeBoneTexture();
      fige.update = () => {};
      const maille = new THREE.SkinnedMesh(geometry, this.materiau);
      maille.bindMode = THREE.DetachedBindMode;
      maille.bind(fige, new THREE.Matrix4());
      maille.frustumCulled = false;
      maille.renderOrder = 4;
      this.objet.add(maille);
      return { source: skeleton, fige };
    });
  }

  poser(couleur, duree) {
    for (const { source, fige } of this.copies) {
      source.update();
      fige.boneMatrices.set(source.boneMatrices);
      fige.boneTexture.needsUpdate = true;
    }
    this.materiau.color.set(couleur);
    this.duree = this.reste = duree;
  }

  maj(dt) {
    this.reste = Math.max(0, this.reste - dt);
    this.objet.visible = this.reste > 0;
    this.materiau.opacity = this.reste / this.duree;
  }

  detruire() {
    this.materiau.dispose();
    for (const { fige } of this.copies) fige.dispose();
  }
}
