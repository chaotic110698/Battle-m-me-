import { STYLES, stylesPour } from '../data/manettes.js';

// Noms affichés des touches et des boutons.
const TOUCHES = {
  Space: 'Espace', ShiftLeft: 'Maj G', ShiftRight: 'Maj D', ControlLeft: 'Ctrl G', ControlRight: 'Ctrl D',
  AltLeft: 'Alt', AltRight: 'Alt Gr', Enter: 'Entrée', Tab: 'Tab', Backspace: 'Retour', CapsLock: 'Verr. maj',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
};
// Valeurs AZERTY, remplacées par la vraie disposition quand le navigateur la donne.
let disposition = new Map([['KeyA', 'q'], ['KeyQ', 'a'], ['KeyW', 'z'], ['KeyZ', 'w'], ['Semicolon', 'm']]);
globalThis.navigator?.keyboard?.getLayoutMap?.().then((d) => { disposition = d; }).catch(() => {});

export function nomTouche(code) {
  return TOUCHES[code] ?? disposition.get(code)?.toUpperCase()
    ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'Pavé ');
}

// Les boutons portent le nom et la couleur de la manette montrée : voir src/data/manettes.js.
let styles = stylesPour({});
export const stylesMontres = () => styles;
export const nomBouton = (i, style = styles.menus) => STYLES[style].boutons[i] ?? `Bouton ${i}`;

// Un bouton dans une page : il change tout seul quand on change de manette. `combat` : une commande de combat, et non de menu.
const attributs = (i, combat) => `data-nom-bouton="${i}"${combat ? ' data-combat' : ''}`;
export const icone = (i, combat = false) => {
  const style = combat ? styles.combat : styles.menus;
  const couleur = STYLES[style].couleurs[i];
  return `<kbd class="icone" ${attributs(i, combat)}${couleur ? ` style="--bouton:${couleur}"` : ''}>${nomBouton(i, style)}</kbd>`;
};
// La même chose au milieu d'une phrase, sans cadre ni couleur.
export const motBouton = (i) => `<span ${attributs(i)}>${nomBouton(i)}</span>`;

// À appeler quand la manette ou les réglages ont pu changer. Renvoie vrai si l'affichage a changé.
export function montrerStyles(nouveaux, page = globalThis.document) {
  if (Object.keys(nouveaux).every((cle) => nouveaux[cle] === styles[cle])) return false;
  styles = nouveaux;
  page?.querySelectorAll('[data-nom-bouton]').forEach((e) => {
    const style = 'combat' in e.dataset ? styles.combat : styles.menus;
    const i = Number(e.dataset.nomBouton);
    e.textContent = nomBouton(i, style);
    if (e.matches('.icone')) e.style.setProperty('--bouton', STYLES[style].couleurs[i] ?? '');
  });
  return true;
}

export const echapper = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// Une arène en quelques mots : « 7 plateformes sur 2 étages ».
export function resumeArene({ plateformes }) {
  const hautes = plateformes.filter((p) => p.type === 'traversable');
  if (!hautes.length) return 'Aucune plateforme';
  const etages = new Set(hautes.map((p) => p.y)).size;
  return `${hautes.length} plateforme${hautes.length > 1 ? 's' : ''}${etages > 1 ? ` sur ${etages} étages` : ''}`;
}
