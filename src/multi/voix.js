// Annonce vocale : la voix française de l'appareil, s'il en a une. Les voix en ligne de certains navigateurs ne servent
// pas : aucun pseudo ne part sur Internet.
const synthese = globalThis.speechSynthesis;
synthese?.getVoices(); // la liste arrive un peu plus tard : on la demande dès maintenant

// Safari n'accepte de parler qu'après un premier appel pendant un vrai toucher : ce mot vide ouvre la voie.
function amorcer({ isTrusted }) {
  if (!isTrusted) return;
  removeEventListener('click', amorcer, true);
  synthese.speak(Object.assign(new SpeechSynthesisUtterance(' '), { volume: 0 }));
}
if (synthese) addEventListener('click', amorcer, true);

const locale = () => synthese?.getVoices().find((v) => v.localService && /^fr/i.test(v.lang)) ?? null;

// `volume` : de 0 à 1.
export function annoncer(texte, volume = 1) {
  const voix = locale();
  if (!voix || !volume) return false;
  synthese.cancel();
  synthese.speak(Object.assign(new SpeechSynthesisUtterance(texte), { voice: voix, lang: voix.lang, volume: Math.min(volume, 1) }));
  return true;
}

export const taire = () => synthese?.cancel();
