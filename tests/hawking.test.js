import { test } from 'node:test';
import assert from 'node:assert/strict';
import { personnage } from '../src/data/personnages.js';
import { CAPTIVITE, CHARGE } from '../src/data/config.js';
import { BRAS_ROBOT, PORTEE_ROBOT, distanceEpaule } from '../src/data/fauteuil.js';
import { zonesActives } from '../src/sim/combat.js';
import { placeDuTir } from '../src/sim/projectiles.js';
import { banc } from './banc.js';

const { moveset } = personnage('hawking');
const { coups, animations } = moveset;
const nom = (id) => coups[id].nom;
const proche = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, message ?? `${a} au lieu de ${b}`);
const tirsDe = (b) => b.monde.projectiles;

// Garde △ pendant `images` images au plus (chargé à fond, le trou noir part tout seul) et s'arrête quand il part.
const PLEIN = 200;
function lancerTrou(images, position, options) {
  const b = banc('hawking', options, { x: -3, xm: 3, ...position });
  for (let i = 0; i < images && !tirsDe(b).length; i += 1) b.jouer({ b: ['triangle'] });
  b.jusqua(() => tirsDe(b).length > 0, 30);
  return b;
}

test('chaque pince reste à la portée de son bras, dans toutes les poses', () => {
  const visiter = (objet, chemin) => {
    if (!objet || typeof objet !== 'object') return;
    if ('gx' in objet) {
      const souleve = objet.lie ? 0 : objet.hauteur ?? 0;
      for (const c of ['g', 'd']) {
        const loin = distanceEpaule(objet[`${c}x`], objet[`${c}y`] - souleve, objet[`${c}z`]);
        assert.ok(loin <= PORTEE_ROBOT && loin > 0.2, `${chemin}, pince ${c} : ${loin.toFixed(2)} m`);
      }
    } else for (const [cle, valeur] of Object.entries(objet)) visiter(valeur, `${chemin}/${cle}`);
  };
  for (const [id, animation] of Object.entries(animations)) if (JSON.stringify(animation).includes('"gx"')) visiter(animation, id);
  assert.ok(BRAS_ROBOT.rallonge > 0.5, 'bras télescopiques');
});

test('□ □ □ : une pince, l’autre, puis les deux', () => {
  const b = banc('hawking');
  for (let i = 0; i < 3; i += 1) { b.appuyer('carre'); b.jouer(null, 8); }
  b.jouer(null, 40);
  assert.deepEqual(b.lances, ['bras1', 'bras2', 'etau'].map(nom));
  proche(b.m.pourcentage, coups.bras1.degats + coups.bras2.degats + coups.etau.degats);
});

test('côté + □ : le bras s’allonge et touche bien plus loin que □', () => {
  const portee = (id) => {
    let loin = 0;
    for (let xm = 0.6; xm < 4; xm += 0.05) {
      const b = banc('hawking', {}, { x: 0, xm });
      b.j.lancer(coups[id]);
      b.jouer(null, 20);
      if (b.coups().length) loin = xm;
    }
    return loin;
  };
  assert.ok(portee('allonge1') > portee('bras1') + 0.6, `${portee('allonge1')} m contre ${portee('bras1')} m`);
  const b = banc('hawking', {}, { x: 0, xm: 2.2 });
  b.jouer({ g: [0.5, 0] }, 2);
  b.appuyer('carre', { g: [0.5, 0] });
  b.jouer(null, 12);
  b.appuyer('carre');
  b.jouer(null, 40);
  assert.deepEqual(b.lances, ['allonge1', 'allonge2'].map(nom));
  assert.equal(b.coups().length, 2, 'le second suit le premier');
});

test('bas + □ : une flamme de chaque côté, qui brûle en plusieurs fois', () => {
  for (const xm of [0.9, -0.9]) {
    const b = banc('hawking', {}, { x: 0, xm });
    b.jouer({ g: [0, -0.5] }, 3);
    b.appuyer('carre', { g: [0, -0.5] });
    b.jouer(null, 40);
    assert.deepEqual(b.lances, [nom('decollage')]);
    assert.equal(b.coups().length, 4);
    assert.equal(Math.sign(b.m.vx || b.m.x - xm), Math.sign(xm), 'repoussé loin de lui');
  }
});

test('haut + □ : les bras partent des deux côtés et se rejoignent au-dessus de lui', () => {
  const b = banc('hawking', {}, { x: 0, xm: 5 });
  b.jouer({ g: [0, 0.5] }, 3);
  b.jouer({ b: ['carre'], g: [0, 0.5] }, 1);
  b.jusqua(() => zonesActives(b.j).length, 12);
  const debut = zonesActives(b.j).map((z) => z.x);
  assert.ok(debut[0] * debut[1] < 0 && Math.abs(debut[0]) > 0.8, 'un de chaque côté');
  let fin;
  b.jusqua(() => { const z = zonesActives(b.j); if (z.length) fin = z; return !z.length; }, 20);
  assert.ok(Math.abs(fin[0].x - fin[1].x) < 0.5 && fin[0].y > 2.2, 'réunis en haut');
  const touche = banc('hawking', {}, { x: 0, xm: 0.1, ym: 2.2 });
  touche.j.lancer(coups.crunch);
  touche.jouer(null, 20);
  assert.equal(touche.coups().length, 1);
  assert.ok(touche.coups()[0].angle > 1.2, 'projeté vers le haut');
});

test('△ : le trou noir grossit avec la charge, va plus loin et fait plus mal', () => {
  const [court, long] = [2, PLEIN].map((images) => {
    const b = lancerTrou(images, { x: -12, xm: 14 });
    const [p] = tirsDe(b);
    const { rayon, x } = p;
    let loin = 0;
    while (tirsDe(b).length) { loin = Math.abs(p.x - x); b.jouer(null); }
    return { rayon, loin, degats: p.attaque.degats };
  });
  const { tir } = coups.trouNoir;
  proche(court.rayon, tir.rayon[0]);
  proche(long.rayon, tir.rayon[1]);
  assert.ok(Math.abs(court.loin - tir.portee[0]) < 0.4 && Math.abs(long.loin - tir.portee[1]) < 0.4, `${court.loin} puis ${long.loin} m`);
  proche(court.degats, tir.degats[0]);
  proche(long.degats, tir.degats[1]);
});

test('△ : touché, l’adversaire est immobilisé au centre, puis le trou noir s’évapore', () => {
  for (const images of [2, PLEIN]) {
    const b = lancerTrou(images, { x: 0, xm: 3 });
    b.jusqua(() => b.m.captif, 60);
    const [p] = tirsDe(b);
    assert.equal(p.captif, b.m.id);
    assert.equal(b.compte('capture'), 1);
    const attendu = p.attaque.immobilise;
    let duree = 0;
    while (b.m.captif) {
      b.jouer(null, 1, { ...intentions(), rapide: true, saut: true }); // il a beau appuyer sur tout
      duree += 1;
      assert.ok(duree < 100);
    }
    assert.ok(Math.abs(duree - attendu) <= 2, `${duree} images au lieu de ${attendu}`);
    assert.equal(tirsDe(b).length, 0, 'évaporé');
    assert.ok(b.m.etourdissement > 0, 'projeté en sortant');
    const [sans, plein] = coups.trouNoir.tir.degats;
    const total = images === PLEIN ? plein : sans;
    assert.ok(Math.abs(b.m.pourcentage - total) < total * 0.12, `${b.m.pourcentage} % au lieu de ${total}`);
  }
});

const intentions = () => ({ axeX: 0, axeY: 0, versX: 0, versY: 0 });

test('△ : retenu au centre du trou noir, jamais dans le sol ; Hawking, lui, reste libre', () => {
  const b = lancerTrou(PLEIN, { x: 0, xm: 4 });
  b.jusqua(() => b.m.captif, 60);
  const [p] = tirsDe(b);
  b.jouer({ g: [1, 0] }, 32);
  assert.ok(b.j.x > 1, 'il peut s’approcher');
  assert.ok(Math.abs(b.m.x - p.x) < 0.1 && Math.abs(b.m.y + 0.9 - p.y) < 0.12 && b.m.y >= 0);
});

test('△ : se débattre abrège l’attente ; un autre coup en sort ; et on ne peut pas être repris aussitôt', () => {
  const duree = (secouer) => {
    const b = lancerTrou(PLEIN, { x: 0, xm: 3 });
    b.jusqua(() => b.m.captif, 60);
    let n = 0;
    while (b.m.captif) { b.jouer(null, 1, secouer ? { ...intentions(), axeX: Math.floor(n / 3) % 2 ? 1 : -1 } : undefined); n += 1; }
    return n;
  };
  assert.ok(duree(true) < duree(false) * 0.7, 'plus court en se débattant');

  const b = lancerTrou(PLEIN, { x: 0, xm: 1.6 });
  b.jusqua(() => b.m.captif, 60);
  b.j.lancer(coups.bras1);
  b.jusqua(() => !b.m.captif, 20);
  b.jouer(null, 2);
  assert.equal(tirsDe(b).length, 0, 'le trou noir s’évapore sans sa victime');
  assert.ok(b.m.repit > CAPTIVITE.repit - 10);

  // Un second trou noir, tout de suite après : il frappe, il ne retient pas.
  b.j.placer({ x: 0, y: 0, sens: 1 });
  b.m.placer({ x: 2, y: 0, sens: -1 });
  b.m.repit = 60;
  b.j.lancer(coups.trouNoir, { bouton: 'speciale' });
  const avant = b.compte('capture');
  b.jouer(null, 50);
  assert.equal(b.compte('capture'), avant);
  assert.ok(b.m.pourcentage > 0);
});

test('△ : le bouclier l’arrête, l’esquive le laisse passer', () => {
  const garde = lancerTrou(2, { x: 0, xm: 2.5 });
  garde.jouer(null, 40, { ...intentions(), bouclier: true });
  assert.equal(garde.compte('capture'), 0);
  assert.equal(garde.m.bouclier, 2, 'un point de bouclier');
  assert.equal(garde.compte('bouclier'), 1);
  const charge = lancerTrou(PLEIN, { x: 0, xm: 2.5 });
  charge.jouer(null, 40, { ...intentions(), bouclier: true });
  assert.equal(charge.m.bouclier, 1, 'deux points s’il est bien chargé');

  const esquive = lancerTrou(2, { x: 0, xm: 2 });
  esquive.m.invincibilite = 60;
  esquive.jouer(null, 60);
  assert.equal(esquive.m.pourcentage, 0);
});

test('△ + côté : une rafale de petits trous noirs qui explosent au contact, tant qu’on garde △', () => {
  const b = banc('hawking', {}, { x: 0, xm: 4 });
  b.jouer({ b: ['triangle'], g: [1, 0] }, 60);
  const tirs = b.compte('tir');
  assert.ok(tirs >= 6, `${tirs} tirs en une seconde`);
  assert.ok(b.coups((e) => e.eclat).length >= 4, 'de petites explosions');
  b.jouer(null, 1);
  const lances = b.compte('tir');
  b.jouer(null, 60);
  assert.ok(b.compte('tir') <= lances + 1, 'relâcher suffit à s’arrêter');
  assert.equal(b.compte('capture'), 0, 'trop petits pour retenir');
  // Sans fin, même si on ne lâche jamais.
  const long = banc('hawking', {}, { x: 0, xm: 16 });
  long.jouer({ b: ['triangle'], g: [1, 0] }, 125);
  assert.equal(long.compte('tir'), coups.rafale.boucle.max + 1);
  assert.equal(long.m.pourcentage, 0, 'portée limitée');
});

test('△ + côté : la rafale use le bouclier une seule fois, et n’enferme pas', () => {
  const b = banc('hawking', {}, { x: 0, xm: 3 });
  for (let i = 0; i < 90; i += 1) b.jouer({ b: ['triangle'], g: [1, 0] }, 1, { ...intentions(), bouclier: true });
  assert.equal(b.m.bouclier, 2);
  const libre = banc('hawking', {}, { x: 0, xm: 3 });
  libre.jouer({ b: ['triangle'], g: [1, 0] }, 30);
  libre.jusqua(() => libre.m.etourdissement > 0, 30, { b: ['triangle'], g: [1, 0] });
  libre.jusqua(() => libre.m.etourdissement === 0 && libre.m.arretImpact === 0, 12, { b: ['triangle'], g: [1, 0] });
});

test('△ + bas : les coups disparaissent, sans dégâts et sans rien renvoyer', () => {
  const smash = personnage('stickman').moveset.coups.smashCote;
  const b = banc('hawking', {}, { x: 0, xm: 1.4 });
  b.jouer({ b: ['triangle'], g: [0, -1] }, 8);
  b.m.lancer(smash);
  b.jouer({ b: ['triangle'], g: [0, -1] }, 40);
  assert.equal(b.compte('absorption'), 1);
  assert.equal(b.j.pourcentage, 0);
  assert.equal(b.m.pourcentage, 0, 'rien n’est renvoyé');
  assert.equal(b.coup, nom('horizon'), 'il garde le trou noir ouvert');
  b.jouer(null, 40);
  assert.equal(b.coup, null);
  // Ouvert deux fois plus tard, il est trop tard ; et il ne tient pas éternellement.
  const fin = banc('hawking', {}, { x: 0, xm: 5 });
  fin.jouer({ b: ['triangle'], g: [0, -1] }, coups.horizon.tient + 40);
  assert.equal(fin.coup, null);
  // Une saisie passe outre.
  const saisi = banc('hawking', {}, { x: 0, xm: 0.9 });
  saisi.jouer({ b: ['triangle'], g: [0, -1] }, 8);
  saisi.m.lancer(saisi.m.moveset.saisie, { saisie: true });
  saisi.jouer({ b: ['triangle'], g: [0, -1] }, 20);
  assert.equal(saisi.j.tenuPar, saisi.m.id);
});

test('△ + bas avale aussi les trous noirs d’un autre Hawking ; entre eux, le plus gros l’emporte', () => {
  const b = banc('hawking', { adversaire: 'hawking' }, { x: 0, xm: 4 });
  b.m.lancer(coups.trouNoir, { bouton: 'speciale' });
  b.jouer({ b: ['triangle'], g: [0, -1] }, 60);
  assert.equal(b.compte('absorption'), 1);
  assert.equal(b.j.pourcentage, 0);

  const duel = banc('hawking', { adversaire: 'hawking' }, { x: -4, xm: 4 });
  duel.j.lancer(coups.trouNoir, { bouton: 'speciale', charge: CHARGE.max });
  duel.m.lancer(coups.trouNoir, { bouton: 'speciale' });
  duel.jouer(null, 90);
  assert.equal(duel.j.pourcentage, 0, 'le petit est avalé');
  assert.ok(duel.m.pourcentage > 0, 'le gros continue');
  const egal = banc('hawking', { adversaire: 'hawking' }, { x: -2, xm: 2 });
  egal.j.lancer(coups.trouNoir, { bouton: 'speciale' });
  egal.m.lancer(coups.trouNoir, { bouton: 'speciale' });
  egal.jouer(null, 90);
  assert.deepEqual([egal.j.pourcentage, egal.m.pourcentage], [0, 0], 'ils s’annulent');
});

test('△ + haut : le propulseur l’emporte et frappe ce qui est au-dessus de lui', () => {
  const b = banc('hawking', {}, { x: 0, xm: 0.2, ym: 2.6 });
  b.jouer({ b: ['triangle'], g: [0, 1] }, 3);
  let haut = 0;
  for (let i = 0; i < 60; i += 1) { b.jouer(null); haut = Math.max(haut, b.j.y); }
  assert.deepEqual(b.lances, [nom('propulsion')]);
  assert.ok(haut > 4 && haut < 5.5, `monté de ${haut.toFixed(1)} m`);
  assert.ok(b.coups().length >= 3 && b.m.pourcentage > 6, 'plusieurs coups');
  assert.ok(b.m.y > 3, 'emporté vers le haut');
});

test('Smash Final : l’étoile s’effondre, tout y tombe, puis elle s’évapore d’un coup', () => {
  const b = banc('hawking', {}, { x: 0, xm: 9 });
  b.j.smashFinal = true;
  b.appuyer('triangle');
  assert.deepEqual(b.lances, [nom('singularite')]);
  b.jusqua(() => tirsDe(b).length, 60);
  const x = b.m.x;
  b.jouer(null, 40);
  assert.ok(b.m.x < x - 2 || b.m.captif, 'aspiré vers le trou noir');
  b.jusqua(() => b.compte('evaporation'), 150);
  b.jouer(null, 2);
  assert.equal(tirsDe(b).length, 0);
  assert.ok(b.m.pourcentage > 30 && b.m.pourcentage < 55, `${b.m.pourcentage} %`);
  assert.ok(b.m.etourdissement > 20, 'projeté très fort');
});

test('assis, il est plus bas que les autres : un coup de pied à hauteur de tête passe au-dessus', () => {
  const b = banc('hawking', { adversaire: 'boxeur' });
  assert.ok(b.j.hauteur < b.m.hauteur - 0.3);
  b.jouer({ g: [0, -1] }, 6);
  assert.ok(b.j.hauteur < 1.2, 'siège baissé');
});

test('un double du combattant (pour le bot) ne lance rien dans le vrai combat', () => {
  const b = banc('hawking', {}, { x: 0, xm: 5 });
  b.j.lancer(coups.trouNoir, { bouton: 'speciale' });
  const double = b.j.copie();
  for (let i = 0; i < 30; i += 1) double.avancer({ ...b.commandes.intentions() }, b.monde.arene, []);
  assert.equal(b.j.tirs.length, 0);
  assert.equal(tirsDe(b).length, 0);
});

test('un tir part de l’endroit où on le voit grossir', () => {
  const b = banc('hawking', {}, { x: 0, xm: 12 });
  b.jouer({ b: ['triangle'] }, 60);
  const { x, y, rayon } = placeDuTir(coups.trouNoir.tir, b.j.action.charge / CHARGE.max);
  const lieu = { x: b.j.x + x, y: b.j.y + y };
  b.jusqua(() => tirsDe(b).length, 10);
  const [p] = tirsDe(b);
  assert.ok(Math.hypot(p.x - lieu.x, p.y - lieu.y) < 0.02 && Math.abs(p.rayon - rayon) < 0.02);
});
