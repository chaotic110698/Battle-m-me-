// La liste des combattants. Pour en ajouter un : un moveset (données) et une apparence.
// `eclat` : couleur de l'énergie et des impacts du personnage.
// `matiere` : ce qui jaillit quand il est blessé (metal, sang ou tissu) ; `lambeaux` : couleurs des morceaux arrachés.
import { MOVESET_BASE } from './movesets/base.js';
import { MOVESET_BOXEUR } from './personnages/boxeur.js';
import { MOVESET_EPEISTE } from './personnages/epeiste.js';

export const PERSONNAGES = [
  {
    id: 'stickman',
    nom: 'Stick Man',
    devise: 'Poings et pieds, polyvalent',
    teinte: '#ff8a3d',
    moveset: MOVESET_BASE,
    apparence: { style: 'stickman', couleur: 0xff8a3d, accent: 0x2de2e6, eclat: 0x59f0dd, matiere: 'sang' },
    // Tenue de l'adversaire d'entraînement.
    apparenceCible: { style: 'stickman', couleur: 0xc9b89a, accent: 0xd94f4f, eclat: 0xff8a6a, cible: true, matiere: 'sang' },
  },
  {
    id: 'boxeur',
    nom: 'Boxeur',
    devise: 'Foudroyant au sol, faible en l’air',
    teinte: '#8b5cf6',
    moveset: MOVESET_BOXEUR,
    apparence: { style: 'boxeur', couleur: 0xb5764c, accent: 0x6c3ce0, gants: 0xffc21c, eclat: 0xffa53a, matiere: 'metal', lambeaux: [0x8a5236, 0x6d3d28] },
    apparenceCible: { style: 'boxeur', couleur: 0xc9b89a, accent: 0x6b6478, gants: 0xd94f4f, eclat: 0xff8a3a, cible: true, matiere: 'metal', lambeaux: [0x8a5236, 0x6d3d28] },
  },
  {
    id: 'epeiste',
    nom: 'Épéiste',
    devise: 'Longue portée, visez avec la pointe',
    teinte: '#2f66d6',
    moveset: MOVESET_EPEISTE,
    apparence: { style: 'epeiste', couleur: 0xe8b98f, accent: 0x2450a8, cape: 0x1a2b5c, eclat: 0x86d8ff, matiere: 'tissu', lambeaux: [0x2450a8, 0xe6e0d2, 0x2450a8, 0x9c2030] },
    apparenceCible: { style: 'epeiste', couleur: 0xe8b98f, accent: 0xa8232b, cape: 0x26222a, eclat: 0xa9c4ff, cible: true, matiere: 'tissu', lambeaux: [0xa8232b, 0xe6e0d2, 0xa8232b, 0x2a2529] },
  },
];

export const personnage = (id) => PERSONNAGES.find((p) => p.id === id) ?? PERSONNAGES[0];
