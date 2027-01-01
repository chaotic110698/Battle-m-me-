// Fichiers lourds (modèles, textures, éclairages) : une seule lecture par fichier, partagée par tous.
// Une image décodée pèse cent fois son fichier : sitôt lue, elle part dans la carte graphique et sa copie est effacée.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const FICHIERS = import.meta.glob('../assets/**/*.{glb,webp,jpg,hdr,svg}', { eager: true, query: '?url', import: 'default' });
export const adresse = (nom) => FICHIERS[`../assets/${nom}`];

const lecteur = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const enCours = new Map();
const cles = new WeakMap(); // image ou modèle → sa clé dans `enCours`
const suivi = { demandes: 0, finis: 0 };
let moteur = null;
// Donne accès à la carte graphique (branché par main.js) : les images y partent sitôt lues.
export const brancher = (rendu) => { moteur = rendu; };
export const carteGraphique = () => moteur;
// Où en sont les lectures : à garder pour mesurer un chargement à partir de maintenant.
export const releve = () => ({ ...suivi });
// Part des fichiers déjà lus, de 0 à 1, parmi ceux qui restaient à lire au `depuis` et ceux demandés ensuite.
export const avancement = ({ finis } = { finis: 0 }) => {
  const aLire = suivi.demandes - finis;
  return aLire ? (suivi.finis - finis) / aLire : 1;
};

// Garde la promesse : deux demandes du même fichier n'en lisent qu'un. Un échec pourra être retenté.
function unique(cle, lire) {
  if (!enCours.has(cle)) {
    const promesse = lire();
    suivi.demandes += 1;
    promesse.then((lu) => cles.set(lu, cle), () => enCours.delete(cle)).then(() => { suivi.finis += 1; });
    enCours.set(cle, promesse);
  }
  return enCours.get(cle);
}

export const chargerGlb = (nom) => unique(nom, () => lecteur.loadAsync(adresse(nom)));

// Rend la mémoire d'un chargement : ses images, ses modèles, son éclairage. Ses fichiers seront relus s'ils resservent.
export function rendre(charge) {
  for (const v of Object.values(charge).flat()) {
    if (v?.isTexture || v?.isWebGLRenderTarget) v.dispose();
    else if (v?.scene) v.scene.traverse((o) => o.geometry?.dispose());
    else continue;
    enCours.delete(cles.get(v));
  }
}

// `prets` : une table de chargements. Ceux dont la clé n'est pas dans `voulus` sont oubliés.
export function alleger(prets, voulus) {
  for (const [cle, charge] of prets) {
    if (voulus.includes(cle)) continue;
    rendre(charge);
    prets.delete(cle);
  }
}

// Les images se téléchargent ensemble mais se décodent quelques-unes à la fois : toutes d'un coup, un téléphone manquerait de mémoire.
const DECODEES_ENSEMBLE = 3;
let occupees = 0;
const attente = [];
async function aSonTour(tache) {
  if (occupees >= DECODEES_ENSEMBLE) await new Promise((suite) => { attente.push(suite); });
  else occupees += 1;
  try {
    return await tache();
  } finally {
    if (attente.length) attente.shift()(); // la place passe au suivant
    else occupees -= 1;
  }
}

const telecharger = async (nom) => (await fetch(adresse(nom))).blob();

// Image décodée hors du fil principal, pour ne pas figer les menus. `max` : côté maximal en pixels.
async function decoder(blob, max) {
  const options = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const entiere = await createImageBitmap(blob, options);
  if (!max || entiere.width <= max) return entiere;
  const reduite = await createImageBitmap(blob, { ...options, resizeWidth: max, resizeHeight: Math.round((max * entiere.height) / entiere.width), resizeQuality: 'high' });
  entiere.close();
  return reduite;
}

// Vue à 360° aux lumières comprimées (voir arene.js), décodée pour servir d'éclairage.
export const chargerPixels = (nom) => unique(`${nom}:pixels`, async () => {
  const source = await decoder(await telecharger(nom), 0);
  const { width: l, height: h } = source;
  const toile = Object.assign(document.createElement('canvas'), { width: l, height: h }).getContext('2d', { willReadFrequently: true });
  toile.drawImage(source, 0, 0);
  source.close();
  const { data } = toile.getImageData(0, 0, l, h);
  const table = Float32Array.from({ length: 256 }, (_, i) => {
    const e = Math.min(i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4, 0.985);
    return e / (1 - e);
  });
  const pixels = new Uint16Array(l * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < l; x += 1) {
      const de = (y * l + x) * 4;
      const vers = ((h - 1 - y) * l + x) * 4; // la première ligne d'une texture est celle du bas
      for (let c = 0; c < 3; c += 1) pixels[vers + c] = THREE.DataUtils.toHalfFloat(table[data[de + c]]);
      pixels[vers + 3] = 15360; // 1
    }
  }
  const texture = new THREE.DataTexture(pixels, l, h, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
});

// Lit une image pour soi seul : à qui la demande de la rendre. `miroir` : au-delà de ses bords gauche et droit, l'image
// continue, retournée. Tout se règle ici : l'image part aussitôt dans la carte graphique, et ne peut plus changer ensuite.
export async function lireTexture(nom, { couleur = false, miroir = false, max = 0 } = {}) {
  const blob = await telecharger(nom);
  return aSonTour(async () => {
    const image = await decoder(blob, max);
    const texture = new THREE.Texture(image);
    texture.flipY = false;
    texture.colorSpace = couleur ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = 8;
    texture.userData.cote = image.width; // l'image effacée ne le dit plus
    if (miroir) texture.wrapS = THREE.MirroredRepeatWrapping;
    texture.needsUpdate = true;
    if (moteur) {
      moteur.initTexture(texture);
      image.close();
    }
    return texture;
  });
}

// La même, partagée par tous ceux qui la demandent.
export const chargerTexture = (nom, options = {}) => unique(`${nom}:${options.max ?? 0}`, () => lireTexture(nom, options));
