// Garde l'écran allumé : on attend quelqu'un un code à la main, ou l'on joue à la manette sans jamais toucher le téléphone.
let voulu = false;
let verrou = null;

async function demander() {
  if (!voulu || verrou || document.hidden) return;
  try {
    verrou = await navigator.wakeLock?.request('screen') ?? null;
    verrou?.addEventListener('release', () => { verrou = null; }); // le système le reprend quand la page passe derrière
    if (!voulu) laisserDormir();
  } catch { /* batterie faible, ou navigateur trop ancien : l'écran s'éteindra comme d'habitude */ }
}

export function garderEveille() {
  voulu = true;
  demander();
}

export function laisserDormir() {
  voulu = false;
  verrou?.release();
  verrou = null;
}

globalThis.document?.addEventListener('visibilitychange', demander);
