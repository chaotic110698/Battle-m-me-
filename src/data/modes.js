// Arborescence des menus. Un élément qui ne mène nulle part s'affiche « Bientôt ».
// `multi` : un écran à plusieurs, dans src/multi.
import { SERVEUR } from './serveur.js';

export const MENUS = {
  principal: {
    titre: 'Menu principal',
    elements: [
      { nom: 'Combat', desc: 'Affrontez le bot, à vos règles', menu: 'combat', icone: '⚔' },
      { nom: 'Jeux et bonus', desc: 'Entraînement et défis', menu: 'bonus', icone: '★' },
      { nom: 'Aventure', desc: 'Campagne et collection d’âmes', icone: '✦' },
      { nom: 'Multijoueur', desc: 'À deux, en tournoi ou en Wi-Fi', menu: 'multi', icone: '◎' },
      { nom: 'Collection', desc: 'Trophées, musiques et records', icone: '▣' },
      { nom: 'Réglages', desc: 'Manette, clavier, affichage', ecran: 'reglages', icone: '⚙' },
    ],
  },
  combat: {
    titre: 'Combat',
    elements: [
      { nom: 'Mêlée', desc: 'Vies, chrono ou points de vie', action: 'melee', icone: '⚔' },
      { nom: 'Mêlée spéciale', desc: 'Gravité, vitesse et dégâts modifiés', action: 'speciale', icone: '✸' },
      { nom: 'Mort subite', desc: 'Une vie, 300 % de départ', action: 'subite', icone: '☠' },
      { nom: 'Escouade', desc: 'Plusieurs combattants à la suite', icone: '☰' },
      { nom: 'Tournoi', desc: 'Entre amis, de 3 à 16 joueurs', multi: 'tournoi', icone: '♛' },
      { nom: 'Dernier choix', desc: 'Un combattant utilisé est retiré', icone: '⊘' },
    ],
  },
  bonus: {
    titre: 'Jeux et bonus',
    elements: [
      { nom: 'Entraînement', desc: 'Mannequin ou bot, sans limite', action: 'entrainement', icone: '◉' },
      { nom: 'Mode classique', desc: 'Une série de combats', icone: '♜' },
      { nom: 'Multi-mêlée', desc: 'Seul contre une horde', icone: '⁂' },
      { nom: 'Concours de frappe', desc: 'Envoyez le mannequin au loin', icone: '➹' },
    ],
  },
  multi: {
    titre: 'Multijoueur',
    elements: [
      { nom: 'Deux joueurs', desc: 'Sur cet écran, chacun sa manette', multi: 'deux', icone: '⚔' },
      { nom: 'Tournoi', desc: 'Sur cet appareil, jusqu’à 16 joueurs', multi: 'tournoi', icone: '♛' },
      { nom: 'Wi-Fi', desc: 'Chacun son écran, sur le même réseau', multi: SERVEUR && 'wifi', icone: '◎' },
      { nom: 'Tournoi en réseau', desc: 'Un appareil distribue les matchs aux autres', multi: SERVEUR && 'distribuer', icone: '♜' },
    ],
  },
};
