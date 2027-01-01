// Un tournoi : ses joueurs, ses matchs, et ce qu'il reste à jouer.
// Rien ici ne connaît d'écran ni d'appareil : tout tient dans un objet simple, enregistré tel quel et envoyable ailleurs.
//
//   { version, formule, manches, petiteFinale, joueurs: [{ pseudo, forfait }], poules: [[joueur, …], …],
//     matchs: [{ id, poule | tour, place, de: [source, source], manches: [{ gagnant, kos, cle }], ordre }] }
//
// Un joueur est désigné par son rang dans `joueurs`. Une source dit d'où vient celui qui jouera : { joueur }, { vainqueur } ou
// { perdant } d'un match, { poule, rang }, ou { trio } (voir `trio`). Qui joue, le score et le vainqueur se déduisent toujours
// de là : corriger un résultat ne laisse donc rien de faux derrière lui.

export const VERSION = 1;
export const JOUEURS = { min: 3, max: 16 };
export const FORMULES = { tableau: 'Élimination directe', poules: 'Poules, puis tableau' };

const melanger = (liste, hasard) => {
  const melange = [...liste];
  for (let i = melange.length - 1; i > 0; i -= 1) {
    const j = Math.floor(hasard() * (i + 1));
    [melange[i], melange[j]] = [melange[j], melange[i]];
  }
  return melange;
};

// Places d'un tableau de 2, 4, 8 ou 16 : les premiers ne se croisent qu'à la fin, et ce sont eux que l'on exempte.
function places(taille) {
  let ordre = [0];
  while (ordre.length < taille) {
    const somme = ordre.length * 2 - 1;
    ordre = ordre.flatMap((n) => [n, somme - n]);
  }
  return ordre;
}

// Matchs à élimination directe entre ces sources ; une place vide exempte celui d'en face.
function tableau(sources, petiteFinale) {
  const matchs = [];
  let rangs = sources;
  for (let tour = 0; rangs.length > 1; tour += 1) {
    const avant = rangs;
    rangs = Array.from({ length: avant.length / 2 }, (_, place) => {
      const [a, b] = [avant[place * 2], avant[place * 2 + 1]];
      if (!a || !b) return a ?? b;
      const id = `T${tour}-${place}`;
      matchs.push({ id, tour, place, de: [a, b], manches: [] });
      return { vainqueur: id };
    });
  }
  const finale = matchs.at(-1);
  const demies = finale.de.map((s) => s.vainqueur);
  if (petiteFinale && demies.every(Boolean)) {
    matchs.splice(-1, 0, { id: 'T-3e', tour: finale.tour, place: 1, de: demies.map((perdant) => ({ perdant })), manches: [] });
  }
  return matchs;
}

// Toutes les rencontres d'une poule, jour après jour : personne ne joue deux fois le même jour.
function rencontres(poule, numero) {
  const cercle = poule.length % 2 ? [...poule, null] : [...poule];
  const jours = [];
  for (let jour = 0; jour < cercle.length - 1; jour += 1) {
    const paires = Array.from({ length: cercle.length / 2 }, (_, i) => [cercle[i], cercle.at(-1 - i)]).filter((p) => !p.includes(null));
    jours.push(paires.map((paire, place) => ({ id: `P${numero}-${jour}-${place}`, poule: numero, jour, place, de: paire.map((joueur) => ({ joueur })), manches: [] })));
    cercle.splice(1, 0, cercle.pop());
  }
  return jours.flat();
}

// Combien de poules pour tant de joueurs : trois ou quatre joueurs dans chacune, ou une seule pour un petit groupe.
export const nombrePoules = (n) => (n <= 5 ? 1 : n <= 8 ? 2 : n <= 11 ? 3 : 4);

// Au sortir de 1, 2 ou 4 poules, qui prend chaque place du tableau : [poule, rang]. Deux joueurs d'une même poule ne s'y
// croisent que le plus tard possible.
const QUALIFIES = {
  1: [[0, 0], [0, 1]],
  2: [[0, 0], [1, 1], [1, 0], [0, 1]],
  4: [[0, 0], [1, 1], [2, 0], [3, 1], [1, 0], [0, 1], [3, 0], [2, 1]],
};

// `hasard` : une fonction qui renvoie un nombre de 0 à 1.
export function creer({ pseudos, formule = 'tableau', manches = 1, petiteFinale = true }, hasard = Math.random) {
  const joueurs = pseudos.map((pseudo) => ({ pseudo, forfait: false }));
  const tirage = melanger(joueurs.map((_, i) => i), hasard);
  const t = { version: VERSION, formule, manches, petiteFinale, joueurs, poules: [], matchs: [] };
  if (formule === 'tableau') {
    const taille = 2 ** Math.ceil(Math.log2(tirage.length));
    t.matchs = tableau(places(taille).map((n) => (n < tirage.length ? { joueur: tirage[n] } : null)), petiteFinale);
    return t;
  }
  const n = nombrePoules(tirage.length);
  t.poules = Array.from({ length: n }, (_, p) => tirage.filter((_joueur, i) => i % n === p));
  const matchs = t.poules.flatMap(rencontres).sort((a, b) => a.jour - b.jour || a.poule - b.poule || a.place - b.place);
  const sources = n === 3 ? [0, 1, 2, 3].map((trio) => ({ trio })) : QUALIFIES[n].map(([poule, rang]) => ({ poule, rang }));
  t.matchs = [...matchs, ...tableau(sources, petiteFinale)];
  return t;
}

export const trouver = (t, id) => t.matchs.find((m) => m.id === id);
const commence = (match) => match.manches.length > 0;
export const aCommence = (t) => t.matchs.some(commence);

// Manches gagnées par chacun.
export const score = (match) => [0, 1].map((cote) => match.manches.filter((m) => m.gagnant === cote).length);
// Ce match s'est-il joué jusqu'au bout ? `requises` : manches à gagner ; une feuille de match (feuille.js) le dit elle-même.
export const decide = (match, requises = match.requises) => score(match).some((n) => n >= requises);

// Ceux qui jouent ce match : [joueur | null, joueur | null].
export const joueursDe = (t, match) => match.de.map((source) => qui(t, source));

function qui(t, source) {
  if (source.joueur !== undefined) return source.joueur;
  if (source.poule !== undefined) return finie(t, source.poule) ? classement(t, source.poule)[source.rang].joueur : null;
  if (source.trio !== undefined) return trio(t)?.[source.trio] ?? null;
  const match = trouver(t, source.vainqueur ?? source.perdant);
  const gagnant = vainqueur(t, match);
  return gagnant === null ? null : joueursDe(t, match)[source.vainqueur ? gagnant : 1 - gagnant];
}

// 0 ou 1 : le côté qui l'emporte ; `null` : rien n'est joué. Un forfait donne le match à l'autre.
export function vainqueur(t, match) {
  const decide = score(match).findIndex((n) => n >= t.manches);
  if (decide >= 0) return decide;
  const presents = joueursDe(t, match);
  if (presents.includes(null)) return null;
  const [a, b] = presents.map((j) => t.joueurs[j].forfait);
  return a ? 1 : b ? 0 : null;
}

export const finie = (t, poule) => t.matchs.filter((m) => m.poule === poule).every((m) => vainqueur(t, m) !== null);

// Classement d'une poule : victoires ; à égalité, victoires entre ceux-là, puis écart de manches, puis de K.O., puis tirage.
export function classement(t, poule) {
  const matchs = t.matchs.filter((m) => m.poule === poule).map((m) => {
    const kos = m.manches.reduce(([a, b], { kos: [x, y] = [0, 0] }) => [a + x, b + y], [0, 0]);
    return { presents: joueursDe(t, m), gagnant: vainqueur(t, m), manches: score(m), kos };
  });
  const victoires = (joueur, contre = t.poules[poule]) => matchs.filter(({ gagnant, presents }) => gagnant !== null
    && presents[gagnant] === joueur && contre.includes(presents[1 - gagnant])).length;
  const lignes = t.poules[poule].map((joueur) => {
    const siens = matchs.filter(({ presents }) => presents.includes(joueur));
    const ecart = (quoi) => siens.reduce((somme, m) => {
      const moi = m.presents.indexOf(joueur);
      return somme + m[quoi][moi] - m[quoi][1 - moi];
    }, 0);
    // Parti pendant les poules, il passe derrière tout le monde, quoi qu'il ait gagné avant.
    return { joueur, parti: t.joueurs[joueur].forfait === 'poule' ? 1 : 0, joues: siens.filter((m) => m.gagnant !== null).length, victoires: victoires(joueur), manches: ecart('manches'), kos: ecart('kos') };
  });
  for (const l of lignes) l.entreEux = victoires(l.joueur, lignes.filter((x) => x.victoires === l.victoires && x.parti === l.parti).map((x) => x.joueur));
  return lignes.sort((a, b) => a.parti - b.parti || b.victoires - a.victoires || b.entreEux - a.entreEux || b.manches - a.manches || b.kos - a.kos);
}

// Trois poules pour quatre places en demi-finale : les trois premiers et le meilleur deuxième, qui n'y retrouve pas le
// premier de sa poule. Renvoie les quatre joueurs dans l'ordre du tableau, ou `null` tant qu'il reste des matchs de poule.
function trio(t) {
  if (![0, 1, 2].every((p) => finie(t, p))) return null;
  const rangs = [0, 1, 2].map((p) => classement(t, p));
  // Les poules n'ont pas toutes la même taille : on compare par match joué.
  const note = (l) => [-l.parti, l.victoires / l.joues, l.manches / l.joues, l.kos / l.joues];
  const [meilleur] = rangs.map((r, poule) => ({ poule, ...r[1] })).sort((a, b) => note(b).reduce((r, v, i) => r || v - note(a)[i], 0));
  const [face, ...autres] = [0, 1, 2].filter((p) => p !== meilleur.poule).concat(meilleur.poule);
  return [rangs[face][0].joueur, meilleur.joueur, ...autres.map((p) => rangs[p][0].joueur)];
}

// Les matchs qu'on peut jouer maintenant. En tête, ceux dont les joueurs se sont le plus reposés.
// `occupes` : joueurs déjà en train de jouer ailleurs.
export function prets(t, occupes = []) {
  const tous = t.matchs.map((match, i) => ({ match, i, presents: joueursDe(t, match) }));
  const dernier = t.joueurs.map((_, j) => Math.max(0, ...tous.filter(({ match, presents }) => match.ordre && presents.includes(j)).map(({ match }) => match.ordre)));
  const phase = ({ poule, jour, tour }) => (poule === undefined ? 100 + tour : jour);
  return tous
    .filter(({ match, presents }) => !presents.includes(null) && vainqueur(t, match) === null && !presents.some((j) => occupes.includes(j)))
    .map((x) => ({ ...x, repos: x.match.poule === undefined ? 0 : Math.max(...x.presents.map((j) => dernier[j])) }))
    // Un match commencé se termine d'abord.
    .sort((a, b) => commence(b.match) - commence(a.match) || phase(a.match) - phase(b.match) || a.repos - b.repos || a.i - b.i)
    .map(({ match }) => match);
}

// Une manche vient d'être gagnée (0 : à gauche, 1 : à droite). `cle` : son identité, si plusieurs appareils la racontent
// (voir recu.js). Renvoie vrai si le match est fini.
export function noter(t, id, gagnant, kos = [0, 0], cle = undefined) {
  const match = trouver(t, id);
  if (vainqueur(t, match) !== null) return true;
  match.manches.push({ gagnant, kos: [...kos], ...(cle && { cle }) });
  match.ordre = 1 + Math.max(0, ...t.matchs.map((m) => m.ordre ?? 0));
  return vainqueur(t, match) !== null;
}

// Ce qui dépend de ce match : le suivant dans le tableau, ou le tableau qui sort de sa poule.
const suites = (t, { id, poule }) => t.matchs.filter(({ de }) => de.some((s) => [s.vainqueur, s.perdant].includes(id)
  || (poule !== undefined && (s.poule === poule || s.trio !== undefined))));

// Peut-on encore revenir sur ce match ? Oui, tant que rien de ce qui en dépend n'a commencé.
export function corrigible(t, id) {
  const match = trouver(t, id);
  return commence(match) && !suites(t, match).some(commence);
}

// Oublie la dernière manche de ce match.
export function annuler(t, id) {
  if (!corrigible(t, id)) return false;
  const match = trouver(t, id);
  match.manches.pop();
  if (!match.manches.length) delete match.ordre;
  return true;
}

// Quelqu'un s'en va : tout ce qu'il lui restait à jouer est perdu. Avant le tableau, le suivant de sa poule prend sa place.
export function declarerForfait(t, joueur) {
  const poule = t.poules.findIndex((p) => p.includes(joueur));
  const enPoule = poule >= 0 && !suites(t, { poule }).some(commence);
  t.joueurs[joueur].forfait = enPoule ? 'poule' : 'tableau';
}

// Il revient, si personne n'a encore joué à cause de son départ.
export function peutRevenir(t, joueur) {
  const perdus = t.matchs.filter((m) => joueursDe(t, m).includes(joueur) && Math.max(...score(m)) < t.manches);
  return !perdus.some((m) => suites(t, m).some(commence));
}

export function revenir(t, joueur) {
  if (peutRevenir(t, joueur)) t.joueurs[joueur].forfait = false;
  return !t.joueurs[joueur].forfait;
}

const finale = (t) => t.matchs.at(-1);

// [premier, deuxième, [troisième(s)]], ou `null` tant que la finale n'est pas jouée.
export function podium(t) {
  const derniere = finale(t);
  const gagnant = vainqueur(t, derniere);
  if (gagnant === null) return null;
  const presents = joueursDe(t, derniere);
  const battu = (match, cote = vainqueur(t, match)) => joueursDe(t, match)[1 - cote];
  const petite = trouver(t, 'T-3e');
  const demies = derniere.de.flatMap((s) => (s.vainqueur ? [trouver(t, s.vainqueur)] : []));
  let troisiemes = demies.map((m) => battu(m));
  if (petite) troisiemes = vainqueur(t, petite) === null ? [] : [joueursDe(t, petite)[vainqueur(t, petite)]];
  else if (!demies.length) troisiemes = [classement(t, 0)[2].joueur]; // une seule poule, puis la finale
  return [presents[gagnant], presents[1 - gagnant], troisiemes];
}

// Reste-t-il quelque chose à jouer ?
export const termine = (t) => t.matchs.every((m) => vainqueur(t, m) !== null);

const TOURS = [['Finale', 'Finale'], ['Demi-finale', 'Demi-finales'], ['Quart de finale', 'Quarts de finale'], ['Huitième de finale', 'Huitièmes de finale']];
export const lettre = (poule) => 'ABCD'[poule];
const rangDe = (n) => (n === 1 ? '1er' : `${n}e`);

export function nomMatch(t, match) {
  if (match.poule !== undefined) return t.poules.length > 1 ? `Poule ${lettre(match.poule)}` : 'Match de poule';
  if (match.id === 'T-3e') return 'Petite finale';
  const freres = t.matchs.filter((m) => m.tour === match.tour && m.id !== 'T-3e');
  const [nom] = TOURS[finale(t).tour - match.tour];
  return freres.length > 1 ? `${nom} ${freres.indexOf(match) + 1}` : nom;
}

// Nom d'une colonne du tableau.
export const nomTour = (t, tour) => TOURS[finale(t).tour - tour][1];

// D'où viendra celui qu'on ne connaît pas encore : « 1er de A », « Vainqueur demi-finale 2 »…
export function nomSource(t, source) {
  if (source.trio !== undefined) return source.trio === 1 ? 'Meilleur 2e' : '1er de poule';
  if (source.poule !== undefined) return `${rangDe(source.rang + 1)} de ${t.poules.length > 1 ? lettre(source.poule) : 'la poule'}`;
  const nom = nomMatch(t, trouver(t, source.vainqueur ?? source.perdant)).replace(' de finale', '').replace('-finale', '').toLowerCase();
  return `${source.vainqueur ? 'Vainqueur' : 'Perdant'} ${nom}`;
}

// Où en est le tournoi, en quelques mots.
export function phase(t) {
  if (termine(t)) return 'Terminé';
  const [suivant] = prets(t);
  return suivant.poule === undefined ? (suivant.id === 'T-3e' ? 'Petite finale' : nomTour(t, suivant.tour)) : 'Matchs de poule';
}

// Relu d'un enregistrement : un objet abîmé, ou d'une autre version, est ignoré.
export function relire(objet) {
  try {
    if (objet?.version !== VERSION || objet.joueurs.length < JOUEURS.min || objet.joueurs.length > JOUEURS.max) return null;
    objet.poules.forEach((_, p) => classement(objet, p));
    phase(objet);
    podium(objet);
    return objet;
  } catch {
    return null;
  }
}
