// Point d'entrée : relie les menus, le combat en cours et les commandes.
import '@fontsource/press-start-2p';
import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/chakra-petch/700-italic.css';
import './style.css';
import { interdireZoom, suivreEcran } from './ecran.js';
import { chargerReglages, sauverReglages } from './reglages.js';
import { lireTexte } from './stockage.js';
import { Clavier } from './input/clavier.js';
import { Manette } from './input/manette.js';
import { manettes } from './input/manettes.js';
import { ManetteVirtuelle } from './input/virtuelle.js';
import { Navigation } from './ui/navigation.js';
import { Menus } from './ui/menus.js';
import { Partie } from './partie.js';
import { Rendu } from './render/rendu.js';
import { Vitrine } from './render/vitrine.js';
import { chargerArene, oublierArenes } from './render/arene.js';
import { chargerModele, oublierModeles } from './render/modele.js';
import { chargerObjet, oublierObjets } from './render/objets.js';
import { chargerEffets, oublierEffets } from './render/nuee.js';
import { brancher } from './render/ressources.js';
import { Chargement } from './ui/chargement.js';
import { ARENES } from './data/arena.js';
import { SERVEUR } from './data/serveur.js';
import { PERSONNAGES, personnage } from './data/personnages.js';
import { Sons } from './son.js';
import { COMPORTEMENTS } from './sim/mannequin.js';
import { BOTS, bot } from './data/bots.js';
import { camps } from './ui/camps.js';
import { stylesPour } from './data/manettes.js';
import { montrerStyles } from './ui/libelles.js';

const reglages = chargerReglages();
const clavier = new Clavier();
const virtuelle = new ManetteVirtuelle();
const manette = new Manette(reglages, 0, virtuelle);
const sons = new Sons(reglages);

const cadre = document.querySelector('#jeu');
suivreEcran(cadre);
const chargement = new Chargement(document.querySelector('#chargement'));
const rendu = demarrerRendu();
brancher(rendu.moteur);
const vitrine = new Vitrine(rendu);

// Sans WebGL, pas de jeu : autant le dire.
function demarrerRendu() {
  try {
    return new Rendu(cadre, reglages);
  } catch (erreur) {
    chargement.echouer('Ce navigateur ne peut pas afficher la 3D (WebGL)');
    throw erreur;
  }
}

const hud = document.querySelector('#hud');
let partie = null;
let enPause = false;
let dernier = null; // { arene, regles, choix } pour « Recommencer »
let multi = null; // les écrans à plusieurs (src/multi), lus à part quand on les ouvre : le solo n'en dépend pas
let coupure = null; // la carte graphique nous a été retirée ('enCours'), puis rendue vide ('finie') : voir `remonter`
let repos = false; // cet appareil passe surtout son temps à attendre : rien ne bouge derrière ses menus

// Modèles et textures d'une arène et de combattants : [[personnage, teinte], …]. Ce qui est déjà lu ne l'est pas deux fois.
// Un téléphone oublie d'abord tout ce qui ne sert plus.
let demande = 0;
async function charger(arene, equipe) {
  const { persos, decors, lointain } = rendu.textures;
  const modeles = {}; // { modèle: ses teintes }
  for (const [id, teinte] of equipe) (modeles[personnage(id).apparence.style] ??= []).push(teinte);
  const objets = equipe.flatMap(([id]) => personnage(id).apparence.objets ?? []);
  const alleger = () => {
    oublierArenes([arene.id]);
    oublierModeles(modeles);
    oublierObjets(objets);
  };
  const celleCi = demande += 1;
  if (rendu.leger) alleger();
  await Promise.allSettled([
    chargerEffets(),
    chargerArene(arene.id, { max: decors, lointain }),
    ...Object.entries(modeles).map(([style, teintes]) => chargerModele(style, { max: persos, teintes })),
    ...objets.map((nom) => chargerObjet(nom, { max: persos / 2 })), // toujours petits à l'écran
  ]);
  // Une lecture commencée plus tôt a pu finir entre-temps.
  if (rendu.leger && celleCi === demande) alleger();
}

// Tant qu'aucune scène n'est prête, un fond uni reste derrière les menus.
const montrerScene = (oui) => document.body.classList.toggle('scene', oui);

// Anime le fond des menus ; les fichiers du prochain combat se chargent du même coup.
async function animerMenus() {
  if (repos || navigator.connection?.saveData) return;
  const arene = ARENES.find((a) => a.id === reglages.arene) ?? ARENES[0];
  const favoris = [reglages.personnages.joueur, reglages.personnages.adversaire];
  // Le préféré du joueur, son adversaire, puis les autres ; un téléphone n'en montre que trois.
  const troupe = [...new Set([...favoris, ...PERSONNAGES.map((p) => p.id)])].slice(0, rendu.leger ? 3 : undefined);
  const premieres = (ids) => ids.map((id) => [id, 0]);
  if (!rendu.leger) {
    if (chargement.ouverture) chargement.etape(0.5);
    await charger(arene, premieres(favoris));
    if (chargement.ouverture) chargement.etape(0.9);
  }
  await charger(arene, premieres(troupe));
  if (partie || chargement.actif || repos) return;
  await vitrine.ouvrir(arene, troupe.map(personnage));
  if (!vitrine.active) return;
  montrerScene(true);
  sons.placer(arene.id, 0.45);
}

// Pause et résultats : à deux, chacun doit s'y retrouver.
const ecransDe = ({ duel }) => (duel ? multi : menus);

function chargerCombat() {
  const { arene, regles, choix } = dernier;
  return charger(arene, camps(choix, regles, reglages.bot).map(({ cle, teinte }) => [choix[cle], teinte]));
}

// Le passage vers ce combat ; une affiche ne s'y montre que s'il se fait attendre.
function annoncerCombat() {
  const { arene, regles, choix } = dernier;
  return chargement.ouvrir(arene, [personnage(choix.joueur), personnage(choix.adversaire)], camps(choix, regles, reglages.bot));
}

const jeu = {
  async lancer(arene, regles, choix) {
    if (chargement.actif) return;
    dernier = { arene, regles, choix };
    if (!partie) navigation.ouvrir(null); // le menu s'efface : il n'écoute plus
    await annoncerCombat();
    vitrine.fermer();
    if (partie) fermerPartie();
    menus.fermer();
    await chargerCombat();
    const donnees = {
      arene, regles, choix, reglages, clavier, manette, hud, sons, rendu,
      surPause: mettreEnPause,
      surFin: () => ecransDe(partie).resultats(partie),
    };
    const nouvelle = choix.creer?.(donnees) ?? new Partie(donnees); // `creer` : un combat en réseau (src/multi)
    await rendu.preparer(nouvelle.scene, nouvelle.camera.camera, nouvelle.vues);
    await chargement.fermer();
    partie = nouvelle;
    montrerScene(true);
    if (coupure === 'finie') remonter();
  },
  reprendre() {
    if (!partie.accord()) return; // en réseau, on repart quand les deux sont prêts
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
    const { arene, regles, choix: { duel } } = dernier;
    jeu.quitter(() => (duel ? multi.changer(arene, regles, duel) : menus.personnages(arene, regles, () => menus.menu('principal'))));
  },
  // `suite` : l'écran qui s'ouvre alors.
  quitter(suite = () => menus.menu('principal')) {
    fermerPartie();
    suite();
    animerMenus();
  },
  // Arrête ce qui se joue, ou se prépare encore, sans que personne ici ne l'ait demandé : un tournoi reprend son match.
  async interrompre(suite) {
    while (chargement.actif) await new Promise((fin) => { setTimeout(fin, 50); });
    if (partie) jeu.quitter(suite);
    else suite();
  },
  // Pendant un tournoi en réseau, un téléphone garde sa batterie pour les combats.
  reposer(oui) {
    repos = oui;
    if (partie || chargement.actif) return;
    vitrine.fermer();
    montrerScene(false);
    animerMenus();
  },
  son(nom) {
    sons.jouer(nom);
  },
  qualite() {
    rendu.changerQualite();
  },
  styles: suivreStyles,
  // Un écran à plusieurs, et ce qu'il lui faut. Une page restée ouverte pendant une mise à jour ne trouve plus ses fichiers :
  // on propose de la relire.
  async multi(ecran, retour, ...reste) {
    try {
      if (!multi) {
        const { Multi } = await import('./multi/multi.js');
        multi ??= new Multi({ menus, navigation, reglages, clavier, virtuelle, jeu, tactile: rendu.leger });
      }
      multi[ecran](retour, ...reste);
    } catch (erreur) {
      console.error(erreur);
      menus.relire(retour);
    }
  },
  // Les écrans simples montrent les combattants à droite ; les plus chargés, un plan large.
  cadrer(cadre) {
    vitrine.cadre = cadre;
  },
};

// Les boutons montrés suivent la manette dont on se sert, ou celle choisie dans les réglages.
function suivreStyles() {
  const auDoigt = reglages.manetteVirtuelle || document.body.dataset.entree === 'tactile';
  const styles = stylesPour(reglages, manettes.active?.id, auDoigt);
  if (montrerStyles(styles)) virtuelle.habiller(styles.virtuelle);
}

function fermerPartie() {
  partie.demonter();
  partie = null;
  enPause = false;
  hud.innerHTML = '';
  rendu.effacer();
  montrerScene(false);
}

// iOS reprend parfois la carte graphique, surtout à une application restée en arrière-plan. Le combat attend son retour.
function couper() {
  coupure = 'enCours';
  if (!enPause) mettreEnPause();
  let patience = 8; // secondes ; au-delà, relancer la page est le seul recours
  const veille = setInterval(() => {
    if (coupure !== 'enCours') clearInterval(veille);
    else if (!document.hidden && (patience -= 1) < 0) window.location.reload();
  }, 1000);
}

// Elle nous est rendue vide : on relit les images et on refait la scène. La simulation, elle, n'a pas bougé.
async function remonter() {
  coupure = 'finie';
  if (chargement.actif) return; // un combat se prépare : ce sera fait dès qu'il sera prêt
  coupure = null;
  oublierArenes();
  oublierModeles();
  oublierObjets();
  oublierEffets();
  if (!partie) {
    vitrine.fermer();
    montrerScene(false);
    animerMenus();
    return;
  }
  await annoncerCombat();
  await chargerCombat();
  if (partie) { // en réseau, l'autre a pu y mettre fin entre-temps
    partie.demonter();
    partie.monter(rendu);
    await rendu.preparer(partie.scene, partie.camera.camera, partie.vues);
  }
  await chargement.fermer();
}

function mettreEnPause() {
  if (!partie || partie.terminee) return;
  enPause = true;
  ecransDe(partie).pause(partie);
}

const navigation = new Navigation({
  surRetour: () => menus.retour(),
  surPause: () => {
    if (!partie || partie.terminee) return;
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
window.addEventListener('gamepaddisconnected', ({ gamepad: { index } }) => {
  const sienne = index === manettes.active?.index || partie?.surPlace?.some(({ appareil }) => appareil.startsWith(`${index} `));
  if (!enPause && sienne) mettreEnPause();
});
window.addEventListener('keydown', (e) => {
  if (e.code !== 'F2' || e.repeat) return;
  e.preventDefault();
  reglages.debug = !reglages.debug;
  sauverReglages(reglages);
});
interdireZoom(() => Boolean(partie && !enPause && !partie.terminee));
rendu.surveiller(couper, remonter);

// Le QR code d'une partie en Wi-Fi ouvre cette page avec son code : …/#wifi=K7PX. Renvoie vrai si l'on y va.
function suivreInvitation() {
  const [, code] = /^#wifi=(\w+)$/.exec(window.location.hash) ?? [];
  if (!code || partie || chargement.actif || !SERVEUR) return false;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  jeu.multi('rejoindre', () => menus.menu('multi'), code);
  return true;
}
window.addEventListener('hashchange', () => { if (!chargement.ouverture) suivreInvitation(); });

// Cette page servait à un tournoi en réseau quand elle s'est fermée (src/multi/memoire.js) : elle y retourne.
function aUneTache() {
  try {
    return Boolean(SERVEUR && lireTexte(sessionStorage, 'tache'));
  } catch {
    return false; // ce navigateur ne retient rien
  }
}

// L'écran d'ouverture reste jusqu'à ce que la scène de l'accueil soit prête. Il ne retient personne pour rien : attendu dans
// une partie à plusieurs, on y va tout de suite ; sur un réseau trop lent, le menu s'ouvre et le reste se charge derrière.
const PATIENCE = 15000; // ms
async function ouvrirJeu() {
  const signaler = (erreur) => console.error(erreur);
  if (/^#wifi=/.test(window.location.hash) || aUneTache()) {
    setTimeout(() => animerMenus().catch(signaler), 300); // d'ici là, un appareil de tournoi aura dit qu'il se repose
  } else await Promise.race([animerMenus().catch(signaler), new Promise((fin) => { setTimeout(fin, PATIENCE); })]);
  if (!chargement.ouverture) return; // un combat a déjà pris la place
  menus.accueil();
  chargement.fermer();
  if (!suivreInvitation() && aUneTache()) jeu.multi('reprendre', () => menus.menu('multi'));
}
ouvrirJeu();

let precedent = performance.now();
let incidents = 0;
function uneImage(maintenant) {
  const dt = Math.min(Math.max((maintenant - precedent) / 1000, 0), 0.1);
  precedent = maintenant;
  // À deux, chacun a son appareil, et toutes leurs manettes commandent la pause et les menus.
  const duel = partie?.surPlace;
  virtuelle.montrer(Boolean(partie?.auDoigt && !enPause && !partie.terminee));
  if (duel) {
    manettes.lire();
    partie.lire();
  } else manette.lire();
  suivreStyles();
  navigation.maj(maintenant, duel && manettes.liste.filter((m) => m === manettes.active || duel.some(({ appareil }) => appareil === m.suivi.cle)));
  menus.vivant?.(maintenant);
  chargement.maj();
  sons.maj();
  if (partie) partie.maj(enPause ? 0 : dt, rendu);
  else if (vitrine.active) vitrine.maj(dt);
  if (!partie || enPause) {
    clavier.vider();
    manette.vider();
  }
}
// Une erreur ne doit jamais figer le jeu : elle est signalée, et l'image suivante se dessine quand même.
rendu.setAnimationLoop((maintenant) => {
  try {
    uneImage(maintenant);
  } catch (erreur) {
    if ((incidents += 1) <= 20) console.error(erreur);
  }
});

// Accès pour le débogage en développement.
if (import.meta.env.DEV) window.__jeu = { get partie() { return partie; }, get monde() { return partie?.monde; }, vitrine, rendu, sons, lancer: (...a) => jeu.lancer(...a) };
