// Reteint l'image d'un personnage : ses trois zones changent de couleur, avec leurs plis, leur grain et leur usure.
// La carte des zones (modeles/<nom>-zones.webp) range l'une sous l'autre trois images grises : la part de chaque zone dans
// chaque point. Remplacer une couleur revient alors à ajouter l'écart entre la nouvelle et l'ancienne, dans cette proportion.
import * as THREE from 'three';

const PLAFOND = 2; // plus forte part écrite dans la carte (forge/atelier_perso.py)
const FILTRE = {
  vertexShader: 'varying vec2 lieu;\nvoid main() { lieu = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `precision highp float;
uniform sampler2D image;
uniform sampler2D zones;
uniform vec3 ecarts[3];
varying vec2 lieu;
void main() {
  vec3 c = texture2D(image, lieu).rgb;
  for (int k = 0; k < 3; k += 1) c += texture2D(zones, vec2(lieu.x, (lieu.y + float(k)) / 3.0)).r * ${PLAFOND.toFixed(1)} * ecarts[k];
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}`,
};

// `cote` : taille de l'image rendue ; `avant` et `apres` : les trois couleurs d'origine, et celles qui les remplacent.
export function teindre(moteur, image, zones, cote, avant, apres) {
  const resultat = new THREE.WebGLRenderTarget(cote, cote, {
    depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: image.anisotropy,
  });
  const ecarts = avant.map((c, k) => {
    const [a, b] = [new THREE.Color(c), new THREE.Color(apres[k])];
    return new THREE.Vector3(b.r - a.r, b.g - a.g, b.b - a.b);
  });
  const materiau = new THREE.ShaderMaterial({ ...FILTRE, uniforms: { image: { value: image }, zones: { value: zones }, ecarts: { value: ecarts } }, depthTest: false, depthWrite: false, toneMapped: false });
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materiau);
  plan.frustumCulled = false;
  const [cible, ombres] = [moteur.getRenderTarget(), moteur.shadowMap.autoUpdate];
  moteur.shadowMap.autoUpdate = false;
  moteur.setRenderTarget(resultat);
  moteur.render(plan, new THREE.Camera());
  moteur.setRenderTarget(cible);
  moteur.shadowMap.autoUpdate = ombres;
  plan.geometry.dispose();
  materiau.dispose();
  return resultat;
}
