// Le marais de Quenouille : sa jauge, qui vit toute seule, et le tapis qu'elle déroule devant elle.
// Jauge `genre: 'marais'` (src/data/personnages/quenouille.js), de 0 à 100, en trois paliers : calme, agitation (ses coups de
// feuilles portent plus loin, champ `duvet`), éclosion (pleine : la prochaine spéciale prend sa forme éclose, champ `eclosion`).
// Aucun autre personnage n'est concerné. Aucune dépendance au rendu, qui ne fait que lire `jauge` et `tapis`.
import { hypot } from './calcul.js';

const HAUTEUR_TAPIS = 1.3; // m : au-dessus, on n'est plus dessus
const SOUS_LES_PIEDS = 3.5; // m : lancé en l'air, il tombe sur la plateforme juste en dessous
const USE = 24; // images qu'il reste à un tapis qui a rendu son coup

// Le palier de la jauge : 0 calme, 1 agitation, 2 éclosion.
export const palierMarais = ({ moveset: { jauge }, jauge: part }) => (jauge?.genre !== 'marais' ? 0 : part >= 100 ? 2 : part >= jauge.agitation ? 1 : 0);

// Une image de la vie de la jauge : l'eau la nourrit près du vide, l'ennui la vide loin du combat.
export function vivreMarais({ combattants, arene }) {
  for (const c of combattants) {
    const { jauge } = c.moveset;
    if (jauge?.genre !== 'marais' || c.estKO || c.action?.coup.ultime) continue;
    const ecarts = combattants.filter((a) => a !== c && !a.estKO).map((a) => hypot(a.x - c.x, a.y - c.y));
    if (!ecarts.length) continue; // personne en face : rien ne bouge
    c.eloigne = Math.min(...ecarts) > jauge.loin ? c.eloigne + 1 : 0;
    if (c.eloigne > jauge.patience) c.jauge = Math.max(0, c.jauge - jauge.perte);
    const sol = arene.plateformes.find((p) => p.type === 'solide');
    if (!c.eloigne && Math.abs(c.x - sol.x) > sol.largeur / 2 - jauge.rive) c.nourrir(jauge.eau);
  }
}

// Déroule un tapis sous ses pieds. Au-dessus du vide, il n'a rien où se poser.
export function deroulerTapis(c, coup, arene, evenements) {
  const sous = arene.plateformes.filter((p) => Math.abs(c.x - p.x) <= p.largeur / 2 + 0.2 && p.y <= c.y + 0.01 && p.y > c.y - SOUS_LES_PIEDS);
  if (!sous.length) return;
  const { rayon, duree } = coup.tapis;
  c.tapis = { coup, x: c.x, y: Math.max(...sous.map((p) => p.y)), rayon, duree, reste: duree };
  evenements.push({ type: 'tapis', id: c.id, x: c.tapis.x, y: c.tapis.y, sens: c.sens, rayon });
}

// Le tapis rend-il les coups à cet instant ? Il faut être dessus, et ne pas attaquer soi-même.
export function surSonTapis(c) {
  const { tapis, action } = c;
  if (!tapis || tapis.rendu || c.etourdissement > 0 || c.captif || c.tient !== null || c.tenuPar !== null || (action && !action.coup.tapis)) return false;
  return Math.abs(c.x - tapis.x) <= tapis.rayon && c.y >= tapis.y - 0.1 && c.y <= tapis.y + HAUTEUR_TAPIS;
}

// Ce que son tapis fait d'un contact : 'contre' (le coup est rendu, une seule fois), 'absorbe' (le tir nourrit le marais),
// ou null. Les saisies ne passent pas par ici ; ce qui brise une garde, et les tirs qui explosent, passent au travers.
export function reponseDuTapis(cible, attaque, tir) {
  if (attaque.briseGarde || attaque.fige || !surSonTapis(cible)) return null;
  if (!tir) return 'contre';
  return tir.tir.explose || tir.tir.attire ? null : 'absorbe';
}

// Il a rendu son coup : il s'enfonce.
export function userTapis({ tapis }) {
  tapis.rendu = true;
  tapis.reste = Math.min(tapis.reste, USE);
}
