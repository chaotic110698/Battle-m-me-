// Les écrans à plusieurs. Ils se chargent à part, quand on les ouvre : le jeu en solo ne dépend d'aucun d'eux.
import './multi.css';
import { OPTIONS_REGLES, OPTIONS_SPECIALES, REGLES_ENTRAINEMENT } from '../data/regles.js';
import { sauverReglages } from '../reglages.js';
import { echapper } from '../ui/libelles.js';
import { manettes } from '../input/manettes.js';
import { Appareils } from './appareils.js';
import { Appel } from './appel.js';
import { Choix } from './choix.js';
import { TACHE, ecrire, lire } from './memoire.js';
import { Organisateur } from './organisateur.js';
import { salonDe } from './recu.js';
import { Renfort } from './renfort.js';
import { Tournois } from './tournois.js';
import { Wifi } from './wifi.js';

export class Multi {
  // `tactile` : cet appareil se joue au doigt.
  constructor({ menus, navigation, reglages, clavier, virtuelle, jeu, tactile }) {
    Object.assign(this, { menus, navigation, reglages, jeu });
    this.appareils = new Appareils({ clavier, virtuelle, reglages, tactile });
    this.manches = [0, 0]; // victoires de chacun depuis que ces deux-là jouent ensemble
    // Ce qui décide de la suite d'un combat : la feuille d'un match de tournoi (feuille.js, a-distance.js) ou une partie en
    // Wi-Fi (wifi.js). `null` : deux joueurs sur cet écran, sans autre enjeu.
    this.feuille = null;
    this.tournois = new Tournois(this);
    this.reseau = new Wifi(this);
    this.organisateur = new Organisateur(this);
    this.renfort = new Renfort(this);
  }

  // Chacun son écran. Pendant ces combats, `partie.rencontre` relie les deux appareils.
  wifi(retour) {
    this.reseau.ouvrir(retour);
  }

  // Le même, quand un QR code a donné le `code` de la partie. Un appareil prêté quitte alors son tournoi ; celui qui en gère
  // un n'en part pas ainsi.
  rejoindre(retour, code) {
    if (this.organisateur.regie) return;
    this.renfort.laisser();
    ecrire(TACHE, null, 'sessionStorage');
    this.reseau.rejoindre(retour, code);
  }

  // Un tournoi sur cet appareil. Pendant ses matchs, `duel` porte des pseudos.
  tournoi(retour) {
    this.tournois.ouvrir(retour);
  }

  // Un tournoi que cet appareil distribue à d'autres.
  distribuer(retour) {
    this.organisateur.ouvrir(retour);
  }

  // La page s'est relue en plein tournoi en réseau : cet appareil y reprend son rôle. La tâche n'est notée de nouveau qu'une
  // fois l'écran ouvert : si c'est lui qui a fait fermer la page, cela ne recommencera pas sans fin.
  reprendre(retour) {
    const tache = lire(TACHE, 'sessionStorage');
    ecrire(TACHE, null, 'sessionStorage');
    if (tache?.regie) this.organisateur.reprendre(retour);
    else if (typeof tache?.cle === 'string' && salonDe(tache.salon)) this.renfort.entrer(tache, retour);
  }

  // Deux joueurs sur cet écran : règles, arène, combattants.
  deux(retour) {
    this.feuille = null;
    this.manches = [0, 0];
    this.regles(retour);
  }

  // Les règles choisies pour les combats à deux.
  reglesDuel() {
    const { regles, speciales } = this.reglages.duel;
    return speciales ? { ...regles } : { ...regles, ...Object.fromEntries(OPTIONS_SPECIALES.map(({ cle }) => [cle, REGLES_ENTRAINEMENT[cle]])) };
  }

  // Des règles en deux mots : « 3 vies », « Chrono 2:00 »…
  resumeRegles(regles = this.reglages.duel.regles) {
    const texte = (cle) => { const o = OPTIONS_REGLES.find((x) => x.cle === cle); return (o.texte ?? String)(regles[cle]); };
    if (regles.mode === 'temps') return `${texte('mode')} ${texte('duree')}`;
    return `${regles.mode === 'vies' ? `${regles.vies} vie${regles.vies > 1 ? 's' : ''}` : `${regles.pv} PV`}${regles.limiteTemps ? ` · ${texte('duree')}` : ''}`;
  }

  // `suite` : ce que fait le bouton du bas ; sans elle, on choisit l'arène puis les combattants.
  regles(retour, { titre = 'Règles à deux', bouton = 'Choisir l’arène', suite = null, prefere = '.suite' } = {}) {
    const { menus, reglages: { duel } } = this;
    const options = [...OPTIONS_REGLES, ...(duel.speciales ? OPTIONS_SPECIALES : [])].filter((o) => !o.si || o.si(duel.regles));
    const ligne = (o) => menus.ligneChoix(o.cle, o.nom, (o.texte ?? String)(duel.regles[o.cle]));
    menus.afficher('ecran reglage regles', `${menus.entete(titre)}
      <div class="liste">${options.map(ligne).join('')}
        ${menus.ligneChoix('speciales', 'Options spéciales', duel.speciales ? 'Oui' : 'Non')}</div>
      <button class="nav gros suite" type="button">${bouton}</button>${menus.pied()}`, retour, prefere);
    const changer = (cle, action) => menus.choix(cle, (sens) => {
      action(sens);
      sauverReglages(this.reglages);
      this.regles(retour, { titre, bouton, suite, prefere: `[data-cle="${cle}"]` });
    });
    for (const { cle, valeurs } of options) {
      changer(cle, (sens) => { duel.regles[cle] = valeurs[(valeurs.indexOf(duel.regles[cle]) + sens + valeurs.length) % valeurs.length]; });
    }
    changer('speciales', () => { duel.speciales = !duel.speciales; });
    menus.clic('.suite', suite ?? (() => {
      const regles = this.reglesDuel();
      menus.arenes(regles, () => this.regles(retour), (arene, ici) => this.choisir(arene, regles, ici));
    }));
  }

  // `duel` : ceux qui viennent de jouer ensemble gardent leur place et leur appareil. `reste` : voir choix.js.
  choisir(arene, regles, retour, duel = null, reste = {}) {
    return new Choix(this, { arene, regles, retour, duel, ...reste });
  }

  // Après un combat : les mêmes joueurs, dans la même arène.
  changer(arene, regles, duel) {
    if (this.feuille) this.feuille.installer(duel.map((j) => j.appareil));
    else this.choisir(arene, regles, () => this.menus.menu('multi'), duel);
  }

  pause(partie, prefere) {
    if (partie.rencontre) return void this.feuille.pause(partie);
    const { menus, jeu } = this;
    const { duel, fiches, camps } = partie;
    const enTournoi = Boolean(duel[0].pseudo);
    const chercher = () => duel.filter(({ appareil }) => !this.appareils.present(appareil));
    manettes.lire(); // l'une d'elles vient peut-être de se débrancher
    const absents = chercher();
    const bouton = (action, texte, classe = '') => `<button class="nav${classe}" type="button" data-a="${action}">${texte}</button>`;
    menus.afficher('ecran voile commun', `<div class="panneau"><h2>Pause</h2>
      ${absents.map(({ nom }) => `<p class="info absence">La manette de ${echapper(nom)} s’est débranchée : rebranchez-la, ou choisissez « Changer de manettes ».</p>`).join('')}
      ${bouton('reprendre', 'Reprendre', ' gros')}
      ${fiches.map((f, i) => bouton(`coups${i}`, `Coups de ${echapper(camps[i].nom)}`)).join('')}
      ${bouton('manettes', 'Changer de manettes')}
      ${bouton('commandes', 'Commandes et réglages')}
      ${bouton('changer', 'Changer de combattants')}
      ${bouton('rejouer', enTournoi ? 'Recommencer la manche' : 'Recommencer')}
      ${bouton('quitter', enTournoi ? 'Reporter ce match' : 'Quitter le combat')}</div>`, () => jeu.reprendre(), prefere ?? (absents.length ? '[data-a="manettes"]' : undefined));
    menus.clic('[data-a]', ({ dataset: { a } }) => {
      const ici = () => this.pause(partie, `[data-a="${a}"]`);
      if (a === 'commandes') menus.commandes('manette', ici);
      else if (a.startsWith('coups')) menus.coups(fiches[a.at(-1)], ici);
      else if (a === 'manettes') this.redistribuer(partie, ici);
      else if (a === 'quitter' && enTournoi) jeu.quitter(() => this.feuille.sortir());
      else jeu[a]();
    });
    // Une manette part ou revient : l'écran le dit aussitôt.
    menus.vivant = () => { if (chercher().length !== absents.length) this.pause(partie); };
  }

  // En plein combat, chacun reprend un appareil : une manette s'est déchargée, ou on veut changer.
  redistribuer(partie, retour) {
    const { appareils } = this;
    return new Appel(this, {
      titre: 'À vos manettes', noms: partie.duel.map((j) => j.nom), proposes: partie.duel.map((j) => j.appareil), retour,
      suite: (choisis) => {
        choisis.forEach((cle, i) => partie.confier(i, cle, appareils.commandes(cle)));
        retour();
      },
    });
  }

  resultats(partie) {
    if (this.feuille) this.feuille.resultats(partie);
    else {
      const { gagnant } = partie.monde.resultat;
      if (gagnant !== null) this.manches[gagnant] += 1;
      this.bilan(partie, { manches: this.manches });
    }
  }

  // Les résultats du solo, où l'on nomme d'abord la personne qui a gagné, avec le score depuis le premier combat.
  // `titre` : celui du match, dans un tournoi. `reste` : les boutons, voir ui/menus.js.
  bilan(partie, { manches, titre: match, ...reste }) {
    const { menus, menus: { racine } } = this;
    const { gagnant } = partie.monde.resultat;
    menus.resultats(partie, reste);
    racine.classList.add('commun');
    if (match) racine.querySelector('.bilan').insertAdjacentHTML('afterbegin', `<p class="nom-match">${match}</p>`);
    const [titre, sousTitre] = [racine.querySelector('.bilan h2'), racine.querySelector('.bilan .de')];
    if (titre) [titre.textContent, sousTitre.textContent] = [partie.camps[gagnant].nom, partie.fiches[gagnant].nom];
    const [premier, second] = partie.camps.map(({ nom }) => echapper(nom));
    racine.querySelector('.bilan table').insertAdjacentHTML('beforebegin', `<p class="manches"><span>${premier}</span><b>${manches[0]}</b><i>–</i><b>${manches[1]}</b><span>${second}</span></p>`);
  }
}
