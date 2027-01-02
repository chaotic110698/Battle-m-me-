// Liste des coups d'un personnage, tirée de ses données : elle est toujours à jour.
import { nomBouton, stylesMontres } from './libelles.js';

const nombre = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

// Ce que fait la touche si on la garde.
const tenir = (coup) => (coup.chargeEn ? ' (maintenir un instant pour l’armer)' : coup.detente ? ' (maintenir : il dort, et la jauge monte ; relâcher : il se réveille)' : coup.recolte ? ' (maintenir : l’aura monte)' : coup.vise ? ' (maintenir pour viser au joystick)' : coup.charge ? ' (maintenir pour charger)'
  : coup.boucle ? ' (maintenir pour tirer sans arrêt)' : coup.tient ? ' (maintenir pour le garder ouvert)'
    : coup.abrege ? ' (encore une fois pour lâcher prise)' : coup.prolonge ? ' (garder la direction pour aller plus loin)' : coup.lache ? ' (sauter : la vague continue seule)' : '');

// Un tir : selon le palier de charge, sans charge puis à pleine charge, un par un, tous ceux d'une salve, ou au contact puis en éclatant.
function degatsDuTir({ boucle, tir: { degats, eclatement, paliers, salve } }) {
  if (paliers) return paliers.map((p) => nombre(p.degats ?? degats)).join(', ').replace(/, ([^,]*)$/, ' ou $1');
  if (salve) return new Set(salve.map((t) => t.degats ?? degats)).size > 1 ? salve.map((t) => nombre(t.degats ?? degats)).join(' + ') : `${salve.length} × ${nombre(degats)}`;
  if (Array.isArray(degats)) return degats.map(nombre).join(' à ');
  if (boucle) return `${nombre(degats)} par tir`;
  return eclatement?.degats ? `${nombre(degats)} + ${nombre(eclatement.degats)}` : nombre(degats);
}

function degatsDe(coup) {
  if (coup.detente) return 'selon la jauge : voir plus bas';
  if (coup.recolte) return 'remplit la jauge';
  if (coup.soin) return `rend ${nombre(coup.soin.points)}, puis ${nombre(coup.recharge / 60)} s de recharge`;
  if (coup.contre) return 'contre';
  if (coup.absorbe) return coup.absorbeUne ? `absorbe une attaque, puis ${nombre(coup.recharge / 60)} s de recharge` : 'absorbe les coups';
  if (coup.tapis) return `renvoie un coup pendant ${nombre(coup.tapis.duree / 60)} s, puis ${nombre((coup.recharge - coup.tapis.duree) / 60)} s de repos`;
  if (coup.ralentit && coup.sansZone) return `ralentit ${nombre(coup.ralentit.duree / 60)} s, puis ${nombre(coup.recharge / 60)} s de recharge`;
  if (coup.adapte) return `encaisse ${nombre(coup.adapte.part[0] * 100)} % des dégâts et en tire une leçon`;
  if (coup.tir) return degatsDuTir(coup);
  if (coup.boucle) return `${nombre(coup.degats)} par coup`;
  if (coup.rehit) {
    const total = Math.ceil(coup.duree.active / coup.rehit);
    return coup.dernier ? `${total - 1} × ${nombre(coup.degats)} + ${nombre(coup.dernier.degats)}` : `${total} × ${nombre(coup.degats)}`;
  }
  const un = ({ degats, pointe }) => (pointe ? `${nombre(degats)} (pointe ${nombre(pointe.degats)})` : nombre(degats));
  if (!coup.frappes) return un(coup);
  const frappes = coup.frappes.map((f) => ({ degats: coup.degats, ...f }));
  if (coup.unique) return frappes.map(un).join(' puis ');
  return frappes.length > 3 ? `${frappes.length} coups, ${nombre(frappes.reduce((s, f) => s + f.degats, 0))} en tout` : frappes.map(un).join(' + ');
}

// Renvoie des sections { titre, lignes: [{ commande, nom, degats }] }.
export function listeDesCoups({ moveset }, manette) {
  const { coups, commandes: { sol, air, smash, course, speciale, releve }, saisie, coupSaisie, projections } = moveset;
  const [normal, second, special, prise] = ['rapide', 'puissante', 'speciale', 'saisie'].map((a) => nomBouton(manette[a][0], stylesMontres().combat));
  // Un coup qui évolue montre les dégâts de chacune de ses formes, si elles en changent.
  const formes = (coup) => [...new Set([degatsDe(coup), ...(coup.evolue ?? coup.eveille ?? []).filter(Boolean).map((id) => degatsDe(coups[id]))])].join(' → ');
  const ligne = (commande, coup) => ({ commande, nom: coup.nom, degats: formes(coup) });
  // Un enchaînement tient sur une ligne : noms et dégâts à la suite.
  const chaine = (bouton, id) => {
    const suite = [];
    for (let c = coups[id]; c && !suite.includes(c); c = coups[typeof c.suite === 'string' ? c.suite : c.suite?.neutre]) suite.push(c);
    return { commande: Array(suite.length).fill(bouton).join(' '), nom: suite.map((c) => c.nom).join(', '), degats: suite.map(formes).join(' + ') };
  };

  const auSol = [chaine(normal, sol.rapide.neutre)];
  const { maintien } = coups[sol.rapide.neutre];
  if (maintien) auSol.push(ligne(`${normal} maintenu ou martelé`, coups[maintien]));
  if (sol.rapide.avant) {
    const cote = chaine(normal, sol.rapide.avant);
    auSol.push({ ...cote, commande: `← → léger + ${cote.commande}` });
  }
  auSol.push(ligne(`↑ léger + ${normal}`, coups[sol.rapide.haut]), ligne(`↓ léger + ${normal}`, coups[sol.rapide.bas]));
  if (course) auSol.push(ligne(`${normal} en courant`, coups[course]));
  if (!sol.rapide.avant) {
    auSol.push(chaine(second, sol.puissante.neutre), ligne(`↑ + ${second}`, coups[sol.puissante.haut]), ligne(`↓ + ${second}`, coups[sol.puissante.bas]));
  }

  const FLECHES = { neutre: '', avant: 'avant + ', arriere: 'arrière + ', haut: '↑ + ', bas: '↓ + ' };
  const enLAir = [];
  for (const [bouton, table] of [[normal, air.rapide], [second, air.puissante]]) {
    if (bouton === second && table === air.rapide) continue;
    const vus = new Set();
    for (const [direction, id] of Object.entries(table)) {
      if (vus.has(id)) continue;
      vus.add(id);
      enLAir.push(ligne(`${FLECHES[direction]}${bouton}`, coups[id]));
    }
  }

  const cotes = [['cote', '← →'], ['coteHaut', '← → vers le haut'], ['coteBas', '← → vers le bas'], ['haut', '↑'], ['bas', '↓']];
  const sections = [
    { titre: 'Au sol', lignes: auSol },
    { titre: 'En l’air', lignes: enLAir },
    { titre: 'Smash, au stick droit (maintenir pour charger)', lignes: cotes.filter(([cle]) => smash[cle]).map(([cle, commande]) => ligne(commande, coups[smash[cle]])) },
  ];
  if (speciale) {
    const lignes = [
      ...[['neutre', ''], ['cote', '← → + '], ['haut', '↑ + '], ['bas', '↓ + ']].map(([cle, direction]) => ligne(`${direction}${special}${tenir(coups[speciale[cle]])}`, coups[speciale[cle]])),
    ];
    const pas = coups[speciale.cote];
    if (typeof pas.suite === 'object') lignes[1].nom += ` : encore ${special} jusqu’à 4 fois, avec ↑ ou ↓ pour varier`;
    if (speciale.ko) lignes.push(ligne(`${special}, jauge KO pleine`, coups[speciale.ko]), ligne(`${special} en l’air, jauge KO pleine`, coups[speciale.koAir]));
    if (moveset.jauge?.parts) lignes.push({ commande: `${special}, aura pleine`, nom: 'Spéciales à pleine puissance, sans charger', degats: `${moveset.jauge.parts} fois` });
    if (moveset.jauge?.genre === 'marais') lignes.push({ commande: `${special}, marais éclos`, nom: 'La même spéciale, en plus grand', degats: 'vide la jauge' });
    if (moveset.jauge?.genre === 'evolution') {
      const [, adaptation, selection] = moveset.jauge.noms;
      lignes.push({ commande: 'animaux, analyse, esquive au dernier moment', nom: 'Il observe : ses animaux évoluent', degats: `paliers ${adaptation} et ${selection}` });
    }
    if (moveset.jauge?.genre === 'reveil') {
      const { noms, paliers, vigueur } = moveset.jauge;
      const { detente } = coups[speciale.neutre];
      lignes.push({ commande: `${special} relâché`, nom: detente.map((id, i) => `${coups[id].nom} (${noms[i].toLowerCase()})`).join(', '), degats: detente.map((id) => nombre(coups[id].degats)).join(', ').replace(/, (\S+)$/, ' ou $1') });
      lignes.push({ commande: 'toucher, esquiver au dernier moment, dormir', nom: `La jauge monte : ${noms.slice(1).join(', ').toLowerCase()}`, degats: `à ${paliers.join(', ')} %, force × ${vigueur.slice(1).map((v) => String(v).replace('.', ',')).join(', ')}` });
    }
    if (moveset.jauge?.genre === 'elan') {
      const [, moyen, maximal] = moveset.jauge.recul;
      const plus = (recul) => `+${Math.round((recul - 1) * 100)} %`;
      lignes.push({ commande: 'courir, rouler, esquiver en bougeant', nom: 'L’élan monte : ses coups classiques repoussent plus loin', degats: `recul ${plus(moyen)}, puis ${plus(maximal)} une fois` });
    }
    if (moveset.mecaniques?.paradoxe) lignes.push({ commande: 'esquive au dernier moment', nom: 'Paradoxe temporel', degats: `son image reste ${nombre(moveset.mecaniques.paradoxe / 60)} s` });
    if (speciale.final) {
      const final = coups[speciale.final];
      const dernier = coups[coups[final.declenche]?.enchaine ?? final.declenche ?? final.enchaine];
      const degats = dernier ? `${final.declenche ? `${nombre(final.degats)} + suite` : degatsDe(final)}, dernier coup ${nombre(dernier.degats)}` : degatsDe(final);
      lignes.push({ commande: `${special}, Smash Final prêt`, nom: final.nom, degats });
    }
    sections.push({ titre: 'Attaques spéciales', lignes });
  }
  sections.push({
    titre: 'Prises',
    lignes: [
      { commande: prise, nom: saisie.nom, degats: '' },
      { commande: `${normal} en tenant`, nom: coupSaisie.nom, degats: nombre(coupSaisie.degats) },
      ...[['avant', 'stick droit avant'], ['arriere', 'stick droit arrière'], ['haut', 'stick droit ↑'], ['bas', 'stick droit ↓']].map(([cle, commande]) => ligne(commande, projections[cle])),
    ],
  });
  if (releve) sections[0].lignes.push(ligne(`${normal} ${moveset.mecaniques?.miseAuSol ? 'à terre ou au rebord' : 'au rebord'}`, coups[releve]));
  return sections;
}
