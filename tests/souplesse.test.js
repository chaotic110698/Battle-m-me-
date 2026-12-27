// Le poids du corps : chutes, réceptions et relevés, tels que le jeu les affiche.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIMATIONS } from '../src/data/animations.js';
import { ARENES } from '../src/data/arena.js';
import { PERSONNAGES } from '../src/data/personnages.js';
import { OS } from '../src/data/squelette.js';
import { poseDe } from '../src/render/mouvement.js';
import { Souplesse } from '../src/render/souplesse.js';
import { intentionsVides } from '../src/sim/intentions.js';
import { EPEE } from '../src/sim/lame.js';
import { Monde } from '../src/sim/monde.js';

const RAD = Math.PI / 180;
const PLATE = ARENES.find((a) => a.id === 'plate');
const COUPS = {
  tete: [14, 52, 1.5], ventre: [21, 40, 1.0], uppercut: [17, 84, 1.55], jambes: [9, 70, 0.3],
  auRas: [18, 20, 1.4], piquant: [12, -60, 1.5], leger: [4, 40, 1.45],
};

// Un combattant seul et son corps affiché. `rythme` : images affichées par image de jeu.
function scene(perso, rythme = 1) {
  const { moveset } = perso;
  const monde = new Monde(PLATE, [{ nom: 'A', moveset }, { nom: 'B', moveset }]);
  const [c, autre] = monde.combattants;
  c.placer({ x: 0, y: 0, sens: 1 });
  autre.placer({ x: 14, y: 0, sens: -1 });
  const animations = moveset.animations ?? ANIMATIONS;
  const corps = new Souplesse({ arme: perso.id === 'epeiste' });
  const s = { c, corps, heurts: 0, p: null, images: [] };
  let coup = null;
  s.jouer = (images, champs = () => ({})) => {
    for (let i = 0; i < images; i += 1) {
      monde.avancer([{ ...intentionsVides(), ...champs(i) }]);
      const n = rythme >= 1 ? rythme : i % Math.round(1 / rythme) === 0 ? 1 : 0;
      for (let k = 0; k < n; k += 1) {
        const h = c.arretImpact > 0 ? 0 : 1 / 60 / rythme;
        s.p = corps.poser(c, poseDe(c), { animations, coup, frappe: false, nette: false, raideur: 22, h });
        coup = null;
        if (corps.heurt) s.heurts += 1;
        s.images.push({ etat: c.etat, y: c.y, sol: Boolean(c.sol), p: s.p, lame: corps.lame });
      }
    }
    return s;
  };
  s.frapper = (nom) => {
    const [base, angle, haut] = COUPS[nom];
    c.subirCoup({ degats: 6, ejection: { angle, base, croissance: 0 } }, -1);
    c.arretImpact = 5;
    coup = { x: 0.3, y: c.y + haut };
    return s;
  };
  s.jouer(10);
  s.images.length = 0;
  return s;
}

// Hauteur de chaque point du corps au-dessus de ses pieds.
function hauteurs(p) {
  const angle = p.bascule;
  const bassin = OS.bassin + p.hauteur + p.bassin * Math.cos(angle * RAD) - p.avance * Math.sin(angle * RAD);
  const epaule = bassin + OS.dos * Math.cos((angle + 0.45 * p.buste) * RAD) + OS.epaule * Math.cos((angle + p.buste) * RAD);
  const h = { bassin, epaule, tete: epaule + 0.24 * Math.cos((angle + p.buste + p.tete) * RAD) };
  for (const k of ['G', 'D']) {
    const bras = p[`epaule${k}`] - angle - p.buste;
    const cuisse = p[`hanche${k}`] - angle;
    h[`coude${k}`] = epaule - OS.bras * Math.cos(bras * RAD);
    h[`main${k}`] = h[`coude${k}`] - OS.avantBras * Math.cos((bras + p[`coude${k}`]) * RAD);
    h[`genou${k}`] = bassin - OS.cuisse * Math.cos(cuisse * RAD);
    h[`pied${k}`] = h[`genou${k}`] - OS.tibia * Math.cos((cuisse - p[`genou${k}`]) * RAD);
  }
  h.pointe = h.mainD - EPEE.longueur * Math.cos((p.epauleD - angle - p.buste + p.coudeD + p.poignet) * RAD);
  return h;
}

const ecartALaGarde = (perso, p) => {
  const debout = (perso.moveset.animations ?? ANIMATIONS).repos.poses;
  return Math.max(...['buste', 'epauleG', 'coudeG', 'hancheG', 'genouG', 'hancheD', 'genouD', 'bascule'].map((cle) => {
    const [a, b] = debout.map((pose) => pose[cle] ?? 0);
    return Math.max(Math.min(a, b) - p[cle], p[cle] - Math.max(a, b), 0);
  }));
};

for (const perso of PERSONNAGES) {
  test(`${perso.nom} : projeté, tombé puis relevé, le corps reste entier à toute cadence d'affichage`, () => {
    for (const rythme of [1 / 3, 1, 3]) {
      for (const nom of Object.keys(COUPS)) {
        const s = scene(perso, rythme).frapper(nom).jouer(260);
        for (const { p } of s.images) for (const [cle, valeur] of Object.entries(p)) assert.ok(Number.isFinite(valeur), `${nom} : ${cle}`);
        assert.equal(s.c.etat, 'repos', nom);
        assert.ok(ecartALaGarde(perso, s.p) < 4, `${nom}, cadence ${rythme} : revenu en garde (écart ${ecartALaGarde(perso, s.p).toFixed(1)}°)`);
      }
    }
  });

  test(`${perso.nom} : aucun membre ne s'enfonce dans le sol, couché ou en se recevant`, () => {
    for (const nom of Object.keys(COUPS)) {
      const s = scene(perso).frapper(nom).jouer(200);
      s.images.forEach(({ etat, sol, p, lame }, i) => {
        if (!sol) return;
        const { pointe, ...h } = hauteurs(p);
        for (const [point, y] of Object.entries(h)) assert.ok(y > -0.13, `${nom}, image ${i} (${etat}) : ${point} à ${y.toFixed(2)} m`);
        // La lame couchée de côté descend moins bas que dans le plan du jeu.
        const bas = h.mainD - (h.mainD - pointe) * Math.cos(lame);
        if (perso.id === 'epeiste') assert.ok(bas > -0.13, `${nom}, image ${i} (${etat}) : pointe de l'épée à ${bas.toFixed(2)} m`);
      });
    }
  });
}

const [boxeur] = PERSONNAGES.filter((p) => p.id === 'boxeur');

test('Un corps qui tombe finit à plat, et son choc ne s\'entend pas en rafale', () => {
  for (const nom of ['tete', 'ventre', 'uppercut', 'auRas']) {
    const s = scene(boxeur).frapper(nom);
    for (let i = 0; i < 140 && s.c.etat !== 'aterre'; i += 1) s.jouer(1);
    assert.equal(s.c.etat, 'aterre', nom);
    s.jouer(26);
    assert.ok(Math.abs(Math.cos(s.p.bascule * RAD)) < 0.35, `${nom} : tronc couché (${s.p.bascule.toFixed(0)}°)`);
    assert.ok(hauteurs(s.p).tete < 0.5, `${nom} : tête près du sol`);
    assert.ok(s.heurts >= 1 && s.heurts <= 2, `${nom} : ${s.heurts} chocs`);
  }
});

test('Le corps se plie là où il est touché', () => {
  const apres = (nom) => scene(boxeur).frapper(nom).jouer(1).p;
  const [tete, ventre, jambes] = [apres('tete'), apres('ventre'), apres('jambes')];
  assert.ok(tete.buste < 0 && tete.tete < -10, 'touché à la tête, il part en arrière');
  assert.ok(ventre.buste > 25 && ventre.hancheG > 40, 'touché au ventre, il se plie en deux');
  assert.ok(jambes.hancheD < -20 && jambes.buste > 10, 'fauché, ses jambes partent derrière lui');
});

test('Plus il tombe de haut, plus il plie en se recevant, sans dégât ni temps perdu', () => {
  const tomber = (perso, y) => {
    const s = scene(perso);
    s.c.placer({ x: 0, y, sens: 1 });
    s.jouer(200, () => ({}));
    return { s, bas: Math.min(...s.images.filter((i) => i.sol).map((i) => hauteurs(i.p).bassin)) };
  };
  for (const perso of PERSONNAGES) {
    const [petit, moyen, grand] = [0.8, 3.2, 7].map((y) => tomber(perso, y));
    assert.ok(petit.bas > moyen.bas + 0.03 && moyen.bas > grand.bas + 0.1, `${perso.nom} : ${petit.bas.toFixed(2)} > ${moyen.bas.toFixed(2)} > ${grand.bas.toFixed(2)}`);
    assert.equal(grand.s.c.pourcentage, 0);
  }
  // On peut agir dès que les pieds touchent le sol : l'attitude ne retient jamais le joueur.
  const s = scene(boxeur);
  s.c.placer({ x: 0, y: 7, sens: 1 });
  for (let i = 0; i < 120 && !s.c.sol; i += 1) s.jouer(1);
  s.jouer(1, () => ({ rapide: true }));
  assert.equal(s.c.etat, 'attaque');
});
