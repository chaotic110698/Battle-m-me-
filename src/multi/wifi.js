// Le Wi-Fi : deux appareils, chacun son écran. L'un crée la partie et montre un code ; l'autre le tape, ou photographie le
// QR code. Ensuite, tous les deux avancent ensemble : ces écrans suivent la rencontre (rencontre.js).
import './wifi.css';
import { SERVEUR } from '../data/serveur.js';
import { echapper } from '../ui/libelles.js';
import { ChoixReseau } from './choix-reseau.js';
import { CODE } from './code.js';
import { garderEveille, laisserDormir } from './eveil.js';
import { ecrire, lire } from './memoire.js';
import { PartieReseau } from './partie-reseau.js';
import { joli } from './pseudos.js';
import { qr } from './qr.js';
import { Rencontre } from './rencontre.js';
import { Saisie } from './saisie.js';

const CLE = 'battle-meme-mon-pseudo';
const TEXTE = '\uFE0E'; // force le dessin en texte d'un symbole, au lieu d'un émoji
const SILENCE = 4000; // ms sans rien entendre de l'autre pendant une pause : on le dit
const PATIENCE = 20000; // ms pour faire connaissance avec l'hôte
const HOQUET = 100; // ms : au-delà, entre deux images, c'est cette page qui était figée

const REFUS = {
  code: 'Ce code n’est pas le bon, ou il vient de changer.',
  complet: 'Quelqu’un est déjà dans cette partie.',
  ferme: 'Cette partie n’est plus ouverte.',
  muet: 'L’autre appareil ne répond pas. Vérifiez que son écran est allumé et montre bien le code.',
  patience: 'Trop de codes faux : attendez une minute avant de réessayer.',
  plein: 'Trop de parties sont ouvertes en ce moment. Réessayez dans quelques minutes.',
  injoignable: 'Impossible de joindre le serveur. Vérifiez que cet appareil a bien internet.',
  version: 'Les deux appareils n’ont pas la même version du jeu. Relancez-le sur chacun, puis recommencez.',
};

const bouton = (action, texte, classe = '') => `<button class="nav${classe}" type="button" data-a="${action}">${texte}</button>`;

export class Wifi {
  constructor(multi) {
    const { menus, navigation, jeu, reglages } = multi;
    Object.assign(this, { multi, menus, navigation, jeu, reglages });
    this.rencontre = null;
    this.vue = null; // ce que l'écran affiché fait quand la rencontre change (voir `suivre`)
    this.enCharge = false; // un combat se prépare
    this.manches = [0, 0];
    this.sortie = () => menus.menu('multi');
    // La page se ferme : l'autre le sait tout de suite.
    window.addEventListener('pagehide', () => this.rencontre?.quitter());
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted && this.rencontre) window.location.reload(); });
  }

  get pseudo() {
    const lu = lire(CLE);
    return typeof lu === 'string' ? joli(lu) : '';
  }

  // Le nom de l'autre, prêt à être écrit dans une page.
  get nom() {
    const { rencontre: r } = this;
    return echapper(r.nom(r.lui));
  }

  // ---------- avant de se trouver ----------
  ouvrir(retour = this.sortie, prefere = '.carte-menu') {
    const { menus } = this;
    this.sortie = retour;
    this.vue = null;
    const carte = (action, i, icone, nom, desc) => `<button class="nav carte-menu" type="button" data-a="${action}" style="--i:${i}"><i>${icone}${TEXTE}</i><strong>${nom}</strong><small>${desc}</small></button>`;
    menus.afficher('ecran menu menu-wifi', `${menus.entete('Wi-Fi')}<div class="grille">
      ${carte('creer', 0, '◎', 'Créer une partie', 'Un code s’affiche pour l’autre appareil')}
      ${carte('taper', 1, '➜', 'Rejoindre une partie', 'Avec le code affiché sur l’autre appareil')}
      ${carte('renommer', 2, '✎', 'Mon pseudo', echapper(this.pseudo) || 'Si vous en voulez un')}</div>${menus.pied()}`, retour, prefere);
    menus.clic('[data-a]', ({ dataset: { a } }) => this[a](() => this.ouvrir(retour, `[data-a="${a}"]`)));
  }

  renommer(retour) {
    const { menus } = this;
    this.vue = null;
    const garder = (pseudo) => {
      ecrire(CLE, pseudo || null);
      this.rencontre?.sAppeler(pseudo);
      retour();
    };
    const saisie = new Saisie(this, { bouton: 'C’est bon', valeur: this.pseudo, accepter: garder });
    menus.afficher('ecran commun inscription renommer', `${menus.entete('Mon pseudo')}<div class="volets">${saisie.html}</div>
      <footer><span><kbd>✕</kbd> choisir</span>${saisie.aide}<span><kbd>○</kbd> annuler</span></footer>`, retour, '.lettres .nav');
    saisie.brancher();
    if (this.pseudo) saisie.zone.insertAdjacentHTML('beforeend', bouton('sans', 'Ne pas avoir de pseudo', ' defaut'));
    menus.clic('[data-a="sans"]', () => garder(''));
  }

  creer(retour) {
    this.commencer({ role: 'hote', arene: this.reglages.arene, regles: this.multi.reglesDuel() }, retour);
    this.salle();
  }

  // `mot` : pourquoi le code d'avant n'allait pas.
  taper(retour = () => this.ouvrir(undefined, '[data-a="taper"]'), mot = null) {
    const { menus } = this;
    this.vue = null;
    const saisie = new Saisie(this, { genre: CODE, accepter: (code) => this.entrer(code, retour) });
    menus.afficher('ecran commun inscription codeur', `${menus.entete('Rejoindre')}<div class="volets">${saisie.html}</div>
      <footer><span><kbd>✕</kbd> choisir</span>${saisie.aide}<span><kbd>○</kbd> retour</span></footer>`, retour, '.lettres .nav');
    saisie.brancher();
    if (mot) saisie.maj(mot);
  }

  entrer(code, retour) {
    this.commencer({ role: 'invite', code }, retour);
    this.panneau('Connexion…', `Partie ${code}`, [['annuler', 'Annuler', () => this.raccrocher()]]);
    let [reste, avant] = [PATIENCE, performance.now()];
    this.menus.vivant = (maintenant) => {
      reste -= Math.min(maintenant - avant, HOQUET); // figée, elle n'a pas pu entendre la réponse
      avant = maintenant;
      if (reste < 0) this.rencontre?.finir('muet');
    };
  }

  // Le QR code d'une partie a ouvert le jeu : son code est dans l'adresse de la page.
  rejoindre(retour, code) {
    this.sortie = retour;
    if (this.rencontre) this.raccrocher(() => {}); // on attendait quelqu'un d'autre
    const net = CODE.net(code);
    if (net.length < CODE.cases) this.ouvrir(retour);
    else this.entrer(net);
  }

  commencer(donnees, retour) {
    this.retour = retour ?? (() => this.ouvrir());
    this.connus = false; // les deux appareils se sont-ils déjà parlé ?
    this.parti = null; // qui vient de quitter la partie
    this.enCharge = false;
    garderEveille();
    this.rencontre = new Rencontre({ adresse: SERVEUR, pseudo: this.pseudo, ...donnees, surChangement: (quoi) => this.suivre(quoi) });
  }

  // On s'en va.
  raccrocher(suite = this.retour) {
    this.rencontre?.quitter();
    this.rencontre = null;
    this.vue = null;
    laisserDormir();
    suite();
  }

  // ---------- suivre la rencontre ----------
  suivre(quoi) {
    const { rencontre: r } = this;
    if (!r) return; // elle échoue avant même d'avoir commencé
    if (quoi === 'arrivee') {
      Object.assign(this, { connus: true, parti: null, manches: [0, 0] });
      this.jeu.son('pret');
    }
    if (quoi === 'depart') this.parti = this.nom;
    if (this.enCharge) return; // on regardera où l'on en est une fois le combat prêt
    if (quoi === 'combat') this.jouer();
    else if (r.partie && (r.fin || r.etape !== 'combat')) this.jeu.quitter(() => this.montrer());
    else if (r.fin || quoi === 'etape') this.montrer();
    else this.vue?.(quoi);
  }

  montrer() {
    const { rencontre: r } = this;
    if (r.fin) this.finir(r.fin);
    else if (r.etape === 'choix') this.choisir();
    else this.salle();
  }

  // La rencontre est finie sans que personne l'ait demandé ici.
  finir(raison) {
    const { retour, connus, nom } = this;
    this.raccrocher(() => {});
    this.jeu.son('retour');
    if (!connus && ['code', 'complet', 'ferme', 'patience', 'muet'].includes(raison)) this.taper(undefined, REFUS[raison]);
    else if (raison === 'version') this.panneau('Mise à jour', REFUS.version, [['relire', 'Relancer le jeu', () => window.location.reload()], ['retour', 'Retour', retour]]);
    else this.panneau(raison === 'depart' ? 'C’est fini' : 'Pas de connexion', raison === 'depart' ? `${nom} a quitté la partie.` : REFUS[raison] ?? REFUS.injoignable, [['retour', 'Retour', retour]]);
  }

  // Un titre, une phrase et des boutons : [[action, texte, suite], …], le dernier pour ○.
  panneau(titre, texte, boutons) {
    const { menus } = this;
    this.vue = null;
    menus.afficher('ecran voile commun', `<div class="panneau"><h2>${titre}</h2><p class="info absence">${texte}</p>
      ${boutons.map(([action, mot], i) => bouton(action, mot, i ? '' : ' gros')).join('')}</div>`, boutons.at(-1)[2]);
    menus.clic('[data-a]', ({ dataset: { a } }) => boutons.find(([action]) => action === a)[2]());
  }

  // Quelqu'un est là : on ne le laisse pas par mégarde.
  partir(rester) {
    if (!this.rencontre.membre) this.raccrocher();
    else this.panneau('Quitter ?', `Pour rejouer avec ${this.nom}, il faudra un nouveau code.`, [['partir', 'Quitter la partie', () => this.raccrocher()], ['rester', 'Rester', rester]]);
  }

  // ---------- la salle : le code de l'hôte, puis ses règles ----------
  salle(prefere) {
    const { menus, multi, rencontre: r } = this;
    // Quelqu'un vient d'entrer : on va choisir ensemble. S'il est déjà passé par là, c'est l'hôte qui a voulu revenir ici.
    if (r.hote && r.membre && this.accueilli !== r.membre) {
      this.accueilli = r.membre;
      r.preparer({ choix: true });
      return;
    }
    const la = Boolean(r.membre) && !r.absent;
    const qui = la ? r.hote ? `${this.nom} est là` : `${this.nom} règle la partie…` : `On n’entend plus ${this.nom}…`;
    const absence = r.membre ? `On n’entend plus ${this.nom}. Son appareil peut revenir de lui-même, ou avec ce code.` : this.parti ? `${this.parti} a quitté la partie.` : '';
    const regles = multi.resumeRegles(r.regles);
    const ligne = (action, nom, valeur) => (r.hote ? `<button class="nav ligne" type="button" data-a="${action}"><span>${nom}</span><b>${valeur}</b></button>` : `<p class="ligne"><span>${nom}</span><b>${valeur}</b></p>`);
    menus.afficher(`ecran commun salle${la ? ' ensemble' : ''}`, `${menus.entete(r.hote ? 'Votre partie' : `Chez ${this.nom}`)}
      <div class="volets">
        <section class="entree">${la || !r.hote ? `<h3>${qui}</h3>` : '<div class="carre"></div><div class="a-taper"><small>Code</small><strong></strong><span class="sablier"><i></i></span><small class="reste"></small></div>'}</section>
        <section class="preparer">${la || !r.hote ? '' : `<p class="info">Sur l’autre appareil : photographiez ce carré, ou ouvrez le jeu, puis <b>Multijoueur</b>, <b>Wi-Fi</b>, <b>Rejoindre</b>, et tapez le code.</p>${absence && `<p class="info absence">${absence}</p>`}`}
          ${ligne('regles', 'Règles', regles)}${ligne('arene', 'Arène', echapper(r.arene.nom))}
          ${la && r.hote ? bouton('choisir', 'Choisir les combattants', ' gros') : ''}</section></div>${r.hote ? menus.pied() : ''}`,
    () => this.partir(() => this.montrer()), prefere ?? (la ? '.gros' : '.preparer .nav'));
    const ici = () => this.salle();
    menus.clic('[data-a]', ({ dataset: { a } }) => {
      this.vue = null; // un départ ou une arrivée ne ferme pas les règles : on le verra en revenant
      if (a === 'choisir') r.preparer({ choix: true });
      else if (a === 'arene') menus.arenes(r.regles, ici, (arene) => r.preparer({ arene }));
      else multi.regles(ici, { titre: 'Règles en Wi-Fi', bouton: 'C’est bon', suite: () => r.preparer({ regles: multi.reglesDuel() }) });
    });
    this.vue = (quoi) => {
      if (['arrivee', 'depart', 'choix'].includes(quoi)) this.salle();
      else this.majCode();
    };
    this.codeVu = null;
    this.majCode();
    menus.vivant = () => {
      if (la === (Boolean(r.membre) && !r.absent)) this.majCode();
      else this.salle(); // il se tait, ou il est revenu
    };
  }

  // Le code du moment, et le temps qu'il lui reste.
  majCode() {
    const { menus: { racine }, rencontre: r } = this;
    const zone = racine.querySelector('.a-taper');
    if (!zone) return;
    const reste = r.code ? Math.max(0, (r.code.fin - performance.now()) / 1000) : 0;
    const valable = Boolean(r.code) && r.ligne === 'ouverte';
    if (valable && this.codeVu !== r.code) {
      this.codeVu = r.code;
      const { origin, pathname } = window.location;
      racine.querySelector('.carre').innerHTML = qr(`${origin}${pathname}#wifi=${r.code.code}`);
      zone.querySelector('strong').textContent = r.code.code;
    }
    racine.classList.toggle('sans-code', !valable);
    zone.querySelector('.sablier i').style.transform = `scaleX(${valable ? reste / r.code.duree : 0})`;
    const mot = !valable ? 'Connexion au serveur…' : `Nouveau code dans ${Math.ceil(reste)} s`;
    const texte = zone.querySelector('.reste');
    if (texte.textContent !== mot) texte.textContent = mot;
  }

  // ---------- choisir, combattre ----------
  choisir() {
    const { rencontre: r } = this;
    // L'hôte revient à ses règles, et y emmène l'invité ; l'invité ne peut que partir.
    const choix = new ChoixReseau(this, r, () => (r.hote ? r.preparer() : this.partir(() => this.montrer())));
    this.vue = (quoi) => {
      if (quoi === 'depart') this.salle();
      else choix.maj();
    };
  }

  async jouer() {
    const { jeu, rencontre: r } = this;
    const { combat } = r;
    const { arene, regles, joueurs } = combat;
    const [premier, second] = joueurs;
    this.vue = null;
    this.enCharge = true;
    // Une autre lecture est peut-être en cours : on recommence quand elle est finie.
    while (r.combat === combat && r.partie?.combat !== combat) {
      await jeu.lancer(arene, regles, {
        joueur: premier.perso,
        adversaire: second.perso,
        teintes: { joueur: premier.teinte, adversaire: second.teinte },
        duel: joueurs.map(({ nom }, i) => ({ nom, pseudo: r.joueurs[i].pseudo || null })),
        creer: (donnees) => new PartieReseau(donnees, r),
      });
      await new Promise((suite) => { setTimeout(suite, 50); });
    }
    this.enCharge = false;
    // Entre-temps, l'autre a pu partir, vouloir changer de combattant, ou lancer le combat suivant.
    if (r.fin || r.etape !== 'combat') jeu.quitter(() => this.montrer());
    else if (r.combat !== combat) this.jouer();
  }

  // La pause vaut pour les deux, et l'on repart quand les deux sont prêts.
  pause(partie, prefere) {
    const { menus, jeu, rencontre: r } = this;
    r.suspendre();
    menus.afficher('ecran voile commun', `<div class="panneau"><h2>Pause</h2><p class="info absence"></p>
      ${bouton('reprendre', 'Reprendre', ' gros')}
      ${bouton('coups', 'Liste des coups')}
      ${bouton('commandes', 'Commandes et réglages')}
      ${bouton('changer', 'Changer de combattants')}
      ${bouton('quitter', 'Quitter la partie')}</div>`, () => jeu.reprendre(), prefere);
    menus.clic('[data-a]', ({ dataset: { a } }) => {
      const ici = () => this.pause(partie, `[data-a="${a}"]`);
      if (a === 'coups') menus.coups(partie.fiches[r.moi], ici);
      else if (a === 'commandes') menus.commandes('manette', ici);
      else if (a === 'changer') r.changer();
      else if (a === 'quitter') jeu.quitter(() => this.raccrocher());
      else jeu.reprendre();
    });
    const { racine } = menus;
    const [mot, reprendre] = [racine.querySelector('.absence'), racine.querySelector('[data-a="reprendre"]')];
    menus.vivant = () => {
      if (!r.pause) return;
      const texte = this.motDePause();
      if (mot.innerHTML !== texte) mot.innerHTML = texte;
      const pret = r.pause.prets[r.moi];
      reprendre.classList.toggle('attend', pret);
      const titre = pret ? `On attend ${r.nom(r.lui)}` : 'Reprendre';
      if (reprendre.textContent !== titre) reprendre.textContent = titre;
    };
    menus.vivant();
    this.vue = () => { if (!r.pause) jeu.reprendre(); };
  }

  motDePause() {
    const { nom, rencontre: r } = this;
    const { par, prets } = r.pause;
    if (r.membre.lien.silence > SILENCE) {
      // Sa page s'est peut-être fermée : le code du moment le ramène ici.
      const code = r.hote && r.absent && r.code?.fin > performance.now() ? ` Pour revenir après avoir fermé le jeu : code\u00a0<b>${r.code.code}</b>.` : '';
      return `On n’entend plus ${nom}. Le combat reprendra à son retour.${code}`;
    }
    if (prets[r.lui]) return `${nom} n’attend plus que vous.`;
    return par === r.lui ? `${nom} a mis le jeu en pause.` : 'Le jeu est en pause sur les deux écrans.';
  }

  resultats(partie) {
    const { multi, menus: { racine }, jeu, rencontre: r } = this;
    const { gagnant } = partie.monde.resultat;
    if (gagnant !== null) this.manches[gagnant] += 1;
    multi.bilan(partie, {
      manches: this.manches,
      boutons: [['encore', 'Revanche'], ['changer', 'Changer de combattants'], ['quitter', 'Quitter la partie']],
      retour: 'changer', // ○ ne coupe pas la connexion
      agir: (action) => {
        if (action === 'quitter') jeu.quitter(() => this.raccrocher());
        else r[action]();
        this.vue?.();
      },
    });
    const encore = racine.querySelector('[data-a="encore"]');
    this.vue = () => {
      const [mien, sien] = [r.souhaits[r.moi], r.souhaits[r.lui]];
      encore.classList.toggle('attend', mien);
      encore.textContent = mien ? `On attend ${r.nom(r.lui)}` : sien ? `Revanche : ${r.nom(r.lui)} vous attend` : 'Revanche';
    };
    this.vue();
  }
}
