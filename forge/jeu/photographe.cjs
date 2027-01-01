// Pilote le jeu dans Chromium pour préparer des images. Le jeu doit tourner (`npm run dev`), et Playwright être installé.
// usage : node photographe.cjs <arene> | poses <perso> … | teintes <perso> …
//   <arene>   sortie/vignette-<arene>.png : l'arène vide (trois, plate ou duo)
//   poses     sortie/pose-<perso>[-cible].json : la géométrie du combattant dans sa pose de studio, pour portraits.py
//   teintes   sortie/pose-<perso>-<3 à 8>.json : la même, dans ses six autres teintes ; et sortie/teinte-<modèle>-<3 à 8>.png, leurs images
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const SORTIE = path.join(process.env.FORGE ?? path.join(__dirname, '..', 'travail'), 'sortie');
const ADRESSE = process.env.JEU ?? 'http://localhost:5173/';
// Œil, puis point visé.
const VUES = { trois: [-9.5, 4.4, 21, 0.6, 2.4, 0], plate: [-10.5, 4.6, 17.5, 1.2, 1.2, 0], duo: [10.5, 4.6, 18.5, -1.2, 2.0, 0] };
const POSES = {
  stickman: { torsion: 20, buste: 13, tete: 2, epauleG: 52, coudeG: 92, epauleD: 14, coudeD: 122, hancheG: 30, genouG: 32, hancheD: -24, genouD: 18 },
  boxeur: { torsion: 24, buste: 12, tete: 6, epauleG: 46, coudeG: 98, epauleD: 14, coudeD: 122, hancheG: 26, genouG: 28, hancheD: -22, genouD: 18 },
  epeiste: { torsion: 6, buste: -3, tete: 5, epauleG: 108, coudeG: 100, epauleD: 34, coudeD: 22, poignet: 354, hancheG: 14, genouG: 8, hancheD: -13, genouD: 6 },
  gigachad: { buste: -4, epauleG: 20, coudeG: 30, epauleD: -10, coudeD: 30, hancheG: 12, genouG: 6, hancheD: -12, genouD: 6 },
  tesla: { epauleG: 70, coudeG: 96, mainG: 1, hancheG: 15, genouG: 9, hancheD: -13, genouD: 8 },
  einstein: { epauleG: 60, coudeG: 90, mainG: 1, hancheG: 14, genouG: 10, hancheD: -12, genouD: 8 },
  newton: { epauleG: 60, coudeG: 90, mainG: 1, hancheG: 14, genouG: 9, hancheD: -12, genouD: 7 },
  darwin: { epauleG: 60, coudeG: 90, mainG: 1, hancheG: 14, genouG: 9, hancheD: -12, genouD: 7 },
  // Dans son fauteuil : la place de ses deux pinces (src/data/personnages/hawking.js).
  hawking: { gx: 0.3, gy: 1.4, gz: 0.54, gp: 0.05, dx: -0.24, dy: 1.82, dz: 0.46, dp: 0.25 },
};
const TROUS = { hawking: { x: 0.3, y: 1.77, z: -0.54, rayon: 0.19 } }; // le trou noir vers lequel elles se tournent
// Pose en volume, s'il en prend une (src/data/figures.js) : son nom, ou `de` pour partir d'une autre et la retoucher.
const FIGURES = {
  gigachad: process.env.FIGURE ?? 'menton', tesla: process.env.FIGURE ?? 'spherePaume',
  einstein: { de: 'savant', tourne: 58, tronc: [5, 0, 3], tete: [-3, 4, 4], bras: { A: { poing: [0.31, -0.07, 0.19], coude: [-0.2, -0.95, 0.4], pouce: [-0.45, 0.2, 0.85], main: [0.85, 0.3, 0.35], epaule: [6, 4], doigts: 'ouverte' } } },
  newton: { de: 'pommeObserve', tourne: 46, tete: [-1, 6, 2] },
  darwin: { de: 'note', tourne: 50, tronc: [5, 0, 0], tete: [2, 6, 4] },
};
const PUITS = { einstein: { hauteur: 0.25, rayon: 0.33, astre: 0.05 } }; // la trame de l'espace, creusée par un astre au-dessus de sa main
const VISAGES = { boxeur: { effort: 0.5 }, epeiste: { effort: 0.12 }, gigachad: { sourire: 0.75 }, tesla: { sourire: 0.12 }, einstein: { sourire: 0.55 }, darwin: { sourire: 0.35 }, newton: { sourire: 0.1 } }; // expression

async function ouvrir(largeur, hauteur) {
  const navigateur = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await navigateur.newPage({ viewport: { width: largeur, height: hauteur } });
  page.setDefaultTimeout(300000);
  page.on('pageerror', (e) => console.error('erreur :', e.message));
  await page.addInitScript(() => localStorage.setItem('lmao-reglages', JSON.stringify({ qualite: 'haute', aide: false })));
  await page.goto(ADRESSE);
  return page;
}

// Ouvre un entraînement et arrête le temps : `pas(n)` avance ensuite de n images. `teinte` : celle du joueur (src/data/teintes.js).
async function entrainement(page, joueur, adversaire, arene, teinte = 0) {
  await page.waitForSelector('.demarrer');
  for (const choix of ['.demarrer', '[data-i="1"]', '[data-i="0"]', `[data-id="${arene}"]`]) await page.click(choix);
  await page.waitForSelector('.roster');
  await page.evaluate((choix) => choix.forEach((c) => document.querySelector(c).click()), [`.case[data-id="${joueur}"]`, '.camp-adversaire', `.case[data-id="${adversaire}"]`, `.teintes-joueur [data-teinte="${teinte}"]`, '.depart']);
  await page.waitForFunction(() => window.__jeu.partie);
  await page.evaluate(() => {
    const { partie } = window.__jeu;
    partie.maj = function dessiner(dt, rendu) { rendu.render(this.scene, this.camera.camera, 0); };
    window.pas = (n) => {
      for (let i = 0; i < n; i += 1) {
        partie.uneImage();
        const { acteurs } = partie;
        acteurs.forEach((c, k) => partie.vues[k].maj(c, 1, 1 / 60));
        partie.decor.maj(1 / 60, acteurs, partie.camera.centre.x);
        if (partie.scenario) partie.scenario.temps += 1 / 60;
      }
    };
  });
}

const cacher = (page) => page.addStyleTag({ content: '#menus, #curseur, #main-curseur, #hud { visibility: hidden !important; }' });
const photo = async (page, nom) => {
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(SORTIE, nom), timeout: 300000 });
  console.log(nom);
};

async function vignette(arene) {
  const page = await ouvrir(1600, 900);
  await entrainement(page, 'epeiste', 'boxeur', arene);
  await cacher(page);
  await page.evaluate(([x, y, z, cx, cy, cz]) => {
    const { partie } = window.__jeu;
    pas(90);
    for (const vue of partie.vues) for (const o of vue.objets) o.visible = false;
    for (const { maille } of partie.effets.couches) maille.visible = false; // pas de poussière oubliée
    partie.decor.maj(1 / 60, partie.monde.combattants.map(() => ({ estKO: true, x: 60, y: 60 })), 0);
    const { camera } = partie.camera;
    camera.position.set(x, y, z);
    camera.lookAt(cx, cy, cz);
    camera.updateMatrixWorld();
  }, VUES[arene]);
  await photo(page, `vignette-${arene}.png`);
  await page.context().browser().close();
}

const SUITES = ['', '-cible', '-3', '-4', '-5', '-6', '-7', '-8']; // la fin du nom des fichiers de chaque teinte

// Points déjà posés par le squelette, en mètres, avec leurs normales : Blender n'a plus qu'à éclairer.
async function poses(perso, teintes) {
  await Promise.all(teintes.map(async (teinte) => {
    const camp = teinte === 1 ? 1 : 0; // la seconde tenue est celle du mannequin
    const page = await ouvrir(640, 360);
    await entrainement(page, perso, perso, 'trois', camp ? 0 : teinte);
    const pieces = await page.evaluate(async ({ camp, pose, figure, visage, trou, puits }) => {
      const { ancrer } = await import('/src/data/squelette.js');
      const { ANIMATIONS } = await import('/src/data/animations.js');
      if (figure?.de) {
        const { FIGURES } = await import('/src/data/figures.js');
        const base = FIGURES[figure.de];
        FIGURES.studio = { ...base, ...figure, bras: { ...base.bras, ...figure.bras } };
        figure = 'studio';
      }
      const { partie } = window.__jeu;
      const vue = partie.vues[camp];
      const combattant = partie.monde.combattants[camp];
      partie.monde.combattants.forEach((c, i) => c.placer({ x: i * 2 - 1, y: 0, sens: 1 - i * 2 }));
      pas(14);
      combattant.moveset.animations = { ...(combattant.moveset.animations ?? ANIMATIONS), victoire: { type: 'suite', figure, poses: [[0, trou ? { ...ANIMATIONS.repos.pose, ...pose } : ancrer(pose)]] } };
      combattant.moveset.victoires = ['victoire'];
      partie.monde.resultat = { gagnant: camp, classement: [camp, 1 - camp] };
      partie.apresFin = 89;
      partie.surFin = () => {};
      pas(170);
      vue.modele.grimacer({ cligne: 0, douleur: 0, effort: 0, ...visage }, 5);
      if (trou) {
        vue.tient = { ...trou, part: 1 };
        for (let i = 0; i < 90; i += 1) vue.fauteuil.appliquer(vue, { ...vue.pose, ...pose }, { souffle: 0, sol: true }, 1 / 60);
      }
      vue.objet.updateMatrixWorld(true);
      const { x: ox, y: oy } = vue.objet.position;
      const sortie = [];
      const lire = (maille, nom, genre) => {
        const { position, normal, uv: carte, _peau } = maille.geometry.attributes;
        const V = maille.position.constructor;
        const [v, w, n, d] = [new V(), new V(), new V(), new V()];
        const formes = (maille.geometry.morphAttributes.normal ?? []).map((a, i) => [a, maille.morphTargetInfluences[i]]).filter(([, part]) => part);
        const piece = { nom, genre, pos: [], nor: [], uv: [], peau: [], index: [] };
        for (let k = 0; k < position.count; k += 1) {
          // La normale se déduit d'un second point, décalé le long d'elle : les deux suivent les mêmes os.
          v.fromBufferAttribute(position, k);
          n.fromBufferAttribute(normal, k);
          for (const [ecarts, part] of formes) n.addScaledVector(d.fromBufferAttribute(ecarts, k), part);
          n.normalize();
          w.copy(v).addScaledVector(n, 0.01);
          if (maille.isSkinnedMesh) {
            const base = v.clone();
            maille.applyBoneTransform(k, base);
            maille.applyBoneTransform(k, w);
            maille.getVertexPosition(k, v); // avec l'expression du visage
            w.sub(base).add(v);
          }
          v.applyMatrix4(maille.matrixWorld);
          n.subVectors(w.applyMatrix4(maille.matrixWorld), v).normalize();
          piece.pos.push(+(v.x - ox).toFixed(5), +(v.y - oy).toFixed(5), +v.z.toFixed(5));
          piece.nor.push(+n.x.toFixed(4), +n.y.toFixed(4), +n.z.toFixed(4));
          piece.uv.push(carte ? +carte.getX(k).toFixed(5) : 0, carte ? +carte.getY(k).toFixed(5) : 0);
          piece.peau.push(_peau ? +_peau.getX(k).toFixed(2) : 0);
        }
        piece.index = maille.geometry.index ? Array.from(maille.geometry.index.array) : Array.from({ length: position.count }, (_, k) => k);
        const toile = maille.material.map?.image;
        if (toile?.toDataURL) piece.dessin = toile.toDataURL('image/png');
        if (genre !== 'corps') piece.couleur = maille.material.color.toArray();
        sortie.push(piece);
      };
      for (const m of vue.modele.mailles) lire(m, m.name, 'corps');
      // Ce qu'il a en main.
      for (const [rang, { objet, part }] of vue.accessoires?.tenus ?? []) {
        objet.objet.updateMatrixWorld(true);
        if (part > 0.5) objet.objet.traverse((o) => { if (o.isMesh) { lire(o, 'objet', 'corps'); [sortie.at(-1).objet] = rang.split('/'); } });
      }
      for (const { maille } of vue.tissus?.pieces ?? []) lire(maille, 'etoffe', 'etoffe');
      for (const { maille } of vue.tissus?.fixes ?? []) {
        lire(maille, 'bourrelet', 'etoffe');
        for (const o of maille.children) lire(o, 'broche', 'metal');
      }
      const { foudre, plasmas } = vue.electricite ?? {};
      if (foudre) {
        // Les éclairs de cette image, ligne par ligne, et les boules de plasma : { x, y, z } dans le repère du portrait.
        const { position, trait } = foudre.champs;
        const lignes = [[]];
        for (let i = 0; i < foudre.pris; i += 1) {
          const [k, large] = [i * 2, trait.getY(i * 2)];
          if (large > 0 || lignes.at(-1).length) lignes.at(-1).push([position.getX(k) - ox, position.getY(k) - oy, position.getZ(k), large, trait.getZ(k)]);
          if (!large && lignes.at(-1).length > 1) lignes.push([]);
        }
        const { lieu, etat } = plasmas.champs;
        const boules = Array.from({ length: plasmas.pris }, (_, i) => [lieu.getX(i) - ox, lieu.getY(i) - oy, lieu.getZ(i), lieu.getW(i), etat.getX(i), etat.getY(i), etat.getZ(i)]);
        sortie.push({ nom: 'foudre', genre: 'foudre', lignes: lignes.filter((l) => l.length > 1), boules, couleur: vue.electricite.couleur.toArray() });
      }
      if (puits) {
        // Une nappe de cercles et de rayons, penchée vers l'objectif, que l'astre creuse en son milieu.
        const main = vue.modele.os.mainG.getWorldPosition(vue.objet.position.clone());
        const [mx, my, mz] = [main.x - ox + 0.12, main.y - oy + puits.hauteur, main.z + 0.04];
        const creux = (r) => -0.17 / Math.hypot(1, r / 0.075);
        const penche = 0.42;
        const lieu = (r, a) => {
          const [x, y, z] = [Math.cos(a) * r, creux(r), Math.sin(a) * r];
          const part = 1 - r / puits.rayon;
          return [mx + x, my + y * Math.cos(penche) - z * Math.sin(penche), mz + y * Math.sin(penche) + z * Math.cos(penche), 0.0036 + 0.0014 * part, 0.10 + 0.72 * part];
        };
        const suite = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
        const lignes = [0.085, 0.135, 0.195, 0.26, puits.rayon].map((r) => suite(72, (t) => lieu(r, t * Math.PI * 2)));
        for (let k = 0; k < 14; k += 1) lignes.push(suite(18, (t) => lieu(0.05 + (puits.rayon - 0.05) * t, (k / 14) * Math.PI * 2)));
        const y = creux(0) + puits.astre * 1.5;
        sortie.push({ nom: 'puits', genre: 'foudre', calme: true, lignes, boules: [[mx, my + y * Math.cos(penche), mz + y * Math.sin(penche), puits.astre, 1, 1, 0]], couleur: vue.energie.toArray() });
      }
      if (trou) {
        const plan = vue.rotation.rotation.y + vue.biais;
        const [cos, sin] = [Math.cos(plan), Math.sin(plan)];
        sortie.push({ nom: 'trou', genre: 'trou', pos: [trou.x * cos + trou.z * sin, trou.y, trou.z * cos - trou.x * sin], rayon: trou.rayon, couleur: vue.trou.uniforms.couleur.value.toArray() });
      }
      return sortie;
    }, { camp, pose: POSES[perso], figure: FIGURES[perso], visage: VISAGES[perso], trou: TROUS[perso], puits: PUITS[perso] });
    if (teinte > 1) pieces.push(await relire(page, perso, teinte));
    const nom = `pose-${perso}${SUITES[teinte]}.json`;
    fs.writeFileSync(path.join(SORTIE, nom), JSON.stringify(pieces));
    console.log(nom, pieces.filter((p) => p.pos || p.lignes).map((p) => `${p.nom} ${p.pos ? p.pos.length / 3 : p.lignes.length}`).join(', '));
    await page.context().browser().close();
  }));
}

// Les images que la carte graphique a calculées pour cette teinte, écrites dans des fichiers ; renvoie ses autres couleurs.
async function relire(page, perso, teinte) {
  const { images, couleurs } = await page.evaluate(async ({ perso, teinte }) => {
    const { modelePret } = await import('/src/render/modele.js');
    const { TEINTES } = await import('/src/data/teintes.js');
    const lire = (cible) => {
      const { width: l, height: h } = cible;
      const image = new ImageData(l, h);
      window.__jeu.rendu.moteur.readRenderTargetPixels(cible, 0, 0, l, h, new Uint8Array(image.data.buffer));
      const toile = Object.assign(document.createElement('canvas'), { width: l, height: h });
      toile.getContext('2d').putImageData(image, 0, 0);
      return toile.toDataURL('image/png').split(',')[1];
    };
    const charge = modelePret(perso);
    const { fond, eclat, doublure } = TEINTES[perso][teinte];
    return {
      images: [charge, charge.monture].filter(Boolean).map((c) => [c.id, lire(c[`teinte${teinte}`])]),
      couleurs: { fond: parseInt(fond.slice(1), 16), eclat, doublure },
    };
  }, { perso, teinte });
  for (const [modele, donnees] of images) fs.writeFileSync(path.join(SORTIE, `teinte-${modele}${SUITES[teinte]}.png`), Buffer.from(donnees, 'base64'));
  return { nom: 'teinte', genre: 'teinte', ...couleurs };
}

(async () => {
  const [quoi, ...persos] = process.argv.slice(2);
  fs.mkdirSync(SORTIE, { recursive: true });
  if (VUES[quoi]) await vignette(quoi);
  else if (quoi === 'poses') for (const p of persos.length ? persos : Object.keys(POSES)) await poses(p, [0, 1]);
  else if (quoi === 'teintes') {
    for (const p of persos.length ? persos : Object.keys(POSES)) {
      await poses(p, [2, 3, 4]);
      await poses(p, [5, 6, 7]);
    }
  } else throw new Error('usage : photographe.cjs trois | plate | duo | poses [perso …] | teintes [perso …]');
})().catch((e) => { console.error(e.message); process.exit(1); });
