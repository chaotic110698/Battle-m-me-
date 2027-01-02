// Ce qu'un bot sait d'un personnage : pour chaque commande, quand et où elle frappe.
// Rien n'est recopié à la main : chaque coup est essayé une fois, seul, avec la vraie simulation.
// Un nouveau personnage est donc jouable par le bot sans une ligne de plus.
import { Combattant } from '../sim/combattant.js';
import { zonesActives } from '../sim/combat.js';
import { intentionsVides } from '../sim/intentions.js';
import { dureeTotale } from '../sim/moveset.js';
import { creerTir } from '../sim/projectiles.js';

const SALLE = { plateformes: [{ x: 0, y: 0, largeur: 2000, epaisseur: 1, type: 'solide' }] };
const EN_L_AIR = 900; // assez haut pour ne jamais retomber pendant l'essai
const VERS = 0.3; // incline assez pour se tourner, trop peu pour changer de coup
const RAFALE = 5; // tirs d'une rafale dont on espère qu'ils toucheront

const connus = new WeakMap(); // moveset → { gestes, commandes }
const remplirAura = (c) => { c.jauge = 100; c.auraPleine = true; };

function cobaye(moveset, lieu) {
  const y = lieu === 'air' ? EN_L_AIR : 0;
  const c = new Combattant({ id: 0, nom: '', moveset, emplacement: { depart: { x: 0, y, sens: 1 } } });
  for (let i = 0; i < 2; i += 1) c.avancer(intentionsVides(), SALLE, []);
  c.vy = 0;
  return c;
}

// Un geste, image par image. Positions en mètres, x vers l'avant :
// `dx`, `dy` : déplacement du corps dû au coup ; `images` : [{ k, zones }], zones relatives au corps ;
// `libre` : en l'air, le corps continue sur son élan au lieu de suivre `dx`, `dy`.
// Un tir vit sa vie : ses zones sont relatives au corps tel qu'il était à l'image `depuis`, quand il est parti.
function mesurer(moveset, coup, lieu, pleine) {
  const c = cobaye(moveset, lieu);
  const [x0, y0] = [c.x, c.y];
  if (pleine) remplirAura(c);
  c.lancer(coup, coup === moveset.saisie ? { saisie: true } : {});
  const { action } = c;
  const geste = { coup, lieu, images: [], dx: [0], dy: [0], total: dureeTotale(coup), libre: lieu === 'air' && !coup.trajet, degats: 0, avance: 0 };
  const parFrappe = new Map();
  const tirs = [];
  for (let k = 1; k <= geste.total && c.action === action; k += 1) {
    c.avancer(intentionsVides(), SALLE, []);
    if (c.action !== action) break;
    geste.dx.push(c.x - x0);
    geste.dy.push(c.y - y0);
    for (const depart of c.tirs.splice(0)) tirs.push({ k, x: c.x, y: c.y, tir: creerTir(c, depart, tirs.length) });
    const zones = zonesActives(c).map((z) => ({
      x: z.x - c.x, y: z.y - c.y, x2: z.x2 === undefined ? undefined : z.x2 - c.x, y2: z.y2 === undefined ? undefined : z.y2 - c.y,
      rayon: z.rayon, sens: z.sens, attaque: z.detail, numero: z.numero,
    }));
    if (!zones.length) continue;
    geste.images.push({ k, zones });
    for (const { numero, attaque } of zones) {
      const connue = parFrappe.get(numero);
      if (!connue || attaque.degats > connue.degats) parFrappe.set(numero, attaque);
    }
  }
  // Coups multiples : on additionne jusqu'à celui qui projette ; ensuite la cible est déjà loin.
  for (const { degats = 0, ejection } of parFrappe.values()) {
    geste.degats += degats;
    if (ejection?.base > 4) break;
  }
  for (const { k: depuis, x, y, tir } of tirs) {
    const { attaque, attaque: { attire, eclatement } } = tir;
    const nombre = coup.boucle ? RAFALE : tir.tir.salve ? 0.5 : 1; // une salve ne touche jamais tout entière, sauf de près
    geste.degats += attaque.degats * nombre + (eclatement?.degats ?? 0);
    geste.tir = attaque;
    const zone = (avance, rayon) => [{ x: tir.x - x + avance, y: tir.y - y, rayon, sens: 0, attaque: eclatement ? { ...attaque, ...eclatement } : attaque, numero: 0 }];
    const { mine, salve, bonds, ramasse } = tir.tir;
    // Une mine n'agit qu'une fois armée, là où elle s'est arrêtée ; un tir qui tombe, ou d'une salve en éventail, suit sa pente ;
    // celui qui se ramasse part en cloche, et ne fait plus de mal une fois par terre. Les autres filent à peu près droit.
    if (mine) {
      const arret = (Math.abs(tir.vx) * tir.vx) / (2 * mine.frein);
      for (let t = mine.armement; t < mine.armement + 60; t += 12) geste.images.push({ k: depuis + t, depuis, zones: [{ ...zone(arret, mine.portee)[0], y: tir.rayon }] });
    } else if (salve || ramasse) {
      const gravite = (tir.tir.chute ?? bonds)?.gravite ?? 0;
      for (let t = 0; t < 90; t += 1) {
        const s = t / 60;
        const [dx, dy] = [tir.vx * s, tir.vy * s - (gravite * s * s) / 2];
        if (Math.hypot(dx, dy) > tir.portee || (gravite && tir.y - y + dy < 0)) break;
        geste.images.push({ k: depuis + t, depuis, zones: [{ ...zone(dx, tir.rayon)[0], y: tir.y - y + dy }] });
      }
    // Celui qui reste sur place aspire tout ce qui est assez près.
    } else if (attire) geste.images.push({ k: depuis + 12, depuis, zones: zone(0, attire.portee * 0.55) });
    else for (let avance = 0; avance < tir.portee; avance += tir.vx / 60) geste.images.push({ k: depuis + Math.round((avance / tir.vx) * 60), depuis, zones: zone(avance, tir.rayon) });
  }
  geste.avance = geste.dx.reduce((loin, x) => (Math.abs(x) > Math.abs(loin) ? x : loin), 0);
  // Rectangle qui contient tout le geste : permet d'écarter vite les coups hors de portée.
  const bornes = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const { k, depuis = k, zones } of geste.images) {
    for (const z of zones) {
      for (const [x, y] of [[z.x, z.y], [z.x2 ?? z.x, z.y2 ?? z.y]]) {
        const [px, py] = geste.libre ? [x, y] : [x + geste.dx[depuis], y + geste.dy[depuis]];
        bornes.minX = Math.min(bornes.minX, px - z.rayon);
        bornes.maxX = Math.max(bornes.maxX, px + z.rayon);
        bornes.minY = Math.min(bornes.minY, py - z.rayon);
        bornes.maxY = Math.max(bornes.maxY, py + z.rayon);
      }
    }
  }
  geste.bornes = bornes;
  return geste;
}

function fiche(moveset) {
  if (!connus.has(moveset)) connus.set(moveset, { gestes: new Map(), commandes: null });
  return connus.get(moveset);
}

// Le geste d'un coup, au sol ou en l'air. `pleine` : renforcé par une aura au maximum.
export function gesteDe(moveset, coup, lieu, pleine = false) {
  const { gestes } = fiche(moveset);
  if (!gestes.has(coup)) gestes.set(coup, {});
  const mesures = gestes.get(coup);
  const cle = pleine ? `${lieu} pleine` : lieu;
  mesures[cle] ??= mesurer(moveset, coup, lieu, pleine);
  return mesures[cle];
}

const versSmash = (cote) => (cote > 0 ? 'droite' : 'gauche');

// Façons de demander un coup. `cote` : 1 pour frapper vers la droite, -1 vers la gauche.
// `tourne` : la commande choisit aussi le côté ; sinon le coup part du côté du regard.
function demandes(moveset) {
  const { sol, air, smash, speciale, course } = moveset.commandes;
  const { regardAerien } = moveset.mecaniques ?? {};
  const liste = [];
  const ajouter = (lieu, genre, entree, options) => liste.push({ lieu, genre, entree, ...options });
  const auSol = {
    neutre: (c) => ({ axeX: VERS * c }), avant: (c) => ({ axeX: 0.5 * c }),
    haut: (c) => ({ axeX: VERS * c, axeY: 0.8 }), bas: (c) => ({ axeX: VERS * c, axeY: -0.55 }),
  };
  for (const bouton of ['rapide', 'puissante']) {
    for (const direction of Object.keys(sol[bouton])) ajouter('sol', 'normal', (c) => ({ [bouton]: true, ...auSol[direction](c) }), { bouton, tourne: true, ...(bouton === 'rapide' && { tenir: () => ({ rapideTenu: true }) }) });
  }
  for (const cle of Object.keys(smash)) {
    const cote = cle.startsWith('cote');
    const viseeY = cle === 'coteHaut' ? 0.8 : cle === 'coteBas' ? -0.8 : 0;
    ajouter('sol', 'smash', (c) => ({ smashAppui: cote ? versSmash(c) : cle, viseeY, axeX: VERS * c }), { tourne: true, tenir: (c) => ({ smashTenu: cote ? versSmash(c) : cle, viseeY }) });
  }
  if (course) ajouter('sol', 'course', (c) => ({ rapide: true, axeX: c }), { tourne: true, lance: true });
  ajouter('sol', 'saisie', (c) => ({ saisie: true, axeX: VERS * c }), { tourne: true });
  // En l'air, le stick droit frappe dans une direction sans changer la trajectoire.
  const versAir = { avant: (c) => ({ smashAppui: versSmash(c) }), arriere: (c) => ({ smashAppui: versSmash(-c) }), haut: () => ({ smashAppui: 'haut' }), bas: () => ({ smashAppui: 'bas' }), neutre: () => ({ puissante: true }) };
  for (const direction of Object.keys(air.puissante)) ajouter('air', 'aerien', versAir[direction], {});
  const deRapide = { avant: (c) => ({ axeX: 0.5 * c }), arriere: (c) => ({ axeX: -0.5 * c }), haut: () => ({ axeY: 0.8 }), bas: () => ({ axeY: -0.55 }), neutre: () => ({}) };
  for (const direction of Object.keys(air.rapide)) {
    if (!regardAerien && direction === 'arriere') continue; // incliner en arrière le ferait se retourner
    ajouter('air', 'aerien', (c) => ({ rapide: true, ...deRapide[direction](c) }), { tourne: !regardAerien && direction === 'avant' });
  }
  if (speciale) {
    const versSpeciale = { neutre: () => ({}), cote: (c) => ({ axeX: 0.8 * c }), haut: (c) => ({ axeX: 0.35 * c, axeY: 0.8 }), bas: (c) => ({ axeX: 0.35 * c, axeY: -0.8 }) };
    for (const [cle, vers] of Object.entries(versSpeciale)) {
      const tenir = () => ({ specialeTenu: true });
      ajouter('sol', 'speciale', (c) => ({ speciale: true, axeX: VERS * c, ...vers(c) }), { tourne: true, tenir, cle });
      ajouter('air', 'speciale', (c) => ({ speciale: true, ...vers(c) }), { tourne: cle !== 'neutre', tenir, cle });
      if (!moveset.coups[speciale[cle]].aura) continue;
      // Aura pleine : la même commande part à pleine puissance.
      const pleine = { reserve: (m) => m.auraPleine, preparer: remplirAura, cle, pleine: true };
      ajouter('sol', 'speciale', (c) => ({ speciale: true, axeX: VERS * c, ...vers(c) }), { tourne: true, ...pleine });
      ajouter('air', 'speciale', (c) => ({ speciale: true, ...vers(c) }), { tourne: cle !== 'neutre', ...pleine });
    }
    const neutre = (c) => ({ speciale: true, axeX: VERS * c });
    if (speciale.ko) ajouter('sol', 'jauge', neutre, { tourne: true, reserve: (m) => m.jauge >= 100 && !m.smashFinal, preparer: (m) => { m.jauge = 100; } });
    if (speciale.koAir) ajouter('air', 'jauge', () => ({ speciale: true }), { reserve: (m) => m.jauge >= 100 && !m.smashFinal, preparer: (m) => { m.jauge = 100; } });
    if (speciale.final) {
      for (const lieu of ['sol', 'air']) ajouter(lieu, 'final', lieu === 'sol' ? neutre : () => ({ speciale: true }), { tourne: lieu === 'sol', reserve: (m) => m.smashFinal, preparer: (m) => { m.smashFinal = true; } });
    }
  }
  return liste;
}

// Toutes les commandes d'un personnage, avec leur geste. Deux commandes qui donnent le même coup n'en font qu'une.
export function commandesDe(moveset) {
  const connu = fiche(moveset);
  if (connu.commandes) return connu.commandes;
  const vus = new Set();
  connu.commandes = { sol: [], air: [] };
  for (const demande of demandes(moveset)) {
    const { lieu, preparer, lance, pleine } = demande;
    const c = cobaye(moveset, lieu);
    preparer?.(c);
    if (lance) for (let i = 0; i < 20; i += 1) c.avancer({ ...intentionsVides(), axeX: 1 }, SALLE, []);
    c.avancer({ ...intentionsVides(), ...demande.entree(1) }, SALLE, []);
    const coup = c.attaqueEnCours;
    const nom = `${lieu}/${coup?.nom}${pleine ? '/pleine' : ''}`;
    if (!coup || vus.has(nom)) continue;
    vus.add(nom);
    connu.commandes[lieu].push({ ...demande, coup, geste: gesteDe(moveset, coup, lieu, pleine) });
  }
  return connu.commandes;
}
