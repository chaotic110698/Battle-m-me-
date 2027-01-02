// Informations en combat : santé, vies, jauges, enchaînements, chrono, aide des commandes.
import { ecran } from '../ecran.js';
import { couleurDe } from '../data/teintes.js';
import { ACTIONS } from '../reglages.js';
import { portrait } from '../render/portraits.js';
import { palierElan } from '../sim/elan.js';
import { palierEvolution } from '../sim/evolution.js';
import { palierReveil } from '../sim/reveil.js';
import { nomTouche, icone, motBouton, echapper } from './libelles.js';

const VIES_MAX = 6; // au-delà, un nombre remplace les pastilles
const SOUFFLE = 700; // ms : un enchaînement terminé reste lisible
const JAUGES = { ko: 'K.O.', aura: 'Aura', marais: 'Marais', evolution: 'Observation', elan: 'Faible', reveil: '0,1 %' }; // jauge propre à un personnage : son étiquette
// Ce qu'une analyse a appris (src/sim/evolution.js) : un bouclier, une flèche ou un envol, dessinés dans un carré de 16.
const ADAPTATIONS = {
  physique: { nom: 'physique', effet: 'le prochain coup au corps à corps fera moins mal', trace: '<path d="M8 1.5 13.5 4v4.2c0 3-2.2 5.2-5.5 6.3-3.3-1.1-5.5-3.3-5.5-6.3V4z"/>' },
  projectile: { nom: 'projectile', effet: 'la prochaine esquive ira plus loin', trace: '<path d="M1.5 5h5V2l8 6-8 6v-3h-5z"/>' },
  aerienne: { nom: 'aérienne', effet: 'le prochain saut montera plus haut', trace: '<path d="M8 1.5 14 8h-3.5v6.5h-5V8H2z"/>' },
};
const auxiliaire = ({ moveset: { coups, commandes } }) => Object.values(commandes.speciale ?? {}).map((id) => coups[id]).find((coup) => coup?.recharge); // coup à attendre avant de le refaire

// Du blanc au rouge sombre, `t` de 0 à 1.
const chaleur = (t) => `hsl(${Math.round(52 - 52 * t)} 100% ${Math.round(t < 0.75 ? 96 - 52 * t : 57 - 60 * (t - 0.75))}%)`;

export class Hud {
  // `fiches` et `camps` : le personnage et le joueur de chaque combattant, dans l'ordre (voir camps.js).
  constructor(racine, monde, fiches, camps, reglages, surPause) {
    this.racine = racine;
    racine.classList.remove('termine');
    this.reglages = reglages;
    this.fiches = fiches;
    this.entrainement = monde.regles.mode === 'entrainement';
    this.aDeux = camps[1].jeton === 'J2'; // l'aide des commandes ne parle qu'à une personne : à deux, elle se tait
    const jauge = (genre, titre, texte) => `<span class="jauge jauge-${genre}" title="${titre}"><i></i><b>${texte}</b></span>`;
    // Celle qui lui est propre est une barre, rangée avec les autres ; l'élan, lui, est un cercle, à côté du portrait.
    const propre = ({ moveset: { jauge: sienne } }, cercle) => (sienne && (sienne.genre === 'elan') === (cercle === 'elan') ? jauge(sienne.genre, sienne.nom, JAUGES[sienne.genre]) : '');
    racine.innerHTML = `
      <div class="ecran-cinema"></div>
      <div class="eclair"></div>
      <p class="titre-coup"></p>
      <section class="aide"></section>
      <button class="bouton-pause" type="button">❚❚ <span>Pause</span> <small>Échap / ${motBouton(9)}</small></button>
      <p class="chrono" hidden></p>
      <p class="annonce"></p>
      <section class="scores">${monde.combattants.map((c, i) => `
        <div class="carte carte-${c.id}${i % 2 ? ' carte-droite' : ''}" style="--teinte:${couleurDe(fiches[i], camps[i].teinte)}">
          <p class="serie"><b></b><small></small></p>
          <img src="${portrait(fiches[i].id, camps[i].teinte).tete}" alt="" draggable="false">
          <strong></strong>
          ${propre(fiches[i], 'elan')}
          <div class="colonne">
            <span class="nom"><em>${camps[i].jeton}</em> ${echapper(camps[i].pseudo ?? fiches[i].nom)}</span>
            <span class="detail"></span>
            <span class="garde" title="Bouclier"><i></i><i></i><i></i></span>
            <span class="jauges">
              ${propre(fiches[i])}
              ${fiches[i].moveset.jauge?.adaptations ? '<span class="adaptation" hidden></span>' : ''}
              ${auxiliaire(fiches[i]) ? jauge('recharge', `${auxiliaire(fiches[i]).nom} : recharge`, auxiliaire(fiches[i]).etiquette) : ''}
              ${fiches[i].moveset.commandes.speciale?.final ? jauge('finale', 'Smash Final', 'Smash Final') : ''}
            </span>
          </div>
        </div>`).join('')}</section>`;
    const pause = racine.querySelector('.bouton-pause');
    // Ne pas lui donner le focus : Espace (saut) l'activerait ensuite.
    pause.addEventListener('mousedown', (e) => e.preventDefault());
    pause.addEventListener('click', surPause);
    this.cartes = [...racine.querySelectorAll('.carte')].map((carte) => ({
      carte, vu: {}, sante: null, fort: carte.querySelector('strong'), detail: carte.querySelector('.detail'), garde: carte.querySelector('.garde'),
      serie: carte.querySelector('.serie'), propre: carte.querySelector('.jauge:not(.jauge-finale, .jauge-recharge)'), finale: carte.querySelector('.jauge-finale'), recharge: carte.querySelector('.jauge-recharge'),
      adaptation: carte.querySelector('.adaptation'),
    }));
    // Au-dessus de chacun, à deux : qui est qui.
    this.etiquettes = (this.aDeux ? camps : []).map(({ cle, jeton, pseudo }) => {
      const etiquette = document.createElement('b');
      etiquette.className = `etiquette etiquette-${cle}`;
      etiquette.textContent = pseudo ?? jeton;
      racine.append(etiquette);
      return etiquette;
    });
    this.auxiliaires = fiches.map(auxiliaire);
    this.chrono = racine.querySelector('.chrono');
    this.annonce = racine.querySelector('.annonce');
    this.voileCinema = racine.querySelector('.ecran-cinema');
    this.aide = racine.querySelector('.aide');
    this.afficherAide();
  }

  afficherAide() {
    const { aide } = this;
    aide.hidden = !this.reglages.aide || this.aDeux;
    this.cadreAide = null;
    const manette = (id) => (this.reglages.manette[id] ?? []).map((i) => icone(i, true)).join(' ');
    const clavier = (id) => this.reglages.clavier[id].map((c) => `<kbd>${echapper(nomTouche(c))}</kbd>`).join(' ');
    const { commandes } = this.fiches[0].moveset;
    const lignes = ACTIONS.filter((a) => !a.clavierSeul && (this.entrainement || a.id !== 'reinitialiser') && (a.id !== 'speciale' || commandes.speciale))
      .map(({ id, nom }) => `<tr><td>${nom}</td><td>${clavier(id)}</td><td>${manette(id)}</td></tr>`);
    // Les quatre directions de smash tiennent sur une ligne.
    const fleches = ['smashGauche', 'smashHaut', 'smashBas', 'smashDroite'].map(clavier).join(' ');
    lignes.push(`<tr><td>Smash, projection</td><td>${fleches}</td><td>Stick droit</td></tr>`);
    lignes.push(`<tr><td>Roulade</td><td>${clavier('bouclier')} + direction</td><td>${manette('bouclier')} + direction</td></tr>`);
    lignes.push(`<tr><td>Frapper en saisie</td><td>${clavier('rapide')}</td><td>${manette('rapide')}</td></tr>`);
    lignes.push('<tr><td>Se dégager</td><td>gauche / droite, vite</td><td>stick ← →</td></tr>');
    if (this.entrainement) lignes.push('<tr><td>Zones de frappe</td><td><kbd>H</kbd></td><td></td></tr>');
    lignes.push('<tr><td colspan="3">Tous les coups : Pause, puis « Liste des coups »</td></tr>');
    aide.innerHTML = `<table><tr><th></th><th>Clavier</th><th>Manette</th></tr>${lignes.join('')}</table>`;
  }

  // L'aide s'efface quand un combattant passe derrière. `lieux` : leur place à l'écran, voir CameraJeu.place.
  degager(lieux) {
    const { aide } = this;
    if (aide.hidden) return;
    const { largeur: l, hauteur: h } = ecran;
    if (this.cadreAide?.l !== l || this.cadreAide.h !== h) {
      const { right, bottom } = aide.getBoundingClientRect();
      this.cadreAide = { l, h, droite: right / l + 0.03, bas: bottom / h + 0.07 };
    }
    const { droite, bas } = this.cadreAide;
    const derriere = lieux.some(([x, y]) => x < droite && y < bas);
    if (derriere === this.derriere) return;
    this.derriere = derriere;
    aide.classList.toggle('discrete', derriere);
  }

  // Place les étiquettes au-dessus des têtes. `lieux` : un par combattant, comme pour `degager` ; `null` : il n'est pas là.
  // Au bord de l'écran, elles disent encore où est passé celui qu'on ne voit plus.
  suivre(lieux) {
    const { largeur: l, hauteur: h } = ecran;
    this.etiquettes.forEach((etiquette, i) => {
      etiquette.hidden = !lieux[i];
      if (!lieux[i]) return;
      const [x, y] = lieux[i];
      etiquette.style.transform = `translate(${Math.round(Math.min(Math.max(x, 0.03), 0.97) * l)}px, ${Math.round(Math.min(Math.max(y, 0.08), 0.95) * h)}px) translate(-50%, -100%)`;
    });
  }

  // Appelée à chaque image : la page n'est touchée que là où une valeur a changé.
  maj(monde, annonce, bilan) {
    const { mode, pv } = monde.regles;
    monde.combattants.forEach((c, i) => {
      const e = this.cartes[i];
      const change = (cle, valeur) => e.vu[cle] !== valeur && ((e.vu[cle] = valeur), true);
      const sante = mode === 'pv' ? Math.ceil(c.pvRestants) : Math.round(c.pourcentage);
      if (change('sante', sante)) {
        const part = mode === 'pv' ? 1 - sante / pv : Math.min(sante / 150, 1);
        e.fort.innerHTML = `${sante}<small>${mode === 'pv' ? 'PV' : '%'}</small>`;
        e.carte.style.setProperty('--chaleur', chaleur(part));
        const recu = e.sante === null ? 0 : (sante - e.sante) * (mode === 'pv' ? -1 : 1);
        if (recu > 0) this.accuser(e, recu);
        e.sante = sante;
      }
      if (mode === 'vies' && change('vies', c.vies)) {
        e.detail.innerHTML = c.vies > VIES_MAX ? `<b>× ${c.vies}</b>` : c.vies > 0 ? '<i></i>'.repeat(c.vies) : '<b>K.O.</b>';
      }
      if (mode === 'temps' && change('score', c.kos - c.chutes)) e.detail.innerHTML = `<b>Score ${c.kos - c.chutes}</b>`;
      if (change('garde', c.bouclier)) {
        e.garde.dataset.reste = c.bouclier;
        [...e.garde.children].forEach((pan, k) => pan.classList.toggle('perdu', k >= c.bouclier));
      }
      this.majJauge(e.propre, c.jauge, c.auraPleine);
      const { noms } = c.moveset.jauge ?? {};
      if (noms && change('palier', palierEvolution(c) || palierElan(c) || palierReveil(c))) this.nommerPalier(e, noms, e.vu.palier);
      if (c.moveset.jauge?.genre === 'reveil') this.majReveil(e, c, change);
      if (e.adaptation && change('adaptation', c.adaptation)) this.noterAdaptation(e, c.adaptation);
      this.majJauge(e.finale, c.smashFinal ? 100 : c.jaugeFinale);
      if (e.recharge) this.majJauge(e.recharge, 100 * (1 - (c.recharges[this.auxiliaires[i].nom] ?? 0) / this.auxiliaires[i].recharge));
      this.majSerie(e, bilan?.[i]);
    });
    const s = monde.imagesRestantes === null ? null : Math.max(0, Math.ceil(monde.imagesRestantes / 60));
    if (this.secondes !== s) {
      this.secondes = s;
      this.chrono.hidden = s === null;
      this.chrono.classList.toggle('presse', s !== null && s <= 10);
      if (s !== null) this.chrono.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    if (this.annonce.textContent !== annonce) {
      this.annonce.textContent = annonce;
      if (annonce) this.annonce.animate([{ transform: 'scale(2.6) skewX(-12deg)', opacity: 0, filter: 'blur(10px)' }, { transform: 'scale(0.94)', opacity: 1, filter: 'none', offset: 0.7 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    }
  }

  // Le pourcentage encaisse aussi : il saute d'autant plus que le coup était fort.
  accuser({ fort, carte }, recu) {
    const f = Math.min(1, 0.25 + recu / 22);
    const saut = (x, y, taille) => ({ transform: `translate(${x * f}px, ${y * f}px) scale(${1 + taille * f})` });
    fort.animate([{ ...saut(-9, 3, 0.55), filter: 'brightness(3)' }, saut(10, -5, 0.4), saut(-7, 2, 0.24), saut(4, -1, 0.1), { transform: 'none', filter: 'none' }], { duration: 170 + 230 * f, easing: 'ease-out' });
    if (recu >= 12) carte.animate([saut(-5, 4, 0), saut(5, -3, 0), saut(-2, 1, 0), { transform: 'none' }], { duration: 240 });
  }

  // Enchaînement en cours, affiché au-dessus de celui qui frappe.
  majSerie({ serie, vu }, compte) {
    const nombre = compte?.serie ?? 0;
    if (vu.serie === nombre) return;
    const monte = nombre > (vu.serie ?? 0);
    vu.serie = nombre;
    if (nombre < 2) {
      serie.style.transitionDelay = `${SOUFFLE}ms`;
      serie.classList.remove('visible');
      return;
    }
    serie.style.transitionDelay = '0ms';
    serie.classList.add('visible');
    serie.querySelector('b').textContent = `${nombre} coups`;
    serie.querySelector('small').textContent = `${Math.round(compte.degatsSerie)} de dégâts`;
    if (monte) serie.querySelector('b').animate([{ transform: 'scale(1.7)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
  }

  // Sombre au départ, elle se remplit, bat quand elle est presque pleine, puis devient dorée.
  // `active` : elle a été remplie et se dépense par parts ; elle reste brillante jusqu'à la dernière.
  majJauge(element, valeur, active = false) {
    if (!element) return;
    const arrondi = Math.floor(valeur);
    const etat = `${arrondi}${active ? ' active' : ''}`;
    if (element.dataset.etat === etat) return;
    element.dataset.etat = etat;
    element.style.setProperty('--part', arrondi / 100);
    element.classList.toggle('presque', arrondi >= 70 && arrondi < 100 && !active);
    element.classList.toggle('pleine', arrondi >= 100 || active);
  }

  // Un palier d'évolution, ou d'élan : la jauge porte son nom.
  nommerPalier({ propre }, noms, palier) {
    propre.dataset.palier = palier;
    propre.querySelector('b').textContent = noms[palier];
    if (palier) propre.animate([{ filter: 'brightness(3)' }, { filter: 'none' }], { duration: 420, easing: 'ease-out' });
  }

  // La jauge de réveil donne aussi son pourcentage, jusqu'au dernier dixième.
  majReveil({ propre }, c, change) {
    const valeur = c.jauge < 1 ? '0,1' : Math.floor(c.jauge);
    if (change('reveil', valeur) | change('las', c.fatigue > 0)) {
      propre.querySelector('b').textContent = `${c.fatigue > 0 ? 'Fatigué' : c.moveset.jauge.noms[palierReveil(c)]} ${valeur} %`;
      propre.classList.toggle('las', c.fatigue > 0);
    }
  }

  // Ce qu'il a retenu du dernier coup analysé ; rien une fois qu'il s'en est servi.
  noterAdaptation({ adaptation }, categorie) {
    adaptation.hidden = !categorie;
    if (!categorie) return;
    const { nom, effet, trace } = ADAPTATIONS[categorie];
    adaptation.title = `Adaptation ${nom} : ${effet}`;
    adaptation.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${trace}</svg>`;
    adaptation.animate([{ transform: 'scale(2.2)', filter: 'brightness(3)' }, { transform: 'none', filter: 'none' }], { duration: 260, easing: 'ease-out' });
  }

  // Éclair plein écran ; redémarre l'animation à chaque appel.
  eclair(genre) {
    const element = this.racine.querySelector('.eclair');
    element.className = 'eclair';
    void element.offsetWidth;
    element.classList.add(genre);
  }

  titre(texte, teinte) {
    const element = this.racine.querySelector('.titre-coup');
    element.textContent = texte;
    element.style.setProperty('--teinte', teinte);
    element.classList.remove('visible');
    void element.offsetWidth;
    element.classList.add('visible');
  }

  // Fin du combat : un éclair, puis la place est laissée au gagnant et aux résultats.
  sacrer() {
    this.racine.classList.add('termine');
    this.eclair('blanc');
  }

  cinema(actif) {
    this.voileCinema.classList.toggle('actif', actif);
  }
}
