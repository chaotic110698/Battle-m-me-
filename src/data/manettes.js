// À quoi ressemblent les manettes : le nom et la couleur de chaque bouton, et l'emplacement des sticks sur le dessin.
// Ce n'est que de l'affichage : le jeu lit toujours les boutons d'après leur place (voir src/input/dispositions.js).
//   0 bas  1 droite  2 gauche  3 haut  4 et 5 tranches  6 et 7 gâchettes  8 et 9 petits boutons  10 et 11 clics des sticks
//   12-15 croix ↑ ↓ ← →  16 accueil  17 le bouton en plus
const CROIX = ['Croix ↑', 'Croix ↓', 'Croix ←', 'Croix →'];

export const STYLES = {
  ps5: {
    nom: 'PS5',
    boutons: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', ...CROIX, 'PS', 'Pavé'],
    couleurs: ['#8fb8ff', '#ff8080', '#ff9ad5', '#6ff0b0'],
  },
  xbox: {
    nom: 'Xbox',
    boutons: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Affichage', 'Menu', 'LS', 'RS', ...CROIX, 'Xbox', 'Partager'],
    couleurs: ['#7ddc5a', '#ff7468', '#6db4ff', '#ffd23e'],
  },
  switch: {
    nom: 'Switch',
    boutons: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'Stick G', 'Stick D', ...CROIX, 'HOME', 'Capture'],
    couleurs: ['#ffffff', '#ffffff', '#ffffff', '#ffffff'],
  },
  // Seulement au doigt. Chaque nom garde le rôle qu'il a sur Switch, et Z saisit ; ZL, à gauche, remplace R1.
  gamecube: {
    nom: 'GameCube',
    boutons: ['B', 'A', 'Y', 'X', 'Z', 'ZL', 'L', 'R', '↺', 'Start', 'Stick', 'Stick C', ...CROIX, 'HOME', 'Capture'],
    couleurs: ['#ff6b6b', '#3fe0bd', '#dfe3ee', '#dfe3ee', '#a99bff'],
  },
};
export const STYLES_MANETTE = ['auto', 'ps5', 'xbox', 'switch'];
export const STYLES_VIRTUELLE = ['auto', ...Object.keys(STYLES)];

export const SONY = /(^|[^0-9a-f])0?54c([^0-9a-f]|$)|dualsense|dualshock|playstation|^wireless controller|-wireless controller|\bps[345]\b/i;
export const NINTENDO = /(^|[^0-9a-f])0?57e([^0-9a-f]|$)|nintendo|pro controller|joy-?con/i;
const MICROSOFT = /(^|[^0-9a-f])0?45e([^0-9a-f]|$)|xbox|xinput|microsoft/i;

// Le style d'une manette d'après le nom que donne le navigateur ; PS5 si rien ne le dit.
export function reconnaitre(id = '') {
  if (SONY.test(id)) return 'ps5';
  if (NINTENDO.test(id)) return 'switch';
  return MICROSOFT.test(id) ? 'xbox' : 'ps5';
}

// Ce qu'il faut montrer. `manette` : le nom de celle dont on se sert, ou null. `auDoigt` : on joue sur l'écran tactile.
//   menus      les menus, que la manette virtuelle ne commande pas
//   virtuelle  la manette virtuelle
//   combat     les commandes d'un combat : celles de la manette virtuelle si l'on n'a qu'elle
export function stylesPour({ styleManette, styleVirtuelle }, manette = null, auDoigt = false) {
  const menus = STYLES[styleManette] ? styleManette : reconnaitre(manette ?? '');
  const virtuelle = STYLES[styleVirtuelle] ? styleVirtuelle : menus;
  return { menus, virtuelle, combat: auDoigt && !manette ? virtuelle : menus };
}
