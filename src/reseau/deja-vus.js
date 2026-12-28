// Une image rejouée redonne presque toujours les mêmes évènements : un coup, un saut, un pouvoir… On les a déjà vus et
// entendus. Ceux qui n'avaient pas eu lieu la première fois sont montrés, avec quelques images de retard.
const TOLERANCE = 8; // images : rejoué, un coup peut porter un peu plus tôt ou un peu plus tard
const MEMOIRE = 40; // images : bien plus que ce qui peut être rejoué

export class DejaVus {
  constructor() {
    this.vus = []; // { image, cle, douteux }
  }

  // L'image `image` et les suivantes vont être rejouées : ce qu'on y a vu n'a peut-être pas eu lieu.
  retour(image) {
    for (const vu of this.vus) if (vu.image >= image) vu.douteux = true;
  }

  // Cet évènement, à cette image, est-il à montrer ?
  nouveau(image, { type, id, auteur, son, genre }) {
    const cle = [type, id, auteur, son, genre].join();
    const vu = this.vus.find((v) => v.douteux && v.cle === cle && Math.abs(v.image - image) <= TOLERANCE);
    if (vu) {
      Object.assign(vu, { image, douteux: false });
      return false;
    }
    this.vus = this.vus.filter((v) => v.image > image - MEMOIRE);
    this.vus.push({ image, cle, douteux: false });
    return true;
  }
}
