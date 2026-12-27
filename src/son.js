// Sons synthétisés avec WebAudio : aucun fichier à charger.
// Pour ajouter un son : une entrée dans SONS, faite de tons et de bruits.
const NIVEAUX = ['faible', 'moyen', 'fort', 'ko', 'pointe', 'meteore'];
const alea = (min, max) => min + Math.random() * (max - min);

// t : ton { type, de, a, duree, gain, retard } — b : bruit filtré { filtre, de, a, q, duree, gain, retard }
const SONS = {
  faible: ({ t, b }) => { b({ de: 2600, a: 500, duree: 0.06, gain: 0.5 }); t({ de: 210, a: 90, duree: 0.07, gain: 0.5 }); },
  moyen: ({ t, b }) => { b({ de: 2400, a: 300, duree: 0.1, gain: 0.7 }); t({ de: 170, a: 58, duree: 0.13, gain: 0.8 }); },
  fort: ({ t, b }) => { b({ de: 3200, a: 180, duree: 0.2, gain: 0.95 }); t({ de: 130, a: 38, duree: 0.3, gain: 1 }); t({ type: 'square', de: 90, a: 45, duree: 0.09, gain: 0.25 }); },
  ko: ({ t, b }) => {
    b({ de: 5000, a: 90, duree: 0.6, gain: 1 });
    t({ de: 110, a: 26, duree: 0.9, gain: 1.2 });
    t({ type: 'square', de: 160, a: 40, duree: 0.2, gain: 0.35 });
    for (const f of [523, 784, 1175]) t({ type: 'triangle', de: f, a: f * 0.99, duree: 0.9, gain: 0.14, retard: 0.05 });
  },
  // Bout de l'épée : tintement métallique et cristallin.
  pointe: ({ t, b }) => {
    b({ filtre: 'highpass', de: 5200, a: 3000, duree: 0.05, gain: 0.5 });
    t({ de: 150, a: 52, duree: 0.14, gain: 0.7 });
    [[2350, 0.34], [3524, 0.26], [4980, 0.2], [6650, 0.12]].forEach(([f, duree], i) => t({ de: f * alea(0.99, 1.01), a: f * 0.995, duree, gain: 0.2 - i * 0.035, retard: i * 0.006 }));
  },
  meteore: ({ t, b }) => { SONS.fort({ t, b }); t({ type: 'sawtooth', de: 900, a: 90, duree: 0.35, gain: 0.22 }); },
  geste: ({ b, force }) => b({ filtre: 'bandpass', q: 1.2, de: 420, a: 1300, duree: 0.11, gain: 0.12 + force * 0.02 }),
  lame: ({ b, force }) => b({ filtre: 'bandpass', q: 2.2, de: 1500, a: 4200, duree: 0.13, gain: 0.12 + force * 0.022 }),
  elan: ({ b }) => b({ filtre: 'bandpass', q: 0.8, de: 900, a: 220, duree: 0.24, gain: 0.4 }),
  saut: ({ t }) => t({ de: 230, a: 400, duree: 0.08, gain: 0.16 }),
  doubleSaut: ({ t }) => t({ de: 340, a: 620, duree: 0.1, gain: 0.17 }),
  reception: ({ b }) => b({ de: 420, a: 140, duree: 0.06, gain: 0.3 }),
  receptionDure: ({ t, b }) => { b({ de: 800, a: 110, duree: 0.16, gain: 0.6 }); t({ de: 95, a: 42, duree: 0.14, gain: 0.6 }); },
  roulade: ({ b }) => b({ filtre: 'bandpass', q: 0.7, de: 500, a: 260, duree: 0.2, gain: 0.25 }),
  esquive: ({ b }) => b({ filtre: 'bandpass', q: 1.5, de: 900, a: 2600, duree: 0.12, gain: 0.25 }),
  bouclier: ({ t, b }) => { t({ type: 'triangle', de: 660, a: 430, duree: 0.13, gain: 0.35 }); b({ filtre: 'bandpass', q: 3, de: 1900, a: 1200, duree: 0.07, gain: 0.4 }); },
  perce: ({ t, b }) => { SONS.bouclier({ t, b }); for (let i = 0; i < 5; i += 1) b({ filtre: 'highpass', de: 3500, a: 5200, duree: 0.03, gain: 0.45, retard: i * alea(0.02, 0.045) }); },
  brisure: ({ t, b }) => { b({ filtre: 'highpass', de: 2400, a: 5200, duree: 0.45, gain: 0.7 }); for (let i = 0; i < 9; i += 1) { const f = alea(1400, 5200); t({ de: f, a: f * 0.8, duree: alea(0.1, 0.35), gain: 0.12, retard: i * 0.03 }); } },
  contre: ({ t, b }) => { b({ filtre: 'highpass', de: 3000, a: 7000, duree: 0.12, gain: 0.4 }); t({ type: 'triangle', de: 620, a: 1480, duree: 0.24, gain: 0.35 }); t({ de: 1480, a: 1470, duree: 0.55, gain: 0.2, retard: 0.08 }); },
  contreActif: ({ t }) => t({ de: 1700, a: 2100, duree: 0.09, gain: 0.12 }),
  armure: ({ t, b }) => { b({ de: 900, a: 200, duree: 0.09, gain: 0.6 }); t({ type: 'square', de: 210, a: 170, duree: 0.09, gain: 0.16 }); },
  concentration: ({ t, b }) => { t({ type: 'triangle', de: 180, a: 720, duree: 0.28, gain: 0.3 }); b({ filtre: 'bandpass', q: 1.4, de: 600, a: 3200, duree: 0.28, gain: 0.35 }); },
  saisie: ({ t, b }) => { b({ de: 1500, a: 300, duree: 0.06, gain: 0.45 }); t({ type: 'square', de: 150, a: 110, duree: 0.06, gain: 0.16 }); },
  // Jauge KO pleine : trois coups de cloche de ring.
  jaugePleine: ({ t }) => { for (const i of [0, 1, 2]) for (const [f, gain] of [[1244, 0.32], [1865, 0.16], [2960, 0.08]]) t({ type: 'triangle', de: f, a: f, duree: 0.55, gain, retard: i * 0.17 }); },
  smashFinal: ({ t }) => [523, 659, 784, 1047, 1319].forEach((f, i) => t({ type: 'square', de: f, a: f, duree: 0.2, gain: 0.13, retard: i * 0.07 })),
  ultime: ({ t, b }) => { t({ type: 'sawtooth', de: 90, a: 1100, duree: 0.45, gain: 0.3 }); b({ filtre: 'bandpass', q: 0.8, de: 300, a: 5000, duree: 0.45, gain: 0.6 }); },
  ejection: ({ t, b }) => { b({ de: 5000, a: 100, duree: 0.9, gain: 0.8 }); t({ type: 'sawtooth', de: 620, a: 50, duree: 0.7, gain: 0.25 }); },
  curseur: ({ t }) => t({ type: 'square', de: 880, a: 880, duree: 0.03, gain: 0.07 }),
  retour: ({ t }) => { t({ type: 'square', de: 523, a: 523, duree: 0.05, gain: 0.1 }); t({ type: 'square', de: 349, a: 349, duree: 0.1, gain: 0.1, retard: 0.05 }); },
  valide: ({ t }) => { t({ type: 'square', de: 523, a: 523, duree: 0.07, gain: 0.14 }); t({ type: 'square', de: 1047, a: 1047, duree: 0.14, gain: 0.14, retard: 0.07 }); },
  pret: ({ t }) => [392, 523, 659, 784].forEach((f, i) => t({ type: 'square', de: f, a: f, duree: 0.16, gain: 0.13, retard: i * 0.06 })),
};

// Quel son pour quel évènement du combat.
export function sonDe(e) {
  switch (e.type) {
    case 'coup': return NIVEAUX.includes(e.niveau) ? e.niveau : 'moyen';
    case 'geste': return e.lame ? 'lame' : 'geste';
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
    // Le navigateur n'autorise le son qu'après une action de l'utilisateur.
    const ouvrir = () => this.ouvrir();
    for (const type of ['pointerdown', 'keydown', 'touchend']) globalThis.window?.addEventListener(type, ouvrir, { passive: true });
  }

  ouvrir() {
    const Contexte = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Contexte || !this.reglages.sons) return;
    if (!this.contexte) {
      this.contexte = new Contexte();
      const compresseur = this.contexte.createDynamicsCompressor();
      this.sortie = this.contexte.createGain();
      this.sortie.connect(compresseur).connect(this.contexte.destination);
      const { sampleRate } = this.contexte;
      this.bruit = this.contexte.createBuffer(1, sampleRate, sampleRate);
      const donnees = this.bruit.getChannelData(0);
      for (let i = 0; i < donnees.length; i += 1) donnees[i] = Math.random() * 2 - 1;
    }
    if (this.contexte.state === 'suspended') this.contexte.resume().catch(() => {});
  }

  // Relie `noeud` à la sortie, avec une attaque brève puis une extinction.
  enveloppe(source, noeud, { gain, duree, retard = 0 }) {
    const debut = this.contexte.currentTime + retard;
    const volume = this.contexte.createGain();
    volume.gain.setValueAtTime(0.0001, debut);
    volume.gain.exponentialRampToValueAtTime(gain, debut + 0.004);
    volume.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
    noeud.connect(volume).connect(this.sortie);
    source.start(debut);
    source.stop(debut + duree + 0.02);
  }

  glisser(frequence, { de, a, duree, retard = 0 }) {
    const debut = this.contexte.currentTime + retard;
    frequence.setValueAtTime(de, debut);
    frequence.exponentialRampToValueAtTime(a, debut + duree);
  }

  ton(options) {
    const oscillateur = this.contexte.createOscillator();
    oscillateur.type = options.type ?? 'sine';
    this.glisser(oscillateur.frequency, options);
    this.enveloppe(oscillateur, oscillateur, options);
  }

  souffle(options) {
    const source = this.contexte.createBufferSource();
    source.buffer = this.bruit;
    source.loop = true;
    const filtre = this.contexte.createBiquadFilter();
    filtre.type = options.filtre ?? 'lowpass';
    filtre.Q.value = options.q ?? 0.7;
    this.glisser(filtre.frequency, options);
    source.connect(filtre);
    this.enveloppe(source, filtre, options);
  }

  jouer(nom, force = 1) {
    if (!nom || !this.reglages.sons || !this.contexte || this.contexte.state !== 'running') return;
    const maintenant = this.contexte.currentTime;
    if (maintenant - (this.derniers.get(nom) ?? -1) < 0.035) return;
    this.derniers.set(nom, maintenant);
    this.sortie.gain.value = 0.42 * this.reglages.sons;
    try {
      SONS[nom]({ t: (o) => this.ton(o), b: (o) => this.souffle(o), force: Math.min(force, 20) });
    } catch (erreur) {
      // Un son raté ne doit jamais arrêter le combat.
      console.warn(`Son « ${nom} » impossible à jouer.`, erreur);
    }
  }

  evenement(e) {
    this.jouer(sonDe(e), e.force);
  }
}
