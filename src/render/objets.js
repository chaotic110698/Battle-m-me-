// Petits objets que les personnages sortent en jeu : la bobine expérimentale, la montre à gousset (forge/objets.py).
// Géométries et images sont partagées. Un fichier manquant n'empêche rien : l'objet ne se voit simplement pas.
import * as THREE from 'three';
import { preparerMatiere } from './matiere.js';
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

export class Objet {
  constructor(nom) {
    this.objet = new THREE.Group(); // à placer dans la scène
    this.objet.visible = false;
    this.energie = { value: new THREE.Color(0) }; // ce qui éclaire son bobinage
    this.parties = {}; // une par nom de pièce ; les aiguilles d'une montre tournent autour de z
    const charge = prets.get(nom);
    if (!charge) return;
    const { map, normalMap, orm } = charge;
    this.matiere = preparerMatiere(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1 }), { energie: this.energie, flash: { value: new THREE.Color(0) } });
    for (const source of charge.parties) {
      const maille = source.clone();
      Object.assign(maille, { material: this.matiere, castShadow: true, receiveShadow: true });
      maille.userData.partage = true; // la géométrie reste en mémoire
      const pivot = this.parties[source.name] = new THREE.Group();
      pivot.add(maille);
      this.objet.add(pivot);
    }
  }

  detruire() {
    this.matiere?.dispose();
  }
}
