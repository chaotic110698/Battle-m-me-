// Passe en douceur d'une pose en volume à l'autre (src/data/figures.js), et la retourne quand on regarde à gauche.
// Le résultat est lu par posture.js, qui le mélange à la pose du jeu selon `part`.
import * as THREE from 'three';
import { DOIGTS, FIGURES } from '../data/figures.js';

const DEG = Math.PI / 180;
const VITESSE = 24; // plus grand : pose prise plus vite
const RETOUR = 15;
const NUL = [0, 0, 0];

const oriente = (vers, sens) => [Math.cos(vers * DEG) * sens, 0, Math.sin(vers * DEG)];
const versCote = ([avant, cote, tour] = NUL, sens = 1) => [avant, cote * sens, tour * sens];

// Une pose, pour un combattant qui regarde du côté `sens`, en une suite de nombres prêts à être mélangés.
// Les pieds et le bassin sont comptés dans l'image (x vers la droite, z vers la caméra), les bras dans le tronc.
function resoudre({ tourne, bassin = NUL, hanches, tronc, tete, bras, jambes }, sens) {
  const membres = [];
  for (const cote of sens > 0 ? ['A', 'B'] : ['B', 'A']) {
    const { poing, coude, pouce, main, epaule = [0, 0], doigts, vise } = bras[cote];
    membres.push(...poing, ...coude, ...pouce, ...(main ?? NUL), ...epaule, vise ? 1 : 0, ...DOIGTS.map((nom) => (nom === doigts ? 1 : 0)));
    const { pied, vers, pointe = 0, genou } = jambes[cote];
    membres.push(pied[0] * sens, pied[1], pied[2], ...oriente(vers, sens), pointe, genou[0] * sens, genou[1], genou[2]);
  }
  return [tourne, bassin[0] * sens, bassin[1], bassin[2], ...versCote(hanches, sens), ...versCote(tronc, sens), ...versCote(tete, sens), ...membres];
}

const calculees = new Map();
function pose(nom, sens) {
  const cle = `${nom}/${sens}`;
  if (!calculees.has(cle)) calculees.set(cle, resoudre(FIGURES[nom], sens));
  return calculees.get(cle);
}

const vec = () => new THREE.Vector3();
const membre = () => ({
  poing: vec(), coude: vec(), pouce: vec(), main: vec(), avance: 0, monte: 0, vise: 0, doigts: Object.fromEntries(DOIGTS.map((nom) => [nom, 0])),
  pied: vec(), orteils: vec(), pointe: 0, genou: vec(),
});

export class Figure {
  constructor() {
    this.part = 0; // 0 : pose du jeu, 1 : pose en volume
    this.nom = null;
    this.valeurs = null;
    this.tourne = 0;
    this.bassin = vec();
    this.hanches = vec();
    this.tronc = vec();
    this.tete = vec();
    this.G = membre();
    this.D = membre();
    this.visee = vec(); // direction montrée du bras, dans l'image
  }

  // `nom` : pose voulue, ou rien pour revenir à celle du jeu ; `angle` : direction visée, en degrés au-dessus de l'avant.
  maj(nom, sens, h, angle = 45) {
    const voulue = nom ? pose(nom, sens) : null;
    if (voulue && (!this.valeurs || this.part < 0.02)) this.valeurs = [...voulue];
    else if (voulue) {
      const k = 1 - Math.exp(-(FIGURES[nom].vitesse ?? VITESSE) * h);
      for (let i = 0; i < voulue.length; i += 1) this.valeurs[i] += (voulue[i] - this.valeurs[i]) * k;
    }
    this.nom = nom ?? this.nom;
    this.part += ((nom ? 1 : 0) - this.part) * (1 - Math.exp(-(nom ? VITESSE : RETOUR) * h));
    if (!nom && this.part < 0.004) this.part = 0;
    if (nom && this.part > 0.996) this.part = 1;
    if (!this.valeurs) return;
    this.visee.set(Math.cos(angle * DEG) * sens, Math.sin(angle * DEG), 0);

    const v = this.valeurs;
    let i = 0;
    const lire = (cible) => { cible.set(v[i], v[i + 1], v[i + 2]); i += 3; };
    this.tourne = v[i++];
    lire(this.bassin);
    lire(this.hanches);
    lire(this.tronc);
    lire(this.tete);
    // Le côté qui mène est à gauche du corps quand il regarde à droite.
    for (const m of [this.G, this.D]) {
      for (const cible of [m.poing, m.coude, m.pouce, m.main]) lire(cible);
      m.avance = v[i++];
      m.monte = v[i++];
      m.vise = v[i++];
      for (const nomDoigts of DOIGTS) m.doigts[nomDoigts] = v[i++];
      lire(m.pied);
      lire(m.orteils);
      m.pointe = v[i++];
      lire(m.genou);
    }
  }
}
