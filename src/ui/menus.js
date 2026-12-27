// Contenu des écrans. Chaque méthode remplit `this.racine` et indique où mène « Retour ».
import { MENUS } from '../data/modes.js';
import { ARENES } from '../data/arena.js';
import { OPTIONS_REGLES, OPTIONS_SPECIALES, REGLES_ENTRAINEMENT } from '../data/regles.js';
import { ACTIONS, ACTIONS_MANETTE, TOUCHES_RESERVEES, BOUTONS_RESERVES, attribuer, reglagesParDefaut, sauverReglages } from '../reglages.js';
import { nomTouche, nomBouton, echapper } from './libelles.js';

export class Menus {
  constructor({ racine, navigation, reglages, jeu }) {
    this.racine = racine;
    this.navigation = navigation;
    this.reglages = reglages;
    this.jeu = jeu; // { lancer, reprendre, quitter, rejouer, replacer }
    this.retour = () => {};
  }

  afficher(classe, html, retour, prefere) {
    this.racine.className = classe;
    this.racine.innerHTML = html;
    this.racine.hidden = false;
    this.retour = retour ?? (() => {});
    const bouton = this.racine.querySelector('[data-retour]');
    bouton?.addEventListener('click', () => this.retour());
    this.navigation.ouvrir(this.racine, prefere);
  }

  fermer() {
    this.racine.hidden = true;
    this.racine.innerHTML = '';
    this.navigation.ouvrir(null);
  }

  clic(selecteur, action) {
    this.racine.querySelectorAll(selecteur).forEach((e) => e.addEventListener('click', () => action(e)));
  }

  entete(titre) {
    return `<header><button class="nav retour" type="button" data-retour>◀ Retour</button><h2>${titre}</h2></header>`;
  }

  pied() {
    return '<footer><span><kbd>✕</kbd> / <kbd>Entrée</kbd> valider</span><span><kbd>○</kbd> / <kbd>Échap</kbd> retour</span><span>Stick, croix, flèches ou souris pour choisir</span></footer>';
  }

  accueil() {
    this.afficher('ecran accueil', `
      <h1><span>Battle</span><span>Même</span></h1>
      <button class="nav gros" type="button">▶ Commencer</button>
      <p class="clignote">Appuyez sur ✕, Entrée ou cliquez</p>`);
    this.clic('.gros', () => this.menu('principal'));
  }

  menu(id, prefere) {
    const menu = MENUS[id];
    const cartes = menu.elements.map((e, i) => {
      const actif = e.menu || e.action || e.ecran;
      return `<button class="nav carte-menu${actif ? '' : ' bientot'}" type="button" data-i="${i}" style="--teinte:${(i * 57 + 185) % 360}">
        <i>${e.icone}</i><strong>${e.nom}</strong><small>${e.desc}</small>${actif ? '' : '<em>Bientôt</em>'}</button>`;
    }).join('');
    const parent = id === 'principal' ? () => this.accueil() : () => this.menu('principal', `[data-i="${id === 'combat' ? 0 : 1}"]`);
    this.afficher(`ecran menu menu-${id}`, `${this.entete(menu.titre)}<div class="grille">${cartes}</div>${this.pied()}`, parent, prefere ?? '.carte-menu');
    this.clic('.carte-menu', (bouton) => {
      const e = menu.elements[bouton.dataset.i];
      const ici = () => this.menu(id, `[data-i="${bouton.dataset.i}"]`);
      if (e.menu) this.menu(e.menu);
      else if (e.ecran === 'reglages') this.commandes('manette', ici);
      else if (e.action === 'entrainement') this.arenes(REGLES_ENTRAINEMENT, ici);
      else if (e.action === 'subite') this.arenes({ ...REGLES_ENTRAINEMENT, mode: 'vies', vies: 1, degatsDepart: 300 }, ici);
      else if (e.action) this.regles(e.action === 'speciale', ici);
    });
  }

  regles(speciale, retour, prefere) {
    const regles = this.reglages.regles;
    const options = [...OPTIONS_REGLES, ...(speciale ? OPTIONS_SPECIALES : [])].filter((o) => !o.si || o.si(regles));
    this.afficher('ecran reglage', `${this.entete(speciale ? 'Règles spéciales' : 'Règles du combat')}
      <div class="liste">${options.map((o) => this.ligneChoix(o.cle, o.nom, (o.texte ?? String)(regles[o.cle]))).join('')}</div>
      <p class="info">Adversaire : <b>Mannequin</b> (2e joueur et ordinateur bientôt)</p>
      <button class="nav gros suite" type="button">Choisir l’arène ▶</button>${this.pied()}`, retour, prefere ?? '.suite');
    for (const o of options) {
      this.choix(o.cle, (sens) => {
        const n = o.valeurs.length;
        regles[o.cle] = o.valeurs[(o.valeurs.indexOf(regles[o.cle]) + sens + n) % n];
        sauverReglages(this.reglages);
        this.regles(speciale, retour, `[data-cle="${o.cle}"]`);
      });
    }
    this.clic('.suite', () => {
      // Une mêlée normale n'hérite pas des options spéciales.
      const finales = { ...regles };
      if (!speciale) for (const o of OPTIONS_SPECIALES) finales[o.cle] = REGLES_ENTRAINEMENT[o.cle];
      this.arenes(finales, () => this.regles(speciale, retour));
    });
  }

  ligneChoix(cle, nom, valeur) {
    return `<div class="nav ligne" data-cle="${cle}"><span>${nom}</span>
      <span class="choix"><b data-sens="-1">◀</b><output>${valeur}</output><b data-sens="1">▶</b></span></div>`;
  }

  choix(cle, changer) {
    const ligne = this.racine.querySelector(`[data-cle="${cle}"]`);
    ligne.changer = changer;
    ligne.addEventListener('click', (e) => changer(Number(e.target.dataset.sens ?? 1)));
  }

  arenes(regles, retour) {
    const vignette = (a) => a.plateformes.map((p) => `<rect x="${p.x - p.largeur / 2}" y="${-p.y}" width="${p.largeur}"
      height="${p.type === 'solide' ? p.epaisseur : 0.35}" fill="#${a.sol.toString(16).padStart(6, '0')}"/>`).join('');
    this.afficher('ecran arenes', `${this.entete('Choix de l’arène')}
      <div class="grille">${ARENES.map((a) => `<button class="nav carte-arene" type="button" data-id="${a.id}">
        <svg viewBox="-10 -6 20 8" style="background:#${a.ciel.toString(16).padStart(6, '0')}">${vignette(a)}</svg>
        <strong>${a.nom}</strong></button>`).join('')}</div>${this.pied()}`,
    retour, `[data-id="${this.reglages.arene}"]`);
    this.clic('.carte-arene', (bouton) => {
      this.reglages.arene = bouton.dataset.id;
      sauverReglages(this.reglages);
      this.jeu.lancer(ARENES.find((a) => a.id === bouton.dataset.id), regles);
    });
  }

  commandes(onglet, retour, prefere) {
    const r = this.reglages;
    const rouvrir = (focus, o = onglet) => this.commandes(o, retour, focus);
    const onglets = [['manette', 'Manette'], ['clavier', 'Clavier'], ['affichage', 'Jeu et debug']];
    let contenu;
    if (onglet === 'affichage') {
      contenu = `<div class="liste">
        ${this.ligneChoix('aide', 'Aide des commandes en combat', r.aide ? 'Oui' : 'Non')}
        ${this.ligneChoix('secousse', 'Secousse de caméra', ['Aucune', 'Légère', 'Normale'][[0, 0.5, 1].indexOf(r.secousse)] ?? 'Normale')}
        ${this.ligneChoix('debug', 'Mode debug des commandes (F2)', r.debug ? 'Oui' : 'Non')}
        ${this.ligneChoix('techniquesAvancees', 'Techniques avancées', r.techniquesAvancees ? 'Oui' : 'Non')}
        ${this.ligneChoix('seuilDash', 'Inclinaison pour un dash', `${Math.round(r.seuilDash * 100)} %`)}
        ${this.ligneChoix('buffer', 'Mémoire des commandes', `${r.buffer} images`)}
      </div>`;
    } else {
      const nom = onglet === 'clavier' ? nomTouche : nomBouton;
      contenu = `${onglet === 'manette' ? `<div class="liste">${this.ligneChoix('manetteVirtuelle', 'Manette virtuelle (tactile)', r.manetteVirtuelle ? 'Activée' : 'Désactivée')}</div>` : ''}<p class="info">Choisissez une action, puis appuyez sur ${onglet === 'clavier' ? 'la nouvelle touche (Échap annule)' : 'le nouveau bouton (6 secondes pour annuler)'}.</p>
        <div class="liste">${(onglet === 'clavier' ? ACTIONS : ACTIONS_MANETTE).map((a) => `<button class="nav ligne attribution" type="button" data-action="${a.id}">
          <span>${a.nom}</span><span>${r[onglet][a.id].map((v) => `<kbd>${echapper(nom(v))}</kbd>`).join(' ')}</span></button>`).join('')}
        ${onglet === 'manette' ? `
          ${this.ligneChoix('sautStick', 'Sauter en visant vers le haut', r.sautStick ? 'Oui' : 'Non')}
          ${this.ligneChoix('zoneMorte', 'Zone morte du stick', `${Math.round(r.zoneMorte * 100)} %`)}` : ''}
        </div>
        ${onglet === 'manette' ? '<p class="info">Stick gauche : se déplacer et viser. Stick droit : smash et projections. Menus : ✕ valide, ○ revient, Options met en pause.</p>' : ''}`;
    }
    this.afficher('ecran reglage commandes', `${this.entete('Réglages')}
      <nav class="onglets">${onglets.map(([id, nom]) => `<button class="nav onglet${id === onglet ? ' actif' : ''}" type="button" data-onglet="${id}">${nom}</button>`).join('')}</nav>
      ${contenu}
      <button class="nav defaut" type="button">↺ Valeurs par défaut</button>${this.pied()}`,
    retour, prefere ?? `[data-onglet="${onglet}"]`);

    this.clic('.onglet', (b) => rouvrir(undefined, b.dataset.onglet));
    this.clic('.defaut', () => {
      const d = reglagesParDefaut();
      const cles = { manette: ['manette', 'sautStick', 'zoneMorte', 'manetteVirtuelle'], clavier: ['clavier'], affichage: ['aide', 'secousse', 'debug', 'techniquesAvancees', 'seuilDash', 'buffer'] }[onglet];
      for (const cle of cles) r[cle] = d[cle];
      sauverReglages(r);
      rouvrir('.defaut');
    });
    const cycle = (cle, valeurs) => this.racine.querySelector(`[data-cle="${cle}"]`) && this.choix(cle, (sens) => {
      const i = Math.max(valeurs.indexOf(r[cle]), 0);
      r[cle] = valeurs[(i + sens + valeurs.length) % valeurs.length];
      sauverReglages(r);
      rouvrir(`[data-cle="${cle}"]`);
    });
    cycle('manetteVirtuelle', [false, true]);
    cycle('aide', [true, false]);
    cycle('secousse', [0, 0.5, 1]);
    cycle('debug', [false, true]);
    cycle('techniquesAvancees', [true, false]);
    cycle('seuilDash', [0.6, 0.7, 0.8, 0.9]);
    cycle('buffer', [3, 6, 9, 12]);
    cycle('sautStick', [false, true]);
    cycle('zoneMorte', [0.1, 0.18, 0.25, 0.35, 0.45]);
    this.clic('.attribution', (bouton) => {
      const { action } = bouton.dataset;
      bouton.lastElementChild.innerHTML = '<em class="attente">Appuyez…</em>';
      this.navigation.capturer(onglet, (valeur) => {
        const reserve = (onglet === 'clavier' ? TOUCHES_RESERVEES : BOUTONS_RESERVES).includes(valeur);
        if (valeur !== null && !reserve) {
          attribuer(r[onglet], action, valeur);
          sauverReglages(r);
        }
        rouvrir(`[data-action="${action}"]`);
      });
    });
  }

  pause(entrainement, prefere) {
    this.afficher('ecran voile', `<div class="panneau"><h2>Pause</h2>
      <button class="nav gros" type="button" data-a="reprendre">▶ Reprendre</button>
      ${entrainement ? `<button class="nav" type="button" data-a="replacer">Replacer le mannequin</button>
        ${this.ligneChoix('comportement', 'Mannequin', this.jeu.comportement())}` : ''}
      <button class="nav" type="button" data-a="commandes">Commandes et réglages</button>
      <button class="nav" type="button" data-a="rejouer">Recommencer</button>
      <button class="nav" type="button" data-a="quitter">Quitter le combat</button></div>`,
    () => this.jeu.reprendre(), prefere);
    if (entrainement) {
      this.choix('comportement', (sens) => {
        this.jeu.comportement(sens);
        this.pause(entrainement, '[data-cle="comportement"]');
      });
    }
    this.clic('[data-a]', (b) => {
      if (b.dataset.a === 'commandes') this.commandes('manette', () => this.pause(entrainement, '[data-a="commandes"]'));
      else this.jeu[b.dataset.a]();
    });
  }

  resultats(monde) {
    const { gagnant, classement } = monde.resultat;
    const lignes = classement.map((id, rang) => {
      const c = monde.combattants[id];
      return `<tr><td>${gagnant === null ? '=' : rang + 1}</td><td>${echapper(c.nom)}</td><td>${c.kos}</td><td>${c.chutes}</td></tr>`;
    }).join('');
    this.afficher('ecran voile', `<div class="panneau">
      <h2>${gagnant === null ? 'Égalité !' : `${echapper(monde.combattants[gagnant].nom)} gagne !`}</h2>
      <table><tr><th>Rang</th><th>Combattant</th><th>K.O.</th><th>Chutes</th></tr>${lignes}</table>
      <button class="nav gros" type="button" data-a="rejouer">↻ Revanche</button>
      <button class="nav" type="button" data-a="quitter">Menu principal</button></div>`,
    () => this.jeu.quitter());
    this.clic('[data-a]', (b) => this.jeu[b.dataset.a]());
  }
}
