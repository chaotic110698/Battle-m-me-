// Écrans de chargement : celui de l'ouverture, déjà écrit dans index.html pour se voir avant même que le code soit lu,
// et le passage vers un combat. Leur barre suit les fichiers réellement lus.
import { couleurDe } from '../data/teintes.js';
import { portrait } from '../render/portraits.js';
import { adresse, avancement, releve } from '../render/ressources.js';
import { echapper } from './libelles.js';

const DUREE_VOILE = 180; // ms : fondu au noir avant un combat
const DELAI_AFFICHE = 300; // ms : un combat prêt avant cela n'a pas besoin d'affiche
const DUREE_MIN = 700; // ms : une affiche montrée ne disparaît pas dans un éclair
const DUREE_FONDU = 400; // ms : un peu plus que le fondu de sortie (style.css)

const pause = (ms) => new Promise((fin) => { setTimeout(fin, Math.max(0, ms)); });

export class Chargement {
  constructor(racine) {
    this.racine = racine;
    this.actif = false; // un combat se prépare
    this.montree = null; // depuis quand l'affiche se voit
    this.suivre();
  }

  // L'écran d'ouverture est-il encore là ?
  get ouverture() {
    return this.racine.matches('.ouverture.visible');
  }

  suivre() {
    this.barre = this.racine.querySelector('.barre i');
    this.part = 0;
    this.etape(0.9); // le reste : la mise en place de la scène
  }

  // Les fichiers demandés à partir d'ici mènent la barre jusqu'à `but`, de 0 à 1.
  etape(but) {
    this.depart = this.part;
    this.but = but;
    this.depuis = releve();
  }

  // Passage vers un combat : un fondu au noir, puis l'affiche si la suite se fait attendre.
  // `fiches` et `camps` : le personnage et le joueur de chaque côté (voir camps.js).
  ouvrir(arene, fiches, camps) {
    this.actif = true;
    this.montree = null;
    this.racine.innerHTML = '';
    this.racine.className = 'visible voile-noir';
    this.suivre();
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.afficher(arene, fiches, camps), DELAI_AFFICHE);
    return pause(DUREE_VOILE);
  }

  afficher(arene, fiches, camps) {
    this.montree = performance.now();
    const cotes = camps.map(({ cle, nom, teinte }, i) => `<figure class="affiche affiche-${cle}" style="--teinte:${couleurDe(fiches[i], teinte)}">
      <div><img src="${portrait(fiches[i].id, teinte).corps}" alt="" draggable="false"></div>
      <figcaption><small>${echapper(nom)}</small><strong>${echapper(fiches[i].nom)}</strong></figcaption></figure>`);
    this.racine.innerHTML = `<img class="lieu" src="${adresse(`arenes/${arene.id}-vignette.webp`)}" alt="">
      ${cotes.join('')}
      <b class="versus">VS</b><p>${echapper(arene.nom)}</p><div class="barre"><i></i></div>`;
    this.barre = this.racine.querySelector('.barre i');
    this.racine.className = 'visible';
  }

  // À chaque image. La barre ne recule jamais, même si de nouveaux fichiers sont demandés en route.
  maj() {
    if (!this.barre) return;
    this.part = Math.max(this.part, this.depart + (this.but - this.depart) * avancement(this.depuis));
    this.barre.style.transform = `scaleX(${this.part})`;
  }

  // Retire l'écran en fondu, puis oublie ses images : un téléphone a besoin de cette mémoire.
  async fermer() {
    clearTimeout(this.minuteur);
    if (this.montree !== null) await pause(this.montree + DUREE_MIN - performance.now());
    this.actif = false;
    if (this.barre) this.barre.style.transform = 'scaleX(1)';
    this.barre = null;
    this.racine.classList.remove('visible');
    this.minuteur = setTimeout(() => { this.racine.innerHTML = ''; }, DUREE_FONDU);
  }

  // Le jeu ne peut pas démarrer : on le dit, au lieu de laisser croire qu'il charge encore.
  echouer(texte) {
    this.barre = null;
    this.racine.querySelector('.barre').remove();
    this.racine.querySelector('p').textContent = texte;
  }
}
