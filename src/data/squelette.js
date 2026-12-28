// Dimensions du squelette, partagées par le rendu et par les zones de frappe.
// Une pose est en degrés : voir src/data/animations.js.
// largeur : du centre du corps à chaque épaule.
export const OS = { bassin: 0.84, dos: 0.26, epaule: 0.24, largeur: 0.21, bras: 0.32, avantBras: 0.32, cuisse: 0.39, tibia: 0.39 };

const RAD = Math.PI / 180;
const HAUTEUR_CHEVILLE = 0.035;
// Angle compté depuis « vers le bas », positif vers l'avant.
const vers = (degres, longueur) => [Math.sin(degres * RAD) * longueur, -Math.cos(degres * RAD) * longueur];
const somme = (...vecteurs) => vecteurs.reduce((s, [x, y]) => ({ x: s.x + x, y: s.y + y }), { x: 0, y: 0 });

export function epauleDe({ buste = 0, avance = 0, bassin = 0 }) {
  return somme([avance, OS.bassin + bassin], vers(180 - buste * 0.45, OS.dos), vers(180 - buste, OS.epaule));
}

// Épaule qui tient l'épée, le corps étant de profil : la torsion du buste l'avance ou la recule.
export function epauleEpee(pose) {
  const { x, y } = epauleDe(pose);
  return { x: x + OS.largeur * Math.sin((pose.torsion ?? 0) * RAD), y };
}

// Position du poing (cote 'G' ou 'D'), le personnage regardant à droite.
export function poingDe(pose, cote) {
  const epaule = epauleDe(pose);
  const bras = (pose[`epaule${cote}`] ?? 0) - (pose.buste ?? 0);
  return somme([epaule.x, epaule.y], vers(bras, OS.bras), vers(bras + (pose[`coude${cote}`] ?? 0), OS.avantBras));
}

// Hauteur de la zone vulnérable quand le corps prend cette pose : baissé, on est moins grand.
export function statureDe({ buste = 0, bassin = 0 }) {
  const tete = OS.bassin + bassin + Math.cos(buste * 0.45 * RAD) * OS.dos + Math.cos(buste * RAD) * 0.72;
  return Math.round(Math.min(1.8, tete) * 100) / 100;
}

// Pose intermédiaire entre deux poses.
export function melanger(a, b, t) {
  const cles = new Set([...Object.keys(a), ...Object.keys(b)]);
  return Object.fromEntries([...cles].map((cle) => [cle, (a[cle] ?? 0) * (1 - t) + (b[cle] ?? 0) * t]));
}

const HANCHE = OS.bassin - 0.02;
const JAMBE = OS.cuisse + OS.tibia - 0.002;

// Cheville par rapport à la hanche.
function cheville(pose, cote) {
  const hanche = pose[`hanche${cote}`] ?? 0;
  const [x1, y1] = vers(hanche, OS.cuisse);
  const [x2, y2] = vers(hanche - (pose[`genou${cote}`] ?? 0), OS.tibia);
  return { x: x1 + x2, y: y1 + y2 };
}

// Décalage vertical à appliquer pour que le pied le plus bas touche le sol.
export const ecartAuSol = (pose) => HAUTEUR_CHEVILLE - HANCHE - (pose.bassin ?? 0) - Math.min(cheville(pose, 'G').y, cheville(pose, 'D').y);

// Pose les pieds au sol : le bassin descend selon la flexion, puis chaque jambe est repliée ou tendue
// pour que son pied touche le sol à la même place. `lever` : laisse l'autre pied en l'air (un pas).
// Une pose peut demander une `descente` en mètres, pour plier davantage les deux genoux.
export function ancrer(pose, { lever = false } = {}) {
  const { descente = 0, ...reste } = pose;
  const bassin = ecartAuSol({ ...pose, bassin: 0 }) - (lever ? 0 : descente);
  const resultat = { ...reste, bassin };
  if (lever) return resultat;
  const y = HAUTEUR_CHEVILLE - HANCHE - bassin;
  for (const cote of ['G', 'D']) {
    let { x } = cheville(pose, cote);
    const portee = Math.sqrt(Math.max(0, JAMBE ** 2 - y ** 2));
    x = Math.min(Math.max(x, -portee), portee);
    const direction = Math.atan2(x, -y) / RAD;
    const flexion = Math.acos(Math.min(1, Math.hypot(x, y) / (OS.cuisse + OS.tibia))) / RAD;
    resultat[`hanche${cote}`] = direction + flexion;
    resultat[`genou${cote}`] = flexion * 2;
  }
  return resultat;
}

// Une foulée en huit temps : [hanche, genou] d'une jambe, du contact au retour. Le pied touche devant, pousse loin
// derrière, puis le talon remonte sous la cuisse et le genou part haut.
export const PAS_DE_COURSE = [[27, 16], [6, 30], [-16, 18], [-27, 26], [-16, 78], [20, 108], [56, 84], [50, 36]];
export const PAS_DE_SPRINT = [[31, 18], [5, 33], [-21, 18], [-35, 24], [-22, 90], [25, 128], [73, 98], [67, 42]];

// Les huit poses d'une foulée ; la jambe gauche suit la droite d'une demi-foulée. `envol` : hauteur gagnée entre deux
// appuis, en mètres ; `haut(bras)` : le haut du corps, `bras` allant de −1 à 1 (1 : le bras droit est devant).
export function foulee(jambe, envol, haut) {
  return jambe.map(([hancheD, genouD], i) => {
    const [hancheG, genouG] = jambe[(i + 4) % 8];
    // La jambe droite finit de pousser quand le bras droit et son épaule arrivent devant.
    const p = ancrer({ ...haut(Math.cos((i / 8 - 0.3) * Math.PI * 2)), hancheD, genouD, hancheG, genouG }, { lever: true });
    return { ...p, bassin: p.bassin + envol * [0, 0, 0.35, 1][i % 4] };
  });
}
