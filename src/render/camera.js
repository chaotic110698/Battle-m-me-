// Caméra de profil qui cadre tous les combattants, avec secousse.
import * as THREE from 'three';

export class CameraJeu {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    this.centre = new THREE.Vector2(0, 2);
    this.distance = 30;
    this.amplitude = 0;
  }

  secouer(amplitude) {
    this.amplitude = Math.max(this.amplitude, amplitude);
  }

  redimensionner(largeur, hauteur) {
    this.camera.aspect = largeur / hauteur;
    this.camera.updateProjectionMatrix();
  }

  maj(combattants, limites, dt) {
    const visibles = combattants.filter((c) => !c.estKO);
    const xs = visibles.map((c) => THREE.MathUtils.clamp(c.x, limites.gauche, limites.droite));
    const ys = visibles.map((c) => THREE.MathUtils.clamp(c.y, limites.bas, limites.haut));
    // Plan large : toute la plateforme principale reste dans le champ.
    const minX = Math.min(-9, ...xs.map((x) => x - 4.5));
    const maxX = Math.max(9, ...xs.map((x) => x + 4.5));
    const minY = Math.min(-3, ...ys.map((y) => y - 3));
    const maxY = Math.max(8, ...ys.map((y) => y + 4));

    const tangente = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const voulue = Math.max((maxY - minY) / 2 / tangente, (maxX - minX) / 2 / (tangente * this.camera.aspect));
    const lissage = 1 - Math.exp(-dt * 5);
    this.centre.x += ((minX + maxX) / 2 - this.centre.x) * lissage;
    this.centre.y += ((minY + maxY) / 2 - this.centre.y) * lissage;
    this.distance += (voulue - this.distance) * lissage;

    const sx = (Math.random() - 0.5) * this.amplitude;
    const sy = (Math.random() - 0.5) * this.amplitude;
    this.amplitude *= Math.exp(-dt * 12);
    this.camera.position.set(this.centre.x + sx, this.centre.y + 1.5 + sy, this.distance);
    this.camera.lookAt(this.centre.x + sx, this.centre.y + sy, 0);
  }
}
