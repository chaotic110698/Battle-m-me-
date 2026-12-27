// Personnage réaliste : maillage à squelette, matières photographiques, expressions du visage.
// Les textures et la géométrie sont partagées entre combattants ; les matières ne le sont pas (éclats).
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Blessures, abimer } from './blessures.js';
import { Posture } from './posture.js';
import { adresse, chargerGlb, chargerTexture } from './ressources.js';

const { clamp, damp } = THREE.MathUtils;
const prets = new Map();
const DUREE_FANTOME = 0.3; // secondes
// Ce que chacun montre en s'abîmant : la couche dessinée pour le corps et pour les poils (blessures.js).
// `dessous` : deuxième modèle, caché sous la peau et porté par le même squelette.
const DEGATS = {
  boxeur: { corps: 'peau', poils: 'poils', dessous: 'robot' },
  stickman: { corps: 'chair' },
  epeiste: { corps: 'etoffe', poils: 'poils' },
};

// Charge un personnage ; ensuite `modelePret(id)` le renvoie aussitôt.
export async function chargerModele(id, { max = 0 } = {}) {
  if (prets.has(id) || !adresse(`modeles/${id}.glb`)) return;
  const carte = (nom, couleur) => chargerTexture(`modeles/${id}-${nom}.webp`, { couleur, max });
  const nomDessous = DEGATS[id]?.dessous;
  const dessous = nomDessous && Promise.all([
    chargerGlb(`modeles/${id}-${nomDessous}.glb`), carte(`${nomDessous}-couleur`, true), carte(`${nomDessous}-normale`), carte(`${nomDessous}-orm`),
  ]);
  const [glb, couleur, cible, normale, orm, poils, degats, interieur] = await Promise.all([
    chargerGlb(`modeles/${id}.glb`), carte('couleur', true), carte('cible', true), carte('normale'), carte('orm'),
    adresse(`modeles/${id}-poils.webp`) && carte('poils', true),
    adresse(`modeles/${id}-degats.webp`) && carte('degats'),
    dessous,
  ]);
  prets.set(id, { id, glb, couleur, cible, normale, orm, poils, degats, interieur });
}

export const modelePret = (id) => prets.get(id);

// Lumière qui traverse un peu la peau : l'ombre commence en douceur, teintée de rouge.
// L'attribut `_peau` vaut 1 sur la peau, −1 sur ce qui s'illumine avec l'énergie (gants, pointe de la lame),
// −2 sur ce qui brille toujours (yeux du casque).
// `flash` souligne les contours du corps : le visage et la tenue restent lisibles.
// `couche` : la façon dont cette matière s'abîme (blessures.js), si elle s'abîme.
export function preparerMatiere(materiau, uniforms, couche = null) {
  materiau.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _peau;\nvarying float vPeau;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPeau = _peau;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPeau;\nuniform vec3 energie;\nuniform vec3 flash;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
        `vec3 doux = mix(irradiance, vec3(pow(dotNL, 0.62), pow(dotNL, 0.88), dotNL) * directLight.color, clamp(vPeau, 0.0, 1.0));
        reflectedLight.directDiffuse += doux * diffuseBRDF * ( 1.0 - F );`,
      ))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float brille = clamp(-vPeau - 1.0, 0.0, 1.0);
        totalEmissiveRadiance += energie * clamp(-vPeau, 0.0, 1.0) * (1.0 - brille) + diffuseColor.rgb * brille * 1.4;
        totalEmissiveRadiance += flash * (0.05 + pow(max(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0), 2.6));`);
    if (couche) abimer(shader, couche);
  };
  materiau.customProgramCacheKey = () => `personnage-${couche}`;
  return materiau;
}

export class Modele {
  constructor(charge, { cible = false, matiere } = {}) {
    this.objet = clone(charge.glb.scene);
    this.energie = { value: new THREE.Color(0) };
    this.flash = { value: new THREE.Color(0) };
    const uniforms = { energie: this.energie, flash: this.flash };
    const degats = charge.degats && DEGATS[charge.id];
    const plaies = { value: null }; // une valeur par os, partagée par toutes les matières
    if (degats) Object.assign(uniforms, { plaies, carteDegats: { value: charge.degats } });
    const enveloppe = (map, normalMap, orm) => new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1 });
    const corps = enveloppe(cible ? charge.cible : charge.couleur, charge.normale, charge.orm);
    preparerMatiere(corps, uniforms, degats?.corps);
    const poils = new THREE.MeshStandardMaterial({ map: charge.poils ?? null, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.52, metalness: 0 });
    preparerMatiere(poils, uniforms, degats?.poils);
    this.matieres = [corps, poils];

    const os = {};
    this.mailles = [];
    this.objet.traverse((o) => {
      if (o.isBone) os[o.name] = o;
      if (!o.isSkinnedMesh) return;
      o.material = o.name === 'poils' ? poils : corps;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // l'ampleur des poses dépasse la boîte au repos
      this.mailles.push(o);
    });
    this.os = os;
    if (degats) {
      this.blessures = new Blessures(os, this.mailles[0].skeleton.bones.map((o) => o.name), matiere);
      plaies.value = this.blessures.valeurs;
    }
    if (degats && charge.interieur) {
      const [glb, couleur, normale, orm] = charge.interieur;
      // À travers un trou, on aperçoit le revers de la peau : il est dessiné, mais les ombres restent celles d'un corps plein.
      Object.assign(corps, { side: THREE.DoubleSide, shadowSide: THREE.BackSide });
      this.dessous = this.glisser(glb, preparerMatiere(enveloppe(couleur, normale, orm), uniforms, degats.dessous));
    }
    this.places = new Map(Object.values(os).map((o) => [o, o.position.clone()])); // articulations au repos
    this.posture = new Posture(os, charge.glb.scene.getObjectByName('bassin').userData);
    this.fantomes = Array.from({ length: 3 }, () => new Fantome(this.mailles));
    this.expression = { cligne: 0, effort: 0, douleur: 0 };
    this.etat = { souffle: 0, boule: 0, course: 0, auSol: true, membre: null, frappe: 0 };
  }

  repos(os) {
    return this.places.get(os);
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
    if (this.dessous) this.dessous.visible = this.blessures.pire > 0.05;
  }

  // Suit la pose du squelette simple. `voulu` : valeurs visées, lissées ici pour les nuances d'attitude.
  suivre(vue, p, voulu, h) {
    const { etat } = this;
    Object.assign(etat, { souffle: voulu.souffle, boule: voulu.boule, auSol: voulu.auSol });
    if (voulu.membre) etat.membre = voulu.membre;
    etat.course = damp(etat.course, voulu.course, 12, h);
    etat.frappe = damp(etat.frappe, voulu.frappe, 30, h);
    this.posture.appliquer(vue, p, etat);
  }

  // Expressions de 0 à 1.
  grimacer(voulu, h) {
    for (const nom of Object.keys(this.expression)) {
      const vitesse = nom === 'cligne' ? 40 : 18;
      this.expression[nom] = clamp(damp(this.expression[nom], voulu[nom] ?? 0, vitesse, h), 0, 1);
    }
    for (const { morphTargetDictionary: noms, morphTargetInfluences: parts } of this.mailles) {
      if (noms) for (const nom of Object.keys(noms)) parts[noms[nom]] = this.expression[nom] ?? 0;
    }
  }

  // Laisse une image rémanente dans la pose actuelle ; la plus ancienne est reprise.
  laisserFantome(couleur) {
    this.fantomes.reduce((a, b) => (a.vie > b.vie ? a : b)).poser(couleur);
  }

  detruire() {
    for (const fantome of this.fantomes) fantome.detruire();
    for (const matiere of this.matieres) matiere.dispose();
    for (const { skeleton } of this.mailles) skeleton.dispose();
    this.dessous?.skeleton.dispose();
  }
}

// Silhouette figée dans une pose, réduite à son contour lumineux, qui s'efface sur place.
class Fantome {
  constructor(mailles) {
    this.objet = new THREE.Group(); // à placer directement dans la scène
    this.objet.visible = false;
    this.vie = DUREE_FANTOME;
    this.materiau = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.materiau.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vBord;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvBord = 1.0 - abs(normalize(transformedNormal).z);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vBord;')
        .replace('#include <opaque_fragment>', 'diffuseColor.a *= 0.06 + 0.94 * vBord * vBord;\noutgoingLight *= 2.2;\n#include <opaque_fragment>');
    };
    this.materiau.customProgramCacheKey = () => 'fantome';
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

  poser(couleur) {
    for (const { source, fige } of this.copies) {
      source.update();
      fige.boneMatrices.set(source.boneMatrices);
      fige.boneTexture.needsUpdate = true;
    }
    this.materiau.color.set(couleur);
    this.vie = 0;
  }

  maj(dt) {
    this.vie += dt;
    this.objet.visible = this.vie < DUREE_FANTOME;
    this.materiau.opacity = 1 - this.vie / DUREE_FANTOME;
  }

  detruire() {
    this.materiau.dispose();
    for (const { fige } of this.copies) fige.dispose();
  }
}
