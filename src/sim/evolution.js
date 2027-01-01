// L'évolution adaptative de Charles Darwin : sa jauge d'observation, et ce qu'il apprend des coups qu'il reçoit.
// Jauge `genre: 'evolution'` (src/data/personnages/darwin.js), de 0 à 100, en trois paliers : observation, adaptation, sélection
// naturelle. Elle monte quand un de ses animaux touche, quand il analyse un coup, quand il esquive au bon moment ; refaire sans
// cesse la même chose rapporte de moins en moins. Le palier choisit la forme de certains coups (champ `evolue`).
// Aucun autre personnage n'est concerné. Aucune dépendance au rendu, qui ne fait que lire `jauge` et `adaptation`.

const LASSITUDE = { parFois: 0.6, oubli: 1 / 300, au: 6 }; // refaire la même observation ; l'oubli, par image ; au plus
const RESTE_ANALYSE = 10; // images pendant lesquelles la fin d'une attaque à plusieurs coups reste amortie

const evolue = ({ moveset: { jauge } }) => jauge?.genre === 'evolution';

// Le palier de la jauge : 0 observation, 1 adaptation, 2 sélection naturelle.
export function palierEvolution(c) {
  if (!evolue(c)) return 0;
  const [adaptation, selection] = c.moveset.jauge.paliers;
  return c.jauge >= selection ? 2 : c.jauge >= adaptation ? 1 : 0;
}

// Le coup qui part vraiment : sa forme au palier atteint, ou lui-même.
export const formeDe = (c, coup) => c.moveset.coups[coup.evolue?.[palierEvolution(c)]] ?? coup;

// Une observation de plus. `source` : ce qu'il a observé ; la même, trop souvent, ne lui apprend plus grand-chose.
export function observer(c, source, points) {
  if (!evolue(c) || c.action?.coup.ultime) return;
  const avant = palierEvolution(c);
  const deja = c.etudes[source] ?? 0;
  c.jauge = Math.min(100, c.jauge + points / (1 + LASSITUDE.parFois * deja));
  c.etudes[source] = Math.min(LASSITUDE.au, deja + 1);
  if (palierEvolution(c) > avant) c.signaux.push('evolution');
}

// Un de ses coups a touché : il en tire une leçon, une seule fois par geste.
export function apprendre(c, { observe, nom }, action) {
  if (!observe || action.observe) return;
  action.observe = true;
  observer(c, nom, observe);
}

// Une image : ce qu'il a trop vu redevient peu à peu intéressant.
export function vivreEvolution({ combattants }) {
  for (const c of combattants) {
    for (const source of Object.keys(c.etudes)) {
      c.etudes[source] -= LASSITUDE.oubli;
      if (c.etudes[source] <= 0) delete c.etudes[source];
    }
  }
}

// Ses animaux deviennent un peu plus vigoureux à chaque palier.
export const vigueur = (c, attaque) => (attaque.animal && evolue(c) ? c.moveset.jauge.vigueur[palierEvolution(c)] : 1);

const categorieDe = (attaquant, tir) => (tir ? 'projectile' : attaquant.sol ? 'physique' : 'aerienne');

// La fenêtre d'analyse est-elle ouverte à ce coup ? Une fois fermée, elle n'amortit plus que la fin de l'attaque analysée.
// Les prises ne passent pas par ici ; ce qui brise une garde, et les attaques ultimes, ne s'analysent pas.
function peutAnalyser({ action }, attaque, geste) {
  const { adapte } = action?.coup ?? {};
  if (!adapte || attaque.briseGarde || attaque.fige || attaque.declenche) return false;
  return action.image >= adapte.debut && action.image < adapte.fin && (!action.analyse || action.analyse === geste);
}

// Un coup le touche, carnet ouvert : il en encaisse une partie sans broncher, et en note la catégorie.
// Renvoie cette catégorie, ou null s'il ne l'analyse pas.
export function analyser(cible, { attaquant, attaque, action, tir }, degats) {
  if (!peutAnalyser(cible, attaque, action)) return null;
  const { adapte } = cible.action.coup;
  const categorie = categorieDe(attaquant, tir);
  cible.encaisserEnSaisie(degats * adapte.part[palierEvolution(cible)], attaquant.id);
  if (!cible.action.analyse) {
    cible.action.analyse = action;
    cible.action.note = categorie; // pour le geste : il écrit
    cible.action.image = Math.max(cible.action.image, adapte.fin - RESTE_ANALYSE);
    cible.adaptation = categorie; // une seule à la fois : la nouvelle remplace l'ancienne
    observer(cible, `analyse ${categorie}`, adapte.observe);
  }
  return categorie;
}

// L'adaptation sert une fois. Renvoie ce qu'elle change (une part), ou 1 si ce n'est pas celle-là qu'il a notée.
export function userAdaptation(c, categorie) {
  if (c.adaptation !== categorie) return 1;
  c.adaptation = null;
  c.signaux.push('adaptation');
  return c.moveset.jauge.adaptations[categorie];
}

// Le coup tel qu'il l'encaisse : amorti s'il s'y est préparé, ou si la carapace d'une tortue le protège devant lui.
export function coupAmorti(cible, attaque, tir, sens) {
  const prepare = tir ? 1 : userAdaptation(cible, 'physique');
  const part = prepare * (cible.derriereCarapace(sens) ? cible.action.coup.carapace.part : 1);
  return part === 1 ? attaque : { ...attaque, degats: attaque.degats * part };
}
