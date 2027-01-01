// Ce que tous les écrans de choix des combattants partagent, en solo comme à plusieurs : la grille des icônes, et le portrait
// de chaque carte, remplacé par un logo tant qu'il n'est pas chargé.
import { PERSONNAGES } from '../data/personnages.js';
import { portrait } from '../render/portraits.js';
import { echapper } from './libelles.js';

// Colonnes et rangées qui remplissent la place, pour `nombre` icônes. `debout` : un écran plus haut que large.
export function grille(nombre, debout = false) {
  const colonnes = debout ? Math.min(nombre, nombre > 15 ? 4 : 3) : Math.ceil(nombre / (nombre > 16 ? 3 : nombre > 4 ? 2 : 1));
  return [colonnes, Math.ceil(nombre / colonnes)];
}

export function roster() {
  const [c, r] = grille(PERSONNAGES.length);
  const [cd, rd] = grille(PERSONNAGES.length, true);
  return `<div class="roster" data-grille style="--c:${c};--r:${r};--c-debout:${cd};--r-debout:${rd}">${PERSONNAGES.map((p) => `<button class="nav case" type="button" data-id="${p.id}" style="--teinte:${p.teinte}" data-muet>
        <span class="cadre"><img src="${portrait(p.id).tete}" alt="" draggable="false"></span><strong>${echapper(p.nom)}</strong><span class="jetons"></span></button>`).join('')}</div>`;
}

// Le portrait d'une carte, et le logo qui le remplace pendant qu'il charge.
export const PORTRAIT = '<img alt="" draggable="false"><span class="logo-attente" aria-hidden="true">LMAO</span>';

// Met le portrait d'un personnage sur sa carte. Un navigateur garde l'ancienne image à l'écran tant que la nouvelle n'est pas
// lue : on la cache (classe `charge`) dès que le personnage change. Pour une simple teinte, elle peut rester.
export function montrerPortrait(carte, id, teinte) {
  const image = carte.querySelector('img');
  const source = portrait(id, teinte).corps;
  const voulu = `${id} ${teinte}`;
  if (image.dataset.voulu === voulu) return Promise.resolve();
  if (image.dataset.id !== id) carte.classList.add('charge');
  Object.assign(image.dataset, { voulu, id });
  image.src = source;
  const fini = (lue) => {
    if (image.dataset.voulu !== voulu) return; // un autre choix a été fait entre-temps
    carte.classList.remove('charge');
    if (!lue) Object.assign(image.dataset, { voulu: '', id: '' }); // le prochain passage réessaiera
  };
  return image.decode().then(() => fini(true), () => fini(false));
}
