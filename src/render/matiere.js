// Éclairage commun au corps des personnages, à leurs étoffes et à leurs accessoires.
import * as THREE from 'three';
import { abimer } from './blessures.js';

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
