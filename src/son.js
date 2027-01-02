// Sons synthétisés avec WebAudio : aucun fichier à charger.
// Un son superpose des couches (claquement, corps, matière…) : une entrée dans SONS. Chaque lecture varie un peu.
import { AMBIANCES } from './data/ambiances.js';

const NIVEAUX = ['faible', 'moyen', 'fort', 'ko', 'pointe', 'meteore'];
const alea = (min, max) => min + Math.random() * (max - min);
const borner = (v, min, max) => Math.min(max, Math.max(min, v));

// Partiels [rapport, force] : ces rapports inharmoniques font tout le timbre d'une lame ou d'une cloche.
const ACIER = [[1, 1], [2.76, 0.62], [5.4, 0.4], [8.93, 0.18]];
const CLOCHE = [[0.5, 0.35], [1, 1], [1.19, 0.5], [1.5, 0.3], [2, 0.6], [2.74, 0.32], [4.1, 0.16]];
const AUDIBLE = 18000; // au-dessus, un partiel ne s'entend plus : on ne le joue pas

// L'électricité : le ronflement du courant, et des claquements secs, serrés, jamais réguliers.
const ronfler = ({ t }, { f = 100, vers = f, duree, gain, clarte = 3000, ...o }) => {
  for (const [rapport, force] of [[1, 1], [2.01, 0.6], [3.98, 0.3]]) t({ type: 'sawtooth', de: f * rapport, a: vers * rapport, duree, gain: gain * force, attaque: 0.012, voile: [clarte, clarte * 0.7, 420], ...o });
};
const claquer = ({ b }, nombre, duree, gain, retard = 0) => {
  for (let i = 0; i < nombre; i += 1) {
    b({ filtre: 'bandpass', q: alea(1, 2.6), de: alea(2400, 7600), a: alea(1300, 3400), duree: alea(0.022, 0.034), attaque: 0.001, gain: gain * alea(0.25, 1), retard: retard + (duree * (i + Math.random())) / nombre });
  }
};

// La lumière et l'espace : du verre que l'on effleure, une note élastique qui plonge et remonte, le tic d'une montre, une corde frottée.
const VERRE = [[1, 1], [2.32, 0.3], [4.25, 0.14], [6.63, 0.06]];
const tinter = ({ m }, notes, { ecart = 0.05, duree = 0.7, gain = 0.1, retard = 0 } = {}) => notes.forEach((f, i) => m({ f, timbre: VERRE, duree, gain, retard: retard + i * ecart }));
const courber = ({ t, s }, { f = 300, duree = 0.42, gain = 0.3, souffle = 0.5 } = {}) => {
  s({ de: 300, sommet: 1900, a: 240, duree, gain: souffle, q: 1.5 });
  for (const ecart of [0.994, 1.006]) {
    t({ type: 'triangle', de: f * 1.6 * ecart, a: f * 0.5, duree: duree * 0.55, gain });
    t({ type: 'triangle', de: f * 0.5 * ecart, a: f * 1.25, duree: duree * 0.7, gain: gain * 0.8, retard: duree * 0.38, attaque: duree * 0.2 });
  }
};
const tic = ({ b, m }, retard = 0, hauteur = 1, gain = 1) => {
  b({ filtre: 'bandpass', q: 5, de: 3600 * hauteur, a: 2700 * hauteur, duree: 0.018, gain: 0.7 * gain, retard });
  m({ f: 2300 * hauteur, duree: 0.06, gain: 0.05 * gain, retard });
};
const frotter = ({ t, b }, f, retard, tenue, gain = 0.2) => {
  for (const ecart of [0.9985, 1.0015]) t({ type: 'sawtooth', de: f * ecart, a: f * ecart, duree: tenue + 0.3, tenue, gain, attaque: 0.055, retard, voile: [1500, 3800, 1400], vibrato: [5.6, 15] });
  b({ filtre: 'bandpass', q: 1.4, de: 3900, a: 3200, duree: tenue + 0.1, tenue, gain: gain * 0.16, attaque: 0.04, retard });
};

// Le marais : une grenouille qui coasse, de la vase remuée, des bulles qui crèvent.
const coasser = ({ t }, f = 150, retard = 0, gain = 0.5, battements = 7) => {
  for (let i = 0; i < battements; i += 1) {
    const g = gain * Math.sin(((i + 0.7) / battements) * Math.PI);
    t({ type: 'sawtooth', de: f * (1 + i * 0.03), a: f * (0.94 + i * 0.03), duree: 0.034, gain: g, attaque: 0.004, retard: retard + i * 0.03, voile: [1100, 1900, 700] });
  }
};
const bulles = ({ t }, nombre, duree, gain = 0.2, retard = 0) => {
  for (let i = 0; i < nombre; i += 1) { const f = alea(180, 560); t({ de: f, a: f * alea(1.7, 2.6), duree: 0.06, gain: gain * alea(0.4, 1), attaque: 0.006, retard: retard + (duree * (i + Math.random())) / nombre }); }
};

// Le vivant : un oiseau qui gazouille, une aile qui bat, une plume qui gratte le papier, des graines qui roulent.
const gazouiller = ({ t }, notes, { retard = 0, ecart = 0.06, gain = 0.3, glisse = 1.35 } = {}) => notes.forEach((f, i) => t({ de: f, a: f * (i % 2 ? 1 / glisse : glisse), duree: ecart * 0.9, gain: gain * alea(0.7, 1), attaque: 0.008, retard: retard + i * ecart, vibrato: [34, 40] }));
const battre = ({ b, s }, retard = 0, { grave = 1, gain = 0.5 } = {}) => {
  s({ de: 260 * grave, sommet: 980 * grave, a: 220 * grave, duree: 0.16 / Math.sqrt(grave), gain, q: 0.8, retard });
  b({ filtre: 'bandpass', q: 0.7, de: 1900 * grave, a: 700 * grave, duree: 0.07, gain: gain * 0.5, attaque: 0.02, retard: retard + 0.03 });
};
const gratter = ({ b }, traits, { retard = 0, gain = 0.2 } = {}) => {
  for (let i = 0; i < traits; i += 1) b({ filtre: 'bandpass', q: 2.4, de: alea(3800, 5600), a: alea(2600, 3800), duree: alea(0.035, 0.07), gain: gain * alea(0.5, 1), attaque: 0.012, retard: retard + i * 0.072 });
};
const grener = ({ b }, nombre, duree, gain = 0.25, retard = 0) => {
  for (let i = 0; i < nombre; i += 1) b({ filtre: 'bandpass', q: 5, de: alea(2200, 5200), a: alea(1400, 2600), duree: 0.014, gain: gain * alea(0.3, 1), attaque: 0.001, retard: retard + duree * ((i + Math.random()) / nombre) ** 1.4 });
};

// La mécanique : une canne qui fend l'air, une bille d'acier qui en choque une autre, une masse qui courbe tout vers le bas.
const fendre = ({ s, b }, { aigu = 1, gain = 0.6, retard = 0 } = {}) => { s({ de: 380 * aigu, sommet: 2500 * aigu, a: 460 * aigu, duree: 0.17, gain, q: 1.1, retard }); b({ filtre: 'bandpass', q: 3, de: 950 * aigu, a: 620 * aigu, duree: 0.05, gain: gain * 0.35, attaque: 0.02, retard: retard + 0.07 }); };
const choquer = ({ m, b }, { f = 1900, gain = 0.16, retard = 0 } = {}) => { b({ filtre: 'bandpass', q: 3, de: 4200, a: 3000, duree: 0.012, gain: gain * 3, attaque: 0.001, retard }); m({ f, duree: 0.34, gain, retard }); };
const peser = ({ t, s }, { f = 96, duree = 0.6, gain = 0.6, retard = 0 } = {}) => {
  for (const ecart of [0.99, 1.01]) t({ de: f * 1.9 * ecart, a: f * 0.45, duree, gain: gain * 0.6, attaque: 0.05, retard, grain: 1.5, vibrato: [9, 30] });
  s({ de: 900, sommet: 360, a: 90, duree, gain: gain * 0.7, q: 1.3, retard });
};

// Couches : `t` ton { type, de, a }, `b` bruit filtré { filtre, de, a, q }, `s` souffle d'un geste { de, sommet, a },
// `m` métal { f, timbre }. Partout : duree et retard en secondes, gain, attaque ; `grain` : saturation, qui donne du poids ;
// `tenue` : temps où le son garde sa force avant de s'éteindre ; `vibrato` d'un ton : [battements par seconde, centièmes de demi-ton].
const SONS = {
  // ---------- impacts ----------
  faible: ({ t, b }) => {
    b({ filtre: 'bandpass', q: 0.8, de: 2500, a: 1200, duree: 0.05, gain: 0.75 });
    b({ de: 1100, a: 260, duree: 0.09, gain: 0.6 });
    t({ de: 200, a: 85, duree: 0.11, gain: 0.45, grain: 1.6 });
  },
  moyen: ({ t, b }) => {
    b({ filtre: 'highpass', de: 2400, a: 1500, duree: 0.03, gain: 0.5 });
    b({ filtre: 'bandpass', q: 0.8, de: 1700, a: 700, duree: 0.1, gain: 0.95 });
    b({ de: 1500, a: 200, duree: 0.17, gain: 0.7, grain: 1.4 });
    t({ de: 175, a: 58, duree: 0.2, gain: 0.6, grain: 2 });
  },
  fort: ({ t, b }) => {
    b({ filtre: 'highpass', de: 1900, a: 1200, duree: 0.045, gain: 0.8 });
    b({ filtre: 'bandpass', q: 0.8, de: 1500, a: 420, duree: 0.16, gain: 1 });
    b({ de: 3000, a: 130, duree: 0.36, gain: 0.75, grain: 2.4 });
    t({ de: 150, a: 40, duree: 0.38, gain: 0.7, grain: 3 });
    t({ de: 62, a: 31, duree: 0.55, gain: 0.8 });
  },
  ko: ({ t, b }) => {
    b({ filtre: 'highpass', de: 1500, a: 900, duree: 0.07, gain: 1 });
    b({ de: 7000, a: 90, duree: 1, gain: 0.8, grain: 3 });
    t({ de: 140, a: 27, duree: 0.8, gain: 0.8, grain: 3.6 });
    t({ de: 52, a: 23, duree: 1.7, gain: 1 });
    b({ filtre: 'bandpass', q: 1.1, de: 420, a: 80, duree: 1.9, gain: 0.55, retard: 0.05 });
  },
  // Taille de l'épée : la lame fend le tissu avant que le corps ne sonne.
  coupe: ({ t, b, m }) => {
    b({ filtre: 'bandpass', q: 1.1, de: 5200, a: 1500, duree: 0.11, gain: 0.9 });
    b({ de: 1300, a: 260, duree: 0.13, gain: 0.7 });
    t({ de: 165, a: 68, duree: 0.14, gain: 0.4, grain: 1.6 });
    m({ f: alea(1750, 1950), duree: 0.22, gain: 0.07 });
  },
  coupeForte: (c) => {
    SONS.fort(c);
    c.b({ filtre: 'bandpass', q: 1.1, de: 6500, a: 1300, duree: 0.2, gain: 0.8 });
    c.m({ f: 1500, duree: 0.6, gain: 0.09 });
  },
  // Bout de la lame : tintement clair, corps sec.
  pointe: ({ t, b, m }) => {
    b({ filtre: 'highpass', de: 5200, a: 3000, duree: 0.06, gain: 0.75 });
    b({ de: 2600, a: 180, duree: 0.24, gain: 0.6, grain: 2 });
    t({ de: 160, a: 46, duree: 0.28, gain: 0.6, grain: 2.4 });
    m({ f: 2350, duree: 0.95, gain: 0.2 });
    m({ f: 2362, duree: 0.8, gain: 0.12 });
  },
  // Ce que le coup abîme : l'étoffe craque fil après fil, la tôle du robot plie et sonne.
  dechire: ({ b }) => {
    b({ filtre: 'bandpass', q: 1.3, de: 1500, a: 4600, duree: 0.2, gain: 0.32, attaque: 0.03 });
    let retard = 0;
    for (let i = 0; i < 13; i += 1) {
      b({ filtre: 'bandpass', q: 2.2, de: 1700 + i * 190, a: 2600 + i * 230, duree: 0.022, gain: alea(0.3, 0.75), retard });
      retard += alea(0.009, 0.021);
    }
  },
  tole: ({ t, b, m }) => {
    m({ f: alea(520, 610), duree: 0.42, gain: 0.2 });
    m({ f: alea(1130, 1290), duree: 0.26, gain: 0.11, retard: 0.012 });
    b({ filtre: 'bandpass', q: 5, de: 2100, a: 760, duree: 0.13, gain: 0.55 });
    t({ de: 210, a: 120, duree: 0.09, gain: 0.3, grain: 2 });
  },
  // Peau huilée : une claque mouillée.
  claque: ({ b }) => {
    b({ filtre: 'bandpass', q: 1.6, de: 2100, a: 800, duree: 0.06, gain: 0.9 });
    b({ filtre: 'bandpass', q: 3, de: 3400, a: 1500, duree: 0.05, gain: 0.4, retard: 0.016 });
  },
  meteore: (c) => {
    SONS.fort(c);
    c.t({ type: 'sawtooth', de: 1100, a: 80, duree: 0.6, gain: 0.16 });
    c.b({ filtre: 'bandpass', q: 2, de: 4200, a: 300, duree: 0.55, gain: 0.45 });
  },
  entaille: ({ b, m }) => { m({ f: 1480, duree: 2, gain: 0.16, retard: 0.03 }); b({ filtre: 'highpass', de: 7500, a: 2400, duree: 0.7, gain: 0.35 }); },
  armure: ({ t, b, m }) => { b({ de: 1400, a: 220, duree: 0.13, gain: 0.7 }); t({ de: 190, a: 110, duree: 0.13, gain: 0.4, grain: 2 }); m({ f: 410, duree: 0.35, gain: 0.16 }); },
  bouclier: ({ t, b }) => {
    t({ type: 'triangle', de: 560, a: 300, duree: 0.28, gain: 0.34 });
    t({ de: 843, a: 450, duree: 0.2, gain: 0.12 });
    b({ filtre: 'bandpass', q: 3, de: 1900, a: 900, duree: 0.13, gain: 0.9 });
    t({ de: 130, a: 62, duree: 0.15, gain: 0.45, grain: 1.6 });
  },
  perce: (c) => { SONS.bouclier(c); for (let i = 0; i < 7; i += 1) c.b({ filtre: 'highpass', de: 3500, a: 6000, duree: 0.05, gain: alea(0.25, 0.6), retard: i * alea(0.015, 0.045) }); },
  brisure: ({ t, b, m }) => {
    b({ filtre: 'highpass', de: 2200, a: 6000, duree: 0.7, gain: 0.8 });
    b({ de: 2400, a: 90, duree: 0.6, gain: 0.7, grain: 2.4 });
    t({ de: 120, a: 30, duree: 0.7, gain: 0.8, grain: 2.4 });
    t({ type: 'triangle', de: 900, a: 140, duree: 0.6, gain: 0.2 });
    for (let i = 0; i < 9; i += 1) m({ f: alea(1900, 5200), duree: alea(0.15, 0.5), gain: 0.07, retard: 0.02 + i * alea(0.02, 0.05) });
  },
  contre: ({ t, b, m }) => {
    b({ filtre: 'highpass', de: 3200, a: 8000, duree: 0.2, gain: 0.6 });
    t({ de: 105, a: 38, duree: 0.6, gain: 0.8, grain: 2 });
    m({ f: 1320, duree: 1.7, gain: 0.2 });
    m({ f: 1327, duree: 1.5, gain: 0.14 });
    t({ type: 'triangle', de: 330, a: 990, duree: 0.4, gain: 0.14 });
  },
  contreActif: ({ s, m }) => { s({ de: 1500, sommet: 5200, a: 3000, duree: 0.16, gain: 0.25 }); m({ f: 2640, duree: 0.4, gain: 0.06 }); },
  saisie: ({ t, b }) => { b({ filtre: 'bandpass', q: 0.7, de: 1500, a: 500, duree: 0.09, gain: 0.8 }); b({ filtre: 'bandpass', q: 1.5, de: 900, a: 1500, duree: 0.12, gain: 0.3, retard: 0.03 }); t({ de: 150, a: 80, duree: 0.09, gain: 0.35 }); },
  // ---------- gestes ----------
  geste: ({ s, force }) => s({ de: 260, sommet: 700 + force * 28, a: 240, duree: 0.17 + force * 0.004, gain: 0.3 + force * 0.022, q: 1.1 }),
  lame: ({ s, force }) => {
    s({ de: 700, sommet: 2600 + force * 60, a: 800, duree: 0.19 + force * 0.004, gain: 0.26 + force * 0.018, q: 1.5 });
    s({ de: 3400, sommet: 6800, a: 3600, duree: 0.2, gain: 0.07 + force * 0.006, q: 7 });
  },
  // Un double d'aura surgit : un souffle grave et un chœur voilé.
  aura: ({ t, s, force }) => {
    s({ de: 180, sommet: 900 + force * 45, a: 260, duree: 0.3, gain: 0.45, q: 1 });
    t({ de: 104, a: 55, duree: 0.24, gain: 0.35, grain: 1.6 });
    for (const f of [110, 164.8, 220, 329.6]) for (const ecart of [0.994, 1.006]) t({ type: 'sawtooth', de: f * ecart, a: f * ecart * 1.03, duree: 0.34 + force * 0.012, gain: 0.07, attaque: 0.05, voile: [320, 1500 + force * 90, 240] });
  },
  // La vague qu'il renvoie après une parade.
  vague: ({ t, b, s }) => {
    s({ de: 240, sommet: 2600, a: 300, duree: 0.6, gain: 0.7, q: 0.8 });
    b({ de: 2600, a: 110, duree: 0.6, gain: 0.6, grain: 2 });
    t({ de: 130, a: 34, duree: 0.6, gain: 0.8, grain: 2.4 });
    for (const f of [146.8, 220, 293.7, 440]) for (const ecart of [0.995, 1.005]) t({ type: 'sawtooth', de: f * ecart, a: f * ecart, duree: 0.9, gain: 0.07, attaque: 0.04, voile: [500, 2800, 240] });
  },
  // Il accumule son aura : un bourdon qui monte avec la jauge (`force`, de 0 à 20).
  recolte: ({ t, s, force }) => {
    const f = 98 * 2 ** (force / 13);
    for (const r of [1, 1.5, 2, 3]) t({ type: 'sawtooth', de: f * r, a: f * r * 1.05, duree: 0.42, gain: 0.08, attaque: 0.14, voile: [240, 700 + force * 90, 260] });
    s({ de: 380, sommet: 1400 + force * 130, a: 620, duree: 0.38, gain: 0.16, q: 1.4 });
  },
  auraPleine: ({ t, b, s }) => {
    s({ de: 260, sommet: 5200, a: 900, duree: 0.8, gain: 0.45, q: 0.9 });
    b({ de: 3400, a: 100, duree: 0.7, gain: 0.5, grain: 2.4 });
    t({ de: 120, a: 32, duree: 0.8, gain: 0.8, grain: 2.4 });
    [146.8, 220, 293.7, 370, 440, 587.3].forEach((f, i) => { for (const ecart of [0.996, 1.004]) t({ type: 'sawtooth', de: f * ecart, a: f * ecart, duree: 1.7, gain: 0.06, retard: i * 0.035, attaque: 0.08, voile: [500, 3200, 300] }); });
  },
  // Stick Man dessine : la mine gratte d'un trait, ou va et vient ; une page claque ; la gomme frotte ; le point s'écrase.
  crayon: ({ t, b, s }) => {
    t({ type: 'triangle', de: 240, a: 760, duree: 0.2, gain: 0.28, attaque: 0.02 });
    s({ de: 1500, sommet: 5200, a: 2600, duree: 0.26, gain: 0.5, q: 1.8 });
    for (let i = 0; i < 9; i += 1) b({ filtre: 'bandpass', q: 3.5, de: 2600 + i * 260, a: 3400 + i * 260, duree: 0.03, gain: alea(0.25, 0.6), retard: i * 0.021 });
    b({ filtre: 'bandpass', q: 2, de: 900, a: 1500, duree: 0.2, gain: 0.22 });
  },
  gribouille: ({ b, s }) => {
    for (let i = 0; i < 8; i += 1) {
      const aller = i % 2 ? [4200, 2300] : [2100, 3900];
      b({ filtre: 'bandpass', q: 2.6, de: aller[0], a: aller[1], duree: 0.055, gain: alea(0.4, 0.75), retard: i * 0.047, attaque: 0.012 });
    }
    s({ de: 300, sommet: 1300, a: 500, duree: 0.44, gain: 0.3, q: 0.9 });
  },
  page: ({ b, s }) => {
    s({ de: 900, sommet: 4200, a: 1800, duree: 0.09, gain: 0.55, q: 0.9 });
    b({ filtre: 'highpass', de: 3800, a: 2600, duree: 0.03, gain: 0.7, retard: 0.05 });
    b({ filtre: 'bandpass', q: 1.2, de: 1400, a: 700, duree: 0.05, gain: 0.4, retard: 0.055 });
  },
  gomme: ({ t, b }) => {
    for (let i = 0; i < 4; i += 1) {
      b({ filtre: 'bandpass', q: 1.6, de: i % 2 ? 1500 : 800, a: i % 2 ? 700 : 1700, duree: 0.07, gain: 0.7, retard: i * 0.055, attaque: 0.02 });
      t({ type: 'triangle', de: 520 + i * 60, a: 700 + i * 60, duree: 0.05, gain: 0.07, retard: i * 0.055 });
    }
  },
  encre: ({ t, b, s }) => {
    t({ de: 300, a: 48, duree: 0.34, gain: 0.8, grain: 1.4 });
    b({ filtre: 'bandpass', q: 1.4, de: 900, a: 240, duree: 0.24, gain: 0.8 });
    s({ de: 1200, sommet: 3600, a: 700, duree: 0.34, gain: 0.35, q: 1.2 });
    for (let i = 0; i < 7; i += 1) t({ de: alea(500, 1300), a: alea(180, 360), duree: 0.06, gain: 0.13, retard: 0.07 + i * alea(0.02, 0.05) });
  },
  elan: ({ t, s }) => { s({ de: 200, sommet: 1300, a: 180, duree: 0.42, gain: 0.75, q: 0.8 }); t({ de: 120, a: 48, duree: 0.26, gain: 0.3, grain: 1.6 }); },
  concentration: ({ t, b, s }) => {
    s({ de: 220, sommet: 3400, a: 1600, duree: 0.42, gain: 0.6, q: 1.2 });
    t({ de: 82, a: 330, duree: 0.42, gain: 0.3, attaque: 0.22, grain: 2.4 });
    b({ filtre: 'bandpass', q: 1, de: 900, a: 300, duree: 0.25, gain: 0.5, retard: 0.24 });
  },
  // ---------- fauteuil et bras robotiques ----------
  // Un vérin part d'un coup sec ; le bras télescopique sort, étage après étage.
  verin: ({ t, b }) => {
    t({ type: 'sawtooth', de: 210, a: 640, duree: 0.15, gain: 0.22, attaque: 0.012, voile: [900, 2600, 700] });
    t({ type: 'triangle', de: 424, a: 1290, duree: 0.14, gain: 0.1, attaque: 0.012 });
    b({ filtre: 'highpass', de: 4200, a: 6800, duree: 0.13, gain: 0.32, attaque: 0.01 });
    b({ filtre: 'bandpass', q: 3, de: 1500, a: 700, duree: 0.04, gain: 0.7, retard: 0.12 });
    t({ de: 150, a: 80, duree: 0.07, gain: 0.4, retard: 0.12, grain: 1.6 });
  },
  telescope: ({ t, b, m }) => {
    t({ type: 'sawtooth', de: 170, a: 980, duree: 0.27, gain: 0.22, attaque: 0.02, voile: [700, 3400, 900] });
    b({ filtre: 'highpass', de: 3600, a: 7600, duree: 0.28, gain: 0.35, attaque: 0.03 });
    for (const [i, retard] of [0.05, 0.12, 0.19].entries()) {
      b({ filtre: 'bandpass', q: 4, de: 1700 + i * 500, a: 1100, duree: 0.035, gain: 0.7, retard });
      t({ de: 190 - i * 25, a: 90, duree: 0.06, gain: 0.35, retard, grain: 1.8 });
    }
    m({ f: 940, duree: 0.24, gain: 0.07, retard: 0.19 });
  },
  // Le propulseur s'allume ; `poussee` : juste de quoi sauter.
  propulseur: ({ t, b, s }) => {
    b({ filtre: 'highpass', de: 1800, a: 900, duree: 0.05, gain: 0.6 });
    b({ de: 2600, a: 420, duree: 0.62, gain: 0.85, attaque: 0.03, grain: 2.6 });
    b({ filtre: 'bandpass', q: 0.8, de: 700, a: 240, duree: 0.7, gain: 0.6, attaque: 0.04 });
    t({ de: 78, a: 44, duree: 0.6, gain: 0.7, attaque: 0.02, grain: 2.4 });
    s({ de: 900, sommet: 3400, a: 1200, duree: 0.6, gain: 0.25, q: 0.8 });
  },
  poussee: ({ t, b }) => {
    b({ de: 2300, a: 360, duree: 0.34, gain: 0.8, attaque: 0.015, grain: 2.2 });
    b({ filtre: 'bandpass', q: 0.9, de: 900, a: 300, duree: 0.36, gain: 0.5, attaque: 0.02 });
    t({ de: 92, a: 48, duree: 0.3, gain: 0.55, grain: 2 });
  },
  // Les moteurs des roues, à chaque mètre parcouru.
  roule: ({ t, b }) => {
    t({ type: 'triangle', de: 176, a: 184, duree: 0.26, gain: 0.12, attaque: 0.09 });
    t({ type: 'sawtooth', de: 352, a: 366, duree: 0.26, gain: 0.05, attaque: 0.09, voile: [500, 900, 500] });
    b({ filtre: 'bandpass', q: 1.2, de: 420, a: 380, duree: 0.24, gain: 0.3, attaque: 0.08 });
  },
  // ---------- trous noirs ----------
  // Un son qui s'enfonce : tout ce qui approche ralentit et devient grave.
  tir: ({ t, b, s, force }) => {
    t({ de: 210 + force * 3, a: 34, duree: 0.7, gain: 0.8, grain: 2.2 });
    s({ de: 2600, sommet: 900, a: 90, duree: 0.6, gain: 0.7, q: 1 });
    for (const f of [58, 87.2, 116.5]) t({ type: 'sawtooth', de: f * 1.5, a: f * 0.8, duree: 0.8, gain: 0.08, attaque: 0.05, voile: [900, 1600, 160] });
    b({ filtre: 'highpass', de: 2400, a: 700, duree: 0.06, gain: 0.5 });
  },
  microTir: ({ t, b }) => {
    t({ type: 'triangle', de: 1150, a: 190, duree: 0.11, gain: 0.45 });
    t({ de: 240, a: 60, duree: 0.12, gain: 0.5, grain: 1.6 });
    b({ filtre: 'bandpass', q: 2, de: 3200, a: 700, duree: 0.08, gain: 0.45 });
  },
  capture: ({ t, b, s }) => {
    s({ de: 4200, sommet: 1200, a: 80, duree: 0.75, gain: 0.7, q: 1.2 });
    t({ de: 330, a: 31, duree: 0.8, gain: 0.8, grain: 2.4 });
    t({ type: 'triangle', de: 660, a: 52, duree: 0.7, gain: 0.2 });
    b({ de: 900, a: 120, duree: 0.4, gain: 0.5 });
  },
  battement: ({ t, b }) => { t({ de: 74, a: 38, duree: 0.3, gain: 0.85, grain: 2 }); b({ filtre: 'bandpass', q: 2.4, de: 900, a: 240, duree: 0.16, gain: 0.45, attaque: 0.02 }); },
  // Il rend tout ce qu'il avait pris : une lumière qui siffle, puis le choc.
  evaporation: ({ t, b, s, m }) => {
    s({ de: 700, sommet: 7600, a: 3800, duree: 0.42, gain: 0.45, q: 1 });
    b({ filtre: 'highpass', de: 1600, a: 5200, duree: 0.3, gain: 0.6 });
    b({ de: 5200, a: 110, duree: 0.8, gain: 0.7, grain: 2.6 });
    t({ de: 130, a: 29, duree: 0.8, gain: 0.85, grain: 2.6 });
    for (const [i, f] of [1175, 1568, 2349, 3136].entries()) t({ de: f, a: f * 1.02, duree: 0.9, gain: 0.05, retard: 0.02 + i * 0.03, attaque: 0.03 });
    m({ f: 2093, duree: 0.8, gain: 0.05 });
  },
  pouf: ({ b, t }) => { b({ filtre: 'bandpass', q: 1.2, de: 2600, a: 5200, duree: 0.07, gain: 0.4 }); t({ de: 520, a: 1400, duree: 0.05, gain: 0.08 }); },
  absorption: ({ t, b, s }) => {
    s({ de: 4600, sommet: 1500, a: 130, duree: 0.42, gain: 0.7, q: 1.3 });
    t({ de: 260, a: 40, duree: 0.42, gain: 0.7, grain: 2 });
    b({ filtre: 'bandpass', q: 1, de: 1800, a: 300, duree: 0.09, gain: 0.6 });
  },
  absorbeActif: ({ t, s }) => {
    s({ de: 260, sommet: 1700, a: 420, duree: 0.4, gain: 0.4, q: 1.4 });
    for (const f of [55, 82.4, 110]) t({ type: 'sawtooth', de: f * 0.8, a: f, duree: 0.6, gain: 0.1, attaque: 0.12, voile: [200, 900, 200] });
  },
  // ---------- électricité ----------
  crepite: (c) => {
    c.b({ filtre: 'highpass', de: 5200, a: 2600, duree: 0.03, gain: 0.7 });
    c.t({ type: 'triangle', de: 2300, a: 300, duree: 0.07, gain: 0.22 });
    ronfler(c, { duree: 0.1, gain: 0.16 });
    claquer(c, 6, 0.11, 0.6);
  },
  arc: (c) => {
    c.b({ filtre: 'highpass', de: 3800, a: 1800, duree: 0.05, gain: 1 });
    c.t({ de: 210, a: 60, duree: 0.13, gain: 0.45, grain: 1.8 });
    ronfler(c, { f: 118, duree: 0.24, gain: 0.26 });
    c.b({ filtre: 'bandpass', q: 0.8, de: 6200, a: 2700, duree: 0.24, gain: 0.3 });
    claquer(c, 15, 0.26, 0.75);
  },
  // Deux mains qui repoussent : une poussée d'air grave, chargée de courant.
  impulsion: (c) => {
    c.t({ de: 190, a: 40, duree: 0.34, gain: 0.8, grain: 2.2 });
    c.s({ de: 300, sommet: 2400, a: 380, duree: 0.34, gain: 0.55, q: 0.9 });
    ronfler(c, { f: 150, vers: 74, duree: 0.28, gain: 0.24 });
    claquer(c, 12, 0.24, 0.65);
  },
  champ: (c) => {
    c.t({ de: 96, a: 44, duree: 0.46, gain: 0.65, grain: 2.2 });
    ronfler(c, { f: 62, vers: 128, duree: 0.46, gain: 0.26, attaque: 0.05 });
    c.s({ de: 500, sommet: 3600, a: 700, duree: 0.44, gain: 0.3, q: 1.1 });
    claquer(c, 20, 0.44, 0.6);
  },
  foudre: (c) => {
    c.b({ filtre: 'highpass', de: 2600, a: 1100, duree: 0.09, gain: 1 });
    c.b({ de: 6500, a: 110, duree: 0.6, gain: 0.7, grain: 2.8 });
    c.t({ de: 150, a: 33, duree: 0.6, gain: 0.8, grain: 2.6 });
    ronfler(c, { f: 104, duree: 0.42, gain: 0.3, clarte: 4200 });
    claquer(c, 26, 0.5, 0.85);
  },
  // Le ciel se déchire, puis roule longtemps.
  tonnerre: (c) => {
    SONS.foudre(c);
    c.b({ de: 7500, a: 70, duree: 1.4, gain: 0.8, grain: 3.4 });
    c.t({ de: 68, a: 24, duree: 1.7, gain: 0.95, grain: 2 });
    let retard = 0.12;
    for (let i = 0; i < 6; i += 1) {
      c.b({ de: alea(240, 520), a: 55, duree: alea(0.5, 1), gain: alea(0.5, 0.9) * (1 - i * 0.12), attaque: 0.05, retard, grain: 2 });
      retard += alea(0.12, 0.3);
    }
  },
  ascension: (c) => {
    c.b({ filtre: 'highpass', de: 2400, a: 5200, duree: 0.08, gain: 0.7 });
    ronfler(c, { f: 72, vers: 230, duree: 0.6, gain: 0.3, attaque: 0.03, clarte: 3800 });
    c.t({ de: 120, a: 46, duree: 0.36, gain: 0.65, grain: 2.2 });
    c.s({ de: 340, sommet: 3400, a: 900, duree: 0.6, gain: 0.5, q: 0.9 });
    claquer(c, 24, 0.56, 0.6);
  },
  // Les condensateurs se remplissent : un sifflement qui monte, le ronflement qui le suit.
  charge: (c) => {
    c.t({ type: 'triangle', de: 260, a: 2300, duree: 0.9, gain: 0.16, attaque: 0.3 });
    c.t({ de: 392, a: 3450, duree: 0.9, gain: 0.07, attaque: 0.4 });
    ronfler(c, { f: 50, vers: 150, duree: 0.95, gain: 0.26, attaque: 0.35 });
    claquer(c, 10, 0.9, 0.4);
    claquer(c, 12, 0.4, 0.6, 0.5);
  },
  // Un palier de charge est franchi : `force` dit lequel.
  palier: (c) => {
    const f = 440 * 1.5 ** c.force;
    c.b({ filtre: 'highpass', de: 4200, a: 2400, duree: 0.05, gain: 0.8 });
    for (const r of [1, 1.5, 2.01]) c.t({ type: 'triangle', de: f * r, a: f * r * 1.04, duree: 0.4, gain: 0.2 / r });
    ronfler(c, { f: 80 + 24 * c.force, duree: 0.3, gain: 0.2 });
    claquer(c, 7 + 6 * c.force, 0.24, 0.6);
  },
  rechargePrete: (c) => {
    for (const [i, f] of [587, 880].entries()) c.t({ type: 'triangle', de: f, a: f * 1.01, duree: 0.36, gain: 0.2, retard: i * 0.08, attaque: 0.01 });
    claquer(c, 5, 0.18, 0.35);
  },
  rechargeEnCours: (c) => { c.t({ type: 'triangle', de: 230, a: 120, duree: 0.13, gain: 0.35 }); claquer(c, 4, 0.12, 0.5); },
  tirFoudre: (c) => {
    c.b({ filtre: 'highpass', de: 3000, a: 1400, duree: 0.06, gain: 0.8 });
    c.t({ de: 230, a: 44, duree: 0.42, gain: 0.75, grain: 2.2 });
    ronfler(c, { f: 190, vers: 80, duree: 0.42, gain: 0.3, clarte: 3800 });
    c.s({ de: 3200, sommet: 1500, a: 300, duree: 0.42, gain: 0.45, q: 1 });
    claquer(c, 16, 0.34, 0.65);
  },
  microTirFoudre: (c) => {
    c.b({ filtre: 'highpass', de: 5600, a: 3200, duree: 0.024, gain: 0.55 });
    c.t({ type: 'triangle', de: 2700, a: 420, duree: 0.075, gain: 0.32 });
    c.t({ de: 260, a: 90, duree: 0.08, gain: 0.3 });
    claquer(c, 3, 0.05, 0.45);
  },
  // Il est traversé par le courant : le ronflement haché de ses muscles qui se tétanisent.
  captureFoudre: (c) => {
    SONS.arc(c);
    for (let i = 0; i < 9; i += 1) ronfler(c, { f: 92, duree: 0.034, gain: 0.34, attaque: 0.003, clarte: 4200, retard: 0.05 + i * 0.045 });
    claquer(c, 20, 0.42, 0.7, 0.05);
  },
  battementFoudre: (c) => { ronfler(c, { f: 96, duree: 0.09, gain: 0.3, clarte: 4200 }); claquer(c, 6, 0.1, 0.7); },
  evaporationFoudre: (c) => {
    c.b({ filtre: 'highpass', de: 2200, a: 5200, duree: 0.2, gain: 0.8 });
    c.b({ de: 5200, a: 120, duree: 0.6, gain: 0.65, grain: 2.6 });
    c.t({ de: 150, a: 34, duree: 0.6, gain: 0.8, grain: 2.4 });
    ronfler(c, { f: 140, vers: 60, duree: 0.4, gain: 0.26 });
    claquer(c, 30, 0.7, 0.75);
  },
  poufFoudre: (c) => claquer(c, 4, 0.07, 0.6),
  // Le dôme se dresse en bourdonnant ; quand il a tout avalé, il se brise en une pluie d'étincelles.
  dome: (c) => {
    ronfler(c, { f: 58, vers: 116, duree: 0.7, gain: 0.26, attaque: 0.12, clarte: 2200 });
    for (const f of [232, 348, 466]) c.t({ de: f * 0.94, a: f, duree: 0.7, gain: 0.09, attaque: 0.1 });
    c.s({ de: 420, sommet: 2600, a: 1200, duree: 0.5, gain: 0.26, q: 1.6 });
    claquer(c, 12, 0.5, 0.4);
  },
  domeRompu: (c) => {
    c.b({ filtre: 'highpass', de: 3600, a: 7000, duree: 0.34, gain: 0.6 });
    c.t({ de: 240, a: 46, duree: 0.4, gain: 0.7, grain: 2.2 });
    ronfler(c, { f: 210, vers: 52, duree: 0.44, gain: 0.3 });
    for (let i = 0; i < 5; i += 1) c.m({ f: alea(1500, 3200), duree: alea(0.12, 0.3), gain: 0.05, retard: 0.02 + i * 0.03 });
    claquer(c, 34, 0.62, 0.7);
  },
  // ---------- lumière, espace et temps ----------
  livre: ({ t, b }) => {
    b({ filtre: 'bandpass', q: 1.1, de: 2700, a: 1200, duree: 0.045, gain: 0.6 });
    b({ de: 1300, a: 220, duree: 0.1, gain: 0.8 });
    t({ de: 165, a: 78, duree: 0.12, gain: 0.5, grain: 1.8 });
    b({ filtre: 'highpass', de: 3800, a: 5200, duree: 0.04, gain: 0.25, retard: 0.05 });
  },
  // Le livre s'ouvre d'un coup : l'air est chassé, les pages défilent, une onde claire en sort.
  pages: (c) => {
    c.t({ de: 190, a: 66, duree: 0.16, gain: 0.45, grain: 1.6 });
    c.s({ de: 420, sommet: 2600, a: 700, duree: 0.3, gain: 0.5, q: 0.9 });
    for (let i = 0; i < 11; i += 1) c.b({ filtre: 'bandpass', q: 1.4, de: 2400 + i * 210, a: 3600 + i * 160, duree: 0.024, gain: alea(0.25, 0.6), retard: 0.02 + 0.024 * i * (1 - i * 0.03) });
    tinter(c, [1318, 1760, 2637], { ecart: 0.04, duree: 0.7, gain: 0.07, retard: 0.03 });
  },
  courbure: (c) => { courber(c); tinter(c, [1318, 1976], { duree: 0.5, gain: 0.05, retard: 0.04 }); },
  grandeCourbure: (c) => {
    courber(c, { f: 210, duree: 0.62, gain: 0.34, souffle: 0.7 });
    c.t({ de: 105, a: 34, duree: 0.6, gain: 0.8, grain: 2.2 });
    c.b({ de: 3600, a: 130, duree: 0.46, gain: 0.5, grain: 2 });
    tinter(c, [784, 1175, 1568, 2349], { ecart: 0.028, duree: 1, gain: 0.07 });
  },
  // Tout devient plus lourd.
  gravite: ({ t, b }) => {
    t({ de: 150, a: 31, duree: 0.55, gain: 0.9, grain: 2.4 });
    t({ de: 66, a: 27, duree: 0.9, gain: 0.7 });
    b({ de: 950, a: 70, duree: 0.42, gain: 0.7, grain: 1.8 });
    for (let i = 0; i < 5; i += 1) b({ filtre: 'bandpass', q: 3, de: alea(700, 2200), a: 500, duree: 0.05, gain: alea(0.08, 0.24), retard: 0.07 + i * alea(0.03, 0.06) });
  },
  // Les câbles tirent, la cabine monte ; un timbre : on est arrivé.
  ascenseur: ({ t, s, m }) => {
    t({ type: 'triangle', de: 104, a: 330, duree: 0.42, gain: 0.3, attaque: 0.03 });
    t({ type: 'sawtooth', de: 52, a: 165, duree: 0.42, gain: 0.16, attaque: 0.03, voile: [420, 1500, 500] });
    s({ de: 320, sommet: 2400, a: 900, duree: 0.42, gain: 0.35, q: 1.1 });
    m({ f: 1318, timbre: CLOCHE, duree: 1.1, gain: 0.16, retard: 0.3 });
  },
  // Des grains de poussière, bousculés au hasard.
  grains: ({ t, b }) => {
    for (let i = 0; i < 15; i += 1) {
      const f = alea(1300, 4300);
      const retard = alea(0, 0.3);
      t({ type: 'triangle', de: f, a: f * alea(0.88, 1.12), duree: 0.055, gain: 0.16, retard });
      b({ filtre: 'highpass', de: 5200, a: 4200, duree: 0.012, gain: 0.2, retard });
    }
  },
  // Il file presque aussi vite que la lumière : le son monte à son approche, et retombe derrière lui.
  relativite: (c) => {
    c.s({ de: 500, sommet: 6200, a: 240, duree: 0.6, gain: 0.7, q: 0.9 });
    for (const ecart of [0.993, 1.007]) {
      c.t({ type: 'sawtooth', de: 180 * ecart, a: 1500 * ecart, duree: 0.24, gain: 0.12, attaque: 0.14, voile: [900, 5200, 3000] });
      c.t({ type: 'sawtooth', de: 1400 * ecart, a: 150, duree: 0.44, gain: 0.14, retard: 0.17, voile: [4200, 1600, 300] });
    }
    c.t({ de: 130, a: 40, duree: 0.42, gain: 0.6, grain: 2 });
    tinter(c, [1568, 2093, 2637, 3136], { ecart: 0.03, duree: 0.8, gain: 0.05, retard: 0.1 });
  },
  // L'espace se plie : tout est aspiré, puis plus rien. Il se déplie ailleurs.
  repli: ({ t, b }) => {
    b({ filtre: 'bandpass', q: 1.1, de: 240, sommet: 900, a: 5200, duree: 0.42, attaque: 0.35, gain: 0.55 });
    for (const r of [1, 1.5, 2.01]) t({ type: 'triangle', de: 110 * r, a: 980 * r, duree: 0.4, attaque: 0.34, gain: 0.2 / r });
  },
  deplie: (c) => {
    c.b({ filtre: 'highpass', de: 3600, a: 1800, duree: 0.04, gain: 0.7 });
    c.t({ de: 760, a: 60, duree: 0.26, gain: 0.7, grain: 1.6 });
    c.s({ de: 3800, sommet: 1400, a: 260, duree: 0.3, gain: 0.5, q: 1 });
    tinter(c, [2093, 1568, 1318], { ecart: 0.04, duree: 0.7, gain: 0.07 });
  },
  // Le couvercle s'ouvre, et le tic-tac s'entend ; `montreVide` : le ressort n'est pas encore remonté.
  montre: (c) => {
    c.b({ filtre: 'highpass', de: 4200, a: 2600, duree: 0.022, gain: 0.6 });
    c.m({ f: 3100, duree: 0.14, gain: 0.06 });
    for (let i = 0; i < 3; i += 1) tic(c, 0.13 + i * 0.13, i % 2 ? 0.86 : 1);
  },
  montreVide: (c) => { tic(c, 0, 0.6); tic(c, 0.09, 0.5, 0.8); c.t({ type: 'triangle', de: 210, a: 110, duree: 0.12, gain: 0.3 }); },
  // Le temps s'étire : chaque battement vient plus tard et plus grave que le précédent.
  temps: (c) => {
    let retard = 0.02;
    for (let i = 0; i < 8; i += 1) {
      tic(c, retard, 0.91 ** i, 1.1);
      retard += 0.07 * 1.42 ** i;
    }
    c.t({ type: 'triangle', de: 520, a: 98, duree: 1.5, gain: 0.2, attaque: 0.04 });
    c.t({ type: 'sawtooth', de: 261, a: 49, duree: 1.5, gain: 0.12, attaque: 0.04, voile: [1800, 700, 160] });
    c.m({ f: 147, timbre: CLOCHE, duree: 2.4, gain: 0.3, retard: 0.04 });
    c.s({ de: 3000, sommet: 900, a: 160, duree: 0.9, gain: 0.35, q: 1.1 });
  },
  // Une formule s'écrit en lettres de lumière ; ou à la craie, sur l'ardoise.
  formule: (c) => {
    const gamme = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568];
    for (let i = 0; i < 10; i += 1) tinter(c, [gamme[Math.floor(Math.random() * gamme.length)] * (i > 6 ? 2 : 1)], { duree: 0.5, gain: 0.05, retard: 0.02 + i * 0.052 + alea(0, 0.02) });
    c.b({ filtre: 'bandpass', q: 2.4, de: 5200, a: 7200, duree: 0.55, gain: 0.14, attaque: 0.08 });
  },
  craie: ({ t, b }) => {
    let retard = 0;
    for (let i = 0; i < 6; i += 1) {
      const trait = alea(0.05, 0.11);
      b({ filtre: 'bandpass', q: 2.8, de: alea(2300, 3300), a: alea(3000, 4300), duree: trait, gain: alea(0.35, 0.6), attaque: 0.012, retard });
      if (i % 2 === 0) {
        b({ filtre: 'bandpass', q: 3, de: 1500, a: 900, duree: 0.018, gain: 0.8, retard });
        t({ de: 620, a: 380, duree: 0.022, gain: 0.22, retard });
      }
      retard += trait + alea(0.015, 0.05);
    }
  },
  // Quelques mesures au violon, un coup d'archet après l'autre (voir `victoireViolon`).
  violon: (c) => {
    for (const [f, debut, tenue] of [[493.9, 0.07, 0.26], [587.3, 0.37, 0.27], [784, 0.67, 0.58], [740, 1.3, 0.22], [659.3, 1.55, 0.22], [587.3, 1.8, 0.24], [523.3, 2.07, 0.2], [659.3, 2.3, 0.2], [587.3, 2.53, 0.2], [440, 2.76, 0.21], [493.9, 3, 0.34], [392, 3.36, 0.56], [246.9, 3.36, 0.56]]) frotter(c, f, debut, tenue);
  },
  // L'obturateur, puis l'ampoule du flash.
  declic: ({ t, b }) => {
    b({ filtre: 'highpass', de: 3000, a: 1800, duree: 0.018, gain: 0.9 });
    t({ de: 420, a: 180, duree: 0.03, gain: 0.4 });
    b({ filtre: 'bandpass', q: 2, de: 2200, a: 1400, duree: 0.03, gain: 0.8, retard: 0.07 });
    t({ de: 300, a: 140, duree: 0.04, gain: 0.35, retard: 0.07 });
    b({ de: 6000, a: 300, duree: 0.24, gain: 0.5, retard: 0.012 });
    t({ type: 'triangle', de: 3800, a: 9500, duree: 0.7, gain: 0.03, retard: 0.1, attaque: 0.2 });
  },
  // Son image du passé reste là où il n'est plus.
  paradoxe: (c) => {
    c.s({ de: 3600, sommet: 1400, a: 3800, duree: 0.5, gain: 0.3, q: 3 });
    for (const f of [740, 1109, 1480]) c.m({ f, timbre: CLOCHE, duree: 1.2, gain: 0.07, attaque: 0.09 });
    tic(c, 0.02, 0.8);
    tic(c, 0.3, 0.7);
  },
  deviation: (c) => {
    c.t({ type: 'triangle', de: 1250, a: 2300, duree: 0.16, gain: 0.3 });
    c.s({ de: 900, sommet: 3200, a: 1400, duree: 0.2, gain: 0.4, q: 2 });
    tinter(c, [2637], { duree: 0.4, gain: 0.08 });
  },
  tinte: (c) => { tinter(c, [[1568, 2093], [1760, 2637], [1318, 1976]][Math.floor(Math.random() * 3)], { ecart: 0.025, duree: 0.5, gain: 0.09 }); c.b({ filtre: 'highpass', de: 5200, a: 7600, duree: 0.12, gain: 0.2 }); },
  palierLumiere: (c) => {
    const f = 523 * 1.5 ** c.force;
    tinter(c, [f, f * 1.5, f * 2], { ecart: 0.045, duree: 0.6, gain: 0.14 });
    c.s({ de: 700, sommet: 3800, a: 1500, duree: 0.24, gain: 0.3, q: 1.2 });
  },
  microTirLumiere: (c) => {
    c.t({ type: 'triangle', de: 3100, a: 1200, duree: 0.09, gain: 0.35 });
    c.t({ de: 330, a: 110, duree: 0.09, gain: 0.35 });
    tinter(c, [2637], { duree: 0.3, gain: 0.07 });
  },
  tirLumiere: (c) => {
    c.t({ de: 260, a: 52, duree: 0.4, gain: 0.7, grain: 2 });
    c.s({ de: 5200, sommet: 2200, a: 500, duree: 0.45, gain: 0.4, q: 1 });
    for (const f of [523, 784, 1046, 1568]) for (const ecart of [0.996, 1.004]) c.t({ type: 'sawtooth', de: f * ecart * 1.02, a: f * ecart, duree: 0.5, gain: 0.05, voile: [5200, 3000, 600] });
    tinter(c, [2093, 3136], { duree: 0.6, gain: 0.07 });
  },
  // L'impulsion se disperse en grains de lumière.
  evaporationLumiere: (c) => {
    c.b({ filtre: 'highpass', de: 2400, a: 6800, duree: 0.3, gain: 0.7 });
    c.b({ de: 6200, a: 130, duree: 0.55, gain: 0.6, grain: 2.2 });
    c.t({ de: 170, a: 36, duree: 0.55, gain: 0.8, grain: 2.2 });
    tinter(c, [1046, 1568, 2093, 2637, 3136, 4186], { ecart: 0.022, duree: 0.8, gain: 0.07, retard: 0.02 });
  },
  poufLumiere: (c) => tinter(c, [alea(2600, 4200)], { duree: 0.18, gain: 0.2 }),
  // La masse devient énergie : la sphère enfle pendant une seconde et demie, puis tout est rendu d'un coup.
  tirEnergie: ({ t, b }) => {
    for (const r of [1, 1.5, 2, 3]) t({ type: 'sawtooth', de: 55 * r, a: 110 * r, duree: 1.75, attaque: 1.45, gain: 0.16 / Math.sqrt(r), voile: [160, 900, 4200] });
    for (const f of [523, 659, 784, 1046]) t({ de: f * 0.5, a: f, duree: 1.7, attaque: 1.4, gain: 0.07 });
    b({ filtre: 'bandpass', q: 1, de: 300, sommet: 900, a: 3600, duree: 1.7, attaque: 1.45, gain: 0.35 });
  },
  captureEnergie: (c) => {
    c.s({ de: 5200, sommet: 1600, a: 300, duree: 0.6, gain: 0.5, q: 1.4 });
    c.t({ de: 180, a: 52, duree: 0.5, gain: 0.6, grain: 1.8 });
    tinter(c, [1046, 784], { ecart: 0.07, gain: 0.07 });
  },
  battementEnergie: (c) => { c.t({ de: 96, a: 48, duree: 0.2, gain: 0.6, grain: 1.8 }); tinter(c, [alea(1200, 2600)], { duree: 0.3, gain: 0.08 }); },
  evaporationEnergie: (c) => {
    c.b({ filtre: 'highpass', de: 2200, a: 7800, duree: 0.45, gain: 0.7 });
    c.b({ de: 9000, a: 80, duree: 1.7, gain: 0.8, grain: 3 });
    c.t({ de: 120, a: 23, duree: 1.9, gain: 1, grain: 2.6 });
    c.t({ de: 48, a: 22, duree: 2.4, gain: 0.8 });
    for (const f of [261.6, 392, 523, 659, 784, 1046]) for (const ecart of [0.997, 1.003]) c.t({ type: 'sawtooth', de: f * ecart, a: f * ecart, duree: 2.8, gain: 0.05, retard: 0.06, attaque: 0.05, voile: [900, 5200, 300] });
    tinter(c, [1046, 1318, 1568, 2093, 2637, 3136], { ecart: 0.06, duree: 2, gain: 0.07, retard: 0.1 });
  },
  // ---------- le marais de Quenouille ----------
  froisse: ({ b }) => { for (let i = 0; i < 4; i += 1) b({ filtre: 'bandpass', q: 1.2, de: alea(2600, 5200), a: alea(1500, 2600), duree: 0.07, gain: alea(0.15, 0.4), attaque: 0.012, retard: i * 0.035 }); },
  roseau: ({ b, s }) => { s({ de: 700, sommet: 3900, a: 1100, duree: 0.16, gain: 0.5, q: 1.3 }); b({ filtre: 'highpass', de: 4200, a: 2400, duree: 0.03, gain: 0.55, retard: 0.07 }); },
  epi: ({ t, s }) => { s({ de: 180, sommet: 820, a: 200, duree: 0.24, gain: 0.55, q: 0.9 }); t({ de: 120, a: 70, duree: 0.14, gain: 0.35, retard: 0.05 }); },
  eclabousse: (c) => { c.b({ filtre: 'bandpass', q: 0.8, de: 900, a: 2600, duree: 0.13, gain: 0.5, attaque: 0.01 }); c.b({ de: 1500, a: 260, duree: 0.24, gain: 0.5, retard: 0.03 }); bulles(c, 4, 0.2, 0.16, 0.06); },
  vase: (c) => { c.b({ de: 620, a: 180, duree: 0.34, gain: 0.7, attaque: 0.05, grain: 1.5 }); c.t({ de: 90, a: 150, duree: 0.24, gain: 0.34, attaque: 0.04 }); bulles(c, 6, 0.34, 0.24); },
  surf: (c) => { c.b({ filtre: 'bandpass', q: 0.7, de: 420, a: 1500, duree: 0.5, tenue: 0.1, gain: 0.8, attaque: 0.06 }); c.b({ filtre: 'highpass', de: 3000, a: 1800, duree: 0.42, gain: 0.22, attaque: 0.1 }); bulles(c, 7, 0.45, 0.16); },
  gonfle: ({ t, s }) => { t({ type: 'triangle', de: 110, a: 310, duree: 0.42, gain: 0.3, attaque: 0.1, vibrato: [22, 30] }); s({ de: 200, sommet: 900, a: 1300, duree: 0.4, gain: 0.2, q: 1.4 }); },
  pop: ({ t, b }) => { t({ de: 210, a: 760, duree: 0.075, gain: 0.75, attaque: 0.002 }); b({ filtre: 'bandpass', q: 1.6, de: 1900, a: 900, duree: 0.03, gain: 0.7 }); },
  bourre: ({ b, t }) => { b({ filtre: 'bandpass', q: 0.6, de: 1500, a: 500, duree: 0.34, gain: 0.55, attaque: 0.015 }); t({ de: 150, a: 70, duree: 0.13, gain: 0.3 }); },
  duvet: ({ s }) => { for (let i = 0; i < 4; i += 1) s({ de: 500 + i * 160, sommet: 2100 + i * 380, a: 700, duree: 0.2, gain: 0.34, q: 1.1, retard: i * 0.095 }); },
  geyser: (c) => { c.s({ de: 240, sommet: 3300, a: 900, duree: 0.5, gain: 0.6, q: 0.8 }); c.b({ de: 2600, a: 300, duree: 0.5, gain: 0.5, attaque: 0.03 }); c.t({ de: 70, a: 190, duree: 0.24, gain: 0.5, grain: 1.6 }); bulles(c, 5, 0.4, 0.16, 0.08); },
  croa: (c) => { coasser(c, alea(135, 175)); coasser(c, alea(180, 215), 0.26, 0.4, 5); },
  renversant: (c) => {
    c.t({ de: 240, a: 760, duree: 0.13, gain: 0.5, attaque: 0.004 });
    c.b({ de: 3600, a: 140, duree: 0.5, gain: 0.75, grain: 2.4, retard: 0.03 });
    c.t({ de: 150, a: 42, duree: 0.5, gain: 0.8, grain: 2.2, retard: 0.03 });
    [0, 0.11, 0.24].forEach((retard, i) => c.t({ type: 'sawtooth', de: [220, 262, 330][i], a: [210, 250, 350][i], duree: i === 2 ? 0.34 : 0.09, gain: 0.24, attaque: 0.012, retard: 0.05 + retard, voile: [[700, 1500, 800], [500, 2200, 900], [900, 2600, 700]][i] }));
  },
  boit: (c) => { c.s({ de: 2400, sommet: 900, a: 240, duree: 0.26, gain: 0.5, q: 1.8 }); bulles(c, 5, 0.3, 0.3, 0.05); },
  tapis: (c) => { c.b({ filtre: 'bandpass', q: 0.9, de: 2800, a: 1200, duree: 0.24, gain: 0.5, attaque: 0.02 }); c.t({ de: 130, a: 62, duree: 0.2, gain: 0.5, retard: 0.08, grain: 1.5 }); bulles(c, 3, 0.2, 0.2, 0.1); },
  bond: (c) => { c.t({ de: 130, a: 330, duree: 0.11, gain: 0.5, attaque: 0.004 }); c.b({ de: 1300, a: 340, duree: 0.1, gain: 0.5 }); },
  nuage: ({ b, s }) => { b({ filtre: 'bandpass', q: 0.6, de: 900, a: 380, duree: 0.7, gain: 0.5, attaque: 0.05 }); s({ de: 400, sommet: 1800, a: 500, duree: 0.6, gain: 0.24, q: 0.8 }); },
  maraisAgite: (c) => { bulles(c, 9, 0.5, 0.3); coasser(c, 150, 0.16, 0.4); },
  eclosion: (c) => {
    c.s({ de: 300, sommet: 4200, a: 1600, duree: 0.6, gain: 0.5, q: 0.9 });
    c.t({ de: 80, a: 240, duree: 0.34, gain: 0.5, attaque: 0.1, grain: 1.8 });
    [392, 523, 659, 880].forEach((f, i) => c.t({ type: 'triangle', de: f, a: f, duree: 0.8, gain: 0.12, retard: 0.08 + i * 0.05, attaque: 0.02 }));
    coasser(c, 130, 0.12, 0.45);
  },
  // « Ils sont là ! » : trois syllabes rauques, et tout le marais qui répond.
  ilsSontLa: (c) => {
    [[0, 205, 215, 0.12, [420, 2300, 500]], [0.17, 190, 180, 0.16, [700, 1100, 500]], [0.38, 250, 205, 0.55, [900, 1500, 900]]].forEach(([retard, de, a, duree, voile]) => {
      for (const ecart of [0.99, 1.01, 0.5]) c.t({ type: 'sawtooth', de: de * ecart, a: a * ecart, duree, gain: 0.3, attaque: 0.02, retard, voile, vibrato: [7, 30] });
    });
    c.b({ de: 900, a: 90, duree: 1.3, gain: 0.5, retard: 0.45, grain: 2 });
    [150, 122, 176, 98].forEach((f, i) => coasser(c, f, 0.62 + i * 0.19, 0.42, 8));
  },
  microTirGrenouille: (c) => { coasser(c, 230, 0, 0.5, 4); c.t({ de: 190, a: 460, duree: 0.09, gain: 0.5, attaque: 0.003 }); },
  tirGrenouille: (c) => { coasser(c, 118, 0, 0.6, 8); c.t({ de: 90, a: 260, duree: 0.16, gain: 0.7, attaque: 0.005, grain: 1.6 }); c.b({ de: 1800, a: 300, duree: 0.24, gain: 0.5 }); },
  poufGrenouille: (c) => { c.b({ filtre: 'bandpass', q: 0.8, de: 1600, a: 600, duree: 0.14, gain: 0.5 }); bulles(c, 2, 0.1, 0.2); },
  // Elle saute de sa vague, qui part sans elle, puis s'étale.
  microTirVague: (c) => { c.b({ filtre: 'bandpass', q: 0.7, de: 700, a: 2100, duree: 0.3, gain: 0.7, attaque: 0.03 }); c.t({ de: 80, a: 170, duree: 0.16, gain: 0.34, attaque: 0.02 }); bulles(c, 5, 0.3, 0.18, 0.06); },
  poufVague: (c) => { c.b({ de: 1100, a: 200, duree: 0.34, gain: 0.5, attaque: 0.03 }); bulles(c, 6, 0.3, 0.2); },
  evaporationGrenouille: (c) => {
    c.b({ de: 4200, a: 160, duree: 0.7, gain: 0.85, grain: 2.4 });
    c.t({ de: 210, a: 48, duree: 0.45, gain: 0.8, grain: 2 });
    c.b({ filtre: 'bandpass', q: 0.6, de: 1200, a: 420, duree: 0.9, gain: 0.45, attaque: 0.06, retard: 0.08 });
    bulles(c, 7, 0.5, 0.22, 0.1);
  },
  // ---------- déplacements ----------
  pas: ({ t, b, matiere }) => {
    if (matiere === 'neige') { b({ filtre: 'bandpass', q: 0.9, de: 2600, a: 1300, duree: 0.13, gain: 0.32, attaque: 0.02 }); t({ de: 150, a: 105, duree: 0.09, gain: 0.16 }); } else { b({ filtre: 'bandpass', q: 1, de: 2100, a: 1100, duree: 0.035, gain: 0.3 }); b({ de: 700, a: 200, duree: 0.07, gain: 0.3 }); }
  },
  saut: ({ b, s }) => { b({ de: 800, a: 220, duree: 0.08, gain: 0.35 }); s({ de: 260, sommet: 800, a: 300, duree: 0.2, gain: 0.26, q: 0.9 }); },
  doubleSaut: ({ b, s }) => { s({ de: 420, sommet: 1700, a: 500, duree: 0.24, gain: 0.4, q: 0.9 }); b({ de: 1100, a: 180, duree: 0.16, gain: 0.35 }); },
  reception: ({ t, b }) => { b({ de: 900, a: 160, duree: 0.12, gain: 0.55 }); t({ de: 115, a: 55, duree: 0.11, gain: 0.35 }); },
  receptionDure: ({ t, b }) => {
    b({ de: 2200, a: 110, duree: 0.36, gain: 0.75, grain: 2 });
    t({ de: 105, a: 36, duree: 0.36, gain: 0.7, grain: 2.4 });
    for (let i = 0; i < 6; i += 1) b({ filtre: 'bandpass', q: 3, de: alea(900, 3200), a: 700, duree: 0.05, gain: alea(0.1, 0.32), retard: 0.06 + i * alea(0.025, 0.06) });
  },
  // La lame qu'on tire, puis qu'on rentre jusqu'à la garde.
  degaine: ({ b, s, m }) => { s({ de: 2400, sommet: 6400, a: 5200, duree: 0.2, gain: 0.5, q: 2.4 }); b({ filtre: 'bandpass', q: 5, de: 3000, a: 5800, duree: 0.15, gain: 0.35 }); m({ f: 2650, duree: 0.6, gain: 0.06, retard: 0.1 }); },
  rengaine: ({ b, s, m }) => { s({ de: 5200, sommet: 4000, a: 1700, duree: 0.18, gain: 0.45, q: 2.2 }); b({ filtre: 'bandpass', q: 2, de: 1900, a: 900, duree: 0.035, gain: 0.7, retard: 0.15 }); m({ f: 1450, duree: 0.12, gain: 0.05, retard: 0.15 }); },
  sprint: ({ b, s }) => { b({ de: 900, a: 200, duree: 0.12, gain: 0.45 }); s({ de: 200, sommet: 900, a: 220, duree: 0.32, gain: 0.34, q: 0.8 }); },
  freinage: ({ b }) => { b({ filtre: 'bandpass', q: 1.4, de: 1700, a: 800, duree: 0.28, gain: 0.4, attaque: 0.03 }); },
  roulade: ({ b, s }) => { b({ de: 600, a: 200, duree: 0.34, gain: 0.45, attaque: 0.05 }); s({ de: 300, sommet: 1000, a: 260, duree: 0.34, gain: 0.26, q: 0.8 }); },
  esquive: ({ s }) => { s({ de: 500, sommet: 2600, a: 700, duree: 0.24, gain: 0.42, q: 1.2 }); },
  rebord: ({ t, b }) => { b({ de: 1500, a: 280, duree: 0.09, gain: 0.6 }); t({ de: 150, a: 85, duree: 0.09, gain: 0.3 }); for (let i = 0; i < 4; i += 1) b({ filtre: 'bandpass', q: 4, de: alea(1500, 3500), a: 1200, duree: 0.03, gain: 0.25, retard: 0.05 + i * alea(0.03, 0.06) }); },
  // ---------- les animaux de Darwin ----------
  carnet: ({ b, t }) => { b({ filtre: 'bandpass', q: 1, de: 1500, a: 620, duree: 0.05, gain: 0.6, attaque: 0.002 }); t({ de: 190, a: 110, duree: 0.07, gain: 0.4 }); b({ filtre: 'highpass', de: 3600, a: 2600, duree: 0.06, gain: 0.16, attaque: 0.02, retard: 0.02 }); },
  papier: ({ b }) => { for (let i = 0; i < 3; i += 1) b({ filtre: 'bandpass', q: 0.9, de: alea(2600, 4800), a: alea(1800, 2800), duree: 0.06, gain: alea(0.15, 0.32), attaque: 0.015, retard: i * 0.045 }); },
  papiers: ({ b }) => { for (let i = 0; i < 8; i += 1) b({ filtre: 'bandpass', q: 0.9, de: alea(2400, 5600), a: alea(1500, 3000), duree: alea(0.05, 0.1), gain: alea(0.12, 0.36), attaque: 0.015, retard: i * 0.05 * alea(0.7, 1.3) }); },
  pagesFolles: ({ b, s }) => { for (let i = 0; i < 22; i += 1) b({ filtre: 'bandpass', q: 1, de: 2400 + i * 130, a: 1700 + i * 70, duree: 0.045, gain: 0.14 + i * 0.012, attaque: 0.01, retard: 0.9 * (i / 22) ** 0.7 }); s({ de: 300, sommet: 3400, a: 1400, duree: 1, gain: 0.3, q: 0.8 }); },
  plume: (c) => gratter(c, 7),
  sacoche: ({ b, t, m }) => { b({ de: 900, a: 240, duree: 0.13, gain: 0.7, grain: 1.3 }); t({ de: 130, a: 70, duree: 0.12, gain: 0.5 }); m({ f: 2150, duree: 0.12, gain: 0.05, retard: 0.02 }); },
  fossile: ({ b, t }) => { b({ filtre: 'bandpass', q: 2.2, de: 1250, a: 760, duree: 0.06, gain: 0.8, attaque: 0.001 }); t({ de: 260, a: 120, duree: 0.09, gain: 0.5, grain: 1.5 }); grener({ b }, 5, 0.14, 0.24, 0.03); },
  laiton: ({ s, m }) => { s({ de: 500, sommet: 2300, a: 600, duree: 0.17, gain: 0.5, q: 1.1 }); m({ f: 1340, duree: 0.4, gain: 0.1, retard: 0.05 }); },
  sifflet: ({ t, b }) => {
    for (const ecart of [1, 1.004]) { t({ de: 2050 * ecart, a: 2460 * ecart, duree: 0.1, gain: 0.16, attaque: 0.01, vibrato: [30, 45] }); t({ de: 2460 * ecart, a: 2380 * ecart, duree: 0.19, gain: 0.18, attaque: 0.01, retard: 0.09, vibrato: [30, 55] }); }
    b({ filtre: 'bandpass', q: 6, de: 2400, a: 2500, duree: 0.26, gain: 0.16, attaque: 0.02 });
  },
  pinson: (c) => gazouiller(c, [3300, 4100, 3700, 4500], { gain: 0.24 }),
  mouette: ({ t }) => [[0, 1180, 0.2], [0.21, 1040, 0.26]].forEach(([retard, f, duree]) => { for (const ecart of [0.99, 1.01]) t({ type: 'sawtooth', de: f * 1.25 * ecart, a: f * 0.82, duree, gain: 0.17, attaque: 0.03, retard, voile: [1800, 3600, 1500], vibrato: [13, 50] }); }),
  ailes: (c) => [0, 0.075, 0.15, 0.225].forEach((retard, i) => battre(c, retard, { grave: 2, gain: 0.34 - i * 0.05 })),
  grandesAiles: (c) => { battre(c, 0, { grave: 0.6, gain: 0.8 }); battre(c, 0.24, { grave: 0.55, gain: 0.6 }); },
  lezard: ({ b }) => { for (let i = 0; i < 7; i += 1) b({ filtre: 'bandpass', q: 3, de: alea(2400, 3600), a: 1500, duree: 0.018, gain: alea(0.2, 0.4), attaque: 0.002, retard: i * 0.032 }); },
  iguane: ({ b, t }) => { b({ filtre: 'highpass', de: 4200, a: 2600, duree: 0.3, gain: 0.32, attaque: 0.05 }); for (let i = 0; i < 5; i += 1) b({ filtre: 'bandpass', q: 2, de: 1500, a: 800, duree: 0.03, gain: 0.34, retard: i * 0.055 }); t({ type: 'sawtooth', de: 120, a: 84, duree: 0.26, gain: 0.16, attaque: 0.04, voile: [500, 900, 300] }); },
  queue: ({ s, b }) => { s({ de: 240, sommet: 3200, a: 420, duree: 0.24, gain: 0.85, q: 1 }); b({ filtre: 'highpass', de: 3400, a: 1400, duree: 0.03, gain: 0.5, retard: 0.1 }); },
  tortue: ({ t, b }) => { t({ type: 'sawtooth', de: 74, a: 52, duree: 0.42, gain: 0.3, attaque: 0.07, voile: [300, 620, 200], vibrato: [17, 40] }); b({ de: 420, a: 90, duree: 0.22, gain: 0.7, attaque: 0.01, grain: 1.4 }); t({ de: 84, a: 42, duree: 0.26, gain: 0.6, retard: 0.16 }); },
  graines: (c) => grener(c, 14, 0.3, 0.34),
  liane: ({ b, t, s }) => { for (let i = 0; i < 6; i += 1) b({ filtre: 'bandpass', q: 1.6, de: alea(900, 2200), a: alea(500, 1000), duree: 0.05, gain: alea(0.3, 0.5), attaque: 0.006, retard: i * 0.04 }); t({ type: 'triangle', de: 90, a: 210, duree: 0.3, gain: 0.26, attaque: 0.05, grain: 1.5 }); s({ de: 300, sommet: 1500, a: 700, duree: 0.3, gain: 0.34, q: 1 }); },
  volcan: ({ b, t }) => { b({ de: 700, a: 60, duree: 1.3, gain: 0.9, attaque: 0.04, grain: 2.4 }); t({ de: 58, a: 27, duree: 1.2, gain: 0.8, grain: 2.4 }); },
  arbre: ({ t, b, s }) => {
    [196, 294, 392, 494, 587, 784].forEach((f, i) => { t({ type: 'triangle', de: f, a: f, duree: 2, gain: 0.11, attaque: 0.1, retard: i * 0.045 }); t({ de: f * 2.002, a: f * 2, duree: 1.3, gain: 0.04, attaque: 0.12, retard: i * 0.045 }); });
    s({ de: 240, sommet: 4200, a: 1200, duree: 1.1, gain: 0.7, q: 0.7 });
    b({ de: 2600, a: 70, duree: 1.3, gain: 0.8, retard: 0.24, grain: 2.4 });
  },
  // Il a compris : il note, et un palier de plus s'ouvre.
  analyse: (c) => { c.b({ de: 1100, a: 300, duree: 0.08, gain: 0.6 }); gratter(c, 5, { retard: 0.05, gain: 0.3 }); c.m({ f: 1760, duree: 0.4, gain: 0.06, retard: 0.3 }); },
  adaptationPrise: ({ m, s }) => { m({ f: 1174, duree: 0.45, gain: 0.07 }); m({ f: 1760, duree: 0.5, gain: 0.06, retard: 0.06 }); s({ de: 600, sommet: 2600, a: 900, duree: 0.2, gain: 0.2, q: 1.1 }); },
  evolution: (c) => { [392, 494, 587, 784].forEach((f, i) => c.t({ type: 'triangle', de: f, a: f, duree: 0.7, gain: 0.13, attaque: 0.02, retard: i * 0.07 })); gazouiller(c, [2900, 3600, 3200], { retard: 0.3, gain: 0.14 }); },
  microTirPinson: (c) => { battre(c, 0, { grave: 2, gain: 0.4 }); battre(c, 0.08, { grave: 2.2, gain: 0.3 }); },
  poufAnimal: ({ b }) => { b({ filtre: 'bandpass', q: 0.7, de: 1900, a: 620, duree: 0.16, gain: 0.4, attaque: 0.01 }); for (let i = 0; i < 3; i += 1) b({ filtre: 'bandpass', q: 1.2, de: alea(2600, 4400), a: 1800, duree: 0.05, gain: 0.16, attaque: 0.01, retard: 0.03 + i * 0.05 }); },
  captureLiane: ({ b, t }) => { b({ filtre: 'bandpass', q: 1.4, de: 1500, a: 500, duree: 0.12, gain: 0.8 }); t({ type: 'triangle', de: 180, a: 92, duree: 0.2, gain: 0.5, grain: 1.5 }); for (let i = 0; i < 4; i += 1) b({ filtre: 'bandpass', q: 2, de: alea(1100, 2400), a: 800, duree: 0.03, gain: 0.34, retard: 0.05 + i * 0.045 }); },
  battementLiane: ({ b }) => b({ filtre: 'bandpass', q: 1.6, de: 1300, a: 700, duree: 0.05, gain: 0.3, attaque: 0.01 }),
  // ---------- la mécanique de Newton ----------
  canne: (c) => fendre(c),
  canneLourde: (c) => { fendre(c, { aigu: 0.7, gain: 0.9 }); c.t({ de: 120, a: 60, duree: 0.16, gain: 0.3, retard: 0.06 }); },
  canneSol: ({ b, t, m }) => { b({ filtre: 'bandpass', q: 1.8, de: 1400, a: 500, duree: 0.06, gain: 0.9, attaque: 0.001 }); t({ de: 170, a: 62, duree: 0.16, gain: 0.7, grain: 1.6 }); m({ f: 1480, duree: 0.14, gain: 0.04 }); },
  pommeau: (c) => { fendre(c, { aigu: 0.85, gain: 0.5 }); choquer(c, { f: 1240, gain: 0.1, retard: 0.05 }); c.t({ de: 150, a: 58, duree: 0.18, gain: 0.55, retard: 0.05, grain: 1.5 }); },
  pendule: (c) => { c.b({ filtre: 'bandpass', q: 5, de: 2600, a: 2100, duree: 0.03, gain: 0.3 }); choquer(c, { f: 2450, gain: 0.05, retard: 0.03 }); },
  choc: (c) => { choquer(c, { gain: 0.2 }); choquer(c, { f: 2130, gain: 0.08, retard: 0.05 }); fendre(c, { aigu: 1.3, gain: 0.4, retard: 0.01 }); },
  feuillage: ({ b }) => { for (let i = 0; i < 9; i += 1) b({ filtre: 'bandpass', q: 0.8, de: alea(2600, 5200), a: alea(1800, 3200), duree: alea(0.05, 0.11), gain: alea(0.1, 0.3), attaque: 0.02, retard: i * 0.032 }); },
  pommeSol: ({ b, t }) => { t({ de: 210, a: 88, duree: 0.09, gain: 0.7 }); b({ de: 900, a: 260, duree: 0.06, gain: 0.5, attaque: 0.001 }); t({ de: 180, a: 92, duree: 0.06, gain: 0.25, retard: 0.17 }); },
  pommeMain: ({ b, t }) => { b({ filtre: 'bandpass', q: 1.2, de: 1300, a: 520, duree: 0.05, gain: 0.6, attaque: 0.002 }); t({ de: 230, a: 130, duree: 0.05, gain: 0.35 }); },
  lance: ({ s, t }) => { s({ de: 320, sommet: 1700, a: 420, duree: 0.24, gain: 0.7, q: 1 }); t({ type: 'triangle', de: 190, a: 330, duree: 0.16, gain: 0.16, attaque: 0.03 }); },
  prisme: (c) => tinter(c, [1568, 2093, 2637], { ecart: 0.04, duree: 0.8, gain: 0.07 }),
  rayons: (c) => { tinter(c, [1047, 1175, 1319, 1397, 1568, 1760, 1976], { ecart: 0.018, duree: 0.6, gain: 0.06 }); c.s({ de: 900, sommet: 5200, a: 2400, duree: 0.34, gain: 0.32, q: 1.2 }); },
  gravite: (c) => peser(c),
  ondeGravite: (c) => { peser(c, { f: 74, duree: 1.1, gain: 0.85 }); c.b({ de: 420, a: 50, duree: 0.8, gain: 0.6, attaque: 0.05, grain: 1.6 }); },
  effondrement: (c) => { c.s({ de: 120, sommet: 2600, a: 300, duree: 0.34, gain: 0.6, q: 0.8 }); c.t({ de: 92, a: 25, duree: 1.5, gain: 1, retard: 0.14, grain: 2.6 }); c.b({ de: 3000, a: 60, duree: 1.3, gain: 0.9, retard: 0.14, grain: 2.4 }); tinter(c, [523, 784, 1047, 1568], { ecart: 0.06, duree: 1.6, gain: 0.05, retard: 0.3 }); },
  fronde: (c) => { fendre(c, { aigu: 1.1, gain: 0.7 }); c.t({ type: 'triangle', de: 130, a: 420, duree: 0.3, gain: 0.3, attaque: 0.03 }); choquer(c, { f: 980, gain: 0.07 }); },
  mine: ({ t, b }) => { t({ de: 160, a: 70, duree: 0.18, gain: 0.6, grain: 1.5 }); b({ filtre: 'bandpass', q: 1.5, de: 800, a: 320, duree: 0.2, gain: 0.35, attaque: 0.02 }); },
  mineArmee: (c) => { tic(c, 0, 0.6, 0.5); c.t({ de: 150, a: 190, duree: 0.24, gain: 0.3, attaque: 0.03, vibrato: [12, 30] }); },
  mineDeclenchee: (c) => { peser(c, { f: 150, duree: 0.3, gain: 0.7 }); tinter(c, [392], { duree: 0.4, gain: 0.08 }); },
  champ: (c) => { peser(c, { f: 120, duree: 0.7, gain: 0.8 }); tinter(c, [330, 262], { ecart: 0.07, duree: 0.6, gain: 0.06 }); },
  elanMoyen: ({ s, m }) => { s({ de: 400, sommet: 1800, a: 900, duree: 0.2, gain: 0.3, q: 1.2 }); m({ f: 880, timbre: VERRE, duree: 0.35, gain: 0.07 }); },
  elanMaximal: (c) => { c.s({ de: 300, sommet: 3200, a: 1400, duree: 0.34, gain: 0.4, q: 1.1 }); tinter(c, [659, 988, 1319], { ecart: 0.055, duree: 0.6, gain: 0.08 }); },
  bondPomme: ({ t, b }) => { t({ de: 250, a: 120, duree: 0.07, gain: 0.6 }); b({ de: 1000, a: 300, duree: 0.04, gain: 0.35, attaque: 0.001 }); },
  tirPomme: ({ s }) => s({ de: 420, sommet: 1500, a: 500, duree: 0.16, gain: 0.4, q: 1.1 }),
  poufPomme: ({ b, t }) => { b({ filtre: 'bandpass', q: 0.9, de: 1700, a: 520, duree: 0.09, gain: 0.6, attaque: 0.002 }); t({ de: 200, a: 90, duree: 0.07, gain: 0.35 }); for (let i = 0; i < 3; i += 1) b({ filtre: 'bandpass', q: 2, de: alea(1800, 3200), a: 1200, duree: 0.025, gain: 0.22, retard: 0.03 + i * 0.03 }); },
  tirPendule: ({ s }) => s({ de: 700, sommet: 3200, a: 900, duree: 0.15, gain: 0.4, q: 1.4 }),
  poufPendule: (c) => choquer(c, { f: 1700, gain: 0.1 }),
  tirMine: ({ b }) => b({ filtre: 'bandpass', q: 2, de: 600, a: 380, duree: 0.16, gain: 0.35, attaque: 0.03 }),
  poufMine: (c) => peser(c, { f: 130, duree: 0.25, gain: 0.5 }),
  tirRayon: ({ s }) => s({ de: 2400, sommet: 6200, a: 3800, duree: 0.14, gain: 0.3, q: 1.6 }),
  poufRayon: ({ b }) => b({ filtre: 'highpass', de: 6000, a: 5000, duree: 0.03, gain: 0.1, attaque: 0.005 }),
  // ---------- la chambre d'Échalas : des étoffes, des ressorts, et une oie ----------
  couette: ({ s, b }) => { s({ de: 180, sommet: 900, a: 200, duree: 0.24, gain: 0.8, q: 0.7 }); b({ de: 700, a: 200, duree: 0.12, gain: 0.35, attaque: 0.03 }); },
  traversin: ({ b, t }) => { b({ de: 900, a: 90, duree: 0.24, gain: 1, attaque: 0.002 }); t({ de: 130, a: 50, duree: 0.2, gain: 0.8 }); b({ filtre: 'highpass', de: 3800, a: 2600, duree: 0.3, gain: 0.12, attaque: 0.05 }); },
  pompon: ({ s, t }) => { s({ de: 420, sommet: 2300, a: 500, duree: 0.18, gain: 0.7, q: 1.1 }); t({ type: 'triangle', de: 300, a: 620, duree: 0.1, gain: 0.25, retard: 0.07 }); },
  // Deux plaintes nasales, la seconde plus basse.
  cacarde: ({ t }) => { for (const [f, retard] of [[520, 0], [430, 0.15]]) for (const [rapport, gain] of [[1, 0.4], [2.02, 0.2]]) t({ type: 'sawtooth', de: f * rapport, a: f * rapport * 0.78, duree: 0.13, gain, attaque: 0.008, retard, voile: [1100, 2200, 800], vibrato: [34, 90] }); },
  couic: ({ t }) => { t({ type: 'triangle', de: 620, a: 1350, duree: 0.07, gain: 0.35 }); t({ type: 'triangle', de: 1250, a: 560, duree: 0.09, gain: 0.3, retard: 0.07 }); },
  baille: ({ t, b }) => { t({ type: 'sawtooth', de: 190, a: 330, duree: 0.24, gain: 0.3, attaque: 0.08, voile: [300, 1000, 900] }); t({ type: 'sawtooth', de: 330, a: 120, duree: 0.5, gain: 0.34, attaque: 0.04, retard: 0.2, voile: [900, 700, 260] }); b({ filtre: 'bandpass', q: 0.8, de: 700, a: 1400, duree: 0.5, gain: 0.16, attaque: 0.16 }); },
  // L'air entre en ronflant, et ressort en sifflant.
  ronfle: ({ t, b }) => { t({ type: 'sawtooth', de: 62, a: 88, duree: 0.4, gain: 0.5, attaque: 0.1, voile: [240, 620, 300], vibrato: [26, 60] }); b({ filtre: 'bandpass', q: 7, de: 1500, a: 900, duree: 0.34, gain: 0.3, attaque: 0.1, retard: 0.46 }); },
  reveilMatin: ({ m, b }) => { for (let i = 0; i < 7; i += 1) m({ f: i % 2 ? 2350 : 1980, timbre: CLOCHE, duree: 0.12, gain: 0.09, retard: i * 0.042 }); b({ filtre: 'bandpass', q: 3, de: 4200, a: 3600, duree: 0.28, gain: 0.12, attaque: 0.01 }); },
  ressort: ({ t }) => { t({ type: 'triangle', de: 130, a: 760, duree: 0.34, gain: 0.55, attaque: 0.01, vibrato: [21, 190] }); t({ de: 90, a: 210, duree: 0.14, gain: 0.5 }); },
  plancher: ({ b, t }) => { b({ filtre: 'bandpass', q: 1.4, de: 1500, a: 420, duree: 0.08, gain: 1, attaque: 0.001 }); t({ de: 120, a: 44, duree: 0.34, gain: 0.95, grain: 2 }); for (let i = 0; i < 4; i += 1) b({ filtre: 'bandpass', q: 2.4, de: alea(900, 2200), a: 600, duree: 0.03, gain: 0.4, retard: 0.06 + i * 0.045 }); },
  comete: ({ s, t, b }) => { s({ de: 260, sommet: 4600, a: 500, duree: 0.5, gain: 0.9, q: 0.9 }); t({ de: 180, a: 34, duree: 0.7, gain: 0.8, grain: 2.4 }); b({ de: 4200, a: 110, duree: 0.6, gain: 0.5, attaque: 0.01, grain: 2 }); },
  reveilMonte: ({ t }) => { [392, 523].forEach((f, i) => t({ type: 'triangle', de: f, a: f * 1.02, duree: 0.3, gain: 0.26, attaque: 0.01, retard: i * 0.07 })); },
  grandReveil: ({ m, t, s }) => { for (let i = 0; i < 8; i += 1) m({ f: i % 2 ? 2350 : 1980, timbre: CLOCHE, duree: 0.16, gain: 0.07, retard: i * 0.04 }); [330, 494, 659, 988].forEach((f, i) => t({ type: 'triangle', de: f, a: f, duree: 0.9, gain: 0.16, attaque: 0.02, retard: 0.1 + i * 0.05 })); s({ de: 240, sommet: 3600, a: 1300, duree: 0.5, gain: 0.4, q: 1 }); },
  soin: (c) => { c.t({ type: 'triangle', de: 330, a: 494, duree: 0.24, gain: 0.3, attaque: 0.03 }); tinter(c, [988, 1319], { ecart: 0.08, duree: 0.6, gain: 0.06, retard: 0.08 }); },
  ramasse: ({ b }) => { for (let i = 0; i < 3; i += 1) b({ filtre: 'bandpass', q: 1.6, de: alea(1400, 2600), a: 700, duree: 0.045, gain: 0.5, attaque: 0.002, retard: i * 0.085 }); },
  deterre: ({ b, t }) => { t({ de: 90, a: 260, duree: 0.13, gain: 0.7 }); b({ de: 1500, a: 260, duree: 0.24, gain: 0.7, attaque: 0.01, grain: 1.6 }); },
  tirBrioche: ({ s }) => s({ de: 300, sommet: 1300, a: 380, duree: 0.18, gain: 0.5, q: 0.9 }),
  bondBrioche: ({ b, t }) => { t({ de: 190, a: 90, duree: 0.08, gain: 0.5 }); b({ de: 700, a: 220, duree: 0.06, gain: 0.35, attaque: 0.004 }); },
  poufBrioche: ({ b }) => b({ filtre: 'bandpass', q: 0.7, de: 1500, a: 520, duree: 0.12, gain: 0.5, attaque: 0.008 }),
  // ---------- moments forts ----------
  // Trois coups de cloche de ring.
  jaugePleine: ({ b, m }) => { for (const i of [0, 1, 2]) { m({ f: 1090, timbre: CLOCHE, duree: 1.3, gain: 0.2, retard: i * 0.17 }); b({ filtre: 'bandpass', q: 2, de: 3000, a: 1500, duree: 0.02, gain: 0.4, retard: i * 0.17 }); } },
  smashFinal: ({ t, s }) => {
    [294, 440, 587, 880, 1175].forEach((f, i) => { t({ type: 'triangle', de: f, a: f, duree: 1.3, gain: 0.13, retard: i * 0.06, attaque: 0.02 }); t({ de: f * 2.003, a: f * 2, duree: 0.9, gain: 0.05, retard: i * 0.06 }); });
    s({ de: 800, sommet: 6000, a: 3000, duree: 0.7, gain: 0.2, q: 1.2 });
  },
  ultime: ({ t, b, s }) => {
    s({ de: 160, sommet: 5200, a: 2600, duree: 0.5, gain: 0.8, q: 0.8 });
    t({ de: 55, a: 420, duree: 0.45, gain: 0.35, attaque: 0.3, grain: 3 });
    b({ de: 5200, a: 90, duree: 1, gain: 0.75, retard: 0.3, grain: 3 });
    t({ de: 110, a: 26, duree: 1.1, gain: 0.9, retard: 0.3, grain: 2.6 });
  },
  ejection: ({ t, b, s }) => {
    b({ filtre: 'highpass', de: 2600, a: 900, duree: 0.12, gain: 0.9 });
    b({ de: 8000, a: 80, duree: 1.5, gain: 0.85, grain: 3.4 });
    t({ de: 170, a: 25, duree: 1.2, gain: 0.95, grain: 3 });
    s({ de: 3800, sommet: 1500, a: 220, duree: 0.9, gain: 0.6, q: 1.6 });
    b({ de: 1800, a: 70, duree: 1.3, gain: 0.4, retard: 0.26, grain: 2 });
  },
  reapparition: ({ t, s }) => { [440, 659, 880].forEach((f, i) => t({ type: 'triangle', de: f, a: f, duree: 1.1, gain: 0.09, attaque: 0.12, retard: i * 0.07 })); s({ de: 600, sommet: 4200, a: 1500, duree: 0.6, gain: 0.16, q: 1.4 }); },
  // Gros tambour du décompte, coup d'envoi, puis gong de fin.
  compte: ({ t, b }) => { t({ de: 135, a: 58, duree: 0.5, gain: 0.75, grain: 2 }); b({ de: 1500, a: 180, duree: 0.13, gain: 0.5 }); },
  depart: ({ t, b, m }) => { t({ de: 150, a: 40, duree: 0.9, gain: 0.9, grain: 2.6 }); b({ de: 4200, a: 160, duree: 0.5, gain: 0.6, grain: 2 }); m({ f: 620, timbre: CLOCHE, duree: 1.6, gain: 0.1 }); b({ filtre: 'highpass', de: 5500, a: 4500, duree: 1.1, gain: 0.22 }); },
  fin: ({ t, b, m }) => { m({ f: 118, timbre: CLOCHE, duree: 3.2, gain: 0.42, attaque: 0.02 }); m({ f: 171, timbre: CLOCHE, duree: 2.4, gain: 0.2, attaque: 0.03 }); t({ de: 90, a: 38, duree: 0.9, gain: 0.8, grain: 2 }); b({ de: 1800, a: 120, duree: 0.4, gain: 0.4 }); },
  // Victoire : tambours, puis une quinte ouverte de cuivres.
  victoire: ({ t, b }) => {
    for (const [retard, gain] of [[0, 0.5], [0.16, 0.55], [0.32, 0.9]]) { t({ de: 140, a: 52, duree: 0.55, gain, retard, grain: 2 }); b({ de: 1700, a: 170, duree: 0.16, gain: gain * 0.6, retard }); }
    for (const f of [73.4, 146.8, 220, 293.7, 440]) for (const ecart of [0.996, 1.004]) t({ type: 'sawtooth', de: f * ecart, a: f * ecart, duree: 2.6, gain: 0.085, retard: 0.32, attaque: 0.09, voile: [500, 2400, 260] });
  },
  // ---------- menus ----------
  curseur: ({ t, b }) => { b({ filtre: 'bandpass', q: 3, de: 2600, a: 2000, duree: 0.03, gain: 0.3 }); t({ de: 640, a: 520, duree: 0.045, gain: 0.07 }); },
  retour: ({ t, s }) => { s({ de: 2200, sommet: 1100, a: 320, duree: 0.2, gain: 0.3, q: 1.2 }); t({ de: 120, a: 62, duree: 0.13, gain: 0.35 }); },
  valide: ({ t, b, s, m }) => { t({ de: 130, a: 56, duree: 0.22, gain: 0.55, grain: 1.6 }); b({ de: 2000, a: 400, duree: 0.06, gain: 0.4 }); s({ de: 700, sommet: 3600, a: 1400, duree: 0.22, gain: 0.2, q: 1.1 }); m({ f: 1760, duree: 0.5, gain: 0.035 }); },
  pret: ({ t, b, s, m }) => { s({ de: 250, sommet: 4200, a: 1200, duree: 0.4, gain: 0.5, q: 0.9 }); t({ de: 135, a: 36, duree: 0.9, gain: 0.85, retard: 0.14, grain: 2.6 }); b({ de: 3600, a: 130, duree: 0.5, gain: 0.55, retard: 0.14, grain: 2 }); m({ f: 880, duree: 1.3, gain: 0.07, retard: 0.14 }); },
};

// Table de mixage : [volume, part renvoyée par le lieu]. Volumes réglés à la mesure, du pas discret à l'éjection.
const MIXAGE = {
  faible: [2.7, 0.05], moyen: [1.78, 0.14], fort: [1.27, 0.3], ko: [1.15, 0.75], coupe: [3, 0.14], coupeForte: [1.35, 0.3], pointe: [2.06, 0.32],
  meteore: [1.4, 0.35], aura: [0.6, 0.35], vague: [0.8, 0.6], recolte: [0.83, 0.3], auraPleine: [0.37, 0.6], claque: [5.7, 0.08], dechire: [1.6, 0.12], tole: [2.9, 0.2], entaille: [1.78, 0.8], armure: [2.54, 0.14], bouclier: [2.07, 0.14], perce: [2.57, 0.2], brisure: [1.1, 0.5],
  contre: [1.27, 0.6], contreActif: [1.26, 0.2], saisie: [2.34, 0.1], geste: [0.39, 0.05], lame: [0.51, 0.07], elan: [0.45, 0.14],
  crayon: [0.84, 0.12], gribouille: [0.67, 0.12], page: [1.37, 0.08], gomme: [0.72, 0.1], encre: [2.3, 0.3],
  verin: [0.7, 0.08], telescope: [0.75, 0.12], propulseur: [0.55, 0.2], poussee: [0.32, 0.12], roule: [0.38, 0.04],
  tir: [1, 0.45], microTir: [1.6, 0.12], capture: [0.9, 0.5], battement: [1, 0.2], evaporation: [1, 0.6], pouf: [3, 0.1], absorption: [1, 0.35], absorbeActif: [0.75, 0.3],
  crepite: [2.4, 0.08], arc: [2.6, 0.2], impulsion: [0.82, 0.2], champ: [0.71, 0.2], foudre: [1, 0.45], tonnerre: [1, 0.8], ascension: [0.9, 0.25], charge: [0.92, 0.2], palier: [1, 0.2],
  rechargePrete: [1.1, 0.15], rechargeEnCours: [1.35, 0.05], tirFoudre: [1, 0.3], microTirFoudre: [3.4, 0.08], captureFoudre: [2, 0.25], battementFoudre: [2.5, 0.1], evaporationFoudre: [0.86, 0.45], poufFoudre: [1, 0.05],
  dome: [0.86, 0.25], domeRompu: [1, 0.4],
  livre: [1.84, 0.08], pages: [0.68, 0.2], courbure: [0.64, 0.25], grandeCourbure: [1, 0.4], gravite: [0.56, 0.25], ascenseur: [0.89, 0.25], grains: [1.38, 0.2], relativite: [0.68, 0.35], repli: [0.28, 0.3], deplie: [1.12, 0.35],
  montre: [0.72, 0.08], montreVide: [1.22, 0.05], temps: [0.94, 0.55], formule: [1.7, 0.4], craie: [0.67, 0.1], violon: [0.68, 0.5], declic: [1.8, 0.12], paradoxe: [0.91, 0.5], deviation: [0.73, 0.3], tinte: [2.16, 0.3], palierLumiere: [1.1, 0.3],
  microTirLumiere: [3.55, 0.15], tirLumiere: [1.08, 0.35], evaporationLumiere: [1, 0.45], poufLumiere: [1.8, 0.2], tirEnergie: [0.72, 0.4], captureEnergie: [1, 0.35], battementEnergie: [1.46, 0.2], evaporationEnergie: [1.04, 0.85],
  froisse: [1.4, 0.06], roseau: [0.62, 0.08], epi: [0.5, 0.08], eclabousse: [1.1, 0.15], vase: [0.6, 0.15], surf: [1.3, 0.2], gonfle: [1.3, 0.12], pop: [1, 0.12],
  bourre: [0.8, 0.15], duvet: [0.95, 0.15], geyser: [1.2, 0.3], croa: [1.5, 0.2], renversant: [1.05, 0.5], boit: [1.9, 0.25], tapis: [1, 0.15], bond: [1.2, 0.12],
  nuage: [0.6, 0.3], maraisAgite: [1.7, 0.25], eclosion: [0.95, 0.45], ilsSontLa: [1.25, 0.55], microTirGrenouille: [1.9, 0.12], tirGrenouille: [1.6, 0.35], poufGrenouille: [1.15, 0.1], microTirVague: [1.3, 0.2], poufVague: [1.1, 0.2], evaporationGrenouille: [1, 0.45],
  carnet: [2.19, 0.1], papier: [1.82, 0.1], papiers: [1.6, 0.15], pagesFolles: [1.29, 0.3], plume: [2.14, 0.1], sacoche: [1.36, 0.1], fossile: [1.8, 0.1], laiton: [1.24, 0.1], sifflet: [2.19, 0.35], pinson: [2.11, 0.2], mouette: [2.99, 0.45], ailes: [1.29, 0.12], grandesAiles: [1.05, 0.2], lezard: [2.26, 0.1], iguane: [1.55, 0.1],
  queue: [1, 0.15], tortue: [1.17, 0.15], graines: [2.21, 0.1], liane: [1.51, 0.1], volcan: [0.78, 0.5], arbre: [1, 0.55], analyse: [2.32, 0.2], adaptationPrise: [2.19, 0.3], evolution: [5.01, 0.4], microTirPinson: [1.5, 0.1], poufAnimal: [1.51, 0.1], captureLiane: [1.66, 0.15], battementLiane: [3.39, 0.1],
  canne: [0.93, 0.08], canneLourde: [0.79, 0.12], canneSol: [2.32, 0.12], pommeau: [0.93, 0.12], pendule: [5.69, 0.12], choc: [1.55, 0.2], feuillage: [1.17, 0.08], pommeSol: [2.43, 0.12], pommeMain: [3.8, 0.08], prisme: [2.19, 0.35], rayons: [1.33, 0.35],
  gravite: [0.71, 0.25], ondeGravite: [0.74, 0.45], effondrement: [0.87, 0.7], fronde: [1.11, 0.12], mine: [1.51, 0.12], mineArmee: [1.32, 0.12], mineDeclenchee: [1.02, 0.12], champ: [0.86, 0.3], elanMoyen: [0.93, 0.12], elanMaximal: [0.81, 0.3], bondPomme: [3.09, 0.12],
  tirPomme: [1.1, 0.12], poufPomme: [2.79, 0.12], tirPendule: [1.23, 0.12], poufPendule: [4.17, 0.12], tirMine: [1.32, 0.12], poufMine: [1.02, 0.12], tirRayon: [1.6, 0.12], poufRayon: [5.07, 0.12], lance: [0.71, 0.12],
  couette: [0.95, 0.08], traversin: [0.9, 0.14], pompon: [0.95, 0.1], cacarde: [0.95, 0.2], couic: [1.6, 0.12], baille: [1.1, 0.2], ronfle: [0.9, 0.12], reveilMatin: [1.5, 0.25], ressort: [0.9, 0.15], plancher: [0.75, 0.25], comete: [0.8, 0.45],
  reveilMonte: [1.4, 0.2], grandReveil: [1.1, 0.4], soin: [1.4, 0.2], ramasse: [1.5, 0.08], deterre: [0.95, 0.15], tirBrioche: [0.95, 0.1], bondBrioche: [1.7, 0.1], poufBrioche: [1.7, 0.1],
  concentration: [0.6, 0.2], pas: [2.1, 0.06], saut: [0.64, 0.08], doubleSaut: [0.58, 0.1], reception: [1.53, 0.1], receptionDure: [0.9, 0.25],
  sprint: [0.41, 0.08], degaine: [0.66, 0.1], rengaine: [0.78, 0.06], freinage: [0.84, 0.08], roulade: [0.55, 0.08], esquive: [0.52, 0.1], rebord: [2.3, 0.15], jaugePleine: [1.23, 0.35],
  smashFinal: [1.35, 0.6], ultime: [0.89, 0.7], ejection: [1.04, 0.9], reapparition: [0.83, 0.6], compte: [0.84, 0.4], depart: [0.97, 0.55],
  fin: [0.93, 0.8], victoire: [0.68, 0.6], curseur: [4.7, 0], retour: [1.06, 0.1], valide: [1.55, 0.15], pret: [0.63, 0.45],
};
const MENUS = new Set(['curseur', 'retour', 'valide', 'pret']);

// Quel son pour quel évènement du combat. Un tir électrique ou lumineux n'a pas les sons d'un trou noir.
const PROPRES = { foudre: 'Foudre', lumiere: 'Lumiere', energie: 'Energie', grenouille: 'Grenouille', vague: 'Vague', pinson: 'Pinson', lezard: 'Animal', iguane: 'Animal', tortue: 'Animal', liane: 'Liane', pomme: 'Pomme', fruit: 'Pomme', pendule: 'Pendule', mine: 'Mine', rayon: 'Rayon', brioche: 'Brioche', miette: 'Brioche', pantoufle: 'Brioche' };
const FAMILIERS = new Set(['Pomme', 'Pendule', 'Mine', 'Rayon', 'Brioche']); // gros ou petits, chargés ou non, ils font le même bruit
const ANIMAUX = new Set(['lezard', 'iguane', 'tortue', 'liane']); // ils sortent d'un nuage de feuilles
export function sonDe(e) {
  const tir = (nom) => (`${nom}${PROPRES[e.genre]}` in SONS ? `${nom}${PROPRES[e.genre]}` : nom);
  switch (e.type) {
    case 'coup': {
      const niveau = NIVEAUX.includes(e.niveau) ? e.niveau : 'moyen';
      if (e.partie && niveau === 'fort') return 'coupeForte';
      return e.partie && (niveau === 'faible' || niveau === 'moyen') ? 'coupe' : niveau;
    }
    case 'geste': return e.onde ? 'vague' : e.aura ? 'aura' : e.lame ? 'lame' : 'geste';
    case 'son': return e.son in SONS ? e.son : null;
    case 'tir': return ANIMAUX.has(e.genre) ? tir('pouf') : tir(e.grand || FAMILIERS.has(PROPRES[e.genre]) ? 'tir' : 'microTir');
    case 'capture': case 'battement': case 'bond': return tir(e.type);
    case 'evaporation': return e.grand && !FAMILIERS.has(PROPRES[e.genre]) ? tir('evaporation') : e.touche ? null : tir('pouf'); // l'explosion d'un petit s'entend déjà au contact
    case 'adaptation': return 'adaptationPrise';
    case 'bouclier': return e.perce ? 'perce' : 'bouclier';
    case 'atterrissage': return e.dur ? 'receptionDure' : 'reception';
    case 'ko': return 'ejection';
    default: return e.type in SONS ? e.type : null;
  }
}

export class Sons {
  constructor(reglages) {
    this.reglages = reglages;
    this.contexte = null;
    this.derniers = new Map(); // évite d'empiler deux fois le même son
    this.lieu = null; // { id, presence } : l'arène dont on entend l'air
    // Le navigateur n'autorise le son qu'après une action de l'utilisateur.
    const ouvrir = () => this.ouvrir();
    for (const type of ['pointerdown', 'keydown', 'touchend']) globalThis.window?.addEventListener(type, ouvrir, { passive: true });
    globalThis.document?.addEventListener('visibilitychange', () => {
      if (document.hidden) this.contexte?.suspend().catch(() => {});
      else this.ouvrir();
    });
  }

  ouvrir() {
    const Contexte = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Contexte || !this.reglages.sons || globalThis.document?.hidden) return;
    if (!this.contexte) this.brancher(new Contexte());
    if (this.contexte.state !== 'running') this.contexte.resume().catch(() => {});
  }

  // Table de mixage : tout passe par `sortie` ; `salle` y ajoute l'écho du lieu.
  brancher(contexte) {
    this.contexte = contexte;
    const compresseur = contexte.createDynamicsCompressor();
    Object.entries({ threshold: -12, knee: 8, ratio: 6, attack: 0.002, release: 0.16 }).forEach(([cle, valeur]) => { compresseur[cle].value = valeur; });
    this.sortie = contexte.createGain();
    this.sortie.gain.value = 0.5 * this.reglages.sons;
    this.sortie.connect(compresseur).connect(contexte.destination);
    this.salle = contexte.createConvolver();
    this.salle.connect(this.sortie);
    this.bruit = this.tampon(2, () => Math.random() * 2 - 1);
    this.sature = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 4));
    this.installer();
  }

  tampon(duree, valeur, voies = 1) {
    const { sampleRate } = this.contexte;
    const tampon = this.contexte.createBuffer(voies, Math.ceil(sampleRate * duree), sampleRate);
    for (let v = 0; v < voies; v += 1) {
      const donnees = tampon.getChannelData(v);
      for (let i = 0; i < donnees.length; i += 1) donnees[i] = valeur(i / sampleRate, v);
    }
    return tampon;
  }

  // ---------- le lieu ----------
  // `presence` : force des bruits de fond, plus discrets derrière les menus.
  placer(id, presence = 1) {
    if (this.lieu?.id === id && this.lieu?.presence === presence) return;
    this.lieu = id && { id, presence };
    if (this.contexte) this.installer();
  }

  installer() {
    const ancien = this.air;
    const { contexte } = this;
    const maintenant = contexte.currentTime;
    if (ancien) {
      ancien.volume.gain.setTargetAtTime(0, maintenant, 0.25);
      for (const source of ancien.sources) source.stop(maintenant + 1.5);
      this.air = null;
    }
    const { echo = [1.2, 0.3], bruits = {} } = AMBIANCES[this.lieu?.id]?.son ?? {};
    // Réponse du lieu : quelques parois proches, puis une nuée d'échos qui s'éteint et s'assombrit.
    const [duree, clarte] = echo;
    const doux = [0, 0];
    this.salle.buffer = this.tampon(duree, (t, v) => {
      doux[v] += (Math.random() * 2 - 1 - doux[v]) * (0.04 + clarte * Math.exp((-3.5 * t) / duree));
      return doux[v] * Math.exp((-6.9 * t) / duree) * Math.min(1, t / 0.018);
    }, 2);
    if (!this.lieu) return;

    const volume = contexte.createGain();
    volume.gain.value = 0;
    volume.gain.setTargetAtTime(this.lieu.presence, maintenant, 0.8);
    volume.connect(this.sortie);
    const sources = [];
    const demarrer = (source, ...position) => { source.start(maintenant, ...position); sources.push(source); return source; };
    const boucle = (tampon) => { const source = contexte.createBufferSource(); source.buffer = tampon; source.loop = true; return demarrer(source, Math.random() * tampon.duration); };
    const onduler = (parametre, frequence, ampleur) => {
      const onde = contexte.createOscillator();
      onde.frequency.value = frequence;
      const force = contexte.createGain();
      force.gain.value = ampleur;
      onde.connect(force).connect(parametre);
      demarrer(onde);
    };
    // Une nappe de bruit filtré dont la force et la couleur ondulent sans jamais se répéter.
    const nappe = (gain, pan, { type = 'bandpass', frequence, q = 0.7, rythme, ecart = 0.35 }) => {
      const filtre = contexte.createBiquadFilter();
      Object.assign(filtre, { type });
      filtre.frequency.value = frequence;
      filtre.Q.value = q;
      const force = contexte.createGain();
      force.gain.value = gain;
      onduler(filtre.frequency, rythme * 0.61, frequence * ecart);
      onduler(force.gain, rythme, gain * 0.42);
      onduler(force.gain, rythme * 0.37, gain * 0.4);
      boucle(this.bruit).connect(filtre).connect(force).connect(this.panoramique(pan)).connect(volume);
    };
    const { vent = 0, eau = 0, feu = 0 } = bruits;
    if (vent) for (const pan of [-0.7, 0.7]) nappe(vent * 0.075, pan, { frequence: 430 + pan * 60, rythme: 0.13 + pan * 0.03 });
    if (eau) for (const pan of [-0.6, 0.6]) nappe(eau * 0.05, pan, { type: 'lowpass', frequence: 620, rythme: 0.31 + pan * 0.07, ecart: 0.25 });
    if (feu) {
      // Crépitements : de minuscules éclats de bruit au hasard sur un ronflement.
      let eclat = 0;
      const crepite = this.tampon(5, () => { if (Math.random() < 9 / contexte.sampleRate) eclat = Math.random() ** 3; eclat *= 0.9955; return (Math.random() * 2 - 1) * eclat; });
      const force = contexte.createGain();
      force.gain.value = feu * 0.1;
      boucle(crepite).connect(force).connect(volume);
      nappe(feu * 0.05, 0, { type: 'lowpass', frequence: 240, rythme: 1.7 });
    }
    this.air = { volume, sources };
  }

  panoramique(pan) {
    if (!this.contexte.createStereoPanner) return this.contexte.createGain();
    const noeud = this.contexte.createStereoPanner();
    noeud.pan.value = pan;
    return noeud;
  }

  // ---------- les couches d'un son ----------
  // Relie `noeud` à la voie : attaque, extinction, puis saturation si on la demande.
  enveloppe(source, noeud, { gain, duree, retard = 0, attaque = 0.002, tenue = 0, grain = 0 }, voie, compense = 1) {
    const { contexte } = this;
    const debut = contexte.currentTime + retard;
    const sommet = compense * (grain ? grain / 4 : gain);
    const volume = contexte.createGain();
    volume.gain.setValueAtTime(0, debut);
    volume.gain.linearRampToValueAtTime(sommet, debut + attaque);
    if (tenue) volume.gain.setValueAtTime(sommet, debut + attaque + tenue);
    volume.gain.exponentialRampToValueAtTime(sommet * 0.001, debut + Math.max(duree, attaque + tenue + 0.02));
    noeud.connect(volume);
    let fin = volume;
    if (grain) {
      const sature = contexte.createWaveShaper();
      sature.curve = this.sature;
      const niveau = contexte.createGain();
      niveau.gain.value = gain;
      fin = volume.connect(sature).connect(niveau);
    }
    fin.connect(voie);
    source.start(debut);
    source.stop(debut + duree + 0.03);
  }

  glisser(parametre, etapes, duree, retard = 0) {
    const debut = this.contexte.currentTime + retard;
    etapes.forEach((valeur, i) => {
      if (i === 0) parametre.setValueAtTime(valeur, debut);
      else parametre.exponentialRampToValueAtTime(valeur, debut + (duree * i) / (etapes.length - 1));
    });
  }

  vibrer(parametre, [rythme, ampleur], { duree, retard = 0 }) {
    const debut = this.contexte.currentTime + retard;
    const onde = this.contexte.createOscillator();
    const force = this.contexte.createGain();
    onde.frequency.value = rythme;
    force.gain.value = ampleur;
    onde.connect(force).connect(parametre);
    onde.start(debut);
    onde.stop(debut + duree);
  }

  filtre(type, q, etapes, duree, retard) {
    const filtre = this.contexte.createBiquadFilter();
    filtre.type = type;
    filtre.Q.value = q;
    this.glisser(filtre.frequency, etapes, duree, retard);
    return filtre;
  }

  couches(voie, hauteur) {
    const ton = ({ type = 'sine', de, a, voile, vibrato, ...o }) => {
      const oscillateur = this.contexte.createOscillator();
      oscillateur.type = type;
      this.glisser(oscillateur.frequency, [de * hauteur, a * hauteur], o.duree, o.retard);
      if (vibrato) this.vibrer(oscillateur.detune, vibrato, o);
      this.enveloppe(oscillateur, voile ? oscillateur.connect(this.filtre('lowpass', 0.7, voile, o.duree, o.retard)) : oscillateur, o, voie);
    };
    const bruit = ({ filtre = 'lowpass', q = 0.7, de, sommet, a, ...o }) => {
      const source = this.contexte.createBufferSource();
      source.buffer = this.bruit;
      source.loop = true;
      source.loopStart = Math.random();
      const etapes = (sommet ? [de, sommet, a] : [de, a]).map((f) => f * hauteur);
      // Un filtre étroit ne laisse presque rien passer : on compense, pour que `gain` dise la même chose partout.
      const milieu = Math.sqrt(etapes[0] * etapes[1]);
      const passe = { lowpass: milieu, bandpass: milieu / q, highpass: 24000 - milieu }[filtre];
      this.enveloppe(source, source.connect(this.filtre(filtre, q, etapes, o.duree, o.retard)), o, voie, 0.62 * Math.sqrt(24000 / passe));
    };
    return {
      t: ton,
      b: bruit,
      s: (o) => bruit({ filtre: 'bandpass', ...o, attaque: o.duree * 0.42 }),
      m: ({ f, timbre = ACIER, duree, gain, ...o }) => timbre.forEach(([rapport, force], i) => {
        if (f * rapport * hauteur < AUDIBLE) ton({ de: f * rapport, a: f * rapport * 0.998, duree: duree / (1 + i * 0.45), gain: gain * force, ...o });
      }),
    };
  }

  // `pan` : de -1 (gauche) à 1 ; `poids` : 1 pour un coup normal, davantage s'il est chargé.
  composer(nom, { force = 1, pan = 0, poids = 1 } = {}) {
    const { contexte } = this;
    const voie = contexte.createGain();
    const [volume, echo] = MIXAGE[nom];
    voie.gain.value = volume * Math.min(1.35, poids);
    const place = this.panoramique(pan);
    voie.connect(place).connect(this.sortie);
    if (echo) {
      const envoi = contexte.createGain();
      envoi.gain.value = echo;
      place.connect(envoi).connect(this.salle);
    }
    const hauteur = MENUS.has(nom) ? 1 : alea(0.94, 1.06) / borner(Math.sqrt(poids), 0.85, 1.2);
    SONS[nom]({ ...this.couches(voie, hauteur), force: Math.min(force, 20), matiere: AMBIANCES[this.lieu?.id]?.son.sol });
  }

  jouer(nom, options) {
    if (!nom || !this.reglages.sons || this.contexte?.state !== 'running') return;
    const maintenant = this.contexte.currentTime;
    if (maintenant - (this.derniers.get(nom) ?? -1) < 0.035) return;
    this.derniers.set(nom, maintenant);
    try {
      this.composer(nom, options);
    } catch (erreur) {
      // Un son raté ne doit jamais arrêter le combat.
      console.warn(`Son « ${nom} » impossible à jouer.`, erreur);
    }
  }

  // `centre` : abscisse visée par la caméra, pour placer le son entre les deux oreilles.
  // `matiere` : ce que ce coup arrache au corps, s'il l'abîme.
  evenement(e, centre = 0, matiere = null) {
    const pan = borner(((e.x ?? centre) - centre) / 14, -0.75, 0.75);
    this.jouer(sonDe(e), { force: e.force, pan, poids: e.echelle });
    if (matiere) this.jouer({ tissu: 'dechire', metal: 'tole', huile: 'claque' }[matiere], { pan });
    if (e.critique) this.jouer('entaille', { pan });
    if (e.type === 'coup' && e.foudre) this.jouer('crepite', { pan });
    if (e.type === 'coup' && e.phenomene) this.jouer('tinte', { pan });
    if (e.plaquage) this.jouer('receptionDure', { pan });
    // Le monde retient son souffle après un coup décisif.
    if (this.air && e.ralenti > 0) {
      const { gain } = this.air.volume;
      const maintenant = this.contexte.currentTime;
      gain.cancelScheduledValues(maintenant);
      gain.setTargetAtTime(0, maintenant, 0.03);
      gain.setTargetAtTime(this.lieu.presence, maintenant + 0.7, 0.5);
    }
  }

  // À chaque image : suit le volume choisi dans les réglages.
  maj() {
    if (!this.contexte || this.volume === this.reglages.sons) return;
    this.volume = this.reglages.sons;
    this.sortie.gain.setTargetAtTime(0.5 * this.volume, this.contexte.currentTime, 0.04);
  }
}
