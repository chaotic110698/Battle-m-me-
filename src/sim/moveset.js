// Lecture et vérification des movesets : une donnée oubliée ou mal écrite est signalée au démarrage.
import { CHARGE } from '../data/config.js';
import { OS } from '../data/squelette.js';
import { cos, sin } from './calcul.js';

const EPAULE = OS.bassin + OS.dos + OS.epaule;
const MILIEU = 1; // m : hauteur du milieu du corps
const RAD = Math.PI / 180;
const CHAMPS_DUREE = ['duree.preparation', 'duree.active', 'duree.recuperation'];
const CHAMPS_ZONE = ['zone.x', 'zone.y', 'zone.rayon'];
const CHAMPS_COUP = ['degats', 'ejection.angle', 'ejection.base', 'ejection.croissance', 'arretImpact', 'secousse'];
const CHAMPS_TIR = ['x', 'y', 'rayon', 'vitesse', 'degats']; // un nombre, ou deux : sans charge et à pleine charge

const verifierTir = (id, departs) => {
  for (const champ of CHAMPS_TIR) if (!departs.every((d) => [d[champ]].flat().every(Number.isFinite))) throw new Error(`Attaque « ${id} » : le tir a besoin d'un nombre pour « ${champ} ».`);
};

const nombres = (objet, ...cles) => cles.every((cle) => Number.isFinite(objet?.[cle]));

// Ce que demandent les tirs d'Isaac Newton : une salve, un champ de gravité, une mine, un tir unique.
function verifierTirParticulier(id, { salve, images, champ, mine, chute, unique, genre, duree, paliers }) {
  if (salve && (salve.length !== images?.length || paliers)) throw new Error(`Attaque « ${id} » : une « salve » décrit chacun de ses tirs, dans l'ordre de « images », et n'a pas de paliers.`);
  if (champ && !(nombres(champ, 'rayon', 'duree', 'force', 'poids') && champ.duree > 0)) throw new Error(`Attaque « ${id} » : « champ » a besoin de « rayon », « duree », « force » et « poids ».`);
  if (chute && !nombres(chute, 'gravite', 'depart')) throw new Error(`Attaque « ${id} » : une « chute » a besoin de « gravite » et « depart ».`);
  if (unique && !(['attend', 'remplace'].includes(unique) && genre)) throw new Error(`Attaque « ${id} » : « unique » vaut 'attend' ou 'remplace', et demande un « genre ».`);
  if (mine && !(nombres(mine, 'armement', 'portee', 'delai', 'gravite', 'frein') && nombres(mine.attire, 'portee', 'force') && duree > mine.armement)) throw new Error(`Attaque « ${id} » : « mine » a besoin de « armement », « portee », « delai », « gravite », « frein », « attire », et d'une « duree » plus longue que l'armement.`);
}

// Ce que demandent la jauge de réveil, les repas et ce qui se ramasse (reveil.js).
function verifierReveil(id, attaque, { coups, jauge }) {
  for (const champ of ['eveille', 'poussee', 'detente', 'depense', 'epuise']) if (attaque[champ] && jauge?.genre !== 'reveil') throw new Error(`Attaque « ${id} » : « ${champ} » demande une jauge de réveil.`);
  for (const champ of ['eveille', 'poussee', 'detente']) if (attaque[champ] && attaque[champ].length !== 4) throw new Error(`Attaque « ${id} » : « ${champ} » donne une valeur par palier, soit quatre.`);
  if (attaque.detente && !(attaque.recolte && attaque.detente.every((suivant) => coups[suivant]))) throw new Error(`Attaque « ${id} » : « detente » demande une « recolte », et quatre coups qui existent.`);
  if (attaque.soin && !(nombres(attaque.soin, 'image', 'points') && attaque.soin.image >= 1 && attaque.soin.image < dureeTotale(attaque))) throw new Error(`Attaque « ${id} » : « soin » a besoin de « points », et d'une « image » pendant le geste.`);
  if (attaque.miette && !(attaque.soin && attaque.miette.ramasse)) throw new Error(`Attaque « ${id} » : une « miette » est ce qui reste d'un « soin », et se « ramasse ».`);
  if (attaque.enterre && !nombres(attaque.enterre, 'images', 'parPourcent')) throw new Error(`Attaque « ${id} » : « enterre » a besoin de « images » et « parPourcent ».`);
  for (const { ramasse, bonds } of [attaque.tir, attaque.miette].filter(Boolean)) {
    if (ramasse && !(nombres(ramasse, 'duree', 'soin', 'portee', 'delai') && bonds)) throw new Error(`Attaque « ${id} » : ce qui se « ramasse » a besoin de « duree », « soin », « portee » et « delai », et de « bonds » pour tomber par terre.`);
  }
}

function verifier(id, attaque, champs, animations) {
  if (!attaque) throw new Error(`Attaque « ${id} » introuvable.`);
  for (const champ of champs) {
    const valeur = champ.split('.').reduce((objet, cle) => objet?.[cle], attaque);
    if (!Number.isFinite(valeur)) throw new Error(`Attaque « ${id} » : le champ « ${champ} » doit être un nombre.`);
  }
  if (animations && animations[attaque.animation]?.type !== 'attaque') {
    throw new Error(`Attaque « ${id} » : animation d'attaque « ${attaque.animation} » introuvable.`);
  }
}

// Une suite est un nom de coup, ou un nom par direction { neutre, haut, bas }.
export const suiteDe = (coup, direction = 'neutre') => (typeof coup.suite === 'string' ? coup.suite : coup.suite?.[direction]);

export function verifierMoveset(moveset, animations) {
  const { coups, commandes, saisie, projections } = moveset;
  for (const [id, attaque] of Object.entries(coups)) {
    verifier(id, attaque, [...CHAMPS_DUREE, ...CHAMPS_COUP], animations);
    const frappes = attaque.frappes ?? [attaque];
    for (const frappe of frappes) {
      // Chaque frappe a sa zone : un cercle, ou la lame d'une épée.
      if (!frappe.lame && !attaque.sansZone) verifier(id, { ...attaque, ...frappe }, CHAMPS_ZONE);
    }
    if (attaque.tir) {
      const { tir, duree } = attaque;
      verifierTir(id, tir.paliers?.map(({ des = 0 }) => tirDe(tir, des)) ?? tir.salve?.map((propre) => ({ ...tir, ...propre })) ?? [tir]);
      verifierTirParticulier(id, tir);
      if (tir.paliers?.some(({ des = 0 }, i, tous) => des > CHARGE.max || (i && des <= (tous[i - 1].des ?? 0)))) throw new Error(`Attaque « ${id} » : les paliers de charge vont du plus court au plus long, jusqu'à ${CHARGE.max} images.`);
      if (!tir.images?.every((image) => image >= (attaque.charge ? duree.preparation : 1) && image < dureeTotale(attaque))) throw new Error(`Attaque « ${id} » : le tir part en dehors du geste, ou pendant la charge.`);
    }
    if (attaque.miette) verifierTir(id, [attaque.miette]);
    verifierReveil(id, attaque, moveset);
    if (attaque.lache) {
      if (!attaque.trajet) throw new Error(`Attaque « ${id} » : « lache » demande un « trajet », pendant lequel on peut sauter.`);
      verifierTir(id, [attaque.lache]);
    }
    if (attaque.tir?.rampe && !Number.isFinite(attaque.tir.rampe.gravite)) throw new Error(`Attaque « ${id} » : « rampe » a besoin d'une « gravite ».`);
    if (attaque.abrege && !attaque.trajet) throw new Error(`Attaque « ${id} » : « abrege » demande un « trajet » à écourter.`);
    for (const champ of ['adapte', 'evolue', 'observe', 'animal']) if (attaque[champ] && moveset.jauge?.genre !== 'evolution') throw new Error(`Attaque « ${id} » : « ${champ} » demande une jauge d'évolution.`);
    if (attaque.adapte && !(attaque.adapte.debut >= 1 && attaque.adapte.debut < attaque.adapte.fin && attaque.adapte.fin < dureeTotale(attaque) && attaque.adapte.part?.length === 3)) throw new Error(`Attaque « ${id} » : « adapte » a besoin d'une fenêtre pendant le geste, et d'une « part » par palier.`);
    if (attaque.evolue && attaque.evolue.length !== 3) throw new Error(`Attaque « ${id} » : « evolue » donne une forme par palier.`);
    if (attaque.accelere && !nombres(attaque.accelere, 'elan', 'puissance')) throw new Error(`Attaque « ${id} » : « accelere » a besoin de « elan » et de « puissance ».`);
    if (attaque.chargeEn && !(attaque.charge && attaque.chargeEn > 0)) throw new Error(`Attaque « ${id} » : « chargeEn » demande un coup qui se charge.`);
    if (attaque.trajet?.orbite && !(attaque.vise && nombres(attaque.trajet.orbite, 'rayon', 'periode'))) throw new Error(`Attaque « ${id} » : « orbite » demande un coup qu'on oriente (« vise »), un « rayon » et une « periode ».`);
    for (const champ of ['ralentit', 'transport', 'tapis']) {
      const { image } = attaque[champ] ?? { image: 1 };
      if (!(image >= 1 && image < dureeTotale(attaque))) throw new Error(`Attaque « ${id} » : « ${champ} » a lieu en dehors du geste.`);
    }
    if (attaque.prolonge && attaque.trajet?.debut + attaque.trajet?.duree !== attaque.duree.preparation + attaque.duree.active) throw new Error(`Attaque « ${id} » : un élan qui se prolonge s'arrête avec la phase active.`);
    // Une charge se tient à la fin de la préparation : l'élan ne doit pas commencer avant.
    if (attaque.charge && attaque.trajet?.debut < attaque.duree.preparation) throw new Error(`Attaque « ${id} » : l'élan commence pendant la charge.`);
    const suites = typeof attaque.suite === 'object' ? ['neutre', 'haut', 'bas'].map((d) => attaque.suite[d]) : [attaque.suite];
    const suivants = [...suites, attaque.maintien, attaque.martele, attaque.enchaine, attaque.declenche, attaque.boucle?.sortie, attaque.contre?.riposte, attaque.tapis?.contre.riposte, attaque.eclosion, attaque.sature, ...(attaque.evolue ?? []), ...(attaque.eveille ?? [])];
    for (const suivant of suivants) {
      if (suivant && !coups[suivant]) throw new Error(`Attaque « ${id} » : suite « ${suivant} » introuvable.`);
    }
  }
  const { jauge } = moveset;
  if (jauge?.genre === 'evolution') {
    const [un, deux] = jauge.paliers ?? [];
    if (!(un > 0 && un < deux && deux < 100) || jauge.vigueur?.length !== 3 || !['physique', 'projectile', 'aerienne'].every((c) => Number.isFinite(jauge.adaptations?.[c]))) throw new Error('Jauge d’évolution : il faut deux « paliers », trois « vigueur » et une adaptation par catégorie de coup.');
  }
  if (jauge?.genre === 'elan') {
    const [un, deux] = jauge.paliers ?? [];
    if (!(un > 0 && un < deux && deux <= 100) || jauge.noms?.length !== 3 || jauge.recul?.length !== 3 || !nombres(jauge, 'monte', 'baisse', 'perte')) throw new Error('Jauge d’élan : il faut deux « paliers », trois « noms », trois « recul », et de combien elle « monte », « baisse » et perd (« perte »).');
  }
  if (jauge?.genre === 'reveil') {
    const { paliers = [], noms, vigueur, allure } = jauge;
    const montent = paliers.length === 3 && jauge.depart > 0 && paliers.every((seuil, i) => seuil > (paliers[i - 1] ?? jauge.depart)) && paliers[2] === 100;
    if (!montent || noms?.length !== 4 || vigueur?.length !== 4 || allure?.length !== 2 || !nombres(jauge, 'las', 'coup', 'patience', 'baisse', 'pleine', 'fatigue')) throw new Error('Jauge de réveil : il faut un « depart », trois « paliers » jusqu’à 100, quatre « noms » et « vigueur », deux « allure », et « las », « coup », « patience », « baisse », « pleine », « fatigue ».');
  }
  const references = [commandes.sol, commandes.air].flatMap((t) => Object.values(t).flatMap(Object.values))
    .concat(Object.values(commandes.smash), Object.values(commandes.speciale ?? {}), [commandes.course, commandes.releve].filter(Boolean));
  for (const id of references) if (!coups[id]) throw new Error(`Commande : attaque « ${id} » introuvable.`);
  verifier('saisie', saisie, [...CHAMPS_DUREE, ...CHAMPS_ZONE], animations);
  verifier('coup en saisie', moveset.coupSaisie, ['degats', 'delai']);
  for (const nom of ['avant', 'arriere', 'haut', 'bas']) verifier(`projection ${nom}`, projections[nom], [...CHAMPS_DUREE, ...CHAMPS_COUP], animations);
  return moveset;
}

// Impacts et élans détaillés : pour tout un moveset, ou seulement pour les coups qui le demandent.
export const aEffets = ({ moveset, action }) => Boolean(moveset.effets || action?.coup.effets);

export function dureeTotale(attaque) {
  const { preparation, active, recuperation } = attaque.duree;
  return preparation + active + recuperation;
}

export function phaseAttaque(attaque, image) {
  const { preparation, active } = attaque.duree;
  if (image < preparation) return 'preparation';
  if (image < preparation + active) return 'active';
  return 'recuperation';
}

// Le palier de charge atteint : 0, 1, 2… Un tir sans `paliers` n'en a qu'un.
export const palierDe = ({ paliers }, charge) => (paliers ? Math.max(0, paliers.findLastIndex(({ des = 0 }) => charge >= des)) : 0);

// Le tir tel qu'il part avec cette charge : le palier atteint complète ou remplace ses valeurs.
export const tirDe = (tir, charge) => (tir.paliers ? { ...tir, ...tir.paliers[palierDe(tir, charge)] } : tir);

// Les frappes d'un coup, chacune avec ses images [début, fin[ comptées depuis le début de la phase active.
export function frappesDe(attaque) {
  return attaque.frappes ?? [{ images: [0, attaque.duree.active], lame: attaque.lame }];
}

// La frappe en cours : ses données, son numéro, et la part du geste parcourue pendant cette image.
export function frappeEnCours({ coup: attaque, image, tour = 0 }) {
  if (attaque.sansZone || phaseAttaque(attaque, image) !== 'active') return null;
  const t = image - attaque.duree.preparation;
  const { active } = attaque.duree;
  if (attaque.frappes) {
    const i = attaque.frappes.findIndex(({ images: [debut, fin] }) => t >= debut && t < fin);
    if (i < 0) return null;
    const [debut, fin] = attaque.frappes[i].images;
    // `unique` : toutes les frappes comptent comme un seul coup.
    return { detail: { ...attaque, ...attaque.frappes[i] }, numero: attaque.unique ? 0 : i, de: (t - debut) / (fin - debut), a: (t - debut + 1) / (fin - debut) };
  }
  let detail = attaque;
  let numero = 0;
  if (attaque.rehit) {
    const i = Math.floor(t / attaque.rehit);
    numero = i + 100 * tour;
    if (attaque.dernier && i === Math.ceil(active / attaque.rehit) - 1) detail = { ...attaque, aspire: null, ...attaque.dernier };
  }
  return { detail, numero, de: t / active, a: (t + 1) / active };
}

// Où frappe un cercle à cette image : { x, y, rayon } depuis les pieds, x vers l'avant.
// Sert aux coups comme au rendu de l'aura, qui se tient exactement là.
// `ampleur` : des feuilles gonflées de duvet portent plus loin ; la zone grandit autour du milieu du corps.
export function zoneDe(detail, action) {
  const zone = zoneSimple(detail, action);
  const { ampleur } = action;
  return ampleur ? { x: zone.x * ampleur, y: MILIEU + (zone.y - MILIEU) * ampleur, rayon: zone.rayon * ampleur } : zone;
}

function zoneSimple(detail, { image, charge = 0, angle = 0 }) {
  const { zone, zoneFin, zoneCharge, vise, duree } = detail;
  if (vise) return { x: cos(angle * RAD) * vise.portee, y: EPAULE + sin(angle * RAD) * vise.portee, rayon: zone.rayon };
  if (!zoneFin) return zone;
  // La zone suit le poing pendant le geste ; une charge peut l'envoyer plus loin.
  const t = duree.active > 1 ? Math.min(1, Math.max(0, (image - duree.preparation) / (duree.active - 1))) : 1;
  const plus = (cle) => ((zoneCharge?.[cle] ?? 0) * charge) / CHARGE.max;
  return Object.fromEntries(['x', 'y', 'rayon'].map((cle) => [cle, zone[cle] + (zoneFin[cle] + plus(cle) - zone[cle]) * t]));
}

// La frappe se donne-t-elle en se retournant ? Le corps pivote un peu avant.
export function dosTourne(attaque, image) {
  const frappes = frappesDe(attaque);
  const { preparation, active, recuperation } = attaque.duree;
  const dosDe = (f) => Boolean(f.dos ?? attaque.dos);
  const t = image - preparation;
  if (t < 0) return dosDe(frappes[0]) && image > preparation * 0.4;
  // Après une volte, le combattant s'est vraiment retourné.
  if (t >= active) return dosDe(frappes.at(-1)) && !attaque.retournement && t < active + recuperation / 2;
  return dosDe(frappes.find(({ images }) => t < images[1]) ?? frappes.at(-1));
}

// Où est le corps pendant un coup : { avance, stature }, ou null en garde.
// `part` vaut 1 pendant la frappe, puis revient à 0 avec le retour en garde.
export function postureDe(attaque, image) {
  const { preparation, active, recuperation } = attaque.duree;
  const t = image - preparation;
  const part = t < 0 ? 0 : t < active ? 1 : 1 - (t - active) / (recuperation * 0.6);
  if (part <= 0) return null;
  const frappes = frappesDe(attaque);
  const { avance = 0, stature } = { ...attaque, ...(frappes.find(({ images }) => t < images[1]) ?? frappes.at(-1)) };
  return { avance: avance * part * (dosTourne(attaque, image) ? -1 : 1), stature, part };
}
