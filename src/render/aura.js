// Aura d'un combattant : des flammes tout autour de sa silhouette quand il l'accumule, et son « stand »,
// un double de lumière qui prend la même pose et se tient exactement là où le coup frappe.
import * as THREE from 'three';

const { damp, clamp } = THREE.MathUtils;
const HAUTEUR = 1.9;
const DISPARITION = 0.2; // secondes
const DEVANT = 0.42; // le double passe devant l'adversaire qu'il frappe
const COTE = 3.7; // mètres couverts par l'image des flammes, pour un corps à taille réelle
const DERRIERE = 0.38; // les flammes brûlent derrière lui : elles ne cachent ni son visage ni ses gestes
const FINESSE = 128; // points de la silhouette, sur un côté

const BRUIT = `
  float hasard(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float bruit(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hasard(i), hasard(i + vec3(1, 0, 0)), f.x), mix(hasard(i + vec3(0, 1, 0)), hasard(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hasard(i + vec3(0, 0, 1)), hasard(i + vec3(1, 0, 1)), f.x), mix(hasard(i + vec3(0, 1, 1)), hasard(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;
// Du violet profond au blanc : plus l'aura est chargée, plus elle est claire.
const CLAIRE = 'mix(teinte * 2.0 + 0.12, vec3(1.8, 1.65, 2.05), clarte * 0.85)';

// ---------- silhouette floutée, puis flammes ----------
const plan = new THREE.PlaneGeometry(1, 1);
const PLEIN_CADRE = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }';
const adoucir = new THREE.ShaderMaterial({
  uniforms: { carte: { value: null }, pas: { value: new THREE.Vector2() } },
  vertexShader: PLEIN_CADRE,
  fragmentShader: `
    uniform sampler2D carte;
    uniform vec2 pas;
    varying vec2 vUv;
    void main() {
      float s = texture2D(carte, vUv).r * 0.1964;
      s += (texture2D(carte, vUv + pas * 1.41).r + texture2D(carte, vUv - pas * 1.41).r) * 0.2969;
      s += (texture2D(carte, vUv + pas * 3.29).r + texture2D(carte, vUv - pas * 3.29).r) * 0.0945;
      s += (texture2D(carte, vUv + pas * 5.18).r + texture2D(carte, vUv - pas * 5.18).r) * 0.0104;
      gl_FragColor = vec4(s, s, s, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const cadre = new THREE.Mesh(plan, adoucir);
cadre.frustumCulled = false;
const vue = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 20);
const blanc = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false, depthTest: false, depthWrite: false });
const [axe, centre] = [new THREE.Vector3(), new THREE.Vector3()];

class Flammes {
  // `uniforms` : temps, clarté, force et teinte ; `rang` : place parmi ce qui est dessiné par-dessus la scène ;
  // `creux` : ne brûle qu'autour du corps, pas à travers lui.
  constructor(uniforms, rang, creux) {
    const image = (n) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: false });
    this.masque = image(FINESSE);
    this.flou = [image(FINESSE / 2), image(FINESSE / 2)];
    this.coulisse = new THREE.Scene(); // on n'y trouve que la silhouette
    this.silhouette = new THREE.Group();
    this.coulisse.add(this.silhouette);
    this.materiau = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, halo: { value: this.flou[1].texture }, masque: { value: this.masque.texture }, cote: { value: COTE } },
      defines: creux ? { CREUX: 1 } : {},
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D halo, masque;
        uniform float temps, clarte, force, cote;
        uniform vec3 teinte;
        varying vec2 vUv;
        ${BRUIT}
        void main() {
          vec2 m = (vUv - 0.5) * cote;
          vec3 q = vec3(m.x * 3.4, m.y * 1.7 - temps * 2.3, temps * 0.6);
          float fin = bruit(q * 2.4 + 7.0);
          float langue = clamp((bruit(q) * 0.62 + fin * 0.38 - 0.22) * 1.8, 0.0, 1.0);
          // Chaque point cherche le corps au-dessous de lui : les flammes montent, plus ou moins haut selon les langues.
          float chaleur = 0.0;
          for (int i = 0; i < 5; i++) {
            float t = float(i) / 4.0;
            vec2 d = vec2((fin - 0.5) * 0.15, -(0.12 + 0.52 * langue)) * t;
            chaleur = max(chaleur, texture2D(halo, vUv + d / cote).r * (1.0 - 0.62 * t));
          }
          float flamme = smoothstep(0.34 - 0.26 * langue, 0.86 - 0.30 * langue, chaleur);
          float lueur = 0.22 * chaleur * chaleur + flamme * (0.35 + 0.75 * langue);
          vec3 couleur = mix(teinte * 1.25, ${CLAIRE}, clamp(chaleur * (0.35 + 0.75 * clarte) + flamme * 0.25, 0.0, 1.0));
          #ifdef CREUX
            lueur *= 0.75 * (1.0 - 0.9 * texture2D(masque, vUv).r);
          #endif
          // Rien ne doit s'arrêter net au bord de l'image.
          vec2 bord = smoothstep(vec2(0.0), vec2(0.06), min(vUv, 1.0 - vUv));
          gl_FragColor = vec4(couleur * lueur * force * bord.x * bord.y, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.maille = new THREE.Mesh(plan, this.materiau);
    Object.assign(this.maille, { visible: false, frustumCulled: false, renderOrder: rang });
  }

  // Tient l'image face à la caméra, centrée sur (x, y, z), puis y dessine la silhouette floutée.
  dessiner(moteur, camera, { x, y, z, echelle }) {
    const { maille, masque, flou } = this;
    const cote = COTE * echelle;
    centre.set(x, y, z);
    axe.copy(centre).sub(camera.position);
    const loin = Math.max(1, axe.length());
    axe.divideScalar(loin);
    vue.left = -(vue.right = cote / 2);
    vue.bottom = -(vue.top = cote / 2);
    vue.position.copy(centre).addScaledVector(axe, -10);
    vue.lookAt(centre);
    vue.updateProjectionMatrix();
    maille.quaternion.copy(vue.quaternion);
    maille.position.copy(centre).addScaledVector(axe, DERRIERE);
    maille.scale.setScalar(cote * (1 + DERRIERE / loin)); // plus loin, donc un peu plus grande
    this.materiau.uniforms.cote.value = cote;

    const [cible, ombres] = [moteur.getRenderTarget(), moteur.shadowMap.autoUpdate];
    moteur.shadowMap.autoUpdate = false;
    moteur.setRenderTarget(masque);
    moteur.clear();
    moteur.render(this.coulisse, vue);
    [masque, flou[0]].forEach((source, i) => {
      adoucir.uniforms.carte.value = source.texture;
      adoucir.uniforms.pas.value.set(i ? 0 : 2 / FINESSE, i ? 2 / FINESSE : 0);
      moteur.setRenderTarget(flou[i]);
      moteur.render(cadre, vue);
    });
    moteur.shadowMap.autoUpdate = ombres;
    moteur.setRenderTarget(cible);
  }

  detruire() {
    for (const cible of [this.masque, ...this.flou]) cible.dispose();
    this.materiau.dispose();
  }
}

// ---------- corps de lumière ----------
// `profondeur` : ne dessine rien, mais cache l'intérieur : on ne voit que la surface la plus proche.
function lumiere(uniforms, profondeur) {
  const materiau = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: profondeur, colorWrite: !profondeur, blending: profondeur ? THREE.NoBlending : THREE.AdditiveBlending });
  if (profondeur) return materiau;
  materiau.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLieu;\nvarying float vBord;')
      .replace('#include <skinning_vertex>', 'vLieu = transformed;\n#include <skinning_vertex>')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vBord = 1.0 - abs(dot(normalize(normalMatrix * objectNormal), normalize(mvPosition.xyz)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float temps, clarte, force;\nuniform vec3 teinte;\nvarying vec3 vLieu;\nvarying float vBord;\n${BRUIT}`)
      .replace('#include <opaque_fragment>', `
        float flux = bruit(vLieu * vec3(9.0, 5.0, 9.0) - vec3(0.0, temps * 4.2, 0.0));
        float veine = smoothstep(0.52, 0.78, bruit(vLieu * vec3(16.0, 7.0, 16.0) - vec3(0.0, temps * 6.0, 0.0)));
        float lueur = 0.12 + 0.85 * pow(vBord, 1.7) + 0.26 * flux * flux + veine * (0.14 + 0.3 * clarte);
        outgoingLight = mix(teinte * 0.7, ${CLAIRE}, clamp(lueur, 0.0, 1.0)) * lueur * force * (0.8 + 0.6 * clarte);
        diffuseColor.a = 1.0;
        #include <opaque_fragment>`);
  };
  materiau.customProgramCacheKey = () => 'aura-corps';
  return materiau;
}

// Une copie des mailles du modèle, qui garde la dernière pose qu'on lui a donnée.
class Copie {
  constructor(mailles) {
    this.parts = mailles.map((source) => {
      const os = new THREE.Skeleton(source.skeleton.bones, source.skeleton.boneInverses);
      os.computeBoneTexture();
      os.update = () => {};
      return { source, os };
    });
  }

  // Remplit `groupe` de ces mailles, dessinées avec cette matière.
  habiller(groupe, materiau, rang = 0) {
    for (const { source: { geometry, morphTargetInfluences, morphTargetDictionary }, os } of this.parts) {
      const maille = new THREE.SkinnedMesh(geometry, materiau);
      Object.assign(maille, { morphTargetInfluences, morphTargetDictionary, bindMode: THREE.DetachedBindMode, frustumCulled: false, renderOrder: rang });
      maille.bind(os, new THREE.Matrix4());
      groupe.add(maille);
    }
  }

  suivre() {
    for (const { source: { skeleton }, os } of this.parts) {
      skeleton.update();
      os.boneMatrices.set(skeleton.boneMatrices);
      os.boneTexture.needsUpdate = true;
    }
  }

  detruire() {
    for (const { os } of this.parts) os.dispose();
  }
}

export class Aura {
  constructor(modele, teinte) {
    const uniforms = () => ({ temps: { value: 0 }, clarte: { value: 0 }, force: { value: 0 }, teinte: { value: new THREE.Color(teinte) } });
    const corps = modele.mailles.filter(({ name }) => name === 'corps');
    this.autour = { uniforms: uniforms(), copie: new Copie(corps) };
    this.stand = { uniforms: uniforms(), copie: new Copie(modele.mailles), objet: new THREE.Group() };
    this.autour.flammes = new Flammes(this.autour.uniforms, 4, false);
    this.stand.flammes = new Flammes(this.stand.uniforms, 4, true);
    for (const { copie, flammes } of [this.autour, this.stand]) copie.habiller(flammes.silhouette, blanc);
    this.matieres = [true, false].map((profondeur) => lumiere(this.stand.uniforms, profondeur));
    this.matieres.forEach((materiau, i) => this.stand.copie.habiller(this.stand.objet, materiau, 5 + i));
    this.stand.objet.visible = false;
    this.objets = [this.stand.objet, this.stand.flammes.maille, this.autour.flammes.maille]; // à placer directement dans la scène
    this.presence = 0; // du stand, de 0 à 1
    this.lieu = { x: 0, y: 0, echelle: 1, devant: 0 };
    this.origine = { x: 0, y: 0 };
    this.vitesse = 0;
  }

  // `stand` : { x, y, echelle, clarte, devant } dans le monde, ou rien ; `intensite` : aura qui l'entoure, de 0 à 1.
  // (x, y) : pieds du combattant.
  maj(h, { x, y, visible, stand, intensite, clarte }) {
    for (const { uniforms } of [this.stand, this.autour]) uniforms.temps.value = (uniforms.temps.value + h) % 600;
    this.majStand(h, stand, x, y, visible);
    const { uniforms, flammes, copie } = this.autour;
    uniforms.force.value = damp(uniforms.force.value, visible ? intensite : 0, 9, h);
    uniforms.clarte.value = damp(uniforms.clarte.value, clarte, 8, h);
    flammes.maille.visible = visible && uniforms.force.value > 0.02;
    if (!flammes.maille.visible) return;
    copie.suivre();
    this.pieds = { x, y };
  }

  majStand(h, stand, x, y, visible) {
    const { uniforms, objet, copie, flammes } = this.stand;
    if (stand) {
      const nouveau = this.presence < 0.05;
      this.vitesse = nouveau || h === 0 ? this.vitesse : damp(this.vitesse, (stand.x - this.lieu.x) / h, 20, h);
      if (nouveau) this.vitesse = 0;
      Object.assign(this.lieu, stand);
      Object.assign(this.origine, { x, y });
      this.presence = Math.min(1, this.presence + h / 0.07);
      uniforms.clarte.value = stand.clarte;
      copie.suivre();
    } else {
      // Il poursuit sur son élan en s'effaçant, figé dans sa dernière pose.
      this.presence = Math.max(0, this.presence - h / DISPARITION);
      this.lieu.x += this.vitesse * h * this.presence;
      this.lieu.echelle *= 1 + 0.9 * h;
    }
    objet.visible = visible && this.presence > 0.01;
    flammes.maille.visible = objet.visible;
    if (!objet.visible) return;
    // Ses pieds sous le centre de la zone de frappe, quand ceux du modèle sont à son origine.
    const { echelle, devant } = this.lieu;
    uniforms.force.value = this.presence * clamp(0.8 + 0.45 * uniforms.clarte.value, 0, 1.3);
    objet.scale.setScalar(echelle);
    objet.position.set(this.lieu.x - this.origine.x * echelle, this.lieu.y - (HAUTEUR * echelle) / 2 - this.origine.y * echelle, devant * DEVANT);
    flammes.silhouette.scale.copy(objet.scale);
    flammes.silhouette.position.copy(objet.position);
  }

  // Avant chaque image affichée : redessine les silhouettes d'où partent les flammes. `tout` : même invisibles.
  dessiner(moteur, camera, tout = false) {
    const { stand, autour, lieu, pieds = { x: 0, y: 0 } } = this;
    if (stand.objet.visible || tout) stand.flammes.dessiner(moteur, camera, { x: lieu.x, y: lieu.y + 0.1 * lieu.echelle, z: lieu.devant * DEVANT, echelle: lieu.echelle });
    if (autour.flammes.maille.visible || tout) autour.flammes.dessiner(moteur, camera, { ...pieds, y: pieds.y + 1.15, z: 0, echelle: 1 });
  }

  detruire() {
    for (const { copie, flammes } of [this.stand, this.autour]) {
      copie.detruire();
      flammes.detruire();
    }
    for (const materiau of this.matieres) materiau.dispose();
  }
}
