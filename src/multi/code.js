// Le code d'une partie en Wi-Fi, à taper (voir saisie.js). Les signes sont ceux du serveur (serveur/src/salons.js).
const SIGNES = 'CDFGHJKLMNPQRTVWX34679';
const LONGUEUR = 4;

export const CODE = {
  lettres: [...SIGNES],
  cases: LONGUEUR,
  consigne: 'Le code affiché sur l’autre écran. Il change toutes les minutes.',
  net: (texte) => [...texte.toUpperCase()].filter((signe) => SIGNES.includes(signe)).slice(0, LONGUEUR).join(''),
  beau: (texte) => texte,
};
