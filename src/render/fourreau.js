// L'épée à la ceinture. En combat, la lame est dans la main, exactement là où elle frappe. Dès que l'Épéiste court,
// il la range à sa hanche gauche et garde la main dessus ; il la dégaine en s'arrêtant, ou d'un coup pour attaquer.
// Purement visuel : posture.js lit `libre`, `lache` et `tient` pour conduire les bras.
import * as THREE from 'three';
import { preparerMatiere } from './matiere.js';
import { Ressort } from './mouvement.js';

const { clamp, damp, smoothstep } = THREE.MathUtils;
const DEG = Math.PI / 180;
// Au repos : x vers l'avant, y vers le haut, z vers la droite du personnage.
const ANNEAU = [0.0, 0.975, -0.222]; // où la ceinture porte le fourreau
const LONGUEUR = 1.035;
const SOUS_L_ENTREE = 0.10; // de l'entrée du fourreau à l'anneau
const COQUILLE = 0.082; // de la main au bas de la garde, qui vient buter sur l'entrée
const COURSE_LAME = 0.5; // la lame est déjà engagée quand elle commence à glisser
// Durées en images : ranger en courant ou en sprintant, dégainer tranquillement ou pour se battre.
const DUREES = { course: 14, sprint: 10, calme: 15, garde: 5, attaque: 3 };
const ATTENTE = 9; // une course plus brève garde l'épée en main
const PAUSE = 5; // un arrêt plus bref, pour se retourner, la laisse au fourreau
const TRANQUILLE = new Set(['repos', 'marche', 'accroupi']);
const EN_MAIN = new Set(['garde', 'porte', 'attaque']);
// Pente du fourreau sous l'horizontale et écart vers l'extérieur, en degrés, selon l'allure.
const TENUES = { sprint: [24, 9], course: [31, 10], debout: [52, 12] };
const CUIR = 0x2b1a12;
const OR = 0xd9ab4a;

const vec = () => new THREE.Vector3();
const [axe, haut, anneau, entree, cible, travers] = Array.from({ length: 6 }, vec);
const [x, y, z] = Array.from({ length: 3 }, vec);
const matrice = new THREE.Matrix4();
const adoucir = (t) => t * t * (3 - 2 * t);

// Forme de révolution le long de X, aplatie comme une lame. `profil` : [distance depuis l'entrée, demi-largeur].
function gaine(profil, plat = 0.38) {
  const geometrie = new THREE.LatheGeometry(profil.map(([d, r]) => new THREE.Vector2(Math.max(r, 1e-4), d)), 20);
  // La révolution se fait autour de Y : on la couche le long de X.
  return geometrie.rotateZ(-Math.PI / 2).scale(1, 1, plat).translate(-SOUS_L_ENTREE, 0, 0);
}

export class Fourreau {
  // `os` : articulations du modèle ; `place` : celle du bassin au repos ; `uniforms` : éclats partagés avec le corps.
  constructor(os, place, uniforms) {
    this.os = new THREE.Bone();
    this.os.name = 'fourreau';
    this.os.position.fromArray(ANNEAU).sub(place);
    this.depart = this.os.position.clone();
    os.bassin.add(this.os);
    os.fourreau = this.os;
    this.habiller(os.bassin, place, uniforms);

    this.geste = 0; // 0 : épée en main ; 1 : rangée, main droite vide
    this.range = 0; // chemin parcouru par l'épée, de la main au fourreau
    this.libre = 0; // la main droite cesse de suivre la lame…
    this.lache = 0; // … puis quitte la poignée
    this.tient = 0; // main gauche sur le fourreau
    this.calme = 0; // images passées sans courir ni se battre
    this.aplat = 0; // étendu au sol
    this.pente = new Ressort(TENUES.debout[0]);
    this.ecart = new Ressort(TENUES.debout[1]);
    this.anse = vec(); // où se pose la main gauche
    this.axe = vec(); // direction du fourreau, vers sa pointe
    this.orientation = new THREE.Quaternion();
    this.son = null; // à faire entendre à cette image
  }

  habiller(bassin, place, uniforms) {
    const cuir = preparerMatiere(new THREE.MeshStandardMaterial({ color: CUIR, roughness: 0.46 }), uniforms);
    const or = preparerMatiere(new THREE.MeshStandardMaterial({ color: OR, metalness: 1, roughness: 0.27 }), uniforms);
    const poser = (geometrie, matiere, parent = this.os) => {
      const maille = new THREE.Mesh(geometrie, matiere);
      maille.castShadow = maille.receiveShadow = true;
      parent.add(maille);
      return maille;
    };
    this.matieres = [cuir, or];
    const fin = LONGUEUR;
    poser(gaine([[0.01, 0.0245], [0.05, 0.0265], [0.5, 0.0238], [0.9, 0.0205], [fin - 0.03, 0.0175], [fin - 0.01, 0.010]]), cuir);
    // Chape à l'entrée, deux bracelets, bouterolle au bout.
    poser(gaine([[0, 0.020], [0, 0.0315], [0.008, 0.0325], [0.016, 0.0300], [0.052, 0.0290], [0.058, 0.0310], [0.066, 0.0310], [0.070, 0.0262]], 0.46), or);
    for (const d of [SOUS_L_ENTREE, 0.27]) poser(gaine([[d - 0.011, 0.0255], [d - 0.009, 0.0292], [d + 0.009, 0.0292], [d + 0.011, 0.0255]], 0.46), or);
    poser(gaine([[0.885, 0.0208], [0.888, 0.0232], [0.900, 0.0232], [0.906, 0.0218], [fin - 0.03, 0.0190], [fin - 0.006, 0.0120], [fin, 0.0095], [fin + 0.008, 0.0085], [fin + 0.012, 0]], 0.5), or);
    const anneaux = poser(new THREE.TorusGeometry(0.0155, 0.0032, 8, 18), or);
    anneaux.position.set(0, 0.034, 0.004);
    // Pendant de cuir qui relie la ceinture au fourreau.
    const pendant = poser(new THREE.CapsuleGeometry(0.026, 0.062, 4, 14).scale(1, 1, 0.2), cuir, bassin);
    pendant.position.set(ANNEAU[0] + 0.004, ANNEAU[1] + 0.048, ANNEAU[2] + 0.028).sub(place);
    pendant.rotation.x = 0.30;
    const boucle = poser(new THREE.TorusGeometry(0.0165, 0.0036, 6, 4).rotateZ(Math.PI / 4), or, bassin);
    boucle.position.set(ANNEAU[0] + 0.004, ANNEAU[1] + 0.052, ANNEAU[2] + 0.021).sub(place);
    boucle.rotation.x = 0.30;
    this.mailles = [pendant, boucle];
  }

  // `c` : le combattant ; `h` : secondes écoulées ; `pas` : force du pied qui vient de se poser.
  maj(c, h, pas) {
    this.son = null;
    const court = c.etat === 'sprint' || (c.etat === 'course' && c.imageEtat >= ATTENTE);
    const images = h * 60;
    this.calme = TRANQUILLE.has(c.etat) ? this.calme + images : 0;
    const sort = EN_MAIN.has(c.etat) || this.calme > PAUSE;
    const avant = this.geste;
    if (court) this.geste = Math.min(1, this.geste + images / DUREES[c.etat]);
    else if (sort) {
      this.geste = Math.max(0, this.geste - images / (this.calme ? DUREES.calme : c.etat === 'attaque' ? DUREES.attaque : DUREES.garde));
      // Au moment de frapper, la lame est en place, quoi qu'il arrive. (Une saisie réussie met fin au geste avant l'état.)
      if (c.etat === 'attaque' && c.action && c.action.image >= c.attaqueEnCours.duree.preparation - 1) this.geste = 0;
    }
    if (avant < 0.5 && this.geste >= 0.5) this.son = 'rengaine';
    if (avant > 0.6 && sort && !this.sortait) this.son = 'degaine';
    this.sortait = sort;
    this.range = adoucir(clamp(this.geste / 0.74, 0, 1));
    this.libre = smoothstep(this.range, 0.25, 0.85);
    this.lache = smoothstep(this.geste, 0.74, 1);
    const appuie = ['course', 'sprint'].includes(c.etat) ? smoothstep(this.geste, 0.2, 0.7) : 0;
    this.tient = damp(this.tient, appuie, 16, h);

    this.aplat = damp(this.aplat, c.etat === 'aterre' ? 1 : 0, 14, h);
    // Le fourreau pend, ballotte à chaque pas, traîne derrière dans une chute.
    const [pente, ecart] = TENUES[c.etat] ?? TENUES.debout;
    if (pas) this.pente.vitesse -= pas * 95;
    this.pente.suivre(c.sol ? pente : pente - clamp(-c.vy * 2, -10, 34), 13, h, 0.42);
    this.ecart.suivre(ecart, 11, h, 0.5);
  }

  // Place le fourreau, puis l'épée entre la main et lui. `epee` : { place, sens }, telle que la tient le jeu ;
  // `bassin` et `place` : orientation et position du bassin ; `boule` : roulade ; `sol` : ses pieds touchent le sol.
  loger(epee, bassin, place, { boule, sol }) {
    const [p, e] = [this.pente.valeur * DEG, this.ecart.valeur * DEG];
    axe.set(-Math.cos(p) * Math.cos(e), -Math.sin(p), -Math.cos(p) * Math.sin(e));
    // En roulade, il se met en travers : le corps tourne autour de lui.
    if (boule) axe.lerp(travers.set(-0.2, 0, -1), boule).normalize();
    axe.applyQuaternion(bassin);
    anneau.copy(this.depart).applyQuaternion(bassin).add(place);
    const bas = clamp((0.035 - anneau.y) / (LONGUEUR - SOUS_L_ENTREE), -1, 0.9);
    haut.set(0, 1, 0).applyQuaternion(bassin);
    // Quand il est étendu, le fourreau retombe à plat, le long de sa jambe.
    const couche = this.aplat * (1 - smoothstep(haut.y, 0.2, 0.75));
    if (couche) axe.lerp(travers.set(0, 0, -0.32).applyQuaternion(bassin).sub(haut).setY(0).normalize().setY(bas), couche).normalize();
    if (sol && axe.y < bas) {
      const etale = Math.sqrt(1 - bas * bas) / Math.max(Math.hypot(axe.x, axe.z), 1e-3);
      axe.set(axe.x * etale, bas, axe.z * etale).normalize();
    }
    x.copy(axe);
    z.crossVectors(x, haut).normalize();
    y.crossVectors(z, x);
    this.orientation.setFromRotationMatrix(matrice.makeBasis(x, y, z));
    this.axe.copy(axe);
    entree.copy(anneau).addScaledVector(axe, -SOUS_L_ENTREE);
    this.anse.copy(entree).addScaledVector(axe, 0.045);

    const { range } = this;
    if (!range) return;
    // La lame passe devant lui, vers sa gauche, pointe en arrière, puis glisse dans le fourreau.
    const tourne = adoucir(clamp(range / 0.64, 0, 1));
    const glisse = 1 - adoucir(clamp((range - 0.56) / 0.44, 0, 1));
    cible.copy(entree).addScaledVector(axe, -COQUILLE - COURSE_LAME * glisse);
    epee.place.lerp(cible, tourne).addScaledVector(travers.set(0.14, 0.08, 0).applyQuaternion(bassin), Math.sin(Math.PI * tourne));
    epee.sens.slerp(this.orientation, tourne);
  }

  // Volume que la cape ne traverse pas (tissu.js) : mêmes conventions que src/data/etoffes.js.
  static get volume() {
    const [px, py, pz] = ANNEAU;
    return [['fourreau', [px, py, pz]], ['fourreau', [px + LONGUEUR - SOUS_L_ENTREE, py, pz]], 0.034];
  }

  // Vrai quand la main droite n'a plus d'épée : le corps peut la balancer librement.
  get rangee() {
    return this.geste > 0.5;
  }

  // De combien le buste se tourne pour aider la main droite à atteindre la hanche gauche, en degrés.
  get torsion() {
    return 20 * Math.sin(Math.PI * this.geste);
  }

  detruire() {
    this.os.traverse((o) => o.geometry?.dispose());
    for (const { geometry } of this.mailles) geometry.dispose();
    for (const matiere of this.matieres) matiere.dispose();
  }
}
