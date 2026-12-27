// Bande souple qui suit une suite de points : écharpe, cape et traînées de coups.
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

  // `points` : du début à la fin, dans le repère du parent ; `origine` est retranchée.
  // `largeur` : nombre (la bande s'affine jusqu'au bout) ou fonction de l'avancement, de 0 à 1.
  dessiner(points, largeur, origine = { x: 0, y: 0, z: 0 }) {
    const positions = this.maille.geometry.attributes.position;
    const largeurA = typeof largeur === 'function' ? largeur : (t) => largeur * (1 - t);
    for (let i = 0; i < this.nombre; i += 1) {
      const p = points[Math.min(i, points.length - 1)];
      const avant = points[Math.min(Math.max(i - 1, 0), points.length - 1)];
      const apres = points[Math.min(i + 1, points.length - 1)];
      const dx = apres.x - avant.x;
      const dy = apres.y - avant.y;
      const long = Math.hypot(dx, dy) || 1;
      const demi = largeurA(i / this.nombre) / 2;
      const nx = (-dy / long) * demi;
      const ny = (dx / long) * demi;
      positions.setXYZ(i * 2, p.x + nx - origine.x, p.y + ny - origine.y, p.z - origine.z);
      positions.setXYZ(i * 2 + 1, p.x - nx - origine.x, p.y - ny - origine.y, p.z - origine.z);
    }
    positions.needsUpdate = true;
  }
}

// Chaîne de points soumise à la gravité : elle traîne derrière le mouvement.
export class Etoffe {
  constructor({ parent, ancre, couleur, maillons = 9, pas = 0.095, largeur = 0.17, brise = 14, poids = 9, profondeur = -0.02 }) {
    Object.assign(this, { parent, nombre: maillons, pas, largeur, brise, poids, profondeur });
    this.local = new THREE.Vector3(...ancre);
    this.ruban = new Ruban(maillons, couleur);
    this.maille = this.ruban.maille;
    this.maillons = null;
  }

  maj(h, sens, temps, origine) {
    const ancre = this.parent.localToWorld(this.local.clone());
    if (!this.maillons || this.maillons[0].distanceTo(ancre) > 2) {
      this.maillons = Array.from({ length: this.nombre }, (_, i) => ancre.clone().add(new THREE.Vector3(-sens * i * 0.02, -i * 0.09, 0)));
      this.precedents = this.maillons.map((m) => m.clone());
    }
    if (h > 0) {
      this.maillons[0].copy(ancre);
      for (let i = 1; i < this.nombre; i += 1) {
        const m = this.maillons[i];
        const vx = (m.x - this.precedents[i].x) * 0.86;
        const vy = (m.y - this.precedents[i].y) * 0.86;
        this.precedents[i].copy(m);
        // Une brise vers l'arrière la garde visible et vivante.
        m.x += vx - sens * this.brise * h * h;
        m.y += vy - this.poids * h * h + Math.sin(temps * 11 - i * 0.8) * 0.004;
        const avant = this.maillons[i - 1];
        const ecart = m.clone().sub(avant).setLength(this.pas);
        m.copy(avant).add(ecart);
        m.z = ancre.z + this.profondeur;
      }
    }
    this.ruban.dessiner(this.maillons, this.largeur, origine);
  }
}
