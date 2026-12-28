// Un combat joué sur deux appareils, chacun avec son propre monde. Ils ne s'envoient que des commandes.
//
// Personne n'attend personne : quand la commande de l'autre n'est pas encore là, on suppose qu'il continue ce qu'il
// faisait. Elle arrive un peu plus tard ; si l'on s'était trompé, le monde est remis comme il était à cette image-là et
// tout est rejoué jusqu'à maintenant, avant même d'être affiché. Une image dont on a toutes les commandes est « sûre » :
// elle ne changera plus, et elle est la même des deux côtés.
import { calculerExact } from '../sim/calcul.js';
import { coder, decoder, ecrirePaquet, lirePaquet, prolonger, RIEN } from './paquets.js';
import { Photographe } from './photo.js';

export const FENETRE = 14; // images que l'on ose jouer sans nouvelles de l'autre ; ensuite, on l'attend
const PAR_PAQUET = 60; // images de commandes dans un paquet, au plus
const CONTROLE = 30; // images entre deux comparaisons des deux mondes
const LISSAGE = 0.06; // part de chaque paquet dans la mesure du décalage entre les deux horloges

export class Session {
  // `moi` : ma place (0 ou 1). `delai` : images entre mon geste et son effet, ici comme chez l'autre ; il laisse à mes
  // commandes le temps d'arriver. `envoyer(octets)` : vers l'autre appareil, sans garantie. `numero` : le combientième combat.
  // `surImage(image, evenements, rejouee)` : à chaque image jouée. `surSure(image, evenements, bilan)` : quand elle est sûre.
  // `surRetour(image)` : celle-ci et les suivantes vont être rejouées. `surDesaccord()` : les deux mondes diffèrent.
  constructor({ monde, moi, delai = 2, numero = 0, envoyer, surImage = () => {}, surSure = () => {}, surRetour = () => {}, surDesaccord = () => {} }) {
    Object.assign(this, { monde, moi, delai, numero: numero % 256, envoyer, surImage, surSure, surRetour, surDesaccord });
    this.photographe = new Photographe(monde);
    this.miennes = Array(delai).fill(RIEN); // mes commandes, image par image
    this.siennes = []; // celles de l'autre, reçues dans l'ordre
    this.accuse = 0; // l'autre a reçu mes commandes jusqu'à cette image, non comprise
    this.image = 0; // la prochaine à jouer
    this.sures = 0; // toutes celles d'avant sont sûres
    this.fautive = Infinity; // la première jouée sur une supposition fausse
    this.incertaines = new Map(); // image → { photo, supposee, evenements, bilan }
    this.empreintes = new Map(); // image → [la nôtre, la sienne]
    this.derniereEmpreinte = null; // [image, la nôtre]
    this.avance = 0; // de combien d'images nous semblons devant lui, vu d'ici
    this.sonAvance = 0; // et de combien il se croit devant nous
    this.imageDistante = 0;
    this.aRepondre = false; // il vient d'envoyer des commandes : il attend de savoir si elles sont arrivées
  }

  // On ne va pas plus loin sans nouvelles de l'autre, ni après la fin du combat.
  get bloquee() {
    return this.image - this.siennes.length >= FENETRE || Boolean(this.monde.resultat);
  }

  // Le combat est fini, et plus rien ne peut y revenir.
  get finie() {
    return Boolean(this.monde.resultat) && this.sures === this.image;
  }

  // Notre horloge avance plus vite ou plus lentement que la sienne : de combien d'images sommes-nous vraiment devant ?
  // Le temps de trajet des paquets se compense entre les deux mesures.
  get ecart() {
    return (this.avance - this.sonAvance) / 2;
  }

  // À quelle vitesse jouer pour se retrouver ensemble : 1, un peu moins si l'on est devant, un peu plus si l'on est derrière.
  get allure() {
    const { ecart } = this;
    return Math.abs(ecart) < 0.6 ? 1 : 1 - Math.min(0.15, Math.max(-0.08, ecart * 0.02));
  }

  // Joue une image de plus. À n'appeler que si la session n'est pas `bloquee`.
  avancer(intentions) {
    this.miennes[this.image + this.delai] = coder(intentions);
    this.corriger();
    if (!this.monde.resultat) this.jouer(false);
    this.confirmer();
  }

  // Tient compte de ce qui vient d'arriver, sans avancer.
  rattraper() {
    this.corriger();
    this.confirmer();
  }

  corriger() {
    if (this.fautive >= this.image) return;
    const but = this.image;
    this.image = this.fautive;
    this.fautive = Infinity;
    this.photographe.revenir(this.incertaines.get(this.image).photo);
    this.surRetour(this.image);
    while (this.image < but && !this.monde.resultat) this.jouer(true);
    for (let i = this.image; i < but; i += 1) this.incertaines.delete(i); // le combat finit en fait plus tôt
  }

  jouer(rejouee) {
    const { image, monde, moi } = this;
    const supposee = this.siennes[image] ?? prolonger(this.siennes.at(-1) ?? RIEN);
    const codes = [this.miennes[image], supposee];
    const avant = monde.combattants.map((c) => [c.pourcentage, c.pvRestants]);
    const photo = this.photographe.prendre();
    calculerExact(true);
    let evenements;
    try {
      evenements = monde.avancer([codes[moi], codes[1 - moi]].map(decoder));
    } finally {
      calculerExact(false);
    }
    const bilan = monde.combattants.map(({ id, pourcentage, pvRestants, dernierAttaquant, etat }, i) => [{ id, pourcentage, pvRestants, dernierAttaquant, etat }, avant[i]]);
    this.incertaines.set(image, { photo, supposee, evenements, bilan });
    this.image += 1;
    this.surImage(image, evenements, rejouee);
  }

  confirmer() {
    if (this.fautive < this.image) return;
    while (this.sures < Math.min(this.image, this.siennes.length)) {
      const image = this.sures;
      const { photo, evenements, bilan } = this.incertaines.get(image);
      this.incertaines.delete(image);
      this.sures += 1;
      if (image % CONTROLE === 0) this.comparer(image, 0, this.photographe.empreinte(photo));
      this.surSure(image, evenements, bilan);
    }
  }

  // `cote` : 0, notre empreinte de cette image ; 1, la sienne.
  comparer(image, cote, empreinte) {
    if (!cote) this.derniereEmpreinte = [image, empreinte];
    const deux = this.empreintes.get(image) ?? [null, null];
    if (deux[cote] !== null) return; // déjà reçue
    deux[cote] = empreinte;
    this.empreintes.set(image, deux);
    if (deux[1 - cote] === null) return;
    for (const i of this.empreintes.keys()) if (i < image) this.empreintes.delete(i);
    if (deux[0] !== deux[1]) this.surDesaccord(image);
  }

  // Ce que l'autre n'a pas encore reçu. À appeler à chaque image affichée, même quand on l'attend : un paquet perdu l'est
  // sans conséquence, le suivant répète tout. Une fois le combat fini et tout reçu, on se tait.
  emettre() {
    if (this.finie && this.quitte && !this.aRepondre) return;
    this.aRepondre = false;
    const debut = Math.min(this.accuse, this.miennes.length);
    this.envoyer(ecrirePaquet({
      numero: this.numero,
      avance: this.avance,
      image: this.image,
      recues: this.siennes.length,
      empreinte: this.derniereEmpreinte,
      debut,
      codes: this.miennes.slice(debut, debut + PAR_PAQUET),
    }));
  }

  // L'autre a-t-il tout reçu ? Celui qui finit le premier continue d'émettre jusque-là.
  get quitte() {
    return this.accuse >= this.image;
  }

  recevoir(octets) {
    const paquet = lirePaquet(octets);
    if (!paquet || paquet.numero !== this.numero) return false;
    const { image, avance, recues, empreinte, debut, codes } = paquet;
    this.accuse = Math.max(this.accuse, Math.min(recues, this.miennes.length));
    this.aRepondre ||= codes.length > 0;
    codes.forEach((code, i) => {
      const quand = debut + i;
      if (quand !== this.siennes.length) return; // déjà reçue, ou il en manque avant : le paquet suivant les aura
      this.siennes.push(code);
      const jouee = this.incertaines.get(quand);
      if (jouee && jouee.supposee !== code) this.fautive = Math.min(this.fautive, quand);
    });
    if (empreinte) this.comparer(empreinte[0], 1, empreinte[1]);
    if (image >= this.imageDistante) {
      this.imageDistante = image;
      this.sonAvance = avance;
      this.avance += (this.image - image - this.avance) * LISSAGE;
    }
    return true;
  }

  // Les deux mondes diffèrent (cela ne devrait jamais arriver) : l'invité reprend celui de l'hôte, à la dernière image sûre.
  get etat() {
    const photo = this.incertaines.get(this.sures)?.photo ?? this.photographe.prendre();
    return { image: this.sures, monde: this.photographe.ecrire(photo) };
  }

  adopter({ image, monde }) {
    const but = Math.max(this.image, image);
    this.photographe.revenir(this.photographe.lire(monde));
    this.incertaines.clear();
    this.empreintes.clear();
    this.fautive = Infinity;
    Object.assign(this, { image, sures: image });
    while (this.miennes.length < image + this.delai) this.miennes.push(RIEN); // il était en avance sur nous
    this.surRetour(image);
    while (this.image < but && !this.monde.resultat && this.miennes[this.image] !== undefined) this.jouer(true);
    this.confirmer();
  }
}
