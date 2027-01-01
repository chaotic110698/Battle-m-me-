// L'image du jeu : ce que l'on peut vérifier sans carte graphique. Le décor reste hors du combat, un téléphone est ménagé,
// et les morceaux ajoutés aux programmes de Three.js y trouvent bien leur place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { AMBIANCES } from '../src/data/ambiances.js';
import { ARENES } from '../src/data/arena.js';

// `import.meta.glob` n'existe que dans Vite.
registerHooks({
  load(url, contexte, suite) {
    const module = suite(url, contexte);
    return url.endsWith('/render/ressources.js') ? { ...module, source: String(module.source).replace(/import\.meta\.glob\([^;]*\)/, '({})') } : module;
  },
});
const { creerParure } = await import('../src/render/parure.js');
const { chuter } = await import('../src/render/nuee.js');
const { finesse, iriser, matierePhoto, preparerMatiere, translucide } = await import('../src/render/matiere.js');

const MACHINES = {
  ordinateur: { leger: false, niveau: { particules: 1, halo: 5 } },
  telephone: { leger: true, niveau: { particules: 0.7, halo: 4 } },
  basse: { leger: false, niveau: { particules: 0.45, halo: 0 } },
};
const parureDe = (arene, machine) => creerParure(AMBIANCES[arene.id], arene.plateformes[0], MACHINES[machine]);

test('la parure reste au bord du sol, loin des pieds des combattants', () => {
  const m = new THREE.Matrix4();
  for (const arene of ARENES) {
    const [sol] = arene.plateformes;
    const [semis] = parureDe(arene, 'ordinateur').objets;
    semis.geometry.computeBoundingBox();
    assert.ok(semis.count > 50, arene.id);
    for (let i = 0; i < semis.count; i += 1) {
      semis.getMatrixAt(i, m);
      const { min, max } = semis.geometry.boundingBox.clone().applyMatrix4(m);
      assert.ok(max.z < -1 || min.z > 1, `${arene.id} : une pierre sous les pieds`);
      assert.ok(max.y - sol.y < 0.3, `${arene.id} : une pierre haute de ${max.y - sol.y} m`);
      if (min.z > 1) assert.ok(max.y - sol.y < 0.1, `${arene.id} : une pierre cache les pieds`);
      assert.ok(min.x > sol.x - sol.largeur / 2 - 0.2 && max.x < sol.x + sol.largeur / 2 + 0.2, `${arene.id} : une pierre dans le vide`);
    }
  }
});

test('la parure est la même à chaque combat', () => {
  const [a, b] = [0, 1].map(() => parureDe(ARENES[0], 'ordinateur').objets[0].instanceMatrix.array);
  assert.deepEqual(a, b);
});

test('un téléphone et la qualité basse se passent des nappes de brume, et sèment moins', () => {
  for (const arene of ARENES) {
    const plein = parureDe(arene, 'ordinateur').objets;
    assert.equal(plein.length, 2, 'un seul dessin par sorte');
    for (const machine of ['telephone', 'basse']) {
      const { objets } = parureDe(arene, machine);
      assert.equal(objets.length, 1, `${arene.id}, ${machine}`);
      assert.ok(objets[0].count < plein[0].count);
    }
    // Et là où il y en a, elles restent derrière le combat.
    const m = new THREE.Matrix4();
    for (let i = 0; i < plein[1].count; i += 1) {
      plein[1].getMatrixAt(i, m);
      assert.ok(m.elements[14] <= -5);
    }
  }
});

test('le vernis ne coûte rien à qui ne peut pas se l’offrir', () => {
  const avant = finesse.vernis;
  finesse.vernis = false;
  assert.ok(!matierePhoto({}, [0.7, 0.1]).isMeshPhysicalMaterial);
  finesse.vernis = true;
  const vernie = matierePhoto({ roughness: 0.4 }, [0.7, 0.1]);
  assert.ok(vernie.isMeshPhysicalMaterial && vernie.clearcoat === 0.7 && vernie.roughness === 0.4);
  assert.ok(!matierePhoto({}).isMeshPhysicalMaterial, 'seulement sur ce qui le mérite');
  finesse.vernis = avant;
});

test('un débris rebondit sur le sol et s’y pose, ou tombe dans le vide', () => {
  const sol = (x) => (Math.abs(x) < 5 ? 0 : -100);
  const morceau = { x: 0, y: 0.06, vx: 2, vy: 5, duree: 2, taille: 0.1 };
  const pose = chuter(morceau, sol);
  assert.ok(pose.t > 0.3 && pose.t < 0.6, `touche le sol après ${pose.t} s`);
  assert.ok(pose.y > 0 && pose.y < 0.1);
  assert.ok(pose.rebond > 0.5 && pose.rebond < 5, 'il repart moins vite');
  assert.equal(chuter({ ...morceau, x: 4.9, vx: 6 }, sol), null, 'passé le bord, rien ne l’arrête');
  assert.equal(chuter({ ...morceau, duree: 0.2 }, sol), null, 'il disparaît avant');
});

// Une mise à jour de Three.js qui renommerait un de ces repères effacerait l'effet sans rien dire.
test('chaque ajout aux programmes de Three.js trouve sa place', () => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  const programme = (materiau) => {
    const shader = { uniforms: {}, vertexShader, fragmentShader };
    materiau.onBeforeCompile(shader);
    return shader.fragmentShader;
  };
  const uniforms = { energie: { value: null }, flash: { value: null } };
  const corps = programme(preparerMatiere(new THREE.MeshStandardMaterial(), uniforms));
  for (const ajout of ['float creux =', 'vec3 doux =']) assert.ok(corps.includes(ajout), ajout);
  for (const couche of ['tole', 'huile']) assert.ok(programme(preparerMatiere(new THREE.MeshStandardMaterial(), uniforms, couche)).includes('material.clearcoat *='), `${couche} : le vernis part avec les dégâts`);
  assert.ok(programme(translucide(new THREE.MeshStandardMaterial())).includes('float derriere ='));
  assert.ok(programme(iriser(new THREE.MeshStandardMaterial())).includes('vec3 spectre ='));
  // Ce que la pierre des arènes remplace (arene.js).
  for (const repere of ['#include <aomap_fragment>', '#include <opaque_fragment>', '#include <lights_fragment_maps>']) assert.ok(fragmentShader.includes(repere), repere);
  assert.ok(THREE.ShaderChunk.lights_fragment_maps.includes('irradiance += getIBLIrradiance( geometryNormal );'));
  assert.ok(vertexShader.includes('#include <project_vertex>'));
});

test('une matière translucide garde ce qu’une autre a déjà ajouté, et son propre programme', () => {
  const base = () => Object.assign(new THREE.MeshStandardMaterial(), { onBeforeCompile: (shader) => { shader.fragmentShader += '// avant'; } });
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  const feuille = translucide(base(), { force: 0.5 });
  feuille.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.endsWith('// avant') && shader.fragmentShader.includes('float derriere ='));
  assert.notEqual(feuille.customProgramCacheKey(), base().customProgramCacheKey());
  assert.notEqual(feuille.customProgramCacheKey(), translucide(base(), { force: 0.6 }).customProgramCacheKey());
});

test('chaque arène règle sa brume, ses ombres et ses couleurs avec mesure', () => {
  for (const { id } of ARENES) {
    const { brume, lointain, image, soleil } = AMBIANCES[id];
    assert.ok(brume.nappes <= 0.3 && brume.bas <= 0.5, `${id} : la brume noie l'arène`);
    assert.ok(lointain >= 0 && lointain <= 0.2, id);
    assert.ok(soleil.doux > 0.01 && soleil.doux < 0.06, id);
    for (const cle of ['ombres', 'moyens', 'clartes']) for (const v of image[cle]) assert.ok(Math.abs(v - 1) <= 0.1, `${id} : ${cle}`);
  }
});
