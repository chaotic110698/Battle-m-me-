// Pourcentages et aide des touches (HTML par-dessus le jeu).
const LIBELLES_AZERTY = { KeyA: 'Q', KeyW: 'Z', KeyS: 'S', KeyD: 'D', KeyJ: 'J', KeyK: 'K', KeyR: 'R', KeyH: 'H' };

export class Hud {
  constructor(racine, combattants, touches) {
    this.touches = touches;
    racine.innerHTML = `
      <section class="aide"></section>
      <p class="manette"></p>
      <section class="scores"></section>`;
    this.aide = racine.querySelector('.aide');
    this.manette = racine.querySelector('.manette');
    this.cartes = combattants.map((c) => {
      const carte = document.createElement('div');
      carte.className = `carte carte-${c.id}`;
      carte.innerHTML = '<span class="nom"></span><strong></strong>';
      carte.querySelector('.nom').textContent = c.nom;
      racine.querySelector('.scores').append(carte);
      return carte.querySelector('strong');
    });
    this.afficherAide(LIBELLES_AZERTY);
    // Libellés réels du clavier quand le navigateur sait les donner (Chrome, Edge).
    navigator.keyboard?.getLayoutMap?.().then((disposition) => {
      const libelles = { ...LIBELLES_AZERTY };
      for (const code of Object.keys(libelles)) {
        libelles[code] = disposition.get(code)?.toUpperCase() ?? libelles[code];
      }
      this.afficherAide(libelles);
    }).catch(() => {});
  }

  afficherAide(libelles) {
    const { joueur1: j, generales: g } = this.touches;
    const k = (codes) => codes.map((c) => `<kbd>${c === 'Space' ? 'Espace' : libelles[c] ?? c}</kbd>`).join(' ');
    const lignes = [
      ['Courir', `${k(j.gauche)} ${k(j.droite)}`, 'Stick / croix'],
      ['Saut, double saut', k(j.saut), 'A'],
      ['Descendre', k(j.bas), 'Bas'],
      ['Coup rapide', k(j.rapide), 'X'],
      ['Coup puissant', k(j.puissante), 'B / Y'],
      ['Remettre le mannequin à zéro', k(g.reinitialiser), 'Select'],
      ['Voir les zones de frappe', k(g.zones), '—'],
    ];
    this.aide.innerHTML = `<table><tr><th></th><th>Clavier</th><th>Manette</th></tr>${lignes
      .map(([action, clavier, manette]) => `<tr><td>${action}</td><td>${clavier}</td><td>${manette}</td></tr>`)
      .join('')}</table>`;
  }

  maj(combattants, nomManette) {
    combattants.forEach((c, i) => {
      const texte = `${Math.round(c.pourcentage)} %`;
      const element = this.cartes[i];
      if (element.textContent !== texte) {
        element.textContent = texte;
        const chaleur = Math.min(c.pourcentage / 150, 1);
        element.style.color = `hsl(${50 - 50 * chaleur} 100% ${92 - 30 * chaleur}%)`;
      }
    });
    const etat = nomManette ? 'Manette connectée' : 'Manette : appuyez sur un bouton pour la détecter';
    if (this.manette.textContent !== etat) this.manette.textContent = etat;
  }
}
