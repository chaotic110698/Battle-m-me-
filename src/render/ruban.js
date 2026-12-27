// Bande souple qui suit une suite de points : écharpe et traînées de coups.
import * as THREE from 'three';

export class Ruban {
  constructor(nombre, couleur, opacite = 1) {
    this.nombre = nombre;
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nombre * 6), 3));
    const index = [];
    for (let i = 0; i < nombre - 1; i += 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geometrie.setIndex(index);
    this.maille = new THREE.Mesh(geometrie, new THREE.MeshBasicMaterial({
      color: couleur, side: THREE.DoubleSide, transparent: opacite < 1, opacity: opacite, depthWrite: opacite === 1,
    }));
    this.maille.frustumCulled = false;
  }

  // `points` : du plus large au plus fin, dans le repère du parent ; `origine` est retranchée.
  dessiner(points, largeur, origine = { x: 0, y: 0, z: 0 }) {
    const positions = this.maille.geometry.attributes.position;
    for (let i = 0; i < this.nombre; i += 1) {
      const p = points[Math.min(i, points.length - 1)];
      const avant = points[Math.min(Math.max(i - 1, 0), points.length - 1)];
      const apres = points[Math.min(i + 1, points.length - 1)];
      const dx = apres.x - avant.x;
      const dy = apres.y - avant.y;
      const long = Math.hypot(dx, dy) || 1;
      const demi = (largeur / 2) * (1 - i / this.nombre);
      const nx = (-dy / long) * demi;
      const ny = (dx / long) * demi;
      positions.setXYZ(i * 2, p.x + nx - origine.x, p.y + ny - origine.y, p.z - origine.z);
      positions.setXYZ(i * 2 + 1, p.x - nx - origine.x, p.y - ny - origine.y, p.z - origine.z);
    }
    positions.needsUpdate = true;
  }
}
