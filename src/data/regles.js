// Règles d'un combat et options proposées dans les menus.
export const REGLES_ENTRAINEMENT = {
  mode: 'entrainement', // 'entrainement', 'vies', 'temps' ou 'pv'
  vies: 3,
  duree: 120, // secondes
  limiteTemps: false, // limite de temps en mode vies ou pv
  pv: 150,
  ratio: 1, // multiplie la force d'éjection
  degatsDepart: 0,
  jaugeFinale: false, // une jauge donne accès au Smash Final
  gravite: 1,
  vitesse: 1,
};

export const REGLES_PAR_DEFAUT = { ...REGLES_ENTRAINEMENT, mode: 'vies', jaugeFinale: true };

const secondes = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const ouiNon = (v) => (v ? 'Oui' : 'Non');
const fois = (v) => `× ${String(v).replace('.', ',')}`;

// Chaque option : clé de la règle, valeurs possibles, et quand l'afficher.
export const OPTIONS_REGLES = [
  { cle: 'mode', nom: 'Mode de victoire', valeurs: ['vies', 'temps', 'pv'], texte: (v) => ({ vies: 'Vies', temps: 'Chrono', pv: 'Points de vie' })[v] },
  { cle: 'vies', nom: 'Nombre de vies', valeurs: [1, 2, 3, 4, 5, 7, 10], si: (r) => r.mode === 'vies' },
  { cle: 'pv', nom: 'Points de vie', valeurs: [50, 100, 150, 200, 300], si: (r) => r.mode === 'pv' },
  { cle: 'limiteTemps', nom: 'Limite de temps', valeurs: [false, true], texte: ouiNon, si: (r) => r.mode !== 'temps' },
  { cle: 'duree', nom: 'Durée', valeurs: [60, 120, 180, 300, 420], texte: secondes, si: (r) => r.mode === 'temps' || r.limiteTemps },
  { cle: 'jaugeFinale', nom: 'Jauge de Smash Final', valeurs: [true, false], texte: ouiNon },
  { cle: 'ratio', nom: 'Force d’éjection', valeurs: [0.5, 0.8, 1, 1.2, 1.5, 2], texte: fois },
];

export const OPTIONS_SPECIALES = [
  { cle: 'gravite', nom: 'Gravité', valeurs: [0.5, 0.75, 1, 1.5], texte: fois },
  { cle: 'vitesse', nom: 'Vitesse du jeu', valeurs: [0.5, 0.75, 1, 1.5], texte: fois },
  { cle: 'degatsDepart', nom: 'Dégâts de départ', valeurs: [0, 50, 100, 150, 300], texte: (v) => `${v} %` },
];
