// Panneau « mode debug » : ce que le jeu comprend des commandes, en direct.
import { MANETTE } from '../data/config.js';
import { STYLES, reconnaitre } from '../data/manettes.js';
import { echapper, nomBouton, stylesMontres } from './libelles.js';

const nom = (action) => MANETTE[action]?.map((i) => nomBouton(i, stylesMontres().combat)).join('/') ?? action.toUpperCase();

export class PanneauDebug {
  constructor(racine) {
    this.element = document.createElement('pre');
    this.element.className = 'debug';
    racine.append(this.element);
    this.texte = '';
  }

  maj(systeme, manette, visible) {
    this.element.hidden = !visible;
    if (!visible || !systeme.contexte) return;
    const { entrees: e, contexte: ctx, historique, reconnaissance } = systeme;
    const stick = (s) => `${(s.direction ?? 'repos').padEnd(6)} x ${s.x.toFixed(2).padStart(5)}  y ${s.y.toFixed(2).padStart(5)}`;
    const derniere = historique.find((h) => h.principale) ?? historique[0];
    const ms = (images) => (images === null ? '—' : `${Math.round((images * 1000) / 60)} ms`);
    const lignes = [
      `MANETTE : ${manette ? `${manette.slice(0, 28)} (${STYLES[reconnaitre(manette)].nom})` : 'aucune (clavier)'}`,
      `ÉTAT : ${ctx.etat} (${ctx.auSol ? 'GROUNDED' : 'AIRBORNE'})`,
      `ORIENTATION : ${ctx.orientation > 0 ? 'RIGHT' : 'LEFT'}`,
      `TOUCHES : ${[...e.tenus.keys()].map((b) => nom(b)).join(' ') || '—'}`,
      `STICK G : ${stick(e.sticks.gauche)}`,
      `STICK D : ${stick(e.sticks.droit)}`,
      `INPUT : ${derniere?.entree ?? '—'}`,
      `MOUVEMENT RECONNU : ${derniere?.id ?? '—'}`,
      `NOM : ${derniere?.nom ?? '—'}`,
      `ANIMATION : ${derniere?.animation ?? '—'}`,
      `STATUT : ${derniere?.statut ?? '—'}`,
      `ÉCART ENTRE APPUIS : ${ms(e.ecartAppuis)}`,
      `BUFFER : ${reconnaissance.tampon.map((t) => t.id).join(', ') || 'vide'}`,
      '— historique —',
      ...historique.slice(0, 5).map((h) => `${h.id} (${h.animation})`),
    ];
    const texte = lignes.map(echapper).join('\n');
    if (texte !== this.texte) {
      this.texte = texte;
      this.element.innerHTML = texte;
    }
  }
}
