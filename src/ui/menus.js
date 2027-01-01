// Contenu des écrans. Chaque méthode remplit `this.racine` et indique où mène « Retour ».
import { MENUS } from '../data/modes.js';
import { OPTIONS_REGLES, OPTIONS_SPECIALES, REGLES_ENTRAINEMENT } from '../data/regles.js';
import { ACTIONS, ACTIONS_MANETTE, TOUCHES_RESERVEES, BOUTONS_RESERVES, attribuer, reglagesParDefaut, sauverReglages } from '../reglages.js';
import { personnage } from '../data/personnages.js';
import { NOMBRE_TEINTES, TEINTES, couleurDe } from '../data/teintes.js';
import { portrait } from '../render/portraits.js';
import { adresse } from '../render/ressources.js';
import { choisirArene } from './arenes.js';
import { camps } from './camps.js';
import { PORTRAIT, montrerPortrait, roster } from './combattants.js';
import { listeDesCoups } from './coups.js';
import { QUALITES } from '../render/rendu.js';
import { nomTouche, icone, motBouton, stylesMontres, echapper } from './libelles.js';
import { DessinManette } from './dessin-manette.js';
import { STYLES, STYLES_MANETTE, STYLES_VIRTUELLE } from '../data/manettes.js';
import { manettes } from '../input/manettes.js';
import { Assistant, ETAPES } from '../input/assistant.js';

const DELAI_DEPART = 350; // ms : un double-clic sur un personnage ne lance pas le combat
const DELAI_RESULTATS = 700; // ms : un coup donné trop tard ne relance pas le combat
const DOUBLE_APPUI = 300; // ms : le second d’un double appui ne touche à rien sur l’écran d’après
const TEXTE = '\uFE0E'; // force le dessin en texte d'un symbole, au lieu d'un émoji
const hexa = (couleur) => `#${couleur.toString(16).padStart(6, '0')}`;

export class Menus {
  constructor({ racine, navigation, reglages, jeu }) {
    this.racine = racine;
    this.navigation = navigation;
    this.reglages = reglages;
    this.jeu = jeu; // voir src/main.js
    this.vivant = null; // ce que l'écran affiché rafraîchit à chaque image
    this.retour = () => {};
  }

  afficher(classe, html, retour, prefere) {
    // Rouvrir le même écran (une valeur vient de changer) ne rejoue pas son entrée.
    const meme = !this.racine.hidden && this.racine.dataset.ecran === classe;
    this.vivant = null;
    this.racine.dataset.ecran = classe;
    this.racine.className = `${classe}${meme ? '' : ' entre'}`;
    this.racine.innerHTML = html;
    if (!meme) this.racine.scrollTop = 0; // un nouvel écran se lit depuis le haut
    this.jeu.cadrer?.(classe.includes('accueil') ? 'accueil' : /menu|regles/.test(classe) ? 'menu' : 'fond');
    this.racine.hidden = false;
    this.retour = retour ?? (() => {});
    const bouton = this.racine.querySelector('[data-retour]');
    bouton?.addEventListener('click', () => this.retour());
    this.navigation.ouvrir(this.racine, prefere);
  }

  fermer() {
    this.retour = () => {};
    this.vivant = null;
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
    return `<footer><span>${icone(0)} / <kbd>Entrée</kbd> valider</span><span>${icone(1)} / <kbd>Échap</kbd> retour</span><span>Stick, croix, flèches ou souris pour choisir</span></footer>`;
  }

  // L'écran titre, avant les menus. Son bouton couvre tout l'écran : on touche ou on clique n'importe où. Pour les touches et
  // les boutons de manette, voir navigation.js. L'invite suit l'appareil dont on se sert (style.css).
  accueil() {
    this.afficher('ecran accueil', `
      <h1><img class="logo" src="${adresse('logo.svg')}" alt="LMAO" draggable="false"><span class="cache"> : </span><span class="devise">Legendary Meme Arena Odyssey</span></h1>
      <button class="nav demarrer" type="button"><span class="clignote">
        <span class="au-clavier">Appuyez sur une touche ou un bouton, ou cliquez</span>
        <span class="a-la-manette">Appuyez sur ${icone(0)} ou un autre bouton</span>
        <span class="au-doigt">Touchez l’écran</span></span></button>`);
    // Ni l'appui qui a mené ici, ni le second d'un double appui ne doivent compter pour l'écran suivant.
    this.navigation.ignorerAppuis(DOUBLE_APPUI);
    this.clic('.demarrer', () => {
      this.menu('principal');
      this.navigation.ignorerClics(DOUBLE_APPUI);
    });
  }

  menu(id, prefere) {
    const menu = MENUS[id];
    const cartes = menu.elements.map((e, i) => {
      const actif = e.menu || e.action || e.ecran || e.multi;
      return `<button class="nav carte-menu${actif ? '' : ' bientot'}" type="button" data-i="${i}" style="--i:${i}">
        <i>${e.icone}${TEXTE}</i><strong>${e.nom}</strong><small>${e.desc}</small>${actif ? '' : '<em>Bientôt</em>'}</button>`;
    }).join('');
    const rang = MENUS.principal.elements.findIndex((e) => e.menu === id);
    const parent = id === 'principal' ? () => this.accueil() : () => this.menu('principal', `[data-i="${rang}"]`);
    this.afficher(`ecran menu menu-${id}`, `${this.entete(menu.titre)}<div class="grille">${cartes}</div>${this.pied()}`, parent, prefere ?? '.carte-menu');
    this.clic('.carte-menu', (bouton) => {
      const e = menu.elements[bouton.dataset.i];
      const ici = () => this.menu(id, `[data-i="${bouton.dataset.i}"]`);
      if (e.menu) this.menu(e.menu);
      else if (e.multi) this.jeu.multi(e.multi, ici);
      else if (e.ecran === 'reglages') this.commandes('manette', ici);
      else if (e.action === 'entrainement') this.arenes(REGLES_ENTRAINEMENT, ici);
      else if (e.action === 'subite') this.arenes({ ...REGLES_ENTRAINEMENT, mode: 'vies', vies: 1, degatsDepart: 300 }, ici);
      else if (e.action) this.regles(e.action === 'speciale', ici);
    });
  }

  regles(speciale, retour, prefere) {
    const regles = this.reglages.regles;
    const options = [...OPTIONS_REGLES, ...(speciale ? OPTIONS_SPECIALES : [])].filter((o) => !o.si || o.si(regles));
    this.afficher('ecran reglage regles', `${this.entete(speciale ? 'Règles spéciales' : 'Règles du combat')}
      <div class="liste">${options.map((o) => this.ligneChoix(o.cle, o.nom, (o.texte ?? String)(regles[o.cle]))).join('')}
        ${this.ligneChoix('bot', 'Niveau du bot', this.jeu.niveauBot().nom)}</div>
      <p class="info">${this.jeu.niveauBot().resume}</p>
      <button class="nav gros suite" type="button">Choisir l’arène</button>${this.pied()}`, retour, prefere ?? '.suite');
    for (const o of options) {
      this.choix(o.cle, (sens) => {
        const n = o.valeurs.length;
        regles[o.cle] = o.valeurs[(o.valeurs.indexOf(regles[o.cle]) + sens + n) % n];
        sauverReglages(this.reglages);
        this.regles(speciale, retour, `[data-cle="${o.cle}"]`);
      });
    }
    this.choix('bot', (sens) => {
      this.jeu.niveauBot(sens);
      this.regles(speciale, retour, '[data-cle="bot"]');
    });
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

  // `suite(arène, retour)` : l'écran d'après.
  arenes(regles, retour, suite = (arene, ici) => this.personnages(arene, regles, ici)) {
    choisirArene(this, { retour, suite: (arene) => suite(arene, () => this.arenes(regles, retour, suite)) });
  }

  // Choix des combattants : un curseur libre porte un jeton, que l'on pose sur un personnage.
  personnages(arene, regles, retour) {
    const choix = { ...this.reglages.personnages };
    const entrainement = regles.mode === 'entrainement';
    const memoire = structuredClone(this.reglages.teintes); // la dernière teinte prise avec chaque personnage
    const teintesDe = (camp) => memoire[camp === 'adversaire' && entrainement ? 'mannequin' : camp];
    const presents = () => camps({ ...choix, teintes: { joueur: teintesDe('joueur')[choix.joueur], adversaire: teintesDe('adversaire')[choix.adversaire] } }, regles, this.reglages.bot);
    let tenu = 'joueur'; // jeton porté par le curseur ; null quand tout est posé
    let poseA = 0;

    this.afficher('ecran personnages libre', `${this.entete('Choix du combattant')}
      ${entrainement ? '' : `<div class="niveau-bot">${this.ligneChoix('bot', 'Niveau du bot', '')}</div>`}
      <div class="camps">${presents().map(({ cle, jeton }) => `<button class="nav camp camp-${cle}" type="button" data-camp="${cle}" data-muet>
        ${PORTRAIT}<span class="fiche"><span><em class="jeton jeton-${cle}">${jeton}</em> <b></b></span><strong></strong><small></small></span></button>`).join('')}</div>
      ${presents().map(({ cle }) => `<div class="teintes teintes-${cle}"><output></output>
        <div class="palette">${Array.from({ length: NOMBRE_TEINTES }, (_, n) => `<button class="nav teinte" type="button" data-camp="${cle}" data-teinte="${n}" data-muet></button>`).join('')}</div></div>`).join('')}
      ${roster()}
      <div class="place-depart"><button class="nav depart" type="button" data-depart hidden><span>Prêt à combattre</span><small>${motBouton(9)}, ou choisissez ce bouton</small></button></div>
      <footer><span>${icone(0)} poser le jeton</span><span>${icone(1)} le reprendre</span><span>${icone(4)} ${icone(5)} changer de teinte</span><span>Pour changer l’adversaire, choisissez son cadre</span></footer>`,
    () => {
      // ○ reprend d'abord le jeton, puis quitte l'écran.
      if (tenu === 'joueur') retour();
      else {
        tenu = tenu === null ? 'joueur' : null;
        maj();
      }
    }, `[data-id="${choix.joueur}"]`);

    const lancer = () => {
      const [{ teinte: joueur }, { teinte: adversaire }] = presents();
      this.reglages.personnages = choix;
      this.reglages.teintes = memoire;
      sauverReglages(this.reglages);
      this.jeu.lancer(arene, regles, { ...choix, teintes: { joueur, adversaire } });
    };
    const maj = () => {
      const [premier] = presents();
      for (const { cle: camp, nom, jeton, teinte } of presents()) {
        const pose = tenu !== camp;
        const cadre = this.racine.querySelector(`.camp-${camp}`);
        const fiche = personnage(choix[camp]);
        cadre.classList.toggle('vide', !pose);
        cadre.style.setProperty('--teinte', pose ? couleurDe(fiche, teinte) : '#5a5190');
        montrerPortrait(cadre, fiche.id, teinte);
        cadre.querySelector('b').textContent = nom;
        cadre.querySelector('strong').textContent = pose ? fiche.nom : 'À choisir';
        cadre.querySelector('small').textContent = pose ? fiche.devise : '';
        for (const c of this.racine.querySelectorAll('.case')) {
          c.querySelector(`.jeton-${camp}`)?.remove();
          if (pose && c.dataset.id === choix[camp]) c.querySelector('.jetons').insertAdjacentHTML('beforeend', `<em class="jeton jeton-${camp}">${jeton}</em>`);
        }
        const palette = this.racine.querySelector(`.teintes-${camp}`);
        palette.classList.toggle('vide', !pose);
        palette.querySelector('output').textContent = TEINTES[fiche.id][teinte].nom;
        palette.querySelectorAll('.teinte').forEach((bouton, n) => {
          const { nom: intitule, pastille: [a, b] } = TEINTES[fiche.id][n];
          bouton.hidden = !pose;
          bouton.title = intitule;
          bouton.classList.toggle('portee', n === teinte);
          bouton.classList.toggle('prise', camp !== premier.cle && choix.joueur === choix.adversaire && n === premier.teinte);
          bouton.style.background = `linear-gradient(135deg, ${hexa(a)} 50%, ${hexa(b)} 50%)`;
        });
      }
      this.racine.querySelector('.depart').hidden = tenu !== null;
      this.navigation.porter(tenu && presents().find(({ cle }) => cle === tenu).jeton, tenu);
      if (!entrainement) this.racine.querySelector('.niveau-bot output').textContent = this.jeu.niveauBot().nom;
    };
    if (!entrainement) {
      this.choix('bot', (sens) => {
        this.jeu.niveauBot(sens);
        maj();
      });
    }
    const teinter = (camp, n) => {
      if (tenu === camp) return; // son jeton n'est pas posé : on ne sait pas encore qui il sera
      teintesDe(camp)[choix[camp]] = n;
      this.jeu.son('curseur');
      maj();
    };
    this.clic('.teinte', (b) => teinter(b.dataset.camp, Number(b.dataset.teinte)));
    // L1 et R1 changent la teinte du camp que la main survole, ou celle du joueur.
    this.navigation.epaules = (sens) => {
      const camp = this.navigation.element?.dataset.camp ?? 'joueur';
      const [premier, second] = presents();
      let n = (camp === 'joueur' ? premier : second).teinte;
      do n = (n + sens + NOMBRE_TEINTES) % NOMBRE_TEINTES; while (camp !== 'joueur' && choix.joueur === choix.adversaire && n === premier.teinte);
      teinter(camp, n);
    };
    this.clic('.case', (c) => {
      // Rappuyer sur son personnage une fois tout prêt : on y va.
      if (tenu === null && c.dataset.id === choix.joueur) {
        if (performance.now() - poseA > DELAI_DEPART) lancer();
        return;
      }
      choix[tenu ?? 'joueur'] = c.dataset.id;
      const camp = tenu ?? 'joueur';
      tenu = null;
      poseA = performance.now();
      maj();
      const cadre = this.racine.querySelector(`.camp-${camp}`);
      cadre.classList.remove('choisi-maintenant');
      void cadre.offsetWidth;
      cadre.classList.add('choisi-maintenant');
      this.jeu.son('pret');
    });
    this.clic('.camp', (c) => {
      tenu = c.dataset.camp;
      this.jeu.son('valide');
      maj();
    });
    this.clic('.depart', lancer);
    maj();
  }

  coups(fiche, retour) {
    const sections = listeDesCoups(fiche, this.reglages.manette);
    this.afficher('ecran reglage coups', `${this.entete(`Coups · ${echapper(fiche.nom)}`)}
      ${sections.map(({ titre, lignes }) => `<section class="nav bloc"><h3>${titre}</h3><table>${lignes.map((l) => `<tr>
        <td>${echapper(l.commande)}</td><td>${echapper(l.nom)}</td><td>${echapper(l.degats)}</td></tr>`).join('')}</table></section>`).join('')}
      <p class="info">Dégâts en %. ${fiche.moveset.arme ? '« Pointe » : la valeur quand seul le bout de l’épée touche.' : ''}</p>${this.pied()}`, retour, '.bloc');
  }

  commandes(onglet, retour, prefere) {
    const r = this.reglages;
    const rouvrir = (focus, o = onglet) => this.commandes(o, retour, focus);
    const onglets = [['manette', 'Manette'], ['clavier', 'Clavier'], ['affichage', 'Jeu et debug']];
    let contenu;
    if (onglet === 'affichage') {
      contenu = `<div class="liste">
        ${this.ligneChoix('aide', 'Aide des commandes en combat', r.aide ? 'Oui' : 'Non')}
        ${this.ligneChoix('qualite', 'Qualité graphique', (QUALITES.find(([id]) => id === r.qualite) ?? QUALITES[0])[1])}
        ${this.ligneChoix('sons', 'Sons', ['Coupés', 'Faibles', 'Normaux'][[0, 0.5, 1].indexOf(r.sons)] ?? 'Normaux')}
        ${this.ligneChoix('secousse', 'Secousse de caméra', ['Aucune', 'Légère', 'Normale'][[0, 0.5, 1].indexOf(r.secousse)] ?? 'Normale')}
        ${this.ligneChoix('debug', 'Mode debug des commandes (F2)', r.debug ? 'Oui' : 'Non')}
        ${this.ligneChoix('techniquesAvancees', 'Techniques avancées', r.techniquesAvancees ? 'Oui' : 'Non')}
        ${this.ligneChoix('seuilDash', 'Inclinaison pour un dash', `${Math.round(r.seuilDash * 100)} %`)}
        ${this.ligneChoix('buffer', 'Mémoire des commandes', `${r.buffer} images`)}
      </div>`;
    } else {
      const nom = onglet === 'clavier' ? (code) => `<kbd>${echapper(nomTouche(code))}</kbd>` : (i) => icone(i, true);
      contenu = `${onglet === 'manette' ? `<section class="ma-manette"><div class="etat"><strong></strong><small></small>
          <button class="nav" type="button" data-a="configurer">Configurer ma manette</button>
          <button class="nav" type="button" data-a="oublier">Oublier cette configuration</button></div></section>
        <div class="liste">${this.ligneChoix('styleManette', 'Boutons affichés', STYLES[r.styleManette]?.nom ?? 'Automatique')}
          ${this.ligneChoix('manetteVirtuelle', 'Manette virtuelle (tactile)', r.manetteVirtuelle ? 'Activée' : 'Désactivée')}
          ${this.ligneChoix('styleVirtuelle', 'Disposition de la manette virtuelle', STYLES[r.styleVirtuelle]?.nom ?? 'Comme les boutons')}</div>` : ''}<p class="info">Choisissez une action, puis appuyez sur ${onglet === 'clavier' ? 'la nouvelle touche (Échap annule)' : 'le nouveau bouton (6 secondes pour annuler)'}.</p>
        <div class="liste">${(onglet === 'clavier' ? ACTIONS : ACTIONS_MANETTE).map((a) => `<button class="nav ligne attribution" type="button" data-action="${a.id}">
          <span>${a.nom}</span><span>${r[onglet][a.id].map(nom).join(' ')}</span></button>`).join('')}
        ${onglet === 'manette' ? `
          ${this.ligneChoix('sautStick', 'Sauter en visant vers le haut', r.sautStick ? 'Oui' : 'Non')}
          ${this.ligneChoix('zoneMorte', 'Zone morte du stick', `${Math.round(r.zoneMorte * 100)} %`)}` : ''}
        </div>
        ${onglet === 'manette' ? `<p class="info">Stick gauche : se déplacer et viser. Stick droit : smash et projections. Menus : ${motBouton(0)} valide, ${motBouton(1)} revient, ${motBouton(9)} met en pause.</p>` : ''}`;
    }
    this.afficher('ecran reglage commandes', `${this.entete('Réglages')}
      <nav class="onglets">${onglets.map(([id, nom]) => `<button class="nav onglet${id === onglet ? ' actif' : ''}" type="button" data-onglet="${id}">${nom}</button>`).join('')}</nav>
      ${contenu}
      <button class="nav defaut" type="button">↺ Valeurs par défaut</button>${this.pied()}`,
    retour, prefere ?? `[data-onglet="${onglet}"]`);

    if (onglet === 'manette') this.maManette(rouvrir);
    this.clic('.onglet', (b) => rouvrir(undefined, b.dataset.onglet));
    this.clic('.defaut', () => {
      const d = reglagesParDefaut();
      const cles = { manette: ['manette', 'sautStick', 'zoneMorte', 'styleManette', 'manetteVirtuelle', 'styleVirtuelle'], clavier: ['clavier'], affichage: ['aide', 'qualite', 'sons', 'secousse', 'debug', 'techniquesAvancees', 'seuilDash', 'buffer'] }[onglet];
      for (const cle of cles) r[cle] = d[cle];
      sauverReglages(r);
      this.jeu.qualite();
      this.jeu.styles();
      rouvrir('.defaut');
    });
    const cycle = (cle, valeurs, apres) => this.racine.querySelector(`[data-cle="${cle}"]`) && this.choix(cle, (sens) => {
      const i = Math.max(valeurs.indexOf(r[cle]), 0);
      r[cle] = valeurs[(i + sens + valeurs.length) % valeurs.length];
      sauverReglages(r);
      apres?.();
      rouvrir(`[data-cle="${cle}"]`);
    });
    cycle('styleManette', STYLES_MANETTE, () => this.jeu.styles());
    cycle('manetteVirtuelle', [false, true], () => this.jeu.styles());
    cycle('styleVirtuelle', STYLES_VIRTUELLE, () => this.jeu.styles());
    cycle('aide', [true, false]);
    cycle('qualite', QUALITES.map(([id]) => id), () => this.jeu.qualite());
    cycle('sons', [0, 0.5, 1]);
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

  // La manette détectée, dessinée en direct : on voit tout de suite si un bouton est mal compris.
  maManette(rouvrir) {
    const cadre = this.racine.querySelector('.ma-manette');
    const dessin = new DessinManette(cadre, stylesMontres().combat);
    const [nom, etat] = cadre.querySelectorAll('strong, small');
    const [configurer, oublier] = cadre.querySelectorAll('button');
    this.vivant = () => {
      const m = manettes.active;
      dessin.habiller(stylesMontres().combat);
      const tactile = !m && this.reglages.manetteVirtuelle;
      dessin.maj(m, tactile);
      const textes = m
        ? [m.id.replace(/\s*\((?:standard gamepad\s*)?vendor:.*$/i, '').replace(/^[0-9a-f]{2,4}-[0-9a-f]{2,4}-/i, ''),
          m.suivi.configuree ? 'Configurée par vous' : m.suivi.brute.mapping === 'standard' ? 'Reconnue' : 'Traduite par le jeu : vérifiez que chaque bouton allume le bon']
        : tactile ? [`Manette virtuelle · ${STYLES[stylesMontres().combat].nom}`, 'Elle s’affiche pendant le combat']
          : ['Aucune manette', 'Branchez-la, puis appuyez sur un de ses boutons'];
      if (nom.textContent !== textes[0]) nom.textContent = textes[0];
      if (etat.textContent !== textes[1]) etat.textContent = textes[1];
      configurer.hidden = !m;
      oublier.hidden = !m?.suivi.configuree;
    };
    this.vivant();
    configurer.addEventListener('click', () => this.assistant(() => rouvrir('[data-a="configurer"]')));
    oublier.addEventListener('click', () => {
      manettes.configurer(manettes.active.id, null);
      rouvrir('[data-a="configurer"]');
    });
  }

  // Demande chaque bouton l'un après l'autre. La manette ne commande plus les menus pendant ce temps.
  assistant(retour) {
    const { suivi, id } = manettes.active;
    const fin = () => {
      this.navigation.ecouter(true);
      retour();
    };
    this.afficher('ecran reglage assistant', `${this.entete('Ma manette')}
      <p class="demande"></p><section class="ma-manette"></section><p class="info"></p>
      <button class="nav" type="button" data-a="passer">Ma manette n’a pas ce bouton</button>`, fin, '[data-a="passer"]');
    this.navigation.ecouter(false);
    const dessin = new DessinManette(this.racine.querySelector('.ma-manette'), stylesMontres().menus);
    const demande = this.racine.querySelector('.demande');
    const info = this.racine.querySelector('.info');
    const assistant = new Assistant(suivi, performance.now());
    let numero = -1;
    const suivre = (maintenant) => {
      if (!manettes.liste.some((m) => m.suivi === suivi)) return fin(); // débranchée
      if (!assistant.etape) {
        manettes.configurer(id, assistant.plan);
        this.jeu.son('pret');
        return fin();
      }
      if (numero !== assistant.numero) {
        if (numero >= 0) this.jeu.son('curseur');
        ({ numero } = assistant);
        demande.textContent = assistant.etape.texte;
        dessin.demander(assistant.etape);
      }
      const texte = assistant.dejaVu ? 'Ce bouton a déjà été donné : essayez-en un autre.' : `${numero + 1} sur ${ETAPES.length}`;
      if (info.textContent !== texte) info.textContent = texte;
      assistant.maj(maintenant);
    };
    this.vivant = suivre;
    this.clic('[data-a="passer"]', () => assistant.etape && assistant.suivante(null, performance.now()));
    suivre(performance.now());
  }

  // Une nouvelle version est en ligne : cette page n'en trouve plus les fichiers.
  relire(retour) {
    this.afficher('ecran voile', `<div class="panneau"><h2>Mise à jour</h2>
      <p class="info">Cet écran n’a pas pu s’ouvrir. Si une nouvelle version du jeu est en ligne, il suffit de relancer la page ; sinon, vérifiez votre connexion.</p>
      <button class="nav gros" type="button" data-a="relire">Relancer le jeu</button>
      <button class="nav" type="button" data-retour>Retour</button></div>`, retour);
    this.clic('[data-a="relire"]', () => window.location.reload());
  }

  // `partie` : { entrainement, comportement, fiches }.
  pause(partie, prefere) {
    const { entrainement, comportement, fiches: [fiche] } = partie;
    const avecBot = !entrainement || comportement === 'bot';
    const { jauge, commandes } = fiche.moveset;
    const bouton = (action, texte, classe = '') => `<button class="nav${classe}" type="button" data-a="${action}">${texte}</button>`;
    this.afficher('ecran voile', `<div class="panneau"><h2>Pause</h2>
      ${bouton('reprendre', 'Reprendre', ' gros')}
      ${entrainement ? `${bouton('replacer', 'Replacer l’adversaire')}
        ${this.ligneChoix('comportement', 'Adversaire', this.jeu.comportement().nom)}` : ''}
      ${avecBot ? this.ligneChoix('bot', 'Niveau du bot', this.jeu.niveauBot().nom) : ''}
      ${entrainement && jauge ? bouton('remplirJauge', `Remplir la ${jauge.nom[0].toLowerCase()}${jauge.nom.slice(1)}`) : ''}
      ${entrainement && commandes.speciale?.final ? bouton('smashFinal', 'Donner le Smash Final') : ''}
      ${bouton('coups', 'Liste des coups')}
      ${bouton('commandes', 'Commandes et réglages')}
      ${bouton('changer', 'Changer de combattant')}
      ${bouton('rejouer', 'Recommencer')}
      ${bouton('quitter', 'Quitter le combat')}</div>`,
    () => this.jeu.reprendre(), prefere);
    if (entrainement) {
      this.choix('comportement', (sens) => {
        this.jeu.comportement(sens);
        this.pause(partie, '[data-cle="comportement"]');
      });
    }
    if (avecBot) {
      this.choix('bot', (sens) => {
        this.jeu.niveauBot(sens);
        this.pause(partie, '[data-cle="bot"]');
      });
    }
    this.clic('[data-a]', (b) => {
      const ici = () => this.pause(partie, `[data-a="${b.dataset.a}"]`);
      if (b.dataset.a === 'commandes') this.commandes('manette', ici);
      else if (b.dataset.a === 'coups') this.coups(fiche, ici);
      else this.jeu[b.dataset.a]();
    });
  }

  // Le gagnant pose dans l'arène (voir Partie.sacrer) : le bilan se range à côté de lui.
  // `boutons` : [[action, texte], …], le premier en grand. Ils mènent à `jeu`, sauf si `agir` en décide autrement. `retour` : l'action de ○.
  resultats({ monde, fiches, camps: presents, bilan }, {
    boutons = [['rejouer', 'Revanche'], ['changer', 'Changer de combattant'], ['quitter', 'Menu principal']],
    retour = boutons.at(-1)[0],
    agir = (action) => this.jeu[action](),
  } = {}) {
    const { gagnant } = monde.resultat;
    const unite = monde.regles.mode === 'pv' ? 'PV' : '%';
    const lignes = [
      ['Dégâts infligés', bilan.map((b) => Math.round(b.degats)), unite],
      ['Coup le plus fort', bilan.map((b) => Math.round(b.plusFort)), unite],
      ['Plus longue série', bilan.map((b) => b.meilleureSerie), 'coups'],
      ['K.O.', monde.combattants.map((c) => c.kos), ''],
      ['Chutes', monde.combattants.map((c) => c.chutes), ''],
    ].map(([titre, valeurs, suffixe], i) => {
      const mieux = titre === 'Chutes' ? Math.min(...valeurs) : Math.max(...valeurs);
      const partage = valeurs.every((v) => v === mieux);
      return `<tr style="--i:${i}"><th>${titre}</th>${valeurs.map((v) => `<td${v === mieux && !partage ? ' class="mieux"' : ''}>${v}${suffixe && `<small> ${suffixe}</small>`}</td>`).join('')}</tr>`;
    }).join('');
    const couleurs = fiches.map((f, i) => couleurDe(f, presents[i].teinte));
    const tetes = fiches.map((f, i) => `<td style="--teinte:${couleurs[i]}"><img src="${portrait(f.id, presents[i].teinte).tete}" alt=""><em>${presents[i].jeton}</em></td>`).join('');
    const nul = gagnant === null;
    this.afficher(`ecran resultats${nul ? ' nul' : ''}`, `<div class="bilan" style="--teinte:${nul ? '#8f94b8' : couleurs[gagnant]}">
      <p class="sacre">${nul ? 'Égalité' : 'Victoire'}</p>
      ${nul ? '' : `<h2>${echapper(fiches[gagnant].nom)}</h2><p class="de">${echapper(monde.combattants[gagnant].nom)}</p>`}
      <table><tr><th></th>${tetes}</tr>${lignes}</table>
      ${boutons.map(([action, texte], i) => `<button class="nav${i ? '' : ' gros'}" type="button" data-a="${action}">${texte}</button>`).join('\n      ')}</div>`,
    () => prudent(retour));
    const ouvert = performance.now();
    const prudent = (action) => { if (performance.now() - ouvert > DELAI_RESULTATS) agir(action); };
    this.clic('[data-a]', (b) => prudent(b.dataset.a));
  }
}
