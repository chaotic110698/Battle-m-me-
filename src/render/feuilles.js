// Des feuilles de papier qui s'échappent d'un livre : couvertes d'écriture, elles tournoient, planent, puis disparaissent.
import * as THREE from 'three';

const TAILLE = [0.15, 0.21]; // m
const [L, H] = [48, 64]; // pixels d'une page
const alea = (min, max) => min + Math.random() * (max - min);
const [lieu, taille, matrice, tour, axe] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3()];

// Une page manuscrite : des lignes d'encre inégales sur du papier jauni.
function page() {
  const pixels = new Uint8Array(L * H * 4);
  for (let y = 0; y < H; y += 1) {
    const rang = Math.floor(y / 5);
    for (let x = 0; x < L; x += 1) {
      const mot = Math.sin(x * 0.9 + rang * 4.7) + Math.sin(x * 0.37 + rang * 2.1) > -0.6;
      const encre = y % 5 < 2 && mot && x > 6 && x < L - 6 && y > 6 && y < H - 6;
      pixels.set([...(encre ? [98, 84, 72] : [238, 226, 198]), 255], (y * L + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, L, H);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return texture;
}

export class Feuilles {
  constructor(max = 12) {
    this.max = max;
    const geometrie = new THREE.PlaneGeometry(...TAILLE, 5, 4);
    const { position } = geometrie.attributes;
    for (let i = 0; i < position.count; i += 1) position.setZ(i, 0.024 * Math.sin(position.getX(i) * 17) + 0.014 * Math.cos(position.getY(i) * 15));
    geometrie.computeVertexNormals();
    this.maille = new THREE.InstancedMesh(geometrie, new THREE.MeshStandardMaterial({ map: page(), roughness: 0.95, side: THREE.DoubleSide }), max); // à placer directement dans la scène
    Object.assign(this.maille, { frustumCulled: false, visible: false });
    this.vivantes = [];
  }

  // Elles partent de `lieu`, devant lui, en éventail.
  lancer({ x, y, z = 0 }, sens, nombre) {
    for (let k = 0; k < nombre; k += 1) {
      const angle = alea(-0.35, 1.05);
      const v = alea(3.2, 5.6);
      this.vivantes.push({
        x, y: y + alea(-0.05, 0.08), z: z + alea(-0.1, 0.15), vx: Math.cos(angle) * v * sens, vy: Math.sin(angle) * v, vz: alea(-0.8, 1.6),
        age: 0, duree: alea(0.8, 1.35), phase: alea(0, 6), axe: new THREE.Vector3(alea(-1, 1), alea(-1, 1), alea(-1, 1)).normalize(), angle: alea(0, 6), tourne: alea(5, 11),
      });
    }
    this.vivantes = this.vivantes.slice(-this.max);
  }

  // `sol(x, y)` : hauteur du sol sous un point.
  maj(h, sol) {
    const frein = Math.exp(-2.6 * h);
    for (const f of this.vivantes) {
      f.age += h;
      f.vx = f.vx * frein + Math.sin(f.age * 9 + f.phase) * 2.6 * h; // elle glisse d'un côté, puis de l'autre
      f.vy = f.vy * frein - 3.4 * h;
      f.vz *= frein;
      f.x += f.vx * h;
      f.y = Math.max(f.y + f.vy * h, sol(f.x, f.y) + 0.04);
      f.z += f.vz * h;
      f.angle += f.tourne * h * Math.max(0.25, 1 - f.age / f.duree);
    }
    this.vivantes = this.vivantes.filter((f) => f.age < f.duree);
    this.maille.visible = this.vivantes.length > 0;
    if (!this.maille.visible) return;
    this.vivantes.forEach((f, i) => {
      const reste = Math.min(1, f.age / 0.05, (1 - f.age / f.duree) / 0.22);
      matrice.compose(lieu.set(f.x, f.y, f.z), tour.setFromAxisAngle(axe.copy(f.axe), f.angle), taille.setScalar(Math.max(0.001, reste)));
      this.maille.setMatrixAt(i, matrice);
    });
    this.maille.count = this.vivantes.length;
    this.maille.instanceMatrix.needsUpdate = true;
  }

  detruire() {
    this.maille.material.map.dispose();
    this.maille.dispose();
  }
}
