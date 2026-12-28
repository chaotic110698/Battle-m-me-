// Ce que les écrans de choix à plusieurs ont en commun : les personnages, les teintes, et le combattant de chaque camp.
import { PERSONNAGES, personnage } from '../data/personnages.js';
import { NOMBRE_TEINTES, TEINTES, couleurDe } from '../data/teintes.js';
import { portrait } from '../render/portraits.js';
import { echapper } from '../ui/libelles.js';

const hexa = (couleur) => `#${couleur.toString(16).padStart(6, '0')}`;

export const roster = () => `<div class="roster">${PERSONNAGES.map((p) => `<button class="nav case" type="button" data-id="${p.id}" style="--teinte:${p.teinte}" data-muet>
        <span class="cadre"><img src="${portrait(p.id).tete}" alt="" draggable="false"></span><strong>${echapper(p.nom)}</strong><span class="jetons"></span></button>`).join('')}</div>`;

// `place` : 0 ou 1, à qui sont ces teintes.
export const palette = (cle, place) => `<div class="teintes teintes-${cle}"><output></output>
        <div class="palette">${Array.from({ length: NOMBRE_TEINTES }, (_, n) => `<button class="nav teinte" type="button" data-place="${place}" data-teinte="${n}" data-muet></button>`).join('')}</div></div>`;

// Le combattant `id` d'un camp (voir ui/camps.js), son jeton sur la case de son personnage, et ses teintes si l'écran les
// propose. `pose` : ce choix est fait. `prise` : la teinte qu'il ne peut pas prendre, car l'autre porte la même tenue.
export function dessinerCamp(racine, { cle, jeton, teinte }, id, pose, prise = null) {
  const fiche = personnage(id);
  const camp = racine.querySelector(`.camp-${cle}`);
  camp.classList.toggle('vide', !pose);
  camp.style.setProperty('--teinte', pose ? couleurDe(fiche, teinte) : '#5a5190');
  camp.querySelector('img').src = portrait(fiche.id, teinte).corps;
  camp.querySelector('.fiche small').textContent = pose ? fiche.devise : '';
  for (const c of racine.querySelectorAll('.case')) {
    c.querySelector(`.jeton-${cle}`)?.remove();
    if (pose && c.dataset.id === id) c.querySelector('.jetons').insertAdjacentHTML('beforeend', `<em class="jeton jeton-${cle}">${jeton}</em>`);
  }
  const teintes = racine.querySelector(`.teintes-${cle}`);
  if (!teintes) return;
  teintes.classList.toggle('vide', !pose);
  teintes.querySelector('output').textContent = TEINTES[fiche.id][teinte].nom;
  teintes.querySelectorAll('.teinte').forEach((bouton, n) => {
    const { nom, pastille: [a, b] } = TEINTES[fiche.id][n];
    bouton.hidden = !pose;
    bouton.title = nom;
    bouton.classList.toggle('portee', n === teinte);
    bouton.classList.toggle('prise', n === prise);
    bouton.style.background = `linear-gradient(135deg, ${hexa(a)} 50%, ${hexa(b)} 50%)`;
  });
}

// La teinte d'avant ou d'après, en sautant celle que porte déjà l'autre.
export function voisine(teinte, sens, prise = null) {
  let n = teinte;
  do n = (n + sens + NOMBRE_TEINTES) % NOMBRE_TEINTES; while (n === prise);
  return n;
}

// Un petit élan quand quelqu'un vient de choisir.
export function saluer(racine, cle) {
  const camp = racine.querySelector(`.camp-${cle}`);
  camp.classList.remove('choisi-maintenant');
  void camp.offsetWidth;
  camp.classList.add('choisi-maintenant');
}
