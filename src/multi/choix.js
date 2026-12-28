// Choix des combattants à deux : chacun s'installe en appuyant sur ✕, promène sa propre main et pose son jeton.
// La souris suit le joueur du clavier, le doigt celui de l'écran tactile : tous les deux choisissent en même temps.
import { ecran } from '../ecran.js';
import { PERSONNAGES, personnage } from '../data/personnages.js';
import { NOMBRE_TEINTES, TEINTES, couleurDe } from '../data/teintes.js';
import { sauverReglages } from '../reglages.js';
import { portrait } from '../render/portraits.js';
import { camps } from '../ui/camps.js';
import { echapper } from '../ui/libelles.js';
import { VITESSE_MAIN } from '../ui/navigation.js';
import { CLAVIER, ECRAN } from './appareils.js';

const CAMPS = ['joueur', 'adversaire'];
const DELAI_DEPART = 350; // ms : un double appui sur un personnage ne lance pas le combat
const hexa = (couleur) => `#${couleur.toString(16).padStart(6, '0')}`;

export class Choix {
  // `duel` : [{ nom, pseudo, appareil }, …], déjà installés ; sinon le premier est celui qui a ouvert cet écran.
  // `initiaux` : [[personnage, teinte] | null, …], où se posent d'abord les mains. `retenir` : reçoit de même ce qui a été
  // pris ; sans elle, c'est la mémoire de cet appareil.
  constructor({ menus, navigation, reglages, jeu, appareils }, { arene, regles, retour, duel = null, initiaux = [], retenir = null }) {
    Object.assign(this, { menus, navigation, reglages, jeu, appareils, arene, regles, retour, retenir });
    this.choix = { ...reglages.duel.personnages };
    this.memoire = structuredClone(reglages.duel.teintes); // la dernière teinte prise avec chaque personnage
    for (const [i, pris] of initiaux.entries()) if (pris) [this.choix[CAMPS[i]], this.memoire[CAMPS[i]][pris[0]]] = pris;
    // `provisoire` : on suppose que c'est lui ; quelqu'un d'autre peut encore prendre sa place.
    this.places = CAMPS.map((_, i) => ({ nom: `Joueur ${i + 1}`, pseudo: null, appareil: null, provisoire: false, pose: false, vise: null, x: 0, y: 0, ...duel?.[i] }));
    if (!duel) Object.assign(this.places[0], { appareil: appareils.dernier, provisoire: true });
    this.souris = navigation.position;
    this.precedent = performance.now();
    this.poseA = 0;
    appareils.oublier();
    this.ouvrir();
  }

  get pret() {
    return this.places.every((p) => p.appareil && p.pose);
  }

  // Qui joue dans chaque camp, avec sa teinte (voir ui/camps.js).
  get presents() {
    const [joueur, adversaire] = CAMPS.map((cle) => this.memoire[cle][this.choix[cle]]);
    return camps({ ...this.choix, teintes: { joueur, adversaire }, duel: this.places }, this.regles);
  }

  ouvrir() {
    const { menus } = this;
    const main = document.querySelector('#main-curseur svg').outerHTML;
    const auto = this.appareils.tactile ? 'Jouer au doigt' : 'Jouer au clavier';
    menus.racine.style.setProperty('--n', PERSONNAGES.length);
    menus.afficher('ecran personnages a-deux', `${menus.entete('Choix des combattants')}
      <div class="camps">${this.presents.map(({ cle, nom, jeton }, i) => `<div class="nav camp camp-${cle}" data-place="${i}" data-muet>
        <img alt="" draggable="false">
        <div class="invite"><b>Appuyez sur ✕</b><small>${echapper(nom)} : prenez une manette</small><button class="nav prendre" type="button" data-place="${i}" data-muet>${auto}</button></div>
        <div class="fiche"><button class="nav avec" type="button" data-place="${i}" title="Laisser cette place" data-muet></button>
          <span><em class="jeton jeton-${cle}">${jeton}</em> <b>${echapper(nom)}</b></span><strong></strong><small></small></div></div>`).join('')}</div>
      ${CAMPS.map((cle, i) => `<div class="teintes teintes-${cle}"><output></output>
        <div class="palette">${Array.from({ length: NOMBRE_TEINTES }, (_, n) => `<button class="nav teinte" type="button" data-place="${i}" data-teinte="${n}" data-muet></button>`).join('')}</div></div>`).join('')}
      <div class="roster">${PERSONNAGES.map((p) => `<button class="nav case" type="button" data-id="${p.id}" style="--teinte:${p.teinte}" data-muet>
        <span class="cadre"><img src="${portrait(p.id).tete}" alt="" draggable="false"></span><strong>${echapper(p.nom)}</strong><span class="jetons"></span></button>`).join('')}</div>
      <div class="place-depart"><button class="nav depart" type="button" data-muet hidden><span>Prêts à combattre</span><small>Options, ou choisissez ce bandeau</small></button></div>
      ${this.presents.map(({ cle, jeton }) => `<div class="main-duel main-${cle}" hidden><em class="jeton jeton-${cle}">${jeton}</em>${main}</div>`).join('')}
      <footer><span><kbd>✕</kbd> poser son jeton</span><span><kbd>○</kbd> le reprendre, puis laisser sa place</span><span><kbd>L1</kbd> <kbd>R1</kbd> changer de teinte</span></footer>`,
    () => this.retour());
    this.navigation.ceder();
    this.mains = [...menus.racine.querySelectorAll('.main-duel')];
    this.survoles = new Set();
    menus.racine.querySelectorAll('.nav').forEach((e) => e.addEventListener('click', (clic) => {
      clic.stopPropagation(); // un bouton posé sur un camp n'est pas ce camp
      this.cliquer(e);
    }));
    menus.vivant = (maintenant) => this.vivre(maintenant);
    for (const place of this.places) if (place.appareil) this.viser(place);
    this.maj();
  }

  // Une image de plus : chaque appareil fait bouger sa main et appuie pour elle.
  vivre(maintenant) {
    const dt = Math.min((maintenant - this.precedent) / 1000, 0.05);
    this.precedent = maintenant;
    this.appareils.lire(maintenant);
    const ici = this.menus.racine.firstElementChild;
    const parti = () => this.menus.racine.firstElementChild !== ici; // un geste vient de faire quitter l'écran
    this.accueillir(maintenant);
    if (parti()) return;
    for (const [i, place] of this.places.entries()) {
      const gestes = this.appareils.etats.get(place.appareil);
      this.promener(place, gestes, dt);
      for (const commande of gestes?.neufs ?? []) {
        this.agir(i, commande);
        if (parti()) return;
      }
    }
    this.montrerMains();
  }

  // Ceux qui arrivent, et ceux dont la manette s'est débranchée.
  accueillir(maintenant) {
    const { appareils, places } = this;
    for (const place of places) if (place.appareil && !appareils.present(place.appareil)) this.partir(place);
    for (const cle of appareils.demandes(places.map((p) => p.appareil), maintenant)) {
      const place = places.find((p) => !p.appareil) ?? places.find((p) => p.provisoire);
      if (place) this.installer(place, cle);
    }
    // ○ sur une manette encore libre, quand personne ne s'est vraiment installé : on revient en arrière.
    if (places.some((p) => p.appareil && !p.provisoire)) return;
    const libres = [...appareils.etats].filter(([cle]) => !places.some((p) => p.appareil === cle));
    if (libres.some(([, { neufs }]) => neufs.has('retour'))) this.quitter();
  }

  installer(place, appareil) {
    Object.assign(place, { appareil, provisoire: false, pose: false });
    this.appareils.etats.get(appareil)?.neufs.clear(); // cet appui l'installe, et rien de plus
    this.jeu.son('valide');
    this.viser(place);
    this.maj();
  }

  partir(place) {
    Object.assign(place, { appareil: null, provisoire: false, pose: false, vise: null });
    this.jeu.son('retour');
    this.maj();
  }

  quitter() {
    this.jeu.son('retour');
    this.retour();
  }

  // La main se pose sur son personnage.
  viser(place) {
    const cle = CAMPS[this.places.indexOf(place)];
    const r = this.menus.racine.querySelector(`.case[data-id="${this.choix[cle]}"]`).getBoundingClientRect();
    const cote = cle === 'joueur' ? 0.38 : 0.62; // deux mains sur le même personnage restent visibles
    Object.assign(place, { x: r.left + r.width * cote, y: r.top + r.height * 0.55 });
  }

  promener(place, gestes, dt) {
    if (!place.appareil) return;
    const { dx = 0, dy = 0 } = gestes ?? {};
    const vitesse = ecran.largeur * VITESSE_MAIN * dt;
    place.x += dx * vitesse;
    place.y += dy * vitesse;
    // La souris a bougé : la main du clavier la suit.
    if (place.appareil === CLAVIER && this.navigation.position !== this.souris) {
      this.souris = this.navigation.position;
      if (!this.navigation.doigt) Object.assign(place, this.souris);
    }
    place.x = Math.min(Math.max(place.x, 4), ecran.largeur - 4);
    place.y = Math.min(Math.max(place.y, 4), ecran.hauteur - 4);
    let cible = document.elementFromPoint(place.x, place.y)?.closest('.nav:not(.camp)') ?? null;
    if (cible?.matches('.teinte') && this.places[cible.dataset.place] !== place) cible = null; // les teintes de l'autre
    if (cible === place.vise) return;
    place.vise = cible;
    if (cible) this.jeu.son('curseur');
  }

  montrerMains() {
    const vises = new Set();
    this.places.forEach((place, i) => {
      const visible = place.appareil && place.appareil !== ECRAN; // le doigt n'a pas besoin de main
      this.mains[i].hidden = !visible;
      if (!visible) return;
      this.mains[i].style.transform = `translate(${place.x}px, ${place.y}px)`;
      this.mains[i].classList.toggle('vide', place.pose);
      if (place.vise) vises.add(place.vise);
    });
    for (const e of this.survoles) if (!vises.has(e)) e.classList.remove('choisi');
    for (const e of vises) e.classList.add('choisi');
    this.survoles = vises;
    this.menus.racine.classList.toggle('sans-souris', this.places.some((p) => p.appareil === CLAVIER));
  }

  agir(i, commande) {
    const place = this.places[i];
    if (commande === 'valider' && place.vise) this.activer(i, place.vise);
    if (commande === 'retour') this.reprendre(i);
    if (commande === 'precedente') this.teinter(i, -1);
    if (commande === 'suivante') this.teinter(i, 1);
    if (commande === 'pause') this.lancer();
  }

  activer(i, element) {
    const { id, teinte, place } = element.dataset;
    if (element.matches('[data-retour]')) this.quitter();
    else if (element.matches('.depart')) this.lancer();
    else if (element.matches('.avec')) this.partir(this.places[place]);
    else if (element.matches('.case')) this.poser(i, id);
    else if (element.matches('.teinte') && Number(place) === i) this.porter(i, Number(teinte));
  }

  // Un clic ou un doigt : il vaut pour qui joue ainsi, et installe celui qui arrive.
  cliquer(element) {
    if (element.matches('[data-retour]')) return; // déjà suivi par le menu
    const appareil = this.navigation.doigt ? ECRAN : CLAVIER;
    let i = this.places.findIndex((p) => p.appareil === appareil);
    if (element.matches('.depart, .avec')) return this.activer(i, element);
    if (i < 0) {
      const { place } = element.dataset;
      i = place === undefined ? this.places.findIndex((p) => !p.appareil) : Number(place);
      if (i < 0 || this.places[i].appareil || element.matches('.teinte')) return;
      this.installer(this.places[i], appareil);
    }
    if (element.matches('.case, .teinte')) this.activer(i, element);
  }

  // ○ reprend d'abord son jeton, puis laisse sa place ; seul, on revient à l'écran d'avant.
  reprendre(i) {
    const place = this.places[i];
    place.provisoire = false;
    if (place.pose) {
      place.pose = false;
      this.jeu.son('retour');
      this.maj();
    } else if (!place.pseudo && this.places.some((p) => p !== place && p.appareil)) this.partir(place);
    else this.quitter();
  }

  poser(i, id) {
    const place = this.places[i];
    const cle = CAMPS[i];
    // Rappuyer sur son personnage une fois tout prêt : on y va.
    if (this.pret && this.choix[cle] === id) {
      if (performance.now() - this.poseA > DELAI_DEPART) this.lancer();
      return;
    }
    this.choix[cle] = id;
    Object.assign(place, { pose: true, provisoire: false });
    this.poseA = performance.now();
    this.jeu.son('pret');
    this.maj();
    const cadre = this.menus.racine.querySelector(`.camp-${cle}`);
    cadre.classList.remove('choisi-maintenant');
    void cadre.offsetWidth;
    cadre.classList.add('choisi-maintenant');
  }

  // L1 et R1 : la teinte d'avant ou d'après, en sautant celle de l'autre s'ils ont le même personnage.
  teinter(i, sens) {
    const { presents } = this;
    let n = presents[i].teinte;
    do n = (n + sens + NOMBRE_TEINTES) % NOMBRE_TEINTES; while (i && this.choix.joueur === this.choix.adversaire && n === presents[0].teinte);
    this.porter(i, n);
  }

  porter(i, n) {
    if (!this.places[i].pose) return; // on ne sait pas encore qui il sera
    this.memoire[CAMPS[i]][this.choix[CAMPS[i]]] = n;
    this.jeu.son('curseur');
    this.maj();
  }

  lancer() {
    if (!this.pret) return;
    const { reglages, places, choix } = this;
    const [{ teinte: joueur }, { teinte: adversaire }] = this.presents;
    if (this.retenir) this.retenir([[choix.joueur, joueur], [choix.adversaire, adversaire]]);
    else {
      Object.assign(reglages.duel, { personnages: choix, teintes: this.memoire });
      sauverReglages(reglages);
    }
    this.jeu.lancer(this.arene, this.regles, {
      ...choix,
      teintes: { joueur, adversaire },
      duel: places.map(({ nom, pseudo, appareil }) => ({ nom, pseudo, appareil, commandes: this.appareils.commandes(appareil) })),
    });
  }

  maj() {
    const { racine } = this.menus;
    const { presents, choix } = this;
    presents.forEach(({ cle, jeton, teinte }, i) => {
      const { appareil, pose } = this.places[i];
      const fiche = personnage(choix[cle]);
      const camp = racine.querySelector(`.camp-${cle}`);
      camp.classList.toggle('vide', !pose);
      camp.classList.toggle('libre', !appareil);
      camp.style.setProperty('--teinte', pose ? couleurDe(fiche, teinte) : '#5a5190');
      camp.querySelector('img').src = portrait(fiche.id, teinte).corps;
      camp.querySelector('.avec').textContent = appareil ? this.appareils.nom(appareil) : '';
      camp.querySelector('strong').textContent = pose ? fiche.nom : appareil ? 'À choisir' : '';
      camp.querySelector('.fiche small').textContent = pose ? fiche.devise : '';
      camp.querySelector('.prendre').hidden = this.places.some((p) => p.appareil === (this.appareils.tactile ? ECRAN : CLAVIER));
      for (const c of racine.querySelectorAll('.case')) {
        c.querySelector(`.jeton-${cle}`)?.remove();
        if (pose && c.dataset.id === choix[cle]) c.querySelector('.jetons').insertAdjacentHTML('beforeend', `<em class="jeton jeton-${cle}">${jeton}</em>`);
      }
      const palette = racine.querySelector(`.teintes-${cle}`);
      palette.classList.toggle('vide', !pose);
      palette.querySelector('output').textContent = TEINTES[fiche.id][teinte].nom;
      palette.querySelectorAll('.teinte').forEach((bouton, n) => {
        const { nom, pastille: [a, b] } = TEINTES[fiche.id][n];
        bouton.hidden = !pose;
        bouton.title = nom;
        bouton.classList.toggle('portee', n === teinte);
        bouton.classList.toggle('prise', i === 1 && choix.joueur === choix.adversaire && n === presents[0].teinte);
        bouton.style.background = `linear-gradient(135deg, ${hexa(a)} 50%, ${hexa(b)} 50%)`;
      });
    });
    racine.querySelector('.depart').hidden = !this.pret;
  }
}
