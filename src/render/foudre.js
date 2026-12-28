// Éclairs : des lignes brisées et ramifiées, retracées une trentaine de fois par seconde, toutes dessinées d'un seul appel.
// `tracer` en montre un pour cette image seulement : à rappeler tant qu'il dure. `jeter` le laisse vivre et s'éteindre seul.
// Sa forme ne dépend que de sa graine et de l'heure : entre deux tracés, il ne bouge que si ses bouts bougent.
// Partout, un lieu est un { x, y, z } en mètres, dans le monde.
import * as THREE from 'three';

const CADENCE = 28; // tracés par seconde
const LARGE = 7; // demi-largeur du ruban, en demi-largeurs du cœur : la place du halo
const PIXELS_MIN = 0.75; // un éclair lointain garde au moins cette demi-largeur, en pixels
const { lerp } = THREE.MathUtils;

const SOMMETS = `
  attribute vec3 tangente; attribute vec3 trait; attribute vec3 teinte;
  uniform float hauteur; varying float vTravers; varying float vForce; varying vec3 vTeinte; varying vec3 vLieu;
  void main() {
    vLieu = position;
    vec4 vue = modelViewMatrix * vec4(position, 1.0);
    vec3 vers = normalize(vue.xyz);
    vec3 travers = cross((modelViewMatrix * vec4(tangente, 0.0)).xyz, vers);
    travers /= max(length(travers), 0.0001);
    float mini = ${PIXELS_MIN.toFixed(2)} * 2.0 * -vue.z / (projectionMatrix[1][1] * hauteur);
    float demi = trait.y > 0.0 ? max(trait.y, mini) : 0.0;
    vue.xyz += travers * trait.x * demi * ${LARGE.toFixed(1)} - vers * 0.07; // un peu devant ce qu'il touche
    vTravers = trait.x * ${LARGE.toFixed(1)};
    vForce = trait.z;
    vTeinte = teinte;
    gl_Position = projectionMatrix * vue;
  }`;

const PIXELS = `
  varying float vTravers; varying float vForce; varying vec3 vTeinte;
  void main() {
    float u = abs(vTravers);
    float coeur = 1.0 - smoothstep(0.55, 1.5, u);
    float halo = exp(-u * 1.1) * (1.0 - smoothstep(4.5, ${LARGE.toFixed(1)}, u));
    vec3 lumiere = mix(vTeinte, vec3(1.0), 0.7) * coeur * 6.0 + vTeinte * halo * 1.9;
    gl_FragColor = vec4(lumiere * vForce, min(1.0, coeur * 0.85 + halo * 0.35) * min(vForce, 1.0));
  }`;

// Suite de nombres entre 0 et 1, toujours la même pour une graine donnée.
export function suite(graine) {
  let etat = (Math.imul(graine | 0, 48271) >>> 1) + 1;
  return () => {
    etat = (etat * 16807) % 2147483647;
    return etat / 2147483647;
  };
}

export class Foudre {
  // `points` : combien de points de lignes il peut montrer à la fois ; au-delà, les derniers éclairs demandés manquent.
  // `couleur` : celle des éclairs qui n'en demandent pas une autre ; `pixels` : une autre façon de peindre le ruban (ecriture.js).
  constructor(points = 1500, couleur = new THREE.Color(0x7fbcff), pixels = PIXELS) {
    this.max = points;
    this.couleur = couleur;
    this.pris = 0;
    this.heure = 0;
    this.vivants = [];
    this.compte = 0;
    const champ = (taille) => new THREE.BufferAttribute(new Float32Array(points * 2 * taille), taille).setUsage(THREE.DynamicDrawUsage);
    const geometrie = new THREE.BufferGeometry();
    this.champs = { position: champ(3), tangente: champ(3), trait: champ(3), teinte: champ(3) };
    for (const [nom, valeurs] of Object.entries(this.champs)) geometrie.setAttribute(nom, valeurs);
    const index = new Uint32Array((points - 1) * 6);
    for (let i = 0; i < points - 1; i += 1) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
    geometrie.setIndex(new THREE.BufferAttribute(index, 1));
    const materiau = new THREE.ShaderMaterial({
      uniforms: { hauteur: { value: 720 } }, vertexShader: SOMMETS, fragmentShader: pixels, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.maille = new THREE.Mesh(geometrie, materiau); // à placer directement dans la scène
    Object.assign(this.maille, { frustumCulled: false, renderOrder: 9, visible: false });
    const taille = new THREE.Vector2();
    this.maille.onBeforeRender = (renderer) => {
      materiau.uniforms.hauteur.value = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(taille).y;
      materiau.uniformsNeedUpdate = true;
    };
    this.ligne = new Float32Array(65 * 3);
    this.rameau = new Float32Array(17 * 3);
  }

  // À appeler une fois par image, avant les `tracer`. `h` : secondes écoulées.
  commencer(h) {
    this.pris = 0;
    this.heure += h;
    for (const e of this.vivants) {
      e.age += h;
      const reste = 1 - e.age / e.duree;
      if (reste > 0) this.tracer(e.de, e.a, { ...e, force: e.force * (reste > 0.6 ? 1 : reste / 0.6) });
    }
    this.vivants = this.vivants.filter((e) => e.age < e.duree);
  }

  // À appeler après le dernier `tracer` de l'image.
  finir(visible = true) {
    const { maille, champs, pris } = this;
    maille.visible = visible && pris > 1;
    if (!maille.visible) return;
    maille.geometry.setDrawRange(0, (pris - 1) * 6);
    for (const c of Object.values(champs)) {
      c.clearUpdateRanges();
      c.addUpdateRange(0, pris * 2 * c.itemSize);
      c.needsUpdate = true;
    }
  }

  // Un éclair qui s'éteint seul après `duree` secondes. `de` et `a` sont relus à chaque image : on peut les déplacer.
  jeter(de, a, { duree = 0.12, force = 1, ...options }) {
    this.compte += 1;
    const eclair = { graine: 7919 + this.compte * 31, ...options, de, a, duree, force, age: 0 };
    this.vivants.push(eclair);
    return eclair;
  }

  // Un éclair de `de` à `a`, pour cette image.
  // couleur : THREE.Color ; largeur : demi-largeur du cœur (m) ; ecart : à quel point il zigzague, en part de sa longueur ;
  // branches : nombre de rameaux ; effile : 1 s'il s'amincit jusqu'à disparaître au bout ;
  // autour : { x, y, z, rayon }, une boule dont il épouse la surface.
  tracer(de, a, { couleur = this.couleur, largeur = 0.012, ecart = 0.16, branches = 0, force = 1, graine = 1, effile = 0, autour, finesse = 4 } = {}) {
    if (force <= 0.01) return;
    const hasard = this.tirage(graine);
    const longueur = Math.hypot(a.x - de.x, a.y - de.y, a.z - de.z);
    const n = 2 ** finesse;
    const { ligne } = this;
    ligne.set([de.x, de.y, de.z]);
    ligne.set([a.x, a.y, a.z], n * 3);
    this.agiter(ligne, n, ecart * longueur, hasard);
    if (autour) {
      for (let i = 0; i <= n; i += 1) {
        const [x, y, z] = [ligne[i * 3] - autour.x, ligne[i * 3 + 1] - autour.y, ligne[i * 3 + 2] - autour.z];
        const r = (autour.rayon * (0.97 + 0.08 * hasard())) / (Math.hypot(x, y, z) || 1);
        ligne.set([autour.x + x * r, autour.y + y * r, autour.z + z * r], i * 3);
      }
    }
    // Il vacille d'un tracé à l'autre.
    const vif = force * lerp(0.72, 1.28, hasard());
    this.poser(ligne, n, largeur, vif, couleur, effile);
    const { rameau } = this;
    for (let b = 0; b < branches; b += 1) {
      const i = Math.floor(lerp(0.12, 0.82, hasard()) * n);
      const [x, y, z] = [ligne[i * 3], ligne[i * 3 + 1], ligne[i * 3 + 2]];
      const l = longueur * lerp(0.14, 0.36, hasard());
      const s = l / (longueur || 1);
      rameau.set([x, y, z]);
      rameau.set([
        x + (a.x - de.x) * s * 0.8 + (hasard() - 0.5) * 1.5 * l,
        y + (a.y - de.y) * s * 0.8 + (hasard() - 0.5) * 1.5 * l,
        z + (a.z - de.z) * s * 0.8 + (hasard() - 0.5) * 1.1 * l,
      ], 8 * 3);
      this.agiter(rameau, 8, 0.2 * l, hasard);
      this.poser(rameau, 8, largeur * 0.55, vif * lerp(0.35, 0.75, hasard()), couleur, 1);
    }
  }

  // Un éclair qui suit une courbe : `lieu(t)` en donne les points, de t = 0 à 1. `ecart` : en mètres.
  suivre(lieu, { couleur = this.couleur, largeur = 0.012, ecart = 0.05, force = 1, graine = 1, effile = 0 } = {}) {
    if (force <= 0.01) return;
    const hasard = this.tirage(graine);
    const n = 16;
    for (let i = 0; i <= n; i += 1) {
      const { x, y, z } = lieu(i / n);
      this.ligne.set([x + (hasard() - 0.5) * 2 * ecart, y + (hasard() - 0.5) * 2 * ecart, z + (hasard() - 0.5) * 2 * ecart], i * 3);
    }
    this.poser(this.ligne, n, largeur, force * lerp(0.72, 1.28, hasard()), couleur, effile);
  }

  // Des nombres au hasard qui changent `cadence` fois par seconde.
  tirage(graine, cadence = CADENCE) {
    return suite(graine * 7919 + Math.floor(this.heure * cadence + graine * 0.37) * 104729);
  }

  // Quelques éclairs courts qui partent d'un point dans tous les sens, ou vers `vers` (angle dans le plan du jeu).
  gerbe(lieu, nombre, longueur, { vers = null, ouverture = Math.PI * 2, graine = 1, profondeur = 0.7, ...options } = {}) {
    const hasard = this.tirage(graine, 16);
    for (let i = 0; i < nombre; i += 1) {
      const angle = (vers ?? 0) + (hasard() - 0.5) * ouverture;
      const l = longueur * lerp(0.45, 1.1, hasard());
      this.tracer(lieu, { x: lieu.x + Math.cos(angle) * l, y: lieu.y + Math.sin(angle) * l, z: lieu.z + (hasard() - 0.5) * 2 * l * profondeur }, { ecart: 0.22, effile: 1, finesse: 3, ...options, graine: graine + i * 13 });
    }
  }

  // Place les points intermédiaires, du plus grand zigzag au plus fin.
  agiter(points, n, ampleur, hasard) {
    let force = ampleur;
    for (let pas = n; pas > 1; pas /= 2) {
      const demi = pas / 2;
      for (let i = demi; i < n; i += pas) {
        for (let c = 0; c < 3; c += 1) {
          const k = i * 3 + c;
          const milieu = (points[(i - demi) * 3 + c] + points[(i + demi) * 3 + c]) / 2;
          points[k] = milieu + (hasard() - 0.5) * 2 * force * (c === 2 ? 0.7 : 1);
        }
      }
      force *= 0.52;
    }
  }

  // Écrit une ligne dans les tableaux. Un point de largeur nulle à chaque bout la sépare de ses voisines.
  poser(points, n, largeur, force, couleur, effile) {
    if (this.pris + n + 3 > this.max) return;
    const { position, tangente, trait, teinte } = this.champs;
    for (let i = -1; i <= n + 1; i += 1) {
      const j = Math.min(n, Math.max(0, i));
      const [g, d] = [Math.max(0, j - 1) * 3, Math.min(n, j + 1) * 3];
      const [x, y, z] = [points[j * 3], points[j * 3 + 1], points[j * 3 + 2]];
      const [tx, ty, tz] = [points[d] - points[g], points[d + 1] - points[g + 1], points[d + 2] - points[g + 2]];
      const large = i !== j ? 0 : largeur * (1 - effile * (j / n) ** 1.5);
      const vif = force * (1 - 0.5 * effile * (j / n));
      for (let cote = 0; cote < 2; cote += 1) {
        const k = (this.pris * 2 + cote) * 3;
        position.array[k] = x; position.array[k + 1] = y; position.array[k + 2] = z;
        tangente.array[k] = tx; tangente.array[k + 1] = ty; tangente.array[k + 2] = tz;
        trait.array[k] = cote * 2 - 1; trait.array[k + 1] = large; trait.array[k + 2] = vif;
        teinte.array[k] = couleur.r; teinte.array[k + 1] = couleur.g; teinte.array[k + 2] = couleur.b;
      }
      this.pris += 1;
    }
  }

  detruire() {
    this.maille.geometry.dispose();
    this.maille.material.dispose();
  }
}
