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

// Noms d'une manette PS5.
const BOUTONS = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Croix ↑', 'Croix ↓', 'Croix ←', 'Croix →', 'PS', 'Pavé'];
export const nomBouton = (i) => BOUTONS[i] ?? `Bouton ${i}`;

export const echapper = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// Une arène en quelques mots : « 7 plateformes sur 2 étages ».
export function resumeArene({ plateformes }) {
  const hautes = plateformes.filter((p) => p.type === 'traversable');
  if (!hautes.length) return 'Aucune plateforme';
  const etages = new Set(hautes.map((p) => p.y)).size;
  return `${hautes.length} plateforme${hautes.length > 1 ? 's' : ''}${etages > 1 ? ` sur ${etages} étages` : ''}`;
}
