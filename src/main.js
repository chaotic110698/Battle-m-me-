// Point d'entrée : relie les menus, le combat en cours et les commandes.
import '@fontsource/press-start-2p';
import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/chakra-petch/700-italic.css';
import './style.css';
import { chargerReglages, sauverReglages } from './reglages.js';
import { Clavier } from './input/clavier.js';
import { Manette } from './input/manette.js';
import { manettes } from './input/manettes.js';
import { ManetteVirtuelle } from './input/virtuelle.js';
import { Navigation } from './ui/navigation.js';
import { Menus } from './ui/menus.js';
import { Partie } from './partie.js';
import { Rendu } from './render/rendu.js';
import { Vitrine } from './render/vitrine.js';
import { chargerArene } from './render/arene.js';
import { chargerModele } from './render/modele.js';
import { chargerObjet } from './render/objets.js';
import { chargerEffets } from './render/nuee.js';
import { Chargement } from './ui/chargement.js';
import { ARENES } from './data/arena.js';
import { PERSONNAGES, personnage } from './data/personnages.js';
import { Sons } from './son.js';
import { COMPORTEMENTS } from './sim/mannequin.js';
import { BOTS, bot } from './data/bots.js';
import { camps } from './ui/camps.js';

const reglages = chargerReglages();
const clavier = new Clavier();
const virtuelle = new ManetteVirtuelle();
const manette = new Manette(reglages, 0, virtuelle);
const sons = new Sons(reglages);

const rendu = new Rendu(document.querySelector('#jeu'), reglages);
const vitrine = new Vitrine(rendu);
const chargement = new Chargement(document.querySelector('#chargement'));

const hud = document.querySelector('#hud');
let partie = null;
let enPause = false;
let dernier = null; // { arene, regles, choix } pour « Recommencer »

// Modèles et textures d'une arène et de combattants ; ce qui est déjà lu ne l'est pas deux fois.
function charger(arene, ids) {
  const { persos, decors } = rendu.niveau.textures;
  return Promise.allSettled([
    chargerEffets(),
    chargerArene(arene.id, { max: decors }),
    ...ids.map((id) => chargerModele(personnage(id).apparence.style, { max: persos })),
    ...ids.flatMap((id) => personnage(id).apparence.objets ?? []).map((nom) => chargerObjet(nom, { max: persos })),
  ]);
}

// Tant qu'aucune scène n'est prête, une image fixe reste derrière les menus.
const montrerScene = (oui) => document.body.classList.toggle('scene', oui);

// Anime le fond des menus ; les fichiers du prochain combat se chargent du même coup.
async function animerMenus() {
  if (navigator.connection?.saveData) return;
  const arene = ARENES.find((a) => a.id === reglages.arene) ?? ARENES[0];
  const { joueur, adversaire } = reglages.personnages;
  await charger(arene, [joueur, adversaire]);
  await charger(arene, PERSONNAGES.map((p) => p.id));
  if (partie || chargement.actif) return;
  await vitrine.ouvrir(arene, joueur);
  if (!vitrine.active) return;
  montrerScene(true);
  sons.placer(arene.id, 0.45);
}

const jeu = {
  async lancer(arene, regles, choix) {
    if (chargement.actif) return;
    const revanche = Boolean(partie);
    vitrine.fermer();
    dernier = { arene, regles, choix };
    if (revanche) await chargement.voiler();
    else chargement.ouvrir(arene, [personnage(choix.joueur), personnage(choix.adversaire)], camps(choix, regles, reglages.bot));
    if (partie) fermerPartie();
    menus.fermer();
    await charger(arene, [choix.joueur, choix.adversaire]);
    const nouvelle = new Partie({
      arene, regles, choix, reglages, clavier, manette, hud, sons, rendu,
      surPause: mettreEnPause,
      surFin: () => menus.resultats(partie),
    });
    await rendu.preparer(nouvelle.scene, nouvelle.camera.camera, nouvelle.vues);
    await chargement.fermer();
    partie = nouvelle;
    montrerScene(true);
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
    return suivant;
  },
  // Niveau du bot ; en plein combat, il change tout de suite.
  niveauBot(sens = 0) {
    const i = BOTS.indexOf(bot(reglages.bot));
    const suivant = BOTS[(i + sens + BOTS.length) % BOTS.length];
    if (sens) {
      reglages.bot = suivant.id;
      sauverReglages(reglages);
      partie?.appliquerReglages();
    }
    return suivant;
  },
  remplirJauge() {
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
    animerMenus();
  },
  quitter() {
    fermerPartie();
    menus.menu('principal');
    animerMenus();
  },
  son(nom) {
    sons.jouer(nom);
  },
  qualite() {
    rendu.changerQualite();
  },
  // Les écrans simples montrent les combattants à droite ; les plus chargés, un plan large.
  cadrer(cadre) {
    vitrine.cadre = cadre;
  },
};

function fermerPartie() {
  partie.detruire();
  partie = null;
  enPause = false;
  hud.innerHTML = '';
  rendu.effacer();
  montrerScene(false);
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
  son: jeu.son,
});
const menus = new Menus({ racine: document.querySelector('#menus'), navigation, reglages, jeu });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !enPause) mettreEnPause();
});
// Manette débranchée ou déchargée en plein combat : on ne laisse pas le joueur sans défense.
window.addEventListener('gamepaddisconnected', (e) => {
  if (!enPause && e.gamepad.index === manettes.active?.index) mettreEnPause();
});
window.addEventListener('keydown', (e) => {
  if (e.code !== 'F2' || e.repeat) return;
  e.preventDefault();
  reglages.debug = !reglages.debug;
  sauverReglages(reglages);
});
menus.accueil();
setTimeout(animerMenus, 300);

let precedent = performance.now();
rendu.setAnimationLoop((maintenant) => {
  const dt = Math.min(Math.max((maintenant - precedent) / 1000, 0), 0.1);
  precedent = maintenant;
  virtuelle.montrer(Boolean(reglages.manetteVirtuelle && partie && !enPause && !partie.monde.resultat));
  manette.lire();
  navigation.maj(maintenant);
  menus.vivant?.(maintenant);
  chargement.maj();
  sons.maj();
  if (partie) partie.maj(enPause ? 0 : dt, rendu);
  else if (vitrine.active) vitrine.maj(dt);
  if (!partie || enPause) {
    clavier.vider();
    manette.vider();
  }
});

// Accès pour le débogage en développement.
if (import.meta.env.DEV) window.__jeu = { get partie() { return partie; }, get monde() { return partie?.monde; }, vitrine, rendu, sons };
