// La liste des combattants. Pour en ajouter un : un moveset (données) et une apparence.
// `eclat` : couleur de l'énergie et des impacts du personnage.
// `aura` : couleur de son double de lumière (src/render/aura.js), s'il en a un.
// `fauteuil` : assis dans un fauteuil à bras robotiques, il se meut autrement que les autres (src/render/fauteuil.js).
// `crayon` : couleur des traits qu'il dessine en frappant (src/render/crayon.js), s'il en dessine.
// `objets` : ce qu'il sort en jeu (src/render/objets.js), chargé avec son modèle.
// `sac` : épaisseur, en mètres, de ce qu'il porte dans le dos : tombé à la renverse, il est couché dessus.
// `electrique` : des arcs courent sur ses appareils, et ses coups lancent des éclairs (src/render/electricite.js).
// `savant` : l'espace, le temps et la lumière répondent à ses gestes (src/render/phenomenes.js).
// `naturaliste` : des animaux répondent à son sifflet (src/render/faune.js).
// `physicien` : les choses tombent, tournent et attirent à son commandement (src/render/gravitation.js).
// `procedural` : aucun fichier de modèle, son corps est dessiné par le code (src/render/quenouille.js, echalas.js) et s'abîme avec lui.
// `dormeur` : une oie, un traversin et sa jauge de réveil l'accompagnent (src/render/chambre.js).
// `matiere` : ce qui jaillit quand il est blessé (metal, sang, tissu ou huile) ; `lambeaux` : couleurs des morceaux arrachés.
import { MOVESET_BOXEUR } from './personnages/boxeur.js';
import { MOVESET_DARWIN } from './personnages/darwin.js';
import { MOVESET_ECHALAS } from './personnages/echalas.js';
import { MOVESET_EINSTEIN } from './personnages/einstein.js';
import { MOVESET_EPEISTE } from './personnages/epeiste.js';
import { MOVESET_GIGACHAD } from './personnages/gigachad.js';
import { MOVESET_HAWKING } from './personnages/hawking.js';
import { MOVESET_NEWTON } from './personnages/newton.js';
import { MOVESET_QUENOUILLE } from './personnages/quenouille.js';
import { MOVESET_STICKMAN } from './personnages/stickman.js';
import { MOVESET_TESLA } from './personnages/tesla.js';

export const PERSONNAGES = [
  {
    id: 'stickman',
    nom: 'Stick Man',
    devise: 'Polyvalent, un dessin qui frappe',
    teinte: '#ff8a3d',
    moveset: MOVESET_STICKMAN,
    apparence: { style: 'stickman', couleur: 0xff8a3d, accent: 0x2de2e6, eclat: 0x59f0dd, crayon: 0x2ff0dc, matiere: 'sang' },
    // Tenue de l'adversaire d'entraînement.
    apparenceCible: { style: 'stickman', couleur: 0xc9b89a, accent: 0xd94f4f, eclat: 0xff8a6a, crayon: 0xff5a3c, cible: true, matiere: 'sang' },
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
    apparence: { style: 'epeiste', couleur: 0xe8b98f, accent: 0x2450a8, cape: 0x1a2b5c, doublure: 0x8f1c2b, eclat: 0x86d8ff, matiere: 'tissu', lambeaux: [0x2450a8, 0xe6e0d2, 0x2450a8, 0x9c2030] },
    apparenceCible: { style: 'epeiste', couleur: 0xe8b98f, accent: 0xa8232b, cape: 0x26222a, doublure: 0x8f1c2b, eclat: 0xa9c4ff, cible: true, matiere: 'tissu', lambeaux: [0xa8232b, 0xe6e0d2, 0xa8232b, 0x2a2529] },
  },
  {
    id: 'gigachad',
    nom: 'Giga Chad',
    devise: 'Lourd, inébranlable, aura débordante',
    teinte: '#e0b04c',
    moveset: MOVESET_GIGACHAD,
    apparence: { style: 'gigachad', couleur: 0xc98d5e, accent: 0xe0a93c, slip: 0x17141c, eclat: 0xc58bff, aura: 0x8a3dff, matiere: 'huile' },
    apparenceCible: { style: 'gigachad', couleur: 0xb57d52, accent: 0xd9d4cc, slip: 0xa3182a, eclat: 0xff9d6a, aura: 0xff4a2a, cible: true, matiere: 'huile' },
  },
  {
    id: 'hawking',
    nom: 'Stephen Hawking',
    devise: 'Trous noirs à distance, bras robotiques de près',
    teinte: '#3fb8a6',
    moveset: MOVESET_HAWKING,
    apparence: { style: 'hawking', couleur: 0xd9ab8c, accent: 0x2b313c, costume: 0x2a3040, eclat: 0xffa45c, fauteuil: true, matiere: 'metal', lambeaux: [0x123f48, 0x24282f, 0xb9bdbd, 0x123f48] },
    apparenceCible: { style: 'hawking', couleur: 0xd9ab8c, accent: 0x7a1f26, costume: 0x54483c, eclat: 0x9fc4ff, fauteuil: true, cible: true, matiere: 'metal', lambeaux: [0x5d1a22, 0x24282f, 0xa79a86, 0x5d1a22] },
  },
  {
    id: 'tesla',
    nom: 'Nikola Tesla',
    devise: 'Maître de l’électricité, redoutable à distance',
    teinte: '#5aa2ff',
    moveset: MOVESET_TESLA,
    apparence: { style: 'tesla', couleur: 0xe2b594, accent: 0x3a1f2a, costume: 0x1b1c22, doublure: 0x171a26, eclat: 0x7fbcff, electrique: true, sac: 0.22, objets: ['bobine', 'montre'], sourire: 0.15, matiere: 'tissu', lambeaux: [0x1b1c22, 0xe9e4d8, 0x1b1c22, 0x24252c] },
    apparenceCible: { style: 'tesla', couleur: 0xe2b594, accent: 0x7d1f2b, costume: 0x4a4038, doublure: 0x2c1a16, eclat: 0xc6a0ff, electrique: true, sac: 0.22, objets: ['bobine', 'montre'], sourire: 0.15, cible: true, matiere: 'tissu', lambeaux: [0x4a4038, 0xe9e4d8, 0x4a4038, 0x5a4e44] },
  },
  {
    id: 'einstein',
    nom: 'Albert Einstein',
    devise: 'Plie l’espace, ralentit le temps, exige de l’anticipation',
    teinte: '#d9b45a',
    moveset: MOVESET_EINSTEIN,
    apparence: { style: 'einstein', couleur: 0xe6bd9f, accent: 0x9a9384, costume: 0x624935, doublure: 0x2f231b, fils: 0xa88f6c, eclat: 0xffd07a, savant: true, objets: ['montre', 'livre', 'violon', 'tableau', 'ampoule'], sourire: 0.25, matiere: 'tissu', lambeaux: [0x624935, 0xa39c8c, 0xe9e4d8, 0x624935] },
    apparenceCible: { style: 'einstein', couleur: 0xe6bd9f, accent: 0x5a1f26, costume: 0x3f4650, doublure: 0x1f2329, fils: 0x7d8794, eclat: 0xa9d2ff, savant: true, objets: ['montre', 'livre', 'violon', 'tableau', 'ampoule'], sourire: 0.25, cible: true, matiere: 'tissu', lambeaux: [0x3f4650, 0x5a1f26, 0xe9e4d8, 0x3f4650] },
  },
  {
    id: 'quenouille',
    nom: 'Quenouille',
    devise: 'Le Totem Velouté du Marécage Intergalactique',
    teinte: '#8fbf5a',
    moveset: MOVESET_QUENOUILLE,
    // `couleur` : l'épi, `accent` : la tige et les feuilles, `duvet` : la bourre, sous le velours.
    apparence: { style: 'quenouille', procedural: true, couleur: 0x54331c, accent: 0x6f9a4a, duvet: 0xf0e2c2, eclat: 0xffd76a, matiere: 'tissu', lambeaux: [0x6f9a4a, 0xf0e2c2, 0x54331c, 0xf0e2c2] },
    apparenceCible: { style: 'quenouille', procedural: true, couleur: 0x3b2a33, accent: 0x9a4038, duvet: 0xd8cfd0, eclat: 0xff9a7a, cible: true, matiere: 'tissu', lambeaux: [0x9a4038, 0xd8cfd0, 0x3b2a33, 0xd8cfd0] },
  },
  {
    id: 'darwin',
    nom: 'Charles Darwin',
    devise: 'Le Maître de l’Évolution et ses animaux',
    teinte: '#a9854f',
    moveset: MOVESET_DARWIN,
    apparence: { style: 'darwin', couleur: 0xe6c4ae, accent: 0x1e1c1b, costume: 0x46341f, doublure: 0x241a11, eclat: 0xe9c46a, naturaliste: true, objets: ['carnet', 'naturaliste'], sourire: 0.15, matiere: 'tissu', lambeaux: [0x46341f, 0xe9e4d8, 0x46341f, 0xd8c69a] },
    apparenceCible: { style: 'darwin', couleur: 0xe6c4ae, accent: 0x6c5536, costume: 0x293a2c, doublure: 0x161f18, eclat: 0xa8d68a, naturaliste: true, objets: ['carnet', 'naturaliste'], sourire: 0.15, cible: true, matiere: 'tissu', lambeaux: [0x293a2c, 0xe9e4d8, 0x293a2c, 0xd8c69a] },
  },
  {
    id: 'newton',
    nom: 'Isaac Newton',
    devise: 'Le Maître des Lois du Mouvement',
    teinte: '#8e5a4a',
    moveset: MOVESET_NEWTON,
    apparence: { style: 'newton', couleur: 0xe9cbb8, accent: 0x513927, costume: 0x2b211c, doublure: 0x4a1f22, eclat: 0xa9c2ff, physicien: true, objets: ['canne', 'pomme', 'prisme', 'carnet'], sourire: 0.1, matiere: 'tissu', lambeaux: [0x2b211c, 0xf0ebdf, 0x2b211c, 0x513927] },
    apparenceCible: { style: 'newton', couleur: 0xe9cbb8, accent: 0x253044, costume: 0x49342a, doublure: 0x1d2a3a, eclat: 0xffc98a, physicien: true, objets: ['canne', 'pomme', 'prisme', 'carnet'], sourire: 0.1, cible: true, matiere: 'tissu', lambeaux: [0x49342a, 0xf0ebdf, 0x49342a, 0x253044] },
  },
  {
    id: 'echalas',
    nom: 'Échalas',
    devise: 'Le Froussard à 0,1 %',
    teinte: '#b3bd6a',
    moveset: MOVESET_ECHALAS,
    // couleur : sa peau ; costume : le t-shirt ; accent : la lampe frontale, les liserés et les chaussettes.
    apparence: { style: 'echalas', procedural: true, dormeur: true, couleur: 0xf0c09a, costume: 0x76834c, pantalon: 0x5e4430, accent: 0xeda92c, eclat: 0xffe27a, matiere: 'tissu', lambeaux: [0x76834c, 0x5e4430, 0x76834c, 0xeda92c] },
    apparenceCible: { style: 'echalas', procedural: true, dormeur: true, couleur: 0xf0c09a, costume: 0xb4503a, pantalon: 0x4a5064, accent: 0xe8dcc0, eclat: 0xffb08a, cible: true, matiere: 'tissu', lambeaux: [0xb4503a, 0x4a5064, 0xb4503a, 0xe8dcc0] },
  },
];

export const personnage = (id) => PERSONNAGES.find((p) => p.id === id) ?? PERSONNAGES[0];
