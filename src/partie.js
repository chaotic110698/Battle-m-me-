// Un combat en cours : simulation, scène 3D et informations à l'écran.
import * as THREE from 'three';
import { IMAGES_PAR_SECONDE, TOUCHES } from './data/config.js';
import { MOVESET_BASE } from './data/movesets/base.js';
import { ANIMATIONS } from './data/animations.js';
import { Monde } from './sim/monde.js';
import { verifierMoveset } from './sim/moveset.js';
import { CommandesJoueur } from './input/commandes.js';
import { creerDecor } from './render/arene.js';
import { CameraJeu } from './render/camera.js';
import { Effets } from './render/effets.js';
import { StickmanVue } from './render/stickman.js';
import { Hud } from './ui/hud.js';
import { PanneauDebug } from './ui/debug.js';
import { SystemeCommandes } from './commandes/systeme.js';
import { PARAMETRES } from './commandes/parametres.js';
import { intentionsMannequin } from './sim/mannequin.js';

const moveset = verifierMoveset(MOVESET_BASE, ANIMATIONS);
const PAS = 1 / IMAGES_PAR_SECONDE;
const DUREE_DECOMPTE = 150; // images avant « C'est parti ! »
const DUREE_FIN = 90; // images entre le dernier coup et l'écran des résultats

const APPARENCES = [
  { couleur: 0xff8a3d, accent: 0x2de2e6 },
  { couleur: 0xc9b89a, accent: 0xd94f4f, cible: true },
];

export class Partie {
  constructor({ arene, regles, reglages, clavier, manette, hud, surPause, surFin }) {
    this.arene = arene;
    this.reglages = reglages;
    this.clavier = clavier;
    this.manette = manette;
    this.surFin = surFin;
    this.monde = new Monde(arene, [{ nom: 'Joueur 1', moveset }, { nom: 'Mannequin', moveset }], regles);
    // Pour un 2e joueur : lui donner des commandes à la place de `null`.
    this.commandes = [new CommandesJoueur(clavier, reglages, manette), null];
    this.entrainement = this.monde.regles.mode === 'entrainement';

    this.scene = new THREE.Scene();
    this.decor = creerDecor(this.scene, arene);
    this.camera = new CameraJeu();
    this.effets = new Effets(this.scene);
    this.vues = APPARENCES.map((a) => new StickmanVue(a));
    this.vues.forEach((vue) => this.scene.add(vue.objet));
    this.hud = new Hud(hud, this.monde, reglages, surPause);

    // Reconnaissance des commandes du joueur 1.
    this.systeme = new SystemeCommandes(PARAMETRES, (e) => {
      if (reglages.debug) console.debug(`[commande] ${e.id} · ${e.entree} · ${e.animation} · ${e.statut}`);
    });
    this.debug = new PanneauDebug(hud);
    this.appliquerReglages();

    this.accumulateur = 0;
    this.comportement = 'immobile';
    this.image = 0;
    this.decompte = this.entrainement ? 0 : DUREE_DECOMPTE;
    this.apresFin = 0;
    this.vider();
  }

  appliquerReglages() {
    const { zoneMorte, seuilDash, buffer, techniquesAvancees } = this.reglages;
    Object.assign(this.systeme.parametres, { zoneMorte, seuilDash, buffer, techniquesAvancees });
  }

  vider() {
    this.clavier.vider();
    this.manette.vider();
  }

  replacerMannequin() {
    if (this.entrainement) this.monde.combattants[1].reinitialiser();
  }

  get annonce() {
    if (this.monde.resultat) return this.apresFin < DUREE_FIN ? 'Terminé !' : '';
    if (this.decompte > 30) return String(Math.ceil((this.decompte - 30) / 40));
    if (this.decompte > 0) return 'GO !';
    return '';
  }

  uneImage() {
    const { monde, clavier, manette } = this;
    if (monde.resultat) {
      this.apresFin += 1;
      if (this.apresFin === DUREE_FIN) this.surFin();
      return;
    }
    if (clavier.appuyee(this.reglages.clavier.reinitialiser) || manette.appuis.has('reinitialiser')) {
      this.replacerMannequin();
    }
    if (this.entrainement && clavier.appuyee(TOUCHES.generales.zones)) {
      this.effets.zonesVisibles = !this.effets.zonesVisibles;
    }
    if (this.decompte > 0) {
      this.decompte -= 1;
      this.vider();
      return;
    }

    this.image += 1;
    const [joueur, mannequin] = monde.combattants;
    const intentions = this.commandes.map((c) => c?.intentions());
    const reconnues = this.systeme.analyser(this.commandes[0].brut(), joueur, this.arene, [mannequin]);
    this.systeme.appliquer(reconnues, intentions[0]);
    if (this.entrainement) intentions[1] = intentionsMannequin(this.comportement, mannequin, joueur, this.image);
    const evenements = monde.avancer(intentions);
    this.vider();
    for (const evenement of evenements) {
      this.effets.reagir(evenement);
      if (evenement.type === 'coup' || evenement.type === 'bouclier' || evenement.type === 'brisure') {
        if (evenement.type === 'coup') this.vues[evenement.id].flash();
        this.camera.secouer(evenement.secousse * this.reglages.secousse);
      } else if (evenement.type === 'ko') {
        this.camera.secouer(0.6 * this.reglages.secousse);
      }
    }
  }

  // `dt` en secondes réelles ; 0 quand le jeu est en pause.
  maj(dt, rendu) {
    this.camera.redimensionner(window.innerWidth, window.innerHeight);
    this.accumulateur += dt * this.monde.regles.vitesse;
    while (this.accumulateur >= PAS) {
      this.uneImage();
      this.accumulateur -= PAS;
    }
    const alpha = this.accumulateur / PAS;
    if (dt > 0) {
      this.monde.combattants.forEach((c, i) => this.vues[i].maj(c, alpha, dt * this.monde.regles.vitesse));
      this.effets.maj(dt, this.monde.combattants);
      this.decor.maj(dt);
      this.camera.maj(this.monde.combattants, this.arene.limites, dt);
    }
    this.hud.maj(this.monde, this.annonce);
    this.debug.maj(this.systeme, this.manette.nom, this.reglages.debug);
    rendu.render(this.scene, this.camera.camera);
  }

  detruire() {
    this.scene.background?.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
      o.shadow?.dispose();
    });
  }
}
