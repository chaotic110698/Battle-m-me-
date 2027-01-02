// Ce qui vaut pour tous les personnages : données, commandes, prises, déplacements avancés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONNAGES, personnage } from '../src/data/personnages.js';
import { ANIMATIONS } from '../src/data/animations.js';
import { CATALOGUE, PAR_ID } from '../src/commandes/catalogue.js';
import { capacitesDe } from '../src/commandes/capacites.js';
import { reglagesParDefaut, chargerReglages, sauverReglages } from '../src/reglages.js';
import { verifierMoveset, dureeTotale } from '../src/sim/moveset.js';
import { zonesActives } from '../src/sim/combat.js';
import { listeDesCoups } from '../src/ui/coups.js';
import { Sons, sonDe } from '../src/son.js';
import { PHYSIQUE } from '../src/data/config.js';
import { banc, BORD } from './banc.js';

const NOUVEAUX = ['boxeur', 'epeiste', 'gigachad', 'hawking', 'tesla', 'einstein', 'quenouille', 'darwin', 'newton', 'echalas'];
const nomDe = (id, coup) => personnage(id).moveset.coups[coup].nom;
const commandesDe = (id) => personnage(id).moveset.commandes;

test('chaque personnage est complet : moveset valide, nom, apparence', () => {
  assert.deepEqual(PERSONNAGES.map((p) => p.id), ['stickman', 'boxeur', 'epeiste', 'gigachad', 'hawking', 'tesla', 'einstein', 'quenouille', 'darwin', 'newton', 'echalas']);
  for (const p of PERSONNAGES) {
    assert.doesNotThrow(() => verifierMoveset(p.moveset, p.moveset.animations ?? ANIMATIONS), p.nom);
    assert.ok(p.nom && p.devise && p.teinte && p.apparence.style && p.apparenceCible.cible);
  }
  assert.equal(personnage('inconnu').id, 'stickman');
});

test('un moveset mal écrit est refusé au démarrage', () => {
  const { moveset } = personnage('epeiste');
  const avec = (id, champs) => ({ ...moveset, coups: { ...moveset.coups, [id]: { ...moveset.coups[id], ...champs } } });
  assert.throws(() => verifierMoveset(avec('danse1', { suite: { neutre: 'absent' } }), moveset.animations), /absent/);
  assert.throws(() => verifierMoveset(avec('perce', { trajet: { debut: 3, duree: 6, vx: 11 } }), moveset.animations), /pendant la charge/);
  assert.throws(() => verifierMoveset(avec('taille1', { animation: 'inconnue' }), moveset.animations), /introuvable/);
});

// Commande → coup, pour tous les personnages au jeu complet.
const AU_SOL = [
  ['○', 'rond', [0, 0], { boxeur: 'jab1', epeiste: 'taille1', gigachad: 'jab1', hawking: 'bras1', tesla: 'direct', einstein: 'coude', quenouille: 'rafale1', darwin: 'carnet1', newton: 'loi1', echalas: 'claque1' }, 'JAB'],
  ['→ léger + ○', 'rond', [0.5, 0], { boxeur: 'tiltCote', epeiste: 'coteTilt', gigachad: 'crabe', hawking: 'allonge1', tesla: 'arc', einstein: 'courbure', quenouille: 'fouet', darwin: 'pinson', newton: 'pendule', echalas: 'manche' }, 'FORWARD_TILT'],
  ['↑ léger + ○', 'rond', [0, 0.5], { boxeur: 'tiltHaut', epeiste: 'hautTilt', gigachad: 'doubleBiceps', hawking: 'crunch', tesla: 'verticale', einstein: 'ascenseur', quenouille: 'bourgeon', darwin: 'envol', newton: 'chutes', echalas: 'etirement' }, 'UP_TILT'],
  ['↓ léger + ○', 'rond', [0, -0.5], { boxeur: 'tiltBas', epeiste: 'basTilt', gigachad: 'grandEcart', hawking: 'decollage', tesla: 'champ', einstein: 'equivalence', quenouille: 'balayage', darwin: 'tortue', newton: 'centre', echalas: 'pantoufle' }, 'DOWN_TILT'],
  ['R1', 'r1', [0, 0], { boxeur: 'tiltCote', epeiste: 'coteTilt', gigachad: 'crabe', hawking: 'allonge1', tesla: 'arc', einstein: 'courbure', quenouille: 'fouet', darwin: 'pinson', newton: 'pendule', echalas: 'manche' }],
  ['✕', 'croix', [0, 0], { boxeur: 'ruee', epeiste: 'perce', gigachad: 'arnold', hawking: 'trouNoir', tesla: 'bobine', einstein: 'photoelectrique', quenouille: 'amphibi', darwin: 'selection', newton: 'pomme', echalas: 'sieste' }, 'NEUTRAL_SPECIAL'],
  ['→ + ✕', 'croix', [1, 0], { boxeur: 'bondi', epeiste: 'danse1', gigachad: 'poitrine', hawking: 'rafale', tesla: 'impulsions', einstein: 'relativite', quenouille: 'maremoto', darwin: 'lutte', newton: 'prisme', echalas: 'brioche' }, 'SIDE_SPECIAL'],
  ['↑ + ✕', 'croix', [0, 1], { boxeur: 'ascension', epeiste: 'envolee', gigachad: 'archer', hawking: 'propulsion', tesla: 'ascension', einstein: 'repli', quenouille: 'tourbillon', darwin: 'beagle', newton: 'fronde', echalas: 'sautDuLit' }, 'UP_SPECIAL'],
  ['↓ + ✕', 'croix', [0, -1], { boxeur: 'esquiveContre', epeiste: 'parade', gigachad: 'menton', hawking: 'horizon', tesla: 'dome', einstein: 'dilatation', quenouille: 'barriere', darwin: 'adaptation', newton: 'puits', echalas: 'fringale' }, 'DOWN_SPECIAL'],
];
// Ces trois mécaniques sont celles de tout le monde.
for (const { id } of PERSONNAGES) {
  test(`${id} : petit saut, saut complet et double saut`, () => {
    const sommet = (entrees) => {
      const b = banc(id, {}, { xm: 7 });
      for (const [entree, n] of entrees) b.jouer(entree, n);
      let haut = 0;
      for (let i = 0; i < 120; i += 1) { b.jouer(entrees.at(-1)[0]); haut = Math.max(haut, b.j.y); }
      return haut;
    };
    const complet = sommet([[{ b: ['carre'] }, 20]]);
    const petit = sommet([[{ b: ['carre'] }, 2], [null, 1]]);
    const auto = sommet([[{ b: ['carre', 'triangle'] }, 10]]);
    assert.ok(petit < complet * 0.62, `${petit} contre ${complet}`);
    assert.ok(auto < complet * 0.62, 'les deux boutons ensemble : petit saut');
    const double = sommet([[{ b: ['carre'] }, 14], [null, 2], [{ b: ['triangle'] }, 14], [null, 1]]);
    assert.ok(double > complet * 1.3);
  });

  test(`${id} : esquive au sol, esquive aérienne une seule fois`, () => {
    const sol = banc(id, {}, { xm: 7 });
    sol.jouer({ b: ['r2'] }, 5);
    sol.jouer({ b: ['r2'], g: [0, -1] }, 5);
    assert.equal(sol.j.etat, 'esquive');
    assert.ok(sol.j.intangible);
    sol.jouer(null, 40);
    assert.equal(sol.j.etat, 'repos');
    assert.ok(!sol.j.intangible);

    const air = banc(id).enLAir({ y: 9 });
    air.appuyer('r2', { g: [1, 0] });
    assert.equal(air.j.etat, 'esquiveAir');
    assert.ok(air.j.vx > 8, 'esquive dirigée');
    air.jouer(null, 32);
    air.appuyer('r2');
    assert.notEqual(air.j.etat, 'esquiveAir', 'pas de deuxième esquive avant le sol');
  });

  test(`${id} : rebord, toutes les façons d'en partir`, () => {
    const accroche = () => {
      const b = banc(id, {}, { xm: 0 });
      b.placer({ x: BORD + 0.6, y: 1.5, sens: -1, xm: 0 });
      b.jusqua(() => b.j.rebord, 60);
      assert.equal(b.compte('rebord'), 1);
      assert.ok(b.j.intangible, 'protégé en s’accrochant');
      b.jouer(null, 14);
      return b;
    };
    const monter = accroche();
    monter.jouer({ g: [-1, 0] }, 30);
    assert.ok(monter.j.sol && monter.j.y === 0);
    const attaque = accroche();
    attaque.appuyer('rond');
    attaque.jusqua(() => attaque.coup, 30);
    assert.equal(attaque.coup, nomDe(id, personnage(id).moveset.commandes.releve));
    const roulade = accroche();
    roulade.jouer({ b: ['r2'] }, 2);
    roulade.jusqua(() => roulade.j.roulade, 30);
    const saut = accroche();
    saut.appuyer('carre');
    assert.ok(!saut.j.rebord && saut.j.vy > 5);
    const lacher = accroche();
    lacher.jouer({ g: [0, -1] }, 2);
    assert.ok(!lacher.j.rebord);
    lacher.jouer(null, 20);
    assert.ok(!lacher.j.rebord && lacher.j.y < -2, 'on ne se raccroche pas aussitôt');
  });
}

for (const id of NOUVEAUX) {
  test(`${id} : chaque commande au sol donne le bon coup`, () => {
    for (const [nom, bouton, g, attendu, commande] of AU_SOL) {
      const b = banc(id, {}, { xm: 5 });
      b.jouer({ g }, bouton === 'rond' ? 10 : 2);
      b.appuyer(bouton, { g });
      assert.deepEqual(b.lances, [nomDe(id, attendu[id])], nom);
      if (commande) assert.ok(b.commandesVues.includes(commande), `${nom} : ${b.commandesVues}`);
    }
  });

  test(`${id} : attaque en course et smash, au stick droit comme avec ○`, () => {
    const course = banc(id, {}, { x: -6, xm: 7 });
    course.jouer({ g: [1, 0] }, 25);
    course.appuyer('rond', { g: [1, 0] });
    assert.deepEqual(course.lances, [nomDe(id, commandesDe(id).course)]);
    assert.ok(course.commandesVues.includes('DASH_ATTACK'));

    const { cote, haut, bas } = commandesDe(id).smash;
    for (const [d, coup, sens] of [[[1, 0], cote, 1], [[-1, 0], cote, -1], [[0, 1], haut, 1], [[0, -1], bas, 1]]) {
      const stick = banc(id, {}, { xm: 5 });
      stick.jouer({ d }, 2);
      assert.equal(stick.coup, nomDe(id, coup));
      assert.equal(stick.j.sens, sens);
      const bouton = banc(id, {}, { xm: 5 });
      bouton.jouer({ g: d }, 2);
      bouton.appuyer('rond', { g: d });
      assert.equal(bouton.coup, nomDe(id, coup), 'geste rapide + ○');
    }
  });

  test(`${id} : cinq attaques aériennes, orientées selon le regard`, () => {
    const cas = [[[0, 0], 'neutre', 'NEUTRAL_AIR'], [[1, 0], 'avant', 'FORWARD_AIR'], [[-1, 0], 'arriere', 'BACK_AIR'], [[0, 1], 'haut', 'UP_AIR'], [[0, -1], 'bas', 'DOWN_AIR']];
    for (const sens of [1, -1]) {
      for (const [[x, y], direction, commande] of cas) {
        const coup = commandesDe(id).air.rapide[direction];
        const b = banc(id).enLAir({ sens });
        b.jouer({ g: [x * sens, y] }, 3); // dériver en arrière ne retourne pas le personnage
        b.appuyer('rond', { g: [x * sens, y] });
        assert.equal(b.lances[0], nomDe(id, coup), `${coup}, regard ${sens}`);
        assert.ok(b.commandesVues.includes(commande), commande);
        const droit = banc(id).enLAir({ sens });
        if (x || y) {
          droit.jouer({ d: [x * sens, y] }, 2);
          assert.equal(droit.coup, nomDe(id, coup), 'stick droit');
        }
      }
    }
  });

  test(`${id} : saisie, coup en saisie et quatre projections`, () => {
    const { moveset } = personnage(id);
    const cas = { avant: [1, 0], arriere: [-1, 0], haut: [0, 1], bas: [0, -1] };
    for (const [nom, d] of Object.entries(cas)) {
      const b = banc(id, {}, { x: -0.5, xm: 0.4 });
      b.appuyer('l1');
      b.jusqua(() => b.j.tient !== null, 20);
      b.jouer(null, 6);
      b.appuyer('rond');
      b.jouer(null, 20);
      assert.ok(Math.abs(b.m.pourcentage - moveset.coupSaisie.degats) < 1e-9);
      assert.equal(b.j.tient, 1, 'le coup en saisie ne lâche pas');
      b.jouer({ d }, 2);
      assert.equal(b.j.tient, null);
      assert.ok(Math.abs(b.m.pourcentage - moveset.coupSaisie.degats - moveset.projections[nom].degats) < 1e-9, nom);
      b.jouer(null, 15);
      if (nom === 'avant') assert.ok(b.m.x > b.j.x);
      if (nom === 'arriere') assert.ok(b.m.x < b.j.x && b.j.sens === -1);
      if (nom === 'haut') assert.ok(b.m.y > 0.7 && Math.abs(b.m.vx) < 1);
      if (nom === 'bas') assert.ok(b.compte('coup') >= 2 && b.evenements.some((e) => e.plaquage));
    }
  });

  test(`${id} : aucun dégât hors de la phase active, et jamais deux fois par frappe`, () => {
    const { moveset } = personnage(id);
    for (const [cle, coup] of Object.entries(moveset.coups)) {
      if (coup.sansZone || coup.declenche || coup.fige) continue;
      for (const xm of [0.3, 0.6, 1, 1.4, 1.8]) {
        const b = banc(id, {}, { x: 0, xm: 6 });
        b.j.lancer(coup);
        const { action } = b.j;
        const frappes = new Set();
        for (let i = 0; i < dureeTotale(coup) + 20 && b.j.action === action; i += 1) {
          // Cible immobile, sans réaction, posée à distance constante.
          b.m.placer({ x: b.j.x + xm * b.j.sens, y: Math.max(0, b.j.y), sens: -1 });
          const actifs = zonesActives(b.j);
          const avant = b.m.pourcentage;
          const vus = b.jouer(null, 1);
          if (b.m.pourcentage === avant) continue;
          const t = action.image - coup.duree.preparation;
          assert.ok(t >= 0 && t < coup.duree.active, `${cle} touche à l'image ${action.image}`);
          assert.ok(actifs.length || zonesActives(b.j).length);
          assert.equal(vus.filter((e) => e.type === 'coup').length, 1, `${cle} : un seul impact par image`);
          frappes.add(action.image);
        }
        const maximum = coup.unique ? 1 : coup.frappes?.length ?? (coup.rehit ? Math.ceil(coup.duree.active / coup.rehit) * ((coup.boucle?.max ?? 0) + 1) : 1);
        assert.ok(frappes.size <= maximum, `${cle} : ${frappes.size} impacts pour ${maximum} frappes`);
      }
    }
  });

  test(`${id} : tous les nombres envoyés aux effets et aux sons sont utilisables`, () => {
    const { moveset } = personnage(id);
    const lancer = [...Object.values(moveset.coups), moveset.saisie, ...Object.values(moveset.projections)];
    for (const pct of [0, 150]) {
      for (const coup of lancer) {
        const b = banc(id, { adversaire: id }, { x: -0.5, xm: 0.5, pct });
        b.j.lancer(coup, coup === moveset.saisie ? { saisie: true } : {});
        b.jouer(null, 30);
        if (b.j.tient !== null) b.appuyer('rond');
        b.jouer({ d: [0, -1] }, 60);
        for (const e of b.evenements) {
          for (const [cle, valeur] of Object.entries(e)) if (typeof valeur === 'number') assert.ok(Number.isFinite(valeur), `${coup.nom}, ${e.type}.${cle}`);
          assert.ok(sonDe(e) === null || typeof sonDe(e) === 'string');
        }
      }
    }
  });

  // ---------- déplacements avancés ----------
  test(`${id} : marche, course, sprint et accroupi`, () => {
    const marche = banc(id, {}, { x: -6, xm: 7 });
    marche.jouer({ g: [0.6, 0] }, 40);
    assert.equal(marche.j.etat, 'marche');
    const course = banc(id, {}, { x: -6, xm: 7 });
    course.jouer({ g: [1, 0] }, 40);
    assert.equal(course.j.etat, 'course');
    assert.ok(course.j.vx > marche.j.vx * 1.4);
    const sprint = banc(id, {}, { x: -7, xm: 7 });
    sprint.jouer({ g: [1, 0] }, 4);
    sprint.jouer(null, 4);
    sprint.jouer({ g: [1, 0] }, 25);
    assert.equal(sprint.j.etat, 'sprint');
    assert.ok(sprint.j.vx > course.j.vx);
    // L3 : à peine enfoncé en courant, le sprint tient jusqu'au relâchement du stick.
    const l3 = banc(id, {}, { x: -7, xm: 7 });
    l3.jouer({ g: [1, 0] }, 12);
    assert.equal(l3.j.sprint, 0);
    l3.jouer({ g: [0.7, 0.2], b: ['l3'] }, 2);
    l3.jouer({ g: [1, 0] }, 15);
    assert.equal(l3.j.etat, 'sprint');
    assert.equal(l3.j.vx, sprint.j.vx);
    l3.jouer(null, 30);
    assert.deepEqual([l3.j.sprint, l3.j.vx], [0, 0]);
    l3.jouer({ b: ['l3'] }, 10);
    assert.equal(l3.j.vx, 0, 'L3 sans direction ne fait rien');
    l3.jouer({ g: [-1, 0], b: ['l3'] }, 10);
    assert.equal(l3.j.sprint, -1, 'L3 tenu : le sprint part avec le stick');
    const bas = banc(id, {}, { xm: 7 });
    bas.jouer({ g: [0, -1] }, 10);
    assert.equal(bas.j.etat, 'accroupi');
    assert.ok(bas.j.hauteur < 1.3, 'accroupi, on offre une cible plus petite');
    bas.jouer(null, 3);
    assert.equal(bas.j.etat, 'repos');
  });

  test(`${id} : chute rapide`, () => {
    const chute = banc(id).enLAir({ y: 9, vy: -1 });
    chute.jouer({ g: [0, -1] }, 3);
    assert.ok(chute.j.vy < -20 && chute.j.chuteRapide);
  });

  test(`${id} : projeté fort, on culbute, on tombe et on se relève`, () => {
    const smash = personnage('stickman').moveset.coups.smashCote;
    const tomber = (entree) => {
      const b = banc(id, {}, { x: -2.3, xm: 7 });
      b.j.pourcentage = 45;
      b.j.subirCoup({ ...smash, ejection: { ...smash.ejection, angle: 60 } }, 1, 1);
      b.jusqua(() => b.j.etat === 'culbute', 60);
      b.jusqua(() => b.j.sol, 200, entree);
      return b;
    };
    const couche = tomber();
    assert.equal(couche.j.etat, 'aterre');
    assert.ok(couche.j.hauteur < 1);
    couche.jouer(null, 20);
    couche.appuyer('rond');
    assert.equal(couche.coup, nomDe(id, personnage(id).moveset.commandes.releve));
    const roule = tomber();
    roule.jouer(null, 20);
    roule.jouer({ g: [-1, 0] }, 2);
    assert.ok(roule.j.roulade);
    const debout = tomber();
    debout.jouer(null, 20);
    debout.jouer({ g: [0, 1] }, 2);
    assert.ok(debout.j.intangible && !debout.j.aTerre);

    // Bouclier pressé juste avant le sol : réception réussie.
    const reception = banc(id, {}, { x: -2.3, xm: 7 });
    reception.j.pourcentage = 45;
    reception.j.subirCoup({ ...smash, ejection: { ...smash.ejection, angle: 60 } }, 1, 1);
    reception.j.utilises.add('esquive'); // l'esquive aérienne est déjà dépensée
    reception.jusqua(() => reception.j.vy < 0 && reception.j.y < 0.9, 200);
    reception.jouer({ b: ['r2'] }, 10);
    assert.ok(reception.j.sol && !reception.j.aTerre, 'on reste debout');
    // Un simple coup de stick en l'air suffit aussi à se reprendre.
    const repris = banc(id, {}, { x: -2.3, xm: 7 });
    repris.j.subirCoup({ ...smash, ejection: { ...smash.ejection, angle: 70 } }, 1, 1);
    repris.j.culbute = true;
    repris.jusqua(() => repris.j.etourdissement === 0, 100);
    repris.jouer({ g: [1, 0] }, 2);
    assert.notEqual(repris.j.etat, 'culbute');
  });

  test(`${id} : capacités annoncées et liste des coups`, () => {
    const fiche = personnage(id);
    const capacites = capacitesDe(fiche.moveset);
    for (const c of capacites) assert.ok(PAR_ID[c], c);
    assert.equal(new Set(capacites).size, capacites.length);
    const disponibles = CATALOGUE.filter((c) => c.etat === 'OK' || capacites.includes(c.id));
    assert.ok(disponibles.length >= 55, `${disponibles.length} commandes complètes`);
    const sections = listeDesCoups(fiche, reglagesParDefaut().manette);
    assert.deepEqual(sections.map((s) => s.titre.split(',')[0]), ['Au sol', 'En l’air', 'Smash', 'Attaques spéciales', 'Prises']);
    for (const l of sections.flatMap((s) => s.lignes)) {
      assert.ok(l.commande && l.nom, JSON.stringify(l));
      assert.doesNotMatch(`${l.commande}${l.nom}${l.degats}`, /undefined|NaN|object/);
    }
  });
}

test('Stick Man garde ses règles d’origine : il n’y ajoute que l’esquive, le rebord et le petit saut', () => {
  const { moveset } = personnage('stickman');
  assert.deepEqual(moveset.mecaniques, { esquives: true, rebord: true, petitSaut: true });
  assert.equal(moveset.effets, undefined);
  assert.deepEqual(capacitesDe(moveset).filter((id) => !/SPECIAL|FINAL_SMASH|DODGE|LEDGE|SHORT_HOP/.test(id)), []);
  const b = banc('stickman', { adversaire: 'boxeur' });
  b.appuyer('rond');
  b.jouer(null, 20);
  assert.ok(b.coups().length && b.coups().every((e) => e.simple));
  assert.equal(b.compte('geste'), 0);
  b.jouer({ g: [0, -1] }, 10);
  assert.notEqual(b.j.etat, 'accroupi');
  b.enLAir({ y: 9, vy: -1 });
  b.jouer({ g: [0, -1] }, 3);
  assert.ok(!b.j.chuteRapide);
});

test('contrôle en l’air : demi-tour, arrêt et relance rapides, mais un coup emporte toujours', () => {
  for (const { id, nom, moveset } of PERSONNAGES) {
    const { vitesseCourse } = { ...PHYSIQUE, ...moveset.physique };
    const images = (vx, stick, fini, avant = () => {}) => {
      const b = banc(id).enLAir({ y: 8 });
      b.j.vx = vx;
      avant(b.j);
      return b.jusqua(() => fini(b.j), 60, { g: [stick, 0] });
    };
    assert.ok(images(vitesseCourse, -1, (j) => j.vx < -vitesseCourse * 0.9) <= 17, `${nom} : demi-tour`);
    assert.ok(images(vitesseCourse, 0, (j) => Math.abs(j.vx) < 0.1) <= 24, `${nom} : arrêt`);
    assert.ok(images(0, 1, (j) => j.vx > vitesseCourse * 0.9) <= 9, `${nom} : relance`);
    // Éjecté à 24 m/s, il faut lutter longtemps avant de reprendre le contrôle.
    assert.ok(images(24, -1, (j) => j.vx < vitesseCourse, (j) => { j.projete = true; }) >= 20, `${nom} : éjection`);
  }
});

test('le choix des personnages est mémorisé, une valeur inconnue ne bloque rien', () => {
  const memoire = new Map();
  const stockage = { getItem: (c) => memoire.get(c) ?? null, setItem: (c, v) => memoire.set(c, v) };
  const reglages = reglagesParDefaut();
  reglages.personnages = { joueur: 'epeiste', adversaire: 'boxeur' };
  sauverReglages(reglages, stockage);
  assert.deepEqual(chargerReglages(stockage).personnages, { joueur: 'epeiste', adversaire: 'boxeur' });
  assert.equal(personnage(chargerReglages({ getItem: () => '{"personnages":{"joueur":"disparu"}}' }).personnages.joueur).id, 'stickman');
});

test('un coup qui abîme s\'entend : l\'étoffe craque, la tôle plie', () => {
  const entendus = (matiere) => {
    const sons = new Sons({ sons: 1 });
    const noms = [];
    sons.jouer = (nom) => { if (nom) noms.push(nom); };
    sons.evenement({ type: 'coup', niveau: 'moyen', x: 0 }, 0, matiere);
    return noms;
  };
  assert.deepEqual(entendus('tissu'), ['moyen', 'dechire']);
  assert.deepEqual(entendus('metal'), ['moyen', 'tole']);
  assert.deepEqual(entendus('sang'), ['moyen']);
  assert.deepEqual(entendus(null), ['moyen']);
});

test('chaque évènement sonore a son bruit', () => {
  assert.equal(sonDe({ type: 'coup', niveau: 'pointe' }), 'pointe');
  assert.equal(sonDe({ type: 'coup' }), 'moyen');
  assert.equal(sonDe({ type: 'geste', lame: true }), 'lame');
  assert.equal(sonDe({ type: 'bouclier', perce: true }), 'perce');
  assert.equal(sonDe({ type: 'ko' }), 'ejection');
  assert.equal(sonDe({ type: 'inconnu' }), null);
  assert.equal(sonDe({ type: 'tir', grand: true }), 'tir');
  assert.equal(sonDe({ type: 'tir', genre: 'foudre' }), 'microTirFoudre', 'une impulsion électrique ne sonne pas comme un trou noir');
  assert.equal(sonDe({ type: 'capture', genre: 'foudre' }), 'captureFoudre');
});
