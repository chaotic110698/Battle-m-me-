// Caméra de profil : suit les combattants le long du terrain, recule quand ils s'éloignent et accuse les coups forts.
import * as THREE from 'three';

const { clamp, lerp } = THREE.MathUtils;
const ECART_GROS = 5; // au-delà, plus de plan rapproché
// Plan le plus serré, en mètres : au corps à corps, un combattant prend près d'un tiers de la hauteur de l'écran, et l'on
// voit encore la plateforme du dessus. `seul` : largeur quand il n'en reste qu'un, car l'autre va revenir.
const CADRE = { largeur: 9.6, seul: 13, haut: 4.5 };
const MARGE = { cote: 2.6, haut: 2.6 }; // autour des combattants, depuis leurs pieds
const PIEDS = 0.25; // part de l'écran gardée sous les pieds du plus bas : les scores s'y trouvent
// Le cadre s'ouvre du côté où l'on va, d'autant plus que l'on va vite : on voit où l'on court, où l'on est projeté.
const AVANCE = { duree: 0.2, max: 3.2 }; // secondes, mètres
// Durées de réaction, en secondes. On recule vite pour ne perdre personne ; on ne se rapproche qu'après `patience` secondes de
// calme, et sans hâte : l'image ne « pompe » pas à chaque pas en arrière.
const REACTION = { centre: 0.28, recul: 0.3, approche: 0.95, patience: 0.6, urgence: 0.1, gros: 0.16 };
const DERIVE = 0.05; // la caméra pivote un peu dans le sens de l'action : les corps prennent du relief
const REFERENCE = 14; // distance à laquelle l'amplitude d'une secousse est donnée : vue de plus près, elle ne grossit pas
const SORTIE = 6; // un combattant éjecté est suivi jusqu'à cette distance du bord
const VIOLENTS = { fort: 0.55, meteore: 0.7, pointe: 0.7, ko: 1 };

// Une valeur tenue par un ressort sans rebond : elle part et s'arrête en douceur, au même rythme quel que soit l'écran.
class Ressort {
  constructor(valeur) {
    this.valeur = valeur;
    this.vitesse = 0;
  }

  vers(cible, duree, dt) {
    const raideur = 2 / duree;
    const ecart = this.valeur - cible;
    const pas = (this.vitesse + raideur * ecart) * dt;
    const reste = Math.exp(-raideur * dt);
    this.vitesse = (this.vitesse - raideur * pas) * reste;
    this.valeur = cible + (ecart + pas) * reste;
    return this.valeur;
  }
}

export class CameraJeu {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    this.centre = new THREE.Vector2(0, 2);
    this.distance = 24;
    this.retenue = { distance: 0, calme: 0 }; // le plus grand recul demandé récemment, et depuis combien de temps
    this.ressorts = { x: new Ressort(0), y: new Ressort(2), distance: new Ressort(24), derive: new Ressort(0) };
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
    const borner = (x) => clamp(x, sol.x - bout, sol.x + bout);
    const avance = (v) => clamp(v * AVANCE.duree, -AVANCE.max, AVANCE.max);
    const xs = visibles.length ? visibles.flatMap((c) => [borner(c.x), borner(c.x + avance(c.vx))]) : [this.centre.x];
    const ys = visibles.length ? visibles.map((c) => clamp(c.y, limites.bas, limites.haut)) : [0];
    let minX = Math.min(...xs) - MARGE.cote;
    let maxX = Math.max(...xs) + MARGE.cote;
    // Le sol reste toujours dans l'image : on sait où l'on va retomber.
    const pieds = Math.min(sol.y, ...ys);
    let maxY = Math.max(sol.y + CADRE.haut, ...ys.map((y) => y + MARGE.haut));
    let minY = maxY - (maxY - pieds) / (1 - PIEDS);
    const largeur = visibles.length > 1 ? CADRE.largeur : CADRE.seul;
    // Le cadre est plus large que nécessaire : la place en trop va du côté du terrain plutôt que du vide.
    const reste = Math.max(largeur, (maxY - minY) * this.camera.aspect) - (maxX - minX);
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
    const { ressorts, retenue } = this;
    // Quelqu'un sort déjà de l'image, éjecté ou de retour : on presse le mouvement.
    const perdu = !gros && visibles.some((c, i) => Math.abs(borner(c.x) - this.centre.x) + 0.8 > this.distance * tangente * this.camera.aspect
      || Math.abs(ys[i] + 0.9 - this.centre.y) + 1 > this.distance * tangente);
    const duree = (normale) => (gros ? REACTION.gros : perdu ? REACTION.urgence : normale);
    this.centre.set(ressorts.x.vers((minX + maxX) / 2, duree(REACTION.centre), dt), ressorts.y.vers((minY + maxY) / 2, duree(REACTION.centre), dt));
    if (gros || voulue >= retenue.distance || (retenue.calme += dt) > REACTION.patience) Object.assign(retenue, { distance: voulue, calme: voulue < retenue.distance ? retenue.calme : 0 });
    this.distance = ressorts.distance.vers(retenue.distance, duree(retenue.distance > this.distance ? REACTION.recul : REACTION.approche), dt);
    const derive = ressorts.derive.vers(clamp(ressorts.x.vitesse / 8, -1, 1) * DERIVE, 0.5, dt);

    // La secousse oscille et s'éteint, sans jamais trembler au hasard.
    this.temps += dt;
    this.amplitude *= Math.exp(-dt * 9);
    this.accent *= Math.exp(-dt * 6);
    const amplitude = this.amplitude * Math.min(1, this.distance / REFERENCE);
    const va = Math.sin(this.temps * 58) * amplitude * 0.42;
    const travers = Math.sin(this.temps * 41 + 1) * amplitude * 0.2;
    const x = lerp(this.centre.x, this.point.x, this.accent * 0.16) + this.direction.x * va - this.direction.y * travers;
    const y = lerp(this.centre.y, this.point.y, this.accent * 0.16) + this.direction.y * va + this.direction.x * travers;
    // La caméra se rapproche aussi du niveau des personnages dans un plan serré.
    const plongee = 1.5 * Math.min(1, this.distance / 15);
    const recul = this.distance * (1 - this.accent * 0.085);
    this.camera.position.set(x - Math.sin(derive) * recul, y + plongee, Math.cos(derive) * recul);
    this.camera.lookAt(x, y, 0);
    this.camera.rotateZ(travers * 0.02);
  }
}
