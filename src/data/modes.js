// Arborescence des menus. Un élément sans `action` ni `menu` s'affiche « Bientôt ».
export const MENUS = {
  principal: {
    titre: 'Menu principal',
    elements: [
      { nom: 'Combat', desc: 'Réglez les règles et affrontez-vous', menu: 'combat', icone: '⚔' },
      { nom: 'Jeux et bonus', desc: 'Entraînement et défis', menu: 'bonus', icone: '★' },
      { nom: 'Aventure', desc: 'Campagne et collection d’âmes', icone: '✦' },
      { nom: 'En ligne', desc: 'Affronter d’autres joueurs', icone: '◎' },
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
      { nom: 'Tournoi', desc: 'Élimination directe', icone: '♛' },
      { nom: 'Dernier choix', desc: 'Un combattant utilisé est retiré', icone: '⊘' },
    ],
  },
  bonus: {
    titre: 'Jeux et bonus',
    elements: [
      { nom: 'Entraînement', desc: 'Le mannequin, sans limite', action: 'entrainement', icone: '◉' },
      { nom: 'Mode classique', desc: 'Une série de combats', icone: '♜' },
      { nom: 'Multi-mêlée', desc: 'Seul contre une horde', icone: '⁂' },
      { nom: 'Concours de frappe', desc: 'Envoyez le mannequin au loin', icone: '➹' },
    ],
  },
};
