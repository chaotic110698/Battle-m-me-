// La liste des combattants. Pour en ajouter un : un moveset (données) et une apparence.
// `eclat` : couleur de l'énergie et des impacts du personnage.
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
    apparence: { style: 'stickman', couleur: 0xff8a3d, accent: 0x2de2e6, eclat: 0x59f0dd },
    // Tenue de l'adversaire d'entraînement.
    apparenceCible: { style: 'stickman', couleur: 0xc9b89a, accent: 0xd94f4f, eclat: 0xff8a6a, cible: true },
  },
  {
    id: 'boxeur',
    nom: 'Boxeur',
    devise: 'Foudroyant au sol, faible en l’air',
    teinte: '#8b5cf6',
    moveset: MOVESET_BOXEUR,
    apparence: { style: 'boxeur', couleur: 0xb5764c, accent: 0x6c3ce0, gants: 0xffc21c, eclat: 0xffa53a },
    apparenceCible: { style: 'boxeur', couleur: 0xc9b89a, accent: 0x6b6478, gants: 0xd94f4f, eclat: 0xff8a3a, cible: true },
  },
  {
    id: 'epeiste',
    nom: 'Épéiste',
    devise: 'Longue portée, visez avec la pointe',
    teinte: '#2f9e6e',
    moveset: MOVESET_EPEISTE,
    apparence: { style: 'epeiste', couleur: 0xf0c49a, accent: 0x2f9e6e, cape: 0xc93a4b, eclat: 0x86d8ff },
    apparenceCible: { style: 'epeiste', couleur: 0xc9b89a, accent: 0x8a8296, cape: 0xd94f4f, eclat: 0xa9c4ff, cible: true },
  },
];

export const personnage = (id) => PERSONNAGES.find((p) => p.id === id) ?? PERSONNAGES[0];
