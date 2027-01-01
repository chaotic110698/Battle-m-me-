// Étoffes des personnages réalistes. Coordonnées au repos, en mètres :
// x vers l'avant, y vers le haut, z vers la droite du personnage ; `os` : articulation qui les porte.
// `attache` : ligne tenue par le corps, en arc (degrés, 0 = plein dos) ou entre deux points.
// `teinte` et `doublure` : nom d'une couleur de l'apparence (personnages.js) ou valeur fixe.
// `usure` : déchirures et taches que les dégâts font apparaître (carteUsure, tissu.js).
// `plafond` : elle ne remonte pas plus haut que cela au-dessus de son attache (m), à cause de ce qu'il porte sur le dos.
// `devant` : jusqu'où elle peut passer devant le milieu de son attache (m). `basque` : cousue au bas d'un vêtement ; ses
// points viennent du modèle. `tissage` : tweed à chevrons, avec sa poche.
export const ETOFFES = {
  epeiste: {
    nappes: [
      {
        os: 'torse', arc: { centre: [0, 1.482, 0], rayons: [0.112, 0.17], ouverture: 84, monte: 0.022 },
        colonnes: 9, rangs: 11, longueur: 0.98, bas: 0.92, teinte: 'cape', doublure: 'doublure', galon: 0xd9ab4a,
        air: 3.4, vent: 2.4, poids: 1.15, usure: { graine: 77, accrocs: 7, trous: 7, franges: 0.5 },
      },
    ],
    bourrelets: [{ os: 'torse', arc: { centre: [0, 1.488, 0], rayons: [0.110, 0.168], ouverture: 98, monte: 0.024 }, rayon: 0.021, teinte: 'cape', broches: 0xd9ab4a }],
    corps: 'habit',
  },
  stickman: {
    sansCible: true, // le mannequin d'entraînement n'a pas d'écharpe
    nappes: [
      { os: 'torse', de: [-0.075, 1.475, -0.075], a: [-0.082, 1.468, 0.035], colonnes: 4, rangs: 10, longueur: 0.66, bas: 0.17, teinte: 'accent', bandes: 0xffffff, air: 6, vent: 4.2, poids: 0.75, usure: { graine: 5, accrocs: 2, trous: 2, franges: 0.62, taches: 7 } },
      { os: 'torse', de: [-0.080, 1.470, -0.020], a: [-0.066, 1.475, 0.080], colonnes: 4, rangs: 8, longueur: 0.47, bas: 0.16, teinte: 'accent', bandes: 0xffffff, air: 6, vent: 3.4, poids: 0.85, usure: { graine: 19, accrocs: 2, trous: 2, franges: 0.56, taches: 6 } },
      { os: 'tete', de: [-0.126, 1.745, -0.012], a: [-0.126, 1.720, 0.006], colonnes: 2, rangs: 7, longueur: 0.33, bas: 0.052, teinte: 'accent', air: 6, vent: 4.6, poids: 0.7 },
      { os: 'tete', de: [-0.126, 1.738, 0.004], a: [-0.126, 1.715, 0.016], colonnes: 2, rangs: 6, longueur: 0.25, bas: 0.048, teinte: 'accent', air: 6, vent: 3.8, poids: 0.8 },
    ],
    bourrelets: [
      { os: 'torse', arc: { centre: [0.020, 1.462, 0], rayons: [0.088, 0.104], ouverture: 180, monte: -0.012 }, rayon: 0.036, teinte: 'accent' },
      { os: 'torse', arc: { centre: [0.026, 1.492, 0], rayons: [0.080, 0.092], ouverture: 180, monte: 0.010 }, rayon: 0.030, teinte: 'accent' },
    ],
    corps: 'maillot',
  },
  // Les basques de la redingote : deux pans fendus dans le dos, cousus à la taille de la veste. Ils passent sous la bobine.
  tesla: {
    nappes: [[-104, 5], [-5, 104]].map((ouverture, i) => ({
      os: 'dos1', arc: { centre: [-0.012, 1.124, 0], rayons: [0.0815, 0.1715], ouverture }, colonnes: 7, rangs: 9, longueur: 0.47, bas: 0.36,
      teinte: 'costume', doublure: 'doublure', air: 2.2, vent: 1.5, poids: 1.35, plafond: 0.012, usure: { graine: 41 + i * 22, accrocs: 4, trous: 3, franges: 0.60, debut: 0.34 },
    })),
    corps: 'redingote',
  },
  // Le bas de la veste, du devant au milieu du dos de chaque côté : déboutonnée, elle s'ouvre et bat quand il court.
  // Une longue redingote ouverte : deux pans qui font presque le tour de la taille.
  darwin: {
    nappes: [[-138, 4], [-4, 138]].map((ouverture, i) => ({
      os: 'dos1', arc: { centre: [-0.006, 1.126, 0], rayons: [0.098, 0.172], ouverture }, colonnes: 9, rangs: 10, longueur: 0.56, bas: 0.40,
      teinte: 'costume', doublure: 'doublure', air: 2.3, vent: 1.4, poids: 1.4, plafond: 0.012, usure: { graine: 59 + i * 22, accrocs: 5, trous: 3, franges: 0.55, debut: 0.32 },
    })),
    corps: 'redingote',
  },
  // Le long manteau du XVIIe : il s'évase sous la taille et descend aux genoux.
  newton: {
    nappes: [[-140, 4], [-4, 140]].map((ouverture, i) => ({
      os: 'dos1', arc: { centre: [-0.006, 1.126, 0], rayons: [0.098, 0.172], ouverture }, colonnes: 9, rangs: 10, longueur: 0.60, bas: 0.38,
      teinte: 'costume', doublure: 'doublure', air: 2.2, vent: 1.4, poids: 1.5, plafond: 0.012, usure: { graine: 67 + i * 20, accrocs: 5, trous: 3, franges: 0.55, debut: 0.32 },
    })),
    corps: 'redingote',
  },
  einstein: {
    nappes: [0, 1].map((basque) => ({
      os: 'dos1', basque, rangs: 7, longueur: 0.265, bas: 0.46, teinte: 'costume', doublure: 'doublure', air: 2.0, vent: 1.0, poids: 1.7, plafond: 0.01, devant: 0.2,
      tissage: { fils: 'fils', poche: basque ? [0.42, 0.78] : [0.22, 0.58] }, usure: { graine: 53 + basque * 18, accrocs: 3, franges: 0.95, debut: 0.55, poussiere: true },
    })),
    corps: 'veston',
  },
};

// Volumes que les étoffes ne traversent pas : [os, point] à chaque bout, puis rayon.
const jambes = (r1, r2) => ['G', 'D'].flatMap((c) => {
  const z = c === 'G' ? -1 : 1;
  return [
    [[`cuisseV${c}`, [0.0, 0.93, z * 0.105]], [`tibia${c}`, [0.03, 0.53, z * 0.146]], r1],
    [[`tibia${c}`, [0.03, 0.53, z * 0.146]], [`pied${c}`, [-0.01, 0.10, z * 0.16]], r2],
  ];
});
const buste = (r) => [-1, 1].map((z) => [['dos1', [-0.005, 1.0, z * 0.075]], ['torse', [0.0, 1.41, z * 0.085]], r]);
export const VOLUMES = {
  // Le chapeau aussi : la cape ne passe pas par-dessus.
  habit: [...buste(0.112), [['tete', [0, 1.76, 0]], ['tete', [0, 1.79, 0]], 0.20], [['bassin', [0, 0.95, 0]], ['bassin', [0, 0.70, 0]], 0.185], ...jambes(0.112, 0.085)],
  redingote: [...buste(0.092), [['bassin', [0, 0.95, 0]], ['bassin', [0, 0.72, 0]], 0.140], ...jambes(0.098, 0.080)],
  veston: [...[-1, 1].map((z) => [['dos1', [0.022, 1.02, z * 0.070]], ['bassin', [0.006, 0.80, z * 0.078]], 0.112]), ...jambes(0.092, 0.075)],
  maillot: [...buste(0.098), [['bassin', [0, 0.95, 0]], ['bassin', [0, 0.72, 0]], 0.155], [['tete', [0.03, 1.62, 0]], ['tete', [0.05, 1.68, 0]], 0.135], ...jambes(0.095, 0.075)],
};
