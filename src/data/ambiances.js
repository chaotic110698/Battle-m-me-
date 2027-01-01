// Apparence des arènes : lumières, couleurs de l'image et air ambiant. La physique est dans arena.js.
// `vers` : direction de la source (x à droite, y en haut, z vers la caméra).
// `ambiance` : force de la lumière du ciel ; `fond` : clarté du panorama, assez basse pour que les combattants ressortent.
// `soleil.doux` : largeur du bord flou des ombres, en mètres.
// `lointain` : part des couleurs que perd le panorama ; les teintes des joueurs restent les plus vives de l'image.
// `brume` : couleur de l'air, en lumière réelle, et force des nappes derrière l'arène ; puis couleur (`dessous`) et force (`bas`) de l'air sous le sol.
// `parure` : pierres ou neige semées au bord du sol, voir parure.js.
// `image` : étalonnage final, voir rendu.js. `air` : particules et feux, voir air.js.
// `sol` : ce que soulèvent les chocs — poussière, débris, et lumière que reçoit la fumée à l'ombre.
// `son` : écho [durée en secondes, clarté], bruits de fond et sol sous les pas, voir son.js.
export const AMBIANCES = {
  // Couchant doré au-dessus des nuages.
  trois: {
    soleil: { vers: [-0.62, 0.62, -0.36], couleur: 0xffb878, force: 4.6, doux: 0.032 },
    face: { vers: [0.35, 0.45, 1], couleur: 0xffe3d2, force: 1.35 },
    contre: { vers: [0.9, 0.35, -0.7], couleur: 0x9fb4ff, force: 1.1 },
    ambiance: 1,
    fond: 0.62,
    lointain: 0.1,
    brume: { couleur: [0.5, 0.36, 0.44], nappes: 0.2, dessous: [0.17, 0.12, 0.23], bas: 0.5 },
    parure: { semis: { teintes: [0xa08c7c, 0x75655c], nombre: 150, taille: [0.05, 0.17] } },
    lueur: { couleur: 0x35d6ff, force: 3.4, bat: 0.18 },
    image: { exposition: 0.95, saturation: 1.1, contraste: 0.24, vignette: 0.34, halo: 0.5, moyens: [1.02, 1, 0.985], ombres: [0.95, 0.97, 1.07], clartes: [1.03, 1, 0.97] },
    air: { pollen: 0xffd9a0, herbe: true },
    sol: { poussiere: 0xe6d6d0, debris: 0x9a8068, ombre: 0x8f86a4 },
    son: { echo: [2.4, 0.22], bruits: { vent: 1 }, sol: 'pierre' },
    simple: { ciel: 0x6d5a86, horizon: 0xe8b48f, sol: 0xa08a74 },
  },
  // Nuit étoilée, braseros et pierre polie.
  plate: {
    soleil: { vers: [0.42, 0.78, -0.5], couleur: 0xb4c0ff, force: 3.4, doux: 0.04 },
    face: { vers: [-0.3, 0.45, 1], couleur: 0xffd2ac, force: 2.5 },
    contre: { vers: [-0.9, 0.3, -0.6], couleur: 0xff7ab8, force: 2.2 },
    ambiance: 1.25,
    fond: 0.62,
    lointain: 0.08,
    brume: { couleur: [0.1, 0.045, 0.15], nappes: 0.24, dessous: [0.03, 0.012, 0.06], bas: 0.4 },
    parure: { semis: { teintes: [0x6d6678, 0x4b4656], nombre: 120, taille: [0.04, 0.13] } },
    lueur: { couleur: 0xffa054, force: 1.15, bat: 0.12 },
    image: { exposition: 1.12, saturation: 1.08, contraste: 0.24, vignette: 0.36, halo: 0.42, moyens: [1.02, 1, 1.01], ombres: [0.95, 0.96, 1.08], clartes: [1.03, 1, 0.97] },
    air: { braises: 0xff9a45, feux: [-16.25, -5.4, 5.4, 16.25].map((x) => [x, 1.02, -1.5]) },
    sol: { poussiere: 0x8d8796, debris: 0x3d3944, ombre: 0x4a4264 },
    son: { echo: [1.8, 0.4], bruits: { vent: 0.35, eau: 1, feu: 1 }, sol: 'pierre' },
    simple: { ciel: 0x120d2a, horizon: 0x8a3c66, sol: 0x4a4658 },
  },
  // Matin d'hiver sur un fjord.
  duo: {
    soleil: { vers: [0.5, 0.55, -0.55], couleur: 0xffdcb0, force: 4.4, doux: 0.028 },
    face: { vers: [-0.35, 0.5, 1], couleur: 0xe6eeff, force: 1.3 },
    contre: { vers: [-0.9, 0.35, -0.6], couleur: 0x8fd0ff, force: 1 },
    ambiance: 1,
    fond: 0.7,
    lointain: 0.06,
    brume: { couleur: [0.36, 0.42, 0.47], nappes: 0.2, dessous: [0.11, 0.14, 0.13], bas: 0.35 },
    parure: { semis: { teintes: [0xf4f8ff, 0xd5e4f4], nombre: 170, taille: [0.07, 0.24], neige: true } },
    lueur: { couleur: 0xffc46a, force: 3, bat: 0.12 },
    image: { exposition: 0.92, saturation: 1.08, contraste: 0.22, vignette: 0.3, halo: 0.42, moyens: [0.99, 1, 1.015], ombres: [0.95, 1, 1.06], clartes: [1.02, 1, 0.97] },
    air: { neige: 0xffffff },
    sol: { poussiere: 0xf3f7ff, debris: 0xdfe9f5, ombre: 0x93a9c4 },
    son: { echo: [1.1, 0.16], bruits: { vent: 0.7, eau: 0.6 }, sol: 'neige' },
    simple: { ciel: 0x5f8fb0, horizon: 0xe9ddc8, sol: 0x8a6b4d },
  },
};
