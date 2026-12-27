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

const BOUTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Select', 'Start', 'L3', 'R3', 'Croix ↑', 'Croix ↓', 'Croix ←', 'Croix →'];
export const nomBouton = (i) => BOUTONS[i] ?? `Bouton ${i}`;

export const echapper = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
