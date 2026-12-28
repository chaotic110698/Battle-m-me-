// Caméra de profil : suit les combattants le long du terrain, recule quand ils s'éloignent et accuse les coups forts.
import * as THREE from 'three';

const { clamp, lerp } = THREE.MathUtils;
const ECART_GROS = 5; // au-delà, plus de plan rapproché
// Plan le plus serré, en mètres : assez large pour voir venir un sprint et les plateformes du dessus.
const CADRE = { largeur: 15.4, bas: -2.5, haut: 6.3 };
const MARGE = { cote: 4.6, bas: 2.7, haut: 4 }; // autour des combattants
const SORTIE = 6; // un combattant éjecté est suivi jusqu'à cette distance du bord
const VIOLENTS = { fort: 0.55, meteore: 0.7, pointe: 0.7, ko: 1 };

export class CameraJeu {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    this.centre = new THREE.Vector2(0, 2);
    this.distance = 24;
    this.temps = 0;
    this.amplitude = 0; // secousse en cours, en mètres
    this.direction = new THREE.Vector2(1, 0);
    this.accent = 0; // un coup violent attire un instant l'objectif vers `point`
    this.point = new THREE.Vector2();
    this.vu = new THREE.Vector3();
  }

  // Où un combattant se voit à l'écran : [part de la largeur, part de la hauteur], depuis le coin en haut à gauche.
  // `hauteur` : le point visé, en mètres au-dessus de ses pieds.
  place({ x, y }, hauteur = 0.9) {
    const { vu } = this;
    vu.set(x, y + hauteur, 0).project(this.camera);
    return [(vu.x + 1) / 2, (1 - vu.y) / 2];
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
  // la place aux résultats. `temps` : secondes depuis le début du plan. `pres` : part, de 0 à 1, d'un plan rapproché
  // que demande sa mise en scène (`distance` et `hauteur` visée, en mètres) ; `cote` : encore plus à gauche, s'il y a du décor.
  celebrer({ x, y }, temps, pres = 0, { distance = 0, hauteur = 0, cote = 0 } = {}) {
    const { camera } = this;
    const avance = 1 - Math.exp(-temps * 1.3);
    const angle = 0.24 - 0.3 * avance + 0.05 * Math.sin(temps * 0.35);
    const recul = lerp(7.4 - 2.6 * avance, distance, pres);
    const decalage = camera.aspect > 1.2 ? 0.27 + cote : 0;
    camera.position.set(x + Math.sin(angle) * recul, y + lerp(1.0 + 0.5 * avance, hauteur + 0.06, pres), Math.cos(angle) * recul);
    camera.lookAt(x, y + lerp(1.12, hauteur, pres), 0);
    // Décale le cadre plutôt que la visée : la perspective du gagnant reste belle.
    const large = 1000 * camera.aspect;
    camera.setViewOffset(large, 1000, large * decalage * 0.5, 0, large, 1000);
    this.distance = recul;
  }

  // `gros` : combattants à filmer de près, pendant une attaque ultime par exemple.
  maj(combattants, { plateformes: [sol], limites }, dt, gros = null) {
    const visibles = combattants.filter((c) => !c.estKO);
    const bout = sol.largeur / 2 + SORTIE;
    const xs = visibles.length ? visibles.map((c) => clamp(c.x, sol.x - bout, sol.x + bout)) : [this.centre.x];
    const ys = visibles.length ? visibles.map((c) => clamp(c.y, limites.bas, limites.haut)) : [0];
    let minX = Math.min(...xs) - MARGE.cote;
    let maxX = Math.max(...xs) + MARGE.cote;
    let minY = Math.min(CADRE.bas, ...ys.map((y) => y - MARGE.bas));
    let maxY = Math.max(CADRE.haut, ...ys.map((y) => y + MARGE.haut));
    // Le cadre est plus large que nécessaire : la place en trop va du côté du terrain plutôt que du vide.
    const reste = Math.max(CADRE.largeur, (maxY - minY) * this.camera.aspect) - (maxX - minX);
    if (reste > 0) {
      const milieu = (minX + maxX) / 2 - sol.x;
      const vers = -clamp(milieu * 0.35, -reste / 2, reste / 2);
      minX += vers - reste / 2;
      maxX += vers + reste / 2;
    }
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
    // On recule vite pour ne perdre personne, on se rapproche sans hâte : l'image ne « pompe » pas.
    const suivre = (vitesse) => 1 - Math.exp(-dt * (gros ? 9 : vitesse));
    this.centre.x += ((minX + maxX) / 2 - this.centre.x) * suivre(5);
    this.centre.y += ((minY + maxY) / 2 - this.centre.y) * suivre(4);
    this.distance += (voulue - this.distance) * suivre(voulue > this.distance ? 5.5 : 2.2);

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
