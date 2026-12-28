// Bande souple qui suit une suite de points : étoffes des corps simples et traînées de coups.
import * as THREE from 'three';

export class Ruban {
  constructor(nombre, materiau) {
    this.nombre = nombre;
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nombre * 6), 3));
    // u : du début (0) à la fin (1) ; v : d'un bord à l'autre.
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: nombre * 4 }, (_, i) => (i % 2 ? Math.floor(i / 2) % 2 : Math.floor(i / 4) / (nombre - 1))), 2));
    const index = [];
    for (let i = 0; i < nombre - 1; i += 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geometrie.setIndex(index);
    this.maille = new THREE.Mesh(geometrie, materiau);
    this.maille.frustumCulled = false;
  }

  // `points` : du début à la fin, dans le repère du parent ; `origine` est retranchée. En un point `debout`, la bande
  // reste verticale ; sinon elle est en travers du tracé.
  // `largeur` : nombre (la bande s'affine jusqu'au bout) ou fonction de l'avancement, de 0 à 1.
  // Renvoie la longueur du tracé.
  dessiner(points, largeur, origine = { x: 0, y: 0, z: 0 }) {
    const { position: positions, uv } = this.maille.geometry.attributes;
    // L'avancement suit la longueur parcourue : un geste en deux images finit quand même en pointe.
    const longueurs = [0];
    for (let i = 1; i < points.length; i += 1) longueurs.push(longueurs[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y, points[i].z - points[i - 1].z));
    const total = longueurs.at(-1) || 1;
    for (let i = 0; i < this.nombre; i += 1) {
      const n = Math.min(i, points.length - 1);
      const p = points[n];
      const avant = points[Math.max(n - 1, 0)];
      const apres = points[Math.min(n + 1, points.length - 1)];
      const dx = p.debout ? 1 : apres.x - avant.x;
      const dy = p.debout ? 0 : apres.y - avant.y;
      const long = Math.hypot(dx, dy) || 1;
      const t = i > n ? 1 : longueurs[n] / total;
      const demi = (typeof largeur === 'function' ? largeur(t) : largeur * (1 - t)) / 2;
      const nx = (-dy / long) * demi;
      const ny = (dx / long) * demi;
      positions.setXYZ(i * 2, p.x + nx - origine.x, p.y + ny - origine.y, p.z - origine.z);
      positions.setXYZ(i * 2 + 1, p.x - nx - origine.x, p.y - ny - origine.y, p.z - origine.z);
      uv.setX(i * 2, t).setX(i * 2 + 1, t);
    }
    positions.needsUpdate = true;
    uv.needsUpdate = true;
    return total;
  }
}

// Chaîne de points soumise à la gravité : elle traîne derrière le mouvement.
export class Etoffe {
  constructor({ parent, ancre, couleur, maillons = 9, pas = 0.095, largeur = 0.17, brise = 14, poids = 9, profondeur = -0.02 }) {
    Object.assign(this, { parent, nombre: maillons, pas, largeur, brise, poids, profondeur });
    this.local = new THREE.Vector3(...ancre);
    this.ruban = new Ruban(maillons, new THREE.MeshBasicMaterial({ color: couleur, side: THREE.DoubleSide }));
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
