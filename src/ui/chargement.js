// Affiche du combat, montrée pendant la lecture des modèles et de l'arène.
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

  ouvrir(arene, [joueur, adversaire]) {
    this.actif = true;
    this.fin = performance.now() + DUREE_MIN;
    const cote = (fiche, camp, nom) => `<figure class="affiche affiche-${camp}" style="--teinte:${fiche.teinte}">
      <div><img src="${portrait(fiche.id, camp === 'adversaire').corps}" alt="" draggable="false"></div>
      <figcaption><small>${nom}</small><strong>${echapper(fiche.nom)}</strong></figcaption></figure>`;
    this.racine.innerHTML = `<img class="lieu" src="${adresse(`arenes/${arene.id}-vignette.webp`)}" alt="">
      ${cote(joueur, 'joueur', 'Joueur 1')}${cote(adversaire, 'adversaire', 'Mannequin')}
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
