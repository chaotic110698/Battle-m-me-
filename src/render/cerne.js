// De quoi dessiner façon dessin animé : formes soudées sous un même trait noir, boudins souples cernés, rayures, lettres.
// Sert à Échalas (echalas.js) et à sa chambre (chambre.js) ; `o` y est l'outillage de costumes.js (toon, forme, bille, tube, groupe).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tiges } from './vegetal.js';

const TRAIT = 0x17131a;
export const EPAIS = 0.0145; // m, à 14 m de l'œil
const RECUL = 0.022; // m

// Le trait : la forme retournée et gonflée, repoussée un peu plus loin de l'œil. Il cerne la silhouette et ce qui s'en détache
// vraiment, sans transpercer les pièces voisines. `gonfle` : son épaisseur, en mètres ; 0 si la géométrie est déjà gonflée.
// De près il s'affine, de loin il s'épaissit un peu : à l'écran, il reste un trait, et jamais le bord d'un autocollant.
function trait(gonfle, recul = RECUL) {
  const materiau = new THREE.MeshBasicMaterial({ color: TRAIT, side: THREE.BackSide });
  materiau.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n  transformed += normalize(normal) * ${gonfle.toFixed(4)} * clamp(length((modelViewMatrix * vec4(position, 1.0)).xyz) / 14.0, 0.6, 1.4);`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n  gl_Position = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * ${recul.toFixed(4)}, 1.0);`);
  };
  materiau.customProgramCacheKey = () => `trait-${gonfle}-${recul}`;
  return materiau;
}

// Réunit les formes d'un même groupe : une maille par matière, et un seul trait. Cent pièces deviennent une trentaine de dessins,
// et le trait garde la même épaisseur partout, même sur une pièce étirée. Ce qui bouge doit donc avoir son propre groupe.
// Un groupe `net` (userData) garde un trait plus fin, mais entier : c'est celui des yeux et du nez, posés à même le visage.
export function souder(racine, epais = EPAIS) {
  const [contour, fin] = [trait(epais), trait(epais * 0.7, 0)];
  const groupes = [];
  racine.traverse((g) => { if (!g.isMesh) groupes.push(g); });
  for (const g of groupes) {
    const pieces = g.children.filter((m) => m.isMesh && !m.userData.libre);
    const [parMatiere, cernees] = [new Map(), []];
    for (const piece of pieces) {
      piece.updateMatrix();
      const geometrie = piece.geometry.clone().applyMatrix4(piece.matrix);
      const serie = parMatiere.get(piece.material) ?? [];
      serie.push(geometrie);
      parMatiere.set(piece.material, serie);
      if (piece.children[0]) cernees.push(geometrie);
      piece.geometry.dispose();
      g.remove(piece);
    }
    for (const [matiere, serie] of parMatiere) {
      const maille = new THREE.Mesh(mergeGeometries(serie), matiere);
      maille.castShadow = true;
      g.add(maille);
    }
    if (cernees.length) g.add(new THREE.Mesh(mergeGeometries(cernees), g.userData.net ? fin : contour));
    for (const serie of parMatiere.values()) for (const geometrie of serie) geometrie.dispose();
  }
}

// Un boudin souple et cerné, redessiné à chaque image le long de quelques points.
export class Boudin {
  constructor(anneaux, cotes, materiau) {
    this.plein = new Tiges(1, anneaux, cotes, materiau);
    this.trait = new Tiges(1, anneaux, cotes, trait(0));
    this.trait.maille.castShadow = false;
    this.mailles = [this.plein.maille, this.trait.maille];
  }

  poser(points, rayon, reference) {
    this.plein.poser(0, points, rayon, reference);
    this.trait.poser(0, points, (t) => rayon(t) + EPAIS, reference);
  }

  set visible(oui) { for (const m of this.mailles) m.visible = oui; }
}

// Des rayures franches, `nombre` par tour.
export function rayures(toon, claire, foncee, nombre) {
  const octets = [claire, claire, foncee].flatMap((c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255, 255]);
  const texture = new THREE.DataTexture(new Uint8Array(octets), 3, 1);
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = nombre;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const materiau = toon(0xffffff);
  materiau.map = texture;
  return materiau;
}

// Un mot en grosses lettres cernées, sur un panneau d'un mètre de haut. Sans page (tests), le panneau reste vide.
export function ecriteau(mot, couleur, { dehors = '#17131a', large = 2.6 } = {}) {
  const materiau = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const toile = globalThis.document?.createElement('canvas');
  const ctx = toile?.getContext?.('2d');
  if (ctx) {
    [toile.width, toile.height] = [Math.round(256 * large), 256];
    Object.assign(ctx, { textAlign: 'center', textBaseline: 'middle', lineJoin: 'round', font: '900 190px "Arial Black", Impact, sans-serif' });
    const serre = Math.min(1, (toile.width - 60) / ctx.measureText(mot).width);
    ctx.translate(toile.width / 2, 136);
    ctx.scale(serre, 1);
    for (const [trait, teinte] of [[44, dehors], [14, '#ffffff']]) {
      Object.assign(ctx, { lineWidth: trait, strokeStyle: teinte });
      ctx.strokeText(mot, 0, 0);
    }
    ctx.fillStyle = `#${new THREE.Color(couleur).getHexString()}`;
    ctx.fillText(mot, 0, 0);
    materiau.map = new THREE.CanvasTexture(toile);
    materiau.map.colorSpace = THREE.SRGBColorSpace;
  } else materiau.opacity = 0;
  return new THREE.Mesh(new THREE.PlaneGeometry(large, 1), materiau);
}
