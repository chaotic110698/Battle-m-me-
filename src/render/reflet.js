// Le paradoxe temporel : après une esquive parfaite, une image de lui reste un instant là où il était. Translucide, mais
// assez ressemblante pour tromper l'adversaire. Elle ne frappe pas, ne bouge pas, et rien ne la touche : ce n'est qu'une image.
import * as THREE from 'three';

const OPACITE = 0.7;
const { clamp } = THREE.MathUtils;

export class Reflet {
  // `mailles` : celles du modèle ; `couleur` : celle du liseré qui la trahit.
  constructor(mailles, couleur) {
    this.objet = new THREE.Group();
    this.objet.visible = false;
    this.objets = [this.objet]; // à placer directement dans la scène
    this.geste = null;
    this.temps = { value: 0 };
    const uniforms = { bord: { value: couleur }, temps: this.temps };
    this.copies = mailles.map((source) => {
      const { map, normalMap, alphaTest, side } = source.material;
      const materiau = new THREE.MeshStandardMaterial({ map, normalMap, alphaTest, side, roughness: 0.9, metalness: 0, transparent: true, depthWrite: false });
      materiau.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { teinteBord: uniforms.bord, temps: uniforms.temps });
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 teinteBord;\nuniform float temps;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float rase = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.4);
            float trame = 0.5 + 0.5 * sin(vViewPosition.y * 90.0 + temps * 5.0);
            totalEmissiveRadiance += teinteBord * (rase * 0.75 + 0.03 * trame);`);
      };
      materiau.customProgramCacheKey = () => 'reflet';
      // D'abord sa profondeur, sans couleur : on ne voit ni ses jambes à travers sa veste, ni l'intérieur de sa tête.
      const fond = new THREE.MeshBasicMaterial({ map, alphaTest, side, colorWrite: false });
      const fige = new THREE.Skeleton(source.skeleton.bones, source.skeleton.boneInverses);
      fige.computeBoneTexture();
      fige.update = () => {};
      const doubles = [fond, materiau].map((matiere, k) => {
        const maille = new THREE.SkinnedMesh(source.geometry, matiere);
        maille.bindMode = THREE.DetachedBindMode;
        maille.bind(fige, new THREE.Matrix4());
        Object.assign(maille, { frustumCulled: false, renderOrder: 5 + k * 0.5 });
        this.objet.add(maille);
        return maille;
      });
      return { source, fige, doubles, materiau };
    });
  }

  // Au début de chaque image, avant qu'il ne prenne sa nouvelle pose : une esquive qui commence retient celle qu'il quitte.
  retenir(c) {
    const geste = c.esquive ?? c.roulade;
    if (geste && geste !== this.geste) {
      for (const { source, fige, doubles } of this.copies) {
        source.skeleton.update();
        fige.boneMatrices.set(source.skeleton.boneMatrices);
        fige.boneTexture.needsUpdate = true;
        for (const { morphTargetInfluences: formes } of doubles) source.morphTargetInfluences?.forEach((v, i) => { formes[i] = v; });
      }
    }
    this.geste = geste;
  }

  maj({ reflet }, h) {
    this.objet.visible = Boolean(reflet);
    if (!reflet) return;
    this.temps.value = (this.temps.value + h) % 600;
    const { reste, duree } = reflet;
    // Elle s'efface à la toute fin.
    const part = clamp(reste / 14, 0, 1) * clamp((duree - reste + 2) / 5, 0, 1);
    for (const { materiau } of this.copies) materiau.opacity = OPACITE * part;
  }

  detruire() {
    for (const { fige, doubles } of this.copies) {
      fige.dispose();
      for (const { material } of doubles) material.dispose();
    }
  }
}
