// Photographier un combat pour pouvoir y revenir : quand la commande de l'autre joueur arrive après l'image où elle devait
// servir, on remet tout comme c'était et on rejoue depuis là (session.js). Rien n'est cité ici : tout ce que l'on peut
// atteindre depuis le monde est photographié, sauf ce qui ne change jamais pendant un combat (l'arène, les règles, les
// movesets). Un nouveau personnage, ou une nouvelle donnée, n'y demande donc rien.
const estObjet = (v) => v !== null && typeof v === 'object';
const vue = new DataView(new ArrayBuffer(8));
const PARTICULIERS = { undefined, NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity, '-0': -0 }; // que JSON ne sait pas écrire

export class Photographe {
  constructor(monde) {
    this.monde = monde;
    this.figes = new Map(); // ce qui ne change jamais → son numéro, le même sur les deux appareils
    const figer = (o) => {
      if (!estObjet(o) || this.figes.has(o)) return;
      this.figes.set(o, this.figes.size);
      Object.values(o).forEach(figer);
    };
    [monde.arene, monde.regles, ...monde.combattants.map((c) => c.moveset)].forEach(figer);
  }

  // Une photo : { objet → ce qu'il contenait }, dans l'ordre où on les atteint. Les objets eux-mêmes ne sont pas recopiés :
  // en y revenant, l'affichage retrouve les siens.
  prendre() {
    const photo = new Map();
    const voir = (o) => {
      if (!estObjet(o) || photo.has(o) || this.figes.has(o)) return;
      const contenu = o instanceof Set || Array.isArray(o) ? [...o] : { ...o };
      photo.set(o, contenu);
      for (const cle in contenu) voir(contenu[cle]);
    };
    voir(this.monde);
    return photo;
  }

  revenir(photo) {
    for (const [o, contenu] of photo) {
      if (Array.isArray(o)) o.splice(0, o.length, ...contenu);
      else if (o instanceof Set) {
        o.clear();
        contenu.forEach((v) => o.add(v));
      } else {
        for (const cle in o) if (!(cle in contenu)) delete o[cle];
        Object.assign(o, contenu);
      }
    }
  }

  // Un nombre qui résume une photo : s'il diffère entre les deux appareils, ils ne voient plus le même combat.
  empreinte(photo) {
    const numeros = new Map();
    let n = 0x811c9dc5;
    const noter = (mot) => { n = Math.imul(n ^ mot, 0x01000193) >>> 0; };
    const texte = (s) => { for (let i = 0; i < s.length; i += 1) noter(s.charCodeAt(i)); };
    const voir = (v) => {
      if (typeof v === 'number') {
        vue.setFloat64(0, v || 0); // −0 et 0 se valent
        noter(vue.getUint32(0));
        noter(vue.getUint32(4));
      } else if (!estObjet(v)) texte(String(v));
      else if (this.figes.has(v)) noter(this.figes.get(v));
      else if (numeros.has(v)) noter(numeros.get(v));
      else {
        numeros.set(v, numeros.size);
        const contenu = photo.get(v);
        for (const cle of Object.keys(contenu).sort()) {
          texte(cle);
          voir(contenu[cle]);
        }
      }
    };
    voir(this.monde);
    return n;
  }

  // Une photo que l'on peut envoyer : du texte. L'autre appareil la relit avec `lire`.
  ecrire(photo) {
    const numeros = new Map([...photo.keys()].map((o, i) => [o, i]));
    const coder = (v) => {
      if (estObjet(v)) return this.figes.has(v) ? [1, this.figes.get(v)] : [0, numeros.get(v)];
      const nom = Object.is(v, -0) ? '-0' : String(v);
      return typeof v !== 'string' && nom in PARTICULIERS ? [2, nom] : v;
    };
    return JSON.stringify([...photo].map(([o, contenu]) => [
      Array.isArray(o) ? 'liste' : o instanceof Set ? 'ensemble' : 'objet',
      Array.isArray(contenu) ? contenu.map(coder) : Object.fromEntries(Object.entries(contenu).map(([cle, v]) => [cle, coder(v)])),
    ]));
  }

  // Le monde et ses combattants restent les nôtres ; tout le reste est neuf.
  lire(texte) {
    const noeuds = JSON.parse(texte);
    const figes = [...this.figes.keys()];
    const { combattants } = this.monde;
    const objets = noeuds.map(([genre]) => (genre === 'liste' ? [] : genre === 'ensemble' ? new Set() : {}));
    objets[0] = this.monde;
    const [, liste] = noeuds[0][1].combattants;
    noeuds[liste][1].forEach(([, i], rang) => { objets[i] = combattants[rang]; });
    const decoder = (v) => (!Array.isArray(v) ? v : v[0] === 0 ? objets[v[1]] : v[0] === 1 ? figes[v[1]] : PARTICULIERS[v[1]]);
    return new Map(noeuds.map(([, contenu], i) => [
      objets[i],
      Array.isArray(contenu) ? contenu.map(decoder) : Object.fromEntries(Object.entries(contenu).map(([cle, v]) => [cle, decoder(v)])),
    ]));
  }
}
