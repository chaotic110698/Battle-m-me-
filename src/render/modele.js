// Personnage réaliste : maillage à squelette, matières photographiques, expressions du visage.
// Les textures et la géométrie sont partagées entre combattants ; les matières ne le sont pas (éclats).
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Posture } from './posture.js';
import { adresse, chargerGlb, chargerTexture } from './ressources.js';

const { clamp, damp } = THREE.MathUtils;
const prets = new Map();
const DUREE_FANTOME = 0.3; // secondes

// Charge un personnage ; ensuite `modelePret(id)` le renvoie aussitôt.
export async function chargerModele(id, { max = 0 } = {}) {
  if (prets.has(id) || !adresse(`modeles/${id}.glb`)) return;
  const carte = (nom, couleur) => chargerTexture(`modeles/${id}-${nom}.webp`, { couleur, max });
  const [glb, couleur, cible, normale, orm, poils] = await Promise.all([
    chargerGlb(`modeles/${id}.glb`), carte('couleur', true), carte('cible', true), carte('normale'), carte('orm'),
    adresse(`modeles/${id}-poils.webp`) && carte('poils', true),
  ]);
  prets.set(id, { glb, couleur, cible, normale, orm, poils });
}

export const modelePret = (id) => prets.get(id);

// Lumière qui traverse un peu la peau : l'ombre commence en douceur, teintée de rouge.
// L'attribut `_peau` vaut 1 sur la peau, −1 sur ce qui s'illumine avec l'énergie (gants, pointe de la lame),
// −2 sur ce qui brille toujours (yeux du casque).
// `flash` souligne les contours du corps : le visage et la tenue restent lisibles.
export function preparerMatiere(materiau, uniforms) {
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
  };
  materiau.customProgramCacheKey = () => 'personnage';
  return materiau;
}

export class Modele {
  constructor(charge, { cible = false } = {}) {
    this.objet = clone(charge.glb.scene);
    this.energie = { value: new THREE.Color(0) };
    this.flash = { value: new THREE.Color(0) };
    const uniforms = { energie: this.energie, flash: this.flash };
    const corps = new THREE.MeshStandardMaterial({
      map: cible ? charge.cible : charge.couleur, normalMap: charge.normale,
      roughnessMap: charge.orm, metalnessMap: charge.orm, aoMap: charge.orm, roughness: 1, metalness: 1,
    });
    preparerMatiere(corps, uniforms);
    const poils = new THREE.MeshStandardMaterial({ map: charge.poils ?? null, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.52, metalness: 0 });
    preparerMatiere(poils, uniforms);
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
    this.places = new Map(Object.values(os).map((o) => [o, o.position.clone()])); // articulations au repos
    this.posture = new Posture(os, charge.glb.scene.getObjectByName('bassin').userData);
    this.fantomes = Array.from({ length: 3 }, () => new Fantome(this.mailles));
    this.expression = { cligne: 0, effort: 0, douleur: 0 };
    this.etat = { souffle: 0, boule: 0, course: 0, auSol: true, membre: null, frappe: 0 };
  }

  repos(os) {
    return this.places.get(os);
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
