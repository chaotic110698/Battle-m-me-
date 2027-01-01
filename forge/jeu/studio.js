// Studio des personnages dessinés par le code (`procedural`, src/data/personnages.js) : aucun modèle à emporter dans Blender,
// c'est le jeu lui-même qui les photographie, sur fond transparent. Chargé par portraits-plante.cjs, dans la page du jeu.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { personnage } from '../../src/data/personnages.js';
import { tenue } from '../../src/data/teintes.js';
import { Combattant } from '../../src/sim/combattant.js';
import { CombattantVue } from '../../src/render/combattant.js';

let moteur;

// `coup` et `image` : au milieu d'un geste ; `scene` : dans une mise en scène ; sinon debout. `degats` : en %, `jauge` : sur 100.
// `cadre` : [x, y, hauteur visible en mètres]. Renvoie l'image, en `type`.
window.studio = ({ id, teinte = 0, cote = 1200, cadre = [0, 1, 2.3], coup, scene, image = 60, degats = 0, jauge = 0, sens = 1, regard, fond = null, type = 'image/webp', avance }) => {
  moteur ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  moteur.setSize(cote, cote, false);
  moteur.toneMapping = THREE.ACESFilmicToneMapping;
  const monde = new THREE.Scene();
  if (fond) monde.background = new THREE.Color(fond);
  const ambiance = new THREE.PMREMGenerator(moteur);
  monde.environment = ambiance.fromScene(new RoomEnvironment(), 0.04).texture;
  monde.environmentIntensity = 0.55;
  for (const [couleur, force, ...lieu] of [[0xfff0d8, 2.6, 3, 4, 5], [0xffd08a, 3, -4, 3, -3], [0x9cc8ff, 1.4, 4, 2, -4]]) {
    const lumiere = new THREE.DirectionalLight(couleur, force);
    lumiere.position.set(...lieu);
    monde.add(lumiere);
  }
  const fiche = personnage(id);
  const c = new Combattant({ id: 0, nom: '', moveset: fiche.moveset, emplacement: { depart: { x: 0, y: 0, sens } } });
  Object.assign(c, { sol: { x: 0, y: 0, largeur: 20 }, regard, celebre: scene ?? false, pourcentage: degats, jauge, invincibilite: 0 });
  const vue = new CombattantVue(tenue(fiche, teinte));
  monde.add(...vue.objets);
  // Quelques instants avant la photo : ressorts et feuilles ont le temps de se poser.
  const depart = scene || coup ? Math.max(0, image - 40) : 0;
  if (coup) {
    c.lancer(fiche.moveset.coups[coup]);
    c.etat = 'attaque';
  }
  for (let i = 0; i < (coup ? 90 : 0); i += 1) { c.action.image = 0; vue.maj(c, 1, 1 / 60); }
  for (let i = depart; i <= image; i += 1) {
    c.imageEtat = i;
    if (coup) c.action.image = i;
    if (avance) Object.assign(c, { xPrecedent: c.x, x: 0, ...avance });
    vue.maj(c, 1, 1 / 60);
  }
  const [x, y, hauteur] = cadre;
  const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 100);
  camera.position.set(x, y + 0.15, hauteur / 2 / Math.tan((9 * Math.PI) / 180));
  camera.lookAt(x, y, 0);
  moteur.render(monde, camera);
  const sortie = moteur.domElement.toDataURL(type, 0.9);
  vue.detruire();
  ambiance.dispose();
  return sortie;
};
