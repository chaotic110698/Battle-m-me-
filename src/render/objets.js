// Petits objets que les personnages sortent en jeu : une bobine, une montre, un livre, un violon… (forge/objets.py).
// Géométries et images sont partagées. Un fichier manquant n'empêche rien : l'objet ne se voit simplement pas.
import * as THREE from 'three';
import { iriser, matierePhoto, preparerMatiere } from './matiere.js';
import { adresse, alleger, chargerGlb, chargerTexture } from './ressources.js';

const prets = new Map();

export async function chargerObjet(nom, { max = 0 } = {}) {
  if (prets.has(nom) || !adresse(`objets/${nom}.glb`)) return;
  const carte = (suite, couleur) => chargerTexture(`objets/${nom}-${suite}.webp`, { couleur, max });
  const [glb, map, normalMap, orm] = await Promise.all([chargerGlb(`objets/${nom}.glb`), carte('couleur', true), carte('normale'), carte('orm')]);
  const parties = [];
  glb.scene.traverse((o) => { if (o.isMesh) parties.push(o); });
  prets.set(nom, { glb, parties, map, normalMap, orm });
}

export const oublierObjets = (sauf = []) => alleger(prets, sauf);

// Du verre : on voit au travers, seuls ses reflets s'ajoutent à l'image.
const VERRE = { color: 0, roughness: 0.05, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const VERNIS = { violon: [0.8, 0.12], pomme: [0.5, 0.2] }; // bois laqué, peau cirée : voir matiere.js

export class Objet {
  // `seules` : noms des pièces voulues, quand un fichier en contient plusieurs (le violon et son archet).
  constructor(nom, seules = null) {
    this.objet = new THREE.Group(); // à placer dans la scène
    this.objet.visible = false;
    this.energie = { value: new THREE.Color(0) }; // ce qui éclaire son bobinage
    this.parties = {}; // une par nom de pièce ; les aiguilles d'une montre tournent autour de z
    const charge = prets.get(nom);
    if (!charge) return;
    const { map, normalMap, orm } = charge;
    this.matiere = preparerMatiere(matierePhoto({ map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1 }, VERNIS[nom]), { energie: this.energie, flash: { value: new THREE.Color(0) } });
    for (const source of charge.parties) {
      if (seules && !seules.includes(source.name)) continue;
      const maille = source.clone();
      const verre = source.name === 'verre';
      if (verre) this.verre = new THREE.MeshStandardMaterial(VERRE);
      if (verre && nom === 'prisme') iriser(this.verre);
      Object.assign(maille, { material: verre ? this.verre : this.matiere, castShadow: !verre, receiveShadow: !verre });
      maille.userData.partage = true; // la géométrie reste en mémoire
      const pivot = this.parties[source.name] = new THREE.Group();
      pivot.add(maille);
      this.objet.add(pivot);
    }
  }

  detruire() {
    this.matiere?.dispose();
    this.verre?.dispose();
  }
}
