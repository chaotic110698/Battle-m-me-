// Huit teintes par personnage, choisies avec le combattant.
// La première et la deuxième ont leur propre image, peinte par la forge. Les six autres reteignent la première à l'ouverture
// du combat (src/render/teinture.js) : pour en changer une, il suffit de changer ses couleurs ici, puis de refaire ses
// portraits (forge/README.md).
// `zones` : la nouvelle couleur des trois zones du personnage, dans l'ordre d'ORIGINES ; `machine` : celles de son fauteuil.
// `fond` : sa couleur dans les menus et les jauges. Le reste (éclairs, cape, aura…) remplace la même valeur de son apparence.

// Couleurs d'origine des zones de chaque image : ce sont elles qu'on remplace.
export const ORIGINES = {
  stickman: [0xe8641a, 0x303238, 0x18bfc6], // combinaison ; short ; gants, chaussures et liserés
  boxeur: [0x4a1290, 0xefad24, 0xe5e3df], // short ; gants ; bottes, ceinture et liserés
  epeiste: [0x1b3f86, 0x7d5230, 0xb0202f], // casaque ; cuirs, pourpoint et chapeau ; rubans
  gigachad: [0x1d1b1e, 0xe5b659, 0xddc4ae], // slip ; liseré ; bronzage
  hawking: [0x292d36, 0xbfcee5, 0x3c3f79], // veste ; chemise ; cravate
  'hawking-fauteuil': [0x103840, 0x6fffef, 0xffb165], // peinture ; voyants et filets ; foyer du propulseur
  tesla: [0x1a1a1d, 0x28282d, 0x4d505f], // costume ; gilet ; cravate
  einstein: [0x624935, 0xaaa397, 0x3b2e23], // veste ; pull ; pantalon
  darwin: [0x46341f, 0x1e1c1b, 0x2c2926], // redingote ; gilet et cravate ; pantalon
  newton: [0x2b211c, 0x513927, 0x1f1d1d], // manteau ; gilet ; culotte
  echalas: [0x76834c, 0x5e4430, 0xeda92c], // t-shirt ; pantalon ; lampe, liserés et chaussettes (dessiné par le code, lui aussi)
  quenouille: [0x54331c, 0x6f9a4a, 0xf0e2c2], // épi ; tige et feuilles ; bourre (dessinée par le code : rien à reteindre)
};

// Une couleur, plus claire ou plus sombre.
const nuance = (couleur, facteur) => [16, 8, 0].reduce((somme, k) => somme | (Math.min(255, Math.round(((couleur >> k) & 255) * facteur)) << k), 0);

// Ce qui découle des trois zones, pour que les étoffes et les morceaux arrachés s'accordent à l'image.
// `pastille` : les deux couleurs qui représentent la teinte dans les menus.
const SUITES = {
  stickman: ([corps, , accent]) => ({ accent: nuance(accent, 1.15), pastille: [corps, accent] }),
  boxeur: ([short, gants]) => ({ accent: short, gants, pastille: [short, gants] }),
  epeiste: ([casaque, , ruban]) => ({ accent: casaque, doublure: ruban, lambeaux: [casaque, 0xe6e0d2, casaque, ruban], pastille: [casaque, ruban] }),
  gigachad: ([slip, lisere, couleur]) => ({ slip, accent: lisere, couleur, pastille: [slip, lisere] }),
  hawking: ([costume, , accent], [peinture, voyant]) => ({ costume, accent, lambeaux: [peinture, 0x24282f, 0xb9bdbd, peinture], pastille: [peinture, voyant] }),
  tesla: ([costume, gilet, cravate]) => ({ costume, accent: cravate, doublure: nuance(costume, 0.72), lambeaux: [costume, 0xe9e4d8, costume, gilet], pastille: [costume, gilet] }),
  echalas: ([costume, pantalon, accent]) => ({ costume, pantalon, accent, lambeaux: [costume, pantalon, costume, accent], pastille: [costume, pantalon] }),
  quenouille: ([couleur, accent, duvet]) => ({ couleur, accent, duvet, lambeaux: [accent, duvet, couleur, duvet], pastille: [couleur, accent] }),
  darwin: ([costume, gilet]) => ({ costume, accent: gilet, doublure: nuance(costume, 0.5), lambeaux: [costume, 0xe9e4d8, costume, 0xd8c69a], pastille: [costume, gilet] }),
  newton: ([costume, gilet]) => ({ costume, accent: gilet, doublure: nuance(gilet, 0.7), lambeaux: [costume, 0xf0ebdf, costume, gilet], pastille: [costume, gilet] }),
  einstein: ([costume, pull]) => ({ costume, accent: pull, doublure: nuance(costume, 0.5), fils: nuance(costume, 1.5), lambeaux: [costume, pull, 0xe9e4d8, costume], pastille: [costume, pull] }),
};

const LISTES = {
  stickman: [
    { nom: 'Orange', pastille: [0xe8641a, 0x18bfc6] },
    { nom: 'Mannequin', pastille: [0xb1a084, 0xc02f2f] },
    { nom: 'Cobalt', zones: [0x2457d6, 0xe9e9e4, 0xffc21c], fond: '#3f74ff', eclat: 0xffd75e, crayon: 0xffcf3a },
    { nom: 'Chlorophylle', zones: [0x4fa82a, 0x20262b, 0xf4f1e6], fond: '#6fcf3e', eclat: 0xc6ff7a, crayon: 0xb8ff5a },
    { nom: 'Encre', zones: [0x202227, 0xe6e5e0, 0xe03131], fond: '#a7abbd', eclat: 0xff7a6a, crayon: 0xff4a3a },
    { nom: 'Page blanche', zones: [0xe9e6de, 0x23304f, 0x2f6bff], fond: '#dfe3f2', eclat: 0x8fb8ff, crayon: 0x5a92ff },
    { nom: 'Surligneur', zones: [0x7438d8, 0x1d1a30, 0xb4f035], fond: '#9a5cff', eclat: 0xd3ff7a, crayon: 0xc8ff3c },
    { nom: 'Gomme', zones: [0xf2649c, 0x4a2a5c, 0x46dccd], fond: '#ff7fb2', eclat: 0x9dfff0, crayon: 0x6ff5e4 },
  ],
  boxeur: [
    { nom: 'Violet', pastille: [0x4a1290, 0xefad24] },
    { nom: 'Fer et feu', pastille: [0x4e4e52, 0xbb2a2a] },
    { nom: 'Océan', zones: [0x1464c8, 0xecebe6, 0x1a2340], fond: '#2f86f0', eclat: 0x9fd0ff },
    { nom: 'Trèfle', zones: [0x12884e, 0x1e2124, 0xd8a93a], fond: '#23b56b', eclat: 0xa8ffb8 },
    { nom: 'Minuit', zones: [0x1b1c22, 0x1b1c22, 0xd9a520], fond: '#c9a24a', eclat: 0xffd06a },
    { nom: 'Ivoire', zones: [0xe9e6de, 0xc81e2c, 0xc81e2c], fond: '#ff5a64', eclat: 0xff8a7a },
    { nom: 'Braise', zones: [0xd94a12, 0x1c1d22, 0xf1e9da], fond: '#ff7a3a', eclat: 0xffa25a },
    { nom: 'Flamant', zones: [0xf2609e, 0x2fcabd, 0xf4f1ea], fond: '#ff78ae', eclat: 0x9dfff0 },
  ],
  epeiste: [
    { nom: 'Azur', pastille: [0x1b3f86, 0xd9ab4a] },
    { nom: 'Cardinal', pastille: [0xa01a20, 0x3a3638] },
    { nom: 'Forêt', zones: [0x1f6b3a, 0x7d5230, 0xd9a52a], cape: 0x17392a, fond: '#2f9a58', eclat: 0xb8ffc4 },
    { nom: 'Pourpre', zones: [0x5b2a86, 0x5a5a66, 0xc4c8d4], cape: 0x2a1840, fond: '#8f55cf', eclat: 0xd8b4ff },
    { nom: 'Corbeau', zones: [0x1e1f25, 0x45454d, 0xb0202f], cape: 0x101116, fond: '#9aa0b4', eclat: 0xff9a9a },
    { nom: 'Lys', zones: [0xe4e0d5, 0x8a6136, 0x1b3f86], cape: 0x24345c, fond: '#e6dcc0', eclat: 0xfff0c0 },
    { nom: 'Safran', zones: [0xd68a14, 0x6b4226, 0x1e6e66], cape: 0x5a2e12, fond: '#f0a92e', eclat: 0xffd884 },
    { nom: 'Lagon', zones: [0x12898c, 0x9a8160, 0xe5674a], cape: 0x123c46, fond: '#22b9bb', eclat: 0x9ffcf4 },
  ],
  gigachad: [
    { nom: 'Noir et or', pastille: [0x1d1b1e, 0xe5b659] },
    { nom: 'Rouge', pastille: [0xad1c2a, 0xdcdad6] },
    { nom: 'Royal', zones: [0x1747c4, 0xe8e8e4, 0xddc4ae], fond: '#3f74ff', eclat: 0x8fb8ff, aura: 0x2f6bff },
    { nom: 'Jade', zones: [0x0f8a5a, 0xe0b04c, 0xcdb097], fond: '#23c282', eclat: 0x8dffc8, aura: 0x1fd487 },
    { nom: 'Neige', zones: [0xecebe8, 0x1b1b20, 0xf0dccb], fond: '#d7dcec', eclat: 0xe6ecff, aura: 0xb9c8ff },
    { nom: 'Flamant', zones: [0xf0529c, 0xffe14d, 0xddc4ae], fond: '#ff70b0', eclat: 0xffa6d2, aura: 0xff4fa6 },
    { nom: 'Lingot', zones: [0xd9a21e, 0x17141c, 0xb99676], fond: '#ffc53a', eclat: 0xffdf8a, aura: 0xffb32a },
    { nom: 'Volcan', zones: [0xe4571b, 0x17141c, 0xa98467], fond: '#ff8038', eclat: 0xffb07a, aura: 0xff6a12 },
  ],
  hawking: [
    { nom: 'Nébuleuse', pastille: [0x0e5c5c, 0x6fffef] },
    { nom: 'Naine rouge', pastille: [0x5f1822, 0xadd0ff] },
    { nom: 'Saphir', zones: [0x2e3340, 0xe4e9f0, 0x2457d6], machine: [0x123a8c, 0x8fccff, 0xffb165], fond: '#4f8dff', eclat: 0x9fd0ff },
    { nom: 'Aurore', zones: [0x27362e, 0xe2eadf, 0x1f6b3a], machine: [0x0c5a34, 0x9dffb4, 0xb6ffc2], fond: '#38c27a', eclat: 0x9dffb4 },
    { nom: 'Voie lactée', zones: [0x3a3a40, 0xa9bad0, 0x7a1f26], machine: [0xcfcabd, 0x7fdcff, 0xffb165], fond: '#d9dcea', eclat: 0xffd29a },
    { nom: 'Quasar', zones: [0x2d2539, 0xe5dcf0, 0x6a34a0], machine: [0x46207a, 0xdca6ff, 0xe6b4ff], fond: '#a068ff', eclat: 0xdca6ff },
    { nom: 'Supernova', zones: [0x4a3a2c, 0xece2cc, 0xb8651b], machine: [0xa8500f, 0xffd98a, 0xffb165], fond: '#ff9440', eclat: 0xffc27a },
    { nom: 'Pulsar', zones: [0x24262c, 0xe8e6dc, 0xc99318], machine: [0xd9a31a, 0xfff0a8, 0xffb165], fond: '#f0c030', eclat: 0xffe27a },
  ],
  tesla: [
    { nom: 'Costume noir', pastille: [0x24252c, 0x7fbcff] },
    { nom: 'Bordeaux', pastille: [0x4a4038, 0x7d1f2b] },
    { nom: 'Bleu nuit', zones: [0x1b3160, 0x9fb2d2, 0xdad5c6], fond: '#5f86d8', eclat: 0x86ecff },
    { nom: 'Cendre', zones: [0x5c5f66, 0x1f2025, 0xc02634], fond: '#ff6f78', eclat: 0xff9aa0 },
    { nom: 'Exposition', zones: [0xd3cab6, 0x6b4a30, 0x35497a], fond: '#e8d9ae', eclat: 0xffe49a },
    { nom: 'Turbine', zones: [0x22442f, 0xb08a3c, 0xe6dfcf], fond: '#46b77a', eclat: 0x9dffb0 },
    { nom: 'Prune', zones: [0x61256a, 0xe3b9e6, 0xf6eef8], fond: '#c678d6', eclat: 0xffa6f0 },
    { nom: 'Haute tension', zones: [0x1d4fb8, 0xe6e6e0, 0xffc21c], fond: '#4f8dff', eclat: 0xffdf6a },
  ],
  darwin: [
    { nom: 'Redingote', pastille: [0x46341f, 0x1e1c1b] },
    { nom: 'Bouteille', pastille: [0x293a2c, 0x6c5536] },
    { nom: 'Capitaine', zones: [0x26365c, 0xc9a24a, 0x33363d], fond: '#5876c4', eclat: 0xa9c8ff },
    { nom: 'Lagune', zones: [0x2a5a5e, 0xd9cba6, 0x3a3d3c], fond: '#4fa6a8', eclat: 0x9ff0e4 },
    { nom: 'Sable', zones: [0xb49a6e, 0x4a3526, 0x5b4a38], fond: '#dcc08c', eclat: 0xffe2a0 },
    { nom: 'Basalte', zones: [0x33343a, 0x8a2f26, 0x232428], fond: '#9a9ca8', eclat: 0xff9a6a },
    { nom: 'Orchidée', zones: [0x5a3358, 0xb7c08a, 0x322b34], fond: '#b070ae', eclat: 0xe9b4ff },
    { nom: 'Écume', zones: [0xc4c2b8, 0x2f4a5c, 0x70706c], fond: '#d2d8dc', eclat: 0xdff2ff },
  ],
  echalas: [
    { nom: 'Ronde de nuit', pastille: [0x76834c, 0x5e4430] },
    { nom: 'Rouille', pastille: [0xb4503a, 0x4a5064] },
    { nom: 'Pleine lune', zones: [0x3f56a8, 0x23263c, 0xf2e6a8], fond: '#8f9cff', eclat: 0xfff2a8 },
    { nom: 'Lait chaud', zones: [0xf3e6cc, 0xa5713f, 0xd9603b], fond: '#e2c29a', eclat: 0xffe9c8 },
    { nom: 'Lagune', zones: [0x2a9d98, 0x54443a, 0xffd166], fond: '#45c4bd', eclat: 0xb0fff2 },
    { nom: 'Polochon', zones: [0xea86ac, 0x5b3a62, 0x86e0d0], fond: '#ff92c0', eclat: 0xffc8e2 },
    { nom: 'Insomnie', zones: [0x3b3f4b, 0x1a1b22, 0xe8f04a], fond: '#a9b0c4', eclat: 0xf2ff6a },
    { nom: 'Grasse matinée', zones: [0xf3ae35, 0x6a3a80, 0xfff3d0], fond: '#ffb648', eclat: 0xffe08a },
  ],
  newton: [
    { nom: 'Cambridge', pastille: [0x2b211c, 0x8e5a4a] },
    { nom: 'Woolsthorpe', pastille: [0x49342a, 0x253044] },
    { nom: 'Pomme d’api', zones: [0x7a1a20, 0xd8b45a, 0x2a2020], fond: '#d8505a', eclat: 0xffb0a0 },
    { nom: 'Royal Society', zones: [0x1f3264, 0xc9c2b0, 0x23283a], fond: '#5a7ed0', eclat: 0xa9c8ff },
    { nom: 'Verger', zones: [0x2f4a2a, 0xb98a4a, 0x2c2a24], fond: '#69a85a', eclat: 0xc8ff9a },
    { nom: 'Spectre', zones: [0x4a2c6e, 0x3aa8b0, 0x262032], fond: '#9a6ae0', eclat: 0xd8b0ff },
    { nom: 'Hôtel de la Monnaie', zones: [0xa87e34, 0x3a2418, 0x46382a], fond: '#e0b04a', eclat: 0xffe08a },
    { nom: 'Comète', zones: [0xc2c4cc, 0x2c3a5c, 0x5c6070], fond: '#ccd4e6', eclat: 0xe2efff },
  ],
  einstein: [
    { nom: 'Tweed', pastille: [0x624935, 0xaaa397] },
    { nom: 'Ardoise', pastille: [0x4f5359, 0x802f34] },
    { nom: 'Bouteille', zones: [0x2f5440, 0xd6c9a8, 0x4a3a2a], fond: '#4fa878', eclat: 0xb8ffc4 },
    { nom: 'Marine', zones: [0x2a3a66, 0xc7552b, 0x3a3d46], fond: '#5f7fd0', eclat: 0x9fc4ff },
    { nom: 'Dune', zones: [0xb39870, 0x2f4f6e, 0x54483a], fond: '#dcbf90', eclat: 0xffe0a0 },
    { nom: 'Bruyère', zones: [0x553054, 0xa3b4a0, 0x2f2833], fond: '#b070b0', eclat: 0xeab0ff },
    { nom: 'Moutarde', zones: [0x3e3a36, 0xd29a1e, 0x2b2a2c], fond: '#e8b23a', eclat: 0xffcf5e },
    { nom: 'Craie', zones: [0xc6c1b6, 0x25272d, 0x6e6a64], fond: '#d4d6de', eclat: 0xe8f0ff },
  ],
  quenouille: [
    { nom: 'Marécage', pastille: [0x54331c, 0x6f9a4a] },
    { nom: 'Tourbière', pastille: [0x3b2a33, 0x9a4038] },
    { nom: 'Brume', zones: [0x46566e, 0x8fb8c4, 0xe6f0f6], fond: '#8fb8d8', eclat: 0xbfe6ff },
    { nom: 'Automne', zones: [0xa8431a, 0xd8a02c, 0xffe9c0], fond: '#f0a03a', eclat: 0xffb84a },
    { nom: 'Planète G', zones: [0x1f5a3a, 0xa8e03a, 0xe8ffc8], fond: '#9ee84a', eclat: 0xc8ff5a },
    { nom: 'Planète C', zones: [0x5a2a86, 0x35b8b0, 0xf0d8ff], fond: '#a878f0', eclat: 0xd8a0ff },
    { nom: 'Import Italia', zones: [0xb01e2a, 0x1f8a4a, 0xfaf6ea], fond: '#ff6a5a', eclat: 0xfff0c8 },
    { nom: 'Gel', zones: [0xe4e2da, 0x5f7f92, 0xffffff], fond: '#dce8f0', eclat: 0xe8f6ff },
  ],
};

export const NOMBRE_TEINTES = 8;
export const TEINTES = Object.fromEntries(Object.entries(LISTES).map(([perso, liste]) => [
  perso, liste.map((t, teinte) => (t.zones ? { ...SUITES[perso](t.zones, t.machine), ...t, teinte } : t)),
]));

// Ce que porte ce personnage dans sa n-ième teinte. Les deux premières sont écrites en entier dans personnages.js.
export function tenue(fiche, n = 0) {
  if (n < 2) return n ? fiche.apparenceCible : fiche.apparence;
  return { ...fiche.apparence, ...TEINTES[fiche.id][n] };
}

// Les couleurs des trois zones de cette image ; `modele` : celui du personnage, ou celui de sa machine (hawking-fauteuil).
export function zonesDe(modele, n) {
  const [perso, machine] = modele.split('-');
  return TEINTES[perso]?.[n]?.[machine ? 'machine' : 'zones'];
}

// Sa couleur dans les menus et les jauges.
export const couleurDe = (fiche, n = 0) => TEINTES[fiche.id]?.[n]?.fond ?? fiche.teinte;
