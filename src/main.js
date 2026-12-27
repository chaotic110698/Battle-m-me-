// Point d'entrée : relie les menus, le combat en cours et les commandes.
import '@fontsource/press-start-2p';
import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/700.css';
import './style.css';
import { chargerReglages, sauverReglages } from './reglages.js';
import { Clavier } from './input/clavier.js';
import { Manette } from './input/manette.js';
import { ManetteVirtuelle } from './input/virtuelle.js';
import { Navigation } from './ui/navigation.js';
import { Menus } from './ui/menus.js';
import { Partie } from './partie.js';
import { Rendu } from './render/rendu.js';
import { chargerArene } from './render/arene.js';
import { chargerModele } from './render/modele.js';
import { chargerEffets } from './render/nuee.js';
import { Chargement } from './ui/chargement.js';
import { ARENES } from './data/arena.js';
import { personnage } from './data/personnages.js';
import { Sons } from './son.js';
import { COMPORTEMENTS } from './sim/mannequin.js';

const reglages = chargerReglages();
const clavier = new Clavier();
const virtuelle = new ManetteVirtuelle();
const manette = new Manette(reglages, 0, virtuelle);
const sons = new Sons(reglages);

const rendu = new Rendu(document.querySelector('#jeu'), reglages);
const chargement = new Chargement(document.querySelector('#chargement'));

const hud = document.querySelector('#hud');
let partie = null;
let enPause = false;
let dernier = null; // { arene, regles, choix } pour « Recommencer »

// Modèles et textures d'un combat ; ce qui est déjà lu ne l'est pas deux fois.
function charger(arene, choix) {
  const { persos, decors } = rendu.niveau.textures;
  return Promise.allSettled([
    chargerEffets(),
    chargerArene(arene.id, { max: decors }),
    ...[choix.joueur, choix.adversaire].map((id) => chargerModele(personnage(id).apparence.style, { max: persos })),
  ]);
}

const jeu = {
  async lancer(arene, regles, choix) {
    if (chargement.actif) return;
    const revanche = Boolean(partie);
    if (partie) fermerPartie();
    dernier = { arene, regles, choix };
    enPause = false;
    menus.fermer();
    if (!revanche) chargement.ouvrir(arene, [personnage(choix.joueur), personnage(choix.adversaire)]);
    await charger(arene, choix);
    const nouvelle = new Partie({
      arene, regles, choix, reglages, clavier, manette, hud, sons, rendu,
      surPause: mettreEnPause,
      surFin: () => menus.resultats(partie.monde),
    });
    await rendu.preparer(nouvelle.scene, nouvelle.camera.camera);
    if (!revanche) await chargement.fermer();
    partie = nouvelle;
  },
  reprendre() {
    enPause = false;
    menus.fermer();
    partie.hud.afficherAide();
    partie.appliquerReglages();
    partie.vider();
  },
  replacer() {
    partie.replacerMannequin();
    jeu.reprendre();
  },
  comportement(sens = 0) {
    const i = COMPORTEMENTS.findIndex((c) => c.id === partie.comportement);
    const suivant = COMPORTEMENTS[(i + sens + COMPORTEMENTS.length) % COMPORTEMENTS.length];
    partie.comportement = suivant.id;
    return suivant.nom;
  },
  jaugeKO() {
    partie.monde.combattants[0].remplirJauge();
    jeu.reprendre();
  },
  smashFinal() {
    partie.monde.combattants[0].donnerSmashFinal();
    jeu.reprendre();
  },
  rejouer() {
    jeu.lancer(dernier.arene, dernier.regles, dernier.choix);
  },
  changer() {
    fermerPartie();
    menus.personnages(dernier.arene, dernier.regles, () => menus.menu('principal'));
  },
  quitter() {
    fermerPartie();
    menus.menu('principal');
  },
  son(nom) {
    sons.jouer(nom);
  },
  qualite() {
    rendu.changerQualite();
  },
};

function fermerPartie() {
  partie.detruire();
  partie = null;
  enPause = false;
  hud.innerHTML = '';
  rendu.effacer();
}

function mettreEnPause() {
  if (!partie || partie.monde.resultat) return;
  enPause = true;
  menus.pause(partie);
}

const navigation = new Navigation({
  surRetour: () => menus.retour(),
  surPause: () => {
    if (!partie || partie.monde.resultat) return;
    if (enPause) jeu.reprendre();
    else mettreEnPause();
  },
});
const menus = new Menus({ racine: document.querySelector('#menus'), navigation, reglages, jeu });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !enPause) mettreEnPause();
});
window.addEventListener('keydown', (e) => {
  if (e.code !== 'F2' || e.repeat) return;
  e.preventDefault();
  reglages.debug = !reglages.debug;
  sauverReglages(reglages);
});
menus.accueil();
// Pendant que l'on parcourt les menus, le dernier combat choisi se charge déjà.
if (!navigator.connection?.saveData) {
  setTimeout(() => charger(ARENES.find((a) => a.id === reglages.arene) ?? ARENES[0], reglages.personnages), 600);
}

let precedent = performance.now();
rendu.setAnimationLoop((maintenant) => {
  const dt = Math.min(Math.max((maintenant - precedent) / 1000, 0), 0.1);
  precedent = maintenant;
  virtuelle.montrer(Boolean(reglages.manetteVirtuelle && partie && !enPause && !partie.monde.resultat));
  manette.lire();
  navigation.maj(maintenant);
  chargement.maj();
  if (partie) partie.maj(enPause ? 0 : dt, rendu);
  if (!partie || enPause) {
    clavier.vider();
    manette.vider();
  }
});

// Accès pour le débogage en développement.
if (import.meta.env.DEV) window.__jeu = { get partie() { return partie; }, get monde() { return partie?.monde; } };
