// Les écrans à plusieurs. Ils se chargent à part, quand on les ouvre : le jeu en solo ne dépend d'aucun d'eux.
import './multi.css';
import { OPTIONS_REGLES, OPTIONS_SPECIALES, REGLES_ENTRAINEMENT } from '../data/regles.js';
import { sauverReglages } from '../reglages.js';
import { echapper } from '../ui/libelles.js';
import { manettes } from '../input/manettes.js';
import { Appareils } from './appareils.js';
import { Appel } from './appel.js';
import { Choix } from './choix.js';

export class Multi {
  // `tactile` : cet appareil se joue au doigt.
  constructor({ menus, navigation, reglages, clavier, virtuelle, jeu, tactile }) {
    Object.assign(this, { menus, navigation, reglages, jeu });
    this.appareils = new Appareils({ clavier, virtuelle, reglages, tactile });
    this.manches = [0, 0]; // victoires de chacun depuis que ces deux-là jouent ensemble
  }

  // Deux joueurs sur cet écran : règles, arène, combattants.
  deux(retour) {
    this.manches = [0, 0];
    this.regles(retour);
  }

  regles(retour, prefere) {
    const { menus, reglages: { duel } } = this;
    const options = [...OPTIONS_REGLES, ...(duel.speciales ? OPTIONS_SPECIALES : [])].filter((o) => !o.si || o.si(duel.regles));
    const ligne = (o) => menus.ligneChoix(o.cle, o.nom, (o.texte ?? String)(duel.regles[o.cle]));
    menus.afficher('ecran reglage regles', `${menus.entete('Règles à deux')}
      <div class="liste">${options.map(ligne).join('')}
        ${menus.ligneChoix('speciales', 'Options spéciales', duel.speciales ? 'Oui' : 'Non')}</div>
      <button class="nav gros suite" type="button">Choisir l’arène</button>${menus.pied()}`, retour, prefere ?? '.suite');
    const changer = (cle, action) => menus.choix(cle, (sens) => {
      action(sens);
      sauverReglages(this.reglages);
      this.regles(retour, `[data-cle="${cle}"]`);
    });
    for (const { cle, valeurs } of options) {
      changer(cle, (sens) => { duel.regles[cle] = valeurs[(valeurs.indexOf(duel.regles[cle]) + sens + valeurs.length) % valeurs.length]; });
    }
    changer('speciales', () => { duel.speciales = !duel.speciales; });
    menus.clic('.suite', () => {
      const finales = { ...duel.regles };
      if (!duel.speciales) for (const o of OPTIONS_SPECIALES) finales[o.cle] = REGLES_ENTRAINEMENT[o.cle];
      menus.arenes(finales, () => this.regles(retour), (arene, ici) => this.choisir(arene, finales, ici));
    });
  }

  // `duel` : ceux qui viennent de jouer ensemble gardent leur place et leur appareil.
  choisir(arene, regles, retour, duel = null) {
    return new Choix(this, { arene, regles, retour, duel });
  }

  pause(partie, prefere) {
    const { menus, jeu } = this;
    const { duel, fiches, camps } = partie;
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
      ${bouton('rejouer', 'Recommencer')}
      ${bouton('quitter', 'Quitter le combat')}</div>`, () => jeu.reprendre(), prefere ?? (absents.length ? '[data-a="manettes"]' : undefined));
    menus.clic('[data-a]', ({ dataset: { a } }) => {
      const ici = () => this.pause(partie, `[data-a="${a}"]`);
      if (a === 'commandes') menus.commandes('manette', ici);
      else if (a.startsWith('coups')) menus.coups(fiches[a.at(-1)], ici);
      else if (a === 'manettes') this.redistribuer(partie, ici);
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

  // Les résultats du solo, où l'on nomme d'abord la personne qui a gagné, avec le score depuis le premier combat.
  resultats(partie) {
    const { menus: { racine }, manches } = this;
    const { gagnant } = partie.monde.resultat;
    if (gagnant !== null) manches[gagnant] += 1;
    this.menus.resultats(partie);
    racine.classList.add('commun');
    const [titre, sousTitre] = [racine.querySelector('.bilan h2'), racine.querySelector('.bilan .de')];
    if (titre) [titre.textContent, sousTitre.textContent] = [partie.camps[gagnant].nom, partie.fiches[gagnant].nom];
    const [premier, second] = partie.camps.map(({ nom }) => echapper(nom));
    racine.querySelector('.bilan table').insertAdjacentHTML('beforebegin', `<p class="manches"><span>${premier}</span><b>${manches[0]}</b><i>–</i><b>${manches[1]}</b><span>${second}</span></p>`);
  }
}
