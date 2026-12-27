// Informations en combat : santé, vies, chrono, aide des commandes.
import { ACTIONS } from '../reglages.js';
import { nomTouche, nomBouton, echapper } from './libelles.js';

export class Hud {
  constructor(racine, monde, reglages, surPause) {
    this.racine = racine;
    this.reglages = reglages;
    const entrainement = monde.regles.mode === 'entrainement';
    racine.innerHTML = `
      <section class="aide"></section>
      <button class="bouton-pause" type="button">❚❚ Pause <small>Échap / Options</small></button>
      <p class="chrono"></p>
      <p class="annonce"></p>
      <section class="scores">${monde.combattants.map((c) => `
        <div class="carte carte-${c.id}">
          <span class="nom">${echapper(c.nom)}</span><strong></strong><span class="detail"></span><span class="garde" title="Bouclier"></span>
        </div>`).join('')}</section>`;
    const pause = racine.querySelector('.bouton-pause');
    // Ne pas lui donner le focus : Espace (saut) l'activerait ensuite.
    pause.addEventListener('mousedown', (e) => e.preventDefault());
    pause.addEventListener('click', surPause);
    this.cartes = [...racine.querySelectorAll('.carte')];
    this.chrono = racine.querySelector('.chrono');
    this.annonce = racine.querySelector('.annonce');
    this.entrainement = entrainement;
    this.afficherAide();
  }

  afficherAide() {
    const aide = this.racine.querySelector('.aide');
    aide.hidden = !this.reglages.aide;
    const manette = (id) => (this.reglages.manette[id] ?? []).map((i) => `<kbd>${nomBouton(i)}</kbd>`).join(' ');
    const clavier = (id) => this.reglages.clavier[id].map((c) => `<kbd>${echapper(nomTouche(c))}</kbd>`).join(' ');
    const lignes = ACTIONS.filter((a) => !a.clavierSeul && (this.entrainement || a.id !== 'reinitialiser'))
      .map(({ id, nom }) => `<tr><td>${nom}</td><td>${clavier(id)}</td><td>${manette(id)}</td></tr>`);
    // Les quatre directions de smash tiennent sur une ligne.
    const fleches = ['smashGauche', 'smashHaut', 'smashBas', 'smashDroite'].map(clavier).join(' ');
    lignes.push(`<tr><td>Smash, projection</td><td>${fleches}</td><td>Stick droit</td></tr>`);
    lignes.push(`<tr><td>Roulade</td><td>${clavier('bouclier')} + direction</td><td>${manette('bouclier')} + direction</td></tr>`);
    lignes.push(`<tr><td>Frapper en saisie</td><td>${clavier('rapide')}</td><td>${manette('rapide')}</td></tr>`);
    lignes.push('<tr><td>Se dégager</td><td>gauche / droite, vite</td><td>stick ← →</td></tr>');
    if (this.entrainement) lignes.push('<tr><td>Zones de frappe</td><td><kbd>H</kbd></td><td></td></tr>');
    aide.innerHTML = `<table><tr><th></th><th>Clavier</th><th>Manette</th></tr>${lignes.join('')}</table>`;
  }

  maj(monde, annonce) {
    const { mode } = monde.regles;
    monde.combattants.forEach((c, i) => {
      const carte = this.cartes[i];
      const principal = mode === 'pv' ? `${Math.ceil(c.pvRestants)} PV` : `${Math.round(c.pourcentage)} %`;
      let detail = '';
      if (mode === 'vies') detail = c.vies > 6 ? `♥ × ${c.vies}` : '♥'.repeat(Math.max(c.vies, 0)) || 'K.O.';
      if (mode === 'temps') detail = `Score ${c.kos - c.chutes}`;
      const fort = carte.querySelector('strong');
      if (fort.textContent !== principal) {
        fort.textContent = principal;
        const chaleur = mode === 'pv' ? 1 - c.pvRestants / monde.regles.pv : Math.min(c.pourcentage / 150, 1);
        fort.style.color = `hsl(${50 - 50 * chaleur} 100% ${92 - 30 * chaleur}%)`;
      }
      carte.querySelector('.detail').textContent = detail;
      carte.querySelector('.garde').textContent = c.bouclier > 0 ? '⬢'.repeat(c.bouclier) : 'Bouclier brisé';
    });
    const s = monde.imagesRestantes === null ? null : Math.max(0, Math.ceil(monde.imagesRestantes / 60));
    this.chrono.textContent = s === null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (this.annonce.textContent !== annonce) this.annonce.textContent = annonce;
  }
}
