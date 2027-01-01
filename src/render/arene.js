// Décor d'une arène : panorama lointain, terrain sculpté, lumières et air ambiant.
// Le panorama, le terrain et sa lumière indirecte sont calculés à l'avance (assets/arenes) ; le soleil,
// les ombres et les reflets le sont ici. Sans ces fichiers, un décor simple garde le jeu jouable.
import * as THREE from 'three';
import { AMBIANCES } from '../data/ambiances.js';
import { creerAir } from './air.js';
import { CREUX } from './matiere.js';
import { creerParure } from './parure.js';
import { adresse, alleger, chargerGlb, chargerPixels, chargerTexture } from './ressources.js';

const OEIL = new THREE.Vector3(0, 4, 21); // d'où le panorama a été calculé : la place moyenne de la caméra
const CHAMP = { gauche: -50, droite: 50, bas: -30, haut: 28 }; // degrés couverts par l'image
const DEBORD = 0.3; // au-delà, l'image continue en miroir (écrans très larges)
const ZONE_OMBRE = { bas: -1.4, haut: 8.5, fond: -2.2, devant: 1.8, cote: 1.2 }; // autour du grand sol
const prets = new Map();

// Charge une arène ; ensuite `creerDecor` l'utilise aussitôt. Côté maximal des images : `max` pour le terrain, `lointain` pour le panorama.
export async function chargerArene(id, { max = 0, lointain = 0 } = {}) {
  if (prets.has(id) || !adresse(`arenes/${id}-fond.webp`)) return;
  const carte = (nom, options) => adresse(`arenes/${id}-${nom}.webp`) && chargerTexture(`arenes/${id}-${nom}.webp`, options);
  const [fond, loin, flux, socle, couleur, normale, orm, lumiere, ambiance] = await Promise.all([
    ...['fond', 'loin', 'flux'].map((nom) => carte(nom, { couleur: nom !== 'flux', miroir: true, max: lointain })),
    adresse(`arenes/${id}-socle.glb`) && chargerGlb(`arenes/${id}-socle.glb`),
    carte('couleur', { couleur: true, max }), carte('normale', { max }), carte('orm', { max }), carte('lumiere', { couleur: true }),
    adresse(`arenes/${id}-ambiance.webp`) && chargerPixels(`arenes/${id}-ambiance.webp`),
  ]);
  if (socle) preparerSocle(socle.scene);
  if (lumiere) lumiere.channel = 1;
  prets.set(id, { fond, loin, flux, socle, couleur, normale, orm, lumiere, ambiance });
}

export const oublierArenes = (sauf = []) => alleger(prets, sauf);

// Le grand sol est fait de deux travées identiques. Elles partagent sommets et textures, mais chacune a sa propre
// lumière, rangée dans une moitié de l'image : seules ses coordonnées dans cette image changent.
function preparerSocle(scene) {
  const faites = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || o.userData.genre === 'lueur') return;
    const moitie = o.userData.lumiere ?? 0;
    const cle = `${o.geometry.uuid}/${moitie}`;
    if (!faites.has(cle)) {
      const geometrie = new THREE.BufferGeometry();
      for (const [nom, attribut] of Object.entries(o.geometry.attributes)) geometrie.setAttribute(nom, attribut);
      geometrie.setIndex(o.geometry.index);
      const { uv } = o.geometry.attributes;
      const uv1 = new Float32Array(uv.count * 2);
      for (let i = 0; i < uv.count; i += 1) uv1.set([(uv.getX(i) + moitie) / 2, uv.getY(i)], i * 2);
      geometrie.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
      faites.set(cle, geometrie);
    }
    o.geometry = faites.get(cle);
  });
}

// Les images enregistrent c / (1 + c) : les lumières les plus vives tiennent dans un fichier ordinaire.
const DECODER = 'vec3 decoder(vec3 e) { e = min(e, vec3(0.985)); return e / (1.0 - e); }';

// Portion de sphère centrée sur la place de la caméra. `flux` : ce qui bouge (nuages, ciel, eau).
// `decoupe` : image à trous, posée sur le lointain.
function panorama(texture, rayon, { flux = null, decoupe = false } = {}) {
  const [nx, ny] = [72, 28];
  const positions = [];
  const uvs = [];
  const index = [];
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const u = -DEBORD + (i / nx) * (1 + 2 * DEBORD);
      const v = j / ny;
      const lon = THREE.MathUtils.degToRad(CHAMP.gauche + u * (CHAMP.droite - CHAMP.gauche));
      const lat = THREE.MathUtils.degToRad(CHAMP.bas + v * (CHAMP.haut - CHAMP.bas));
      positions.push(OEIL.x + rayon * Math.sin(lon) * Math.cos(lat), OEIL.y + rayon * Math.sin(lat), OEIL.z - rayon * Math.cos(lon) * Math.cos(lat));
      uvs.push(u, 1 - v); // la première ligne de l'image est celle du haut
      if (i < nx && j < ny) {
        const a = j * (nx + 1) + i;
        index.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
      }
    }
  }
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometrie.setIndex(index);
  const materiau = new THREE.ShaderMaterial({
    uniforms: { carte: { value: texture }, flux: { value: flux }, temps: { value: 0 }, flou: { value: 0 }, eclat: { value: 1 }, pale: { value: 0 } },
    defines: { ...(flux && { FLUX: '' }), ...(decoupe && { DECOUPE: '' }) },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D carte; uniform sampler2D flux; uniform float temps; uniform float flou; uniform float eclat; uniform float pale;
      varying vec2 vUv;
      ${DECODER}
      // Un peu moins coloré que le premier plan : les combattants gardent les teintes les plus vives.
      vec3 reculer(vec3 c) { return mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), pale) * eclat; }
      void main() {
        #ifdef FLUX
          // Deux copies décalées qui se relaient : les nuages glissent sans jamais revenir en arrière.
          vec3 m = texture2D(flux, vUv).rgb;
          vec2 pas = vec2(0.034 * m.r + 0.012 * m.g, 0.003 * m.r);
          vec2 onde = vec2(sin(vUv.y * 900.0 + temps * 2.1) + sin(vUv.y * 370.0 - temps * 1.3), cos(vUv.x * 260.0 + temps * 1.7)) * vec2(0.0007, 0.0005) * m.b;
          float p = fract(temps / 38.0);
          float q = fract(p + 0.5);
          vec3 c = mix(texture2D(carte, vUv - pas * (p - 0.5) + onde, flou).rgb, texture2D(carte, vUv - pas * (q - 0.5) + onde, flou).rgb, abs(p - 0.5) * 2.0);
          gl_FragColor = vec4(reculer(decoder(c)), 1.0);
        #else
          vec4 c = texture2D(carte, vUv, flou);
          gl_FragColor = vec4(reculer(decoder(c.rgb)), 1.0);
          #ifdef DECOUPE
            gl_FragColor.a = c.a;
          #endif
        #endif
      }`,
    depthWrite: false, depthTest: false,
    // Mélange sans se déclarer « transparent » : sinon Three.js dessinerait l'image après le terrain, donc devant.
    ...(decoupe && { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }),
  });
  const maille = new THREE.Mesh(geometrie, materiau);
  maille.frustumCulled = false;
  return maille;
}

// Pierre, bois, neige : textures cuites, lumière indirecte précalculée à la place de l'éclairage d'ambiance.
// Sous le sol, l'air s'épaissit peu à peu (`brume`, voir ambiances.js) ; là où l'on marche, il n'y en a pas.
function matiereSocle({ couleur, normale, orm, lumiere }, brume) {
  const materiau = new THREE.MeshStandardMaterial({
    map: couleur, normalMap: normale, roughnessMap: orm, metalnessMap: orm, aoMap: orm, aoMapIntensity: 0.75, roughness: 1, metalness: 1, lightMap: lumiere,
  });
  materiau.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { air: { value: new THREE.Vector3(...brume.dessous) }, epais: { value: brume.bas } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHauteur;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHauteur = (modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vHauteur; uniform vec3 air; uniform float epais;\n${DECODER}`)
      .replace('#include <aomap_fragment>', CREUX)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, air, epais * (1.0 - smoothstep(-8.5, -1.3, vHauteur)));\n#include <opaque_fragment>')
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps
        .replace('lightMapTexel.rgb * lightMapIntensity', 'decoder(lightMapTexel.rgb) * PI * lightMapIntensity')
        .replace('irradiance += getIBLIrradiance( geometryNormal );', ''));
  };
  materiau.customProgramCacheKey = () => 'socle';
  return materiau;
}

function lumiere(scene, { vers, couleur, force }) {
  const source = new THREE.DirectionalLight(couleur, force);
  source.position.fromArray(vers).setLength(26);
  scene.add(source);
  return source;
}

// Cadre la carte d'ombre au plus juste autour du terrain, pour des contours nets. Le terrain est tout en longueur :
// la carte aussi, et elle s'aligne sur lui.
function projeterOmbres(source, taille, sol, doux) {
  source.castShadow = true;
  const { camera } = source.shadow;
  const { bas, haut, fond, devant, cote } = ZONE_OMBRE;
  const demi = sol.largeur / 2 + cote;
  camera.position.copy(source.position);
  camera.up.crossVectors(source.position, new THREE.Vector3(1, 0, 0)).normalize();
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const boite = new THREE.Box3(new THREE.Vector3(sol.x - demi, bas, fond), new THREE.Vector3(sol.x + demi, haut, devant)).applyMatrix4(camera.matrixWorld.clone().invert());
  Object.assign(camera, { left: boite.min.x, right: boite.max.x, bottom: boite.min.y, top: boite.max.y, near: Math.max(0.1, -boite.max.z - 4), far: -boite.min.z + 1 });
  camera.updateProjectionMatrix();
  // Autant de points par mètre dans les deux sens.
  source.shadow.mapSize.set(taille, Math.ceil((taille * (boite.max.y - boite.min.y)) / (boite.max.x - boite.min.x) / 4) * 4);
  source.shadow.bias = -0.0006;
  source.shadow.normalBias = 0.025;
  // Le flou se règle en mètres : il reste le même quand la carte est plus petite. Trop large, son grain se verrait.
  source.shadow.radius = THREE.MathUtils.clamp((doux * taille) / (boite.max.x - boite.min.x), 1.2, 4.5);
}

// Tache douce sous les pieds : elle pose le personnage au sol et montre où il retombera.
function ombreContact() {
  const toile = document.createElement('canvas');
  toile.width = toile.height = 64;
  const dessin = toile.getContext('2d');
  const degrade = dessin.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i += 1) degrade.addColorStop(i / 8, `rgba(0,0,0,${(1 - i / 8) ** 1.8})`);
  dessin.fillStyle = degrade;
  dessin.fillRect(0, 0, 64, 64);
  const maille = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(toile), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
  );
  maille.renderOrder = 1;
  return maille;
}

// Sans fichiers : dégradé de ciel et blocs de pierre aux bonnes places.
function decorSimple(scene, arene, { ciel, horizon, sol }) {
  const toile = document.createElement('canvas');
  toile.width = 4;
  toile.height = 256;
  const dessin = toile.getContext('2d');
  const degrade = dessin.createLinearGradient(0, 0, 0, 256);
  [[0, ciel], [0.6, horizon], [1, ciel]].forEach(([t, c]) => degrade.addColorStop(t, `#${c.toString(16).padStart(6, '0')}`));
  dessin.fillStyle = degrade;
  dessin.fillRect(0, 0, 4, 256);
  scene.background = new THREE.CanvasTexture(toile);
  scene.background.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x6a5a52, 1.6));
  const materiau = new THREE.MeshStandardMaterial({ color: sol, roughness: 0.95 });
  return arene.plateformes.map((p) => {
    const maille = new THREE.Mesh(new THREE.BoxGeometry(p.largeur, p.epaisseur, p.type === 'solide' ? 3.4 : 1.8), materiau);
    maille.position.set(p.x, p.y - p.epaisseur / 2, p.type === 'solide' ? -0.25 : 0);
    maille.castShadow = maille.receiveShadow = true;
    scene.add(maille);
    return maille;
  });
}

// `nombre` : combien de combattants suivre au sol. Renvoie { maj(dt, combattants, centre), flou(valeur), detruire() } ;
// `centre` : abscisse que vise la caméra.
export function creerDecor(scene, arene, rendu, nombre = 2) {
  const ambiance = AMBIANCES[arene.id];
  const { niveau } = rendu;
  const charge = prets.get(arene.id);
  const jetables = []; // géométries, matières et textures propres à ce combat
  const garder = (maille) => {
    jetables.push(maille.geometry, maille.material);
    scene.add(maille);
    return maille;
  };

  rendu.etalonner(ambiance.image);
  const soleil = lumiere(scene, ambiance.soleil);
  projeterOmbres(soleil, Math.min(niveau.ombre * 2, rendu.moteur.capabilities.maxTextureSize), arene.plateformes[0], ambiance.soleil.doux);
  lumiere(scene, ambiance.face);
  lumiere(scene, ambiance.contre);

  const fonds = [];
  let lueur = null;
  const teinteLueur = new THREE.Color(ambiance.lueur.couleur).multiplyScalar(ambiance.lueur.force);
  if (charge?.socle) {
    fonds.push(garder(panorama(charge.fond, 160, { flux: charge.flux })));
    if (charge.loin) fonds.push(garder(panorama(charge.loin, 70, { decoupe: true })));
    fonds.forEach((f, i) => {
      f.renderOrder = -20 + i;
      f.material.uniforms.eclat.value = ambiance.fond;
      f.material.uniforms.pale.value = ambiance.lointain;
    });
    if (charge.ambiance) {
      charge.environnement ??= rendu.environnement(charge.ambiance);
      scene.environment = charge.environnement.texture;
      scene.environmentIntensity = ambiance.ambiance;
    }
    const pierre = matiereSocle(charge, ambiance.brume);
    lueur = new THREE.MeshBasicMaterial();
    jetables.push(pierre, lueur);
    const terrain = charge.socle.scene.clone();
    terrain.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.partage = true;
      const brille = o.userData.genre === 'lueur';
      o.material = brille ? lueur : pierre;
      o.castShadow = o.receiveShadow = !brille;
    });
    scene.add(terrain);
  } else {
    jetables.push(...decorSimple(scene, arene, ambiance.simple).flatMap((m) => [m.geometry, m.material]), scene.background);
  }

  const air = creerAir(ambiance.air, arene, niveau);
  for (const objet of air.objets) scene.add(objet);
  const parure = creerParure(ambiance, arene.plateformes[0], rendu);
  for (const objet of parure.objets) scene.add(objet);
  const contacts = Array.from({ length: nombre }, () => garder(ombreContact()));

  let temps = 0;
  const maj = (dt, combattants = [], centre = 0) => {
    temps += dt;
    for (const { material } of fonds) material.uniforms.temps.value = temps;
    if (lueur) lueur.color.copy(teinteLueur).multiplyScalar(1 + ambiance.lueur.bat * Math.sin(temps * 1.7));
    air.maj(dt, temps, centre);
    parure.maj(temps);
    contacts.forEach((tache, i) => {
      const c = combattants[i];
      const sous = c && !c.estKO && arene.plateformes
        .filter((p) => Math.abs(c.x - p.x) < p.largeur / 2 && p.y <= c.y + 0.05)
        .reduce((haute, p) => (!haute || p.y > haute.y ? p : haute), null);
      tache.visible = Boolean(sous);
      if (!sous) return;
      const hauteur = Math.max(0, c.y - sous.y);
      const large = 1.5 + Math.min(hauteur, 4) * 0.22;
      // La tache ne dépasse pas le bord de la plateforme.
      const reste = Math.min(large, 2 * (sous.largeur / 2 - Math.abs(c.x - sous.x)) + 0.5);
      tache.position.set(c.x, sous.y + 0.02, c.profondeur ?? 0);
      tache.scale.set(reste, 1, 0.95 + Math.min(hauteur, 4) * 0.1);
      tache.material.opacity = 0.78 * Math.exp(-hauteur * 0.38);
    });
  };
  maj(0);
  return {
    maj,
    // Netteté du lointain : 0 en plan large, davantage quand la caméra s'approche.
    flou(valeur) {
      for (const { material } of fonds) material.uniforms.flou.value = valeur;
    },
    detruire() {
      for (const j of jetables) {
        j.map?.isCanvasTexture && j.map.dispose();
        j.dispose();
      }
      air.detruire();
      parure.detruire();
    },
  };
}
