// Tournois sur un seul appareil : inscriptions, réglages, tableau, appel des joueurs et podium.
// Aucun pseudo n'est lié à une manette : avant chaque match, le jeu appelle les deux joueurs, et chacun en prend une.
// Tout s'enregistre à mesure : on peut fermer le jeu et reprendre le tournoi plus tard.
import './tournois.css';
import { ARENES } from '../data/arena.js';
import { PERSONNAGES } from '../data/personnages.js';
import { NOMBRE_TEINTES } from '../data/teintes.js';
import { REGLES_PAR_DEFAUT } from '../data/regles.js';
import { sauverReglages } from '../reglages.js';
import { portrait } from '../render/portraits.js';
import { echapper } from '../ui/libelles.js';
import { Appel } from './appel.js';
import { ecrire, lire } from './memoire.js';
import { connus, oublier, pareils, retenir } from './pseudos.js';
import { Saisie } from './saisie.js';
import {
  FORMULES, JOUEURS, aCommence, annuler, classement, corrigible, creer, declarerForfait, finie, joueursDe, lettre, nomMatch, nomSource, nomTour, noter,
  peutRevenir, phase, podium, prets, relire, revenir as reintegrer, score, termine, trouver, vainqueur,
} from './tournoi.js';
import { annoncer, taire } from './voix.js';

const CLE = 'battle-meme-tournoi';
const TEXTE = '\uFE0E'; // force le dessin en texte d'un symbole, au lieu d'un émoji
const HASARD = 'hasard';
const ONGLETS = { poules: 'Poules', tableau: 'Tableau', joueurs: 'Joueurs' };

const ouiNon = (v) => (v ? 'Oui' : 'Non');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const REGLAGES = [
  { cle: 'formule', nom: 'Formule', valeurs: Object.keys(FORMULES), texte: (v) => FORMULES[v] },
  { cle: 'manches', nom: 'Pour gagner un match', valeurs: [1, 2, 3], texte: (v) => pluriel(v, 'manche') },
  { cle: 'petiteFinale', nom: 'Petite finale', valeurs: [true, false], texte: ouiNon },
  { cle: 'arene', nom: 'Arène', valeurs: [HASARD, ...ARENES.map((a) => a.id)], texte: (v) => ARENES.find((a) => a.id === v)?.nom ?? 'Au hasard' },
  { cle: 'voix', nom: 'Annonce vocale', valeurs: [true, false], texte: ouiNon },
];

// Le tournoi enregistré, s'il y en a un d'utilisable : { tournoi, regles, arene, voix, combattants }.
function retrouver() {
  const lu = lire(CLE);
  const tournoi = relire(lu?.tournoi);
  if (!tournoi) return null;
  const connu = (c) => (PERSONNAGES.some((p) => p.id === c?.[0]) && c[1] >= 0 && c[1] < NOMBRE_TEINTES ? c : null);
  return { tournoi, regles: { ...REGLES_PAR_DEFAUT, ...lu.regles }, arene: lu.arene ?? HASARD, voix: lu.voix !== false, combattants: tournoi.joueurs.map((_, j) => connu(lu.combattants?.[j])) };
}

export class Tournois {
  // `multi` : ce que partagent les écrans à plusieurs (voir multi.js).
  constructor(multi) {
    const { menus, navigation, reglages, jeu } = multi;
    Object.assign(this, { multi, menus, navigation, reglages, jeu });
    this.inscrits = [];
    this.actuel = retrouver();
    this.match = null; // celui qui se joue
    this.vue = {}; // ce que montre le tableau : { onglet, match, joueur }
    this.sortie = () => {}; // l'écran d'où l'on est venu
  }

  garder() {
    ecrire(CLE, this.actuel);
  }

  pseudo(joueur) {
    return this.actuel.tournoi.joueurs[joueur].pseudo;
  }

  ouvrir(retour) {
    const { menus, actuel } = this;
    this.sortie = retour;
    if (!actuel) return this.inscrire(retour);
    const { tournoi: t } = actuel;
    const carte = (action, icone, nom, desc, i) => `<button class="nav carte-menu" type="button" data-a="${action}" style="--i:${i}"><i>${icone}${TEXTE}</i><strong>${nom}</strong><small>${desc}</small></button>`;
    menus.afficher('ecran menu commun', `${menus.entete('Tournoi')}<div class="grille">
      ${termine(t) ? carte('podium', '♛', 'Voir le podium', pluriel(t.joueurs.length, 'joueur'), 0) : carte('reprendre', '▶', 'Reprendre', `${phase(t)} · ${pluriel(t.joueurs.length, 'joueur')}`, 0)}
      ${carte('nouveau', '✚', 'Nouveau tournoi', termine(t) ? 'De 3 à 16 joueurs, sur cet appareil' : 'Il remplacera celui-ci dès le tirage au sort', 1)}</div>${menus.pied()}`, retour, '.carte-menu');
    menus.clic('[data-a]', ({ dataset: { a } }) => {
      if (a === 'podium') this.podium();
      else if (a === 'reprendre') this.revenir();
      else this.inscrire(() => this.ouvrir(retour));
    });
  }

  // ---------- inscriptions ----------

  inscrire(retour) {
    const { menus, navigation, inscrits } = this;
    const saisie = new Saisie(this, { bouton: 'Ajouter', accepter: (pseudo) => this.ajouter(pseudo) });
    menus.afficher('ecran commun inscription', `${menus.entete('Qui joue ?')}
      <div class="volets">${saisie.html}<section class="inscrits"><h3></h3><div class="noms"></div><div class="connus"></div>
        <p class="info manque"></p><button class="nav gros suite" type="button">Continuer</button></section></div>
      <footer><span><kbd>✕</kbd> choisir</span>${saisie.aide}<span>Choisissez un nom de la liste pour le retirer</span></footer>`, retour, '.lettres .nav');
    const { racine } = menus;
    const [noms, venus] = [racine.querySelector('.noms'), racine.querySelector('.connus')];
    this.majInscrits = () => {
      const [n, absents] = [inscrits.length, connus().filter((c) => !inscrits.some((p) => pareils(p, c)))];
      racine.querySelector('.inscrits h3').textContent = n ? pluriel(n, 'joueur') : 'Personne pour l’instant';
      noms.innerHTML = inscrits.map((p, i) => `<button class="nav nom" type="button" data-retirer="${i}" title="Retirer" data-muet><span>${echapper(p)}</span><b>✕${TEXTE}</b></button>`).join('');
      venus.innerHTML = absents.length && n < JOUEURS.max ? `<small>Déjà venus</small>${absents.map((p) => `<button class="nav nom" type="button" data-connu="${echapper(p)}" title="Ajouter" data-muet><b>+</b><span>${echapper(p)}</span></button>`).join('')}<button class="nav nom oubli" type="button" data-oublier data-muet>Oublier ces pseudos</button>` : '';
      racine.querySelector('.manque').textContent = n < JOUEURS.min ? `Encore ${pluriel(JOUEURS.min - n, 'joueur')} au moins.` : n === JOUEURS.max ? '16 joueurs : c’est complet.' : '';
      racine.querySelector('.suite').hidden = n < JOUEURS.min;
    };
    racine.querySelector('.inscrits').addEventListener('click', ({ target }) => {
      const bouton = target.closest('.nom');
      if (!bouton) return;
      const { retirer, connu } = bouton.dataset;
      const [zone, rang] = [bouton.parentElement, [...bouton.parentElement.children].indexOf(bouton)];
      if (retirer) inscrits.splice(retirer, 1);
      else if (connu) this.ajouter(connu);
      else oublier();
      this.jeu.son(connu ? 'pret' : 'retour');
      this.majInscrits();
      // La sélection reste à la même place de la liste.
      navigation.choisir(zone.children[Math.min(rang, zone.children.length - 1)]?.closest('.nav') ?? racine.querySelector('.suite:not([hidden])') ?? racine.querySelector('.lettres .nav'));
    });
    menus.clic('.suite', () => this.regler(() => this.inscrire(retour)));
    saisie.brancher();
    this.majInscrits();
  }

  // Renvoie pourquoi on ne peut pas, ou rien.
  ajouter(pseudo) {
    const { inscrits } = this;
    if (inscrits.length >= JOUEURS.max) return '16 joueurs : c’est complet.';
    if (inscrits.some((p) => pareils(p, pseudo))) return `${pseudo} : ce pseudo est déjà pris.`;
    inscrits.push(pseudo);
    retenir([pseudo]);
    this.majInscrits();
    return null;
  }

  // ---------- réglages et tirage ----------

  regler(retour, prefere) {
    const { menus, multi, reglages: { tournoi: choix } } = this;
    const essai = (petiteFinale) => creer({ pseudos: this.inscrits, ...choix, petiteFinale });
    const { poules, matchs } = essai(choix.petiteFinale);
    const troisieme = Boolean(trouver(essai(true), 'T-3e')); // à trois ou quatre, il n'y a pas toujours deux demi-finales
    const lignes = REGLAGES.filter(({ cle }) => cle !== 'petiteFinale' || troisieme);
    menus.afficher('ecran reglage regles commun', `${menus.entete('Le tournoi')}
      <div class="liste">${lignes.map((l) => menus.ligneChoix(l.cle, l.nom, l.texte(choix[l.cle]))).join('')}
        <button class="nav ligne" type="button" data-a="regles"><span>Règles des combats</span><span class="choix"><output>${multi.resumeRegles()}</output><b>▶</b></span></button></div>
      <p class="info">${pluriel(this.inscrits.length, 'joueur')} · ${poules.length ? `${pluriel(poules.length, 'poule')} · ` : ''}${pluriel(matchs.length, 'match')}</p>
      <button class="nav gros suite" type="button">Tirer au sort</button>${menus.pied()}`, retour, prefere ?? '.suite');
    for (const { cle, valeurs } of lignes) {
      menus.choix(cle, (sens) => {
        choix[cle] = valeurs[(valeurs.indexOf(choix[cle]) + sens + valeurs.length) % valeurs.length];
        sauverReglages(this.reglages);
        this.regler(retour, `[data-cle="${cle}"]`);
      });
    }
    const ici = () => this.regler(retour, '[data-a="regles"]');
    menus.clic('[data-a="regles"]', () => multi.regles(ici, { titre: 'Règles des combats', bouton: 'Garder ces règles', suite: ici }));
    menus.clic('.suite', () => this.tirer(this.inscrits, choix));
  }

  tirer(pseudos, { formule, manches, petiteFinale, arene, voix }) {
    const tournoi = creer({ pseudos, formule, manches, petiteFinale });
    this.actuel = { tournoi, regles: this.multi.reglesDuel(), arene, voix, combattants: pseudos.map(() => null) };
    this.vue = {};
    this.garder();
    this.tableau();
  }

  // ---------- le tableau : à gauche ce qu'on a choisi, à droite tout le tournoi ----------

  tableau(prefere = '[data-a]') {
    const { menus, vue, actuel: { tournoi: t } } = this;
    taire();
    const onglets = Object.keys(ONGLETS).filter((o) => o !== 'poules' || t.poules.length);
    const [suivant = null] = prets(t);
    vue.onglet ??= suivant?.poule !== undefined ? 'poules' : 'tableau';
    vue.match ??= suivant?.id ?? null;
    const pret = new Set(prets(t).map((m) => m.id));
    const contenu = { poules: () => this.poules(pret), tableau: () => this.arbre(pret), joueurs: () => this.joueurs() }[vue.onglet]();
    menus.afficher('ecran commun tournoi', `<header><button class="nav retour" type="button" data-retour>◀ Quitter</button><h2>${phase(t)}</h2>
        <nav class="onglets">${onglets.map((o) => `<button class="nav onglet${o === vue.onglet ? ' actif' : ''}" type="button" data-onglet="${o}">${ONGLETS[o]}</button>`).join('')}</nav></header>
      <div class="volets"><section class="volet">${vue.onglet === 'joueurs' ? this.voletJoueur() : this.voletMatch(pret)}</section>${contenu}</div>
      <footer><span><kbd>✕</kbd> choisir</span><span><kbd>L1</kbd> <kbd>R1</kbd> changer de page</span><span><kbd>○</kbd> quitter : le tournoi est enregistré</span></footer>`, this.sortie, prefere);
    const tourner = (onglet) => {
      Object.assign(vue, { onglet });
      this.tableau('.onglet.actif');
    };
    this.navigation.epaules = (sens) => {
      this.jeu.son('curseur');
      tourner(onglets[(onglets.indexOf(vue.onglet) + sens + onglets.length) % onglets.length]);
    };
    menus.clic('.onglet', (b) => tourner(b.dataset.onglet));
    menus.clic('[data-match]', (b) => {
      vue.match = b.dataset.match;
      // Rien à faire de ce match : la sélection reste dessus.
      this.tableau('[data-a]:not([data-discret])');
      if (!menus.racine.querySelector('[data-a]:not([data-discret])')) this.navigation.choisir(menus.racine.querySelector(`[data-match="${vue.match}"]`));
    });
    menus.clic('[data-joueur]', (b) => {
      vue.joueur = Number(b.dataset.joueur);
      this.tableau();
    });
    menus.clic('[data-a]', ({ dataset: { a } }) => this[a]());
  }

  // Un joueur, ou d'où il viendra.
  nomDe(match, cote) {
    const { tournoi: t } = this.actuel;
    const joueur = joueursDe(t, match)[cote];
    return joueur === null ? `<i>${nomSource(t, match.de[cote])}</i>` : echapper(this.pseudo(joueur));
  }

  voletMatch(pret) {
    const { vue, actuel: { tournoi: t } } = this;
    if (termine(t) && !vue.match) return `<h3>C’est fini !</h3><button class="nav gros" type="button" data-a="podium">Voir le podium</button>`;
    const match = trouver(t, vue.match);
    const gagnant = vainqueur(t, match);
    const manche = match.manches.length + 1;
    const points = match.manches.length ? score(match).join(' – ') : gagnant === null ? 'VS' : 'Forfait';
    const ensuite = prets(t).filter((m) => m !== match).slice(0, 2);
    return `<h3>${nomMatch(t, match)}${pret.has(match.id) && t.manches > 1 ? ` · manche ${manche}` : ''}</h3>
      <div class="duel">${[0, 1].map((cote) => `<strong${gagnant === cote ? ' class="gagne"' : ''}>${this.nomDe(match, cote)}</strong>`).join(`<em>${points}</em>`)}</div>
      ${pret.has(match.id) ? '<button class="nav gros" type="button" data-a="appeler">Appeler</button>' : ''}
      ${termine(t) ? '<button class="nav gros" type="button" data-a="podium">Voir le podium</button>' : ''}
      ${corrigible(t, match.id) ? `<button class="nav" type="button" data-a="corriger">${gagnant === null || t.manches > 1 ? 'Annuler la dernière manche' : 'Annuler ce résultat'}</button>` : ''}
      ${aCommence(t) ? '' : '<button class="nav" type="button" data-a="retirer" data-discret>Refaire le tirage</button>'}
      ${pret.has(match.id) && ensuite.length ? `<p class="info">Ensuite : ${ensuite.map((m) => this.noms(m).map(echapper).join(' contre ')).join(', puis ')}</p>` : ''}
      ${gagnant === null && !pret.has(match.id) ? '<p class="info">Ce match attend ses joueurs.</p>' : ''}`;
  }

  noms(match) {
    return joueursDe(this.actuel.tournoi, match).map((j) => this.pseudo(j));
  }

  // Les classes et le score d'un côté d'un match, partout où on le montre.
  cote(match, cote) {
    const { tournoi: t } = this.actuel;
    const gagnant = vainqueur(t, match);
    const joueur = joueursDe(t, match)[cote];
    const parti = gagnant === 1 - cote && score(match)[1 - cote] < t.manches;
    return {
      classe: gagnant === null ? '' : gagnant === cote ? 'gagne' : 'perd',
      nom: joueur === null ? this.nomDe(match, cote) : echapper(this.pseudo(joueur)),
      points: parti ? 'F' : gagnant !== null || match.manches.length ? score(match)[cote] : '',
    };
  }

  classes(match, pret) {
    return `${pret.has(match.id) ? ' pret' : ''}${match.id === this.vue.match ? ' vu' : ''}`;
  }

  arbre(pret) {
    const { tournoi: t } = this.actuel;
    const matchs = t.matchs.filter((m) => m.tour !== undefined);
    const tours = matchs.at(-1).tour + 1;
    const rangees = 2 ** (tours - 1);
    const carte = (match) => {
      const lignes = [0, 1].map((c) => this.cote(match, c)).map(({ classe, nom, points }) => `<span class="${classe}"><b>${nom}</b><em>${points}</em></span>`).join('');
      return `<button class="nav carte-match${this.classes(match, pret)}" type="button" data-match="${match.id}">${lignes}</button>`;
    };
    // Une case du tableau s'étend sur toutes les rangées dont elle rassemble les gagnants : les traits tombent juste.
    const cellules = Array.from({ length: tours }, (_, tour) => Array.from({ length: rangees / 2 ** tour }, (_vide, place) => {
      const match = matchs.find((m) => m.tour === tour && m.place === place && m.id !== 'T-3e');
      // Pas de match : quelqu'un est exempté de ce tour, et attend au suivant.
      const exempte = match ? null : matchs.find((m) => m.tour === tour + 1 && m.place === place >> 1 && m.id !== 'T-3e').de[place % 2];
      return `<div class="case-match${tour ? ' suite-de' : ''}" style="grid-area:${place * 2 ** tour + 2} / ${tour + 1} / span ${2 ** tour}">${match ? carte(match) : `<p class="exempte">${echapper(this.pseudo(exempte.joueur))}<small>passe ce tour</small></p>`}</div>`;
    })).flat();
    const petite = trouver(t, 'T-3e');
    if (petite) cellules.push(`<div class="case-match petite" style="grid-area:${rangees > 2 ? rangees : rangees + 2} / ${tours} / span ${rangees > 2 ? 2 : 1}"><small>Petite finale</small>${carte(petite)}</div>`);
    return `<section class="arbre" style="--tours:${tours};--rangees:${rangees}">${Array.from({ length: tours }, (_, tour) => `<h3 style="grid-area:1 / ${tour + 1}">${nomTour(t, tour)}</h3>`).join('')}${cellules.join('')}</section>`;
  }

  poules(pret) {
    const { tournoi: t } = this.actuel;
    const places = t.poules.length === 3 ? 1 : 2; // combien en sortent à coup sûr
    const qualifies = new Set(t.matchs.filter((m) => m.tour === 0).flatMap((m) => joueursDe(t, m)));
    return `<section class="poules${t.poules.length > 2 ? '' : ' au-large'}" style="--colonnes:${Math.min(t.poules.length, 2)}">${t.poules.map((_, p) => {
      const matchs = t.matchs.filter((m) => m.poule === p);
      const table = classement(t, p).map((l, rang) => `<tr class="${rang < places || qualifies.has(l.joueur) ? 'qualifie' : ''}${l.parti ? ' parti' : ''}"><td>${rang + 1}</td><th>${echapper(this.pseudo(l.joueur))}</th><td>${l.victoires}</td><td>${l.manches > 0 ? '+' : l.manches < 0 ? '−' : ''}${Math.abs(l.manches)}</td></tr>`).join('');
      return `<div class="poule${finie(t, p) ? ' finie' : ''}"><h3>${t.poules.length > 1 ? `Poule ${lettre(p)}` : 'Poule'}</h3>
        <table><tr><td></td><th></th><td title="Victoires">V</td><td title="Écart de manches">±</td></tr>${table}</table>
        <div>${matchs.map((m) => {
          const [a, b] = [0, 1].map((c) => this.cote(m, c));
          return `<button class="nav rencontre${this.classes(m, pret)}" type="button" data-match="${m.id}"><span class="${a.classe}">${a.nom}</span><em>${a.points === '' ? 'vs' : `${a.points} – ${b.points}`}</em><span class="${b.classe}">${b.nom}</span></button>`;
        }).join('')}</div></div>`;
    }).join('')}</section>`;
  }

  // ---------- les joueurs ----------

  // Encore quelque chose à jouer, peut-être ?
  statut(joueur) {
    const { tournoi: t } = this.actuel;
    if (t.joueurs[joueur].forfait) return 'Forfait';
    const rang = podium(t)?.map((j) => [j].flat()).findIndex((places) => places.includes(joueur)) ?? -1;
    if (rang >= 0) return ['Remporte le tournoi', 'Deuxième', 'Troisième'][rang];
    const poule = t.poules.findIndex((p) => p.includes(joueur));
    // Sa poule n'est pas finie ; ou bien il y est deuxième, et l'on attend les autres pour savoir s'il passe.
    const enPoule = poule >= 0 && (!finie(t, poule)
      || (t.poules.length === 3 && t.poules.some((_, p) => !finie(t, p)) && classement(t, poule).findIndex((l) => l.joueur === joueur) < 2));
    return enPoule || t.matchs.some((m) => vainqueur(t, m) === null && joueursDe(t, m).includes(joueur)) ? 'En lice' : 'Hors course';
  }

  joueurs() {
    const { vue, actuel: { tournoi: t } } = this;
    return `<section class="joueurs">${t.joueurs.map((j, i) => {
      const gagnes = t.matchs.filter((m) => joueursDe(t, m)[vainqueur(t, m)] === i).length;
      return `<button class="nav fiche-joueur${i === vue.joueur ? ' vu' : ''}${this.statut(i) === 'En lice' ? '' : ' dehors'}" type="button" data-joueur="${i}"><b>${echapper(j.pseudo)}</b><small>${this.statut(i)} · ${pluriel(gagnes, 'victoire')}</small></button>`;
    }).join('')}</section>`;
  }

  voletJoueur() {
    const { vue, actuel: { tournoi: t } } = this;
    const joueur = vue.joueur ?? null;
    if (joueur === null) return '<h3>Joueurs</h3><p class="info">Choisissez quelqu’un pour changer son pseudo, ou s’il doit partir avant la fin.</p>';
    const { forfait } = t.joueurs[joueur];
    return `<h3>${this.statut(joueur)}</h3><div class="duel"><strong>${echapper(this.pseudo(joueur))}</strong></div>
      <button class="nav" type="button" data-a="renommer">Changer son pseudo</button>
      ${termine(t) && !forfait ? '' : !forfait ? '<button class="nav" type="button" data-a="abandonner">Déclarer forfait</button><p class="info">Un forfait donne tous ses matchs restants à ses adversaires.</p>'
    : peutRevenir(t, joueur) ? '<button class="nav" type="button" data-a="reintegrer">Annuler le forfait</button>' : '<p class="info">Le tournoi a continué sans ce joueur : son forfait est définitif.</p>'}`;
  }

  renommer() {
    const { menus, vue: { joueur }, actuel: { tournoi: t } } = this;
    const retour = () => this.tableau('[data-a="renommer"]');
    const saisie = new Saisie(this, {
      bouton: 'C’est bon', valeur: this.pseudo(joueur),
      accepter: (pseudo) => {
        if (t.joueurs.some((j, i) => i !== joueur && pareils(j.pseudo, pseudo))) return `${pseudo} : ce pseudo est déjà pris.`;
        t.joueurs[joueur].pseudo = pseudo;
        retenir([pseudo]);
        this.garder();
        retour();
        return null;
      },
    });
    menus.afficher('ecran commun inscription renommer', `${menus.entete('Changer de pseudo')}<div class="volets">${saisie.html}</div>
      <footer><span><kbd>✕</kbd> choisir</span>${saisie.aide}<span><kbd>○</kbd> annuler</span></footer>`, retour, '.lettres .nav');
    saisie.brancher();
  }

  abandonner() {
    declarerForfait(this.actuel.tournoi, this.vue.joueur);
    this.vue.match = null;
    this.garder();
    this.tableau('[data-a="reintegrer"]');
  }

  reintegrer() {
    reintegrer(this.actuel.tournoi, this.vue.joueur);
    this.vue.match = null;
    this.garder();
    this.tableau('[data-a="abandonner"]');
  }

  // ---------- un match ----------

  corriger() {
    annuler(this.actuel.tournoi, this.vue.match);
    this.garder();
    this.tableau();
  }

  retirer() {
    const { tournoi: { joueurs, ...reste }, arene, voix } = this.actuel;
    this.tirer(joueurs.map((j) => j.pseudo), { ...reste, arene, voix });
  }

  // Le jeu nomme les deux joueurs, et dit à chacun quel appareil prendre.
  appeler() {
    const { multi, actuel: { tournoi: t, voix } } = this;
    this.match = this.vue.match;
    const match = trouver(t, this.match);
    const noms = this.noms(match);
    const [ensuite] = prets(t, joueursDe(t, match));
    const appel = new Appel(multi, {
      titre: nomMatch(t, match), noms, retour: () => this.tableau(),
      note: ensuite ? `Ensuite : ${this.noms(ensuite).join(' contre ')}` : '',
      suite: (choisis) => this.installer(choisis),
    });
    if (!voix) return;
    const places = appel.places.map(({ nom, appareil }) => (appareil ? `${nom}, ${multi.appareils.nom(appareil)}` : nom));
    annoncer(`${nomMatch(t, match)}. ${places.join('. ')}.`, this.reglages.sons);
  }

  // Chacun a son appareil : on choisit les combattants. Le jeu se souvient du dernier de chacun.
  installer(choisis, arene = ARENES.find((a) => a.id === this.actuel.arene) ?? ARENES[Math.floor(Math.random() * ARENES.length)]) {
    const { multi, actuel: { tournoi: t, regles, combattants } } = this;
    const presents = joueursDe(t, trouver(t, this.match));
    taire();
    multi.choisir(arene, regles, () => this.tableau(),
      presents.map((j, i) => ({ nom: this.pseudo(j), pseudo: this.pseudo(j), appareil: choisis[i] })), {
        initiaux: presents.map((j) => combattants[j]),
        retenir: (pris) => {
          presents.forEach((j, i) => { combattants[j] = pris[i]; });
          this.garder();
        },
      });
  }

  // La manche est finie : elle compte tout de suite. Renvoie ce que propose l'écran des résultats.
  resultats({ monde }) {
    const { tournoi: t } = this.actuel;
    const { gagnant } = monde.resultat;
    const fini = gagnant !== null && noter(t, this.match, gagnant, monde.combattants.map((c) => c.kos));
    this.garder();
    this.vue = fini ? {} : { match: this.match };
    const suite = () => this.jeu.quitter(() => (termine(t) ? this.podium() : this.tableau()));
    return {
      titre: `${nomMatch(t, trouver(t, this.match))}${fini || t.manches === 1 ? '' : ` · en ${pluriel(t.manches, 'manche')} gagnante${t.manches > 1 ? 's' : ''}`}`,
      manches: score(trouver(t, this.match)),
      boutons: fini ? [['suite', termine(t) ? 'Voir le podium' : 'Continuer']]
        : [['rejouer', gagnant === null ? 'Rejouer la manche' : 'Manche suivante'], ['changer', 'Changer de combattants'], ['suite', 'Revenir au tableau']],
      agir: (action) => (action === 'suite' ? suite() : this.jeu[action]()),
    };
  }

  // ---------- la fin ----------

  podium() {
    const { menus, actuel: { tournoi: t, combattants, voix } } = this;
    const [premier, deuxieme, troisiemes] = podium(t);
    const champion = combattants[premier];
    const places = [[premier], [deuxieme], troisiemes].filter((p) => p.length);
    menus.afficher('ecran resultats commun podium', `${champion ? `<img class="champion" src="${portrait(...champion).corps}" alt="" draggable="false">` : ''}
      <div class="bilan"><p class="sacre">Victoire</p><h2>${echapper(this.pseudo(premier))}</h2><p class="de">remporte le tournoi</p>
        <ol>${places.map((joueurs, i) => `<li><em>${['1er', '2e', '3e'][i]}</em><b>${joueurs.map((j) => echapper(this.pseudo(j))).join(' et ')}</b></li>`).join('')}</ol>
        <button class="nav gros" type="button" data-a="encore">Nouveau tournoi</button>
        <button class="nav" type="button" data-a="revenir">Voir le tableau</button>
        <button class="nav" type="button" data-a="sortie">Quitter</button></div>`, this.sortie);
    menus.clic('[data-a]', ({ dataset: { a } }) => this[a]());
    if (voix) annoncer(`${this.pseudo(premier)} remporte le tournoi !`, this.reglages.sons);
  }

  // Le tableau, ouvert sur ce qu'il y a à jouer.
  revenir() {
    this.vue = {};
    this.tableau();
  }

  // Les mêmes, sauf qui est parti : il n'y a plus qu'à compléter la liste.
  encore() {
    this.inscrits = this.actuel.tournoi.joueurs.filter((j) => !j.forfait).map((j) => j.pseudo);
    this.inscrire(() => this.podium());
  }
}
