// CharacterStateManager : traduit la situation d'un combattant en un état lisible par la reconnaissance.
export const ETATS = ['IDLE', 'WALKING', 'DASHING', 'RUNNING', 'CROUCHING', 'JUMPING', 'FALLING', 'SHIELDING', 'DODGING',
  'ATTACKING', 'GRABBING', 'GRABBED', 'KNOCKDOWN', 'HITSTUN', 'LEDGE_HANG', 'RECOVERY'];

export const contexteParDefaut = () => ({
  etat: 'IDLE',
  auSol: true,
  orientation: 1, // 1 : regarde à droite
  vitesseY: 0,
  surTraversable: false,
  collisionImminente: false,
  impactImminent: false,
  rebordAtteignable: false,
  smashFinal: false,
});

function etatDe(c, entrees) {
  const p = entrees.parametres;
  if (c.tenuPar !== null || c.captif) return 'GRABBED';
  if (c.etourdissement > 0) return 'HITSTUN';
  if (c.etourdi > 0 || c.enfoui > 0 || c.estKO) return 'RECOVERY';
  if (c.roulade) return 'DODGING';
  if (c.tient !== null) return 'GRABBING';
  if (c.rebord) return 'LEDGE_HANG';
  if (c.aTerre) return 'KNOCKDOWN';
  if (c.esquive) return 'DODGING';
  if (c.libre) return 'RECOVERY';
  if (c.action) return 'ATTACKING';
  if (c.enGarde) return 'SHIELDING';
  if (!c.sol) return c.vy > 0 ? 'JUMPING' : 'FALLING';
  const { x, y } = entrees.sticks.gauche;
  if (y < -0.6 && Math.abs(y) > Math.abs(x)) return 'CROUCHING';
  if (Math.abs(x) <= p.zoneMorte) return 'IDLE';
  if (entrees.depuisRapide(['gauche', 'droite']) <= p.dureeDash) return 'DASHING';
  return Math.abs(x) >= p.seuilCourse ? 'RUNNING' : 'WALKING';
}

export class CharacterStateManager {
  // `adversaires` et `arene` servent aux indices de contexte (parade, réception, rebord).
  lire(c, entrees, arene, adversaires = []) {
    const principale = arene.plateformes.find((p) => p.type === 'solide');
    const bord = principale.largeur / 2;
    const ecartBord = Math.abs(c.x - principale.x) - bord;
    return {
      etat: etatDe(c, entrees),
      auSol: Boolean(c.sol),
      orientation: c.sens,
      vitesseY: c.vy,
      surTraversable: c.sol?.type === 'traversable',
      collisionImminente: c.etourdissement > 0 && !c.sol && c.vy < 0
        && arene.plateformes.some((p) => Math.abs(c.x - p.x) <= p.largeur / 2 && c.y >= p.y && c.y + (c.vy * entrees.parametres.fenetreTech) / 60 <= p.y),
      impactImminent: adversaires.some((a) => a.action && a.action.image < a.attaqueEnCours.duree.preparation && Math.abs(a.x - c.x) < 2),
      rebordAtteignable: !c.sol && c.vy < 0 && ecartBord > 0 && ecartBord < 0.8 && Math.abs(c.y - principale.y) < 1.2,
      smashFinal: Boolean(c.smashFinal),
    };
  }
}
