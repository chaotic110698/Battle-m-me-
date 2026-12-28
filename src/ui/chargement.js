// Affiche du combat, montrée pendant la lecture des modèles et de l'arène.
import { couleurDe } from '../data/teintes.js';
import { portrait } from '../render/portraits.js';
import { adresse, avancement } from '../render/ressources.js';
import { echapper } from './libelles.js';

const DUREE_MIN = 1500; // ms : le temps de lire l'affiche
const DUREE_VOILE = 180; // ms : fondu au noir avant une revanche

const pause = (ms) => new Promise((fin) => { setTimeout(fin, Math.max(0, ms)); });

export class Chargement {
  constructor(racine) {
    this.racine = racine;
    this.actif = false;
  }

  // `fiches` et `camps` : le personnage et le joueur de chaque côté (voir camps.js).
  ouvrir(arene, fiches, camps) {
    this.actif = true;
    this.fin = performance.now() + DUREE_MIN;
    const cotes = camps.map(({ cle, nom, teinte }, i) => `<figure class="affiche affiche-${cle}" style="--teinte:${couleurDe(fiches[i], teinte)}">
      <div><img src="${portrait(fiches[i].id, teinte).corps}" alt="" draggable="false"></div>
      <figcaption><small>${echapper(nom)}</small><strong>${echapper(fiches[i].nom)}</strong></figcaption></figure>`);
    this.racine.innerHTML = `<img class="lieu" src="${adresse(`arenes/${arene.id}-vignette.webp`)}" alt="">
      ${cotes.join('')}
      <b class="versus">VS</b><p>${echapper(arene.nom)}</p><div class="barre"><i></i></div>`;
    this.barre = this.racine.querySelector('.barre i');
    this.racine.className = 'visible';
  }

  // Simple fondu au noir : tout est déjà chargé.
  voiler() {
    this.actif = true;
    this.fin = 0;
    this.barre = null;
    this.racine.innerHTML = '';
    this.racine.className = 'visible voile-noir';
    return pause(DUREE_VOILE);
  }

  maj() {
    if (this.actif && this.barre) this.barre.style.transform = `scaleX(${avancement()})`;
  }

  // Attend que l'affiche ait été vue, puis la retire en fondu.
  async fermer() {
    await pause(this.fin - performance.now());
    this.actif = false;
    this.racine.classList.remove('visible');
  }
}
