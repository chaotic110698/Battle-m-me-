// Caméra de profil : cadre tous les combattants, se resserre un peu au corps à corps et accuse les coups forts.
import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const ECART_GROS = 5; // au-delà, plus de plan rapproché
const VIOLENTS = { fort: 0.55, meteore: 0.7, pointe: 0.7, ko: 1 };

export class CameraJeu {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    this.centre = new THREE.Vector2(0, 2);
    this.distance = 30;
    this.temps = 0;
    this.amplitude = 0; // secousse en cours, en mètres
    this.direction = new THREE.Vector2(1, 0);
    this.accent = 0; // un coup violent attire un instant l'objectif vers `point`
    this.point = new THREE.Vector2();
  }

  // `evenement` : ce qui secoue la caméra ; la secousse part dans la direction du coup.
  secouer(amplitude, { type, niveau, x = 0, y = 0, angle = Math.PI / 2 } = {}) {
    if (amplitude > this.amplitude) {
      this.amplitude = amplitude;
      this.direction.set(Math.cos(angle), Math.sin(angle));
      this.temps = 0;
    }
    const force = (amplitude > 0 && type === 'coup' && VIOLENTS[niveau]) || 0;
    if (force <= this.accent) return;
    this.accent = force;
    this.point.set(x, y);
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
    const xs = visibles.map((c) => clamp(c.x, limites.gauche, limites.droite));
    const ys = visibles.map((c) => clamp(c.y, limites.bas, limites.haut));
    // Plan large : la plateforme principale reste dans le champ. Au corps à corps, on gagne un mètre.
    const ecart = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const serre = visibles.length > 1 ? 1 - smoothstep(ecart, 2, 9) : 0;
    const milieu = visibles.length ? clamp((Math.max(...xs) + Math.min(...xs)) / 2, -9, 9) * 0.16 * serre : 0;
    let minX = Math.min(milieu - 9 + serre, ...xs.map((x) => x - 4.5));
    let maxX = Math.max(milieu + 9 - serre, ...xs.map((x) => x + 4.5));
    let minY = Math.min(-3 + 0.35 * serre, ...ys.map((y) => y - 3));
    let maxY = Math.max(8 - 0.85 * serre, ...ys.map((y) => y + 4));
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

    // La secousse oscille et s'éteint, sans jamais trembler au hasard.
    this.temps += dt;
    this.amplitude *= Math.exp(-dt * 9);
    this.accent *= Math.exp(-dt * 6);
    const va = Math.sin(this.temps * 58) * this.amplitude * 0.42;
    const travers = Math.sin(this.temps * 41 + 1) * this.amplitude * 0.2;
    const x = lerp(this.centre.x, this.point.x, this.accent * 0.1) + this.direction.x * va - this.direction.y * travers;
    const y = lerp(this.centre.y, this.point.y, this.accent * 0.1) + this.direction.y * va + this.direction.x * travers;
    // La caméra se rapproche aussi du niveau des personnages dans un plan serré.
    const plongee = 1.5 * Math.min(1, this.distance / 15);
    this.camera.position.set(x, y + plongee, this.distance * (1 - this.accent * 0.055));
    this.camera.lookAt(x, y, 0);
    this.camera.rotateZ(travers * 0.02);
  }
}
