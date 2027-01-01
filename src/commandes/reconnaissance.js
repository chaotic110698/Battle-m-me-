// MovementRecognizer : transforme les entrées et le contexte en commandes du catalogue.
// Il ne dépend d'aucune animation ni du moteur de rendu.
import { PAR_ID } from './catalogue.js';
import { PARAMETRES } from './parametres.js';

const SAUT = ['saut', 'saut2'];
const HORIZONTAL = ['gauche', 'droite'];
// Pendant ces états, une action est mise en mémoire au lieu d'être exécutée.
const BLOQUANTS = ['ATTACKING', 'HITSTUN', 'RECOVERY', 'DODGING', 'GRABBED'];
// Commandes qui ont justement un sens dans un état bloquant.
const TOUJOURS = ['TECH', 'TECH_ROLL', 'PARRY', 'RAPID_JAB'];

const NOMS_BOUTONS = {
  saut: '□', saut2: '△', rapide: '○', speciale: '✕', puissante: 'R1', saisie: 'L1', bouclier: 'L2/R2',
};
const FLECHES = { gauche: 'LEFT', droite: 'RIGHT', haut: 'UP', bas: 'DOWN' };

export class MovementRecognizer {
  constructor(parametres = PARAMETRES) {
    this.parametres = parametres;
    this.reinitialiser();
  }

  reinitialiser() {
    this.sautEnAttente = null; // { image }
    this.dernierSautA = -99;
    this.coups = []; // images des derniers ○
    this.speciale = null; // { image, sens, etape }
    this.tampon = []; // { id, entree, expire }
    this.mouvement = null;
    this.avantRebord = false;
    this.dernierDash = null; // { direction, image }
    this.pivotA = -99;
  }

  // Renvoie la liste des commandes reconnues à cette image.
  // `principale: true` désigne l'unique action retenue ; les autres la complètent.
  analyser(e, ctx) {
    const p = this.parametres;
    const g = e.sticks.gauche;
    const candidats = []; // actions concurrentes : la plus prioritaire gagne
    const complements = [];
    const relatif = (direction) => (direction === (ctx.orientation > 0 ? 'droite' : 'gauche') ? 'AVANT' : 'ARRIERE');
    const texte = (bouton, direction = g.direction) => [NOMS_BOUTONS[bouton], direction && FLECHES[direction]].filter(Boolean).join(' + ');
    const proposer = (id, entree) => candidats.push({ id, entree });
    const ajouter = (id, entree) => complements.push({ id, entree });
    const droit = e.sticks.droit;

    this.sauts(e, ctx, proposer, ajouter, texte);

    // ---------- attaque normale ----------
    if (e.estAppuye('rapide') && !this.sautAbsorbe) {
      this.coups = [...this.coups.filter((i) => e.image - i <= p.fenetreRepetition * 2), e.image];
      if (ctx.etat === 'GRABBING') proposer('PUMMEL', texte('rapide'));
      else if (ctx.etat === 'LEDGE_HANG') proposer('LEDGE_ATTACK', texte('rapide'));
      else if (ctx.etat === 'KNOCKDOWN') proposer('GETUP_ATTACK', texte('rapide'));
      else if (!ctx.auSol) proposer(this.aerienne(g.direction, relatif), texte('rapide'));
      else {
        const d = g.direction;
        const geste = e.depuisRapide(['gauche', 'droite', 'haut', 'bas']) <= p.fenetreSmash && g.fort === d && d;
        const rapides = this.coups.filter((i) => e.image - i <= p.fenetreRepetition * (this.coups.length - 1));
        if (geste) proposer(HORIZONTAL.includes(d) ? 'FORWARD_SMASH' : d === 'haut' ? 'UP_SMASH' : 'DOWN_SMASH', texte('rapide'));
        else if (ctx.etat === 'DASHING' || ctx.etat === 'RUNNING') proposer('DASH_ATTACK', texte('rapide'));
        else if (d === 'haut') proposer('UP_TILT', texte('rapide'));
        else if (d === 'bas') proposer('DOWN_TILT', texte('rapide'));
        else if (d) proposer('FORWARD_TILT', texte('rapide'));
        else proposer(rapides.length >= 3 ? 'RAPID_JAB' : 'JAB', texte('rapide'));
      }
    }

    // ---------- stick droit ----------
    if (droit.nouvelle && ctx.etat !== 'GRABBING') {
      const d = droit.nouvelle;
      const entree = `R-STICK ${FLECHES[d]}`;
      if (!ctx.auSol) proposer(this.aerienne(d, relatif), entree);
      else proposer(HORIZONTAL.includes(d) ? 'FORWARD_SMASH' : d === 'haut' ? 'UP_SMASH' : 'DOWN_SMASH', entree);
    }

    // ---------- attaque spéciale ----------
    if (e.estAppuye('speciale')) {
      const d = g.direction;
      let id = 'NEUTRAL_SPECIAL';
      if (ctx.smashFinal && !d) id = 'FINAL_SMASH';
      else if (d === 'haut') id = 'UP_SPECIAL';
      else if (d === 'bas') id = 'DOWN_SPECIAL';
      else if (d) id = 'SIDE_SPECIAL';
      proposer(id, texte('speciale'));
      this.speciale = { image: e.image, sens: ctx.orientation, etape: 0 };
    } else if (this.speciale && g.nouvelle) {
      // Inversions de direction juste après une spéciale.
      const oppose = this.speciale.sens > 0 ? 'gauche' : 'droite';
      if (e.image - this.speciale.image > p.fenetreBReverse * (this.speciale.etape + 1)) this.speciale = null;
      else if (this.speciale.etape === 0 && g.nouvelle === oppose) {
        ajouter('B_REVERSE', `✕, ${FLECHES[oppose]}`);
        this.speciale.etape = 1;
      } else if (this.speciale.etape === 1 && g.nouvelle !== oppose && HORIZONTAL.includes(g.nouvelle)) {
        ajouter('WAVEBOUNCE', `✕, ${FLECHES[oppose]}, ${FLECHES[g.nouvelle]}`);
        this.speciale = null;
      }
    }

    // ---------- saisie ----------
    if (e.estAppuye('saisie') && ctx.etat !== 'GRABBING') {
      if (e.image - this.pivotA <= p.fenetreSmash) proposer('PIVOT_GRAB', texte('saisie'));
      else proposer(ctx.etat === 'DASHING' || ctx.etat === 'RUNNING' ? 'DASH_GRAB' : 'GRAB', texte('saisie'));
    }

    this.defense(e, ctx, proposer, relatif, texte);
    this.gestes(e, ctx, proposer, ajouter, relatif);

    // Rebord : reconnu au moment où il devient atteignable.
    if (ctx.rebordAtteignable && !this.avantRebord) proposer('LEDGE_GRAB', 'REBORD');
    this.avantRebord = ctx.rebordAtteignable;

    return this.arbitrer(e, ctx, candidats, complements);
  }

  aerienne(direction, relatif) {
    if (direction === 'haut') return 'UP_AIR';
    if (direction === 'bas') return 'DOWN_AIR';
    if (!direction) return 'NEUTRAL_AIR';
    return relatif(direction) === 'AVANT' ? 'FORWARD_AIR' : 'BACK_AIR';
  }

  sauts(e, ctx, proposer, ajouter, texte) {
    const p = this.parametres;
    this.sautAbsorbe = false;
    const appuis = SAUT.filter((b) => e.estAppuye(b));

    if (this.sautEnAttente) {
      const age = e.image - this.sautEnAttente.image;
      if (appuis.length && age <= p.fenetreCombinaison) {
        this.sautEnAttente = null;
        return proposer('AUTO_SHORT_HOP', '□ + △');
      }
      if (e.estAppuye('rapide') && age <= p.fenetreCombinaison) {
        this.sautEnAttente = null;
        this.sautAbsorbe = true;
        return proposer('SHORT_HOP_ATTACK', `${NOMS_BOUTONS.saut} + ○`);
      }
      // Appui bref ou maintenu : on le sait au relâchement ou après la fenêtre.
      if (!e.estTenu(...SAUT) || age >= p.appuiCourt) {
        const court = !e.estTenu(...SAUT) && age <= p.appuiCourt;
        this.sautEnAttente = null;
        proposer(court ? 'SHORT_HOP' : 'FULL_HOP', texte('saut'));
        if (HORIZONTAL.includes(e.sticks.gauche.direction)) ajouter('DIRECTIONAL_JUMP', texte('saut'));
      }
      return;
    }
    if (!appuis.length) return;
    const bouton = appuis[0];
    if (ctx.etat === 'LEDGE_HANG') return proposer('LEDGE_JUMP', texte(bouton));
    if (!ctx.auSol) {
      proposer('DOUBLE_JUMP', texte(bouton));
      if (e.image - this.dernierSautA <= p.fenetreDoubleSaut) ajouter('INSTANT_DOUBLE_JUMP', 'SAUT, SAUT');
    } else if (appuis.length > 1) {
      proposer('AUTO_SHORT_HOP', '□ + △');
    } else if (e.estAppuye('rapide')) {
      this.sautAbsorbe = true;
      proposer('SHORT_HOP_ATTACK', `${NOMS_BOUTONS[bouton]} + ○`);
    } else {
      this.sautEnAttente = { image: e.image };
    }
    this.dernierSautA = e.image;
  }

  defense(e, ctx, proposer, relatif, texte) {
    const g = e.sticks.gauche;
    const appui = e.estAppuye('bouclier');
    const tenu = e.estTenu('bouclier');
    if (e.relaches.has('bouclier') && ctx.impactImminent) proposer('PARRY', 'RELÂCHER L2/R2');
    if (!tenu) return;
    if (ctx.etat === 'HITSTUN') {
      if (appui && ctx.collisionImminente) proposer(HORIZONTAL.includes(g.direction) ? 'TECH_ROLL' : 'TECH', texte('bouclier'));
      return;
    }
    if (ctx.etat === 'LEDGE_HANG') {
      if (appui) proposer('LEDGE_ROLL', texte('bouclier'));
      return;
    }
    if (!ctx.auSol) {
      if (appui) proposer(g.direction ? 'DIRECTIONAL_AIR_DODGE' : 'NEUTRAL_AIR_DODGE', texte('bouclier'));
      return;
    }
    // Au sol : une direction tout juste inclinée (ou inclinée en même temps que le bouclier).
    const geste = g.nouvelle ?? (appui && e.depuisRapide(['gauche', 'droite', 'bas']) <= this.parametres.fenetreCombinaison ? g.direction : null);
    if (HORIZONTAL.includes(geste)) proposer(relatif(geste) === 'AVANT' ? 'FORWARD_ROLL' : 'BACKWARD_ROLL', texte('bouclier', geste));
    else if (geste === 'bas') proposer('SPOT_DODGE', texte('bouclier', geste));
    else if (appui) proposer('SHIELD', 'L2/R2');
  }

  // Commandes faites avec le seul stick gauche.
  gestes(e, ctx, proposer, ajouter, relatif) {
    const p = this.parametres;
    const g = e.sticks.gauche;
    const { etat } = ctx;
    const entree = (d) => `L-STICK ${FLECHES[d]}`;

    if (etat === 'GRABBING') {
      const d = g.nouvelle ?? e.sticks.droit.nouvelle;
      if (d === 'haut') proposer('UP_THROW', entree(d));
      else if (d === 'bas') proposer('DOWN_THROW', entree(d));
      else if (d) proposer(relatif(d) === 'AVANT' ? 'FORWARD_THROW' : 'BACK_THROW', entree(d));
      return;
    }
    if (etat === 'LEDGE_HANG') {
      if (g.nouvelle === 'bas' || (HORIZONTAL.includes(g.nouvelle) && relatif(g.nouvelle) === 'ARRIERE')) proposer('LEDGE_DROP', entree(g.nouvelle));
      else if (g.nouvelle) proposer('LEDGE_GETUP', entree(g.nouvelle));
      return;
    }
    if (etat === 'KNOCKDOWN') {
      if (g.nouvelle === 'haut') proposer('GETUP', entree('haut'));
      else if (HORIZONTAL.includes(g.nouvelle)) proposer(relatif(g.nouvelle) === 'AVANT' ? 'FORWARD_GETUP_ROLL' : 'BACKWARD_GETUP_ROLL', entree(g.nouvelle));
      return;
    }
    if (etat === 'HITSTUN') {
      if (g.nouvelle) ajouter('DIRECTIONAL_INFLUENCE', entree(g.nouvelle));
      return;
    }
    if (!ctx.auSol) {
      if (g.rapide === 'bas' && ctx.vitesseY < 0) ajouter('FAST_FALL', entree('bas'));
      if (HORIZONTAL.includes(g.nouvelle)) this.signalerMouvement('AIR_MOVEMENT', entree(g.nouvelle), ajouter, true);
      else if (!g.direction) this.mouvement = null;
      return;
    }
    if (e.estTenu('bouclier')) return;

    if (g.rapide === 'bas' && ctx.surTraversable) return proposer('PLATFORM_DROP', entree('bas'));
    if (g.direction === 'bas') {
      return this.signalerMouvement(Math.abs(g.x) > p.seuilNeutre ? 'CRAWL' : 'CROUCH', entree('bas'), ajouter);
    }
    if (!HORIZONTAL.includes(g.direction)) {
      this.mouvement = null;
      return;
    }

    const d = g.direction;
    const demiTour = relatif(d) === 'ARRIERE';
    if (g.rapide) {
      const dernier = this.dernierDash;
      const proche = dernier && e.image - dernier.image <= p.fenetreDashDance;
      let id = 'DASH';
      if (proche && dernier.direction !== d) {
        id = 'DASH_DANCE';
        this.pivotA = e.image;
        ajouter('PIVOT', entree(d));
      } else if (proche) id = 'FOXTROT';
      else if (demiTour && etat === 'RUNNING') id = 'SKID';
      else if (demiTour && etat === 'DASHING') {
        this.pivotA = e.image;
        ajouter('PIVOT', entree(d));
      }
      this.dernierDash = { direction: d, image: e.image };
      return this.signalerMouvement(id, entree(d), ajouter, true);
    }
    const age = e.depuisRapide([d]);
    if (age < p.dureeDash) return; // le dash est encore en cours
    if (Math.abs(g.x) >= p.seuilCourse) return this.signalerMouvement(demiTour ? 'TURN_AROUND' : 'RUN', entree(d), ajouter);
    // Un stick poussé vite n'est pas une marche le temps d'arriver au bout.
    if (e.image - g.reposA > p.fenetreDash) this.signalerMouvement(demiTour ? 'TURN_AROUND' : 'WALK', entree(d), ajouter);
  }

  // Un déplacement n'est signalé qu'au moment où il commence.
  signalerMouvement(id, entree, ajouter, toujours = false) {
    if (!toujours && this.mouvement === id) return;
    this.mouvement = id;
    ajouter(id, entree);
  }

  arbitrer(e, ctx, candidats, complements) {
    const p = this.parametres;
    const actif = (c) => p.techniquesAvancees || PAR_ID[c.id].categorie !== 'avancee';
    const priorite = (c) => p.priorites[c.id] ?? p.priorites[PAR_ID[c.id].categorie];
    const [choisie] = candidats.filter(actif).sort((a, b) => priorite(b) - priorite(a));
    const resultat = [];
    const libre = !BLOQUANTS.includes(ctx.etat);

    if (choisie) {
      const bloque = !libre && !TOUJOURS.includes(choisie.id);
      if (bloque) this.tampon.push({ ...choisie, expire: e.image + p.buffer });
      resultat.push({ ...choisie, principale: true, statut: bloque ? 'BUFFERED' : 'INPUT_RECOGNIZED' });
      if (ctx.etat === 'DASHING' && ['defense', 'saut', 'prise'].includes(PAR_ID[choisie.id].categorie)) {
        complements.push({ id: 'DASH_CANCEL', entree: choisie.entree });
      }
    }
    this.tampon = this.tampon.filter((t) => t.expire >= e.image);
    if (libre && !choisie && this.tampon.length) {
      const { id, entree } = this.tampon.shift();
      resultat.push({ id, entree, principale: true, statut: 'BUFFER_EXECUTED' });
    }
    for (const c of complements.filter(actif)) resultat.push({ ...c, principale: false, statut: 'INPUT_RECOGNIZED' });
    return resultat;
  }
}
