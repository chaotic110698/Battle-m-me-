// Éclairage commun au corps des personnages, à leurs étoffes et à leurs accessoires.
import * as THREE from 'three';
import { abimer } from './blessures.js';

// Ce que la machine peut s'offrir, réglé par rendu.js avant chaque combat. `vernis` : une seconde couche brillante (peinture,
// huile, laque), qui coûte un reflet de plus par pixel. Jamais sur un téléphone.
export const finesse = { vernis: false };

// Matière photographiée, avec une couche de vernis si la surface le mérite et si la machine le permet. `vernis` : [force, rugosité].
export const matierePhoto = (options, vernis = null) => (vernis && finesse.vernis
  ? new THREE.MeshPhysicalMaterial({ ...options, clearcoat: vernis[0], clearcoatRoughness: vernis[1] })
  : new THREE.MeshStandardMaterial(options));

// Une lampe n'entre pas non plus au fond d'un pli : la carte des creux, qui n'assombrit d'ordinaire que la lumière du ciel,
// retient aussi un peu celle du soleil.
export const CREUX = `#include <aomap_fragment>
  #ifdef USE_AOMAP
    float creux = mix(1.0, ambientOcclusion, 0.45);
    reflectedLight.directDiffuse *= creux;
    reflectedLight.directSpecular *= creux * creux;
  #endif`;

// Matière mince ou laiteuse (feuille, herbe, neige) : à contre-jour, le soleil la traverse et en ressort teinté.
// `teinte` : [r, v, b] qu'il prend en passant ; `force` : part qui passe ; `brin` : trop fin pour que son orientation compte.
// Seul le soleil compte (la première lampe). L'ombre que la feuille se fait à elle-même est ignorée, sinon rien ne passerait.
export function translucide(materiau, { teinte = [1, 1, 1], force = 0.5, brin = false } = {}) {
  const avant = materiau.onBeforeCompile;
  const cle = `${materiau.customProgramCacheKey()}/translucide-${teinte}-${force}-${brin}`;
  const nombre = (v) => v.toFixed(3);
  materiau.onBeforeCompile = (shader, moteur) => {
    avant.call(materiau, shader, moteur);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 versSoleil = directionalLights[0].direction;
        float derriere = ${brin ? '0.5' : 'clamp((0.3 - dot(geometryNormal, versSoleil)) / 1.3, 0.0, 1.0)'};
        float enFace = pow(clamp(-dot(geometryViewDir, versSoleil), 0.0, 1.0), 3.0); // on regarde presque le soleil
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(${teinte.map(nombre)}) * (${nombre(force)} * RECIPROCAL_PI * derriere * (0.7 + 1.3 * enFace));
      }
      #endif`);
  };
  materiau.customProgramCacheKey = () => cle;
  return materiau;
}

// Cristal : chaque arête décompose la lumière, et ses couleurs glissent quand il tourne.
export function iriser(materiau) {
  materiau.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rase = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      vec3 spectre = 0.5 + 0.5 * cos(6.28318 * (rase * 1.6 + dot(normal, vec3(0.5, 0.8, 0.0)) + vec3(0.0, 0.33, 0.67)));
      totalEmissiveRadiance += spectre * (0.04 + 0.42 * rase * rase);`);
  };
  materiau.customProgramCacheKey = () => 'cristal';
  return materiau;
}

// Lumière qui traverse un peu la peau : l'ombre commence en douceur, teintée de rouge.
// L'attribut `_peau` vaut 1 sur la peau, −1 sur ce qui s'illumine avec l'énergie (gants, pointe de la lame),
// −2 sur ce qui brille toujours (yeux du casque).
// `flash` souligne les contours du corps : le visage et la tenue restent lisibles.
// `couche` : la façon dont cette matière s'abîme (blessures.js), si elle s'abîme.
// `uniforms.gomme` (de 0 à 1), s'il existe : le corps s'efface de la tête aux pieds, en zigzag, comme à la gomme.
export function preparerMatiere(materiau, uniforms, couche = null) {
  materiau.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _peau;\nvarying float vPeau;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPeau = _peau;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPeau;\nuniform vec3 energie;\nuniform vec3 flash;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
        `vec3 doux = mix(irradiance, vec3(pow(dotNL, 0.62), pow(dotNL, 0.88), dotNL) * directLight.color, clamp(vPeau, 0.0, 1.0));
        reflectedLight.directDiffuse += doux * diffuseBRDF * ( 1.0 - F );`,
      ))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float brille = clamp(-vPeau - 1.0, 0.0, 1.0);
        totalEmissiveRadiance += energie * clamp(-vPeau, 0.0, 1.0) * (1.0 - brille) + diffuseColor.rgb * brille * 1.4;
        totalEmissiveRadiance += flash * (0.05 + pow(max(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0), 2.6));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', CREUX);
    if (couche) abimer(shader, couche);
    if (uniforms.gomme) gommer(shader);
  };
  materiau.customProgramCacheKey = () => `personnage-${couche}-${Boolean(uniforms.gomme)}`;
  return materiau;
}

// Un liseré de lumière court là où la gomme passe ; `encre` : sa couleur.
function gommer(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vRepos;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRepos = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vRepos;\nuniform float gomme;\nuniform vec3 encre;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float lisere = 0.0;
      if (gomme > 0.0) {
        float lieu = (1.95 - vRepos.y) / 1.95 + 0.07 * sin((vRepos.x + vRepos.z) * 13.0 + vRepos.y * 8.0) + 0.035 * sin(vRepos.y * 61.0 + vRepos.z * 43.0);
        float reste = lieu - (gomme * 1.32 - 0.16);
        if (reste < 0.0) discard;
        lisere = 1.0 - smoothstep(0.0, 0.075, reste);
      }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (encre * 2.6 + 0.5) * lisere;');
}
