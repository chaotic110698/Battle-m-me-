// Écrire un pseudo ou un code à la manette, au doigt, à la souris ou au clavier. La grille de lettres est dans le jeu : le
// clavier du téléphone, qui cacherait la moitié de l'écran, ne s'ouvre jamais.
import { echapper, icone } from '../ui/libelles.js';
import { LONGUEUR, joli, propre } from './pseudos.js';

// Ce qu'on écrit. `net` : ce qui reste d'une frappe en cours ; `beau` : le texte tel qu'on le retient ; `cases` : autant de
// signes exactement, et le dernier valide tout seul.
export const PSEUDO = { lettres: [...'AZERTYUIOPQSDFGHJKLMWXCVBNÉÈÇÀ1234567890ÊÏÔ-’.'], net: propre, beau: joli, consigne: 'Avec les lettres, ou un clavier.' };

export class Saisie {
  // `accepter(texte)` renvoie ce qui ne va pas, ou rien si le texte convient. `bouton` : le mot du bouton qui valide.
  constructor({ menus, navigation, jeu }, { accepter, bouton, valeur = '', genre = PSEUDO }) {
    Object.assign(this, { menus, navigation, jeu, accepter, bouton, texte: valeur, genre });
    this.tape = false; // on écrit avec les touches du clavier : Entrée valide alors le pseudo, et non la lettre choisie
  }

  get html() {
    const { genre: { lettres, cases }, bouton } = this;
    const touche = (valeur, texte, classe = '') => `<button class="nav${classe}" type="button" data-touche="${valeur}" data-muet>${texte}</button>`;
    return `<section class="saisie">
      <div class="champ"><output></output>${cases ? '' : touche('valider', bouton)}</div>
      <p class="info"></p>
      <div class="lettres">${lettres.map((l) => touche(l, l)).join('')}
        ${cases ? '' : touche(' ', 'Espace', ' double')}${touche('effacer', 'Effacer', ' double')}</div></section>`;
  }

  // Pour le pied de l'écran.
  get aide() {
    return `<span>${icone(4)} effacer</span>${this.genre.cases ? '' : `<span>${icone(5)} ${this.bouton.toLowerCase()}</span>`}`;
  }

  // Une fois l'écran affiché.
  brancher() {
    const { menus, navigation } = this;
    this.zone = menus.racine.querySelector('.saisie');
    menus.clic('[data-touche]', ({ dataset: { touche } }) => {
      this.tape = false;
      if (touche === 'valider') this.valider();
      else if (touche === 'effacer') this.effacer();
      else this.ecrire(touche);
    });
    navigation.epaules = (sens) => (sens > 0 ? this.valider() : this.effacer());
    navigation.frappe = (e) => this.frapper(e);
    this.maj();
  }

  // Une touche du clavier ; renvoie faux si elle ne sert pas à écrire.
  frapper({ key, repeat }) {
    if (key === 'Backspace') this.effacer();
    else if (key === 'Enter' && this.tape) !repeat && this.valider();
    else if (key.length === 1 && (key !== ' ' || this.tape)) {
      this.tape = true;
      this.ecrire(key);
    } else {
      this.tape = false;
      return false;
    }
    return true;
  }

  ecrire(lettre) {
    const { net, cases } = this.genre;
    const texte = net(this.texte + lettre);
    if (texte === this.texte) return;
    this.texte = texte;
    this.jeu.son('curseur');
    this.maj();
    if (texte.length === cases) this.valider();
  }

  effacer() {
    if (!this.texte) return;
    this.texte = [...this.texte].slice(0, -1).join('');
    this.jeu.son('curseur');
    this.maj();
  }

  valider() {
    const { cases, beau } = this.genre;
    const texte = beau(this.texte);
    if (cases && texte.length < cases) return;
    const refus = texte ? this.accepter(texte) : 'Écrivez d’abord un pseudo.';
    if (!refus) this.texte = '';
    this.jeu.son(refus ? 'retour' : 'pret');
    if (this.zone.isConnected) this.maj(refus);
  }

  maj(refus) {
    const { zone, texte, genre: { beau, consigne, cases } } = this;
    // Une espace en fin de frappe se voit déjà.
    zone.querySelector('output').innerHTML = cases ? Array.from({ length: cases }, (_, i) => `<b>${texte[i] ?? ''}</b>`).join('')
      : `${echapper(beau(texte))}${/ $/.test(texte) ? '&nbsp;' : ''}<i></i>`;
    zone.querySelector('.info').textContent = refus || (texte && !cases ? `${[...texte].length} / ${LONGUEUR}` : consigne);
    zone.classList.toggle('refus', Boolean(refus));
  }
}
