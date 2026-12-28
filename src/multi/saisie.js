// Écrire un pseudo à la manette, au doigt, à la souris ou au clavier. La grille de lettres est dans le jeu : le clavier
// du téléphone, qui cacherait la moitié de l'écran, ne s'ouvre jamais.
import { echapper } from '../ui/libelles.js';
import { LONGUEUR, joli, propre } from './pseudos.js';

const LETTRES = [...'AZERTYUIOPQSDFGHJKLMWXCVBNÉÈÇÀ1234567890ÊÏÔ-’.'];

export class Saisie {
  // `accepter(pseudo)` renvoie ce qui ne va pas, ou rien si le pseudo convient. `bouton` : le mot du bouton qui valide.
  constructor({ menus, navigation, jeu }, { accepter, bouton, valeur = '' }) {
    Object.assign(this, { menus, navigation, jeu, accepter, bouton, texte: valeur });
    this.tape = false; // on écrit avec les touches du clavier : Entrée valide alors le pseudo, et non la lettre choisie
  }

  get html() {
    return `<section class="saisie">
      <div class="champ"><output></output><button class="nav" type="button" data-touche="valider" data-muet>${this.bouton}</button></div>
      <p class="info"></p>
      <div class="lettres">${LETTRES.map((l) => `<button class="nav" type="button" data-touche="${l}" data-muet>${l}</button>`).join('')}
        <button class="nav double" type="button" data-touche=" " data-muet>Espace</button><button class="nav double" type="button" data-touche="effacer" data-muet>Effacer</button></div></section>`;
  }

  // Pour le pied de l'écran.
  get aide() {
    return `<span><kbd>L1</kbd> effacer</span><span><kbd>R1</kbd> ${this.bouton.toLowerCase()}</span>`;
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
    const texte = propre(this.texte + lettre);
    if (texte === this.texte) return;
    this.texte = texte;
    this.jeu.son('curseur');
    this.maj();
  }

  effacer() {
    if (!this.texte) return;
    this.texte = [...this.texte].slice(0, -1).join('');
    this.jeu.son('curseur');
    this.maj();
  }

  valider() {
    const pseudo = joli(this.texte);
    const refus = pseudo ? this.accepter(pseudo) : 'Écrivez d’abord un pseudo.';
    if (!refus) this.texte = '';
    this.jeu.son(refus ? 'retour' : 'pret');
    if (this.zone.isConnected) this.maj(refus);
  }

  maj(refus) {
    const { zone, texte } = this;
    // Une espace en fin de frappe se voit déjà.
    zone.querySelector('output').innerHTML = `${echapper(joli(texte))}${/ $/.test(texte) ? '&nbsp;' : ''}<i></i>`;
    zone.querySelector('.info').textContent = refus || (texte ? `${[...texte].length} / ${LONGUEUR}` : 'Avec les lettres, ou un clavier.');
    zone.classList.toggle('refus', Boolean(refus));
  }
}
