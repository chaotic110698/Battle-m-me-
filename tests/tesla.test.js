import { test } from 'node:test';
import assert from 'node:assert/strict';
import { personnage } from '../src/data/personnages.js';
import { CHARGE } from '../src/data/config.js';
import { zonesActives } from '../src/sim/combat.js';
import { palierDe, tirDe } from '../src/sim/moveset.js';
import { portion } from '../src/render/mouvement.js';
import { Pouvoir } from '../src/render/pouvoir.js';
import { banc } from './banc.js';

const { moveset } = personnage('tesla');
const { coups } = moveset;
const nom = (id) => coups[id].nom;
const proche = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, message ?? `${a} au lieu de ${b}`);
const tirsDe = (b) => b.monde.projectiles;
const PALIERS = coups.bobine.tir.paliers.map(({ des = 0 }) => des);

// Garde ✕ pendant `images` images, et s'arrête quand la sphère part.
function lancerSphere(images, position, options) {
  const b = banc('tesla', options, { x: -3, xm: 3, ...position });
  for (let i = 0; i < images && !tirsDe(b).length; i += 1) b.jouer({ b: ['croix'] });
  b.jusqua(() => tirsDe(b).length > 0, 30);
  return b;
}
// Images où garder ✕ pour atteindre exactement ce palier.
const jusquAuPalier = (n) => coups.bobine.duree.preparation + PALIERS[n] + 2;

test('○ ○ ○ : un poing, une petite décharge, puis une impulsion qui repousse', () => {
  const b = banc('tesla');
  for (let i = 0; i < 3; i += 1) { b.appuyer('rond'); b.jouer(null, 8); }
  b.jouer(null, 40);
  assert.deepEqual(b.lances, ['direct', 'decharge', 'impulsion'].map(nom));
  proche(b.m.pourcentage, coups.direct.degats + coups.decharge.degats + coups.impulsion.degats);
  assert.ok(b.m.x > 1.2, `repoussé jusqu’à ${b.m.x.toFixed(2)} m`);
});

test('côté + ○ : l’arc touche un peu plus loin qu’un coup, tout le long de l’éclair', () => {
  const portee = (id) => {
    let loin = 0;
    for (let xm = 0.6; xm < 4; xm += 0.05) {
      const b = banc('tesla', {}, { x: 0, xm });
      b.j.lancer(coups[id]);
      b.jouer(null, 20);
      if (b.coups().length) loin = xm;
    }
    return loin;
  };
  const arc = portee('arc');
  assert.ok(arc > portee('direct') + 0.6 && arc < 3.2, `${arc.toFixed(2)} m`);
  for (const xm of [0.75, 1.5, 2.3]) {
    const b = banc('tesla', {}, { x: 0, xm });
    b.jouer({ g: [0.5, 0] }, 1);
    b.appuyer('rond', { g: [0.5, 0] });
    b.jouer(null, 25);
    assert.deepEqual(b.lances, [nom('arc')]);
    assert.equal(b.coups().length, 1, `à ${xm} m`);
    assert.equal(b.coups()[0].foudre, 'arc', 'un éclair relie les deux combattants');
  }
});

test('un éclair est un trait : il suit le côté où l’on regarde', () => {
  for (const sens of [1, -1]) {
    const b = banc('tesla', {}, { x: 0, sens, xm: 6 });
    b.j.lancer(coups.arc);
    b.jusqua(() => b.j.action.image >= coups.arc.duree.preparation, 20);
    const [zone] = zonesActives(b.j);
    proche(zone.x, b.j.x + coups.arc.zone.x * sens);
    proche(zone.x2, b.j.x + coups.arc.zone.x2 * sens);
    proche(zone.y2, b.j.y + coups.arc.zone.y2);
  }
});

test('bas + ○ : l’impulsion court au ras du sol, des deux côtés', () => {
  for (const xm of [1.4, -1.4]) {
    const b = banc('tesla', {}, { x: 0, xm });
    b.jouer({ g: [0, -0.5] }, 3);
    b.appuyer('rond', { g: [0, -0.5] });
    b.jouer(null, 30);
    assert.deepEqual(b.lances, [nom('champ')]);
    assert.equal(b.coups().length, 1);
    assert.equal(Math.sign(b.m.x - xm), Math.sign(xm), 'repoussé loin de lui');
  }
  const haut = banc('tesla', {}, { x: 0, xm: 1.4, ym: 1.6 });
  haut.j.lancer(coups.champ);
  haut.jouer(null, 12);
  assert.equal(haut.coups().length, 0, 'sauter suffit à l’éviter');
});

test('haut + ○ : la décharge verticale touche au-dessus de lui, pas devant', () => {
  const b = banc('tesla', {}, { x: 0, xm: 0.1, ym: 2.6 });
  b.jouer({ g: [0, 0.5] }, 1);
  b.appuyer('rond', { g: [0, 0.5] });
  b.jouer(null, 20);
  assert.deepEqual(b.lances, [nom('verticale')]);
  assert.equal(b.coups().length, 1);
  assert.ok(b.m.vy > 0 || b.m.y > 2.6);
  const devant = banc('tesla', {}, { x: 0, xm: 1.3 });
  devant.j.lancer(coups.verticale);
  devant.jouer(null, 20);
  assert.equal(devant.coups().length, 0);
});

test('✕ seul : trois paliers de charge, trois sphères', () => {
  assert.deepEqual(PALIERS, [0, 32, 80]);
  const spheres = [0, 1, 2].map((n) => {
    const b = lancerSphere(n ? jusquAuPalier(n) : 3, { xm: 12 });
    const [p] = tirsDe(b);
    assert.equal(p.palier, n, `palier ${n + 1}`);
    assert.equal(b.compte('palier'), n, 'un signal par palier atteint');
    assert.equal(p.tir.genre, 'foudre');
    return { rayon: p.rayon, portee: p.portee, degats: p.attaque.degats, vitesse: Math.abs(p.vx) };
  });
  for (const cle of ['rayon', 'portee', 'degats']) assert.ok(spheres[0][cle] < spheres[1][cle] && spheres[1][cle] < spheres[2][cle], cle);
  assert.ok(spheres[0].vitesse > spheres[1].vitesse, 'la petite est la plus rapide');
});

test('entre deux paliers, attendre ne change rien à la sphère', () => {
  const { tir } = coups.bobine;
  for (let charge = 0; charge <= CHARGE.max; charge += 1) {
    const n = palierDe(tir, charge);
    assert.ok(charge >= PALIERS[n] && charge < (PALIERS[n + 1] ?? Infinity));
    assert.equal(tirDe(tir, charge).degats, tirDe(tir, PALIERS[n]).degats);
  }
});

test('chaque sphère inflige les dégâts de son palier et disparaît', () => {
  for (const n of [0, 1, 2]) {
    const b = lancerSphere(n ? jusquAuPalier(n) : 3, { x: -2, xm: 2 });
    b.jusqua(() => !tirsDe(b).length, 120);
    b.jouer(null, 2);
    assert.ok(Math.abs(b.m.pourcentage - tirDe(coups.bobine.tir, PALIERS[n]).degats) < 0.8, `palier ${n + 1} : ${b.m.pourcentage.toFixed(1)} %`);
  }
});

test('la plus grosse électrocute un instant, là où elle touche', () => {
  const b = lancerSphere(jusquAuPalier(2), { x: -2, xm: 2 });
  b.jusqua(() => b.m.captif, 120);
  assert.equal(b.m.captif.genre, 'foudre');
  const { x } = b.m;
  const duree = b.jusqua(() => !b.m.captif, 60);
  assert.ok(duree >= 20 && duree <= 34, `${duree} images`);
  assert.ok(Math.abs(b.m.x - x) < 0.6, 'la victime n’est pas attirée');
  // Les deux autres ne retiennent personne.
  for (const n of [0, 1]) {
    const petit = lancerSphere(n ? jusquAuPalier(1) : 3, { x: -2, xm: 2 });
    petit.jouer(null, 60);
    assert.equal(petit.compte('capture'), 0);
  }
});

test('la charge se lâche sur le bouclier, et un coup reçu l’interrompt', () => {
  const b = banc('tesla', {}, { x: -3, xm: 3 });
  b.jouer({ b: ['croix'] }, 50);
  assert.ok(b.j.action?.charge > 20);
  b.jouer({ b: ['croix', 'r2'] }, 6);
  b.jouer(null, 40);
  assert.equal(tirsDe(b).length, 0, 'charge abandonnée');
  const frappe = banc('tesla', {}, { x: 0, xm: 1 });
  frappe.jouer({ b: ['croix'] }, 40);
  frappe.m.lancer(frappe.m.moveset.coups[frappe.m.moveset.commandes.sol.rapide.neutre]);
  frappe.jouer({ b: ['croix'] }, 12);
  assert.equal(frappe.j.action, null, 'vulnérable pendant la charge');
});

test('✕ + bas : le dôme avale une attaque, pas deux, et rien n’est renvoyé', () => {
  const b = banc('tesla', {}, { x: 0, xm: 1 });
  b.appuyer('croix', { g: [0, -1] });
  b.jouer(null, 4);
  assert.deepEqual(b.lances, [nom('dome')]);
  const jab = b.m.moveset.coups[b.m.moveset.commandes.sol.rapide.neutre];
  b.m.lancer(jab);
  b.jusqua(() => b.compte('absorption') > 0, 20);
  assert.equal(b.j.pourcentage, 0);
  assert.equal(b.m.pourcentage, 0, 'aucune riposte');
  assert.equal(b.evenements.find((e) => e.type === 'absorption').rompu, true);
  // Une deuxième attaque, juste derrière, passe.
  b.m.lancer(jab);
  b.jouer(null, 14);
  assert.ok(b.j.pourcentage > 0, 'le dôme est rompu');
});

test('le dôme avale toutes les frappes d’une même attaque', () => {
  const b = banc('tesla', { adversaire: 'boxeur' }, { x: 0, xm: 0.9 });
  const multiple = Object.values(b.m.moveset.coups).find(({ nom: n }) => n === 'Une-deux');
  assert.ok(multiple.frappes.length > 1);
  b.j.lancer(coups.dome);
  b.jouer(null, 6);
  b.m.lancer(multiple);
  b.jouer(null, multiple.duree.preparation + multiple.duree.active);
  assert.equal(b.j.pourcentage, 0, multiple.nom);
});

test('le dôme doit se recharger : ✕ + bas ne donne d’abord qu’un crépitement', () => {
  const b = banc('tesla', {}, { x: 0, xm: 8 });
  b.appuyer('croix', { g: [0, -1] });
  b.jouer(null, 60);
  assert.equal(b.j.action, null);
  b.appuyer('croix', { g: [0, -1] });
  assert.deepEqual(b.lances, [nom('dome')], 'un seul dôme');
  assert.equal(b.compte('rechargeEnCours'), 1);
  b.jusqua(() => b.compte('rechargePrete') > 0, coups.dome.recharge);
  b.appuyer('croix', { g: [0, -1] });
  b.jouer(null, 4);
  assert.equal(b.lances.length, 2);
  // Rien d'autre n'attend, et une nouvelle vie remet tout à neuf.
  b.j.placer({ x: 0, y: 0, sens: 1 });
  assert.deepEqual(b.j.recharges, {});
});

test('✕ + côté : une rafale rapide de petites impulsions', () => {
  const b = banc('tesla', {}, { x: -3, xm: 1.5 });
  b.jouer({ b: ['croix'], g: [1, 0] }, 60);
  const tirs = b.evenements.filter((e) => e.type === 'tir');
  assert.ok(tirs.length >= 6, `${tirs.length} impulsions en une seconde`);
  assert.ok(tirs.every((e) => e.genre === 'foudre' && !e.grand));
  b.jouer(null, 60);
  const recus = b.coups();
  assert.ok(recus.length >= 4);
  proche(b.m.pourcentage, recus.length * coups.impulsions.tir.degats);
  assert.ok(b.m.x - 1.5 < 2.5, `à peine repoussé : ${(b.m.x - 1.5).toFixed(2)} m`);
});

test('✕ + haut : l’anneau le propulse presque droit vers le haut, et touche au passage', () => {
  const b = banc('tesla', {}, { x: 0, xm: 0.2, ym: 1.5 });
  b.appuyer('croix', { g: [0, 1] });
  let sommet = 0;
  for (let i = 0; i < 70; i += 1) { b.jouer({ g: [1, 0] }); sommet = Math.max(sommet, b.j.y); }
  assert.deepEqual(b.lances, [nom('ascension')]);
  assert.ok(sommet > 4.4, `${sommet.toFixed(2)} m`);
  assert.ok(b.coups().length >= 3);
  // Une seule fois par saut, et plus rien ensuite jusqu'au sol.
  const seul = banc('tesla', {}, { x: 0, xm: 8 }).enLAir({ y: 8 });
  seul.appuyer('croix', { g: [0, 1] });
  seul.jouer(null, 52);
  assert.equal(seul.j.libre, true, 'chute libre');
});

test('Smash Final : tout ce qui est proche est foudroyé, puis éjecté', () => {
  const b = banc('tesla', {}, { x: -3, xm: 2 });
  b.j.smashFinal = true;
  b.appuyer('croix');
  b.jouer(null, 200);
  assert.equal(b.compte('ultime'), 1);
  assert.ok(b.m.pourcentage > 38 && b.m.pourcentage < 52, `${b.m.pourcentage.toFixed(1)} %`);
  const loin = banc('tesla', {}, { x: -5, xm: 5 });
  loin.j.smashFinal = true;
  loin.appuyer('croix');
  loin.jouer(null, 200);
  assert.equal(loin.m.pourcentage, 0, 'de loin, on y échappe');
});

test('ses poings pèsent peu : seuls les plus rapides, Boxeur et Épéiste, frappent moins fort de près', () => {
  const enchainement = (id) => {
    const { coups: c, commandes } = personnage(id).moveset;
    let total = 0;
    for (let cle = commandes.sol.rapide.neutre; cle; cle = typeof c[cle].suite === 'string' ? c[cle].suite : c[cle].suite?.neutre) total += c[cle].degats;
    return total;
  };
  for (const id of ['gigachad', 'hawking', 'stickman']) assert.ok(enchainement('tesla') < enchainement(id), id);
  assert.ok(moveset.physique.poids < 1);
});

test('une durée nulle est déjà écoulée : jamais de « NaN »', () => {
  assert.equal(portion(0, 0, 0), 1);
  assert.equal(portion(3, 0, 0), 1);
  assert.equal(portion(4, 5, 5), 0);
  proche(portion(5, 0, 10), 0.5);
});

// Un seul « NaN » resterait dans la lumière de sa bobine, et le rendrait tout noir jusqu'à la fin du combat.
test('ce que montre un pouvoir se calcule à toutes les images de tous les coups, projections comprises', () => {
  for (const id of ['tesla', 'einstein']) {
    const { moveset: m } = personnage(id);
    const pouvoir = new Pouvoir({ objet: { position: { x: 0, y: 0 } }, coteVu: () => 'D' }, 0xffffff);
    for (const coup of [...Object.values(m.coups), ...Object.values(m.projections)]) {
      const { preparation, active, recuperation } = coup.duree;
      for (let image = 0; image <= preparation + active + recuperation; image += 1) {
        for (const alpha of [0, 0.5]) { // 0 : l'écran tombe pile sur une image du jeu
          const instant = pouvoir.lire({ x: 0, y: 0, sens: 1, arretImpact: 0, action: { coup, image, charge: 0 }, moveset: m }, coup, alpha);
          for (const cle of ['avant', 't', 'force', 'charge']) assert.ok(instant[cle] >= 0 && instant[cle] <= 1, `${id}, ${coup.nom}, image ${image} : ${cle} = ${instant[cle]}`);
        }
      }
    }
  }
});
