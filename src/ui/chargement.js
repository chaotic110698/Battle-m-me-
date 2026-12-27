// Affiche du combat, montrée pendant la lecture des modèles et de l'arène.
import { portrait } from '../render/portraits.js';
import { avancement } from '../render/ressources.js';
import { echapper } from './libelles.js';

const DUREE_MIN = 900; // ms : le temps de lire l'affiche

export class Chargement {
  constructor(racine) {
    this.racine = racine;
    this.actif = false;
  }

  ouvrir(arene, [joueur, adversaire]) {
    this.actif = true;
    this.debut = performance.now();
    const cote = (fiche, camp, nom) => `<figure class="affiche-${camp}" style="--teinte:${fiche.teinte}">
      <img src="${portrait(fiche.id, camp === 'adversaire').corps}" alt="" draggable="false">
      <figcaption><small>${nom}</small><strong>${echapper(fiche.nom)}</strong></figcaption></figure>`;
    this.racine.innerHTML = `${cote(joueur, 'joueur', 'Joueur 1')}<b class="versus">VS</b>${cote(adversaire, 'adversaire', 'Mannequin')}
      <p>${echapper(arene.nom)}</p><div class="barre"><i></i></div>`;
    this.barre = this.racine.querySelector('.barre i');
    this.racine.className = 'visible';
  }

  maj() {
    if (this.actif) this.barre.style.transform = `scaleX(${avancement()})`;
  }

  // Attend que l'affiche ait été vue, puis la retire en fondu.
  async fermer() {
    await new Promise((fin) => { setTimeout(fin, Math.max(0, this.debut + DUREE_MIN - performance.now())); });
    this.actif = false;
    this.racine.className = '';
  }
}
