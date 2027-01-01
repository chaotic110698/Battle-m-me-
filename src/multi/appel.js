// L'appel : le jeu nomme les deux joueurs et dit à chacun quel appareil prendre. Un appui sur ✕ et le voilà prêt.
// Pousser à gauche ou à droite change de côté ; un appareil libre prend la place qui reste.
import { echapper, icone, nomBouton } from '../ui/libelles.js';
import { CLAVIER, ECRAN } from './appareils.js';

const PRETS = 700; // ms : le temps de se voir prêts tous les deux
const COTES = ['joueur', 'adversaire'];

export class Appel {
  // `noms` : ceux qu'on appelle, de gauche à droite ; `proposes` : leurs appareils, s'ils en avaient déjà un.
  // `suite([appareil, appareil])` : tous les deux sont prêts. `note` : un mot de plus, en bas.
  constructor({ menus, navigation, jeu, appareils }, { titre, noms, proposes = [], note = '', retour, suite }) {
    Object.assign(this, { menus, navigation, jeu, appareils, retour, suite });
    const libres = appareils.proposer().filter((cle) => !proposes.includes(cle));
    this.places = noms.map((nom, i) => ({ nom, appareil: appareils.present(proposes[i]) ? proposes[i] : null, pret: false }));
    for (const place of this.places) place.appareil ??= libres.shift() ?? null;
    this.pretsA = null;
    appareils.oublier();
    menus.afficher('ecran appel', `${menus.entete(titre)}
      <div class="appeles">${this.places.map(({ nom }, i) => `<button class="nav appele" type="button" data-place="${i}" data-muet>
        <em class="jeton jeton-${COTES[i]}">J${i + 1}</em><strong>${echapper(nom)}</strong><b></b><small></small></button>`).join('<i>VS</i>')}</div>
      ${note && `<p class="info note">${echapper(note)}</p>`}
      <footer><span>${icone(0)} c’est moi, je suis prêt</span><span><kbd>◀</kbd> <kbd>▶</kbd> changer de côté</span><span>${icone(1)} annuler</span></footer>`, retour);
    navigation.ceder();
    menus.clic('.appele', (b) => this.confirmer(this.places[b.dataset.place], navigation.doigt ? ECRAN : CLAVIER));
    menus.vivant = (maintenant) => this.vivre(maintenant);
    this.maj();
  }

  vivre(maintenant) {
    const { appareils, places } = this;
    if (this.pretsA !== null) {
      if (maintenant - this.pretsA > PRETS) this.suite(places.map((p) => p.appareil));
      return;
    }
    appareils.lire(maintenant);
    for (const place of places) {
      if (!place.appareil || appareils.present(place.appareil)) continue;
      Object.assign(place, { appareil: null, pret: false });
      this.maj();
    }
    for (const cle of appareils.demandes(places.filter((p) => p.pret).map((p) => p.appareil), maintenant)) {
      const place = places.find((p) => p.appareil === cle) ?? places.find((p) => !p.appareil) ?? places.find((p) => !p.pret);
      if (place) this.confirmer(place, cle);
    }
    for (const [cle, { neufs }] of appareils.etats) {
      const place = places.find((p) => p.appareil === cle);
      if (neufs.has('gauche')) this.deplacer(cle, 0);
      if (neufs.has('droite')) this.deplacer(cle, 1);
      if (!neufs.has('retour')) continue;
      if (!place?.pret) return this.quitter();
      place.pret = false;
      this.jeu.son('retour');
      this.maj();
    }
    if (places.every((p) => p.pret)) this.pretsA = maintenant;
  }

  quitter() {
    this.jeu.son('retour');
    this.retour();
  }

  // Cet appareil prend cette place, et son joueur est prêt.
  confirmer(place, cle) {
    if (this.pretsA !== null || (place.pret && place.appareil !== cle)) return;
    const autre = this.places.find((p) => p !== place);
    if (autre.appareil === cle) {
      if (autre.pret) return; // un même appareil ne joue pas pour deux
      autre.appareil = place.appareil;
    }
    Object.assign(place, { appareil: cle, pret: true });
    this.jeu.son('pret');
    this.maj();
  }

  // Cet appareil passe de ce côté ; celui qui s'y trouvait prend sa place.
  deplacer(cle, cote) {
    const [ici, autre] = [this.places[cote], this.places[1 - cote]];
    if (ici.appareil === cle) return;
    if (autre.appareil === cle) autre.appareil = ici.appareil;
    ici.appareil = cle;
    for (const place of this.places) place.pret = false;
    this.jeu.son('curseur');
    this.maj();
  }

  maj() {
    this.menus.racine.querySelectorAll('.appele').forEach((carte, i) => {
      const { appareil, pret } = this.places[i];
      carte.classList.toggle('pret', pret);
      carte.classList.toggle('absent', !appareil);
      carte.querySelector('b').textContent = appareil ? this.appareils.nom(appareil) : 'Pas d’appareil';
      carte.querySelector('small').textContent = pret ? 'Prêt !' : appareil === CLAVIER ? 'Appuyez sur Entrée' : appareil === ECRAN ? 'Touchez ici' : appareil ? `Appuyez sur ${nomBouton(0)}` : `Branchez une manette, puis appuyez sur ${nomBouton(0)}`;
    });
  }
}
