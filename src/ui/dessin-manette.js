// Dessin d'une manette qui réagit en direct : boutons enfoncés, sticks inclinés, bouton demandé.
const rond = (i, x, y, signe) => `<g data-b="${i}"><circle cx="${x}" cy="${y}" r="13"/><text x="${x}" y="${y + 5}">${signe}</text></g>`;
const barre = (i, x, y, l, h, texte = '') => `<g data-b="${i}"><rect x="${x}" y="${y}" width="${l}" height="${h}" rx="6"/>${texte && `<text x="${x + l / 2}" y="${y + h / 2 + 4}">${texte}</text>`}</g>`;
const stick = (i, x, y) => `<g data-s="${i}"><circle cx="${x}" cy="${y}" r="25"/><circle class="tete" cx="${x}" cy="${y}" r="16"/></g>`;

const DESSIN = `<svg class="dessin-manette" viewBox="0 0 360 226" role="img" aria-label="Manette">
  <path class="coque" d="M92 50h176c36 0 52 22 62 66 8 36 14 68 8 86-6 16-28 18-42 2-12-14-22-34-40-38-20-4-132-4-152 0-18 4-28 24-40 38-14 16-36 14-42-2-6-18 0-50 8-86 10-44 26-66 62-66z"/>
  ${barre(6, 62, 4, 66, 18, 'L2')}${barre(4, 58, 26, 74, 16, 'L1')}${barre(7, 232, 4, 66, 18, 'R2')}${barre(5, 228, 26, 74, 16, 'R1')}
  ${barre(12, 73, 68, 16, 21)}${barre(13, 73, 107, 16, 21)}${barre(14, 52, 90, 21, 16)}${barre(15, 89, 90, 21, 16)}
  ${rond(3, 281, 72, '△')}${rond(1, 308, 98, '○')}${rond(0, 281, 124, '✕')}${rond(2, 254, 98, '□')}
  ${barre(8, 122, 62, 12, 22)}${barre(9, 226, 62, 12, 22)}<rect class="pave" x="142" y="58" width="76" height="46" rx="8"/>
  ${stick(0, 130, 138)}${stick(2, 230, 138)}<g data-b="16"><circle cx="180" cy="122" r="8"/></g></svg>`;

export class DessinManette {
  constructor(parent) {
    parent.insertAdjacentHTML('afterbegin', DESSIN);
    const racine = parent.querySelector('.dessin-manette');
    this.racine = racine;
    this.boutons = [...racine.querySelectorAll('[data-b]')].map((e) => [Number(e.dataset.b), e]);
    this.sticks = [...racine.querySelectorAll('[data-s]')].map((e) => [Number(e.dataset.s), e, e.querySelector('.tete')]);
  }

  // `manette` : voir normaliser() ; null si aucune n'est branchée.
  maj(manette) {
    this.racine.classList.toggle('absente', !manette);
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
