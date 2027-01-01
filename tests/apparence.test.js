// Fichiers et réglages d'apparence : rien ne manque, et tous les modèles ont le squelette attendu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { PERSONNAGES } from '../src/data/personnages.js';
import { ARENES } from '../src/data/arena.js';
import { AMBIANCES } from '../src/data/ambiances.js';
import { ETOFFES } from '../src/data/etoffes.js';
import { ANIMATIONS } from '../src/data/animations.js';
import { DEJA_ECRIT, FORMULES, LECON, SIGNES, SYMBOLES } from '../src/data/ecriture.js';
import { FIGURES, TENUES } from '../src/data/figures.js';
import { sonDe } from '../src/son.js';

const chemin = (nom) => new URL(`../src/assets/${nom}`, import.meta.url);
const present = (nom) => assert.ok(existsSync(chemin(nom)), `${nom} manque`);

// Description d'un modèle (en-tête JSON du fichier .glb).
function lireGlb(nom) {
  const octets = readFileSync(chemin(nom));
  assert.equal(octets.toString('latin1', 0, 4), 'glTF', nom);
  return JSON.parse(octets.subarray(20, 20 + octets.readUInt32LE(12)));
}
const osDe = ({ skins, nodes }) => new Set(skins.flatMap((s) => s.joints).map((i) => nodes[i].name));

// Un combattant assis a un deuxième modèle : son fauteuil. C'est lui qui s'abîme.
const modelesDe = ({ style, fauteuil }) => (fauteuil ? [style, `${style}-fauteuil`] : [style]);
// Une plante n'a pas de fichier : son corps est dessiné par le code (src/render/quenouille.js).
const modelises = PERSONNAGES.filter((p) => !p.apparence.procedural);
const OS_FAUTEUIL = ['chassis', 'siege', 'tuyere', ...['capot', 'roue', 'fourche', 'roulette', 'tourelle', 'bras', 'avant', 'tige1', 'tige2', 'poignet', 'doigt1', 'doigt2', 'doigt3'].flatMap((os) => [`${os}G`, `${os}D`])];

// Formes de la main dont un personnage se sert : celles de ses poses en volume, et la main ouverte de ses coups.
function doigtsDe({ animations = {} }) {
  const texte = JSON.stringify(animations);
  const poses = Object.keys(FIGURES).filter((nom) => texte.includes(`"${nom}"`));
  return new Set([...poses.flatMap((nom) => Object.values(FIGURES[nom].bras).map(({ doigts }) => doigts)), /"main[GD]"/.test(texte) && 'ouverte'].filter(Boolean));
}

const COTES = ['clavicule', 'bras', 'brasV', 'avant', 'avantV', 'main', 'cuisse', 'cuisseV', 'tibia', 'pied', 'orteils'];
const OS_ATTENDUS = ['bassin', 'dos1', 'dos2', 'torse', 'cou', 'tete', ...COTES.flatMap((os) => [`${os}G`, `${os}D`])];

test('chaque personnage a son modèle, ses textures et ses portraits', () => {
  for (const { id, apparence } of PERSONNAGES) {
    if (!apparence.procedural) for (const modele of modelesDe(apparence)) for (const suite of ['.glb', '-couleur.webp', '-cible.webp', '-normale.webp', '-orm.webp']) present(`modeles/${modele}${suite}`);
    for (const tenue of ['', '-cible']) for (const cadre of ['tete', 'corps']) present(`portraits/${id}${tenue}-${cadre}.webp`);
  }
});

test('chaque personnage a sa façon de s\'abîmer, dans ses deux tenues', () => {
  for (const { apparence, apparenceCible } of PERSONNAGES) {
    if (!apparence.procedural) present(`modeles/${modelesDe(apparence).at(-1)}-degats.webp`);
    assert.equal(apparenceCible.matiere, apparence.matiere);
    assert.ok(['metal', 'sang', 'tissu', 'huile'].includes(apparence.matiere), apparence.style);
    // Ce qui s'arrache a la couleur de la tenue portée.
    if (['metal', 'tissu'].includes(apparence.matiere)) for (const { lambeaux } of [apparence, apparenceCible]) assert.ok(lambeaux.length >= 2, apparence.style);
  }
});

test('chaque modèle a le squelette commun et les expressions du visage', () => {
  for (const { apparence, moveset } of modelises) {
    const modele = lireGlb(`modeles/${apparence.style}.glb`);
    const os = osDe(modele);
    for (const nom of OS_ATTENDUS) assert.ok(os.has(nom), `${apparence.style} : os « ${nom} » absent`);
    const avecLame = Object.values(moveset.coups).some((c) => c.lame);
    assert.equal(os.has('arme'), avecLame, `${apparence.style} : os de l'arme`);
    const corps = modele.meshes.find((m) => m.name === 'corps');
    // Celui qui prend la pose sourit et déplie les doigts ; un culturiste bande aussi ses muscles ; un savant tire la langue,
    // hausse les sourcils, et finit débraillé.
    const pose = Object.values(moveset.animations ?? {}).some((a) => a.figure || a.figures);
    const mains = [...doigtsDe(moveset)].flatMap((forme) => ['G', 'D'].map((cote) => forme + cote));
    assert.deepEqual([...corps.extras.targetNames].sort(), ['cligne', 'effort', 'douleur', ...(pose || apparence.fauteuil ? ['sourire'] : []), ...(apparence.aura ? ['contracte'] : []), ...(apparence.savant ? ['langue', 'sourcil', 'pan'] : []), ...mains].sort(), apparence.style);
    if (apparence.savant) assert.ok(modele.meshes.find((m) => m.name === 'poils').extras.targetNames.includes('ebouriffe'), 'cheveux ébouriffés');
    // Chaque étoffe tient à un os qui existe.
    const { nappes = [], bourrelets = [] } = ETOFFES[apparence.style] ?? {};
    for (const e of [...nappes, ...bourrelets]) assert.ok(os.has(e.os), `étoffe sur « ${e.os} »`);
  }
});

test('le fauteuil a toutes les pièces que le jeu fait bouger', () => {
  for (const { apparence } of PERSONNAGES.filter((p) => p.apparence.fauteuil)) {
    const os = osDe(lireGlb(`modeles/${modelesDe(apparence).at(-1)}.glb`));
    for (const nom of OS_FAUTEUIL) assert.ok(os.has(nom), `pièce « ${nom} » absente`);
  }
});

test('les objets que sortent les personnages existent, et chaque pose qui en tient un sait comment', () => {
  for (const { apparence, moveset } of PERSONNAGES) {
    const { objets = [] } = apparence;
    for (const nom of objets) for (const suite of ['.glb', '-couleur.webp', '-normale.webp', '-orm.webp']) present(`objets/${nom}${suite}`);
    const texte = JSON.stringify(moveset.animations ?? {});
    for (const [nom, { tient = {} }] of Object.entries(FIGURES)) {
      if (!texte.includes(`"${nom}"`)) continue;
      for (const [tenue, main] of Object.entries(tient)) {
        assert.ok(TENUES[tenue] && ['A', 'B'].includes(main), nom);
        assert.ok(objets.includes(TENUES[tenue].objet ?? tenue), `${apparence.style} : « ${tenue} » de la pose « ${nom} »`);
      }
    }
    // Un coup ordinaire peut aussi se donner avec un objet.
    for (const [nom, { tient = {} }] of Object.entries(moveset.animations ?? {})) {
      for (const [tenue, main] of Object.entries(tient)) assert.ok(TENUES[tenue] && objets.includes(TENUES[tenue].objet ?? tenue) && ['G', 'D'].includes(main), `${apparence.style} : « ${tenue} » du geste « ${nom} »`);
    }
  }
});

test('chaque mise en scène existe, avec ses poses, ses sons et ses effets', () => {
  const dessins = (fichier) => {
    const source = readFileSync(new URL(`../src/render/${fichier}.js`, import.meta.url), 'utf8');
    return (nom) => assert.match(source, new RegExp(`^  ${nom}[(:]`, 'm'), `${fichier} : « ${nom} »`);
  };
  const faune = readFileSync(new URL('../src/render/faune.js', import.meta.url), 'utf8');
  const gravitation = readFileSync(new URL('../src/render/gravitation.js', import.meta.url), 'utf8');
  const [dessinee, montre] = [dessins('electricite'), dessins('phenomenes')];
  for (const { id, moveset } of PERSONNAGES) {
    const { animations = ANIMATIONS, victoires = ['victoire'], coups, bruits = {} } = moveset;
    for (const nom of [...victoires, ...(animations.entree ? ['entree'] : [])]) {
      const scene = animations[nom];
      assert.equal(scene?.type, 'suite', `${id} : ${nom}`);
      for (const [, figure] of scene.figures ?? []) assert.ok(figure === null || FIGURES[figure], `${id} : pose « ${figure} »`);
      for (const [, son] of scene.sons ?? []) assert.ok(sonDe({ type: 'son', son }), `${id} : son « ${son} »`);
      if (scene.faune) assert.ok(faune.includes(`faune === '${scene.faune}'`), `${id} : scène « ${scene.faune} »`);
      if (scene.gravite) assert.ok(gravitation.includes(`gravite === '${scene.gravite}'`), `${id} : scène « ${scene.gravite} »`);
      if (scene.foudre) dessinee(scene.foudre);
      if (scene.phenomene) montre(scene.phenomene);
    }
    // Les poses de ses gestes, et celles qu'il prend quand il fatigue.
    for (const [nom, animation] of Object.entries(animations)) {
      for (const { figures = [] } of [animation, ...(animation.selonDegats ?? [])]) for (const [, figure] of figures) assert.ok(figure === null || FIGURES[figure], `${id}, ${nom} : pose « ${figure} »`);
    }
    for (const coup of Object.values(coups)) {
      for (const [, son] of coup.sons ?? []) assert.ok(sonDe({ type: 'son', son }), `${coup.nom} : son « ${son} »`);
      if (coup.foudre) dessinee(coup.foudre);
      if (coup.phenomene) {
        montre(coup.phenomene);
        assert.ok(SYMBOLES[coup.phenomene]?.length, `${coup.nom} : aucun symbole`);
      }
    }
    for (const son of Object.values(bruits)) assert.ok(sonDe({ type: 'son', son }), `${id} : bruit « ${son} »`);
  }
});

test('chaque formule ne se sert que de signes que la main sait tracer', () => {
  const textes = [...Object.values(FORMULES), ...Object.values(SYMBOLES).flat(), ...[...DEJA_ECRIT, ...LECON].map(([texte]) => texte)];
  for (const texte of textes) {
    for (const signe of texte.replaceAll(/\\(frac|sqrt)|[\s^_{}]/g, '')) assert.ok(SIGNES[signe], `« ${signe} » de « ${texte} »`);
  }
});

// Une chevelure qui part avec la peau porte, point par point, le niveau de dégâts où elle disparaît ; à zéro, on ne la verrait jamais.
test('les cheveux qui tombent avec les dégâts sont là au début du combat', async () => {
  const source = readFileSync(new URL('../src/render/modele.js', import.meta.url), 'utf8');
  const concernes = [...source.matchAll(/^  (\w+): \{[^}\n]*poils: 'poils'/gm)].map(([, id]) => id);
  assert.ok(concernes.length);
  await MeshoptDecoder.ready;
  for (const id of concernes) {
    const octets = readFileSync(chemin(`modeles/${id}.glb`));
    const { accessors, bufferViews, meshes } = lireGlb(`modeles/${id}.glb`);
    const { count, bufferView, byteOffset = 0, componentType } = accessors[meshes.find((m) => m.name === 'poils').primitives[0].attributes._PEAU];
    const vue = bufferViews[bufferView];
    const { byteOffset: debut = 0, byteLength, byteStride, mode, filter } = vue.extensions?.EXT_meshopt_compression ?? vue;
    const binaire = 28 + octets.readUInt32LE(12);
    const lus = new Uint8Array(count * byteStride);
    MeshoptDecoder.decodeGltfBuffer(lus, count, byteStride, octets.subarray(binaire + debut, binaire + debut + byteLength), mode, filter);
    const donnees = new DataView(lus.buffer);
    assert.equal(componentType, 5123, `${id} : nombres de 16 bits`);
    const seuils = Array.from({ length: count }, (_, i) => donnees.getUint16(i * byteStride + byteOffset, true) / 65535);
    assert.ok(seuils.filter((s) => s > 0.05).length > count * 0.9, `${id} : des cheveux invisibles`);
  }
});

test('chaque arène a son décor, sa lumière et ses sons', () => {
  for (const { id } of ARENES) {
    for (const nom of ['socle.glb', ...['couleur', 'normale', 'orm', 'lumiere', 'fond', 'ambiance', 'vignette'].map((n) => `${n}.webp`)]) present(`arenes/${id}-${nom}`);
    const ambiance = AMBIANCES[id];
    assert.ok(ambiance, `ambiance de ${id}`);
    for (const cle of ['soleil', 'face', 'contre', 'image', 'air', 'sol', 'son', 'simple']) assert.ok(ambiance[cle], `${id} : ${cle}`);
  }
});
