// Compresse les fichiers de la forge vers src/assets.
// usage : node emballer.mjs <boxeur|epeiste|stickman|gigachad|hawking|tesla|einstein|boxeur-robot|hawking-fauteuil|objets|degats|zones|trois|plate|duo|effets|portraits|photos> …
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TRAVAIL = process.env.FORGE ?? fileURLToPath(new URL('../travail', import.meta.url));
const source = (nom) => `${TRAVAIL}/sortie/${nom}`;
const jeu = (nom) => fileURLToPath(new URL(`../../src/assets/${nom}`, import.meta.url));
const PERSOS = ['boxeur', 'epeiste', 'stickman', 'gigachad', 'hawking', 'tesla', 'einstein'];
const ARENES = ['trois', 'plate', 'duo'];
const OBJETS = ['bobine', 'montre', 'livre', 'violon', 'tableau', 'ampoule'];

async function webp(image, destination, options) {
  const fichier = jeu(destination);
  mkdirSync(dirname(fichier), { recursive: true });
  await image.webp({ smartSubsample: true, effort: 6, ...options }).toFile(fichier);
  console.log(destination.padEnd(34), Math.round(statSync(fichier).size / 1024), 'Ko');
}

// `fige` : un objet sans articulations ; ses pièces ne suivent aucun os.
async function modele(nom, destination, quantizePosition, fige = false) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const document = await io.read(source(nom));
  if (fige) {
    for (const noeud of document.getRoot().listNodes()) noeud.setSkin(null);
    for (const piece of document.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) for (const lien of ['JOINTS_0', 'WEIGHTS_0']) piece.setAttribute(lien, null);
  }
  await document.transform(
    dedup(),
    prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    // Les normales des formes (doigts, visage) tournent jusqu'au demi-tour : trop pour des entiers entre -1 et 1.
    quantize({ quantizePosition, quantizeNormal: 10, quantizeTexcoord: 14, quantizeGeneric: 12, patternTargets: /^POSITION$/ }),
  );
  document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  mkdirSync(dirname(jeu(destination)), { recursive: true });
  await io.write(jeu(destination), document);
}

// Occlusion (rouge), rugosité (vert) et métal (bleu) réunis dans une seule image.
async function matiere(nom, destination, quality, cote = 0) {
  const { data, info: { width, height } } = await sharp(source(`${nom}-ao.png`)).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const orm = await sharp(source(`${nom}-orm.png`)).removeAlpha().raw().toBuffer();
  for (let i = 0; i < width * height; i += 1) orm[i * 3] = data[i];
  const image = sharp(orm, { raw: { width, height, channels: 3 } });
  await webp(cote ? image.resize(cote, cote) : image, destination, { quality });
}

async function perso(nom) {
  await modele(`${nom}.glb`, `modeles/${nom}.glb`, 14);
  if (existsSync(source(`${nom}-orm.png`))) await matiere(nom, `modeles/${nom}-orm.webp`, 82); // absent : seul le maillage a été refait
  for (const [entree, sortie, quality] of [['couleur', 'couleur', 86], ['cible', 'cible', 84], ['normal', 'normale', 88], ['poils', 'poils', 88]]) {
    const fichier = source(`${nom}-${entree}.png`);
    if (existsSync(fichier)) await webp(sharp(fichier), `modeles/${nom}-${sortie}.webp`, { quality, alphaQuality: 95 });
  }
}

// Ce que le Boxeur cache sous sa peau : on ne le voit qu'à travers des trous, des images deux fois plus petites suffisent.
async function robot() {
  const nom = 'boxeur-robot';
  await modele(`${nom}.glb`, `modeles/${nom}.glb`, 14);
  await matiere(nom, `modeles/${nom}-orm.webp`, 84, 1024);
  for (const [entree, sortie, quality] of [['couleur', 'couleur', 86], ['normal', 'normale', 88]]) {
    await webp(sharp(source(`${nom}-${entree}.png`)).removeAlpha().resize(1024, 1024), `modeles/${nom}-${sortie}.webp`, { quality });
  }
}

async function arene(nom) {
  if (existsSync(source(`${nom}-socle.glb`))) {
    await modele(`${nom}-socle.glb`, `arenes/${nom}-socle.glb`, 16);
    await matiere(nom, `arenes/${nom}-orm.webp`, 80);
    for (const [entree, sortie, quality] of [['couleur', 'couleur', 86], ['normal', 'normale', nom === 'trois' ? 72 : 86], ['lumiere', 'lumiere', 92]]) {
      await webp(sharp(source(`${nom}-${entree}.png`)).removeAlpha(), `arenes/${nom}-${sortie}.webp`, { quality });
    }
  }
  // `polir.py` écrit une version nettoyée du fond des ruines.
  const fond = [`${nom}-fond-net.png`, `${nom}-fond.png`].map(source).find(existsSync);
  if (fond) await webp(sharp(fond).removeAlpha(), `arenes/${nom}-fond.webp`, { quality: 88 });
  if (existsSync(source(`${nom}-loin.png`))) await webp(sharp(source(`${nom}-loin.png`)), `arenes/${nom}-loin.webp`, { quality: 86, alphaQuality: 90 });
  if (existsSync(source(`${nom}-ambiance.png`))) await webp(sharp(source(`${nom}-ambiance.png`)).removeAlpha(), `arenes/${nom}-ambiance.webp`, { quality: 95 });
}

const taches = {
  ...Object.fromEntries(PERSOS.map((nom) => [nom, () => perso(nom)])),
  ...Object.fromEntries(ARENES.map((nom) => [nom, () => arene(nom)])),
  'boxeur-robot': robot,
  'hawking-fauteuil': () => perso('hawking-fauteuil'), // la machine a son propre squelette et ses propres images
  // Ce que les personnages sortent en jeu : une bobine, une montre.
  async objets() {
    for (const nom of OBJETS) {
      if (!existsSync(source(`objet-${nom}.glb`))) continue;
      await modele(`objet-${nom}.glb`, `objets/${nom}.glb`, 14, true);
      await matiere(`objet-${nom}`, `objets/${nom}-orm.webp`, 82);
      for (const [entree, sortie] of [['couleur', 'couleur'], ['normal', 'normale']]) await webp(sharp(source(`objet-${nom}-${entree}.png`)).removeAlpha(), `objets/${nom}-${sortie}.webp`, { quality: 86 });
    }
  },
  // Où et dans quel ordre chaque corps s'abîme.
  async degats() {
    for (const nom of [...PERSOS, 'hawking-fauteuil']) {
      if (!existsSync(source(`${nom}-degats.png`))) continue;
      const image = sharp(source(`${nom}-degats.png`));
      // Trois cartes rangées dans les couleurs : la compression ordinaire les mélangerait.
      const { channels } = await image.metadata();
      await webp(image, `modeles/${nom}-degats.webp`, channels > 1 ? { nearLossless: true, quality: 60 } : { quality: 92 });
    }
  },
  // Où sont les zones que le jeu sait reteindre : trois images grises l'une sous l'autre, donc sans couleurs à mélanger.
  async zones() {
    for (const nom of [...PERSOS, 'hawking-fauteuil']) {
      if (existsSync(source(`${nom}-zones.png`))) await webp(sharp(source(`${nom}-zones.png`)), `modeles/${nom}-zones.webp`, { quality: 82 });
    }
  },
  async effets() {
    await webp(sharp(source('effet-eclats.png')), 'effets/eclats.webp', { quality: 92 });
    await webp(sharp(source('effet-fumee.png')), 'effets/fumee.webp', { quality: 82, alphaQuality: 92 });
    await webp(sharp(source('effet-feu.png')), 'effets/feu.webp', { quality: 84, alphaQuality: 90 });
  },
  async portraits() {
    for (const nom of PERSOS.flatMap((p) => [p, `${p}-cible`, ...[3, 4, 5, 6, 7, 8].map((n) => `${p}-${n}`)])) {
      for (const [cadre, cote] of [['corps', 1200], ['tete', 320]]) {
        const fichier = source(`portrait-${nom}-${cadre}.png`);
        if (existsSync(fichier)) await webp(sharp(fichier).resize({ height: cote }), `portraits/${nom}-${cadre}.webp`, { quality: 86, alphaQuality: 92 });
      }
    }
  },
  async photos() {
    if (existsSync(source('accueil.png'))) await webp(sharp(source('accueil.png')).resize(1600, 900), 'ecran/accueil.webp', { quality: 80 });
    for (const nom of ARENES) if (existsSync(source(`vignette-${nom}.png`))) await webp(sharp(source(`vignette-${nom}.png`)).resize(1280, 720), `arenes/${nom}-vignette.webp`, { quality: 78 });
  },
};

for (const nom of process.argv.slice(2)) {
  if (!taches[nom]) throw new Error(`« ${nom} » : inconnu. Au choix : ${Object.keys(taches).join(', ')}`);
  await taches[nom]();
}
