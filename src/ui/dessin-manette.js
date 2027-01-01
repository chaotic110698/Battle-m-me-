// Dessin d'une manette qui réagit en direct : boutons enfoncés, sticks inclinés, bouton demandé.
import { STYLES } from '../data/manettes.js';

const texteA = (x, y, texte) => (texte ? `<text x="${x}" y="${y}">${texte}</text>` : '');
const couleur = (c) => (c ? ` style="--bouton:${c}"` : '');
const barre = (i, x, y, l, h, texte = '', teinte = '') => `<g data-b="${i}"${couleur(teinte)}><rect x="${x}" y="${y}" width="${l}" height="${h}" rx="6"/>${texteA(x + l / 2, y + h / 2 + 4, texte)}</g>`;
const ovale = (i, x, y, rx, ry, texte, teinte) => `<g data-b="${i}"${couleur(teinte)}><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>${texteA(x, y + 5, texte)}</g>`;
const stick = (i, [x, y], r = 25) => `<g data-s="${i}"><circle cx="${x}" cy="${y}" r="${r}"/><circle class="tete" cx="${x}" cy="${y}" r="${r * 0.64}"/></g>`;
const croix = ([x, y]) => barre(12, x - 8, y - 30, 16, 21) + barre(13, x - 8, y + 9, 16, 21) + barre(14, x - 29, y - 8, 21, 16) + barre(15, x + 8, y - 8, 21, 16);

// Où se trouve ce qui change d'une manette à l'autre : stick gauche et croix, petits boutons, bouton d'accueil.
const HAUT = [81, 98];
const BAS = [130, 138];
const FORMES = {
  ps5: { stick: BAS, croix: HAUT, petits: [[122, 62, 12, 22], [226, 62, 12, 22]], accueil: [180, 122], plus: '<rect class="pave" x="142" y="58" width="76" height="46" rx="8"/>' },
  xbox: { stick: HAUT, croix: BAS, petits: [[146, 88, 18, 12], [196, 88, 18, 12]], accueil: [180, 68] },
  switch: { stick: HAUT, croix: BAS, petits: [[136, 62, 16, 12], [208, 62, 16, 12]], accueil: [204, 94] },
  gamecube: { stick: HAUT, croix: BAS, petits: [[136, 62, 16, 12], [172, 90, 16, 16]], accueil: [206, 68] },
};

function dessiner(style) {
  const { boutons: n, couleurs: c } = STYLES[style];
  const forme = FORMES[style];
  const cube = style === 'gamecube';
  // GameCube : un gros A au centre, B plus petit, X et Y en haricot autour ; Z est à droite, ZL à gauche.
  const boutons = cube ? ovale(1, 281, 98, 18, 18, n[1], c[1]) + ovale(0, 250, 118, 11, 11, n[0], c[0]) + ovale(3, 313, 92, 9, 16, n[3], c[3]) + ovale(2, 272, 67, 16, 9, n[2], c[2])
    : [[3, 281, 72], [1, 308, 98], [0, 281, 124], [2, 254, 98]].map(([i, x, y]) => ovale(i, x, y, 13, 13, n[i], c[i])).join('');
  const [gauche, droite] = cube ? [5, 4] : [4, 5];
  return `<svg class="dessin-manette" data-style="${style}" viewBox="0 0 360 226" role="img" aria-label="Manette ${STYLES[style].nom}">
  <path class="coque" d="M92 50h176c36 0 52 22 62 66 8 36 14 68 8 86-6 16-28 18-42 2-12-14-22-34-40-38-20-4-132-4-152 0-18 4-28 24-40 38-14 16-36 14-42-2-6-18 0-50 8-86 10-44 26-66 62-66z"/>
  ${barre(6, 62, 4, 66, 18, n[6])}${barre(gauche, 58, 26, 74, 16, n[gauche], c[gauche])}${barre(7, 232, 4, 66, 18, n[7])}${barre(droite, 228, 26, 74, 16, n[droite], c[droite])}
  ${croix(forme.croix)}${boutons}${barre(8, ...forme.petits[0])}${barre(9, ...forme.petits[1])}${forme.plus ?? ''}
  ${stick(0, forme.stick)}${stick(2, cube ? [226, 142] : [230, 138], cube ? 18 : 25)}<g data-b="16"><circle cx="${forme.accueil[0]}" cy="${forme.accueil[1]}" r="8"/></g></svg>`;
}

export class DessinManette {
  constructor(parent, style) {
    this.parent = parent;
    this.habiller(style);
  }

  // Redessine la manette si ce n'est plus la même.
  habiller(style) {
    if (style === this.style) return;
    this.style = style;
    this.racine?.remove();
    this.parent.insertAdjacentHTML('afterbegin', dessiner(style));
    this.racine = this.parent.querySelector('.dessin-manette');
    this.boutons = [...this.racine.querySelectorAll('[data-b]')].map((e) => [Number(e.dataset.b), e]);
    this.sticks = [...this.racine.querySelectorAll('[data-s]')].map((e) => [Number(e.dataset.s), e, e.querySelector('.tete')]);
  }

  // `manette` : voir normaliser() ; null si aucune n'est branchée. `modele` : on la montre quand même, pour l'exemple.
  maj(manette, modele = false) {
    this.racine.classList.toggle('absente', !manette && !modele);
    for (const [i, e] of this.boutons) e.classList.toggle('actif', Boolean(manette?.buttons[i]?.pressed));
    for (const [i, e, tete] of this.sticks) {
      const [x, y] = [manette?.axes[i] ?? 0, manette?.axes[i + 1] ?? 0];
      e.classList.toggle('actif', Boolean(manette?.buttons[i ? 11 : 10]?.pressed) || Math.hypot(x, y) > 0.5);
      tete.style.transform = `translate(${x * 9}px, ${y * 9}px)`;
    }
  }

  demander({ bouton, axe }) {
    for (const [i, e] of this.boutons) e.classList.toggle('demande', i === bouton);
    for (const [i, e] of this.sticks) e.classList.toggle('demande', axe === i || axe === i + 1 || bouton === (i ? 11 : 10));
  }
}
