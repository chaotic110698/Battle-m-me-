// Portraits des personnages, dessinés une seule fois avec la même vue 3D que le combat.
import * as THREE from 'three';
import { PERSONNAGES } from '../data/personnages.js';
import { Combattant } from '../sim/combattant.js';
import { CombattantVue } from './combattant.js';

const FORMATS = {
  tete: { largeur: 200, hauteur: 200, regarde: [0.09, 1.49], recul: 3.1 },
  corps: { largeur: 340, hauteur: 460, regarde: [0.12, 1.02], recul: 6.6 },
};
const cache = new Map();

function dessiner(rendu, fiche, cible) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdcebff, 0x6a4a52, 1.6));
  const soleil = new THREE.DirectionalLight(0xffe4bd, 2.2);
  soleil.position.set(6, 9, 10);
  scene.add(soleil);
  const vue = new CombattantVue(cible ? fiche.apparenceCible : fiche.apparence);
  scene.add(vue.objet);
  const c = new Combattant({ id: 0, nom: '', moveset: fiche.moveset, emplacement: { depart: { x: 0, y: 0, sens: 1 } } });
  c.sol = {};
  // Quelques images pour que la cape et l'écharpe retombent.
  for (let i = 0; i < 50; i += 1) {
    vue.maj(c, 1, 1 / 60);
    vue.temps = 1; // yeux ouverts
  }
  const images = Object.fromEntries(Object.entries(FORMATS).map(([nom, { largeur, hauteur, regarde: [x, y], recul }]) => {
    const camera = new THREE.PerspectiveCamera(22, largeur / hauteur, 0.1, 50);
    camera.position.set(x + recul * 0.34, y + recul * 0.06, recul);
    camera.lookAt(x, y, 0);
    rendu.setSize(largeur, hauteur, false);
    rendu.render(scene, camera);
    return [nom, rendu.domElement.toDataURL('image/png')];
  }));
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  return images;
}

// Renvoie { tete, corps } : deux images prêtes à afficher. `cible` : tenue du mannequin.
export function portrait(id, cible = false) {
  if (!cache.size) {
    const rendu = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    for (const fiche of PERSONNAGES) {
      for (const variante of [false, true]) cache.set(`${fiche.id}:${variante}`, dessiner(rendu, fiche, variante));
    }
    rendu.dispose();
    rendu.forceContextLoss();
  }
  return cache.get(`${id}:${cible}`);
}
