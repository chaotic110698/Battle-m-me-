// Ce dont une plante est faite : des tiges rondes et des feuilles, redessinées à chaque image le long d'une courbe.
// Une seule géométrie, donc un seul dessin, pour toutes les tiges d'une même matière, ou pour tout un feuillage.
import * as THREE from 'three';

const TOUR = Math.PI * 2;
const [T, N, B, P] = [0, 1, 2, 3].map(() => new THREE.Vector3());

function maille(geometrie, sommets, index, materiau) {
  geometrie.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sommets * 3), 3));
  geometrie.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(sommets * 3), 3));
  geometrie.setIndex(index);
  const m = new THREE.Mesh(geometrie, materiau);
  m.frustumCulled = false; // ses points bougent : son encombrement d'origine ne veut rien dire
  m.castShadow = true;
  return m;
}

// Une direction qui tourne autour de `t`, aussi proche que possible de `reference`.
function perpendiculaire(t, reference, sortie) {
  sortie.copy(reference).addScaledVector(t, -reference.dot(t));
  if (sortie.lengthSq() < 1e-6) sortie.set(-t.y, t.x, 0);
  if (sortie.lengthSq() < 1e-6) sortie.set(1, 0, 0);
  return sortie.normalize();
}
const tangente = (points, i, sortie) => {
  sortie.copy(points[Math.min(i + 1, points.length - 1)]).sub(points[Math.max(i - 1, 0)]);
  return sortie.lengthSq() < 1e-10 ? sortie.set(0, 1, 0) : sortie.normalize();
};

// `nombre` tubes de `anneaux` points, fermés au bout par un rayon nul.
export class Tiges {
  constructor(nombre, anneaux, cotes, materiau) {
    Object.assign(this, { nombre, anneaux, cotes });
    const geometrie = new THREE.BufferGeometry();
    const parTige = anneaux * (cotes + 1);
    const [index, uv] = [[], []];
    for (let n = 0; n < nombre; n += 1) {
      for (let i = 0; i < anneaux; i += 1) {
        for (let j = 0; j <= cotes; j += 1) {
          uv.push(j / cotes, i / (anneaux - 1));
          if (i === anneaux - 1 || j === cotes) continue;
          const a = n * parTige + i * (cotes + 1) + j;
          index.push(a, a + 1, a + cotes + 1, a + 1, a + cotes + 2, a + cotes + 1);
        }
      }
    }
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.maille = maille(geometrie, nombre * parTige, index, materiau);
  }

  // `rayon(t)` : t de 0 à 1, de la base au bout. `reference` : où passe la couture, et ce qui fait face à cos = 1.
  poser(n, points, rayon, reference) {
    const { position, normal } = this.maille.geometry.attributes;
    const { anneaux, cotes } = this;
    for (let i = 0; i < anneaux; i += 1) {
      const t = i / (anneaux - 1);
      tangente(points, i, T);
      perpendiculaire(T, reference, N);
      B.crossVectors(T, N);
      const r = rayon(t);
      const pente = (rayon(Math.min(1, t + 0.02)) - rayon(Math.max(0, t - 0.02))) / 0.04 / Math.max(0.05, points[0].distanceTo(points[anneaux - 1]));
      for (let j = 0; j <= cotes; j += 1) {
        const a = (j / cotes) * TOUR;
        const k = n * anneaux * (cotes + 1) + i * (cotes + 1) + j;
        P.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        position.setXYZ(k, points[i].x + P.x * r, points[i].y + P.y * r, points[i].z + P.z * r);
        P.addScaledVector(T, THREE.MathUtils.clamp(-pente, -6, 6)).normalize();
        normal.setXYZ(k, P.x, P.y, P.z);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}

// `nombre` feuilles rubanées de `points` points, pliées le long de leur nervure.
export class Feuillage {
  constructor(nombre, points, materiau) {
    Object.assign(this, { nombre, points });
    const geometrie = new THREE.BufferGeometry();
    const [index, uv] = [[], []];
    for (let n = 0; n < nombre; n += 1) {
      for (let i = 0; i < points; i += 1) {
        for (let j = 0; j < 3; j += 1) {
          uv.push(j / 2, i / (points - 1));
          if (i === points - 1 || j === 2) continue;
          const a = (n * points + i) * 3 + j;
          index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
        }
      }
    }
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.maille = maille(geometrie, nombre * points * 3, index, materiau);
  }

  // `face` : la direction que regarde le plat de la feuille.
  poser(n, points, largeur, face) {
    const { position, normal } = this.maille.geometry.attributes;
    for (let i = 0; i < this.points; i += 1) {
      tangente(points, i, T);
      perpendiculaire(T, face, N);
      B.crossVectors(T, N);
      const demi = largeur(i / (this.points - 1)) / 2;
      for (let j = 0; j < 3; j += 1) {
        const k = (n * this.points + i) * 3 + j;
        const cote = j - 1;
        P.copy(points[i]).addScaledVector(B, cote * demi).addScaledVector(N, cote ? demi * 0.35 : 0);
        position.setXYZ(k, P.x, P.y, P.z);
        P.copy(N).addScaledVector(B, -cote * 0.45).normalize();
        normal.setXYZ(k, P.x, P.y, P.z);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}

// Courbe souple par `cles`, en `nombre` points également espacés. Avec `de` et `a`, n'en garde qu'une part (0 à 1).
export function courbe(cles, nombre, de = 0, a = 1) {
  const c = new THREE.CatmullRomCurve3(cles, false, 'centripetal');
  c.arcLengthDivisions = cles.length * 8;
  return Array.from({ length: nombre }, (_, i) => c.getPointAt(Math.min(1, de + ((a - de) * i) / (nombre - 1))));
}
