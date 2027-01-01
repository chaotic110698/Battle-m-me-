// Choix de l'arène : la main porte un jeton. Survoler une icône montre l'arène en grand à gauche ; y poser le jeton suffit
// pour passer à l'écran d'après.
import { ARENES } from '../data/arena.js';
import { adresse } from '../render/ressources.js';
import { sauverReglages } from '../reglages.js';
import { icone, resumeArene } from './libelles.js';

const POSE = 260; // ms : on voit le jeton se poser, puis l'écran d'après s'ouvre
const DOUBLE_CLIC = 350; // ms : le second clic d'un double-clic ne touche à rien sur l'écran d'après
const JETON = ['J1', 'joueur'];

const plan = (a) => `<svg viewBox="-17.5 -5.2 35 6.8">${a.plateformes.map((p) => `<rect x="${p.x - p.largeur / 2}" y="${-p.y}" width="${p.largeur}" height="${p.type === 'solide' ? p.epaisseur : 0.7}"/>`).join('')}</svg>`;

// `suite(arène)` : l'écran d'après.
export function choisirArene(menus, { retour, suite }) {
  const { navigation, reglages, jeu, racine } = menus;
  const vue = (a) => adresse(`arenes/${a.id}-vignette.webp`);
  const images = ARENES.map((a) => `<img data-vue="${a.id}" src="${vue(a)}" alt="" draggable="false">`).join('');
  let montree = null; // l'arène de l'aperçu
  let posee = null; // { arene, a } : celle qui a reçu le jeton, et quand

  const reprendre = () => {
    posee = null;
    racine.querySelector('.icones .jeton')?.remove();
    navigation.porter(...JETON);
  };
  menus.afficher('ecran arenes libre', `<div class="decor">${images}</div>${menus.entete('Choix de l’arène')}
    <div class="terrains">
      <figure class="apercu"><div class="vues">${images}</div><div class="plan"></div><figcaption><strong></strong><small></small></figcaption></figure>
      <div class="icones" style="--colonnes:${Math.ceil(ARENES.length / 4)}">${ARENES.map((a, i) => `<button class="nav icone-arene" type="button" data-id="${a.id}" data-muet style="--i:${i}">
        <span class="cadre"><img src="${vue(a)}" alt="" draggable="false"></span><strong>${a.nom}</strong><span class="jetons"></span></button>`).join('')}</div>
    </div>
    <footer><span>${icone(0)} / <kbd>Entrée</kbd> poser le jeton</span><span>${icone(1)} / <kbd>Échap</kbd> retour</span><span>Survolez une arène pour la voir</span></footer>`,
  () => (posee ? reprendre() : retour()), `[data-id="${reglages.arene}"]`);
  navigation.porter(...JETON);

  const montrer = (arene) => {
    if (arene === montree) return;
    montree = arene;
    racine.querySelectorAll('[data-vue]').forEach((image) => image.classList.toggle('montre', image.dataset.vue === arene.id));
    racine.querySelector('.plan').innerHTML = plan(arene);
    racine.querySelector('.apercu strong').textContent = arene.nom;
    racine.querySelector('.apercu small').textContent = resumeArene(arene);
  };
  const celle = (id) => ARENES.find((a) => a.id === id);
  montrer(celle(reglages.arene) ?? ARENES[0]);

  menus.clic('.icone-arene', (icone) => {
    if (posee) return;
    posee = { arene: celle(icone.dataset.id), a: performance.now() };
    montrer(posee.arene);
    icone.querySelector('.jetons').innerHTML = `<em class="jeton jeton-${JETON[1]}">${JETON[0]}</em>`;
    navigation.porter(null);
    jeu.son('pret');
  });

  // Au doigt : on glisse d'une icône à l'autre pour les voir, et lever le doigt pose le jeton.
  const icones = racine.querySelector('.icones');
  const suivre = (e) => {
    const { clientX, clientY } = e.changedTouches[0];
    navigation.mode('tactile');
    navigation.deplacer(clientX, clientY);
  };
  icones.addEventListener('touchstart', suivre, { passive: true });
  icones.addEventListener('touchmove', suivre, { passive: true });
  icones.addEventListener('touchend', (e) => {
    if (e.cancelable) e.preventDefault(); // pas de clic en plus
    if (e.touches.length) return;
    suivre(e);
    if (navigation.element?.matches('.icone-arene')) navigation.element.click();
  });

  // Dans le vide, l'aperçu garde la dernière arène survolée.
  menus.vivant = () => {
    if (!posee) {
      const survolee = celle(navigation.element?.dataset.id);
      if (survolee) montrer(survolee);
    } else if (performance.now() - posee.a >= POSE) {
      reglages.arene = posee.arene.id;
      sauverReglages(reglages);
      navigation.ignorerClics(DOUBLE_CLIC);
      suite(posee.arene);
    }
  };
}
