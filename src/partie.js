// Un combat en cours : simulation, scène 3D, sons et informations à l'écran.
import * as THREE from 'three';
import { IMAGES_PAR_SECONDE, TOUCHES } from './data/config.js';
import { ANIMATIONS } from './data/animations.js';
import { personnage } from './data/personnages.js';
import { Monde } from './sim/monde.js';
import { verifierMoveset } from './sim/moveset.js';
import { CommandesJoueur } from './input/commandes.js';
import { creerDecor } from './render/arene.js';
import { CameraJeu } from './render/camera.js';
import { Effets } from './render/effets.js';
import { CombattantVue } from './render/combattant.js';
import { Hud } from './ui/hud.js';
import { PanneauDebug } from './ui/debug.js';
import { SystemeCommandes } from './commandes/systeme.js';
import { capacitesDe } from './commandes/capacites.js';
import { PARAMETRES } from './commandes/parametres.js';
import { intentionsMannequin } from './sim/mannequin.js';

const PAS = 1 / IMAGES_PAR_SECONDE;
const DUREE_DECOMPTE = 150; // images avant « C'est parti ! »
const DUREE_FIN = 90; // images entre le dernier coup et l'écran des résultats
const RALENTI = 0.28; // vitesse du jeu pendant un ralenti

export class Partie {
  // `choix` : { joueur, adversaire }, identifiants de src/data/personnages.js.
  constructor({ arene, regles, choix, reglages, clavier, manette, hud, sons, rendu, surPause, surFin }) {
    this.arene = arene;
    this.reglages = reglages;
    this.clavier = clavier;
    this.manette = manette;
    this.sons = sons;
    this.surFin = surFin;
    this.fiches = [personnage(choix.joueur), personnage(choix.adversaire)];
    for (const { moveset } of this.fiches) verifierMoveset(moveset, moveset.animations ?? ANIMATIONS);
    this.monde = new Monde(arene, [
      { nom: 'Joueur 1', moveset: this.fiches[0].moveset },
      { nom: 'Mannequin', moveset: this.fiches[1].moveset },
    ], regles);
    // Pour un 2e joueur : lui donner des commandes à la place de `null`.
    this.commandes = [new CommandesJoueur(clavier, reglages, manette), null];
    this.entrainement = this.monde.regles.mode === 'entrainement';

    this.scene = new THREE.Scene();
    this.decor = creerDecor(this.scene, arene, rendu, this.fiches.length);
    this.camera = new CameraJeu();
    this.effets = new Effets(this.scene, arene, rendu);
    this.vues = [this.fiches[0].apparence, this.fiches[1].apparenceCible].map((a) => new CombattantVue(a));
    this.vues.forEach((vue) => this.scene.add(...vue.objets));
    this.hud = new Hud(hud, this.monde, this.fiches, reglages, surPause);

    // Reconnaissance des commandes du joueur 1.
    this.systeme = new SystemeCommandes(PARAMETRES, (e) => {
      if (reglages.debug) console.debug(`[commande] ${e.id} · ${e.entree} · ${e.animation} · ${e.statut}`);
    });
    this.systeme.capacites = capacitesDe(this.fiches[0].moveset);
    this.debug = new PanneauDebug(hud);
    this.appliquerReglages();

    this.accumulateur = 0;
    this.comportement = 'immobile';
    this.image = 0;
    this.ralenti = 0; // images affichées restantes au ralenti
    this.gros = false; // plan rapproché pendant ce ralenti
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
    for (const evenement of evenements) this.reagir(evenement);
  }

  reagir(evenement) {
    const { type, id, niveau, secousse = 0, ralenti = 0 } = evenement;
    this.effets.reagir(evenement, this.vues, this.monde.combattants);
    this.sons.evenement(evenement);
    if (type === 'coup') this.vues[id].encaisser(evenement);
    if (type === 'armureActive') this.vues[id].flash(4);
    this.camera.secouer((type === 'ko' ? 0.6 : secousse) * this.reglages.secousse);
    if (ralenti > 0) {
      this.ralenti = Math.max(this.ralenti, ralenti);
      this.gros = type === 'coup';
    }
    if (type === 'coup' && niveau === 'ko') this.hud.eclair('or');
    if (type === 'contre') this.hud.eclair('bleu');
    if (type === 'ultime') this.hud.titre(this.monde.combattants[id].attaqueEnCours.nom);
  }

  // Vitesse du jeu à cet instant : ralentie après un coup décisif, puis retour en douceur.
  tempo(dt) {
    if (this.ralenti <= 0) return 1;
    const reste = this.ralenti;
    this.ralenti -= dt * IMAGES_PAR_SECONDE;
    return reste > 12 ? RALENTI : 1 - (1 - RALENTI) * (reste / 12);
  }

  // `dt` en secondes réelles ; 0 quand le jeu est en pause.
  maj(dt, rendu) {
    const { combattants, regles } = this.monde;
    const tempo = dt > 0 ? this.tempo(dt) : 1;
    this.camera.redimensionner(window.innerWidth, window.innerHeight);
    this.accumulateur += dt * regles.vitesse * tempo;
    while (this.accumulateur >= PAS) {
      this.uneImage();
      this.accumulateur -= PAS;
    }
    const alpha = this.accumulateur / PAS;
    const cinema = combattants.some((c) => c.action?.coup.cinema);
    if (dt > 0) {
      combattants.forEach((c, i) => this.vues[i].maj(c, alpha, dt * regles.vitesse * tempo));
      this.effets.maj(dt * tempo, combattants, this.vues);
      this.decor.maj(dt * tempo, combattants);
      const gros = cinema || (this.gros && this.ralenti > 0) ? combattants.filter((c) => !c.estKO) : null;
      this.camera.maj(combattants, this.arene.limites, dt, gros?.length ? gros : null);
      this.decor.flou(THREE.MathUtils.clamp((17 - this.camera.distance) / 3, 0, 3));
    }
    this.hud.cinema(cinema);
    this.hud.maj(this.monde, this.annonce);
    this.debug.maj(this.systeme, this.manette.nom, this.reglages.debug);
    rendu.render(this.scene, this.camera.camera, dt);
  }

  detruire() {
    for (const vue of this.vues) vue.detruire();
    this.effets.detruire();
    this.decor.detruire();
    this.scene.traverse((o) => {
      if (!o.userData.partage && !o.isSkinnedMesh) {
        o.geometry?.dispose();
        o.material?.dispose();
      }
      o.shadow?.dispose();
    });
  }
}
