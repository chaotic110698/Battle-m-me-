// Dégâts visibles : chaque coup marque la partie du corps touchée, et tout le corps s'abîme quand les dégâts montent.
// À 0 %, il est intact. Purement visuel : la simulation n'en sait rien.
// La carte « dégâts » d'un modèle (forge/blessures.py) dit à partir de quel niveau chaque point de sa surface est atteint.
import * as THREE from 'three';

const { damp } = THREE.MathUtils;
const OS_MAX = 29;
const REGLAGES = {
  etalement: 45, // dégâts après lesquels une partie frappée est abîmée aux deux tiers
  partout: 0.35, // part des dégâts qui se voit aussi sur le reste du corps
  maximum: 0.9, // ce que la carte place au-dessus n'est jamais atteint
  voisine: 0.3, // part d'un coup prise par la deuxième partie la plus proche
};

// `repere` : l'os qui situe la partie ; `avance` : distance offerte à celles qu'on frappe le plus souvent.
const PARTIES = [
  { repere: 'tete', avance: 0.08, os: ['tete', 'cou'] },
  { repere: 'torse', avance: 0.12, os: ['torse', 'dos2', 'claviculeG', 'claviculeD'] },
  { repere: 'dos1', avance: 0.06, os: ['dos1', 'bassin', 'sacoche'] },
  ...['G', 'D'].flatMap((c) => [
    { repere: `avant${c}`, avance: 0, os: ['bras', 'brasV', 'avant', 'avantV', 'main'].map((n) => n + c) },
    { repere: `tibia${c}`, avance: 0, os: ['cuisse', 'cuisseV', 'tibia', 'pied', 'orteils'].map((n) => n + c) },
  ]),
];

// Un fauteuil roulant et ses deux bras robotiques (fauteuil.js).
const PARTIES_MACHINE = [
  { repere: 'siege', avance: 0.12, os: ['siege'] },
  { repere: 'tuyere', avance: 0.08, os: ['chassis', 'tuyere'] },
  ...['G', 'D'].flatMap((c) => [
    { repere: `capot${c}`, avance: 0.1, os: ['capot', 'roue'].map((n) => n + c) },
    { repere: `roulette${c}`, avance: 0, os: ['fourche', 'roulette'].map((n) => n + c) },
    { repere: `tourelle${c}`, avance: 0, os: ['tourelle', 'bras'].map((n) => n + c) },
    { repere: `poignet${c}`, avance: 0, os: ['avant', 'tige1', 'tige2', 'poignet', 'doigt1', 'doigt2', 'doigt3'].map((n) => n + c) },
  ]),
];

// Deuxième valeur transmise au dessin, selon ce que le personnage a sous la peau.
const SUITES = {
  // Le métal mis à nu reste brûlant un instant.
  metal: (partie, gain, h) => Math.min(1, Math.max(0, partie.suite - h / 1.5) + gain / 9),
  // Le sang met quelques secondes à couler.
  sang: (partie, gain, h) => damp(partie.suite, partie.niveau, partie.suite > partie.niveau ? 30 : 0.4, h),
};

export class Blessures {
  // `os` : articulations du modèle, par nom ; `ordre` : leurs noms dans l'ordre du squelette.
  constructor(os, ordre, matiere) {
    this.suivre = SUITES[matiere] ?? (() => 0);
    this.total = 0;
    this.choc = null; // dernier point frappé
    this.ordre = ordre;
    this.parties = (os.chassis ? PARTIES_MACHINE : PARTIES).map(({ repere, avance, os: noms }) => ({ lieu: os[repere], avance, indices: noms.map((n) => ordre.indexOf(n)).filter((i) => i >= 0), recu: 0, gain: 0, niveau: 0, suite: 0 }));
    this.valeurs = Array.from({ length: OS_MAX }, () => new THREE.Vector2());
  }

  // Partie la plus abîmée, de 0 à 1.
  get pire() {
    return Math.max(...this.parties.map((p) => p.niveau));
  }

  // Dégâts visibles autour d'une articulation, de 0 à 1.
  niveauDe(nom) {
    return this.valeurs[this.ordre.indexOf(nom)].x;
  }

  // Ce que subissent les étoffes attachées aux épaules.
  get buste() {
    return this.parties[1];
  }

  // Sang qui a eu le temps de couler, de 0 à 1.
  get ecoulement() {
    return Math.max(...this.parties.map((p) => p.suite));
  }

  // Place, dans le monde, d'une partie abîmée : plus elle l'est, plus elle a de chances d'être choisie.
  auHasard() {
    let tirage = Math.random() * this.parties.reduce((t, p) => t + p.niveau ** 2, 0);
    const choisie = this.parties.find((p) => { tirage -= p.niveau ** 2; return tirage <= 0; }) ?? this.parties[1];
    return choisie.lieu.getWorldPosition(new THREE.Vector3());
  }

  encaisser({ x, y }) {
    this.choc = { x, y };
  }

  // Partage de nouveaux dégâts : autour du choc s'il y en a un, sinon sur tout le corps.
  repartir(gain) {
    if (!this.choc) {
      for (const p of this.parties) p.gain += gain;
      return;
    }
    const lieu = new THREE.Vector3();
    const [premiere, deuxieme] = this.parties
      .map((p) => ({ p, d: p.lieu.getWorldPosition(lieu) && Math.hypot(lieu.x - this.choc.x, lieu.y - this.choc.y) - p.avance }))
      .sort((a, b) => a.d - b.d);
    premiere.p.gain += gain * (1 - REGLAGES.voisine);
    deuxieme.p.gain += gain * REGLAGES.voisine;
  }

  maj({ regles, pourcentage, pvRestants }, h) {
    const total = regles.mode === 'pv' ? (1 - pvRestants / regles.pv) * 160 : pourcentage;
    const baisse = total < this.total; // nouvelle vie, ou replacé à l'entraînement
    if (baisse) for (const p of this.parties) p.recu *= total / this.total;
    else if (total > this.total) this.repartir(total - this.total);
    this.total = total;
    this.choc = null;
    for (const p of this.parties) {
      p.recu += p.gain;
      const cible = REGLAGES.maximum * (1 - Math.exp(-(p.recu + total * REGLAGES.partout) / REGLAGES.etalement));
      p.niveau = baisse ? cible : damp(p.niveau, cible, 16, h);
      p.suite = this.suivre(p, p.gain, h);
      p.gain = 0;
      for (const i of p.indices) this.valeurs[i].set(p.niveau, p.suite);
    }
  }
}

// ---------- dessin ----------
const SOMMETS = `
  uniform vec2 plaies[${OS_MAX}];
  varying vec2 vPlaie;`;
const SELON_OS = ['x', 'y', 'z', 'w'].map((c) => `plaies[int(skinIndex.${c})] * skinWeight.${c}`).join(' + ');

const INCLINER = `
  // Incline la surface ; \`dh\` : variation du relief, en mètres, d'un pixel au suivant.
  vec3 incliner(vec3 n, vec2 dh) {
    vec3 p = -vViewPosition;
    vec3 px = dFdx(p), py = dFdy(p);
    vec3 r1 = cross(py, n), r2 = cross(n, px);
    float det = dot(px, r1);
    dh = clamp(dh, -0.01, 0.01);
    return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
  }`;

const OUTILS = `
  varying vec2 vPlaie;
  uniform sampler2D carteDegats;
  // Déplacement dans l'image quand le regard s'enfonce de \`e\` mètres sous la surface.
  vec2 enfoncer(float e) {
    vec3 p = -vViewPosition;
    vec3 px = dFdx(p), py = dFdy(p);
    vec3 n = normalize(cross(px, py));
    vec3 vers = normalize(p);
    vec3 pas = (vers + n * dot(-n, vers)) * e / max(dot(-n, vers), 0.3);
    vec3 r1 = cross(py, n), r2 = cross(n, px);
    return clamp((dot(pas, r1) * dFdx(vMapUv) + dot(pas, r2) * dFdy(vMapUv)) / dot(px, r1), -0.02, 0.02);
  }
  ${INCLINER}`;

// Laine usée. La poussière y fait un voile sans bord net, plus discret quand l'étoffe est sombre (`avance` : de combien l'usure
// dépasse le niveau où le point se salit), et elle se froisse : `froisser` rend sa force et le creux des plis au point `p`, en mètres.
const LAINE = `
  const vec3 POUDRE = vec3(0.36, 0.31, 0.24);
  float voile(float avance) { return smoothstep(0.0, 0.6, avance); }
  float depot(vec3 couleur) { return min(0.24, 0.06 + 1.1 * couleur.g); }
  float hasard(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float bruit(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(hasard(i), hasard(i + e.yxx), f.x), mix(hasard(i + e.xyx), hasard(i + e.yyx), f.x), f.y),
      mix(mix(hasard(i + e.xxy), hasard(i + e.yxy), f.x), mix(hasard(i + e.xyy), hasard(i + e.yyy), f.x), f.y), f.z);
  }
  // Creux des faux plis, de 0 à 1 : des sillons qui se croisent.
  float faussePliure(vec3 p) {
    p += 0.035 * vec3(bruit(p * 11.0), bruit(p * 11.0 + 5.0), bruit(p * 11.0 + 9.0));
    float large = 1.0 - abs(bruit(p * vec3(13.0, 21.0, 13.0)) * 2.0 - 1.0), fin = 1.0 - abs(bruit(p * vec3(29.0, 40.0, 29.0) + 3.0) * 2.0 - 1.0);
    return large * large * 0.72 + fin * fin * 0.28;
  }
  vec2 froisser(vec3 p, float usure) {
    float fripe = smoothstep(0.03, 0.72, usure);
    return vec2(fripe, fripe > 0.0 ? faussePliure(p) : 0.0);
  }
  float ombrePlis(vec2 pli) { return 1.0 + pli.x * (0.14 - 0.58 * pli.y); }
  vec2 creuxPlis(vec2 pli) { return vec2(dFdx(pli.y), dFdy(pli.y)) * -0.0065 * pli.x; }`;
export const LAINE_USEE = `${INCLINER}${LAINE}`;

// Morceaux ajoutés au dessin de la matière : \`debut\` décide si le point existe, \`matiere\` change sa couleur,
// \`relief\` son inclinaison, \`lumiere\` ce qu'il émet, \`vernis\` ce qui reste de sa couche brillante, s'il en a une (matiere.js).
const COUCHES = {
  // Peau de synthèse : elle se troue, et le bord du trou montre son épaisseur.
  peau: {
    tete: OUTILS,
    debut: `
      float ouvert = vPlaie.x - texture2D(carteDegats, vMapUv).r; // au-dessus de 0, il n'y a plus de peau
      float tranche = 0.0;
      vec2 pente = enfoncer(0.008), gx = dFdx(vMapUv), gy = dFdy(vMapUv);
      if (ouvert > 0.0) {
        for (int i = 1; i <= 4; i++) {
          if (textureGrad(carteDegats, vMapUv + pente * float(i) * 0.25, gx, gy).r > vPlaie.x) { tranche = 1.2 - float(i) * 0.25; break; }
        }
        if (tranche == 0.0 || !gl_FrontFacing) discard;
      }`,
    matiere: `
      float roussi = smoothstep(-0.10, -0.004, ouvert);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.30, 0.20, 0.16), roussi * roussi);
      roughnessFactor = mix(roughnessFactor, 0.9, roussi);
      if (tranche > 0.0) {
        diffuseColor.rgb = mix(vec3(0.10, 0.045, 0.035), vec3(0.72, 0.47, 0.38), tranche);
        roughnessFactor = 0.55;
      }
      if (!gl_FrontFacing) { diffuseColor.rgb = vec3(0.016, 0.012, 0.011); roughnessFactor = 1.0; }`,
    relief: `
      float bord = 0.006 * smoothstep(-0.07, 0.0, ouvert);
      normal = incliner(normal, vec2(dFdx(bord), dFdy(bord)));`,
    lumiere: 'totalEmissiveRadiance += vec3(5.0, 1.0, 0.10) * vPlaie.y * vPlaie.y * smoothstep(-0.035, 0.0, ouvert);',
  },
  // Chair : l'étoffe s'ouvre sur des plaies, le casque se fêle, et le sang descend peu à peu le long du corps.
  // Carte : niveau où la surface s'ouvre (rouge), niveau où le sang l'atteint (vert), épaisseur de ce sang (bleu).
  chair: {
    tete: `${OUTILS}
  // Épaisseur 0,2 et moins : la surface est dure, elle casse sans rien montrer dessous.
  float chairDessous(vec3 plaie) { return smoothstep(0.17, 0.30, plaie.b); }
  float hauteur(vec3 plaie) {
    float ouvert = vPlaie.x - plaie.r, coulee = vPlaie.y - plaie.g;
    float film = smoothstep(0.06, 0.40, plaie.b) * smoothstep(0.0, 0.05, coulee);
    return 0.0014 * smoothstep(-0.07, 0.0, ouvert) - mix(0.0016, 0.0070, chairDessous(plaie)) * smoothstep(0.0, 0.22, ouvert)
      + film * (0.0006 + 0.0012 * plaie.b + 0.0014 * (1.0 - smoothstep(0.02, 0.10, coulee)));
  }`,
    debut: `
      vec3 plaie = texture2D(carteDegats, vMapUv).rgb;
      float ouvert = vPlaie.x - plaie.r;
      float coulee = vPlaie.y - plaie.g;
      float chair = smoothstep(0.0, 0.012 + fwidth(ouvert), ouvert);
      float sang = smoothstep(0.06, 0.28, plaie.b) * smoothstep(0.0, 0.015 + fwidth(coulee), coulee);`,
    matiere: `
      float trempe = smoothstep(0.0, 0.10, plaie.b) * smoothstep(-0.08, 0.0, coulee); // un peu d'avance sur le filet
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.26, 0.24), trempe) * (1.0 - 0.65 * smoothstep(-0.03, 0.0, ouvert));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.24, 0.010, 0.008), vec3(0.105, 0.002, 0.003), plaie.b), sang * (0.78 + 0.22 * plaie.b));
      roughnessFactor = mix(roughnessFactor, mix(0.52, 0.14, plaie.b), sang);
      vec3 fond = mix(vec3(0.42, 0.085, 0.055), vec3(0.14, 0.004, 0.004), smoothstep(0.015, 0.16, ouvert));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.010, 0.008, 0.009), fond, chairDessous(plaie)), chair);
      roughnessFactor = mix(roughnessFactor, mix(0.7, 0.20, chairDessous(plaie)), chair);
      metalnessFactor *= 1.0 - max(sang, chair);`,
    relief: `
      float ici = hauteur(plaie);
      normal = incliner(normal, vec2(
        hauteur(texture2D(carteDegats, vMapUv + dFdx(vMapUv)).rgb) - ici,
        hauteur(texture2D(carteDegats, vMapUv + dFdy(vMapUv)).rgb) - ici));`,
  },
  // Étoffe : elle se déchire sur ce qu'elle cachait, s'effiloche au bord, et la poussière s'y dépose.
  // Ce que l'électricité brûle se couvre de suie au lieu de poussière, et le bord des brûlures rougeoie.
  // Carte : niveau où elle s'ouvre (rouge), ce qu'on voit dessous (vert, voir DESSOUS dans forge/blessures.py), niveau de la poussière (bleu).
  etoffe: {
    tete: `${OUTILS}
  #ifndef TERRE
    #define TERRE vec3(0.17, 0.13, 0.095)
    #define DEPOT 0.42
    #define VOILE(avance) smoothstep(0.0, 0.35, avance)
    #define DESSOUS(nature) vec3(0.66, 0.63, 0.57)
  #endif
  float hauteur(vec3 plaie) {
    float ouvert = vPlaie.x - plaie.r;
    float fin = step(0.7, plaie.g); // cuir et visage : la marque reste en surface
    return mix(0.0034, 0.0008, fin) * smoothstep(-0.09, 0.0, ouvert) - mix(0.0105, 0.0016, fin) * smoothstep(0.0, 0.10, ouvert);
  }`,
    debut: `
      vec3 plaie = texture2D(carteDegats, vMapUv).rgb;
      float ouvert = vPlaie.x - plaie.r;
      float net = 0.010 + fwidth(ouvert);
      if (ouvert > 0.0 && plaie.g < 0.1) discard;
      float dedans = smoothstep(0.0, net, ouvert);
      float use = VOILE(vPlaie.x - plaie.b);`,
    matiere: `
      float cuir = step(0.93, plaie.g), brulure = step(0.83, plaie.g) * (1.0 - cuir), griffe = step(0.7, plaie.g) * (1.0 - cuir) * (1.0 - brulure);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(TERRE, vec3(0.016, 0.012, 0.010), brulure), use * mix(DEPOT, 0.80, brulure));
      roughnessFactor = mix(roughnessFactor, 0.95, use * 0.6);
      // Bord effiloché : les fils cassés accrochent la lumière.
      float frange = smoothstep(-0.055, 0.0, ouvert) * (1.0 - griffe) * (1.0 - brulure);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.035, frange * 0.7);
      // Dessous : du lin froissé, puis la peau éraflée quand la chemise cède à son tour.
      float froisse = 0.5 + 0.5 * sin(vMapUv.x * 520.0 + 2.6 * sin(vMapUv.y * 210.0) + 1.7 * sin(vMapUv.x * 130.0 + vMapUv.y * 90.0));
      vec3 lin = DESSOUS(plaie.g) * (0.70 + 0.30 * froisse);
      float perce = plaie.g < 0.3 ? 9.0 : plaie.g < 0.5 ? 0.30 : -1.0; // profondeur où l'on arrive à la peau
      float peau = smoothstep(perce, perce + net, ouvert);
      float erafle = smoothstep(max(perce, 0.0) + 0.16, max(perce, 0.0) + 0.24, ouvert);
      vec3 chair = mix(vec3(0.52, 0.29, 0.20), vec3(0.23, 0.012, 0.010), erafle * 0.9);
      vec3 fond = mix(lin, chair, peau) * mix(0.26, 1.0, smoothstep(0.0, 0.15, ouvert));
      fond = mix(fond, vec3(0.26, 0.018, 0.014), griffe);
      fond = mix(fond, diffuseColor.rgb * 0.55 + vec3(0.13, 0.085, 0.05), cuir);
      fond = mix(fond, vec3(0.012, 0.009, 0.008), brulure);
      diffuseColor.rgb = mix(diffuseColor.rgb, fond, dedans);
      roughnessFactor = mix(roughnessFactor, mix(0.88, 0.42, max(griffe, peau * erafle)), dedans);
      metalnessFactor *= 1.0 - max(dedans, use * 0.5);`,
    relief: `
      float ici = hauteur(plaie);
      normal = normalize(mix(normal, nonPerturbedNormal, dedans * (1.0 - cuir))); // la broderie est partie avec l'étoffe
      normal = incliner(normal, vec2(
        hauteur(texture2D(carteDegats, vMapUv + dFdx(vMapUv)).rgb) - ici,
        hauteur(texture2D(carteDegats, vMapUv + dFdy(vMapUv)).rgb) - ici));`,
    lumiere: 'totalEmissiveRadiance += vec3(1.6, 0.28, 0.03) * brulure * smoothstep(-0.02, 0.0, ouvert) * (1.0 - smoothstep(0.0, 0.05, ouvert));',
  },
  // Peau huilée : elle se ternit par plaques, des bleus la marquent, puis elle s'érafle.
  // Carte : niveau où elle s'érafle (rouge), où elle perd son huile (vert), où un bleu apparaît (bleu).
  huile: {
    tete: `${OUTILS}
  float hauteur(vec3 plaie) {
    float ouvert = vPlaie.x - plaie.r;
    return 0.0011 * smoothstep(-0.10, 0.0, ouvert) - 0.0024 * smoothstep(0.0, 0.12, ouvert);
  }`,
    debut: `
      vec3 plaie = texture2D(carteDegats, vMapUv).rgb;
      float nue = clamp(vPeau, 0.0, 1.0);
      float ouvert = vPlaie.x - plaie.r;
      float griffe = smoothstep(0.0, 0.015 + fwidth(ouvert), ouvert) * nue;
      float terne = smoothstep(0.0, 0.16, vPlaie.x - plaie.g);
      float bleu = smoothstep(0.0, 0.30, vPlaie.x - plaie.b) * nue;`,
    matiere: `
      // Sans son huile, la peau redevient mate, un peu grise, et la poussière s'y accroche.
      float gris = dot(diffuseColor.rgb, vec3(0.30, 0.59, 0.11));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(gris), diffuseColor.rgb, 0.72) * vec3(0.90, 0.85, 0.80), terne * nue);
      roughnessFactor = mix(roughnessFactor, 0.92, terne * mix(0.45, 1.0, nue));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.42, 0.52), bleu * 0.75);
      // Autour de l'éraflure, la peau est rouge ; dedans, elle est à vif.
      float irrite = smoothstep(-0.14, 0.0, ouvert) * nue;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 0.52, 0.45), irrite * 0.8);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.075, 0.050), vec3(0.16, 0.010, 0.008), smoothstep(0.02, 0.20, ouvert)), griffe);
      roughnessFactor = mix(roughnessFactor, 0.48, griffe);`,
    relief: `
      float ici = hauteur(plaie);
      normal = incliner(normal, vec2(
        hauteur(texture2D(carteDegats, vMapUv + dFdx(vMapUv)).rgb) - ici,
        hauteur(texture2D(carteDegats, vMapUv + dFdy(vMapUv)).rgb) - ici) * nue);`,
    vernis: 'material.clearcoat *= nue * (1.0 - terne) * (1.0 - griffe);', // l'huile, tant qu'il lui en reste
  },
  // Fauteuil : la peinture saute, la tôle se perce, ses plaques tombent, le cuir se fend sur sa mousse, l'écran se fêle, et la suie gagne.
  // Carte : niveau où la surface s'ouvre (rouge), niveau de la suie (bleu), et ce qu'elle est (vert, voir forge/blessures.py) :
  // 0 métal plein, 0,06 à 0,19 plaque mince selon le cran où elle tombe, 0,24 à 0,37 trou dans une telle plaque, 0,5 cuir ou gomme, 1 verre.
  tole: {
    tete: `${OUTILS}
  uniform float veille;
  float hauteur(vec3 plaie) {
    float ouvert = vPlaie.x - plaie.r;
    return mix(-0.0010, -0.0060, step(0.42, plaie.g)) * smoothstep(0.0, 0.10, ouvert) + 0.0005 * smoothstep(-0.05, 0.0, ouvert);
  }`,
    debut: `
      vec3 plaie = texture2D(carteDegats, vMapUv).rgb;
      float ouvert = vPlaie.x - plaie.r;
      // La nature d'un point ne se mélange pas à celle du voisin : elle est lue sans lissage.
      plaie.g = texelFetch(carteDegats, ivec2(fract(vMapUv) * vec2(textureSize(carteDegats, 0))), 0).g;
      float verre = step(0.75, plaie.g), souple = step(0.42, plaie.g) * (1.0 - verre), metal = 1.0 - verre - souple;
      float trou = step(0.215, plaie.g) * metal;
      if (metal > 0.5 && plaie.g > 0.035) {
        float cran = floor((plaie.g - 0.06 - 0.18 * trou) / 0.013 + 0.5);
        if (trou * ouvert > 0.0 || vPlaie.x > 0.45 + 0.045 * cran) discard;
      }
      float nu = smoothstep(0.0, 0.014 + fwidth(ouvert), ouvert);
      float suie = smoothstep(0.0, 0.36, vPlaie.x - plaie.b) * (1.0 - verre);
      float brule = smoothstep(-0.30, -0.02, ouvert) * trou; // la peinture a cloqué autour du trou`,
    matiere: `
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.034, 0.030, 0.027), suie * 0.62);
      roughnessFactor = mix(roughnessFactor, 0.90, suie * 0.75);
      metalnessFactor *= 1.0 - suie * 0.55;
      // Au bord d'un éclat on voit l'apprêt clair ; au milieu, l'acier nu, sombre là où le choc a creusé.
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.020, 0.017, 0.015), brule * 0.85);
      roughnessFactor = mix(roughnessFactor, 0.85, brule);
      float bord = smoothstep(-0.045, 0.0, ouvert) * (1.0 - nu);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.40, 0.36), bord * metal * 0.75);
      roughnessFactor = mix(roughnessFactor, 0.80, bord * metal);
      vec3 acier = mix(vec3(0.50, 0.48, 0.46), vec3(0.20, 0.17, 0.15), smoothstep(0.06, 0.42, ouvert));
      vec3 mousse = mix(vec3(0.16, 0.105, 0.045), vec3(0.62, 0.47, 0.22), smoothstep(0.0, 0.13, ouvert)) * (0.75 + 0.5 * fract(sin(dot(floor(vMapUv * 1700.0), vec2(12.9898, 78.233))) * 43758.5453));
      diffuseColor.rgb = mix(diffuseColor.rgb, metal * acier + souple * mousse + verre * vec3(0.72, 0.80, 0.84), nu);
      roughnessFactor = mix(roughnessFactor, metal * 0.42 + souple * 0.96 + verre * 0.6, nu);
      metalnessFactor = mix(metalnessFactor, metal * 0.95, nu);`,
    relief: `
      float ici = hauteur(plaie);
      normal = incliner(normal, vec2(
        hauteur(texture2D(carteDegats, vMapUv + dFdx(vMapUv)).rgb) - ici,
        hauteur(texture2D(carteDegats, vMapUv + dFdy(vMapUv)).rgb) - ici) * (1.0 - verre));`,
    lumiere: `
      totalEmissiveRadiance += diffuseColor.rgb * brille * (2.6 * veille - 1.4);
      totalEmissiveRadiance += vec3(5.0, 1.0, 0.10) * vPlaie.y * vPlaie.y * smoothstep(-0.05, 0.0, ouvert) * metal;`,
    // La laque couvre la tôle peinte, ni le cuir, ni l'écran ; elle part avec la peinture, et la suie la ternit.
    vernis: 'material.clearcoat *= metal * (1.0 - nu) * (1.0 - brule) * (1.0 - bord) * (1.0 - suie);',
  },
  // Les poils partent avec la peau qui les porte : leur attribut \`_peau\` est son seuil.
  poils: { tete: 'varying vec2 vPlaie;', debut: 'if (vPlaie.x > vPeau - 0.02) discard;' },
  // Ce que la peau cachait : dessiné seulement là où elle s'ouvre, plus sombre sous ses bords.
  robot: {
    sommets: 'attribute float _seuil;\nvarying float vSeuil;',
    corps: 'vSeuil = _seuil;',
    tete: 'varying vec2 vPlaie;\nvarying float vSeuil;',
    debut: 'float ouvert = vPlaie.x - vSeuil;\nif (ouvert < -0.25) discard;',
    matiere: 'diffuseColor.rgb *= 0.22 + 0.78 * smoothstep(-0.10, 0.12, ouvert);',
    lumiere: `
      totalEmissiveRadiance += diffuseColor.rgb * brille * 5.0;
      totalEmissiveRadiance += vec3(1.6, 0.22, 0.02) * vPlaie.y * vPlaie.y * (1.0 - smoothstep(0.0, 0.16, abs(ouvert)));`,
  },
};

// Costume de laine : il se froisse bien avant de craquer, la poussière y laisse des traces claires, et les accrocs de la veste
// montrent le pull (`tricot`, sa couleur) plutôt que la chemise.
COUCHES.laine = {
  ...COUCHES.etoffe,
  sommets: 'varying vec3 vRepos;',
  corps: 'vRepos = position;', // au repos, une unité vaut à peu près un mètre
  tete: `
  ${LAINE}
  // Claire sur la laine, la poussière est sombre sur la peau.
  #define TERRE mix(POUDRE, vec3(0.12, 0.09, 0.075), griffe)
  #define DEPOT mix(depot(diffuseColor.rgb), 0.38, griffe)
  #define VOILE(avance) voile(avance)
  #define DESSOUS(nature) (nature < 0.168 ? tricot : vec3(0.66, 0.63, 0.57))
  uniform vec3 tricot;
  varying vec3 vRepos;
  ${COUCHES.etoffe.tete}`,
  matiere: `
      vec2 pli = froisser(vRepos, vPlaie.x * (1.0 - step(0.7, plaie.g)));
      diffuseColor.rgb *= ombrePlis(pli);
      ${COUCHES.etoffe.matiere}`,
  relief: `${COUCHES.etoffe.relief}
      normal = incliner(normal, creuxPlis(pli));`,
};

// Ajoute à un programme graphique déjà préparé (modele.js) ce que montre une couche du corps.
export function abimer(shader, couche) {
  const { sommets = '', corps = '', tete, debut, matiere = '', relief = '', lumiere = '', vernis = '' } = COUCHES[couche];
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${SOMMETS}\n${sommets}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPlaie = ${SELON_OS};\n${corps}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${tete}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${debut}`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${matiere}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${relief}`)
    .replace('#include <lights_physical_fragment>', `${lumiere}\n#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n${vernis}\n#endif`);
}
