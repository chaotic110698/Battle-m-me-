// Les petits morceaux que partagent les écrans à plusieurs.
export const TEXTE = '\uFE0E'; // force le dessin en texte d'un symbole, au lieu d'un émoji

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const bouton = (action, texte, classe = '') => `<button class="nav${classe}" type="button" data-a="${action}">${texte}</button>`;

// Un menu : [[action, icône, nom, description], …].
export const cartes = (liste) => `<div class="grille">${liste.map(([action, icone, nom, desc], i) => `<button class="nav carte-menu" type="button" data-a="${action}" style="--i:${i}"><i>${icone}${TEXTE}</i><strong>${nom}</strong><small>${desc}</small></button>`).join('')}</div>`;

// Un titre, une phrase et des boutons : [[action, texte, suite], …], le dernier pour ○.
export function panneau(menus, titre, texte, boutons) {
  menus.afficher('ecran voile commun', `<div class="panneau"><h2>${titre}</h2><p class="info absence">${texte}</p>
    ${boutons.map(([action, mot], i) => bouton(action, mot, i ? '' : ' gros')).join('')}</div>`, boutons.at(-1)[2]);
  menus.clic('[data-a]', ({ dataset: { a } }) => boutons.find(([action]) => action === a)[2]());
}
