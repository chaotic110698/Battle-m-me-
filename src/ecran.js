// L'écran de jeu : sa taille, et rien qui puisse le zoomer.
// Sur iPhone, deux appuis rapprochés ou un pincement zooment la page, et window.innerWidth change avec le zoom.
// Le jeu s'en tient donc à la taille de son cadre, que le zoom ne change pas.
export const ecran = { largeur: 1280, hauteur: 720 };

export function suivreEcran(cadre) {
  const mesurer = () => {
    const { clientWidth, clientHeight } = cadre;
    if (clientWidth && clientHeight) Object.assign(ecran, { largeur: clientWidth, hauteur: clientHeight });
  };
  new ResizeObserver(mesurer).observe(cadre);
  mesurer();
}

// `enJeu()` : un combat est en cours. Un doigt n'y sert qu'à jouer ; seuls les vrais boutons (la pause) restent des boutons.
export function interdireZoom(enJeu, page = document) {
  const bloquer = (e) => { if (e.cancelable !== false) e.preventDefault(); };
  // Le pincement, dans Safari.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) page.addEventListener(type, bloquer, { passive: false });
  // La feuille de style interdit déjà ces gestes (touch-action). Safari l'oublie pour des appuis très rapides : ceci n'y manque pas.
  for (const type of ['touchstart', 'touchmove', 'touchend']) {
    page.addEventListener(type, (e) => {
      const pince = type === 'touchmove' && e.touches.length > 1;
      if (pince || (enJeu() && !e.target.closest?.('button'))) bloquer(e);
    }, { passive: false });
  }
}
