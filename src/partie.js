// Un combat en cours : simulation, scène 3D, sons et informations à l'écran.
import * as THREE from 'three';
import { ecran } from './ecran.js';
import { IMAGES_PAR_SECONDE, TOUCHES } from './data/config.js';
import { ANIMATIONS } from './data/animations.js';
import { personnage } from './data/personnages.js';
import { couleurDe, tenue } from './data/teintes.js';
import { bot } from './data/bots.js';
import { Bot } from './ia/bot.js';
import { Monde } from './sim/monde.js';
import { verifierMoveset } from './sim/moveset.js';
import { CommandesJoueur } from './input/commandes.js';
import { creerDecor } from './render/arene.js';
import { CameraJeu } from './render/camera.js';
import { Effets } from './render/effets.js';
import { CombattantVue } from './render/combattant.js';
import { Lumieres } from './render/lumiere.js';
import { portion, sceneDe } from './render/mouvement.js';
import { liberer } from './render/rendu.js';
import { Spheres } from './render/spheres.js';
import { TrousNoirs } from './render/trous.js';
import { Hud } from './ui/hud.js';
import { PanneauDebug } from './ui/debug.js';
import { camps } from './ui/camps.js';
import { SystemeCommandes } from './commandes/systeme.js';
import { capacitesDe } from './commandes/capacites.js';
import { PARAMETRES } from './commandes/parametres.js';
import { intentionsMannequin } from './sim/mannequin.js';

const PAS = 1 / IMAGES_PAR_SECONDE;
const DUREE_DECOMPTE = 150; // images avant « C'est parti ! »
const DUREE_FIN = 90; // images entre le dernier coup et l'écran des résultats
const RALENTI = 0.28; // vitesse du jeu pendant un ralenti
const FACE_CAMERA = -1.12; // le gagnant se montre presque de face

const entre = THREE.MathUtils.lerp;

// Ce que montrer d'un combattant sans toucher à la simulation : une copie aux valeurs remplacées.
const doublure = (c, valeurs) => Object.create(c, Object.fromEntries(Object.entries(valeurs).map(([cle, value]) => [cle, { value, writable: true }])));

export class Partie {
  // `choix` : { joueur, adversaire }, identifiants de src/data/personnages.js, et leurs `teintes` ; à deux, `duel` dit qui
  // joue et avec quoi : [{ nom, appareil, commandes }, …] (src/multi). Sans lui, le joueur affronte le bot ou le mannequin.
  constructor({ arene, regles, choix, reglages, clavier, manette, hud, sons, rendu, surPause, surFin }) {
    this.arene = arene;
    this.reglages = reglages;
    this.clavier = clavier;
    this.manette = manette;
    this.sons = sons;
    sons.placer(arene.id);
    this.surFin = surFin;
    this.fiches = this.fichesDe(choix);
    for (const { moveset } of this.fiches) verifierMoveset(moveset, moveset.animations ?? ANIMATIONS);
    this.camps = camps(choix, regles, reglages.bot);
    this.monde = new Monde(arene, this.camps.map(({ nom }, i) => ({ nom, moveset: this.fiches[i].moveset })), regles);
    this.duel = choix.duel ?? null;
    // Les commandes de chaque personne ; `null` : le bot ou le mannequin.
    this.commandes = this.duel?.map((j) => j.commandes) ?? [new CommandesJoueur(clavier, reglages, manette), null];
    this.entrainement = this.monde.regles.mode === 'entrainement';
    this.bot = new Bot(bot(reglages.bot), Math.floor(Math.random() * 1e9));

    this.camera = new CameraJeu();
    this.monter(rendu);
    this.hud = new Hud(hud, this.monde, this.fiches, this.camps, reglages, surPause);

    // Reconnaissance des commandes de chaque personne ; le mode debug montre celles de la première.
    this.systemes = this.commandes.map((commandes, i) => {
      if (!commandes) return null;
      const systeme = new SystemeCommandes(PARAMETRES, (e) => {
        if (reglages.debug) console.debug(`[commande] ${e.id} · ${e.entree} · ${e.animation} · ${e.statut}`);
      });
      systeme.capacites = capacitesDe(this.fiches[i].moveset);
      return systeme;
    });
    this.systeme = this.systemes.find(Boolean);
    this.debug = new PanneauDebug(hud);
    this.appliquerReglages();

    this.accumulateur = 0;
    this.comportement = 'immobile';
    this.image = 0;
    this.ralenti = 0; // images affichées restantes au ralenti
    this.gros = false; // plan rapproché pendant ce ralenti
    this.decompte = this.entrainement ? 0 : DUREE_DECOMPTE;
    this.apresFin = 0;
    // Pendant le décompte, chacun joue son entrée, s'il en a une.
    this.entrees = this.monde.combattants.map((c) => (c.moveset.animations?.entree ? doublure(c, { celebre: 'entree', imageEtat: 0 }) : c));
    this.scenario = null; // plan de victoire : { acteurs, temps }
    this.photo = null; // l'image est figée comme une photographie : { image, duree }
    this.bilan = this.monde.combattants.map(() => ({ degats: 0, plusFort: 0, serie: 0, degatsSerie: 0, meilleureSerie: 0 }));
    this.vider();
  }

  // Les personnages qui s'affrontent.
  fichesDe({ joueur, adversaire }) {
    return [personnage(joueur), personnage(adversaire)];
  }

  // Le combat est joué : il ne reste qu'à sacrer le gagnant.
  get terminee() {
    return Boolean(this.monde.resultat);
  }

  // Les joueurs réunis devant cet écran, chacun avec son appareil ; `null` quand une seule personne s'en sert.
  get surPlace() {
    return this.duel;
  }

  // Faut-il la manette virtuelle sur cet écran ?
  get auDoigt() {
    return this.duel ? this.duel.some(({ appareil }) => appareil === 'ecran') : this.reglages.manetteVirtuelle;
  }

  // Un nombre entier au hasard, plus petit que `n`.
  tirer(n) {
    return Math.floor(Math.random() * n);
  }

  // Après une pause, peut-on repartir tout de suite ?
  accord() {
    return true;
  }

  // Construit la scène 3D. La simulation n'en dépend pas : la scène peut être refaite en plein combat (voir `remonter` dans main.js).
  monter(rendu) {
    const scene = this.scene = new THREE.Scene();
    this.decor = creerDecor(scene, this.arene, rendu, this.fiches.length);
    this.effets = new Effets(scene, this.arene, rendu);
    this.vues = this.fiches.map((f, i) => new CombattantVue(tenue(f, this.camps[i].teinte)));
    this.vues.forEach((vue) => scene.add(...vue.objets));
    const genres = new Set(this.fiches.flatMap(({ moveset }) => Object.values(moveset.coups).filter((c) => c.tir).map((c) => c.tir.genre ?? 'trou')));
    const eclats = this.vues.map((vue) => vue.eclat);
    const sol = (x, y) => this.effets.solSous(x, y);
    if (genres.has('trou')) {
      this.trous = new TrousNoirs(eclats);
      scene.add(this.trous.objet);
    }
    if (genres.has('foudre')) {
      this.spheres = new Spheres(eclats, sol);
      scene.add(...this.spheres.objets);
    }
    if (genres.has('lumiere') || genres.has('energie')) {
      this.lumieres = new Lumieres(eclats);
      scene.add(...this.lumieres.objets);
    }
    this.vues.forEach(({ electricite, phenomenes, marecage, chambre, faune, gravitation }, i) => {
      if (electricite) electricite.sol = sol;
      const zones = () => this.monde.zones.filter((z) => z.auteur === i);
      if (phenomenes) Object.assign(phenomenes, { sol, zones });
      const tirs = () => (this.scenario ? [] : this.monde.projectiles.filter((p) => p.auteur === i));
      if (marecage) Object.assign(marecage, { sol, nuages: zones, tirs });
      if (chambre) Object.assign(chambre, { tirs });
      if (faune) Object.assign(faune, { sol, tirs });
      if (gravitation) Object.assign(gravitation, { sol, zones, tirs });
    });
  }

  appliquerReglages() {
    const { zoneMorte, seuilDash, buffer, techniquesAvancees } = this.reglages;
    for (const systeme of this.systemes) if (systeme) Object.assign(systeme.parametres, { zoneMorte, seuilDash, buffer, techniquesAvancees });
    this.bot.niveau = bot(this.reglages.bot);
    if (!this.entrainement && !this.duel) this.monde.combattants[1].nom = `Bot · ${this.bot.niveau.nom}`;
  }

  vider() {
    this.clavier.vider();
    this.manette.vider();
    for (const { manette } of this.surPlace ? this.commandes : []) manette.vider();
  }

  // À deux, chacun a sa manette : elles se lisent à chaque image affichée, comme celle du solo dans main.js.
  lire() {
    for (const { manette } of this.surPlace ? this.commandes : []) manette.lire();
  }

  // Le joueur `i` prend un autre appareil, sans quitter le combat.
  confier(i, appareil, commandes) {
    Object.assign(this.duel[i], { appareil, commandes });
    this.commandes[i] = commandes;
  }

  replacerMannequin() {
    if (!this.entrainement) return;
    this.monde.combattants[1].reinitialiser();
    this.bot.oublier();
  }

  // Ceux que l'on montre : les combattants, ou leurs doublures quand ils jouent une scène.
  get acteurs() {
    return this.scenario?.acteurs ?? (this.decompte > 0 ? this.entrees : this.monde.combattants);
  }

  // Une image de plus dans l'entrée ou la victoire de chacun, avec ses sons. `photo` : [image, durée], l'instant où tout se fige.
  jouerScenes(acteurs) {
    if (this.photo && (this.photo.image += 1) >= this.photo.duree) this.photo = null;
    if (this.photo) return;
    for (const acteur of acteurs) {
      const scene = sceneDe(acteur);
      if (!scene) continue;
      acteur.imageEtat += 1;
      if (scene.photo?.[0] === acteur.imageEtat) this.photo = { image: 0, duree: scene.photo[1] };
      for (const [image, son] of scene.sons ?? []) if (image === acteur.imageEtat) this.sonner(acteur.id, { type: 'son', son, x: acteur.x });
    }
  }

  get annonce() {
    if (this.terminee) return this.apresFin < DUREE_FIN ? 'Terminé !' : '';
    if (this.decompte > 30) return String(Math.ceil((this.decompte - 30) / 40));
    if (this.decompte > 0) return 'GO !';
    return '';
  }

  uneImage() {
    const { clavier, manette } = this;
    if (this.terminee) {
      this.conclure();
      return;
    }
    if (clavier.appuyee(this.reglages.clavier.reinitialiser) || manette.appuis.has('reinitialiser')) {
      this.replacerMannequin();
    }
    if (this.entrainement && clavier.appuyee(TOUCHES.generales.zones)) {
      this.effets.zonesVisibles = !this.effets.zonesVisibles;
    }
    if (this.decompte > 0) {
      if (this.decompte > 30 && (this.decompte - 30) % 40 === 0) this.sons.jouer('compte');
      this.decompte -= 1;
      this.jouerScenes(this.entrees);
      if (this.decompte === 30) this.sons.jouer('depart');
      this.vider();
      return;
    }
    this.combattre();
  }

  // Une image après le dernier coup : le temps de le voir, puis le sacre et les résultats.
  conclure() {
    this.apresFin += 1;
    if (this.apresFin === 1) this.sons.jouer('fin');
    if (this.apresFin === DUREE_FIN) {
      this.sacrer();
      this.surFin();
    }
    if (this.scenario) this.jouerScenes(this.scenario.acteurs);
  }

  // Une image du combat lui-même.
  combattre() {
    const { monde } = this;
    this.image += 1;
    const intentions = monde.combattants.map((moi, i, [premier, second]) => this.decider(i, moi, i ? premier : second));
    const avant = monde.combattants.map((c) => [c.pourcentage, c.pvRestants]);
    const evenements = monde.avancer(intentions);
    monde.combattants.forEach((c, i) => this.compter(c, avant[i]));
    this.vider();
    for (const evenement of evenements) this.reagir(evenement);
  }

  // Ce que veut faire le combattant `i` à cette image : ce que demande la personne qui le joue, sinon le bot ou le mannequin.
  decider(i, moi, autre) {
    const commandes = this.commandes[i];
    if (!commandes) {
      return this.entrainement && this.comportement !== 'bot'
        ? intentionsMannequin(this.comportement, moi, autre, this.image)
        : this.bot.intentions(moi, autre, this.monde);
    }
    const voulues = commandes.intentions();
    return this.systemes[i].appliquer(this.systemes[i].analyser(commandes.brut(), moi, this.arene, [autre]), voulues);
  }

  // Dégâts et enchaînements de chacun, pour l'écran des résultats.
  compter(victime, [pourcentage, pv]) {
    const recu = Math.max(victime.pourcentage - pourcentage, pv - victime.pvRestants, 0);
    const auteur = this.bilan[victime.dernierAttaquant];
    for (const b of this.bilan) if (b !== this.bilan[victime.id] && !['touche', 'tenu', 'captif', 'culbute'].includes(victime.etat)) b.serie = 0;
    if (!recu || !auteur || auteur === this.bilan[victime.id]) return;
    auteur.degats += recu;
    auteur.plusFort = Math.max(auteur.plusFort, recu);
    auteur.degatsSerie = recu + (auteur.serie ? auteur.degatsSerie : 0);
    auteur.serie += 1;
    auteur.meilleureSerie = Math.max(auteur.meilleureSerie, auteur.serie);
  }

  // Combat terminé : le gagnant prend la pose au centre de l'arène, filmé de près.
  sacrer() {
    const { gagnant } = this.monde.resultat;
    if (gagnant === null) return;
    const [sol] = this.arene.plateformes;
    const { victoires = ['victoire'] } = this.fiches[gagnant].moveset;
    const place = { x: sol.x, xPrecedent: sol.x, y: sol.y, yPrecedent: sol.y, vx: 0, vy: 0, sens: 1, sol, etat: 'repos', imageEtat: 0, action: null, arretImpact: 0, invincibilite: 0, releve: 0, roulade: null, estKO: false, celebre: victoires[this.tirer(victoires.length)], regard: FACE_CAMERA };
    this.scenario = { temps: 0, acteurs: this.monde.combattants.map((c) => doublure(c, c.id === gagnant ? place : { estKO: true, imageEtat: 0 })) };
    this.hud.sacrer();
    this.sons.jouer('victoire');
  }

  reagir(evenement) {
    const { type, id, niveau, secousse = 0, ralenti = 0 } = evenement;
    if (evenement.couche) return; // le choc s'entend quand le corps touche vraiment le sol (voir maj)
    this.effets.reagir(evenement, this.vues, this.monde.combattants);
    const { matiere, modele, dessine } = this.vues[id] ?? {};
    const arrache = type === 'coup' && niveau !== 'faible' && (modele?.blessures?.pire ?? dessine?.usure) > 0.18;
    this.sonner(id, evenement, arrache ? matiere : null);
    if (type === 'coup') this.vues[id].encaisser(evenement);
    if (type === 'armureActive') this.vues[id].flash(4);
    this.camera.secouer((type === 'ko' ? 0.6 : secousse) * this.reglages.secousse, evenement);
    if (ralenti > 0) {
      this.ralenti = Math.max(this.ralenti, ralenti);
      this.gros = type === 'coup';
    }
    if (type === 'coup' && niveau === 'ko') this.hud.eclair('or');
    const teinte = () => couleurDe(this.fiches[id], this.camps[id].teinte);
    if (type === 'contre') {
      this.hud.eclair('bleu');
      if (evenement.mot) this.hud.titre(evenement.mot, teinte());
    }
    if (type === 'ultime') {
      const { nom = '', cri } = this.monde.combattants[id].attaqueEnCours ?? {};
      this.hud.titre(cri ? `« ${cri} » ${nom}` : nom, teinte());
    }
  }

  // Son d'un évènement. Certains combattants en font un autre que les autres : un fauteuil n'a pas de pas (`bruits` du moveset).
  sonner(id, evenement, matiere) {
    const son = this.fiches[id]?.moveset.bruits?.[evenement.type];
    this.sons.evenement(son ? { ...evenement, type: 'son', son } : evenement, this.camera.centre.x, matiere);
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
    const { regles } = this.monde;
    const tempo = dt > 0 ? this.tempo(dt) : 1;
    this.camera.redimensionner(ecran.largeur, ecran.hauteur);
    this.accumulateur += dt * regles.vitesse * tempo;
    while (this.accumulateur >= PAS) {
      this.uneImage();
      this.accumulateur -= PAS;
    }
    const alpha = this.accumulateur / PAS;
    const combattants = this.acteurs;
    const cinema = combattants.some((c) => c.action?.coup.cinema);
    this.photographier(rendu, alpha);
    if (dt > 0 && !this.photo) {
      combattants.forEach((c, i) => {
        const vue = this.vues[i];
        vue.maj(c, alpha, dt * regles.vitesse * tempo);
        if (vue.heurt) this.reagir({ type: 'atterrissage', id: c.id, x: c.x, y: c.y, dur: true, secousse: Math.min(0.16, vue.heurt * 0.011) });
        if (vue.lame) this.sonner(c.id, { type: vue.lame, x: c.x });
        if (!vue.pas) return;
        this.effets.pas(c, vue.pas);
        this.sonner(c.id, { type: 'pas', x: c.x, echelle: vue.pas });
      });
      const tirs = this.scenario ? [] : this.monde.projectiles;
      for (const genre of [this.trous, this.spheres, this.lumieres]) genre?.maj(tirs, alpha, dt * regles.vitesse * tempo);
      this.effets.maj(dt * tempo, combattants, this.vues, this);
      this.decor.maj(dt * tempo, combattants, this.camera.centre.x);
      this.filmer(dt, alpha, combattants.filter((c) => !c.estKO), cinema);
    }
    this.hud.cinema(cinema);
    this.hud.maj(this.monde, this.annonce, this.bilan);
    this.hud.degager(combattants.filter((c) => !c.estKO).map((c) => this.camera.place(c)));
    if (this.duel) this.hud.suivre(combattants.map((c) => (c.estKO || this.scenario ? null : this.camera.place({ x: entre(c.xPrecedent, c.x, alpha), y: entre(c.yPrecedent, c.y, alpha) }, 2.3))));
    this.debug.maj(this.systeme, this.manette.nom, this.reglages.debug);
    rendu.render(this.scene, this.camera.camera, dt, this.vues, { trous: this.trous?.lentilles, bulles: this.lumieres?.bulles });
  }

  // La caméra suit ceux qui sont encore là, de plus près pendant une attaque ultime ; ou elle tourne autour du gagnant,
  // et s'approche si sa mise en scène le demande (`plan`).
  filmer(dt, alpha, presents, cinema) {
    if (this.scenario) {
      this.scenario.temps += dt;
      const [heros] = presents;
      const plan = sceneDe(heros)?.plan;
      const image = heros.imageEtat + alpha;
      const pres = plan?.avance ? portion(image, ...plan.avance) * (1 - portion(image, ...plan.recule)) : 0;
      this.camera.celebrer(this.arene.plateformes[0], this.scenario.temps, pres, plan);
    } else this.camera.maj(this.acteurs, this.arene, dt, presents.length && (cinema || (this.gros && this.ralenti > 0)) ? presents : null);
    this.decor.flou(THREE.MathUtils.clamp((12.5 - this.camera.distance) / 1.9, 0, 3));
  }

  // Un éclair, puis un vieux tirage que l'on garde un instant sous les yeux ; ses couleurs reviennent doucement.
  photographier(rendu, alpha) {
    if (!this.photo) {
      rendu.tirer(0, 0);
      return;
    }
    const { image, duree } = this.photo;
    const t = image + alpha;
    rendu.tirer(Math.min(1, (duree - t) / 22), 0.9 * Math.max(0, 1 - t / 13) ** 2);
  }

  demonter() {
    for (const vue of this.vues) vue.detruire();
    this.trous?.detruire();
    this.spheres?.detruire();
    this.lumieres?.detruire();
    this.effets.detruire();
    this.decor.detruire();
    liberer(this.scene);
  }
}
