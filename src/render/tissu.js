// Étoffes animées : cape, écharpe, rubans. Une grille de points reliés entre eux,
// soumise au poids, au vent et aux mouvements du corps, puis lissée pour l'affichage. Purement visuel.
import * as THREE from 'three';
import { ETOFFES, VOLUMES } from '../data/etoffes.js';
import { LAINE_USEE } from './blessures.js';
import { Fourreau } from './fourreau.js';
import { preparerMatiere } from './matiere.js';

const PESANTEUR = 9.8;
const CADENCE = 75; // pas de calcul par seconde, au moins
const TOURS = 5; // corrections des longueurs à chaque pas
const JEU = 0.014; // distance gardée avec le corps
const SOUFFLE_MAX = 5.5; // m/s : à pleine course, la cape flotte sans se dresser
// Part du déplacement du corps transmise d'un bloc, sur chaque axe : pas d'effet de fouet. Dans ce jeu on tombe
// trois fois plus vite qu'en vrai : sans cela, l'étoffe resterait en l'air et couvrirait la tête.
const PORTEE = [0.62, 0.86, 0.62];
const TOURNE = 0.88; // de même quand il pivote : l'étoffe reste dans son dos
const DEVANT = 0.09; // m : elle ne passe pas devant la poitrine, sauf si son réglage le permet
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

// `ouverture` : la même de chaque côté du dos, ou [d'un angle, à l'autre].
const arc = ({ centre: [x, y, z], rayons: [rx, rz], ouverture, monte = 0 }, nombre) => Array.from({ length: nombre }, (_, i) => {
  const [de, a_] = [ouverture].flat().length > 1 ? ouverture : [-ouverture, ouverture];
  const angle = ((de + (i / (nombre - 1)) * (a_ - de)) * Math.PI) / 180;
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
  constructor({ n, m, largeurHaut, largeurBas, longueur, air, vent, poids, plafond, devant = DEVANT }) {
    Object.assign(this, { n, m, air, vent, poids, plafond, devant });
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
        liste[k] += b.x + ex * PORTEE[0];
        liste[k + 1] += b.y + ey * PORTEE[1];
        liste[k + 2] += b.z + ez * PORTEE[2];
      }
    }
    this.memoriser(tenus, orientation, true);
    const [lx0, ly0, lz0] = [ex, ey, ez].map((v, c) => (v * (1 - PORTEE[c])) / pas);
    const [bx, by, bz] = [ex, ey, ez].map((v, c) => (v * PORTEE[c]) / pas);
    b.set(1, 0, 0).applyQuaternion(orientation);
    const [fx, fy, fz] = [b.x, b.y, b.z];
    const limite = this.devant * echelle + fx * (cx + ex) + fy * (cy + ey) + fz * (cz + ez);
    b.set(0, 1, 0).applyQuaternion(orientation);
    const [hx, hy, hz] = [b.x, b.y, b.z];
    const plafond = this.plafond === undefined ? Infinity : this.plafond * echelle + hx * (cx + ex) + hy * (cy + ey) + hz * (cz + ez);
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
          if (trop > 0) {
            points[k] -= fx * trop;
            points[k + 1] -= fy * trop;
            points[k + 2] -= fz * trop;
          }
          const haut = points[k] * hx + points[k + 1] * hy + points[k + 2] * hz - plafond;
          if (haut > 0) {
            points[k] -= hx * haut;
            points[k + 1] -= hy * haut;
            points[k + 2] -= hz * haut;
          }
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

// Bruit doux et répétable, entre −1 et 1.
function ondee(l, h, maille, graine) {
  const [n, m] = [Math.ceil(l / maille) + 2, Math.ceil(h / maille) + 2];
  let etat = graine;
  const noeuds = Float32Array.from({ length: n * m }, () => {
    etat = (etat * 16807) % 2147483647;
    return (etat / 2147483647) * 2 - 1;
  });
  const doux = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [i, j] = [Math.floor(x / maille), Math.floor(y / maille)];
    const [u, v] = [doux(x / maille - i), doux(y / maille - j)];
    const rang = (k) => noeuds[k * n + i] * (1 - u) + noeuds[k * n + i + 1] * u;
    return rang(j) * (1 - v) + rang(j + 1) * v;
  };
}

// Cordon torsadé, du point (x, y) sur `longueur`, tourné de `angle`.
function cordon(d, couleur, x, y, longueur, largeur, angle = 0) {
  d.save();
  d.translate(x, y);
  d.rotate(angle);
  d.beginPath();
  d.rect(0, -largeur / 2, longueur, largeur);
  d.clip();
  d.fillStyle = css(couleur);
  d.fillRect(0, -largeur / 2, longueur, largeur);
  d.lineWidth = largeur * 0.2;
  for (let k = -largeur; k < longueur; k += largeur * 0.62) {
    for (const [decalage, teinte] of [[0, 'rgba(60,32,0,0.55)'], [largeur * 0.24, 'rgba(255,240,190,0.5)']]) {
      d.strokeStyle = teinte;
      d.beginPath();
      d.moveTo(k + decalage, largeur / 2);
      d.lineTo(k + decalage + largeur * 0.8, -largeur / 2);
      d.stroke();
    }
  }
  d.restore();
}

// Tweed à chevrons, comme celui que la forge a cuit sur la veste (forge/einstein.py) : bords piqués, et la poche plaquée
// dont le rabat est resté au-dessus de la couture. `large`, `haut` : le pan, en mètres ; `poche` : [de, à], en part de sa largeur.
function tweed(d, l, h, { fils, large, haut, poche }) {
  const image = d.getImageData(0, 0, l, h);
  const [passe, chine] = [ondee(l, h, l / 6, 11), ondee(l, h, 1.7, 29)];
  const clair = [16, 8, 0].map((k) => (fils >> k) & 255);
  const pique = (distance) => Math.max(0, 1 - Math.abs(distance - 0.0065) / 0.0012);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < l; x += 1) {
      const [a, b] = [(x / l) * large, (y / h) * haut];
      const rayure = (a * 46) % 1;
      const chevron = Math.sin(b * 620 + Math.abs(rayure - 0.5) * 26) * 0.5 + 0.5;
      const bord = Math.min(a, large - a, haut - b);
      const dedans = poche ? Math.min(a - poche[0] * large, poche[1] * large - a, 0.118 - b) : -1;
      const couture = Math.max(pique(bord), pique(dedans), Math.max(0, 1 - Math.abs(dedans + 0.0008) / 0.0016));
      const nuance = (0.86 + 0.30 * chevron + 0.06 * passe(x, y)) * (1 - 0.34 * couture);
      const fil = Math.max(0, chine(x, y * 0.35) - 0.5) * 0.34;
      for (let c = 0; c < 3; c += 1) {
        const k = (y * l + x) * 4 + c;
        image.data[k] = (image.data[k] + (clair[c] - image.data[k]) * fil) * nuance;
      }
    }
  }
  d.putImageData(image, 0, 0);
}

function peindre(toile) {
  const texture = new THREE.CanvasTexture(toile);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Dessin de l'étoffe : laine croisée de couleur unie, galon brodé ou bandes au bout ; ou tweed.
function motif({ teinte, galon, bandes, tissage }) {
  if (tissage) {
    const { large, haut } = tissage;
    const toile = Object.assign(document.createElement('canvas'), { width: Math.round(large * 1100), height: Math.round(haut * 1100) });
    const d = toile.getContext('2d');
    d.fillStyle = css(teinte);
    d.fillRect(0, 0, toile.width, toile.height);
    tweed(d, toile.width, toile.height, tissage);
    return peindre(toile);
  }
  const [l, h] = galon ? [256, 512] : [128, 256];
  const toile = Object.assign(document.createElement('canvas'), { width: l, height: h });
  const d = toile.getContext('2d');
  d.fillStyle = css(teinte);
  d.fillRect(0, 0, l, h);
  if (bandes) {
    d.fillStyle = css(bandes);
    d.fillRect(0, h * 0.80, l, h * 0.035);
    d.fillRect(0, h * 0.86, l, h * 0.055);
  }
  const fils = d.getImageData(0, 0, l, h);
  const [passe, chine] = [ondee(l, h, l / 5, 11), ondee(l, h, 3, 29)];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < l; x += 1) {
      const nuance = 1 + 0.07 * passe(x, y) + 0.05 * chine(x, y * 0.4) + ((x + y) % 4 < 2 ? 0.035 : -0.035);
      for (let c = 0; c < 3; c += 1) fils.data[(y * l + x) * 4 + c] *= nuance;
    }
  }
  d.putImageData(fils, 0, 0);
  if (galon) {
    for (const [marge, large] of [[8, 9], [19, 3]]) {
      cordon(d, galon, marge, h - marge, l - marge * 2, large);
      for (const x of [marge, l - marge]) cordon(d, galon, x, 0, h - marge + large / 2, large, Math.PI / 2);
    }
  }
  return peindre(toile);
}

// Niveau d'usure où chaque point se couvre de poussière. Même à la fin, la moitié de l'étoffe reste propre.
function nuages(l, h, alea) {
  const valeurs = new Float32Array(l * h);
  for (let octave = 0, maille = 4, force = 1; octave < 4; octave += 1, maille *= 2, force *= 0.6) {
    const grille = Array.from({ length: (maille + 1) ** 2 }, () => alea(0, force));
    for (let k = 0; k < valeurs.length; k += 1) {
      const [x, y] = [((k % l) / l) * maille, (Math.floor(k / l) / h) * maille * 0.7];
      const [i, j] = [Math.floor(x), Math.floor(y)];
      const [a, b] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
      const n = j * (maille + 1) + i;
      valeurs[k] += (grille[n] * (1 - a) + grille[n + 1] * a) * (1 - b) + (grille[n + maille + 1] * (1 - a) + grille[n + maille + 2] * a) * b;
    }
  }
  const niveaux = new Float32Array(valeurs.length);
  [...valeurs.keys()].sort((a, b) => valeurs[a] - valeurs[b]).forEach((k, rang) => { niveaux[k] = 0.2 + 1.35 * (rang / valeurs.length); });
  return niveaux;
}

// Où une étoffe cède : niveau d'usure, de 0 à 1, à partir duquel chaque point est troué (rouge) ou taché (vert).
// `accrocs` : déchirures parties du bas ; `trous` : au milieu ; `franges` : niveau où tout le bas s'effiloche ;
// `debut` : niveau en dessous duquel l'étoffe reste intacte ; `poussiere` : au lieu de taches, des nuages de poussière.
function carteUsure({ graine = 1, accrocs = 0, trous = 0, franges = 1, taches = 0, debut = 0, poussiere = false }) {
  const [l, h] = [96, 192];
  const donnees = new Uint8Array(l * h * 4).fill(255);
  let etat = graine;
  const alea = (min, max) => {
    etat = (etat * 16807) % 2147483647;
    return min + ((etat % 10000) / 10000) * (max - min);
  };
  const vague = Array.from({ length: 5 }, (_, i) => [alea(0, 6.3), (i + 1) * alea(3, 6), 1 / (i + 1.4)]);
  const onde = (x) => vague.reduce((t, [phase, rythme, force]) => t + force * Math.sin(x * rythme + phase), 0) / 2;
  const fentes = Array.from({ length: accrocs }, (_, i) => ({ u: (i + alea(0.2, 0.8)) / accrocs, large: alea(0.035, 0.075), haut: alea(0.22, 0.62), niveau: debut + alea(0.08, 0.6) * (1 - debut), penche: alea(-0.12, 0.12) }));
  const creux = Array.from({ length: trous }, () => ({ u: alea(0.1, 0.9), v: alea(0.15, 0.85), large: alea(0.03, 0.075), haut: alea(0.02, 0.06), angle: alea(-1, 1), niveau: debut + alea(0.12, 0.66) * (1 - debut) }));
  const nuage = poussiere && nuages(l, h, alea);
  const sang = Array.from({ length: taches }, () => ({ u: alea(0.05, 0.95), v: alea(0.05, 0.95), large: alea(0.10, 0.26), haut: alea(0.03, 0.09), niveau: alea(0.12, 0.7) }));
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < l; i += 1) {
      const [u, v] = [i / (l - 1), j / (h - 1)]; // v : 0 au bas de l'étoffe, 1 en haut
      const dent = 0.018 * onde(v * 9 + u * 3) + 0.012 * onde(u * 21 - v * 17);
      let ouvre = franges + v * 2.6 + 0.22 * onde(u * 5) + 0.09 * onde(u * 31);
      for (const f of fentes) {
        const monte = v / f.haut;
        if (monte < 1) ouvre = Math.min(ouvre, f.niveau + 0.25 * monte + (0.4 * Math.abs(u + dent - f.u - f.penche * v)) / (f.large * (1 - monte) ** 0.7 + 1e-3));
      }
      for (const t of creux) {
        const [x, y] = [u + dent - t.u, (v + dent - t.v) * 1.1];
        const [cx, cy] = [x * Math.cos(t.angle) + y * Math.sin(t.angle), y * Math.cos(t.angle) - x * Math.sin(t.angle)];
        ouvre = Math.min(ouvre, t.niveau + 0.36 * Math.hypot(cx / t.large, cy / t.haut));
      }
      let tache = 1;
      for (const t of sang) tache = Math.min(tache, t.niveau + 0.28 * Math.hypot((u + dent * 2 - t.u) / t.large, (v + dent - t.v) / t.haut) ** 2);
      const k = (j * l + i) * 4;
      donnees[k] = Math.round(Math.min(1, Math.max(0.03, ouvre)) * 255);
      donnees[k + 1] = Math.round(Math.min(1, Math.max(0.03, nuage ? nuage[j * l + i] : tache)) * 255);
    }
  }
  const texture = new THREE.DataTexture(donnees, l, h);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// `relief` : hauteur de son grain, en mètres, lue dans le dessin ; `laine` : ses dimensions, si en s'usant elle se froisse et prend
// la poussière comme le vêtement qu'elle prolonge, au lieu de se tacher de sang.
function matiereEtoffe(dessin, uniforms, { usure = null, doublure, laine = null, relief = 0 } = {}) {
  const materiau = preparerMatiere(new THREE.MeshStandardMaterial({ map: dessin, side: THREE.DoubleSide, roughness: relief ? 0.95 : 0.82, ...(relief && { bumpMap: dessin, bumpScale: relief }) }), uniforms);
  const preparer = materiau.onBeforeCompile;
  const envers = { value: doublure === undefined ? null : new THREE.Color(doublure) };
  materiau.onBeforeCompile = (shader) => {
    preparer(shader);
    let entete = '';
    let couleur = '';
    let forme = '';
    if (doublure !== undefined) {
      shader.uniforms.envers = envers;
      entete += '\nuniform vec3 envers;';
      couleur += '\nif (!gl_FrontFacing) diffuseColor.rgb = envers;';
    }
    if (usure) {
      shader.uniforms.carteUsure = { value: usure };
      entete += '\nuniform sampler2D carteUsure;\nuniform vec2 usure;';
      couleur += `
        vec2 cede = texture2D(carteUsure, vMapUv).rg;
        float ouvert = usure.x - cede.r;
        if (ouvert > 0.0) discard;
        diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(-0.07, 0.0, ouvert);
        ${laine ? `vec2 pli = froisser(vec3(vMapUv * etendue, 0.0), usure.x);
        diffuseColor.rgb = mix(diffuseColor.rgb * ombrePlis(pli), POUDRE, voile(usure.x - cede.g) * depot(diffuseColor.rgb));` : `float tache = smoothstep(0.0, 0.05, usure.y - cede.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.002, 0.003), tache * 0.85);`}`;
      if (laine) {
        shader.uniforms.etendue = { value: new THREE.Vector2(laine.large, laine.haut) };
        entete += '\nuniform vec2 etendue;';
        forme = '\nnormal = incliner(normal, creuxPlis(pli));';
      }
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${entete}`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>${usure && laine ? LAINE_USEE : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${couleur}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${forme}`);
  };
  materiau.customProgramCacheKey = () => `etoffe-${doublure !== undefined}-${Boolean(usure)}-${Boolean(laine)}-${relief > 0}`;
  return materiau;
}

class Nappe {
  constructor(modele, reglage, couleurs, uniforms) {
    const { rangs: m, longueur, bas } = reglage;
    // `basque` : cousue au bas d'un vêtement, sur des points mesurés par la forge.
    const couture = modele.os.bassin.userData.basques?.[reglage.basque];
    const n = couture?.length ?? reglage.colonnes;
    const points = couture ?? (reglage.arc ? arc(reglage.arc, n) : ligne(reglage.de, reglage.a, n));
    this.attache = new Attache(modele, reglage.os, points);
    this.tenus = new Float32Array(n * 3);
    let haut = 0;
    for (let i = 1; i < n; i += 1) haut += a.fromArray(points[i]).distanceTo(b.fromArray(points[i - 1]));
    this.grille = new Grille({ n, m, largeurHaut: haut, largeurBas: bas, longueur, air: reglage.air, vent: reglage.vent, poids: reglage.poids, plafond: reglage.plafond, devant: reglage.devant });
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
    const tissage = reglage.tissage && { ...reglage.tissage, fils: couleurs(reglage.tissage.fils), large: (haut + bas) / 2, haut: longueur };
    this.dessin = motif({ ...reglage, teinte: couleurs(reglage.teinte), tissage });
    this.usure = reglage.usure ? carteUsure(reglage.usure) : null;
    const doublure = reglage.doublure === undefined ? undefined : couleurs(reglage.doublure);
    this.maille = new THREE.Mesh(geometrie, matiereEtoffe(this.dessin, uniforms, { usure: this.usure, doublure, laine: reglage.usure?.poussiere ? tissage : null, relief: tissage ? 0.006 : 0 }));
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
  const maille = new THREE.Mesh(geometrie, matiereEtoffe(dessin, uniforms));
  if (broches) {
    const metal = new THREE.MeshStandardMaterial({ color: broches, metalness: 1, roughness: 0.28 });
    for (const bout of [points[0], points.at(-1)]) {
      const broche = new THREE.Mesh(new THREE.SphereGeometry(rayon * 0.82, 14, 10), metal);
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
    this.usure = { value: new THREE.Vector2() };
    const uniforms = { energie: { value: new THREE.Color(0) }, flash: modele.flash, usure: this.usure };
    this.volumes = new Volumes(modele, [...VOLUMES[fiche.corps], ...(modele.fourreau ? [Fourreau.volume] : [])]);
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

  // Le personnage change de place d'un coup : ses étoffes repartent au repos.
  replacer() {
    for (const { grille } of this.pieces) grille.pret = false;
  }

  // `contexte` : { sens, temps, echelle } ; `buste` : { niveau, suite }, ce qu'ont subi les épaules (blessures.js).
  maj(h, contexte, visible, buste) {
    if (!this.pieces.length) return;
    if (buste) this.usure.value.set(buste.niveau, buste.suite);
    this.volumes.maj();
    for (const { maille } of this.fixes) maille.visible = visible;
    for (const piece of this.pieces) {
      piece.maille.visible = visible;
      if (visible) piece.maj(h, this.volumes, contexte);
    }
  }

  detruire() {
    for (const { maille, dessin, usure } of [...this.pieces, ...this.fixes]) {
      dessin.dispose();
      usure?.dispose();
      maille.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    }
  }
}
