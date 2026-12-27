// Niveaux du bot. Il joue avec les mêmes commandes que vous et les mêmes règles : ni dégâts, ni vitesse, ni vie en plus.
// Seuls changent son temps de réaction, ses réflexes et la justesse de ses choix.
// Durées en images (60 par seconde), distances en mètres ; le reste va de 0 (jamais) à 1 (toujours).
export const BOTS = [
  {
    id: 'debutant', nom: 'Débutant', resume: 'Attaque peu, se protège rarement. Pour prendre les commandes en main.',
    reaction: 38, // retard avec lequel il voit ce que vous faites
    pause: [55, 120], // repos entre deux attaques
    defense: 0.06, // réagir à un coup vu à temps
    punir: 0.08, // profiter d'un coup dans le vide ou bloqué
    enchainer: 0.08, // poursuivre après un coup réussi
    justesse: 0.2, // choisir le meilleur coup plutôt qu'un autre
    audace: 0.35, // aller au contact
    bordure: 0, // vous poursuivre hors du terrain
    maitrise: 0.45, // retours sur le terrain, réceptions
    flou: 0.7, // erreur sur votre position
    secousses: 26, // images entre deux coups de stick quand il est saisi
  },
  {
    id: 'facile', nom: 'Facile', resume: 'Vient au contact, laisse des ouvertures.',
    reaction: 28, pause: [32, 80], defense: 0.2, punir: 0.25, enchainer: 0.2, justesse: 0.4, audace: 0.5, bordure: 0, maitrise: 0.65, flou: 0.45, secousses: 18,
  },
  {
    id: 'normal', nom: 'Normal', resume: 'Se protège, enchaîne un peu, punit les grosses erreurs.',
    reaction: 20, pause: [16, 48], defense: 0.42, punir: 0.5, enchainer: 0.45, justesse: 0.6, audace: 0.62, bordure: 0.15, maitrise: 0.85, flou: 0.25, secousses: 12,
  },
  {
    id: 'difficile', nom: 'Difficile', resume: 'Bloque, contre-attaque et vous poursuit au bord du terrain.',
    reaction: 13, pause: [7, 26], defense: 0.66, punir: 0.8, enchainer: 0.75, justesse: 0.8, audace: 0.72, bordure: 0.45, maitrise: 0.97, flou: 0.1, secousses: 8,
  },
  {
    id: 'expert', nom: 'Expert', resume: 'Réflexes de champion. Chaque erreur se paie.',
    reaction: 8, pause: [2, 12], defense: 0.85, punir: 0.97, enchainer: 0.95, justesse: 0.94, audace: 0.8, bordure: 0.75, maitrise: 1, flou: 0, secousses: 5,
  },
];

export const NIVEAU_PAR_DEFAUT = 'normal';
export const bot = (id) => BOTS.find((b) => b.id === id) ?? BOTS.find((b) => b.id === NIVEAU_PAR_DEFAUT);
