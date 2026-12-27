// Les navigateurs ne rangent pas toujours les boutons d'une manette dans le même ordre : sur une DualSense,
// ✕ est tantôt le premier, tantôt le deuxième. Ce fichier traduit chaque manette vers la disposition
// « standard », la seule que connaît le reste du jeu :
//   boutons 0 ✕  1 ○  2 □  3 △  4 L1  5 R1  6 L2  7 R2  8 Create  9 Options  10 L3  11 R3  12-15 croix ↑ ↓ ← →  16 PS
//   axes    0 et 1 stick gauche, 2 et 3 stick droit (vers la droite et vers le bas).
//
// Un plan dit où lire chacun d'eux :
//   'b3'          bouton 3
//   'g4'          gâchette lue sur l'axe 4, qui vaut -1 au repos
//   'a7+', 'a7-'  axe 7, tel quel ou inversé
//   'c9:2'        croix lue sur l'axe 9 : 0 haut, 2 droite, 4 bas, 6 gauche
const NOMBRE_BOUTONS = 17;
const boutons = (sources) => Object.fromEntries(sources.map((source, i) => [i, source]).filter(([, source]) => source));
const suite = (n) => Array.from({ length: n }, (_, i) => `b${i}`);

export const STANDARD = { boutons: boutons(suite(NOMBRE_BOUTONS)), axes: ['a0+', 'a1+', 'a2+', 'a3+'] };

// Ordres connus quand le navigateur ne range pas la manette lui-même : boutons jusqu'à R3, bouton PS,
// puis axes du stick droit et des gâchettes quand il y a au moins six axes.
const ORDRES = {
  // Manette PlayStation et la plupart des manettes USB : □ ✕ ○ △.
  playstation: { base: ['b1', 'b2', 'b0', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10', 'b11'], ps: 'b12', droit: [2, 5], gachettes: [3, 4] },
  // La même, vue par Linux : ✕ ○ △ □, et PS avant les clics de sticks.
  linux: { base: ['b0', 'b1', 'b3', 'b2', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b11', 'b12'], ps: 'b10', droit: [3, 4], gachettes: [2, 5] },
  // Manette Xbox vue par Linux : les gâchettes ne sont que des axes.
  xbox: { base: ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', null, null, 'b6', 'b7', 'b9', 'b10'], ps: 'b8', droit: [3, 4], gachettes: [2, 5] },
  standard: { base: suite(12), ps: 'b16', droit: [2, 3], gachettes: [] },
};

const plateforme = () => {
  const agent = globalThis.navigator?.userAgent ?? '';
  if (/Android/i.test(agent)) return 'android';
  if (/Macintosh/i.test(agent)) return 'mac';
  return /Linux|X11/i.test(agent) && !/CrOS/.test(agent) ? 'linux' : 'windows';
};

// Observe où chaque axe se tient au repos : un stick au centre, une gâchette à -1, une croix hors de [-1, 1].
// Un stick peut aussi rester poussé à fond : il faut un moment avant de le prendre pour une gâchette.
const PATIENCE = { stick: 20, gachette: 150 }; // images

export class Repos {
  constructor() {
    this.axes = [];
  }

  noter(valeurs) {
    valeurs.forEach((v, i) => {
      const zone = Math.abs(v) > 1.05 ? 'croix' : v < -0.9 ? 'gachette' : Math.abs(v) < 0.25 ? 'stick' : null;
      const axe = (this.axes[i] ??= { genre: zone ?? 'stick', zone, images: 0 });
      axe.images = zone === axe.zone ? axe.images + 1 : 0;
      axe.zone = zone;
      if (zone === 'croix') axe.genre = zone;
      else if (zone && axe.genre !== 'croix' && axe.images >= PATIENCE[zone]) axe.genre = zone;
    });
  }

  genre(i) {
    return this.axes[i]?.genre ?? 'stick';
  }

  get resume() {
    return this.axes.map(({ genre }) => genre[0]).join('');
  }
}

// Devine le plan d'une manette que le navigateur n'a pas rangée lui-même.
export function devinerPlan(pad, repos, systeme = plateforme()) {
  if (pad.mapping === 'standard' || pad.mapping === undefined) return STANDARD;
  const nombre = pad.buttons.length;
  const sony = /(^|[^0-9a-f])0?54c([^0-9a-f]|$)|dualsense|dualshock|playstation|^wireless controller|-wireless controller|\bps[345]\b/i.test(pad.id);
  const nintendo = /(^|[^0-9a-f])0?57e([^0-9a-f]|$)|nintendo|pro controller|joy-?con/i.test(pad.id);
  let ordre = 'playstation';
  if (systeme === 'android' || nintendo) ordre = 'standard';
  else if (systeme === 'linux') ordre = nombre <= 11 ? 'xbox' : sony || nombre === 13 ? 'linux' : 'playstation';

  const { base, ps, gachettes } = ORDRES[ordre];
  // Windows numérote les axes d'après leur rôle, les autres systèmes dans l'ordre où ils viennent.
  const droit = ordre === 'playstation' && systeme !== 'windows' ? [2, 3] : ORDRES[ordre].droit;
  const genres = (genre) => pad.axes.map((_, i) => i).filter((i) => i >= 2 && repos.genre(i) === genre);
  const sticks = genres('stick');
  // Le stick droit : à sa place habituelle, sauf si on voit qu'elle est prise par autre chose.
  const [x = 2, y = 3] = pad.axes.length >= 6 && droit.every((i) => sticks.includes(i)) ? droit : sticks;
  const sources = [...base];
  if (!sources[6]) {
    const [l2, r2] = genres('gachette').length >= 2 ? genres('gachette') : gachettes;
    [sources[6], sources[7]] = [`g${l2}`, `g${r2}`];
  }
  // Croix : un seul axe, deux axes après les autres, ou les quatre derniers boutons.
  const [croix] = genres('croix');
  const [cx, cy] = sticks.filter((i) => i > Math.max(x, y, ...(ordre === 'playstation' ? [] : gachettes)));
  if (croix !== undefined) sources.push(`c${croix}:0`, `c${croix}:4`, `c${croix}:6`, `c${croix}:2`);
  else if (ordre === 'standard') sources.push('b12', 'b13', 'b14', 'b15');
  else if (systeme === 'linux' && cy !== undefined) sources.push(`a${cy}-`, `a${cy}+`, `a${cx}-`, `a${cx}+`);
  else if (nombre >= 16) sources.push(...[4, 3, 2, 1].map((n) => `b${nombre - n}`));
  else sources.push(null, null, null, null);
  return { boutons: boutons([...sources, ps]), axes: ['a0+', 'a1+', `a${x}+`, `a${y}+`] };
}

// Valeur d'une source : de 0 à 1 pour un bouton, de -1 à 1 pour un axe.
export function lireSource(pad, source) {
  const [, genre, indice, precision] = /^([bgac])(\d+):?(.*)$/.exec(source ?? '') ?? [];
  if (!genre) return 0;
  if (genre === 'b') {
    const bouton = pad.buttons[indice];
    return bouton?.pressed ? 1 : bouton?.value ?? 0;
  }
  const v = pad.axes[indice] ?? 0;
  if (genre === 'g') return (v + 1) / 2;
  if (genre === 'a') return precision === '-' ? -v : v;
  if (Math.abs(v) > 1.05) return 0;
  const ecart = Math.abs(Math.round((v + 1) * 3.5) - Number(precision)) % 8;
  return Math.min(ecart, 8 - ecart) <= 1 ? 1 : 0; // les diagonales comptent pour les deux directions
}

// La même manette, rangée dans l'ordre standard.
export function normaliser(pad, plan = STANDARD) {
  const buttons = Array.from({ length: NOMBRE_BOUTONS }, (_, i) => {
    const source = plan.boutons[i];
    const value = lireSource(pad, source);
    return { value, pressed: value >= (source?.[0] === 'g' ? 0.6 : 0.5) };
  });
  const borner = (v) => Math.min(1, Math.max(-1, v));
  return { id: pad.id, index: pad.index ?? 0, axes: plan.axes.map((source) => borner(lireSource(pad, source))), buttons };
}
