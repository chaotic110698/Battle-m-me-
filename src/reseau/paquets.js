// Ce que deux appareils s'envoient pendant un combat : leurs commandes, image par image, en très peu d'octets.
import { intentionsVides } from '../sim/intentions.js';

// Une image de commandes tient en huit octets : cinq axes, puis des bits. Elle devient un seul nombre (BigInt), que l'on
// peut comparer, garder et envoyer tel quel.
const AXES = ['axeX', 'axeY', 'versX', 'versY', 'viseeY']; // de −1 à 1, au 127ᵉ
const APPUIS = ['saut', 'bas', 'rapide', 'puissante', 'saisie', 'speciale', 'petitSaut']; // vrais une seule image
const TENUES = ['bouclier', 'sprint', 'specialeTenu', 'rapideTenu', 'sautTenu'];
const DIRECTIONS = [null, 'gauche', 'droite', 'haut', 'bas'];
const vue = new DataView(new ArrayBuffer(8));

export function coder(intentions) {
  AXES.forEach((axe, i) => vue.setInt8(i, Math.round(Math.min(1, Math.max(-1, intentions[axe])) * 127)));
  const bits = (noms) => noms.reduce((somme, nom, i) => somme | (intentions[nom] ? 1 << i : 0), 0);
  const direction = (nom) => Math.max(0, DIRECTIONS.indexOf(intentions[nom]));
  vue.setUint8(5, bits(APPUIS));
  vue.setUint8(6, bits(TENUES) | (direction('smashTenu') << 5));
  vue.setUint8(7, direction('smashAppui') | (direction('projection') << 3) | ((Math.sign(intentions.esquive) + 1) << 6));
  return vue.getBigUint64(0);
}

export function decoder(code) {
  vue.setBigUint64(0, code);
  const intentions = intentionsVides();
  AXES.forEach((axe, i) => { intentions[axe] = vue.getInt8(i) / 127; });
  APPUIS.forEach((nom, i) => { intentions[nom] = Boolean(vue.getUint8(5) & (1 << i)); });
  TENUES.forEach((nom, i) => { intentions[nom] = Boolean(vue.getUint8(6) & (1 << i)); });
  const dernier = vue.getUint8(7);
  intentions.smashTenu = DIRECTIONS[vue.getUint8(6) >> 5] ?? null;
  intentions.smashAppui = DIRECTIONS[dernier & 7] ?? null;
  intentions.projection = DIRECTIONS[(dernier >> 3) & 7] ?? null;
  intentions.esquive = (dernier >> 6) - 1;
  return intentions;
}

export const RIEN = coder(intentionsVides());

// Ce que l'on suppose pour l'image suivante, tant qu'on ne sait pas : tout ce qui était tenu l'est encore, sans nouvel appui.
const MAINTENU = 0xffffffffff00ff00n;
export const prolonger = (code) => (code & MAINTENU) | (RIEN & 0xffn);

// Un paquet : vingt-quatre octets d'en-tête, puis huit octets par image de commandes.
const GENRE = 1;
const EN_TETE = 24;
const FIN = 32; // l'avance est donnée au 32ᵉ d'image
const AUCUNE = 0xffffffff; // image d'une empreinte qui n'existe pas encore

export function ecrirePaquet({ numero, avance, image, recues, empreinte, debut, codes }) {
  const paquet = new DataView(new ArrayBuffer(EN_TETE + codes.length * 8));
  paquet.setUint8(0, GENRE);
  paquet.setUint8(1, numero);
  paquet.setInt16(2, Math.max(-32768, Math.min(32767, Math.round(avance * FIN))));
  [image, recues, ...(empreinte ?? [AUCUNE, 0]), debut].forEach((n, i) => paquet.setUint32(4 + i * 4, n));
  codes.forEach((code, i) => paquet.setBigUint64(EN_TETE + i * 8, code));
  return new Uint8Array(paquet.buffer);
}

// `null` si ces octets ne sont pas un paquet de commandes entier.
export function lirePaquet(octets) {
  const { buffer, byteOffset, byteLength } = octets;
  if (byteLength < EN_TETE || (byteLength - EN_TETE) % 8) return null;
  const paquet = new DataView(buffer, byteOffset, byteLength);
  if (paquet.getUint8(0) !== GENRE) return null;
  const [image, recues, controle, empreinte, debut] = Array.from({ length: 5 }, (_, i) => paquet.getUint32(4 + i * 4));
  return {
    numero: paquet.getUint8(1),
    avance: paquet.getInt16(2) / FIN,
    image,
    recues,
    empreinte: controle === AUCUNE ? null : [controle, empreinte],
    debut,
    codes: Array.from({ length: (byteLength - EN_TETE) / 8 }, (_, i) => paquet.getBigUint64(EN_TETE + i * 8)),
  };
}
