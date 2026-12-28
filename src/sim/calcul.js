// Les calculs dont le tout dernier chiffre change d'un navigateur à l'autre : Safari et Chrome n'ont pas le même sinus.
// C'est sans importance sur un seul appareil. Mais deux appareils qui jouent le même combat, chacun de son côté
// (src/reseau/session.js), finiraient par ne plus voir la même chose. Pour ces combats-là, et seulement ceux-là, tout se
// calcule ici, avec des additions, des multiplications, des divisions et des racines carrées : elles donnent partout le même
// résultat, au bit près. Le reste du temps, ce sont les fonctions du navigateur.
let exact = false;

// Activé le temps de chaque image d'un combat en réseau, et d'elle seule.
export function calculerExact(oui) {
  exact = oui;
}

export const estExact = () => exact;

const { PI, abs, round, sqrt } = Math;
// π/2 en trois morceaux : en retirer un grand nombre de fois ne perd rien de sa précision.
const QUART_A = 1.57079632673412561417e+00;
const QUART_B = 6.07710050630396597660e-11;
const QUART_C = 2.02226624879595063154e-21;

// Développements en série, de |x| ≤ π/4 pour le sinus et le cosinus, de |x| ≤ 0,2 pour l'arc tangente.
function serieSinus(x) {
  const x2 = x * x;
  return x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72 * (1 - x2 / 110 * (1 - x2 / 156 * (1 - x2 / 210 * (1 - x2 / 272))))))));
}

function serieCosinus(x) {
  const x2 = x * x;
  return 1 - x2 / 2 * (1 - x2 / 12 * (1 - x2 / 30 * (1 - x2 / 56 * (1 - x2 / 90 * (1 - x2 / 132 * (1 - x2 / 182 * (1 - x2 / 240 * (1 - x2 / 306))))))));
}

function serieArc(x) {
  const x2 = x * x;
  let somme = 0;
  for (let n = 23; n > 0; n -= 2) somme = 1 / n - x2 * somme;
  return x * somme;
}

// Sinus de x + `quarts` × 90°.
function tourner(x, quarts) {
  const n = round(x / (PI / 2));
  const reste = x - n * QUART_A - n * QUART_B - n * QUART_C;
  const cote = (((n + quarts) % 4) + 4) % 4;
  const valeur = cote % 2 ? serieCosinus(reste) : serieSinus(reste);
  return cote > 1 ? -valeur : valeur;
}

// Arc tangente de 0 ≤ t ≤ 1 : l'angle est coupé en deux deux fois, puis la série converge vite.
function arc(t) {
  const demi = t / (1 + sqrt(1 + t * t));
  return 4 * serieArc(demi / (1 + sqrt(1 + demi * demi)));
}

function angleDe(y, x) {
  const [ax, ay] = [abs(x), abs(y)];
  if (!ax && !ay) return 0;
  const a = ay <= ax ? arc(ay / ax) : PI / 2 - arc(ax / ay);
  const b = x < 0 ? PI - a : a;
  return y < 0 ? -b : b;
}

export const sin = (x) => (exact ? tourner(x, 0) : Math.sin(x));
export const cos = (x) => (exact ? tourner(x, 1) : Math.cos(x));
export const atan2 = (y, x) => (exact ? angleDe(y, x) : Math.atan2(y, x));
export const asin = (x) => (exact ? angleDe(x, sqrt((1 - x) * (1 + x))) : Math.asin(x));
export const hypot = (x, y) => (exact ? sqrt(x * x + y * y) : Math.hypot(x, y));

// Une copie de données de combat dont les nombres sont arrondis au millionième. Certaines sont calculées au chargement
// d'après la pose des personnages (src/data/squelette.js), donc avec les fonctions du navigateur. Ce qui est une seule et
// même chose dans l'original l'est encore dans la copie.
export function arrondir(donnees, vus = new Map()) {
  if (typeof donnees === 'number') return Number.isFinite(donnees) ? round(donnees * 1e6) / 1e6 : donnees;
  if (!donnees || typeof donnees !== 'object') return donnees;
  if (!vus.has(donnees)) {
    const copie = Array.isArray(donnees) ? [] : {};
    vus.set(donnees, copie);
    for (const [cle, valeur] of Object.entries(donnees)) copie[cle] = arrondir(valeur, vus);
  }
  return vus.get(donnees);
}
