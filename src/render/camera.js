// Caméra de profil qui cadre tous les combattants, avec secousse et plan rapproché.
import * as THREE from 'three';

const ECART_GROS = 5; // au-delà, plus de plan rapproché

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

  // Plan de victoire : la caméra tourne lentement autour du gagnant, décalé à gauche pour laisser
  // la place aux résultats. `temps` : secondes depuis le début du plan.
  celebrer({ x, y }, temps) {
    const { camera } = this;
    const avance = 1 - Math.exp(-temps * 1.3);
    const angle = 0.24 - 0.3 * avance + 0.05 * Math.sin(temps * 0.35);
    const recul = 7.4 - 2.6 * avance;
    const cote = camera.aspect > 1.2 ? 0.27 : 0;
    camera.position.set(x + Math.sin(angle) * recul, y + 1.0 + 0.5 * avance, Math.cos(angle) * recul);
    camera.lookAt(x, y + 1.12, 0);
    // Décale le cadre plutôt que la visée : la perspective du gagnant reste belle.
    const large = 1000 * camera.aspect;
    camera.setViewOffset(large, 1000, large * cote * 0.5, 0, large, 1000);
    this.distance = recul;
  }

  // `gros` : combattants à filmer de près, pendant une attaque ultime par exemple.
  maj(combattants, limites, dt, gros = null) {
    const visibles = combattants.filter((c) => !c.estKO);
    const xs = visibles.map((c) => THREE.MathUtils.clamp(c.x, limites.gauche, limites.droite));
    const ys = visibles.map((c) => THREE.MathUtils.clamp(c.y, limites.bas, limites.haut));
    // Plan large : toute la plateforme principale reste dans le champ.
    let minX = Math.min(-9, ...xs.map((x) => x - 4.5));
    let maxX = Math.max(9, ...xs.map((x) => x + 4.5));
    let minY = Math.min(-3, ...ys.map((y) => y - 3));
    let maxY = Math.max(8, ...ys.map((y) => y + 4));
    // La cible s'envole : on reprend du recul plutôt que de filmer le vide entre les deux.
    if (gros && Math.hypot(Math.max(...gros.map((c) => c.x)) - Math.min(...gros.map((c) => c.x)), Math.max(...gros.map((c) => c.y)) - Math.min(...gros.map((c) => c.y))) > ECART_GROS) gros = null;
    if (gros) {
      minX = Math.min(...gros.map((c) => c.x)) - 2.6;
      maxX = Math.max(...gros.map((c) => c.x)) + 2.6;
      minY = Math.min(...gros.map((c) => c.y)) - 0.7;
      maxY = Math.max(...gros.map((c) => c.y)) + 3.9;
    }

    const tangente = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const voulue = Math.max((maxY - minY) / 2 / tangente, (maxX - minX) / 2 / (tangente * this.camera.aspect));
    const lissage = 1 - Math.exp(-dt * (gros ? 9 : 5));
    this.centre.x += ((minX + maxX) / 2 - this.centre.x) * lissage;
    this.centre.y += ((minY + maxY) / 2 - this.centre.y) * lissage;
    this.distance += (voulue - this.distance) * lissage;

    const sx = (Math.random() - 0.5) * this.amplitude;
    const sy = (Math.random() - 0.5) * this.amplitude;
    this.amplitude *= Math.exp(-dt * 12);
    // La caméra se rapproche aussi du niveau des personnages dans un plan serré.
    const plongee = 1.5 * Math.min(1, this.distance / 15);
    this.camera.position.set(this.centre.x + sx, this.centre.y + plongee + sy, this.distance);
    this.camera.lookAt(this.centre.x + sx, this.centre.y + sy, 0);
  }
}
