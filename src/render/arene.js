import * as THREE from 'three';

export function creerDecor(scene, arene) {
  scene.background = new THREE.Color(arene.ciel);
  scene.fog = new THREE.Fog(arene.ciel, 40, 90);

  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x3a2d4a, 1.6));
  const soleil = new THREE.DirectionalLight(0xffffff, 1.8);
  soleil.position.set(6, 14, 10);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(2048, 2048);
  Object.assign(soleil.shadow.camera, { left: -14, right: 14, top: 12, bottom: -8 });
  scene.add(soleil);

  const pierre = new THREE.MeshStandardMaterial({ color: 0x4a5175, roughness: 0.9 });
  const dessus = new THREE.MeshStandardMaterial({ color: arene.sol, roughness: 0.6 });
  const bois = new THREE.MeshStandardMaterial({ color: 0xf2c46d, roughness: 0.7 });

  const bloc = (l, h, p, materiau, x, y) => {
    const maille = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), materiau);
    maille.position.set(x, y, 0);
    maille.receiveShadow = true;
    scene.add(maille);
    return maille;
  };

  for (const p of arene.plateformes) {
    if (p.type === 'solide') {
      bloc(p.largeur, p.epaisseur - 0.12, 3, pierre, p.x, p.y - 0.12 - (p.epaisseur - 0.12) / 2);
      bloc(p.largeur + 0.2, 0.12, 3.15, dessus, p.x, p.y - 0.06);
      bloc(p.largeur * 0.6, 1.2, 2.2, pierre, p.x, p.y - p.epaisseur - 0.6);
      bloc(p.largeur * 0.25, 1.2, 1.4, pierre, p.x, p.y - p.epaisseur - 1.8);
    } else {
      bloc(p.largeur, p.epaisseur, 1.8, bois, p.x, p.y - p.epaisseur / 2);
    }
  }

  // Silhouettes lointaines pour la profondeur.
  const lointain = new THREE.MeshStandardMaterial({ color: 0x343b68, roughness: 1 });
  for (let i = 0; i < 14; i += 1) {
    const hauteur = 8 + ((i * 7) % 11);
    const colonne = new THREE.Mesh(new THREE.ConeGeometry(3 + (i % 3), hauteur, 5), lointain);
    colonne.position.set(-39 + i * 6, -12 + hauteur / 2, -22 - (i % 4) * 3);
    scene.add(colonne);
  }
}
