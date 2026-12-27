// Étoffes animées : cape, écharpe, rubans. Une grille de points reliés entre eux,
// soumise au poids, au vent et aux mouvements du corps, puis lissée pour l'affichage. Purement visuel.
import * as THREE from 'three';
import { ETOFFES, VOLUMES } from '../data/etoffes.js';
import { preparerMatiere } from './modele.js';

const PESANTEUR = 9.8;
const CADENCE = 75; // pas de calcul par seconde, au moins
const TOURS = 5; // corrections des longueurs à chaque pas
const JEU = 0.014; // distance gardée avec le corps
const SOUFFLE_MAX = 5.5; // m/s : à pleine course, la cape flotte sans se dresser
const PORTEE = 0.62; // part du déplacement du corps transmise d'un bloc : pas d'effet de fouet
const TOURNE = 0.88; // de même quand il pivote : l'étoffe reste dans son dos
const DEVANT = 0.09; // m : elle ne passe pas devant la poitrine
const CALME = 3.6; // amortissement des balancements, par seconde
const SAUT = 1.6; // au-delà, le personnage a été replacé : l'étoffe repart au repos
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const corps = new THREE.Quaternion();
const matrice = new THREE.Matrix4();
const centre = (p) => [0, 1, 2].map((c) => p.reduce((t, v, i) => (i % 3 === c ? t + v : t), 0) / (p.length / 3));

// Points portés par une articulation, au repos → dans le monde.
class Attache {
  constructor(modele, os, points) {
    this.os = modele.os[os];
    const place = new THREE.Vector3();
    for (let o = this.os; o?.isBone; o = o.parent) place.add(modele.repos(o));
    this.points = points.map((p) => new THREE.Vector3(...p).sub(place));
  }

  ecrire(cible) {
    this.points.forEach((p, i) => a.copy(p).applyMatrix4(this.os.matrixWorld).toArray(cible, i * 3));
    return cible;
  }
}

const arc = ({ centre: [x, y, z], rayons: [rx, rz], ouverture, monte }, nombre) => Array.from({ length: nombre }, (_, i) => {
  const angle = (((i / (nombre - 1)) * 2 - 1) * ouverture * Math.PI) / 180;
  return [x - rx * Math.cos(angle), y + monte * Math.abs(Math.sin(angle)), z + rz * Math.sin(angle)];
});
const ligne = (de, vers, nombre) => Array.from({ length: nombre }, (_, i) => de.map((v, k) => v + ((vers[k] - v) * i) / Math.max(1, nombre - 1)));

// Le corps vu par les étoffes : quelques capsules, recalculées une fois par image.
class Volumes {
  constructor(modele, liste) {
    this.bouts = liste.map(([p, q]) => [new Attache(modele, p[0], [p[1]]), new Attache(modele, q[0], [q[1]])]);
    this.rayons = liste.map(([, , r]) => r);
    this.places = new Float32Array(liste.length * 6);
  }

  maj() {
    this.bouts.forEach(([p, q], i) => {
      p.ecrire(this.places.subarray(i * 6, i * 6 + 3));
      q.ecrire(this.places.subarray(i * 6 + 3, i * 6 + 6));
    });
  }

  // Repousse hors du corps le point rangé en `k`.
  repousser(points, k, echelle) {
    const v = this.places;
    for (let i = 0; i < this.rayons.length; i += 1) {
      const o = i * 6;
      const r = (this.rayons[i] + JEU) * echelle;
      const [px, py, pz] = [points[k] - v[o], points[k + 1] - v[o + 1], points[k + 2] - v[o + 2]];
      const [dx, dy, dz] = [v[o + 3] - v[o], v[o + 4] - v[o + 1], v[o + 5] - v[o + 2]];
      const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
      const [ex, ey, ez] = [px - dx * t, py - dy * t, pz - dz * t];
      const d2 = ex * ex + ey * ey + ez * ez;
      if (d2 >= r * r || d2 < 1e-9) continue;
      const pousse = r / Math.sqrt(d2) - 1;
      points[k] += ex * pousse;
      points[k + 1] += ey * pousse;
      points[k + 2] += ez * pousse;
    }
  }
}

// Grille de `n` colonnes sur `m` rangs ; le premier rang est tenu par le corps.
class Grille {
  constructor({ n, m, largeurHaut, largeurBas, longueur, air, vent, poids }) {
    Object.assign(this, { n, m, air, vent, poids });
    this.points = new Float32Array(n * m * 3);
    this.avant = new Float32Array(n * m * 3);
    this.tenus = new Float32Array(n * 3);
    this.rang = longueur / (m - 1);
    this.ecart = (j) => (largeurHaut + (largeurBas - largeurHaut) * (j / (m - 1)) ** 0.8) / (n - 1);
    // Liens : voisins directs, diagonales souples, et un point sur deux contre les plis trop vifs.
    const liens = [];
    const relier = (i, j, di, dj, force) => {
      const [u, v] = [i + di, j + dj];
      if (u < 0 || u >= n || v >= m) return;
      const large = di * (this.ecart(j) + this.ecart(v)) * 0.5;
      liens.push([j * n + i, v * n + u, Math.hypot(large, dj * this.rang), force]);
    };
    for (let j = 0; j < m; j += 1) {
      for (let i = 0; i < n; i += 1) {
        relier(i, j, 0, 1, 1);
        if (j > 0) relier(i, j, 1, 0, 0.9);
        relier(i, j, 1, 1, 0.35);
        relier(i, j, -1, 1, 0.35);
        relier(i, j, 0, 2, 0.12);
        if (j > 0) relier(i, j, 2, 0, 0.10);
      }
    }
    this.liens = liens;
    this.sensCorps = new THREE.Quaternion();
    this.pret = false;
  }

  poser(tenus, sens, echelle) {
    const { n, m, points, avant } = this;
    for (let j = 0; j < m; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const k = (j * n + i) * 3;
        const etale = ((i / (n - 1)) * 2 - 1) * j * 0.012;
        points[k] = tenus[i * 3] - sens * j * 0.02;
        points[k + 1] = tenus[i * 3 + 1] - j * this.rang * echelle * 0.97;
        points[k + 2] = tenus[i * 3 + 2] + etale;
      }
    }
    avant.set(points);
    this.tenus.set(tenus);
    this.pret = true;
  }

  memoriser(tenus, orientation, sansTenus = false) {
    if (!sansTenus) this.tenus.set(tenus);
    this.centre = centre(tenus);
    this.sensCorps.copy(orientation);
  }

  // Avance de `h` secondes. `tenus` : nouvelle place du premier rang ; `orientation` : celle du corps.
  maj(h, tenus, orientation, volumes, { sens, temps, echelle }) {
    const { n, m, points, avant, liens } = this;
    const saut = Math.hypot(tenus[0] - this.tenus[0], tenus[1] - this.tenus[1]);
    if (!this.pret || saut > SAUT) {
      this.poser(tenus, sens, echelle);
      this.memoriser(tenus, orientation);
      return;
    }
    const pas = Math.min(4, Math.ceil(h * CADENCE));
    const dt = h / pas;
    const suite = this.dt ? dt / this.dt : 1;
    this.dt = dt;
    const garde = Math.exp(-CALME * dt);
    // L'étoffe suit sans délai une part du mouvement du corps, le reste vient de ses attaches.
    const [cx, cy, cz] = this.centre;
    const [ex, ey, ez] = centre(tenus).map((v, c) => v - this.centre[c]);
    rotation.copy(this.sensCorps).invert().premultiply(orientation);
    for (const liste of [points, avant]) {
      for (let k = n * 3; k < liste.length; k += 3) {
        a.set(liste[k] - cx, liste[k + 1] - cy, liste[k + 2] - cz);
        b.copy(a).applyQuaternion(rotation).sub(a).multiplyScalar(TOURNE);
        liste[k] += b.x + ex * PORTEE;
        liste[k + 1] += b.y + ey * PORTEE;
        liste[k + 2] += b.z + ez * PORTEE;
      }
    }
    this.memoriser(tenus, orientation, true);
    const [lx0, ly0, lz0] = [ex, ey, ez].map((v) => (v * (1 - PORTEE)) / pas);
    const [bx, by, bz] = [ex, ey, ez].map((v) => (v * PORTEE) / pas);
    b.set(1, 0, 0).applyQuaternion(orientation);
    const [fx, fy, fz] = [b.x, b.y, b.z];
    const limite = DEVANT * echelle + fx * (cx + ex) + fy * (cy + ey) + fz * (cz + ez);
    // Brise vers l'arrière du personnage : l'étoffe reste lisible, avec des rafales.
    const rafale = 0.72 + 0.28 * Math.sin(temps * 1.7) + 0.22 * Math.sin(temps * 4.3 + 1);
    const wx = -sens * this.vent * rafale;
    const wy = 0.35 * this.vent * Math.sin(temps * 2.3 + 0.7) * 0.4;
    for (let s = 1; s <= pas; s += 1) {
      const part = s / pas;
      for (let k = 0; k < n * 3; k += 1) {
        points[k] = this.tenus[k] + (tenus[k] - this.tenus[k]) * part;
        avant[k] = points[k];
      }
      const elan = s === 1 ? suite : 1;
      for (let j = 1; j < m; j += 1) {
        for (let i = 0; i < n; i += 1) {
          const o = j * n + i;
          const k = o * 3;
          const vx = lx0 + ((points[k] - avant[k]) * elan - lx0) * garde;
          const vy = ly0 + ((points[k + 1] - avant[k + 1]) * elan - ly0) * garde;
          const vz = lz0 + ((points[k + 2] - avant[k + 2]) * elan - lz0) * garde;
          // Direction de la surface, prise sur les voisins.
          const g = (i > 0 ? o - 1 : o) * 3;
          const d = (i < n - 1 ? o + 1 : o) * 3;
          const e = (o - n) * 3;
          const f = (j < m - 1 ? o + n : o) * 3;
          const [ux, uy, uz] = [points[d] - points[g], points[d + 1] - points[g + 1], points[d + 2] - points[g + 2]];
          const [lx, ly, lz] = [points[f] - points[e], points[f + 1] - points[e + 1], points[f + 2] - points[e + 2]];
          let [nx, ny, nz] = [uy * lz - uz * ly, uz * lx - ux * lz, ux * ly - uy * lx];
          const net = Math.hypot(nx, ny, nz) || 1;
          nx /= net; ny /= net; nz /= net;
          // Poussée de l'air : selon la vitesse relative et l'exposition de la surface.
          const onde = Math.sin(temps * 7.5 - j * 0.85 + i * 0.6);
          let rx = wx - (vx + bx) / dt;
          let ry = wy + onde * 0.6 - (vy + by) / dt;
          let rz = onde * this.vent * 0.32 - (vz + bz) / dt;
          const frein = Math.min(1, SOUFFLE_MAX / (Math.hypot(rx, ry, rz) || 1));
          rx *= frein; ry *= frein; rz *= frein;
          const pousse = (nx * rx + ny * ry + nz * rz) * this.air;
          const traine = this.air * 0.12;
          avant[k] = points[k];
          avant[k + 1] = points[k + 1];
          avant[k + 2] = points[k + 2];
          points[k] += vx + (nx * pousse + rx * traine) * dt * dt;
          points[k + 1] += vy + (ny * pousse + ry * traine - PESANTEUR * this.poids) * dt * dt;
          points[k + 2] += vz + (nz * pousse + rz * traine) * dt * dt;
        }
      }
      for (let t = 0; t < TOURS; t += 1) {
        for (const [p, q, repos, force] of liens) {
          const [k, l] = [p * 3, q * 3];
          const [dx, dy, dz] = [points[l] - points[k], points[l + 1] - points[k + 1], points[l + 2] - points[k + 2]];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const manque = ((d - repos * echelle) / d) * force;
          const pese = p < n ? 0 : 0.5; // le premier rang ne bouge pas
          points[k] += dx * manque * pese;
          points[k + 1] += dy * manque * pese;
          points[k + 2] += dz * manque * pese;
          const reste = (p < n ? 1 : 0.5) * (q < n ? 0 : 1);
          points[l] -= dx * manque * reste;
          points[l + 1] -= dy * manque * reste;
          points[l + 2] -= dz * manque * reste;
        }
        if (t < TOURS - 2) continue;
        for (let k = n * 3; k < points.length; k += 3) {
          volumes.repousser(points, k, echelle);
          const trop = points[k] * fx + points[k + 1] * fy + points[k + 2] * fz - limite;
          if (trop <= 0) continue;
          points[k] -= fx * trop;
          points[k + 1] -= fy * trop;
          points[k + 2] -= fz * trop;
        }
      }
      // L'étoffe ne s'étire pas, même quand le personnage est projeté à pleine vitesse.
      for (let j = 1; j < m; j += 1) {
        const loin = j * this.rang * echelle * 1.04;
        for (let i = 0; i < n; i += 1) {
          const [k, l] = [(j * n + i) * 3, i * 3];
          const [dx, dy, dz] = [points[k] - points[l], points[k + 1] - points[l + 1], points[k + 2] - points[l + 2]];
          const d = Math.hypot(dx, dy, dz);
          if (d <= loin) continue;
          points[k] = points[l] + (dx / d) * loin;
          points[k + 1] = points[l + 1] + (dy / d) * loin;
          points[k + 2] = points[l + 2] + (dz / d) * loin;
        }
      }
    }
    this.tenus.set(tenus);
  }
}

// Double la finesse d'une grille par une courbe passant par ses points.
function lisser(source, n, m, cible) {
  const N = n * 2 - 1;
  const M = m * 2 - 1;
  const lire = (i, j, c) => cible[(j * N + i) * 3 + c];
  const milieu = (p0, p1, p2, p3) => (9 * (p1 + p2) - p0 - p3) / 16;
  for (let j = 0; j < m; j += 1) for (let i = 0; i < n; i += 1) for (let c = 0; c < 3; c += 1) cible[(j * 2 * N + i * 2) * 3 + c] = source[(j * n + i) * 3 + c];
  const entre = (i, j, pasI, pasJ, max, c) => {
    const rang = pasI ? i : j;
    const pris = (d) => {
      const v = rang + d;
      if (v < 0 || v > max) { // au bord, on prolonge en ligne droite
        const w = v < 0 ? 0 : max;
        const x = v < 0 ? 2 : max - 2;
        return 2 * (pasI ? lire(w, j, c) : lire(i, w, c)) - (pasI ? lire(x, j, c) : lire(i, x, c));
      }
      return pasI ? lire(v, j, c) : lire(i, v, c);
    };
    return milieu(pris(-3), pris(-1), pris(1), pris(3));
  };
  for (let j = 0; j < M; j += 2) for (let i = 1; i < N; i += 2) for (let c = 0; c < 3; c += 1) cible[(j * N + i) * 3 + c] = entre(i, j, 1, 0, N - 1, c);
  for (let j = 1; j < M; j += 2) for (let i = 0; i < N; i += 1) for (let c = 0; c < 3; c += 1) cible[(j * N + i) * 3 + c] = entre(i, j, 0, 1, M - 1, c);
}

const css = (c) => `#${c.toString(16).padStart(6, '0')}`;

// Dessin de l'étoffe : couleur unie, galon brodé ou bandes au bout.
function motif({ teinte, galon, bandes }) {
  const [l, h] = [128, 256];
  const toile = Object.assign(document.createElement('canvas'), { width: l, height: h });
  const d = toile.getContext('2d');
  d.fillStyle = css(teinte);
  d.fillRect(0, 0, l, h);
  for (let i = 0; i < 900; i += 1) { // usure légère du tissu
    d.fillStyle = i % 2 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.03)';
    d.fillRect((i * 47) % l, (i * 89) % h, 2 + (i % 5), 6 + (i % 17));
  }
  if (galon) {
    d.strokeStyle = css(galon);
    d.lineWidth = 3;
    d.strokeRect(4, -10, l - 8, h + 4);
    d.lineWidth = 1.2;
    d.strokeRect(10, -10, l - 20, h - 2);
    d.fillStyle = css(galon);
    for (let y = 6; y < h - 12; y += 11) for (const x of [7, l - 7]) d.fillRect(x - 1, y, 2, 4);
    for (let x = 14; x < l - 10; x += 9) d.fillRect(x, h - 9, 4, 2);
  }
  if (bandes) {
    d.fillStyle = css(bandes);
    d.fillRect(0, h * 0.80, l, h * 0.035);
    d.fillRect(0, h * 0.86, l, h * 0.055);
  }
  const texture = new THREE.CanvasTexture(toile);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function matiereEtoffe(dessin, doublure, uniforms) {
  const materiau = preparerMatiere(new THREE.MeshStandardMaterial({ map: dessin, side: THREE.DoubleSide, roughness: 0.82 }), uniforms);
  if (doublure === undefined) return materiau;
  const preparer = materiau.onBeforeCompile;
  const envers = { value: new THREE.Color(doublure) };
  materiau.onBeforeCompile = (shader) => {
    preparer(shader);
    shader.uniforms.envers = envers;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 envers;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = envers;');
  };
  materiau.customProgramCacheKey = () => 'etoffe-doublee';
  return materiau;
}

class Nappe {
  constructor(modele, reglage, couleurs, uniforms) {
    const { colonnes: n, rangs: m, longueur, bas } = reglage;
    const points = reglage.arc ? arc(reglage.arc, n) : ligne(reglage.de, reglage.a, n);
    this.attache = new Attache(modele, reglage.os, points);
    this.tenus = new Float32Array(n * 3);
    let haut = 0;
    for (let i = 1; i < n; i += 1) haut += a.fromArray(points[i]).distanceTo(b.fromArray(points[i - 1]));
    this.grille = new Grille({ n, m, largeurHaut: haut, largeurBas: bas, longueur, air: reglage.air, vent: reglage.vent, poids: reglage.poids });
    [this.N, this.M] = [n * 2 - 1, m * 2 - 1];
    const { N, M } = this;
    const uvs = [];
    const index = [];
    for (let j = 0; j < M; j += 1) {
      for (let i = 0; i < N; i += 1) {
        uvs.push(i / (N - 1), 1 - j / (M - 1));
        if (i < N - 1 && j < M - 1) {
          const o = j * N + i;
          index.push(o, o + N, o + 1, o + 1, o + N, o + N + 1);
        }
      }
    }
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * M * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometrie.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * M * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometrie.setIndex(index);
    this.dessin = motif({ ...reglage, teinte: couleurs(reglage.teinte) });
    this.maille = new THREE.Mesh(geometrie, matiereEtoffe(this.dessin, reglage.doublure === undefined ? undefined : couleurs(reglage.doublure), uniforms));
  }

  maj(h, volumes, contexte) {
    corps.setFromRotationMatrix(matrice.extractRotation(this.attache.os.matrixWorld));
    if (h > 0 || !this.grille.pret) this.grille.maj(h, this.attache.ecrire(this.tenus), corps, volumes, contexte);
    const { N, M, grille } = this;
    const { position, normal } = this.maille.geometry.attributes;
    lisser(grille.points, grille.n, grille.m, position.array);
    const p = position.array;
    for (let j = 0; j < M; j += 1) {
      for (let i = 0; i < N; i += 1) {
        const o = j * N + i;
        const [g, d, e, f] = [i ? o - 1 : o, i < N - 1 ? o + 1 : o, j ? o - N : o, j < M - 1 ? o + N : o].map((v) => v * 3);
        const [ux, uy, uz] = [p[d] - p[g], p[d + 1] - p[g + 1], p[d + 2] - p[g + 2]];
        const [vx, vy, vz] = [p[f] - p[e], p[f + 1] - p[e + 1], p[f + 2] - p[e + 2]];
        const [nx, ny, nz] = [vy * uz - vz * uy, vz * ux - vx * uz, vx * uy - vy * ux];
        const net = Math.hypot(nx, ny, nz) || 1;
        normal.setXYZ(o, nx / net, ny / net, nz / net);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  }
}

// Tour de cou ou col roulé, fixé au corps ; les plis viennent d'une ondulation de sa surface.
function bourrelet(modele, { os, arc: forme, rayon, teinte, broches }, couleurs, uniforms) {
  const place = new THREE.Vector3();
  for (let o = modele.os[os]; o?.isBone; o = o.parent) place.add(modele.repos(o));
  const ferme = forme.ouverture >= 180;
  const points = arc(forme, 24).map((p) => new THREE.Vector3(...p).sub(place));
  if (ferme) points.pop();
  const geometrie = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, ferme), 56, rayon, 10, ferme);
  const { position, normal, uv } = geometrie.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const [u, v] = [uv.getX(i) * Math.PI * 2, uv.getY(i) * Math.PI * 2];
    const pli = rayon * (0.20 * Math.sin(u * 5 + v * 2) + 0.12 * Math.sin(u * 11 - v * 3 + 1));
    position.setXYZ(i, position.getX(i) + normal.getX(i) * pli, position.getY(i) + normal.getY(i) * pli * 0.8, position.getZ(i) + normal.getZ(i) * pli);
  }
  geometrie.computeVertexNormals();
  const dessin = motif({ teinte: couleurs(teinte) });
  const maille = new THREE.Mesh(geometrie, matiereEtoffe(dessin, undefined, uniforms));
  if (broches) {
    const metal = new THREE.MeshStandardMaterial({ color: broches, metalness: 1, roughness: 0.28 });
    for (const bout of [points[0], points.at(-1)]) {
      const broche = new THREE.Mesh(new THREE.SphereGeometry(rayon * 1.25, 14, 10), metal);
      broche.position.copy(bout);
      broche.castShadow = true;
      maille.add(broche);
    }
  }
  modele.os[os].add(maille);
  return { maille, dessin };
}

// Toutes les étoffes d'un personnage. `objets` : à placer dans la scène ; `maj` après la pose du corps.
export class Etoffes {
  constructor(modele, apparence) {
    const fiche = ETOFFES[apparence.style];
    this.pieces = [];
    this.fixes = [];
    if (!fiche || (fiche.sansCible && apparence.cible)) return;
    const couleurs = (c) => (typeof c === 'string' ? apparence[c] : c);
    const uniforms = { energie: { value: new THREE.Color(0) }, flash: modele.flash };
    this.volumes = new Volumes(modele, VOLUMES[fiche.corps]);
    for (const r of fiche.nappes ?? []) this.pieces.push(new Nappe(modele, r, couleurs, uniforms));
    for (const r of fiche.bourrelets ?? []) this.fixes.push(bourrelet(modele, r, couleurs, uniforms));
    for (const { maille } of [...this.pieces, ...this.fixes]) {
      maille.frustumCulled = false;
      maille.castShadow = maille.receiveShadow = true;
    }
  }

  get objets() {
    return this.pieces.map((p) => p.maille);
  }

  // `contexte` : { sens, temps, echelle }.
  maj(h, contexte, visible) {
    if (!this.pieces.length) return;
    this.volumes.maj();
    for (const piece of this.pieces) {
      piece.maille.visible = visible;
      if (visible) piece.maj(h, this.volumes, contexte);
    }
  }

  detruire() {
    for (const { maille, dessin } of [...this.pieces, ...this.fixes]) {
      dessin.dispose();
      maille.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    }
  }
}
