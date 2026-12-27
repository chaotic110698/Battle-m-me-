import * as THREE from 'three';
import './style.css';
import { IMAGES_PAR_SECONDE, TOUCHES } from './data/config.js';
import { ARENE } from './data/arena.js';
import { ANIMATIONS } from './data/animations.js';
import { MOVESET_BASE } from './data/movesets/base.js';
import { Monde } from './sim/monde.js';
import { verifierMoveset } from './sim/moveset.js';
import { Clavier } from './input/clavier.js';
import { Manette } from './input/manette.js';
import { CommandesJoueur } from './input/commandes.js';
import { creerDecor } from './render/arene.js';
import { CameraJeu } from './render/camera.js';
import { Effets } from './render/effets.js';
import { StickmanVue } from './render/stickman.js';
import { Hud } from './ui/hud.js';

const moveset = verifierMoveset(MOVESET_BASE, ANIMATIONS);

// Pour un 2e joueur : lui donner des `commandes` à la place de `null`.
const clavier = new Clavier();
const manette = new Manette(0);
const PARTICIPANTS = [
  {
    nom: 'Joueur 1',
    commandes: new CommandesJoueur(clavier, TOUCHES.joueur1, manette),
    apparence: { couleur: 0xff8a3d, accent: 0x2de2e6 },
  },
  {
    nom: 'Mannequin',
    commandes: null,
    apparence: { couleur: 0xc9b89a, accent: 0xd94f4f, cible: true },
  },
];
const INDEX_MANNEQUIN = 1;

const monde = new Monde(ARENE, PARTICIPANTS.map(({ nom }) => ({ nom, moveset })));

const rendu = new THREE.WebGLRenderer({ antialias: true });
rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
rendu.shadowMap.enabled = true;
document.querySelector('#jeu').append(rendu.domElement);

const scene = new THREE.Scene();
creerDecor(scene, ARENE);
const camera = new CameraJeu();
const effets = new Effets(scene);
const vues = PARTICIPANTS.map(({ apparence }) => new StickmanVue(apparence));
vues.forEach((vue) => scene.add(vue.objet));
const hud = new Hud(document.querySelector('#hud'), monde.combattants, TOUCHES);

function redimensionner() {
  rendu.setSize(window.innerWidth, window.innerHeight);
  camera.redimensionner(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', redimensionner);
redimensionner();

const PAS = 1 / IMAGES_PAR_SECONDE;
let accumulateur = 0;
let precedent = performance.now();

function uneImage() {
  if (clavier.appuyee(TOUCHES.generales.reinitialiser) || manette.appuis.has('reinitialiser')) {
    monde.combattants[INDEX_MANNEQUIN].reinitialiser();
  }
  if (clavier.appuyee(TOUCHES.generales.zones)) effets.zonesVisibles = !effets.zonesVisibles;

  const evenements = monde.avancer(PARTICIPANTS.map((p) => p.commandes?.intentions()));
  clavier.vider();
  manette.vider();

  for (const evenement of evenements) {
    effets.reagir(evenement);
    if (evenement.type === 'coup') {
      vues[evenement.id].flash();
      camera.secouer(evenement.secousse);
    } else if (evenement.type === 'ko') {
      camera.secouer(0.6);
    }
  }
}

rendu.setAnimationLoop((maintenant) => {
  const dt = Math.min((maintenant - precedent) / 1000, 0.1);
  precedent = maintenant;
  accumulateur += Math.max(dt, 0);
  manette.lire();
  while (accumulateur >= PAS) {
    uneImage();
    accumulateur -= PAS;
  }

  const alpha = accumulateur / PAS;
  monde.combattants.forEach((c, i) => vues[i].maj(c, alpha));
  effets.maj(dt, monde.combattants);
  camera.maj(monde.combattants, ARENE.limites, dt);
  hud.maj(monde.combattants, manette.nom);
  rendu.render(scene, camera.camera);
});

// Accès pour le débogage en développement.
if (import.meta.env.DEV) window.__jeu = { monde };
